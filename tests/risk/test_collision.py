"""Tests for regime-conditional collision detection."""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
import pytest

from guardian_risk.collision import collision_report, pair_collision
from guardian_risk.ledger import (
    MANUAL_STRATEGY_ID,
    StrategyExposure,
    UnderlyingExposure,
    exposure_vectors,
)
from guardian_risk.models import Instrument, InstrumentKind, MarketState, Position
from guardian_risk.regime import RegimeState
from guardian_risk.scenarios import ScenarioHistory, bootstrap_scenarios
from guardian_risk.tail import PnLMatrix, build_pnl_matrix

NOW = datetime(2026, 1, 5, 12, 0, tzinfo=UTC)
EXPIRY = datetime(2026, 3, 1, 8, 0, tzinfo=UTC)


def market() -> MarketState:
    return MarketState(
        ts=NOW,
        spot={"BTC": 100_000.0, "ETH": 4_000.0},
        atm_iv={"BTC": 0.55, "ETH": 0.70},
        rate=0.04,
    )


def instrument(kind: InstrumentKind, underlying: str) -> Instrument:
    if underlying == "BTC":
        strike = 105_000.0 if kind is InstrumentKind.CALL else 95_000.0
    else:
        strike = 4_200.0 if kind is InstrumentKind.CALL else 3_800.0
    return Instrument(
        symbol=f"{kind.value}-{underlying}",
        underlying=underlying,
        kind=kind,
        strike=strike,
        expiry=EXPIRY,
        multiplier=0.001 if underlying == "BTC" else 0.01,
    )


def book() -> list[Position]:
    return [
        Position(
            strategy_id="s-btc-short-vol",
            instrument=instrument(InstrumentKind.CALL, "BTC"),
            size=-300.0,
            avg_price=2_000,
        ),
        Position(
            strategy_id="s-btc-short-vol",
            instrument=instrument(InstrumentKind.PUT, "BTC"),
            size=-300.0,
            avg_price=1_800,
        ),
        Position(
            strategy_id="s-eth-short-vol",
            instrument=instrument(InstrumentKind.CALL, "ETH"),
            size=-500.0,
            avg_price=120,
        ),
        Position(
            strategy_id="s-eth-short-vol",
            instrument=instrument(InstrumentKind.PUT, "ETH"),
            size=-500.0,
            avg_price=110,
        ),
        Position(
            strategy_id="s-trend",
            instrument=Instrument(
                symbol="BTCUSD", underlying="BTC", kind=InstrumentKind.PERP, multiplier=1.0
            ),
            size=1.0,
            avg_price=100_000,
        ),
        Position(
            strategy_id=None,
            instrument=Instrument(
                symbol="ETHUSD", underlying="ETH", kind=InstrumentKind.PERP, multiplier=1.0
            ),
            size=-10.0,
            avg_price=4_000,
        ),
    ]


def scenarios() -> tuple[np.ndarray, list[RegimeState]]:
    rng = np.random.default_rng(21)
    common = rng.normal(0.0, 0.025, size=60)
    btc_move = common
    eth_move = 0.7 * common + 0.3 * rng.normal(0.0, 0.02, size=60)
    shocks = np.column_stack(
        [
            btc_move,
            eth_move,
            -1.5 * btc_move + rng.normal(0.0, 0.01, size=60),
            -1.5 * eth_move + rng.normal(0.0, 0.01, size=60),
        ]
    ).astype(np.float64)
    regimes = [RegimeState.STRESS if index % 2 == 0 else RegimeState.CALM for index in range(60)]
    return shocks, regimes


def scenario_inputs() -> tuple[PnLMatrix, list[RegimeState]]:
    shocks, regimes = scenarios()
    scenario_set = bootstrap_scenarios(
        ScenarioHistory(shocks=shocks), k=60, seed=5, horizon_days=1, regimes=regimes
    )
    pnl = build_pnl_matrix(book(), market(), scenario_set)
    return pnl, list(scenario_set.regimes)


def report():
    pnl, regimes = scenario_inputs()
    return collision_report(
        pnl,
        regimes,
        exposures=exposure_vectors(book(), market(), allocations={"s-trend": 100_000}),
    )


def test_all_unordered_pairs_are_reported_once() -> None:
    result = report()
    ids = ("MANUAL", "s-btc-short-vol", "s-eth-short-vol", "s-trend")
    expected = {(a, b) for index, a in enumerate(ids) for b in ids[index + 1 :]}
    assert {(pair.a, pair.b) for pair in result.pairs} == expected
    assert all(pair.a < pair.b for pair in result.pairs)


def test_score_and_correlations_are_bounded() -> None:
    for pair in report().pairs:
        assert 0.0 <= pair.score <= 1.0
        assert -1.0 <= pair.rho_calm <= 1.0
        assert -1.0 <= pair.rho_stress <= 1.0
        assert -1.0 <= pair.cos <= 1.0
        assert 0.0 <= pair.coexceed <= 1.0
        assert pair.reason


def test_short_vol_sellers_correlate_in_stress() -> None:
    pair = pair_collision(*scenario_inputs(), "s-btc-short-vol", "s-eth-short-vol")
    assert pair.rho_stress > 0


def test_manual_hedge_has_negative_stress_correlation() -> None:
    pair = pair_collision(*scenario_inputs(), "s-trend", MANUAL_STRATEGY_ID)
    assert pair.rho_stress < 0


def test_pair_collision_is_symmetric() -> None:
    inputs = scenario_inputs()
    forward = pair_collision(*inputs, "s-btc-short-vol", "s-trend")
    backward = pair_collision(*inputs, "s-trend", "s-btc-short-vol")
    assert forward.score == pytest.approx(backward.score)
    assert forward.rho_calm == pytest.approx(backward.rho_calm)
    assert forward.rho_stress == pytest.approx(backward.rho_stress)
    assert forward.cos == pytest.approx(backward.cos)
    assert forward.coexceed == pytest.approx(backward.coexceed)


def test_insufficient_regime_observations_fall_back_to_zero() -> None:
    shocks, _ = scenarios()
    regimes = [RegimeState.STRESS] * 60
    scenario_set = bootstrap_scenarios(
        ScenarioHistory(shocks=shocks), k=60, seed=5, horizon_days=1, regimes=regimes
    )
    pnl = build_pnl_matrix(book(), market(), scenario_set)
    pair = pair_collision(pnl, scenario_set.regimes, "s-btc-short-vol", "s-eth-short-vol")
    assert pair.rho_calm == 0.0
    assert pair.rho_stress != 0.0


def test_unknown_strategy_raises() -> None:
    inputs = scenario_inputs()
    with pytest.raises(ValueError, match="unknown"):
        pair_collision(*inputs, "s-btc-short-vol", "s-missing")


def test_collision_report_validates_regime_length() -> None:
    pnl, regimes = scenario_inputs()
    with pytest.raises(ValueError, match="regimes"):
        collision_report(pnl, regimes[:-1])


def test_collision_without_exposures_uses_correlations_only() -> None:
    pnl, regimes = scenario_inputs()
    pair = pair_collision(pnl, regimes, "s-btc-short-vol", "s-eth-short-vol")
    assert pair.cos == 0.0
    assert 0.0 <= pair.score <= 1.0


def test_zero_variance_column_and_zero_exposure_are_safe() -> None:
    values = np.zeros((10, 3), dtype=np.float64)
    values[:, 0] = 1.0
    values[:, 1] = np.linspace(-1.0, 1.0, 10)
    values[:, 2] = np.linspace(1.0, -1.0, 10)
    pnl = PnLMatrix(
        values=values,
        strategy_ids=("flat", "up", "down"),
        scenario_labels=tuple(f"row_{index}" for index in range(10)),
        horizon_days=1.0,
    )
    regimes = [RegimeState.STRESS] * 10
    zero_exposure = StrategyExposure(
        strategy_id="flat",
        allocation=1.0,
        by_underlying={"BTC": UnderlyingExposure("BTC", 0.0, 0.0, 0.0, 0.0)},
    )
    pair = pair_collision(pnl, regimes, "flat", "up", exposures=[zero_exposure])
    assert pair.rho_stress == 0.0
    assert pair.cos == 0.0
    assert pair.score == 0.0

"""Tests for the intervention ladder and ES scale solver."""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
import pytest

from guardian_risk.ladder import (
    LadderPolicy,
    apply_target_scale,
    ladder_decision,
    ladder_level,
    solve_scale,
    target_strategies,
)
from guardian_risk.ledger import MANUAL_STRATEGY_ID
from guardian_risk.models import Instrument, InstrumentKind, LadderLevel, MarketState, Position
from guardian_risk.scenarios import deterministic_grid
from guardian_risk.tail import build_pnl_matrix, var_es

NOW = datetime(2026, 1, 5, 12, 0, tzinfo=UTC)
EXPIRY = datetime(2026, 3, 1, 8, 0, tzinfo=UTC)


def market() -> MarketState:
    return MarketState(
        ts=NOW,
        spot={"BTC": 100_000.0, "ETH": 4_000.0},
        atm_iv={"BTC": 0.55, "ETH": 0.70},
        rate=0.04,
    )


def book(manual_size: float = -10.0) -> list[Position]:
    btc_call = Instrument(
        symbol="C-BTC-105000-010326",
        underlying="BTC",
        kind=InstrumentKind.CALL,
        strike=105_000,
        expiry=EXPIRY,
        multiplier=0.001,
    )
    btc_put = Instrument(
        symbol="P-BTC-95000-010326",
        underlying="BTC",
        kind=InstrumentKind.PUT,
        strike=95_000,
        expiry=EXPIRY,
        multiplier=0.001,
    )
    return [
        Position(strategy_id="s-btc-short-vol", instrument=btc_call, size=-300.0, avg_price=2_000),
        Position(strategy_id="s-btc-short-vol", instrument=btc_put, size=-300.0, avg_price=1_800),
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
            size=manual_size,
            avg_price=4_000,
        ),
    ]


def scenarios():
    return deterministic_grid(5)


def es_of(positions: list[Position], confidence: float = 0.95) -> float:
    return var_es(build_pnl_matrix(positions, market(), scenarios()).losses(), confidence).es


def test_level_entry_thresholds() -> None:
    assert ladder_level(0.50) is LadderLevel.GREEN
    assert ladder_level(0.79) is LadderLevel.GREEN
    assert ladder_level(0.80) is LadderLevel.AMBER
    assert ladder_level(0.99) is LadderLevel.AMBER
    assert ladder_level(1.00) is LadderLevel.RED
    assert ladder_level(1.40) is LadderLevel.RED


def test_red_hysteresis_exits_only_below_ninety_percent() -> None:
    assert ladder_level(0.95, previous=LadderLevel.RED) is LadderLevel.RED
    assert ladder_level(0.90, previous=LadderLevel.RED) is LadderLevel.RED
    assert ladder_level(0.89, previous=LadderLevel.RED) is LadderLevel.AMBER


def test_amber_hysteresis_exits_only_below_seventy_percent() -> None:
    assert ladder_level(0.75, previous=LadderLevel.AMBER) is LadderLevel.AMBER
    assert ladder_level(0.70, previous=LadderLevel.AMBER) is LadderLevel.AMBER
    assert ladder_level(0.69, previous=LadderLevel.AMBER) is LadderLevel.GREEN


def test_green_upgrades_immediately_at_eighty_percent() -> None:
    assert ladder_level(0.80, previous=LadderLevel.GREEN) is LadderLevel.AMBER


def test_policy_validation() -> None:
    with pytest.raises(ValueError, match="thresholds"):
        LadderPolicy(green_exit=0.9, amber_enter=0.8)
    with pytest.raises(ValueError, match="red_exit"):
        LadderPolicy(red_exit=1.1, red_enter=1.0)


def test_targets_are_positive_contributors_excluding_manual() -> None:
    pnl = build_pnl_matrix(book(), market(), scenarios())
    targets = target_strategies(pnl, confidence=0.95)
    assert MANUAL_STRATEGY_ID not in targets
    assert "s-trend" in targets


def test_apply_target_scale_leaves_manual_and_hedges_untouched() -> None:
    positions = book()
    scaled = apply_target_scale(positions, 0.0, targets=("s-trend",))
    by_symbol = {position.instrument.symbol: position for position in scaled}
    assert by_symbol["ETHUSD"].size == pytest.approx(-10.0)
    assert by_symbol["BTCUSD"].size == pytest.approx(0.0)
    assert by_symbol["C-BTC-105000-010326"].size == pytest.approx(-300.0)


def test_solve_scale_returns_one_when_already_under_budget() -> None:
    solution = solve_scale(book(), market(), scenarios(), budget=es_of(book()) + 1_000)
    assert solution.scale == pytest.approx(1.0)
    assert solution.feasible is True
    assert solution.es_after <= solution.budget


def test_solve_scale_brings_es_under_budget() -> None:
    full = es_of(book())
    targets = target_strategies(build_pnl_matrix(book(), market(), scenarios()))
    zeroed = apply_target_scale(book(), 0.0, targets=targets)
    floor = es_of(zeroed)
    budget = floor + 0.6 * (full - floor)
    solution = solve_scale(book(), market(), scenarios(), budget=budget, targets=targets)
    assert 0.0 <= solution.scale < 1.0
    assert solution.feasible is True
    assert solution.es_after <= budget + 1e-6
    assert solution.iterations > 0


def test_solve_scale_is_infeasible_when_manual_alone_breaches() -> None:
    positions = book(manual_size=10.0)
    full = es_of(positions)
    budget = 0.1 * full
    solution = solve_scale(positions, market(), scenarios(), budget=budget)
    assert solution.feasible is False
    assert solution.scale == 0.0


def test_solve_scale_validation() -> None:
    with pytest.raises(ValueError, match="budget"):
        solve_scale(book(), market(), scenarios(), budget=0.0)
    with pytest.raises(ValueError, match="targets"):
        solve_scale(book(), market(), scenarios(), budget=1_000, targets=("s-missing",))
    with pytest.raises(ValueError, match="MANUAL"):
        solve_scale(book(), market(), scenarios(), budget=1_000, targets=(MANUAL_STRATEGY_ID,))
    with pytest.raises(ValueError, match="confidence"):
        solve_scale(book(), market(), scenarios(), budget=1_000, confidence=0.0)


def test_solve_scale_with_no_targets_is_infeasible() -> None:
    full = es_of(book())
    solution = solve_scale(book(), market(), scenarios(), budget=full * 0.5, targets=())
    assert solution.feasible is False
    assert solution.scale == 0.0


def test_apply_target_scale_validation() -> None:
    with pytest.raises(ValueError, match="scale"):
        apply_target_scale(book(), 1.5, targets=("s-trend",))
    with pytest.raises(ValueError, match="MANUAL"):
        apply_target_scale(book(), 0.5, targets=(MANUAL_STRATEGY_ID,))


def test_targets_from_pnl_matches_target_strategies() -> None:
    from guardian_risk.ladder import targets_from_pnl

    pnl = build_pnl_matrix(book(), market(), scenarios())
    assert targets_from_pnl(book(), market(), scenarios()) == target_strategies(pnl)


def test_ladder_decision_at_red_suggests_scale_and_excludes_manual() -> None:
    full = es_of(book())
    decision = ladder_decision(
        book(),
        market(),
        scenarios(),
        total_budget=full * 0.5,
        allocations={"s-btc-short-vol": 1.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
    )
    assert decision.level is LadderLevel.RED
    assert decision.feasible is True
    assert decision.scale < 1.0
    assert MANUAL_STRATEGY_ID not in decision.targets
    assert decision.es_after <= decision.budget + 1e-6
    assert decision.reason


def test_ladder_decision_is_affirmative_at_green() -> None:
    full = es_of(book())
    decision = ladder_decision(
        book(),
        market(),
        scenarios(),
        total_budget=full * 3.0,
        allocations={"s-btc-short-vol": 1.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
    )
    assert decision.level is LadderLevel.GREEN
    assert decision.scale == pytest.approx(1.0)
    assert decision.targets == ()
    assert decision.feasible is True


def test_manual_size_is_never_changed_by_a_decision() -> None:
    full = es_of(book())
    decision = ladder_decision(
        book(),
        market(),
        scenarios(),
        total_budget=full * 0.4,
        allocations={},
    )
    suggested = apply_target_scale(book(), decision.scale, targets=decision.targets)
    manual_before = [position for position in book() if position.strategy_id is None]
    manual_after = [position for position in suggested if position.strategy_id is None]
    assert len(manual_after) == 1
    assert manual_after[0].size == manual_before[0].size


def test_decision_rejects_bad_confidence() -> None:
    with pytest.raises(ValueError, match="confidence"):
        ladder_decision(book(), market(), scenarios(), total_budget=1_000, confidence=1.0)
    assert np.isfinite(es_of(book()))

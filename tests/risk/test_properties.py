"""Hypothesis property tests for risk invariants.

Added incrementally as each module lands: tail scaling, ladder solve, collision
symmetry and the MANUAL suggest-only rule.
"""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from guardian_risk.collision import pair_collision
from guardian_risk.models import Instrument, InstrumentKind, MarketState, Position
from guardian_risk.scenarios import deterministic_grid
from guardian_risk.tail import build_pnl_matrix, scale_positions, var_es

NOW = datetime(2026, 1, 5, 12, 0, tzinfo=UTC)
EXPIRY = datetime(2026, 3, 1, 8, 0, tzinfo=UTC)


def market() -> MarketState:
    return MarketState(
        ts=NOW,
        spot={"BTC": 100_000.0, "ETH": 4_000.0},
        atm_iv={"BTC": 0.55, "ETH": 0.70},
        rate=0.04,
    )


def book() -> list[Position]:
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
    btc_perp = Instrument(
        symbol="BTCUSD", underlying="BTC", kind=InstrumentKind.PERP, multiplier=1.0
    )
    eth_perp = Instrument(
        symbol="ETHUSD", underlying="ETH", kind=InstrumentKind.PERP, multiplier=1.0
    )
    return [
        Position(strategy_id="s-btc-short-vol", instrument=btc_call, size=-300.0, avg_price=2_000),
        Position(strategy_id="s-btc-short-vol", instrument=btc_put, size=-300.0, avg_price=1_800),
        Position(strategy_id="s-trend", instrument=btc_perp, size=1.0, avg_price=100_000),
        Position(strategy_id=None, instrument=eth_perp, size=-10.0, avg_price=4_000),
    ]


def es_of(scale: float) -> float:
    pnl = build_pnl_matrix(scale_positions(book(), scale), market(), deterministic_grid(5))
    return var_es(pnl.losses(), confidence=0.95).es


@settings(max_examples=25, deadline=None)
@given(factor=st.floats(min_value=0.0, max_value=1.0))
def test_scaling_down_never_raises_es(factor: float) -> None:
    full = es_of(1.0)
    assert es_of(factor) <= full + 1e-6


@settings(max_examples=25, deadline=None)
@given(factor=st.floats(min_value=0.0, max_value=1.0))
def test_es_is_homogeneous_in_book_scale(factor: float) -> None:
    np.testing.assert_allclose(es_of(factor), factor * es_of(1.0), rtol=1e-9, atol=1e-9)


@settings(max_examples=10, deadline=None)
@given(factor=st.floats(min_value=0.0, max_value=2.0))
def test_es_is_non_negative_and_at_least_var(factor: float) -> None:
    pnl = build_pnl_matrix(scale_positions(book(), factor), market(), deterministic_grid(5))
    result = var_es(pnl.losses(), confidence=0.95)
    assert result.es >= result.var >= 0.0


@settings(max_examples=25, deadline=None)
@given(
    pair=st.tuples(
        st.sampled_from(("MANUAL", "s-btc-short-vol", "s-trend")),
        st.sampled_from(("MANUAL", "s-btc-short-vol", "s-trend")),
    )
)
def test_collision_score_is_symmetric_and_bounded(pair: tuple[str, str]) -> None:
    a, b = pair
    scenarios = deterministic_grid(3)
    pnl = build_pnl_matrix(book(), market(), scenarios)
    forward = pair_collision(pnl, scenarios.regimes, a, b)
    backward = pair_collision(pnl, scenarios.regimes, b, a)
    assert 0.0 <= forward.score <= 1.0
    assert forward.score == pytest.approx(backward.score, abs=1e-12)
    assert forward.rho_stress == pytest.approx(backward.rho_stress, abs=1e-12)
    assert forward.coexceed == pytest.approx(backward.coexceed, abs=1e-12)

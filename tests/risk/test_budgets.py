"""Tests for ES budget allocation and utilisation."""

from __future__ import annotations

from datetime import UTC, datetime

import numpy as np
import pytest

from guardian_risk.budgets import build_budgets
from guardian_risk.ledger import MANUAL_STRATEGY_ID
from guardian_risk.models import Instrument, InstrumentKind, MarketState, Position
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
            size=-10.0,
            avg_price=4_000,
        ),
    ]


def pnl():
    return build_pnl_matrix(book(), market(), deterministic_grid(5))


def test_budgets_are_split_by_allocation() -> None:
    report = build_budgets(
        pnl(),
        allocations={"s-btc-short-vol": 300_000, "s-trend": 100_000, MANUAL_STRATEGY_ID: 100_000},
        total_budget=50_000,
    )
    by_id = {budget.strategy_id: budget for budget in report.strategies}
    assert by_id["s-btc-short-vol"].budget == pytest.approx(30_000)
    assert by_id["s-trend"].budget == pytest.approx(10_000)
    assert by_id[MANUAL_STRATEGY_ID].budget == pytest.approx(10_000)
    assert report.total_budget == pytest.approx(50_000)


def test_used_sums_to_es95() -> None:
    matrix = pnl()
    es = var_es(matrix.losses(), confidence=0.95).es
    report = build_budgets(
        matrix,
        allocations={"s-btc-short-vol": 1.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
        total_budget=50_000,
    )
    assert report.total_used == pytest.approx(es)
    assert sum(budget.used for budget in report.strategies) == pytest.approx(es)
    assert report.utilization == pytest.approx(es / 50_000)


def test_negative_hedge_contribution_uses_zero() -> None:
    report = build_budgets(
        pnl(),
        allocations={"s-btc-short-vol": 1.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
        total_budget=50_000,
    )
    by_id = {budget.strategy_id: budget for budget in report.strategies}
    assert by_id[MANUAL_STRATEGY_ID].used == 0.0
    assert by_id[MANUAL_STRATEGY_ID].utilization == 0.0


def test_breach_detection() -> None:
    report = build_budgets(
        pnl(),
        allocations={"s-btc-short-vol": 1.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
        total_budget=1_000,
    )
    assert report.breached is True
    assert any(budget.breached for budget in report.strategies)
    assert report.utilization > 1.0


def test_missing_allocation_defaults_to_unit_weight() -> None:
    report = build_budgets(pnl(), allocations={}, total_budget=30_000)
    assert len(report.strategies) == 3
    assert all(budget.budget == pytest.approx(10_000) for budget in report.strategies)


def test_zero_allocation_with_usage_is_breached() -> None:
    matrix = pnl()
    report = build_budgets(
        matrix,
        allocations={"s-btc-short-vol": 0.0, "s-trend": 1.0, MANUAL_STRATEGY_ID: 1.0},
        total_budget=10_000,
    )
    by_id = {budget.strategy_id: budget for budget in report.strategies}
    assert by_id["s-btc-short-vol"].budget == 0.0
    assert by_id["s-btc-short-vol"].used > 0
    assert by_id["s-btc-short-vol"].breached is True
    assert np.isinf(by_id["s-btc-short-vol"].utilization)


def test_budget_validation() -> None:
    with pytest.raises(ValueError, match="total_budget"):
        build_budgets(pnl(), allocations={}, total_budget=0)
    with pytest.raises(ValueError, match="allocation"):
        build_budgets(pnl(), allocations={"s-trend": -1.0}, total_budget=10_000)
    with pytest.raises(ValueError, match="allocation"):
        build_budgets(
            pnl(),
            allocations={"s-btc-short-vol": 0.0, "s-trend": 0.0, MANUAL_STRATEGY_ID: 0.0},
            total_budget=10_000,
        )

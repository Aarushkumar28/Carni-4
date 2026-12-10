"""Tests for candidate preview."""

from __future__ import annotations

import pytest
from fixtures import demo_book, demo_scenarios, market

from guardian_risk.models import Instrument, InstrumentKind, Position
from guardian_risk.preview import preview_candidate
from guardian_risk.scenarios import deterministic_grid
from guardian_risk.tail import build_pnl_matrix, var_es


def candidate() -> list[Position]:
    btc_perp = Instrument(
        symbol="BTCUSD", underlying="BTC", kind=InstrumentKind.PERP, multiplier=1.0
    )
    return [
        Position(strategy_id="s-new", instrument=btc_perp, size=2.0, avg_price=100_000),
    ]


def test_preview_reports_es_before_and_after() -> None:
    scenarios = deterministic_grid(5)
    result = preview_candidate(
        demo_book(), candidate(), market(), scenarios, candidate_id="s-new", allocation=50_000
    )
    before = var_es(build_pnl_matrix(demo_book(), market(), scenarios).losses(), 0.95).es
    after = var_es(
        build_pnl_matrix(demo_book() + candidate(), market(), scenarios).losses(), 0.95
    ).es
    assert result.es_before == pytest.approx(before)
    assert result.es_after == pytest.approx(after)
    assert result.marginal == pytest.approx(after - before)
    assert result.delta_pct == pytest.approx((after - before) / before)
    assert result.allocation == 50_000
    assert result.simulated is True


def test_preview_collisions_only_involve_the_candidate() -> None:
    result = preview_candidate(
        demo_book(),
        candidate(),
        market(),
        deterministic_grid(5),
        candidate_id="s-new",
        allocation=50_000,
    )
    assert result.collisions
    for pair in result.collisions:
        assert "s-new" in (pair.a, pair.b)
        assert 0.0 <= pair.score <= 1.0
        assert pair.jump == pytest.approx(pair.rho_stress - pair.rho_calm)


def test_empty_candidate_is_neutral() -> None:
    scenarios = deterministic_grid(5)
    result = preview_candidate(
        demo_book(), [], market(), scenarios, candidate_id="s-new", allocation=10_000
    )
    assert result.es_after == pytest.approx(result.es_before)
    assert result.marginal == pytest.approx(0.0)
    assert result.delta_pct == pytest.approx(0.0)
    assert result.collisions == []


def test_preview_is_deterministic() -> None:
    first = preview_candidate(
        demo_book(), candidate(), market(), deterministic_grid(5), "s-new", 10_000
    )
    second = preview_candidate(
        demo_book(), candidate(), market(), deterministic_grid(5), "s-new", 10_000
    )
    assert first.es_after == second.es_after
    assert [(pair.a, pair.b, pair.score) for pair in first.collisions] == [
        (pair.a, pair.b, pair.score) for pair in second.collisions
    ]


def test_candidate_positions_must_carry_the_candidate_id() -> None:
    with pytest.raises(ValueError, match="candidate_id"):
        preview_candidate(
            demo_book(), demo_book(), market(), deterministic_grid(5), "s-new", 10_000
        )


def test_preview_validation() -> None:
    with pytest.raises(ValueError, match="candidate_id"):
        preview_candidate(demo_book(), [], market(), deterministic_grid(5), "  ", 10_000)
    with pytest.raises(ValueError, match="allocation"):
        preview_candidate(demo_book(), [], market(), deterministic_grid(5), "s-new", -1.0)
    with pytest.raises(ValueError, match="confidence"):
        preview_candidate(
            demo_book(), [], market(), deterministic_grid(5), "s-new", 10_000, confidence=1.0
        )


def test_preview_accepts_bootstrap_scenarios() -> None:
    scenarios = demo_scenarios(k=200, seed=5)
    result = preview_candidate(
        demo_book(), candidate(), market(), scenarios, candidate_id="s-new", allocation=50_000
    )
    assert result.es_before > 0
    assert result.es_after >= 0
    assert result.collisions

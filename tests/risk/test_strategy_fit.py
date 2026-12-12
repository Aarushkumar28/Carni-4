import numpy as np
import pytest

from guardian_risk.strategy_fit import effective_bets, portfolio_fit, verdict


def test_known_matrices() -> None:
    for rho, expected in [(0, 2), (0.72, 2 / (1 + 0.72**2)), (1, 1), (-1, 1)]:
        assert effective_bets(np.array([[1, rho], [rho, 1]])) == pytest.approx(expected)


def test_verdict_boundaries() -> None:
    assert verdict(0.6, "Trend") == "Same bet as Trend"
    assert verdict(0.3, "Trend") == "Partly overlaps Trend"
    assert verdict(-0.5, "Trend") == "Diversifies"


def test_common_days_allocation_and_tail() -> None:
    hours = {3600 * i: (-0.001 if i % 3 else 0.0001) for i in range(1, 721)}
    book = {"Trend": (1000.0, hours)}
    result = portfolio_fit(book, "Second", (500, hours), as_of=720 * 3600)
    assert result.days == 30
    assert result.before_bets == pytest.approx(1)
    assert result.after_bets == pytest.approx(1)
    expected = 500 * (1 - 0.999**32 * 1.0001**16)
    assert result.incremental_es == pytest.approx(expected)
    assert result.windows == 29
    early = portfolio_fit(book, "Second", (500, hours), as_of=719 * 3600)
    assert early.days == 29
    assert early.incremental_es is None
    assert early.label == "Needs 1 more day of history"

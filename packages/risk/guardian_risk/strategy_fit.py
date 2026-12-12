"""Historical portfolio fit using complete UTC days of observed strategy returns."""

from collections.abc import Mapping
from dataclasses import dataclass

import numpy as np
from numpy.typing import NDArray

from guardian_risk.tail import var_es

Sleeve = tuple[float, Mapping[int, float]]
DAY = 86400
HOUR = 3600


@dataclass(frozen=True)
class Fit:
    label: str
    days: int
    windows: int
    overlaps: dict[str, float]
    before_bets: float | None = None
    after_bets: float | None = None
    before_es: float | None = None
    after_es: float | None = None

    @property
    def incremental_es(self) -> float | None:
        """Additional historical tail loss equals proposed ES minus current ES."""
        if self.before_es is None or self.after_es is None:
            return None
        return self.after_es - self.before_es


def effective_bets(matrix: NDArray[np.float64]) -> float:
    """Participation ratio = trace(R)^2 / trace(R²) for a correlation matrix."""
    if (
        matrix.ndim != 2
        or matrix.shape[0] != matrix.shape[1]
        or not matrix.size
        or not np.allclose(matrix, matrix.T)
        or not np.allclose(matrix.diagonal(), 1)
        or not np.isfinite(matrix).all()
        or np.linalg.eigvalsh(matrix).min() < -1e-8
    ):
        raise ValueError("expected a positive semidefinite correlation matrix")
    return float(matrix.trace() ** 2 / np.square(matrix).sum())


def verdict(score: float, name: str) -> str:
    """Classify maximum signed Pearson overlap at 0.3 and 0.6 inclusive."""
    if score >= 0.6:
        return f"Same bet as {name}"
    if score >= 0.3:
        return f"Partly overlaps {name}"
    return "Diversifies"


def portfolio_fit(book: Mapping[str, Sleeve], name: str, candidate: Sleeve, *, as_of: int) -> Fit:
    """Compare equal-window hourly correlation and allocation times compounded 48h returns.

    Inputs are end-labelled net hourly returns. Each historical two-day scenario
    starts with the requested capital per strategy. Adjacent windows overlap.
    """
    sleeves = [*book.values(), candidate]
    if any(not np.isfinite(capital) or capital <= 0 for capital, _ in sleeves):
        raise ValueError("positive finite allocations required")
    end = as_of // DAY * DAY
    daily = []
    dates = []
    for day in range(end - 29 * DAY, end + 1, DAY):
        times = range(day - DAY + HOUR, day + 1, HOUR)
        if all(all(t in series for t in times) for _, series in sleeves):
            daily.append([[series[t] for _, series in sleeves] for t in times])
            dates.append(day)
    count = len(dates)
    if count < 30:
        missing = 30 - count
        unit = "day" if missing == 1 else "days"
        return Fit(f"Needs {missing} more {unit} of history", count, 0, {})
    returns = np.asarray(daily)
    if not np.isfinite(returns).all() or np.any(returns < -1):
        raise ValueError("invalid hourly return")
    changes = (1 + returns).prod(axis=1)
    pnl = (changes[:-1] * changes[1:] - 1) * [capital for capital, _ in sleeves]
    before = var_es(-pnl[:, :-1].sum(axis=1)).es
    after = var_es(-pnl.sum(axis=1)).es
    hourly = returns.reshape(-1, len(sleeves))
    if np.any(np.ptp(hourly, axis=0) == 0):
        return Fit(
            "Overlap unavailable for flat returns", count, len(pnl), {}, None, None, before, after
        )
    corr = np.atleast_2d(np.corrcoef(hourly.T))
    overlaps = {key: float(corr[-1, i]) for i, key in enumerate(book)}
    strongest = max(overlaps, key=lambda key: overlaps[key]) if book else ""
    label = verdict(overlaps[strongest], strongest) if book else f"First strategy: {name}"
    return Fit(
        label,
        count,
        len(pnl),
        overlaps,
        effective_bets(corr[:-1, :-1]) if book else 0.0,
        effective_bets(corr),
        before,
        after,
    )

"""Regime-conditional collision detection.

Two strategies collide when their P&L moves together, especially in stress.
Collision reports calm and stress correlation separately and combines them with
exposure-vector cosine similarity into a single symmetric score in [0, 1].
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from itertools import combinations

import numpy as np
from numpy.typing import NDArray

from guardian_risk.ledger import StrategyExposure
from guardian_risk.models import CollisionPair, CollisionReport
from guardian_risk.regime import RegimeState
from guardian_risk.tail import PnLMatrix

FloatArray = NDArray[np.float64]
MIN_OBSERVATIONS = 3


def _column(pnl: PnLMatrix, strategy_id: str) -> FloatArray:
    if strategy_id not in pnl.strategy_ids:
        raise ValueError(f"unknown strategy {strategy_id!r}")
    return pnl.values[:, pnl.strategy_ids.index(strategy_id)]


def _pearson(x: FloatArray, y: FloatArray) -> float:
    """Pearson correlation, or 0.0 when observations or variance are too low."""
    if x.size < MIN_OBSERVATIONS or y.size != x.size:
        return 0.0
    if np.std(x) == 0.0 or np.std(y) == 0.0:
        return 0.0
    value = float(np.corrcoef(x, y)[0, 1])
    if not np.isfinite(value):
        return 0.0
    return float(np.clip(value, -1.0, 1.0))


def _cosine(a: FloatArray, b: FloatArray) -> float:
    """Cosine similarity, or 0.0 when either exposure vector is zero."""
    norm_a = float(np.linalg.norm(a))
    norm_b = float(np.linalg.norm(b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return float(np.clip(np.dot(a, b) / (norm_a * norm_b), -1.0, 1.0))


def _coexceed(a: FloatArray, b: FloatArray, confidence: float = 0.95) -> float:
    """Fraction of scenarios in which both strategies are in their own loss tail."""
    if a.size == 0:
        return 0.0
    k = max(1, int(np.ceil(round((1.0 - confidence) * a.size, 9))))
    tail_a = np.argsort(a)[::-1][:k]
    tail_b = np.argsort(b)[::-1][:k]
    joint = len(set(int(index) for index in tail_a) & set(int(index) for index in tail_b))
    return float(min(joint / k, 1.0))


def _exposure_map(
    exposures: Sequence[StrategyExposure] | None,
) -> Mapping[str, FloatArray]:
    if exposures is None:
        return {}
    return {exposure.strategy_id: exposure.vector() for exposure in exposures}


def pair_collision(
    pnl: PnLMatrix,
    regimes: Sequence[RegimeState],
    a: str,
    b: str,
    exposures: Sequence[StrategyExposure] | None = None,
    confidence: float = 0.95,
) -> CollisionPair:
    """Collision metrics for one unordered pair.

    calm/stress rho are Pearson correlations of scenario losses restricted to
    scenarios in each regime. score = clip(0.5 rho_stress+ + 0.3 rho_calm+ +
    0.2 cos+, 0, 1) with exposures, else clip(0.7 rho_stress+ + 0.3 rho_calm+).
    rho+ and cos+ are the non-negative parts. coexceed is the fraction of
    scenarios where both legs sit in their own 95% loss tail.
    """
    if len(regimes) != pnl.values.shape[0]:
        raise ValueError("regimes must match the number of scenarios")
    column_a = _column(pnl, a)
    column_b = _column(pnl, b)
    regime_array = np.asarray(regimes)
    calm = regime_array == RegimeState.CALM
    stress = regime_array == RegimeState.STRESS

    rho_calm = _pearson(column_a[calm], column_b[calm])
    rho_stress = _pearson(column_a[stress], column_b[stress])

    exposure_map = _exposure_map(exposures)
    cosine = 0.0
    if a in exposure_map and b in exposure_map:
        cosine = _cosine(exposure_map[a], exposure_map[b])

    stress_part = max(rho_stress, 0.0)
    calm_part = max(rho_calm, 0.0)
    if exposure_map:
        score = 0.5 * stress_part + 0.3 * calm_part + 0.2 * max(cosine, 0.0)
    else:
        score = 0.7 * stress_part + 0.3 * calm_part
    score = float(np.clip(score, 0.0, 1.0))

    coexceed = _coexceed(-column_a, -column_b, confidence)
    jump = rho_stress - rho_calm
    reason = (
        f"stress rho {rho_stress:+.2f}, calm rho {rho_calm:+.2f}, "
        f"jump {jump:+.2f}, exposure cos {cosine:+.2f}, joint tail {coexceed:.0%}"
    )
    return CollisionPair(
        a=a,
        b=b,
        score=score,
        cos=cosine,
        rho_calm=rho_calm,
        rho_stress=rho_stress,
        jump=jump,
        coexceed=coexceed,
        reason=reason,
    )


def collision_report(
    pnl: PnLMatrix,
    regimes: Sequence[RegimeState],
    exposures: Sequence[StrategyExposure] | None = None,
    confidence: float = 0.95,
) -> CollisionReport:
    """Collision metrics for every unordered strategy pair, riskiest first."""
    pairs = [
        pair_collision(pnl, regimes, a, b, exposures, confidence)
        for a, b in combinations(sorted(pnl.strategy_ids), 2)
    ]
    pairs.sort(key=lambda pair: (-pair.score, pair.a, pair.b))
    return CollisionReport(pairs=pairs)


@dataclass(frozen=True)
class DatedPnL:
    """Dated P&L observations per strategy with one regime label per day.

    ``dates``, ``regimes`` and every series must have the same length. Dates are
    labels only; this type never reads the clock.
    """

    dates: tuple[date, ...]
    pnl: Mapping[str, Sequence[float]]
    regimes: Sequence[RegimeState]


def empirical_collision(sample: DatedPnL, confidence: float = 0.95) -> CollisionReport:
    """Empirical calm/stress correlation and jump per pair from dated P&L.

    This is the optional historical counterpart to the scenario-based measure.
    It does not use exposures, so ``score`` falls back to
    ``0.7 * stress_rho+ + 0.3 * calm_rho+``. ``jump`` is
    ``stress_rho - calm_rho``. A regime with fewer than three observations
    reports zero correlation. Nothing here is wired to the API yet; Phase 2
    feeds it a replayed P&L series.
    """
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must lie strictly between 0 and 1")
    rows = len(sample.dates)
    if rows != len(sample.regimes):
        raise ValueError("dates and regimes must have the same length")
    if rows < MIN_OBSERVATIONS:
        raise ValueError(f"at least {MIN_OBSERVATIONS} observations are required")
    if len(sample.pnl) < 2:
        raise ValueError("empirical collision needs at least two strategies")

    strategy_ids = tuple(sorted(sample.pnl))
    if any(not strategy_id.strip() for strategy_id in strategy_ids):
        raise ValueError("strategy ids must not be blank")
    columns: list[FloatArray] = []
    for strategy_id in strategy_ids:
        values = np.asarray(sample.pnl[strategy_id], dtype=np.float64)
        if values.ndim != 1:
            raise ValueError(f"series {strategy_id!r} must be one-dimensional")
        if values.size != rows:
            raise ValueError(f"series {strategy_id!r} length must match the number of dates")
        if np.any(~np.isfinite(values)):
            raise ValueError("pnl series must be finite")
        columns.append(values)

    matrix = PnLMatrix(
        values=np.column_stack(columns),
        strategy_ids=strategy_ids,
        scenario_labels=tuple(day.isoformat() for day in sample.dates),
        horizon_days=1.0,
    )
    return collision_report(matrix, sample.regimes, confidence=confidence)


__all__ = [
    "DatedPnL",
    "collision_report",
    "empirical_collision",
    "pair_collision",
]

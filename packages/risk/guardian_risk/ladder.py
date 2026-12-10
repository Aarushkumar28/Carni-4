"""Intervention ladder and ES scale solver.

The ladder maps portfolio ES budget utilisation to GREEN / AMBER / RED with
hysteresis. When not GREEN it solves the largest common scale in [0, 1] for the
risk-contributing strategies that brings ES95 back under budget. MANUAL and
hedging strategies are never scaled: the result is a suggestion only and
nothing is auto-executed.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from guardian_risk.budgets import build_budgets
from guardian_risk.ledger import MANUAL_STRATEGY_ID, resolve_strategy_id
from guardian_risk.models import LadderLevel, MarketState, Position
from guardian_risk.scenarios import ScenarioSet
from guardian_risk.tail import PnLMatrix, build_pnl_matrix, marginal_es, var_es

MAX_ITERATIONS = 40


@dataclass(frozen=True)
class LadderPolicy:
    """Utilisation bands with asymmetric entry and exit thresholds."""

    green_exit: float = 0.70
    amber_enter: float = 0.80
    red_enter: float = 1.00
    red_exit: float = 0.90

    def __post_init__(self) -> None:
        if not 0.0 < self.green_exit < self.amber_enter < self.red_enter:
            raise ValueError("thresholds must satisfy 0 < green_exit < amber_enter < red_enter")
        if not 0.0 < self.red_exit < self.red_enter:
            raise ValueError("red_exit must lie between 0 and red_enter")


def ladder_level(
    utilization: float,
    previous: LadderLevel | None = None,
    policy: LadderPolicy | None = None,
) -> LadderLevel:
    """Classify budget utilisation, stepping one level at a time on the way down."""
    bands = policy or LadderPolicy()
    if utilization >= bands.red_enter:
        return LadderLevel.RED
    if previous is LadderLevel.RED:
        return LadderLevel.RED if utilization >= bands.red_exit else LadderLevel.AMBER
    if previous is LadderLevel.AMBER:
        return LadderLevel.AMBER if utilization >= bands.green_exit else LadderLevel.GREEN
    if utilization >= bands.amber_enter:
        return LadderLevel.AMBER
    return LadderLevel.GREEN


@dataclass(frozen=True)
class ScaleSolution:
    """Largest common scale that keeps ES within budget."""

    scale: float
    es_before: float
    es_after: float
    budget: float
    feasible: bool
    iterations: int = 0
    simulated: bool = True


def _targets(pnl: PnLMatrix, confidence: float) -> tuple[str, ...]:
    contributions = marginal_es(pnl, confidence=confidence)
    return tuple(
        strategy_id
        for strategy_id in pnl.strategy_ids
        if strategy_id != MANUAL_STRATEGY_ID and contributions[strategy_id] > 0.0
    )


def targets_from_pnl(
    positions: Iterable[Position],
    market: MarketState,
    scenarios: ScenarioSet,
    confidence: float = 0.95,
) -> tuple[str, ...]:
    """Strategies with positive marginal ES, excluding MANUAL."""
    return _targets(build_pnl_matrix(positions, market, scenarios), confidence)


def target_strategies(pnl: PnLMatrix, confidence: float = 0.95) -> tuple[str, ...]:
    """Strategies with positive marginal ES in a PnL matrix, excluding MANUAL."""
    return _targets(pnl, confidence)


def apply_target_scale(
    positions: Iterable[Position],
    scale: float,
    targets: Sequence[str],
) -> list[Position]:
    """Scale position sizes for target strategies only, leaving the rest intact."""
    if not 0.0 <= scale <= 1.0:
        raise ValueError("scale must lie in [0, 1]")
    target_set = {resolve_strategy_id(target) for target in targets}
    if MANUAL_STRATEGY_ID in target_set:
        raise ValueError("MANUAL must not be a scaling target")
    return [
        Position(
            strategy_id=position.strategy_id,
            instrument=position.instrument,
            size=position.size * scale
            if resolve_strategy_id(position.strategy_id) in target_set
            else position.size,
            avg_price=position.avg_price,
        )
        for position in positions
    ]


def _es_at(
    positions: list[Position],
    market: MarketState,
    scenarios: ScenarioSet,
    scale: float,
    targets: Sequence[str],
    confidence: float,
) -> float:
    scaled = apply_target_scale(positions, scale, targets)
    return var_es(build_pnl_matrix(scaled, market, scenarios).losses(), confidence).es


def solve_scale(
    positions: Iterable[Position],
    market: MarketState,
    scenarios: ScenarioSet,
    budget: float,
    targets: Sequence[str] | None = None,
    confidence: float = 0.95,
) -> ScaleSolution:
    """Bisect for the largest common scale of ``targets`` with ES <= budget.

    Scaling only risk contributors is assumed monotone in the scale for
    bisection. The result is verified and, if the assumption fails, falls back
    to zeroing the targets when that is within budget.
    """
    if budget <= 0:
        raise ValueError("budget must be positive")
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must lie strictly between 0 and 1")
    book = list(positions)
    pnl = build_pnl_matrix(book, market, scenarios)
    if targets is None:
        targets = target_strategies(pnl, confidence)
    target_ids = tuple(targets)
    if MANUAL_STRATEGY_ID in target_ids:
        raise ValueError("MANUAL must not be a scaling target")
    if any(strategy_id not in pnl.strategy_ids for strategy_id in target_ids):
        raise ValueError("targets must be known strategies")

    es_before = var_es(pnl.losses(), confidence).es
    if es_before <= budget:
        return ScaleSolution(
            scale=1.0,
            es_before=es_before,
            es_after=es_before,
            budget=budget,
            feasible=True,
        )
    if not target_ids:
        return ScaleSolution(
            scale=0.0,
            es_before=es_before,
            es_after=es_before,
            budget=budget,
            feasible=False,
        )

    zero_es = _es_at(book, market, scenarios, 0.0, target_ids, confidence)
    if zero_es > budget:
        return ScaleSolution(
            scale=0.0,
            es_before=es_before,
            es_after=zero_es,
            budget=budget,
            feasible=False,
        )

    low, high = 0.0, 1.0
    iterations = 0
    for _ in range(MAX_ITERATIONS):
        iterations += 1
        mid = 0.5 * (low + high)
        mid_es = _es_at(book, market, scenarios, mid, target_ids, confidence)
        if mid_es <= budget:
            low = mid
        else:
            high = mid

    es_after = _es_at(book, market, scenarios, low, target_ids, confidence)
    if es_after > budget + 1e-6:
        low = 0.0
        es_after = zero_es
    return ScaleSolution(
        scale=low,
        es_before=es_before,
        es_after=es_after,
        budget=budget,
        feasible=es_after <= budget + 1e-6,
        iterations=iterations,
    )


@dataclass(frozen=True)
class LadderDecision:
    """Suggested ladder action; never executed automatically."""

    level: LadderLevel
    utilization: float
    budget: float
    es_before: float
    es_after: float
    scale: float
    targets: tuple[str, ...]
    feasible: bool
    reason: str
    iterations: int = 0
    simulated: bool = True


def ladder_decision(
    positions: Iterable[Position],
    market: MarketState,
    scenarios: ScenarioSet,
    total_budget: float,
    allocations: dict[str, float] | None = None,
    previous: LadderLevel | None = None,
    policy: LadderPolicy | None = None,
    confidence: float = 0.95,
) -> LadderDecision:
    """Assess utilisation and, if not GREEN, solve a suggested scale-down."""
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must lie strictly between 0 and 1")
    book = list(positions)
    pnl = build_pnl_matrix(book, market, scenarios)
    budgets = build_budgets(pnl, allocations, total_budget, confidence)
    utilization = budgets.utilization
    level = ladder_level(utilization, previous, policy)
    es_before = budgets.total_used

    if level is LadderLevel.GREEN:
        return LadderDecision(
            level=level,
            utilization=utilization,
            budget=total_budget,
            es_before=es_before,
            es_after=es_before,
            scale=1.0,
            targets=(),
            feasible=True,
            reason=f"ES95 uses {utilization:.0%} of budget; no action suggested",
        )

    targets = target_strategies(pnl, confidence)
    solution = solve_scale(
        book, market, scenarios, total_budget, targets=targets, confidence=confidence
    )
    reason = (
        f"ES95 uses {utilization:.0%} of budget; suggest scaling "
        f"{', '.join(targets) if targets else 'no strategy'} to {solution.scale:.2f} "
        f"for ES95 {solution.es_after:,.0f}"
    )
    return LadderDecision(
        level=level,
        utilization=utilization,
        budget=total_budget,
        es_before=es_before,
        es_after=solution.es_after,
        scale=solution.scale,
        targets=targets,
        feasible=solution.feasible,
        reason=reason,
        iterations=solution.iterations,
    )


__all__ = [
    "LadderDecision",
    "LadderPolicy",
    "ScaleSolution",
    "apply_target_scale",
    "ladder_decision",
    "ladder_level",
    "solve_scale",
    "target_strategies",
    "targets_from_pnl",
]

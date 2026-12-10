"""End-to-end risk snapshot: one deterministic call over a book and market.

``risk.snapshot(book, market, seed)`` builds seeded scenarios, reprices the
book, and returns tail risk, marginal attribution, budgets, regime-conditional
collisions and the ladder suggestion. Everything is computed; nothing is
auto-executed.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

import numpy as np

from guardian_risk.budgets import BudgetReport, StrategyBudget, build_budgets
from guardian_risk.collision import collision_report
from guardian_risk.confidence import assess_confidence
from guardian_risk.ladder import LadderDecision, LadderPolicy, ladder_decision
from guardian_risk.ledger import exposure_vectors
from guardian_risk.models import (
    CollisionReport,
    LadderLevel,
    MarketState,
    Position,
    RiskReport,
)
from guardian_risk.regime import (
    RegimeObservation,
    RegimeState,
    RuleBasedRegime,
    classify_series,
)
from guardian_risk.scenarios import (
    ScenarioHistory,
    ScenarioSet,
    bootstrap_scenarios,
)
from guardian_risk.tail import (
    bootstrap_ci,
    build_pnl_matrix,
    marginal_es,
    var_es,
)

DEFAULT_K = 3_000
DEFAULT_HORIZON_DAYS = 2.0
DEFAULT_HISTORY_ROWS = 600
DEFAULT_BUDGET_FRACTION = 0.9
CI_RESAMPLES = 1_000


@dataclass(frozen=True)
class RiskSnapshot:
    """Complete risk picture for one book at one point in time."""

    report: RiskReport
    collision: CollisionReport
    ladder: LadderDecision
    usage: tuple[StrategyBudget, ...]
    tail_size: int
    ci_width: float
    budget: float
    strategy_ids: tuple[str, ...]
    n_scenarios: int
    horizon_days: float
    seed: int
    simulated: bool = True


def _synthetic_history(
    seed: int,
    market: MarketState,
    rows: int = DEFAULT_HISTORY_ROWS,
) -> tuple[ScenarioHistory, list[RegimeState]]:
    """Seeded proxy history with correlated BTC/ETH moves and IV up on sells.

    This is simulated market data, labelled as such by the snapshot. It exists
    so the default call needs no external feed; callers can pass real or replay
    history instead.
    """
    rng = np.random.default_rng(seed)
    common = rng.normal(0.0, 0.025, rows)
    eth = 0.7 * common + 0.3 * rng.normal(0.0, 0.02, rows)
    d_iv_btc = -1.5 * common + rng.normal(0.0, 0.01, rows)
    d_iv_eth = -1.5 * eth + rng.normal(0.0, 0.01, rows)
    shocks = np.column_stack([common, eth, d_iv_btc, d_iv_eth]).astype(np.float64)
    detector = RuleBasedRegime()
    observations = [
        RegimeObservation(
            realised_vol=float(abs(common[index]) * np.sqrt(252)),
            iv_level=market.atm_iv["BTC"],
            iv_change=float(d_iv_btc[index]),
        )
        for index in range(rows)
    ]
    return ScenarioHistory(shocks=shocks), classify_series(detector, observations)


def _regimes_from_shocks(
    shocks: np.ndarray,
    market: MarketState,
) -> list[RegimeState]:
    detector = RuleBasedRegime()
    observations = [
        RegimeObservation(
            realised_vol=float(abs(shocks[index, 0]) * np.sqrt(252)),
            iv_level=market.atm_iv["BTC"],
            iv_change=float(shocks[index, 2]),
        )
        for index in range(shocks.shape[0])
    ]
    return classify_series(detector, observations)


def _shares(contributions: dict[str, float]) -> dict[str, float]:
    positive = sum(max(value, 0.0) for value in contributions.values())
    if positive <= 0:
        return {strategy_id: 0.0 for strategy_id in contributions}
    return {strategy_id: max(value, 0.0) / positive for strategy_id, value in contributions.items()}


def snapshot(
    book: Iterable[Position],
    market: MarketState,
    seed: int,
    *,
    k: int = DEFAULT_K,
    horizon_days: float = DEFAULT_HORIZON_DAYS,
    confidence: float = 0.95,
    scenarios: ScenarioSet | None = None,
    history: ScenarioHistory | None = None,
    history_regimes: Sequence[RegimeState] | None = None,
    total_budget: float | None = None,
    allocations: dict[str, float] | None = None,
    previous_ladder: LadderLevel | None = None,
    policy: LadderPolicy | None = None,
) -> RiskSnapshot:
    """Compute the full risk snapshot for ``book`` under ``market``.

    Scenarios are the supplied set, or a seeded bootstrap of ``history``, or a
    seeded synthetic history when neither is given. With no explicit budget
    the snapshot uses 90% of the computed ES95 as a demo limit.
    """
    if seed < 0:
        raise ValueError("seed must be non-negative")
    if k <= 0:
        raise ValueError("k must be positive")
    if horizon_days <= 0:
        raise ValueError("horizon_days must be positive")
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must lie strictly between 0 and 1")

    positions = list(book)
    if scenarios is None:
        if history is None:
            history, generated_regimes = _synthetic_history(seed, market)
            regimes: Sequence[RegimeState] = generated_regimes
        else:
            regimes = (
                history_regimes
                if history_regimes is not None
                else _regimes_from_shocks(history.shocks, market)
            )
        scenarios = bootstrap_scenarios(
            history,
            k=k,
            seed=seed,
            horizon_days=horizon_days,
            regimes=regimes,
        )

    pnl = build_pnl_matrix(positions, market, scenarios)
    es = var_es(pnl.losses(), confidence)
    interval = bootstrap_ci(pnl.losses(), confidence=confidence, n_boot=CI_RESAMPLES, seed=seed + 7)
    assessment = assess_confidence(interval)
    contributions = marginal_es(pnl, confidence)

    budget = total_budget if total_budget is not None else es.es * DEFAULT_BUDGET_FRACTION
    if budget <= 0:
        budget = 1.0
    budgets: BudgetReport = build_budgets(pnl, allocations, budget, confidence)
    ladder = ladder_decision(
        positions,
        market,
        scenarios,
        total_budget=budget,
        allocations=allocations,
        previous=previous_ladder,
        policy=policy,
        confidence=confidence,
        pnl=pnl,
    )
    exposures = exposure_vectors(positions, market, allocations=allocations)
    collisions = collision_report(pnl, scenarios.regimes, exposures=exposures)

    report = RiskReport(
        es95=es.es,
        var95=es.var,
        contributions=contributions,
        shares=_shares(contributions),
        ci_low=interval.lower,
        ci_high=interval.upper,
        confidence=assessment.level,
    )
    return RiskSnapshot(
        report=report,
        collision=collisions,
        ladder=ladder,
        usage=budgets.strategies,
        tail_size=es.tail_size,
        ci_width=interval.upper - interval.lower,
        budget=budget,
        strategy_ids=pnl.strategy_ids,
        n_scenarios=len(scenarios),
        horizon_days=scenarios.horizon_days,
        seed=seed,
    )


__all__ = ["RiskSnapshot", "snapshot"]

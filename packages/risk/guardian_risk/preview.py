"""Candidate preview: ES before/after, marginal impact and collisions.

The preview is a what-if only. It never places an order and never mutates the
book. Shock replay is left empty until dated replay history lands in Phase 2.
"""

from __future__ import annotations

from collections.abc import Iterable

from guardian_risk.collision import collision_report
from guardian_risk.ledger import exposure_vectors, resolve_strategy_id
from guardian_risk.models import MarketState, Position, PreviewResult
from guardian_risk.scenarios import ScenarioSet
from guardian_risk.tail import build_pnl_matrix, var_es


def preview_candidate(
    book: Iterable[Position],
    candidate: Iterable[Position],
    market: MarketState,
    scenarios: ScenarioSet,
    candidate_id: str,
    allocation: float,
    confidence: float = 0.95,
) -> PreviewResult:
    """Preview adding ``candidate`` to ``book`` under the supplied scenarios.

    delta_pct = (ES_after - ES_before) / ES_before, marginal = ES_after -
    ES_before. Collisions are the pairs that involve the candidate.
    """
    if not candidate_id.strip():
        raise ValueError("candidate_id must not be blank")
    if allocation < 0:
        raise ValueError("allocation must be non-negative")
    if not 0.0 < confidence < 1.0:
        raise ValueError("confidence must lie strictly between 0 and 1")

    positions = list(book)
    cand = list(candidate)
    if any(resolve_strategy_id(position.strategy_id) != candidate_id for position in cand):
        raise ValueError("every candidate position must carry candidate_id as its strategy")

    pnl_before = build_pnl_matrix(positions, market, scenarios)
    pnl_after = build_pnl_matrix(positions + cand, market, scenarios)
    es_before = var_es(pnl_before.losses(), confidence).es
    es_after = var_es(pnl_after.losses(), confidence).es
    marginal = es_after - es_before
    delta_pct = marginal / es_before if es_before > 0 else 0.0

    collisions = []
    if cand:
        report = collision_report(
            pnl_after,
            scenarios.regimes,
            exposures=exposure_vectors(
                positions + cand, market, allocations={candidate_id: allocation}
            ),
            confidence=confidence,
        )
        collisions = [pair for pair in report.pairs if candidate_id in (pair.a, pair.b)]

    return PreviewResult(
        candidate_id=candidate_id,
        allocation=allocation,
        es_before=es_before,
        es_after=es_after,
        delta_pct=delta_pct,
        marginal=marginal,
        collisions=collisions,
        shock_replay=[],
    )


__all__ = ["preview_candidate"]

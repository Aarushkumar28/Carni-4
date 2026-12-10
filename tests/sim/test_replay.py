"""Replay causality, dated accounting, preview and cache behavior."""

import numpy as np

from guardian_risk.context import RiskCache, build_context
from guardian_risk.models import LadderLevel
from guardian_sim.replay import Replay


def test_replay_seeking_and_dated_shocks() -> None:
    replay = Replay(seed=42, k=120)
    assert replay._warm.dates[-1] < replay.path.dates[0]
    assert replay.path.preset.simulated
    first = replay.at(0)
    assert first.snapshot.report.simulated and first.simulated
    replay.clock.seek(15)
    selected = replay.current()
    replay.clock.seek(0)
    assert replay.current().snapshot.report == first.snapshot.report
    assert selected.market.ts > first.market.ts
    replay.finish()
    assert len(replay.daily.pnl["A"]) == len(replay.path)
    assert len(replay.collision.pairs) == 10
    assert replay.ticks[0].snapshot.ladder.level == LadderLevel.GREEN
    for preview in replay.previews():
        assert len(preview.shock_replay) == 3
        assert preview.es_before == replay.spike_tick.snapshot.report.es95
        for shock in preview.shock_replay:
            day = replay.daily.dates.index(shock.day)
            expected = -sum(replay.daily.pnl[s][day] for s in ("A", "B", "MANUAL"))
            assert np.isclose(shock.loss_without, expected)
            assert np.isclose(
                shock.loss_with, expected - replay.daily.pnl[preview.candidate_id][day]
            )


def test_cache_hits_repeat_and_misses_moved_market() -> None:
    replay = Replay(seed=42, k=60)
    tick = replay.at(0)
    cache = RiskCache()
    args = (tick.book, tick.market, 42)
    first = build_context(*args, scenarios=tick.snapshot.context.scenarios, cache=cache)
    second = build_context(*args, scenarios=tick.snapshot.context.scenarios, cache=cache)
    moved = tick.market.model_copy(
        update={"spot": {**tick.market.spot, "BTC": tick.market.spot["BTC"] * 1.1}}
    )
    third = build_context(tick.book, moved, 42, scenarios=first.scenarios, cache=cache)
    assert first.pnl is second.pnl
    assert cache.hits == 1 and cache.misses == 2
    assert not np.array_equal(first.pnl.values, third.pnl.values)


def test_future_changes_do_not_change_prior_ticks() -> None:
    first = Replay(seed=42, k=60)
    second = Replay(seed=42, k=60)
    second.path.spot["BTC"][10:] *= 2
    second.path.shocks[10:] *= 2
    assert first.at(3).snapshot.report == second.at(3).snapshot.report

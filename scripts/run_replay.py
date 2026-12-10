"""Headless SIMULATED replay; no external services or order execution."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np

from guardian_sim.market import list_presets
from guardian_sim.replay import Replay


def checkpoint(replay: Replay) -> dict[str, Any]:
    """Serialize computed results, retaining simulated provenance."""
    replay.finish()
    ticks = []
    transitions = []
    previous = None
    for tick in replay.ticks:
        level = tick.snapshot.ladder.level.value
        row = {
            "simulated": True,
            "index": tick.index,
            "ts": tick.market.ts.isoformat(),
            "es95": tick.snapshot.report.es95,
            "level": level,
            "elapsed_ms": tick.elapsed_ms,
        }
        ticks.append(row)
        if level != previous:
            transitions.append(row)
            previous = level
    returns = []
    for regime in ("calm", "normal", "stress"):
        mask = np.array([r == regime for r in replay.path.regimes])
        count = int(mask.sum())
        rho = (
            float(
                np.corrcoef(replay.path.returns["BTC"][mask], replay.path.returns["ETH"][mask])[
                    0, 1
                ]
            )
            if count >= 3
            else None
        )
        returns.append({"simulated": True, "regime": regime, "days": count, "rho": rho})
    elapsed = np.array([t.elapsed_ms for t in replay.ticks])
    return {
        "simulated": True,
        "preset": replay.path.preset.name,
        "seed": replay.seed,
        "k": replay.k,
        "budget": replay.budget,
        "ticks": ticks,
        "transitions": transitions,
        "returns": returns,
        "collision": replay.collision.model_dump(mode="json"),
        "previews": [p.model_dump(mode="json") for p in replay.previews()],
        "daily": {
            "simulated": True,
            "dates": [d.isoformat() for d in replay.daily.dates],
            "regimes": [r.value for r in replay.daily.regimes],
            "pnl": replay.daily.pnl,
        },
        "timings": {
            "simulated": True,
            "mean_ms": float(elapsed.mean()),
            "p95_ms": float(np.quantile(elapsed, 0.95)),
            "max_ms": float(elapsed.max()),
        },
        "cache": {"simulated": True, "hits": replay.cache.hits, "misses": replay.cache.misses},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preset", choices=list_presets(), default="calm_to_spike")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--k", type=int, default=3000)
    parser.add_argument("--json", type=Path)
    args = parser.parse_args()
    replay = Replay(args.preset, args.seed, args.k)
    print(f"SIMULATED {args.preset} seed={args.seed} K={args.k}")
    for index in range(replay.clock.length):
        tick = replay.at(index)
        print(
            f"SIMULATED {tick.market.ts.isoformat()} ES95={tick.snapshot.report.es95:.2f} "
            f"{tick.snapshot.ladder.level.value.upper()} {tick.elapsed_ms:.2f}ms"
        )
    report = checkpoint(replay)
    print("SIMULATED empirical collision: pair calm stress jump")
    for pair in replay.collision.pairs:
        print(f"{pair.a}/{pair.b} {pair.rho_calm:+.6f} {pair.rho_stress:+.6f} {pair.jump:+.6f}")
    for section in ("returns", "transitions", "previews", "timings", "cache"):
        print(f"SIMULATED {section}: {json.dumps(report[section])}")
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()

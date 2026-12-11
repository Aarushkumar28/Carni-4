"""Frozen replay adapter. Existing risk/sim code supplies every financial number."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from guardian_risk.models import Position
from guardian_risk.preview import preview_candidate
from guardian_sim.replay import Replay, ReplayTick


class Catalog:
    def __init__(
        self,
        preset: str = "calm_to_spike",
        seed: int = 42,
        k: int = 3000,
        artifact_path: Path | None = None,
    ) -> None:
        self.expected: dict[str, Any] | None = None
        if artifact_path is not None:
            raw = artifact_path.read_bytes()
            self.expected = json.loads(raw)
            if self.expected["simulated"] is not True:
                raise ValueError("artifact must be simulated")
            preset, seed, k = self.expected["preset"], self.expected["seed"], self.expected["k"]
            self.digest = hashlib.sha256(raw).hexdigest()
        else:
            self.digest = hashlib.sha256(f"p2-complete:{preset}:{seed}:{k}".encode()).hexdigest()
        self.replay = Replay(preset, seed, k)
        self.positions: dict[str, Position] = {}

    def tick(self, index: int) -> ReplayTick:
        tick = self.replay.at(index)
        if self.expected is not None:
            expected = self.expected["ticks"][index]
            if (
                tick.snapshot.report.es95 != expected["es95"]
                or tick.snapshot.ladder.level.value != expected["level"]
            ):
                raise ValueError("derived replay does not match frozen artifact")
        return tick

    def preview(self, index: int, candidate: str) -> dict[str, Any]:
        tick = self.tick(index)
        key = candidate.upper()
        if key not in tick.candidates:
            raise ValueError("candidate_unsupported")
        result = preview_candidate(
            tick.book,
            tick.candidates[key],
            tick.market,
            candidate_id=key,
            allocation=50_000,
            base=tick.snapshot.context,
        )
        data = result.model_dump(mode="json")
        self.replay.finish()
        retrospective = next(p for p in self.replay.previews(tick) if p.candidate_id == key)
        data["shock_replay"] = [x.model_dump(mode="json") for x in retrospective.shock_replay]
        data["model_limitation"] = key == "D"
        data["model_limitation_note"] = (
            "Static scenario engine cannot represent trend-following convexity"
            if key == "D"
            else ""
        )
        data["delta_usd"] = data["marginal"]
        return data

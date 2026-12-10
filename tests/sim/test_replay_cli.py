"""Headless replay exports only computed, labelled results."""

import json
import subprocess
from pathlib import Path


def test_cli_exports_simulated_ticks_and_checkpoint(tmp_path: Path) -> None:
    target = tmp_path / "replay.json"
    result = subprocess.run(
        [".venv/bin/python", "scripts/run_replay.py", "--k", "60", "--json", str(target)],
        capture_output=True,
        text=True,
        check=True,
    )
    report = json.loads(target.read_text())
    assert report["simulated"] is True
    assert report["n_scenarios"] == 127
    assert len(report["ticks"]) == 280
    assert all(t["simulated"] for t in report["ticks"])
    assert len(report["collision"]["pairs"]) == 10
    assert len(report["previews"]) == 2
    assert report["peak_exposure"]["es95"] > 0
    assert report["regime_baseline"] == "fixed initial annual volatility; not rolling"
    assert all(not pair["low_confidence"] for pair in report["collision_headlines"])
    assert all("n_calm" in pair and "jump_ci" in pair for pair in report["collision"]["pairs"])
    assert "SIMULATED" in result.stdout

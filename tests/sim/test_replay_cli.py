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
    assert len(report["ticks"]) == 280
    assert all(t["simulated"] for t in report["ticks"])
    assert len(report["collision"]["pairs"]) == 10
    assert len(report["previews"]) == 2
    assert "SIMULATED" in result.stdout

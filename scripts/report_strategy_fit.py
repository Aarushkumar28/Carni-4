"""Compare recorded Marketplace runs on the latest shared 30-day window."""

import argparse
import gzip
import json
import sqlite3
from contextlib import closing
from dataclasses import asdict
from pathlib import Path
from typing import Any

from guardian_api.intelligence import mark
from guardian_risk.return_comparison import aggregate
from guardian_risk.strategy_fit import portfolio_fit


def read_run(db: sqlite3.Connection, key: str) -> dict[str, Any]:
    row = db.execute("SELECT body FROM backtests WHERE id=?", (key,)).fetchone()
    if row is None:
        raise ValueError(f"Unknown recorded run {key}")
    run: dict[str, Any] = json.loads(gzip.decompress(row[0]))
    return run


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline")
    parser.add_argument("candidates", nargs="+")
    parser.add_argument("--database", type=Path, default=Path("data/market.db"))
    parser.add_argument("--capital", type=float, default=10000)
    args = parser.parse_args()
    with closing(sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        runs = [read_run(db, key) for key in [args.baseline, *args.candidates]]
    end = min(run["end"] for run in runs)
    sleeves = [
        (args.capital, aggregate([mark(row) for row in run["equity"]], 3600)) for run in runs
    ]
    book = {runs[0]["strategy"]["name"]: sleeves[0]}
    for run, sleeve in zip(runs[1:], sleeves[1:], strict=True):
        name = run["strategy"]["name"]
        fit = portfolio_fit(book, name, sleeve, as_of=end)
        print(
            json.dumps(
                dict(candidate=name, as_of=end, incremental_es=fit.incremental_es, **asdict(fit))
            )
        )


if __name__ == "__main__":
    main()

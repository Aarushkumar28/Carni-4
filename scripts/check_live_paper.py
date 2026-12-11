"""Opt-in, bounded public-feed smoke check using an isolated paper ledger."""

from __future__ import annotations

import argparse
import asyncio
import json
import time
from contextlib import suppress
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from guardian_api.historical_paper import PaperDesk
from guardian_api.live_paper import LiveFeed
from guardian_api.market_data import MarketStore, contract_from_payload
from guardian_api.paper_storage import STEP
from guardian_delta.live import SYMBOLS


async def demo(root: Path, timeout: float) -> None:
    paper = PaperDesk(MarketStore(root / "market.db"), root / "paper.db")
    paper.recover()
    feed = LiveFeed(paper, enabled=True)
    # Seed only a session cursor one closed interval behind. All prices come from Delta.
    with feed.history() as reader:
        contracts = {
            symbol: contract_from_payload(reader.product(symbol), symbol) for symbol in SYMBOLS
        }
    began = time.monotonic()
    session = paper.open_live(contracts, int(time.time()) - 2 * STEP)
    task = asyncio.create_task(feed.run())
    try:
        async with asyncio.timeout(timeout):
            while True:
                latest = paper.session()
                status = feed.status()
                if latest and latest["market"] and status["state"] == "connected":
                    rows = paper.account_history(session["id"])
                    print(
                        json.dumps(
                            {
                                "simulated": True,
                                "source": "Delta Exchange India public candle WebSocket and REST",
                                "elapsed_seconds": round(time.monotonic() - began, 3),
                                "started_at_utc": datetime.fromtimestamp(
                                    session["start"], UTC
                                ).isoformat(),
                                "accepted_pairs": len(rows),
                                "last_finalized_close_utc": datetime.fromtimestamp(
                                    latest["cursor"], UTC
                                ).isoformat(),
                                "latest_markets": latest["market"],
                                "reconciliation_error": rows[-1]["reconciliation_error"],
                                "feed_state": status["state"],
                            },
                            indent=2,
                        )
                    )
                    return
                await asyncio.sleep(0.25)
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--timeout", type=float, default=45, help="Seconds to allow the feed to connect"
    )
    args = parser.parse_args()
    with TemporaryDirectory(prefix="guardian-live-paper-") as path:
        asyncio.run(demo(Path(path), args.timeout))


if __name__ == "__main__":
    main()

# Guardian project status

Last oriented: 2026-12-10. Source commit: `abebc2c7ebcbd95ad03895fd01d11bfc9f65d488`;
tag `p1-complete` points to `90c1415578629746e67a524592d17ce6863db5ff`.
The source commit is one commit past that tag. This status file's own commit
will be the current HEAD once committed.

## Done

- Phase 0 scaffolding and Phase 1 deterministic risk engine, including empirical
  collision and cache validation, are committed.
- P2 has begun: seeded synthetic market paths, three presets, regime labels,
  interpolated market states and seven simulator tests are committed.
- Orientation checks: `make setup` and `make check` passed; 206 tests passed,
  with one Starlette deprecation warning. Risk package statement coverage was
  98% (1,300 of 1,333 statements) using coverage.py over the full test suite.

## Next

Await the user's go before further P2 work. Complete the market and strategy
simulation, replay clock and risk integration, empirical collision, shock
replay, tests, and checkpoint reporting within the requested P2 scope. Follow
tests-first, module commits and `make check` after each module.

## Open issues

- Scenario collision has little calm-to-stress jump; empirical replay P&L is
  needed to measure the regime effect without tuning the result.
- The existing market path only includes weekdays, while P2 specifies a weekend
  ETH strategy. Resolve this in P2 and record any resulting assumptions.
- The ETH IV skew uses a BTC recent-spot average, and intraday fractions can
  map to the same timestamp; examine these during P2.
- Delta L2 depth and published rate limits were unverified in the prior probe;
  Marketplace attribution remains unverified. Deployed URL is deferred to P7.
- Assumptions not yet in `docs/assumptions.md`: none adopted during orientation.

## Commands

- `make setup`, `make check`, `make dev`, `make replay`, `make seed`, `make demo`.
- In this sandbox, use `UV_CACHE_DIR=/tmp/guardian-uv-cache` and
  `npm_config_cache=/tmp/guardian-npm-cache` for setup and checks if the default
  user cache is not writable. Replay and seed remain P2 stubs.

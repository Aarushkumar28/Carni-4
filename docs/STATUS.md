# Guardian project status

Checkpoint: 2026-12-10. Latest source commit `20fdd33`; latest tag remains
`p1-complete` (`90c1415`). This document is committed immediately after that source
commit; use `git log -1` for its own commit. Working tree verified clean after commit.

## Done

P0/P1 are complete. P2 implementation is present, with acceptance gaps below.
The three generator fixes were tests-first and separately committed: `ee120f2`
(calendar days), `5f23d1d` (own-asset ETH skew), `7a300f3` (unique tick timestamps).
New modules provide costed option/perp fills, MANUAL exposure, deterministic
play/pause/seek/speed controls, causal risk snapshots/cache use, dated empirical
collision, candidate shock replay, headless output, seed export and golden tests.
`packages/risk` is unchanged. No parameters were tuned after measuring A/B.

## Validation

- `make setup` and `make check`: pass; 216 tests, one existing Starlette warning.
- Ten tests added since orientation, plus calendar-day assertions updated.
- Statement coverage over the full suite: risk 98% (1300/1333); sim 97%.
- Golden: seed 42, K=3000, 280 ticks, rtol=1e-7 and atol=1e-6.
- Both Compare presets run at K=3000: 180 ticks each, simulated analogues.
- Timestamp regression verifies strict ordering and a new market_signature each tick.
- Cache regression verifies repeat hits and repricing on price-only changes.
- Parameters, accounting and outcome limitations are recorded in assumptions.md.
- No unrecorded assumptions remain.

## Main checkpoint: SIMULATED calm_to_spike, seed 42, K=3000

BTC/ETH return correlation: calm 0.708689 (20 days), stress 0.820801 (48 days);
normal has only two days and is reported as unavailable. These are measured
returns; model shock correlation blends with volatility, not strategy P&L.

| Pair | Calm rho | Stress rho | Jump |
|---|---:|---:|---:|
| A/B | -0.333523 | -0.100692 | +0.232830 |
| A/C | +0.704268 | +0.979680 | +0.275411 |
| A/D | -0.409889 | +0.047819 | +0.457709 |
| A/MANUAL | -0.421865 | -0.091135 | +0.330730 |
| B/C | -0.143204 | -0.093789 | +0.049415 |
| B/D | -0.015896 | +0.147099 | +0.162995 |
| B/MANUAL | +0.391812 | -0.261007 | -0.652819 |
| C/D | -0.656716 | -0.027488 | +0.629228 |
| C/MANUAL | -0.046214 | -0.038777 | +0.007438 |
| D/MANUAL | +0.101913 | -0.567512 | -0.669426 |

Budget fixed from first tick: $2007.418265

| UTC timestamp | Ladder | ES95 ($) |
|---|---|---:|
| 2026-01-05T06:00:00+00:00 | GREEN | 1003.709132 |
| 2026-01-15T00:00:00+00:00 | AMBER | 1612.007519 |
| 2026-01-15T06:00:00+00:00 | GREEN | 1049.566403 |
| 2026-01-18T00:00:00+00:00 | AMBER | 1853.059362 |
| 2026-01-19T06:00:00+00:00 | GREEN | 1056.243511 |
| 2026-01-24T00:00:00+00:00 | AMBER | 1608.576210 |
| 2026-01-25T00:00:00+00:00 | RED | 2258.687811 |
| 2026-01-25T18:00:00+00:00 | AMBER | 1674.458465 |
| 2026-01-26T06:00:00+00:00 | GREEN | 778.348670 |
| 2026-01-30T06:00:00+00:00 | RED | 3410.090385 |

Spike-close base ES95 is zero. C marginal ES95 = 0; D = +2079.797566.
The zero-denominator percentage field cannot support a percentage claim here.

| Dated shock | Base loss ($) | With C ($) | With D ($) |
|---|---:|---:|---:|
| 2026-01-26 | 4471.231272 | 8797.179667 | 3561.240100 |
| 2026-01-28 | 2453.965848 | 4783.727379 | 3886.619580 |
| 2026-02-01 | 1764.920159 | 4638.153532 | -3392.746719 |

Per tick: mean 41.46 ms, p95 46.79 ms, max 86.84 ms.
Includes strategy work, snapshots and CI; first tick includes budget calibration.
Cache: 280 distinct-market misses, one repeated-base hit during calibration.
Timings are one local run, not a performance guarantee.

## Acceptance and next action

STOPPED at P2 checkpoint; await user direction before P3.

- A/B jump +0.232830 misses the >=0.3 target.
- C does not add more spike-close ES than D; the observed ordering is reversed.
- GREEN/AMBER/RED all occur, with hysteresis verified against risk policy, but
  short reversals remain around real rolls and market changes. No-flapping
  acceptance is not met; budget or replay parameters were not adjusted.
- Proposed wording: independent sellers can share substantial risk; measured
  stress correlation depends on trading schedules and the replay path.
- Do not call P2 fully accepted or tag p2-complete without a checkpoint decision.
- Existing open items: Delta L2/rate limits and Marketplace attribution unverified;
  deployment deferred to P7.

## Commands

- `make setup`, `make check`, `make dev`, `make demo`.
- `make replay`: full headless SIMULATED calm_to_spike checkpoint.
- `make seed`: exports `/tmp/guardian-replay-seed42.json`.
- `uv run python scripts/run_replay.py --preset volmageddon_2018`
- `uv run python scripts/run_replay.py --preset covid_march_2020`
- Optional CLI: `--seed`, `--k`, `--json PATH`.
- Sandbox cache overrides: `UV_CACHE_DIR=/tmp/guardian-uv-cache` and
  `npm_config_cache=/tmp/guardian-npm-cache`.
- Golden fixture is committed; full run JSON/log is regenerated via `make seed`.

# Guardian status — P1.1 / P2 measurement checkpoint

Date: 2026-12-10. Release tag: `p1.1` (created after this status commit).
Implementation commit: `a6a05b7`. The status commit is the tag target;
`git rev-parse p1.1` resolves its exact SHA. No P3 authorization is implied.

## Done and validation

- P0/P1 and P2 replay implementation exist. The approved additive risk review is implemented.
- Existing risk formulas/defaults and all existing market/strategy parameters are preserved.
- Tests-first, separate commits for coverage, collision intervals, dwell, replay integration,
  long_run, and reporting. Prior bootstrap-only golden retained for diagnosis.
- `make check`: 224 passed; lint/format/mypy/web lint/typecheck/build passed.
- Eight tests added since the prior 216-test checkpoint; existing assertions expanded.
- Risk-only coverage run: 189 passed; 1387/1422 statements, 98% coverage.
- Exact P1 checkpoint test: K=3000, seed 11, explicit fixture scenario set:
  ES95 12538.743697680819; rank 1 d-trend -15.312055358486534%;
  rank 2 c-btc-seller +46.5252061363011%.
- Replay K=3000 is PER SOURCE: 3000 bootstrap + 3000 stress-weighted + 7 grid = 6007.
- Every tick includes the full grid and has coverage_valid=True. ES retains its zero floor.
- Continuity tests cover A/C/D and weekend B. D is initialized from causal warm-up returns.
- Pair statistics use six-hour MTM changes and masks at both interval endpoints.
- Replay passes previous ladder, four-tick minimum downgrade dwell, and time in level.
- Tests verify no fast AMBER-to-GREEN reversal and RED by the peak-loss day at K=3000.
- All figures and artifacts below are SIMULATED. Assumptions are in assumptions.md.
- No unrecorded assumptions remain.

## (a) Diagnosis and scenario coverage before/after

The Jan 26 close is timestamped Jan 27 00:00 UTC. The old base had three live
positions (two A options plus MANUAL); B closed Monday by design. There was no
flat-book gap. The bootstrap had 2837 calm / 163 normal / 0 stress scenarios.
Its worst-5% average loss was -29.47774850105887, floored to ES95 zero, despite
maximum loss 321.75508853905785. No ES formula was changed.

Old Jan 26 06:00 ES 778.34867 was 38.8% of budget 2007.418265. AMBER exits below
70%, explaining GREEN. Previous ladder was already passed correctly; minimum
dwell was absent. Corrected initial scenario coverage changes the computed budget
to 2295.926270 (same formula: twice first ES). New spike-close ES is about $0.69.

Original daily correlations had n_calm=20, n_normal=2, n_stress=48 for EVERY pair,
including B flat days. Those headline measurements are superseded below.

| UTC timestamp | Old bootstrap ES95 ($) | Corrected mixed ES95 ($) | Ladder |
|---|---:|---:|---|
| 2026-01-24T00:00:00+00:00 | 1608.576210 | 1709.149318 | GREEN |
| 2026-01-24T06:00:00+00:00 | 1470.899319 | 1577.713073 | GREEN |
| 2026-01-24T12:00:00+00:00 | 1718.370027 | 1825.485667 | GREEN |
| 2026-01-24T18:00:00+00:00 | 1984.163233 | 2091.028589 | AMBER |
| 2026-01-25T00:00:00+00:00 | 2258.687811 | 2365.334031 | RED |
| 2026-01-25T06:00:00+00:00 | 2063.849185 | 2172.567666 | RED |
| 2026-01-25T12:00:00+00:00 | 1873.137010 | 1980.021266 | RED |
| 2026-01-25T18:00:00+00:00 | 1674.458465 | 1779.214681 | RED |
| 2026-01-26T00:00:00+00:00 | 1469.825003 | 1572.435333 | AMBER |
| 2026-01-26T06:00:00+00:00 | 778.348670 | 816.416255 | AMBER |
| 2026-01-26T12:00:00+00:00 | 517.322857 | 552.299209 | AMBER |
| 2026-01-26T18:00:00+00:00 | 244.951366 | 277.302397 | AMBER |
| 2026-01-27T00:00:00+00:00 | 0.000000 | 0.691185 | GREEN |
| 2026-01-27T06:00:00+00:00 | 1150.281396 | 1316.071376 | GREEN |
| 2026-01-27T12:00:00+00:00 | 1116.632059 | 1276.795735 | GREEN |
| 2026-01-27T18:00:00+00:00 | 1079.111528 | 1233.462928 | GREEN |

## (b) Six-hour overlap collision diagnostics

Method fixed before revised A/B measurement: 1000 seeded moving-block bootstrap
replicates, four-tick blocks, original clock resampled before overlap/regime
filtering, percentile 95% intervals. n is the overlap observation count, not an
effective independent sample size. Interpolated intraday paths are smooth.
LC means ANY regime has fewer than 30 observations or an interval is unavailable.
LC pairs are excluded from exported collision_headlines; numbers below are diagnostics.

### SIMULATED calm_to_spike

| Pair | n calm/normal/stress | Calm rho [95% CI] | Stress rho [95% CI] | Jump [95% CI] | Confidence |
|---|---|---|---|---|---|
| A/B | 33/0/77 | +0.025 [-0.237, +0.338] | -0.131 [-0.564, +0.319] | -0.156 [-0.685, +0.330] | LC |
| A/C | 80/7/192 | +0.692 [+0.195, +0.866] | +0.968 [+0.948, +0.982] | +0.276 [+0.103, +0.770] | LC |
| A/D | 80/7/192 | -0.347 [-0.583, +0.094] | +0.085 [-0.184, +0.294] | +0.432 [-0.100, +0.743] | LC |
| A/MANUAL | 80/7/192 | -0.294 [-0.553, +0.147] | -0.097 [-0.320, +0.200] | +0.196 [-0.301, +0.567] | LC |
| B/C | 33/0/77 | +0.029 [-0.510, +0.486] | -0.110 [-0.568, +0.394] | -0.139 [-0.829, +0.592] | LC |
| B/D | 33/0/77 | -0.118 [-0.613, +0.527] | +0.305 [-0.209, +0.637] | +0.422 [-0.366, +1.014] | LC |
| B/MANUAL | 33/0/77 | +0.345 [-0.168, +0.660] | -0.406 [-0.729, +0.128] | -0.751 [-1.213, -0.048] | LC |
| C/D | 80/7/192 | -0.544 [-0.757, -0.111] | +0.031 [-0.251, +0.271] | +0.575 [+0.073, +0.903] | LC |
| C/MANUAL | 80/7/192 | -0.087 [-0.495, +0.695] | -0.050 [-0.301, +0.265] | +0.037 [-0.804, +0.531] | LC |
| D/MANUAL | 80/7/192 | +0.063 [-0.588, +0.559] | -0.488 [-0.728, -0.175] | -0.551 [-1.111, +0.172] | LC |

### SIMULATED long_run

| Pair | n calm/normal/stress | Calm rho [95% CI] | Stress rho [95% CI] | Jump [95% CI] | Confidence |
|---|---|---|---|---|---|
| A/B | 80/19/132 | +0.275 [-0.005, +0.556] | +0.337 [+0.012, +0.598] | +0.063 [-0.375, +0.458] | LC |
| A/C | 212/51/336 | +0.993 [+0.830, +0.997] | +0.952 [+0.923, +0.972] | -0.041 [-0.070, +0.115] | eligible |
| A/D | 212/51/336 | -0.214 [-0.370, -0.006] | +0.084 [-0.114, +0.277] | +0.298 [+0.013, +0.552] | eligible |
| A/MANUAL | 212/51/336 | +0.173 [-0.074, +0.329] | -0.342 [-0.495, -0.169] | -0.515 [-0.741, -0.198] | eligible |
| B/C | 80/19/132 | +0.185 [-0.137, +0.488] | +0.323 [-0.037, +0.615] | +0.138 [-0.326, +0.585] | LC |
| B/D | 80/19/132 | -0.198 [-0.474, +0.150] | +0.178 [-0.133, +0.410] | +0.376 [-0.092, +0.742] | LC |
| B/MANUAL | 80/19/132 | +0.149 [-0.233, +0.472] | -0.541 [-0.742, -0.255] | -0.690 [-1.084, -0.240] | LC |
| C/D | 212/51/336 | -0.254 [-0.406, -0.099] | -0.016 [-0.207, +0.170] | +0.237 [-0.019, +0.494] | eligible |
| C/MANUAL | 212/51/336 | +0.209 [+0.010, +0.363] | -0.347 [-0.511, -0.165] | -0.556 [-0.801, -0.292] | eligible |
| D/MANUAL | 212/51/336 | -0.041 [-0.399, +0.266] | -0.037 [-0.354, +0.285] | +0.004 [-0.443, +0.492] | eligible |

## (c) Dated ladder transitions

All times UTC; upgrades remain immediate. Downgrades require existing bands and
at least four ticks since the most recent change. A direct GREEN-to-RED upgrade
is original P1 behavior and is preserved.

### calm_to_spike

| Timestamp | Level | ES95 ($) |
|---|---|---:|
| 2026-01-05T06:00:00+00:00 | GREEN | 1147.96 |
| 2026-01-18T00:00:00+00:00 | AMBER | 1962.15 |
| 2026-01-19T06:00:00+00:00 | GREEN | 1124.26 |
| 2026-01-24T18:00:00+00:00 | AMBER | 2091.03 |
| 2026-01-25T00:00:00+00:00 | RED | 2365.33 |
| 2026-01-26T00:00:00+00:00 | AMBER | 1572.44 |
| 2026-01-27T00:00:00+00:00 | GREEN | 0.69 |
| 2026-01-29T06:00:00+00:00 | RED | 2537.86 |

### long_run

| Timestamp | Level | ES95 ($) |
|---|---|---:|
| 2026-01-05T06:00:00+00:00 | GREEN | 1147.96 |
| 2026-01-18T00:00:00+00:00 | AMBER | 1962.15 |
| 2026-01-19T06:00:00+00:00 | GREEN | 1124.26 |
| 2026-01-24T18:00:00+00:00 | AMBER | 2091.03 |
| 2026-01-25T00:00:00+00:00 | RED | 2365.33 |
| 2026-01-26T00:00:00+00:00 | AMBER | 1572.44 |
| 2026-01-27T00:00:00+00:00 | GREEN | 0.69 |
| 2026-01-29T06:00:00+00:00 | RED | 2537.86 |
| 2026-04-01T12:00:00+00:00 | AMBER | 1816.88 |
| 2026-04-02T06:00:00+00:00 | RED | 2404.64 |
| 2026-05-11T12:00:00+00:00 | AMBER | 2059.30 |
| 2026-05-15T06:00:00+00:00 | RED | 3869.63 |

Demo reaches RED Jan 25 00:00, before peak net-loss day Jan 26.
Reduced K=120 did not satisfy that acceptance check; the checkpoint test uses
specified K=3000. No budget or scenario parameter was tuned to fix the low-K run.

## (d) C versus D at peak exposure and retrospective shocks

### calm_to_spike

Pre-spike maximum gross base underlying notional: $214827.06
at 2026-01-11T00:00:00+00:00; base ES95 $1210.797044. Selection spans the entire pre-spike
prefix, not the spike close. It is non-flat.

| Candidate | ES95 change ($) | Change (%) |
|---|---:|---:|
| C | +2080.460851 | +171.8257% |
| D | +1883.317191 | +155.5436% |

Net daily P&L shock replay (fees and slippage included):

| Day | Candidate | Base loss ($) | Loss with ($) | Change ($) | Change (%) |
|---|---|---:|---:|---:|---:|
| 2026-01-26 | C | 4471.23 | 8797.18 | +4325.95 | +96.75% |
| 2026-01-28 | C | 2453.97 | 4783.73 | +2329.76 | +94.94% |
| 2026-02-01 | C | 1764.92 | 4638.15 | +2873.23 | +162.80% |
| 2026-01-26 | D | 4471.23 | 3561.24 | -909.99 | -20.35% |
| 2026-01-28 | D | 2453.97 | 3886.62 | +1432.65 | +58.38% |
| 2026-02-01 | D | 1764.92 | -3392.75 | -5157.67 | -292.23% |
### long_run

Pre-spike maximum gross base underlying notional: $214827.06
at 2026-01-11T00:00:00+00:00; base ES95 $1210.797044. Selection spans the entire pre-spike
prefix, not the spike close. It is non-flat.

| Candidate | ES95 change ($) | Change (%) |
|---|---:|---:|
| C | +2080.460851 | +171.8257% |
| D | +1883.317191 | +155.5436% |

Net daily P&L shock replay (fees and slippage included):

| Day | Candidate | Base loss ($) | Loss with ($) | Change ($) | Change (%) |
|---|---|---:|---:|---:|---:|
| 2026-05-07 | C | 4802.32 | 8477.80 | +3675.48 | +76.54% |
| 2026-01-26 | C | 4471.23 | 8797.18 | +4325.95 | +96.75% |
| 2026-05-08 | C | 4152.33 | 6624.81 | +2472.48 | +59.54% |
| 2026-05-07 | D | 4802.32 | -441.97 | -5244.30 | -109.20% |
| 2026-01-26 | D | 4471.23 | 3561.24 | -909.99 | -20.35% |
| 2026-05-08 | D | 4152.33 | 13697.48 | +9545.15 | +229.87% |

D is a lagged directional trend strategy, not a guaranteed hedge. It adds loss
on some shock days; on long_run May 8 it adds more loss than C. Do not claim
universal risk reduction.

## (e) Regime shares and labeller limitation

| Preset | Calm | Normal | Stress | Stress episodes |
|---|---:|---:|---:|---:|
| calm_to_spike | 28.57% | 2.86% | 68.57% | 1 |
| long_run | 35.33% | 8.67% | 56.00% | 3 |

The labeller uses a FIXED initial-volatility baseline, NOT a rolling baseline.
Demo is stress-labelled on 48 of 49 days from its spike onward. The requested
rolling-baseline confirmation therefore fails. No thresholds or existing model
parameters were changed. long_run uses three explicit 50-day volatility-state
resets and unchanged per-episode parameters, with continuous price paths.

## (f) Timings

Per-tick times include strategy work, risk snapshot and CI; collision bootstrap
is measured separately. These are observational local timings and vary with host load.

| Preset | Mean tick ms | p95 ms | Max ms | Collision table ms |
|---|---:|---:|---:|---:|
| calm_to_spike | 83.98 | 100.90 | 233.51 | 144.76 |
| long_run | 100.75 | 148.69 | 328.53 | 253.51 |

## Next and open issues

STOP at the requested checkpoint; await user direction. No P3 work started.

- Rolling regime baseline is absent; existing labels remain sticky after the demo spike.
- Demo correlations and B long_run pairs remain LC by the predetermined rule.
- Block intervals from smooth simulated ticks are exploratory, not empirical market evidence.
- ES can still be zero for a live book; coverage validity is a separate structural diagnostic.
- Existing Delta L2 depth/rate limits and Marketplace attribution remain unverified.
- Deployment remains deferred to P7.

## Key commands

- `make setup`, `make check`, `make replay`, `make seed`, `make demo`.
- `uv run python scripts/run_replay.py --json /tmp/guardian-p11-calm-to-spike.json`
- `uv run python scripts/run_replay.py --preset long_run --json /tmp/guardian-p11-long-run.json`
- `uv run pytest tests/risk/test_additive_coverage.py` reproduces the exact P1 checkpoint.
- Seed export remains `/tmp/guardian-replay-seed42.json` via `make seed`.
- Sandbox cache overrides: `UV_CACHE_DIR=/tmp/guardian-uv-cache` and
  `npm_config_cache=/tmp/guardian-npm-cache`.
- Tag inspection: `git show p1.1 --stat`; before/after goldens are committed.

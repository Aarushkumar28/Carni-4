# Guardian status — final P2 checkpoint

2026-12-11. Implementation commit `c63104e`; final documentation/tag commit follows.
Tag `p2-complete` is created after final review. P1.1 remains unchanged.

## Done / checks

- Direct Claude review loop is operational in the existing project conversation.
- Registered EWMA labels, diagnostic warnings, live-expiry guard, E, day-based
  empirical statistics, structural output, peak/spike ranking and full report implemented.
- Tests first; separate commits. `make check`: 229 passed, one existing Starlette warning;
  ruff, strict mypy, web lint/typecheck/build passed. Risk code unchanged from p1.1.
- P1 exact regression remains 12538.743697680819 / D -15.3120553585% / C +46.5252061363%.
- Five tests added since 224-test checkpoint. Existing assertions updated for new definitions.
- Risk coverage last measured at p1.1: 98%; no risk source changed in this pass.
- Every artifact below is SIMULATED, seed42, K3000 per source (6007 total scenarios).
- No threshold/market/strategy fitting after measurement. No unrecorded assumptions.

## Important limitations / next

- RED is late in the demo. No successful early-intervention claim is supported.
- Structural A/B overlap is low. Do not claim high A/B overlap or empirical jump.
- E reduces peak ES but adds spike-close ES; C can reduce spike-close ES.
- Empirical B pairs are low confidence even in long_run. Demo all pairs are LC.
- Very high simulated IV remains a known model limitation. No numerical Dec8 IV range
  is available; fresh public testnet probe failed DNS. No calibration was done.
- The ES-drop warning is a diagnostic, not an ES floor; zero ES can be legitimate.
- Existing legacy scripts/run_replay.py contains stale measurement metadata; it was
  outside simulator-only scope. Use the canonical package CLI below. Fix wrapper in
  a separately authorized integration pass; do not present its old baseline label.
- P3 has NOT started. Stop at requested checkpoint pending user direction.

## Commands

`UV_CACHE_DIR=/tmp/guardian-uv-cache make check`

`uv run python -m guardian_sim.report --json /tmp/guardian-p2-final-demo.json`

`uv run python -m guardian_sim.report --preset long_run --json /tmp/guardian-p2-final-long.json`

`make setup`, `make demo` remain existing workspace commands.
Legacy `make replay`/`make seed` route through the historical wrapper noted above.

## Expiry / ES diagnosis

The original Jan27 00:00 options had 6.25 days remaining, positive time value,
and a two-day horizon. They were not expired. New rules preserve every captured
option for at least horizon plus six hours (2.25 days), with atomic rolls.
The full revised replay has an ES203.62->0 drop at Jan28 12->18 UTC despite
identical positions and scenarios. Gross changes +0.6819%, life6.75->6.5days,
BTC IV1.8073->1.9711; raw tail mean -76.31. Existing zero floor is retained.
Review approved a diagnostic instead of the false continuity invariant. The
old RED-before-peak fixture assertion is replaced by explicit signed lead time.

## Final measured checkpoint

## calm_to_spike — SIMULATED

### Regimes and IV

| Calm | Normal | Stress |
|---:|---:|---:|
| 30.00% | 35.71% | 34.29% |

Registered baseline: EWMA half-life 1d; prior-30d rolling median; 14d warm-up.

IV is annualized fraction; min/median/max:

| Regime | Underlying | Min | Median | Max |
|---|---|---:|---:|---:|
| calm | BTC | 0.3267 | 0.6491 | 2.0336 |
| calm | ETH | 0.4678 | 0.7398 | 1.5826 |
| normal | BTC | 0.3262 | 1.2823 | 2.1349 |
| normal | ETH | 0.4822 | 0.9196 | 1.9489 |
| stress | BTC | 0.3542 | 1.3904 | 2.2748 |
| stress | ETH | 0.4949 | 1.2348 | 1.8914 |

### ES95, Jan24–27 UTC

| Timestamp | ES95 ($) | Level |
|---|---:|---|
| 2026-01-24T00:00:00+00:00 | 1815.659202 | GREEN |
| 2026-01-24T06:00:00+00:00 | 1555.773375 | GREEN |
| 2026-01-24T12:00:00+00:00 | 1769.506074 | GREEN |
| 2026-01-24T18:00:00+00:00 | 1999.731824 | GREEN |
| 2026-01-25T00:00:00+00:00 | 2237.502999 | GREEN |
| 2026-01-25T06:00:00+00:00 | 2046.019616 | GREEN |
| 2026-01-25T12:00:00+00:00 | 1845.395635 | GREEN |
| 2026-01-25T18:00:00+00:00 | 1634.791540 | GREEN |
| 2026-01-26T00:00:00+00:00 | 1488.625823 | GREEN |
| 2026-01-26T06:00:00+00:00 | 1088.639045 | GREEN |
| 2026-01-26T12:00:00+00:00 | 796.724313 | GREEN |
| 2026-01-26T18:00:00+00:00 | 499.795724 | GREEN |
| 2026-01-27T00:00:00+00:00 | 206.712905 | GREEN |
| 2026-01-27T06:00:00+00:00 | 925.098773 | GREEN |
| 2026-01-27T12:00:00+00:00 | 920.479169 | GREEN |
| 2026-01-27T18:00:00+00:00 | 912.400563 | GREEN |

### Rankings and candidate costs

peak: 2026-01-11T00:00:00+00:00; base ES $1607.645939.

| Rank | Candidate | Change ($) | Change (%) | ES after ($) |
|---:|---|---:|---:|---:|
| 1 | E | -161.417698 | -10.0406% | 1446.228241 |
| 2 | D | +2392.634580 | +148.8285% | 4000.280519 |
| 3 | C | +2565.387084 | +159.5741% | 4173.033023 |

E open premium $1654.48; theta/day $-82.93.

spike: 2026-01-27T00:00:00+00:00; base ES $206.712905.

| Rank | Candidate | Change ($) | Change (%) | ES after ($) |
|---:|---|---:|---:|---:|
| 1 | C | -206.712905 | -100.0000% | 0.000000 |
| 2 | E | +232.942415 | +112.6889% | 439.655320 |
| 3 | D | +2244.043777 | +1085.5848% | 2450.756683 |

E open premium $2404.91; theta/day $-281.08.

E cumulative gross premiums paid across rolls: $39558.47 (not net P&L).

path-dependent; static scenario engine cannot represent trend-following convexity; not a hedge.

Net dated shock replay (same days at both ranking points):

| Day | Candidate | Base loss ($) | With candidate ($) | Change ($) | Change (%) |
|---|---|---:|---:|---:|---:|
| 2026-01-26 | E | 4471.23 | -418.88 | -4890.11 | -109.37% |
| 2026-01-28 | E | 2453.97 | -667.62 | -3121.59 | -127.21% |
| 2026-02-01 | E | 1764.92 | -1828.95 | -3593.87 | -203.63% |
| 2026-01-26 | D | 4471.23 | 3561.24 | -909.99 | -20.35% |
| 2026-01-28 | D | 2453.97 | 3886.62 | +1432.65 | +58.38% |
| 2026-02-01 | D | 1764.92 | -3392.75 | -5157.67 | -292.23% |
| 2026-01-26 | C | 4471.23 | 8797.18 | +4325.95 | +96.75% |
| 2026-01-28 | C | 2453.97 | 4783.73 | +2329.76 | +94.94% |
| 2026-02-01 | C | 1764.92 | 4638.15 | +2873.23 | +162.80% |

### Empirical correlations — n in full overlap days

Two-day block bootstrap, seeded, 1000 replicates; low confidence if ANY regime
has fewer than 30 days. LC rows are diagnostic only, excluded from headlines.

| Pair | n calm/normal/stress days | Calm rho [95% CI] | Stress rho [95% CI] | Jump [95% CI] | LC |
|---|---|---|---|---|---|
| A/B | 8/4/8 | -0.812 [-0.978,+0.271] | -0.454 [-0.997,+0.791] | +0.358 [-0.792,+1.491] | True |
| A/C | 20/25/24 | +0.983 [+0.944,+0.996] | +0.976 [+0.931,+0.993] | -0.006 [-0.054,+0.033] | True |
| A/D | 20/25/24 | -0.058 [-0.533,+0.452] | -0.019 [-0.516,+0.413] | +0.039 [-0.687,+0.741] | True |
| A/E | 20/25/24 | -0.913 [-0.985,-0.671] | -0.935 [-0.981,-0.859] | -0.022 [-0.258,+0.082] | True |
| A/MANUAL | 20/25/24 | +0.059 [-0.382,+0.468] | -0.033 [-0.425,+0.449] | -0.092 [-0.743,+0.522] | True |
| B/C | 8/4/8 | -0.817 [-0.964,+0.632] | -0.447 [-0.991,+0.777] | +0.370 [-1.170,+1.516] | True |
| B/D | 8/4/8 | -0.249 [-0.966,+0.584] | +0.245 [-0.991,+0.971] | +0.494 [-1.093,+1.551] | True |
| B/E | 8/4/8 | +0.581 [-0.830,+0.956] | +0.445 [-0.849,+0.995] | -0.135 [-1.533,+1.370] | True |
| B/MANUAL | 8/4/8 | +0.442 [-0.312,+0.981] | -0.476 [-0.980,+0.894] | -0.918 [-1.694,+0.495] | True |
| C/D | 20/25/24 | -0.164 [-0.561,+0.322] | -0.063 [-0.541,+0.407] | +0.101 [-0.614,+0.804] | True |
| C/E | 20/25/24 | -0.940 [-0.988,-0.786] | -0.962 [-0.993,-0.926] | -0.022 [-0.179,+0.039] | True |
| C/MANUAL | 20/25/24 | +0.101 [-0.310,+0.501] | -0.006 [-0.478,+0.535] | -0.107 [-0.799,+0.505] | True |
| D/E | 20/25/24 | +0.259 [-0.143,+0.660] | +0.202 [-0.255,+0.635] | -0.057 [-0.706,+0.491] | True |
| D/MANUAL | 20/25/24 | -0.510 [-0.954,+0.089] | -0.730 [-0.936,-0.121] | -0.220 [-0.894,+0.523] | True |
| E/MANUAL | 20/25/24 | -0.000 [-0.512,+0.485] | -0.010 [-0.520,+0.491] | -0.010 [-0.681,+0.718] | True |

### Structural scenario correlations at peak

Observed n in days = N/A. Hypothetical two-day scenarios are not independent observed days.
Source history-day counts: {'calm': 32, 'normal': 25, 'stress': 8}.

| Pair | Calm rho | Stress rho | Jump | Cosine | Score | Observed days |
|---|---:|---:|---:|---:|---:|---|
| A/B | +0.1595 | +0.0795 | -0.0800 | +0.0000 | 0.0876 | N/A |
| A/C | +0.9878 | +0.9870 | -0.0008 | +0.9953 | 0.9889 | N/A |
| A/D | -0.9053 | -0.8630 | +0.0423 | -0.9680 | 0.0000 | N/A |
| A/MANUAL | -0.9053 | -0.8630 | +0.0423 | -0.9680 | 0.0000 | N/A |
| B/C | +0.1497 | +0.0465 | -0.1032 | +0.0000 | 0.0682 | N/A |
| B/D | -0.0928 | +0.0987 | +0.1914 | +0.0000 | 0.0493 | N/A |
| B/MANUAL | -0.0928 | +0.0987 | +0.1914 | +0.0000 | 0.0493 | N/A |
| C/D | -0.9559 | -0.9317 | +0.0242 | -0.9878 | 0.0000 | N/A |
| C/MANUAL | -0.9559 | -0.9317 | +0.0242 | -0.9878 | 0.0000 | N/A |
| D/MANUAL | +1.0000 | +1.0000 | +0.0000 | +1.0000 | 1.0000 | N/A |

### Ladder transitions and lead time

| UTC timestamp | Level | ES95 ($) |
|---|---|---:|
| 2026-01-05T06:00:00+00:00 | GREEN | 1599.71 |
| 2026-01-30T06:00:00+00:00 | RED | 4331.69 |
| 2026-02-02T12:00:00+00:00 | AMBER | 2763.03 |
| 2026-02-03T06:00:00+00:00 | RED | 3576.99 |
| 2026-02-06T00:00:00+00:00 | AMBER | 2759.20 |
| 2026-02-06T06:00:00+00:00 | RED | 4988.67 |
| 2026-02-19T06:00:00+00:00 | AMBER | 2517.05 |
| 2026-02-20T06:00:00+00:00 | RED | 5150.98 |
| 2026-02-25T18:00:00+00:00 | AMBER | 2704.16 |
| 2026-02-26T06:00:00+00:00 | RED | 3258.51 |

Lead time refers to FIRST exact state versus GLOBAL peak-loss CLOSE, not event-specific prediction.

```json
{
  "simulated": true,
  "peak_loss_day": "2026-01-26",
  "peak_loss_close": "2026-01-27T00:00:00+00:00",
  "amber": {
    "ts": "2026-02-02T12:00:00+00:00",
    "hours_before_peak_close": -156.0
  },
  "red": {
    "ts": "2026-01-30T06:00:00+00:00",
    "hours_before_peak_close": -78.0
  }
}
```

### Diagnostics (never suppressed)

```json
[
  {
    "simulated": true,
    "index": 94,
    "ts": "2026-01-28T18:00:00+00:00",
    "kind": "ES_DROP_DIAGNOSTIC",
    "previous_es95": 203.61891099937498,
    "current_es95": 0.0,
    "raw_tail_mean": -76.312756697144,
    "gross_change_pct": 0.0068187138597493036,
    "iv_change": {
      "BTC": 0.16382419454200092,
      "ETH": 0.20490913416540524
    },
    "remaining_life_days": {
      "previous": [
        6.75,
        6.75
      ],
      "current": [
        6.5,
        6.5
      ]
    },
    "coverage_valid": true,
    "current_book_previous_market_es95": 203.61891099937498,
    "current_book_current_market_es95": 0.0,
    "counterfactual_note": "same current book/scenarios; previous vs current market includes time and price changes"
  }
]
```

### Observational local timings

```json
{
  "simulated": true,
  "mean_ms": 87.35368555654921,
  "p95_ms": 93.546858317859,
  "max_ms": 281.1142499849666
}
```

## long_run — SIMULATED

### Regimes and IV

| Calm | Normal | Stress |
|---:|---:|---:|
| 36.67% | 23.33% | 40.00% |

Registered baseline: EWMA half-life 1d; prior-30d rolling median; 14d warm-up.

IV is annualized fraction; min/median/max:

| Regime | Underlying | Min | Median | Max |
|---|---|---:|---:|---:|
| calm | BTC | 0.3267 | 0.4680 | 2.4015 |
| calm | ETH | 0.3837 | 0.5735 | 1.6615 |
| normal | BTC | 0.3262 | 1.3064 | 3.0000 |
| normal | ETH | 0.4308 | 0.9210 | 1.9489 |
| stress | BTC | 0.3542 | 1.7329 | 3.0000 |
| stress | ETH | 0.4949 | 1.2972 | 2.0433 |

### ES95, Jan24–27 UTC

| Timestamp | ES95 ($) | Level |
|---|---:|---|
| 2026-01-24T00:00:00+00:00 | 1815.659202 | GREEN |
| 2026-01-24T06:00:00+00:00 | 1555.773375 | GREEN |
| 2026-01-24T12:00:00+00:00 | 1769.506074 | GREEN |
| 2026-01-24T18:00:00+00:00 | 1999.731824 | GREEN |
| 2026-01-25T00:00:00+00:00 | 2237.502999 | GREEN |
| 2026-01-25T06:00:00+00:00 | 2046.019616 | GREEN |
| 2026-01-25T12:00:00+00:00 | 1845.395635 | GREEN |
| 2026-01-25T18:00:00+00:00 | 1634.791540 | GREEN |
| 2026-01-26T00:00:00+00:00 | 1488.625823 | GREEN |
| 2026-01-26T06:00:00+00:00 | 1088.639045 | GREEN |
| 2026-01-26T12:00:00+00:00 | 796.724313 | GREEN |
| 2026-01-26T18:00:00+00:00 | 499.795724 | GREEN |
| 2026-01-27T00:00:00+00:00 | 206.712905 | GREEN |
| 2026-01-27T06:00:00+00:00 | 925.098773 | GREEN |
| 2026-01-27T12:00:00+00:00 | 920.479169 | GREEN |
| 2026-01-27T18:00:00+00:00 | 912.400563 | GREEN |

### Rankings and candidate costs

peak: 2026-01-11T00:00:00+00:00; base ES $1607.645939.

| Rank | Candidate | Change ($) | Change (%) | ES after ($) |
|---:|---|---:|---:|---:|
| 1 | E | -161.417698 | -10.0406% | 1446.228241 |
| 2 | D | +2392.634580 | +148.8285% | 4000.280519 |
| 3 | C | +2565.387084 | +159.5741% | 4173.033023 |

E open premium $1654.48; theta/day $-82.93.

spike: 2026-01-27T00:00:00+00:00; base ES $206.712905.

| Rank | Candidate | Change ($) | Change (%) | ES after ($) |
|---:|---|---:|---:|---:|
| 1 | C | -206.712905 | -100.0000% | 0.000000 |
| 2 | E | +232.942415 | +112.6889% | 439.655320 |
| 3 | D | +2244.043777 | +1085.5848% | 2450.756683 |

E open premium $2404.91; theta/day $-281.08.

E cumulative gross premiums paid across rolls: $103763.31 (not net P&L).

path-dependent; static scenario engine cannot represent trend-following convexity; not a hedge.

Net dated shock replay (same days at both ranking points):

| Day | Candidate | Base loss ($) | With candidate ($) | Change ($) | Change (%) |
|---|---|---:|---:|---:|---:|
| 2026-05-07 | E | 4802.32 | 359.70 | -4442.62 | -92.51% |
| 2026-01-26 | E | 4471.23 | -418.88 | -4890.11 | -109.37% |
| 2026-05-08 | E | 4152.33 | 2146.05 | -2006.28 | -48.32% |
| 2026-05-07 | D | 4802.32 | -441.97 | -5244.30 | -109.20% |
| 2026-01-26 | D | 4471.23 | 3561.24 | -909.99 | -20.35% |
| 2026-05-08 | D | 4152.33 | 13697.48 | +9545.15 | +229.87% |
| 2026-05-07 | C | 4802.32 | 8477.80 | +3675.48 | +76.54% |
| 2026-01-26 | C | 4471.23 | 8797.18 | +4325.95 | +96.75% |
| 2026-05-08 | C | 4152.33 | 6624.81 | +2472.48 | +59.54% |

### Empirical correlations — n in full overlap days

Two-day block bootstrap, seeded, 1000 replicates; low confidence if ANY regime
has fewer than 30 days. LC rows are diagnostic only, excluded from headlines.

| Pair | n calm/normal/stress days | Calm rho [95% CI] | Stress rho [95% CI] | Jump [95% CI] | LC |
|---|---|---|---|---|---|
| A/B | 15/7/20 | +0.004 [-0.398,+0.499] | -0.075 [-0.413,+0.399] | -0.079 [-0.660,+0.517] | True |
| A/C | 54/35/60 | +0.996 [+0.985,+0.999] | +0.967 [+0.942,+0.984] | -0.029 [-0.054,-0.008] | False |
| A/D | 54/35/60 | -0.477 [-0.780,-0.071] | +0.075 [-0.281,+0.419] | +0.552 [-0.034,+1.040] | False |
| A/E | 54/35/60 | -0.986 [-0.995,-0.953] | -0.837 [-0.930,-0.735] | +0.149 [+0.049,+0.252] | False |
| A/MANUAL | 54/35/60 | +0.328 [-0.210,+0.717] | -0.450 [-0.652,-0.173] | -0.778 [-1.262,-0.165] | False |
| B/C | 15/7/20 | +0.081 [-0.299,+0.578] | -0.036 [-0.409,+0.432] | -0.118 [-0.715,+0.508] | True |
| B/D | 15/7/20 | -0.275 [-0.705,+0.061] | -0.162 [-0.750,+0.392] | +0.114 [-0.548,+0.806] | True |
| B/E | 15/7/20 | -0.210 [-0.696,+0.157] | +0.108 [-0.446,+0.535] | +0.318 [-0.358,+0.967] | True |
| B/MANUAL | 15/7/20 | +0.128 [-0.324,+0.641] | -0.527 [-0.873,+0.010] | -0.655 [-1.310,+0.032] | True |
| C/D | 54/35/60 | -0.473 [-0.788,-0.055] | -0.058 [-0.398,+0.309] | +0.415 [-0.148,+0.908] | False |
| C/E | 54/35/60 | -0.990 [-0.996,-0.964] | -0.906 [-0.954,-0.854] | +0.084 [+0.029,+0.135] | False |
| C/MANUAL | 54/35/60 | +0.365 [-0.143,+0.737] | -0.471 [-0.700,-0.166] | -0.836 [-1.303,-0.233] | False |
| D/E | 54/35/60 | +0.494 [+0.094,+0.802] | +0.303 [-0.069,+0.593] | -0.190 [-0.685,+0.293] | False |
| D/MANUAL | 54/35/60 | -0.310 [-0.839,+0.426] | +0.041 [-0.508,+0.501] | +0.351 [-0.635,+1.043] | False |
| E/MANUAL | 54/35/60 | -0.352 [-0.721,+0.153] | +0.462 [+0.100,+0.712] | +0.815 [+0.156,+1.269] | False |

### Structural scenario correlations at peak

Observed n in days = N/A. Hypothetical two-day scenarios are not independent observed days.
Source history-day counts: {'calm': 32, 'normal': 25, 'stress': 8}.

| Pair | Calm rho | Stress rho | Jump | Cosine | Score | Observed days |
|---|---:|---:|---:|---:|---:|---|
| A/B | +0.1595 | +0.0795 | -0.0800 | +0.0000 | 0.0876 | N/A |
| A/C | +0.9878 | +0.9870 | -0.0008 | +0.9953 | 0.9889 | N/A |
| A/D | -0.9053 | -0.8630 | +0.0423 | -0.9680 | 0.0000 | N/A |
| A/MANUAL | -0.9053 | -0.8630 | +0.0423 | -0.9680 | 0.0000 | N/A |
| B/C | +0.1497 | +0.0465 | -0.1032 | +0.0000 | 0.0682 | N/A |
| B/D | -0.0928 | +0.0987 | +0.1914 | +0.0000 | 0.0493 | N/A |
| B/MANUAL | -0.0928 | +0.0987 | +0.1914 | +0.0000 | 0.0493 | N/A |
| C/D | -0.9559 | -0.9317 | +0.0242 | -0.9878 | 0.0000 | N/A |
| C/MANUAL | -0.9559 | -0.9317 | +0.0242 | -0.9878 | 0.0000 | N/A |
| D/MANUAL | +1.0000 | +1.0000 | +0.0000 | +1.0000 | 1.0000 | N/A |

### Ladder transitions and lead time

| UTC timestamp | Level | ES95 ($) |
|---|---|---:|
| 2026-01-05T06:00:00+00:00 | GREEN | 1599.71 |
| 2026-01-30T06:00:00+00:00 | RED | 4331.69 |
| 2026-02-02T12:00:00+00:00 | AMBER | 2763.03 |
| 2026-02-03T06:00:00+00:00 | RED | 3576.99 |
| 2026-02-06T00:00:00+00:00 | AMBER | 2759.20 |
| 2026-02-06T06:00:00+00:00 | RED | 4988.67 |
| 2026-02-19T06:00:00+00:00 | AMBER | 2517.05 |
| 2026-02-20T06:00:00+00:00 | RED | 5150.98 |
| 2026-04-01T06:00:00+00:00 | AMBER | 2240.78 |
| 2026-04-03T06:00:00+00:00 | RED | 4204.65 |
| 2026-04-14T00:00:00+00:00 | AMBER | 2719.41 |
| 2026-04-15T06:00:00+00:00 | RED | 3483.81 |
| 2026-05-08T00:00:00+00:00 | AMBER | 2619.50 |
| 2026-05-08T06:00:00+00:00 | RED | 3238.25 |
| 2026-05-11T06:00:00+00:00 | AMBER | 2022.48 |
| 2026-05-12T06:00:00+00:00 | GREEN | 1827.69 |
| 2026-05-15T06:00:00+00:00 | RED | 3679.83 |
| 2026-05-18T06:00:00+00:00 | AMBER | 2296.62 |
| 2026-05-18T18:00:00+00:00 | RED | 3556.86 |
| 2026-05-28T12:00:00+00:00 | AMBER | 2841.71 |
| 2026-05-29T00:00:00+00:00 | RED | 3562.32 |

Lead time refers to FIRST exact state versus GLOBAL peak-loss CLOSE, not event-specific prediction.

```json
{
  "simulated": true,
  "peak_loss_day": "2026-05-07",
  "peak_loss_close": "2026-05-08T00:00:00+00:00",
  "amber": {
    "ts": "2026-02-02T12:00:00+00:00",
    "hours_before_peak_close": 2268.0
  },
  "red": {
    "ts": "2026-01-30T06:00:00+00:00",
    "hours_before_peak_close": 2346.0
  }
}
```

### Diagnostics (never suppressed)

```json
[
  {
    "simulated": true,
    "index": 94,
    "ts": "2026-01-28T18:00:00+00:00",
    "kind": "ES_DROP_DIAGNOSTIC",
    "previous_es95": 203.61891099937498,
    "current_es95": 0.0,
    "raw_tail_mean": -76.312756697144,
    "gross_change_pct": 0.0068187138597493036,
    "iv_change": {
      "BTC": 0.16382419454200092,
      "ETH": 0.20490913416540524
    },
    "remaining_life_days": {
      "previous": [
        6.75,
        6.75
      ],
      "current": [
        6.5,
        6.5
      ]
    },
    "coverage_valid": true,
    "current_book_previous_market_es95": 203.61891099937498,
    "current_book_current_market_es95": 0.0,
    "counterfactual_note": "same current book/scenarios; previous vs current market includes time and price changes"
  }
]
```

### Observational local timings

```json
{
  "simulated": true,
  "mean_ms": 88.94190215942217,
  "p95_ms": 95.29364438640187,
  "max_ms": 177.21887500374578
}
```

## Final review disposition

Claude's existing project chat received the measured checkpoint and visibly agreed
on 2026-12-11 to tag p2-complete, record the gaps, and freeze the simulator. Its
prose reused an older A/C stress value; the tables above contain the final computed
values (.99562048 calm / .96704708 stress on long_run), which take precedence.
The browser window became unavailable after that visible freeze agreement; no
claim is made that a subsequent final notification was sent. P3/P4 were not started.

The review loop completed: scoped proposal -> implementation -> failing/passing
tests -> measured evidence -> reviewer feedback -> corrected assumptions/freeze.
No further market/strategy calibration or risk changes were made.

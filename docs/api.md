# P3 local simulated API

This API serves a single demo user and a single worker. All results, decisions and
orders are **simulated**. Nothing connects to Delta or forwards a Gate signal.
Default enforcement is `suggest`. The management endpoints have no user
authentication in this local phase; bind to loopback (`127.0.0.1`).

Start with `make api`. To validate a canonical report and persist checked read
records at startup, first generate it with the frozen simulator:

```sh
uv run python -m guardian_sim.report --preset calm_to_spike --json /tmp/guardian-demo.json
GUARDIAN_REPLAY_ARTIFACT=/tmp/guardian-demo.json uv run uvicorn guardian_api.main:app --host 127.0.0.1 --port 8000
```

`GUARDIAN_DB_PATH` defaults to `data/guardian.db`. SQLite WAL stores settings,
current run, interventions, orders, Gate decisions, idempotency keys, append-only
audit and resumable stream events. Checked JSON read records live beside it in
`replay-cache`, keyed by source commit and artifact digest. Cold startup computes
all ticks with progress logging; warm startup loads the records. An ES95/ladder
mismatch against the supplied report refuses startup. Cache checksums catch
accidental corruption; this is local storage, not a signed remote data format.
Without an artifact, the frozen Replay supplies API-derived values directly.

Health adds `warm`, true only when all current-preset risk contexts are ready.
After a cache load the server builds contexts in a background worker; wait for
`GET /health` to return warm:true before demo clicks.

Every HTTP JSON result has `simulated: true`. Money is USD, times are ISO UTC,
fields are snake_case. Financial values are calculated by existing risk code.
Actual checkpoint responses are in [p3-checkpoint.json](p3-checkpoint.json).
`/docs` and `/openapi.json` describe request schemas after startup.

## Requests

Examples below are request payloads, not fabricated financial results. Routes
with no body show an example URL instead. Replace `ID` with an intervention id
returned by this run. Except for the HMAC Gate, these are local control routes.

| Method | Route / example | Body example | Result |
|---|---|---|---|
| GET | `/healthz` | none | existing health fields plus replay_loaded, enforcement_mode, kill_switch |
| GET | `/health` | none | health alias |
| GET | `/portfolio` | none | current book, positions including MANUAL, strategy usage, confidence, coverage and warnings |
| GET | `/collisions?method=both` | none | empirical and structural pairs; method also accepts empirical or structural |
| POST | `/preview` | `{"candidate_id":"e","allocation_usd":50000}` | current-tick before/after ES, dollars, collisions and dated shock replay |
| GET | `/rank` | none | C/D/E previews ranked by dollar change |
| GET | `/budget?multiplier=2.0` | none | usage and episode lead times; accepts only 1, 1.25, 1.5, 2 |
| GET | `/replay` | none | run_id, preset, tick_index, status, speed, source digest |
| POST | `/replay/play` | none | play current run |
| POST | `/replay/pause` | none | pause current run |
| POST | `/replay/seek` | `{"tick_index":100}` | seek exact tick; alternatively `{"timestamp":"2026-01-30T06:00:00+00:00"}` |
| POST | `/replay/speed` | `{"speed":20}` | ticks/second, range 1–20 |
| POST | `/replay/reset` | `{"preset":"calm_to_spike"}` | new run; also long_run, volmageddon_2018, covid_march_2020 |
| GET | `/interventions?status=proposed` | none | current-run proposals; omit status for all |
| POST | `/interventions/ID/approve` | `{"note":"Review simulated reduction"}` | execute supported reduction/pause; repeat approval is idempotent |
| POST | `/interventions/ID/reject` | `{"note":"Dismiss"}` | reject, or dismiss manual review |
| GET | `/orders` | none | current-run simulated reduce-only fills and reconciliation |
| GET | `/settings` | none | enforcement, preauthorization, kill state and paused entries |
| PUT | `/settings` | `{"enforcement_mode":"suggest","preauth_max_reduction_pct":20}` | persist settings; auto requires GUARDIAN_ALLOW_AUTO=true |
| POST | `/kill` | `{"reason":"Demo stop"}` | persist kill; blocks approvals and vetoes Gate |
| POST | `/unkill` | `{"note":"Resume suggestions"}` | clear kill; blocked proposals stay blocked |
| GET | `/audit?limit=100&after_id=0&type=order` | none | append-only audit rows; type optional, limit 1–1000 |
| GET | `/audit/verify` | none | verify SHA-256 hash chain |
| POST | `/gate/tradingview/A` | `{"signal_id":"example_0001","symbol":"BTC-PERP","side":"buy","size":0.001,"reduce_only":false}` | advisory pass/scale/veto; never forwards or records an order |
| WS | `/stream?after_seq=0` | none | hello followed by persisted missed events, then live events |

Portfolio `book.k` is the total scenario count (6,007 for the K=3,000-per-source
checkpoint). Allocation is null because independent account capital is unspecified;
risk budgets preserve the frozen equal-unit allocation rule. Strategy levels are
instantaneous usage bands; the global ladder preserves the frozen hysteresis/dwell.

Empirical pairs include daily active-overlap counts `n_calm/n_normal/n_stress`,
seeded block-bootstrap intervals for both correlations and jump, low_confidence
and headline_eligible. A regime below 30 days makes the pair low confidence;
all B pairs are low confidence. Structural counts/intervals are null and labelled
not applicable; `source_history_days` supplies the generating history counts.
Structural values describe the frozen peak-exposure book, identified by
`structural_as_of`, rather than the seek cursor. Long-run A/C equality against the
canonical report is checked in the checkpoint.

Only the declared $50,000 C/D/E allocations are supported (others: 422
allocation_unsupported). D carries model_limitation; its static result does not
represent trend-following convexity. Percent is null with pct_suppressed when
base ES is below GUARDIAN_PCT_MIN_BASE (default $500); dollars remain available.
Budget sensitivity is an API-derived read-only report; it never changes the
frozen replay's budget, ladder or strategy parameters.

## Stream and state

Hello carries current replay state; when resuming its seq is the requested cursor,
so the following persisted events increase without going backwards. A fresh
connection starts at the latest sequence. Event types include tick, ladder_change,
intervention, order, gate_decision, kill_switch, audit and replay_control. Seq is
a global persisted event cursor, not a simulated tick index. A JSON ping every
15 seconds repeats the cursor and does not consume a new event sequence. Backlog
above 1,000 or a send exceeding five seconds closes a slow client. A future or
negative resume cursor closes with code 1008. Reset creates a new run without
erasing audit/events; old-run proposals cannot execute, and lists filter to the
active run. Restart restores the preset, cursor, kill and settings and refuses a
source-digest mismatch. Read records do not reprice at stream speed; first Gate,
preview or statistics requests before readiness may still wait for risk
contexts/history on demand while the background warm-up is still running.

Proposal ids derive from run, strategy, kind and trigger tick. Newer open items
supersede older ones; GREEN expires open proposals. Approval is serialized inside
BEGIN IMMEDIATE with a status check, state/order/audit/events committed together.
A repeat successful approval returns the same item and Idempotent-Replay:true;
invalid state or inactive run returns 409. Manual reviews cannot execute (422).
The template explanation names only structured facts; no LLM call is required.

The executor only reduces existing non-MANUAL positions, never flips or grows
one, rounds down to the assumed lot, and reconciles the simulated fill at the
current model mark. Zero fee/slippage is a simulation assumption. A changed
contract book since the proposal triggers snapshot_changed. Prior reductions
are applied to a separate after_action what-if snapshot. They never modify the
frozen stream. Reset starts a new what-if scope. Auto requires both the server
flag and requested mode, and only executes covered scale proposals within the
preauthorized percent; all other actions require review. Enforcement off disables
automation while retaining explicit user controls and recorded suggestions.

## Gate authentication

Set GUARDIAN_GATE_SECRET in the process environment; there is no default secret
(missing:503). Sign the exact raw bytes with HMAC-SHA256(secret,
`timestamp + "." + raw_body`). Headers are X-Guardian-Timestamp (Unix seconds)
and X-Guardian-Signature (hex); clock tolerance is ±300 seconds, comparison is
constant-time. The body is streamed with an 8 KB cap. Rate is 30 new evaluations
per minute per strategy. Bad signature:401, rate:429, invalid body/lot:422.

signal_id is 8–64 letters/digits/underscore/hyphen; size is positive with at most
six decimals; extra fields are forbidden. Same strategy/signal id and canonical
body returns the stored decision with Idempotent-Replay:true. Changed body:409.
Kill overrides a cached pass with a veto. Raw bodies, signatures and secrets are
not stored in audit; idempotency stores a canonical body hash. Decision facts
include the evaluated tick, coverage and existing snapshot outputs.

Entry checks try fixed fractions 1, .75, .5, .25, .1, rounded down; choose the
largest that passes existing risk usage/total limits, or veto no_headroom.
Only current-book instruments and supported BTC/ETH perps can be evaluated.
Reduce-only requires an existing same-strategy instrument, opposite side and size
no larger than remaining exposure. MANUAL is never executable. Every response
states advisory:true and forwarded:false in every enforcement mode, including
reduce-only signals. Gate decisions do not reserve headroom or create fills.

Lot assumptions: GUARDIAN_PERP_LOT_STEP=.001 and GUARDIAN_OPTION_LOT_STEP=1 by
default, both configurable; these are not verified exchange rules. The simulated
checkpoint explicitly uses option step .001 for the simulator's fractional BTC
option sizes. Unsupported/default-too-large lots fail closed.

Errors return simulated:true, code and message without echoing raw input or
secrets. The audit chain detects ordinary tampering and triggers block mutation;
it is not an external immutable anchor against a database administrator.

Not financial advice. Extreme simulated IV and the late-RED P2 acceptance gap
remain documented in assumptions.md and STATUS.md.

## Verification

`UV_CACHE_DIR=/tmp/guardian-uv-cache make check` runs ordinary regression tests.
The full K=3000 equality gate is opt-in to avoid repeating 880 risk computations
in every edit loop. Generate canonical `guardian-p2-final-demo.json` and
`guardian-p2-final-long.json` with `guardian_sim.report` in a chosen directory,
then run:

```sh
GUARDIAN_FROZEN_ARTIFACT_DIR=/tmp uv run pytest tests/api/test_frozen_acceptance.py
```

This optional gate is available for CI but existing CI configuration was not
changed outside the approved apps/api, tests and docs scope.

## R1 read-only product additions

All routes below are local simulated evaluations, with `simulated:true`. They
never insert orders, decisions, audit rows or stream events, including on errors.
Existing authenticated Gate writes and its validation semantics are unchanged.
Reads hold the desk lock so their run/tick and market stay consistent.

| Method | Route / request | Result |
|---|---|---|
| POST | `/preflight` with `{"symbol":"BTC-PERP","side":"buy","size":0.001}` | Advisory MANUAL candidate evaluation; no order or saved decision |
| GET | `/prices?symbol=BTC-PERP&start_tick=0&end_tick=7` | Inclusive six-hour replay spot samples; BTC-PERP or ETH-PERP only |
| GET | `/gate/decisions` | Persisted decisions for the current run; empty list when none |
| GET | `/strategies` | Demo display-name/source/description/underlying configuration plus active flag |
| GET / POST | `/rank` and `/preview` | Added E cost fields described below |

`/prices` defaults start_tick=0, end_tick=current tick. An explicit range may
inspect the whole preset, including future replay samples; it never feeds the
preflight evaluator. Inverted/out-of-preset ranges and unsupported symbols return
422. Each item has tick_index, ts, price and daily_point. `step_hours:6`,
`series_kind:"line"`, caption “Model-generated prices, 6-hour samples, interpolated
between daily values”. daily_point is true only on the daily close (every fourth
captured state). No OHLC fields; chart markers must use daily_point only.

`/preflight` accepts exactly symbol, side (buy/sell), size (positive finite decimal,
maximum six decimal places). Unknown fields and invalid sizes return422. Supported
instruments are current-book contracts plus BTC/ETH perps. Expired contracts,
unsupported instruments, kill, invalid stress coverage or low ES confidence return
`verdict:"blocked"` with a reason_code; missing economic outputs remain null.
Sub-lot size blocks. The existing configured lot assumptions apply, never claimed
as verified exchange rules. Requested and evaluated (rounded) sizes are separate.

It calls the existing snapshot with a candidate attributed to MANUAL and the exact
current tick's scenario set and total budget. It checks MANUAL utilisation and
portfolio utilisation <=1, as in the Gate's strategy/total headroom test, and tries
fractions1,.75,.5,.25,.1 in descending order. `largest_fitting_size` means the
largest **tried fraction**, not a continuous optimum. `fits` means the whole
lot-rounded quantity fits; `too_big` means it does not (possibly zero fitting size).
Preflight is an advisory what-if: it does not execute the ladder's suggestions or
advance its hysteresis/dwell state. Existing RED does not itself prohibit this
read-only calculation; risk limits still determine the verdict. No risk defaults
or Gate formula changed. A frozen replay book excludes previous after_action and
future R2 paper-ledger entries; it is not a compounded account simulation.

Outputs: run_id/tick_index/ts, advisory:true, forwarded:false, es_before/es_after,
delta_usd, percent (fraction, null below the existing small-base threshold),
pct_suppressed, largest_fitting_size, coverage_valid/confidence,
limit_usage_before/after (used_usd,limit_usd,utilisation), ladder_before/after.
Structural overlap isolates the new order for comparison with each existing
strategy, including MANUAL, while the budget evaluation merges it into MANUAL.
Each overlap item has structural facts and `empirical:null`, n_calm/n_normal/
n_stress:null, n_unit:"days": a new order has no observed P&L history. It must
never be presented as an empirical correlation or a percent of days. No synthetic
history is assigned to a newly entered order.

E cost fields in `/rank` items and `/preview`: premium_paid_usd,
theta_per_day_usd (signed daily theta), costs_as_of and costs_note. These expose
exactly the open-position premium and exposure-vector theta extraction used by
`guardian_sim.report` at the requested tick. They are computed with the existing
frozen functions when no report row exists for that arbitrary tick; they are not
interpolated from the report's peak/spike rows. Premium is for currently open E
positions, not cumulative premiums over the run. Fields are null for C and D.
The API adds data only; the frozen risk number does not become net of premium or
execution cost. Frontend rendering belongs to a later phase.

`/strategies` covers A/B/C/D/E/MANUAL, identifies actual current-book exposure with
active, and labels names/sources as demo configuration, not exchange attribution.
D explicitly retains the static trend-convexity model limitation.

## R2 separate simulated paper ledger

`POST /paper-orders` accepts symbol, side, size as in preflight, plus run_id,
tick_index, idempotency_key (8–80 letters/digits/underscore/hyphen), and optional
confirm_override:false. Example request (replace the run id from /replay):
`{"symbol":"BTC-PERP","side":"buy","size":0.001,"run_id":"RUN_ID","tick_index":0,"idempotency_key":"paper_example_001","confirm_override":false}`.

The server holds the desk lock, checks run/tick freshness and re-evaluates with
/preflight before any write. Blocked verdicts return409, even with an override.
A too_big result requires confirm_override:true; otherwise409
`override_confirmation_required`. This authorizes only a simulated fill.
Stale run/tick returns409 snapshot_changed. No real forwarding exists.

Successful responses store id, run_id, tick_index, ts, symbol, side, requested_size,
lot-rounded size, fill_price at the existing model mark, status:simulated_fill,
strategy_id:MANUAL, suggest_only:true, override, full preflight snapshot, original
request, and after_trade (es95, ladder_level, explicit single-order what-if note).
All entries are simulated:true and forwarded:false. Fees/slippage are zero, as in
the existing simulator. No new pricing formula is introduced.

The SQLite paper_orders table is separate from orders and from the replay book.
Preflight treats each candidate as MANUAL; recording never merges the ledger into
MANUAL holdings. Each after_trade result excludes all earlier paper entries.
The UI states this limitation and shows entries under Your paper orders, rather
than claiming a compounded account balance or live positions.

Idempotency is scoped by run_id + key: an identical repeat returns the identical
stored record with Idempotent-Replay:true, including after a cursor change. A
changed body for an existing key returns409 idempotency_conflict. New entries
return Idempotent-Replay:false. A repeated historical record never creates a new
fill; kill blocks all new fills. There are no automatic mutation retries.

`GET /paper-orders` returns simulated:true, current run_id, and items for that run.
Older runs remain stored, but are absent from the current-run list. Paper success,
refusal and validation failures do not emit replay stream events or Gate decisions
and do not call the Guardian reduce-only executor. Persistence is local,
single-worker, and protected by the same desk lock and SQLite transaction boundary.

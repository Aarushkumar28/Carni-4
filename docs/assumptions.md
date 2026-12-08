# Assumptions and decisions

This file records choices made while building Guardian. Per `AGENTS.md`, when a
requirement is ambiguous we take the simplest option, record it here, and keep
moving.

## Repository and environment

- **Repo root is this directory** (`/Users/aarushkumar/Downloads/carni4`). The
  layout in the brief (`packages/`, `apps/`, `scripts/`, `tests/`, `infra/`,
  `docs/`) sits directly here; there is no extra nested `guardian/` folder.
- Python **3.12** is pinned through `.python-version` and `requires-python`.
  Local development uses uv 0.13.13. The web app uses Node 20 with npm.
- The workspace is a uv workspace with four members: `guardian-risk`,
  `guardian-sim`, `guardian-delta`, `guardian-api`. All internal dependencies
  resolve through `[tool.uv.sources]` in the root `pyproject.toml`.
- SQLite is the only datastore. The default path is `data/guardian.db`; the
  directory is created on API startup. Compose mounts a named volume at `/data`.
- Secrets are read only from environment variables. `.env.example` contains
  blank placeholders; `.env` and `*.db` are git-ignored.

## Deployment scope

- **Local Docker only for now.** The "deployed URL works" item in the definition
  of done is deferred to Phase 7. At Phase 0 the supported demo is
  `make demo`, serving the web app at `http://localhost:8080` and the API at
  `http://localhost:8000`.
- `make demo` must not depend on external services at runtime. The Delta probe
  is a separate, explicit, read-only script and is not part of the demo path.
- Live trading is out of scope. `GUARDIAN_MODE=live` exists in configuration but
  Guardian never places real-money orders.

## API and contracts

- **Health route name:** `/healthz` is the primary liveness route. `/health` is
  an alias with the same response. Both return `status`, `service`, `mode`,
  `enforcement` and `simulated`.
- Settings default to the safe combination `GUARDIAN_MODE=replay` and
  `ENFORCEMENT=suggest`. Empty secret values are normalised to `None`.
- All ten shared contracts (`Instrument`, `Fill`, `Position`, `MarketState`,
  `RiskReport`, `CollisionReport`, `Fingerprint`, `PreviewResult`,
  `Intervention`, `AuditEvent`) carry `simulated: bool`. It defaults to `True`
  so an unlabelled value fails safe; a producer must opt in to `False` only for
  a real feed or order.
- In this phase every response is simulated. The web app shows a persistent
  SIMULATED badge and the footer disclaimer on every screen.

## Phase 0 UI shell

- All eight screens (Overview, Collision, Preview, Budget, Inbox, Audit,
  Compare, Settings) are navigable and show explicit empty states.
- The replay control bar is hosted globally from Phase 0, as required, but its
  controls are local chrome only. The deterministic replay engine arrives in
  Phase 2; no replay figures are displayed yet.
- The Settings kill switch is rendered but disabled until interventions and the
  gate exist in Phase 5. It is not presented as active.
- No demo numbers are hardcoded. Empty states describe what will be computed.

## Delta Exchange India testnet probe

`scripts/check_delta.py` checks the public endpoints at
`https://cdn-ind.testnet.deltaex.org` without credentials and records:

1. option-ticker coverage of mark price, implied volatility and greeks;
2. BTC and ETH option chains and expiries from `/v2/products`;
3. top-of-book liquidity and `/v2/l2orderbook/{symbol}` depth;
4. rate-limit headers and any HTTP 429s seen in a small public burst.

If the network or an endpoint is unavailable, that section is written as
`unverified` with the reason; the script still exits successfully unless
`--require-verified` is passed.

**Observed snapshot at Phase 0 (2026-12-08).** Re-run the script for current
values; these are observations, not constants:

- `/v2/products` returned 797 products, of which 777 were options: 383 BTC and
  302 ETH contracts. Both underlyings had 8 expiries in the product feed.
- Every option ticker sampled for BTC (383/383) and ETH (302/302) exposed
  `mark_price`, `mark_vol` (mark IV) and the `greeks` object with delta, gamma,
  vega and theta.
- `/v2/l2orderbook/{symbol}` returned HTTP 503 at probe time, so depth is
  reported from ticker top-of-book quotes and the L2 section is marked
  unverified/partial.
- No `x-ratelimit-*` headers and no HTTP 429 were observed on the public
  endpoints during the probe. This is not a guarantee of a public rate limit.

Run it with:

```bash
uv run python scripts/check_delta.py
uv run python scripts/check_delta.py --out /tmp/guardian-delta-check.json
```

## Testing and CI

- `make check` runs ruff lint, ruff format check, strict mypy on the Python
  packages/API, pytest, and the web lint/typecheck/build. It is the gate used
  before every commit.
- CI mirrors `make check` and additionally builds both Docker images and runs
  gitleaks. The deployment job is intentionally absent until Phase 7.
- Golden replay tolerances and the exact confidence-interval method are left to
  Phase 1 and will be recorded here when the risk maths lands.

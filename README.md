# Guardian

Guardian is a portfolio-level risk desk for retail traders who run several strategies on Delta Exchange (Algo Marketplace and Trading Bot webhooks). It fingerprints each strategy, maps collisions between them, previews counterfactual risk, and enforces per-strategy risk budgets.

> **Not financial advice.** Guardian is a simulated risk-management prototype. Nothing in this repository places real-money orders. All figures are computed from synthetic or explicitly labelled data.

## Status

Phase 0: scaffold and contracts. See `AGENTS.md` for the engineering rules and `docs/assumptions.md` for recorded assumptions.

## Quickstart

```bash
make setup
make check
make dev      # API on :8000, web on :5173
```

Local Docker demo (fully offline):

```bash
make demo     # http://localhost:8080
```

Probe the Delta India testnet public endpoints (read-only, no credentials):

```bash
uv run python scripts/check_delta.py --out /tmp/guardian-delta-check.json
```

## Layout

- `packages/risk` — pure deterministic risk maths (pricing, scenarios, tail risk, collisions, fingerprint, regime, budget, ladder, confidence).
- `packages/sim` — synthetic market paths, four demo strategies, deterministic replay clock.
- `packages/delta` — read-only Delta Exchange client, websocket stream, attribution.
- `apps/api` — FastAPI application, Guardian Gate, explainer, audit, persistence.
- `apps/web` — React dashboard.
- `scripts` — Delta connectivity probe, demo seeding, headless replay.

## Documentation

- `docs/assumptions.md` — decisions and open questions
- `docs/architecture.md` — architecture and data flow (Phase 7)
- `docs/demo-script.md` — three-minute demo (Phase 7)

## Disclaimer

Guardian is not financial advice and does not execute real-money trades. Use at your own risk.

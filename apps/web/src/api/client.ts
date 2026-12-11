import type {
  AuditEvent,
  Prices,
  PreflightResult,
  PaperInput,
  PaperEntry,
  Budget,
  Collisions,
  Health,
  Intervention,
  Items,
  Order,
  Portfolio,
  Rank,
  Replay,
  Settings,
  Verification,
} from "./types";

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
    this.name = "ApiError";
  }
}
export async function request<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: Record<string, unknown>;
  try {
    data = await response.json();
  } catch {
    throw new ApiError("invalid_response", response.status);
  }
  if (!response.ok)
    throw new ApiError(
      typeof data.code === "string" ? data.code : "request_failed",
      response.status,
    );
  if (data?.simulated !== true)
    throw new ApiError("unlabelled_data", response.status);
  return data as T;
}
export const api = {
  prices: (symbol: string, end: number, signal?: AbortSignal) =>
    request<Prices>(
      `/prices?symbol=${encodeURIComponent(symbol)}&end_tick=${end}`,
      undefined,
      "GET",
      signal,
    ),
  preflight: (
    body: Pick<PaperInput, "symbol" | "side" | "size">,
    signal?: AbortSignal,
  ) => request<PreflightResult>("/preflight", body, "POST", signal),
  paperOrders: (signal?: AbortSignal) =>
    request<Items<PaperEntry>>("/paper-orders", undefined, "GET", signal),
  placePaper: (body: PaperInput) => request<PaperEntry>("/paper-orders", body),
  health: (signal?: AbortSignal) =>
    request<Health>("/health", undefined, "GET", signal),
  portfolio: (signal?: AbortSignal) =>
    request<Portfolio>("/portfolio", undefined, "GET", signal),
  replay: (signal?: AbortSignal) =>
    request<Replay>("/replay", undefined, "GET", signal),
  settings: (signal?: AbortSignal) =>
    request<Settings>("/settings", undefined, "GET", signal),
  collisions: (signal?: AbortSignal) =>
    request<Collisions>("/collisions", undefined, "GET", signal),
  rank: (signal?: AbortSignal) =>
    request<Rank>("/rank", undefined, "GET", signal),
  budget: (multiplier: number, signal?: AbortSignal) =>
    request<Budget>(
      `/budget?multiplier=${multiplier}`,
      undefined,
      "GET",
      signal,
    ),
  interventions: (signal?: AbortSignal) =>
    request<Items<Intervention>>("/interventions", undefined, "GET", signal),
  orders: (signal?: AbortSignal) =>
    request<Items<Order>>("/orders", undefined, "GET", signal),
  audit: (type: string, signal?: AbortSignal) =>
    request<Items<AuditEvent>>(
      `/audit?limit=1000${type ? `&type=${encodeURIComponent(type)}` : ""}`,
      undefined,
      "GET",
      signal,
    ),
  verify: () => request<Verification>("/audit/verify"),
  control: (action: string, body: unknown = {}) =>
    request<Replay>(`/replay/${action}`, body),
  decide: (id: string, approve: boolean, note: string) =>
    request<Intervention>(
      `/interventions/${encodeURIComponent(id)}/${approve ? "approve" : "reject"}`,
      { note },
    ),
  updateSettings: (
    body: Pick<Settings, "enforcement_mode" | "preauth_max_reduction_pct">,
  ) => request<Settings>("/settings", body, "PUT"),
  kill: (enabled: boolean, reason: string) =>
    request<Settings>(
      enabled ? "/kill" : "/unkill",
      enabled ? { reason } : { note: reason },
    ),
};
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError))
    return "Could not reach Guardian. Check the local API and retry.";
  const messages: Record<string, string> = {
    override_confirmation_required:
      "Review and explicitly confirm this over-limit paper order.",
    idempotency_conflict:
      "This request key was used for a different order. Review the paper ledger.",
    low_confidence:
      "Not enough confidence in this risk estimate to place a paper order.",
    insufficient_stress_coverage:
      "Insufficient stress coverage. Paper entry is blocked.",
    expired_instrument:
      "This replay contract has expired. Choose a current instrument.",
    no_mark: "A model price is unavailable. No paper fill was recorded.",
    unsupported_instrument:
      "This instrument cannot be priced by the current replay.",
    kill_switch: "The kill switch is on. No action was executed.",
    invalid_state:
      "This proposal is no longer open. Refresh to see its current status.",
    already_executed: "This proposal was already executed.",
    inactive_run: "This proposal belongs to an earlier replay run.",
    snapshot_changed:
      "The positions have rolled since this proposal. Review a current proposal.",
    manual_review_not_executable:
      "MANUAL needs human review and cannot be executed.",
    auto_not_authorized: "Auto is not authorized by the server.",
    below_lot_step: "The requested size is below the configured lot step.",
    unlabelled_data:
      "The API returned data without a simulated label. It was not displayed.",
    tick_out_of_range: "That tick is outside this replay. Choose another tick.",
  };
  return (
    messages[error.code] ?? `Request failed (${error.code}). Refresh and retry.`
  );
}

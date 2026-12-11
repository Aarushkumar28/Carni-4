import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { api } from "./api/client";
import { Trade } from "./screens/Trade";
vi.mock("./components/PriceChart", () => ({
  PriceChart: () => <div>Replay line chart</div>,
}));
const replay = {
  simulated: true as const,
  run_id: "run",
  tick_index: 0,
  status: "paused" as const,
  speed: 1,
  preset: "calm_to_spike",
};
const pf = {
  simulated: true as const,
  advisory: true as const,
  forwarded: false as const,
  run_id: "run",
  tick_index: 0,
  ts: "2026-01-05T06:00:00Z",
  symbol: "BTC-PERP",
  side: "buy" as const,
  requested_size: 0.001,
  verdict: "fits" as const,
  reason_code: "within_limits",
  es_before: 1000,
  es_after: 1005,
  delta_usd: 5,
  percent: 0.005,
  pct_suppressed: false,
  largest_fitting_size: 0.001,
  overlap: [],
  coverage_valid: true,
  confidence: "high",
  limit_usage_before: [],
  limit_usage_after: [],
  ladder_before: "green",
  ladder_after: "green",
};
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, "prices").mockResolvedValue({
    simulated: true,
    items: [],
    caption:
      "Model-generated prices, 6-hour samples, interpolated between daily values",
    step_hours: 6,
    series_kind: "line",
  });
  vi.spyOn(api, "portfolio").mockResolvedValue({
    simulated: true,
    positions: [],
    strategies: [],
  } as never);
  vi.spyOn(api, "paperOrders").mockResolvedValue({
    simulated: true,
    items: [],
  });
  vi.spyOn(api, "preflight").mockResolvedValue(pf);
  vi.spyOn(api, "placePaper").mockResolvedValue({
    simulated: true,
    id: "fill",
    symbol: "BTC-PERP",
    side: "buy",
    size: 0.001,
    fill_price: 100000,
    override: false,
    after_trade: { es95: 1005, note: "Single-order what-if" },
  } as never);
});
function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <Trade replay={replay} kill={false} />
    </QueryClientProvider>,
  );
}
it("debounces and records a simulated paper entry with a run and tick, then prevents accidental repeats", async () => {
  mount();
  const button = await screen.findByRole("button", {
    name: "Place paper order",
  });
  await waitFor(() =>
    expect((button as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(button);
  await screen.findByText(/Paper order recorded/);
  expect(api.placePaper).toHaveBeenCalledTimes(1);
  expect(vi.mocked(api.placePaper).mock.calls[0][0]).toMatchObject({
    run_id: "run",
    tick_index: 0,
    confirm_override: false,
  });
  expect((button as HTMLButtonElement).disabled).toBe(true);
});
it("requires explicit confirmation for too-big overrides", async () => {
  vi.mocked(api.preflight).mockResolvedValue({
    ...pf,
    verdict: "too_big",
    largest_fitting_size: 0,
    reason_code: "no_headroom",
  });
  mount();
  fireEvent.click(await screen.findByRole("button", { name: "Place anyway" }));
  expect(api.placePaper).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm paper override" }),
  );
  await waitFor(() =>
    expect(api.placePaper).toHaveBeenCalledWith(
      expect.objectContaining({ confirm_override: true }),
    ),
  );
});
it("blocks placement for blocked preflight and hides stale verdict immediately after an edit", async () => {
  mount();
  await screen.findByText("Fits your limits");
  fireEvent.change(screen.getByLabelText("Size"), { target: { value: "2" } });
  expect(screen.queryByText("Fits your limits")).toBeNull();
  vi.mocked(api.preflight).mockResolvedValue({
    ...pf,
    verdict: "blocked",
    reason_code: "kill_switch",
  });
  await screen.findByText(/kill switch is on/i);
  expect(
    screen.queryByRole("button", { name: "Place paper order" }),
  ).toBeNull();
});

it("has no axe semantic accessibility violations", async () => {
  const { default: axe } = await import("axe-core");
  const view = mount();
  await screen.findByText("Fits your limits");
  expect((await axe.run(view.container)).violations).toEqual([]);
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import { api } from "./api/client";
import { fixtures } from "./test/fixtures";
const f = fixtures();
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(api, "health").mockResolvedValue({
    simulated: true,
    warm: true,
    replay_loaded: true,
    kill_switch: false,
    enforcement_mode: "suggest",
  });
  vi.spyOn(api, "settings").mockResolvedValue(f.settings);
  vi.spyOn(api, "replay").mockResolvedValue(f.replay);
  vi.spyOn(api, "portfolio").mockResolvedValue(f.portfolio);
  vi.spyOn(api, "interventions").mockResolvedValue({
    simulated: true,
    items: [f.item],
  });
  vi.spyOn(api, "orders").mockResolvedValue({ simulated: true, items: [] });
  vi.spyOn(api, "audit").mockResolvedValue({ simulated: true, items: [] });
  vi.spyOn(api, "paperOrders").mockResolvedValue({
    simulated: true,
    items: [],
  });
  vi.spyOn(api, "collisions").mockResolvedValue(f.collisions);
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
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
      <App />
    </QueryClientProvider>,
  );
}
it("provides exactly four primary screens and computed Home metrics with guarded actions", async () => {
  mount();
  await screen.findByRole("heading", { name: "Your risk desk" });
  expect(
    within(screen.getByRole("navigation", { name: "Primary" }))
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(["Home", "Trade", "Overlap", "Activity"]);
  expect(screen.getByText("Paper account · Replay market")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Kill switch/ })).toBeTruthy();
  expect(
    await screen.findByRole("heading", { name: "Needs your attention" }),
  ).toBeTruthy();
  expect(screen.getByText(/using .* of its risk limit/)).toBeTruthy();
});
it("excludes inactive candidates from Overlap even when their empirical pair is eligible", async () => {
  mount();
  await screen.findByRole("heading", { name: "Your risk desk" });
  fireEvent.click(screen.getByRole("button", { name: "Overlap" }));
  await screen.findByRole("button", { name: "Observed overlap" });
  expect(screen.queryByText(/BTC option seller/)).toBeNull();
  expect(screen.queryByTestId("highlight-A-C")).toBeNull();
});
it("merges action and audit summaries into chronological Activity with tucked audit verification", async () => {
  vi.mocked(api.audit).mockResolvedValue({
    simulated: true,
    items: [
      {
        simulated: true,
        id: 1,
        ts: "2026-01-01T00:00:00Z",
        tick_index: 0,
        type: "gate_decision",
        actor: "gate",
        rule_id: "gate_decision",
        payload: { size: 0.123456789 },
        hash: "abc",
        prev_hash: "",
      },
    ],
  });
  mount();
  await screen.findByRole("heading", { name: "Your risk desk" });
  fireEvent.click(screen.getByRole("button", { name: "Activity" }));
  const timeline = await screen.findByRole("list", {
    name: "Account activity",
  });
  expect(
    within(timeline).getByText(/An order check was recorded/),
  ).toBeTruthy();
  expect(within(timeline).getByText(/Risk used:/)).toBeTruthy();
  expect(
    screen.getByText("Audit evidence").closest("details")?.hasAttribute("open"),
  ).toBe(false);
  expect(screen.queryByText("gate_decision")).toBeNull();
});

it("requires confirmation from Home and retains the still-RED after-action result", async () => {
  const done = {
    ...f.item,
    status: "executed",
    after_action: {
      es95: 3624,
      level: "red" as const,
      scope: "what-if",
      strategies: [
        {
          id: "A",
          budget: 1066,
          used: 1301,
          utilisation: 1.22,
          level: "red" as const,
        },
      ],
    },
  };
  vi.spyOn(api, "decide").mockImplementation(async () => {
    vi.mocked(api.interventions).mockResolvedValue({
      simulated: true,
      items: [done],
    });
    return done;
  });
  mount();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Approve BTC daily strangle Review size reduction",
    }),
  );
  expect(api.decide).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Confirm simulated reduction" }),
  );
  await screen.findByText(/Risk reduced; further suggested actions may follow/);
  expect(screen.getByText("122.0% of limit")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Activity" }));
  await screen.findByRole("list", { name: "Account activity" });
  expect(
    screen.getByText(/Risk reduced; further suggested actions may follow/),
  ).toBeTruthy();
});
it("opens the permanent kill control into settings without executing a change", async () => {
  vi.spyOn(api, "kill").mockResolvedValue({ ...f.settings, kill_switch: true });
  mount();
  await screen.findByRole("heading", { name: "Your risk desk" });
  fireEvent.click(screen.getByRole("button", { name: "Kill switch off" }));
  await screen.findByLabelText("Kill reason");
  fireEvent.click(screen.getByRole("button", { name: "Enable kill switch" }));
  expect(api.kill).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(api.kill).not.toHaveBeenCalled();
});
it.each(["Home", "Trade", "Overlap", "Activity"])(
  "keeps %s semantically accessible",
  async (name) => {
    vi.spyOn(api, "prices").mockResolvedValue({
      simulated: true,
      items: [],
      caption:
        "Model-generated prices, 6-hour samples, interpolated between daily values",
      series_kind: "line",
      step_hours: 6,
    });
    vi.spyOn(api, "preflight").mockResolvedValue({
      simulated: true,
      run_id: f.replay.run_id,
      tick_index: f.replay.tick_index,
      verdict: "blocked",
      reason_code: "low_confidence",
    } as never);
    const view = mount();
    await screen.findByRole("heading", { name: "Your risk desk" });
    fireEvent.click(screen.getByRole("button", { name }));
    if (name === "Activity")
      await screen.findByRole("list", { name: "Account activity" });
    if (name === "Trade")
      await screen.findByRole("heading", { name: "Guardian preflight" });
    if (name === "Overlap")
      await screen.findByRole("button", { name: "Observed overlap" });
    const { default: axe } = await import("axe-core");
    expect(
      (
        await axe.run(view.container, {
          rules: { "color-contrast": { enabled: false } },
        })
      ).violations,
    ).toEqual([]);
  },
);

it("keeps routine playback records in audit evidence rather than burying pending actions", async () => {
  vi.mocked(api.audit).mockResolvedValue({
    simulated: true,
    items: [
      {
        simulated: true,
        id: 2,
        ts: "2026-03-01T00:00:00Z",
        tick_index: 220,
        type: "replay_control",
        actor: "system",
        rule_id: "replay_control",
        payload: {},
        hash: "abc",
        prev_hash: "",
      },
    ],
  });
  mount();
  await screen.findByRole("heading", { name: "Your risk desk" });
  fireEvent.click(screen.getByRole("button", { name: "Activity" }));
  const timeline = await screen.findByRole("list", {
    name: "Account activity",
  });
  expect(within(timeline).queryByText("Demo playback changed.")).toBeNull();
  expect(
    screen.getByText(/Routine playback events remain in audit evidence/),
  ).toBeTruthy();
});

import { useState } from "react";
import { useHealth, useRead } from "./api/hooks";
import { Overview } from "./screens/Overview";
import { Collision } from "./screens/Collision";
import { PreviewScreen } from "./screens/Preview";
import { Inbox } from "./screens/Inbox";
import { BudgetScreen } from "./screens/Budget";
import { Audit } from "./screens/Audit";
import { SettingsScreen } from "./screens/Settings";
import { Compare } from "./screens/Compare";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axe from "axe-core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { api, ApiError } from "./api/client";
import { fixtures } from "./test/fixtures";
// Retained panel regression tests exercise the same production components directly.
// Actual four-screen navigation and integration are covered in R3.test.tsx.
function PanelHarness() {
  const [panel, setPanel] = useState("Overview");
  const health = useHealth();
  const replay = useRead(["desk", "replay"], api.replay);
  const settings = useRead(["desk", "settings"], api.settings);
  if (
    health.isPending ||
    !health.data?.warm ||
    replay.isPending ||
    settings.isPending
  )
    return <h2>Warming up</h2>;
  if (!replay.data || !settings.data) return <p>Unavailable</p>;
  const labels: Record<string, string> = {
    Collision: "Overlap",
    Preview: "Preflight",
    Budget: "Risk limits",
  };
  return (
    <>
      <h1>Guardian</h1>
      <nav>
        {[
          "Overview",
          "Collision",
          "Preview",
          "Inbox",
          "Budget",
          "Audit",
          "Settings",
          "Compare",
        ].map((name) => (
          <button key={name} onClick={() => setPanel(name)}>
            {labels[name] ?? name}
          </button>
        ))}
      </nav>
      <main>
        <h2>Book overview</h2>
        {panel === "Overview" ? (
          <Overview history={[]} />
        ) : panel === "Collision" ? (
          <Collision replay={replay.data} />
        ) : panel === "Preview" ? (
          <PreviewScreen replay={replay.data} />
        ) : panel === "Inbox" ? (
          <Inbox kill={settings.data.kill_switch} />
        ) : panel === "Budget" ? (
          <BudgetScreen replay={replay.data} />
        ) : panel === "Audit" ? (
          <Audit />
        ) : panel === "Settings" ? (
          <SettingsScreen settings={settings.data} />
        ) : (
          <Compare />
        )}
      </main>
    </>
  );
}
function mount(actualApp = false) {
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
      {actualApp ? <App /> : <PanelHarness />}
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  const f = fixtures();
  vi.spyOn(api, "health").mockResolvedValue({
    simulated: true,
    warm: true,
    replay_loaded: true,
    kill_switch: false,
    enforcement_mode: "suggest",
  });
  vi.spyOn(api, "replay").mockResolvedValue(f.replay);
  vi.spyOn(api, "portfolio").mockResolvedValue(f.portfolio);
  vi.spyOn(api, "settings").mockResolvedValue(f.settings);
  vi.spyOn(api, "collisions").mockResolvedValue(f.collisions);
  vi.spyOn(api, "rank").mockResolvedValue(f.rank);
  vi.spyOn(api, "budget").mockResolvedValue(f.budget);
  vi.spyOn(api, "interventions").mockResolvedValue({
    simulated: true,
    items: [f.item],
  });
  vi.spyOn(api, "orders").mockResolvedValue({ simulated: true, items: [] });
  vi.spyOn(api, "audit").mockResolvedValue({ simulated: true, items: [] });
  vi.spyOn(api, "verify").mockResolvedValue({
    simulated: true,
    valid: true,
    count: 0,
  });
  vi.spyOn(api, "control").mockResolvedValue(f.replay);
  vi.spyOn(api, "decide").mockResolvedValue({
    ...f.item,
    status: "executed",
    after_action: {
      es95: 3624,
      level: "red",
      scope: "what-if",
      strategies: [
        { id: "A", budget: 1066, used: 1301, utilisation: 1.22, level: "red" },
      ],
    },
  });
  vi.spyOn(api, "kill").mockResolvedValue({ ...f.settings, kill_switch: true });
  vi.spyOn(api, "updateSettings").mockResolvedValue(f.settings);
  vi.stubGlobal(
    "WebSocket",
    class {
      onopen = null;
      onclose = null;
      onmessage = null;
      onerror = null;
      close() {}
    },
  );
});
async function page(name: string) {
  await screen.findByRole("heading", { name: "Book overview" });
  fireEvent.click(
    screen.getByRole("button", {
      name:
        (
          {
            Collision: "Overlap",
            Preview: "Preflight",
            Budget: "Risk limits",
          } as Record<string, string>
        )[name] ?? name,
    }),
  );
}
describe("screens against frozen contracts", () => {
  it("waits for readiness without stale figures", async () => {
    vi.mocked(api.health).mockResolvedValue({
      simulated: true,
      warm: false,
      replay_loaded: true,
      kill_switch: false,
      enforcement_mode: "suggest",
    });
    mount();
    expect(await screen.findByText("Warming up")).toBeTruthy();
    expect(screen.queryByText("$4,331")).toBeNull();
  });
  it("shows contribution units, coverage and manual protections", async () => {
    mount();
    await screen.findByRole("heading", { name: "Book overview" });
    expect(await screen.findByText("Manual BTC perp")).toBeTruthy();
    expect(screen.getByText("Suggest-only")).toBeTruthy();
    expect(
      screen.getAllByText(/worst-case loss \(95%\) contribution, USD/).length,
    ).toBeGreaterThan(0);
  });
  it("excludes low-confidence pairs from highlights", async () => {
    const p = fixtures().portfolio;
    p.strategies.push(
      { ...p.strategies[0], id: "B" },
      { ...p.strategies[0], id: "C" },
    );
    vi.mocked(api.portfolio).mockResolvedValue(p);
    mount();
    await page("Collision");
    await screen.findByText("BTC daily strangle and BTC option seller");
    expect(screen.getAllByText("Low confidence").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("highlight-B-C")).toBeNull();
    expect(screen.getByText("54 / 35 / 60")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Scenario overlap" }));
    expect(await screen.findByText(/peak-exposure book/)).toBeTruthy();
  });
  it("suppresses near-zero-base percent and flags model/cost gaps", async () => {
    mount();
    await page("Preview");
    await screen.findByText("Percent suppressed: small base ES.");
    expect(
      screen.getByText(/Premium and daily theta are unavailable/),
    ).toBeTruthy();
    expect(screen.getAllByText(/Model limitation/).length).toBeGreaterThan(0);
  });
  it("requires confirmation and shows RED after action", async () => {
    mount();
    await page("Inbox");
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Approve BTC daily strangle Review size reduction",
      }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/never touches the exchange/)).toBeTruthy();
    expect(api.decide).not.toHaveBeenCalled();
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Confirm simulated reduction",
      }),
    );
    await waitFor(() => expect(api.decide).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByText(
        /Risk reduced; further suggested actions may follow/,
      ),
    ).toBeTruthy();
    expect(screen.getByText("122.0% of limit")).toBeTruthy();
  });
  it.each(["kill_switch", "invalid_state", "already_executed"])(
    "explains %s",
    async (code) => {
      vi.mocked(api.decide).mockRejectedValue(new ApiError(code, 409));
      mount();
      await page("Inbox");
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Approve BTC daily strangle Review size reduction",
        }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Confirm simulated reduction" }),
      );
      await waitFor(() =>
        expect(screen.getByRole("alert").textContent).toMatch(
          /switch|no longer|already/,
        ),
      );
    },
  );
  it("never executes manual reviews", async () => {
    vi.mocked(api.interventions).mockResolvedValue({
      simulated: true,
      items: [
        {
          ...fixtures().item,
          kind: "manual_review",
          strategy_id: "MANUAL",
        },
      ],
    });
    mount();
    await page("Inbox");
    expect(
      await screen.findByText(/Needs human review; not executable/),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Approve MANUAL manual_review" }),
    ).toBeNull();
  });
  it("labels lead time as not prediction", async () => {
    mount();
    await page("Budget");
    expect(
      await screen.findByText(/Lead time depends on the risk limit/),
    ).toBeTruthy();
    expect(await screen.findByText(/78.*after/)).toBeTruthy();
  });
  it("verifies an empty audit", async () => {
    mount();
    await page("Audit");
    expect(await screen.findByText("No audit events")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Verify chain" }));
    expect(await screen.findByText(/Chain valid/)).toBeTruthy();
  });
  it("disables auto and confirms kill with reason", async () => {
    mount();
    await page("Settings");
    await screen.findByLabelText("Enforcement mode");
    expect(
      (screen.getByRole("option", { name: /Auto/ }) as HTMLOptionElement)
        .disabled,
    ).toBe(true);
    fireEvent.change(screen.getByLabelText("Kill reason"), {
      target: { value: "demo stop" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enable kill switch" }));
    expect(api.kill).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm kill switch" }),
    );
    await waitFor(() =>
      expect(api.kill).toHaveBeenCalledWith(true, "demo stop"),
    );
    expect(screen.getByText(/No server-side Gate tester/)).toBeTruthy();
  });
  it("leaves Compare honestly empty", async () => {
    mount();
    await page("Compare");
    expect(
      await screen.findByText(
        "Comparison with and without Guardian is computed offline; not available yet.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
  });
  it.each([
    "Overview",
    "Collision",
    "Preview",
    "Inbox",
    "Budget",
    "Audit",
    "Settings",
    "Compare",
  ])("%s accessibility", async (name) => {
    const view = mount();
    await page(name);
    await waitFor(() =>
      expect(view.container.querySelector('[aria-busy="true"]')).toBeNull(),
    );
    const results = await axe.run(view.container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(
      results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => n.target),
      })),
    ).toEqual([]);
  });
  it("reports retryable errors without invented values", async () => {
    vi.mocked(api.portfolio).mockRejectedValue(new Error("offline"));
    mount();
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByText("$4,331")).toBeNull();
  });
});

it.each([
  ["Overview", "portfolio"],
  ["Collision", "collisions"],
  ["Preview", "rank"],
  ["Inbox", "interventions"],
  ["Budget", "budget"],
  ["Audit", "audit"],
] as const)(
  "%s shows loading and a recoverable request failure",
  async (name, method) => {
    vi.mocked(api[method]).mockImplementation(
      () => new Promise<never>(() => {}),
    );
    const view = mount();
    await page(name);
    expect(await screen.findByText("Loading computed data…")).toBeTruthy();
    view.unmount();
    vi.mocked(api[method]).mockRejectedValue(new Error("offline"));
    mount();
    await page(name);
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
  },
);
it.each([
  ["Collision", "collisions"],
  ["Preview", "rank"],
  ["Inbox", "interventions"],
] as const)("%s handles empty computed results", async (name, method) => {
  if (method === "collisions")
    vi.mocked(api.collisions).mockResolvedValue({
      ...fixtures().collisions,
      empirical: [],
      structural: [],
    });
  if (method === "rank")
    vi.mocked(api.rank).mockResolvedValue({ simulated: true, items: [] });
  if (method === "interventions")
    vi.mocked(api.interventions).mockResolvedValue({
      simulated: true,
      items: [],
    });
  mount();
  await page(name);
  expect(
    await screen.findByText(
      /No pairs available|No candidate results available|Inbox is clear/,
    ),
  ).toBeTruthy();
});

it("cancels approval with Escape without executing", async () => {
  const user = (await import("@testing-library/user-event")).default.setup();
  mount();
  await page("Inbox");
  await user.click(
    await screen.findByRole("button", {
      name: "Approve BTC daily strangle Review size reduction",
    }),
  );
  expect(screen.getByRole("dialog")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(api.decide).not.toHaveBeenCalled();
});

it.each([-1746.44, 2392.63])(
  "keeps model-limited D neutral in either direction (%s)",
  async (delta) => {
    const rank = fixtures().rank;
    const candidate = rank.items.find((p) => p.candidate_id === "D")!;
    candidate.delta_usd = delta;
    candidate.pct_suppressed = false;
    candidate.delta_pct = delta / candidate.es_before;
    vi.mocked(api.rank).mockResolvedValue(rank);
    mount();
    await page("Preview");
    const card = await screen.findByRole("button", { name: /candidate D/ });
    expect(card.classList.contains("model-limited")).toBe(true);
    expect(card.querySelector(".positive, .negative")).toBeNull();
    fireEvent.click(card);
    expect(
      screen.getAllByText(/unreliable in either direction/i).length,
    ).toBeGreaterThan(0);
    const panel = screen
      .getByRole("heading", { name: /Candidate D · tick/ })
      .closest("section")!;
    expect(panel.querySelector(".positive, .negative")).toBeNull();
  },
);

it("keeps every candidate row neutral and puts missing E costs beside its delta", async () => {
  mount();
  await page("Preview");
  for (const id of ["C", "D", "E"]) {
    const card = await screen.findByRole("button", {
      name: new RegExp(`candidate ${id}`),
    });
    expect(card.querySelector(".positive, .negative")).toBeNull();
  }
  const e = screen.getByRole("button", { name: /candidate E/ });
  expect(
    within(e).getByText(
      /premium and daily theta unavailable.*not the full cost/i,
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(/sorted by modelled change, not a recommendation/i),
  ).toBeTruthy();
});

it("marks the live data region stale with a timestamp and announces kill in text", async () => {
  vi.mocked(api.settings).mockResolvedValue({
    ...fixtures().settings,
    kill_switch: true,
  });
  mount(true);
  await screen.findByRole("heading", { name: "Your risk desk" });
  const freshness = screen.getByText(/All live figures are stale/);
  expect(freshness.textContent).toMatch(/Last verified update:/);
  expect(freshness.getAttribute("role")).toBe("status");
  expect(screen.getByRole("main").getAttribute("data-stale")).toBe("true");
  const banner = screen.getByText(
    "Kill switch ON · approvals and paper entries blocked",
  );
  expect(banner.getAttribute("role")).toBe("status");
  expect((await screen.findAllByText("RED")).length).toBeGreaterThan(0);
});

it("keeps replay controls inside a closed Demo controls drawer", async () => {
  mount(true);
  await screen.findByRole("heading", { name: "Your risk desk" });
  const summary = screen.getByText("Demo controls");
  const drawer = summary.closest("details");
  expect(drawer?.hasAttribute("open")).toBe(false);
  expect(drawer?.querySelector("button")).toBeTruthy();
});

it("places available E open premium and daily theta beside its neutral risk number", async () => {
  const rank = fixtures().rank;
  const e = rank.items.find((c) => c.candidate_id === "E")!;
  e.premium_paid_usd = 700;
  e.theta_per_day_usd = -20;
  vi.mocked(api.rank).mockResolvedValue(rank);
  mount();
  await page("Preview");
  const card = await screen.findByRole("button", { name: /candidate E/ });
  expect(
    within(card).getByText(/Open premium \$700; daily theta -\$20/),
  ).toBeTruthy();
  expect(card.querySelector(".positive,.negative")).toBeNull();
});

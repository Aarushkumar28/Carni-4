export type ScreenId =
  | "marketplace"
  | "trading-bot"
  | "intelligence"
  | "my-strategies"
  | "paper-portfolio"
  | "paper-trade"
  | "stress-lab"
  | "trade"
  | "overview"
  | "collision"
  | "preview"
  | "budget"
  | "inbox"
  | "audit"
  | "compare"
  | "settings";

export interface ScreenDefinition {
  id: ScreenId;
  label: string;
  title: string;
  description: string;
  emptyTitle: string;
  emptyBody: string;
}

export const SCREENS: ScreenDefinition[] = [
  {
    id: "marketplace",
    label: "Marketplace",
    title: "Algo Marketplace",
    description:
      "Backtest demonstration algorithms on observed historical market data.",
    emptyTitle: "No marketplace strategies",
    emptyBody: "Marketplace listings will appear here when available.",
  },
  {
    id: "trading-bot",
    label: "Trading Bot",
    title: "Trading Bot",
    description: "Define, backtest and activate independent algorithms.",
    emptyTitle: "No custom algorithms",
    emptyBody: "Create an editable strategy draft.",
  },
  {
    id: "intelligence",
    label: "Guardian",
    title: "Guardian Strategy Intelligence",
    description:
      "Compare periodic strategy returns and supported position exposures.",
    emptyTitle: "Insufficient history",
    emptyBody: "Run a backtest or advance an active paper session.",
  },
  {
    id: "my-strategies",
    label: "My Strategies",
    title: "My Strategies",
    description:
      "Run subscribed algorithms on the shared observed market timeline.",
    emptyTitle: "No subscribed strategies",
    emptyBody: "Subscribe in Algo Marketplace.",
  },
  {
    id: "paper-portfolio",
    label: "Portfolio and Positions",
    title: "Paper portfolio and positions",
    description: "Balances and exposure from the shared paper account.",
    emptyTitle: "No paper positions",
    emptyBody: "Positions appear after simulated fills.",
  },
  {
    id: "paper-trade",
    label: "Trade",
    title: "Trade in the paper portfolio",
    description:
      "Check how a manual order changes risk alongside your running strategies.",
    emptyTitle: "No paper orders",
    emptyBody: "Start a paper session to trade against observed candle closes.",
  },
  {
    id: "stress-lab",
    label: "Synthetic Stress Lab",
    title: "Synthetic Stress Lab",
    description:
      "Run model-generated scenarios for the legacy Guardian risk desk.",
    emptyTitle: "Replay not available",
    emptyBody: "Select a synthetic preset.",
  },
  {
    id: "trade",
    label: "Replay Trade",
    title: "Synthetic replay trade what-if",
    description:
      "Check a proposed paper entry against your current replay book.",
    emptyTitle: "No paper entries",
    emptyBody: "Separate simulated ledger; replay unchanged.",
  },
  {
    id: "overview",
    label: "Overview",
    title: "Book overview",
    description:
      "Portfolio ES gauge, confidence band and the ladder state of every strategy.",
    emptyTitle: "No book loaded",
    emptyBody:
      "The risk engine has not produced a portfolio report yet. Load a replay or connect a read-only account.",
  },
  {
    id: "collision",
    label: "Overlap",
    title: "Strategy overlap",
    description:
      "Pairwise overlap in calm and stressed markets, with the dominant shared factor.",
    emptyTitle: "No collisions to show",
    emptyBody:
      "Collision scores appear once at least two strategies have a computed P&L history.",
  },
  {
    id: "preview",
    label: "Preflight",
    title: "Candidate preflight",
    description:
      "Computed changes in worst-case loss (95%), candidate overlap and dated shock loss.",
    emptyTitle: "No candidate selected",
    emptyBody:
      "Pick a candidate strategy and allocation to compare ES before and after.",
  },
  {
    id: "budget",
    label: "Risk limits",
    title: "Risk limits",
    description:
      "Risk limit share versus usage for every strategy on the account.",
    emptyTitle: "No budgets allocated",
    emptyBody: "Risk limit and usage come from the frozen risk engine.",
  },
  {
    id: "inbox",
    label: "Inbox",
    title: "Approval inbox",
    description:
      "Pending interventions with facts, approval and rejection controls.",
    emptyTitle: "Inbox is clear",
    emptyBody:
      "Guardian has not proposed any scaling, pauses or manual review.",
  },
  {
    id: "audit",
    label: "Audit",
    title: "Audit log",
    description:
      "Every gate decision, ladder transition and human action, filterable.",
    emptyTitle: "No audit events",
    emptyBody:
      "Events are appended as Guardian evaluates strategies and signals.",
  },
  {
    id: "compare",
    label: "Compare",
    title: "With and without Guardian",
    description:
      "Offline comparison is a future phase; no placeholder performance series.",
    emptyTitle: "Comparison unavailable",
    emptyBody:
      "Comparison with and without Guardian is computed offline; not available yet.",
  },
  {
    id: "settings",
    label: "Settings",
    title: "Settings",
    description: "Mode, enforcement limits and the account-wide kill switch.",
    emptyTitle: "Settings not wired",
    emptyBody:
      "Mode and enforcement are read from the API environment. The kill switch arrives with interventions.",
  },
];

export function findScreen(id: ScreenId): ScreenDefinition {
  const screen = SCREENS.find((item) => item.id === id);
  if (!screen) {
    throw new Error(`Unknown screen: ${id}`);
  }
  return screen;
}

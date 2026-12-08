export type ScreenId =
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
    id: "overview",
    label: "Overview",
    title: "Book overview",
    description: "Portfolio ES gauge, confidence band and the ladder state of every strategy.",
    emptyTitle: "No book loaded",
    emptyBody:
      "The risk engine has not produced a portfolio report yet. Load a replay or connect a read-only account.",
  },
  {
    id: "collision",
    label: "Collision",
    title: "Collision map",
    description: "Pairwise overlap in calm and stressed markets, with the dominant shared factor.",
    emptyTitle: "No collisions to show",
    emptyBody: "Collision scores appear once at least two strategies have a computed P&L history.",
  },
  {
    id: "preview",
    label: "Preview",
    title: "Counterfactual preview",
    description: "How much a candidate strategy adds to the 95% worst-case loss of the current book.",
    emptyTitle: "No candidate selected",
    emptyBody: "Pick a candidate strategy and allocation to compare ES before and after.",
  },
  {
    id: "budget",
    label: "Budget",
    title: "Risk budgets",
    description: "Budget share versus usage for every strategy on the account.",
    emptyTitle: "No budgets allocated",
    emptyBody: "Shares and usage are derived from portfolio ES and collision overlap.",
  },
  {
    id: "inbox",
    label: "Inbox",
    title: "Approval inbox",
    description: "Pending interventions with facts, approval and rejection controls.",
    emptyTitle: "Inbox is clear",
    emptyBody: "Guardian has not proposed any scaling, pauses or hedges.",
  },
  {
    id: "audit",
    label: "Audit",
    title: "Audit log",
    description: "Every gate decision, ladder transition and human action, filterable.",
    emptyTitle: "No audit events",
    emptyBody: "Events are appended as Guardian evaluates strategies and signals.",
  },
  {
    id: "compare",
    label: "Compare",
    title: "With and without Guardian",
    description: "Split-screen replay of the same history, with Guardian enforcement on and off.",
    emptyTitle: "Replay not loaded",
    emptyBody: "Start a replay to compare the unmanaged book against the Guardian-managed book.",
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

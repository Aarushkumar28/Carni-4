export type ScreenId = "home" | "trade" | "overlap" | "activity";
export const SCREENS: {
  id: ScreenId;
  label: string;
  title: string;
  description: string;
}[] = [
  {
    id: "home",
    label: "Home",
    title: "Your risk desk",
    description: "Your positions, risk limits and suggested actions.",
  },
  {
    id: "trade",
    label: "Trade",
    title: "Paper trade",
    description:
      "Check a proposed paper entry against your current replay book.",
  },
  {
    id: "overlap",
    label: "Overlap",
    title: "Strategy overlap",
    description: "Understand the exposures you are running together.",
  },
  {
    id: "activity",
    label: "Activity",
    title: "Account activity",
    description: "Review suggestions and recorded actions.",
  },
];
export function findScreen(id: ScreenId) {
  return SCREENS.find((s) => s.id === id)!;
}

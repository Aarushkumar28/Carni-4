import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import App from "./App";
import { api } from "./api/client";
import { fixtures } from "./test/fixtures";
import { paperApi } from "./api/paper";

it("opens the risk desk with the three workflow screens, exposes paper provenance and keeps the kill switch reachable", async () => {
  vi.spyOn(api, "settings").mockResolvedValue(fixtures().settings);
  vi.spyOn(paperApi, "risk").mockRejectedValue(new Error("Offline"));
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <App />
    </QueryClientProvider>,
  );
  expect(screen.getByRole("heading", { name: "My Algorithms" })).toBeTruthy();
  const nav = within(screen.getByRole("navigation", { name: "Primary" }));
  expect(
    nav.getAllByRole("button").map((button) => button.textContent),
  ).toEqual(["My Algorithms", "Add & Check", "Guardian Report"]);
  fireEvent.click(screen.getByText("Paper", { exact: true }));
  expect(screen.getByText(/no real orders/i)).toBeTruthy();
  fireEvent.click(
    await screen.findByRole("button", { name: /Kill switch: off/i }),
  );
  expect(
    await screen.findByRole("heading", { name: "Account kill switch" }),
  ).toBeTruthy();
  expect(api.settings).toHaveBeenCalled();
});

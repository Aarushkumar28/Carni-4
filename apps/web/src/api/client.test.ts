import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, request } from "./client";

afterEach(() => vi.unstubAllGlobals());
describe("frozen API client", () => {
  it("keeps a structured error without echoing request input", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            code: "kill_switch",
            message: "kill_switch",
            simulated: true,
          }),
          { status: 409 },
        ),
      ),
    );
    await expect(
      request("/interventions/id/approve", {}),
    ).rejects.toMatchObject({ code: "kill_switch", status: 409 });
  });
  it("refuses data without an explicit simulated label", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ es95: 123 }))),
    );
    await expect(request("/portfolio")).rejects.toBeInstanceOf(ApiError);
  });
  it("does not retry a mutation on failure", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetcher);
    await expect(request("/kill", { reason: "stop" })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

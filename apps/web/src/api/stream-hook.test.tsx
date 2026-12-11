import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useStream } from "./hooks";
it("reconnects with the last cursor, cleans listeners and does not replay duplicate ticks", () => {
  vi.useFakeTimers();
  const sockets: MockSocket[] = [];
  class MockSocket {
    onopen: (() => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    onmessage: ((event: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(public url: string) {
      sockets.push(this);
    }
    close() {}
  }
  vi.stubGlobal("WebSocket", MockSocket);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(() => useStream(true), { wrapper });
  const event = {
    simulated: true,
    seq: 4,
    type: "tick",
    ts: "now",
    payload: { run_id: "a", tick_index: 1, es95: 22, ladder_level: "green" },
  };
  act(() => {
    sockets[0].onopen?.();
    sockets[0].onmessage?.({ data: JSON.stringify(event) });
    sockets[0].onclose?.({ code: 1006 });
    vi.advanceTimersByTime(1000);
  });
  expect(sockets[1].url).toContain("after_seq=4");
  act(() => {
    sockets[1].onmessage?.({ data: JSON.stringify(event) });
  });
  expect(result.current.state.history).toHaveLength(1);
  unmount();
  vi.runOnlyPendingTimers();
  expect(sockets).toHaveLength(2);
  vi.useRealTimers();
});

it.each([1008, 1013])(
  "resets the reducer cursor when the server refuses resume (%s)",
  (code) => {
    vi.useFakeTimers();
    const sockets: MockSocket[] = [];
    class MockSocket {
      onopen: (() => void) | null = null;
      onclose: ((event: { code: number }) => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public url: string) {
        sockets.push(this);
      }
      close() {}
    }
    vi.stubGlobal("WebSocket", MockSocket);
    const client = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result, unmount } = renderHook(() => useStream(true), { wrapper });
    const tick = (seq: number) => ({
      simulated: true,
      seq,
      type: "tick",
      ts: "now",
      payload: {
        run_id: "new",
        tick_index: seq,
        es95: 22,
        ladder_level: "green",
      },
    });
    act(() => {
      sockets[0].onmessage?.({ data: JSON.stringify(tick(400)) });
      sockets[0].onclose?.({ code });
      vi.advanceTimersByTime(1000);
    });
    act(() => sockets[1].onmessage?.({ data: JSON.stringify(tick(2)) }));
    expect(result.current.state.cursor).toBe(2);
    expect(result.current.state.history).toHaveLength(1);
    unmount();
    vi.useRealTimers();
  },
);

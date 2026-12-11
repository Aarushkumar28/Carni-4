import { PreviewScreen } from "./Preview";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, errorText } from "../api/client";
import { useAction, useRead } from "../api/hooks";
import type { PaperInput, Replay, PaperEntry } from "../api/types";
import {
  Confirm,
  Empty,
  Failure,
  Loading,
  Panel,
  ActionError,
} from "../components/DeskUI";
import { PriceChart } from "../components/PriceChart";
import { DEFAULT_PAPER_SIZE, INVALIDATE_MS, ZERO } from "../constants";
import { money, number, percent, rho, utc } from "../format";
import { strategyName } from "../language";
export function Trade({ replay, kill }: { replay: Replay; kill: boolean }) {
  const [candidatesOpen, setCandidatesOpen] = useState(false);
  const [symbol, setSymbol] = useState("BTC-PERP");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [size, setSize] = useState(DEFAULT_PAPER_SIZE);
  const draft = JSON.stringify({
    symbol,
    side,
    size,
    run: replay.run_id,
    tick: replay.tick_index,
  });
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(draft), INVALIDATE_MS);
    return () => clearTimeout(timer);
  }, [draft]);
  const ready =
    draft === debounced &&
    Number.isFinite(Number(size)) &&
    Number(size) > ZERO &&
    replay.status === "paused";
  const portfolio = useRead(["desk", "portfolio"], api.portfolio);
  const underlying =
    portfolio.data?.positions?.find((p) => p.instrument.symbol === symbol)
      ?.instrument.underlying ?? symbol.split("-")[ZERO];
  const prices = useRead(
    ["desk", "prices", replay.run_id, replay.tick_index, underlying],
    (signal) => api.prices(`${underlying}-PERP`, replay.tick_index, signal),
  );
  const orders = useRead(
    ["desk", "paper-orders", replay.run_id],
    api.paperOrders,
  );
  const check = useRead(
    ["desk", "preflight", draft],
    (signal) => api.preflight({ symbol, side, size: Number(size) }, signal),
    ready,
  );
  const result = ready ? check.data : undefined;
  const action = useAction();
  const [confirm, setConfirm] = useState(false);
  const [placed, setPlaced] = useState<{
    draft: string;
    order: PaperEntry;
  } | null>(null);
  const pendingKey = useRef<{ draft: string; key: string } | null>(null);
  const disabled =
    kill ||
    action.isPending ||
    !result ||
    result.run_id !== replay.run_id ||
    result.tick_index !== replay.tick_index ||
    placed?.draft === draft;
  const instruments = [
    ...new Set([
      "BTC-PERP",
      "ETH-PERP",
      ...(portfolio.data?.positions?.map((p) => p.instrument.symbol) ?? []),
    ]),
  ];
  function place(quantity: number, override: boolean) {
    if (disabled || !result || result.verdict === "blocked") return;
    const requestDraft = JSON.stringify({ draft, quantity, override });
    if (pendingKey.current?.draft !== requestDraft)
      pendingKey.current = { draft: requestDraft, key: crypto.randomUUID() };
    const body: PaperInput = {
      symbol,
      side,
      size: quantity,
      run_id: replay.run_id,
      tick_index: replay.tick_index,
      idempotency_key: pendingKey.current.key,
      confirm_override: override,
    };
    action.mutate(
      async () => {
        const order = await api.placePaper(body);
        setPlaced({ draft, order });
        setConfirm(false);
        return order;
      },
      { onError: () => setConfirm(false) },
    );
  }
  return (
    <div className="trade-grid">
      <div>
        <Panel title={`${underlying} replay price`}>
          <p>
            Model-generated prices, 6-hour samples, interpolated between daily
            values. Markers show daily points only. The chart shows the
            underlying price; paper fills use the selected instrument's model
            mark.
          </p>
          {prices.isPending ? (
            <Loading />
          ) : prices.error ? (
            <Failure error={prices.error} retry={() => void prices.refetch()} />
          ) : (
            <PriceChart points={prices.data.items} />
          )}
        </Panel>
        <Panel title="Your positions">
          {portfolio.error ? (
            <Failure
              error={portfolio.error}
              retry={() => void portfolio.refetch()}
            />
          ) : portfolio.isPending ? (
            <Loading />
          ) : portfolio.data.positions?.length ? (
            <ul>
              {portfolio.data.positions.map((p) => (
                <li key={`${p.strategy_id}-${p.instrument.symbol}`}>
                  {strategyName(p.strategy_id ?? "MANUAL")} ·{" "}
                  {p.instrument.symbol} · {number(p.size)}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No positions available.</Empty>
          )}
        </Panel>
      </div>
      <div>
        <Panel title="Paper order">
          <div className="actions">
            <button
              aria-pressed={side === "buy"}
              onClick={() => setSide("buy")}
            >
              Buy
            </button>
            <button
              aria-pressed={side === "sell"}
              onClick={() => setSide("sell")}
            >
              Sell
            </button>
          </div>
          <label>
            Instrument
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {instruments.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Size
            <input
              inputMode="decimal"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            />
          </label>
          <p>
            Simulated fill at the replay mark. Nothing is sent to an exchange.
            MANUAL exposure; suggestions only.
          </p>
        </Panel>
        <Panel title="Guardian preflight">
          <ActionError error={action.error} />
          {kill ? (
            <p role="status">The kill switch is on. Paper entry is blocked.</p>
          ) : null}
          {replay.status !== "paused" ? (
            <p>Pause replay in Demo controls to check and place an order.</p>
          ) : !ready ? (
            <p role="status">Enter a valid size. Updating order check…</p>
          ) : check.error ? (
            <Failure error={check.error} retry={() => void check.refetch()} />
          ) : !result ? (
            <Loading />
          ) : (
            <>
              <p
                role="status"
                className={`chip ${result.verdict === "fits" ? "green" : "amber"}`}
              >
                {result.verdict === "fits"
                  ? "Fits your limits"
                  : result.verdict === "too_big"
                    ? "Too big for your limit"
                    : "Blocked"}
              </p>
              {result.verdict === "blocked" ? (
                <p>{errorText(new ApiError(result.reason_code, ZERO))}</p>
              ) : (
                <>
                  <p>Worst-case loss (95%)</p>
                  <strong>
                    {money(result.es_before)} → {money(result.es_after)} (
                    {money(result.delta_usd)})
                  </strong>
                  {!result.pct_suppressed && result.percent !== null ? (
                    <p>Change {percent(result.percent)}</p>
                  ) : (
                    <p>Percent unavailable for a small base.</p>
                  )}
                  <p>
                    Structural overlap from scenarios; a new order has no
                    observed history (n in days unavailable).
                  </p>
                  {result.overlap.map((p) => (
                    <p key={p.strategy_id}>
                      {strategyName(p.strategy_id)}: move-together score in
                      stress {rho(p.structural.rho_stress)}. This is a scenario
                      score, not a percentage of days.
                    </p>
                  ))}
                  {result.limit_usage_after?.map((u) => (
                    <p key={u.strategy_id}>
                      {strategyName(u.strategy_id)}: {money(u.used_usd)} of{" "}
                      {money(u.limit_usd)} risk limit ({percent(u.utilisation)}
                      ).
                    </p>
                  ))}
                  <p>
                    Evaluated at {utc(result.ts)}. Advisory only. Separate
                    single-order what-if; earlier paper entries are excluded.
                  </p>
                  {result.verdict === "too_big" &&
                  result.largest_fitting_size > ZERO ? (
                    <button
                      disabled={disabled}
                      className="primary"
                      onClick={() => place(result.largest_fitting_size, false)}
                    >
                      Reduce size to {number(result.largest_fitting_size)} and
                      place
                    </button>
                  ) : null}
                  <button
                    disabled={disabled}
                    onClick={() =>
                      result.verdict === "too_big"
                        ? setConfirm(true)
                        : place(Number(size), false)
                    }
                  >
                    {result.verdict === "too_big"
                      ? "Place anyway"
                      : "Place paper order"}
                  </button>
                </>
              )}
            </>
          )}
          {placed?.draft === draft ? (
            <p role="status">
              Paper order recorded: {placed.order.symbol}{" "}
              {number(placed.order.size)} at {money(placed.order.fill_price)}.
              Single-order after-trade what-if:{" "}
              {money(placed.order.after_trade.es95)}. Replay unchanged.
            </p>
          ) : null}
        </Panel>
      </div>
      <Panel title="Your paper orders">
        {orders.isPending ? (
          <Loading />
        ) : orders.error ? (
          <Failure error={orders.error} retry={() => void orders.refetch()} />
        ) : orders.data.items.length === ZERO ? (
          <Empty>No paper orders in this run.</Empty>
        ) : (
          orders.data.items.map((o) => (
            <div key={o.id}>
              <p>
                {o.side} {number(o.size)} {o.symbol} at {money(o.fill_price)} ·{" "}
                {utc(o.ts)}{" "}
                {o.override ? "· Over-limit override confirmed" : ""}
              </p>
              <p>
                Single-order after-trade what-if: {money(o.after_trade.es95)}.
                Separate ledger; replay unchanged.
              </p>
            </div>
          ))
        )}
      </Panel>
      <details
        className="candidate-analysis"
        onToggle={(e) => setCandidatesOpen(e.currentTarget.open)}
      >
        <summary>Compare candidate strategies</summary>
        {candidatesOpen ? <PreviewScreen replay={replay} /> : null}
      </details>
      {confirm && result ? (
        <Confirm
          title="Place over-limit paper order"
          label="Confirm paper override"
          busy={action.isPending}
          onCancel={() => setConfirm(false)}
          onConfirm={() => place(Number(size), true)}
        >
          <p>
            This order exceeds the modelled risk limit. Confirm a simulated
            paper fill only; no exchange order is sent.
          </p>
          <p>
            Worst-case loss (95%): {money(result.es_before)} →{" "}
            {money(result.es_after)}.
          </p>
        </Confirm>
      ) : null}
    </div>
  );
}

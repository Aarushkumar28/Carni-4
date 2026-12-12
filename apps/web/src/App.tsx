import { PortfolioExposure } from "./screens/PortfolioExposure";
import { usePaperRisk } from "./api/usePaperRisk";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { areas, type Area } from "./screens";
import { api } from "./api/client";
import { PAPER_UI } from "./api/paper";
import { Marketplace } from "./screens/Marketplace";
import { TradingBot } from "./screens/TradingBot";
import { Intelligence } from "./screens/Intelligence";
import type { CompareSeed } from "./api/intelligence";
import { MyStrategies, PaperPortfolio } from "./screens/HistoricalPaper";
import { PaperRiskPanel, PaperTrade } from "./screens/PaperTrade";
import { SettingsScreen } from "./screens/Settings";
import { Audit } from "./screens/Audit";
import { Failure, Loading } from "./components/DeskUI";
import { money, utc } from "./format";
import { ONE, TIME_UNITS } from "./constants";

export default function App() {
  const [area, setArea] = useState<Area>("Risk Desk");
  const [view, setView] = useState("");
  const [seed, setSeed] = useState<CompareSeed>();
  const risk = usePaperRisk();
  const settings = useQuery({
    queryKey: ["desk", "settings"],
    queryFn: ({ signal }) => api.settings(signal),
    refetchInterval: PAPER_UI.riskPollMs,
  });
  const book = risk.error ? undefined : risk.data;
  const mode = book?.account.execution_mode;
  const source = !book?.market_as_of
    ? "Awaiting prices"
    : mode === "historical_paper_replay"
      ? "Recorded"
      : book.quote_status
        ? "Last observed"
        : "Live";
  function go(next: Area, subview = "") {
    setArea(next);
    setView(subview);
  }
  function compare(id: string) {
    setSeed({ id, mode: "backtest" });
    go("Risk Desk", "compare");
  }
  const settingsPanel = settings.error ? (
    <Failure error={settings.error} retry={() => void settings.refetch()} />
  ) : settings.data ? (
    <SettingsScreen settings={settings.data} />
  ) : (
    <Loading />
  );
  return (
    <div className="app terminal">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            G
          </span>
          <h1>Guardian</h1>
        </div>
        <div className="ticker" aria-label="Market readings">
          {(["BTCUSD", "ETHUSD"] as const).map((symbol) => (
            <span key={symbol}>
              <small>{symbol}</small>
              <b>
                {book?.quotes[symbol] != null
                  ? money(book.quotes[symbol]!, PAPER_UI.currencyDigits)
                  : "—"}
              </b>
            </span>
          ))}
          <span title="Options implied volatility is unavailable from the current candle feed">
            <small>IV</small>
            <b>Unavailable</b>
          </span>
          <span className="source">{source}</span>
        </div>
        <div className="account-actions">
          <details className="provenance">
            <summary>Paper</summary>
            <div>
              <strong>Paper account</strong>
              <p>
                Trades are simulated. No real orders are sent. Marketplace
                creators are demo creators. Not financial advice.
              </p>
              <p>
                BTC and ETH use finalized Delta India candles from this
                account’s session. Risk uses simulated two-day scenarios. The
                feed supplies no option IV.
              </p>
              {book?.market_as_of && (
                <p>
                  Prices as of{" "}
                  {utc(
                    new Date(
                      book.market_as_of * TIME_UNITS.millisecondsPerSecond,
                    ).toISOString(),
                  )}
                </p>
              )}
            </div>
          </details>
          <button onClick={() => go("Activity", "settings")}>
            Kill switch:{" "}
            {settings.data && !settings.error
              ? settings.data.kill_switch
                ? "ON"
                : "off"
              : "unknown"}
          </button>
        </div>
      </header>
      <nav aria-label="Primary">
        {areas.map((item) => (
          <button
            key={item}
            aria-current={area === item ? "page" : undefined}
            onClick={() => go(item)}
          >
            {item}
          </button>
        ))}
      </nav>
      <main id="main" tabIndex={-ONE}>
        <div className="area-title">
          <h2>{area}</h2>
          {area === "Risk Desk" && (
            <button
              className="primary"
              onClick={() => setView(view === "trade" ? "" : "trade")}
            >
              {view === "trade" ? "Close preview" : "Preview a trade"}
            </button>
          )}
        </div>
        {area === "Risk Desk" &&
          (view === "compare" ? (
            <Intelligence seed={seed} />
          ) : view === "trade" ? (
            <PaperTrade
              kill={
                settings.isError || !settings.data || settings.data.kill_switch
              }
              openStrategies={() => go("Marketplace", "instances")}
            />
          ) : (
            <>
              <PaperRiskPanel />
              <PortfolioExposure />
              <PaperPortfolio />
              <button onClick={() => go("Marketplace", "instances")}>
                Manage strategies
              </button>
            </>
          ))}
        {area === "Marketplace" && (
          <>
            <div className="subnav">
              <button
                aria-pressed={view !== "instances"}
                onClick={() => setView("")}
              >
                Browse algorithms
              </button>
              <button
                aria-pressed={view === "instances"}
                onClick={() => setView("instances")}
              >
                My strategies
              </button>
            </div>
            {view === "instances" ? (
              <MyStrategies
                onCompare={(id, otherId, mode) => {
                  setSeed({ id, otherId, mode });
                  go("Risk Desk", "compare");
                }}
              />
            ) : (
              <Marketplace onCompare={compare} />
            )}
          </>
        )}
        {area === "Trading Bot" && <TradingBot onCompare={compare} />}
        {area === "Activity" && (
          <>
            <div className="subnav">
              <button
                aria-pressed={view !== "settings"}
                onClick={() => setView("")}
              >
                Audit log
              </button>
              <button
                aria-pressed={view === "settings"}
                onClick={() => setView("settings")}
              >
                Controls
              </button>
            </div>
            {view === "settings" ? settingsPanel : <Audit />}
          </>
        )}
      </main>
    </div>
  );
}

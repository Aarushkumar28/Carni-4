import { Trade } from "./screens/Trade";
import { lazy, Suspense, useState } from "react";
import { api } from "./api/client";
import { useHealth, useRead, useStream } from "./api/hooks";
import { Footer } from "./components/Footer";
import { ReplayBar } from "./components/ReplayBar";
import { SimulatedBadge } from "./components/SimulatedBadge";
import { Failure, Loading } from "./components/DeskUI";
import { findScreen, SCREENS, type ScreenId } from "./screens";
import { Overview } from "./screens/Overview";
import { Collision } from "./screens/Collision";
import { PreviewScreen } from "./screens/Preview";
import { Inbox } from "./screens/Inbox";
import { BudgetScreen } from "./screens/Budget";
import { Audit } from "./screens/Audit";
import { SettingsScreen } from "./screens/Settings";
import { utc } from "./format";
import { Compare } from "./screens/Compare";
import type { CompareSeed } from "./api/intelligence";
const PaperTrade = lazy(() =>
  import("./screens/PaperTrade").then((m) => ({ default: m.PaperTrade })),
);
const PaperRiskPanel = lazy(() =>
  import("./screens/PaperTrade").then((m) => ({ default: m.PaperRiskPanel })),
);
const TradingBot = lazy(() =>
  import("./screens/TradingBot").then((module) => ({
    default: module.TradingBot,
  })),
);
const Intelligence = lazy(() =>
  import("./screens/Intelligence").then((module) => ({
    default: module.Intelligence,
  })),
);
const Marketplace = lazy(() =>
  import("./screens/Marketplace").then((module) => ({
    default: module.Marketplace,
  })),
);
const MyStrategies = lazy(() =>
  import("./screens/HistoricalPaper").then((module) => ({
    default: module.MyStrategies,
  })),
);
const PaperPortfolio = lazy(() =>
  import("./screens/HistoricalPaper").then((module) => ({
    default: module.PaperPortfolio,
  })),
);

function Desk() {
  const [screenId, setScreenId] = useState<ScreenId>("overview");
  const [comparison, setComparison] = useState<CompareSeed | undefined>();
  function compare(seed: CompareSeed) {
    setComparison(seed);
    setScreenId("intelligence");
  }
  const replay = useRead(["desk", "replay"], api.replay);
  const settings = useRead(["desk", "settings"], api.settings);
  const stream = useStream(true);
  if (replay.isPending || settings.isPending) return <Loading />;
  if (replay.error || settings.error)
    return (
      <Failure
        error={replay.error ?? settings.error}
        retry={() => {
          void replay.refetch();
          void settings.refetch();
        }}
      />
    );
  const historical = [
    "marketplace",
    "trading-bot",
    "intelligence",
    "my-strategies",
    "paper-portfolio",
    "paper-trade",
  ].includes(screenId);
  const active = findScreen(screenId);
  const history =
    stream.state.runId === replay.data.run_id ? stream.state.history : [];
  return (
    <>
      {!historical && (
        <section aria-label="Legacy synthetic replay account">
          <div className="connection">
            <span
              className={stream.status === "Connected" ? "positive" : "warning"}
              role="status"
            >
              Stream: {stream.status}
            </span>
            <span className={settings.data.kill_switch ? "negative" : "muted"}>
              Kill switch {settings.data.kill_switch ? "ON" : "off"}
            </span>
          </div>
          {settings.data.kill_switch ? (
            <div role="status" className="kill-banner">
              Kill switch ON · approvals blocked · Gate vetoes every signal
            </div>
          ) : null}
          {stream.notice ? (
            <p role="status" className="notice amber">
              {stream.notice}
            </p>
          ) : null}
          <p
            id="data-freshness"
            role="status"
            className={`notice ${stream.stale ? "amber" : ""}`}
          >
            {stream.stale
              ? "All live figures are stale."
              : "Live data synchronized."}{" "}
            Last verified update:{" "}
            {stream.lastReceivedAt
              ? utc(stream.lastReceivedAt)
              : "not yet received"}
            .
          </p>
          <details className="demo-drawer">
            <summary>Demo controls</summary>
            <ReplayBar
              key={replay.data.run_id}
              replay={replay.data}
              history={history}
            />
          </details>
        </section>
      )}
      <div className="desk-layout">
        <nav aria-label="Primary">
          {SCREENS.filter(
            (s) =>
              !historical ||
              [
                "marketplace",
                "trading-bot",
                "intelligence",
                "my-strategies",
                "paper-portfolio",
                "paper-trade",
                "stress-lab",
                "settings",
              ].includes(s.id),
          ).map((s) => (
            <button
              key={s.id}
              aria-current={s.id === screenId ? "page" : undefined}
              onClick={() => setScreenId(s.id)}
            >
              {s.label}
            </button>
          ))}
        </nav>
        <main
          id="main"
          data-stale={!historical && stream.stale}
          aria-describedby={historical ? undefined : "data-freshness"}
        >
          <div className="page-heading">
            <div>
              <p className="eyebrow">{active.label}</p>
              <h2>{active.title}</h2>
              <p className="muted">{active.description}</p>
            </div>
            <SimulatedBadge compact />
          </div>
          {!historical && (
            <p className="muted">
              Legacy synthetic replay portfolio · simulated market scenarios
            </p>
          )}
          {screenId === "marketplace" ? (
            <Suspense fallback={<Loading />}>
              <Marketplace
                onCompare={(id) => compare({ id, mode: "backtest" })}
              />
            </Suspense>
          ) : screenId === "trading-bot" ? (
            <Suspense fallback={<Loading />}>
              <TradingBot
                onCompare={(id) => compare({ id, mode: "backtest" })}
              />
            </Suspense>
          ) : screenId === "intelligence" ? (
            <Suspense fallback={<Loading />}>
              <PaperRiskPanel />
              <Intelligence
                key={
                  comparison
                    ? `${comparison.id}:${comparison.otherId ?? ""}`
                    : "direct"
                }
                seed={comparison}
              />
            </Suspense>
          ) : screenId === "my-strategies" ? (
            <Suspense fallback={<Loading />}>
              <MyStrategies
                onCompare={(id, otherId, mode) =>
                  compare({ id, otherId, mode })
                }
              />
            </Suspense>
          ) : screenId === "paper-portfolio" ? (
            <Suspense fallback={<Loading />}>
              <PaperPortfolio />
            </Suspense>
          ) : screenId === "paper-trade" ? (
            <Suspense fallback={<Loading />}>
              <PaperTrade
                kill={settings.data.kill_switch}
                openStrategies={() => setScreenId("my-strategies")}
              />
            </Suspense>
          ) : screenId === "stress-lab" ? (
            <Overview history={history} />
          ) : screenId === "trade" ? (
            <Trade
              key={replay.data.run_id}
              replay={replay.data}
              kill={settings.data.kill_switch}
            />
          ) : screenId === "overview" ? (
            <Overview history={history} />
          ) : screenId === "collision" ? (
            <Collision replay={replay.data} />
          ) : screenId === "preview" ? (
            <PreviewScreen replay={replay.data} />
          ) : screenId === "inbox" ? (
            <Inbox key={replay.data.run_id} kill={settings.data.kill_switch} />
          ) : screenId === "budget" ? (
            <BudgetScreen replay={replay.data} />
          ) : screenId === "audit" ? (
            <Audit />
          ) : screenId === "settings" ? (
            <SettingsScreen settings={settings.data} />
          ) : (
            <Compare />
          )}
        </main>
      </div>
    </>
  );
}
export default function App() {
  const health = useHealth();
  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            G
          </span>
          <div>
            <h1>Guardian</h1>
            <p>Portfolio risk desk</p>
          </div>
        </div>
        <SimulatedBadge />
      </header>
      {health.error ? (
        <main id="main">
          <Failure error={health.error} retry={() => void health.refetch()} />
        </main>
      ) : health.isPending || !health.data.warm ? (
        <main id="main" className="warming">
          <h2>Warming up</h2>
          <p role="status">
            Waiting for the frozen replay’s risk contexts. Readiness is checked
            automatically.
          </p>
        </main>
      ) : (
        <Desk />
      )}
      <Footer />
    </div>
  );
}

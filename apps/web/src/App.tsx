import { Trade } from "./screens/Trade";
import { useState } from "react";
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

function Desk() {
  const [screenId, setScreenId] = useState<ScreenId>("overview");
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
  const active = findScreen(screenId);
  const history =
    stream.state.runId === replay.data.run_id ? stream.state.history : [];
  return (
    <>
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
      <div className="desk-layout">
        <nav aria-label="Primary">
          {SCREENS.map((s) => (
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
          data-stale={stream.stale}
          aria-describedby="data-freshness"
        >
          <div className="page-heading">
            <div>
              <p className="eyebrow">{active.label}</p>
              <h2>{active.title}</h2>
              <p className="muted">{active.description}</p>
            </div>
            <SimulatedBadge compact />
          </div>
          {screenId === "trade" ? (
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

import { api } from "../api/client";
import { useRead } from "../api/hooks";
import {
  Failure,
  Loading,
  Panel,
  LevelChip,
  UsageBar,
  Empty,
} from "../components/DeskUI";
import { money, number, percent } from "../format";
import { strategyName } from "../language";
import { ZERO } from "../constants";
import { Inbox } from "./Inbox";
import { Overview } from "./Overview";
import type { Tick } from "../api/types";
export function Home({
  kill,
  history,
  onActivity,
  onOverlap,
}: {
  kill: boolean;
  history: Tick[];
  onActivity: () => void;
  onOverlap: () => void;
}) {
  const portfolio = useRead(["desk", "portfolio"], api.portfolio);
  const actions = useRead(["desk", "interventions"], api.interventions);
  if (portfolio.isPending) return <Loading />;
  if (portfolio.error)
    return (
      <Failure error={portfolio.error} retry={() => void portfolio.refetch()} />
    );
  const p = portfolio.data;
  const active = p.strategies.filter((s) => s.position_count > ZERO);
  const highest = active
    .filter((s) => Number.isFinite(s.utilisation))
    .sort((a, b) => b.utilisation - a.utilisation)[ZERO];
  const pending = actions.data?.items.filter((a) => a.status === "proposed");
  return (
    <>
      <section
        className={`home-headline notice ${p.ladder_level}`}
        aria-label="Portfolio status"
      >
        <p className="eyebrow">Risk is {p.ladder_level.toUpperCase()}</p>
        <h3>
          {highest
            ? `${strategyName(highest.id)} is using ${percent(highest.utilisation)} of its risk limit`
            : active.length === ZERO
              ? "No active strategy exposure"
              : "Risk usage is unavailable"}
        </h3>
        <p>
          {pending
            ? `${number(pending.length)} suggested actions are waiting.`
            : "Checking suggested actions…"}{" "}
          All actions are simulated; no exchange orders are sent.
        </p>
        <div className="actions">
          <button className="primary" onClick={onActivity}>
            Review actions
          </button>
          <button onClick={onOverlap}>See overlap</button>
        </div>
      </section>
      <div className="metrics">
        <Panel title="Worst-case loss (95%)">
          <div className="big-number">{money(p.book.es95)}</div>
          <p>Expected loss in the worst 5% of modelled cases.</p>
          <span className="chip">{p.book.confidence} confidence</span>
        </Panel>
        <Panel title="Likely range">
          <strong>
            {money(p.book.ci_low)} to {money(p.book.ci_high)}
          </strong>
          <p>
            Bootstrap uncertainty interval for the loss estimate; wider means
            less certainty.
          </p>
        </Panel>
        <Panel title="Strategies">
          <div className="big-number">{number(active.length)}</div>
          <p>
            {["red", "amber", "green"]
              .map(
                (level) =>
                  `${number(active.filter((s) => s.level === level).length)} ${level}`,
              )
              .join(" · ")}
          </p>
        </Panel>
      </div>
      {!p.book.coverage_valid ? (
        <p role="status" className="notice amber">
          Insufficient stress coverage. Review the risk estimate before acting.
        </p>
      ) : (
        <p className="muted">Stress coverage valid.</p>
      )}
      {p.book.warnings.length > ZERO ? (
        <p role="status" className="notice amber">
          The model reported limitations. Review risk evidence below.
        </p>
      ) : null}
      <Panel title="Your strategies">
        <p>Bars show risk used; the white marker is the limit.</p>
        {active.length === ZERO ? (
          <Empty>No active strategies.</Empty>
        ) : (
          active.map((s) => (
            <div className="strategy-row" key={s.id}>
              <div>
                <strong>{strategyName(s.id)}</strong>
                <small>
                  {s.is_manual
                    ? "Your own trade · suggestions only"
                    : s.id === "A"
                      ? "Marketplace · demo configuration"
                      : s.id === "B"
                        ? "Trading Bot · demo configuration"
                        : "Demo configuration"}
                </small>
              </div>
              <LevelChip level={s.level ?? p.ladder_level} />
              <UsageBar
                id={s.id}
                utilisation={s.utilisation}
                level={s.level ?? p.ladder_level}
              />
            </div>
          ))
        )}
      </Panel>
      <Panel title="Needs your attention">
        <Inbox kill={kill} attention />
      </Panel>
      <details>
        <summary>Risk evidence</summary>
        <Overview history={history} />
      </details>
    </>
  );
}

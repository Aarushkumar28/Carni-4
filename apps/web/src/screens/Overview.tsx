import { strategyName } from "../language";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import type { Tick } from "../api/types";
import { CHART, ONE, ZERO } from "../constants";
import { money, number, utc } from "../format";
import {
  Empty,
  Failure,
  LevelChip,
  Loading,
  Panel,
  UsageBar,
} from "../components/DeskUI";

function HistoryChart({ history }: { history: Tick[] }) {
  if (history.length < ONE)
    return (
      <Empty>
        Play or seek the replay to collect observed worst-case loss (95%) ticks.
      </Empty>
    );
  const low = Math.min(...history.map((t) => t.es95)),
    high = Math.max(...history.map((t) => t.es95));
  const first = history[ZERO].tick_index,
    last = history[history.length - ONE].tick_index;
  const x = (tick: number) =>
    CHART.padding +
    ((tick - first) / Math.max(ONE, last - first)) *
      (CHART.width - CHART.padding - CHART.padding);
  const y = (es: number) =>
    CHART.height -
    CHART.padding -
    ((es - low) / Math.max(ONE, high - low)) *
      (CHART.height - CHART.padding - CHART.padding);

  const changes = history.filter(
    (t, i) => i === ZERO || history[i - ONE].ladder_level !== t.ladder_level,
  );
  return (
    <>
      <div className="chart-labels">
        <span>{money(high)}</span>
        <span>Observed ticks only · current run</span>
        <span>{money(low)}</span>
      </div>
      <svg
        role="img"
        aria-label="Observed worst-case loss (95%) in USD with ladder transitions"
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        className="history-chart"
      >
        {history.map((t, i) =>
          i > ZERO && t.tick_index === history[i - ONE].tick_index + ONE ? (
            <line
              key={t.tick_index}
              x1={x(history[i - ONE].tick_index)}
              y1={y(history[i - ONE].es95)}
              x2={x(t.tick_index)}
              y2={y(t.es95)}
              stroke="currentColor"
              strokeWidth={ONE}
            />
          ) : null,
        )}
        {history.map((t) => (
          <circle
            key={`point-${t.tick_index}`}
            cx={x(t.tick_index)}
            cy={y(t.es95)}
            r={ONE}
            fill="currentColor"
          />
        ))}
        {changes.map((t) => (
          <g key={t.tick_index}>
            <circle
              cx={x(t.tick_index)}
              cy={y(t.es95)}
              r={ONE + ONE}
              className={`dot-${t.ladder_level}`}
            />
            <title>{`Tick ${t.tick_index}: ${t.ladder_level}, ${money(t.es95)}`}</title>
          </g>
        ))}
      </svg>
      <p className="muted">
        Ticks {number(first)}–{number(last)}. Ladder changes are marked; gaps
        contain no inferred data.
      </p>
    </>
  );
}
export function Overview({ history }: { history: Tick[] }) {
  const q = useRead(["desk", "portfolio"], api.portfolio);
  if (q.isPending) return <Loading />;
  if (q.error)
    return <Failure error={q.error} retry={() => void q.refetch()} />;
  const p = q.data;
  return (
    <>
      <div className="metrics">
        <Panel title="Portfolio worst-case loss (95%)">
          <div className="big-number">{money(p.book.es95)}</div>
          <p>
            Expected shortfall averages modeled losses in the worst 5% of
            two-day scenarios · USD
          </p>
          <div className="actions">
            <LevelChip level={p.ladder_level} />
            <span className="chip">{p.book.confidence} confidence</span>
          </div>
        </Panel>
        <Panel title="Uncertainty & coverage">
          <strong>
            {money(p.book.ci_low)} — {money(p.book.ci_high)}
          </strong>
          <p>Bootstrap confidence interval</p>
          <span className={`chip ${p.book.coverage_valid ? "green" : "amber"}`}>
            {p.book.coverage_valid
              ? "Stress coverage valid"
              : "Insufficient stress coverage"}
          </span>
          <p>{p.book.coverage_note}</p>
        </Panel>
        <Panel title="Market snapshot">
          <strong>{utc(p.ts)}</strong>
          <p>
            Tick {number(p.tick_index)} · {number(p.book.k)} scenarios
          </p>
          <p className="muted">API-derived from the frozen simulated replay.</p>
        </Panel>
      </div>
      <Panel title="Risk over the observed replay">
        <HistoryChart history={history} />
      </Panel>
      {p.book.warnings.map((warning, index) => (
        <div className="notice amber" key={index}>
          <strong>Risk diagnostic warning</strong>
          <pre>{JSON.stringify(warning, null, ONE + ONE)}</pre>
        </div>
      ))}
      <Panel
        title="Strategy risk"
        aside={
          <span className="muted">worst-case loss (95%) contribution, USD</span>
        }
      >
        <div className="table-wrap">
          <table>
            <caption className="sr-only">
              worst-case loss (95%) contribution, USD and live positions
            </caption>
            <thead>
              <tr>
                <th>Strategy</th>
                <th>Level</th>
                <th>Used / risk limit, USD</th>
                <th>Utilisation</th>
                <th>Positions</th>
                <th>Gross notional</th>
              </tr>
            </thead>
            <tbody>
              {p.strategies.map((s) => (
                <tr key={s.id}>
                  <th scope="row">
                    {strategyName(s.id)}
                    {s.is_manual ? (
                      <small className="accent">Suggest-only</small>
                    ) : null}
                  </th>
                  <td>
                    <LevelChip level={s.level ?? p.ladder_level} />
                  </td>
                  <td>
                    {money(s.used)} / {money(s.budget)}
                  </td>
                  <td>
                    <UsageBar
                      id={s.id}
                      utilisation={s.utilisation}
                      level={s.level ?? p.ladder_level}
                    />
                  </td>
                  <td>{number(s.position_count)}</td>
                  <td>{money(s.gross_notional)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {p.strategies.length === ZERO ? (
          <Empty>No live positions at this tick.</Empty>
        ) : null}
      </Panel>
    </>
  );
}

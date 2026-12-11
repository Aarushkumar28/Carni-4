import { useState } from "react";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import type { Replay } from "../api/types";
import { DEFAULT_MULTIPLIER, MULTIPLIERS } from "../constants";
import {
  Empty,
  Failure,
  Loading,
  Panel,
  UsageTable,
} from "../components/DeskUI";
import { hours, money, utc } from "../format";
export function BudgetScreen({ replay }: { replay: Replay }) {
  const [multiplier, setMultiplier] = useState<number>(DEFAULT_MULTIPLIER);
  const paused = replay.status === "paused";
  const q = useRead(
    ["snapshot", "budget", replay.run_id, replay.tick_index, multiplier],
    (signal) => api.budget(multiplier, signal),
    paused,
  );
  if (!paused)
    return <Empty>Pause replay to inspect risk limits at one tick.</Empty>;
  if (q.isPending) return <Loading />;
  if (q.error)
    return <Failure error={q.error} retry={() => void q.refetch()} />;
  return (
    <>
      <div className="toolbar">
        <label>
          Risk limit multiplier
          <select
            value={multiplier}
            onChange={(e) => setMultiplier(Number(e.target.value))}
          >
            {MULTIPLIERS.map((n) => (
              <option key={n} value={n}>
                {n} × initial worst-case loss (95%)
              </option>
            ))}
          </select>
        </label>
        <strong>
          Total worst-case loss (95%) risk limit {money(q.data.total_budget)}
        </strong>
      </div>
      <p className="notice">
        Lead time depends on the risk limit you set; not a prediction. This
        read-only sensitivity does not change the frozen replay.
      </p>
      <Panel title="Strategy risk limit usage">
        <UsageTable items={q.data.strategies} levels={false} />
      </Panel>
      <Panel title="Episode lead times">
        <div className="table-wrap">
          <table>
            <caption>
              First exact band relative to each episode’s own peak-loss close
            </caption>
            <thead>
              <tr>
                <th>Episode starts</th>
                <th>Peak loss day</th>
                <th>First AMBER</th>
                <th>First RED</th>
              </tr>
            </thead>
            <tbody>
              {q.data.lead_time.map((row) => (
                <tr key={row.episode_start}>
                  <th scope="row">{row.episode_start}</th>
                  <td>{row.peak_loss_day}</td>
                  <td>
                    {row.amber ? (
                      <>
                        {utc(row.amber.ts)}
                        <small>
                          {hours(row.amber.hours_before_peak_close)}
                        </small>
                      </>
                    ) : (
                      "Not reached"
                    )}
                  </td>
                  <td>
                    {row.red ? (
                      <>
                        {utc(row.red.ts)}
                        <small>{hours(row.red.hours_before_peak_close)}</small>
                      </>
                    ) : (
                      "Not reached"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

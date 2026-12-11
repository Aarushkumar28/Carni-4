import { useState } from "react";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import type { Replay } from "../api/types";
import {
  Failure,
  Loading,
  Panel,
  PairTable,
  Empty,
} from "../components/DeskUI";
import { money, percent } from "../format";
import { SUPPORTED_ALLOCATION, ZERO } from "../constants";

export function PreviewScreen({ replay }: { replay: Replay }) {
  const [selected, setSelected] = useState("");
  const paused = replay.status === "paused";
  const q = useRead(
    ["snapshot", "rank", replay.run_id, replay.tick_index],
    api.rank,
    paused,
  );
  if (!paused)
    return <Empty>Pause replay to compare candidates at one tick.</Empty>;
  if (q.isPending) return <Loading />;
  if (q.error)
    return <Failure error={q.error} retry={() => void q.refetch()} />;
  const p =
    q.data.items.find((p) => p.candidate_id === selected) ?? q.data.items[ZERO];
  if (!p) return <Empty>No candidate results available.</Empty>;
  return (
    <>
      <div className="toolbar">
        <label>
          Candidate
          <select
            value={p.candidate_id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {q.data.items.map((c) => (
              <option key={c.candidate_id} value={c.candidate_id}>
                {c.candidate_id} · rank {c.rank}
              </option>
            ))}
          </select>
        </label>
        <label title={`Supported allocation: ${money(SUPPORTED_ALLOCATION)}`}>
          Declared allocation, USD
          <input disabled value={money(SUPPORTED_ALLOCATION)} readOnly />
        </label>
        <button onClick={() => void q.refetch()} disabled={q.isFetching}>
          Refresh preview
        </button>
      </div>
      <Panel title="Candidate ranking">
        <p className="muted">
          Sorted by modelled change, not a recommendation.
        </p>
        <div className="candidate-grid">
          {q.data.items.map((c) => (
            <button
              key={c.candidate_id}
              className={`candidate ${c.model_limitation ? "model-limited" : ""} ${c.candidate_id === p.candidate_id ? "selected" : ""}`}
              onClick={() => setSelected(c.candidate_id)}
            >
              <small>
                Rank {c.rank} · candidate {c.candidate_id}
              </small>
              <strong>
                <span className="modelled-delta">
                  {c.delta_usd > ZERO ? "+" : ""}
                  {money(c.delta_usd)}
                </span>
              </strong>
              <span>Modelled worst-case loss (95%) change, USD</span>
              {c.candidate_id === "E" ? (
                <span className="muted">
                  {c.premium_paid_usd != null && c.theta_per_day_usd != null
                    ? `Open premium ${money(c.premium_paid_usd)}; daily theta ${money(c.theta_per_day_usd)}. Not a full-cost-adjusted risk estimate.`
                    : "Premium and daily theta unavailable, so this is not the full cost."}
                </span>
              ) : null}
              {c.model_limitation ? (
                <>
                  <span className="chip amber">Model limitation</span>
                  <span className="muted">
                    Static engine cannot represent trend-following convexity;
                    unreliable in either direction.
                  </span>
                </>
              ) : null}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={`Candidate ${p.candidate_id} · tick ${replay.tick_index}`}>
        <div className="metrics">
          <div>
            <p>worst-case loss (95%) before</p>
            <strong>{money(p.es_before)}</strong>
          </div>
          <div>
            <p>worst-case loss (95%) after</p>
            <strong>{money(p.es_after)}</strong>
          </div>
          <div>
            <p>Change, USD</p>
            <strong>
              <span className="modelled-delta">
                {p.delta_usd > ZERO ? "+" : ""}
                {money(p.delta_usd)}
              </span>
            </strong>
            {p.pct_suppressed || p.delta_pct === null ? (
              <p>Percent suppressed: small base ES.</p>
            ) : (
              <p>{percent(p.delta_pct)} change</p>
            )}
          </div>
        </div>
        {p.model_limitation ? (
          <p className="notice amber">
            Model limitation: the static engine cannot represent trend-following
            convexity; the figure is unreliable in either direction. D is not a
            hedge.
          </p>
        ) : null}
        <p className="muted">
          {p.candidate_id === "E" &&
          p.premium_paid_usd != null &&
          p.theta_per_day_usd != null
            ? `Open premium ${money(p.premium_paid_usd)}; daily theta ${money(p.theta_per_day_usd)}. Current open positions only; risk change is not adjusted for full cost.`
            : "Premium and daily theta are unavailable for this candidate. No cost estimate is inserted."}
        </p>
      </Panel>
      <Panel title="Candidate collisions">
        <PairTable pairs={p.collisions} method="structural" />
      </Panel>
      <Panel title="Dated shock replay">
        <div className="table-wrap">
          <table>
            <caption>Simulated net loss · USD (negative means a gain)</caption>
            <thead>
              <tr>
                <th>Day</th>
                <th>Without candidate</th>
                <th>With candidate</th>
              </tr>
            </thead>
            <tbody>
              {p.shock_replay.map((s) => (
                <tr key={s.day}>
                  <th scope="row">{s.day}</th>
                  <td>{money(s.loss_without)}</td>
                  <td>{money(s.loss_with)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

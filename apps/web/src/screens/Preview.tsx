import { useState } from "react";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import type { Replay } from "../api/types";
import {
  Failure,
  Loading,
  Panel,
  PairTable,
  SignedDelta,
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
        <div className="candidate-grid">
          {q.data.items.map((c) => (
            <button
              key={c.candidate_id}
              className={`candidate ${c.candidate_id === p.candidate_id ? "selected" : ""}`}
              onClick={() => setSelected(c.candidate_id)}
            >
              <small>
                Rank {c.rank} · candidate {c.candidate_id}
              </small>
              <strong>
                <SignedDelta value={c.delta_usd} />
              </strong>
              <span>Change in ES95, USD</span>
              {c.model_limitation ? (
                <span className="chip amber">Model limitation</span>
              ) : null}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={`Candidate ${p.candidate_id} · tick ${replay.tick_index}`}>
        <div className="metrics">
          <div>
            <p>ES95 before</p>
            <strong>{money(p.es_before)}</strong>
          </div>
          <div>
            <p>ES95 after</p>
            <strong>{money(p.es_after)}</strong>
          </div>
          <div>
            <p>Change, USD</p>
            <strong>
              <SignedDelta value={p.delta_usd} />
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
            Model limitation: path-dependent, not credited.{" "}
            {p.model_limitation_note}. Do not present D as a hedge.
          </p>
        ) : null}
        <p className="muted">
          Premium and daily theta are unavailable from the frozen API. No cost
          estimate is inserted.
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

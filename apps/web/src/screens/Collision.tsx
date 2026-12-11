import { useState } from "react";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import {
  Empty,
  Failure,
  Loading,
  Panel,
  PairTable,
} from "../components/DeskUI";
import { strategyName } from "../language";
import { number, rho, utc } from "../format";
import type { Replay } from "../api/types";
import { ZERO } from "../constants";
export function Collision({ replay }: { replay: Replay }) {
  const [method, setMethod] = useState<"empirical" | "structural">("empirical");
  const q = useRead(["snapshot", "collisions", replay.run_id], api.collisions);
  const book = useRead(["desk", "portfolio"], api.portfolio);
  if (q.isPending || book.isPending) return <Loading />;
  if (q.error || book.error)
    return (
      <Failure
        error={q.error ?? book.error}
        retry={() => {
          void q.refetch();
          void book.refetch();
        }}
      />
    );
  const active = new Set(
    book.data.strategies
      .filter((s) => s.position_count > ZERO)
      .map((s) => s.id),
  );
  const pairs = q.data[method].filter(
    (p) => active.has(p.a) && active.has(p.b),
  );
  return (
    <>
      <div className="actions">
        <button
          aria-pressed={method === "empirical"}
          onClick={() => setMethod("empirical")}
        >
          Observed overlap
        </button>
        <button
          aria-pressed={method === "structural"}
          onClick={() => setMethod("structural")}
        >
          Scenario overlap
        </button>
      </div>
      <p>
        Only strategies with positions in the current replay book appear here.
        Paper ledger entries and hypothetical candidates are excluded.
      </p>
      <p>
        Move-together scores range from negative to positive; they are not a
        percentage of days. Observed overlap measures active daily P&amp;L;
        scenario overlap measures modelled responses to shocks.
      </p>
      {method === "empirical" ? (
        <p>
          Observation counts are effective days in calm / normal / stress
          markets. Low-confidence pairs are never highlighted.
        </p>
      ) : (
        <p>
          Scenario overlap describes the peak-exposure book at{" "}
          {utc(q.data.structural_as_of)}, filtered to names active now. It is
          not a current-tick recalculation. Observed-day counts do not apply.
        </p>
      )}
      {pairs.length === ZERO ? (
        <Empty>No pairs available for the currently running strategies.</Empty>
      ) : (
        pairs.map((p) => (
          <Panel
            key={`${p.a}-${p.b}`}
            title={`${strategyName(p.a)} and ${strategyName(p.b)}`}
          >
            {method === "empirical" && p.low_confidence ? (
              <p className="chip amber">Low confidence</p>
            ) : null}
            <p>
              These strategies have a move-together score of {rho(p.rho_calm)}{" "}
              in calm markets and {rho(p.rho_stress)} in stress. This describes
              their measured relationship; it does not predict future losses.
            </p>
            <p>
              {method === "empirical"
                ? `${number(p.n_calm)} / ${number(p.n_normal)} / ${number(p.n_stress)} effective days. ${p.low_confidence ? "Too few days in a regime for a headline claim." : "Counts meet the observation minimum."}`
                : "Structural scenario measure; observation counts and intervals unavailable."}
            </p>
            <details>
              <summary>Pair evidence and intervals</summary>
              <PairTable pairs={[p]} method={method} />
            </details>
          </Panel>
        ))
      )}
    </>
  );
}

import { strategyName } from "../language";
import { useState } from "react";
import { api } from "../api/client";
import { useRead } from "../api/hooks";
import { Failure, Loading, PairTable, Panel } from "../components/DeskUI";
import { number, rho, utc } from "../format";
import type { Replay } from "../api/types";

export function Collision({ replay }: { replay: Replay }) {
  const [method, setMethod] = useState<"empirical" | "structural">("empirical");
  const q = useRead(["snapshot", "collisions", replay.run_id], api.collisions);
  if (q.isPending) return <Loading />;
  if (q.error)
    return <Failure error={q.error} retry={() => void q.refetch()} />;
  const pairs = q.data[method];
  const featured = pairs.find(
    (p) =>
      p.a === "A" && p.b === "C" && p.headline_eligible && !p.low_confidence,
  );
  return (
    <>
      <div className="toolbar">
        <div className="segmented" aria-label="Collision method">
          <button
            aria-pressed={method === "empirical"}
            onClick={() => setMethod("empirical")}
          >
            Empirical
          </button>
          <button
            aria-pressed={method === "structural"}
            onClick={() => setMethod("structural")}
          >
            Structural
          </button>
        </div>
        <button onClick={() => void q.refetch()} disabled={q.isFetching}>
          Refresh evidence
        </button>
      </div>
      <p className="notice">
        Empirical measures daily active-overlap P&amp;L. Structural measures a
        scenario-based book; the methods answer different questions.
      </p>
      {featured ? (
        <Panel title="Eligible measured pair">
          <h3>
            {strategyName("A")} ↔ {strategyName("C")}
          </h3>
          <p>
            Move-together score in calm markets {rho(featured.rho_calm)} · in
            stress {rho(featured.rho_stress)}. This is measured overlap, not a
            claim that the correlation rises in stress.
          </p>
        </Panel>
      ) : null}
      {method === "structural" ? (
        <p className="muted">
          Source history:{" "}
          {Object.entries(q.data.source_history_days)
            .map(([r, n]) => `${r} ${number(n)} days`)
            .join(" · ")}
          . Peak-exposure book at {utc(q.data.structural_as_of)}. Observed-day
          counts and intervals: N/A.
        </p>
      ) : (
        <p className="muted">
          n is in effective days, not intraday ticks. Low-confidence pairs are
          excluded from highlights.
        </p>
      )}
      <Panel title="Stress correlation map">
        <div className="heatmap">
          {pairs.map((p) => {
            const eligible =
              method === "empirical" &&
              p.headline_eligible &&
              !p.low_confidence;
            return (
              <div
                key={`${p.a}-${p.b}`}
                className={`heat-cell ${eligible ? "eligible" : ""}`}
                data-testid={eligible ? `highlight-${p.a}-${p.b}` : undefined}
              >
                <strong>
                  {p.a} / {p.b}
                </strong>
                <span>{rho(p.rho_stress)}</span>
                <small>
                  {method === "structural"
                    ? "Structural"
                    : p.low_confidence
                      ? "Low confidence"
                      : "Eligible"}
                </small>
              </div>
            );
          })}
        </div>
      </Panel>
      <Panel title="Pair evidence">
        <PairTable pairs={pairs} method={method} />
      </Panel>
    </>
  );
}

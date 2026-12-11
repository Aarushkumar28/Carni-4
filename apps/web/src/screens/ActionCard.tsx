import { actionName, actionSentence, strategyName } from "../language";
import { useState } from "react";
import { api } from "../api/client";
import { useAction } from "../api/hooks";
import type { Intervention } from "../api/types";
import {
  ActionError,
  Confirm,
  LevelChip,
  Panel,
  UsageTable,
} from "../components/DeskUI";
import { money, number, utc } from "../format";
import { ONE } from "../constants";

export function ActionCard({
  item,
  kill,
}: {
  item: Intervention;
  kill: boolean;
}) {
  const action = useAction();
  const [override, setOverride] = useState<Intervention | null>(null);
  const p = override ?? item;
  const [confirm, setConfirm] = useState<Intervention | null>(null);
  const [note, setNote] = useState("");
  function decide(item: Intervention, approve: boolean) {
    action.mutate(
      async () => {
        const result = await api.decide(item.id, approve, note);
        setOverride(result);
        setConfirm(null);
        return result;
      },
      { onError: () => setConfirm(null) },
    );
  }
  return (
    <>
      <ActionError error={action.error} />
      {p.status === "proposed" ? (
        <label className="review-note">
          Decision note
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional review note"
          />
        </label>
      ) : null}
      <Panel
        title={`${strategyName(p.strategy_id)} · ${actionName(p.kind, p.facts)}`}
        aside={
          <span className="chip">
            {(
              {
                proposed: "Waiting for review",
                executed: "Completed",
                blocked: "Blocked",
                expired: "Closed",
                rejected: "Not now",
                dismissed: "Dismissed",
              } as Record<string, string>
            )[p.status] ?? "Recorded"}
          </span>
        }
      >
        <div className="actions">
          <LevelChip level={p.level} />
        </div>
        <p className="muted">
          Suggested {p.created_at ? utc(p.created_at) : "time unavailable"};
          figures below describe that suggestion.
        </p>
        <p>{actionSentence(p)}</p>
        <details>
          <summary>Structured facts</summary>
          <span className="chip">{p.explanation_source}</span>
          <span className="muted">
            Triggered at tick {number(p.tick_index)}
          </span>

          <pre>{JSON.stringify(p.facts, null, ONE + ONE)}</pre>
        </details>
        {p.kind === "manual_review" ? (
          <p className="notice amber">Needs human review; not executable.</p>
        ) : null}
        {p.status === "proposed" ? (
          <div className="actions">
            {p.kind !== "manual_review" ? (
              <button
                className="primary"
                disabled={kill || action.isPending}
                aria-label={`Approve ${strategyName(p.strategy_id)} ${actionName(p.kind, p.facts)}`}
                onClick={() => setConfirm(p)}
              >
                Approve
              </button>
            ) : null}
            <button
              disabled={action.isPending}
              onClick={() => decide(p, false)}
            >
              {p.kind === "manual_review" ? "Dismiss" : "Not now"}
            </button>
            {kill ? (
              <span className="negative">Kill switch blocks approvals.</span>
            ) : null}
          </div>
        ) : (
          <p className="muted">
            {p.status === "executed"
              ? "Already executed. Approving again returns the same result."
              : "Action closed."}
          </p>
        )}
        {p.after_action ? (
          <div className="after-action">
            <h4>After-action what-if</h4>
            <p>
              worst-case loss (95%){" "}
              {money(typeof p.facts.es95 === "number" ? p.facts.es95 : null)} →{" "}
              {money(p.after_action.es95)}{" "}
              <LevelChip level={p.after_action.level} />
            </p>
            {p.after_action.level === "red" ? (
              <p className="notice amber">
                Risk reduced; further suggested actions may follow.
              </p>
            ) : null}
            <UsageTable items={p.after_action.strategies} />
            <p className="muted">After-trade what-if only; replay unchanged.</p>
          </div>
        ) : null}
      </Panel>
      {confirm ? (
        <Confirm
          title={`Approve ${strategyName(confirm.strategy_id)} ${actionName(confirm.kind, confirm.facts)}`}
          label={
            confirm.kind === "scale"
              ? "Confirm simulated reduction"
              : "Confirm entry pause"
          }
          busy={action.isPending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => decide(confirm, true)}
        >
          <p>
            {confirm.kind === "scale"
              ? "This records a simulated reduce-only order and never touches the exchange."
              : "This pauses simulated entries and never touches the exchange."}
          </p>
          <p>{actionSentence(confirm)}</p>
        </Confirm>
      ) : null}
    </>
  );
}

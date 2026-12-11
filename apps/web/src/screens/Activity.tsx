import { api } from "../api/client";
import { useRead } from "../api/hooks";
import { Failure, Loading, Panel, Empty } from "../components/DeskUI";
import { auditSentence } from "../language";
import { money, number, utc } from "../format";
import { ZERO } from "../constants";
import { Audit } from "./Audit";
import { ActionCard } from "./ActionCard";
export function Activity({ kill }: { kill: boolean }) {
  const actions = useRead(["desk", "interventions"], api.interventions);
  const audit = useRead(["desk", "audit", ""], (signal) =>
    api.audit("", signal),
  );
  const paper = useRead(["desk", "paper-orders"], api.paperOrders);
  if (actions.isPending || audit.isPending || paper.isPending)
    return <Loading />;
  const error = actions.error ?? audit.error ?? paper.error;
  if (error)
    return (
      <Failure
        error={error}
        retry={() => {
          void actions.refetch();
          void audit.refetch();
          void paper.refetch();
        }}
      />
    );
  if (!actions.data || !audit.data || !paper.data)
    return <Empty>No activity available.</Empty>;
  const ids = new Set(actions.data.items.map((p) => p.id));
  const timeline = [
    ...actions.data.items.map((p) => ({
      id: `action-${p.id}`,
      time: p.decided_at ?? p.created_at,
      content: <ActionCard item={p} kill={kill} />,
    })),
    ...audit.data.items
      .filter(
        (a) =>
          a.type !== "replay_control" &&
          !(a.type === "intervention" && ids.has(String(a.payload.id))),
      )
      .map((a) => ({
        id: `audit-${a.id}`,
        time: a.ts,
        content: (
          <Panel title="Recorded activity">
            <p>{auditSentence(a)}</p>
            <details>
              <summary>Technical details</summary>
              <pre>{JSON.stringify(a.payload, null, "  ")}</pre>
            </details>
          </Panel>
        ),
      })),
    ...paper.data.items.map((p) => ({
      id: `paper-${p.id}`,
      time: p.ts,
      content: (
        <Panel title="Paper entry">
          <p>
            {p.side} {number(p.size)} {p.symbol} at {money(p.fill_price)}.{" "}
            {p.override ? "Over-limit override confirmed." : ""}
          </p>
          <p>
            Single-order what-if {money(p.after_trade.es95)}; separate ledger,
            replay unchanged.
          </p>
        </Panel>
      ),
    })),
  ].sort(
    (a, b) =>
      (Date.parse(b.time ?? "") || ZERO) - (Date.parse(a.time ?? "") || ZERO) ||
      a.id.localeCompare(b.id),
  );
  return (
    <>
      <p>
        Suggestions, paper entries and recorded account events. Paper entries
        belong to the current run; audit history may include earlier runs.
        Routine playback events remain in audit evidence.
      </p>
      {timeline.length === ZERO ? (
        <Empty>No activity recorded.</Empty>
      ) : (
        <ol aria-label="Account activity" className="activity-timeline">
          {timeline.map((row) => (
            <li key={row.id}>
              <p className="muted">
                {row.time ? utc(row.time) : "Time unavailable"}
              </p>
              {row.content}
            </li>
          ))}
        </ol>
      )}
      <details>
        <summary>Audit evidence</summary>
        <Audit />
      </details>
    </>
  );
}

import { api } from "../api/client";
import { useRead } from "../api/hooks";
import { Empty, Failure, Loading, Panel } from "../components/DeskUI";
import { isEmpty, money, number } from "../format";
import { strategyName } from "../language";
import { ActionCard } from "./ActionCard";
export function Inbox({
  kill,
  attention = false,
}: {
  kill: boolean;
  attention?: boolean;
}) {
  const q = useRead(["desk", "interventions"], api.interventions);
  const orders = useRead(["desk", "orders"], api.orders);
  if (q.isPending) return <Loading />;
  if (q.error)
    return <Failure error={q.error} retry={() => void q.refetch()} />;
  const latest = q.data.items
    .slice()
    .reverse()
    .find((p) => p.status === "executed" && p.after_action);
  const items = q.data.items
    .slice()
    .reverse()
    .filter(
      (p) => !attention || p.status === "proposed" || p.id === latest?.id,
    );
  return (
    <>
      <button onClick={() => void q.refetch()}>Refresh actions</button>
      {isEmpty(items) ? (
        <Empty>Inbox is clear. No suggested actions in this run.</Empty>
      ) : null}
      {items.map((p) => (
        <ActionCard key={p.id} item={p} kill={kill} />
      ))}
      {!attention ? (
        <>
          {" "}
          <Panel title="Reconciled simulated orders">
            {orders.isPending ? (
              <Loading />
            ) : orders.error ? (
              <Failure
                error={orders.error}
                retry={() => void orders.refetch()}
              />
            ) : isEmpty(orders.data.items) ? (
              <Empty>No simulated orders in this run.</Empty>
            ) : (
              <div className="table-wrap">
                <table>
                  <caption>
                    Simulated reduce-only fills · no exchange orders
                  </caption>
                  <thead>
                    <tr>
                      <th>Strategy / instrument</th>
                      <th>Side / filled</th>
                      <th>Model mark, USD</th>
                      <th>Exposure before → after</th>
                      <th>Reconciliation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.data.items.map((o) => (
                      <tr key={o.id}>
                        <th scope="row">
                          {strategyName(o.strategy_id)}
                          <small>{o.symbol}</small>
                        </th>
                        <td>
                          {o.side} {number(o.filled_size)}
                        </td>
                        <td>{money(o.price)}</td>
                        <td>
                          {number(o.position_before)} →{" "}
                          {number(o.position_after)}
                        </td>
                        <td>
                          {o.reconciled ? "Reconciled" : "Unreconciled"} ·{" "}
                          {o.reduce_only ? "Reduce-only" : "Not reduce-only"}
                          <small>{o.status}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      ) : null}{" "}
    </>
  );
}

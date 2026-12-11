import { Empty, Panel } from "../components/DeskUI";
export function Compare() {
  return (
    <Panel title="Offline comparison">
      <Empty>
        Comparison with and without Guardian is computed offline; not available
        yet.
      </Empty>
      <p className="muted">
        The comparison rule is pre-registered for the next
        simulation-integration phase. No placeholder performance chart is shown.
      </p>
    </Panel>
  );
}

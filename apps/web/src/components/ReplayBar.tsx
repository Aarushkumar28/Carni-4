import { useState } from "react";
import { api } from "../api/client";
import { useAction } from "../api/hooks";
import type { Replay, Tick } from "../api/types";
import { ONE, PRESETS, SPEEDS, ZERO } from "../constants";
import { ActionError } from "./DeskUI";
export function ReplayBar({
  replay,
  history,
}: {
  replay: Replay;
  history: Tick[];
}) {
  const action = useAction();
  const [target, setTarget] = useState(String(replay.tick_index));
  const [preset, setPreset] = useState(replay.preset);
  const maximum = Math.max(
    ONE,
    replay.tick_index,
    ...history.map((t) => t.tick_index),
  );
  return (
    <div className="replay-bar">
      <div className="toolbar">
        <span className="chip">Replay · {replay.status}</span>
        <button
          disabled={action.isPending}
          onClick={() =>
            action.mutate(() =>
              api.control(replay.status === "playing" ? "pause" : "play"),
            )
          }
        >
          {replay.status === "playing" ? "Pause" : "Play"}
        </button>
        <label>
          Speed
          <select
            value={replay.speed}
            onChange={(e) =>
              action.mutate(() =>
                api.control("speed", { speed: Number(e.target.value) }),
              )
            }
          >
            {SPEEDS.map((speed) => (
              <option value={speed} key={speed}>
                {speed} ticks/s
              </option>
            ))}
          </select>
        </label>
        <label className="seek-range">
          Observed ticks
          <input
            aria-label="Seek observed tick"
            type="range"
            min={ZERO}
            max={maximum}
            value={replay.tick_index}
            onChange={(e) =>
              action.mutate(() =>
                api.control("seek", { tick_index: Number(e.target.value) }),
              )
            }
          />
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.mutate(() =>
              api.control("seek", { tick_index: Number(target) }),
            );
          }}
        >
          <label>
            Exact tick
            <input
              type="number"
              min={ZERO}
              step={ONE}
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <button disabled={action.isPending}>Seek</button>
        </form>
        <label>
          Preset
          <select value={preset} onChange={(e) => setPreset(e.target.value)}>
            {PRESETS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <button
          disabled={action.isPending}
          onClick={() => action.mutate(() => api.control("reset", { preset }))}
        >
          Reset run
        </button>
      </div>
      <p className="muted run-id">
        Run {replay.run_id} · tick {replay.tick_index}. Slider covers observed
        ticks; the server validates exact seeks.
      </p>
      <ActionError error={action.error} />
    </div>
  );
}

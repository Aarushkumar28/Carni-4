import { useEffect, useRef } from "react";
import {
  ColorType,
  createChart,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import type { EquityPoint } from "../api/marketplace";
import { CHART } from "../constants";

export function EquityCurve({ points }: { points: EquityPoint[] }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current || !points.length) return;
    const chart = createChart(host.current, {
      autoSize: true,
      height: CHART.height,
      layout: {
        background: { type: ColorType.Solid, color: "#101723" },
        textColor: "#a4b2c6",
      },
      localization: {
        priceFormatter: (value: number) => equityCurrency.format(value),
      },
      timeScale: { timeVisible: true },
    });
    const series = chart.addSeries(LineSeries, { color: "#80e5c0" });
    series.setData(
      points.map((p) => ({ time: p.ts as UTCTimestamp, value: p.equity })),
    );
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [points]);
  return (
    <>
      <div
        ref={host}
        className="equity-chart"
        role="img"
        aria-label="Simulated equity curve in USD"
      />
      <a href="/chart-license.txt" className="muted">
        Lightweight Charts™ license and attribution
      </a>
    </>
  );
}

const equityCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

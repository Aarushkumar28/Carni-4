import { useEffect, useRef } from "react";
import {
  ColorType,
  createChart,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import type { EquityPoint } from "../api/marketplace";
import { CHART, CHART_COLORS } from "../constants";

export function EquityCurve({ points }: { points: EquityPoint[] }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current || !points.length) return;
    const chart = createChart(host.current, {
      autoSize: true,
      height: CHART.height,
      layout: {
        background: { type: ColorType.Solid, color: CHART_COLORS.background },
        textColor: CHART_COLORS.text,
      },
      localization: {
        priceFormatter: (value: number) => equityCurrency.format(value),
      },
      grid: {
        vertLines: { color: CHART_COLORS.grid },
        horzLines: { color: CHART_COLORS.grid },
      },
      timeScale: { timeVisible: true, borderColor: CHART_COLORS.border },
      rightPriceScale: { borderColor: CHART_COLORS.border },
    });
    const series = chart.addSeries(LineSeries, { color: CHART_COLORS.primary });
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

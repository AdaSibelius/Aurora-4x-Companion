import * as echarts from "echarts";
import { useEffect, useRef } from "react";

export interface EChartPanelProps {
  title: string;
  subtitle?: string;
  option: echarts.EChartsOption;
  heightClass?: string;
}

export function EChartPanel({
  title,
  subtitle,
  option,
  heightClass = "h-72",
}: EChartPanelProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return undefined;
    }

    const chart = echarts.init(el);
    chartRef.current = chart;

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <section className="panel-console rounded-lg p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#c89d54]">
          {title}
        </h3>
        {subtitle ? (
          <span className="text-xs text-[#8ea2b8]">{subtitle}</span>
        ) : null}
      </header>
      <div ref={containerRef} className={`w-full ${heightClass}`} />
    </section>
  );
}

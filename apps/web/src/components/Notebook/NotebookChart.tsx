"use client";

import dynamic from "next/dynamic";
import type { Config, Data, Layout } from "plotly.js-basic-dist-min";
import type { ComponentType } from "react";

type PlotProps = {
  data: Data[];
  layout: Partial<Layout>;
  config: Partial<Config>;
  useResizeHandler: boolean;
  style: React.CSSProperties;
};

const MIN_HEIGHT = 240;
const MAX_HEIGHT = 420;
const CONFIG: Partial<Config> = { displayModeBar: false, responsive: true };

// The whole of Plotly, unlike the report's charts: the agent may draw any kind. It is large, so it is loaded only when a chart is drawn.
const Plot = dynamic(
  async () => {
    const [{ default: createPlotlyComponent }, { default: Plotly }] =
      await Promise.all([
        import("react-plotly.js/factory"),
        import("plotly.js-dist-min"),
      ]);
    // The factory is typed against the full Plotly typings and the bundle has its own; they describe the same object
    return createPlotlyComponent(Plotly as never) as ComponentType<PlotProps>;
  },
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="skeleton h-full w-full rounded-xl" />
    ),
  }
);

type NotebookChartProps = {
  data: unknown[];
  layout: Record<string, unknown>;
  label: string;
};

// A chart as the notebook drew it, made to fit the width it is given here
export function NotebookChart({ data, layout, label }: NotebookChartProps) {
  const asked = typeof layout.height === "number" ? layout.height : MIN_HEIGHT;
  const height = Math.min(Math.max(asked, MIN_HEIGHT), MAX_HEIGHT);
  const fitted = {
    ...(layout as Partial<Layout>),
    width: undefined,
    height,
    autosize: true,
  };

  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <Plot
        data={data as Data[]}
        layout={fitted}
        config={CONFIG}
        useResizeHandler
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}

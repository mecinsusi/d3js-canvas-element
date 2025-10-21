import { padding } from "@/types";

export default function AxisOverlay({
  scales,
  width,
  height,
  xLabel,
  yLabel,
}: {
  scales: any;
  width: number;
  height: number;
  xLabel: string;
  yLabel: string;
}) {
  const { tX, tY } = scales;
  const xTicks = tX.ticks(10);
  const yTicks = tY.ticks(10);
  const xMinPlot = padding;
  const xMaxPlot = width - padding;
  const yMinPlot = padding;
  const yMaxPlot = height - padding;
  const strokeWidth = 1;
  const yAxisLabelTransform = `translate(20, ${height / 2}) rotate(-90)`;
  const xAxisLabelTransform = `translate(${width / 2}, ${height - 30})`;

  return (
    <svg
      id="scatter-axis"
      width={width}
      height={height}
      style={{ overflow: "visible" }}
    >
      {/* Draw the main border frame */}
      <rect
        x={xMinPlot}
        y={yMinPlot}
        width={xMaxPlot - xMinPlot}
        height={yMaxPlot - yMinPlot}
        stroke="black"
        strokeWidth={strokeWidth}
        fill="none"
      />

      {/* X Axis Ticks and Labels (rendered below the plot area) */}
      {xTicks.map((tick: number) => (
        <g key={`x-${tick}`} transform={`translate(${tX(tick)}, ${yMaxPlot})`}>
          <line y2="5" stroke="black" strokeWidth="2" />
          <line
            y1={0}
            y2={yMinPlot - yMaxPlot}
            stroke="#ccc"
            strokeWidth="0.5"
          />
          <text y="15" textAnchor="middle" fontSize="10px">
            {tX.tickFormat()(tick)}
          </text>
        </g>
      ))}

      {/* Y Axis Ticks and Labels (rendered to the left of the plot area) */}
      {yTicks.map((tick: number) => (
        <g key={`y-${tick}`} transform={`translate(${xMinPlot}, ${tY(tick)})`}>
          <line x1="-5" stroke="black" strokeWidth="2" />
          <line
            x1={0}
            x2={xMaxPlot - xMinPlot}
            stroke="#ccc"
            strokeWidth="0.5"
          />
          <text
            x="-7"
            alignmentBaseline="middle"
            textAnchor="end"
            fontSize="10px"
          >
            {tY.tickFormat()(tick)}
          </text>
        </g>
      ))}

      {/* X Axis Label */}
      <text
        x={0}
        y={0}
        transform={xAxisLabelTransform}
        textAnchor="middle"
        fontSize="14px"
        fontWeight="bold"
      >
        {xLabel}
      </text>

      {/* Y Axis Label */}
      <text
        x={0}
        y={0}
        transform={yAxisLabelTransform}
        textAnchor="middle"
        fontSize="14px"
        fontWeight="bold"
      >
        {yLabel}
      </text>
    </svg>
  );
}

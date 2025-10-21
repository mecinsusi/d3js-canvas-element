// components/D3Axis.tsx

import React, { useRef, useEffect } from "react";
import * as d3 from "d3";
import { ScaleLinear } from "d3";

interface D3AxisProps {
  xScale: ScaleLinear<number, number>;
  yScale: ScaleLinear<number, number>;
}

export const D3Axis: React.FC<D3AxisProps> = ({ xScale, yScale }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const margin = { top: 30, right: 60, bottom: 30, left: 60 };
  const width = 800;
  const height = 600;

  useEffect(() => {
    if (!svgRef.current || !xScale || !yScale) return;

    const svg = d3.select(svgRef.current);
    const g = svg.select(".axis-group");

    // D3 Axis generators
    const xAxis = d3.axisBottom(xScale);
    const yAxis = d3.axisLeft(yScale);

    // Join and update X axis
    g.selectAll<SVGGElement, unknown>(".x-axis")
      .data([null])
      .join((enter) =>
        enter
          .append("g")
          .attr("class", "x-axis")
          .attr("transform", `translate(0,${height})`),
      )
      .call(xAxis); // Correctly call the axis generator on the entire selection

    // Join and update Y axis
    g.selectAll<SVGGElement, unknown>(".y-axis")
      .data([null])
      .join((enter) => enter.append("g").attr("class", "y-axis"))
      .call(yAxis); // Correctly call the axis generator on the entire selection

    // Update grid lines
    g.selectAll("line.grid-x")
      .data(xScale.ticks())
      .join("line")
      .attr("class", "grid-x")
      .attr("x1", (d) => xScale(d))
      .attr("x2", (d) => xScale(d))
      .attr("y1", 0)
      .attr("y2", height)
      .attr("stroke", "lightgray")
      .attr("stroke-dasharray", "2,2");

    g.selectAll("line.grid-y")
      .data(yScale.ticks())
      .join("line")
      .attr("class", "grid-y")
      .attr("x1", 0)
      .attr("x2", width)
      .attr("y1", (d) => yScale(d))
      .attr("y2", (d) => yScale(d))
      .attr("stroke", "lightgray")
      .attr("stroke-dasharray", "2,2");
  }, [xScale, yScale]);

  return (
    <svg
      ref={svgRef}
      className="absolute inset-0"
      width={width + margin.left + margin.right}
      height={height + margin.top + margin.bottom}
    >
      <g
        className="axis-group"
        transform={`translate(${margin.left},${margin.top})`}
      ></g>
    </svg>
  );
};

export default D3Axis;

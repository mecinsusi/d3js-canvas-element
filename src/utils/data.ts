// utils/data.ts

import * as d3 from "d3";

export interface DataPoint {
  x: number;
  y: number;
  z: number;
}

export function generateData(numPoints: number): DataPoint[] {
  const data: DataPoint[] = [];
  for (let i = 0; i < numPoints; i++) {
    data.push({
      x: Math.random() * 5 - 2.5,
      y: Math.random() * 5 - 2.5,
      z: Math.random() * 5 - 2.5,
    });
  }
  return data;
}

export const initialXScale = d3
  .scaleLinear()
  .domain([-2.5, 2.5])
  .range([0, 800]);
export const initialYScale = d3
  .scaleLinear()
  .domain([-2.5, 2.5])
  .range([600, 0]);

export const zColorScale = d3
  .scaleLinear<string>()
  .domain([-2.5, 2.5])
  .range(["#1f77b4", "#aec7e8"]);

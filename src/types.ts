// --- Type Definitions (kept as is) --- //
export type DataPoint = { [key: string]: number | string };
export type ProcessedPoint = {
  x?: number;
  y?: number;
  autoFluid?: "gas " | "oil" | "water";
  density?: number;
};
export type Props = {
  data: DataPoint[];
  logKeys: string[];
  width?: number;
  height?: number;
};
export type HighlightTargets = { gas: boolean; oil: boolean; water: boolean };
export type OverlayLineLabel = "Gas/Oil" | "Oil/Water";
export type OverlayLineStyle = "solid" | "dashed" | "dotted";

// --- Constanta (kept as is) --- //
export const padding = 100;
export const colorMap: Record<string, string> = {
  gas: "red",
  oil: "green",
  water: "blue",
};
export const labelMap: Record<string, string> = {
  GR: "GR (GAPI)",
  RT: "RT (OHMM)",
  NPHI: "NPHI (v/v)",
  RHOB: "RHOB (g/cc)",
  PHIT: "PHIT (v/v)",
  VSH: "VSH (v/v)",
};

// --- Helper: Pre-calculate colors and alpha (for efficiency) ---
export type PreparedPoint = {
  x: number;
  y: number;
  color: number[]; // RGB array normalized to 0-1
  alpha: number;
};

"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import jsPDF from "jspdf";

// --- Type Definitions --- //
type DataPoint = {
  [key: string]: number | string;
};

type ProcessedPoint = {
  x?: number;
  y?: number;
  autoFluid?: "gas " | "oil" | "water";
  density?: number;
};

type Props = {
  data: DataPoint[];
  logKeys: string[];
  width?: number;
  height?: number;
};

type HighlightTargets = {
  gas: boolean;
  oil: boolean;
  water: boolean;
};

type OverlayLineLabel = "Gas/Oil" | "Oil/Water";
type OverlayLineStyle = "solid" | "dashed" | "dotted";

// --- Constanta --- //
const padding = 100;

const colorMap: Record<string, string> = {
  gas: "red",
  oil: "green",
  water: "blue",
};

const labelMap: Record<string, string> = {
  GR: "GR (GAPI)",
  RT: "RT (OHMM)",
  NPHI: "NPHI (v/v)",
  RHOB: "RHOB (g/cc)",
  PHIT: "PHIT (v/v)",
  VSH: "VSH (v/v)",
};

// --- Custom Hook for D3 logic --- //
function useD3Scatterplot({
  data,
  xLog,
  yLog,
  xScaleType,
  yScaleType,
  colorMode,
  width,
  height,
  alpha,
  highlightTargets,
  showOverlayLines,
  overlayLineColors,
  overlayLineStyles,
}: {
  data: ProcessedPoint[];
  xLog: string;
  yLog: string;
  xScaleType: "linear" | "log";
  yScaleType: "linear" | "log";
  colorMode: "mono" | "autoFluid" | "heatmap";
  width: number;
  height: number;
  alpha: number;
  highlightTargets: HighlightTargets;
  showOverlayLines: boolean;
  overlayLineColors: Record<OverlayLineLabel, string>;
  overlayLineStyles: Record<OverlayLineLabel, OverlayLineStyle>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [transform, setTransform] = useState(d3.zoomIdentity);

  // --- Drawing Functions (separated for clarity) --- //
  const drawGrid = (
    ctx: CanvasRenderingContext2D,
    scale: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>,
    scaleType: "linear" | "log",
    isXAxis: boolean,
  ) => {
    if (!ctx) return;
    ctx.save();
    ctx.strokeStyle = "eee";
    ctx.lineWidth = 0.2;
    let ticks: number[] = [];
    if (scaleType === "log") {
      const logScale = scale as d3.ScaleLogarithmic<number, number>;
      const [min, max] = logScale.domain();
      const start = Math.floor(Math.log10(min));
      const end = Math.ceil(Math.log10(max));
      for (let e = start; e <= end; e++) {
        for (let m = 1; m < 10; m++) {
          const tick = m * Math.pow(10, e);
          if (tick >= min && tick <= max) {
            ticks.push(tick);
          }
        }
      }
    } else {
      ticks = (scale as d3.ScaleLinear<number, number>).ticks(10);
    }
    for (const tick of ticks) {
      const pos = scale(tick);
      ctx.beginPath();
      if (isXAxis) {
        ctx.moveTo(pos, padding);
        ctx.lineTo(pos, height - padding);
      } else {
        ctx.moveTo(padding, pos);
        ctx.lineTo(width - padding, pos);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawAxis = (
    ctx: CanvasRenderingContext2D,
    tX: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>,
    tY: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>,
  ) => {
    ctx.save();
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    ctx.lineWidth = 2;
    ctx.font = "10px sans-serif";

    //Draw Frame
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(width - padding, padding);
    ctx.lineTo(width - padding, height - padding);
    ctx.lineTo(padding, height - padding);
    ctx.closePath();
    ctx.stroke();

    // X-Axis Ticks
    ctx.textAlign = "center";
    const xTicks = tX.ticks(10);
    xTicks.forEach((tick) => {
      const x = tX(tick);
      if (x >= padding && x <= width - padding) {
        ctx.beginPath();
        ctx.moveTo(x, height - padding);
        ctx.lineTo(x, height - padding + 5);
        ctx.stroke();
        ctx.fillText(tick.toFixed(2), x, height - padding + 15);
      }
    });

    //Y-Axis Ticks
    ctx.textAlign = "right";
    const yTicks = tY.ticks(10);
    yTicks.forEach((tick) => {
      const y = tY(tick);
      if (y >= padding && y <= height - padding) {
        ctx.beginPath();
        ctx.moveTo(padding - 5, y);
        ctx.lineTo(padding, y);
        ctx.stroke();
        ctx.fillText(tick.toFixed(2), padding - 7, y + 3);
      }
    });

    const xAxisLabel = labelMap[xLog] || xLog;
    const yAxisLabel = labelMap[yLog] || yLog;

    //Dynamic title based on axis labels
    ctx.save();
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "black";
    ctx.fillText(`Scatterplot: ${xAxisLabel} vs ${yAxisLabel}`, width / 2, 40);
    ctx.restore();

    //Axis Labels
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(xAxisLabel, width / 2, height - 50);

    ctx.translate(40, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yAxisLabel, 0, 0);
    ctx.restore();
  };

  // Draw legend
  const drawLegend = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    const legendX = width - 80;
    const legendY = 50;
    const spacing = 20;

    ctx.font = "12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    if (colorMode === "mono") {
      ctx.fillStyle = "black";
      ctx.fillRect(legendX, legendY, 15, 15);
      ctx.fillText("All Points", legendX + 20, legendY + 7);
    }

    // --- AutoFluid Legend (warna per fluid) ---
    if (colorMode === "autoFluid") {
      Object.entries(colorMap).forEach(([key, color], i) => {
        ctx.fillStyle = color;
        ctx.fillRect(legendX, legendY + i * spacing, 15, 15);
        ctx.fillText(
          key.charAt(0).toUpperCase() + key.slice(1),
          legendX + 20,
          legendY + i * spacing + 7,
        );
      });
    }

    // --- Heatmap Legend (gradien inferno) ---
    if (colorMode === "heatmap") {
      const gradientHeight = 100;
      const gradient = ctx.createLinearGradient(0, 0, 0, gradientHeight);
      for (let i = 0; i <= 1; i += 0.1) {
        gradient.addColorStop(i, d3.interpolateInferno(1 - i));
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(legendX, legendY, 15, gradientHeight);
      ctx.fillStyle = "black";
      ctx.fillText("High", legendX + 20, legendY + 5);
      ctx.fillText("Low", legendX + 20, legendY + gradientHeight - 5);
    }

    // --- Overlay Line Legend ---
    if (showOverlayLines) {
      const overlayLabels: OverlayLineLabel[] = ["Gas/Oil", "Oil/Water"];
      overlayLabels.forEach((label, idx) => {
        const y = legendY + spacing * 4 + idx * spacing;

        // Set warna
        ctx.strokeStyle = overlayLineColors[label];

        // Set gaya garis
        switch (overlayLineStyles[label]) {
          case "dashed":
            ctx.setLineDash([4, 4]);
            break;
          case "dotted":
            ctx.setLineDash([2, 3]);
            break;
          default:
            ctx.setLineDash([]); // solid
        }

        // Gambar garis
        ctx.beginPath();
        ctx.moveTo(legendX, y);
        ctx.lineTo(legendX + 15, y);
        ctx.stroke();

        ctx.setLineDash([]); // Reset style
        ctx.fillStyle = "black";
        ctx.fillText(label, legendX + 20, y);
      });
    }

    ctx.restore();
  };

  // Draw Points
  const drawPoints = (
    ctx: CanvasRenderingContext2D,
    pixelData: { x: number; y: number; data: ProcessedPoint }[],
  ) => {
    ctx.save();
    //Clip drawing to the plot area
    ctx.beginPath();
    ctx.rect(padding, padding, width - 2 * padding, height - 2 * padding);
    ctx.clip();

    for (const { x, y, data: d } of pixelData) {
      ctx.beginPath();

      if (colorMode === "mono") {
        ctx.fillStyle = "black";
        ctx.globalAlpha = 1.0;
      } else if (colorMode === "autoFluid") {
        ctx.fillStyle = d.autoFluid ? colorMap[d.autoFluid] : "grey";
        ctx.globalAlpha = 1.0;
      } else if (colorMode === "heatmap") {
        const heatValue = d.density ?? 0.5; //Default value if density is not avaliable
        ctx.fillStyle = d3.interpolateInferno(1 - heatValue);
        ctx.globalAlpha = 0.7;
      }

      const fluidType = d.autoFluid;
      const isHighlighted =
        fluidType && highlightTargets[fluidType as keyof HighlightTargets];

      if (isHighlighted) {
        ctx.globalAlpha = 1.0;
      } else {
        ctx.globalAlpha = alpha;
      }

      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  };

  const overlayLines = [
    {
      label: "Gas/Oil",
      color: "red",
      fn: (x: number) => 200 * Math.pow(x, -0.5), // ganti sesuai fungsi
      style: "solid",
    },
    {
      label: "Oil/Water",
      color: "blue",
      fn: (x: number) => 50 * Math.pow(x, -0.3), // ganti sesuai fungsi
      style: "solid",
    },
    // Tambahkan lagi jika perlu
  ];

  const drawOverlayLines = (
    ctx: CanvasRenderingContext2D,
    tX: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>,
    tY: d3.ScaleLinear<number, number> | d3.ScaleLogarithmic<number, number>,
  ) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padding, padding, width - 2 * padding, height - 2 * padding);
    ctx.clip();

    overlayLines.forEach((line) => {
      ctx.save();
      ctx.strokeStyle =
        overlayLineColors[line.label as OverlayLineLabel] || line.color;
      ctx.lineWidth = 2;

      // ✅ Atur tipe garis berdasarkan properti `style`
      const style = overlayLineStyles[line.label as OverlayLineLabel];
      switch (style) {
        case "dashed":
          ctx.setLineDash([6, 4]);
          break;
        case "dotted":
          ctx.setLineDash([2, 3]);
          break;
        default:
          ctx.setLineDash([]); // solid
      }

      const xMin = tX.domain()[0];
      const xMax = tX.domain()[1];

      const points = d3
        .range(xMin, xMax, (xMax - xMin) / 100)
        .filter((x) => x > 0)
        .map((x) => {
          const y = line.fn(x);
          return {
            x: tX(x),
            y: tY(y),
          };
        })
        .filter((p) => !isNaN(p.y) && isFinite(p.y));

      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        if (i === 0) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }

      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  };

  // --- Main Drawing Effect --- //
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    //Clear canvas
    ctx.clearRect(0, 0, width, height);

    //Create scales based on type and data
    const xDomain = d3.extent(data, (d) => d.x) as [number, number];
    const yDomain = d3.extent(data, (d) => d.y) as [number, number];

    const xScale = (xScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(xDomain)
      .range([padding, width - padding])
      .nice();
    const yScale = (yScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(yDomain)
      .range([height - padding, padding])
      .nice();

    // Apply zoom/pan transform to scales
    const tX = transform.rescaleX(xScale);
    const tY = transform.rescaleY(yScale);

    // --- Draw all elements --- //
    drawGrid(ctx, tX, xScaleType, true);
    drawGrid(ctx, tY, yScaleType, false);
    drawAxis(ctx, tX, tY);

    const pixelData = data.map((d: any) => ({
      x: tX(d.x),
      y: tY(d.y),
      data: d,
    }));
    drawPoints(ctx, pixelData);
    drawLegend(ctx);
    if (showOverlayLines) {
      drawOverlayLines(ctx, tX, tY); // ⬅ ini pakai warna dari overlayLineColors
    }
  }, [
    data,
    xLog,
    yLog,
    xScaleType,
    yScaleType,
    colorMode,
    width,
    height,
    transform,
    alpha,
    highlightTargets,
    showOverlayLines,
    overlayLineColors,
    overlayLineStyles,
  ]);

  // --- Zoom initializer effect --- //
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const zoom = d3
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.5, 20])
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .on("zoom", (e) => {
        setTransform(e.transform);
      });

    d3.select(canvas).call(zoom);

    //Cleanup
    return () => {
      d3.select(canvas).on("zoom", null);
    };
  }, [width, height]);
  return { canvasRef, transform };
}

export default function ScatterCanvas({
  data,
  logKeys,
  width = 600,
  height = 600,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  // --- UI State Management --- //
  const [xLog, setXLog] = useState(logKeys[0] || "");
  const [yLog, setYLog] = useState(logKeys[1] || "");
  const [xScaleType, setXScaleType] = useState<"linear" | "log">("linear");
  const [yScaleType, setYScaleType] = useState<"linear" | "log">("linear");
  const [colorMode, setColorMode] = useState<"mono" | "autoFluid" | "heatmap">(
    "mono",
  );
  //State untuk nilai aplha dari slider transparant
  const [alpha, setAlpha] = useState(0.2);
  //State untuk target transparansi (checkbox)
  const [highlightTargets, setHighlightTargets] = useState({
    gas: false,
    oil: false,
    water: false,
  });
  const [showOverlayLines, setShowOverlayLines] = useState(false);
  const [overlayLineColors, setOverlayLineColors] = useState<
    Record<OverlayLineLabel, string>
  >({
    "Gas/Oil": "#ff0000",
    "Oil/Water": "#0000ff",
  });
  const [overlayLineStyles, setOverlayLineStyles] = useState<
    Record<OverlayLineLabel, OverlayLineStyle>
  >({
    "Gas/Oil": "solid",
    "Oil/Water": "solid",
  });

  //Handler untuk checkbox
  const handleTargetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    setHighlightTargets((prevTargets) => ({
      ...prevTargets,
      [name]: checked,
    }));
  };

  // --- Data Pre-proccessing --- //
  const filteredData = useMemo(() => {
    return data
      .map((row: any) => ({
        x: typeof row[xLog] === "number" ? (row[xLog] as number) : undefined,
        y: typeof row[yLog] === "number" ? (row[yLog] as number) : undefined,
        autoFluid: row.autoFluid,
      }))
      .filter((d) => d.x !== undefined && d.y !== undefined);
  }, [data, xLog, yLog]);

  // --- Use the custom hook --- //
  const { canvasRef, transform } = useD3Scatterplot({
    data: filteredData,
    xLog,
    yLog,
    xScaleType,
    yScaleType,
    colorMode,
    width,
    height,
    alpha,
    highlightTargets,
    showOverlayLines,
    overlayLineColors,
    overlayLineStyles,
  });

  // --- Event Handlers --- //
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const tooltip = tooltipRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!tooltip || !canvas || !container) return;

    //Recalculate scales on the fly for tooltip logic
    const xDomain = d3.extent(filteredData, (d) => d.x) as [number, number];
    const yDomain = d3.extent(filteredData, (d) => d.y) as [number, number];

    const xScale =
      xScaleType === "log"
        ? d3.scaleLog()
        : d3
            .scaleLinear()
            .domain(xDomain)
            .range([padding, width - padding])
            .nice();

    const yScale =
      yScaleType === "log"
        ? d3.scaleLog()
        : d3
            .scaleLinear()
            .domain(yDomain)
            .range([height - padding, padding])
            .nice();

    const tX = transform.rescaleX(xScale);
    const tY = transform.rescaleY(yScale);

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    //Invert pixel coordinates to data coordinates
    const dataX = tX.invert(mouseX);
    const dataY = tY.invert(mouseY);

    //Find the nearest point in the space (more robust)
    const closestPoint = d3.least(filteredData, (d: any) =>
      Math.sqrt(Math.pow(d.x - dataX, 2) + Math.pow(d.y - dataY, 2)),
    );

    if (closestPoint) {
      const pixelX = tX(closestPoint.x);
      const pixelY = tY(closestPoint.y);
      const distance = Math.sqrt(
        Math.pow(pixelX - mouseX, 2) + Math.pow(pixelY - mouseY, 2),
      );

      if (distance < 10) {
        tooltip.style.opacity = "1";
        tooltip.style.left = `${pixelX + 5}px`;
        tooltip.style.top = `${pixelY + 5}px`;
        tooltip.innerHTML = `
        <div className="text-xs">
            ${labelMap[xLog] || xLog}: ${closestPoint.x.toFixed(2)}<br>
            ${labelMap[yLog] || yLog}: ${closestPoint.y.toFixed(2)}
            ${closestPoint.autoFluid ? `<br>Fluid: ${closestPoint.autoFluid}` : ""}
        </div>
        `;
        return;
      }
    }
    tooltip.style.opacity = "0";
  };

  const handleMouseLeave = () => {
    if (tooltipRef.current) tooltipRef.current.style.opacity = "0";
  };

  const exportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `scatterplot_${xLog}_vs_${yLog}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const exportPDF = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const imgData = canvas.toDataURL("image/png");

    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "px",
      format: [width, height],
    });

    pdf.addImage(imgData, "PNG", 0, 0, width, height);
    pdf.save(`scatterplot_${xLog}_vs_${yLog}.pdf`);
  };

  return (
    <div className="w-fit flex flex-col items-start space-y-4 p-4">
      {/* --- UI Controls --- */}
      <div className="flex flex-wrap gap-4 items-end">
        {/* Axis Selection*/}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            X Axis
          </label>
          <select
            value={xLog}
            onChange={(e) => setXLog(e.target.value)}
            className="mt-1 block w-full py-1 px-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            {logKeys.map((key) => (
              <option key={key} value={key}>
                {labelMap[key] || key}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Y Axis
          </label>
          <select
            value={yLog}
            onChange={(e) => setYLog(e.target.value)}
            className="mt-1 block w-full py-1 px-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            {logKeys.map((key) => (
              <option key={key} value={key}>
                {labelMap[key] || key}
              </option>
            ))}
          </select>
        </div>
        {/*Scale Selction*/}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            X Scale
          </label>
          <select
            value={xScaleType}
            onChange={(e) => setXScaleType(e.target.value as "linear" | "log")}
            className="mt-1 block w-full py-1 px-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            <option value="linear">Linear</option>
            <option value="log">Log</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Y Scale
          </label>
          <select
            value={yScaleType}
            onChange={(e) => setYScaleType(e.target.value as "linear" | "log")}
            className="mt-1 block w-full py-1 px-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            <option value="linear">Linear</option>
            <option value="log">Log</option>
          </select>
        </div>
        {/* Color mode selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Color Mode
          </label>
          <select
            value={colorMode}
            onChange={(e) =>
              setColorMode(e.target.value as "mono" | "autoFluid" | "heatmap")
            }
            className="mt-1 block w-full py-1 px-2 border border-gray-300 bg-white rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm"
          >
            <option value="mono">Monokrom</option>
            <option value="autoFluid">Auto Fluid</option>
            <option value="heatmap">Heatmap</option>
          </select>
        </div>
      </div>
      {/*UI slider for alpha*/}
      <div className="flex flex-col space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Sorot Fluida (Highlight):
        </label>
        <div className="flex gap-4">
          {Object.keys(highlightTargets).map((key) => (
            <label key={key} className="flex items-center space-x-2 text-sm">
              <input
                type="checkbox"
                name={key}
                checked={(highlightTargets as any)[key]}
                onChange={handleTargetChange}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{key.charAt(0).toUpperCase() + key.slice(1)}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col space-y-2">
        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="show-overlay"
            checked={showOverlayLines}
            onChange={(e) => setShowOverlayLines(e.target.checked)}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <label htmlFor="show-overlay" className="text-sm text-gray-700">
            Tampilkan Garis Batas (Boundary Lines)
          </label>
        </div>

        {/* Color Pickers */}
        {showOverlayLines && (
          <div className="space-y-2">
            <div className="mt-2 space-y-2">
              <span className="block text-sm font-medium text-gray-700">
                Warna Garis:
              </span>
              {Object.entries(overlayLineColors).map(([label, color]) => (
                <div key={label} className="flex items-center gap-2 ml-4">
                  <label className="w-24 text-sm text-gray-700">{label}:</label>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) =>
                      setOverlayLineColors((prev) => ({
                        ...prev,
                        [label]: e.target.value,
                      }))
                    }
                    className="h-6 w-10 cursor-pointer"
                  />
                  <span className="text-sm">{color}</span>
                </div>
              ))}
            </div>
            <div>
              <span className="block text-sm font-medium text-gray-700">
                Tipe Garis:
              </span>
              {(["Gas/Oil", "Oil/Water"] as OverlayLineLabel[]).map((label) => (
                <div key={label} className="flex items-center gap-2 ml-4">
                  <label className="w-24 text-sm text-gray-700">{label}:</label>
                  <select
                    value={overlayLineStyles[label]}
                    onChange={(e) =>
                      setOverlayLineStyles((prev) => ({
                        ...prev,
                        [label]: e.target.value as OverlayLineStyle,
                      }))
                    }
                    className="border border-gray-300 rounded px-2 py-1 text-sm"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Slider tetap sama */}
      <div>
        <label
          htmlFor="alpha-slider"
          className="block text-sm font-medium text-gray-700"
        >
          Transparansi Latar: {alpha.toFixed(2)}
        </label>
        <input
          id="alpha-slider"
          type="range"
          min="0.05"
          max="1"
          step="0.01"
          value={alpha}
          onChange={(e) => setAlpha(parseFloat(e.target.value))}
          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
        />
      </div>
      {/* Canvas and Export Button */}
      <div className="flex flex-col items-start gap-4">
        <div ref={containerRef} className="relative">
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="border"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
          />
          <div
            ref={tooltipRef}
            className="absolute pointer-events-none bg-white text-black border text-xs rounded px-2 py-1 shadow"
            style={{
              opacity: 0,
              position: "absolute",
              transition: "opacity 0.2s ease",
            }}
          />
        </div>
        <div className="relative inline-block text-left">
          <div>
            <button
              type="button"
              className="inline-flex justify-center w-full rounded-md bg-blue-400 px-4 py-2 text-sm font-bold text-white shadow-md hover:bg-blue-500 focus:outline-none"
              onClick={() => setDropdownOpen(!dropdownOpen)}
            >
              Export
              <svg
                className="-mr-1 ml-2 h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.23 8.27a.75.75 0 01.02-1.06z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>

          {dropdownOpen && (
            <div className="absolute mt-2 w-28 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 z-10">
              <div className="py-1">
                <button
                  onClick={exportPNG}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Export PNG
                </button>
                <button
                  onClick={exportPDF}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Export PDF
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

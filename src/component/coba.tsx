"use client";
import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import jsPDF from "jspdf";
type DataPoint = {
  [key: string]: number | string;
  x?: any;
  y?: any;
  autoFluid?: any;
  density?: any;
};
type Props = {
  data: DataPoint[];
  logKeys: string[];
  width?: number;
  height?: number;
};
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
export default function ScatterCanvas({
  data,
  logKeys,
  width = 600,
  height = 600,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null); //draw canvas
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(d3.zoomIdentity); //transformasi zoom dan pan dari D3.js
  const [positions, setPositions] = useState<
    { x: number; y: number; data: DataPoint }[]
  >([]); //posisi pixel titik-titik untuk tooltip
  const [dropdownOpen, setDropdownOpen] = useState(false); //dropdown select export
  const [xLog, setXLog] = useState(logKeys[0] || "");
  const [yLog, setYLog] = useState(logKeys[1] || "");
  const [xScaleType, setXScaleType] = useState<"linear" | "log">("linear");
  const [yScaleType, setYScaleType] = useState<"linear" | "log">("linear");
  const [colorMode, setColorMode] = useState<"mono" | "autoFluid" | "heatmap">(
    "mono",
  );
  const padding = 100;
  //draw legend
  function drawLegendToCanvas(ctx: CanvasRenderingContext2D) {
    const legendX = width - 80;
    const legendY = 50;
    const spacing = 20;
    ctx.save();
    ctx.font = "12px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    if (colorMode === "mono") {
      ctx.fillStyle = "black";
      ctx.fillRect(legendX, legendY, 15, 15);
      ctx.fillText("All Points", legendX + 20, legendY + 7);
    } else if (colorMode === "autoFluid") {
      let i = 0;
      for (const [key, color] of Object.entries(colorMap)) {
        ctx.fillStyle = color;
        ctx.fillRect(legendX, legendY + i * spacing, 15, 15);
        ctx.fillText(
          key.charAt(0).toUpperCase() + key.slice(1),
          legendX + 20,
          legendY + i * spacing + 7,
        );
        i++;
      }
    } else if (colorMode === "heatmap") {
      // Buat gradasi
      const gradientHeight = 100;
      const gradient = ctx.createLinearGradient(0, 0, 0, gradientHeight);
      for (let i = 0; i <= 1; i += 0.1) {
        gradient.addColorStop(i, d3.interpolateInferno(i));
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(legendX, legendY, 15, gradientHeight);
      ctx.fillStyle = "black";
      ctx.fillText("Low", legendX + 20, legendY + 5);
      ctx.fillText("High", legendX + 20, legendY + gradientHeight - 5);
    }
    ctx.restore();
  }
  const filteredData = data
    .map((row: any) => ({
      x: typeof row[xLog] === "number" ? (row[xLog] as number) : undefined,
      y: typeof row[yLog] === "number" ? (row[yLog] as number) : undefined,
      autoFluid: row.autoFluid,
    }))
    .filter((d) => d.x !== undefined && d.y !== undefined) as {
    x: number;
    y: number;
    autoFluid?: "gas" | "oil" | "water";
    density?: any;
  }[];
  // Redraw canvas
  const drawCanvas = (
    transform: d3.ZoomTransform,
    xLog: string,
    yLog: string,
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    // Skala X dan Y
    const xValues = filteredData.map((d) => d.x);
    const yValues = filteredData.map((d) => d.y);
    const xScale = (xScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(d3.extent(xValues) as [number, number])
      .range([padding, width - padding])
      .nice();
    const yScale = (yScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(d3.extent(yValues) as [number, number])
      .range([height - padding, padding])
      .nice();
    const tX = transform.rescaleX(xScale);
    const tY = transform.rescaleY(yScale);
    const pixelData = filteredData.map((d) => ({
      x: tX(d.x),
      y: tY(d.y),
      data: d,
    }));
    setPositions(pixelData);
    // Draw background grid
    function drawGridLines(
      ctx: CanvasRenderingContext2D,
      scale:
        | d3.ScaleLinear<number, number>
        | d3.ScaleLogarithmic<number, number>,
      scaleType: "linear" | "log",
      isXAxis: boolean,
    ) {
      if (!ctx) return;
      ctx.strokeStyle = "#eee";
      ctx.lineWidth = 0.5;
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
    }
    if (!ctx) return;
    drawGridLines(ctx, tX, xScaleType, true); // X grid
    drawGridLines(ctx, tY, yScaleType, false); // Y grid
    // Draw dynamic title based on axis labels
    const xAxisLabel = labelMap[xLog] || xLog;
    const yAxisLabel = labelMap[yLog] || yLog;
    ctx.save();
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "black";
    ctx.fillText(`Scatterplot: ${xAxisLabel} vs ${yAxisLabel}`, width / 2, 40);
    ctx.restore();
    // Draw full border frame
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2; // buat lebih tebal
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(width - padding, padding);
    ctx.lineTo(width - padding, height - padding);
    ctx.lineTo(padding, height - padding);
    ctx.closePath();
    ctx.stroke();
    // Draw axis ticks and labels
    ctx.fillStyle = "#000";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    const xTicks = tX.ticks(10);
    xTicks.forEach((tick) => {
      const x = tX(tick);
      if (x < padding || x > width - padding || isNaN(tick)) return; // skip yang di luar plot
      ctx.beginPath();
      ctx.moveTo(x, height - padding);
      ctx.lineTo(x, height - padding + 5);
      ctx.stroke();
      ctx.fillText(tick.toFixed(2), x, height - padding + 15);
    });
    const yTicks = tY.ticks(10);
    ctx.textAlign = "right";
    yTicks.forEach((tick) => {
      const y = tY(tick);
      if (y < padding || y > height - padding || isNaN(tick)) return;
      ctx.beginPath();
      ctx.moveTo(padding - 5, y);
      ctx.lineTo(padding, y);
      ctx.stroke();
      ctx.fillText(tick.toFixed(2), padding - 7, y + 3);
    });
    // Label X axis
    ctx.save();
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(xAxisLabel as string, width / 2, height - 60);
    ctx.restore();
    // Label Y axis
    ctx.save();
    ctx.translate(50, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillText(yAxisLabel as string, 0, 0);
    ctx.restore();
    // Draw data points
    for (const { x, y, data: d } of pixelData) {
      if (
        x < padding ||
        x > width - padding ||
        y < padding ||
        y > height - padding
      )
        continue;
      ctx.beginPath();
      if (colorMode === "mono") {
        ctx.fillStyle = "black";
      } else if (colorMode === "autoFluid") {
        const fluid = d.autoFluid;
        ctx.fillStyle = fluid && fluid in colorMap ? colorMap[fluid] : "gray";
      } else if (colorMode === "heatmap") {
        // Ambil nilai frekuensi atau density jika kamu sudah punya
        const freq = d.density ?? 1; // atau `d.heatValue`
        const color = d3.interpolateInferno(freq); // atau d3.interpolateTurbo, Plasma, dll
        ctx.fillStyle = color;
      }
      ctx.globalAlpha = colorMode === "heatmap" ? 0.7 : 1.0;
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
    drawLegendToCanvas(ctx);
  };
  useEffect(() => {
    const zoom = d3
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([-5, 10])
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .on("zoom", (e) => {
        const t = e.transform;
        setTransform(t);
        drawCanvas(t, xLog, yLog);
      });
    const canvas = canvasRef.current;
    if (canvas) {
      d3.select(canvas).call(zoom as any);
    }
    drawCanvas(d3.zoomIdentity, xLog, yLog);
  }, [xLog, yLog, data]);
  //Handle  change color mode
  useEffect(() => {
    drawCanvas(transform, xLog, yLog);
  }, [colorMode]);
  //Handle resize
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver(() => {
      drawCanvas(transform, xLog, yLog);
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [transform, xLog, yLog]);
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const tooltip = tooltipRef.current;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!tooltip || !canvas || !container) return;
    const containerRect = container.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left;
    const mouseY = e.clientY - containerRect.top;
    const found = positions.find(
      (p) => Math.abs(p.x - mouseX) < 5 && Math.abs(p.y - mouseY) < 5,
    );
    if (found) {
      tooltip.style.opacity = "1";
      tooltip.style.left = `${mouseX + 10}px`;
      tooltip.style.top = `${mouseY + 10}px`;
      tooltip.innerHTML = `
     <div class="text-xs">X: ${found.data.x.toFixed(2)}, Y: ${found.data.y.toFixed(2)}</div>
   `;
    } else {
      tooltip.style.opacity = "0";
    }
  };
  const exportPNG = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "scatterplot.png";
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
    pdf.save("scatterplot.pdf");
  };
  return (
    <div className="w-fit flex flex-col items-start space-y-2">
      {/* Dropdown Log X & Y */}
      <div className="flex gap-4 items-center mb-2">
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
      </div>
      <div className="flex gap-4 items-center mb-2">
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
      </div>
      {/*Color mode*/}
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
      {/* Canvas + Legend + Tooltip layer */}
      <div ref={containerRef} className="relative">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="border"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => {
            if (tooltipRef.current) tooltipRef.current.style.opacity = "0";
          }}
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
      {/* Export */}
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
  );
}

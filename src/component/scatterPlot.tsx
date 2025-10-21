"use client";

import React, { JSX, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import jsPDF from "jspdf";
import AxisOverlay from "./axisOverlay";
import { Checkbox, Selector } from "./component";
import {
  colorMap,
  HighlightTargets,
  labelMap,
  OverlayLineLabel,
  OverlayLineStyle,
  Props,
} from "@/types";
import useD3ThreejsScatterplot from "@/hooks/use-d3-preparation";

// --- Main Component ---
export default function ScatterCanvas({
  data,
  logKeys,
  width = 600,
  height = 600,
}: Props) {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [xLog, setXLog] = useState(logKeys[0] || "");
  const [yLog, setYLog] = useState(logKeys[1] || "");
  const [xScaleType, setXScaleType] = useState<"linear" | "log">("linear");
  const [yScaleType, setYScaleType] = useState<"linear" | "log">("linear");
  const [colorMode, setColorMode] = useState<"mono" | "autoFluid" | "heatmap">(
    "mono",
  );
  const [alpha, setAlpha] = useState(0.2);
  const [highlightTargets, setHighlightTargets] = useState({
    gas: false,
    oil: false,
    water: false,
  });
  const [showOverlayLines, setShowOverlayLines] = useState(false);
  const [overlayLineColors, setOverlayLineColors] = useState<
    Record<OverlayLineLabel, string>
  >({ "Gas/Oil": "#ff0000", "Oil/Water": "#0000ff" });
  const [overlayLineStyles, setOverlayLineStyles] = useState<
    Record<OverlayLineLabel, OverlayLineStyle>
  >({ "Gas/Oil": "solid", "Oil/Water": "solid" });

  // Handler for checkbox (kept as is)
  const handleTargetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, checked } = e.target;
    if (name in highlightTargets) {
      setHighlightTargets((prevTargets) => ({
        ...prevTargets,
        [name as keyof HighlightTargets]: checked,
      }));
    }
  };

  // Data Pre-proccessing (kept as is)
  const filteredData = useMemo(() => {
    return data
      .map((row: any) => ({
        x: typeof row[xLog] === "number" ? (row[xLog] as number) : undefined,
        y: typeof row[yLog] === "number" ? (row[yLog] as number) : undefined,
        autoFluid: row.autoFluid,
      }))
      .filter((d) => d.x !== undefined && d.y !== undefined);
  }, [data, xLog, yLog]);

  const getLabel = (key: string) => labelMap[key] || key;

  // --- Use the optimized custom hook ---
  const { containerRef: threejsContainerRef, scales } = useD3ThreejsScatterplot(
    {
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
    },
  );

  // --- Event Handlers (Updated to use memoized scales) ---
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const tooltip = tooltipRef.current;
    const container = threejsContainerRef.current;
    if (!tooltip || !container || !scales) return;

    // The Three.js canvas is inside the container, get its bounding rect
    const canvas = container.querySelector("canvas");
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Use the memoized scales for inversion
    const { tX, tY } = scales;

    // Invert pixel coordinates to data coordinates
    const dataX = tX.invert(mouseX);
    const dataY = tY.invert(mouseY);

    // Find the nearest point (logic kept as is)
    const closestPoint = d3.least(filteredData, (d: any) =>
      Math.sqrt(Math.pow(d.x - dataX, 2) + Math.pow(d.y - dataY, 2)),
    );

    if (closestPoint) {
      // Use the memoized scales to get the pixel position of the closest point
      const pixelX = tX(closestPoint.x as number);
      const pixelY = tY(closestPoint.y as number);
      const distance = Math.sqrt(
        Math.pow(pixelX - mouseX, 2) + Math.pow(pixelY - mouseY, 2),
      );

      if (distance < 10) {
        tooltip.style.opacity = "1";
        // Position tooltip relative to the container
        tooltip.style.left = `${pixelX + 5}px`;
        tooltip.style.top = `${pixelY + 5}px`;
        tooltip.innerHTML = `
                <div className="text-xs">
                    ${labelMap[xLog] || xLog}: ${closestPoint.x?.toFixed(2)}<br>
                    ${labelMap[yLog] || yLog}: ${closestPoint.y?.toFixed(2)}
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

  // --- FINAL TESTED EXPORT FUNCTIONS ---
  const exportCanvasMerged = (format: "png" | "pdf") => {
    const container = threejsContainerRef.current;
    if (!container) {
      console.warn("⚠️ Container belum siap.");
      return;
    }

    // 1️⃣ Ambil canvas Three.js langsung
    const threeCanvas =
      container.querySelector("canvas") ||
      container.querySelector("canvas.webgl") ||
      container.querySelector("canvas:not([data-skip])");

    if (!threeCanvas) {
      console.warn("⚠️ Three.js canvas tidak ditemukan.");
      return;
    }

    const width = threeCanvas.width;
    const height = threeCanvas.height;

    // 2️⃣ Buat canvas baru untuk ekspor
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    // Background putih agar tidak transparan
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, width, height);

    // Gambar hasil Three.js
    ctx.drawImage(threeCanvas, 0, 0);

    // 3️⃣ Ambil SVG overlay — pastikan ada ID khusus
    const svgOverlay = document.querySelector("#scatter-axis");
    if (!svgOverlay) {
      console.warn("⚠️ SVG overlay tidak ditemukan. Mengekspor canvas saja.");
    }

    if (svgOverlay) {
      const svgData = new XMLSerializer().serializeToString(svgOverlay);
      const svgBlob = new Blob([svgData], {
        type: "image/svg+xml;charset=utf-8",
      });
      const svgUrl = URL.createObjectURL(svgBlob);
      const img = new Image();

      img.onload = () => {
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(svgUrl);

        // 4️⃣ Simpan hasil akhir
        const filename = `scatterplot_${xLog}_vs_${yLog}.${format}`;

        if (format === "png") {
          const link = document.createElement("a");
          link.download = filename;
          link.href = exportCanvas.toDataURL("image/png");
          link.click();
        } else {
          const imgData = exportCanvas.toDataURL("image/png");
          const pdf = new jsPDF({
            orientation: width > height ? "landscape" : "portrait",
            unit: "px",
            format: [width, height],
          });
          pdf.addImage(imgData, "PNG", 0, 0, width, height);
          pdf.save(filename);
        }
      };

      img.onerror = (err) => {
        console.error("❌ Gagal memuat SVG ke dalam canvas:", err);
      };

      img.src = svgUrl;
    } else {
      // fallback tanpa axis
      const filename = `scatterplot_${xLog}_vs_${yLog}.${format}`;
      if (format === "png") {
        const link = document.createElement("a");
        link.download = filename;
        link.href = exportCanvas.toDataURL("image/png");
        link.click();
      } else {
        const imgData = exportCanvas.toDataURL("image/png");
        const pdf = new jsPDF({
          orientation: width > height ? "landscape" : "portrait",
          unit: "px",
          format: [width, height],
        });
        pdf.addImage(imgData, "PNG", 0, 0, width, height);
        pdf.save(filename);
      }
    }
  };

  // Wrapper biar gampang dipakai di tombol
  const exportPNG = () => exportCanvasMerged("png");
  const exportPDF = () => exportCanvasMerged("pdf");

  // --- LOGIC GENERATING LEGEND ITEMS ---
  const legendItems: JSX.Element[] = [];

  // 1. Point Legend Items
  const isHighlighting = Object.values(highlightTargets).some((t) => t);

  if (isHighlighting) {
    // Tampilkan semua fluida yang mungkin disorot (sesuai target yang di-check)
    Object.entries(colorMap).forEach(([fluid, color]) => {
      const isChecked = highlightTargets[fluid as keyof HighlightTargets];
      if (isChecked) {
        legendItems.push(
          <div key={fluid} className="flex items-center space-x-1">
            <span
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: color }}
            ></span>
            <span>
              {fluid.charAt(0).toUpperCase() + fluid.slice(1)} (Disorot)
            </span>
          </div>,
        );
      }
    });
    legendItems.push(
      <div key="fade" className="flex items-center space-x-1">
        <span className="w-3 h-3 rounded-full bg-gray-400 opacity-50"></span>
        <span>Lainnya (Transparan)</span>
      </div>,
    );
  } else if (colorMode === "mono") {
    legendItems.push(
      <div key="mono" className="flex items-center space-x-1">
        <span className="w-3 h-3 rounded-full bg-black"></span>
        <span>Semua Titik ({alpha.toFixed(2)} Opacity)</span>
      </div>,
    );
  } else if (colorMode === "heatmap") {
    legendItems.push(
      <div key="heatmap" className="flex items-center space-x-1">
        {/* Representasi gradient sederhana */}
        <span className="w-3 h-3 rounded-full bg-red-700"></span>
        <span>Density/Properti (Heatmap)</span>
      </div>,
    );
  } else if (colorMode === "autoFluid") {
    // Tampilkan semua item fluid jika AutoFluid dipilih dan tidak ada highlight aktif
    Object.entries(colorMap).forEach(([fluid, color]) => {
      legendItems.push(
        <div key={fluid} className="flex items-center space-x-1">
          <span
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: color }}
          ></span>
          <span>{fluid.charAt(0).toUpperCase() + fluid.slice(1)}</span>
        </div>,
      );
    });
  }

  // 2. Line Legend Items (Only if activated)
  if (showOverlayLines) {
    (["Gas/Oil", "Oil/Water"] as OverlayLineLabel[]).forEach((label) => {
      const color = overlayLineColors[label];
      const style = overlayLineStyles[label];
      const dashStyle =
        style === "dashed"
          ? "border-dashed"
          : style === "dotted"
            ? "border-dotted"
            : "border-solid";

      legendItems.push(
        <div key={label + "-line"} className="flex items-center space-x-1">
          <div
            className={`w-6 h-0 border-t-2 ${dashStyle} transition-all`}
            style={{ borderColor: color }}
          ></div>
          <span className="ml-1">
            {label} ({style.charAt(0).toUpperCase() + style.slice(1)})
          </span>
        </div>,
      );
    });
  }

  return (
    <div className="w-fit flex flex-col items-start space-y-4 p-4">
      {/* --- UI Controls Section --- */}
      <div className="flex flex-wrap gap-4 items-end">
        {/* Selector components */}
        <Selector
          label="X Axis"
          value={xLog}
          onChange={setXLog}
          options={logKeys.map((key) => ({ value: key, label: getLabel(key) }))}
        />
        <Selector
          label="Y Axis"
          value={yLog}
          onChange={setYLog}
          options={logKeys.map((key) => ({ value: key, label: getLabel(key) }))}
        />
        <Selector
          label="X Scale"
          value={xScaleType}
          onChange={(v) => setXScaleType(v as "linear" | "log")}
          options={[
            { value: "linear", label: "Linear" },
            { value: "log", label: "Log" },
          ]}
        />
        <Selector
          label="Y Scale"
          value={yScaleType}
          onChange={(v) => setYScaleType(v as "linear" | "log")}
          options={[
            { value: "linear", label: "Linear" },
            { value: "log", label: "Log" },
          ]}
        />
        <Selector
          label="Color Mode"
          value={colorMode}
          onChange={(v) => setColorMode(v as "mono" | "autoFluid" | "heatmap")}
          options={[
            { value: "mono", label: "Monokrom" },
            { value: "autoFluid", label: "Auto Fluid" },
            { value: "heatmap", label: "Heatmap" },
          ]}
        />
      </div>

      {/* Highlight Checkboxes */}
      <div className="flex flex-col space-y-2">
        <label className="block text-sm font-medium text-gray-700">
          Sorot Fluida (Highlight):
        </label>
        <div className="flex gap-4">
          {Object.keys(highlightTargets).map((key) => (
            <Checkbox
              key={key}
              name={key}
              checked={highlightTargets[key as keyof HighlightTargets]}
              onChange={handleTargetChange}
            />
          ))}
        </div>
      </div>

      {/* Overlay Lines Controls (NEW) */}
      <div className="flex flex-col space-y-2 p-3 border border-gray-100 rounded-md">
        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="show-overlay"
            checked={showOverlayLines}
            onChange={(e) => setShowOverlayLines(e.target.checked)}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <label
            htmlFor="show-overlay"
            className="text-sm font-medium text-gray-700"
          >
            Tampilkan Garis Batas (Overlay Lines)
          </label>
        </div>

        {showOverlayLines && (
          <div className="flex flex-wrap gap-4 mt-2 ml-4">
            {(["Gas/Oil", "Oil/Water"] as OverlayLineLabel[]).map((label) => (
              <div key={label} className="space-y-1">
                <span className="block text-xs font-semibold text-gray-600">
                  {label}:
                </span>

                {/* Color Picker */}
                <div className="flex items-center gap-2">
                  <label className="text-xs">Warna:</label>
                  <input
                    type="color"
                    value={overlayLineColors[label]}
                    onChange={(e) =>
                      setOverlayLineColors((prev) => ({
                        ...prev,
                        [label]: e.target.value,
                      }))
                    }
                    className="h-6 w-10 cursor-pointer rounded"
                  />
                </div>

                {/* Style Selector */}
                <div className="flex items-center gap-2">
                  <label className="text-xs">Gaya:</label>
                  <select
                    value={overlayLineStyles[label]}
                    onChange={(e) =>
                      setOverlayLineStyles((prev) => ({
                        ...prev,
                        [label]: e.target.value as OverlayLineStyle,
                      }))
                    }
                    className="border border-gray-300 rounded px-1 py-0.5 text-xs"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alpha Slider */}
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

      {/* UNIVERSAL HTML LEGEND DISPLAY */}
      {legendItems.length > 0 && (
        <div className="flex flex-wrap gap-4 p-3 border border-gray-200 rounded-md bg-gray-50 text-sm shadow-md">
          <span className="font-semibold text-gray-700 w-full mb-1 border-b pb-1">
            Legend:
          </span>
          {legendItems}
        </div>
      )}

      {/* --- SCATTERPLOT AREA (Three.js & D3/SVG Overlay) --- */}
      <div
        className="relative"
        style={{ width, height }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* Container utama untuk Three.js + D3 */}
        <div
          ref={threejsContainerRef}
          className="absolute inset-0"
          style={{ width, height }}
        >
          {/* D3 Canvas (grid & axes) */}
          <canvas
            className="d3-canvas absolute top-0 left-0"
            width={width}
            height={height}
          />

          {/* Three.js Scene (points) */}
          <div
            id="three-layer"
            className="absolute top-0 left-0 w-full h-full"
          />
        </div>

        {/* SVG overlay (axes labels & ticks) */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width,
            height,
            pointerEvents: "none",
          }}
        >
          <AxisOverlay
            scales={scales}
            width={width}
            height={height}
            xLabel={getLabel(xLog)}
            yLabel={getLabel(yLog)}
          />
        </div>

        {/* Tooltip & Export Button */}
        <div
          ref={tooltipRef}
          className="absolute pointer-events-none bg-white text-black border text-xs rounded px-2 py-1 shadow"
          style={{ opacity: 0, transition: "opacity 0.2s ease" }}
        />

        {/* Export Dropdown Structure */}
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

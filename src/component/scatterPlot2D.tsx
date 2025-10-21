import { useEffect, useRef } from "react";
import * as d3 from "d3";
import * as THREE from "three";

// Define color map and types locally for completeness
type FluidType = "gas" | "oil" | "water";

const colorMap: Record<FluidType, string> = {
  gas: "red",
  oil: "green",
  water: "blue",
};

export type DataPoint = {
  tvdss: number;
  GR: number;
  RT: number;
  NPHI: number;
  RHOB: number;
  PHIT: number;
  VSH: number;
  autoFluid?: FluidType;
};

export type DataPointNumericKey = Exclude<keyof DataPoint, "autoFluid">;

// Helper function to convert hex/color string to THREE.Color
const getColorHex = (color: string) => new THREE.Color(color).getHex();
const defaultColor = getColorHex("gray");

export default function ScatterPlot2D({
  data,
  xKey,
  yKey,
}: {
  data: DataPoint[];
  xKey: DataPointNumericKey;
  yKey: DataPointNumericKey;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";

    // --- Layout Settings ---
    const width = 600;
    const height = 400;
    const margin = { top: 20, right: 20, bottom: 20, left: 50 };
    const chartX = margin.left;
    const chartY = margin.top;
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;

    // --- D3 SVG for Axes and Grid ---
    const svg = d3
      .select(containerRef.current)
      .append("svg")
      .attr("width", width)
      .attr("height", height)
      .style("position", "absolute")
      .style("pointer-events", "none")
      .style("z-index", 1);

    const xExtent = d3.extent(data, (d) => d[xKey] as number) as [
      number,
      number,
    ];
    const yExtent = d3.extent(data, (d) => d[yKey] as number) as [
      number,
      number,
    ];

    // D3 Scales (Source of Truth)
    const xScale = d3
      .scaleLinear()
      .domain(xExtent)
      .range([chartX, chartX + chartWidth]);
    const yScale = d3
      .scaleLinear()
      .domain(yExtent)
      .range([chartY + chartHeight, chartY]);

    const xAxisG = svg
      .append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`);
    const yAxisG = svg
      .append("g")
      .attr("transform", `translate(${margin.left},0)`);
    const xGridG = svg
      .append("g")
      .attr("transform", `translate(0,${height - margin.bottom})`);
    const yGridG = svg
      .append("g")
      .attr("transform", `translate(${margin.left},0)`);

    // Function to draw axes
    const drawAxes = (
      x: d3.ScaleLinear<number, number>,
      y: d3.ScaleLinear<number, number>,
    ) => {
      xAxisG.call(d3.axisBottom(x));
      yAxisG.call(d3.axisLeft(y));
      xGridG.call(
        d3
          .axisBottom(x)
          .tickSize(-chartHeight)
          .tickFormat(() => ""),
      );
      yGridG.call(
        d3
          .axisLeft(y)
          .tickSize(-chartWidth)
          .tickFormat(() => ""),
      );
      svg
        .selectAll(".tick line")
        .attr("stroke", "grey")
        .attr("stroke-opacity", 0.5);
    };

    // --- Three.js Setup ---
    const renderer = new THREE.WebGLRenderer({ alpha: true });
    renderer.setSize(width, height);
    renderer.domElement.style.position = "absolute";
    containerRef.current.appendChild(renderer.domElement);
    renderer.setScissorTest(true);
    const scene = new THREE.Scene();

    // Camera Setup
    const xPad = (xExtent[1] - xExtent[0]) * 0.05;
    const yPad = (yExtent[1] - yExtent[0]) * 0.05;

    const camera = new THREE.OrthographicCamera(
      xExtent[0] - xPad,
      xExtent[1] + xPad,
      yExtent[1] + yPad,
      yExtent[0] - yPad,
      -500,
      1000,
    );
    camera.position.z = 10;
    camera.updateProjectionMatrix();

    // --- Data to Geometry Conversion (with Vertex Colors) ---
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(data.length * 3);
    const colors = new Float32Array(data.length * 3);

    data.forEach((d, i) => {
      // Positions
      positions[i * 3] = d[xKey] as number;
      positions[i * 3 + 1] = d[yKey] as number;
      positions[i * 3 + 2] = 0;

      // Colors
      const fluid = d.autoFluid;
      const colorHex = fluid && fluid in colorMap ? getColorHex(colorMap[fluid]) : defaultColor;
      const color = new THREE.Color(colorHex);

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    });
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    // --- Material Setup ---
    const size = 64;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");

    if (!ctx) {
      throw new Error("CanvasRenderingContext2D is not available");
    }

    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = "white";
    ctx.fill();
    const circleTexture = new THREE.CanvasTexture(canvas);

    const material = new THREE.PointsMaterial({
      vertexColors: true,
      size: 7,
      sizeAttenuation: false,
      map: circleTexture,
      alphaMap: circleTexture,
      transparent: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // --- Synchronization (Initial Draw) ---
    drawAxes(xScale, yScale);

    // --- Render Loop ---
    const animate = () => {
      requestAnimationFrame(animate);
     
      // Define the viewport and scissor test area for rendering points
      renderer.setScissor(chartX, height - margin.bottom - chartHeight, chartWidth, chartHeight);
      renderer.setViewport(chartX, height - margin.bottom - chartHeight, chartWidth, chartHeight);
      renderer.render(scene, camera);
    };
    animate();

    // Cleanup function
    return () => {
      // Removed: renderer.domElement.removeEventListener("mousemove", onMouseMove, false);
      renderer.dispose();
      svg.remove();
      geometry.dispose();
      material.dispose();
      // Removed: tooltip cleanup
    };
  }, [data, xKey, yKey]);

  return (
    <div
      ref={containerRef}
      // Set a fixed width/height for the container
      style={{ position: "relative", width: 600, height: 400 }}
    />
  );
}

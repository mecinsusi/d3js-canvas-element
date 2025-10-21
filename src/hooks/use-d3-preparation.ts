import { useEffect, useMemo, useRef, useState } from "react";

import * as THREE from "three";
import * as d3 from "d3";
// Inport for data types and plot configuration
import {
  colorMap,
  HighlightTargets,
  OverlayLineLabel,
  OverlayLineStyle,
  padding,
  PreparedPoint,
  ProcessedPoint,
} from "@/types";

// Define the point size (radius is half of this)
const POINT_RADIUS = 16 / 2; // 4 pixels
const MARGIN_PIXELS = POINT_RADIUS + 0.4;
const logMin = 1e-6; // Safety margin for log scales

// --- Data Preparation Function ---
// Prepare raw data into a format suitable for Three.js BufferGeometry (positions, colors, alphas)
const prepareData = (
  data: ProcessedPoint[],
  colorMode: "mono" | "autoFluid" | "heatmap",
  alpha: number,
  highlightTargets: HighlightTargets,
): PreparedPoint[] => {
  const isHighlighting = Object.values(highlightTargets).some(Boolean);
  console.log(
    "[prepareData] highlightTargets:",
    highlightTargets,
    "isHighlighting:",
    isHighlighting,
  );

  return data
    .filter((d) => d.x != null && d.y != null && !isNaN(d.x) && !isNaN(d.y))
    .map((d) => {
      // Base Color
      let colorString: string;
      if (colorMode === "mono") {
        colorString = "black";
      } else if (colorMode === "autoFluid") {
        const fluidKey = d.autoFluid ? d.autoFluid.trim().toLowerCase() : null;
        colorString =
          fluidKey && colorMap[fluidKey] ? colorMap[fluidKey] : "grey";
      } else if (colorMode === "heatmap") {
        const heatValue = Math.max(0, Math.min(1, d.density ?? 0.5));
        colorString = d3.interpolateInferno(1 - heatValue);
      } else {
        colorString = "black";
      }

      let finalAlpha = alpha;
      if (isHighlighting && colorMode === "autoFluid") {
        const fluidType = d.autoFluid ? d.autoFluid.trim().toLowerCase() : null;
        const isTargetedFluid =
          fluidType && highlightTargets[fluidType as keyof HighlightTargets];

        finalAlpha = isTargetedFluid
          ? Math.min(1.0, alpha + 0.3)
          : Math.max(0.05, alpha * 0.15);
      }

      const color = new THREE.Color(colorString);
      return {
        x: d.x!,
        y: d.y!,
        color: [color.r, color.g, color.b],
        alpha: finalAlpha,
      };
    });
};

// Generate circular texture for point shape
const createCircleTexture = () => {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2.5, 0, Math.PI * 2);
  ctx.fillStyle = "white";
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
};

// Helper for overlay lines
const getDashArray = (style: OverlayLineStyle) => {
  switch (style) {
    case "dashed":
      return [10, 5];
    case "dotted":
      return [2, 4];
    case "solid":
    default:
      return [0, 0];
  }
};

// --- Overlay Line Rendering (Three.js) ---
const drawOverlayLines = (
  tX: d3.ScaleContinuousNumeric<number, number>,
  tY: d3.ScaleContinuousNumeric<number, number>,
  scene: THREE.Scene,
  showOverlayLines: boolean,
  overlayLineColors: Record<OverlayLineLabel, string>,
  overlayLineStyles: Record<OverlayLineLabel, OverlayLineStyle>,
) => {
  const lineGroup = scene.getObjectByName("overlayLines");

  // 1. Cleanup old line
  if (lineGroup) {
    scene.remove(lineGroup);
    // Dsipose or geometry and material to prevent memory leaks
    lineGroup.traverse((child) => {
      if (child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
  }
  if (!showOverlayLines) return;

  const newLinesGroup = new THREE.Group();
  newLinesGroup.name = "overlayLines";
  // Tempatkan di Z=0.002, sedikit di depan points (Z=0.001) agar terlihat jelas
  newLinesGroup.position.z = 0.002;

  // 2. Definisi Garis Batas (Batas khas Log Petrofisika)
  // Nilai ini harus ditentukan berdasarkan kurva atau analisis batasan Anda.
  // Contoh untuk plot NPHI vs RHOB atau RT vs PHIT:

  // Asumsi: Batas Gas/Oil adalah garis linear (y = m*x + c)
  // Misal: Garis Batas Gas/Oil (contoh arbitrary values)
  const gasOilLine: { x1: number; y1: number; x2: number; y2: number } = {
    x1: 30,
    y1: 50,
    x2: 70,
    y2: 30,
  };

  // Asumsi: Batas Oil/Water adalah garis horizontal atau vertikal (contoh arbitrary values)
  // Misal: Garis Batas Oil/Water (contoh arbitrary values)
  const oilWaterLine: { x1: number; y1: number; x2: number; y2: number } = {
    x1: 30,
    y1: 25,
    x2: 70,
    y2: 25,
  };

  const linesData = [
    { label: "Gas/Oil" as OverlayLineLabel, data: gasOilLine },
    { label: "Oil/Water" as OverlayLineLabel, data: oilWaterLine },
  ];

  // 3. Buat Garis untuk Setiap Batas
  linesData.forEach(({ label, data }) => {
    const color = overlayLineColors[label];
    const style = overlayLineStyles[label];
    const dashArray = getDashArray(style);

    // Map data coordinates to screen (pixel) coordinates using D3 scales
    const positions = new Float32Array([
      tX(data.x1),
      tY(data.y1),
      0,
      tX(data.x2),
      tY(data.y2),
      0,
    ]);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    let material: THREE.Material;
    if (style !== "solid") {
      // Use LineDashedMaterial for dashed/dotted lines
      material = new THREE.LineDashedMaterial({
        color: color,
        linewidth: 2,
        scale: 1,
        dashSize: dashArray[0] || 0,
        gapSize: dashArray[1] || 0,
      });
    } else {
      // Use LineBasicMaterial for solid lines
      material = new THREE.LineBasicMaterial({
        color: color,
        linewidth: 2,
      });
    }

    const line = new THREE.LineSegments(geometry, material);

    if (style !== "solid") {
      // Required for LineDashedMaterial to work
      line.computeLineDistances();
    }

    newLinesGroup.add(line);
  });

  scene.add(newLinesGroup);
};

// --- Custom Hook for Three.js logic --- //
export default function useD3ThreejsScatterplot({
  data,
  xScaleType,
  yScaleType,
  colorMode,
  width,
  height,
  alpha,
  highlightTargets,
  xLog,
  yLog,
  showOverlayLines,
  overlayLineStyles,
  overlayLineColors,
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
  // Refs to hold mutable Three.js objects (scene, renderer, camera, points mesh)
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const pointsMeshRef = useRef<THREE.Points | null>(null);

  // State to hold D3's zoom/pan transformation
  const [transform, setTransform] = useState(d3.zoomIdentity);

  // 1. Prepare Data (memoized to run only on data/mode/alpha/highlight changes)
  const preparedData = useMemo(() => {
    return prepareData(data, colorMode, alpha, highlightTargets);
  }, [data, colorMode, alpha, highlightTargets]);

  // 2. Memoize Scales and Transform (runs on data/scale type/dimensions/transform change)
  const scales = useMemo(() => {
    // STEP 1: Filter data BEFORE calculating domain, if using log scale
    const positiveData = preparedData.filter(
      (d) =>
        (xScaleType !== "log" || d.x > 0) && (yScaleType !== "log" || d.y > 0),
    );

    const xDomainRaw = d3.extent(positiveData, (d) => d.x) as [number, number];
    const yDomainRaw = d3.extent(positiveData, (d) => d.y) as [number, number];

    // Handle case where positiveData is empty after filtering (xDomainRaw/yDomainRaw might be [undefined, undefined])
    if (!xDomainRaw[0] || !yDomainRaw[0]) {
      // Return default scales or handle error gracefully if all data points were non-positive
      // For now, let's assume we proceed with safe minimums.
    }

    // STEP 2: Explicitly ensure the minimum domain is positive when using log scale
    const xMin = xDomainRaw[0] as number;
    const yMin = yDomainRaw[0] as number;

    const xDomain: [number, number] = [
      xScaleType === "log" ? Math.max(xMin, logMin) : xMin || logMin,
      (xDomainRaw[1] as number) || 100,
    ];
    const yDomain: [number, number] = [
      yScaleType === "log" ? Math.max(yMin, logMin) : yMin || logMin,
      (yDomainRaw[1] as number) || 100,
    ];

    // ... rest of the scale definition remains the same ...
    const xScale = (xScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(xDomain)
      .range([padding + MARGIN_PIXELS, width - padding - MARGIN_PIXELS]);

    const yScale = (yScaleType === "log" ? d3.scaleLog() : d3.scaleLinear())
      .domain(yDomain)
      .range([height - padding - MARGIN_PIXELS, padding + MARGIN_PIXELS]);

    // Apply D3 transform (zoom/pan) to the base scales
    const tX = transform.rescaleX(xScale);
    const tY = transform.rescaleY(yScale);

    return { tX, tY, xScale, yScale, transform };
  }, [preparedData, xScaleType, yScaleType, width, height, transform]);

  // Plot bounds for clipping and grid drawing
  const xMinPlot = padding;
  const xMaxPlot = width - padding;
  const yMinPlot = padding;
  const yMaxPlot = height - padding;
  const xMinClip = padding + MARGIN_PIXELS;
  const xMaxClip = width - padding - MARGIN_PIXELS;
  const yMinClip = padding + MARGIN_PIXELS;
  const yMaxClip = height - padding - MARGIN_PIXELS;

  // Helper to safely replace the points mesh and dispose of old resources
  const updatePointsMesh = (
    scene: THREE.Scene,
    newPoints: THREE.Points | null,
  ) => {
    // 1. Ensure the old mesh is removed and disposed
    if (pointsMeshRef.current) {
      scene.remove(pointsMeshRef.current);

      // Safely dispose of GPU resources
      pointsMeshRef.current.geometry.dispose();
      (pointsMeshRef.current.material as THREE.Material).dispose();

      // Dereference the mesh to ensure it's fully released
      pointsMeshRef.current = null;
    }

    // 2. Add the new mesh and update the reference
    if (newPoints) {
      scene.add(newPoints);
      pointsMeshRef.current = newPoints;
    }
  };

  // Grid rendering logic (removes old grid, creates new lines based on current scales)
  const drawGrid = (
    tX: d3.ScaleContinuousNumeric<number, number>,
    tY: d3.ScaleContinuousNumeric<number, number>,
    scene: THREE.Scene,
  ) => {
    // 1. Remove old grid mesh
    const oldGrid = scene.getObjectByName("gridLines");
    if (oldGrid) {
      scene.remove(oldGrid);
      (oldGrid as THREE.LineSegments).geometry.dispose();
      ((oldGrid as THREE.LineSegments).material as THREE.Material).dispose();
    }

    // 2. Prepare grid geometry
    const gridPositions: number[] = [];
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0xcccccc,
      linewidth: 1,
      transparent: true,
      opacity: 0.4,
    });

    // Y-Grid Lines (Vertical lines for X-axis ticks)
    // Use the transformed scale (tX) for current tick positions
    tX.ticks(10).forEach((tick) => {
      const xPos = tX(tick);
      if (xPos >= xMinPlot && xPos <= xMaxPlot) {
        // Line from (xPos, yMinPlot, -1) to (xPos, yMaxPlot, -1)
        gridPositions.push(xPos, yMinPlot, -0.01, xPos, yMaxPlot, -0.01);
      }
    });

    // X-Grid Lines (Horizontal lines for Y-axis ticks)
    // Use the transformed scale (tY) for current tick positions
    tY.ticks(10).forEach((tick) => {
      const yPos = tY(tick);
      if (yPos >= yMinPlot && yPos <= yMaxPlot) {
        // Line from (xMinPlot, yPos, -1) to (xMaxPlot, yPos, -1)
        gridPositions.push(xMinPlot, yPos, -0.01, xMaxPlot, yPos, -0.01);
      }
    });

    // 3. Create and add mesh
    if (gridPositions.length > 0) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(gridPositions), 3),
      );

      const gridMesh = new THREE.LineSegments(geometry, lineMaterial);
      gridMesh.name = "gridLines";
      scene.add(gridMesh);
    }
  };

  // 3. Setup Scene (runs once on mount)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    // Orthographic Camera (2D view, maps world to screen pixels)
    const camera = new THREE.OrthographicCamera(0, width, 0, height, 1, 1000);
    camera.position.z = 500;
    cameraRef.current = camera;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0xffffff); // White background

    // Renderer
    // Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true, // ✅ Tambahkan ini agar ekspor canvas tidak blank
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.autoClear = true;
    rendererRef.current = renderer;
    renderer.localClippingEnabled = true;
    rendererRef.current.setSize(width, height);
    document
      .getElementById("three-layer")
      ?.appendChild(rendererRef.current.domElement);

    const clipPlanes = [
      // Left Plane: Clip anything where X < padding
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -xMinClip),
      // Right Plane: Clip anything where X > (width - padding)
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), xMaxClip),
      // Bottom Plane: Clip anything where Y < padding
      new THREE.Plane(new THREE.Vector3(0, 1, 0), -yMinClip),
      // Top Plane: Clip anything where Y > (height - padding)
      new THREE.Plane(new THREE.Vector3(0, -1, 0), yMaxClip),
    ];

    renderer.clippingPlanes = clipPlanes;

    container.appendChild(renderer.domElement);
  }, [width, height]);

  // 4. Update Points on data/scale change
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    const { tX, tY } = scales;
    if (!scene || !renderer || !camera) return;

    // Call the new grid function here, before drawing the points
    drawGrid(tX, tY, scene);

    drawOverlayLines(
      tX,
      tY,
      scene,
      showOverlayLines,
      overlayLineColors,
      overlayLineStyles,
    );

    if (preparedData.length === 0) {
      updatePointsMesh(scene, null);
      renderer.render(scene, camera);
      return;
    }

    // Create attributes for BufferGeometry
    const positions = new Float32Array(preparedData.length * 3); // x, y, z
    const colors = new Float32Array(preparedData.length * 4);

    // Populate buffers
    for (let i = 0; i < preparedData.length; i++) {
      const d = preparedData[i];
      const idxPos = i * 3;
      const idxColor = i * 4;

      // 1. Positions (Z is 0 for 2D plot)
      positions[idxPos] = tX(d.x);
      positions[idxPos + 1] = tY(d.y);
      positions[idxPos + 2] = 0.001;

      // 2. Colors + alpha (RGBA)
      colors[idxColor] = d.color[0];
      colors[idxColor + 1] = d.color[1];
      colors[idxColor + 2] = d.color[2];
      colors[idxColor + 3] = d.alpha; // simpan alpha di channel ke-4
    }

    // Geometry
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 4)); // penting: 4 komponen RGBA

    // Material with Vertex Colors and Alpha Blending
    const material = new THREE.PointsMaterial({
      size: 8,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      opacity: 1.0, // controlled by slider
      map: createCircleTexture(), // make circular
      alphaTest: 0.01, // helps transparency blend
    });

    // Correct and final onBeforeCompile function to render circles
    material.onBeforeCompile = (shader) => {
      // 1. Vertex Shader: Inject the `alpha` attribute and `vAlpha` varying
      // This approach is more reliable because it places the variables correctly before the main function.
      shader.vertexShader = shader.vertexShader.replace(
        "void main() {",
        `
        attribute float alpha;
        varying float vAlpha;
        void main() {
        vAlpha = alpha;
        `,
      );

      // 2. Fragment Shader: Inject the `vAlpha` varying
      shader.fragmentShader = shader.fragmentShader.replace(
        "void main() {",
        `
        varying float vAlpha;
        void main() {
        `,
      );

      // 3. The final, most crucial step: discard fragments outside a circle.
      shader.fragmentShader = shader.fragmentShader.replace(
        "gl_FragColor = vec4( diffuse, opacity );",
        `
        gl_FragColor = vec4(diffuse, vAlpha * opacity);
        `,
      );
    };

    const newPoints = new THREE.Points(geometry, material);
    updatePointsMesh(scene, newPoints);

    renderer.render(scene, camera);
  }, [
    preparedData,
    scales,
    colorMode,
    highlightTargets,
    width,
    height,
    xLog,
    yLog,
    showOverlayLines,
    overlayLineColors,
    overlayLineStyles,
  ]);

  // 5. D3 Zoom/Pan Handling
  useEffect(() => {
    const element = containerRef.current?.querySelector("canvas");
    if (!element) return;

    const zoom = d3
      .zoom<HTMLCanvasElement, unknown>()
      .scaleExtent([0.5, 20])
      .translateExtent([
        [0, 0],
        [width, height],
      ])
      .on("zoom", (e) => {
        // Update transform which re-runs the scales memo and point update effect
        setTransform(e.transform);
      });

    d3.select(element).call(zoom);

    return () => {
      d3.select(element).on(".zoom", null);
    };
  }, [width, height]);

  // --- Optimized Update Effects ---
  // Update point alpha attribute only when highlight or colorMode changes, avoiding full mesh recreation
  // --- Optimized Update Effects (This is what makes the slider work) ---
  useEffect(() => {
    console.log("[RenderPoints Effect] Triggered", {
      colorMode,
      highlightTargets,
      preparedDataLength: preparedData.length,
    });
    const mesh = pointsMeshRef.current;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;

    if (!mesh || !renderer || !scene || !camera) return;

    const geom = mesh.geometry as THREE.BufferGeometry;
    const alphaAttr = geom.getAttribute(
      "alpha",
    ) as THREE.BufferAttribute | null;
    const colorAttr = geom.getAttribute(
      "color",
    ) as THREE.BufferAttribute | null;
    if (!alphaAttr || !colorAttr) return;

    // Update alpha & color for each point
    for (let i = 0; i < preparedData.length; i++) {
      const { alpha, color } = preparedData[i];
      alphaAttr.setX(i, alpha);
      colorAttr.setXYZ(i, color[0], color[1], color[2]);
    }

    alphaAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;

    // Re-render scene
    renderer.render(scene, camera);
  }, [highlightTargets, preparedData, colorMode]);

  // Clean up Three.js resources on unmount
  useEffect(() => {
    return () => {
      if (pointsMeshRef.current) {
        pointsMeshRef.current.geometry.dispose();
        (pointsMeshRef.current.material as THREE.Material).dispose();
      }
      rendererRef.current?.dispose();
    };
  }, []);

  // Return canvas container ref for Three.js to render into
  return { containerRef, rendererRef, scales };
}

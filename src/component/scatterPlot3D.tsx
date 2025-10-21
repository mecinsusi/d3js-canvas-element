"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

type ScatterPoint = {
  x: number;
  y: number;
  z?: number; // kalau mau 3D
  color?: string;
};

type OverlayLine = [
  {
    label: string;
    color: string;
    style: "solid" | "dashed";
    points: [number, number, number][];
  },
];

interface ScatterPlotProps {
  data: ScatterPoint[];
  overlayLines?: OverlayLine[];
  width?: number;
  height?: number;
}

export default function ScatterPlot3D({
  data,
  overlayLines = [],
  width = 800,
  height = 600,
}: ScatterPlotProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mountRef.current) return;

    // --- Scene setup --- //
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    camera.position.set(0, 0, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    mountRef.current.appendChild(renderer.domElement);

    // --- Controls --- //
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.zoomSpeed = 1.2;

    // --- Grid / Axes --- //
    const grid = new THREE.GridHelper(200, 20, 0x000000, 0x888888);
    grid.rotation.x = Math.PI / 2; // rotate so grid is in XY plane
    scene.add(grid);

    const axesHelper = new THREE.AxesHelper(100);
    scene.add(axesHelper);

    // --- Scatter points --- //
    const geometry = new THREE.BufferGeometry();
    const positions: number[] = [];
    const colors: number[] = [];

    data.forEach((d) => {
      positions.push(d.x, d.y, d.z ?? 0);
      const color = new THREE.Color(d.color || "#000000");
      colors.push(color.r, color.g, color.b);
    });

    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 2.5,
      vertexColors: true,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // --- Overlay lines --- //
    overlayLines.forEach((line) => {
      const lineGeometry = new THREE.BufferGeometry().setFromPoints(
        line.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      );

      const material =
        line.style === "dashed"
          ? new THREE.LineDashedMaterial({
              color: line.color,
              dashSize: 3,
              gapSize: 2,
            })
          : new THREE.LineBasicMaterial({ color: line.color });

      const threeLine = new THREE.Line(lineGeometry, material);
      if (line.style === "dashed") {
        threeLine.computeLineDistances();
      }
      scene.add(threeLine);
    });

    // --- Lights --- //
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(50, 50, 50);
    scene.add(directionalLight);

    // --- Animation loop --- //
    const animate = () => {
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // --- Cleanup --- //
    return () => {
      mountRef.current?.removeChild(renderer.domElement);
      renderer.dispose();
      geometry.dispose();
    };
  }, [data, overlayLines, width, height]);

  return <div ref={mountRef} />;
}

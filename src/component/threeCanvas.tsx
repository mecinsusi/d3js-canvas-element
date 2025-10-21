// components/ThreeCanvas.tsx

import React, { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ScaleLinear } from 'd3';
import { DataPoint, zColorScale } from '@/utils/data';

interface ThreeCanvasProps {
  data: DataPoint[];
  xScale: ScaleLinear<number, number>;
  yScale: ScaleLinear<number, number>;
  onUpdateScales: (newXScale: ScaleLinear<number, number>, newYScale: ScaleLinear<number, number>) => void;
}

export const ThreeCanvas: React.FC<ThreeCanvasProps> = ({ data, xScale, yScale, onUpdateScales }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    const width = 800;
    const height = 600;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(width / -2, width / 2, height / 2, height / -2, 1, 1000);
    camera.position.z = 100;
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableRotate = false; // Disable rotation for a 2D effect
    controlsRef.current = controls;

    // Create BufferGeometry for all points
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(data.length * 3);
    const colors = new Float32Array(data.length * 3);

    data.forEach((d, i) => {
      // Map D3 coordinates to Three.js coordinates
      const scaledX = xScale(d.x) - width / 2;
      const scaledY = yScale(d.y) - height / 2;
      positions[i * 3 + 0] = scaledX;
      positions[i * 3 + 1] = scaledY;
      positions[i * 3 + 2] = 0;

      const color = new THREE.Color(zColorScale(d.z));
      colors[i * 3 + 0] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    });

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size: 5, vertexColors: true });
    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // Animation loop and synchronization
    const render = () => {
      renderer.render(scene, camera);
      requestAnimationFrame(render);
    };
    render();

    // Sync D3 scales with Three.js camera position
    controls.addEventListener('change', () => {
      const newXDomain = [camera.position.x - camera.right, camera.position.x + camera.right];
      const newYDomain = [camera.position.y - camera.top, camera.position.y + camera.top];
      onUpdateScales(xScale.domain(newXDomain), yScale.domain(newYDomain));
    });

    return () => {
      controls.dispose();
    };
  }, [data, onUpdateScales]);

  return <canvas ref={canvasRef} className="absolute inset-0" />;
};

export default ThreeCanvas;

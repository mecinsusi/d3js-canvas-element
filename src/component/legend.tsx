import * as THREE from "three";
// Fungsi untuk membuat tekstur legenda dari kanvas 2D
export const createLegendTexture = (
  colorMap: Record<string, string>,
  title: string,
  width: number,
  height: number,
): THREE.Texture => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;

  ctx.fillStyle = "rgba(255, 255, 255, 0.9)"; // Background putih semi-transparan
  ctx.fillRect(0, 0, width, height);

  ctx.font = "bold 16px Arial";
  ctx.fillStyle = "black";
  ctx.fillText(title, 10, 20);

  let yOffset = 40;
  const itemHeight = 25;
  const radius = 5;

  Object.entries(colorMap).forEach(([fluid, color]) => {
    // Draw color circle
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(15, yOffset - radius / 2, radius, 0, Math.PI * 2);
    ctx.fill();

    // Draw text
    ctx.font = "14px Arial";
    ctx.fillStyle = "black";
    ctx.fillText(fluid.charAt(0).toUpperCase() + fluid.slice(1), 30, yOffset);
    yOffset += itemHeight;
  });

  return new THREE.CanvasTexture(canvas);
};

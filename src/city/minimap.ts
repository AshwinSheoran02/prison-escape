// The corner map. It only holds what he has heard, and it slowly fades.
import { H, W, at, height } from "./map.ts";
import type { Sim } from "./sim.ts";

const S = 4, TAU = Math.PI * 2;
export function makeMap(el: HTMLCanvasElement) {
  const g = el.getContext("2d")!, plan = document.createElement("canvas"); plan.width = W * S; plan.height = H * S;
  const q = plan.getContext("2d")!, img = q.createImageData(W * S, H * S), ink = new Uint8Array(W * S * H * S); let wait = 0;
  // Roofs are paler the higher they are, and every edge is a line
  const tall = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : Math.min(16, height[at(x, y)]));
  for (let j = 0; j < H * S; j++) for (let i = 0; i < W * S; i++) {
    const x = Math.floor(i / S), y = Math.floor(j / S), z = tall(x, y), u = i % S, v = j % S, edge = (u === 0 && tall(x - 1, y) < z - 1) || (u === S - 1 && tall(x + 1, y) < z - 1) || (v === 0 && tall(x, y - 1) < z - 1) || (v === S - 1 && tall(x, y + 1) < z - 1);
    ink[j * W * S + i] = edge ? 245 : z > 2 ? 58 + z * 5 : 22;
  }
  return (sim: Sim, known: Float32Array, dt: number, goal: { x: number; y: number } | null, heard: (i: number) => number, yaw: number) => {
    if ((wait -= dt) <= 0) { wait = 0.12; const d = img.data; for (let j = 0; j < H * S; j++) for (let i = 0; i < W * S; i++) { const k = (j * W * S + i) * 4, m = known[Math.floor(j / S) * W + Math.floor(i / S)], c = ink[k / 4]; d[k] = c; d[k + 1] = c * 0.97; d[k + 2] = c * 0.9; d[k + 3] = Math.min(1, m * 1.7) * 255; } q.putImageData(img, 0, 0); }
    const n = el.width, big = el.classList.contains("big"), zoom = big ? Math.min(n / W, el.height / H) : n / 54, p = sim.p, cx = n / 2, cy = el.height / 2, fx = big ? W / 2 : p.x, fy = big ? H / 2 : p.y;
    const X = (x: number) => cx + (x - fx) * zoom, Y = (y: number) => cy + (y - fy) * zoom;
    g.clearRect(0, 0, n, el.height); g.save(); if (!big) { g.beginPath(); g.arc(cx, cy, n / 2 - 4, 0, TAU); g.clip(); } g.fillStyle = "#08080d"; g.fillRect(0, 0, n, el.height);
    // It turns with him, so up is always the way he looks
    const spin = big ? 0 : -yaw - Math.PI / 2; g.translate(cx, cy); g.rotate(spin); g.translate(-cx, -cy); g.imageSmoothingEnabled = true; g.drawImage(plan, X(0), Y(0), W * zoom, H * zoom);
    sim.men.forEach((m, i) => { const a = m.mode === "down" ? 0 : heard(i); if (a <= 0) return; g.globalAlpha = a; g.fillStyle = "#e0281a"; g.beginPath(); g.arc(X(m.x), Y(m.y), n * 0.021, 0, TAU); g.fill(); }); g.globalAlpha = 1;
    if (goal) { let x = X(goal.x), y = Y(goal.y); const a = Math.atan2(y - cy, x - cx), far = Math.hypot(x - cx, y - cy), lim = n / 2 - n * 0.075, out = !big && far > lim; if (out) { x = cx + Math.cos(a) * lim; y = cy + Math.sin(a) * lim; } g.save(); g.translate(x, y); g.rotate(out ? a : Math.PI / 4 - Math.PI / 4); g.fillStyle = "#ff9a2a"; g.strokeStyle = "#08080d"; g.lineWidth = n * 0.012; const r = n * 0.045; g.beginPath(); if (out) { g.moveTo(r, 0); g.lineTo(-r * 0.8, r * 0.8); g.lineTo(-r * 0.8, -r * 0.8); } else { g.moveTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.lineTo(0, -r); } g.closePath(); g.fill(); g.stroke(); g.restore(); }
    g.translate(X(p.x), Y(p.y)); g.rotate(p.dir); g.fillStyle = "#f2ebda"; g.strokeStyle = "#e0281a"; g.lineWidth = n * 0.014; const r = n * 0.05; g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.75, r * 0.7); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.75, -r * 0.7); g.closePath(); g.fill(); g.stroke(); g.restore();
    if (!big) { g.strokeStyle = "#f2ebda"; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, n / 2 - 4, 0, TAU); g.stroke(); }
  };
}

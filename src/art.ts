// Colours and the painted floor, shared by the 2D and the cartoon 3D view.
import { EXIT_AREA, EXIT_NAME, EXITS, H, T, W, at, heat, tiles, zone } from "./map.ts";
import type { Sim } from "./sim.ts";

export const C = {
  sea: "#123a5c", seaLight: "#1b5078", rock: "#2b3350", rockLight: "#39436a",
  wall: "#5d6a9c", wallTop: "#a9b6e8", ink: "#10142a",
  prisoner: "#ff7a1a", skin: "#f0b48a", robot: "#eef2ff", robotDark: "#39436a",
  danger: "#ff3b4e", warn: "#ffc53d", good: "#4be08a", ghost: "#7fe3ff",
};
// Floor colour by sector: outside, cells, control, pad, factory, yard, tunnels, power.
export const FLOOR = ["#2b3350", "#47558c", "#2f6f86", "#56607f", "#7a5a52", "#5f7a56", "#3d3a5e", "#6d5a34"];
const NAMES: [string, number, number, number][] = [
  ["CELL HALL", 65.5, 52.6, 2.1], ["CONTROL", 60, 18, 2], ["LANDING PAD", 104, 17.6, 2.2],
  ["FACTORY", 114, 43.4, 2], ["YARD", 66, 75.8, 3.2], ["POWER", 17, 74.5, 2.4],
];

export const isFloor = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && tiles[at(x, y)] !== T.SOLID;
export function isWall(x: number, y: number) {
  if (isFloor(x, y)) return false;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (isFloor(x + i, y + j)) return true;
  return false;
}
/** Walls joined into long boxes, so the whole prison is a few hundred pieces. */
export function wallRuns() {
  const used = new Uint8Array(W * H), out: { x: number; y: number; w: number; h: number }[] = [];
  const free = (x: number, y: number) => x < W && y < H && !used[at(x, y)] && isWall(x, y);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!free(x, y)) continue;
    let w = 1, h = 1;
    while (free(x + w, y)) w++;
    if (w === 1) while (free(x, y + h)) h++;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used[at(x + i, y + j)] = 1;
    out.push({ x, y, w, h });
  }
  return out;
}

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return s - Math.floor(s); };

export function paintFloor(g: CanvasRenderingContext2D, k: number) {
  g.save();
  g.scale(k, k);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y)) continue;
    const s = zone[at(x, y)];
    g.fillStyle = FLOOR[s];
    g.fillRect(x, y, 1.02, 1.02);
    g.fillStyle = (x + y) % 2 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)";
    g.fillRect(x, y, 1, 1);
    if (hash(x, y) > 0.86) {
      g.fillStyle = s === 5 ? "rgba(190,230,140,.22)" : "rgba(0,0,0,.1)";
      g.beginPath(); g.ellipse(x + hash(y, x), y + 0.5, 0.35, 0.16, hash(x, 3) * 3, 0, 7); g.fill();
    }
    if (heat[at(x, y)]) {
      g.fillStyle = "#4a2030"; g.fillRect(x + 0.04, y + 0.04, 0.92, 0.92);
      g.strokeStyle = "#ff6a3d"; g.lineWidth = 0.07;
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + 0.15, y + 0.25 + i * 0.25); g.lineTo(x + 0.85, y + 0.25 + i * 0.25); g.stroke(); }
    }
  }
  // Sector names, stencilled on the ground
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "rgba(255,255,255,.16)";
  for (const [n, x, y, s] of NAMES) { g.font = `400 ${s}px "Lilita One", Impact, sans-serif`; g.fillText(n, x, y); }
  // Ways out
  for (const e of EXITS) {
    const a = EXIT_AREA[e];
    g.save();
    g.beginPath(); g.rect(a.x, a.y, a.w, a.h); g.clip();
    g.fillStyle = "#1f7a50"; g.fillRect(a.x, a.y, a.w, a.h);
    g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 0.28;
    for (let i = -a.h; i < a.w + a.h; i += 0.9) { g.beginPath(); g.moveTo(a.x + i, a.y + a.h); g.lineTo(a.x + i + a.h, a.y); g.stroke(); }
    g.restore();
    g.strokeStyle = C.good; g.lineWidth = 0.14; g.strokeRect(a.x + 0.07, a.y + 0.07, a.w - 0.14, a.h - 0.14);
  }
  const p = EXIT_AREA.drone;
  g.strokeStyle = "#fff"; g.lineWidth = 0.2; g.beginPath(); g.arc(p.x + p.w / 2, p.y + p.h / 2, 1.9, 0, 7); g.stroke();
  g.fillStyle = "#fff"; g.font = '400 2px "Lilita One", Impact, sans-serif'; g.fillText("D", p.x + p.w / 2, p.y + p.h / 2 + 0.1);
  g.restore();
}

/** The outline of what a camera or guard can see, stopped by walls. */
export function fan(sim: Sim, x: number, y: number, dir: number, fov: number, range: number, rays = 14) {
  const pts: number[] = [];
  for (let i = 0; i <= rays; i++) {
    const a = dir - fov / 2 + (fov * i) / rays, d = sim.ray(x, y, a, range);
    pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  return pts;
}

export type Pose = { x: number; y: number; dir: number };
/** One drawn moment, already smoothed between two steps of the rules. */
export type Frame = {
  sim: Sim; now: number; player: Pose; guards: Pose[]; drones: Pose[]; ghost: Pose | null;
  overview: boolean; menu: boolean; noises: { x: number; y: number; r: number; age: number }[];
};
export interface View {
  el: HTMLCanvasElement;
  resize(w: number, h: number, dpr: number): void;
  draw(f: Frame, dt: number): void;
  pick(px: number, py: number): { x: number; y: number };
}
export const exitLabel = (e: (typeof EXITS)[number]) => EXIT_NAME[e];

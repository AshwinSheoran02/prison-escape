// The painted ground of the 3D view: flat cartoon colours, one per room, so you
// always know where you are.
import * as THREE from "three";
import { EXIT_AREA, EXITS, H, LABELS, LEVEL, S, W, at, cells, doors, heat, props, zone } from "./map.ts";
import { surfaceMaterial, type SurfaceName } from "./effects.ts";
import { isFloor } from "./art.ts";
import { LOOK, tone } from "./look.ts";

/** Two shades per area, in the order of SECTORS. */
const BASE: [string, string][] = [
  ["#8b93b5", "#8b93b5"], ["#93a6e6", "#8a9ddd"], ["#3f73b8", "#3a6bad"], ["#8c96ad", "#858fa6"], ["#e09a5e", "#d79055"],
  ["#7fc45c", "#78bb55"], ["#5ba596", "#54998b"], ["#fbe3ab", "#f2a27c"], ["#c99a66", "#c0905c"], ["#a7adc4", "#a0a6bd"],
];
/** Accent of each area: its light strips and signs. */
export const ACCENT = ["#7fe3ff", "#5c7cff", "#38dcff", "#ffd23d", "#ff8a3c", "#4bd06a", "#3fe0b0", "#ff6f6f", "#ffb03c", "#c08bff"];
export const LEVEL_COLOR = ["", "#4be08a", "#ffd23d", "#ff9a3c", "#ff4b5e"];
const SURFACE: SurfaceName[] = ["floorConcrete", "floorConcrete", "floorPlate", "floorConcrete", "floorPlate", "floorGrass", "floorConcrete", "floorTile", "floorConcrete", "floorConcrete"];
const PEN = { x: 23, y: 36, w: 6, h: 4 }, COURT = { x: 34, y: 36, w: 10, h: 6 }, GYM = { x: 23, y: 42, w: 8, h: 4 };
const within = (r: typeof PEN, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;

/** The trial looks redraw the ground in their own material. */
function restyle(g: CanvasRenderingContext2D, K: number) {
  const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
  g.setTransform(K, 0, 0, K, 0, 0);
  const BOARD = ["#c2a27c", "#cbb08d", "#b99a78", "#b8a080", "#c4a27a", "#b3aa7c", "#a59a80", "#d6c09c", "#b99a78", "#b8a080"];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isFloor(x, y)) {
    const s = zone[at(x, y)];
    g.fillStyle = LOOK === "blue" ? "#17408f" : LOOK === "ink" ? "#b9b4a8" : s === S.YARD && within(PEN, x, y) ? "#d9b04e" : s === S.YARD && within(COURT, x, y) ? "#c8674a" : BOARD[s];
    g.fillRect(x, y, 1.03, 1.03);
  }
  if (LOOK === "blue") { g.strokeStyle = "rgba(160,200,255,.28)"; g.lineWidth = 0.03; for (let i = 0; i <= W; i++) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); } for (let i = 0; i <= H; i++) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); } }
  if (LOOK === "card") {
    // The faint ribs of corrugated board, its fibres, and tape over the joins
    g.fillStyle = "rgba(90,50,15,.075)"; for (let y = 0; y < H; y += 0.25) g.fillRect(0, y, W, 0.11);
    for (let i = 0; i < 9000; i++) { g.fillStyle = i % 2 ? "rgba(70,35,10,.25)" : "rgba(255,235,200,.3)"; g.fillRect(hash(i, 1) * W, hash(i, 2) * H, 0.05 + hash(i, 3) * 0.12, 0.022); }
    g.fillStyle = "rgba(242,226,180,.62)"; for (const [x, y, w, h] of [[24, 24.2, 18, 0.9], [32.6, 34, 0.9, 11.5], [2, 24, 19, 0.9], [55, 20, 0.9, 11]]) g.fillRect(x, y, w, h);
  }
  const ink = LOOK === "blue" ? "rgba(225,238,255,.95)" : LOOK === "ink" ? "#0c0c10" : "rgba(58,34,18,.88)";
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = ink; g.strokeStyle = ink;
  const text = (t: string, x: number, y: number, s: number, r = 0) => { g.save(); g.translate(x, y); g.rotate(r); g.font = LOOK === "card" ? `400 ${s * 1.25}px "Permanent Marker", "Lilita One", cursive` : LOOK === "blue" ? `600 ${s * 0.8}px "Courier New", monospace` : `400 ${s * 1.3}px "Lilita One", Impact`; g.fillText(t, 0, 0); g.restore(); };
  text("CONTROL", 33, 22.6, 0.62, -0.02); text("YARD", 33, 27.3, 0.7, 0.03); text("CANTEEN", 25.4, 26.4, 0.55); text("WORKSHOP", 40.6, 26.4, 0.55, -0.02);
  text("YARD", 34.5, 43.2, 1.4, -0.03); text("CONTROL", 34, 12.6, 1); text("CANTEEN", 11.5, 25.5, 1.3); text("WORKSHOP", 55, 30.3, 1.1); text("DOCK", 58, 42.6, 1.1); text("PAD", 51.8, 11.8, 0.9); text("SEWER", 11.8, 41.9, 1.1);
  for (const c of cells) text(String(c.n), c.x + 0.5, c.y === 18 ? 21.5 : 28.5, 0.6, hash(c.n, 1) * 0.3 - 0.15);
  g.lineWidth = LOOK === "blue" ? 0.07 : 0.11; g.setLineDash(LOOK === "blue" ? [0.4, 0.25] : [0.7, 0.4]); g.beginPath(); g.moveTo(24, 25); g.lineTo(42, 25); g.moveTo(33, 21); g.lineTo(33, 29); g.stroke(); g.setLineDash([]);
  g.strokeRect(34.4, 36.4, 9.2, 5.2); g.beginPath(); g.arc(39, 39, 1, 0, 7); g.stroke();
  for (const e of EXITS) { const a = EXIT_AREA[e]; g.fillStyle = tone("#4be08a"); g.fillRect(a.x, a.y, a.w, a.h); }
}

function paint(g: CanvasRenderingContext2D, K: number) {
  if (LOOK) return restyle(g, K);
  g.scale(K, K);
  const font = (s: number) => { g.font = `400 ${s}px "Lilita One", Impact, sans-serif`; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y)) continue;
    const s = zone[at(x, y)];
    let c = BASE[s][(s === S.CANTEEN ? x + y : s === S.DOCK ? y : (x >> 1) + (y >> 1)) % 2];
    if (s === S.YARD) c = within(PEN, x, y) ? "#edc873" : within(COURT, x, y) ? "#e2744f" : within(GYM, x, y) ? "#5f86c9" : c;
    if (heat[at(x, y)]) c = "#5a2430";
    g.fillStyle = c; g.fillRect(x, y, 1.03, 1.03);
    if (s === S.DOCK) { g.fillStyle = "rgba(90,50,20,.28)"; g.fillRect(x, y + 0.94, 1.03, 0.07); if ((x + y * 3) % 5 === 0) g.fillRect(x, y, 0.06, 1); }
  }
  const stripes = (x: number, y: number, w: number, h: number, a: string, b: string) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = b; g.fillRect(x, y, w, h); g.fillStyle = a;
    for (let i = -h; i < w + h; i += 0.8) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 0.4, y + h); g.lineTo(x + i + 0.4 + h, y); g.lineTo(x + i + h, y); g.fill(); }
    g.restore();
  };
  // Soft dark patch under every object
  g.fillStyle = "rgba(30,30,70,.16)"; for (const p of props) { g.beginPath(); g.roundRect(p.x - 0.14, p.y - 0.1, p.w + 0.28, p.h + 0.3, 0.2); g.fill(); }
  // Doorways are striped in the security colour of the stricter side
  for (const d of doors) {
    const wide = d.w > d.h, q = Math.max(LEVEL[d.sector], 1);
    stripes(wide ? d.x : d.x - 0.6, wide ? d.y - 0.6 : d.y, wide ? d.w : 2.2, wide ? 2.2 : d.h, LEVEL_COLOR[q], "#2c325c");
  }
  g.textAlign = "center"; g.textBaseline = "middle"; g.lineCap = "round";
  // Cell block: a painted lane to every way out
  g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 0.16; g.setLineDash([0.7, 0.5]); g.beginPath(); g.moveTo(24, 25); g.lineTo(26.4, 25); g.moveTo(29.6, 25); g.lineTo(36.4, 25); g.moveTo(39.6, 25); g.lineTo(42, 25); g.moveTo(33, 21); g.lineTo(33, 29); g.stroke(); g.setLineDash([]);
  g.fillStyle = "rgba(255,255,255,.85)"; font(0.62); for (const c of cells) g.fillText(String(c.n), c.x + 0.5, c.y === 18 ? 21.5 : 28.5);
  // Court and pen
  g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 0.12; g.strokeRect(34.4, 36.4, 9.2, 5.2); g.beginPath(); g.arc(43, 37.6, 3.1, Math.PI * 0.5, Math.PI * 1.12); g.stroke(); g.strokeRect(41, 36.6, 2.6, 2.2);
  g.strokeStyle = "rgba(160,110,40,.55)"; g.lineWidth = 0.06; for (let i = 0; i < 60; i++) { const x = 23.2 + ((i * 0.37) % 5.4), y = 36.2 + ((i * 0.61) % 3.5), a = i * 1.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.35, y + Math.sin(a) * 0.35); g.stroke(); }
  // Room names, big enough to read while running past
  const spots: Record<string, [number, number, number]> = { CELLS: [33, 23, 0.01], CONTROL: [34, 12.6, 1], PAD: [51.8, 11.8, 0.9], WORKSHOP: [55, 30.4, 1.2], YARD: [34.5, 43.2, 1.4], SEWER: [11.8, 41.9, 1.2], CANTEEN: [11.5, 25.5, 1.4], DOCK: [58, 42.6, 1.2], GATE: [34, 49.2, 0.9] };
  g.fillStyle = "rgba(255,255,255,.5)"; for (const [n] of LABELS) { const [x, y, s] = spots[n]; if (s > 0.1) { font(s); g.fillText(n, x, y); } }
  const sign = (t: string, x: number, y: number, level: number, s = 0.62) => { font(s); const w = g.measureText(t).width + 0.5; g.fillStyle = "#2c325c"; g.beginPath(); g.roundRect(x - w / 2, y - s * 0.72, w, s * 1.44, 0.18); g.fill(); g.fillStyle = LEVEL_COLOR[level]; g.fillText(t, x, y + 0.03); };
  sign("▲ CONTROL", 33, 22.5, 3); sign("▼ YARD", 33, 27.4, 2); sign("◀ CANTEEN", 24.9, 26.5, 2, 0.55); sign("WORKSHOP ▶", 41.1, 26.5, 2, 0.55);
  sign("▼ SEWER", 11, 31.2, 3); sign("▲ PAD", 56, 18, 4); sign("▼ DOCK", 56, 31.3, 4, 0.55); sign("PAD ▶", 42.4, 10.5, 4, 0.55); sign("▼ GATE", 34, 45.3, 4); sign("DOCK ▶", 42.3, 42.4, 4, 0.55); sign("◀ SEWER", 24.7, 41.4, 3, 0.55); sign("◀ DRAIN", 8.6, 41, 3, 0.55);
  for (const e of EXITS) { const a = EXIT_AREA[e]; stripes(a.x, a.y, a.w, a.h, "#4be08a", "#34b56c"); g.strokeStyle = "#ffffff"; g.lineWidth = 0.14; g.strokeRect(a.x + 0.1, a.y + 0.1, a.w - 0.2, a.h - 0.2); }
  const p = EXIT_AREA.drone, px = p.x + p.w / 2, py = p.y + p.h / 2;
  g.fillStyle = "#4a5377"; g.beginPath(); g.arc(px, py, 2.1, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 0.2; g.beginPath(); g.arc(px, py, 1.8, 0, 7); g.stroke(); g.fillStyle = "#fff"; font(2); g.fillText("H", px, py + 0.1);
}

export function makeFloor(maxTexture: number) {
  const K = Math.min(48, Math.floor(maxTexture / W)), cv = document.createElement("canvas"), lit = document.createElement("canvas");
  cv.width = W * K; cv.height = H * K; paint(cv.getContext("2d")!, K);
  // Only the heat floor glows
  const L = 12; lit.width = W * L; lit.height = H * L; const g = lit.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, lit.width, lit.height); g.scale(L, L); g.strokeStyle = "#ff5a1c"; g.lineWidth = 0.17;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (heat[at(x, y)]) for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(x, y + 0.28 + i * 0.45); g.lineTo(x + 1, y + 0.28 + i * 0.45); g.stroke(); }
  const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const map = tex(cv), emissiveMap = tex(lit), out = new THREE.Group(), strips = new Map<SurfaceName, number[]>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; ) {
    if (!isFloor(x, y)) { x++; continue; }
    const of = (i: number): SurfaceName => zone[at(i, y)] === S.YARD && (within(COURT, i, y) || within(GYM, i, y)) ? "floorConcrete" : SURFACE[zone[at(i, y)]];
    const k = of(x); let e = x + 1; while (e < W && isFloor(e, y) && of(e) === k) e++;
    if (!strips.has(k)) strips.set(k, []); strips.get(k)!.push(x, y, e); x = e;
  }
  for (const [k, r] of strips) {
    const pos: number[] = [], uv: number[] = [];
    for (let i = 0; i < r.length; i += 3) for (const [x, y] of [[r[i], r[i + 1]], [r[i], r[i + 1] + 1], [r[i + 2], r[i + 1]], [r[i + 2], r[i + 1]], [r[i], r[i + 1] + 1], [r[i + 2], r[i + 1] + 1]]) { pos.push(x, 0, y); uv.push(x / W, 1 - y / H); }
    const geo = new THREE.BufferGeometry(), n = pos.length / 3;
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const m = new THREE.Mesh(geo, surfaceMaterial(k, { map, emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 2.4 })); m.receiveShadow = true; out.add(m);
  }
  return { group: out, repaint() { const c = cv.getContext("2d")!; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; paint(c, K); map.needsUpdate = true; } };
}

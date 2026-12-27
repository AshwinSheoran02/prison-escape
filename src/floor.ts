// The painted ground of the 3D view: wear, markings, signs and pools of light.
import * as THREE from "three";
import { EXIT_AREA, EXITS, H, LABELS, S, T, W, at, cells, doors, heat, props, tiles, zone } from "./map.ts";
import { surfaceMaterial, type SurfaceName } from "./effects.ts";
import { isFloor } from "./art.ts";

/** Light colour of each area. */
export const NEON = ["#7fe3ff", "#6fb6ff", "#28e6ff", "#ffd36a", "#ff8a3c", "#ffe2a8", "#ff6a3d", "#5cffb0", "#ffb45c", "#7dfff0", "#a98bff"];
const BASE = ["#333945", "#646b7b", "#36424f", "#50555e", "#5e564d", "#5c6158", "#45434a", "#585349", "#8a8778", "#94a3aa", "#434a5a"];
const SURFACE: SurfaceName[] = ["floorConcrete", "floorConcrete", "floorPlate", "floorConcrete", "floorPlate", "floorConcrete", "floorConcrete", "floorPlate", "floorTile", "floorTile", "floorPlate"];
const GARDEN = { x: 67, y: 77, w: 20, h: 8 }, PEN = { x: 88, y: 73, w: 9, h: 6 }, GYM = { x: 45, y: 65, w: 15, h: 5 }, COURT = { x: 68, y: 66, w: 17, h: 10 };
const LAWN = { x: 32, y: 74, w: 5, h: 7 };
const within = (r: typeof PEN, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5; return s - Math.floor(s); };

/** Wall lamps: one every few metres along the walls that face the camera. */
export const LAMPS: { x: number; y: number; s: number }[] = [];
for (let y = 0; y < H - 1; y++) for (let x = 0, run = 0; x < W; x++) {
  const face = tiles[at(x, y)] === T.SOLID && tiles[at(x, y + 1)] === T.FLOOR;
  run = face ? run + 1 : 0;
  if (run % 6 === 3) LAMPS.push({ x: x + 0.5, y: y + 1, s: zone[at(x, y + 1)] });
}

function paint(g: CanvasRenderingContext2D, K: number) {
  g.scale(K, K);
  const font = (s: number) => { g.font = `700 ${s}px "Chakra Petch", "Arial Narrow", Impact, sans-serif`; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isFloor(x, y)) continue;
    const s = zone[at(x, y)], r = hash(x, y);
    let c = BASE[s];
    if (s === S.YARD) c = within(GARDEN, x, y) || within(LAWN, x, y) ? "#44592f" : within(PEN, x, y) ? "#8a7347" : within(GYM, x, y) ? "#2f4258" : within(COURT, x, y) ? "#7c4a34" : BASE[s];
    if (s === S.CANTEEN && (x + y) % 2) c = "#5f7068";
    if (s === S.MEDBAY && (x + y) % 2) c = "#a9b7bc";
    g.fillStyle = c; g.fillRect(x, y, 1.03, 1.03);
    g.fillStyle = r > 0.5 ? `rgba(255,255,255,${(r - 0.5) * 0.09})` : `rgba(0,0,0,${(0.5 - r) * 0.16})`; g.fillRect(x, y, 1, 1);
    // Dirt gathers along the walls
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (!isFloor(x + dx, y + dy)) {
      const q = g.createLinearGradient(x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, x + 0.5 - dx * 0.4, y + 0.5 - dy * 0.4);
      q.addColorStop(0, "rgba(8,8,14,.55)"); q.addColorStop(1, "rgba(8,8,14,0)"); g.fillStyle = q; g.fillRect(x, y, 1, 1);
    }
    if (r > 0.9) { // stains and scuffs
      g.fillStyle = "rgba(10,10,14,.1)"; g.beginPath(); g.ellipse(x + 0.5, y + 0.5, 0.15 + hash(y, x) * 0.5, 0.1 + hash(y, x + 9) * 0.25, r * 40, 0, 7); g.fill();
    } else if (r < 0.05) {
      g.strokeStyle = "rgba(10,10,14,.35)"; g.lineWidth = 0.03; g.beginPath(); g.moveTo(x, y + 0.3); g.lineTo(x + 0.4, y + 0.5); g.lineTo(x + 0.6, y + 0.45); g.lineTo(x + 1.1, y + 0.9); g.stroke();
    } else if (r > 0.86 && s !== S.YARD) { // floor grate
      g.fillStyle = "#15171d"; g.fillRect(x + 0.1, y + 0.2, 0.8, 0.6); g.fillStyle = "#6f7787"; for (let i = 0; i < 6; i++) g.fillRect(x + 0.14 + i * 0.13, y + 0.23, 0.05, 0.54);
    }
    if (heat[at(x, y)]) { g.fillStyle = "#21130f"; g.fillRect(x + 0.03, y + 0.03, 0.94, 0.94); }
  }
  const stripes = (x: number, y: number, w: number, h: number, a = "#e2b32c", b = "#1c1d22") => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = b; g.fillRect(x, y, w, h); g.fillStyle = a;
    for (let i = -h; i < w + h; i += 0.5) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 0.25, y + h); g.lineTo(x + i + 0.25 + h, y); g.lineTo(x + i + h, y); g.fill(); }
    g.restore();
  };
  const line = (c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  // Hazard borders round the machines
  for (const p of props) if (["belt", "press", "reactor", "pool", "holo", "turbine", "boiler", "radar", "tank", "charger"].includes(p.kind)) {
    const o = 0.24; stripes(p.x - o, p.y - o, p.w + 2 * o, p.h + 2 * o); g.fillStyle = "#25272d"; g.fillRect(p.x, p.y, p.w, p.h);
  } else { g.fillStyle = "rgba(6,6,12,.35)"; g.fillRect(p.x - 0.08, p.y - 0.08, p.w + 0.16, p.h + 0.2); }
  for (const d of doors) stripes(d.w > d.h ? d.x : d.x - 0.7, d.w > d.h ? d.y - 0.7 : d.y, d.w > d.h ? d.w : 2.4, d.w > d.h ? 2.4 : d.h, d.kind === "staff" ? "#2aa9c9" : d.kind === "tide" ? "#37b36c" : "#e2b32c");
  // Cell hall: the ring walk and the numbers by the doors
  g.setLineDash([1.2, 0.5]); g.globalAlpha = 0.55;
  line("#e8d9a0", 0.12, 36, 33, 94, 33); line("#e8d9a0", 0.12, 36, 56, 94, 56); line("#e8d9a0", 0.12, 61, 34, 61, 55); line("#e8d9a0", 0.12, 70, 34, 70, 55);
  g.setLineDash([]); g.globalAlpha = 0.8;
  g.strokeStyle = "#c9d6f2"; g.lineWidth = 0.14; g.beginPath(); g.arc(65.5, 44.5, 3.1, 0, 7); g.stroke();
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#dfe6f7"; font(0.42);
  for (const c of cells) g.fillText(String(c.n).padStart(3, "0"), c.x + 0.5, c.y + (c.y === 28 || c.y === 60 ? 0.5 : 0.5));
  // Yard: court, running track, gym mats
  g.globalAlpha = 0.8; g.strokeStyle = "#e9ddc8"; g.lineWidth = 0.1;
  g.strokeRect(68.5, 66.5, 16, 9); line("#e9ddc8", 0.1, 76.5, 66.5, 76.5, 75.5); g.beginPath(); g.arc(76.5, 71, 1.6, 0, 7); g.stroke();
  for (const s of [0, 1]) { g.beginPath(); g.arc(s ? 84.5 : 68.5, 71.3, 3.4, s ? Math.PI / 2 : -Math.PI / 2, s ? Math.PI * 1.5 : Math.PI / 2); g.stroke(); g.strokeRect(s ? 81.5 : 68.5, 70, 3, 2.6); }
  g.globalAlpha = 0.4; for (let i = 0; i < 3; i++) { g.beginPath(); g.roundRect(43.5 + i * 0.7, 71.5 + i * 0.7, 20.5 - i * 1.4, 11 - i * 1.4, 3); g.stroke(); }
  g.globalAlpha = 0.35; for (let i = 0; i < 90; i++) line(i % 2 ? "#d8b968" : "#5d4a28", 0.05, 88 + hash(i, 1) * 9, 73 + hash(i, 2) * 5.6, 88 + hash(i, 1) * 9 + hash(i, 3) - 0.5, 73 + hash(i, 2) * 5.6 + hash(i, 4) - 0.5);
  // Taxi lines on the landing pad, lanes in the factory
  g.globalAlpha = 0.65; line("#e2b32c", 0.14, 82, 15, 97, 15, 101, 13.5); line("#e2b32c", 0.14, 108, 13.5, 113, 13.5, 113, 29); line("#e9ddc8", 0.1, 102, 37, 125, 37); line("#e2b32c", 0.1, 104, 28.5, 104, 48); line("#e2b32c", 0.1, 104, 31.7, 122, 31.7);
  for (let i = 0; i < 3; i++) { g.strokeStyle = "#7fd0ff"; g.lineWidth = 0.09; g.beginPath(); g.arc(84.5 + i * 2, 16.5, 0.72, 0, 7); g.stroke(); }
  // Area names, large and worn
  g.globalAlpha = 0.34; g.fillStyle = "#ffffff";
  const spots: Record<string, [number, number, number]> = { "CELL HALL": [65.5, 53, 1.9], CONTROL: [60.5, 19.6, 1.5], "LANDING PAD": [104, 17.7, 1.7], FACTORY: [114, 38.6, 1.1], YARD: [54, 76.4, 2.4], TUNNELS: [14, 45, 1.1], POWER: [17, 79.7, 1.3], CANTEEN: [118, 57.4, 1.5], MEDBAY: [117, 79, 1.5], BARRACKS: [33.5, 21.6, 1.2] };
  for (const [n] of LABELS) { const [x, y, s] = spots[n]; font(s); g.fillText(n, x, y); }
  g.globalAlpha = 0.7;
  const sign = (t: string, x: number, y: number, s = 0.6) => { font(s); const w = g.measureText(t).width + 0.4; g.fillStyle = "#14161c"; g.fillRect(x - w / 2, y - s * 0.68, w, s * 1.3); g.fillStyle = "#f3c74a"; g.fillText(t, x, y + 0.04); };
  sign("▲ CONTROL", 65, 29.3); sign("▼ YARD", 65, 59.4); sign("FACTORY ▶", 94, 37); sign("◀ TUNNELS", 34.8, 44.9); sign("PAD ▶", 73.6, 13.4, 0.5); sign("GATE ▼", 42, 80.2); sign("◀ POWER", 34.6, 74); sign("CANTEEN ▶", 101, 71, 0.5); sign("▼ FACTORY", 110.3, 21.4, 0.5); sign("MEDBAY ▶", 100.5, 78.4, 0.5); sign("▼ SEA DRAIN", 9.4, 76.6, 0.45); sign("BOAT ▶", 121.8, 38.6, 0.6);
  // Ways out
  g.globalAlpha = 1;
  for (const e of EXITS) {
    const a = EXIT_AREA[e];
    stripes(a.x, a.y, a.w, a.h, "#2f9e63", "#17402e");
    g.strokeStyle = "#8dffc0"; g.lineWidth = 0.12; g.strokeRect(a.x + 0.06, a.y + 0.06, a.w - 0.12, a.h - 0.12);
  }
  const p = EXIT_AREA.drone, px = p.x + p.w / 2, py = p.y + p.h / 2;
  g.fillStyle = "#2b3036"; g.beginPath(); g.arc(px, py, 2.3, 0, 7); g.fill(); g.strokeStyle = "#f2f4f8"; g.lineWidth = 0.18; g.beginPath(); g.arc(px, py, 2, 0, 7); g.stroke();
  g.fillStyle = "#f2f4f8"; font(2); g.fillText("H", px, py + 0.12);
}
function light(g: CanvasRenderingContext2D) {
  const glow = (x: number, y: number, r: number, c: string, a = 1) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(0.4, c + "66"); q.addColorStop(1, c + "00");
    g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  g.globalCompositeOperation = "lighter";
  for (const l of LAMPS) glow(l.x, l.y + 0.5, l.s === S.YARD || l.s === S.PAD ? 4.6 : 3.4, NEON[l.s], 0.8);
  for (const p of props) {
    const x = p.x + p.w / 2, y = p.y + p.h / 2;
    if (p.kind === "reactor") glow(x, y, 9, "#5cffe0"); else if (p.kind === "pool") glow(x, y, 4.6, "#38c8ff", 0.8); else if (p.kind === "holo") glow(x, y, 4, "#28e6ff");
    else if (p.kind === "screens") glow(x, y + 1, 7, "#3fb6ff", 0.8); else if (p.kind === "charger") glow(x, y + 1, 1.9, "#a98bff"); else if (p.kind === "vending") glow(x, y, 2.2, "#ff5c9a", 0.8);
    else if (p.kind === "mast") glow(x, y, 6, "#ffe2a8", 0.9); else if (p.kind === "boiler") glow(x, y + 1, 2.4, "#ff7a2a"); else if (p.kind === "rack") glow(x, y + 0.6, 1.7, "#3fb6ff", 0.6); else if (p.kind === "scanner") glow(x, y, 2.4, "#7dfff0", 0.7);
    else if (p.kind === "planter") for (let i = 0; i < p.w; i++) glow(p.x + i + 0.5, y, 1.3, "#c77dff", 0.5);
  }
  for (const e of EXITS) { const a = EXIT_AREA[e]; glow(a.x + a.w / 2, a.y + a.h / 2, Math.max(a.w, a.h) * 1.1, "#4be08a"); }
}

export function makeFloor(maxTexture: number) {
  const K = Math.min(32, Math.floor(maxTexture / W)), cv = document.createElement("canvas"), lit = document.createElement("canvas");
  cv.width = W * K; cv.height = H * K; paint(cv.getContext("2d", { willReadFrequently: false })!, K);
  // What the lamps add: their light times the colour of the ground under them
  const L = 12; lit.width = W * L; lit.height = H * L;
  const g = lit.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, lit.width, lit.height); g.save(); g.scale(L, L); light(g); g.restore();
  g.globalCompositeOperation = "multiply"; g.globalAlpha = 1; g.drawImage(cv, 0, 0, lit.width, lit.height);
  g.globalCompositeOperation = "lighter"; g.scale(L, L); g.strokeStyle = "#ff5a1c"; g.lineWidth = 0.12;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (heat[at(x, y)]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x, y + 0.22 + i * 0.28); g.lineTo(x + 1, y + 0.22 + i * 0.28); g.stroke(); }
  const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const map = tex(cv), emissiveMap = tex(lit), out = new THREE.Group();
  // One mesh per kind of ground, made of long strips of tiles
  const strips = new Map<SurfaceName, number[]>();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; ) {
    if (!isFloor(x, y)) { x++; continue; }
    const of = (i: number): SurfaceName => { const s = zone[at(i, y)]; return s === S.YARD && (within(GARDEN, i, y) || within(PEN, i, y) || within(LAWN, i, y)) ? "floorGrass" : SURFACE[s]; };
    const k = of(x); let e = x + 1;
    while (e < W && isFloor(e, y) && of(e) === k) e++;
    if (!strips.has(k)) strips.set(k, []);
    strips.get(k)!.push(x, y, e); x = e;
  }
  for (const [k, r] of strips) {
    const pos: number[] = [], uv: number[] = [];
    for (let i = 0; i < r.length; i += 3) for (const [x, y] of [[r[i], r[i + 1]], [r[i], r[i + 1] + 1], [r[i + 2], r[i + 1]], [r[i + 2], r[i + 1]], [r[i], r[i + 1] + 1], [r[i + 2], r[i + 1] + 1]]) { pos.push(x, 0, y); uv.push(x / W, 1 - y / H); }
    const geo = new THREE.BufferGeometry(), n = pos.length / 3;
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const m = new THREE.Mesh(geo, surfaceMaterial(k, { map, emissiveMap, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 1.9 }));
    m.receiveShadow = true; out.add(m);
  }
  return { group: out, repaint() { const c = cv.getContext("2d")!; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; paint(c, K); map.needsUpdate = true; } };
}

// The buildings and everything standing in them.
import * as THREE from "three";
import { BEACON, CONSOLE, EXIT_AREA, H, START, T, W, at, cells, props, tiles, zone, type Prop } from "./map.ts";
import { coastDistance, poolMaterial } from "./effects.ts";
import { isFloor, isWall, wallRuns } from "./art.ts";
import { Chunks, ball, cyl, ring, type Kit } from "./kit.ts";
import { ACCENT } from "./floor.ts";
import { LOOK } from "./look.ts";

export const WALL = 1.15;
const HALF = Math.PI / 2;
const STEEL = "#a9b8e0", DARK = "#333b6b", MID = "#6676b5", PALE = "#e3eaff", AMBER = "#ffc233", RUST = "#d9743f", WHITE = "#ffffff";
const LED = ["#28e6ff", "#4be08a", "#ffc53d", "#28e6ff", "#ff4b5e"];
const CRATES = ["#d9964e", "#e0a35c", "#d18a45"], BOXES = ["#ea5a4a", "#3f93e0", "#ffb02e", "#4cbf78"];
const hash = (x: number, y: number) => { const s = Math.sin(x * 91.7 + y * 47.3) * 43758.5; return s - Math.floor(s); };
const pick = <A,>(a: A[], r: number) => a[Math.floor(r * a.length) % a.length];

function walls() {
  const c = new Chunks(22, 0.045);
  for (const r of wallRuns()) for (let i = 0; i < Math.max(r.w, r.h); i += 11) {
    const w = r.w > 1 ? Math.min(11, r.w - i) : 1, h = r.w > 1 ? 1 : Math.min(11, r.h - i), x = r.x + (r.w > 1 ? i : 0) + w / 2, z = r.y + (r.w > 1 ? 0 : i) + h / 2;
    if (LOOK === "card") { // Two sheets of paper with a wave of paper between them
      const k = c.at(x, z).box("paint", "#b3a084", 0, -0.5, 0, w, WALL + 0.5, h).box("paint", "#665648", 0, WALL, 0, w - 0.1, 0.02, h - 0.1), long = Math.max(w, h), up = h > w ? HALF : 0;
      k.place(x, 0, z, up); for (const s of [-1, 1]) k.box("paint", "#f7f0e2", 0, WALL, s * 0.46, long, 0.05, 0.08);
      for (let q = 0; q < long * 2; q++) k.box("paint", "#f7f0e2", -long / 2 + 0.25 + q * 0.5, WALL, 0, 1.0, 0.045, 0.07, q % 2 ? 1.08 : -1.08);
      continue;
    }
    c.at(x, z).box("concrete", "#7381c4", 0, -0.5, 0, w, WALL + 0.5, h).box("concrete", "#c3ceff", 0, WALL, 0, w, 0.1, h);
  }
  // One bright band along every wall, in the colour of the room
  const t = new Chunks(22, 0);
  for (const [dx, dy, ry] of [[0, 1, 0], [1, 0, HALF], [-1, 0, -HALF]]) {
    const across = dy !== 0, n = across ? H : W, m = across ? W : H;
    for (let a = 0; a < n; a++) for (let b = 0; b < m; ) {
      const face = (i: number) => { const x = across ? i : a, y = across ? a : i; return i < m && isWall(x, y) && isFloor(x + dx, y + dy) ? zone[at(x + dx, y + dy)] : -1; };
      const q = face(b); if (q < 0) { b++; continue; }
      let e = b + 1; while (e - b < 10 && face(e) === q) e++;
      const mid = (b + e) / 2, edge = a + 0.5 + (dx + dy) * 0.5;
      t.at(across ? mid : edge, across ? edge : mid, ry).box("paint", ACCENT[q], 0, 0.72, 0.012, e - b, 0.2, 0.03).box("paint", "#4c5796", 0, 0, 0.015, e - b, 0.16, 0.04); b = e;
    }
  }
  // Barred cell doors, slid open. Yours is orange
  for (const l of cells) {
    const top = l.y === 18, z = top ? 22.07 : 27.93, k = c.at(l.x + 1.5, z), col = l.n === START.n ? "#ff7a1a" : "#5f6db0";
    k.box("metal", col, 0, 1.12, 0, 0.98, 0.1, 0.1).box("metal", col, 0, 0.05, 0, 0.98, 0.1, 0.1);
    for (let i = 0; i < 5; i++) k.add("metal", col, cyl(0.035, 0.035, 1.05, 8), -0.42 + i * 0.21, 0.6, 0);
  }
  const g = c.build(); g.add(...t.build().children); return g;
}

type Maker = (k: Kit, L: number, D: number, p: Prop, r: number) => void;
// Each model is drawn L metres long and D deep, facing +z. y is up.
const each = (L: number, step: number, f: (x: number, i: number) => void) => { const n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) f(-L / 2 + (i + 0.5) * (L / n), i); };
const legs = (k: Kit, L: number, D: number, h: number, c = MID) => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("metal", c, x * (L / 2 - 0.08), 0, z * (D / 2 - 0.08), 0.07, h, 0.07); };
const stack = (k: Kit, x: number, y: number, z: number, s: number, h: number, c: string, r: number) => {
  k.block("paint", c, x, y, z, s, h, s, 0.04).box("metal", DARK, x, y + h * 0.42, z, s + 0.02, 0.05, s + 0.02).box("metal", STEEL, x, y + h - 0.06, z, s + 0.03, 0.05, s + 0.03).box("metal", STEEL, x, y + 0.02, z, s + 0.03, 0.05, s + 0.03);
  k.box("glow", r > 0.5 ? "#ffc53d" : "#28e6ff", x + s * 0.25, y + h * 0.62, z + s / 2 + 0.006, 0.14, 0.06, 0.01).box("paint", WHITE, x - s * 0.18, y + h * 0.55, z + s / 2 + 0.004, 0.26, 0.2, 0.01);
};
const MODELS: Partial<Record<Prop["kind"], Maker>> = {
  bed(k, _L, _D, p) {
    const c = p.x === START.x + 0.5 ? "#ff7a1a" : ["#5b8def", "#4cbf78", "#e96a8d"][p.x % 3];
    k.block("metal", MID, 0, 0.12, 0, 1.94, 0.16, 0.92, 0.05).block("cloth", "#f4f6ff", 0, 0.27, 0, 1.86, 0.16, 0.86, 0.07).block("cloth", c, 0.28, 0.31, 0, 1.28, 0.16, 0.9, 0.07).block("cloth", "#ffffff", -0.66, 0.4, 0, 0.4, 0.14, 0.6, 0.06);
  },
  table(k, L, D) {
    const wide = D > 1.4, d = wide ? 0.9 : 0.5; k.block("metal", "#a4aebd", 0, 0.62, 0, L - 0.2, 0.07, d, 0.03).box("metal", MID, 0, 0, 0, L * 0.5, 0.62, 0.12);
    for (const s of [-1, 1]) k.block("paint", "#4f6a80", 0, 0.34, s * (d / 2 + 0.2), L - 0.3, 0.07, 0.24, 0.03).box("metal", MID, 0, 0.1, s * (d / 2 + 0.1), 0.08, 0.26, 0.3);
    each(L - 0.4, 0.85, (x, i) => { const z = i % 2 ? 0.13 : -0.13; k.block("paint", i % 3 ? "#c4682f" : "#d8dde4", x, 0.69, z, 0.36, 0.03, 0.24, 0.01).add("metal", PALE, cyl(0.09, 0.06, 0.05, 10), x - 0.06, 0.745, z).add("paint", "#5bb0c9", cyl(0.035, 0.03, 0.1, 8), x + 0.12, 0.77, z); });
  },
  lockers(k, L) { each(L, 0.5, (x, i) => { k.block("paint", i % 2 ? "#4c6076" : "#566c84", x, 0.06, 0, 0.48, 1.44, 0.7, 0.03).box("metal", DARK, x, 0, 0, 0.46, 0.08, 0.64).box("metal", PALE, x + 0.16, 0.75, 0.36, 0.04, 0.16, 0.03).box("glow", i % 3 ? "#4be08a" : "#ff4b5e", x + 0.16, 0.96, 0.355, 0.04, 0.03, 0.01); for (let j = 0; j < 3; j++) k.box("metal", DARK, x, 1.22 + j * 0.07, 0.352, 0.26, 0.025, 0.01); }); },
  crate(k, L, D, p) { each(L, 1, (x, i) => each(D, 1, (z, j) => { const r = hash(p.x + i, p.y + j), h = 0.72 + r * 0.25; stack(k, x, 0, z, 0.92, h, pick(CRATES, r * 3.7), r); if (r > 0.45) stack(k, x + 0.05, h, z - 0.05, 0.62, 0.5, pick(CRATES, r * 7), 1 - r); })); },
  barrel(k, _L, _D, p, r) { for (const [x, z, s] of [[-0.22, -0.2, 1], [0.24, 0.06, 0.92], [-0.14, 0.27, 0.8]]) { const c = pick(["#b0433a", "#2f6f9e", "#c9a12e"], r + s); k.add("paint", c, cyl(0.21, 0.21, 0.82 * s, 16), x, 0.41 * s, z); for (const y of [0.06, 0.41, 0.78]) k.add("metal", MID, ring(0.213, 0.018, 16), x, y * s, z, HALF); k.box("glow", "#ffc53d", x, 0.52 * s, z + 0.21, 0.12, 0.09, 0.012); } void p; },
  container(k, L, D, p, r) {
    const c = pick(BOXES, r * 4), d = D - 0.1, l = L - 0.1;
    k.box("paint", c, 0, 0.08, 0, l - 0.1, 1.4, d - 0.1);
    each(l - 0.3, 0.22, (x) => { k.box("paint", c, x, 0.18, d / 2 - 0.05, 0.11, 1.2, 0.07).box("paint", c, x, 1.46, 0, 0.11, 0.05, d - 0.3); });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("metal", DARK, x * (l / 2 - 0.05), 0, z * (d / 2 - 0.05), 0.13, 1.56, 0.13);
    for (const y of [0.04, 1.44]) for (const z of [-1, 1]) k.box("metal", DARK, 0, y, z * (d / 2 - 0.04), l, 0.1, 0.1);
    for (const x of [-1, 1]) for (const z of [-0.2, 0.2]) k.bar("metal", PALE, [x * (l / 2 + 0.01), 0.14, z * d], [x * (l / 2 + 0.01), 1.42, z * d], 0.025, 6);
    k.box("paint", WHITE, l * 0.18, 0.8, d / 2 + 0.005, 0.9, 0.36, 0.01).box("paint", DARK, l * 0.18, 0.88, d / 2 + 0.012, 0.66, 0.08, 0.01).box("glow", "#ffc53d", -l / 2 + 0.3, 1.2, d / 2 + 0.01, 0.2, 0.08, 0.01);
  },
  shelf(k, L, _D, p) { for (const x of [-1, 1]) for (const z of [-0.33, 0.33]) k.box("paint", AMBER, x * (L / 2 - 0.05), 0, z, 0.07, 1.55, 0.07); for (const y of [0.12, 0.62, 1.12]) { k.box("metal", STEEL, 0, y, 0, L - 0.06, 0.05, 0.74); each(L - 0.2, 0.42, (x, i) => { const r = hash(p.x + i, y * 9 + p.y); if (r > 0.2) k.block("paint", pick(["#a3713c", "#5d7f98", "#c8cdd6", "#7a5f8a", "#8c3f36"], r * 6), x, y + 0.05, (r - 0.5) * 0.2, 0.32, 0.16 + r * 0.2, 0.42, 0.03); }); } },
  forklift(k) { k.block("paint", AMBER, -0.1, 0.22, 0, 1.0, 0.42, 0.72, 0.08).block("metal", DARK, -0.48, 0.3, 0, 0.34, 0.5, 0.66, 0.06).block("rubber", "#2a2d35", -0.12, 0.62, 0, 0.36, 0.12, 0.4, 0.04); for (const x of [-0.4, 0.26]) for (const z of [-0.36, 0.36]) k.add("rubber", "#1c1e24", cyl(0.19, 0.19, 0.16, 16), x, 0.19, z, HALF).add("metal", STEEL, cyl(0.08, 0.08, 0.18, 10), x, 0.19, z, HALF); for (const z of [-0.2, 0.2]) k.box("metal", MID, 0.46, 0.1, z, 0.08, 1.35, 0.08).box("metal", STEEL, 0.78, 0.1, z, 0.6, 0.05, 0.13); for (const x of [-0.45, 0.25]) for (const z of [-0.3, 0.3]) k.bar("metal", DARK, [x, 0.6, z], [x, 1.36, z], 0.025); k.box("metal", DARK, -0.1, 1.34, 0, 0.8, 0.05, 0.68).box("glow", "#ff9a3c", -0.4, 1.39, 0, 0.12, 0.1, 0.12); },
  rack(k, L, _D, p) { each(L, 1, (x, i) => { k.block("metal", DARK, x, 0, 0, 0.94, 1.5, 0.84, 0.03).box("metal", "#111419", x, 0.12, 0.42, 0.8, 1.26, 0.02).box("glow", "#28e6ff", x - 0.44, 0.1, 0.425, 0.025, 1.3, 0.015); for (let j = 0; j < 7; j++) { k.box("metal", MID, x, 0.16 + j * 0.175, 0.435, 0.74, 0.12, 0.02); for (let q = 0; q < 5; q++) if (hash(p.x + i * 5 + q, p.y + j) > 0.35) k.box("glow", pick(LED, hash(q + i, j + p.x)), x - 0.28 + q * 0.09, 0.2 + j * 0.175, 0.45, 0.05, 0.03, 0.01); k.box("metal", STEEL, x + 0.26, 0.19 + j * 0.175, 0.448, 0.14, 0.06, 0.01); } k.add("metal", STEEL, cyl(0.24, 0.24, 0.05, 16), x, 1.52, 0).add("metal", "#0d0f14", cyl(0.19, 0.19, 0.06, 16), x, 1.525, 0); }); },
  desk(k, L) { k.block("metal", "#56617a", 0, 0.6, 0, L - 0.05, 0.08, 0.8, 0.03).box("metal", DARK, 0, 0, -0.2, L - 0.3, 0.6, 0.35).box("glow", "#28e6ff", 0, 0.585, 0.41, L - 0.2, 0.02, 0.01); each(L, 1, (x, i) => { k.add("metal", DARK, new THREE.BoxGeometry(0.72, 0.42, 0.04), x, 0.95, -0.2, -0.15).add("glow", i % 2 ? "#1f7fb8" : "#1c9a86", new THREE.BoxGeometry(0.65, 0.35, 0.01), x, 0.952, -0.175, -0.15).box("glow", "#9be8ff", x - 0.12, 0.98, -0.155, 0.24, 0.03, 0.01).box("glow", "#ffc53d", x + 0.15, 0.86, -0.145, 0.16, 0.05, 0.01).block("rubber", "#20232b", x, 0.68, 0.13, 0.48, 0.03, 0.17, 0.01).add("paint", WHITE, cyl(0.04, 0.035, 0.1, 10), x + 0.38, 0.73, 0.1); }); },
  screens(k, L) { k.block("metal", DARK, 0, 0, 0.05, L, 0.62, 0.8, 0.04).box("metal", MID, 0, 0.62, 0.05, L, 0.05, 0.86); each(L, 1.3, (x, i) => { k.add("metal", "#11141b", new THREE.BoxGeometry(1.24, 0.94, 0.08), x, 1.2, -0.22, -0.22).add("glow", pick(["#123f63", "#0f5a52", "#14306b", "#5b2230"], hash(i, 4)), new THREE.BoxGeometry(1.14, 0.84, 0.02), x, 1.2, -0.175, -0.22); for (let j = 0; j < 6; j++) { const r = hash(i, j + 20); k.add("glow", pick(LED, r), new THREE.BoxGeometry(0.08 + r * 0.4, 0.03, 0.01), x - 0.3 + hash(j, i) * 0.55, 1.2 + (j - 2.5) * 0.11, -0.16 + (2.5 - j) * -0.024, -0.22); } for (let j = 0; j < 5; j++) k.box("glow", pick(LED, hash(j, i + 3)), x - 0.4 + j * 0.2, 0.675, 0.32, 0.07, 0.02, 0.05); }); },
  holo(k) { k.add("metal", DARK, cyl(1.3, 1.45, 0.5, 24), 0, 0.25, 0).add("metal", MID, cyl(1.45, 1.35, 0.1, 24), 0, 0.55, 0).add("glow", "#28e6ff", ring(1.33, 0.025, 40), 0, 0.61, 0, HALF).add("glow", "#0e5f77", cyl(1.18, 1.18, 0.02, 32), 0, 0.605, 0); for (let i = 0; i < 6; i++) { const a = i * 1.047; k.block("metal", STEEL, Math.cos(a) * 1.33, 0.12, Math.sin(a) * 1.33, 0.2, 0.36, 0.12, 0.03, -a); } },
  radar(k) { k.block("concrete", "#77808f", 0, 0, 0, 2.8, 0.5, 2.8, 0.06).add("metal", MID, cyl(0.45, 0.7, 0.9, 14), 0, 0.95, 0).box("glow", "#ff4b5e", 1.2, 0.5, 1.2, 0.1, 0.12, 0.1).block("paint", WHITE, -0.95, 0.5, 0.9, 0.7, 0.6, 0.6, 0.04).box("glow", "#4be08a", -0.95, 0.85, 1.21, 0.3, 0.08, 0.01); },
  tank(k, L) { const r = L * 0.42; k.add("metal", MID, cyl(r + 0.1, r + 0.18, 0.2, 24), 0, 0.1, 0).add("paint", "#c3ccd6", cyl(r, r, 1.15, 28), 0, 0.75, 0).add("paint", "#d5dce4", ball(r, 1, 0.3, 1, 24), 0, 1.32, 0).add("paint", "#b0433a", cyl(r + 0.01, r + 0.01, 0.2, 28), 0, 0.95, 0); for (let i = 0; i < 6; i++) k.box("metal", DARK, 0.3, 0.2 + i * 0.2, r + 0.03, 0.3, 0.03, 0.05); for (const x of [0.15, 0.45]) k.bar("metal", DARK, [x, 0, r + 0.05], [x, 1.5, r + 0.05], 0.02); k.add("metal", AMBER, ring(0.16, 0.03, 14), -0.5, 1.75, 0, HALF).bar("metal", STEEL, [-0.5, 1.5, 0], [-0.5, 1.75, 0], 0.04); },
  belt(k, L) { k.box("metal", MID, 0, 0.24, 0, L, 0.2, 0.72).box("rubber", "#17191e", 0, 0.44, 0, L, 0.03, 0.6); for (const z of [-0.38, 0.38]) k.box("paint", AMBER, 0, 0.36, z, L, 0.15, 0.07).box("glow", "#ff8a3c", 0, 0.4, z * 1.1, L, 0.02, 0.01); each(L, 1.4, (x) => { for (const z of [-0.3, 0.3]) k.box("metal", DARK, x, 0, z, 0.1, 0.26, 0.1); }); each(L, 0.35, (x) => { k.box("metal", STEEL, x, 0.452, 0, 0.05, 0.025, 0.6); }); },
  press(k, L, D) { k.block("metal", MID, 0, 0, 0, L - 0.1, 0.55, D - 0.1, 0.06).box("metal", DARK, 0, 0.55, 0, L * 0.7, 0.08, D * 0.6); for (const x of [-1, 1]) k.block("paint", "#4d7a86", x * (L / 2 - 0.28), 0.5, -0.1, 0.42, 1.2, D - 0.5, 0.05); k.block("paint", "#4d7a86", 0, 1.35, -0.1, L - 0.14, 0.4, D - 0.4, 0.06).box("metal", PALE, 0, 0.92, -0.1, L * 0.55, 0.2, D * 0.5); for (const x of [-0.3, 0.3]) k.add("metal", STEEL, cyl(0.08, 0.08, 0.5, 10), x, 1.2, 0); k.box("glow", "#ff8a3c", 0, 0.64, 0, L * 0.5, 0.05, D * 0.35).box("paint", AMBER, 0, 0.42, D / 2 - 0.04, L - 0.3, 0.1, 0.02).block("metal", DARK, L / 2 - 0.35, 0.7, D / 2 - 0.1, 0.3, 0.42, 0.16, 0.03).box("glow", "#4be08a", L / 2 - 0.35, 0.92, D / 2 - 0.015, 0.18, 0.1, 0.01); },
  fence(k, L) { each(L, 1, (x) => { k.box("metal", DARK, x - 0.47, 0, 0, 0.07, 1.0, 0.07); }); k.box("metal", DARK, L / 2 - 0.03, 0, 0, 0.07, 1.0, 0.07); for (const y of [0.12, 0.92]) k.box("metal", STEEL, 0, y, 0, L, 0.04, 0.04); each(L, 0.16, (x) => { k.box("metal", "#707a8b", x, 0.14, 0, 0.016, 0.8, 0.016); }); for (const y of [0.32, 0.52, 0.72]) k.box("metal", "#707a8b", 0, y, 0, L, 0.014, 0.014); k.box("glow", "#ff4b5e", 0, 0.97, 0, L, 0.018, 0.02); },
  hoop(k, _L, _D, p) { const s = p.x < 34 ? 1 : -1; k.block("metal", DARK, -s * 0.2, 0, 0, 0.5, 0.16, 0.6, 0.04).bar("metal", MID, [-s * 0.2, 0.1, 0], [-s * 0.2, 2.3, 0], 0.06).bar("metal", MID, [-s * 0.2, 2.2, 0], [s * 0.3, 2.35, 0], 0.05).box("paint", WHITE, s * 0.32, 2, 0, 0.05, 0.75, 1.1).box("paint", "#c4402f", s * 0.35, 2.1, 0, 0.02, 0.28, 0.4).add("paint", "#ff6a2a", ring(0.24, 0.022, 18), s * 0.62, 2.12, 0, HALF); for (let i = 0; i < 8; i++) { const a = i * 0.785; k.bar("cloth", WHITE, [s * 0.62 + Math.cos(a) * 0.23, 2.1, Math.sin(a) * 0.23], [s * 0.62 + Math.cos(a + 0.5) * 0.14, 1.75, Math.sin(a + 0.5) * 0.14], 0.01, 4); } },
  weights(k) { k.block("rubber", "#22252d", 0, 0.42, 0, 1.3, 0.12, 0.34, 0.05); for (const x of [-0.5, 0.5]) k.box("metal", STEEL, x, 0, 0, 0.08, 0.44, 0.4); for (const z of [-0.32, 0.32]) k.box("metal", STEEL, -0.5, 0, z, 0.06, 0.95, 0.06); k.bar("metal", PALE, [-0.5, 0.96, -0.62], [-0.5, 0.96, 0.62], 0.022); for (const z of [-0.56, -0.47, 0.47, 0.56]) k.add("rubber", Math.abs(z) > 0.5 ? "#b0433a" : "#2f3440", cyl(0.23, 0.23, 0.07, 20), -0.5, 0.96, z, HALF); for (const z of [-0.2, 0.2]) k.add("rubber", "#2f3440", cyl(0.1, 0.1, 0.1, 12), 0.75, 0.1, z + 0.15, HALF).add("rubber", "#2f3440", cyl(0.1, 0.1, 0.1, 12), 0.75, 0.1, z - 0.1, HALF); },
  planter(k, L, _D, p) { k.block("wood", "#6b4a30", 0, 0, 0, L - 0.06, 0.4, 0.84, 0.03).box("ground", "#33241a", 0, 0.36, 0, L - 0.2, 0.07, 0.7).box("glow", "#b45cff", 0, 0.41, 0.43, L - 0.2, 0.02, 0.01); each(L - 0.2, 0.4, (x, i) => { const r = hash(p.x + i, p.y), h = 0.22 + r * 0.25; for (let j = 0; j < 5; j++) k.add("leaf", r > 0.5 ? "#4f9a3a" : "#79ad3e", ball(0.15, 1.5, 0.28, 0.6, 8), x + Math.cos(j * 1.26 + r) * 0.13, 0.44 + h * 0.6, Math.sin(j * 1.26 + r) * 0.15, 0, -j * 1.26 - r, 0.7); k.add("leaf", r > 0.5 ? "#e0483a" : "#f0a83a", ball(0.055, 1, 1, 1, 8), x + 0.07, 0.46 + h, 0.1).add("leaf", r > 0.5 ? "#e0483a" : "#f0a83a", ball(0.05, 1, 1, 1, 8), x - 0.09, 0.4 + h, 0.16); }); },
  hay(k, L) { each(L, 1, (x, i) => { k.block("fur", "#c9a04a", x, 0, 0, 0.94, 0.62, 0.76, 0.12, i * 0.1); for (const z of [-0.2, 0.2]) k.box("cloth", "#8c3f36", x, 0.0, z, 0.96, 0.635, 0.04, i * 0.1); }); k.block("fur", "#d8b35a", 0, 0.62, 0, 0.8, 0.45, 0.6, 0.1, 0.3); },
  booth(k, L, D) { const d = D - 0.3, l = L - 0.3; k.block("metal", "#56617a", 0, 0, 0, l, 0.75, d, 0.06).box("glass", "#8fdcff", 0, 0.75, 0, l - 0.1, 0.62, d - 0.1).block("metal", MID, 0, 1.38, 0, l + 0.3, 0.16, d + 0.3, 0.05).box("glow", "#ffe2a8", 0, 1.3, 0, l * 0.6, 0.04, d * 0.6).box("paint", AMBER, 0, 0.62, d / 2 + 0.01, l, 0.09, 0.02); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box("metal", DARK, x * (l / 2 - 0.05), 0.7, z * (d / 2 - 0.05), 0.09, 0.7, 0.09); k.add("glow", "#ff4b5e", cyl(0.09, 0.09, 0.14, 12), l / 2 - 0.2, 1.62, d / 2 - 0.2).block("metal", STEEL, -0.2, 1.54, -0.2, 0.7, 0.24, 0.6, 0.04); },
  mast(k) { k.block("concrete", "#77808f", 0, 0, 0, 0.8, 0.4, 0.8, 0.06); for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) k.bar("metal", MID, [x, 0.4, z], [x * 0.6, 4.4, z * 0.6], 0.035, 6); for (let y = 0.6; y < 4.3; y += 0.6) { const a = 0.2 - (y / 4.4) * 0.08; k.bar("metal", STEEL, [-a, y, a], [a, y + 0.5, a], 0.018, 5).bar("metal", STEEL, [a, y, a], [a, y + 0.5, -a], 0.018, 5); } k.box("metal", DARK, 0, 4.4, 0, 1.3, 0.1, 0.4); for (const x of [-0.45, 0, 0.45]) k.add("metal", DARK, new THREE.BoxGeometry(0.36, 0.3, 0.18), x, 4.72, 0.12, 0.5).add("glow", "#fff0cc", new THREE.BoxGeometry(0.29, 0.23, 0.02), x, 4.68, 0.215, 0.5); },
  reactor(k) {
    k.add("concrete", "#6f7887", cyl(3.45, 3.5, 0.5, 16), 0, 0.25, 0).add("metal", MID, cyl(2.8, 3.2, 0.45, 16), 0, 0.7, 0).add("metal", DARK, cyl(1.7, 2.3, 0.6, 16), 0, 1.2, 0).add("glow", "#1fae95", cyl(1.05, 1.05, 1.3, 24), 0, 1.75, 0).add("glass", "#aefff0", cyl(1.35, 1.35, 1.35, 24), 0, 1.75, 0).add("metal", MID, cyl(1.5, 1.5, 0.2, 16), 0, 2.45, 0).add("metal", DARK, cyl(1.15, 1.4, 0.18, 16), 0, 2.62, 0).add("glow", "#1fae95", cyl(0.8, 0.8, 0.06, 32), 0, 2.72, 0).add("metal", STEEL, ring(0.86, 0.06, 32), 0, 2.74, 0, HALF).add("metal", DARK, cyl(0.25, 0.35, 0.2, 12), 0, 2.8, 0);
    for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.39, c = Math.cos(a), s = Math.sin(a); k.block("paint", i % 2 ? AMBER : "#58708a", c * 2.55, 0.45, s * 2.55, 0.9, 1.1, 0.62, 0.08, -a).bar("metal", PALE, [c * 2.4, 1.4, s * 2.4], [c * 1.4, 2.45, s * 1.4], 0.09).box("glow", "#5cffe0", c * 3.0, 0.9, s * 3.0, 0.05, 0.3, 0.3, -a).box("metal", DARK, c * 1.42, 1.1, s * 1.42, 0.12, 1.35, 0.12, -a); }
    for (const y of [0.95, 1.5]) k.add("glow", "#5cffe0", ring(y < 1 ? 2.95 : 1.37, 0.03, 48), 0, y, 0, HALF);
  },
  pool(k, L, D) { for (const z of [-1, 1]) k.block("concrete", "#838c9a", 0, 0, z * (D / 2 - 0.14), L, 0.42, 0.28, 0.05); for (const x of [-1, 1]) k.block("concrete", "#838c9a", x * (L / 2 - 0.14), 0, 0, 0.28, 0.42, D, 0.05); each(L - 1.2, 0.7, (x) => each(D - 1.4, 0.7, (z) => { k.add("glow", "#3fd8ff", cyl(0.06, 0.06, 0.4, 8), x, 0.14, z).add("metal", STEEL, cyl(0.09, 0.09, 0.05, 8), x, 0.36, z); })); for (const x of [-1, 1]) k.bar("metal", AMBER, [x * (L / 2 - 0.1), 0.42, D / 2 - 0.5], [x * (L / 2 - 0.1), 0.95, D / 2 - 0.5], 0.03).bar("metal", AMBER, [x * (L / 2 - 0.1), 0.95, D / 2 - 0.5], [x * (L / 2 - 0.1), 0.95, -D / 2 + 0.5], 0.03).bar("metal", AMBER, [x * (L / 2 - 0.1), 0.42, -D / 2 + 0.5], [x * (L / 2 - 0.1), 0.95, -D / 2 + 0.5], 0.03); k.box("paint", AMBER, 0, 0.42, 0, 0.3, 0.12, D).block("metal", MID, 0, 0.5, 0.3, 0.6, 0.35, 0.6, 0.05); },
  turbine(k, L, D) { const r = D * 0.36; k.block("metal", DARK, 0, 0, 0, L - 0.1, 0.35, D - 0.3, 0.05).add("paint", "#5e8a80", cyl(r, r, L * 0.55, 24), -0.1, 0.35 + r * 0.8, 0, 0, 0, HALF).add("metal", STEEL, cyl(r * 0.6, r, 0.4, 24), L * 0.27, 0.35 + r * 0.8, 0, 0, 0, -HALF); for (const x of [-0.35, 0, 0.3]) k.add("metal", MID, ring(r + 0.02, 0.05, 28), x * L * 0.7, 0.35 + r * 0.8, 0, 0, HALF); k.bar("metal", AMBER, [-L / 2 + 0.25, 0.3, 0.3], [-L / 2 + 0.25, 1.5, 0.3], 0.1).box("glow", "#5cffb0", 0, 0.5, D / 2 - 0.13, L * 0.4, 0.05, 0.02); },
  panel(k, L) { each(L, 1, (x, i) => { k.block("paint", "#77828f", x, 0.05, -0.1, 0.92, 1.4, 0.6, 0.04).box("metal", DARK, x, 0.75, 0.205, 0.74, 0.56, 0.02); for (let q = 0; q < 8; q++) k.box("glow", pick(LED, hash(q, i + 7)), x - 0.27 + (q % 4) * 0.18, 0.86 + Math.floor(q / 4) * 0.2, 0.22, 0.09, 0.07, 0.012); k.bar("metal", "#b0433a", [x + 0.2, 0.42, 0.22], [x + 0.2, 0.62, 0.34], 0.03).box("paint", AMBER, x - 0.15, 0.36, 0.205, 0.3, 0.26, 0.01); }); },
  pump(k, L, D) { k.block("concrete", "#6a7280", 0, 0, 0, L - 0.2, 0.2, D - 0.2, 0.04).add("paint", "#3a7ca0", cyl(0.4, 0.4, 0.8, 20), -0.3, 0.6, 0.1, 0, 0, HALF).add("metal", STEEL, cyl(0.52, 0.52, 0.28, 20), 0.35, 0.65, 0.1, 0, 0, HALF).bar("metal", RUST, [0.35, 0.8, 0.1], [0.35, 1.45, 0.1], 0.14, 12).bar("metal", RUST, [0.35, 1.4, 0.1], [0.35, 1.4, -0.95], 0.14, 12).add("metal", "#b0433a", ring(0.22, 0.035, 18), 0.35, 1.62, 0.1, HALF).box("glow", "#ff6a3d", -0.3, 0.98, 0.3, 0.2, 0.06, 0.05); for (let i = 0; i < 5; i++) k.add("metal", MID, ring(0.41, 0.02, 20), -0.6 + i * 0.14, 0.6, 0.1, 0, HALF); },
  boiler(k, L) { for (const x of [-0.9, 0.9]) k.box("metal", DARK, x, 0, 0, 0.2, 0.4, 1.4); k.add("metal", RUST, cyl(0.68, 0.68, L - 0.6, 24), 0, 0.85, 0, 0, 0, HALF).add("metal", "#7a4630", ball(0.68, 0.35, 1, 1), L / 2 - 0.3, 0.85, 0).add("metal", "#7a4630", ball(0.68, 0.35, 1, 1), -L / 2 + 0.3, 0.85, 0); for (const x of [-0.8, 0, 0.8]) k.add("metal", MID, ring(0.69, 0.04, 28), x, 0.85, 0, 0, HALF); k.block("metal", DARK, 0, 0.3, 0.66, 0.8, 0.55, 0.2, 0.04).box("glow", "#ff7a2a", 0, 0.4, 0.77, 0.56, 0.32, 0.01); for (let i = 0; i < 4; i++) k.box("metal", DARK, -0.2 + i * 0.135, 0.38, 0.78, 0.035, 0.36, 0.02); k.add("metal", MID, cyl(0.16, 0.2, 0.8, 14), -0.8, 1.8, 0).add("metal", PALE, cyl(0.12, 0.12, 0.05, 14), 0.45, 1.05, 0.62, HALF); },
  counter(k, L) { k.block("metal", "#aab4c2", 0, 0, 0, L, 0.72, 0.8, 0.03).box("metal", PALE, 0, 0.72, 0, L, 0.05, 0.86).box("glow", "#ffb45c", 0, 0.12, 0.41, L - 0.3, 0.03, 0.01); each(L - 0.3, 0.75, (x, i) => { k.box("metal", DARK, x, 0.765, 0, 0.6, 0.02, 0.5); k.add("leaf", pick(["#c97a2a", "#7ea23c", "#d8c06a", "#a83c2c"], hash(i, L)), ball(0.27, 1, 0.3, 0.8, 12), x, 0.78, 0); }); k.box("glass", "#bfeaff", 0, 1.1, 0.12, L - 0.3, 0.03, 0.5); for (const x of [-1, 1]) k.bar("metal", STEEL, [x * (L / 2 - 0.2), 0.75, 0.3], [x * (L / 2 - 0.2), 1.12, 0.3], 0.02); },
  vending(k, L) { each(L, 1, (x, i) => { k.block("paint", i ? "#2f5f9e" : "#b03a5e", x, 0, -0.03, 0.94, 1.55, 0.8, 0.05).box("glow", i ? "#1d5a8a" : "#7a2246", x - 0.1, 0.5, 0.375, 0.62, 0.9, 0.01); for (let q = 0; q < 12; q++) k.box("paint", pick(["#ffd23d", "#ff6a4a", "#5be0a0", "#ffffff"], hash(q, i)), x - 0.32 + (q % 4) * 0.15, 0.56 + Math.floor(q / 4) * 0.28, 0.39, 0.1, 0.18, 0.03); k.box("glow", "#ffffff", x + 0.34, 0.95, 0.375, 0.1, 0.2, 0.01).box("metal", DARK, x - 0.1, 0.18, 0.375, 0.6, 0.18, 0.01); }); },
  medbed(k) { k.block("paint", WHITE, 0, 0.12, 0, 1.7, 0.3, 0.66, 0.08).block("cloth", "#7cc5cf", 0.1, 0.42, 0, 1.45, 0.14, 0.62, 0.06).block("cloth", WHITE, -0.6, 0.52, 0, 0.36, 0.12, 0.44, 0.05).box("glow", "#7dfff0", 0, 0.2, 0.335, 1.3, 0.03, 0.01).bar("metal", STEEL, [-0.85, 0.4, -0.38], [-0.85, 1.3, -0.38], 0.025).block("metal", DARK, -0.78, 1.05, -0.36, 0.08, 0.32, 0.42, 0.02).box("glow", "#1c9a86", -0.735, 1.09, -0.36, 0.01, 0.24, 0.35); for (const x of [-0.7, 0.7]) for (const z of [-0.25, 0.25]) k.add("rubber", DARK, cyl(0.07, 0.07, 0.05, 10), x, 0.07, z, HALF); },
  scanner(k, L, D) { k.block("paint", WHITE, 0, 0.25, 0, L - 0.2, 0.22, 0.6, 0.08).block("cloth", "#7cc5cf", 0, 0.47, 0, L - 0.4, 0.08, 0.5, 0.03).box("metal", MID, 0, 0, 0, L * 0.6, 0.25, 0.4).add("paint", PALE, new THREE.TorusGeometry(0.72, 0.22, 12, 32), -0.2, 0.82, 0, 0, HALF).add("glow", "#7dfff0", ring(0.52, 0.025, 36), -0.2, 0.82, 0, 0, HALF).add("glow", "#7dfff0", ring(0.92, 0.015, 40), 0.0, 0.82, 0, 0, HALF); void D; },
  cabinet(k, L, _D, p) { each(L, 1, (x, i) => { k.block("paint", WHITE, x, 0, -0.1, 0.96, 1.45, 0.6, 0.03).box("metal", "#2c3947", x, 0.62, 0.205, 0.8, 0.72, 0.01).box("paint", "#b9c4cc", x, 0.1, 0.205, 0.8, 0.42, 0.01); for (let q = 0; q < 8; q++) k.add("paint", pick(["#e0483a", "#4aa3d0", "#e8c84a", "#5cba7d"], hash(q + p.x, i)), cyl(0.05, 0.05, 0.16, 8), x - 0.3 + (q % 4) * 0.2, 0.78 + Math.floor(q / 4) * 0.34, 0.24); k.box("glass", "#bfeaff", x, 0.62, 0.3, 0.82, 0.74, 0.01).box("glow", "#7dfff0", x, 1.36, 0.21, 0.7, 0.02, 0.01); }); },
  charger(k) { k.block("metal", MID, 0, 0, -0.2, 0.94, 1.7, 0.45, 0.06).block("metal", DARK, 0, 0, 0.05, 0.94, 0.12, 0.9, 0.04); for (const x of [-0.4, 0.4]) k.block("metal", STEEL, x, 0.1, 0.1, 0.12, 1.45, 0.3, 0.03).box("glow", "#a98bff", x, 0.3, 0.26, 0.04, 1.1, 0.01); k.add("glow", "#a98bff", ring(0.26, 0.03, 24), 0, 1.1, 0.04).add("glow", "#6a45ff", cyl(0.34, 0.34, 0.02, 20), 0, 0.13, 0.15).bar("rubber", DARK, [0.2, 1.5, 0.02], [0.3, 0.5, 0.25], 0.03); },
};

function furniture() {
  const c = new Chunks(), pools: THREE.Mesh[] = [];
  for (const p of props) {
    const across = p.w >= p.h, cx = p.x + p.w / 2, cz = p.y + p.h / 2, square = p.w === p.h;
    const open = (x: number, y: number) => tiles[at(Math.floor(x), Math.floor(y))] === T.FLOOR;
    let ry = across ? (square || open(cx, p.y + p.h + 0.5) || !open(cx, p.y - 0.5) ? 0 : Math.PI) : open(p.x + p.w + 0.5, cz) ? HALF : -HALF;
    if (p.kind === "bed") ry = p.y === 18 ? -HALF : HALF; // pillow by the wall
    MODELS[p.kind]?.(c.at(cx, cz, ry), Math.max(p.w, p.h), Math.min(p.w, p.h), p, hash(p.x, p.y));
    if (p.kind === "arm") c.at(cx, cz).add("metal", MID, cyl(0.34, 0.42, 0.3, 16), 0, 0.15, 0).add("paint", AMBER, cyl(0.3, 0.34, 0.1, 16), 0, 0.35, 0);
    if (p.kind === "pool") { const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w - 0.4, p.h - 0.4).rotateX(-HALF), poolMaterial("#1fb4ff")); m.position.set(cx, 0.3, cz); pools.push(m); }
  }
  for (const o of [CONSOLE, BEACON]) c.at(o.x, o.y).block("metal", MID, 0, 0, 0, 0.62, 0.72, 0.42, 0.05).add("metal", DARK, new THREE.BoxGeometry(0.66, 0.06, 0.5), 0, 0.77, 0.02, 0.3).add("glow", "#28e6ff", new THREE.BoxGeometry(0.42, 0.01, 0.16), 0, 0.82, -0.08, 0.3);
  const g = c.build(); if (pools.length) g.add(...pools); return g;
}

/** The pier, the gate, the drain, rocks and palm trees. */
function outside() {
  const c = new Chunks(40, 0.045), b = EXIT_AREA.boat;
  for (let i = 0; i < 6; i++) c.at(63.2 + i * 0.42, b.y + b.h / 2).box("wood", i % 2 ? "#c58a55" : "#b87c48", 0, -0.14, 0, 0.4, 0.14, 5);
  for (const x of [63.3, 65.4]) for (const z of [39, 44]) c.at(x, z).add("wood", "#8f5c36", cyl(0.17, 0.2, 3, 10), 0, -0.8, 0).add("paint", "#ffffff", cyl(0.19, 0.19, 0.16, 10), 0, 0.5, 0);
  const g = EXIT_AREA.gate;
  for (const x of [g.x - 0.5, g.x + g.w + 0.5]) c.at(x, 51.6).block("paint", "#7381c4", 0, -0.4, 0, 1, 2.9, 1, 0.12).block("paint", "#ffd23d", 0, 2.5, 0, 1.2, 0.25, 1.2, 0.08).add("glow", "#ff4b5e", ball(0.16), 0, 2.9, 0);
  c.at(g.x + g.w / 2, 51.6).block("paint", "#ffd23d", 0, 2.1, 0, g.w, 0.4, 0.4, 0.1);
  for (let i = 0; i < 8; i++) c.at(34, 54.2 + i * 0.5).box("wood", i % 2 ? "#c58a55" : "#b87c48", 0, -0.14, 0, 4, 0.14, 0.48);
  const d = EXIT_AREA.drain;
  c.at(d.x, d.y + 1).add("paint", "#8f9bd6", new THREE.TorusGeometry(1.2, 0.24, 10, 28), 0, 0.3, 0, 0, HALF);
  let made = 0;
  for (let i = 0; i < 4000 && made < 90; i++) {
    const x = -8 + hash(i, 1) * (W + 16), z = -8 + hash(i, 2) * (H + 18), q = coastDistance(x, z);
    if (q < -0.9 || q > 1 || (x > 60 && z > 37 && z < 46) || (z > 52 && x > 30 && x < 38)) continue;
    const r = 0.35 + hash(i, 3) * 0.6; made++;
    c.at(x, z, hash(i, 4) * 6).add("rock", hash(i, 5) > 0.5 ? "#a9a6b8" : "#918ea6", new THREE.DodecahedronGeometry(r, 0).scale(1, 0.7, 0.9), 0, q > 0 ? -0.8 : -0.1, 0);
  }
  // Palm trees wherever there is bare sand away from the walls
  const trees: number[][] = [];
  for (let i = 0; i < 6000 && trees.length < 16; i++) {
    const x = -4 + hash(i, 11) * (W + 8), z = -4 + hash(i, 12) * (H + 10), tx = Math.floor(x), ty = Math.floor(z);
    if (coastDistance(x, z) > -0.5 || trees.some(([a, b]) => Math.hypot(a - x, b - z) < 4)) continue;
    let near = false; for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const u = tx + p, v = ty + q; if (u >= 0 && v >= 0 && u < W && v < H && (isFloor(u, v) || isWall(u, v))) near = true; }
    if (near) continue; trees.push([x, z]);
    const k = c.at(x, z, hash(i, 13) * 6); for (let j = 0; j < 5; j++) k.add("wood", j % 2 ? "#b98352" : "#a97445", cyl(0.13 - j * 0.012, 0.16 - j * 0.012, 0.46, 9), j * j * 0.025, 0.2 + j * 0.42, 0, 0, 0, -j * 0.09);
    for (let j = 0; j < 7; j++) { const a = j * 0.898; for (const [o, y, r] of [[0.35, 2.25, 0.36], [0.85, 2.12, 0.34], [1.25, 1.82, 0.24]]) k.add("leaf", j % 2 ? "#4cc25e" : "#3aa850", ball(r, 1.35, 0.3, 0.7, 8), 0.4 + Math.cos(a) * o, y, Math.sin(a) * o, 0, -a, 0); }
  }
  return c.build();
}
/** A tiny glowing copy of the prison over the table in the control centre. */
function hologram() {
  const pos: number[] = [], k = 2 / W;
  for (const r of wallRuns()) {
    const a = [(r.x - W / 2) * k, (r.y - H / 2) * k, (r.x + r.w - W / 2) * k, (r.y + r.h - H / 2) * k], q = [[a[0], a[1]], [a[2], a[1]], [a[2], a[3]], [a[0], a[3]]];
    for (let i = 0; i < 4; i++) { const u = q[i], v = q[(i + 1) % 4]; pos.push(u[0], 0.06, u[1], v[0], 0.06, v[1], u[0], 0, u[1], u[0], 0.06, u[1]); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color("#28e6ff").multiplyScalar(1.6), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  const h = props.find((p) => p.kind === "holo")!; m.position.set(h.x + h.w / 2, 0.95, h.y + h.h / 2); return m;
}
export function makeScenery() { return { walls: walls(), furniture: furniture(), outside: outside(), holo: hologram() }; }

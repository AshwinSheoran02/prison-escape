// The city, built from simple shapes. All of it is grey: only sound gives it light.
import * as THREE from "three";
import { Chunks, Kit as KitOf, ball, cyl, type Kit } from "../kit.ts";
import { BUILDINGS, CABLES, CHURCH, H, LAMPS, TOWER, W, height, at, props } from "./map.ts";

const HALF = Math.PI / 2, hash = (x: number, y: number) => { const v = Math.sin(x * 91.7 + y * 47.3) * 43758.5; return v - Math.floor(v); };
const PALE = "#ffffff", MID = "#b5b5b5", GREY = "#8a8a8a", DARK = "#4a4a4a", COAL = "#262626";
type Put = (x: number, y: number, z: number, ry?: number) => Kit;

function windows(put: Put, x: number, y: number, w: number, h: number, z: number, seed: number, base = 0) {
  const gap = 1.9, rows = Math.floor((z - 1) / 2.3);
  for (const [cx, cy, len, ry] of [[x + w / 2, y + h, w, 0], [x + w / 2, y, w, Math.PI], [x + w, y + h / 2, h, HALF], [x, y + h / 2, h, -HALF]]) {
    const n = Math.floor((len - 0.8) / gap), k = put(cx, base, cy, ry);
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * gap, b = 0.95 + r * 2.3; if (hash(seed + i, r * 7 + len) < 0.1) continue;
      k.box("paint", COAL, a, b, 0.02, 0.85, 1.25, 0.04).box("paint", PALE, a, b - 0.1, 0.07, 1.05, 0.1, 0.16).box("paint", MID, a, b + 1.25, 0.05, 1.0, 0.1, 0.12).box("paint", MID, a, b + 0.6, 0.045, 0.85, 0.05, 0.03);
    }
    k.box("paint", MID, 0, z - 0.35, 0.06, len + 0.12, 0.18, 0.14);
  }
}

export function makeCity() {
  const c = new Chunks(24, 0), put: Put = (x, y, z, ry = 0) => c.at(x, z, ry, y);
  // Ground: asphalt, pavements, markings
  put(W / 2, 0, H / 2).box("paint", GREY, 0, -0.3, 0, W + 160, 0.28, H + 160);
  for (const [x, w] of [[1.2, 25.6], [31.2, 25.6], [61.2, 21.6]]) for (const [y, h] of [[1.2, 19.6], [25.2, 17.6], [47.2, 15.6]]) put(x + w / 2, 0, y + h / 2).box("paint", MID, 0, -0.02, 0, w, 0.07, h).box("paint", PALE, 0, 0.0, h / 2, w, 0.075, 0.16).box("paint", PALE, w / 2, 0.0, 0, 0.16, 0.075, h);
  for (let i = 0; i < 28; i++) { for (const y of [23, 44.6]) put(i * 3 + 1, 0, y).box("paint", PALE, 0, -0.02, 0, 1.5, 0.03, 0.16); if (i < 21) for (const x of [29, 59]) put(x, 0, i * 3 + 1).box("paint", PALE, 0, -0.02, 0, 0.16, 0.03, 1.5); }
  for (const x of [29, 59]) for (const y of [23, 44.6]) for (let i = 0; i < 6; i++) { const o = (i - 2.5) * 0.85; for (const s of [-1, 1]) { put(x + o, 0, y + s * 3.6).box("paint", PALE, 0, -0.02, 0, 0.45, 0.035, 1.5); put(x + s * 3.8, 0, y + o * 0.8).box("paint", PALE, 0, -0.02, 0, 1.5, 0.035, 0.4); } }
  // Buildings
  BUILDINGS.forEach((o, i) => {
    const k = put(o.x + o.w / 2, 0, o.y + o.h / 2), shade = [PALE, "#d8d8d8", "#c4c4c4"][i % 3];
    k.box("paint", i % 2 ? "#a2a2a2" : "#8f8f8f", 0, -0.1, 0, o.w, o.z + 0.1, o.h).box("paint", shade, 0, o.z, 0, o.w, 0.015, o.h);
    for (const s of [-1, 1]) k.box("paint", PALE, 0, o.z, s * (o.h / 2 - 0.1), o.w, 0.28, 0.2).box("paint", PALE, s * (o.w / 2 - 0.1), o.z, 0, 0.2, 0.28, o.h);
    if (o === TOWER) {
      for (const [ry, d] of [[0, o.h / 2], [Math.PI, o.h / 2], [HALF, o.w / 2], [-HALF, o.w / 2]]) { const q = put(o.x + o.w / 2, 0, o.y + o.h / 2, ry); for (const x of [-1.2, 1.2]) q.box("paint", COAL, x, 9.6, d, 1.3, 3, 0.1).add("paint", COAL, cyl(0.65, 0.65, 0.1, 20), x, 12.6, d, HALF).box("paint", PALE, x, 9.4, d + 0.08, 1.7, 0.18, 0.25); q.box("paint", PALE, 0, 8.6, d, o.w + 0.3, 0.3, 0.3).box("paint", PALE, 0, 14.1, d, o.w + 0.3, 0.35, 0.35).add("paint", COAL, cyl(1.15, 1.15, 0.12, 28), 0, 6.4, d, HALF).add("paint", PALE, new THREE.TorusGeometry(1.2, 0.12, 8, 30), 0, 6.4, d + 0.05); }
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(o.x + 3 + x * 2.7, 15, o.y + 3 + z * 2.7).box("paint", MID, 0, 0, 0, 0.55, 0.5, 0.55).add("paint", PALE, new THREE.ConeGeometry(0.4, 1.0, 4), 0, 0.95, 0, 0, 0.785);
    } else if (o === CHURCH) {
      for (const [ry, d, len] of [[0, o.h / 2, o.w], [Math.PI, o.h / 2, o.w], [-HALF, o.w / 2, o.h]]) { const q = put(o.x + o.w / 2, 0, o.y + o.h / 2, ry), n = Math.floor(len / 2.6); for (let j = 0; j < n; j++) { const x = (j - (n - 1) / 2) * 2.6; q.box("paint", COAL, x, 1.6, d, 1.1, 2.9, 0.08).add("paint", COAL, cyl(0.55, 0.55, 0.08, 20), x, 4.5, d, HALF).box("paint", PALE, x, 1.6, d + 0.03, 0.08, 3.3, 0.08).box("paint", PALE, x + 1.3, 0, d + 0.1, 0.4, 6.4, 0.5); } }
    } else {
      windows(put, o.x, o.y, o.w, o.h, o.z, i * 13);
      // A door, an awning, and an iron fire escape on some
      const q = put(o.x + o.w / 2, 0, o.y + o.h); q.box("paint", COAL, -o.w / 4, 0, 0.03, 1.1, 2.1, 0.06).box("paint", PALE, -o.w / 4, 2.1, 0.2, 1.5, 0.1, 0.45);
      if (i % 3 === 1) for (let r = 0; r * 2.3 + 2.6 < o.z; r++) { const y = 2.6 + r * 2.3, x = o.w / 4; q.box("metal", DARK, x, y, 0.42, 2.6, 0.06, 0.8); for (let j = 0; j < 9; j++) q.box("metal", DARK, x - 1.28 + j * 0.32, y, 0.8, 0.03, 0.75, 0.03); q.box("metal", DARK, x, y + 0.72, 0.8, 2.6, 0.04, 0.04).add("metal", DARK, new THREE.BoxGeometry(2.6, 0.06, 0.4), x, y + 1.15, 0.4, 0, 0, r % 2 ? 0.9 : -0.9); }
    }
  });
  // The rest of the city, out of reach
  for (let i = 0; i < 74; i++) {
    const a = hash(i, 3), side = i % 4, d = 9 + hash(i, 5) * 34, w = 8 + hash(i, 6) * 9, h = 8 + hash(i, 7) * 9, z = 7 + hash(i, 8) * 20 * Math.min(1, d / 20 + 0.3);
    const x = side === 0 ? a * (W + 60) - 30 : side === 1 ? a * (W + 60) - 30 : side === 2 ? -d - w / 2 : W + d + w / 2, y = side === 0 ? -d - h / 2 : side === 1 ? H + d + h / 2 + 14 : a * H;
    put(x, 0, y).box("paint", "#9a9a9a", 0, 0, 0, w, z, h).box("paint", PALE, 0, z, 0, w + 0.2, 0.3, h + 0.2); if (d < 26) windows(put, x - w / 2, y - h / 2, w, h, z, i);
  }
  for (const p of props) {
    const k = put(p.x + p.w / 2, p.z, p.y + p.h / 2), r = hash(p.x, p.y);
    switch (p.kind) {
      case "tank": for (const x of [-1, 1]) for (const z of [-1, 1]) k.bar("metal", DARK, [x * 1.1, 0, z * 1.1], [x * 0.95, 1.4, z * 0.95], 0.07, 6); k.box("metal", DARK, 0, 1.3, 0, 2.7, 0.12, 2.7).add("paint", MID, cyl(1.35, 1.35, 2.0, 22), 0, 2.4, 0); for (const y of [1.6, 2.3, 3.0]) k.add("metal", COAL, cyl(1.38, 1.38, 0.06, 22), 0, y, 0); k.add("paint", PALE, cyl(0.9, 1.5, 0.6, 22), 0, 3.7, 0); break;
      case "shed": k.box("paint", MID, 0, 0, 0, 2.8, 2.15, 1.8).box("paint", PALE, 0, 2.15, 0, 3, 0.14, 2).box("paint", COAL, -0.5, 0, 0.91, 0.9, 1.75, 0.04).box("paint", PALE, 0.8, 1.2, 0.92, 0.3, 0.3, 0.06); break;
      case "vent": k.box("metal", MID, 0, 0, 0, 1.9, 0.8, 0.95).box("metal", COAL, -0.45, 0.12, 0.48, 0.8, 0.55, 0.03); for (let j = 0; j < 5; j++) k.box("metal", PALE, -0.45, 0.18 + j * 0.1, 0.5, 0.8, 0.02, 0.03); k.add("metal", COAL, cyl(0.34, 0.34, 0.05, 18), 0.45, 0.82, 0).box("metal", PALE, 0.45, 0.84, 0, 0.62, 0.03, 0.07); break;
      case "chimney": k.box("paint", GREY, 0, 0, 0, 0.85, 1.25, 0.85).box("paint", PALE, 0, 1.25, 0, 1, 0.14, 1).add("paint", COAL, cyl(0.16, 0.2, 0.4, 10), 0.18, 1.55, 0).add("paint", COAL, cyl(0.16, 0.2, 0.3, 10), -0.2, 1.5, 0.1); break;
      case "billboard": for (const x of [-2.4, 0, 2.4]) k.bar("metal", DARK, [x, 0, 0.4], [x, 1.2, 0], 0.06, 6).bar("metal", DARK, [x, 0, -0.6], [x, 2.6, -0.05], 0.05, 6); k.box("paint", PALE, 0, 1.1, 0, 5.8, 2.6, 0.12).box("paint", COAL, 0, 1.25, 0.07, 5.5, 2.3, 0.02); for (let j = 0; j < 3; j++) k.box("paint", PALE, -0.4 + (j % 2) * 0.5, 1.6 + j * 0.6, 0.09, 3.6 - j * 0.7, 0.34, 0.02); break;
      case "car": { const l = p.w > p.h, q = put(p.x + p.w / 2, 0, p.y + p.h / 2, l ? 0 : HALF), body = r > 0.5 ? PALE : GREY; q.block("paint", body, 0, 0.28, 0, 3.9, 0.52, 1.7, 0.14).block("paint", body, -0.2, 0.75, 0, 2.1, 0.55, 1.5, 0.16).block("paint", COAL, -0.2, 0.84, 0, 2.16, 0.34, 1.53, 0.08); for (const x of [-1.2, 1.2]) for (const z of [-0.8, 0.8]) q.add("rubber", COAL, cyl(0.33, 0.33, 0.2, 16), x, 0.33, z, HALF).add("metal", PALE, cyl(0.16, 0.16, 0.22, 10), x, 0.33, z, HALF); q.box("paint", PALE, 1.95, 0.5, 0, 0.04, 0.14, 1.3); break; }
      case "bin": k.box("metal", GREY, 0, 0.08, 0, 0.95, 0.95, 0.95).box("metal", PALE, 0, 1.03, 0, 1.02, 0.12, 1.02); break;
      case "bench": k.box("wood", PALE, 0, 0.42, 0, 1.8, 0.08, 0.5).box("wood", PALE, 0, 0.62, -0.25, 1.8, 0.3, 0.06); for (const x of [-0.7, 0.7]) k.box("metal", COAL, x, 0, 0, 0.08, 0.42, 0.45); break;
      case "tree": k.add("wood", DARK, cyl(0.1, 0.17, 2.4, 8), 0, 1.2, 0); for (let j = 0; j < 9; j++) { const a = j * 2.4, q = 0.5 + (j % 3) * 0.45; k.bar("wood", DARK, [0, 1.5 + (j % 3) * 0.4, 0], [Math.cos(a) * q * 1.6, 2.6 + (j % 4) * 0.45, Math.sin(a) * q * 1.6], 0.035, 5); } break;
    }
  }
  for (const [x, y] of LAMPS) put(x, 0, y).add("metal", DARK, cyl(0.06, 0.1, 4.8, 8), 0, 2.4, 0).add("metal", DARK, cyl(0.2, 0.24, 0.4, 10), 0, 0.2, 0).box("metal", DARK, 0, 4.75, 0, 0.9, 0.08, 0.08).add("metal", PALE, ball(0.17), 0.42, 4.62, 0).add("metal", PALE, ball(0.17), -0.42, 4.62, 0);
  // Cables over the streets, each with a pulley that the wire can bite
  for (const [ax, ay, bx, by, z] of CABLES) {
    const flat = ax !== bx, mx = (ax + bx) / 2, my = (ay + by) / 2, k = put(mx, 0, my), ends = [[ax - (flat ? 0.5 : 0), ay - (flat ? 0 : 0.5)], [bx + (flat ? 0.5 : 0), by + (flat ? 0 : 0.5)]];
    for (const [x, y] of ends) { const g = height[at(Math.floor(x), Math.floor(y))]; if (g < z) k.box("metal", DARK, x - mx, g, y - my, 0.14, z - g + 0.3, 0.14); k.bar("metal", PALE, [x - mx, z + 0.2, y - my], [0, z, 0], 0.035, 5); }
    k.add("metal", PALE, cyl(0.26, 0.26, 0.12, 16), 0, z - 0.15, 0, flat ? 0 : HALF, 0, flat ? HALF : 0);
  }
  return c.build();
}

/** The getaway car. It points along x. */
export function makeCar() {
  const k = new KitOf(0); k.block("paint", PALE, 0, 0.3, 0, 4.3, 0.5, 1.9, 0.14).block("paint", MID, -0.2, 0.75, 0, 2.3, 0.6, 1.65, 0.16).block("paint", COAL, -0.2, 0.86, 0, 2.36, 0.34, 1.68, 0.08);
  for (const x of [-1.35, 1.35]) for (const z of [-0.92, 0.92]) k.add("rubber", COAL, cyl(0.36, 0.36, 0.24, 16), x, 0.36, z, HALF);
  return k.build();
}
export function makeBomb() {
  const k = new KitOf(0); k.box("paint", MID, 0, 0, 0, 0.9, 0.6, 0.6); for (const z of [-0.16, 0, 0.16]) k.add("paint", PALE, cyl(0.08, 0.08, 0.7, 10), 0, 0.7, z, 0, 0, HALF);
  return k.box("glow", "#ff3a20", 0.3, 0.62, 0, 0.12, 0.2, 0.34).build();
}
/** The Silence: horns on every side that shout the opposite of every sound. */
export function makeMachine() {
  const k = new KitOf(0); k.add("metal", DARK, cyl(0.8, 1.0, 0.5, 16), 0, 0.25, 0).add("metal", MID, cyl(0.42, 0.55, 1.7, 14), 0, 1.3, 0).add("metal", PALE, ball(0.45), 0, 2.3, 0);
  for (let i = 0; i < 4; i++) k.place(0, 0, 0, i * HALF).add("metal", PALE, new THREE.CylinderGeometry(0.62, 0.12, 0.9, 16, 1, true), 0.85, 1.7, 0, 0, 0, -HALF).add("metal", COAL, ball(0.16), 0.75, 1.7, 0);
  return k.build();
}

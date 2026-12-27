// Everyone and everything that moves. All of them face +x, like the rules do.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ECHO } from "./look.ts";
import { Kit, ball, cyl, pill, ring } from "./kit.ts";

const HALF = Math.PI / 2;
const joint = (parent: THREE.Object3D, x: number, y: number, z: number, kit?: Kit) => { const g = new THREE.Group(); g.position.set(x, y, z); if (kit) g.add(...kit.build().children); parent.add(g); return g; };

function label(text: string, w: number, h: number, ink: string, back?: string) {
  const c = document.createElement("canvas"); c.width = 256; c.height = Math.round((256 * h) / w);
  const g = c.getContext("2d")!; if (back) { g.fillStyle = back; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${c.height * 0.86}px "Arial Narrow", Impact, sans-serif`; g.fillText(text, c.width / 2, c.height * 0.54, c.width * 0.94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
}

// ------------------------------------------------------------------ people ---
export type Gait = "leap" | "flip" | "tap" | "idle" | "sneak" | "walk" | "run";
type Look = { suit: string; trim: string; skin: string; hair: string; top: "cap" | "tuft" | "bald" | "mop" | "beard"; size?: number; ghost?: boolean };
export const HERO: Look = { suit: "#ff7a1a", trim: "#e25a08", skin: "#f2b48a", hair: "#4a2b1a", top: "tuft" };
/** The others wear blue, so you never lose yourself in the crowd. */
export const inmateLook = (i: number): Look => ({ suit: i % 2 ? "#6f9bee" : "#7fa9f5", trim: "#4a72c8", skin: ["#f2b48a", "#8d5a3c", "#ffd3ae", "#c68458", "#6e4530"][i % 5], hair: ["#2c1d18", "#7a4a26", "#e0b04a", "#1d1a24", "#a83e22"][(i * 3) % 5], top: (["cap", "mop", "bald", "beard", "tuft"] as const)[(i * 7) % 5], size: 0.94 + ((i * 37) % 13) / 100 });

// A pose is a list of numbers, so any pose can melt into any other.
export const N = { hip: 0, lean: 1, twist: 2, side: 3, headY: 4, headZ: 5, headX: 6, lz: 7, lx: 8, le: 9, rz: 10, rx: 11, re: 12, lt: 13, lk: 14, rt: 15, rk: 16, up: 17 };
export const STAND = [0.56, 0, 0, 0, 0, 0, 0, 0.05, 0.16, 0.25, 0.05, 0.16, 0.25, 0, 0, 0, 0, 0];

export function target(act: string, t: number, phase: number): number[] {
  const p = STAND.slice(), s = Math.sin, set = (o: Partial<Record<keyof typeof N, number>>) => { for (const k in o) p[N[k as keyof typeof N]] = o[k as keyof typeof N]!; };
  const breath = s(t * 2.4); p[N.hip] += breath * 0.012; p[N.lx] += breath * 0.03; p[N.rx] += breath * 0.03;
  const sit = () => set({ hip: 0.5, lt: 1.45, rt: 1.45, lk: 1.4, rk: 1.4 });
  switch (act) {
    case "idle": { // breathe, look round, scratch, stretch, tap a foot
      const q = t % 17, sway = s(t * 1.2); set({ side: sway * 0.04, lt: -sway * 0.03, rt: -sway * 0.03 });
      if (q < 4.5) set({ headY: s(q * 1.4) * 0.85, headZ: 0.03 });
      else if (q < 7.5) set({ rz: 2.5, rx: 0.35, re: 1.25 + s(t * 17) * 0.22, headX: 0.16, headY: 0.3 });
      else if (q < 10) set({ lz: 2.9, rz: 2.9, lx: 0.35, rx: 0.35, le: 0.15, re: 0.15, lean: -0.16, headZ: 0.3, hip: 0.6 });
      else if (q < 14) set({ lz: -0.1, rz: -0.1, lx: 0.75, rx: 0.75, le: 1.7, re: 1.7, rt: 0.22, rk: 0.06 + Math.max(0, s(t * 9)) * 0.12, headY: s(q) * 0.3, headX: s(t * 4.5) * 0.06 });
      else set({ hip: 0.56 + Math.abs(s(t * 6)) * 0.05, lz: s(t * 6) * 0.5, rz: -s(t * 6) * 0.5, le: 0.9, re: 0.9, twist: s(t * 6) * 0.2 });
      break;
    }
    case "leap": set({ hip: 0.6, lean: 0.25, lz: 2.2, rz: 1.9, lx: 0.5, rx: 0.5, le: 0.4, re: 0.4, lt: 1.2, lk: 1.5, rt: -0.4, rk: 0.6, headZ: 0.1 }); break;
    case "flip": set({ hip: 0.75, lean: 0.7, lz: 1.3, rz: 1.3, le: 1.2, re: 1.2, lt: 1.7, rt: 1.7, lk: 1.9, rk: 1.9, headZ: -0.3 }); break;
    case "tap": set({ hip: 0.46, lean: 0.4, rz: 1.0, re: 0.15, lz: -0.5, lx: 0.5, lt: 0.7, lk: 0.9, rt: -0.2, rk: 0.5, headY: 0.4 }); break;
    case "sneak": { const a = s(phase); set({ hip: 0.4, lean: 0.6, headZ: 0.5, headY: s(t * 1.7) * 0.35, lz: 1.15 + a * 0.2, rz: 1.15 - a * 0.2, le: 1.2, re: 1.2, lx: 0.25, rx: 0.25, lt: 0.75 + a * 0.4, rt: 0.75 - a * 0.4, lk: 1.35 + Math.max(0, Math.cos(phase)) * 0.4, rk: 1.35 + Math.max(0, -Math.cos(phase)) * 0.4 }); break; }
    case "walk": { const a = s(phase), c = Math.cos(phase); set({ hip: 0.54 + Math.abs(c) * 0.03, lean: 0.06, side: a * 0.07, twist: a * 0.16, lz: -a * 0.65, rz: a * 0.65, le: 0.4, re: 0.4, lt: a * 0.62, rt: -a * 0.62, lk: Math.max(0, c) * 0.8, rk: Math.max(0, -c) * 0.8, headX: -a * 0.06 }); break; }
    case "run": { const a = s(phase), c = Math.cos(phase); set({ hip: 0.55 + Math.abs(a) * 0.12, lean: 0.34, twist: a * 0.3, headZ: 0.22, lz: -a * 1.2, rz: a * 1.2, le: 1.6, re: 1.6, lt: 0.2 + a * 1.05, rt: 0.2 - a * 1.05, lk: 0.3 + Math.max(0, c) * 1.4, rk: 0.3 + Math.max(0, -c) * 1.4 }); break; }
    case "sleep": set({ hip: 0, lz: 0.5, rz: 0.1, le: 1.5, lx: 0.2, headY: 0.35, lt: 0.08, up: breath * 0.02 }); break;
    case "sit": sit(); set({ lz: 0.7, rz: 0.7, le: 0.7, re: 0.7, headY: s(t * 0.7) * 0.7, headZ: -0.1 + s(t * 1.4) * 0.06, lean: 0.12, side: s(t * 0.9) * 0.05 }); break;
    case "eat": { sit(); const m = Math.max(0, s(t * 1.8)); set({ lean: 0.2 + m * 0.1, rz: 0.9 + m * 0.75, re: 0.8 + m * 1.2, lz: 0.9, le: 0.7, headZ: -0.18 + s(t * 11) * 0.03 }); break; }
    case "pushup": { const d = 0.5 + 0.5 * s(t * 3.4); set({ hip: 0.2 + d * 0.12, lz: 1.5, rz: 1.5, le: 1.3 - d * 1.2, re: 1.3 - d * 1.2, lx: 0.35, rx: 0.35, headZ: 0.45, lean: 0 }); break; }
    case "wave": set({ rz: 2.7, rx: 0.5 + s(t * 9) * 0.35, re: 0.35, headX: s(t * 3) * 0.12, hip: 0.56 + Math.abs(s(t * 4.5)) * 0.03 }); break;
    case "chat": { const g = Math.max(0, s(t * 0.9)); set({ rz: 0.4 + g * (0.7 + s(t * 7) * 0.25), re: 1.1, lz: 0.3 + g * (0.4 + s(t * 6 + 1) * 0.25), le: 0.9, headZ: s(t * 4.3) * 0.09 * g, headX: s(t * 1.1) * 0.12, side: s(t * 1.3) * 0.05 }); break; }
    case "lift": { const d = 0.5 + 0.5 * s(t * 2.3); set({ hip: 0.5 + d * 0.06, lz: 1.3 + d * 1.6, rz: 1.3 + d * 1.6, le: 1.5 - d * 1.35, re: 1.5 - d * 1.35, lt: 0.3 * (1 - d), rt: 0.3 * (1 - d), lk: 0.5 * (1 - d), rk: 0.5 * (1 - d), lx: 0.3, rx: 0.3, headZ: d * 0.2 }); break; }
    case "dribble": { const d = 0.5 + 0.5 * Math.cos(t * 9); set({ hip: 0.5, lean: 0.22, lt: 0.35, rt: 0.35, lk: 0.6, rk: 0.6, rz: 0.75 + d * 0.5, re: 0.7, lz: 0.3, lx: 0.5, headZ: 0.1, headY: s(t * 1.1) * 0.5 }); break; }
    case "cheer": { const d = Math.abs(s(t * 5)); set({ up: d * 0.2, lz: 2.7 + s(t * 10) * 0.25, rz: 2.7 - s(t * 10) * 0.25, lx: 0.45, rx: 0.45, le: 0.2, re: 0.2, lk: (1 - d) * 0.5, rk: (1 - d) * 0.5, lt: (1 - d) * 0.25, rt: (1 - d) * 0.25 }); break; }
    case "stretch": { const d = s(t * 1.5); set({ side: d * 0.38, lz: 2.9, rz: 2.9, lx: 0.2, rx: 0.2, le: 0.3, re: 0.3, headX: d * 0.15 }); break; }
    case "sweep": { const d = s(t * 2.8); set({ lean: 0.2, twist: d * 0.4, lz: 0.9, rz: 0.75, le: 0.6, re: 0.9, lx: -0.1, rx: -0.1, headZ: -0.15 }); break; }
    case "pet": set({ lean: 0.2, rz: 1.35 + s(t * 4) * 0.2, re: 0.25, headX: 0.12, headZ: -0.08, hip: 0.55 }); break;
  }
  return p;
}

/** A chunky cartoon prisoner, about as wide as a barrel and mostly head. */
export function makePerson(look: Look, prop = "") {
  const root = new THREE.Group(), O = look.ghost ? 0 : 0.028, kit = () => new Kit(O), { suit, trim, skin, hair } = look, shoe = "#39427a";
  const hips = joint(root, 0, 0.56, 0), body = joint(hips, 0, 0, 0, kit().add("cloth", suit, pill(0.255, 0.26, 18), 0, 0.27, 0).add("cloth", trim, cyl(0.266, 0.266, 0.07, 20), 0, 0.12, 0).add("cloth", trim, cyl(0.15, 0.2, 0.08, 16), 0, 0.51, 0));
  if (!look.ghost) { const n = new Kit(0).block("paint", "#fff7ea", -0.235, 0.24, 0, 0.05, 0.17, 0.27, 0.02).block("paint", "#fff7ea", 0.235, 0.33, 0.1, 0.05, 0.08, 0.12, 0.02); for (let i = 0; i < 3; i++) n.box("paint", "#2c325c", -0.262, 0.28, -0.075 + i * 0.075, 0.008, 0.09, 0.035); body.add(...n.build().children); }
  const f = kit().add("skin", skin, ball(0.315, 1, 0.96, 1, 26), 0, 0.27, 0).add("skin", skin, ball(0.062), 0.32, 0.235, 0);
  for (const s of [-1, 1]) f.add("skin", skin, ball(0.075, 0.7, 1, 0.7), -0.01, 0.25, s * 0.315);
  const face = new Kit(0); for (const s of [-1, 1]) face.add("paint", hair, new RoundedBoxGeometry(0.03, 0.028, 0.105, 2, 0.012), 0.29, 0.415, s * 0.115, s * 0.16).add("skin", "#ff9d86", ball(0.05, 0.3, 0.7, 1, 10), 0.262, 0.185, s * 0.17);
  face.add("paint", "#7a2f2f", new THREE.TorusGeometry(0.075, 0.014, 6, 14, Math.PI).rotateY(HALF).rotateX(Math.PI), 0.292, 0.165, 0);
  if (look.top === "tuft") { f.add("fur", hair, new THREE.SphereGeometry(0.328, 24, 12, 0, 6.3, 0, 1.25), -0.03, 0.285, 0, 0, 0, 0.45); for (const [x, y, z, r] of [[0.13, 0.57, 0, -0.5], [0.04, 0.61, 0.06, -0.15], [0.03, 0.6, -0.07, -0.2]]) f.add("fur", hair, new THREE.ConeGeometry(0.065, 0.2, 8), x, y, z, 0, 0, r); }
  else if (look.top === "mop") { f.add("fur", hair, new THREE.SphereGeometry(0.328, 20, 10, 0, 6.3, 0, 1.3), -0.03, 0.29, 0, 0, 0, 0.3); for (let i = 0; i < 9; i++) f.add("fur", hair, ball(0.13, 1, 0.8, 1, 10), Math.cos(i * 0.7) * 0.2 - 0.07, 0.47 + (i % 2) * 0.04, Math.sin(i * 0.7) * 0.22); }
  else if (look.top === "cap") f.add("cloth", look.trim, new THREE.SphereGeometry(0.335, 24, 10, 0, 6.3, 0, 1.3), -0.02, 0.3, 0, 0, 0, 0.12).add("cloth", "#ffffff", new THREE.TorusGeometry(0.32, 0.035, 8, 26).rotateX(HALF), -0.01, 0.385, 0, 0, 0, 0.12);
  else if (look.top === "beard") f.add("fur", hair, ball(0.27, 0.75, 0.62, 1.02, 16), 0.09, 0.09, 0).add("fur", hair, new THREE.SphereGeometry(0.325, 20, 10, 0, 6.3, 0, 1), -0.03, 0.28, 0, 0, 0, 0.5);
  const head = joint(body, 0.02, 0.52, 0, f); head.add(...face.build().children);
  const eyes = joint(head, 0, 0.29, 0, new Kit(0).add("paint", "#ffffff", ball(0.09, 0.55, 1.1, 0.9, 14), 0.268, 0, 0.115).add("paint", "#ffffff", ball(0.09, 0.55, 1.1, 0.9, 14), 0.268, 0, -0.115).add("paint", "#1a1f3d", ball(0.045, 0.6, 1.15, 1, 12), 0.308, 0, 0.105).add("paint", "#1a1f3d", ball(0.045, 0.6, 1.15, 1, 12), 0.308, 0, -0.105));
  const blind = ECHO && look === HERO;
  if (blind) { // a strip of bedsheet over the eyes, tied at the back
    const b = new Kit(0).add("cloth", "#ffffff", cyl(0.328, 0.328, 0.13, 26), 0, 0.29, 0); for (const s of [-1, 1]) b.add("cloth", "#ffffff", new THREE.BoxGeometry(0.34, 0.07, 0.025), -0.44, 0.24, s * 0.06, 0, s * 0.3, 0.35 + s * 0.12);
    eyes.visible = false; head.add(...b.build().children);
  }
  const arm = (s: number) => { const up = joint(body, 0, 0.42, s * 0.265, kit().add("cloth", suit, pill(0.083, 0.13), 0, -0.1, 0)); const fore = joint(up, 0, -0.21, 0, kit().add("cloth", suit, pill(0.075, 0.06), 0, -0.05, 0).add("cloth", trim, cyl(0.088, 0.088, 0.04, 12), 0, -0.12, 0).add("skin", skin, ball(0.092, 1, 1.05, 0.85, 12), 0, -0.2, 0).add("skin", skin, ball(0.035, 1, 1, 1, 8), 0.07, -0.17, 0)); return { up, fore, s }; };
  const leg = (s: number) => { const up = joint(hips, 0, 0.0, s * 0.125, kit().add("cloth", suit, pill(0.112, 0.1), 0, -0.1, 0)); const k = kit().add("cloth", suit, pill(0.1, 0.06), 0, -0.08, 0).add("cloth", trim, cyl(0.115, 0.115, 0.04, 12), 0, -0.165, 0).add("rubber", shoe, ball(0.13, 1.35, 0.72, 0.95, 14), 0.045, -0.235, 0).box("rubber", "#ffffff", 0.045, -0.318, 0, 0.3, 0.035, 0.2); if (look === HERO && s > 0) k.add("metal", "#2c325c", ring(0.12, 0.03, 16), 0, -0.14, 0, HALF).add("glow", "#ff2f45", ball(0.03, 1, 1, 1, 8), 0.03, -0.14, 0.15); return { up, shin: joint(up, 0, -0.24, 0, k), s }; };
  const L = arm(1), R = arm(-1), LL = leg(1), RL = leg(-1);
  if (blind) joint(R.fore, 0.03, -0.2, 0, kit().add("metal", "#ffffff", cyl(0.02, 0.026, 1.05, 8), 0.2, -0.34, 0, 0, 0, 0.5).add("paint", "#ff3b2a", cyl(0.03, 0.03, 0.16, 8), 0.4, -0.7, 0, 0, 0, 0.5));
  let ballMesh: THREE.Group | null = null;
  if (prop === "lift") joint(R.fore, 0, -0.24, 0.27, kit().add("metal", "#c9d4f5", cyl(0.025, 0.025, 1.5, 8), 0, 0, 0, HALF).add("rubber", "#ea5a4a", cyl(0.2, 0.2, 0.09, 18), 0, 0, 0.62, HALF).add("rubber", "#ea5a4a", cyl(0.2, 0.2, 0.09, 18), 0, 0, -0.62, HALF));
  if (prop === "sweep") { const b = joint(body, 0.38, 0.1, 0, kit().add("wood", "#c58a55", cyl(0.025, 0.025, 1.15, 8), 0, 0.0, 0).block("wood", "#ffc233", 0, -0.68, 0, 0.12, 0.16, 0.42, 0.03)); b.rotation.z = 0.35; }
  if (prop === "eat") joint(R.fore, 0.05, -0.24, 0, new Kit(0).add("metal", "#dfe7ff", cyl(0.012, 0.012, 0.2, 6), 0.04, -0.02, 0, 0, 0, HALF).add("metal", "#dfe7ff", ball(0.035, 1, 0.4, 0.8, 8), 0.15, -0.02, 0));
  if (prop === "dribble") ballMesh = joint(root, 0.45, 0.16, -0.25, kit().add("rubber", "#ff8a3c", ball(0.15, 1, 1, 1, 16)));
  if (look.ghost) { const m = new THREE.MeshBasicMaterial({ color: "#5fd4ff", transparent: true, opacity: 0.5, depthWrite: false }); root.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = m; o.castShadow = false; } }); }
  const size = (look.size ?? 1) * 1.12; root.scale.setScalar(size);
  const now = STAND.slice(); let phase = 0, still = 0, last = "";
  return {
    root, get phase() { return phase; },
    pose(act: string, speed: number, dt: number, t: number, spin = 0) {
      phase += (dt * speed * Math.PI) / (act === "run" ? 1.35 : act === "sneak" ? 0.55 : 0.72);
      still = act === last ? still + dt : 0; last = act;
      const to = target(act, act === "idle" ? still + 1 : t, phase), k = 1 - Math.exp(-dt * (act === "run" || act === "walk" ? 18 : 9)); for (let i = 0; i < now.length; i++) now[i] += (to[i] - now[i]) * k;
      const g = (i: number) => now[i];
      if (act === "sleep") { root.position.y = (0.52 + g(N.up)) * 1; body.position.set(0, 0, 0); hips.position.y = -0.1; hips.rotation.set(0, 0, HALF); }
      else if (act === "pushup") { root.position.y = 0; hips.position.y = g(N.hip); hips.rotation.set(0, 0, -HALF + 0.12); }
      else { root.position.y = g(N.up); hips.position.y = g(N.hip); hips.rotation.set(g(N.side) * 0.4, 0, 0); body.rotation.set(g(N.side), g(N.twist), -g(N.lean)); if (spin) hips.rotation.z = -spin; }
      head.rotation.set(g(N.headX), g(N.headY), g(N.headZ));
      const b = t % 3.7; eyes.scale.y = act === "sleep" ? 0.12 : b < 0.13 ? 0.1 : 1;
      L.up.rotation.set(-g(N.lx), 0, g(N.lz)); L.fore.rotation.z = g(N.le); R.up.rotation.set(g(N.rx), 0, g(N.rz)); R.fore.rotation.z = g(N.re);
      LL.up.rotation.z = g(N.lt); LL.shin.rotation.z = -g(N.lk); RL.up.rotation.z = g(N.rt); RL.shin.rotation.z = -g(N.rk);
      if (ballMesh) { ballMesh.position.y = 0.16 + Math.abs(Math.cos(t * 4.5)) * 0.42; ballMesh.rotation.z = -t * 4; }
    },
  };
}

// ------------------------------------------------------------------- guard ---
const EYE = { calm: new THREE.Color("#ffb02e").multiplyScalar(3), angry: new THREE.Color("#ff2238").multiplyScalar(4) };
/** `mark` is the colour of its stripes: the security level it works in. */
export function makeGuard(i: number, mark: string) {
  const armour = "#ffffff", dark = "#343c70", steel = "#a9b8e0";
  const root = new THREE.Group();
  const base = new Kit().block("metal", dark, 0, 0.18, 0, 0.62, 0.2, 0.34, 0.05).add("metal", steel, cyl(0.13, 0.2, 0.16, 14), 0, 0.45, 0).box("glow", mark, 0.315, 0.25, 0, 0.012, 0.05, 0.22);
  for (const s of [-1, 1]) {
    // A tracked foot on each side
    const z = s * 0.3; base.block("rubber", "#343c70", 0, 0.0, z, 0.86, 0.32, 0.19, 0.15).block("metal", armour, 0, 0.17, z, 0.6, 0.2, 0.23, 0.05).box("paint", mark, 0, 0.3, z + s * 0.116, 0.3, 0.04, 0.012);
    for (const x of [-0.27, 0, 0.27]) base.add("metal", steel, cyl(x ? 0.09 : 0.075, x ? 0.09 : 0.075, 0.21, 14), x, x ? 0.16 : 0.1, z, HALF).add("metal", dark, cyl(0.035, 0.035, 0.225, 8), x, x ? 0.16 : 0.1, z, HALF);
    for (let q = 0; q < 9; q++) base.box("rubber", "#5561a0", -0.36 + q * 0.09, -0.004, z, 0.035, 0.02, 0.2).box("rubber", "#5561a0", -0.3 + q * 0.075, 0.312, z, 0.03, 0.02, 0.2);
  }
  root.add(...base.build().children);
  const waist = joint(root, 0, 0.52, 0, new Kit().add("metal", steel, cyl(0.1, 0.1, 0.24, 12), 0, 0.1, 0).bar("metal", "#c7ced9", [0.13, -0.02, 0.09], [0.13, 0.24, 0.12], 0.026).bar("metal", "#c7ced9", [0.13, -0.02, -0.09], [0.13, 0.24, -0.12], 0.026).bar("rubber", dark, [-0.13, -0.02, 0], [-0.16, 0.24, 0], 0.035));
  const body = new Kit().block("metal", dark, 0, 0.18, 0, 0.4, 0.55, 0.56, 0.08)
    .block("paint", armour, 0.12, 0.34, 0.145, 0.24, 0.36, 0.27, 0.07).block("paint", armour, 0.12, 0.34, -0.145, 0.24, 0.36, 0.27, 0.07).block("paint", armour, 0.1, 0.2, 0, 0.24, 0.13, 0.4, 0.04)
    .add("metal", dark, cyl(0.075, 0.075, 0.03, 20), 0.245, 0.5, 0, 0, 0, HALF).add("glow", i % 3 === 1 ? "#6fb6ff" : "#ffb02e", ring(0.052, 0.014, 20), 0.265, 0.5, 0, 0, HALF)
    .box("paint", mark, 0.243, 0.61, 0.15, 0.012, 0.05, 0.2).box("paint", mark, 0.243, 0.61, -0.15, 0.012, 0.05, 0.2)
    .block("metal", "#525d9c", -0.26, 0.24, 0, 0.18, 0.46, 0.44, 0.05).add("metal", steel, cyl(0.06, 0.06, 0.38, 12), -0.37, 0.47, 0.11).add("metal", steel, cyl(0.06, 0.06, 0.38, 12), -0.37, 0.47, -0.11).add("glow", "#28e6ff", cyl(0.064, 0.064, 0.05, 12), -0.37, 0.52, 0.11).add("glow", "#28e6ff", cyl(0.064, 0.064, 0.05, 12), -0.37, 0.52, -0.11)
    .add("metal", steel, cyl(0.09, 0.12, 0.1, 14), 0.02, 0.77, 0).bar("metal", dark, [-0.3, 0.7, 0.18], [-0.36, 1.32, 0.2], 0.012, 6).add("glow", "#ff4b5e", ball(0.022, 1, 1, 1, 8), -0.36, 1.33, 0.2);
  for (let q = 0; q < 4; q++) body.box("metal", steel, 0.215, 0.24 + q * 0.022, 0, 0.02, 0.01, 0.3);
  const chest = joint(waist, 0, 0.12, 0, body);
  const num = label(`G-${String(i + 1).padStart(2, "0")}`, 0.3, 0.12, "#f2f4f8"); num.position.set(-0.2, 0.735, 0); num.rotation.set(-HALF, 0, HALF); num.position.y = 0.742; chest.add(num);
  const skull = new Kit().block("paint", armour, 0, 0.03, 0, 0.36, 0.2, 0.32, 0.08).block("metal", dark, 0.03, -0.03, 0, 0.34, 0.11, 0.29, 0.04).block("paint", armour, -0.02, 0.2, 0, 0.26, 0.05, 0.13, 0.02).block("metal", dark, 0.15, 0.06, 0, 0.08, 0.11, 0.3, 0.03);
  for (const s of [-1, 1]) skull.add("metal", steel, cyl(0.07, 0.07, 0.05, 14), -0.03, 0.12, s * 0.175, HALF).add("metal", dark, cyl(0.035, 0.035, 0.07, 10), -0.03, 0.12, s * 0.18, HALF).bar("metal", steel, [-0.03, 0.12, s * 0.2], [-0.12, 0.36, s * 0.21], 0.01, 6);
  const head = joint(chest, 0.04, 0.81, 0, skull);
  const eyeMat = new THREE.MeshBasicMaterial({ color: EYE.calm.clone() });
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.035, 0.25, 2, 0.008), eyeMat); visor.position.set(0.193, 0.125, 0); head.add(visor);
  const lens = new THREE.Mesh(ball(0.028, 0.5, 1, 1, 12), eyeMat); lens.position.set(0.2, 0.125, 0); head.add(lens);
  const beacon = new THREE.Mesh(cyl(0.045, 0.05, 0.06, 12), eyeMat); beacon.position.set(-0.06, 0.28, 0); head.add(beacon);
  const arms = [1, -1].map((s) => {
    const up = joint(chest, 0, 0.62, s * 0.36, new Kit().add("paint", armour, ball(0.15, 1.05, 0.9, 0.9), 0, 0.02, s * 0.02).box("paint", mark, 0, 0.08, s * 0.1, 0.2, 0.03, 0.09).add("metal", steel, cyl(0.055, 0.05, 0.3, 12), 0, -0.2, 0).bar("metal", "#c7ced9", [0.06, -0.08, 0], [0.055, -0.32, 0], 0.018));
    const f = new Kit().add("metal", dark, cyl(0.07, 0.07, 0.13, 14), 0, 0, 0, HALF).block("paint", armour, 0, -0.31, 0, 0.15, 0.24, 0.14, 0.04).box("glow", s > 0 ? "#28e6ff" : mark, 0.078, -0.24, 0, 0.008, 0.12, 0.02).add("metal", steel, cyl(0.05, 0.05, 0.05, 12), 0, -0.34, 0);
    if (s > 0) f.bar("rubber", dark, [0, -0.36, 0], [0.12, -0.4, 0], 0.028).bar("glow", "#58d8ff", [0.12, -0.4, 0], [0.48, -0.42, 0], 0.017).add("metal", steel, ring(0.032, 0.008, 12), 0.2, -0.405, 0, 0, HALF).add("metal", steel, ring(0.032, 0.008, 12), 0.36, -0.412, 0, 0, HALF); // shock baton
    for (const a of [0, 2.1, 4.2]) { const c = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05; f.bar("metal", steel, [c, -0.35, z], [c * 1.6, -0.43, z * 1.6], 0.014, 6).bar("metal", dark, [c * 1.6, -0.43, z * 1.6], [c * 0.6, -0.5, z * 0.6], 0.012, 6); }
    return { up, fore: joint(up, 0, -0.36, 0, f), s };
  });
  head.scale.setScalar(1.35); root.scale.setScalar(1.02);
  let hot = 0;
  return {
    root,
    pose(mode: string, moving: boolean, t: number, dt: number) {
      hot += ((mode === "patrol" ? 0 : mode === "look" ? 0.5 : 1) - hot) * Math.min(1, dt * 7);
      const q = t * (moving ? 7 : 1.6) + i;
      waist.rotation.z = -hot * 0.22 - (moving ? 0.05 : 0); waist.position.y = 0.52 + Math.sin(q * 2) * (moving ? 0.008 : 0.004);
      head.rotation.y = Math.sin(t * 1.1 + i * 2) * 0.35 * (1 - hot); head.rotation.z = hot * 0.15;
      for (const a of arms) { a.up.rotation.set(-a.s * 0.12, 0, Math.sin(q) * a.s * (moving ? 0.16 : 0.04) + hot * (a.s > 0 ? 1.1 : 0.7)); a.fore.rotation.z = 0.45 + hot * 0.6; }
      eyeMat.color.copy(mode === "patrol" ? EYE.calm : EYE.angry).multiplyScalar(mode === "chase" ? 0.7 + 0.5 * Math.sin(t * 16) : 1);
    },
  };
}

// ------------------------------------------------------------------ drones ---
const disc = new THREE.MeshBasicMaterial({ color: "#a9bbd6", transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
export function makeDrone(cargo = false) {
  const root = new THREE.Group(), shell = cargo ? "#e9a92c" : "#5f6db0", edge = cargo ? "#f1f4f8" : "#a9b8e0";
  const k = new Kit().block("paint", shell, 0, -0.1, 0, 0.62, 0.2, 0.36, 0.08).block("metal", "#343c70", 0.05, 0.07, 0, 0.36, 0.07, 0.26, 0.03).block("metal", edge, -0.2, 0.08, 0, 0.14, 0.05, 0.3, 0.02)
    .add("metal", "#2c325c", ball(0.1), 0.24, -0.12, 0).add("glow", cargo ? "#4be08a" : "#ff2f45", ball(0.045, 1, 1, 1, 12), 0.325, -0.14, 0).box("glow", cargo ? "#4be08a" : "#ff2f45", 0.05, 0.145, 0, 0.2, 0.01, 0.03);
  const rotors: THREE.Group[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const x = a * 0.46, z = b * 0.42;
    k.bar("metal", edge, [a * 0.2, 0, b * 0.12], [x, 0.03, z], 0.03).add("paint", shell, new THREE.TorusGeometry(0.27, 0.035, 8, 28).scale(1, 1, 1.9), x, 0.05, z, HALF).add("metal", "#343c70", cyl(0.045, 0.06, 0.12, 12), x, 0.03, z).add("glow", a > 0 ? "#4be08a" : "#ff4b5e", ball(0.02, 1, 1, 1, 8), x + a * 0.29, 0.05, z);
    const r = joint(root, x, 0.1, z, new Kit().box("metal", "#c7ced9", 0, 0, 0, 0.48, 0.008, 0.035).box("metal", "#c7ced9", 0, 0, 0, 0.035, 0.008, 0.48)); r.add(new THREE.Mesh(new THREE.CircleGeometry(0.245, 24).rotateX(-HALF), disc)); rotors.push(r);
  }
  for (const b of [-1, 1]) k.bar("metal", edge, [-0.2, -0.26, b * 0.16], [0.2, -0.26, b * 0.16], 0.014, 6).bar("metal", edge, [-0.12, -0.26, b * 0.16], [-0.1, -0.08, b * 0.12], 0.012, 6).bar("metal", edge, [0.12, -0.26, b * 0.16], [0.1, -0.08, b * 0.12], 0.012, 6);
  if (cargo) k.block("paint", "#2f6f9e", 0, -0.33, 0, 0.36, 0.2, 0.28, 0.02).box("metal", "#343c70", 0, -0.25, 0, 0.37, 0.03, 0.29).box("glow", "#4be08a", 0, -0.13, 0, 0.3, 0.012, 0.2);
  root.add(...k.build().children);
  return { root, spin(t: number, on: number) { rotors.forEach((r, i) => (r.rotation.y = t * 38 * on * (i % 2 ? 1 : -1))); } };
}

// ---------------------------------------------------------- cameras & arms ---
export function makeCamera() {
  const root = new THREE.Group();
  const k = new Kit().block("paint", "#e8edf3", 0, -0.11, 0, 0.52, 0.22, 0.24, 0.05).block("metal", "#343c70", 0.26, -0.085, 0, 0.08, 0.17, 0.19, 0.03).block("paint", "#dfe7ff", 0.05, 0.1, 0, 0.68, 0.03, 0.3, 0.012).add("metal", "#343c70", cyl(0.08, 0.09, 0.14, 16), 0.34, 0, 0, 0, 0, HALF).box("paint", "#e9a92c", -0.1, -0.03, 0.121, 0.2, 0.05, 0.006).add("metal", "#a9b8e0", cyl(0.07, 0.07, 0.16, 12), -0.05, -0.16, 0);
  root.add(...k.build().children); root.rotation.order = "YXZ";
  const mat = new THREE.MeshBasicMaterial({ color: "#ff3045" }), eye = new THREE.Mesh(ball(0.062, 0.4, 1, 1, 16), mat), rim = new THREE.Mesh(ring(0.075, 0.012, 20).rotateY(HALF), mat); eye.position.x = 0.41; rim.position.x = 0.41; root.add(eye, rim);
  return { root, mat };
}
export function makeArm() {
  const root = new THREE.Group(), A = "#e9762c", D = "#343c70", S = "#a9b8e0";
  const base = joint(root, 0, 0.4, 0, new Kit().add("paint", A, cyl(0.2, 0.26, 0.28, 18), 0, 0.12, 0).block("paint", A, 0, 0.2, 0, 0.22, 0.26, 0.3, 0.05));
  const upper = joint(base, 0, 0.38, 0, new Kit().add("metal", D, cyl(0.12, 0.12, 0.34, 18), 0, 0, 0, HALF).block("paint", A, 0, 0, 0, 0.17, 0.72, 0.16, 0.05).bar("metal", S, [-0.12, 0.05, 0], [-0.1, 0.6, 0], 0.025));
  const lower = joint(upper, 0, 0.72, 0, new Kit().add("metal", D, cyl(0.1, 0.1, 0.28, 18), 0, 0, 0, HALF).block("paint", A, 0, 0, 0, 0.13, 0.6, 0.13, 0.04).bar("rubber", D, [0.09, 0, 0.05], [0.08, 0.55, 0.05], 0.018));
  const hand = joint(lower, 0, 0.62, 0, new Kit().add("metal", D, cyl(0.07, 0.07, 0.18, 14), 0, 0, 0, HALF).add("metal", S, cyl(0.05, 0.06, 0.12, 12), 0, 0.09, 0).box("metal", S, 0.06, 0.14, 0, 0.02, 0.16, 0.05).box("metal", S, -0.06, 0.14, 0, 0.02, 0.16, 0.05).add("glow", "#ffb45c", ball(0.028, 1, 1, 1, 10), 0, 0.17, 0));
  const tip = new THREE.Object3D(); tip.position.y = 0.28; hand.add(tip);
  return { root, tip, pose(t: number, side: number) { const c = Math.sin(t); base.rotation.y = side + Math.sin(t * 0.5) * 0.9; upper.rotation.z = -0.55 - c * 0.18; lower.rotation.z = -1.25 + c * 0.3; hand.rotation.z = -1.2 - c * 0.12; } };
}

// -------------------------------------------------------------------- boat ---
export function makeBoat() {
  const s = new THREE.Shape(); s.moveTo(-1.45, -3.3); s.lineTo(1.45, -3.3); s.lineTo(1.5, 1.2); s.quadraticCurveTo(1.3, 3, 0, 4.1); s.quadraticCurveTo(-1.3, 3, -1.5, 1.2); s.closePath();
  const hull = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 }).rotateX(HALF);
  const k = new Kit().add("paint", "#28405c", hull, 0, 1, 0).add("paint", "#b0433a", hull.clone().scale(1.015, 0.22, 1.015), 0, 0.3, 0).add("wood", "#7a5f45", new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(HALF).scale(0.96, 1, 0.96), 0, 1.17, 0)
    .block("paint", "#e8edf3", 0, 1.15, -1.7, 1.9, 1.1, 1.8, 0.1).box("glass", "#8fdcff", 0, 1.65, -0.79, 1.7, 0.42, 0.03).box("glow", "#ffe2a8", 0, 1.68, -0.86, 1.5, 0.34, 0.02).block("paint", "#dfe7ff", 0, 2.25, -1.7, 2.1, 0.12, 2, 0.04).bar("metal", "#a9b8e0", [0, 2.3, -1.9], [0, 3.5, -1.9], 0.04).add("glow", "#ff4b5e", ball(0.09), 0, 3.52, -1.9).add("paint", "#b0433a", cyl(0.24, 0.28, 0.8, 16), 0.5, 2.7, -2.2).box("metal", "#a9b8e0", 0, 3.1, -1.9, 0.9, 0.08, 0.12);
  for (const [x, z, c] of [[-0.6, 0.5, "#c27a2c"], [0.55, 0.45, "#4a7f5c"], [0, 1.6, "#4c6a86"]] as const) k.block("paint", c, x, 1.15, z, 0.9, 0.7, 0.9, 0.04).box("metal", "#343c70", x, 1.45, z, 0.92, 0.06, 0.92);
  for (const x of [-1.4, 1.4]) { k.bar("metal", "#dfe5ee", [x, 1.6, -0.6], [x, 1.6, 1.4], 0.025); for (const z of [-0.6, 0.4, 1.4]) k.bar("metal", "#dfe5ee", [x, 1.1, z], [x, 1.6, z], 0.02); for (const z of [-2, 0, 1]) k.add("rubber", "#343c70", ring(0.2, 0.08, 14), x * 1.09, 0.7, z, 0, HALF); }
  const g = k.build(), root = new THREE.Group(); root.add(g); return root;
}
export function makeBuoy() {
  const g = new Kit().add("paint", "#c23b33", cyl(0.42, 0.5, 0.4, 16), 0, 0.05, 0).add("paint", "#e8edf3", cyl(0.2, 0.4, 0.5, 12), 0, 0.5, 0).add("paint", "#c23b33", cyl(0.1, 0.2, 0.35, 12), 0, 0.9, 0).add("glow", "#ff4b5e", ball(0.1), 0, 1.14, 0).build(); return g;
}

// ------------------------------------------------------------------ donkey ---
export function makeDonkey() {
  const G = "#a39fb8", L = "#f3ebe0", D = "#4d476b", root = new THREE.Group();
  const body = joint(root, 0, 0, 0, new Kit().add("fur", G, ball(0.5, 1.5, 0.95, 0.9, 24), 0, 1.08, 0).add("fur", L, ball(0.42, 1.45, 0.8, 0.85, 20), 0.02, 0.97, 0).add("fur", G, ball(0.36, 1, 1.05, 0.98), 0.55, 1.2, 0).add("fur", G, ball(0.4, 1, 1, 1), -0.45, 1.13, 0).add("cloth", "#e8621a", ring(0.475, 0.035, 32), 0.1, 1.08, 0, 0, HALF));
  for (const x of [-0.5, 0.52]) for (const z of [-0.23, 0.23]) body.add(...new Kit().add("fur", G, cyl(0.13, 0.085, 0.5, 14), x, 0.65, z).add("fur", G, ball(0.088), x, 0.42, z).add("fur", L, cyl(0.075, 0.07, 0.3, 12), x, 0.27, z).add("rubber", D, cyl(0.082, 0.105, 0.14, 14), x + 0.015, 0.07, z).build().children);
  const neck = joint(root, 0.72, 1.28, 0, new Kit().add("fur", G, cyl(0.17, 0.27, 0.62, 18), 0.13, 0.22, 0, 0, 0, -0.55));
  for (let i = 0; i < 8; i++) neck.add(...new Kit().add("fur", D, ball(0.085, 0.7, 1.35, 0.42, 10), -0.17 + i * 0.05, 0.14 + i * 0.075, 0, 0, 0, 0.5).build().children);
  const f = new Kit().add("fur", G, ball(0.25, 1.2, 1, 0.9, 24), 0.06, 0.06, 0).add("fur", G, cyl(0.16, 0.2, 0.32, 18), 0.27, -0.03, 0, 0, 0, -1.4).add("fur", L, ball(0.2, 1.12, 0.86, 1.02, 22), 0.47, -0.06, 0).add("fur", D, ball(0.1, 0.8, 1, 0.5), 0.0, 0.29, 0);
  for (const s of [-1, 1]) f.add("rubber", D, ball(0.026, 0.6, 1, 0.8, 10), 0.665, 0.0, s * 0.075).add("fur", L, ball(0.092, 0.9, 1.05, 0.7), 0.2, 0.13, s * 0.165).add("paint", "#f8f6f0", ball(0.07, 0.95, 1.05, 0.75), 0.225, 0.135, s * 0.185).add("rubber", "#1a1518", ball(0.037, 0.8, 1, 0.8, 12), 0.268, 0.13, s * 0.213).add("glow", "#ffffff", ball(0.009, 1, 1, 1, 6), 0.29, 0.15, s * 0.228).add("fur", D, new RoundedBoxGeometry(0.11, 0.022, 0.05, 2, 0.01), 0.22, 0.235, s * 0.18, 0, 0, 0.2);
  for (const z of [-0.035, 0.035]) f.add("paint", "#f4ecd2", new RoundedBoxGeometry(0.035, 0.095, 0.06, 2, 0.012), 0.63, -0.195, z);
  // Straw hat with a prison orange band
  f.add("cloth", "#d9b45c", cyl(0.35, 0.38, 0.035, 28), -0.04, 0.3, 0, 0, 0, 0.22).add("cloth", "#e2c06c", cyl(0.16, 0.21, 0.2, 22), -0.065, 0.41, 0, 0, 0, 0.22).add("cloth", "#e8621a", cyl(0.213, 0.217, 0.055, 22), -0.048, 0.34, 0, 0, 0, 0.22).add("cloth", "#c79f48", ring(0.365, 0.018, 30).rotateX(HALF), -0.04, 0.3, 0, 0, 0, 0.22);
  const head = joint(neck, 0.36, 0.52, 0, f);
  const jaw = joint(head, 0.3, -0.14, 0, new Kit().add("fur", L, ball(0.14, 1.35, 0.5, 0.95), 0.13, -0.05, 0).add("skin", "#b5606a", ball(0.08, 1.3, 0.3, 0.8), 0.15, -0.015, 0));
  const ears = [-1, 1].map((s) => { const e = joint(head, -0.04, 0.2, s * 0.2, new Kit().add("fur", G, ball(0.1, 0.55, 2.7, 0.85), 0, 0.23, 0).add("skin", "#c99a94", ball(0.07, 0.4, 2.8, 0.75), 0.03, 0.23, 0).add("fur", D, ball(0.045, 0.6, 1.2, 0.9, 10), 0, 0.46, 0)); e.rotation.x = s * 0.45; return e; });
  const tail = joint(root, -0.82, 1.25, 0, new Kit().bar("fur", G, [0, 0, 0], [-0.16, -0.42, 0], 0.03).add("fur", D, ball(0.07, 0.8, 2, 0.8), -0.19, -0.5, 0));
  return {
    root,
    pose(t: number, bray: boolean) {
      const w = bray ? Math.sin(t * 26) : 0;
      neck.rotation.z = bray ? 0.35 + w * 0.05 : Math.sin(t * 0.7) * 0.07 - 0.05; head.rotation.set(0, bray ? 0 : Math.sin(t * 0.45) * 0.3, bray ? 0.45 : Math.sin(t * 0.9) * 0.05);
      jaw.rotation.z = bray ? -0.4 - 0.22 * Math.abs(Math.sin(t * 9)) : -Math.max(0, Math.sin(t * 5)) * 0.1 * Math.max(0, Math.sin(t * 0.8));
      ears.forEach((e, i) => { const s = i ? 1 : -1, q = Math.max(0, Math.sin(t * 1.9 + i * 2.2) - 0.9) * 6; e.rotation.x = s * (0.45 + q); e.rotation.z = bray ? -0.5 : 0.1; });
      tail.rotation.x = Math.sin(t * (bray ? 14 : 2.3)) * 0.45; root.position.y = bray ? Math.abs(Math.sin(t * 12)) * 0.12 : 0; body.scale.y = 1 + Math.sin(t * 2) * 0.008;
    },
  };
}

// The people of the city: long-limbed comic figures that share one set of poses.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { N, STAND, target } from "../actors.ts";
import { Kit, ball, cyl, pill } from "../kit.ts";
import { cast } from "../look.ts";

const HALF = Math.PI / 2, s = Math.sin;
const joint = (parent: THREE.Object3D, x: number, y: number, z: number, kit?: Kit) => { const g = new THREE.Group(); g.position.set(x, y, z); if (kit) g.add(...kit.build().children); parent.add(g); return g; };
type Pose = Partial<Record<keyof typeof N, number>>;
const ease = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); }, bump = (a: number, b: number, t: number) => ease(a, a + 0.35, t) - ease(b - 0.35, b, t);
const OWN: Record<string, ((t: number, phase: number, v?: number) => Pose) | undefined> = {
  // He is never quite still: he breathes, shifts his weight, cocks his head at a sound, rolls a club
  rest: (t) => {
    const q = t % 11, listen = bump(3, 6, q), roll = bump(7.6, 9.6, q), sway = s(t * 0.8), breath = s(t * 1.9);
    return { hip: 0.535 + breath * 0.006 - roll * 0.02, lean: 0.06 + breath * 0.025 + listen * 0.14, side: sway * 0.06, twist: -0.25 + sway * 0.05 + listen * 0.5 - roll * 0.2, headY: 0.25 + s(t * 0.43) * 0.3 - listen * 0.9, headX: listen * 0.42, headZ: 0.12 + listen * 0.1,
      rz: 0.15 + breath * 0.03 + roll * 1.2, rx: 0.2, re: 0.35 + roll * (0.9 + s(t * 14) * 0.55), lz: 0.1 - breath * 0.03 + listen * 1.45, lx: 0.22 + listen * 0.25, le: 0.4 + listen * 1.75, lt: 0.28 + sway * 0.05, lk: 0.32 - sway * 0.08, rt: -0.2 + sway * 0.05, rk: 0.16 + sway * 0.08 };
  },
  ready: (t) => ({ hip: 0.47 + s(t * 5) * 0.012, lean: 0.24, twist: -0.45 + s(t * 2.5) * 0.06, lz: 1.35 + s(t * 5) * 0.06, le: 1.25, lx: 0.05, rz: 0.85, re: 1.75, rx: 0.2, lt: 0.75, lk: 0.85, rt: -0.4, rk: 0.7, headY: 0.35 + s(t * 1.7) * 0.2, headZ: 0.1 }),
  dash: (_t, p) => { const a = s(p), c = Math.cos(p); return { hip: 0.53 + Math.abs(c) * 0.05, lean: 0.52, twist: a * 0.28, lz: -a * 1.25 - 0.1, rz: a * 1.25 - 0.1, le: 1.35, re: 1.35, lx: 0.12, rx: 0.12, lt: 0.35 + a * 1.05, rt: 0.35 - a * 1.05, lk: 0.35 + Math.max(0, c) * 1.6, rk: 0.35 + Math.max(0, -c) * 1.6, headZ: 0.38 }; },
  // Hanging on the wire: legs whip through at the bottom and tuck at the ends. `p` is his speed along the arc
  swing: (t, _p, v = 0) => ({ hip: 0.56, lean: -0.12, twist: 0.25, rz: 3.05, re: 0.05, rx: 0.04, lz: 0.5 + v * 0.5 + s(t * 3) * 0.06, lx: 0.55, le: 0.35, lt: 0.35 + v * 0.95, lk: 0.95 - v * 0.65, rt: -0.1 + v * 0.75, rk: 1.25 - v * 0.75, headZ: 0.3 }),
  // Feet on the wall, hand over hand up the wire
  haul: (_t, p) => ({ hip: 0.5, lean: 0.05, rz: 2.75 + s(p) * 0.35, lz: 2.75 - s(p) * 0.35, re: 0.5 - s(p) * 0.45, le: 0.5 + s(p) * 0.45, rx: 0.02, lx: 0.02, lt: 1.35 + s(p) * 0.45, rt: 1.35 - s(p) * 0.45, lk: 0.7 + s(p) * 0.6, rk: 0.7 - s(p) * 0.6, headZ: 0.55 }),
  // Over a ledge: both hands down on the edge, then a knee through the gap
  vault: (_t, _p, v = 0) => v < 0.45 ? { hip: 0.52, lean: 0.35, lz: 2.3 - v * 2, rz: 2.3 - v * 2, le: 0.4, re: 0.4, lt: 0.4, lk: 1.1, rt: 0.1, rk: 0.7, headZ: 0.4 } : { hip: 0.42, lean: 0.85, lz: 0.55, rz: 0.75, le: 0.05, re: 0.1, lt: 1.95, lk: 1.9, rt: 0.5, rk: 1.6, headZ: 0.5 },
  dive: (t) => ({ hip: 0.56, lean: 0.35, lz: -0.7, rz: -0.7, lx: 0.5, rx: 0.5, le: 0.2, re: 0.2, lt: 0.15 + s(t * 11) * 0.06, lk: 0.3, rt: -0.15, rk: 0.5, headZ: 0.55 }),
  surf: (t) => ({ hip: 0.33 + s(t * 9) * 0.01, lean: 0.55, lz: 0.9 + s(t * 7) * 0.1, lx: 0.9, le: 0.3, rz: 0.5, re: 0.2, rx: 0.2, lt: 1.35, lk: 1.6, rt: 0.1, rk: 1.5, headZ: 0.4 }),
  parry: () => ({ hip: 0.44, lean: 0.12, twist: 0.95, lz: 2.0, le: 1.1, lx: -0.3, rz: 1.5, re: 0.15, rx: -0.2, lt: 0.95, lk: 1, rt: -0.6, rk: 0.35, headZ: 0.1 }),
  prise: (t) => ({ hip: 0.24, lean: 0.75, lz: 1.0 + s(t * 16) * 0.06, rz: 1.0 - s(t * 16) * 0.06, le: 0.5, re: 0.5, lx: -0.1, rx: -0.1, lt: 1.7, lk: 2.3, rt: 0.1, rk: 1.7, headX: 0.35, headZ: 0.2 }),
  block: (t) => ({ hip: 0.5 + s(t * 2.4) * 0.008, lean: 0.12, lz: 1.5, le: 1.7, lx: -0.25, rz: 1.6, re: 1.75, rx: -0.25, lt: 0.45, lk: 0.45, rt: -0.35, rk: 0.2 }),
  reel: (t) => ({ hip: 0.47, lean: -0.25 + s(t * 6) * 0.12, side: s(t * 4.5) * 0.18, lz: 0.6, lx: 0.7, le: 0.6, rz: 0.4, rx: 0.8, re: 0.6, headX: s(t * 5) * 0.35, headZ: -0.2, lt: 0.35, lk: 0.6, rt: -0.3, rk: 0.4 }),
  cower: (t) => ({ hip: 0.42 + s(t * 13) * 0.004, lean: 0.35, lz: 1.9, rz: 1.9, le: 1.9, re: 1.9, lx: -0.15, rx: -0.15, lt: 0.6, lk: 1, rt: 0.3, rk: 0.9, headZ: 0.3 }),
  fall: (t) => ({ hip: 0.56, lean: 0.3, lz: 1.7, rz: 1.7, lx: 1.1 + s(t * 12) * 0.08, rx: 1.1, le: 0.3, re: 0.3, lt: 0.8, lk: 1.2, rt: 0.1, rk: 0.8, headZ: -0.2 }),
  strike0: () => ({ hip: 0.5, lean: 0.3, twist: 0.7, rz: 1.65, re: 0, rx: 0, lz: 0.6, le: 1.9, lt: 0.7, lk: 0.7, rt: -0.6, rk: 0.2 }),
  strike1: () => ({ hip: 0.52, lean: 0.25, twist: -0.8, lz: 1.65, le: 0, lx: 0, rz: 0.6, re: 1.9, rt: 0.6, rk: 0.6, lt: -0.6, lk: 0.2 }),
  strike2: () => ({ hip: 0.58, lean: -0.55, lz: 0.9, rz: 0.4, lx: 0.9, rx: 0.9, le: 0.9, re: 0.9, rt: 1.75, rk: 0, lt: -0.1, lk: 0.15 }),
  hurt: () => ({ hip: 0.48, lean: -0.5, lz: 0.9, rz: 1.1, le: 0.8, re: 0.8, headZ: -0.5, lt: 0.5, lk: 0.6, rt: -0.3, rk: 0.4 }),
  land: () => ({ hip: 0.27, lean: 0.75, rz: 0.75, re: 0.05, lz: -0.7, lx: 0.7, le: 0.3, lt: 1.6, lk: 2.1, rt: 0.15, rk: 1.8, headZ: 0.65 }),
  perch: (t) => ({ hip: 0.26 + s(t * 1.5) * 0.004, lean: 0.62, rz: 0.72, re: 0.15, rx: 0.12, lz: 0.5, le: 1.5, lx: 0.25, lt: 1.75, lk: 2.35, rt: 1.55, rk: 2.3, headZ: 0.4, headY: s(t * 0.5) * 0.45 }),
  tapping: () => ({ hip: 0.46, lean: 0.45, rz: 0.95, re: 0.1, lz: -0.4, lx: 0.5, lt: 0.8, lk: 1, rt: -0.2, rk: 0.6, headY: 0.4 }),
  torch: (t, p) => ({ ...walk(p, t), headY: s(t * 1.1) * 0.35 }),
  stand: (t) => ({ side: s(t * 0.7) * 0.05, rz: 0.2, re: 0.25 + s(t * 1.3) * 0.08, lz: 0.05, le: 0.3, lt: 0.12, rt: -0.12, headY: s(t * 0.9) * 0.6 }),
  charge: (t, p) => ({ ...walk(p, t), lean: 0.35, lz: 1.2, rz: 1.3, le: 1.5, re: 1.4 }),
  wind: () => ({ hip: 0.52, lean: -0.15, twist: -0.8, rz: 2.4, re: 1.4, lz: 1.2, le: 0.8, lt: 0.6, lk: 0.5, rt: -0.4 }),
  aim: () => ({ hip: 0.52, lean: 0.05, rz: 1.57, re: 0, rx: -0.15, lz: 1.45, le: 0.4, lx: -0.35, lt: 0.4, lk: 0.4, rt: -0.4 }),
  tied: (t) => ({ hip: 0.2, lean: 0.15, lz: -0.6, rz: -0.6, le: 0.9, re: 0.9, lt: 1.75, rt: 1.75, lk: 1.9, rk: 1.9, headZ: 0.35, headY: s(t * 2.2) * 0.5 }),
};
const walk = (p: number, _t: number): Pose => { const a = s(p), c = Math.cos(p); return { hip: 0.55 + Math.abs(c) * 0.012, lean: 0.07, twist: a * 0.12, lz: -a * 0.5, le: 0.35, lt: a * 0.55, rt: -a * 0.55, lk: Math.max(0, c) * 0.8, rk: Math.max(0, -c) * 0.8 }; };

export type Look = { suit: string; dark: string; skin: string; kind: "devil" | "thug" | "gun" | "victim"; n?: number; size?: number };
export function makeFighter(look: Look) {
  const { suit, dark, skin, kind, n = 0 } = look, devil = kind === "devil", big = look.size ?? 1;
  cast.keep = devil;
  const root = new THREE.Group(), K = () => new Kit(0), hips = joint(root, 0, 0.98, 0, K().add("cloth", dark, ball(0.17, 0.82, 0.7, 1.1), 0, 0, 0).add("cloth", devil ? "#3a0c0c" : "#222222", cyl(0.165, 0.17, 0.06, 18).scale(0.85, 1, 1.08), 0, 0.09, 0));
  const chest = K().add("cloth", suit, new THREE.CylinderGeometry(0.235, 0.155, 0.34, 18).scale(0.68, 1, 1.12), 0, 0.33, 0).add("cloth", suit, ball(0.235, 0.7, 0.42, 1.14), 0, 0.5, 0).add("cloth", suit, cyl(0.155, 0.16, 0.1, 18).scale(0.8, 1, 1.1), 0, 0.13, 0).add("skin", devil ? suit : skin, cyl(0.062, 0.075, 0.12, 12), 0.01, 0.63, 0);
  if (devil) { for (const z of [-1, 1]) chest.add("cloth", "#e23324", ball(0.115, 0.5, 0.75, 1), 0.095, 0.46, z * 0.105); chest.box("cloth", dark, 0.0, 0.13, 0, 0.27, 0.02, 0.36); for (const z of [-1, 1]) chest.box("cloth", dark, 0.1, 0.22, z * 0.075, 0.1, 0.13, 0.015); }
  else if (kind === "victim") chest.add("cloth", "#ffffff", cyl(0.2, 0.23, 0.05, 16).scale(0.8, 1, 1.1), 0, 0.3, 0).add("cloth", "#ffffff", cyl(0.2, 0.2, 0.05, 16).scale(0.86, 1, 1.12), 0, 0.4, 0);
  else chest.add("cloth", dark, new THREE.CylinderGeometry(0.2, 0.27, 0.42, 14, 1, true).scale(0.8, 1, 1), 0, -0.1, 0).add("cloth", "#ffffff", new THREE.ConeGeometry(0.07, 0.26, 4), 0.15, 0.45, 0, 0, 0, Math.PI - 0.12).add("cloth", "#111111", new RoundedBoxGeometry(0.02, 0.22, 0.045, 1, 0.01), 0.182, 0.42, 0);
  const body = joint(hips, 0, 0, 0, chest);
  const h = K().add("skin", skin, ball(0.125, 1.02, 1.18, 0.88, 20), 0.02, 0.11, 0).add("skin", skin, new RoundedBoxGeometry(0.12, 0.09, 0.14, 2, 0.035), 0.055, 0.0, 0).add("skin", skin, new THREE.ConeGeometry(0.024, 0.06, 6), 0.152, 0.085, 0, 0, 0, -0.5);
  if (devil) { // a red cowl over the eyes, two short horns, lenses that never light a way for him
    h.add("cloth", suit, new THREE.SphereGeometry(0.142, 24, 14, 0, 6.3, 0, 1.72).scale(1.04, 1.12, 0.94), 0.012, 0.125, 0, 0, 0, -0.1).add("cloth", suit, cyl(0.12, 0.115, 0.16, 16).scale(0.9, 1, 0.95), -0.035, 0.02, 0).add("cloth", suit, new THREE.ConeGeometry(0.026, 0.07, 6), 0.158, 0.1, 0, 0, 0, -0.4);
    for (const z of [-1, 1]) h.add("cloth", "#e8402c", new THREE.ConeGeometry(0.033, 0.15, 8), 0.075, 0.3, z * 0.07, z * 0.18, 0, -0.18).add("glow", "#ff7a4a", new RoundedBoxGeometry(0.012, 0.022, 0.05, 1, 0.005), 0.152, 0.13, z * 0.052, z * 0.35);
  } else if (kind === "victim") h.add("fur", "#2a2a2a", new THREE.SphereGeometry(0.14, 18, 10, 0, 6.3, 0, 1.6), -0.02, 0.14, 0, 0, 0, 0.4).add("fur", "#2a2a2a", ball(0.07), -0.13, 0.16, 0);
  else if (n % 2) h.add("cloth", "#1c1c1c", cyl(0.125, 0.135, 0.11, 18), 0, 0.27, 0).add("cloth", "#1c1c1c", cyl(0.225, 0.225, 0.018, 22), 0.02, 0.215, 0).add("cloth", "#eeeeee", cyl(0.137, 0.137, 0.03, 18), 0, 0.235, 0);
  else h.add("cloth", "#dddddd", new THREE.SphereGeometry(0.143, 20, 10, 0, 6.3, 0, 1.45), 0, 0.135, 0).box("cloth", "#dddddd", 0.0, 0.12, 0, 0.29, 0.045, 0.27);
  if (!devil) for (const z of [-1, 1]) h.add("paint", "#111111", ball(0.017), 0.133, 0.12, z * 0.048);
  const head = joint(body, 0.015, 0.68, 0, h); head.scale.setScalar(1.14);
  const glove = devil ? "#7c1512" : skin, sleeve = kind === "victim" ? "#ffffff" : suit;
  const arms = [1, -1].map((z) => {
    const up = joint(body, 0, 0.53, z * 0.27, K().add("cloth", sleeve, ball(0.088), 0, -0.01, 0).add("cloth", sleeve, pill(0.066, 0.2), 0, -0.15, 0));
    const f = K().add("cloth", devil ? glove : sleeve, cyl(0.062, 0.05, 0.24, 12), 0, -0.13, 0).add("skin", glove, new RoundedBoxGeometry(0.085, 0.1, 0.075, 2, 0.03), 0, -0.29, 0);
    if (devil) f.add("metal", "#c22a1e", cyl(0.018, 0.018, 0.5, 8), 0.02, -0.29, 0, 0, 0, HALF).add("metal", "#ff6a4a", cyl(0.022, 0.022, 0.05, 8), 0.26, -0.29, 0, 0, 0, HALF);
    else if (z < 0 && kind === "gun") f.box("metal", "#222222", 0, -0.42, 0, 0.05, 0.2, 0.035).box("metal", "#222222", -0.05, -0.33, 0, 0.12, 0.05, 0.035);
    else if (z < 0 && kind === "thug") f.add("wood", "#eeeeee", cyl(0.045, 0.024, 0.72, 10), 0.28, -0.3, 0, 0, 0, -HALF);
    return { up, fore: joint(up, 0, -0.3, 0, f) };
  });
  const legs = [1, -1].map((z) => {
    const up = joint(hips, 0, -0.04, z * 0.1, K().add("cloth", devil ? suit : dark, cyl(0.105, 0.075, 0.44, 14), 0, -0.2, 0)), k = K().add("cloth", devil ? "#8f1814" : dark, cyl(0.078, 0.052, 0.44, 12), 0, -0.21, 0).add("rubber", devil ? "#6a100e" : "#161616", new RoundedBoxGeometry(0.27, 0.09, 0.105, 2, 0.035), 0.055, -0.455, 0);
    if (devil && z > 0) k.box("cloth", "#3a0c0c", 0, -0.02, 0.075, 0.07, 0.03, 0.03);
    return { up, shin: joint(up, 0, -0.43, 0, k) };
  });
  if (devil) joint(body, -0.15, 0.3, 0, K().add("metal", "#5a1210", cyl(0.025, 0.025, 0.4, 8), 0, 0, 0, 0.6));
  cast.keep = false;
  root.scale.setScalar((devil ? 1.1 : 1.04) * big);
  const now = STAND.slice(); let phase = n; const [L, R] = arms, [LL, RL] = legs;
  return {
    root, head, hand: arms[1].fore, get phase() { return phase; },
    pose(act: string, speed: number, dt: number, t: number, spin = 0, quick = 14, v = 0) {
      phase += (dt * speed * Math.PI) / (act === "run" || act === "dash" ? 1.9 : act === "sneak" ? 0.7 : act === "haul" ? 0.9 : 0.95);
      const own = OWN[act], to = own ? STAND.slice() : target(act, t, phase); if (own) { const o = own(t, phase, v); for (const k in o) to[N[k as keyof typeof N]] = o[k as keyof typeof N]!; }
      const k = 1 - Math.exp(-dt * quick), g = (i: number) => now[i]; for (let i = 0; i < now.length; i++) now[i] += (to[i] - now[i]) * k;
      hips.position.y = 0.98 * (g(N.hip) / 0.56) + g(N.up); hips.rotation.set(g(N.side) * 0.4, 0, -spin); body.rotation.set(g(N.side), g(N.twist), -g(N.lean)); head.rotation.set(g(N.headX), g(N.headY), g(N.headZ));
      L.up.rotation.set(-g(N.lx), 0, g(N.lz)); L.fore.rotation.z = g(N.le); R.up.rotation.set(g(N.rx), 0, g(N.rz)); R.fore.rotation.z = g(N.re);
      LL.up.rotation.z = g(N.lt); LL.shin.rotation.z = -g(N.lk); RL.up.rotation.z = g(N.rt); RL.shin.rotation.z = -g(N.rk);
    },
  };
}

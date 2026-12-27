// The people of the city. One human body, moved by real recorded motion, with a few poses of our own for the wire.
// Body and motion: Universal Animation Library by Quaternius (CC0), by way of the ozz-animation project.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Kit, ball, cyl, skin as surface } from "../kit.ts";
import { cast, tone } from "../look.ts";
import head from "./body/body.json";
import file from "./body/body.bin?url";

const raw = await (await fetch(file)).arrayBuffer(), part = (k: keyof typeof head.parts) => raw.slice(head.parts[k][0], head.parts[k][0] + head.parts[k][1]);
const POS = new Float32Array(part("pos")), NOR = new Int8Array(part("nor")), SI = new Uint8Array(part("si")), SW = new Uint8Array(part("sw")), IDX = new Uint16Array(part("idx")), INV = new Float32Array(part("inv")), REST = new Float32Array(part("rest")), ANIM = new Int16Array(part("anim"));
const COUNT = head.bones.length, WIDE = COUNT * 4 + 3, BONE = Object.fromEntries(head.bones.map((n, i) => [n.replace("DEF-", ""), i])), CLIP = Object.fromEntries(head.clips.map((c) => [c.name, c]));
const HIPS = BONE.hips, HALF = Math.PI / 2, s = Math.sin;
// The recording has z up and looks along -y. Ours has y up and looks along +x
const FRAME = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));

type Dir = [number, number, number?];
/** Where limbs point, each as [forward, up, outward]. Anything left out follows the recording underneath. */
type Pose = { base: string; at?: number; hip?: number; lean?: number; twist?: number; side?: number; headY?: number; headZ?: number; headX?: number; la?: Dir; lf?: Dir; ra?: Dir; rf?: Dir; lt?: Dir; ls?: Dir; rt?: Dir; rs?: Dir; feet?: Dir; mix?: number };
const ease = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const bump = (a: number, b: number, t: number) => ease(a, a + 0.4, t) - ease(b - 0.4, b, t);
const blend = (a: Dir, b: Dir, k: number): Dir => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * k];
const three = (a: Dir, b: Dir, c: Dir, t: number) => (t < 0.45 ? blend(a, b, ease(0, 0.45, t)) : blend(b, c, ease(0.45, 0.85, t)));

/** Recorded moves: the clip, how fast it plays, and where it starts. `stride` ties it to the ground covered instead. */
const MOVES: Record<string, { clip: string; rate?: number; from?: number; to?: number; once?: boolean; stride?: number }> = {
  walk: { clip: "Jog_Fwd_Loop", stride: 3.7 }, dash: { clip: "Sprint_Loop", stride: 6.4 }, sneak: { clip: "Crouch_Fwd_Loop", stride: 1.5 }, hide: { clip: "Crouch_Idle_Loop" },
  ready: { clip: "Sword_Idle", rate: 1.2 }, strike0: { clip: "Punch_Jab", rate: 1.9, from: 0.1, once: true }, strike1: { clip: "Punch_Cross", rate: 2, from: 0.12, once: true }, strike2: { clip: "Sword_Attack", rate: 2.4, from: 0.22, once: true }, parry: { clip: "Sword_Attack", rate: 3, from: 0.3, once: true },
  hurt: { clip: "Hit_Chest", once: true }, reel: { clip: "Hit_Head", rate: 0.45, once: true }, prise: { clip: "Fixing_Kneeling", rate: 1.4 }, roll: { clip: "Roll", rate: 1.7, from: 0.12, once: true },
  torch: { clip: "Walk_Loop", stride: 1.55 }, stand: { clip: "Idle_Loop" }, talk: { clip: "Idle_Talking_Loop" }, charge: { clip: "Jog_Fwd_Loop", stride: 3.7 }, wind: { clip: "Punch_Cross", rate: 0.35, once: true, to: 0.27 }, down: { clip: "Death01", rate: 1.5, once: true }, aim: { clip: "Pistol_Aim_Neutral" }, fall: { clip: "Jump_Loop" },
};
/** Our own. `t` is the clock, `v` the progress of the move from 0 to 1. */
const OWN: Record<string, ((t: number, v: number) => Pose) | undefined> = {
  // Never quite still: he breathes, then cocks his head and lifts a hand to a sound
  rest: (t) => { const q = t % 12, hear = bump(4, 7.4, q), look = bump(9, 11, q); return { base: "Idle_Loop", lean: hear * 0.12, twist: hear * 0.35 - look * 0.25, headY: -hear * 0.6 + look * 0.7 + s(t * 0.5) * 0.12, headX: hear * 0.4, headZ: -0.08, la: [0.45, -0.1, 0.75], lf: [-0.1, 1, -0.75], mix: hear }; },
  perch: (t) => ({ base: "Crouch_Idle_Loop", hip: 0.42 + s(t * 1.6) * 0.006, lean: -0.22 + s(t * 1.6) * 0.025, headY: s(t * 0.45) * 0.6 + s(t * 0.21) * 0.25, headX: s(t * 0.3) * 0.2, headZ: 0.12, ra: [0.5, -0.9, 0.0], rf: [0.4, -1, -0.12], la: [0.45, -0.6, 0.55], lf: [0.85, 0.0, -0.5], lt: [0.88, 0.36, 0.5], ls: [-0.42, -1, -0.05], rt: [0.8, 0.12, 0.62], rs: [-0.45, -1, -0.12], feet: [1, -0.12, 0.35] }),
  leap: (t) => ({ base: "Jump_Loop", at: t, lean: 0.15, la: [0.75, 0.55, 0.35], lf: [0.8, 0.7, 0], ra: [-0.75, -0.25, 0.45], rf: [-0.6, -0.5, 0.2], rt: [0.9, 0.25, 0.1], rs: [-0.25, -1, 0], lt: [-0.55, -0.85, 0.05], ls: [-0.9, -0.45, 0] }),
  flip: () => ({ base: "Jump_Loop", lean: 0.75, headZ: -0.5, la: [0.7, -0.6, 0.15], lf: [0.4, -0.5, -0.3], ra: [0.7, -0.6, 0.15], rf: [0.4, -0.5, -0.3], lt: [0.85, 0.55, 0.15], ls: [-0.6, -0.8, 0], rt: [0.85, 0.5, 0.15], rs: [-0.6, -0.8, 0] }),
  dive: (t) => ({ base: "Jump_Loop", lean: 0.1, headZ: 0.3, la: [-0.35, -0.35, 1], lf: [-0.5, 0.2, 0.9 + s(t * 14) * 0.08], ra: [-0.35, -0.35, 1], rf: [-0.5, 0.2, 0.9 + s(t * 13) * 0.08], lt: [0.35, -1, 0.2], ls: [-0.75, -0.75, 0.05], rt: [-0.2, -1, 0.15], rs: [-0.7, -0.7, 0.05] }),
  // The dive, the tuck at the bottom, the kick that throws him upward
  swing: (t, v) => ({ base: "Jump_Loop", at: t, twist: 0.3 - v * 0.6, lean: three([0.05, 0], [0.3, 0], [-0.25, 0], v)[0], headZ: 0.15, ra: [0.12, 1, 0.08], rf: [0.05, 1, -0.06], la: three([0.2, 1, 0.12], [-0.45, -0.35, 0.8], [0.35, 0.25, 1], v), lf: three([0.05, 1, -0.05], [-0.7, 0.05, 0.6], [0.2, 0.6, 0.8], v), lt: three([-0.3, -1, 0.05], [0.95, -0.15, 0.15], [0.95, -0.3, 0.12], v), ls: three([-0.55, -0.9, 0], [-0.75, -0.75, 0], [0.75, -0.6, 0.05], v), rt: three([0.15, -1, 0.05], [0.55, -0.75, 0.15], [0.7, -0.65, 0.15], v), rs: three([-0.8, -0.6, 0], [-0.9, -0.5, 0], [0.45, -0.9, 0], v) }),
  zip: (t) => ({ base: "Jump_Loop", lean: -0.05, headZ: 0.5, la: [0.1, 1, 0.16], lf: [0.02, 1, -0.1], ra: [0.05, 1, 0.12], rf: [0.1, 1, -0.12], lt: [0.55, -0.75, 0.1], ls: [-0.8, -0.65, 0], rt: [-0.12, -1, 0.04 + s(t * 13) * 0.03], rs: [-0.3, -1, 0], feet: [0.35, -1, 0] }),
  vault: (_t, v) => { const k = ease(0.3, 0.75, v); return { base: "Jump_Loop", lean: 0.2 + k * 0.7, twist: k * 0.3, headZ: 0.2, la: blend([0.55, 0.85, 0.15], [0.35, -1, 0.25], k), lf: blend([0.4, 1, 0], [0.1, -1, 0], k), ra: blend([0.55, 0.85, 0.15], [0.1, -0.9, 0.5], k), rf: blend([0.4, 1, 0], [0.3, -0.9, 0.1], k), lt: blend([0.55, -0.8, 0.1], [0.75, 0.65, 0.5], k), ls: blend([-0.6, -0.8, 0], [-0.1, -1, 0.1], k), rt: blend([0.1, -1, 0.1], [0.5, -0.7, 0.2], k), rs: blend([-0.6, -0.8, 0], [-0.9, -0.4, 0], k) }; },
  // One fist and one knee on the ground
  land: () => ({ base: "Crouch_Idle_Loop", hip: 0.42, lean: 0.3, headZ: 0.4, ra: [0.35, -1, 0.05], rf: [0.2, -1, -0.1], la: [-0.75, 0.25, 0.75], lf: [-0.75, 0.55, 0.45], lt: [0.95, 0.22, 0.35], ls: [-0.3, -1, 0], rt: [0.1, -0.75, 0.75], rs: [-0.95, -0.35, 0.1] }),
  tapping: () => ({ base: "Crouch_Idle_Loop", hip: 0.62, lean: 0.2, headX: 0.3, headZ: 0.2, ra: [0.6, -0.85, 0.05], rf: [0.45, -1, 0], la: [-0.45, -0.4, 0.8], lf: [-0.3, 0.3, 0.8] }),
  surf: (t) => ({ base: "Crouch_Idle_Loop", hip: 0.52, lean: 0.05, headZ: 0.25, ra: [0.55, -0.85, 0.1], rf: [0.4, -1, 0], la: [-0.3, 0.1, 1], lf: [-0.2, 0.35 + s(t * 8) * 0.12, 0.9], lt: [0.9, 0.1, 0.4], ls: [-0.3, -1, 0], rt: [0.2, -0.7, 0.6], rs: [-0.8, -0.6, 0] }),
  block: (t) => ({ base: "Sword_Idle", at: t, lean: 0.08, la: [0.75, 0.0, 0.3], lf: [0.25, 1, -0.45], ra: [0.75, 0.0, 0.3], rf: [0.35, 0.95, -0.5] }),
  cower: (t) => ({ base: "Crouch_Idle_Loop", at: t * 2, hip: 0.72, lean: 0.05, headZ: 0.45, la: [0.65, 0.55, 0.35], lf: [-0.25, 0.75, -0.55 + s(t * 21) * 0.03], ra: [0.65, 0.55, 0.35], rf: [-0.25, 0.75, -0.55 + s(t * 23) * 0.03] }),
  tied: (t) => ({ base: "Crouch_Idle_Loop", hip: 0.56, lean: 0.3 + s(t * 1.7) * 0.05, headZ: 0.3, headY: s(t * 1.9) * 0.4, la: [-0.55, -0.85, 0.2], lf: [-0.5, -0.4, -0.9], ra: [-0.55, -0.85, 0.2], rf: [-0.5, -0.4, -0.9], lt: [0.15, -1, 0.12], ls: [-1, -0.08, 0], rt: [0.15, -1, 0.12], rs: [-1, -0.08, 0], feet: [-1, -0.2, 0] }),
  cheer: (t) => ({ base: "Idle_Loop", at: t, hip: 0.93 + Math.abs(s(t * 6)) * 0.04, headZ: 0.2, la: [0.1, 1, 0.45], lf: [0.05, 1, 0.15 + s(t * 11) * 0.3], ra: [0.1, 1, 0.45], rf: [0.05, 1, 0.15 - s(t * 11) * 0.3] }),
};

// ---- Posing ----
type Skel = Float32Array; // hips position, then one quaternion for every bone
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), SIDE = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 0, 1), FORE = new THREE.Vector3(0, 1, 0);
const world = Array.from({ length: COUNT }, () => new THREE.Quaternion());
function sample(name: string, t: number, loop: boolean, out: Skel) {
  const c = CLIP[name], n = c.frames - 1, x = loop ? (((t / c.time) % 1) + 1) % 1 * n : Math.max(0, Math.min(0.9999, t / c.time)) * n, i = Math.floor(x), k = x - i, a = c.at + i * WIDE, b = a + WIDE;
  for (let j = 0; j < 3; j++) out[j] = (ANIM[a + j] * (1 - k) + ANIM[b + j] * k) / 8000;
  for (let j = 3; j < WIDE; j += 4) { let d = 0; for (let m = 0; m < 4; m++) d += ANIM[a + j + m] * ANIM[b + j + m]; const g = d < 0 ? -k : k; let l = 0; for (let m = 0; m < 4; m++) { const q = ANIM[a + j + m] * (1 - k) + ANIM[b + j + m] * g; out[j + m] = q; l += q * q; } l = Math.sqrt(l); for (let m = 0; m < 4; m++) out[j + m] /= l; }
}
const get = (a: Skel, b: number, q: THREE.Quaternion) => q.fromArray(a, 3 + b * 4), set = (a: Skel, b: number, q: THREE.Quaternion) => q.toArray(a, 3 + b * 4);
/** Turns one bone about an axis of the body, not its own. */
function turn(a: Skel, b: number, axis: THREE.Vector3, angle: number) { chain(a, b); q1.setFromAxisAngle(axis, angle); const up = head.parent[b], pw = up < 0 ? q2.identity() : q2.copy(world[up]); set(a, b, q0.copy(pw).invert().multiply(q1).multiply(world[b])); }
function chain(a: Skel, b: number) { const up = head.parent[b]; if (up >= 0) { chain(a, up); world[b].copy(world[up]).multiply(get(a, b, q0)); } else get(a, b, world[b]); }
/** Points a bone somewhere. Bones run along their own y. */
function aim(a: Skel, b: number, d: Dir | undefined, left: boolean, k: number) {
  if (!d) return; chain(a, b); v0.set(0, 1, 0).applyQuaternion(world[b]); v1.set((d[2] ?? 0) * (left ? 1 : -1), -d[0], d[1]).normalize(); q1.setFromUnitVectors(v0, v1); if (k < 1) q1.slerp(q2.identity(), 1 - k);
  const pw = q2.copy(world[head.parent[b]]).invert(); set(a, b, q0.copy(pw).multiply(q1).multiply(world[b]));
}
function strikePose(p: Pose, t: number, out: Skel) {
  sample(p.base, p.at ?? t, true, out); const k = p.mix ?? 1; if (p.hip) { out[2] = p.hip; out[0] *= 0.3; out[1] *= 0.3; }
  for (const b of [BONE.spine001, BONE.spine002, BONE.spine003]) { if (p.lean) turn(out, b, SIDE, p.lean / 3); if (p.twist) turn(out, b, UP, p.twist / 3); if (p.side) turn(out, b, FORE, p.side / 3); }
  aim(out, BONE.upper_armL, p.la, true, k); aim(out, BONE.forearmL, p.lf, true, k); aim(out, BONE.upper_armR, p.ra, false, k); aim(out, BONE.forearmR, p.rf, false, k);
  aim(out, BONE.thighL, p.lt, true, k); aim(out, BONE.shinL, p.ls, true, k); aim(out, BONE.thighR, p.rt, false, k); aim(out, BONE.shinR, p.rs, false, k); aim(out, BONE.footL, p.feet, true, k); aim(out, BONE.footR, p.feet, false, k);
  for (const b of [BONE.neck, BONE.head]) { if (p.headY) turn(out, b, UP, p.headY / 2); if (p.headZ) turn(out, b, SIDE, -p.headZ / 2); if (p.headX) turn(out, b, FORE, p.headX / 2); }
}
// Hands stay closed: the fingers of a man holding something
const FINGERS = head.bones.map((n, i) => (/f_|thumb/.test(n) ? i : -1)).filter((i) => i >= 0), GRIP = new Float32Array(WIDE); sample("Sword_Idle", 0, true, GRIP);
for (const i of FINGERS) if (/L$/.test(head.bones[i])) { const r = BONE[head.bones[i].replace("DEF-", "").replace(/L$/, "R")]; get(GRIP, r, q0); set(GRIP, i, q0.set(q0.x, -q0.y, -q0.z, q0.w)); }

// ---- Bodies ----
export type Look = { suit: string; dark: string; skin: string; kind: "devil" | "thug" | "gun" | "victim"; n?: number; size?: number };
const inks = new Map<string, THREE.BufferGeometry>();
function shape(look: Look) {
  const key = [look.suit, look.dark, look.skin, look.kind, (look.n ?? 0) % 2].join(); const old = inks.get(key); if (old) return old;
  const devil = look.kind === "devil", g = new THREE.BufferGeometry(), n = head.n, pos = POS.slice(), col = new Float32Array(n * 3), c = new THREE.Color(), nor = new Float32Array(n * 3);
  const bulk = head.bones.map((b) => (devil ? (/spine003|shoulder/.test(b) ? 0.017 : /upper_arm/.test(b) ? 0.012 : /thigh/.test(b) ? 0.006 : 0) : /spine|shoulder|arm/.test(b) ? 0.024 : /thigh|shin|hips/.test(b) ? 0.013 : 0));
  for (let i = 0; i < n; i++) {
    let b = 0, w = -1; for (let k = 0; k < 4; k++) if (SW[i * 4 + k] > w) { w = SW[i * 4 + k]; b = SI[i * 4 + k]; }
    const name = head.bones[b].replace("DEF-", ""), x = POS[i * 3], y = POS[i * 3 + 1], z = POS[i * 3 + 2], seam = NOR[i * 4 + 3] > 0, isHand = /hand|f_|thumb/.test(name), isHead = name === "head";
    let hue = look.suit, puff = 0; for (let k = 0; k < 4; k++) puff += (SW[i * 4 + k] / 255) * bulk[SI[i * 4 + k]]; // shared out like the weights, so the seams stay closed
    if (devil) {
      hue = isHand ? "#5e0f0c" : /forearm/.test(name) ? "#7c1410" : /foot|toe/.test(name) ? "#3c0907" : /shin/.test(name) ? "#7c1410" : isHead && y < -0.035 && z < 1.655 && z > 1.55 && Math.abs(x) < 0.062 ? look.skin : seam ? "#4a0d0a" : look.suit;
      if (name === "hips" && z > 0.985) hue = "#2a0706";
    } else {
      const coat = /neck|spine|shoulder|upper_arm|forearm/.test(name); hue = isHead || isHand ? look.skin : /foot|toe/.test(name) ? "#141414" : coat ? look.suit : look.dark;
    }
    for (let k = 0; k < 3; k++) { nor[i * 3 + k] = NOR[i * 4 + k] / 127; pos[i * 3 + k] += nor[i * 3 + k] * puff; }
    c.set(tone(hue)).toArray(col, i * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("skinIndex", new THREE.BufferAttribute(SI, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(SW, 4, true)); g.setIndex(new THREE.BufferAttribute(IDX, 1));
  inks.set(key, g); return g;
}

export function makeFighter(look: Look) {
  const { suit, kind, n = 0 } = look, devil = kind === "devil"; cast.keep = devil;
  const root = new THREE.Group(), tip = new THREE.Group(), frame = new THREE.Group(); root.add(tip); tip.add(frame); frame.quaternion.copy(FRAME);
  const bones = head.bones.map((name, i) => { const b = new THREE.Bone(); b.name = name; b.position.fromArray(REST, i * 7); b.quaternion.fromArray(REST, i * 7 + 3); return b; }); head.parent.forEach((p, i) => (p < 0 ? frame : bones[p]).add(bones[i]));
  const mesh = new THREE.SkinnedMesh(shape(look), surface("cloth")); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; frame.add(mesh);
  mesh.bind(new THREE.Skeleton(bones, bones.map((_, i) => new THREE.Matrix4().fromArray(INV, i * 16))), new THREE.Matrix4());
  /** Hangs something on a bone. It is placed as it would sit on the body at rest, in our own axes, measured from the bone. */
  const wear = (bone: number, kit: Kit) => { const g = kit.build(), holder = new THREE.Group(); holder.add(...g.children); const m = new THREE.Matrix4().fromArray(INV, bone * 16), at = m.clone().invert(); at.extractRotation(at); holder.quaternion.setFromRotationMatrix(at.invert()).multiply(FRAME.clone().invert()); bones[bone].add(holder); return holder; }, K = () => new Kit(0);
  const h = K();
  if (devil) {
    for (const z of [-1, 1]) h.add("cloth", "#e8402c", new THREE.ConeGeometry(0.024, 0.13, 10), 0.052, 0.25, z * 0.056, z * 0.2, 0, -0.3).add("glow", "#ff8a5a", new RoundedBoxGeometry(0.012, 0.016, 0.036, 1, 0.004), 0.103, 0.115, z * 0.036, z * 0.3, z * -0.35);
    h.add("cloth", suit, new THREE.ConeGeometry(0.017, 0.05, 6), 0.118, 0.085, 0, 0, 0, -0.35);
  } else if (kind === "victim") h.add("fur", "#2a2a2a", new THREE.SphereGeometry(0.118, 18, 12, 0, 6.3, 0, 1.75), -0.012, 0.12, 0, 0, 0, 0.45).add("fur", "#2a2a2a", ball(0.055), -0.12, 0.13, 0);
  else if (n % 2) h.add("cloth", "#1c1c1c", cyl(0.1, 0.112, 0.1, 18), 0, 0.225, 0).add("cloth", "#1c1c1c", cyl(0.185, 0.185, 0.014, 22), 0.02, 0.18, 0).add("cloth", "#eeeeee", cyl(0.114, 0.114, 0.026, 18), 0, 0.195, 0);
  else h.add("cloth", "#dddddd", new THREE.SphereGeometry(0.118, 18, 10, 0, 6.3, 0, 1.4), 0, 0.12, 0);
  wear(BONE.head, h);
  const club = (short: boolean) => K().add("metal", "#c22a1e", cyl(0.016, 0.016, short ? 0.34 : 0.5, 10), 0.0, 0, 0).add("metal", "#ff6a4a", cyl(0.02, 0.02, 0.05, 10), 0, short ? 0.16 : 0.24, 0);
  let held: THREE.Object3D | null = null;
  const inHand = (kit: Kit) => { const g = new THREE.Group(); g.add(...kit.build().children); g.position.set(0, 0.09, 0.03); g.rotation.set(HALF, 0, 0); bones[BONE.handR].add(g); return g; };
  if (devil) { held = inHand(club(false)); wear(BONE.thighR, club(true)).children.forEach((o) => o.position.set(0, -0.16, 0.105)); wear(BONE.hips, K().add("metal", "#b8402c", new RoundedBoxGeometry(0.03, 0.05, 0.07, 1, 0.01), 0.125, 0.09, 0)); }
  else if (kind === "gun") held = inHand(K().box("metal", "#222222", 0, -0.02, 0, 0.035, 0.2, 0.04).box("metal", "#222222", 0, -0.02, -0.05, 0.035, 0.05, 0.1));
  else if (kind === "thug") held = inHand(K().add("wood", "#eeeeee", cyl(0.04, 0.02, 0.72, 10), 0, 0.27, 0));
  cast.keep = false;
  const big = look.size ?? 1; tip.scale.set(big > 1 ? big * 1.12 : 1.04, big > 1 ? big : 1.04, big > 1 ? big * 1.12 : 1.04);
  const now = new Float32Array(WIDE), from = new Float32Array(WIDE), to = new Float32Array(WIDE); let last = "", since = 9, clock = n * 1.7, first = true, bend = 0;
  return {
    root, head: bones[BONE.head], hand: bones[BONE.handR], held,
    /** `spin` tips the whole body forward about the hips. `quick` is how fast one move turns into the next. */
    pose(act: string, speed: number, dt: number, t: number, spin = 0, quick = 14, v = 0) {
      if (act === "sneak" && speed < 0.4) act = "hide"; if (act !== last) { from.set(now); last = act; since = 0; if (!MOVES[act]?.stride) clock = 0; } since += dt;
      const own = OWN[act], m = MOVES[act] ?? MOVES.stand; clock += dt * (own ? 1 : m.stride ? speed / m.stride : m.rate ?? 1);
      if (own) strikePose(own(t, v), t + n, to); else { const at = (m.from ?? 0) + clock + (m.once ? 0 : n * 0.61); sample(m.clip, m.to ? Math.min(m.to, at) : at, !m.once, to); }
      for (const b of FINGERS) for (let k = 0; k < 4; k++) to[3 + b * 4 + k] = GRIP[3 + b * 4 + k];
      const k = first ? 1 : ease(0, 2.4 / quick, since); first = false;
      for (let j = 0; j < 3; j++) now[j] = from[j] + (to[j] - from[j]) * k;
      for (let j = 3; j < WIDE; j += 4) { let d = 0; for (let i = 0; i < 4; i++) d += from[j + i] * to[j + i]; const g = d < 0 ? -k : k; let l = 0; for (let i = 0; i < 4; i++) { now[j + i] = from[j + i] * (1 - k) + to[j + i] * g; l += now[j + i] ** 2; } l = Math.sqrt(l) || 1; for (let i = 0; i < 4; i++) now[j + i] /= l; }
      bones[HIPS].position.set(now[0], now[1], now[2]); for (let b = 0; b < COUNT; b++) bones[b].quaternion.fromArray(now, 3 + b * 4);
      // Tipping happens round the hips, not the feet
      bend = spin; const hy = 0.98 * tip.scale.y; tip.rotation.z = -bend; tip.position.set(-Math.sin(bend) * hy, hy - Math.cos(bend) * hy, 0);
    },
  };
}


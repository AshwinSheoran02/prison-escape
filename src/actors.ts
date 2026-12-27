// Everyone and everything that moves. All of them face +x, like the rules do.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Kit, ball, cyl, pill, ring } from "./kit.ts";

const HALF = Math.PI / 2;
const joint = (parent: THREE.Object3D, x: number, y: number, z: number, kit?: Kit) => { const g = new THREE.Group(); g.position.set(x, y, z); if (kit) g.add(...kit.build().children); parent.add(g); return g; };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

function label(text: string, w: number, h: number, ink: string, back?: string) {
  const c = document.createElement("canvas"); c.width = 256; c.height = Math.round((256 * h) / w);
  const g = c.getContext("2d")!; if (back) { g.fillStyle = back; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${c.height * 0.86}px "Arial Narrow", Impact, sans-serif`; g.fillText(text, c.width / 2, c.height * 0.54, c.width * 0.94);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
}

// ---------------------------------------------------------------- prisoner ---
const ORANGE = "#e8621a", SEAM = "#b8450d", SKIN = "#c98d66", BOOT = "#23252c", HAIR = "#241a15";
const THIGH = 0.43, SHIN = 0.43, FOOT = 0.09;
export type Gait = "idle" | "sneak" | "walk" | "run";

export function makePrisoner(number: string, ghost = false) {
  const root = new THREE.Group(), hips = joint(root, 0, 0.95, 0, new Kit()
    .add("cloth", ORANGE, ball(0.17, 0.92, 0.85, 1.12), 0, 0, 0).add("rubber", BOOT, cyl(0.163, 0.163, 0.05, 18).scale(0.92, 1, 1.1), 0, 0.1, 0).box("metal", "#aab4c2", 0.15, 0.08, 0, 0.02, 0.045, 0.06));
  const chest = joint(hips, 0, 0.1, 0, new Kit()
    .add("cloth", ORANGE, cyl(0.2, 0.155, 0.36, 18).scale(0.78, 1, 1.12), 0, 0.19, 0)
    .add("cloth", ORANGE, ball(0.205, 0.8, 0.6, 1.16), 0, 0.36, 0)
    .add("cloth", SEAM, cyl(0.105, 0.135, 0.07, 14, ).scale(1, 1, 1.15), 0, 0.475, 0).add("cloth", "#e9e6df", ball(0.08, 1, 0.6, 1), 0.055, 0.475, 0)
    .box("cloth", SEAM, 0.163, 0.02, 0, 0.012, 0.42, 0.025).box("cloth", SEAM, 0.158, 0.27, 0.095, 0.014, 0.09, 0.1).box("cloth", SEAM, 0.158, 0.27, -0.095, 0.014, 0.09, 0.1)
    .add("cloth", SEAM, ball(0.075, 1, 0.8, 1), 0, 0.41, 0.2).add("cloth", SEAM, ball(0.075, 1, 0.8, 1), 0, 0.41, -0.2));
  const back = label(number, 0.27, 0.14, "#1d1a18", "#f2ede2"); back.position.set(-0.166, 0.3, 0); back.rotation.set(0, -HALF, 0); chest.add(back);
  const front = label(number, 0.1, 0.05, "#1d1a18", "#f2ede2"); front.position.set(0.176, 0.32, 0.095); front.rotation.y = HALF; chest.add(front);
  const neck = joint(chest, 0.01, 0.48, 0, new Kit().add("skin", SKIN, cyl(0.055, 0.065, 0.12, 12), 0, 0.03, 0));
  const face = new Kit()
    .add("skin", SKIN, ball(0.112, 1.02, 1.16, 0.9, 24), 0, 0.17, 0).add("skin", SKIN, ball(0.082, 1, 0.8, 0.86), 0.035, 0.085, 0)
    .add("skin", "#bd8059", new THREE.ConeGeometry(0.022, 0.06, 8), 0.118, 0.155, 0, 0, 0, 0.25)
    .add("skin", "#a8695a", new RoundedBoxGeometry(0.016, 0.014, 0.05, 2, 0.006), 0.106, 0.087, 0)
    .add("fur", HAIR, new THREE.SphereGeometry(0.119, 22, 12, 0, 6.3, 0, 1.5).scale(1.02, 1.14, 0.93), -0.012, 0.185, 0, 0, 0, 0.32)
    .add("fur", "#4b382d", ball(0.08, 0.95, 0.5, 0.9), 0.032, 0.066, 0);
  for (const s of [-1, 1]) face.add("skin", SKIN, ball(0.028, 0.6, 1.1, 0.45, 10), -0.005, 0.16, s * 0.103).add("paint", "#f6f4ef", ball(0.017, 0.7, 0.8, 1, 10), 0.098, 0.18, s * 0.041).add("paint", "#20262e", ball(0.009, 0.8, 1, 1, 8), 0.109, 0.18, s * 0.041).add("fur", HAIR, new RoundedBoxGeometry(0.016, 0.012, 0.045, 1, 0.005), 0.108, 0.208, s * 0.042, s * 0.15);
  const head = joint(neck, 0, 0.02, 0, face);
  const arms = [1, -1].map((s) => {
    const up = joint(chest, 0, 0.4, s * 0.225, new Kit().add("cloth", ORANGE, pill(0.058, 0.2), 0, -0.13, 0));
    const fore = joint(up, 0, -0.28, 0, new Kit().add("cloth", ORANGE, pill(0.05, 0.1), 0, -0.06, 0).add("cloth", SEAM, cyl(0.055, 0.055, 0.035, 12), 0, -0.125, 0).add("skin", SKIN, cyl(0.036, 0.03, 0.12, 10), 0, -0.19, 0)
      .add("skin", SKIN, ball(0.044, 0.75, 1.25, 0.55, 12), 0, -0.285, 0).add("skin", SKIN, pill(0.012, 0.035, 6), 0.03, -0.27, 0, 0, 0, 0.5)
      .add("metal", "#b9c3d1", ring(0.042, 0.013, 16), 0, -0.225, 0, HALF).add("metal", "#b9c3d1", ring(0.019, 0.006, 10), 0.03, -0.25, 0).add("metal", "#b9c3d1", ring(0.019, 0.006, 10), 0.035, -0.283, 0, 0, HALF));
    return { up, fore, s };
  });
  const legs = [1, -1].map((s) => {
    const thigh = joint(hips, 0, -0.03, s * 0.092, new Kit().add("cloth", ORANGE, pill(0.082, 0.28), 0, -0.2, 0).box("cloth", SEAM, 0, -0.25, s * 0.078, 0.1, 0.13, 0.014));
    const kit = new Kit().add("cloth", ORANGE, pill(0.064, 0.26), 0, -0.17, 0).add("cloth", SEAM, cyl(0.074, 0.07, 0.05, 12), 0, -0.31, 0).add("rubber", BOOT, cyl(0.056, 0.06, 0.12, 12), 0, -0.37, 0);
    if (s > 0) kit.add("rubber", "#15171c", ring(0.075, 0.022, 18), 0, -0.345, 0, HALF).add("rubber", "#15171c", new RoundedBoxGeometry(0.07, 0.07, 0.05, 2, 0.01), 0.02, -0.345, 0.08).add("glow", "#ff2f45", ball(0.014, 1, 1, 1, 8), 0.02, -0.33, 0.108);
    const shin = joint(thigh, 0, -THIGH, 0, kit);
    const foot = joint(shin, 0, -SHIN, 0, new Kit().add("rubber", BOOT, new RoundedBoxGeometry(0.27, 0.09, 0.105, 3, 0.04), 0.055, -0.03, 0).box("rubber", "#d7dbe2", 0.055, -FOOT, 0, 0.275, 0.022, 0.11));
    return { thigh, shin, foot, s };
  });
  if (ghost) {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color("#4fc8ff").multiplyScalar(0.55), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    root.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = m; o.castShadow = false; } });
  }
  root.scale.setScalar(1.12);
  // How each way of moving is held: lean, crouch, stride, arms
  const POSE = {
    idle: { lean: 0.02, off: 0.04, knee: 0.08, swing: 0, lift: 0, arm: 0.0, armOff: 0.05, elbow: 0.2, wide: 0.1, head: 0, air: 0 },
    sneak: { lean: 0.78, off: 0.98, knee: 1.5, swing: 0.36, lift: 0.45, arm: 0.22, armOff: 0.95, elbow: 1.15, wide: 0.32, head: 0.62, air: 0 },
    walk: { lean: 0.05, off: 0.03, knee: 0.1, swing: 0.5, lift: 0.75, arm: 0.42, armOff: 0.02, elbow: 0.28, wide: 0.08, head: 0, air: 0.01 },
    run: { lean: 0.36, off: 0.22, knee: 0.35, swing: 0.95, lift: 1.55, arm: 1.05, armOff: 0.1, elbow: 1.65, wide: 0.14, head: 0.26, air: 0.11 },
  };
  type P = typeof POSE.idle; const now: P = { ...POSE.idle }; let phase = 0;
  return {
    root, get phase() { return phase; },
    pose(gait: Gait, speed: number, dt: number, t: number) {
      const to = POSE[gait], k = 1 - Math.exp(-dt * 11);
      for (const q of Object.keys(now) as (keyof P)[]) now[q] = mix(now[q], to[q], k);
      if (gait === "sneak" && speed < 0.2) { now.swing = mix(now.swing, 0, k * 2); }
      const step = gait === "run" ? 1.55 : gait === "sneak" ? 0.62 : 0.86; phase += (dt * speed * Math.PI) / step;
      let low = 0;
      for (const l of legs) {
        const a = phase + (l.s > 0 ? 0 : Math.PI), th = now.off + Math.sin(a) * now.swing, kn = now.knee + Math.max(0, Math.cos(a)) * now.lift;
        l.thigh.rotation.set(-l.s * now.wide * 0.35, 0, th); l.shin.rotation.z = -kn; l.foot.rotation.z = Math.max(-0.7, kn - th - Math.max(0, -Math.sin(a)) * now.swing * 0.5);
        low = Math.max(low, THIGH * Math.cos(th) + SHIN * Math.cos(th - kn));
      }
      hips.position.y = low + FOOT + 0.03 + Math.abs(Math.sin(phase)) * now.air + Math.sin(t * 2) * 0.004;
      hips.rotation.set(0, Math.sin(phase) * now.swing * 0.22, -now.lean * 0.35);
      chest.rotation.set(0, -Math.sin(phase) * now.swing * 0.42, -now.lean * 0.65 + Math.sin(t * 2) * 0.012);
      head.rotation.set(0, gait === "sneak" || gait === "idle" ? Math.sin(t * 1.3) * 0.5 : 0, now.head);
      for (const m of arms) { const a = Math.sin(phase + (m.s > 0 ? Math.PI : 0)); m.up.rotation.set(-m.s * now.wide, 0, now.armOff + a * now.arm); m.fore.rotation.z = now.elbow + a * now.arm * 0.25; }
    },
  };
}

// ------------------------------------------------------------------- guard ---
const EYE = { calm: new THREE.Color("#ffb02e").multiplyScalar(3), angry: new THREE.Color("#ff2238").multiplyScalar(4) };
export function makeGuard(i: number) {
  const armour = ["#dfe5ee", "#dfe5ee", "#c9d1dc"][i % 3], dark = "#20242d", steel = "#8b95a6", mark = ["#e9a92c", "#3f8fd0", "#e9a92c"][i % 3];
  const root = new THREE.Group();
  const base = new Kit().block("metal", dark, 0, 0.18, 0, 0.62, 0.2, 0.34, 0.05).add("metal", steel, cyl(0.13, 0.2, 0.16, 14), 0, 0.45, 0).box("glow", mark, 0.315, 0.25, 0, 0.012, 0.05, 0.22);
  for (const s of [-1, 1]) {
    // A tracked foot on each side
    const z = s * 0.3; base.block("rubber", "#17191f", 0, 0.0, z, 0.86, 0.32, 0.19, 0.15).block("metal", armour, 0, 0.17, z, 0.6, 0.2, 0.23, 0.05).box("paint", mark, 0, 0.3, z + s * 0.116, 0.3, 0.04, 0.012);
    for (const x of [-0.27, 0, 0.27]) base.add("metal", steel, cyl(x ? 0.09 : 0.075, x ? 0.09 : 0.075, 0.21, 14), x, x ? 0.16 : 0.1, z, HALF).add("metal", dark, cyl(0.035, 0.035, 0.225, 8), x, x ? 0.16 : 0.1, z, HALF);
    for (let q = 0; q < 9; q++) base.box("rubber", "#2b2e36", -0.36 + q * 0.09, -0.004, z, 0.035, 0.02, 0.2).box("rubber", "#2b2e36", -0.3 + q * 0.075, 0.312, z, 0.03, 0.02, 0.2);
  }
  root.add(...base.build().children);
  const waist = joint(root, 0, 0.52, 0, new Kit().add("metal", steel, cyl(0.1, 0.1, 0.24, 12), 0, 0.1, 0).bar("metal", "#c7ced9", [0.13, -0.02, 0.09], [0.13, 0.24, 0.12], 0.026).bar("metal", "#c7ced9", [0.13, -0.02, -0.09], [0.13, 0.24, -0.12], 0.026).bar("rubber", dark, [-0.13, -0.02, 0], [-0.16, 0.24, 0], 0.035));
  const body = new Kit().block("metal", dark, 0, 0.18, 0, 0.4, 0.55, 0.56, 0.08)
    .block("paint", armour, 0.12, 0.34, 0.145, 0.24, 0.36, 0.27, 0.07).block("paint", armour, 0.12, 0.34, -0.145, 0.24, 0.36, 0.27, 0.07).block("paint", armour, 0.1, 0.2, 0, 0.24, 0.13, 0.4, 0.04)
    .add("metal", dark, cyl(0.075, 0.075, 0.03, 20), 0.245, 0.5, 0, 0, 0, HALF).add("glow", i % 3 === 1 ? "#6fb6ff" : "#ffb02e", ring(0.052, 0.014, 20), 0.265, 0.5, 0, 0, HALF)
    .box("paint", mark, 0.243, 0.61, 0.15, 0.012, 0.05, 0.2).box("paint", mark, 0.243, 0.61, -0.15, 0.012, 0.05, 0.2)
    .block("metal", "#39404d", -0.26, 0.24, 0, 0.18, 0.46, 0.44, 0.05).add("metal", steel, cyl(0.06, 0.06, 0.38, 12), -0.37, 0.47, 0.11).add("metal", steel, cyl(0.06, 0.06, 0.38, 12), -0.37, 0.47, -0.11).add("glow", "#28e6ff", cyl(0.064, 0.064, 0.05, 12), -0.37, 0.52, 0.11).add("glow", "#28e6ff", cyl(0.064, 0.064, 0.05, 12), -0.37, 0.52, -0.11)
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
  root.scale.setScalar(1.04);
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
  const root = new THREE.Group(), shell = cargo ? "#e9a92c" : "#343b49", edge = cargo ? "#f1f4f8" : "#8b95a6";
  const k = new Kit().block("paint", shell, 0, -0.1, 0, 0.62, 0.2, 0.36, 0.08).block("metal", "#1d2027", 0.05, 0.07, 0, 0.36, 0.07, 0.26, 0.03).block("metal", edge, -0.2, 0.08, 0, 0.14, 0.05, 0.3, 0.02)
    .add("metal", "#15171c", ball(0.1), 0.24, -0.12, 0).add("glow", cargo ? "#4be08a" : "#ff2f45", ball(0.045, 1, 1, 1, 12), 0.325, -0.14, 0).box("glow", cargo ? "#4be08a" : "#ff2f45", 0.05, 0.145, 0, 0.2, 0.01, 0.03);
  const rotors: THREE.Group[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const x = a * 0.46, z = b * 0.42;
    k.bar("metal", edge, [a * 0.2, 0, b * 0.12], [x, 0.03, z], 0.03).add("paint", shell, new THREE.TorusGeometry(0.27, 0.035, 8, 28).scale(1, 1, 1.9), x, 0.05, z, HALF).add("metal", "#1d2027", cyl(0.045, 0.06, 0.12, 12), x, 0.03, z).add("glow", a > 0 ? "#4be08a" : "#ff4b5e", ball(0.02, 1, 1, 1, 8), x + a * 0.29, 0.05, z);
    const r = joint(root, x, 0.1, z, new Kit().box("metal", "#c7ced9", 0, 0, 0, 0.48, 0.008, 0.035).box("metal", "#c7ced9", 0, 0, 0, 0.035, 0.008, 0.48)); r.add(new THREE.Mesh(new THREE.CircleGeometry(0.245, 24).rotateX(-HALF), disc)); rotors.push(r);
  }
  for (const b of [-1, 1]) k.bar("metal", edge, [-0.2, -0.26, b * 0.16], [0.2, -0.26, b * 0.16], 0.014, 6).bar("metal", edge, [-0.12, -0.26, b * 0.16], [-0.1, -0.08, b * 0.12], 0.012, 6).bar("metal", edge, [0.12, -0.26, b * 0.16], [0.1, -0.08, b * 0.12], 0.012, 6);
  if (cargo) k.block("paint", "#2f6f9e", 0, -0.33, 0, 0.36, 0.2, 0.28, 0.02).box("metal", "#20242d", 0, -0.25, 0, 0.37, 0.03, 0.29).box("glow", "#4be08a", 0, -0.13, 0, 0.3, 0.012, 0.2);
  root.add(...k.build().children);
  return { root, spin(t: number, on: number) { rotors.forEach((r, i) => (r.rotation.y = t * 38 * on * (i % 2 ? 1 : -1))); } };
}

// ---------------------------------------------------------- cameras & arms ---
export function makeCamera() {
  const root = new THREE.Group();
  const k = new Kit().block("paint", "#e8edf3", 0, -0.11, 0, 0.52, 0.22, 0.24, 0.05).block("metal", "#20242d", 0.26, -0.085, 0, 0.08, 0.17, 0.19, 0.03).block("paint", "#c9d1dc", 0.05, 0.1, 0, 0.68, 0.03, 0.3, 0.012).add("metal", "#20242d", cyl(0.08, 0.09, 0.14, 16), 0.34, 0, 0, 0, 0, HALF).box("paint", "#e9a92c", -0.1, -0.03, 0.121, 0.2, 0.05, 0.006).add("metal", "#8b95a6", cyl(0.07, 0.07, 0.16, 12), -0.05, -0.16, 0);
  root.add(...k.build().children); root.rotation.order = "YXZ";
  const mat = new THREE.MeshBasicMaterial({ color: "#ff3045" }), eye = new THREE.Mesh(ball(0.062, 0.4, 1, 1, 16), mat), rim = new THREE.Mesh(ring(0.075, 0.012, 20).rotateY(HALF), mat); eye.position.x = 0.41; rim.position.x = 0.41; root.add(eye, rim);
  return { root, mat };
}
export function makeArm() {
  const root = new THREE.Group(), A = "#e9762c", D = "#20242d", S = "#8b95a6";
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
    .block("paint", "#e8edf3", 0, 1.15, -1.7, 1.9, 1.1, 1.8, 0.1).box("glass", "#8fdcff", 0, 1.65, -0.79, 1.7, 0.42, 0.03).box("glow", "#ffe2a8", 0, 1.68, -0.86, 1.5, 0.34, 0.02).block("paint", "#c9d1dc", 0, 2.25, -1.7, 2.1, 0.12, 2, 0.04).bar("metal", "#8b95a6", [0, 2.3, -1.9], [0, 3.5, -1.9], 0.04).add("glow", "#ff4b5e", ball(0.09), 0, 3.52, -1.9).add("paint", "#b0433a", cyl(0.24, 0.28, 0.8, 16), 0.5, 2.7, -2.2).box("metal", "#8b95a6", 0, 3.1, -1.9, 0.9, 0.08, 0.12);
  for (const [x, z, c] of [[-0.6, 0.5, "#c27a2c"], [0.55, 0.45, "#4a7f5c"], [0, 1.6, "#4c6a86"]] as const) k.block("paint", c, x, 1.15, z, 0.9, 0.7, 0.9, 0.04).box("metal", "#20242d", x, 1.45, z, 0.92, 0.06, 0.92);
  for (const x of [-1.4, 1.4]) { k.bar("metal", "#dfe5ee", [x, 1.6, -0.6], [x, 1.6, 1.4], 0.025); for (const z of [-0.6, 0.4, 1.4]) k.bar("metal", "#dfe5ee", [x, 1.1, z], [x, 1.6, z], 0.02); for (const z of [-2, 0, 1]) k.add("rubber", "#17191f", ring(0.2, 0.08, 14), x * 1.09, 0.7, z, 0, HALF); }
  const g = k.build(), root = new THREE.Group(); root.add(g); return root;
}
export function makeBuoy() {
  const g = new Kit().add("paint", "#c23b33", cyl(0.42, 0.5, 0.4, 16), 0, 0.05, 0).add("paint", "#e8edf3", cyl(0.2, 0.4, 0.5, 12), 0, 0.5, 0).add("paint", "#c23b33", cyl(0.1, 0.2, 0.35, 12), 0, 0.9, 0).add("glow", "#ff4b5e", ball(0.1), 0, 1.14, 0).build(); return g;
}

// ------------------------------------------------------------------ donkey ---
export function makeDonkey() {
  const G = "#8d8a92", L = "#d9d2c8", D = "#3a353c", root = new THREE.Group();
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

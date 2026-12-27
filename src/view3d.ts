// The cartoon 3D view: a model prison with the roofs off. Everything is built
// from a few simple shapes in code, so there are no model files to load.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BEACON, CAMERAS, CONSOLE, DONKEY, EXIT_AREA, H, TOWER, W, doors, props, searchlights } from "./map.ts";
import { DRONE_VIEW, GUARD_FOV, GUARD_RANGE } from "./sim.ts";
import { C, fan, paintFloor, wallRuns, type Frame, type View } from "./art.ts";

const WALL = 1.25;
const steps = new THREE.DataTexture(new Uint8Array([110, 175, 225, 255]), 4, 1, THREE.RedFormat);
steps.needsUpdate = true;
const toon = (color: string, extra: Partial<THREE.MeshToonMaterialParameters> = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps, ...extra });
const inkMat = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });

/** Collects coloured shapes and turns them into one mesh plus one dark outline. */
class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private lines: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, outline = 0.05, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    if (outline) {
      const o = g.clone();
      o.scale(1 + (2 * outline) / size.x, 1 + (2 * outline) / size.y, 1 + (2 * outline) / size.z);
      o.rotateY(ry); o.translate(x, y, z);
      this.lines.push(o);
    }
    g.rotateY(ry); g.translate(x, y, z);
    const c = new THREE.Color(color), n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    this.parts.push(g);
    return this;
  }
  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number, outline = 0.05) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, outline);
  }
  build(shadow = true) {
    const out = new THREE.Group();
    const m = new THREE.Mesh(mergeGeometries(this.parts), toon("#ffffff", { vertexColors: true }));
    m.castShadow = m.receiveShadow = shadow;
    out.add(m);
    if (this.lines.length) out.add(new THREE.Mesh(mergeGeometries(this.lines), inkMat));
    return out;
  }
}
const ball = (r: number, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(sx, sy, sz); return g; };
const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);

function buildPrison() {
  const k = new Kit();
  for (const r of wallRuns()) {
    k.box(C.wall, r.x + r.w / 2, 0, r.y + r.h / 2, r.w, WALL, r.h, 0.05);
    k.box(C.wallTop, r.x + r.w / 2, WALL, r.y + r.h / 2, r.w, 0.09, r.h, 0);
  }
  for (const p of props) {
    const cx = p.x + p.w / 2, cz = p.y + p.h / 2;
    switch (p.kind) {
      case "bed": k.box("#8fa2d8", cx, 0.18, cz, 0.82, 0.22, 0.9, 0.04).box("#ffffff", cx, 0.4, cz - 0.25, 0.6, 0.12, 0.26, 0.02); break;
      case "crate":
        for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
          const x = p.x + i + 0.5, z = p.y + j + 0.5, h = 0.9 + ((p.x * 7 + i * 3 + j * 5) % 3) * 0.22;
          k.box("#c98d4b", x, 0, z, 0.92, h, 0.92).box("#e6b06c", x, h - 0.16, z, 0.98, 0.14, 0.98, 0).box("#e6b06c", x, 0.02, z, 0.98, 0.14, 0.98, 0);
        }
        break;
      case "rack":
        k.box("#27304f", cx, 0, cz, p.w, 1.35, 0.85);
        for (let i = 0; i < p.w * 3; i++) k.box(i % 4 ? C.ghost : C.good, p.x + 0.17 + i / 3, 0.5 + (i % 3) * 0.24, cz + 0.44, 0.14, 0.1, 0.02, 0);
        break;
      case "desk":
        k.box("#d7def5", cx, 0, cz, p.w, 0.55, 0.8);
        for (let i = 0; i < p.w; i++) k.box("#27304f", p.x + i + 0.5, 0.55, cz - 0.1, 0.7, 0.45, 0.1, 0.03).box("#37d0e8", p.x + i + 0.5, 0.6, cz - 0.03, 0.6, 0.34, 0.03, 0);
        break;
      case "belt":
        k.box("#39405e", cx, 0, cz, p.w, 0.45, 0.85).box("#23283c", cx, 0.45, cz, p.w, 0.05, 0.6, 0);
        for (let i = 1; i < p.w; i += 3) k.box(i % 2 ? "#c98d4b" : "#d9574a", p.x + i, 0.5, cz, 0.55, 0.4, 0.5, 0.03);
        break;
      case "generator":
        k.box("#e0a92e", cx, 0, cz, p.w, 1.1, p.h);
        for (const s of [-1.4, 0, 1.4]) k.add(cyl(0.5, 0.55, 0.7), "#39405e", cx + s, 1.45, cz);
        k.box(C.danger, cx, 0.45, cz + p.h / 2 + 0.01, 1.4, 0.3, 0.04, 0);
        break;
      case "container": {
        const c = (p.x + p.y) % 2 ? "#d9574a" : "#3f8fd0";
        k.box(c, cx, 0, cz, p.w, 1.5, p.h);
        for (let i = 0.5; i < Math.max(p.w, p.h); i += 0.5) p.w > p.h ? k.box(C.ink, p.x + i, 0.1, p.y + p.h, 0.06, 1.3, 0.03, 0) : k.box(C.ink, p.x + p.w, 0.1, p.y + i, 0.03, 1.3, 0.06, 0);
        break;
      }
      case "bench": k.box("#b98a5a", cx, 0.3, cz, p.w - 0.1, 0.14, p.h - 0.3).box("#39405e", cx, 0, cz, p.w * 0.7, 0.3, Math.max(0.2, p.h * 0.5), 0); break;
      case "tower":
        k.box("#7d8ac4", cx, 0, cz, 2.2, 3.2, 2.2, 0.07).add(cyl(1.9, 1.5, 0.5, 8), "#a9b6e8", cx, 3.4, cz, 0.07)
          .add(cyl(1.4, 1.4, 0.9, 8), "#37d0e8", cx, 4.1, cz, 0.05).add(cyl(0.2, 1.9, 0.7, 8), "#39436a", cx, 4.9, cz, 0.07);
    }
  }
  // Console and beacon
  for (const o of [CONSOLE, BEACON]) k.box("#39436a", o.x, 0, o.y, 0.6, 0.7, 0.4);
  k.box("#8a5a3a", 130.2, -0.3, 38.5, 5, 0.32, 7, 0.05); // the dock
  return k.build();
}

function buildPerson(ghost = false) {
  const g = new THREE.Group();
  const mat = (c: string) => ghost ? new THREE.MeshBasicMaterial({ color: C.ghost, transparent: true, opacity: 0.42, depthWrite: false }) : toon(c);
  const part = (geo: THREE.BufferGeometry, c: string, x: number, y: number, z: number, parent: THREE.Object3D = g, line = 1.12) => {
    const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.castShadow = !ghost; parent.add(m);
    if (!ghost && line) { const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(line); m.add(o); }
    return m;
  };
  // Faces +x, like the rules do
  part(new THREE.CapsuleGeometry(0.27, 0.36, 4, 14), C.prisoner, 0, 0.78, 0);
  part(cyl(0.285, 0.285, 0.09), "#ffd2a8", 0, 0.86, 0, g, 0);
  const head = part(ball(0.31), C.skin, 0.02, 1.42, 0);
  part(ball(0.32, 1, 0.72, 1.02), "#4a2b1a", -0.06, 0.12, 0, head, 0);
  for (const s of [-1, 1]) {
    part(ball(0.085), "#ffffff", 0.25, 0.02, s * 0.12, head, 0);
    part(ball(0.045), C.ink, 0.32, 0.02, s * 0.11, head, 0);
  }
  part(ball(0.06), "#e39a74", 0.31, -0.06, 0, head, 0);
  const limb = (x: number, y: number, z: number, len: number, r: number, c: string, end: string) => {
    const p = new THREE.Group(); p.position.set(x, y, z); g.add(p);
    part(new THREE.CapsuleGeometry(r, len, 3, 8), c, 0, -len / 2, 0, p);
    part(ball(r * 1.35, 1.3, 0.8, 1), end, 0.03, -len - r * 0.4, 0, p);
    return p;
  };
  const legs = [limb(0, 0.52, 0.14, 0.3, 0.1, "#d95f0e", "#26304f"), limb(0, 0.52, -0.14, 0.3, 0.1, "#d95f0e", "#26304f")];
  const arms = [limb(0, 1.02, 0.33, 0.3, 0.08, C.prisoner, C.skin), limb(0, 1.02, -0.33, 0.3, 0.08, C.prisoner, C.skin)];
  return {
    g,
    pose(phase: number, amt: number, crouch: boolean) {
      const s = Math.sin(phase) * amt;
      legs[0].rotation.z = s; legs[1].rotation.z = -s; arms[0].rotation.z = -s; arms[1].rotation.z = s;
      g.position.y = Math.abs(Math.cos(phase)) * 0.07 * amt;
      g.scale.y = crouch ? 0.8 : 1; g.rotation.z = crouch ? -0.12 : -0.08 * amt;
    },
  };
}

function buildRobot() {
  const g = new Kit()
    .add(cyl(0.3, 0.3, 0.26, 18).rotateX(Math.PI / 2), "#26304f", 0, 0.3, 0, 0.05)
    .add(cyl(0.12, 0.12, 0.3, 10).rotateX(Math.PI / 2), C.warn, 0, 0.3, 0, 0)
    .add(new THREE.CapsuleGeometry(0.36, 0.42, 5, 16), C.robot, 0, 0.98, 0, 0.05)
    .add(cyl(0.37, 0.37, 0.1, 16), "#4a68d8", 0, 0.86, 0, 0)
    .add(ball(0.34, 1, 0.82, 1), C.robot, 0, 1.62, 0, 0.05)
    .add(ball(0.27, 0.6, 0.55, 1.05), C.ink, 0.2, 1.62, 0, 0)
    .add(cyl(0.02, 0.02, 0.26, 6), C.ink, 0, 2.0, 0, 0)
    .add(new THREE.CapsuleGeometry(0.09, 0.4, 3, 8), "#c5cff5", 0.05, 0.95, 0.46, 0.04)
    .add(new THREE.CapsuleGeometry(0.09, 0.4, 3, 8), "#c5cff5", 0.05, 0.95, -0.46, 0.04)
    .build();
  const eye = new THREE.Mesh(ball(0.1, 0.5, 0.6, 2.1), new THREE.MeshBasicMaterial({ color: C.warn }));
  eye.position.set(0.35, 1.63, 0);
  const lamp = new THREE.Mesh(ball(0.07), eye.material); lamp.position.y = 2.15;
  g.add(eye, lamp);
  return { g, eye: eye.material as THREE.MeshBasicMaterial };
}

function buildDrone(color: string) {
  const k = new Kit().add(ball(0.36, 1, 0.55, 1), color, 0, 0, 0, 0.05).add(ball(0.14), C.danger, 0.28, -0.05, 0, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(new THREE.BoxGeometry(0.7, 0.07, 0.09), "#39436a", a * 0.35, 0.05, b * 0.35, 0.02, (-a * b * Math.PI) / 4);
  const g = k.build(), rotors: THREE.Mesh[] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), new THREE.MeshBasicMaterial({ color: "#dfe8ff", transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2; r.position.set(a * 0.6, 0.16, b * 0.6); g.add(r); rotors.push(r);
  }
  return g;
}

function buildDonkey() {
  const k = new Kit(), grey = "#8b8794", dark = "#4b4754";
  k.add(ball(0.55, 1.5, 0.95, 0.9), grey, 0, 1.05, 0, 0.05);
  for (const x of [-0.5, 0.5]) for (const z of [-0.24, 0.24]) k.add(cyl(0.11, 0.1, 0.7, 8), grey, x, 0.42, z, 0.04).add(cyl(0.12, 0.13, 0.16, 8), dark, x, 0.08, z, 0.03);
  const neck = cyl(0.2, 0.28, 0.75, 10).rotateZ(-0.6);
  k.add(neck, grey, 0.85, 1.5, 0, 0.04).add(ball(0.3, 1.35, 0.95, 0.9), grey, 1.2, 1.88, 0, 0.05).add(ball(0.23, 1.15, 0.9, 1), "#e6dfd8", 1.58, 1.76, 0, 0.04);
  for (const z of [-0.17, 0.17]) k.add(ball(0.1), "#ffffff", 1.36, 2.06, z, 0.02).add(ball(0.05), C.ink, 1.45, 2.07, z, 0).add(ball(0.1, 0.6, 2.9, 0.8), grey, 1.0, 2.35, z * 1.5, 0.04);
  k.add(cyl(0.5, 0.5, 0.06, 18), "#e8c56a", 1.12, 2.2, 0, 0.03).add(cyl(0.24, 0.29, 0.24, 14), "#d8a84a", 1.12, 2.33, 0, 0.03);
  k.add(cyl(0.05, 0.08, 0.6, 6).rotateZ(-0.4), dark, -0.92, 0.95, 0, 0.03);
  return k.build();
}

export function make3d(): View {
  const el = document.createElement("canvas");
  const r = new THREE.WebGLRenderer({ canvas: el, antialias: true, powerPreference: "high-performance" });
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.sea);
  const cam = new THREE.PerspectiveCamera(34, 1, 1, 400);
  scene.add(new THREE.HemisphereLight("#cfdcff", "#5a4a78", 2.1));
  const sun = new THREE.DirectionalLight("#fff0d6", 2.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // Sea, rock and the painted floor
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ color: C.sea }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, -2.4, H / 2); scene.add(sea);
  const foam = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 0.05, 0.22), new THREE.MeshBasicMaterial({ color: "#2f79a8" }), 160);
  scene.add(foam);
  const rock = new Kit().box("#39436a", W / 2 - 1, -2.6, H / 2 - 0.5, W - 5, 2.55, H - 4, 0.2);
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2, x = W / 2 - 1 + Math.cos(a) * (W / 2 - 1), z = H / 2 + Math.sin(a) * (H / 2 - 1);
    const px = Math.max(1, Math.min(W - 4, W / 2 + (x - W / 2) * 1.35)), pz = Math.max(1, Math.min(H - 2, H / 2 + (z - H / 2) * 1.35));
    if (pz > 33 && pz < 44 && px > 120) continue;
    rock.add(new THREE.DodecahedronGeometry(1.4 + (i % 4) * 0.45), i % 2 ? "#4a5580" : "#39436a", px, -1.7, pz, 0.08, i);
  }
  const rocks = rock.build(); scene.add(rocks);
  const K = 24, cv = document.createElement("canvas"); cv.width = W * K; cv.height = H * K;
  paintFloor(cv.getContext("2d")!, K);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), toon("#ffffff", { map: tex, transparent: true }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0.01, H / 2); floor.receiveShadow = true; scene.add(floor);
  scene.add(buildPrison());

  // Doors
  const doorMeshes = doors.map((d) => {
    const c = d.kind === "staff" ? "#37d0e8" : d.kind === "tide" ? C.good : C.warn, wide = d.w > d.h;
    const pair = [0, 1].map(() => {
      const m = new Kit().box(c, 0, 0, 0, wide ? d.w / 2 : 0.24, WALL * 0.95, wide ? 0.24 : d.h / 2, 0.04).build();
      scene.add(m); return m;
    });
    return { d, wide, pair, open: 0 };
  });
  const cams = CAMERAS.map((c) => {
    const g = new Kit().box("#eef2ff", 0, -0.14, 0, 0.6, 0.28, 0.32, 0.04).build(); g.position.set(c.x, 1.75, c.y);
    const eye = new THREE.Mesh(ball(0.1), new THREE.MeshBasicMaterial({ color: C.danger })); eye.position.x = 0.32; g.add(eye); scene.add(g);
    return { g, eye: eye.material as THREE.MeshBasicMaterial };
  });

  // Sight: one mesh, refilled each frame with whatever is near
  const MAXV = 6000, posA = new Float32Array(MAXV * 3), colA = new Float32Array(MAXV * 4);
  const sight = new THREE.BufferGeometry();
  sight.setAttribute("position", new THREE.BufferAttribute(posA, 3).setUsage(THREE.DynamicDrawUsage));
  sight.setAttribute("color", new THREE.BufferAttribute(colA, 4).setUsage(THREE.DynamicDrawUsage));
  const sightMesh = new THREE.Mesh(sight, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  sightMesh.frustumCulled = false; sightMesh.renderOrder = 2; scene.add(sightMesh);
  const tint = new THREE.Color();
  let n = 0;
  const vert = (x: number, z: number, a: number) => { posA.set([x, 0.06, z], n * 3); colA.set([tint.r, tint.g, tint.b, a], n * 4); n++; };
  const putFan = (pts: number[], x: number, y: number, c: string, a: number) => {
    if (n + pts.length * 1.5 > MAXV) return;
    tint.set(c);
    for (let i = 0; i + 3 < pts.length; i += 2) { vert(x, y, a * 1.5); vert(pts[i], pts[i + 1], a * 0.75); vert(pts[i + 2], pts[i + 3], a * 0.75); }
  };
  const putDisc = (x: number, y: number, rad: number, c: string, a: number, inner = 0) => {
    if (n + 144 > MAXV) return;
    tint.set(c);
    for (let i = 0; i < 24; i++) {
      const p = (i / 24) * Math.PI * 2, q = ((i + 1) / 24) * Math.PI * 2;
      const X = (t: number, k: number) => x + Math.cos(t) * k, Y = (t: number, k: number) => y + Math.sin(t) * k;
      vert(X(p, inner), Y(p, inner), a); vert(X(p, rad), Y(p, rad), a); vert(X(q, rad), Y(q, rad), a);
      if (inner) { vert(X(p, inner), Y(p, inner), a); vert(X(q, rad), Y(q, rad), a); vert(X(q, inner), Y(q, inner), a); }
    }
  };

  const hero = buildPerson(), ghost = buildPerson(true), donkey = buildDonkey();
  donkey.position.set(DONKEY.x - 0.4, 0, DONKEY.y);
  scene.add(hero.g, ghost.g, donkey);
  const robots = Array.from({ length: 17 }, () => { const b = buildRobot(); scene.add(b.g); return b; });
  const drones = [0, 1, 2].map(() => { const d = buildDrone("#8fa2d8"); scene.add(d); return d; });
  const cargo = buildDrone(C.good); cargo.scale.setScalar(2.8); scene.add(cargo);
  const boat = new Kit().box("#d9574a", 0, 0, 0, 3, 1.1, 6.4, 0.08).box("#ffffff", 0, 1.1, -1.2, 2, 1.3, 2.2, 0.06).box("#37d0e8", 0, 1.7, -0.08, 1.6, 0.5, 0.05, 0).box("#c98d4b", 0, 1.1, 1.7, 1.6, 0.8, 1.6).build();
  scene.add(boat);
  const buttons = [CONSOLE, BEACON].map((o) => { const m = new THREE.Mesh(ball(0.24, 1, 0.6, 1), new THREE.MeshBasicMaterial({ color: C.warn })); m.position.set(o.x, 0.78, o.y); scene.add(m); return m; });
  const cans = [0, 1, 2].map(() => { const m = new THREE.Mesh(cyl(0.1, 0.1, 0.24, 10), toon("#ff5a5f")); m.castShadow = true; scene.add(m); return m; });
  const marks = Array.from({ length: 6 }, () => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.setScalar(1.1); s.visible = false; scene.add(s);
    return { s, c, text: "" };
  });

  const eye = { x: W / 2, z: H / 2, d: 150, tilt: 1.05 };
  const m4 = new THREE.Matrix4(), hit = new THREE.Vector3(), rayc = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let w = 1, h = 1, stride = 0, wasWide = true;
  const alarmBg = new THREE.Color("#5c1230"), seaBg = new THREE.Color(C.sea);
  return {
    el,
    resize(a, b, dpr) { w = a; h = b; r.setPixelRatio(Math.min(dpr, 2)); r.setSize(a, b, false); cam.aspect = a / b; cam.updateProjectionMatrix(); },
    pick(px, py) {
      rayc.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, 1 - (py / h) * 2), cam);
      rayc.ray.intersectPlane(ground, hit); return { x: hit.x, y: hit.z };
    },
    draw(f, dt) {
      const { sim, now } = f, wide = f.overview || f.menu;
      // Camera
      const fit = Math.max(150, 215 / cam.aspect);
      const want = wide ? { x: W / 2 - (f.menu ? 24 : 0), z: H / 2 + (f.menu ? 6 : 0), d: f.menu ? fit * 0.86 : fit, tilt: f.menu ? 0.88 : 1.2 }
        : { x: f.player.x, z: f.player.y + 0.6, d: 27 * Math.max(1, 1.25 / cam.aspect), tilt: 1.02 };
      const e = 1 - Math.exp(-dt * (wide || wasWide ? 3.2 : 9));
      if (!wide && eye.d < 34) wasWide = false; if (wide) wasWide = true;
      eye.x += (want.x - eye.x) * e; eye.z += (want.z - eye.z) * e; eye.d += (want.d - eye.d) * e; eye.tilt += (want.tilt - eye.tilt) * e;
      const sway = f.menu ? Math.sin(now * 0.12) * 0.35 : 0;
      cam.position.set(eye.x + Math.sin(sway) * Math.cos(eye.tilt) * eye.d, Math.sin(eye.tilt) * eye.d, eye.z + Math.cos(sway) * Math.cos(eye.tilt) * eye.d);
      cam.lookAt(eye.x, 0.6, eye.z);
      const span = Math.min(80, 12 + eye.d * 0.55);
      if (sun.shadow.camera.right !== span) { Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 260 }); sun.shadow.camera.updateProjectionMatrix(); }
      sun.position.set(eye.x - 45, 90, eye.z - 38); sun.target.position.set(eye.x, 0, eye.z);
      (scene.background as THREE.Color).lerp(sim.alarm > 0 ? alarmBg : seaBg, Math.min(1, dt * 3));
      sun.color.set(sim.alarm > 0 && Math.sin(now * 7) > 0 ? "#ff8a8a" : "#fff0d6");
      for (let i = 0; i < 160; i++) {
        const a = (i * 2.399) % (Math.PI * 2), d = 0.62 + ((i * 37) % 50) / 60;
        m4.makeTranslation(W / 2 + Math.cos(a) * W * d + Math.sin(now * 0.6 + i) * 1.2, -2.35, H / 2 + Math.sin(a) * H * d); foam.setMatrixAt(i, m4);
      }
      foam.instanceMatrix.needsUpdate = true;

      // Sight
      n = 0;
      const reach = wide ? 999 : 24;
      const near = (x: number, y: number, k = 0) => Math.abs(x - eye.x) < reach + k && Math.abs(y - eye.z) < reach + k;
      const rays = wide ? 6 : 14;
      if (sim.camsOff <= 0) CAMERAS.forEach((c, i) => { if (near(c.x, c.y)) putFan(fan(sim, c.x, c.y, sim.camDir(i), c.fov, c.range, rays), c.x, c.y, C.danger, 0.32); });
      putFan(fan(sim, TOWER.x, TOWER.y, sim.towerDir(), TOWER.fov, TOWER.range, 10), TOWER.x, TOWER.y, "#fff0b0", 0.34);
      if (sim.camsOff <= 0) for (const l of searchlights(sim.t)) putDisc(l.x, l.y, l.r, "#fff0b0", 0.5);
      f.guards.forEach((g, i) => { if (near(g.x, g.y)) putFan(fan(sim, g.x, g.y, g.dir, GUARD_FOV, GUARD_RANGE, rays), g.x, g.y, sim.guards[i].mode === "patrol" ? "#ff9a3c" : C.danger, 0.36); });
      for (const s of f.noises) putDisc(s.x, s.y, s.r * Math.min(1, s.age * 2.5), "#ffffff", Math.max(0, 0.45 - s.age * 0.9), Math.max(0.01, s.r * Math.min(1, s.age * 2.5) - 0.12));
      if (!wide) putDisc(f.player.x, f.player.y, 0.62, C.prisoner, 0.85, 0.5);
      f.drones.forEach((d, i) => { if (sim.drones[i].mode === "hunt") putDisc(d.x, d.y, DRONE_VIEW, C.danger, 0.4); });
      sight.setDrawRange(0, n); sight.attributes.position.needsUpdate = sight.attributes.color.needsUpdate = true;

      // Fittings
      doorMeshes.forEach((o, i) => {
        o.open += ((sim.open[i] ? 1 : 0) - o.open) * Math.min(1, dt * 12);
        const { d, wide: hz, pair } = o, half = (hz ? d.w : d.h) / 2, slide = o.open * half * 0.92;
        pair.forEach((m, s) => {
          const off = (s ? 1 : -1) * (half / 2 + slide);
          m.position.set(d.x + d.w / 2 + (hz ? off : 0), 0, d.y + d.h / 2 + (hz ? 0 : off));
        });
      });
      cams.forEach((c, i) => { c.g.rotation.y = -sim.camDir(i); c.eye.color.set(sim.camsOff > 0 ? "#444a60" : C.danger); });
      (buttons[0].material as THREE.MeshBasicMaterial).color.set(sim.camsOff > 0 ? C.good : C.warn);
      (buttons[1].material as THREE.MeshBasicMaterial).color.set(sim.cargoAt >= 0 ? C.good : C.warn);
      buttons.forEach((b) => b.scale.setScalar(1 + Math.sin(now * 4) * 0.12));

      // People and machines
      stride += dt * sim.p.speed * 3.1;
      hero.pose(stride, Math.min(1, sim.p.speed / 4) * 0.95, sim.p.sneak);
      hero.g.position.x = f.player.x; hero.g.position.z = f.player.y; hero.g.rotation.y = -f.player.dir;
      ghost.g.visible = !!f.ghost;
      if (f.ghost) { ghost.pose(now * 12, 0.8, false); ghost.g.position.x = f.ghost.x; ghost.g.position.z = f.ghost.y; ghost.g.rotation.y = -f.ghost.dir; }
      marks.forEach((m) => (m.s.visible = false));
      let mk = 0;
      f.guards.forEach((g, i) => {
        const b = robots[i]; if (!b) return;
        const mode = sim.guards[i].mode;
        b.g.visible = near(g.x, g.y); b.g.position.set(g.x, Math.sin(now * 5 + i) * 0.03, g.y); b.g.rotation.y = -g.dir; b.eye.color.set(mode === "patrol" ? C.warn : C.danger);
        if (mode !== "patrol" && b.g.visible && mk < marks.length) {
          const m = marks[mk++], t = mode === "chase" ? "!" : "?";
          if (m.text !== t) {
            m.text = t; const c = m.c.getContext("2d")!; c.clearRect(0, 0, 64, 64); c.font = '400 56px "Lilita One", Impact, sans-serif'; c.textAlign = "center"; c.textBaseline = "middle";
            c.lineWidth = 10; c.strokeStyle = C.ink; c.strokeText(t, 32, 34); c.fillStyle = t === "!" ? C.danger : C.warn; c.fillText(t, 32, 34); m.s.material.map!.needsUpdate = true;
          }
          m.s.visible = true; m.s.position.set(g.x, 2.9, g.y);
        }
      });
      f.drones.forEach((d, i) => {
        const hunt = sim.drones[i].mode === "hunt", home = Math.hypot(d.x - 84.5 - i * 2, d.y - 16.5) < 0.4;
        const y = hunt || !home ? 3 + Math.sin(now * 3 + i) * 0.2 : 0.35;
        drones[i].position.set(d.x, drones[i].position.y + (y - drones[i].position.y) * Math.min(1, dt * 4), d.y);
      });
      const pad = EXIT_AREA.drone, until = sim.cargoAt - sim.t, away = sim.cargoAt < 0 ? 1 : until > 0 ? Math.min(1, until / 5) : Math.min(1, Math.max(0, -until - 9) / 3);
      cargo.visible = away < 1; cargo.position.set(pad.x + pad.w / 2, 1.2 + away * 26, pad.y + pad.h / 2 - away * 12);
      const bx = sim.boatIn() ? 129.4 : 141; boat.position.x += (bx - boat.position.x) * Math.min(1, dt * 2.5); if (Math.abs(boat.position.x) < 1) boat.position.x = bx;
      boat.position.set(boat.position.x, -1.5 + Math.sin(now * 1.5) * 0.12, 38.5);
      donkey.rotation.z = sim.bray > 6.5 ? Math.sin(now * 28) * 0.08 : 0; donkey.position.y = sim.bray > 6.5 ? Math.abs(Math.sin(now * 16)) * 0.18 : 0;
      cans.forEach((m, i) => { const c = sim.cans[i]; m.visible = !!c; if (c) { m.position.set(c.x, 0.12 + Math.sin(Math.min(1, c.life / 0.75) * Math.PI) * 1.4, c.y); m.rotation.x = c.life * 20; } });
      r.render(scene, cam);
    },
  };
}

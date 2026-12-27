// The 3D view: puts the scenery, the people and the light together every frame.
import * as THREE from "three";
import { BEACON, CAMERAS, CONSOLE, DONKEY, EXIT_AREA, H, PATROLS, PICKUPS, START, T, TOWER, W, at, doors, props, searchlights, tiles } from "./map.ts";
import { DRONE_VIEW, GUARD_FOV, GUARD_RANGE, MAX_CANS } from "./sim.ts";
import { C, fan, type Frame, type View } from "./art.ts";
import { Pipeline, WATER_Y, addSky, beamMaterial, islandGeometry, makeWater, surfaceMaterial } from "./effects.ts";
import { Kit, ball, cyl, neon } from "./kit.ts";
import { makeFloor } from "./floor.ts";
import { WALL, makeScenery } from "./scenery.ts";
import { makeArm, makeBoat, makeBuoy, makeCamera, makeDonkey, makeDrone, makeGuard, makePrisoner, type Gait } from "./actors.ts";

const TAU = Math.PI * 2, HALF = Math.PI / 2;
const RED = neon("#ff2a3c", 1), GOLD = neon("#ffd98a", 1), AMBER = neon("#ff9430", 1), WHITE = neon("#dff0ff", 1), ORANGE = neon("#ff6a1c", 1), CYAN = neon("#3fd0ff", 1), GREEN = neon("#4be08a", 1), DUST = neon("#c9b79a", 1);

/** Everything made of light: beams, rings, sparks. One mesh, refilled each frame. */
class Light {
  private max = 60000; n = 0;
  private pos = new Float32Array(this.max * 3); private tint = new Float32Array(this.max * 4); private band = new Float32Array(this.max);
  private geo = new THREE.BufferGeometry(); mesh: THREE.Mesh; right = new THREE.Vector3(1, 0, 0); up = new THREE.Vector3(0, 1, 0);
  constructor() {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute("band", new THREE.BufferAttribute(this.band, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, beamMaterial()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  v(x: number, y: number, z: number, c: THREE.Color, a: number, band = -1) {
    const i = this.n; if (i >= this.max) return; this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z; this.tint[i * 4] = c.r; this.tint[i * 4 + 1] = c.g; this.tint[i * 4 + 2] = c.b; this.tint[i * 4 + 3] = a; this.band[i] = band;
  }
  /** A flat bar on the ground from p to q. */
  line(px: number, pz: number, qx: number, qz: number, w: number, c: THREE.Color, a: number, b = a, y = 0.05) {
    const l = Math.hypot(qx - px, qz - pz) || 1, nx = (-(qz - pz) / l) * w * 0.5, nz = ((qx - px) / l) * w * 0.5;
    this.v(px - nx, y, pz - nz, c, a); this.v(px + nx, y, pz + nz, c, a); this.v(qx + nx, y, qz + nz, c, b); this.v(px - nx, y, pz - nz, c, a); this.v(qx + nx, y, qz + nz, c, b); this.v(qx - nx, y, qz - nz, c, b);
  }
  hoop(x: number, z: number, r: number, w: number, c: THREE.Color, a: number, y = 0.06, n = 48, from = 0, to = TAU) {
    if (a <= 0.002) return;
    for (let i = 0; i < n; i++) {
      const p = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n, r0 = Math.max(0, r - w), cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
      // Bright outer edge that fades towards the middle
      this.v(x + cp * r0, y, z + sp * r0, c, 0); this.v(x + cp * r, y, z + sp * r, c, a); this.v(x + cq * r, y, z + sq * r, c, a);
      this.v(x + cp * r0, y, z + sp * r0, c, 0); this.v(x + cq * r, y, z + sq * r, c, a); this.v(x + cq * r0, y, z + sq * r0, c, 0);
    }
  }
  /** A soft round puff that always faces the camera. */
  puff(x: number, y: number, z: number, r: number, c: THREE.Color, a: number) {
    if (a <= 0.002) return; const R = this.right, U = this.up;
    for (let i = 0; i < 8; i++) { const p = (i / 8) * TAU, q = ((i + 1) / 8) * TAU, f = (t: number) => { const s = Math.cos(t) * r, u = Math.sin(t) * r; this.v(x + R.x * s + U.x * u, y + R.y * s + U.y * u, z + R.z * s + U.z * u, c, 0); }; this.v(x, y, z, c, a); f(p); f(q); }
  }
  /** Light leaving a lens and landing on the ground: a solid beam, its footprint and a bright rim. */
  beam(x: number, y: number, z: number, footX: number, footZ: number, pts: number[], c: THREE.Color, k: number) {
    const n = pts.length / 2, G = 0.045, far = (i: number) => Math.hypot(pts[i * 2] - x, pts[i * 2 + 1] - z);
    for (let i = 0; i < n - 1; i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3], fa = far(i), fb = far(i + 1);
      this.v(x, y, z, c, 0.5 * k, 0); this.v(ax, G, az, c, 0.05 * k, fa); this.v(bx, G, bz, c, 0.05 * k, fb);
      this.v(footX, G, footZ, c, 0.12 * k, 0); this.v(ax, G, az, c, 0.3 * k, fa); this.v(bx, G, bz, c, 0.3 * k, fb);
      this.line(ax, az, bx, bz, 0.09, c, 1.5 * k);
    }
    for (const i of [0, n - 1]) {
      const ax = pts[i * 2], az = pts[i * 2 + 1];
      this.v(x, y, z, c, 0.55 * k, 0); this.v(footX, G, footZ, c, 0.1 * k, y); this.v(ax, G, az, c, 0.1 * k, far(i));
      this.line(footX, footZ, ax, az, 0.07, c, 0.3 * k, 1.5 * k);
    }
    this.puff(x, y, z, 0.42, c, 1.1 * k);
  }
  spot(x: number, y: number, z: number, gx: number, gz: number, r: number, c: THREE.Color, k: number) {
    const pts: number[] = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; pts.push(gx + Math.cos(a) * r, gz + Math.sin(a) * r); }
    for (let i = 0; i < 28; i++) { const [ax, az, bx, bz] = pts.slice(i * 2, i * 2 + 4); this.v(x, y, z, c, 0.22 * k, 0); this.v(ax, 0.05, az, c, 0.05 * k, 6); this.v(bx, 0.05, bz, c, 0.05 * k, 6); this.v(gx, 0.05, gz, c, 0.42 * k); this.v(ax, 0.05, az, c, 0.2 * k); this.v(bx, 0.05, bz, c, 0.2 * k); this.line(ax, az, bx, bz, 0.1, c, 1.2 * k); }
  }
  flush() { this.geo.setDrawRange(0, this.n); for (const k of ["position", "tint", "band"]) { const a = this.geo.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.n = 0; }
}

export function make3d(): View {
  const el = document.createElement("canvas");
  const r = new THREE.WebGLRenderer({ canvas: el, powerPreference: "high-performance" });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 2, 700);
  addSky(scene, r);
  const fill = new THREE.HemisphereLight("#8fa8ff", "#3a2a3c", 0.75); scene.add(fill);
  const sun = new THREE.DirectionalLight(); scene.add(sun, sun.target);

  const water = makeWater(); scene.add(water);
  const land = islandGeometry(), n = land.getAttribute("position").count, col = new Float32Array(n * 3), tone = new THREE.Color("#5b5a5e"); for (let i = 0; i < n; i++) tone.toArray(col, i * 3);
  land.setAttribute("color", new THREE.BufferAttribute(col, 3)); const shore = new THREE.Mesh(land, surfaceMaterial("ground")); shore.receiveShadow = true; scene.add(shore);
  const floor = makeFloor(r.capabilities.maxTextureSize), town = makeScenery(); scene.add(floor.group, town.walls, town.furniture, town.outside, town.holo);
  document.fonts?.ready.then(() => floor.repaint());

  // ---- Fittings that move ----
  const doorMeshes = doors.map((d) => {
    const c = d.kind === "staff" ? "#28d8ff" : d.kind === "tide" ? "#4be08a" : "#ffb02e", wide = d.w > d.h, len = (wide ? d.w : d.h) / 2, ry = wide ? 0 : HALF;
    const pair = [0, 1].map((s) => { const k = new Kit().place(0, 0, 0, ry).block("metal", "#566176", 0, 0, 0, len - 0.02, WALL * 0.98, 0.2, 0.03).box("metal", "#2a2f3a", 0, 0.3, 0, len * 0.72, 0.62, 0.23).box("glow", c, 0, 1.08, 0, len * 0.8, 0.06, 0.225).box("glow", c, (s ? -1 : 1) * (len / 2 - 0.05), 0.12, 0, 0.03, 0.9, 0.225); for (let i = 0; i < 4; i++) k.box("metal", "#8b95a6", 0, 0.36 + i * 0.13, 0, len * 0.6, 0.04, 0.245); const m = k.build(); scene.add(m); return m; });
    const lamp = new THREE.MeshBasicMaterial(), post = new Kit().place(d.x + d.w / 2, 0, d.y + d.h / 2, ry);
    for (const s of [-1, 1]) post.block("metal", "#39414f", s * (len + 0.02), 0, 0, 0.16, WALL + 0.22, 0.5, 0.04);
    scene.add(post.build());
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.3), lamp); m.position.set(d.x + d.w / 2 + (wide ? s * (len + 0.02) : 0), WALL + 0.26, d.y + d.h / 2 + (wide ? 0 : s * (len + 0.02))); scene.add(m); }
    return { d, wide, pair, lamp, open: 0 };
  });
  // Cameras hang off a bracket on the nearest wall
  const cams = CAMERAS.map((c) => {
    const o = makeCamera(), tx = Math.floor(c.x), ty = Math.floor(c.y), HIGH = 2.35; let best = 9, bx = c.x, bz = c.y;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const s of [1, 2]) { const x = tx + dx * s, y = ty + dy * s; if (x < 0 || y < 0 || x >= W || y >= H || tiles[at(x, y)] !== T.SOLID) continue; const px = dx ? x + 0.5 - dx * 0.25 : c.x, pz = dy ? y + 0.5 - dy * 0.25 : c.y, q = Math.hypot(px - c.x, pz - c.y); if (q < best) { best = q; bx = px; bz = pz; } }
    const onWall = best < 9, k = new Kit();
    if (onWall) k.block("metal", "#39414f", bx, WALL, bz, 0.34, 0.14, 0.34, 0.03).bar("metal", "#8b95a6", [bx, WALL, bz], [bx, HIGH - 0.05, bz], 0.06, 12).bar("metal", "#8b95a6", [bx, HIGH - 0.1, bz], [c.x, HIGH - 0.18, c.y], 0.045, 10).bar("metal", "#566176", [bx, WALL + 0.45, bz], [(bx + c.x) / 2, HIGH - 0.15, (bz + c.y) / 2], 0.028, 8);
    else k.block("metal", "#39414f", c.x, 0, c.y, 0.42, 0.12, 0.42, 0.04).bar("metal", "#8b95a6", [c.x, 0, c.y], [c.x, HIGH - 0.18, c.y], 0.06, 12).box("paint", "#e9a92c", c.x, 0.5, c.y, 0.14, 0.2, 0.14);
    scene.add(k.build()); o.root.position.set(c.x, HIGH, c.y); scene.add(o.root); return { ...o, y: HIGH };
  });
  const lampHead = new THREE.Group(); lampHead.add(...new Kit().add("metal", "#20242d", cyl(0.3, 0.36, 0.5, 18), 0.15, 0, 0, 0, 0, -HALF).add("glow", "#fff0c8", cyl(0.3, 0.3, 0.03, 20), 0.42, 0, 0, 0, 0, HALF).build().children); lampHead.position.set(TOWER.x, 4.95, TOWER.y); scene.add(lampHead);
  const radars = props.filter((p) => p.kind === "radar").map((p) => { const g = new THREE.Group(); g.add(...new Kit().add("metal", "#cfd6e2", new THREE.SphereGeometry(1.2, 24, 8, 0, TAU, 0, 0.85).scale(1, 0.55, 1), -0.35, 0.35, 0, 0, 0, -1.15).bar("metal", "#8b95a6", [0, 0.2, 0], [0.75, 0.55, 0], 0.03).add("glow", "#ff4b5e", ball(0.07), 0.78, 0.56, 0).block("metal", "#4d5668", -0.1, -0.2, 0, 0.4, 0.4, 0.4, 0.05).build().children); g.position.set(p.x + 1.5, 1.6, p.y + 1.5); scene.add(g); return g; });
  const arms = props.filter((p) => p.kind === "arm").map((p, i) => { const a = makeArm(); a.root.position.set(p.x + 0.5, 0, p.y + 0.5); scene.add(a.root); const up = props.some((b) => b.kind === "belt" && b.y === p.y - 1 && p.x >= b.x && p.x < b.x + b.w); return { a, side: up ? HALF : -HALF, i }; });
  // Robot heads ride along the belts
  const belts = props.filter((p) => p.kind === "belt"), per = 8, partKit = new Kit().block("paint", "#dfe5ee", 0, 0, 0, 0.36, 0.22, 0.32, 0.08).block("metal", "#20242d", 0, -0.02, 0, 0.42, 0.06, 0.38, 0.02).box("glow", "#ff9a3c", 0, 0.1, 0.162, 0.24, 0.035, 0.01).build();
  const heads = (partKit.children as THREE.Mesh[]).map((m) => { const i = new THREE.InstancedMesh(m.geometry, m.material, belts.length * per); i.castShadow = m.castShadow; i.frustumCulled = false; scene.add(i); return i; });
  const buttons = [CONSOLE, BEACON].map((o) => { const m = new THREE.Mesh(ball(0.09, 1, 0.6, 1), new THREE.MeshBasicMaterial()); m.position.set(o.x, 0.87, o.y + 0.1); scene.add(m); return m; });

  // ---- The cast ----
  const hero = makePrisoner(String(START.n).padStart(3, "0")), ghost = makePrisoner("AI", true), donkey = makeDonkey();
  donkey.root.position.set(DONKEY.x - 0.5, 0, DONKEY.y); donkey.root.rotation.y = -0.5; donkey.root.scale.setScalar(1.08);
  scene.add(hero.root, ghost.root, donkey.root);
  const guards = PATROLS.map((_, i) => { const g = makeGuard(i); scene.add(g.root); return { ...g, x: 0, z: 0 }; });
  const drones = [0, 1, 2].map(() => { const d = makeDrone(); scene.add(d.root); return { ...d, y: 0.3 }; });
  const cargo = makeDrone(true); cargo.root.scale.setScalar(3.4); scene.add(cargo.root);
  const boat = makeBoat(); boat.position.set(144, 0, 38.5); scene.add(boat);
  const buoys = [[134, 30], [136, 47], [-5, 70], [36, 98], [50, 99], [70, 97]].map(([x, z]) => { const b = makeBuoy(); b.position.set(x, 0, z); scene.add(b); return b; });
  const canKit = () => { const g = new Kit().add("paint", "#e8443a", cyl(0.08, 0.08, 0.22, 16)).add("metal", "#cfd6e2", cyl(0.07, 0.08, 0.025, 16), 0, 0.12, 0).add("metal", "#cfd6e2", cyl(0.08, 0.07, 0.025, 16), 0, -0.12, 0).add("paint", "#f4f1ea", cyl(0.082, 0.082, 0.06, 16), 0, 0.01, 0).build(); scene.add(g); return g; };
  const cans = Array.from({ length: MAX_CANS }, canKit), spare = PICKUPS.map(canKit);
  const marks = Array.from({ length: 6 }, () => { const c = document.createElement("canvas"); c.width = c.height = 64; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.setScalar(0.95); s.visible = false; scene.add(s); return { s, c, text: "" }; });

  const glow = new Light(); scene.add(glow.mesh);
  // Left out of the reflection: things that never reach the water
  const pipe = new Pipeline(r, scene, cam, sun, [water, glow.mesh, floor.group, town.furniture, town.holo, hero.root, ghost.root, donkey.root, ...guards.map((g) => g.root), ...heads, ...arms.map((a) => a.a.root)]);
  if (navigator.webdriver) pipe.adaptive = false;

  const prints: { x: number; z: number; dir: number; age: number; c: THREE.Color }[] = [], motes: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; r: number; c: THREE.Color; a: number }[] = [];
  const mote = (x: number, y: number, z: number, v: number, vy: number, life: number, size: number, c: THREE.Color, a: number) => { const t = Math.random() * TAU; if (motes.length < 260) motes.push({ x, y, z, vx: Math.cos(t) * v, vy, vz: Math.sin(t) * v, age: 0, life, r: size, c, a }); };
  const eye = { x: W / 2, z: H / 2, d: 150, tilt: 1.05 }, aim = new THREE.Vector3(), hit = new THREE.Vector3(), rayc = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), m4 = new THREE.Matrix4(), tip = new THREE.Vector3();
  let w = 1, h = 1, wasWide = true, half = 0, clock = 0, lastPhase = 0;
  const calm = new THREE.Color("#8fa8ff"), alarm = new THREE.Color("#ff3048"), heard = guards.map(() => 9);
  const flat = (o: THREE.Object3D, x: number, z: number, dir: number) => { o.position.x = x; o.position.z = z; o.rotation.y = -dir; };
  return {
    el,
    resize(a, b) { w = a; h = b; cam.aspect = a / b; cam.updateProjectionMatrix(); pipe.resize(); },
    pick(px, py) { rayc.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, 1 - (py / h) * 2), cam); rayc.ray.intersectPlane(ground, hit); return { x: hit.x, y: hit.z }; },
    draw(f, dt) {
      const { sim, now } = f, wide = f.overview || f.menu; clock += dt;
      const gait: Gait = sim.p.speed < 0.2 ? (sim.p.sneak ? "sneak" : "idle") : sim.p.sneak ? "sneak" : sim.p.run ? "run" : "walk";
      // ---- Camera: closer when sneaking, further back when running ----
      const fit = Math.max(152, 218 / cam.aspect), close = (gait === "sneak" ? 17.5 : gait === "run" ? 23 : 20) * Math.max(1, 1.25 / cam.aspect), ahead = gait === "run" ? 1.6 : 0.7;
      const want = wide ? (f.menu ? { x: 62, z: 47, d: fit * 0.5, tilt: 0.78 } : { x: W / 2, z: H / 2 + 2, d: fit, tilt: 1.3 }) : { x: f.player.x + Math.cos(f.player.dir) * ahead, z: f.player.y + 0.5 + Math.sin(f.player.dir) * ahead * 0.6, d: close, tilt: 0.98 };
      const e = 1 - Math.exp(-dt * (wide || wasWide ? 3.4 : 5.5)), ed = 1 - Math.exp(-dt * (wide || wasWide ? 3.4 : 2.2));
      if (!wide && eye.d < 30) wasWide = false; if (wide) wasWide = true;
      eye.x += (want.x - eye.x) * e; eye.z += (want.z - eye.z) * e; eye.d += (want.d - eye.d) * ed; eye.tilt += (want.tilt - eye.tilt) * ed;
      const sway = f.menu ? Math.sin(now * 0.08) * 0.45 : 0, shift = f.menu && cam.aspect > 1.2 ? -eye.d * 0.17 : 0;
      cam.position.set(eye.x + shift * Math.cos(sway) + Math.sin(sway) * Math.cos(eye.tilt) * eye.d, Math.sin(eye.tilt) * eye.d, eye.z - shift * Math.sin(sway) + Math.cos(sway) * Math.cos(eye.tilt) * eye.d);
      cam.lookAt(aim.set(eye.x + shift * Math.cos(sway), 0.6, eye.z - shift * Math.sin(sway))); cam.updateMatrixWorld();
      glow.right.setFromMatrixColumn(cam.matrixWorld, 0); glow.up.setFromMatrixColumn(cam.matrixWorld, 1);
      pipe.shadowSize(eye.d < 32 ? 44 : eye.d < 100 ? 130 : 190); pipe.aimSun(aim);
      const loud = sim.alarm > 0 && !f.menu, beat = 0.5 + 0.5 * Math.sin(now * 7);
      fill.color.lerp(loud ? alarm : calm, Math.min(1, dt * 5)); fill.intensity = loud ? 0.7 + beat * 1.5 : 0.75;

      // ---- What can see you ----
      const reach = wide ? (f.menu ? 80 : 999) : 26, near = (x: number, y: number, k = 0) => Math.abs(x - eye.x) < reach + k && Math.abs(y - eye.z) < reach + k, rays = wide ? 7 : 16, off = sim.camsOff > 0;
      cams.forEach((c, i) => {
        const m = CAMERAS[i], dir = sim.camDir(i); c.root.rotation.set(0, -dir, -0.32); c.mat.color.copy(off ? CYAN : RED).multiplyScalar(off ? 0.25 : 2.6 + Math.sin(now * 5 + i));
        c.root.visible = near(m.x, m.y); if (off || !c.root.visible) { if (off && c.root.visible && Math.random() < dt * 1.5) for (let q = 0; q < 5; q++) mote(m.x, c.y, m.y, 1.2, 1, 0.5, 0.06, CYAN, 1.6); return; }
        const lx = m.x + Math.cos(dir) * 0.4, lz = m.y + Math.sin(dir) * 0.4; glow.beam(lx, c.y - 0.13, lz, m.x, m.y, fan(sim, m.x, m.y, dir, m.fov, m.range, rays), RED, 0.55);
      });
      const td = sim.towerDir(); lampHead.rotation.set(0, -td, 0); lampHead.rotateZ(-0.35);
      if (near(TOWER.x, TOWER.y, 26)) glow.beam(TOWER.x + Math.cos(td) * 0.4, 4.85, TOWER.y + Math.sin(td) * 0.4, TOWER.x + Math.cos(td) * 1.9, TOWER.y + Math.sin(td) * 1.9, fan(sim, TOWER.x, TOWER.y, td, TOWER.fov, TOWER.range, 12), GOLD, 0.6);
      if (!off) searchlights(sim.t).forEach((l, i) => { if (near(l.x, l.y, 6)) { const [mx, mz] = i ? [87.5, 81.5] : [59.5, 71.5]; glow.spot(mx, 4.7, mz, l.x, l.y, l.r, GOLD, 0.75); } });

      // ---- Guards ----
      marks.forEach((m) => (m.s.visible = false)); let mk = 0;
      f.guards.forEach((g, i) => {
        const b = guards[i], mode = sim.guards[i].mode, seen = near(g.x, g.y), moved = Math.hypot(g.x - b.x, g.y - b.z) > dt * 0.3; b.x = g.x; b.z = g.y; b.root.visible = seen; heard[i] += dt; if (mode === "patrol") heard[i] = 9; else if (heard[i] > 8) heard[i] = 0; if (!seen) return;
        flat(b.root, g.x, g.y, g.dir); b.pose(mode, moved, now, dt);
        const c = mode === "patrol" ? AMBER : RED, ex = g.x + Math.cos(g.dir) * 0.25, ez = g.y + Math.sin(g.dir) * 0.25;
        glow.beam(ex, 1.68, ez, g.x, g.y, fan(sim, g.x, g.y, g.dir, GUARD_FOV, GUARD_RANGE, rays), c, mode === "patrol" ? 0.42 : 0.6);
        if (heard[i] < 0.7) for (const k of [0, 0.15]) { const q = heard[i] - k; if (q > 0) glow.hoop(g.x, g.y, 0.4 + q * 2.6, 0.35, RED, 2 * (1 - heard[i] / 0.7)); }
        if (mode !== "patrol" && mk < marks.length) {
          const m = marks[mk++], t = mode === "chase" ? "!" : "?";
          if (m.text !== t) { m.text = t; const c2 = m.c.getContext("2d")!; c2.clearRect(0, 0, 64, 64); c2.font = '800 56px "Chakra Petch", Impact, sans-serif'; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.lineWidth = 9; c2.strokeStyle = "#0b0d14"; c2.strokeText(t, 32, 34); c2.fillStyle = t === "!" ? C.danger : C.warn; c2.fillText(t, 32, 34); m.s.material.map!.needsUpdate = true; }
          m.s.visible = true; m.s.position.set(g.x, 2.75 + Math.sin(now * 8) * 0.05, g.y);
        }
      });
      f.drones.forEach((d, i) => {
        const o = drones[i], hunt = sim.drones[i].mode === "hunt", home = Math.hypot(d.x - 84.5 - i * 2, d.y - 16.5) < 0.4, air = hunt || !home;
        o.y += ((air ? 3.1 + Math.sin(now * 3 + i) * 0.15 : 0.32) - o.y) * Math.min(1, dt * 3.5); o.root.position.set(d.x, o.y, d.y); o.root.rotation.set(Math.sin(now * 2.3 + i) * (air ? 0.09 : 0), now * (air ? 0.7 : 0), Math.cos(now * 1.9 + i) * (air ? 0.09 : 0)); o.spin(now, air ? 1 : 0); if (hunt) glow.spot(d.x, o.y - 0.15, d.y, d.x, d.y, DRONE_VIEW, RED, 1);
      });

      // ---- The prisoner, the noise and the prints ----
      hero.pose(gait, sim.p.speed, dt, now); flat(hero.root, f.player.x, f.player.y, f.player.dir); hero.root.visible = !f.menu;
      const tone2 = gait === "run" ? ORANGE : gait === "sneak" ? CYAN : WHITE;
      if (hero.phase < lastPhase) half = 0; lastPhase = hero.phase;
      const step = Math.floor(hero.phase / Math.PI);
      if (step !== half && !f.menu) {
        half = step; const s = step % 2 ? 1 : -1, x = f.player.x - Math.sin(f.player.dir) * 0.13 * s, z = f.player.y + Math.cos(f.player.dir) * 0.13 * s; prints.push({ x, z, dir: f.player.dir, age: 0, c: tone2 }); if (prints.length > 40) prints.shift();
        if (gait === "run") for (let i = 0; i < 6; i++) mote(x, 0.1, z, 0.9, 0.7, 0.55, 0.2, DUST, 0.32); else if (gait === "walk") mote(x, 0.08, z, 0.3, 0.3, 0.4, 0.13, DUST, 0.18);
      }
      if (!wide) {
        for (const p of prints) { p.age += dt; const a = Math.max(0, 1 - p.age / 2.6) * 0.75, dx = Math.cos(p.dir), dz = Math.sin(p.dir); if (a) { glow.line(p.x - dx * 0.02, p.z - dz * 0.02, p.x + dx * 0.17, p.z + dz * 0.17, 0.12, p.c, a, a * 0.7, 0.03); glow.line(p.x - dx * 0.13, p.z - dz * 0.13, p.x - dx * 0.05, p.z - dz * 0.05, 0.1, p.c, a, a, 0.03); } }
        glow.hoop(f.player.x, f.player.y, 0.62, 0.14, tone2, 1.1, 0.04, 40, now * 1.4, now * 1.4 + TAU * 0.8);
        // Rings spread out to where the sound can be heard, with a trail behind the front
        for (const s of f.noises) {
          const big = s.r > 4, c = s.r >= 10 ? GOLD : big ? ORANGE : WHITE, k = s.age / 0.95, edge = s.r * (1 - (1 - k) ** 2.4), fade = (1 - k) ** 1.4;
          glow.hoop(s.x, s.y, edge, Math.min(edge, big ? 1.5 : 0.6), c, fade * (big ? 0.5 : 0.55), 0.06, 64); glow.hoop(s.x, s.y, edge, 0.08, c, fade * 2.6, 0.065, 64);
          for (const d of [0.16, 0.32]) if (k > d) { const q = (k - d) / (1 - d), rr = s.r * (1 - (1 - q) ** 2.4) * 0.86; glow.hoop(s.x, s.y, rr, big ? 0.22 : 0.12, c, fade * 0.9, 0.06, 56); }
          glow.hoop(s.x, s.y, s.r, 0.06, c, 0.35 * fade, 0.055, 64);
          const ticks = big ? 36 : 18; for (let i = 0; i < ticks; i++) { const a = (i / ticks) * TAU + s.x, l = (big ? 0.55 : 0.24) * (0.6 + 0.4 * Math.sin(i * 2.4 + now * 20)); glow.line(s.x + Math.cos(a) * edge, s.y + Math.sin(a) * edge, s.x + Math.cos(a) * (edge + l), s.y + Math.sin(a) * (edge + l), 0.045, c, fade * 1.5, 0, 0.06); }
          if (s.age < dt * 1.5 && big) for (let i = 0; i < 5; i++) mote(s.x, 0.1, s.y, 1.6, 1.2, 0.5, 0.05, c, 1.6);
        }
      }
      ghost.root.visible = !!f.ghost && !wide;
      if (f.ghost) { ghost.pose("run", 5, dt, now); flat(ghost.root, f.ghost.x, f.ghost.y, f.ghost.dir); if (!wide) glow.hoop(f.ghost.x, f.ghost.y, 0.5, 0.2, CYAN, 0.7); }

      // ---- Fittings ----
      doorMeshes.forEach((o, i) => { o.open += ((sim.open[i] ? 1 : 0) - o.open) * Math.min(1, dt * 10); const { d } = o, len = (o.wide ? d.w : d.h) / 2; o.lamp.color.copy(o.open > 0.5 ? GREEN : RED).multiplyScalar(2.2); o.pair.forEach((m, s) => { const q = (s ? 1 : -1) * (len / 2 + o.open * len * 0.93); m.position.set(d.x + d.w / 2 + (o.wide ? q : 0), 0, d.y + d.h / 2 + (o.wide ? 0 : q)); }); });
      buttons.forEach((b, i) => { (b.material as THREE.MeshBasicMaterial).color.copy((i ? sim.cargoAt >= 0 : off) ? GREEN : AMBER).multiplyScalar(1.8 + Math.sin(now * 5)); if (near(b.position.x, b.position.z)) glow.hoop(b.position.x, b.position.z, 0.8 + (now % 1.4) * 0.5, 0.2, i ? AMBER : CYAN, 0.9 * (1 - (now % 1.4) / 1.4)); });
      radars.forEach((g) => (g.rotation.y = now * 0.9)); town.holo.rotation.y = Math.sin(now * 0.3) * 0.5; town.holo.position.y = 0.95 + Math.sin(now * 1.4) * 0.03;
      const hp = town.holo.position; if (near(hp.x, hp.z)) for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = ((i + 1) / 24) * TAU; glow.v(hp.x + Math.cos(a) * 1.15, 0.62, hp.z + Math.sin(a) * 1.15, CYAN, 0.35, 0); glow.v(hp.x + Math.cos(b) * 1.15, 0.62, hp.z + Math.sin(b) * 1.15, CYAN, 0.35, 0); glow.v(hp.x + Math.cos(a) * 1.3, 1.5, hp.z + Math.sin(a) * 1.3, CYAN, 0, 2); }
      for (const { a, side, i } of arms) { if (!(a.root.visible = near(a.root.position.x, a.root.position.z))) continue; a.pose(now * 1.3 + i * 1.7, side); if ((now * 0.6 + i * 0.37) % 1 < 0.25 && Math.random() < dt * 60) { a.tip.getWorldPosition(tip); mote(tip.x, tip.y, tip.z, 1.4, 0.8, 0.45, 0.05, AMBER, 2.2); glow.puff(tip.x, tip.y, tip.z, 0.5, WHITE, 1.4); } }
      belts.forEach((p, b) => { for (let i = 0; i < per; i++) { const u = (i / per + now * 0.045 * (b % 2 ? -1 : 1) + 10) % 1; m4.makeTranslation(p.x + 0.35 + u * (p.w - 0.7), 0.5, p.y + 0.5); heads.forEach((q) => q.setMatrixAt(b * per + i, m4)); } }); heads.forEach((q) => (q.instanceMatrix.needsUpdate = true));
      // Steam, reactor sparks, plant dust
      for (const p of props) { if ((p.kind !== "boiler" && p.kind !== "reactor" && p.kind !== "turbine" && p.kind !== "counter") || wide || !near(p.x, p.y)) continue; if (Math.random() < dt * (p.kind === "reactor" ? 9 : 4)) { if (p.kind === "reactor") mote(p.x + 3.5, 2.8, p.y + 3.5, 0.8, 1.3, 1.4, 0.07, GREEN, 1.6); else mote(p.x + p.w * (p.kind === "counter" ? Math.random() : 0.22), p.kind === "counter" ? 0.9 : 2, p.y + p.h / 2, 0.12, 0.7, 1.7, 0.38, WHITE, 0.1); } }
      for (let i = motes.length - 1; i >= 0; i--) { const m = motes[i]; m.age += dt; if (m.age > m.life) { motes.splice(i, 1); continue; } m.x += m.vx * dt; m.y = Math.max(0.03, m.y + m.vy * dt); m.z += m.vz * dt; if (m.r < 0.1) m.vy -= dt * 3; const q = m.age / m.life; glow.puff(m.x, m.y, m.z, m.r * (1 + q * 1.4), m.c, m.a * (1 - q)); }

      const pad = EXIT_AREA.drone, until = sim.cargoAt - sim.t, away = sim.cargoAt < 0 ? 1 : until > 0 ? Math.min(1, until / 5) : Math.min(1, Math.max(0, -until - 9) / 3);
      cargo.root.visible = away < 1; cargo.root.position.set(pad.x + pad.w / 2, 1.5 + away * 24, pad.y + pad.h / 2 - away * 14); cargo.root.rotation.z = -away * 0.12; cargo.spin(now, 0.8);
      if (away < 0.6) glow.spot(cargo.root.position.x, cargo.root.position.y, cargo.root.position.z, pad.x + pad.w / 2, pad.y + pad.h / 2, 2.2, GREEN, 0.7);
      const bx = sim.boatIn() ? 132.1 : 146, was = boat.position.x; boat.position.x += (bx - was) * Math.min(1, dt * 1.6); boat.position.y = WATER_Y - 0.55 + Math.sin(now * 1.3) * 0.08; boat.rotation.set(Math.sin(now * 0.9) * 0.015, Math.PI, Math.sin(now * 1.1) * 0.03);
      if (near(boat.position.x, 38.5, 8)) { const v = Math.abs(boat.position.x - was) / Math.max(dt, 0.001); for (const s of [-1, 1]) glow.hoop(boat.position.x, 38.5 + s * 1.4, 2.4 + (now % 1) * (1 + v * 0.2), 0.3, WHITE, (0.1 + Math.min(0.4, v * 0.08)) * (1 - (now % 1)), WATER_Y + 0.06, 40); }
      buoys.forEach((b, i) => { b.position.y = WATER_Y + Math.sin(now * 1.4 + i) * 0.1; b.rotation.z = Math.sin(now * 1.1 + i * 2) * 0.12; glow.hoop(b.position.x, b.position.z, 0.6 + ((now * 0.6 + i * 0.3) % 1) * 1.1, 0.12, WHITE, 0.25 * (1 - ((now * 0.6 + i * 0.3) % 1)), WATER_Y + 0.06, 32); });
      for (const x of Object.values(EXIT_AREA)) if (near(x.x, x.y, 5)) for (const k of [0, 0.5]) { const q = (now * 0.5 + k) % 1; glow.hoop(x.x + x.w / 2, x.y + x.h / 2, 0.4 + q * 1.6, 0.35, GREEN, 0.8 * (1 - q)); }
      donkey.pose(now, sim.bray > 6.5);
      if (sim.bray > 6.5 && Math.random() < dt * 20) mote(donkey.root.position.x + 1.5, 2, DONKEY.y + 0.6, 1.2, 0.6, 0.6, 0.14, GOLD, 0.9);
      cans.forEach((m, i) => { const c = sim.cans[i]; m.visible = !!c; if (c) { m.position.set(c.x, 0.1 + Math.sin(Math.min(1, c.life / 0.75) * Math.PI) * 1.4, c.y); m.rotation.set(c.life * 14, 0, HALF); } });
      spare.forEach((m, i) => { const p = PICKUPS[i]; m.visible = !sim.taken[i] && near(p.x, p.y); if (m.visible) { m.position.set(p.x, 0.42 + Math.sin(now * 2.5 + i) * 0.06, p.y); m.rotation.set(0.3, now * 1.6, 0); m.scale.setScalar(1.5); glow.hoop(p.x, p.y, 0.5, 0.3, CYAN, 0.9); } });
      glow.flush(); pipe.render(clock, dt);
    },
  };
}

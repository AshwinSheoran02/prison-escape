// Draws the night. Nothing is lit: sounds reveal it, and a faint memory stays behind.
import * as THREE from "three";
import { ECHOES, Pipeline, fx } from "../effects.ts";
import { neon } from "../kit.ts";
import { Light } from "../light.ts";
import { makeFighter, type Look } from "./fighter.ts";
import { BELL, H, JOBS, TOWER, W, at, height, props, type Hook } from "./map.ts";
import { angDiff, ground1, type Sim } from "./sim.ts";
import { makeBomb, makeCar, makeCity, makeMachine } from "./scenery.ts";

const TAU = Math.PI * 2, AMBER = neon("#ff8a1c", 1), RED = neon("#ff2418", 1), WHITE = neon("#ffffff", 1);
export type Pos = { x: number; y: number; z: number; dir: number };
export type Shot = { sim: Sim; now: number; dt: number; menu: boolean; player: Pos; men: Pos[]; yaw: number; pitch: number };

export function makeView() {
  const el = document.createElement("canvas"), r = new THREE.WebGLRenderer({ canvas: el, powerPreference: "high-performance" });
  r.setClearColor("#000000");
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.5, 260), sun = new THREE.DirectionalLight();
  scene.add(new THREE.HemisphereLight("#ffffff", "#ffffff", 0.35), sun, sun.target, makeCity());
  const glow = new Light(); scene.add(glow.mesh);
  const hero = makeFighter({ suit: "#cf2117", dark: "#7a1512", skin: "#e0a07a", kind: "devil" }); scene.add(hero.root);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: "#ff3a28" })); rope.visible = false; scene.add(rope);
  const mina = makeFighter({ suit: "#8c8c8c", dark: "#5a5a5a", skin: "#e8e8e8", kind: "victim" }), rao = makeFighter({ suit: "#8c8c8c", dark: "#5a5a5a", skin: "#e8e8e8", kind: "victim", n: 1 }), car = makeCar(), bomb = makeBomb(), machine = makeMachine();
  /** What stands at the centre of each call. */
  const things = JOBS.map((j) => { const root = j.kind === "mugging" ? mina.root : j.kind === "hostage" ? rao.root : j.kind === "bomb" ? bomb : j.kind === "machine" ? machine : car; root.position.set(j.x, ground1(j.x, j.y), j.y); scene.add(root); return root; });
  let men: { f: ReturnType<typeof makeFighter>; fall: number }[] = [];
  const pipe = new Pipeline(r, scene, cam, sun, []); if (navigator.webdriver) pipe.adaptive = false;

  // Memory: one value for each square metre, refreshed by every sound that reaches it
  const mem = new Float32Array(W * H), known = new Float32Array(W * H), pix = new Uint8Array(W * H * 4), tex = new THREE.DataTexture(pix, W, H); tex.magFilter = tex.minFilter = THREE.LinearFilter;
  pipe.memory = tex; pipe.memorySize.set(W, H); pipe.rain = 1;

  type Pulse = { x: number; y: number; z: number; age: number; r: number; fade: number; rank: number };
  const pulses: Pulse[] = [], beat = new Map<string, number>(), eye = new THREE.Vector3(START_X, 20, 30), look = new THREE.Vector3(), aim = new THREE.Vector3(), v = new THREE.Vector3();
  const sparks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; c: THREE.Color }[] = [];
  let fresh = true, act = "idle", hold = 0, spin = 0, flip = false, wasAir = false, shake = 0, swings = 0, lean = 0, bank = 0, lastDir = 0, fov = 50, tilt = 0.9, dist = 15, w = 1, h = 1, wasMenu = true;
  let hookNow: Hook | null = null, guide: { x: number; y: number } | null = null;
  let roster: Sim["men"] | null = null;
  /** The men change with every call, so their figures are made when the list does. */
  const cast = (sim: Sim) => {
    if (roster === sim.men && men.length === sim.men.length) return; for (const m of men) scene.remove(m.f.root); roster = sim.men;
    men = sim.men.map((m, i) => { const boss = m.kind === "boss", l: Look = { suit: boss ? "#f4f4f4" : i % 2 ? "#6a6a6a" : "#4c4c4c", dark: boss ? "#d0d0d0" : "#3a3a3a", skin: "#e8e8e8", kind: m.kind === "gun" ? "gun" : "thug", n: boss ? 1 : i, size: boss ? 1.32 : m.kind === "heavy" ? 1.24 : 1 }; const f = makeFighter(l); scene.add(f.root); return { f, fall: m.mode === "down" ? 1 : 0 }; });
  };
  const emit = (x: number, y: number, z: number, rad: number, fade: number, rank: number) => { pulses.push({ x, y: z, z: y, age: 0, r: rad, fade, rank }); if (pulses.length > 120) pulses.shift(); };
  const burst = (x: number, y: number, z: number, n: number, sp: number, c: THREE.Color) => { for (let i = 0; i < n && sparks.length < 200; i++) { const a = Math.random() * TAU, u = Math.random(); sparks.push({ x, y: z, z: y, vx: Math.cos(a) * sp * u, vy: 1 + Math.random() * sp * 0.7, vz: Math.sin(a) * sp * u, age: 0, life: 0.25 + Math.random() * 0.35, c }); } };

  return {
    el, cam,
    resize(a: number, b: number) { w = a; h = b; cam.aspect = a / b; cam.updateProjectionMatrix(); pipe.resize(); },
    /** Where a place in the city is on the screen, in pixels. z behind the camera is negative. */
    project(x: number, y: number, z: number) { v.set(x, z, y).applyMatrix4(cam.matrixWorldInverse); const back = v.z > 0; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x * 0.5 + 0.5) * w * (back ? -1 : 1), y: (0.5 - v.y * 0.5) * h, back }; },
    /** What he remembers of the city, for the map. One value per square metre. */
    known,
    get hook() { return hookNow; },
    /** Where the arrows point. */
    set guide(g: { x: number; y: number } | null) { guide = g; },
    reset() { for (const m of men) scene.remove(m.f.root); men = []; roster = null; mem.fill(0); known.fill(0); pulses.length = 0; sparks.length = 0; fresh = true; },
    /** Rule events become waves, sparks and jolts. */
    events(sim: Sim) {
      for (const e of sim.events) {
        if (e.type === "noise") { const mine = Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 1.5; const hush = muffled(sim, e.x, e.y), rad = e.r! * hush; emit(e.x, e.y, e.z, rad, rad > 15 ? 0.95 : e.r! < 10.5 ? SOFT + 1.3 : 1.1, mine ? 0 : 12); }
        if (e.type === "bell") emit(e.x, e.y, e.z, 95, 0.42, -9);
        if (e.type === "land") { hold = Math.min(0.3, 0.09 + e.r! * 0.03); act = "land"; shake = Math.min(0.5, e.r! * 0.05); burst(e.x, e.y, e.z + 0.1, 10, 4, WHITE); }
        if (e.type === "tap") { act = "tapping"; hold = 0.22; burst(e.x + Math.cos(sim.p.dir) * 0.6, e.y + Math.sin(sim.p.dir) * 0.6, e.z + 0.1, 5, 3, WHITE); }
        if (e.type === "swing" && Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 0.4) { if (sim.p.counter <= 0) { act = `strike${swings++ % 3}`; hold = 0.28; } }
        if (e.type === "counter") { act = "parry"; hold = 0.3; shake = 0.45; burst(e.x, e.y, e.z + 1.4, 22, 7, WHITE); }
        if (e.type === "block") { shake = 0.2; burst(e.x, e.y, e.z + 1.3, 6, 4, WHITE); }
        if (e.type === "smash") { shake = 0.7; burst(e.x, e.y, e.z, 50, 9, WHITE); }
        if (e.type === "wire") burst(e.x, e.y, e.z, 8, 4, RED);
        if (e.type === "ko" || e.type === "hit") { shake = 0.35; burst(e.x, e.y, e.z + 1.3, 16, 6, RED); }
        if (e.type === "hurt") { act = "hurt"; hold = 0.35; shake = 0.6; }
      }
    },
    draw(s: Shot) {
      const { sim, now, dt, menu, player: p } = s, me = sim.p;
      // ---- The hero ----
cast(sim); const wire = sim.wire, vault = sim.vault, air = !me.onGround && !wire && !vault; hold -= dt;
      if (air && !wasAir) { flip = me.speed > 5.5; spin = 0; } wasAir = air;
      if (air && flip) spin = Math.min(TAU, spin + dt * 9); else spin = 0;
      const vx = Math.cos(p.dir), vy = Math.sin(p.dir), along = me.vx * vx + me.vy * vy, job = sim.current(), t = sim.target(), busy = !!t && sim.hold > 0 && job?.kind === "bomb";
      const waits = now % 26 > 15, pose = menu ? (waits ? "rest" : "perch") : vault ? "vault" : wire ? (wire.kind === "haul" ? "dash" : wire.kind) : hold > 0 ? act : air ? (flip && spin < TAU ? "flip" : me.vz > 0 ? "leap" : me.peak - me.z > 3 ? "dive" : "fall") : me.riding ? "surf" : busy ? "prise" : me.speed > 0.4 ? (me.sneak ? "sneak" : me.run ? "dash" : "walk") : me.sneak ? "sneak" : sim.danger ? "ready" : "rest";
      // On the line his body lies along it: head first into the dive, feet first out of the rise. Up a wall he runs at a right angle to it
      const k0 = wire ? Math.min(1, wire.t / 1.15) : 0, want = !wire ? 0 : wire.kind === "swing" ? 0.95 - 1.75 * k0 : wire.kind === "zip" ? 0.75 : -1.25; lean += (want - lean) * Math.min(1, dt * 11);
      hero.pose(pose, wire?.kind === "haul" ? 9 : me.speed, dt, now, flip && air ? spin : lean, menu ? 2 : hold > 0 || air || vault ? 24 : 13, vault ? vault.t : wire ? k0 * 2 - 0.8 : Math.max(-0.6, Math.min(1, along / 11)));
      const hx = menu ? TOWER.x + 0.75 : p.x, hy = menu ? TOWER.y + TOWER.h - 0.55 : p.y, hz = menu ? 15.28 : p.z; const back = wire?.kind === "haul" ? 0.62 : 0; hero.root.position.set(hx - vx * back, hz, hy - vy * back);
      const turn = menu ? 0 : angDiff(p.dir, lastDir) / Math.max(dt, 0.001); lastDir = p.dir; bank += (Math.max(-0.7, Math.min(0.7, turn * (air || wire ? 0.22 : 0.05))) - bank) * Math.min(1, dt * 6); hero.root.rotation.set(-bank, menu ? -2.35 : -p.dir, 0, "YXZ");
      rope.visible = !!wire && !menu; if (wire) { hero.root.updateWorldMatrix(true, true); hero.hand.getWorldPosition(rope.position); v.set(wire.h.x, wire.h.z, wire.h.y).sub(rope.position); rope.scale.set(1.4, v.length(), 1.4); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); }

      // ---- Camera ----
      if (menu) { eye.set(hx + 2.1 + Math.sin(now * 0.13) * 0.25, hz + 1.25, hy + 3.7); look.set(hx - 2.9 * Math.min(1, cam.aspect / 1.7), hz + 0.7, hy - 2.2); if (cam.fov !== 36) { cam.fov = fov = 36; cam.updateProjectionMatrix(); } cam.position.copy(eye); cam.lookAt(look); fresh = true; }
      else {
        // Behind his shoulder. It leans down and falls back when he swings, and climbs when a wall gets in the way
        const cx = Math.cos(s.yaw), cy = Math.sin(s.yaw), fly = !!wire || air, k = fresh ? 1 : 1 - Math.exp(-dt * 9), slow = fresh ? 1 : 1 - Math.exp(-dt * 3);
        let wantDist = (wire ? 8.6 : air ? 8 : sim.danger ? 7.4 : me.run ? 7.2 : 6.4) * Math.max(1, 1.15 / cam.aspect), wantTilt = s.pitch + (fly ? -0.08 : 0);
        for (let i = 0; i < 6; i++) { let clear = true; for (let q = 1; q < wantDist; q += 1) { const f = Math.cos(wantTilt) * q; if (ground1(p.x - cx * f, p.y - cy * f) > p.z + 1.4 + Math.sin(wantTilt) * q + 0.3) { clear = false; break; } } if (clear) break; wantTilt += 0.17; }
        tilt += (Math.min(1.35, wantTilt) - tilt) * slow * 1.6; dist += (wantDist - dist) * slow;
        aim.set(p.x + cx * 0.6, p.z + 1.45, p.y + cy * 0.6); if (fresh) { look.copy(aim); tilt = wantTilt; } look.x += (aim.x - look.x) * Math.min(1, k * 1.5); look.z += (aim.z - look.z) * Math.min(1, k * 1.5); look.y += (aim.y - look.y) * k; fresh = false;
        const pace = Math.hypot(me.vx, me.vy, me.vz), wide = 50 + Math.min(16, Math.max(0, pace - 7) * 1.7); fov += (wide - fov) * slow; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
        shake = Math.max(0, shake - dt * 1.6); const j = shake * shake * 0.6, f = Math.cos(tilt) * dist;
        cam.position.set(look.x - cx * f + Math.sin(now * 61) * j, look.y + Math.sin(tilt) * dist + Math.sin(now * 53) * j, look.z - cy * f); cam.lookAt(look);
      }
      cam.updateMatrixWorld(); if (menu !== wasMenu) { wasMenu = menu; if (menu) pulses.length = 0; }
      glow.right.setFromMatrixColumn(cam.matrixWorld, 0); glow.up.setFromMatrixColumn(cam.matrixWorld, 1);
      if (menu) fx.uSeen.value.set(0, 0, -1); else { v.set(p.x, p.z + 1, p.y).applyMatrix4(cam.matrixWorldInverse); fx.uSeen.value.set(-v.x, -v.y, -v.z); }
      pipe.shadowSize(menu ? 120 : 60); pipe.aimSun(look);

      // ---- The others: he knows them by their hearts, never by a light ----
      const ex = menu ? TOWER.x : p.x, ey = menu ? TOWER.y : p.y, near = (x: number, y: number, q = 30) => Math.abs(x - ex) < q && Math.abs(y - ey) < q;
      s.men.forEach((m, i) => {
        const o = sim.men[i], a = men[i]; if (!a || !o) return; const seen = near(m.x, m.y, 26); a.f.root.visible = seen; if (!seen) return;
        const down = o.mode === "down", tough = o.kind === "heavy" || o.kind === "boss", chase = o.mode === "chase"; a.fall += ((down ? 1 : 0) - a.fall) * Math.min(1, dt * 7);
        a.f.pose(down ? "hurt" : o.stagger > 0 ? (tough || o.open > 0 ? "reel" : "hurt") : o.wind > 0 ? (o.kind === "gun" ? "aim" : "wind") : chase ? (o.moving ? "charge" : tough ? "block" : "ready") : o.moving ? "torch" : "stand", o.moving ? (chase ? 4.3 : 1.7) : 0, dt, now + i * 3);
        a.f.root.position.set(m.x, m.z + a.fall * 0.14, m.y); a.f.root.rotation.set(0, -m.dir, a.fall * 1.45, "YXZ"); if (down || menu) return;
        const rate = chase ? 2.6 : 1.1 + o.sus * 1.2, q = (now * rate + i * 0.37) % 1, beatNow = Math.max(0, 1 - q * 4) + Math.max(0, 1 - Math.abs(q - 0.28) * 9) * 0.6; glow.base = m.z;
        v.copy(cam.position).sub(a.f.root.position).normalize().multiplyScalar(0.55); glow.puff(m.x + v.x, 1.28 + v.y, m.y + v.z, 0.17 + beatNow * 0.17, RED, 1 + beatNow * 1.5); // drawn in front of the ribs, so it always shows
        if (!chase) { glow.hoop(m.x, m.y, 1.0, 0.1, RED, 0.5 + o.sus, 0.06, 10, m.dir - 0.55, m.dir + 0.55); if (o.sus > 0.05) glow.hoop(m.x, m.y, 0.75, 0.12, RED, 1.6, 0.06, 24, -1.57, -1.57 + o.sus * TAU); } // which way he listens, and how sure he is
        if (o.wind > 0) { const c = o.wind < 0.62 ? RED : AMBER, r = 0.55 + o.wind * 2; glow.hoop(m.x, m.y, r, 0.16, c, 2.4, 0.09, 36); glow.hoop(m.x, m.y, 0.6, 0.05, c, 1.2, 0.09, 30); if (o.kind === "gun") glow.line(m.x, m.y, m.x + Math.cos(m.dir) * 11, m.y + Math.sin(m.dir) * 11, 0.04 + (1.1 - o.wind) * 0.1, RED, 1.2, 0, 1.3); }
      });
      things.forEach((g, i) => { const past = sim.job > i || sim.over, kind = JOBS[i].kind, on = !menu && !sim.training && (sim.job === i || past) && near(g.position.x, g.position.z) && !(kind === "car" && past && sim.job > i + 1); g.visible = on; });
      if (things[0].visible) { const free = sim.job > 0; mina.pose(free ? "cheer" : "cower", 0, dt, now); mina.root.rotation.y = 1.2; }
      if (things[2].visible) { const free = sim.job > 2; rao.pose(free ? "cheer" : "tied", 0, dt, now); rao.root.rotation.y = -1.2; }
      if (job?.kind === "car") { car.position.set(sim.car.x, Math.abs(Math.sin(now * 21)) * 0.02, sim.car.y); car.rotation.y = -sim.car.dir; }
      if (sim.machine === 0) machine.rotation.z = sim.hold >= 3 || sim.job > 4 || sim.over ? 0.5 : 0; else machine.rotation.z = Math.sin(now * 40) * 0.012;
      if (!menu) {
        glow.base = sim.ground(p.x, p.y); if (air || wire) { glow.hoop(p.x, p.y, 0.45, 0.2, RED, 0.9, 0.07, 24); }
        const hk = wire ? null : sim.hook(); hookNow = hk; if (hk) { glow.base = hk.z; const q = 0.42 + Math.sin(now * 6) * 0.06; for (const y of [0, 0.02]) glow.hoop(hk.x, hk.y, q, 0.14, RED, 1.6, y, 4, now * 1.5, now * 1.5 + TAU); glow.puff(hk.x, 0, hk.y, 0.22, RED, 2); }
        // The way to go: three arrows that run ahead of his feet
        if (guide) { const dx = guide.x - p.x, dy = guide.y - p.y, d = Math.hypot(dx, dy); if (d > 4) { glow.base = air || wire ? p.z - 0.4 : sim.ground(p.x, p.y); const a = Math.atan2(dy, dx); for (let i = 0; i < 3; i++) { const q = (i + (now * 1.6) % 1) / 3, r = 1.5 + q * 2.1, k = Math.sin(q * Math.PI) * 1.8, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r; for (const o of [2.45, -2.45]) glow.line(x, y, x + Math.cos(a + o) * 0.5, y + Math.sin(a + o) * 0.5, 0.15, AMBER, k, k, 0.1); } } }
      }
      glow.base = 0;
      for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.age += dt; if (q.age > q.life) { sparks.splice(i, 1); continue; } q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; glow.puff(q.x, q.y, q.z, 0.09 * (1 - q.age / q.life) + 0.02, q.c, 1.8); }

      // ---- Everything that makes a sound ----
      const every = (key: string, gap: number, x: number, y: number, z: number, rad: number, fade = 1.3, far = 26) => { if (!near(x, y, far)) return; const q = (beat.get(key) ?? Math.random() * gap) - dt; if (q <= 0) emit(x, y, z, rad, fade, 14); beat.set(key, q <= 0 ? gap : q); };
      if (menu) { const q = (beat.get("menu") ?? 0.6) - dt; if (q <= 0) emit(BELL.x, BELL.y, BELL.z, 95, 0.5, -9); beat.set("menu", q <= 0 ? 6 : q); every("breath", 1.7, hx, hy, hz + 0.6, 4.5, 0.7); }
      sim.men.forEach((m, i) => { if (m.mode !== "down" && !m.moving) every(`m${i}`, 1.3, m.x, m.y, m.z + 1.4, 3.2 * muffled(sim, m.x, m.y), SOFT + 1.3); });
      if (t && !menu && (job!.kind === "mugging" || job!.kind === "hostage")) every("call", 2.2, t.x, t.y, t.z + 0.8, 8, 1, 60);
      if (sim.machine) every("hum", 0.9, 41, 35, 8.5, 5, SOFT + 1.2, 40);
      props.forEach((o, i) => { if (o.kind === "vent") every(`v${i}`, 1.6, o.x + 1.4, o.y + 0.5, o.z + 0.9, 3, SOFT + 1.1, 20); });
      for (let i = pulses.length - 1; i >= 0; i--) {
        const q = pulses[i], was = q.age; q.age += dt; const speed = q.r > 60 ? 34 : 22, R = Math.min(q.r, q.age * speed), R0 = was * speed - 1.5;
        if (R0 < q.r) for (let y = Math.max(0, Math.floor(q.z - R)); y <= Math.min(H - 1, q.z + R); y++) for (let x = Math.max(0, Math.floor(q.x - R)); x <= Math.min(W - 1, q.x + R); x++) { const d = Math.hypot(x + 0.5 - q.x, y + 0.5 - q.z, (height[at(x, y)] - q.y) * 0.6); if (d <= R && d >= R0) mem[y * W + x] = Math.max(mem[y * W + x], Math.min(1, (1 - d / q.r) * 2.4)); }
        if ((q.age - q.r / speed) * (q.fade % SOFT) > 4) pulses.splice(i, 1);
      }
      const fade = Math.exp(-dt / 38), calm = Math.exp(-dt / 160); for (let i = 0; i < mem.length; i++) { mem[i] *= fade; known[i] = Math.max(known[i] * calm, mem[i]); pix[i * 4] = Math.min(1, mem[i] * (sim.machine ? 2.4 : 1)) * 255; } tex.needsUpdate = true;
      const order = (q: Pulse) => q.rank * 2 + q.age * (q.rank ? 1 : 2.4) + Math.hypot(q.x - ex, q.z - ey) * (q.rank < 0 ? 0 : 0.35), list = [...pulses].sort((a, b) => order(a) - order(b));
      for (let i = 0; i < ECHOES; i++) { const q = list[i]; if (q) { pipe.echo[i].set(q.x, q.y, q.z, q.age); pipe.reach[i].set(q.r, q.fade); } else pipe.reach[i].set(0, 0); }
      pipe.hero.set(hx, hz + 0.6, hy); glow.flush(); pipe.render(now, dt);
    },
  };
}
const START_X = 20;
/** Added to the fade of a quiet sound: it draws outlines only, so his own running never floods the page. */
const SOFT = 10;
/** The Silence swallows most of every sound around the church. */
const muffled = (sim: Sim, x: number, y: number) => (sim.machine && Math.hypot(x - 41, y - 35) < 34 ? 0.3 : 1);

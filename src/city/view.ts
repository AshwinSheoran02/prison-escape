// Draws the night. Nothing is lit: sounds reveal it, and a faint memory stays behind.
import * as THREE from "three";
import { ECHOES, Pipeline, fx } from "../effects.ts";
import { neon } from "../kit.ts";
import { Light } from "../light.ts";
import { makeFighter, type Look } from "./fighter.ts";
import { BELL, CALLS, H, TOWER, W, at, height, props } from "./map.ts";
import { ground1, type Sim } from "./sim.ts";
import { makeCity } from "./scenery.ts";

const TAU = Math.PI * 2, AMBER = neon("#ff8a1c", 1), RED = neon("#ff2418", 1), WHITE = neon("#ffffff", 1);
export type Pos = { x: number; y: number; z: number; dir: number };
export type Shot = { sim: Sim; now: number; dt: number; menu: boolean; player: Pos; men: Pos[] };

export function makeView() {
  const el = document.createElement("canvas"), r = new THREE.WebGLRenderer({ canvas: el, powerPreference: "high-performance" });
  r.setClearColor("#000000");
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.5, 260), sun = new THREE.DirectionalLight();
  scene.add(new THREE.HemisphereLight("#ffffff", "#ffffff", 0.35), sun, sun.target, makeCity());
  const glow = new Light(); scene.add(glow.mesh);
  const hero = makeFighter({ suit: "#cf2117", dark: "#7a1512", skin: "#e0a07a", kind: "devil" }); scene.add(hero.root);
  const club = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 6).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: "#ff3a28" })); club.visible = false; scene.add(club);
  const folk = CALLS.map((c, i) => { const f = makeFighter({ suit: "#8c8c8c", dark: "#5a5a5a", skin: "#e8e8e8", kind: "victim", n: i }); f.root.position.set(c.x, ground1(c.x, c.y), c.y); scene.add(f.root); return f; });
  let men: { f: ReturnType<typeof makeFighter>; fall: number }[] = [];
  const pipe = new Pipeline(r, scene, cam, sun, []); if (navigator.webdriver) pipe.adaptive = false;

  // Memory: one value for each square metre, refreshed by every sound that reaches it
  const mem = new Float32Array(W * H), pix = new Uint8Array(W * H * 4), tex = new THREE.DataTexture(pix, W, H); tex.magFilter = tex.minFilter = THREE.LinearFilter;
  pipe.memory = tex; pipe.memorySize.set(W, H); pipe.rain = 1;

  type Pulse = { x: number; y: number; z: number; age: number; r: number; fade: number; rank: number };
  const pulses: Pulse[] = [], beat = new Map<string, number>(), eye = new THREE.Vector3(START_X, 20, 30), look = new THREE.Vector3(), aim = new THREE.Vector3(), v = new THREE.Vector3();
  const sparks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; c: THREE.Color }[] = [];
  let fresh = true, act = "idle", hold = 0, spin = 0, flip = false, wasAir = false, shake = 0, tilt = 0.9, dist = 15, w = 1, h = 1, wasMenu = true;
  const emit = (x: number, y: number, z: number, rad: number, fade: number, rank: number) => { pulses.push({ x, y: z, z: y, age: 0, r: rad, fade, rank }); if (pulses.length > 120) pulses.shift(); };
  const burst = (x: number, y: number, z: number, n: number, sp: number, c: THREE.Color) => { for (let i = 0; i < n && sparks.length < 200; i++) { const a = Math.random() * TAU, u = Math.random(); sparks.push({ x, y: z, z: y, vx: Math.cos(a) * sp * u, vy: 1 + Math.random() * sp * 0.7, vz: Math.sin(a) * sp * u, age: 0, life: 0.25 + Math.random() * 0.35, c }); } };

  return {
    el, cam,
    resize(a: number, b: number) { w = a; h = b; cam.aspect = a / b; cam.updateProjectionMatrix(); pipe.resize(); },
    /** Where a place in the city is on the screen, in pixels. z behind the camera is negative. */
    project(x: number, y: number, z: number) { v.set(x, z, y).applyMatrix4(cam.matrixWorldInverse); const back = v.z > 0; v.applyMatrix4(cam.projectionMatrix); return { x: (v.x * 0.5 + 0.5) * w * (back ? -1 : 1), y: (0.5 - v.y * 0.5) * h, back }; },
    reset(sim: Sim) { for (const m of men) scene.remove(m.f.root); men = sim.men.map((m, i) => { const l: Look = { suit: i % 2 ? "#6a6a6a" : "#4c4c4c", dark: "#3a3a3a", skin: "#e8e8e8", kind: m.post.gun ? "gun" : "thug", n: i }; const f = makeFighter(l); scene.add(f.root); return { f, fall: 0 }; }); mem.fill(0); pulses.length = 0; sparks.length = 0; fresh = true; },
    /** Rule events become waves, sparks and jolts. */
    events(sim: Sim) {
      for (const e of sim.events) {
        if (e.type === "noise") { const mine = Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 1.5; emit(e.x, e.y, e.z, e.r!, e.r! > 15 ? 0.6 : 1.0, mine ? 0 : 12); }
        if (e.type === "bell") emit(e.x, e.y, e.z, 95, 0.42, -9);
        if (e.type === "land") { hold = Math.min(0.3, 0.09 + e.r! * 0.03); act = "land"; shake = Math.min(0.5, e.r! * 0.05); burst(e.x, e.y, e.z + 0.1, 10, 4, WHITE); }
        if (e.type === "tap") { act = "tapping"; hold = 0.22; burst(e.x + Math.cos(sim.p.dir) * 0.6, e.y + Math.sin(sim.p.dir) * 0.6, e.z + 0.1, 5, 3, WHITE); }
        if (e.type === "swing" && Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 0.4) { act = `strike${sim.p.combo}`; hold = 0.26; }
        if (e.type === "ko" || e.type === "hit") { shake = 0.35; burst(e.x, e.y, e.z + 1.3, 16, 6, RED); }
        if (e.type === "hurt") { act = "hurt"; hold = 0.35; shake = 0.6; }
      }
    },
    draw(s: Shot) {
      const { sim, now, dt, menu, player: p } = s, me = sim.p;
      // ---- The hero ----
      const air = me.vz !== 0 && !sim.line; hold -= dt;
      if (air && !wasAir) { flip = me.run && !me.climbing; spin = 0; } wasAir = air || !!sim.line; if (me.climbing) flip = false;
      if (air && flip) spin = Math.min(TAU, spin + dt * 9.5); else spin = 0;
      const pose = menu ? "perch" : sim.line ? "line" : me.climbing ? "climb" : air ? (me.strike > 0 ? act : flip && spin < TAU ? "flip" : me.vz > 0 ? "leap" : "fall") : hold > 0 ? act : me.speed > 0.4 ? (me.sneak ? "sneak" : me.run ? "run" : "walk") : me.sneak ? "sneak" : "idle";
      hero.pose(pose, me.climbing ? 6 : me.speed, dt, now, flip ? spin : 0, hold > 0 || air ? 26 : 14);
      const hx = menu ? TOWER.x + 0.75 : p.x, hy = menu ? TOWER.y + TOWER.h - 0.55 : p.y, hz = menu ? 15.28 : p.z; hero.root.position.set(hx, hz, hy); hero.root.rotation.y = menu ? -2.15 : -p.dir;
      club.visible = !!sim.line && !menu; if (sim.line) { const l = sim.line; club.position.set(p.x, p.z + 1.9, p.y); v.set(l.x - p.x, l.z + 0.3 - p.z - 1.9, l.y - p.y); club.scale.set(1, v.length(), 1); club.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); }

      // ---- Camera ----
      if (menu) { eye.set(hx + 2.9 + Math.sin(now * 0.13) * 0.3, hz + 1.7, hy + 4.9); look.set(hx - 3.6 * Math.min(1, cam.aspect / 1.7), hz + 0.45, hy - 2.2); cam.position.copy(eye); cam.lookAt(look); fresh = true; }
      else {
        const south = Math.max(ground1(p.x, p.y + 2), ground1(p.x, p.y + 4), ground1(p.x, p.y + 6)); // a wall between him and us
        const wantTilt = south > p.z + 2 ? 1.12 : 0.86, wantDist = (sim.line ? 19 : me.run || air ? 17 : 14.5) * Math.max(1, 1.2 / cam.aspect), k = fresh ? 1 : 1 - Math.exp(-dt * 6), slow = fresh ? 1 : 1 - Math.exp(-dt * 2.2), lead = Math.min(2.6, me.speed * 0.28);
        tilt += (wantTilt - tilt) * slow; dist += (wantDist - dist) * slow;
        aim.set(p.x + Math.cos(p.dir) * lead, p.z + 1, p.y + Math.sin(p.dir) * lead * 0.7); if (fresh) look.copy(aim); look.x += (aim.x - look.x) * k * 0.7; look.z += (aim.z - look.z) * k * 0.7; look.y += (aim.y - look.y) * k; fresh = false;
        shake = Math.max(0, shake - dt * 1.6); const j = shake * shake;
        cam.position.set(look.x + Math.sin(now * 61) * j, look.y + Math.sin(tilt) * dist + Math.sin(now * 53) * j, look.z + Math.cos(tilt) * dist); cam.lookAt(look);
      }
      cam.updateMatrixWorld(); if (menu !== wasMenu) { wasMenu = menu; if (menu) pulses.length = 0; }
      glow.right.setFromMatrixColumn(cam.matrixWorld, 0); glow.up.setFromMatrixColumn(cam.matrixWorld, 1);
      if (menu) fx.uSeen.value.set(0, 0, -1); else { v.set(p.x, p.z + 1, p.y).applyMatrix4(cam.matrixWorldInverse); fx.uSeen.value.set(-v.x, -v.y, -v.z); }
      pipe.shadowSize(menu ? 120 : 60); pipe.aimSun(look);

      // ---- Men, torches and the people they hold ----
      const ex = menu ? TOWER.x : p.x, ey = menu ? TOWER.y : p.y, near = (x: number, y: number, q = 30) => Math.abs(x - ex) < q && Math.abs(y - ey) < q;
      s.men.forEach((m, i) => {
        const o = sim.men[i], a = men[i]; if (!a) return; const seen = near(m.x, m.y, 26); a.f.root.visible = seen; if (!seen) return;
        const down = o.mode === "down"; a.fall += ((down ? 1 : 0) - a.fall) * Math.min(1, dt * 7);
        a.f.pose(down ? "hurt" : o.stagger > 0 ? "hurt" : o.wind > 0 ? (o.post.gun ? "aim" : "wind") : o.mode === "chase" ? (o.moving ? "charge" : "wind") : o.moving ? "torch" : "stand", o.moving ? (o.mode === "chase" ? 4.3 : 1.7) : 0, dt, now + i * 3);
        a.f.root.position.set(m.x, m.z + a.fall * 0.14, m.y); a.f.root.rotation.set(0, -m.dir, a.fall * 1.45, "YXZ"); if (down) return;
        glow.base = m.z; const c = o.mode === "chase" ? RED : AMBER, n = 14, pts: number[] = [];
        for (let q = 0; q <= n; q++) { const g = m.dir - 0.575 + (q / n) * 1.15, d = sim.ray(o, g); pts.push(m.x + Math.cos(g) * d, m.y + Math.sin(g) * d); }
        glow.beam(m.x + Math.cos(m.dir) * 0.55, 1.35, m.y + Math.sin(m.dir) * 0.55, m.x + Math.cos(m.dir) * 0.7, m.y + Math.sin(m.dir) * 0.7, pts, c, 0.9);
        if (o.wind > 0 && o.post.gun) { const d = Math.min(14, sim.ray(o, m.dir, 14)); glow.line(m.x, m.y, m.x + Math.cos(m.dir) * d, m.y + Math.sin(m.dir) * d, 0.05 + (0.95 - o.wind) * 0.12, RED, 1.4, 1.4, 1.3); }
      });
      folk.forEach((f, i) => { const free = sim.saved[i]; f.root.visible = near(CALLS[i].x, CALLS[i].y); if (f.root.visible) { f.pose(free ? "cheer" : "tied", 0, dt, now + i); f.root.rotation.y = free ? -1.6 : -1.2; } });
      if (!menu) {
        glow.base = sim.ground(p.x, p.y); if (air || sim.line) glow.hoop(p.x, p.y, 0.45, 0.2, RED, 0.9, 0.07, 24);
        const hk = sim.line ? null : sim.hook(); if (hk) { glow.base = hk[2]; const q = 0.55 + Math.sin(now * 6) * 0.08; glow.hoop(hk[0], hk[1], q, 0.14, RED, 1.4, 0.35, 4, now * 1.5, now * 1.5 + TAU); glow.puff(hk[0], 0.35, hk[1], 0.18, RED, 1.6); }
      }
      glow.base = 0;
      for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.age += dt; if (q.age > q.life) { sparks.splice(i, 1); continue; } q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; glow.puff(q.x, q.y, q.z, 0.09 * (1 - q.age / q.life) + 0.02, q.c, 1.8); }

      // ---- Everything that makes a sound ----
      const every = (key: string, gap: number, x: number, y: number, z: number, rad: number, fade = 1.3, far = 26) => { if (!near(x, y, far)) return; const q = (beat.get(key) ?? Math.random() * gap) - dt; if (q <= 0) emit(x, y, z, rad, fade, 14); beat.set(key, q <= 0 ? gap : q); };
      if (menu) { const q = (beat.get("menu") ?? 0.6) - dt; if (q <= 0) emit(BELL.x, BELL.y, BELL.z, 95, 0.5, -9); beat.set("menu", q <= 0 ? 6 : q); every("breath", 1.7, hx, hy, hz + 0.6, 4.5, 0.7); }
      sim.men.forEach((m, i) => { if (m.mode !== "down" && !m.moving) every(`m${i}`, 1.3, m.x, m.y, m.z + 1.4, 3.2); });
      CALLS.forEach((c, i) => { if (!sim.saved[i]) every(`c${i}`, 2.2, c.x, c.y, ground1(c.x, c.y) + 0.8, 9, 0.8, 60); });
      props.forEach((o, i) => { if (o.kind === "vent") every(`v${i}`, 1.6, o.x + 1.4, o.y + 0.5, o.z + 0.9, 3, 1.1, 20); });
      for (let i = pulses.length - 1; i >= 0; i--) {
        const q = pulses[i], was = q.age; q.age += dt; const speed = q.r > 60 ? 34 : 22, R = Math.min(q.r, q.age * speed), R0 = was * speed - 1.5;
        if (R0 < q.r) for (let y = Math.max(0, Math.floor(q.z - R)); y <= Math.min(H - 1, q.z + R); y++) for (let x = Math.max(0, Math.floor(q.x - R)); x <= Math.min(W - 1, q.x + R); x++) { const d = Math.hypot(x + 0.5 - q.x, y + 0.5 - q.z, (height[at(x, y)] - q.y) * 0.6); if (d <= R && d >= R0) mem[y * W + x] = Math.max(mem[y * W + x], Math.min(1, (1 - d / q.r) * 2.4)); }
        if ((q.age - q.r / speed) * q.fade > 4) pulses.splice(i, 1);
      }
      const fade = Math.exp(-dt / 38); for (let i = 0; i < mem.length; i++) { mem[i] *= fade; pix[i * 4] = mem[i] * 255; } tex.needsUpdate = true;
      const order = (q: Pulse) => q.rank * 2 + q.age * (q.rank ? 1 : 2.4) + Math.hypot(q.x - ex, q.z - ey) * (q.rank < 0 ? 0 : 0.35), list = [...pulses].sort((a, b) => order(a) - order(b));
      for (let i = 0; i < ECHOES; i++) { const q = list[i]; if (q) { pipe.echo[i].set(q.x, q.y, q.z, q.age); pipe.reach[i].set(q.r, q.fade); } else pipe.reach[i].set(0, 0); }
      pipe.hero.set(hx, hz + 0.6, hy); glow.flush(); pipe.render(now, dt);
    },
  };
}
const START_X = 20;

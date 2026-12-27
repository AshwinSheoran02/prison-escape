// The rules of the night. The same inputs always give the same run.
import { BELL, H, HOOKS, JOBS, LOOP, START, STREET, W, at, height, type Hook, type Kind, type Post } from "./map.ts";

export const DT = 1 / 60;
export const SPEED = { sneak: 1.9, walk: 3.8, run: 7.2 };
const GRAVITY = 19, LEAP = 6.3, REACH = 1.05, SIGHT = 8, FOV = 1.9, HAND = 1.7;
const HP: Record<Kind, number> = { thug: 3, heavy: 5, gun: 2, boss: 10 };
export type Input = { mx: number; my: number; run?: boolean; sneak?: boolean; jump?: boolean; hold?: boolean; tap?: boolean; strike?: boolean; counter?: boolean; wire?: boolean; use?: boolean };
export type EvType = "noise" | "step" | "jump" | "land" | "vault" | "tap" | "hit" | "ko" | "block" | "counter" | "hurt" | "shot" | "cock" | "wire" | "let" | "saved" | "bell" | "alert" | "down" | "won" | "swing" | "tick" | "job" | "failed" | "smash";
export type Ev = { type: EvType; x: number; y: number; z: number; r?: number; loud?: number };
export type Man = { x: number; y: number; z: number; dir: number; kind: Kind; mode: "patrol" | "look" | "chase" | "down"; hp: number; sus: number; wait: number; tx: number; ty: number; wind: number; stagger: number; moving: boolean; leg: number; post: Post; job: number; step: number; open: number };

export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const ground1 = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? Infinity : height[at(x, y)]);
const ring = [[0, 0], [-0.2, 0], [0.2, 0], [0, -0.2], [0, 0.2]];
const loopLength = LOOP.reduce((s, p, i) => s + Math.hypot(LOOP[(i + 1) % 4][0] - p[0], LOOP[(i + 1) % 4][1] - p[1]), 0);

export class Sim {
  t = 0; ticks = 0; over = false; training: boolean;
  p = { x: START.x, y: START.y, z: ground1(START.x, START.y), vx: 0, vy: 0, vz: 0, peak: 0, dir: 0.4, speed: 0, sneak: false, run: false, onGround: true, wall: 0, hp: 4, safe: 0, hurt: 0, strike: 0, counter: 0, combo: 0, comboT: 0, riding: false };
  vault: { t: number; sx: number; sy: number; sz: number; x: number; y: number; z: number } | null = null;
  wire: { h: Hook; len: number } | null = null;
  men: Man[] = []; events: Ev[] = [];
  job = -1; clock = 0; rest = 2.5; hold = 0; car = { x: 29, y: 30, dir: 0, s: 12, v: 0, hp: 4 }; machine = 0; fails = 0; danger = 0;
  private stepGap = 0; private tapGap = 0; private back = { x: START.x, y: START.y }; private tickGap = 0; private wasWire = false;
  constructor(training = false) { this.training = training; if (!training) this.men = STREET.map((m) => this.man0(m, -1)); }
  private man0(post: Post, job: number): Man { const kind = post.kind ?? "thug"; return { x: post.x, y: post.y, z: ground1(post.x, post.y), dir: post.to ? Math.atan2(post.to[1] - post.y, post.to[0] - post.x) : Math.atan2((JOBS[job]?.y ?? 0) - post.y, (JOBS[job]?.x ?? 0) - post.x), kind, mode: "patrol", hp: HP[kind], sus: 0, wait: 0, tx: 0, ty: 0, wind: 0, stagger: 0, moving: false, leg: 1, post, job, step: 0, open: 0 }; }
  /** Puts one more man in the city. The training uses it. */
  add(post: Post) { this.men.push(this.man0(post, -1)); }
  /** Where the current call comes from. */
  target() { if (this.job < 0 || this.job >= JOBS.length || this.rest > 0) return null; const j = JOBS[this.job]; return j.kind === "car" ? { x: this.car.x, y: this.car.y, z: 0 } : { x: j.x, y: j.y, z: ground1(j.x, j.y) }; }
  current() { return this.rest > 0 || this.job < 0 ? null : JOBS[this.job] ?? null; }
  left() { return this.men.filter((m) => m.job === this.job && m.mode !== "down").length; }
  ground(x = this.p.x, y = this.p.y) { let g = 0; for (const [i, j] of ring) { const q = ground1(x + i, y + j); if (q < 99) g = Math.max(g, q); } return g; }
  /** r: how far it lets him see. loud: how far others hear it. */
  noise(x: number, y: number, z: number, r: number, loud: number) {
    this.events.push({ type: "noise", x, y, z, r, loud });
    for (const m of this.men) if (m.mode !== "down" && m.mode !== "chase" && Math.hypot(m.x - x, m.y - y, (m.z - z) * 0.7) < loud) { m.mode = "look"; m.tx = x; m.ty = y; m.wait = 3; }
  }
  private ev(type: EvType, o: { x: number; y: number; z: number } = this.p, r?: number) { this.events.push({ type, x: o.x, y: o.y, z: o.z, r }); }
  clear(x: number, y: number, z: number, a: number, b: number, c: number, stop = 0) {
    const len = Math.hypot(a - x, b - y), n = Math.ceil(len / 0.35); for (let i = 1; i < n; i++) { const k = i / n; if (len * (1 - k) < stop) break; if (ground1(x + (a - x) * k, y + (b - y) * k) > z + (c - z) * k) return false; } return true;
  }
  sees(m: Man) {
    const p = this.p, d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d > SIGHT * (p.sneak ? 0.65 : 1) + (m.mode === "chase" ? 5 : 0) || Math.abs(p.z - m.z) > 2.2) return false;
    return (d < 1 || Math.abs(angDiff(Math.atan2(p.y - m.y, p.x - m.x), m.dir)) < FOV / 2) && this.clear(m.x, m.y, m.z + 1.5, p.x, p.y, p.z + 1.2);
  }
  /** The hook his wire would find now: ahead of him and above him. */
  hook() {
    const p = this.p, face = p.dir; let best: Hook | null = null, score = Infinity;
    for (const h of HOOKS) {
      const dx = h.x - p.x, dy = h.y - p.y, flat = Math.hypot(dx, dy), up = h.z - p.z, d = Math.hypot(flat, up); if (up < 2.4 || d > 21 || (h.free && flat < 1)) continue;
      const off = Math.abs(angDiff(Math.atan2(dy, dx), face)); if (off > 0.95 && (h.free || flat > 2.5)) continue; // flat against a wall, the edge above him always counts
      if (!this.clear(p.x, p.y, p.z + HAND, h.x, h.y, h.z + 0.05, 1.1)) continue;
      const s = off * 9 + Math.abs(d - 11) * 0.5 - (h.free && (!p.onGround || p.speed > 5) ? 3.5 : 0); if (s < score) { score = s; best = h; }
    }
    return best;
  }

  step(inp: Input) {
    if (this.over) return;
    this.events = []; this.ticks++; this.t = this.ticks * DT;
    const p = this.p, dec = (v: number) => Math.max(0, v - DT);
    p.safe = dec(p.safe); p.hurt = dec(p.hurt); p.strike = dec(p.strike); p.counter = dec(p.counter); p.comboT = dec(p.comboT); if (!p.comboT) p.combo = 0; this.tapGap = dec(this.tapGap); this.stepGap = dec(this.stepGap);
    this.hero(inp);
    const chasing = this.men.filter((m) => m.mode === "chase" && m.stagger <= 0).length; this.danger = chasing;
    for (const m of this.men) this.man(m);
    const k = this.t - BELL.first; if (k >= 0 && Math.floor(k / BELL.every) !== Math.floor((k - DT) / BELL.every)) this.events.push({ type: "bell", x: BELL.x, y: BELL.y, z: BELL.z, r: 95 });
    if (!this.training) this.work(inp);
  }

  // ------------------------------------------------------------- the calls ---
  private work(inp: Input) {
    const p = this.p;
    if (this.rest > 0) { this.rest -= DT; if (this.rest <= 0) this.open(Math.max(0, this.job < 0 ? 0 : this.job)); return; }
    const j = JOBS[this.job]; this.clock -= DT;
    const t = this.target()!, near = Math.hypot(t.x - p.x, t.y - p.y) < 1.7 && Math.abs(t.z - p.z) < 0.7, quiet = !this.men.some((m) => m.job === this.job && m.mode === "chase");
    if (j.kind === "bomb" || j.kind === "machine") { // both can be heard from far away
      this.tickGap -= DT; if (this.tickGap <= 0 && j.kind === "bomb") { this.tickGap = Math.max(0.22, (this.clock / j.time) * 1.1); this.ev("tick", t); this.noise(t.x, t.y, t.z + 0.4, 7, 0); }
    }
    this.machine = j.kind === "machine" && this.hold < 3 ? 1 : 0;
    if (j.kind === "mugging" && this.left() === 0 && near) return this.solved();
    if (j.kind === "hostage") { if (!quiet) this.clock -= DT * 1.6; if (this.left() === 0 && near) return this.solved(); }
    if (j.kind === "bomb") { if (near && quiet && inp.use) { this.hold += DT; if (this.hold >= 2.6) return this.solved(); } else this.hold = Math.max(0, this.hold - DT * 2); }
    if (j.kind === "machine" && this.hold >= 3 && this.left() === 0) return this.solved();
    if (j.kind === "car") this.drive();
    if (this.clock <= 0) this.failed();
  }
  private open(i: number) {
    this.job = i; const j = JOBS[i]; this.clock = j.time; this.hold = 0; this.men = this.men.filter((m) => m.job === -1); this.men.push(...j.men.map((m) => this.man0(m, i)));
    if (j.kind === "car") this.car = { x: 29, y: 30, dir: -Math.PI / 2, s: loopLength - 6.6, v: 6.4, hp: 4 };
    this.ev("job", { x: j.x, y: j.y, z: 0 });
  }
  private solved() {
    const p = this.p; this.back = { x: p.x, y: p.y }; p.hp = 4; p.riding = false; this.ev("saved"); this.noise(p.x, p.y, p.z + 1, 24, 0); this.machine = 0; this.job++; this.rest = 4;
    if (this.job >= JOBS.length) { this.over = true; this.ev("won"); }
  }
  private failed() {
    const p = this.p; this.fails++; this.ev("failed"); this.rest = 3; this.hold = 0; this.machine = 0; this.men = this.men.filter((m) => m.job === -1); p.hp = 4; p.riding = false;
  }
  private drive() {
    const c = this.car, p = this.p, want = c.hp > 0 ? (p.riding ? 7.5 : 6.4) : 0; c.v += (want - c.v) * DT * 1.5; c.s = (c.s + c.v * DT) % loopLength;
    let s = c.s, i = 0; const seg = (n: number) => Math.hypot(LOOP[(n + 1) % 4][0] - LOOP[n][0], LOOP[(n + 1) % 4][1] - LOOP[n][1]); while (s > seg(i)) { s -= seg(i); i++; }
    const a = LOOP[i], b = LOOP[(i + 1) % 4], k = s / seg(i), ox = c.x, oy = c.y; c.x = a[0] + (b[0] - a[0]) * k; c.y = a[1] + (b[1] - a[1]) * k; c.dir += angDiff(Math.atan2(b[1] - a[1], b[0] - a[0]), c.dir) * Math.min(1, DT * 7);
    this.tickGap -= DT; if (this.tickGap <= 0 && c.v > 1) { this.tickGap = 0.3; this.noise(c.x, c.y, 0.6, 10, 0); }
    const dx = p.x - c.x, dy = p.y - c.y, along = dx * Math.cos(c.dir) + dy * Math.sin(c.dir), side = -dx * Math.sin(c.dir) + dy * Math.cos(c.dir), over = Math.abs(along) < 2.3 && Math.abs(side) < 1.25;
    if (p.riding) {
      p.x += c.x - ox; p.y += c.y - oy; p.z = 1.35; p.vz = 0; p.peak = 1.35; p.onGround = true;
      if (Math.hypot(p.x - c.x, p.y - c.y) > 1.5) { p.x = c.x; p.y = c.y; }
      if (c.hp <= 0 && c.v < 0.6) this.solved();
    } else if (over && p.vz < 0 && p.z < 1.9 && p.z > 0.7 && !this.wire) { p.riding = true; p.x = c.x; p.y = c.y; p.vx = p.vy = p.vz = 0; this.ev("land", p, 3); this.noise(p.x, p.y, 1.4, 16, 0); }
    else if (over && p.z < 1 && c.v > 3) { this.hurt(); p.vx = Math.cos(c.dir + 1.2) * 7; p.vy = Math.sin(c.dir + 1.2) * 7; }
  }

  // -------------------------------------------------------------- the hero ---
  private hurt() {
    const p = this.p; if (p.safe > 0) return; p.hp--; p.safe = 1.1; p.hurt = 0.4; p.combo = 0; this.wire = null; this.ev("hurt");
    if (p.hp > 0) return;
    this.ev("down"); Object.assign(p, { x: this.back.x, y: this.back.y, z: ground1(this.back.x, this.back.y), vx: 0, vy: 0, vz: 0, hp: 4, safe: 2.5 }); p.peak = p.z; this.vault = null;
    if (this.job >= 0 && this.rest <= 0) this.failed(); for (const m of this.men) { m.mode = m.mode === "down" ? "down" : "patrol"; m.sus = m.wind = 0; }
  }
  private free(x: number, y: number, up: number) { const q = 0.27, z = this.p.z + up; return ground1(x - q, y - q) <= z && ground1(x + q, y - q) <= z && ground1(x - q, y + q) <= z && ground1(x + q, y + q) <= z; }
  /** Moves him, and lets him catch a ledge that is within reach of his hands. */
  private go(dx: number, dy: number) {
    const p = this.p; let hit = false;
    for (const [ax, ay] of [[dx, 0], [0, dy]]) {
      if (!ax && !ay) continue;
      if (this.free(p.x + ax, p.y + ay, p.onGround ? 0.55 : 0.12)) { p.x += ax; p.y += ay; continue; }
      const sx = Math.sign(ax) * 0.75, sy = Math.sign(ay) * 0.75, top = this.ground(p.x + sx, p.y + sy), rise = top - p.z;
      if (!this.vault && rise > 0.1 && rise <= (p.onGround ? 1.45 : REACH) && (!p.onGround || p.run) && ground1(p.x + sx, p.y + sy) < 99 && this.ground(p.x + sx, p.y + sy) <= top) { this.vault = { t: 0, sx: p.x, sy: p.y, sz: p.z, x: p.x + sx, y: p.y + sy, z: top }; this.wire = null; this.ev("vault"); this.noise(p.x, p.y, top, 7, 1.5); return true; }
      hit = true; p.wall = 0.15; if (ax) p.vx = 0; else p.vy = 0;
    }
    return hit;
  }
  private hero(inp: Input) {
    const p = this.p; let mx = inp.mx, my = inp.my; const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; } if (p.hurt > 0) mx = my = 0;
    p.sneak = !!inp.sneak; p.run = !!inp.run && !p.sneak; p.wall = Math.max(0, p.wall - DT);
    if (this.vault) { const v = this.vault; v.t += DT / 0.34; const k = Math.min(1, v.t), a = Math.min(1, k * 1.7), b = Math.max(0, (k - 0.35) / 0.65); p.z = v.sz + (v.z - v.sz) * a; p.x = v.sx + (v.x - v.sx) * b; p.y = v.sy + (v.y - v.sy) * b; p.dir = Math.atan2(v.y - v.sy, v.x - v.sx); if (k >= 1) { this.vault = null; p.vz = 0; p.peak = p.z; p.vx = Math.cos(p.dir) * 3; p.vy = Math.sin(p.dir) * 3; } return; }
    if (len > 0.05 && p.strike < 0.12) p.dir += angDiff(Math.atan2(my, mx), p.dir) * Math.min(1, DT * (this.wire ? 5 : 16));
    if (inp.tap && this.tapGap <= 0) { this.tapGap = 0.6; this.ev("tap"); this.noise(p.x, p.y, p.z + 0.2, 26, 9); }
    if (inp.strike && p.strike <= 0) this.strike();
    if (inp.counter && p.counter <= 0) this.counter();
    const press = !!inp.wire && !this.wasWire; this.wasWire = !!inp.wire;
    if (p.riding) { p.speed = 0; if (inp.jump) { p.riding = false; p.vz = LEAP; p.onGround = false; p.vx = Math.cos(this.car.dir) * 5; p.vy = Math.sin(this.car.dir) * 5; } return; }
    // The wire bites while the key is held
    if (press && !this.wire) { const h = this.hook(); if (h) { this.wire = { h, len: Math.hypot(h.x - p.x, h.y - p.y, h.z + (h.free ? 0 : 1.4) - p.z - HAND) }; this.ev("wire", h); this.noise(h.x, h.y, h.z, 9, 4); if (p.onGround) { p.vz = 4.5; p.onGround = false; p.z += 0.03; } } }
    if (this.wire && !inp.wire) { this.wire = null; if (p.vz > -3) p.vz += 2.4; this.ev("let"); }

    let g = this.ground();
    if (inp.jump && p.onGround) { p.vz = LEAP; p.onGround = false; p.peak = p.z; this.ev("jump"); }
    if (p.onGround) {
      const top = (p.sneak ? SPEED.sneak : p.run ? SPEED.run : SPEED.walk) * (p.strike > 0.1 || p.counter > 0.1 ? 0.25 : 1), k = Math.min(1, DT * 13); p.vx += (mx * top - p.vx) * k; p.vy += (my * top - p.vy) * k;
      // Walking stops at a ledge. Running does not
      if (!p.run) { if (this.ground(p.x + p.vx * DT * 3, p.y) < p.z - 1.6) p.vx = 0; if (this.ground(p.x, p.y + p.vy * DT * 3) < p.z - 1.6) p.vy = 0; }
    } else {
      const push = this.wire ? 11 : 9, cap = Math.max(SPEED.run, Math.hypot(p.vx, p.vy)); p.vx += mx * push * DT; p.vy += my * push * DT; const s = Math.hypot(p.vx, p.vy); if (s > cap && !this.wire) { p.vx *= cap / s; p.vy *= cap / s; }
      p.vz = Math.max(-24, p.vz - GRAVITY * DT);
    }
    const ox = p.x, oy = p.y; this.go(p.vx * DT, p.vy * DT); if (this.vault) return;
    if (!p.onGround) p.z += p.vz * DT;
    if (this.wire) {
      const w = this.wire, h = w.h; const low = w.len > Math.max(2, h.z - HAND - this.ground(h.x, h.y) - 1.1); // it shortens by itself to keep his feet off the street
      w.len = Math.max(h.free ? 1.6 : 0.2, w.len - DT * (inp.hold ? 5 : low ? 9 : 0.4));
      const dx = h.x - p.x, dy = h.y - p.y, dz = h.z + (h.free ? 0 : 1.4) - p.z - HAND, d = Math.hypot(dx, dy, dz);
      if (d > w.len) { // taut: pull him back to the arc and take away the speed that points outwards
        const nx = dx / d, ny = dy / d, nz = dz / d, e = d - w.len; p.z += nz * e; this.go(nx * e, ny * e); if (this.vault) return;
        const out = p.vx * nx + p.vy * ny + p.vz * nz; if (out < 0) { p.vx -= nx * out; p.vy -= ny * out; p.vz -= nz * out; } if (inp.hold && p.wall > 0) p.vz = Math.max(p.vz, 5);
      }
      const drag = 1 - DT * 0.12; p.vx *= drag; p.vy *= drag; p.vz *= drag; const v = Math.hypot(p.vx, p.vy, p.vz); if (v > 17) { p.vx *= 17 / v; p.vy *= 17 / v; p.vz *= 17 / v; }
    }
    p.speed = Math.hypot(p.x - ox, p.y - oy) / DT; g = this.ground(); p.peak = Math.max(p.peak, p.z);
    if (!p.onGround) {
      if (p.vz < 0) for (const m of this.men) if (m.mode !== "down" && p.peak - m.z > 2.6 && Math.abs(p.z - m.z - 1.3) < 0.7 && Math.hypot(m.x - p.x, m.y - p.y) < 1.3) { this.knock(m, 4); this.wire = null; p.vz = 4.4; p.peak = p.z; break; }
      if (p.z <= g && p.vz <= 0) {
        const fall = p.peak - g; p.z = g; p.vz = 0; p.peak = g; p.onGround = true;
        if (fall > 0.4) { this.ev("land", p, fall); this.noise(p.x, p.y, p.z + 0.1, 8 + Math.min(12, fall * 2), p.sneak ? 0 : Math.min(8, 1 + fall * 0.8)); }
        if (fall > 9 && !p.sneak) { p.hurt = 0.35; } // a long drop costs him a moment
      }
    } else if (g < p.z - 0.5) { p.onGround = false; p.vz = 0; p.peak = p.z; } else { p.z = g; p.peak = g; }
    if (p.onGround && p.speed > 0.6 && !p.sneak && this.stepGap <= 0) { this.stepGap = p.run ? 0.25 : 0.42; this.ev("step", p, p.run ? 1 : 0); this.noise(p.x, p.y, p.z + 0.1, p.run ? 9 : 7, p.run ? 5 : 1.6); }
  }

  // ------------------------------------------------------------- the fight ---
  private knock(m: Man, power: number) {
    const p = this.p, a = Math.atan2(m.y - p.y, m.x - p.x); const sworn = power < 2 && m.wind > 0 && m.wind < 0.62; // once the ring is red a plain strike won't stop him
    m.hp -= power; if (!sworn) m.wind = 0; p.combo++; p.comboT = 2.4;
    if (m.hp <= 0) { m.mode = "down"; m.dir = a + Math.PI; this.ev("ko", m); this.noise(m.x, m.y, m.z + 0.5, 11, 3.5); }
    else if (sworn) { this.ev("hit", m); this.noise(m.x, m.y, m.z + 1, 9, 6); }
    else { m.stagger = m.kind === "boss" ? 0.3 : 0.45; m.mode = "chase"; m.wait = 5; m.dir = a + Math.PI; this.ev("hit", m); this.noise(m.x, m.y, m.z + 1, 9, 6); const nx = m.x + Math.cos(a) * 0.4, ny = m.y + Math.sin(a) * 0.4; if (Math.abs(ground1(nx, ny) - m.z) < 0.1) { m.x = nx; m.y = ny; } }
  }
  private pick(range: number, wide: number, ok: (m: Man) => boolean) {
    const p = this.p; let best: Man | null = null, d = range;
    for (const m of this.men) { if (m.mode === "down" || Math.abs(m.z - p.z) > 1.4 || !ok(m)) continue; const q = Math.hypot(m.x - p.x, m.y - p.y); if (q < d && (q < 1.3 || Math.abs(angDiff(Math.atan2(m.y - p.y, m.x - p.x), p.dir)) < wide)) { d = q; best = m; } }
    return best;
  }
  private lunge(m: Man) {
    const p = this.p; p.dir = Math.atan2(m.y - p.y, m.x - p.x); const go = Math.max(0, Math.hypot(m.x - p.x, m.y - p.y) - 1), nx = p.x + Math.cos(p.dir) * go, ny = p.y + Math.sin(p.dir) * go;
    if (Math.abs(this.ground(nx, ny) - p.z) < 0.6) { p.x = nx; p.y = ny; }
  }
  private strike() {
    const p = this.p; p.strike = 0.36; this.ev("swing");
    if (p.riding) { this.car.hp--; p.combo++; p.comboT = 2; this.ev("hit", { x: p.x, y: p.y, z: 1.4 }); p.strike = 0.6; return; }
    const j = this.current(); if (j?.kind === "machine" && this.hold < 3 && Math.hypot(j.x - p.x, j.y - p.y) < 2.3 && Math.abs(p.z - 7) < 1) { this.hold++; this.ev(this.hold >= 3 ? "smash" : "hit", { x: j.x, y: j.y, z: 8 }); this.noise(j.x, j.y, 8, this.hold >= 3 ? 40 : 14, 9); return; }
    const m = this.pick(3.3, 1.3, () => true); if (!m) return; this.lunge(m);
    if (m.mode !== "chase") return this.knock(m, m.kind === "boss" ? 3 : 9); // he never heard it
    if ((m.kind === "heavy" || m.kind === "boss") && m.open <= 0 && m.stagger <= 0) { p.combo = 0; m.wind = Math.min(m.wind || 9, 0.5); this.ev("block", m); this.noise(m.x, m.y, m.z + 1.2, 8, 4); return; }
    this.knock(m, p.combo >= 4 ? 2 : 1);
  }
  /** Turn a blow back on the man who throws it. It has to be heard first. */
  private counter() {
    const p = this.p, m = this.pick(2.9, 9, (o) => o.wind > 0 && o.wind < 0.62 && !(o.kind === "gun" && Math.hypot(o.x - p.x, o.y - p.y) > 2)); p.counter = m ? 0.3 : 0.55;
    if (!m) { this.ev("swing"); return; }
    p.safe = 0.5; this.lunge(m); this.ev("counter", m); m.open = 2.2; this.knock(m, 2); m.stagger = Math.max(m.stagger, 1.2);
  }

  private man(m: Man) {
    if (m.mode === "down") return;
    const p = this.p; m.moving = false; m.stagger = Math.max(0, m.stagger - DT); m.open = Math.max(0, m.open - DT);
    if (m.stagger > 0) return;
    const saw = this.sees(m), d = Math.hypot(p.x - m.x, p.y - m.y);
    if (m.mode !== "chase") {
      m.sus = saw ? Math.min(1, m.sus + DT * (d < 3 ? 2.4 : p.sneak ? 0.7 : 1.2)) : Math.max(0, m.sus - DT * 0.5);
      if (m.sus >= 1) { m.mode = "chase"; m.wait = 5; this.ev("alert", m); for (const o of this.men) if (o !== m && o.mode !== "down" && Math.hypot(o.x - m.x, o.y - m.y) < 9 && Math.abs(o.z - m.z) < 3) { o.mode = "chase"; o.wait = 5; o.tx = p.x; o.ty = p.y; } }
    }
    const turn = (a: number, s = 6) => { m.dir += Math.max(-s * DT, Math.min(s * DT, angDiff(a, m.dir))); };
    const go = (x: number, y: number, v: number, face = true) => {
      const a = Math.atan2(y - m.y, x - m.x); if (face) turn(a); if (Math.hypot(x - m.x, y - m.y) < 0.25) return true;
      for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const c = Math.cos(a + o), s = Math.sin(a + o); if (Math.abs(ground1(m.x + c * 0.4, m.y + s * 0.4) - m.z) < 0.1) { m.x += c * v * DT; m.y += s * v * DT; m.moving = true; break; } }
      if (m.moving && (m.step -= DT * v) <= 0) { m.step = 1.5; this.events.push({ type: "noise", x: m.x, y: m.y, z: m.z + 0.1, r: v > 3 ? 7 : 5, loud: 0 }); }
      return false;
    };
    for (const o of this.men) if (o !== m && o.mode !== "down") { const dx = m.x - o.x, dy = m.y - o.y, q = Math.hypot(dx, dy); if (q < 0.9 && q > 0.01) { const nx = m.x + (dx / q) * DT * 1.5, ny = m.y + (dy / q) * DT * 1.5; if (Math.abs(ground1(nx, ny) - m.z) < 0.1) { m.x = nx; m.y = ny; } } }
    if (m.mode === "chase") {
      if (saw) { m.wait = 5; m.tx = p.x; m.ty = p.y; } else if ((m.wait -= DT) <= 0) { m.mode = "look"; m.wait = 2; m.sus = 0; m.wind = 0; return; }
      const gun = m.kind === "gun" && d > 2.2, face = Math.atan2(p.y - m.y, p.x - m.x);
      if (m.wind > 0) { // the breath before the blow: this is what he listens for
        turn(face, gun ? 0.9 : 5); m.wind -= DT;
        if (m.wind <= 0) {
          if (m.kind === "gun" && d > 1.7) { this.ev("shot", { x: m.x, y: m.y, z: m.z + 1.3 }); this.noise(m.x, m.y, m.z + 1.3, 20, 10); if (saw && Math.abs(angDiff(face, m.dir)) < 0.1) this.hurt(); m.stagger = 1; }
          else { this.ev("swing", m); if (d < 1.8 && Math.abs(p.z - m.z) < 1.2) this.hurt(); m.stagger = m.kind === "boss" ? 0.35 : 0.6; m.open = 0.7; }
        }
        return;
      }
      const busy = this.men.some((o) => o !== m && o.wind > 0), range = gun ? 11 : 1.6; // they come one at a time
      if (saw && d < range && !busy && p.safe <= 0) { m.wind = gun ? 1.1 : m.kind === "boss" ? 0.62 : 0.78; this.ev("cock", { x: m.x, y: m.y, z: m.z }); this.noise(m.x, m.y, m.z + 1.4, 6, 0); }
      else if (saw && d < 2.6 && busy) { turn(face); go(m.x + Math.cos(face + 1.6) * 2, m.y + Math.sin(face + 1.6) * 2, 1.2, false); } // the rest circle
      else if (d > 1.3 && (!gun || !saw)) go(m.tx, m.ty, m.kind === "heavy" ? 3.4 : 4.3); else turn(face);
    } else if (m.mode === "look") {
      if (go(m.tx, m.ty, 2.4) || !m.moving) { m.dir += Math.sin(this.t * 2 + m.x) * 1.4 * DT; if ((m.wait -= DT) <= 0) m.mode = "patrol"; }
    } else {
      const { post } = m, [tx, ty] = m.leg && post.to ? post.to : [post.x, post.y];
      if (m.wait > 0) { m.wait -= DT; m.dir += Math.sin(this.t * 1.3 + m.y) * 0.9 * DT; } else if (go(tx, ty, 1.5)) { m.leg = 1 - m.leg; m.wait = 1.6; }
    }
  }
}

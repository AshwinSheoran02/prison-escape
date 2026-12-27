// The rules of the night. The same inputs always give the same run.
import { BELL, CALLS, H, HOOKS, START, STREET, W, at, height, type Post } from "./map.ts";

export const DT = 1 / 60;
export const SPEED = { sneak: 1.9, walk: 3.8, run: 7.4 };
const GRAVITY = 19, LEAP = 7.6, REACH = 0.85, SCRAMBLE = 0.62, CLIMB = 6.4, LINE = 17, SIGHT = 8.5, FOV = 1.15;
export type Input = { mx: number; my: number; run?: boolean; sneak?: boolean; jump?: boolean; hold?: boolean; tap?: boolean; strike?: boolean; line?: boolean };
export type Ev = { type: "noise" | "step" | "jump" | "land" | "tap" | "hit" | "ko" | "hurt" | "shot" | "line" | "saved" | "bell" | "alert" | "down" | "won" | "swing"; x: number; y: number; z: number; r?: number; loud?: number };
export type Man = { x: number; y: number; z: number; dir: number; mode: "patrol" | "look" | "chase" | "down"; hp: number; sus: number; wait: number; tx: number; ty: number; wind: number; stagger: number; moving: boolean; leg: number; post: Post; group: number; step: number };

export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const ground1 = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? Infinity : height[at(x, y)]);
const ring = [[0, 0], [-0.2, 0], [0.2, 0], [0, -0.2], [0, 0.2]];

export class Sim {
  t = 0; ticks = 0; over = false;
  p = { x: START.x, y: START.y, z: ground1(START.x, START.y), vz: 0, peak: 0, dir: 0.6, speed: 0, sneak: false, run: false, climb: 0, climbing: false, hp: 3, safe: 0, hurt: 0, strike: 0, combo: 0, air: 0 };
  line: { x: number; y: number; z: number; sx: number; sy: number; sz: number; t: number; len: number } | null = null;
  men: Man[]; saved = CALLS.map(() => false); events: Ev[] = []; seen = 0;
  private stepGap = 0; private tapGap = 0; private back = { x: START.x, y: START.y };
  constructor() {
    const make = (post: Post, group: number): Man => ({ x: post.x, y: post.y, z: ground1(post.x, post.y), dir: post.to ? Math.atan2(post.to[1] - post.y, post.to[0] - post.x) : 2.5, mode: "patrol", hp: 2, sus: 0, wait: 0, tx: 0, ty: 0, wind: 0, stagger: 0, moving: false, leg: 1, post, group, step: 0 });
    this.men = [...CALLS.flatMap((c, i) => c.men.map((m) => make(m, i))), ...STREET.map((m) => make(m, -1))];
  }
  ground(x = this.p.x, y = this.p.y) { let g = 0; for (const [i, j] of ring) { const q = ground1(x + i, y + j); if (q < 99) g = Math.max(g, q); } return g; }
  /** r: how far it lets him see. loud: how far others hear it. */
  noise(x: number, y: number, z: number, r: number, loud: number) {
    this.events.push({ type: "noise", x, y, z, r, loud });
    for (const m of this.men) if (m.mode !== "down" && m.mode !== "chase" && Math.hypot(m.x - x, m.y - y, (m.z - z) * 0.7) < loud) { m.mode = "look"; m.tx = x; m.ty = y; m.wait = 3; }
  }
  clear(x: number, y: number, z: number, a: number, b: number, c: number) {
    const n = Math.ceil(Math.hypot(a - x, b - y) / 0.35); for (let i = 1; i < n; i++) { const k = i / n; if (ground1(x + (a - x) * k, y + (b - y) * k) > z + (c - z) * k) return false; } return true;
  }
  /** How far a torch reaches along one direction, at the height it is held. */
  ray(m: Man, a: number, max = SIGHT) { for (let d = 0.4; d < max; d += 0.3) { const g = ground1(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d); if (g > m.z + 1.1 || g < m.z - 1) return d - 0.2; } return max; }
  sees(m: Man) {
    const p = this.p, d = Math.hypot(p.x - m.x, p.y - m.y);
    if (d > SIGHT + (m.mode === "chase" ? 4 : 0) || Math.abs(p.z - m.z) > 2.2) return false;
    return (d < 1.2 || Math.abs(angDiff(Math.atan2(p.y - m.y, p.x - m.x), m.dir)) < FOV / 2) && this.clear(m.x, m.y, m.z + 1.5, p.x, p.y, p.z + 1.2);
  }
  /** The hook he would catch if he threw the line now. */
  hook() {
    const p = this.p; let best: [number, number, number] | null = null, score = Infinity;
    for (const h of HOOKS) {
      const dx = h[0] - p.x, dy = h[1] - p.y, d = Math.hypot(dx, dy); if (d < 3 || d > 17 || h[2] < p.z - 3 || h[2] > p.z + 13) continue;
      const off = Math.abs(angDiff(Math.atan2(dy, dx), p.dir)); if (off > 0.75) continue;
      if (!this.clear(p.x, p.y, Math.max(p.z, h[2]) + 1.8, h[0], h[1], h[2] + 1.8)) continue;
      const s = d + off * 9; if (s < score) { score = s; best = h; }
    }
    return best;
  }
  private knock(m: Man, power: number) {
    const p = this.p, a = Math.atan2(m.y - p.y, m.x - p.x); m.hp -= power;
    if (m.hp <= 0) { m.mode = "down"; m.dir = a + Math.PI; this.events.push({ type: "ko", x: m.x, y: m.y, z: m.z }); this.noise(m.x, m.y, m.z + 0.5, 11, 3.5); }
    else { m.stagger = 0.55; m.wind = 0; m.mode = "chase"; m.dir = a + Math.PI; this.events.push({ type: "hit", x: m.x, y: m.y, z: m.z }); this.noise(m.x, m.y, m.z + 1, 9, 6); }
  }
  private hurt() {
    const p = this.p; if (p.safe > 0) return; p.hp--; p.safe = 1.3; p.hurt = 0.4; this.events.push({ type: "hurt", x: p.x, y: p.y, z: p.z });
    if (p.hp > 0) return;
    // Knocked out: he wakes where he last helped someone, and the night goes on
    this.events.push({ type: "down", x: p.x, y: p.y, z: p.z }); Object.assign(p, { x: this.back.x, y: this.back.y, z: ground1(this.back.x, this.back.y), vz: 0, hp: 3, safe: 2.5, climbing: false }); p.peak = p.z; this.line = null;
    for (const m of this.men) if (m.mode !== "down") { m.mode = "patrol"; m.sus = m.wind = m.wait = 0; }
  }

  step(inp: Input) {
    if (this.over) return;
    this.events = []; this.ticks++; this.t = this.ticks * DT;
    const p = this.p, dec = (v: number) => Math.max(0, v - DT);
    p.safe = dec(p.safe); p.hurt = dec(p.hurt); p.strike = dec(p.strike); this.tapGap = dec(this.tapGap); this.stepGap = dec(this.stepGap);
    this.hero(inp);
    for (const m of this.men) this.man(m);
    // The bell shows him the whole city
    const k = this.t - BELL.first; if (k >= 0 && Math.floor(k / BELL.every) !== Math.floor((k - DT) / BELL.every)) this.events.push({ type: "bell", x: BELL.x, y: BELL.y, z: BELL.z, r: 95 });
    CALLS.forEach((c, i) => {
      if (this.saved[i] || Math.hypot(c.x - p.x, c.y - p.y) > 1.6 || Math.abs(ground1(c.x, c.y) - p.z) > 0.6 || this.men.some((m) => m.group === i && m.mode === "chase")) return;
      this.saved[i] = true; this.back = { x: c.x, y: c.y }; p.hp = 3; this.events.push({ type: "saved", x: c.x, y: c.y, z: p.z }); this.noise(p.x, p.y, p.z + 1, 20, 0);
      if (this.saved.every(Boolean)) { this.over = true; this.events.push({ type: "won", x: p.x, y: p.y, z: p.z }); }
    });
  }

  private hero(inp: Input) {
    const p = this.p; let len = Math.hypot(inp.mx, inp.my); if (p.hurt > 0) len = 0;
    p.sneak = !!inp.sneak; p.run = !!inp.run && !p.sneak; p.speed = 0; p.climbing = false;
    if (this.line) { // flying along the line
      const l = this.line; l.t += (DT * LINE) / l.len; const k = Math.min(1, l.t), e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      p.x = l.sx + (l.x - l.sx) * e; p.y = l.sy + (l.y - l.sy) * e; p.z = l.sz + (l.z + 0.7 - l.sz) * e - Math.sin(k * Math.PI) * Math.min(1.2, l.len * 0.08);
      p.z = Math.max(p.z, this.ground()); p.dir = Math.atan2(l.y - l.sy, l.x - l.sx); p.speed = LINE; p.peak = p.z;
      if (k >= 1 || inp.jump) { this.line = null; p.vz = 5.4; p.peak = p.z; }
      return;
    }
    let g = this.ground(); const grounded = p.z <= g + 0.02 && p.vz <= 0;
    if (inp.tap && this.tapGap <= 0) { this.tapGap = 0.6; this.events.push({ type: "tap", x: p.x, y: p.y, z: p.z }); this.noise(p.x, p.y, p.z + 0.2, 26, 9); }
    if (inp.line) { const h = this.hook(); if (h) { this.line = { x: h[0], y: h[1], z: h[2], sx: p.x, sy: p.y, sz: p.z, t: 0, len: Math.max(3, Math.hypot(h[0] - p.x, h[1] - p.y, h[2] - p.z)) }; this.events.push({ type: "line", x: h[0], y: h[1], z: h[2] }); this.noise(h[0], h[1], h[2], 9, 5); return; } }
    if (inp.strike && p.strike <= 0) this.strike();
    if (inp.jump && grounded) { p.vz = LEAP; p.peak = p.z; p.climb = SCRAMBLE; this.events.push({ type: "jump", x: p.x, y: p.y, z: p.z }); }
    let wall = false;
    if (len > 0.05) {
      const top = p.sneak ? SPEED.sneak : p.run ? SPEED.run : SPEED.walk, k = (Math.min(1, len) / len) * top * DT * (p.strike > 0.12 ? 0.35 : 1), vx = inp.mx * k, vy = inp.my * k, ox = p.x, oy = p.y, q = 0.26, up = grounded ? 0.55 : REACH;
      const free = (x: number, y: number) => ground1(x - q, y - q) <= p.z + up && ground1(x + q, y - q) <= p.z + up && ground1(x - q, y + q) <= p.z + up && ground1(x + q, y + q) <= p.z + up;
      // On foot he stops at a ledge. Running or jumping takes him over
      const edge = grounded && !p.run, ok = (x: number, y: number) => free(x, y) && (!edge || this.ground(x, y) > p.z - 1.6);
      if (ok(p.x + vx, p.y)) p.x += vx; else if (vx && !free(p.x + vx, p.y)) wall = true;
      if (ok(p.x, p.y + vy)) p.y += vy; else if (vy && !free(p.x, p.y + vy)) wall = true;
      p.dir = Math.atan2(inp.my, inp.mx); p.speed = Math.hypot(p.x - ox, p.y - oy) / DT;
    }
    g = this.ground();
    if (p.z > g || p.vz > 0) {
      p.air += DT;
      if (wall && inp.hold && p.climb > 0 && p.vz < CLIMB) { p.climb -= DT; p.vz = CLIMB; p.climbing = true; if (this.stepGap <= 0) { this.stepGap = 0.13; this.noise(p.x, p.y, p.z, 6, 2); } }
      p.vz = Math.max(-22, p.vz - GRAVITY * DT * (p.climbing ? 0 : 1)); p.z += p.vz * DT; p.peak = Math.max(p.peak, p.z);
      if (p.vz < 0) for (const m of this.men) if (m.mode !== "down" && p.peak - m.z > 2.3 && Math.abs(p.z - m.z - 1.4) < 0.6 && Math.hypot(m.x - p.x, m.y - p.y) < 1.15) { this.knock(m, 2); p.vz = 5.2; p.peak = p.z; break; }
      if (p.z <= g && p.vz <= 0) {
        const fall = p.peak - g; p.z = g; p.vz = 0; p.peak = g; p.climb = SCRAMBLE; p.air = 0;
        if (fall > 0.4) { this.events.push({ type: "land", x: p.x, y: p.y, z: p.z, r: fall }); this.noise(p.x, p.y, p.z + 0.1, 8 + Math.min(16, fall * 2.4), p.sneak ? 0 : Math.min(8, 1 + fall * 0.8)); }
      }
    } else { p.z = g; p.vz = 0; p.peak = g; p.climb = SCRAMBLE; p.air = 0; }
    if (grounded && p.speed > 0.6 && !p.sneak && this.stepGap <= 0) { this.stepGap = p.run ? 0.24 : 0.4; this.events.push({ type: "step", x: p.x, y: p.y, z: p.z, r: p.run ? 1 : 0 }); this.noise(p.x, p.y, p.z + 0.1, p.run ? 11 : 7, p.run ? 5 : 1.6); }
  }

  private strike() {
    const p = this.p; let best: Man | null = null, d = 3.1;
    for (const m of this.men) { if (m.mode === "down" || Math.abs(m.z - p.z) > 1.4) continue; const q = Math.hypot(m.x - p.x, m.y - p.y); if (q < d && (q < 1.3 || Math.abs(angDiff(Math.atan2(m.y - p.y, m.x - p.x), p.dir)) < 1.3)) { d = q; best = m; } }
    p.strike = 0.34; p.combo = (p.combo + 1) % 3; this.events.push({ type: "swing", x: p.x, y: p.y, z: p.z });
    if (!best) return;
    p.dir = Math.atan2(best.y - p.y, best.x - p.x);
    const go = Math.max(0, d - 1), nx = p.x + Math.cos(p.dir) * go, ny = p.y + Math.sin(p.dir) * go; if (Math.abs(this.ground(nx, ny) - p.z) < 0.6) { p.x = nx; p.y = ny; }
    this.knock(best, best.mode === "chase" ? 1 : 2); // one who has not noticed goes straight down
  }

  private man(m: Man) {
    if (m.mode === "down") return;
    const p = this.p; m.moving = false; m.stagger = Math.max(0, m.stagger - DT);
    if (m.stagger > 0) return;
    const saw = this.sees(m), d = Math.hypot(p.x - m.x, p.y - m.y);
    if (m.mode !== "chase") {
      m.sus = saw ? Math.min(1, m.sus + DT * (d < 3 ? 2.6 : p.sneak ? 0.8 : 1.3)) : Math.max(0, m.sus - DT * 0.5);
      if (m.sus >= 1) { m.mode = "chase"; m.wait = 4; this.events.push({ type: "alert", x: m.x, y: m.y, z: m.z }); for (const o of this.men) if (o !== m && o.mode !== "down" && Math.hypot(o.x - m.x, o.y - m.y) < 9 && Math.abs(o.z - m.z) < 3) { o.mode = "chase"; o.wait = 4; } }
    }
    const turn = (a: number, s = 6) => { m.dir += Math.max(-s * DT, Math.min(s * DT, angDiff(a, m.dir))); };
    const go = (x: number, y: number, v: number) => {
      const a = Math.atan2(y - m.y, x - m.x); turn(a); if (Math.hypot(x - m.x, y - m.y) < 0.25) return true;
      for (const o of [0, 0.7, -0.7, 1.4, -1.4]) { const nx = m.x + Math.cos(a + o) * v * DT, ny = m.y + Math.sin(a + o) * v * DT, fx = m.x + Math.cos(a + o) * 0.4, fy = m.y + Math.sin(a + o) * 0.4; if (Math.abs(ground1(fx, fy) - m.z) < 0.1) { m.x = nx; m.y = ny; m.moving = true; break; } }
      if (m.moving && (m.step -= DT * v) <= 0) { m.step = 1.5; this.events.push({ type: "noise", x: m.x, y: m.y, z: m.z + 0.1, r: v > 3 ? 7 : 5, loud: 0 }); }
      return false;
    };
    if (m.mode === "chase") {
      if (saw) { m.wait = 4; m.tx = p.x; m.ty = p.y; } else if ((m.wait -= DT) <= 0) { m.mode = "look"; m.wait = 2; m.sus = 0; return; }
      const gun = m.post.gun && d > 2.2;
      if (m.wind > 0) { // winding up: he hears it coming and can move
        turn(Math.atan2(p.y - m.y, p.x - m.x), gun ? 1.1 : 5); m.wind -= DT;
        if (m.wind <= 0) {
          m.wait = 4; if (m.post.gun && d > 1.6) { this.events.push({ type: "shot", x: m.x, y: m.y, z: m.z + 1.3 }); this.noise(m.x, m.y, m.z + 1.3, 22, 10); if (saw && Math.abs(angDiff(Math.atan2(p.y - m.y, p.x - m.x), m.dir)) < 0.13) this.hurt(); m.stagger = 0.9; }
          else { this.events.push({ type: "swing", x: m.x, y: m.y, z: m.z }); if (d < 1.7 && Math.abs(p.z - m.z) < 1.2) this.hurt(); m.stagger = 0.5; }
        }
      } else if (saw && (gun ? d < 11 : d < 1.35)) m.wind = gun ? 0.95 : 0.5;
      else if (!gun || !saw) go(m.tx, m.ty, 4.3);
    } else if (m.mode === "look") {
      if (go(m.tx, m.ty, 2.4) || !m.moving) { m.dir += Math.sin(this.t * 2 + m.x) * 1.4 * DT; if ((m.wait -= DT) <= 0) m.mode = "patrol"; }
    } else {
      const { post } = m, [tx, ty] = m.leg && post.to ? post.to : [post.x, post.y];
      if (m.wait > 0) { m.wait -= DT; m.dir += Math.sin(this.t * 1.3 + m.y) * 0.9 * DT; } else if (go(tx, ty, 1.5)) { m.leg = 1 - m.leg; m.wait = 1.6; }
    }
  }
}

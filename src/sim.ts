// The rules of the prison. No drawing and no randomness: the same inputs always
// give the same escape, so the game, the solver and any later training agree.
import {
  BEACON, CAMERAS, CONSOLE, DONKEY, DRONE_HOME, EXIT_AREA, EXITS, H, LEVEL, PATROLS, PICKUPS, S, START, STRICT, T, W,
  at, doors, heat, searchlights, tiles, zone, type Exit,
} from "./map.ts";

import { isWall } from "./art.ts";

export const DT = 1 / 30;
export const SPEED = { sneak: 1.5, walk: 3, run: 6 };
const PATROL = 1.8, CHASE = [0, 2.6, 2.6, 3.8, 4.8] /* by security level */, DRONE = 6.5;
export const GUARD_RANGE = [0, 4, 4.2, 5.4, 6.5], GUARD_FOV = 1.25;
export const DRONE_VIEW = 3.2;
export const RADIUS = 0.32;
export const MAX_CANS = 5;

export type Input = { mx: number; my: number; run?: boolean; sneak?: boolean; use?: boolean; throwAt?: number | null; jump?: boolean; tap?: boolean };
export type Guard = {
  x: number; y: number; dir: number; mode: "patrol" | "look" | "chase"; wp: number; wait: number;
  tx: number; ty: number; range: number; route: [number, number][]; stun?: number;
};
export type Drone = { x: number; y: number; tx: number; ty: number; mode: "home" | "hunt"; hover: number };
export type Can = { x: number; y: number; vx: number; vy: number; life: number };
export type Ev = { type: "alarm" | "noise" | "door" | "use" | "caught" | "escaped" | "bray" | "throw" | "step" | "pickup" | "jump" | "land" | "tap" | "stomp"; x: number; y: number; r?: number; show?: number; run?: boolean };

export const BOAT = { period: 34, from: 16, to: 28 };
export const TIDE = { period: 24, open: 13 };
export const CARGO = { wait: 12, stay: 9 };
const HOLD = { console: 2, beacon: 1.2, donkey: 0.4 };

export const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H;
/** How high the ground is on every tile: floor, furniture, wall tops. Infinity is out of bounds. */
export const WALL_TOP = 1.25, HIGH = 0.9; // above HIGH the robots, who look along the ground, miss you
const heights = Float32Array.from({ length: W * H }, (_, i) => {
  const k = tiles[i], x = i % W, y = (i / W) | 0;
  if (k !== T.SOLID) return k === T.FLOOR ? 0 : k === T.LOW ? 0.8 : 1.5;
  if (isWall(x, y)) return WALL_TOP;
  // Ground shut in between two buildings is an alley: a gap to leap, or a place to hide
  const room = (dx: number, dy: number) => [1, 2, 3, 4, 5, 6].some((n) => inside(x + dx * n, y + dy * n) && tiles[at(x + dx * n, y + dy * n)] !== T.SOLID);
  return (room(1, 0) && room(-1, 0)) || (room(0, 1) && room(0, -1)) ? 0 : Infinity;
});
const GRAVITY = 13, LEAP = 5.3, REACH = 0.6; // REACH: how far above their feet they can grab a ledge
const fields = new Map<number, Float32Array>();
/** Walking distance from every tile to one target tile. */
export function field(tx: number, ty: number): Float32Array {
  const key = at(tx, ty);
  const hit = fields.get(key);
  if (hit) return hit;
  if (fields.size > 260) fields.delete(fields.keys().next().value!);
  const d = new Float32Array(W * H).fill(Infinity);
  // Dial's buckets: straight steps cost 5, diagonals 7.
  const buckets: number[][] = [[key]];
  d[key] = 0;
  for (let c = 0; c < buckets.length; c++) {
    for (const k of buckets[c] ?? []) {
      if (d[k] * 5 < c - 0.5) continue;
      const x = k % W, y = (k / W) | 0;
      for (let n = 0; n < 8; n++) {
        const nx = x + DX[n], ny = y + DY[n];
        if (!inside(nx, ny) || tiles[at(nx, ny)] !== T.FLOOR) continue;
        if (n > 3 && (tiles[at(nx, y)] !== T.FLOOR || tiles[at(x, ny)] !== T.FLOOR)) continue;
        const nc = c + (n > 3 ? 7 : 5);
        if (nc / 5 < d[at(nx, ny)] - 1e-4) { d[at(nx, ny)] = nc / 5; (buckets[nc] ??= []).push(at(nx, ny)); }
      }
    }
  }
  fields.set(key, d);
  return d;
}

export class Sim {
  t = 0;
  ticks = 0;
  status: "playing" | "caught" | "escaped" = "playing";
  exit: Exit | null = null;
  by = "";
  hidden = false; // the solver watches an empty prison
  p = { x: START.x, y: START.y, dir: 0, speed: 0, sneak: false, run: false, z: 0, vz: 0, peak: 0, area: zone[at(Math.floor(START.x), Math.floor(START.y))] };
  tapWait = 0;
  /** With acro on the prisoner can jump, climb and tap the cane. */
  acro: boolean;
  constructor(acro = false) { this.acro = acro; }
  guards: Guard[] = PATROLS.map((r) => ({
    x: r[0][0] + 0.5, y: r[0][1] + 0.5, dir: 0, mode: "patrol", wp: 1, wait: 0, tx: 0, ty: 0, range: GUARD_RANGE[LEVEL[zone[at(r[0][0], r[0][1])]]], route: r,
  }));
  drones: Drone[] = DRONE_HOME.map((h) => ({ x: h.x, y: h.y, tx: 0, ty: 0, mode: "home", hover: 0 }));
  cans: Can[] = [];
  ammo = 3;
  sus = 0;
  taken = PICKUPS.map(() => false);
  seenBy = "";
  alarm = 0;
  alarmSector = 0;
  alarms = 0;
  lock = 0;
  last = { x: 0, y: 0 };
  camsOff = 0;
  cargoAt = -1;
  sentBack = 0; // seconds left of the "back to your cell" message
  hold = 0;
  prompt = "";
  bray = 0;
  open = doors.map(() => false);
  staffTimer = doors.map(() => 0);
  events: Ev[] = [];
  private noiseGap = 0;

  boatIn(t = this.t) { const m = t % BOAT.period; return m >= BOAT.from && m < BOAT.to; }
  tideOpen(t = this.t) { return t % TIDE.period < TIDE.open && !(this.alarm > 0 && this.alarmSector === S.SEWER); }
  cargoIn() { return this.cargoAt >= 0 && this.t >= this.cargoAt && this.t < this.cargoAt + CARGO.stay; }
  exitReady(e: Exit) { return e === "gate" ? true : e === "boat" ? this.boatIn() : e === "drain" ? this.tideOpen() : this.cargoIn(); }

  doorAt(x: number, y: number) {
    return doors.findIndex((d) => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h);
  }
  blocked(x: number, y: number) {
    const i = Math.floor(x), j = Math.floor(y);
    if (!inside(i, j) || tiles[at(i, j)] !== T.FLOOR) return true;
    const d = this.doorAt(i, j);
    return d >= 0 && !this.open[d];
  }
  opaque(x: number, y: number) {
    const i = Math.floor(x), j = Math.floor(y);
    if (!inside(i, j)) return true;
    const k = tiles[at(i, j)];
    if (k === T.SOLID || k === T.TALL) return true;
    const d = this.doorAt(i, j);
    return d >= 0 && !this.open[d];
  }
  /** How far a straight look travels before something stops it. */
  ray(x: number, y: number, a: number, max: number) {
    const c = Math.cos(a) * 0.2, s = Math.sin(a) * 0.2;
    const n = Math.ceil(max / 0.2);
    for (let i = 1; i <= n; i++) if (this.opaque(x + c * i, y + s * i)) return Math.max(0, (i - 0.5) * 0.2);
    return max;
  }
  sees(x: number, y: number, dir: number, fov: number, range: number, px: number, py: number) {
    const dx = px - x, dy = py - y, d = Math.hypot(dx, dy);
    if (d > range) return false;
    const a = Math.atan2(dy, dx);
    return Math.abs(angDiff(a, dir)) <= fov / 2 && this.ray(x, y, a, d) >= d - 0.25;
  }
  camDir(i: number, t = this.t) {
    const c = CAMERAS[i];
    return c.dir + c.amp * Math.sin((t / c.period) * Math.PI * 2 + i);
  }

  /** r is how far robots hear it, show is how far it lets the prisoner see. */
  noise(x: number, y: number, r: number, show = 6 + r * 1.7) {
    this.events.push({ type: "noise", x, y, r, show });
    [x, y] = this.floorNear(x, y);
    const f = field(Math.floor(x), Math.floor(y));
    for (const g of this.guards) {
      if (g.stun || g.mode === "chase" || Math.hypot(g.x - x, g.y - y) > r) continue;
      if (f[at(Math.floor(g.x), Math.floor(g.y))] > r * 2.2) continue;
      g.mode = "look"; g.tx = Math.floor(x); g.ty = Math.floor(y); g.wait = 2.5;
    }
  }

  /** The closest tile a robot can stand on. */
  private floorNear(x: number, y: number): [number, number] {
    let best: [number, number] = [x, y], d = Infinity;
    if (tiles[at(Math.floor(x), Math.floor(y))] === T.FLOOR) return best;
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const a = Math.floor(x) + i, b = Math.floor(y) + j, q = Math.hypot(a + 0.5 - x, b + 0.5 - y);
      if (inside(a, b) && tiles[at(a, b)] === T.FLOOR && q < d) { d = q; best = [a + 0.5, b + 0.5]; }
    }
    return best;
  }
  height(x: number, y: number) {
    const i = Math.floor(x), j = Math.floor(y);
    if (!inside(i, j)) return Infinity;
    const d = this.doorAt(i, j);
    return d >= 0 && !this.open[d] ? Infinity : heights[at(i, j)];
  }
  /** The highest thing under the prisoner's feet. */
  ground(x = this.p.x, y = this.p.y) {
    let h = 0; for (const [i, j] of [[0, 0], [-0.17, 0], [0.17, 0], [0, -0.17], [0, 0.17]]) { const q = this.height(x + i, y + j); if (q < 9) h = Math.max(h, q); }
    return h;
  }
  /** Running, jumping, climbing and landing. */
  private leap(inp: Input, top: number, len: number) {
    const p = this.p, ox = p.x, oy = p.y;
    let g = this.ground();
    if (inp.jump && p.z <= g + 0.02) { p.vz = LEAP; p.peak = p.z; this.events.push({ type: "jump", x: p.x, y: p.y }); }
    if (len > 0.05) {
      const k = (Math.min(1, len) / len) * top * DT, vx = inp.mx * k, vy = inp.my * k, up = p.z > g + 0.02 ? REACH : 0.06, q = 0.24;
      const free = (x: number, y: number) => [[-q, -q], [q, -q], [-q, q], [q, q]].every(([i, j]) => this.height(x + i, y + j) <= p.z + up);
      // Walking never takes you over an edge. Running or jumping does
      const edge = p.z > HIGH && p.z <= g + 0.02 && p.vz === 0 && !p.run, safe = (x: number, y: number) => free(x, y) && (!edge || this.ground(x, y) > p.z - 0.5);
      if (safe(p.x + vx, p.y)) p.x += vx;
      if (safe(p.x, p.y + vy)) p.y += vy;
      p.dir = Math.atan2(inp.my, inp.mx); p.speed = Math.hypot(p.x - ox, p.y - oy) / DT;
    }
    g = this.ground();
    if (p.z > g || p.vz > 0) {
      p.vz -= GRAVITY * DT; p.z += p.vz * DT; p.peak = Math.max(p.peak, p.z);
      // Coming down on a robot's head knocks it out and bounces you on
      if (p.vz < 0 && p.z < 1.75 && p.peak > 0.9) for (const o of this.guards) if (!o.stun && Math.hypot(o.x - p.x, o.y - p.y) < 0.95) {
        o.stun = 9; o.mode = "patrol"; o.wait = 0; p.z = Math.max(p.z, 1.6); p.vz = 4.2; p.peak = p.z;
        this.events.push({ type: "stomp", x: o.x, y: o.y }); this.noise(o.x, o.y, 5, 16); break;
      }
      if (p.z <= g && p.vz <= 0) {
        const fall = p.peak - g; p.z = g; p.vz = 0; p.peak = g;
        if (fall > 0.3) { this.events.push({ type: "land", x: p.x, y: p.y }); const r = Math.min(6, 1 + fall * 2.4) * (p.sneak ? 0.4 : 1); this.noise(p.x, p.y, r, p.sneak ? 6 : 9 + fall * 5); }
      }
    } else { p.z += Math.min(g - p.z, 7 * DT); p.vz = 0; p.peak = p.z; }
    this.tapWait = Math.max(0, this.tapWait - DT);
    if (inp.tap && this.tapWait <= 0) { this.tapWait = 0.7; this.events.push({ type: "tap", x: p.x, y: p.y }); this.noise(p.x, p.y, 6, 24); }
  }

  raise(by: string) {
    const { x, y } = this.p;
    this.last = { x, y };
    if (this.alarm <= 0) {
      this.alarms++;
      this.alarmSector = this.p.area;
      this.lock = LEVEL[this.alarmSector] > 2 ? 6 : 0; // only the strict areas shut their doors
      this.events.push({ type: "alarm", x, y });
      if (LEVEL[this.alarmSector] > 2) this.drones.slice(0, this.alarms).forEach((d, i) => { d.mode = "hunt"; d.hover = 9; d.tx = x + i; d.ty = y; });
    }
    this.alarm = 10;
    this.by = by;
  }

  private sendGuards() {
    const tx = Math.floor(this.last.x), ty = Math.floor(this.last.y);
    if (tiles[at(tx, ty)] !== T.FLOOR) return;
    const f = field(tx, ty);
    const near = this.guards
      .map((g) => ({ g, d: f[at(Math.floor(g.x), Math.floor(g.y))] }))
      .filter((o) => o.d < 30).sort((a, b) => a.d - b.d).slice(0, LEVEL[this.alarmSector] - 1);
    for (const { g } of near) { g.mode = "chase"; g.tx = tx; g.ty = ty; g.wait = 2; }
  }

  private walk(g: Guard, tx: number, ty: number, speed: number) {
    const f = field(tx, ty);
    let step = speed * DT;
    const cx = Math.floor(g.x), cy = Math.floor(g.y);
    if (cx === tx && cy === ty && Math.hypot(tx + 0.5 - g.x, ty + 0.5 - g.y) < 0.12) return true;
    let bx = tx, by = ty;
    if (cx !== tx || cy !== ty) {
      let best = Infinity;
      for (let n = 0; n < 8; n++) {
        const nx = cx + DX[n], ny = cy + DY[n];
        if (!inside(nx, ny) || tiles[at(nx, ny)] !== T.FLOOR) continue;
        if (n > 3 && (tiles[at(nx, cy)] !== T.FLOOR || tiles[at(cx, ny)] !== T.FLOOR)) continue;
        const v = f[at(nx, ny)] + (n > 3 ? 1.4 : 1);
        if (v < best - 1e-4) { best = v; bx = nx; by = ny; }
      }
      if (best === Infinity) return true;
    }
    const dx = bx + 0.5 - g.x, dy = by + 0.5 - g.y, d = Math.hypot(dx, dy);
    if (d > 1e-3) {
      step = Math.min(step, d);
      // Keep the body off the corners: line up on the short axis first.
      g.x += (dx / d) * step; g.y += (dy / d) * step;
      const turn = angDiff(Math.atan2(dy, dx), g.dir);
      g.dir += Math.max(-6 * DT, Math.min(6 * DT, turn));
    }
    return false;
  }

  step(inp: Input) {
    if (this.status !== "playing") return;
    this.events = [];
    this.ticks++;
    this.t = this.ticks * DT;
    const p = this.p;

    // Doors
    doors.forEach((d, i) => {
      const cx = d.x + d.w / 2, cy = d.y + d.h / 2;
      let open = true;
      if (d.kind === "staff") {
        if (this.guards.some((g) => Math.hypot(g.x - cx, g.y - cy) < 2.3)) this.staffTimer[i] = 2.2;
        else this.staffTimer[i] = Math.max(0, this.staffTimer[i] - DT);
        open = this.staffTimer[i] > 0;
      } else if (d.kind === "tide") open = this.tideOpen();
      else open = !(this.lock > 0 && d.sector === this.alarmSector);
      const inWay = p.x > d.x - RADIUS && p.x < d.x + d.w + RADIUS && p.y > d.y - RADIUS && p.y < d.y + d.h + RADIUS;
      const robot = this.guards.some((g) => Math.hypot(g.x - cx, g.y - cy) < 1.6);
      if (!open && ((inWay && this.open[i]) || robot)) open = true;
      if (open !== this.open[i] && this.ticks > 1) this.events.push({ type: "door", x: cx, y: cy });
      this.open[i] = open;
    });

    // The prisoner
    let len = Math.hypot(inp.mx, inp.my);
    p.sneak = !!inp.sneak; p.run = !!inp.run && !inp.sneak;
    const top = p.sneak ? SPEED.sneak : p.run ? SPEED.run : SPEED.walk;
    p.speed = 0;
    if (this.acro && !this.hidden) this.leap(inp, top, len);
    else if (len > 0.05 && !this.hidden) {
      const k = Math.min(1, len) / len;
      const vx = inp.mx * k * top * DT, vy = inp.my * k * top * DT;
      const ox = p.x, oy = p.y;
      const free = (x: number, y: number) =>
        !this.blocked(x - RADIUS, y - RADIUS) && !this.blocked(x + RADIUS, y - RADIUS) &&
        !this.blocked(x - RADIUS, y + RADIUS) && !this.blocked(x + RADIUS, y + RADIUS);
      if (free(p.x + vx, p.y)) p.x += vx;
      if (free(p.x, p.y + vy)) p.y += vy;
      // Slide round corners so doorways don't snag.
      if (p.x === ox && p.y === oy) {
        const nud = top * DT * 0.7;
        if (Math.abs(vx) > Math.abs(vy)) {
          const c = Math.floor(p.y) + 0.5 - p.y;
          if (Math.abs(c) > 0.01 && !this.blocked(p.x + Math.sign(vx) * 0.6, Math.floor(p.y) + 0.5)) p.y += Math.sign(c) * Math.min(nud, Math.abs(c));
        } else {
          const c = Math.floor(p.x) + 0.5 - p.x;
          if (Math.abs(c) > 0.01 && !this.blocked(Math.floor(p.x) + 0.5, p.y + Math.sign(vy) * 0.6)) p.x += Math.sign(c) * Math.min(nud, Math.abs(c));
        }
      }
      p.dir = Math.atan2(inp.my, inp.mx);
      p.speed = Math.hypot(p.x - ox, p.y - oy) / DT;
    }
    const here = zone[at(Math.floor(p.x), Math.floor(p.y))], high = p.z > HIGH;
    if (here || !this.acro) p.area = here; // up on a wall you still count as being in the room you left
    const sector = p.area;
    this.noiseGap -= DT;
    if (p.speed > 0.5 && !p.sneak && this.noiseGap <= 0 && p.vz === 0) {
      this.noiseGap = p.run ? 0.26 : 0.46;
      const r = p.run ? (LEVEL[sector] > 2 ? 5 : 3) : LEVEL[sector] > 3 ? 2 : LEVEL[sector] > 2 ? 1.4 : 1;
      this.noise(p.x, p.y, r);
      this.events.push({ type: "step", x: p.x, y: p.y, run: p.run });
    }

    PICKUPS.forEach((o, i) => {
      if (this.taken[i] || this.ammo >= MAX_CANS || Math.hypot(o.x - p.x, o.y - p.y) > 0.8) return;
      this.taken[i] = true; this.ammo++; this.events.push({ type: "pickup", x: o.x, y: o.y });
    });

    // Throwing a can
    if (inp.throwAt != null && this.ammo > 0 && !this.hidden) {
      this.ammo--;
      this.cans.push({ x: p.x, y: p.y, vx: Math.cos(inp.throwAt) * 12, vy: Math.sin(inp.throwAt) * 12, life: 0.75 });
      this.events.push({ type: "throw", x: p.x, y: p.y });
    }
    for (const c of this.cans) {
      if (c.life <= 0) continue;
      const nx = c.x + c.vx * DT, ny = c.y + c.vy * DT;
      c.life -= DT;
      if (this.opaque(nx, ny)) c.life = 0;
      else { c.x = nx; c.y = ny; }
      if (c.life <= 0) {
        c.life = 0;
        if (!this.blocked(c.x, c.y)) this.noise(c.x, c.y, 10);
      }
    }

    // Things to use
    this.camsOff = Math.max(0, this.camsOff - DT);
    this.bray = Math.max(0, this.bray - DT);
    const near = (o: { x: number; y: number }, r = 1.9) => Math.hypot(o.x - p.x, o.y - p.y) < r;
    const use = near(CONSOLE) && this.camsOff <= 0 ? "console"
      : near(BEACON) && (this.cargoAt < 0 || this.t > this.cargoAt + CARGO.stay) ? "beacon"
      : near(DONKEY) && this.bray <= 0 ? "donkey" : "";
    this.prompt = use;
    if (use && inp.use) {
      this.hold += DT;
      if (this.hold >= HOLD[use]) {
        this.hold = 0;
        this.events.push({ type: "use", x: p.x, y: p.y });
        if (use === "console") this.camsOff = 45;
        if (use === "beacon") this.cargoAt = this.t + CARGO.wait;
        if (use === "donkey") { this.bray = 8; this.events.push({ type: "bray", ...DONKEY }); this.noise(DONKEY.x, DONKEY.y, 18); }
      }
    } else this.hold = 0;

    // Who can see the prisoner?
    let rate = 0;
    for (const g of this.guards) if (g.stun) g.stun = Math.max(0, g.stun - DT);
    this.seenBy = "";
    const spot = (r: number, who: string) => { if (r > rate) { rate = r; this.seenBy = who; } };
    if (!this.hidden) {
      if (this.camsOff <= 0 && !high) {
        CAMERAS.forEach((c, i) => {
          if (Math.abs(c.x - p.x) < c.range && Math.abs(c.y - p.y) < c.range && this.sees(c.x, c.y, this.camDir(i), c.fov, c.range, p.x, p.y)) spot(1, "a camera");
        });
        if (sector === S.YARD) for (const l of searchlights(this.t)) if (Math.hypot(l.x - p.x, l.y - p.y) < l.r) spot(1, "a searchlight");
      }
      if (p.z < 0.1 && heat[at(Math.floor(p.x), Math.floor(p.y))] && p.speed > SPEED.sneak + 0.2) spot(2.2, "the heat floor");
      for (const g of this.guards) {
        const d = Math.hypot(g.x - p.x, g.y - p.y);
        if (d > g.range + 2 || g.stun || high) continue;
        const saw = this.sees(g.x, g.y, g.dir, GUARD_FOV, g.range + (g.mode === "chase" ? 2 : 0), p.x, p.y);
        if (saw) {
          spot(d < 2.5 && LEVEL[sector] > 2 ? 2.4 : 1.5, "a robot guard");
          if (LEVEL[sector] > 1 && (this.alarm > 0 || this.sus > 0.95)) { g.mode = "chase"; g.tx = Math.floor(p.x); g.ty = Math.floor(p.y); g.wait = 2; }
        }
        // Outside the strictest areas a robot only grabs a prisoner it is chasing
        if (d < 0.85 && (g.mode === "chase" || LEVEL[sector] > 3) && LEVEL[sector] > 1 && this.ray(g.x, g.y, Math.atan2(p.y - g.y, p.x - g.x), d) >= d - 0.25) {
          this.events.push({ type: "caught", x: p.x, y: p.y });
          if (LEVEL[sector] === 2) { // a telling-off: back to the cell, but the clock keeps running
            p.x = START.x; p.y = START.y; p.z = p.vz = p.peak = 0; this.sus = this.alarm = this.lock = 0; this.sentBack = 4; rate = 0;
            for (const o of this.guards) if (o.mode !== "patrol") { o.mode = "patrol"; o.wait = 0; }
            break;
          }
          this.status = "caught"; this.by = "a robot guard";
        }
      }
      for (const d of this.drones) if (d.mode === "hunt" && Math.hypot(d.x - p.x, d.y - p.y) < DRONE_VIEW) spot(1.5, "a drone");
    }
    rate *= STRICT[LEVEL[sector]];
    if (!rate) this.seenBy = "";
    this.sus = rate > 0 ? Math.min(1, this.sus + rate * DT) : Math.max(0, this.sus - 0.6 * DT);
    if (this.sus >= 1 && rate > 0) this.raise(this.seenBy);
    if (this.alarm > 0) {
      this.alarm -= DT * (LEVEL[sector] === 1 ? 4 : 1); // back among the others they soon give up
      if (rate > 0) { this.last = { x: p.x, y: p.y }; this.alarm = Math.max(this.alarm, 7); }
      if (this.ticks % 10 === 0 && this.alarm > 5) this.sendGuards();
    }
    this.lock = Math.max(0, this.lock - DT);
    this.sentBack = Math.max(0, this.sentBack - DT);

    // Guards
    for (const g of this.guards) {
      if (g.stun) continue;
      if (g.mode === "patrol") {
        if (g.wait > 0) { g.wait -= DT; continue; }
        const [tx, ty] = g.route[g.wp];
        if (this.walk(g, tx, ty, PATROL)) { g.wp = (g.wp + 1) % g.route.length; g.wait = 0.8; }
      } else if (this.walk(g, g.tx, g.ty, g.mode === "chase" ? CHASE[LEVEL[sector]] : 2.6)) {
        g.wait -= DT; g.dir += 2.2 * DT;
        if (g.wait <= 0) { g.mode = "patrol"; g.wait = 0; }
      }
    }
    for (const d of this.drones) {
      if (d.mode === "hunt") {
        if (this.alarm > 0) { d.tx = this.last.x; d.ty = this.last.y; }
        const dx = d.tx - d.x, dy = d.ty - d.y, l = Math.hypot(dx, dy);
        if (l > 0.6) { d.x += (dx / l) * DRONE * DT; d.y += (dy / l) * DRONE * DT; }
        else d.hover -= DT;
        if (d.hover <= 0) d.mode = "home";
      } else {
        const h = DRONE_HOME[this.drones.indexOf(d)], dx = h.x - d.x, dy = h.y - d.y, l = Math.hypot(dx, dy);
        if (l > 0.2) { d.x += (dx / l) * DRONE * DT; d.y += (dy / l) * DRONE * DT; }
      }
    }

    // Free?
    if (this.status === "playing" && !this.hidden) for (const e of EXITS) {
      const a = EXIT_AREA[e];
      if (p.x > a.x && p.x < a.x + a.w && p.y > a.y && p.y < a.y + a.h && this.exitReady(e)) {
        this.status = "escaped"; this.exit = e; this.events.push({ type: "escaped", x: p.x, y: p.y });
      }
    }
  }
}

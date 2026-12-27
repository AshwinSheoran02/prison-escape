// Finds a fast, unseen way through each exit, then plays it back through the real
// rules to prove it works. It knows every patrol in advance, so it stands in for
// the trained prisoners until their runs exist. Writes src/rivals.json.
import { writeFileSync } from "node:fs";
import { BEACON, CAMERAS, EXIT_AREA, EXITS, H, S, START, T, TOWER, W, at, doors, heat, searchlights, tiles, zone, type Exit } from "../src/map.ts";
import { DT, GUARD_FOV, GUARD_RANGE, SPEED, Sim } from "../src/sim.ts";

const Q = 1, N = W * H, MAX = 3300; // a plan step is one step of the rules
const seen = new Uint8Array(N * MAX), shut = new Uint8Array(N * MAX), loud = new Uint8Array(N * MAX), hush = new Uint8Array(N * MAX);
const world = new Sim();
world.hidden = true;
const mark = (a: Uint8Array, q: number, cx: number, cy: number, r: number, test: (x: number, y: number) => boolean) => {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++)
      if (tiles[at(x, y)] === T.FLOOR && !a[q * N + at(x, y)] && test(x + 0.5, y + 0.5)) a[q * N + at(x, y)] = 1;
};
for (let q = 0; q < MAX; q++) {
  for (let k = 0; k < Q; k++) world.step({ mx: 0, my: 0 });
  CAMERAS.forEach((c, i) => mark(seen, q, c.x, c.y, c.range + 0.3, (x, y) => world.sees(c.x, c.y, world.camDir(i), c.fov + 0.1, c.range + 0.3, x, y)));
  mark(seen, q, TOWER.x, TOWER.y, TOWER.range, (x, y) => zone[at(Math.floor(x), Math.floor(y))] === S.CELLS && world.sees(TOWER.x, TOWER.y, world.towerDir(), TOWER.fov + 0.08, TOWER.range, x, y));
  for (const l of searchlights(world.t)) mark(seen, q, l.x, l.y, l.r + 0.5, (x, y) => zone[at(Math.floor(x), Math.floor(y))] === S.YARD && Math.hypot(l.x - x, l.y - y) < l.r + 0.4);
  for (const g of world.guards) {
    mark(seen, q, g.x, g.y, GUARD_RANGE + 0.3, (x, y) => Math.hypot(x - g.x, y - g.y) < 1.4 || world.sees(g.x, g.y, g.dir, GUARD_FOV + 0.15, GUARD_RANGE + 0.3, x, y));
    const f = (r: number) => (x: number, y: number) => Math.hypot(x - g.x, y - g.y) < r * (zone[at(Math.floor(x), Math.floor(y))] === S.FACTORY ? 0.5 : 1) + 0.3;
    mark(loud, q, g.x, g.y, 7.4, f(7));
    mark(hush, q, g.x, g.y, 2.8, f(2.4));
  }
  doors.forEach((d, i) => { if (!world.open[i]) for (let y = d.y; y < d.y + d.h; y++) for (let x = d.x; x < d.x + d.w; x++) shut[q * N + at(x, y)] = 1; });
}

const MOVES: { dx: number; dy: number; q: number; mode: 0 | 1 | 2 | 3 }[] = [{ dx: 0, dy: 0, q: 1, mode: 0 }];
for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  const diag = dx && dy;
  MOVES.push({ dx, dy, q: diag ? 8 : 5, mode: 3 }, { dx, dy, q: diag ? 15 : 10, mode: 2 }, { dx, dy, q: diag ? 29 : 20, mode: 1 });
}
type Leg = { q: number; x: number; y: number; mode: number };
function plan(from: Leg, goal: (k: number, q: number) => boolean): Leg[] | null {
  const parent = new Int32Array(N * MAX).fill(-1);
  const how = new Uint8Array(N * MAX);
  const root = from.q * N + at(from.x, from.y);
  parent[root] = root;
  for (let q = from.q; q < MAX - 60; q++) for (let k = 0; k < N; k++) {
    const s = q * N + k;
    if (parent[s] < 0) continue;
    if (goal(k, q)) {
      const out: Leg[] = [];
      for (let c = s; ; c = parent[c]) {
        out.push({ q: Math.floor(c / N), x: (c % N) % W, y: Math.floor((c % N) / W), mode: how[c] });
        if (parent[c] === c) break;
      }
      return out.reverse();
    }
    const x = k % W, y = (k / W) | 0;
    for (const m of MOVES) {
      const nx = x + m.dx, ny = y + m.dy, nk = at(nx, ny);
      const e = (q + m.q) * N + nk;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || parent[e] >= 0 || tiles[nk] !== T.FLOOR) continue;
      if (m.dx && m.dy && (tiles[at(nx, y)] !== T.FLOOR || tiles[at(x, ny)] !== T.FLOOR)) continue;
      if (m.mode > 1 && (heat[k] || heat[nk])) continue;
      let ok = true;
      for (let i = 0; i <= m.q && ok; i++) {
        const a = (q + i) * N + k, b = (q + i) * N + nk;
        if (seen[a] || seen[b] || shut[b] || (m.mode === 3 && (loud[a] || loud[b])) || (m.mode === 2 && (hush[a] || hush[b]))) ok = false;
      }
      if (ok) { parent[e] = s; how[e] = m.mode; }
    }
  }
  return null;
}

const rivals: Record<string, { time: number; path: number[] }> = {};
for (const e of EXITS) {
  const a = EXIT_AREA[e];
  const inside = (k: number) => { const x = k % W, y = (k / W) | 0; return x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h; };
  const start: Leg = { q: 0, x: Math.floor(START.x), y: Math.floor(START.y), mode: 0 };
  let legs: Leg[] | null, useFrom = -1;
  if (e === "drone") {
    legs = plan(start, (k, q) => {
      if (Math.hypot((k % W) + 0.5 - BEACON.x, ((k / W) | 0) + 0.5 - BEACON.y) > 1.6) return false;
      for (let i = 0; i < 45; i++) if (seen[(q + i) * N + k]) return false;
      return true;
    });
    if (legs) {
      const l = legs[legs.length - 1];
      useFrom = l.q;
      const land = (l.q + 40) * DT + 12.2;
      const rest = plan({ ...l, q: l.q + 45 }, (k, q) => inside(k) && q * DT > land && q * DT < land + 8);
      legs = rest && [...legs, ...rest];
    }
  } else {
    const probe = new Sim();
    legs = plan(start, (k, q) => inside(k) && (probe.t = (q + 1) * DT, probe.exitReady(e)));
  }
  if (!legs) { console.log(e, "NO WAY OUT"); continue; }
  // Play it through the real rules.
  const sim = new Sim(), path: number[] = [];
  let i = 0;
  while (sim.status === "playing" && sim.t < MAX * DT) {
    const q = sim.ticks / Q;
    while (i < legs.length - 1 && legs[i].q <= q) i++;
    const l = legs[i], dx = l.x + 0.5 - sim.p.x, dy = l.y + 0.5 - sim.p.y, d = Math.hypot(dx, dy);
    const mode = Math.max(1, l.mode), top = [0, SPEED.sneak, SPEED.walk, SPEED.run][mode] * DT;
    const go = d > 0.03 && l.mode > 0;
    const k = go ? Math.min(1, d / top) / d : 0;
    if (sim.ticks % 6 === 0) path.push(+sim.p.x.toFixed(2), +sim.p.y.toFixed(2));
    sim.step({ mx: dx * k, my: dy * k, run: mode === 3, sneak: mode === 1, use: useFrom >= 0 && q >= useFrom && q < useFrom + 45 });
  }
  path.push(+sim.p.x.toFixed(2), +sim.p.y.toFixed(2));
  console.log(e, sim.status, sim.t.toFixed(2) + "s", "alarms", sim.alarms, sim.status === "caught" ? sim.by : "");
  if (sim.status === "escaped" && !sim.alarms) rivals[sim.exit!] = { time: +sim.t.toFixed(2), path };
}
writeFileSync(new URL("../src/rivals.json", import.meta.url), JSON.stringify(rivals));

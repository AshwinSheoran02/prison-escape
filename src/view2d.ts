// The flat view from straight above, drawn on a plain canvas with thick outlines.
import { BEACON, CAMERAS, CONSOLE, DONKEY, EXIT_AREA, H, TOWER, W, doors, props, searchlights } from "./map.ts";
import { DRONE_VIEW, GUARD_FOV, GUARD_RANGE } from "./sim.ts";
import { C, fan, isWall, paintFloor, wallRuns, type Frame, type Pose, type View } from "./art.ts";

const SHADE: Partial<Record<(typeof props)[number]["kind"], string>> = { reactor: "#38c9a8", pool: "#37b8e8", planter: "#5f9a4a", hay: "#d8b35a", fence: "#5c6478", medbed: "#7cc5cf", scanner: "#7cc5cf", table: "#a4aebd", vending: "#b03a5e", charger: "#a98bff", boiler: "#9a5a38", holo: "#28b6d8", arm: "#e9762c" };
const K = 30; // pixels per metre in the painted map

function paintStatic() {
  const cv = document.createElement("canvas");
  cv.width = W * K; cv.height = H * K;
  const g = cv.getContext("2d")!;
  paintFloor(g, K);
  g.scale(K, K);
  // Shadows fall down and to the right
  g.fillStyle = "rgba(10,12,30,.34)";
  const runs = wallRuns();
  for (const r of runs) g.fillRect(r.x + 0.35, r.y + 0.4, r.w, r.h);
  for (const p of props) g.fillRect(p.x + 0.22, p.y + 0.26, p.w, p.h);
  const box = (x: number, y: number, w: number, h: number, c: string, r = 0.12, line = 0.09) => {
    g.fillStyle = c; g.strokeStyle = C.ink; g.lineWidth = line; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke();
  };
  for (const p of props) {
    const { x, y, w, h } = p;
    if (p.kind === "bed") { box(x + 0.1, y + 0.05, 0.8, 0.9, "#8fa2d8"); box(x + 0.2, y + 0.12, 0.6, 0.25, "#fff", 0.1, 0.05); }
    else if (p.kind === "crate") for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      box(x + i + 0.04, y + j + 0.04, 0.92, 0.92, "#c98d4b"); g.strokeStyle = "#8a5a2a"; g.lineWidth = 0.08;
      g.beginPath(); g.moveTo(x + i + 0.2, y + j + 0.2); g.lineTo(x + i + 0.8, y + j + 0.8); g.moveTo(x + i + 0.8, y + j + 0.2); g.lineTo(x + i + 0.2, y + j + 0.8); g.stroke();
    } else if (p.kind === "rack") { box(x, y + 0.05, w, h - 0.1, "#27304f"); for (let i = 0; i < w * 3; i++) { g.fillStyle = i % 4 ? C.ghost : C.good; g.fillRect(x + 0.15 + i / 3, y + 0.4, 0.13, 0.13); } }
    else if (p.kind === "desk") { box(x, y + 0.1, w, h - 0.2, "#d7def5"); for (let i = 0; i < w; i++) box(x + i + 0.2, y + 0.22, 0.6, 0.28, "#37d0e8", 0.05, 0.05); }
    else if (p.kind === "belt") { box(x, y + 0.1, w, h - 0.2, "#33384f"); g.strokeStyle = C.warn; g.lineWidth = 0.08; for (let i = 0.4; i < w; i += 0.8) { g.beginPath(); g.moveTo(x + i, y + 0.25); g.lineTo(x + i + 0.25, y + 0.5); g.lineTo(x + i, y + 0.75); g.stroke(); } }
    else if (p.kind === "container") { box(x, y, w, h, (x + y) % 2 ? "#d9574a" : "#3f8fd0"); g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 0.07; for (let i = 0.4; i < Math.max(w, h); i += 0.4) { g.beginPath(); if (w > h) { g.moveTo(x + i, y + 0.15); g.lineTo(x + i, y + h - 0.15); } else { g.moveTo(x + 0.15, y + i); g.lineTo(x + w - 0.15, y + i); } g.stroke(); } }
    else if (p.kind === "tower") { box(x, y, w, h, "#8794c9", 0.5); box(x + 0.5, y + 0.5, w - 1, h - 1, "#cfd8ff", 1); }
    else box(x + 0.05, y + 0.05, w - 0.1, h - 0.1, SHADE[p.kind] ?? "#8794b8");
  }
  g.fillStyle = C.wallTop;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isWall(x, y)) g.fillRect(x, y, 1.02, 1.02);
  g.strokeStyle = C.ink; g.lineWidth = 0.12; g.lineCap = "round";
  g.beginPath();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isWall(x, y)) continue;
    if (!isWall(x - 1, y)) { g.moveTo(x, y); g.lineTo(x, y + 1); }
    if (!isWall(x + 1, y)) { g.moveTo(x + 1, y); g.lineTo(x + 1, y + 1); }
    if (!isWall(x, y - 1)) { g.moveTo(x, y); g.lineTo(x + 1, y); }
    if (!isWall(x, y + 1)) { g.moveTo(x, y + 1); g.lineTo(x + 1, y + 1); }
  }
  g.stroke();
  return cv;
}

export function make2d(): View {
  const el = document.createElement("canvas");
  const g = el.getContext("2d")!;
  let w = 1, h = 1, dpr = 1, map: HTMLCanvasElement | null = null;
  const cam = { x: W / 2, y: H / 2, k: 8 };
  const disc = (x: number, y: number, r: number, c: string, line = 0.1) => {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = C.ink; g.stroke(); }
  };
  const shape = (pts: number[], x: number, y: number, c: string) => {
    g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath(); g.fillStyle = c; g.fill();
  };
  const person = (p: Pose, moving: number, now: number, ghost: boolean) => {
    g.save(); g.translate(p.x, p.y); g.rotate(p.dir); g.scale(1.25, 1.25); g.globalAlpha = ghost ? 0.55 : 1;
    const s = Math.sin(now * 14) * 0.2 * moving, c = ghost ? C.ghost : C.prisoner;
    if (!ghost) { g.fillStyle = "rgba(10,12,30,.35)"; g.beginPath(); g.ellipse(0.1, 0.14, 0.42, 0.5, 0, 0, 7); g.fill(); }
    disc(s, 0.2, 0.15, "#26304f", 0.07); disc(-s, -0.2, 0.15, "#26304f", 0.07);
    g.beginPath(); g.ellipse(0, 0, 0.29, 0.46, 0, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 0.09; g.strokeStyle = C.ink; g.stroke();
    disc(0.12 - s, 0.42, 0.13, C.skin, 0.06); disc(0.12 + s, -0.42, 0.13, C.skin, 0.06);
    disc(0.04, 0, 0.27, C.skin, 0.08);
    g.beginPath(); g.arc(0.0, 0, 0.27, 1.1, 5.2); g.fillStyle = "#4a2b1a"; g.fill();
    g.restore();
  };
  return {
    el,
    resize(a, b, d) { w = a; h = b; dpr = d; el.width = a * d; el.height = b * d; },
    pick: (px, py) => ({ x: cam.x + (px - w / 2) / cam.k, y: cam.y + (py - h / 2) / cam.k }),
    draw(f, dt) {
      map ??= paintStatic();
      const { sim, now } = f, wide = f.overview || f.menu;
      const tk = wide ? Math.min(w / (W + 4), h / (H + 4)) : Math.max(24, Math.min(w, h * 1.5) / 27);
      const tx = wide ? W / 2 : f.player.x, ty = wide ? H / 2 : f.player.y;
      const e = 1 - Math.exp(-dt * 8);
      cam.x += (tx - cam.x) * e; cam.y += (ty - cam.y) * e; cam.k += (tk - cam.k) * e;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = C.sea; g.fillRect(0, 0, el.width, el.height);
      const k = cam.k * dpr;
      g.setTransform(k, 0, 0, k, el.width / 2 - cam.x * k, el.height / 2 - cam.y * k);
      // Sea and rock
      g.strokeStyle = C.seaLight; g.lineWidth = 0.18;
      for (let i = 0; i < 90; i++) {
        const x = ((i * 47) % (W + 40)) - 20, y = ((i * 29) % (H + 30)) - 15, o = Math.sin(now + i) * 0.5;
        g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + 1 + o, y - 0.5, x + 2 + o, y); g.stroke();
      }
      g.fillStyle = C.rock; g.strokeStyle = C.ink; g.lineWidth = 0.25; g.beginPath(); g.roundRect(3, 2, W - 6.5, H - 5, 5); g.fill(); g.stroke();
      const rx = w / cam.k / 2 + 2, ry = h / cam.k / 2 + 2;
      const near = (x: number, y: number, r = 0) => Math.abs(x - cam.x) < rx + r && Math.abs(y - cam.y) < ry + r;
      g.imageSmoothingEnabled = true;
      g.drawImage(map, 0, 0, W, H);
      // Exits that move
      const b = EXIT_AREA.boat, bx = sim.boatIn() ? 129.3 : 136;
      g.save(); g.translate(bx, b.y + b.h / 2);
      g.beginPath(); g.moveTo(-1.6, -3); g.lineTo(1.6, -3); g.lineTo(1.6, 2); g.quadraticCurveTo(0, 5, -1.6, 2); g.closePath();
      g.fillStyle = "#d9574a"; g.fill(); g.lineWidth = 0.14; g.strokeStyle = C.ink; g.stroke();
      g.fillStyle = "#fff"; g.fillRect(-0.9, -2.2, 1.8, 1.8); g.strokeRect(-0.9, -2.2, 1.8, 1.8); g.restore();
      // Doors
      doors.forEach((d, i) => {
        if (!near(d.x, d.y, 4)) return;
        const c = d.kind === "staff" ? "#37d0e8" : d.kind === "tide" ? C.good : C.warn;
        const o = sim.open[i] ? 0.12 : 0.5;
        g.fillStyle = c; g.strokeStyle = C.ink; g.lineWidth = 0.09;
        for (const side of [0, 1]) {
          g.beginPath();
          if (d.w > d.h) g.rect(side ? d.x + d.w * (1 - o) : d.x, d.y + 0.25, d.w * o, 0.5); else g.rect(d.x + 0.25, side ? d.y + d.h * (1 - o) : d.y, 0.5, d.h * o);
          g.fill(); g.stroke();
        }
      });
      // What can see you
      if (sim.camsOff <= 0) CAMERAS.forEach((c, i) => { if (near(c.x, c.y, c.range)) shape(fan(sim, c.x, c.y, sim.camDir(i), c.fov, c.range), c.x, c.y, "rgba(255,59,78,.3)"); });
      shape(fan(sim, TOWER.x, TOWER.y, sim.towerDir(), TOWER.fov, TOWER.range, 10), TOWER.x, TOWER.y, "rgba(255,244,190,.34)");
      if (sim.camsOff <= 0) for (const l of searchlights(sim.t)) disc(l.x, l.y, l.r, "rgba(255,244,190,.42)", 0);
      f.guards.forEach((p, i) => { if (near(p.x, p.y, 9)) shape(fan(sim, p.x, p.y, p.dir, GUARD_FOV, GUARD_RANGE), p.x, p.y, sim.guards[i].mode === "patrol" ? "rgba(255,150,60,.34)" : "rgba(255,59,78,.45)"); });
      CAMERAS.forEach((c, i) => {
        if (!near(c.x, c.y)) return;
        g.save(); g.translate(c.x, c.y); g.rotate(sim.camDir(i)); g.fillStyle = "#fff"; g.strokeStyle = C.ink; g.lineWidth = 0.08; g.beginPath(); g.rect(-0.35, -0.2, 0.6, 0.4); g.fill(); g.stroke(); disc(0.3, 0, 0.12, sim.camsOff > 0 ? "#555" : C.danger, 0.05); g.restore();
      });
      // Things to use
      for (const [o, on] of [[CONSOLE, sim.camsOff > 0], [BEACON, sim.cargoAt >= 0]] as const) {
        const r = 0.45 + Math.sin(now * 4) * 0.05;
        disc(o.x, o.y, r, on ? C.good : C.warn, 0.1); g.fillStyle = C.ink; g.font = '700 0.6px "Nunito", sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("E", o.x, o.y + 0.03);
      }
      // Donkey
      g.save(); g.translate(DONKEY.x, DONKEY.y + (sim.bray > 6 ? Math.sin(now * 30) * 0.08 : 0));
      g.lineWidth = 0.09; g.strokeStyle = C.ink; g.fillStyle = "#8b8794"; g.beginPath(); g.ellipse(-0.4, 0, 0.9, 0.5, 0, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0.75, 0, 0.5, 0.28, 0, 0, 7); g.fill(); g.stroke(); disc(1.12, 0, 0.22, "#ddd6d0", 0.07);
      disc(0.4, 0, 0.42, "#e8c56a", 0.08); disc(0.4, 0, 0.22, "#d8a84a", 0.05); g.restore();
      // People and machines
      for (const n of f.noises) { g.globalAlpha = Math.max(0, 0.5 - n.age); g.strokeStyle = "#fff"; g.lineWidth = 0.08; g.beginPath(); g.arc(n.x, n.y, n.r * Math.min(1, n.age * 2.5), 0, 7); g.stroke(); g.globalAlpha = 1; }
      for (const c of sim.cans) disc(c.x, c.y, 0.14, "#ff5a5f", 0.05);
      if (f.ghost) person(f.ghost, 1, now, true);
      f.guards.forEach((p, i) => {
        if (!near(p.x, p.y)) return;
        const m = sim.guards[i].mode;
        g.fillStyle = "rgba(10,12,30,.35)"; g.beginPath(); g.ellipse(p.x + 0.12, p.y + 0.18, 0.55, 0.55, 0, 0, 7); g.fill();
        g.save(); g.translate(p.x, p.y); g.rotate(p.dir);
        g.fillStyle = C.ink; g.fillRect(-0.32, -0.6, 0.64, 1.2);
        disc(0, 0, 0.48, C.robot, 0.1); g.beginPath(); g.ellipse(0.18, 0, 0.2, 0.33, 0, 0, 7); g.fillStyle = C.ink; g.fill();
        disc(0.24, 0, 0.13, m === "patrol" ? C.warn : C.danger, 0); g.restore();
        if (m !== "patrol") { g.fillStyle = m === "chase" ? C.danger : C.warn; g.font = '400 1.1px "Lilita One", Impact, sans-serif'; g.textAlign = "center"; g.lineWidth = 0.18; g.strokeStyle = C.ink; g.strokeText(m === "chase" ? "!" : "?", p.x, p.y - 1); g.fillText(m === "chase" ? "!" : "?", p.x, p.y - 1); }
      });
      person(f.player, Math.min(1, sim.p.speed / 3), now, false);
      const cargo = EXIT_AREA.drone, fly = sim.cargoAt >= 0 ? Math.min(1, Math.abs(sim.t < sim.cargoAt ? sim.cargoAt - sim.t : Math.max(0, sim.t - sim.cargoAt - 9)) / 4) : 1;
      const flyer = (x: number, y: number, s: number, c: string) => {
        g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = C.ink; g.lineWidth = 0.14;
        g.beginPath(); g.moveTo(-0.6, -0.6); g.lineTo(0.6, 0.6); g.moveTo(0.6, -0.6); g.lineTo(-0.6, 0.6); g.stroke();
        for (const a of [-1, 1]) for (const q of [-1, 1]) disc(a * 0.6, q * 0.6, 0.34, "rgba(220,230,255,.55)", 0.06);
        disc(0, 0, 0.34, c, 0.09); g.restore();
      };
      if (fly < 1) flyer(cargo.x + cargo.w / 2, cargo.y + cargo.h / 2 - fly * 14, 2.6 + fly, C.good);
      for (const p of f.drones) {
        const hunting = sim.drones[f.drones.indexOf(p)].mode === "hunt";
        if (hunting) disc(p.x, p.y, DRONE_VIEW, "rgba(255,59,78,.3)", 0);
        flyer(p.x, p.y, 1, hunting ? C.danger : "#8fa2d8");
      }
      if (sim.alarm > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,30,50,${0.1 + 0.08 * Math.sin(now * 7)})`; g.fillRect(0, 0, el.width, el.height); }
    },
  };
}

import "./style.css";
import { BEACON, CONSOLE, DONKEY, EXIT_AREA, EXIT_NAME, EXITS, PATROLS, SECTORS, at, zone, type Exit } from "./map.ts";
import { BOAT, CARGO, DT, Sim, TIDE, angDiff } from "./sim.ts";
import { C, paintFloor, wallRuns, type Pose, type View } from "./art.ts";
import { make2d } from "./view2d.ts";
import { make3d } from "./view3d.ts";
import { play, setSound } from "./sound.ts";
import rivalData from "./rivals.json";

const rivals = rivalData as Partial<Record<Exit, { time: number; path: number[] }>>;
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const store = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem("prison-escape." + k) ?? "") as T; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem("prison-escape." + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const best = store.get<Partial<Record<Exit, number>>>("best2", {});
let target = store.get<Exit>("target", "gate"), mode = store.get<"3d" | "2d">("view", "3d"), sound = store.get("sound", true);
if (!EXITS.includes(target)) target = "gate";

// Views are made the first time they are needed. Without WebGL the 2D one still works.
const views: Partial<Record<"3d" | "2d", View>> = {};
function view(): View {
  if (!views[mode]) {
    try { views[mode] = mode === "3d" ? make3d() : make2d(); }
    catch { mode = "2d"; views["2d"] ??= make2d(); }
    views[mode]!.el.className = "view";
    document.body.prepend(views[mode]!.el);
    resize();
  }
  for (const k of ["3d", "2d"] as const) if (views[k]) views[k]!.el.hidden = k !== mode;
  return views[mode]!;
}
function resize() { for (const v of Object.values(views)) v.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2)); }
addEventListener("resize", resize);

let sim = new Sim(), menu = true, overview = false, ended = 0;
const keys = new Set<string>(), mouse = { x: 0, y: 0 };
let throwAt: number | null = null;
let noises: { x: number; y: number; r: number; age: number }[] = [];

function start() {
  sim = new Sim(); menu = false; overview = false; ended = 0; noises = []; throwAt = null; acc = 0; snap();
  $("menu").hidden = $("keys").hidden = true; $("hud").hidden = false; (document.activeElement as HTMLElement | null)?.blur();
  play("door");
}
const fmt = (s: number) => s.toFixed(2);
function showMenu(head = "Prison escape", blurb = "100 cells, seven sectors, four ways out. Pick a route to race, then break out as fast as you can.", go = "Break out") {
  menu = true; $("menu").hidden = $("keys").hidden = false; $("hud").hidden = true;
  $("head").textContent = head; $("blurb").textContent = blurb; $("go").textContent = go; keys.clear(); routes();
}
function routes() {
  const row = (a: string, b: string, c: string) => [a, b, c].map((t) => { const s = document.createElement("span"); s.textContent = t; return s; });
  const top = document.createElement("div"); top.append(...row("Way out", "To beat", "Your best"));
  $("routes").replaceChildren(top, ...EXITS.map((e) => {
    const b = document.createElement("button");
    b.append(...row(EXIT_NAME[e], rivals[e] ? fmt(rivals[e]!.time) : "none", best[e] ? fmt(best[e]!) : "none"));
    b.setAttribute("aria-pressed", String(e === target));
    b.onclick = () => { target = e; store.set("target", e); routes(); };
    return b;
  }));
  $("v3").setAttribute("aria-pressed", String(mode === "3d")); $("v2").setAttribute("aria-pressed", String(mode === "2d"));
  $("snd").textContent = sound ? "Sound on" : "Sound off"; setSound(sound);
}
function setView(m: "3d" | "2d") { mode = m; view(); store.set("view", mode); routes(); }
$("go").onclick = start;
$("v3").onclick = () => setView("3d"); $("v2").onclick = () => setView("2d");
$("snd").onclick = () => { sound = !sound; store.set("sound", sound); routes(); };

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.code;
  if (menu) {
    if (k === "KeyV") setView(mode === "3d" ? "2d" : "3d");
    if ((k === "Enter" || k === "Space") && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); start(); }
    if (k === "KeyR") start();
    return;
  }
  if (/^(Arrow|Space|Tab)/.test(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (k === "KeyV") setView(mode === "3d" ? "2d" : "3d");
  if (k === "KeyM") overview = !overview;
  if (k === "KeyR") start();
  if (k === "Escape") showMenu("Paused", "The clock restarts when you go back in.", "Start again");
  if (k === "Space") throwAt = sim.p.dir;
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener("pointerdown", (e) => {
  if (menu || overview || !(e.target instanceof HTMLCanvasElement)) return;
  const p = view().pick(e.clientX, e.clientY); throwAt = Math.atan2(p.y - sim.p.y, p.x - sim.p.x);
});

// ---- Smoothing between rule steps ------------------------------------------
const poses = () => [sim.p, ...sim.guards, ...sim.drones.map((d) => ({ ...d, dir: 0 }))].map((o) => ({ x: o.x, y: o.y, dir: o.dir }));
let a0: Pose[] = [], a1: Pose[] = [], acc = 0;
function snap() { a0 = a1 = poses(); }
snap();
const mix = (i: number, k: number): Pose => ({ x: a0[i].x + (a1[i].x - a0[i].x) * k, y: a0[i].y + (a1[i].y - a0[i].y) * k, dir: a0[i].dir + angDiff(a1[i].dir, a0[i].dir) * k });
function ghostAt(t: number): Pose | null {
  const r = rivals[target];
  if (!r || menu || t > r.time) return null;
  const f = t / 0.2, i = Math.min(Math.floor(f), r.path.length / 2 - 2), k = Math.min(1, f - i), p = r.path;
  const dx = p[i * 2 + 2] - p[i * 2], dy = p[i * 2 + 3] - p[i * 2 + 1];
  return { x: p[i * 2] + dx * k, y: p[i * 2 + 1] + dy * k, dir: Math.atan2(dy, dx) };
}

// ---- Heads-up display --------------------------------------------------------
const mini = $<HTMLCanvasElement>("mini"), mg = mini.getContext("2d")!, base = document.createElement("canvas");
base.width = mini.width; base.height = mini.height;
{
  const g = base.getContext("2d")!; paintFloor(g, 4); g.fillStyle = C.wallTop;
  for (const r of wallRuns()) g.fillRect(r.x * 4, r.y * 4, r.w * 4, r.h * 4);
}
function exitState(e: Exit): [string, boolean] {
  if (e === "gate") return ["Follow a robot", true];
  if (e === "boat") { const m = sim.t % BOAT.period; return sim.boatIn() ? [`Leaves in ${Math.ceil(BOAT.to - m)}`, true] : [`Docks in ${Math.ceil((BOAT.from - m + BOAT.period) % BOAT.period)}`, false]; }
  if (e === "drain") { const m = sim.t % TIDE.period; return sim.tideOpen() ? [`Shuts in ${Math.ceil(TIDE.open - m)}`, true] : [`Opens in ${Math.ceil(TIDE.period - m)}`, false]; }
  if (sim.cargoIn()) return [`Leaves in ${Math.ceil(sim.cargoAt + CARGO.stay - sim.t)}`, true];
  return sim.cargoAt > sim.t ? [`Lands in ${Math.ceil(sim.cargoAt - sim.t)}`, false] : ["Call it first", false];
}
const exitRows = EXITS.map((e) => { const li = document.createElement("li"), n = document.createElement("span"), s = document.createElement("span"); n.textContent = EXIT_NAME[e]; li.append(n, s); $("exits").append(li); return { e, li, s }; });
$("cans").append("Cans", ...[0, 1, 2].map(() => document.createElement("i")));
const PROMPT: Record<string, [string, number]> = { console: ["Hold E to cut the cameras", 2], beacon: ["Hold E to call the cargo drone", 1.2], donkey: ["Hold E to ask the donkey for noise", 0.4] };
const say = (el: Element, t: string) => { if (el.textContent !== t) el.textContent = t; };
function hud(now: number) {
  say($("time"), fmt(sim.t)); say($("sector"), SECTORS[zone[at(Math.floor(sim.p.x), Math.floor(sim.p.y))]]);
  const r = rivals[target]; say($("rival"), r ? `${EXIT_NAME[target]}: beat ${fmt(r.time)}` : "");
  for (const { e, li, s } of exitRows) { const [t, on] = exitState(e); say(s, t); li.className = on ? "on" : ""; }
  [...$("cans").querySelectorAll("i")].forEach((c, i) => (c.className = i < sim.ammo ? "" : "used"));
  const al = $("alert"), loud = sim.alarm > 0;
  al.hidden = !loud && sim.sus <= 0; al.className = loud ? "alert loud" : "alert";
  say(al.querySelector("p")!, loud ? (sim.lock > 0 ? "Alarm! Doors locked" : "Alarm! Hide") : sim.seenBy ? `Seen by ${sim.seenBy}` : "Losing interest");
  al.querySelector<HTMLElement>(".bar i")!.style.width = `${(loud ? sim.alarm / 13 : sim.sus) * 100}%`;
  const pr = $("prompt"); pr.hidden = !sim.prompt;
  if (sim.prompt) { const [t, need] = PROMPT[sim.prompt]; say(pr.querySelector("span")!, t); pr.querySelector("i")!.style.width = `${(sim.hold / need) * 100}%`; }
  // Map
  mg.drawImage(base, 0, 0);
  const dot = (x: number, y: number, rad: number, c: string) => { mg.beginPath(); mg.arc(x * 4, y * 4, rad, 0, 7); mg.fillStyle = c; mg.fill(); mg.lineWidth = 3; mg.strokeStyle = C.ink; mg.stroke(); };
  for (const [e, a] of Object.entries(EXIT_AREA)) dot(a.x + a.w / 2, a.y + a.h / 2, e === target ? 11 + Math.sin(now * 5) * 2 : 7, C.good);
  dot(CONSOLE.x, CONSOLE.y, 5, C.warn); dot(BEACON.x, BEACON.y, 5, C.warn); dot(DONKEY.x, DONKEY.y, 5, "#b9b4c4");
  if (loud) for (const g of sim.guards) if (g.mode === "chase") dot(g.x, g.y, 5, C.danger);
  const gh = ghostAt(sim.t); if (gh) dot(gh.x, gh.y, 6, C.ghost);
  dot(sim.p.x, sim.p.y, 8, C.prisoner);
}

function finish() {
  const t = sim.t;
  if (sim.status === "caught") return showMenu("Caught!", `The robots got you in the ${SECTORS[zone[at(Math.floor(sim.p.x), Math.floor(sim.p.y))]].toLowerCase()} after ${fmt(t)} seconds.`, "Try again");
  const e = sim.exit!, r = rivals[e], first = !best[e] || t < best[e]!;
  if (first) { best[e] = +t.toFixed(2); store.set("best2", best); }
  const gap = r ? t - r.time : 0;
  showMenu("You're out!", `${EXIT_NAME[e]} in ${fmt(t)} seconds.` + (r ? (gap < 0 ? ` That beats the time by ${fmt(-gap)}.` : ` ${fmt(gap)} behind the time to beat.`) : "") + (first ? " Your best yet." : ""), "Go again");
}

let lastT = performance.now(), beep = 0;
function frame(ms: number) {
  const dt = Math.min(0.1, (ms - lastT) / 1000), now = ms / 1000; lastT = ms;
  const live = !menu && sim.status === "playing";
  acc += dt;
  while (acc >= DT) {
    acc -= DT;
    if (menu) { if (sim.status !== "playing") sim = new Sim(); sim.hidden = true; }
    if (live || menu) {
      const on = (...c: string[]) => c.some((k) => keys.has(k));
      a0 = a1;
      sim.step(menu ? { mx: 0, my: 0 } : {
        mx: +on("KeyD", "ArrowRight") - +on("KeyA", "ArrowLeft"), my: +on("KeyS", "ArrowDown") - +on("KeyW", "ArrowUp"),
        run: on("ShiftLeft", "ShiftRight"), sneak: on("KeyC", "KeyQ"), use: on("KeyE"), throwAt,
      });
      throwAt = null; a1 = poses();
      if (!menu) for (const e of sim.events) {
        if (e.type === "noise") noises.push({ x: e.x, y: e.y, r: e.r!, age: 0 });
        else if (e.type !== "door" || Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 14) play(e.type);
        if (e.type === "noise" && e.r === 10) play("clank");
      }
    } else a0 = a1;
  }
  if (!menu && sim.status !== "playing") { ended += dt; if (ended > 1.1) finish(); }
  if (live && sim.alarm > 0 && (beep += dt) > 0.55) { beep = 0; play("siren"); }
  noises = noises.filter((n) => (n.age += dt) < 0.5);
  const k = Math.min(1, acc / DT), ng = PATROLS.length;
  view().draw({
    sim, now, player: mix(0, k), guards: sim.guards.map((_, i) => mix(i + 1, k)), drones: sim.drones.map((_, i) => mix(i + 1 + ng, k)),
    ghost: ghostAt(Math.max(0, sim.t - DT + acc)), overview, menu, noises,
  }, dt);
  if (!menu) hud(now);
  requestAnimationFrame(frame);
}
routes(); view();
requestAnimationFrame(frame);
// For tests: read the game's state and drive it without a keyboard.
if (import.meta.env.DEV) Object.assign(window, { __game: { get sim() { return sim; }, start, setView, rivals } });

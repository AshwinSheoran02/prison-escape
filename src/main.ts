import "./style.css";
import { BEACON, CONSOLE, DONKEY, EXIT_AREA, EXIT_NAME, EXITS, H, LABELS, LEVEL, LEVEL_NAME, PATROLS, SECTORS, W, at, props, zone, type Exit } from "./map.ts";
import { BOAT, CARGO, DT, MAX_CANS, Sim, TIDE, angDiff } from "./sim.ts";
import { C, paintFloor, wallRuns, type Pose, type View } from "./art.ts";
import { make2d } from "./view2d.ts";
import { ECHO } from "./look.ts";
import { make3d } from "./view3d.ts";
import { play, setSound } from "./sound.ts";
import rivalData from "./rivals.json";

const rivals = (ECHO ? {} : rivalData) as Partial<Record<Exit, { time: number; path: number[] }>>;
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const store = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem("prison-escape." + k) ?? "") as T; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem("prison-escape." + k, JSON.stringify(v)); } catch { /* private window */ } },
};
const BEST = ECHO ? "best-echo" : "best4";
const best = store.get<Partial<Record<Exit, number>>>(BEST, {});
// The flat view is only for filming the training runs: add ?view=2d to the address
let mode: "3d" | "2d" = new URLSearchParams(location.search).get("view") === "2d" ? "2d" : "3d";
document.body.dataset.look = new URLSearchParams(location.search).get("look") ?? "";
let target = store.get<Exit>("target", "gate"), sound = store.get("sound", true);
if (!EXITS.includes(target)) target = "gate";

// Without WebGL the flat view still works.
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

let jump1 = false, tap = false;
let sim = new Sim(ECHO), menu = true, overview = false, ended = 0;
const keys = new Set<string>(), mouse = { x: 0, y: 0 };
let throwAt: number | null = null, crouch = false;
let noises: { x: number; y: number; r: number; age: number; show?: number }[] = [];

function start() {
  sim = new Sim(ECHO); menu = false; overview = false; ended = 0; noises = []; throwAt = null; crouch = false; acc = 0; snap();
  $("menu").hidden = true; $("hud").hidden = false; (document.activeElement as HTMLElement | null)?.blur();
  play("door");
}
const fmt = (s: number) => s.toFixed(2);
function showMenu(head = "Prison escape", blurb = ECHO ? INTRO : "Your cell door is open. Four doors, four ways out, and security gets tighter the further you go.", go = "Break out") {
  menu = true; $("menu").hidden = false; $("hud").hidden = true;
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
  $("snd").textContent = sound ? "Sound on" : "Sound off"; setSound(sound);
}
$("go").onclick = start;
$("snd").onclick = () => { sound = !sound; store.set("sound", sound); routes(); };

addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.code;
  if (menu) {
    if ((k === "Enter" || k === "Space") && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); start(); }
    if (k === "KeyR") start();
    return;
  }
  if (/^(Arrow|Space|Tab)/.test(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  if (k === "KeyC") crouch = !crouch;
  if (k.startsWith("Shift")) crouch = false; // running means standing up
  if (k === "KeyM") overview = !overview;
  if (k === "KeyR") start();
  if (k === "Escape") showMenu("Paused", "The clock restarts when you go back in.", "Start again");
  if (k === (ECHO ? "KeyF" : "Space")) throwAt = sim.p.dir;
  if (ECHO && k === "Space") jump1 = true;
  if (ECHO && k === "KeyQ") tap = true;
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => keys.clear());
addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
addEventListener("pointerdown", (e) => {
  if (menu || overview || !(e.target instanceof HTMLCanvasElement)) return;
  const p = view().pick(e.clientX, e.clientY); throwAt = Math.atan2(p.y - sim.p.y, p.x - sim.p.x);
});

// ---- Smoothing between rule steps ------------------------------------------
const poses = () => [sim.p, ...sim.guards, ...sim.drones.map((d) => ({ ...d, dir: 0 }))].map((o) => ({ x: o.x, y: o.y, dir: o.dir, z: "z" in o ? o.z : 0 }));
let a0: Pose[] = [], a1: Pose[] = [], acc = 0;
function snap() { a0 = a1 = poses(); }
snap();
const mix = (i: number, k: number): Pose => ({ x: a0[i].x + (a1[i].x - a0[i].x) * k, y: a0[i].y + (a1[i].y - a0[i].y) * k, dir: a0[i].dir + angDiff(a1[i].dir, a0[i].dir) * k, z: a0[i].z! + (a1[i].z! - a0[i].z!) * k });
function ghostAt(t: number): Pose | null {
  const r = rivals[target];
  if (!r || menu || t > r.time) return null;
  const f = t / 0.2, i = Math.min(Math.floor(f), r.path.length / 2 - 2), k = Math.min(1, f - i), p = r.path;
  const dx = p[i * 2 + 2] - p[i * 2], dy = p[i * 2 + 3] - p[i * 2 + 1];
  return { x: p[i * 2] + dx * k, y: p[i * 2 + 1] + dy * k, dir: Math.atan2(dy, dx) };
}

// ---- Heads-up display --------------------------------------------------------
const Q = 11; // map pixels per metre
const mini = $<HTMLCanvasElement>("mini"), mg = mini.getContext("2d")!, base = document.createElement("canvas");
base.width = mini.width; base.height = mini.height;
function paintMap() {
  const g = base.getContext("2d")!; g.clearRect(0, 0, base.width, base.height); paintFloor(g, Q);
  g.fillStyle = "rgba(20,26,60,.55)"; for (const p of props) g.fillRect(p.x * Q, p.y * Q, p.w * Q, p.h * Q);
  g.fillStyle = "#e3eaff"; for (const r of wallRuns()) g.fillRect(r.x * Q, r.y * Q, r.w * Q, r.h * Q);
}
/** Area names are drawn last, so nothing on the map covers them. */
function mapNames() {
  const here = zone[at(Math.floor(sim.p.x), Math.floor(sim.p.y))];
  mg.font = '400 34px "Lilita One", Impact, sans-serif'; mg.textAlign = "center"; mg.textBaseline = "middle"; mg.lineJoin = "round";
  for (const [n, x, y] of LABELS) {
    const px = x * Q, py = y * Q;
    mg.lineWidth = 8; mg.strokeStyle = "rgba(6,10,20,.92)"; mg.strokeText(n, px, py);
    mg.fillStyle = zone[at(x, y)] === here ? C.warn : "#ffffff"; mg.fillText(n, px, py);
  }
}
paintMap(); document.fonts?.addEventListener("loadingdone", paintMap);
function exitState(e: Exit): [string, boolean] {
  if (e === "gate") return ["Follow a robot", true];
  if (e === "boat") { const m = sim.t % BOAT.period; return sim.boatIn() ? [`Leaves in ${Math.ceil(BOAT.to - m)}`, true] : [`Docks in ${Math.ceil((BOAT.from - m + BOAT.period) % BOAT.period)}`, false]; }
  if (e === "drain") { const m = sim.t % TIDE.period; return sim.tideOpen() ? [`Shuts in ${Math.ceil(TIDE.open - m)}`, true] : [`Opens in ${Math.ceil(TIDE.period - m)}`, false]; }
  if (sim.cargoIn()) return [`Leaves in ${Math.ceil(sim.cargoAt + CARGO.stay - sim.t)}`, true];
  return sim.cargoAt > sim.t ? [`Lands in ${Math.ceil(sim.cargoAt - sim.t)}`, false] : ["Call it first", false];
}
const exitRows = EXITS.map((e) => { const li = document.createElement("li"), n = document.createElement("span"), s = document.createElement("span"); n.textContent = `${EXITS.indexOf(e) + 1}. ${EXIT_NAME[e]}`; li.append(n, s); $("exits").append(li); return { e, li, s }; });
$("cans").append("Cans", ...Array.from({ length: MAX_CANS }, () => document.createElement("i")));
const PROMPT: Record<string, [string, number]> = { console: ["Hold E to cut the cameras", 2], beacon: ["Hold E to call the cargo drone", 1.2], donkey: ["Hold E to ask the donkey for noise", 0.4] };
const say = (el: Element, t: string) => { if (el.textContent !== t) el.textContent = t; };
// The first minute teaches the loop: listen, tap, climb, leap, drop
const LESSON: [string, () => boolean][] = [
  ["Press Q to tap your cane. The sound draws the room", () => sim.events.some((e) => e.type === "tap")],
  ["Face a wall and press Space to climb on top", () => sim.p.z > 1.1 && sim.p.vz === 0],
  ["Robots never look up. Run along the wall and leap a gap: Shift and Space", () => sim.p.z > 1.1 && sim.p.vz !== 0 && sim.p.run],
  ["Hear the footsteps to the west? Get above that robot and drop on it", () => sim.events.some((e) => e.type === "stomp")],
  ["Now pick a way out", () => sim.t - learned > 5],
];
let lesson = ECHO && !store.get("taught", false) ? 0 : LESSON.length, learned = 0;
function teach() {
  if (lesson < LESSON.length && LESSON[lesson][1]()) { lesson++; learned = sim.t; if (lesson >= LESSON.length) store.set("taught", true); }
}
function hud(now: number) {
  $("lesson").hidden = lesson >= LESSON.length; if (lesson < LESSON.length) say($("lesson"), LESSON[lesson][0]);
  say($("time"), fmt(sim.t)); const area = sim.p.area; say($("sector"), SECTORS[area]);
  $("level").dataset.level = String(LEVEL[area]); say($("level"), LEVEL[area] === 1 ? "Safe: nobody minds you here" : `Security: ${LEVEL_NAME[LEVEL[area]].toLowerCase()}`);
  const r = rivals[target]; say($("rival"), r ? `${EXIT_NAME[target]}: beat ${fmt(r.time)}` : "");
  for (const { e, li, s } of exitRows) { const [t, on] = exitState(e); say(s, t); li.className = on ? "on" : ""; }
  [...$("cans").querySelectorAll("i")].forEach((c, i) => (c.className = i < sim.ammo ? "" : "used"));
  const al = $("alert"), loud = sim.alarm > 0;
  al.hidden = !loud && sim.sus <= 0 && sim.sentBack <= 0; al.className = loud || sim.sentBack > 0 ? "alert loud" : "alert";
  say(al.querySelector("p")!, sim.sentBack > 0 ? "Back to your cell! The clock is still running" : loud && LEVEL[area] === 1 ? "Blend in, they are giving up" : loud ? (sim.lock > 0 ? "Alarm! Doors locked" : "Alarm! Hide") : sim.seenBy ? `Seen by ${sim.seenBy}` : "Losing interest");
  al.querySelector<HTMLElement>(".bar i")!.style.width = `${(loud ? sim.alarm / 10 : sim.sus) * 100}%`;
  const pr = $("prompt"); pr.hidden = !sim.prompt;
  if (sim.prompt) { const [t, need] = PROMPT[sim.prompt]; say(pr.querySelector("span")!, t); pr.querySelector("i")!.style.width = `${(sim.hold / need) * 100}%`; }
  // Map
  mg.clearRect(0, 0, mini.width, mini.height); mg.drawImage(base, 0, 0);
  const dot = (x: number, y: number, rad: number, c: string) => { mg.beginPath(); mg.arc(x * Q, y * Q, rad, 0, 7); mg.fillStyle = c; mg.fill(); mg.lineWidth = 3; mg.strokeStyle = C.ink; mg.stroke(); };
  dot(CONSOLE.x, CONSOLE.y, 7, C.warn); dot(BEACON.x, BEACON.y, 7, C.warn); dot(DONKEY.x, DONKEY.y, 7, "#b9b4c4");
  if (loud) for (const g of sim.guards) if (g.mode === "chase") dot(g.x, g.y, 8, C.danger);
  const gh = ghostAt(sim.t); if (gh) dot(gh.x, gh.y, 8, C.ghost);
  mapNames();
  EXITS.forEach((e, i) => {
    const a = EXIT_AREA[e], x = Math.max(3.5, Math.min(W - 3.5, a.x + a.w / 2)), y = Math.min(H - 3.5, a.y + a.h / 2);
    dot(x, y, e === target ? 18 + Math.sin(now * 5) * 2 : 15, C.good); mg.fillStyle = C.ink; mg.font = '400 25px "Lilita One", Impact, sans-serif'; mg.fillText(String(i + 1), x * Q, y * Q + 1);
  });
  dot(sim.p.x, sim.p.y, 11, C.prisoner);
  // Pace: how fast, and how far it can be heard
  const pace = sim.p.sneak ? 1 : sim.p.speed < 0.2 ? 0 : sim.p.run ? 3 : 2;
  $("pace").dataset.pace = String(pace); say($("paceName"), ["Standing", "Crouching", "Walking", "Running"][pace]); say($("paceNoise"), ["Silent", "Silent", "A little noise", "Loud"][pace]);
}

function finish() {
  const t = sim.t;
  if (sim.status === "caught") return showMenu("Caught!", `The robots got you at the ${SECTORS[sim.p.area].toLowerCase()} after ${fmt(t)} seconds.`, "Try again");
  const e = sim.exit!, r = rivals[e], first = !best[e] || t < best[e]!;
  if (first) { best[e] = +t.toFixed(2); store.set(BEST, best); }
  const gap = r ? t - r.time : 0;
  showMenu("You're out!", `${EXIT_NAME[e]} in ${fmt(t)} seconds.` + (r ? (gap < 0 ? ` That beats the time by ${fmt(-gap)}.` : ` ${fmt(gap)} behind the time to beat.`) : "") + (first ? " Your best yet." : ""), "Go again");
}

let lastT = performance.now(), beep = 0, frames = 0, jump = 0;
function frame(ms: number) {
  const dt = Math.min(0.1, (ms - lastT) / 1000), now = ms / 1000; lastT = ms;
  const live = !menu && sim.status === "playing";
  acc += dt;
  while (acc >= DT) {
    acc -= DT;
    if (menu) { if (sim.status !== "playing") sim = new Sim(ECHO); sim.hidden = true; }
    if (live || menu) {
      const on = (...c: string[]) => c.some((k) => keys.has(k));
      a0 = a1;
      sim.step(menu ? { mx: 0, my: 0 } : {
        mx: +on("KeyD", "ArrowRight") - +on("KeyA", "ArrowLeft"), my: +on("KeyS", "ArrowDown") - +on("KeyW", "ArrowUp"),
        run: on("ShiftLeft", "ShiftRight"), sneak: crouch, use: on("KeyE"), throwAt, jump: jump1, tap,
      });
      if (!menu) teach();
      throwAt = null; jump1 = tap = false; a1 = poses();
      if (!menu) for (const e of sim.events) {
        if (e.type === "noise") noises.push({ x: e.x, y: e.y, r: e.r!, age: 0, show: e.show });
        else if (e.type === "step") play(e.run ? "run" : "step");
        else if (e.type !== "door" || Math.hypot(e.x - sim.p.x, e.y - sim.p.y) < 14) play(e.type);
        if (e.type === "noise" && e.r === 10) play("clank");
      }
    } else a0 = a1;
  }
  if (!menu && sim.status !== "playing") { ended += dt; if (ended > 1.1) finish(); }
  if (live && sim.alarm > 0 && (beep += dt) > 0.55) { beep = 0; play("siren"); }
  noises = noises.filter((n) => (n.age += dt) < 0.95);
  const k = Math.min(1, acc / DT), ng = PATROLS.length;
  view().draw({
    sim, now, player: mix(0, k), guards: sim.guards.map((_, i) => mix(i + 1, k)), drones: sim.drones.map((_, i) => mix(i + 1 + ng, k)),
    ghost: ghostAt(Math.max(0, sim.t - DT + acc)), overview, menu, noises,
  }, jump || dt);
  jump = 0;
  if (!menu) hud(now);
  frames++;
  requestAnimationFrame(frame);
}
const INTRO = "You are blind. You see what makes a sound: footsteps, voices, machines, your cane. So do the robots.";
if (ECHO) {
  document.body.dataset.look = "ink"; $("blurb").textContent = INTRO;
  document.querySelector(".tips")!.innerHTML = "<kbd>Space</kbd> jump <kbd>Q</kbd> tap cane <kbd>Shift</kbd> run <kbd>C</kbd> crouch <kbd>F</kbd> throw <kbd>E</kbd> use";
  document.querySelector(".keys")!.innerHTML = [["W A S D", "Walk. Each step shows a little of the room"], ["Shift", "Run. You see further and robots hear you"], ["Space", "Jump. Climb walls and run along the top. Walking never falls off, running does. Land on a robot to knock it out"], ["Q", "Tap your cane to see far. Loud"], ["C", "Crouch on or off. Silent, so you see almost nothing"], ["F", "Throw a can, or click. It shows where it lands"], ["E", "Hold to use a console or wake the donkey"], ["M R Esc", "Full map, restart, menu"]].map(([k, t]) => `<dt>${k.split(" ").map((q) => `<kbd>${q}</kbd>`).join(" ")}</dt><dd>${t}</dd>`).join("");
}
routes(); view();
requestAnimationFrame(frame);
// For tests: read the game's state and drive it without a keyboard.
if (import.meta.env.DEV) Object.assign(window, { __game: { get sim() { return sim; }, start, rivals, get frames() { return frames; }, settle() { jump = 4; } } });

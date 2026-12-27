import "./style.css";
import { CALLS } from "./map.ts";
import { ground1, DT, Sim, angDiff } from "./sim.ts";
import { hush, sound, startRain } from "./sound.ts";
import { makeView, type Pos } from "./view.ts";

const $ = (id: string) => document.getElementById(id)!;
const save = { get: (k: string) => { try { return localStorage.getItem("devil." + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem("devil." + k, v); } catch { /* private window */ } } };
const view = makeView(); view.el.className = "view"; document.body.prepend(view.el);
const resize = () => view.resize(innerWidth, innerHeight); addEventListener("resize", resize); resize();

let sim = new Sim(), menu = true, paused = false, done = 0, sneak = false, lesson = save.get("taught") ? 99 : 0, since = 0;
const keys = new Set<string>(), once = { jump: 0, tap: 0, strike: 0, line: 0 };
view.reset(sim);

// ---- Title ----
function title(line: string, button: string) { menu = true; $("title").hidden = false; $("hud").hidden = true; $("line").textContent = line; $("go").textContent = button; for (const w of words.splice(0)) w.el.remove(); hush(true); }
function begin() {
  if (paused) paused = false; else { sim = new Sim(); view.reset(sim); done = 0; since = 0; sneak = false; if (lesson < LESSON.length) lesson = 0; }
  menu = false; $("title").hidden = true; $("hud").hidden = false; ($("go") as HTMLButtonElement).blur(); snap(); startRain(); hush(false);
}
$("go").onclick = begin;
$("how").onclick = () => { const k = $("keys"); k.hidden = !k.hidden; $("title").classList.toggle("keys", !k.hidden); $("how").textContent = k.hidden ? "How to play" : "Back"; $("how").setAttribute("aria-expanded", String(!k.hidden)); };

// ---- Keys ----
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu) { if (e.code === "Enter" && !(document.activeElement instanceof HTMLButtonElement)) begin(); return; }
  if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "Space") once.jump = 0.12; // pressed a moment too early still counts
  if (e.code === "KeyQ") once.tap = 0.1; if (e.code === "KeyF" || e.code === "KeyJ") once.strike = 0.15; if (e.code === "KeyE") once.line = 0.1;
  if (e.code === "KeyC") sneak = !sneak; if (e.code.startsWith("Shift")) sneak = false;
  if (e.code === "Escape") { paused = true; keys.clear(); title("The rain keeps falling. They are still calling.", "Go back out"); }
});
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
view.el.addEventListener("pointerdown", () => { if (!menu) once.strike = 0.15; });

// ---- Comic lettering ----
type Word = { el: HTMLElement; x: number; y: number; z: number; age: number; life: number; size: number; tilt: number };
const words: Word[] = [];
function word(text: string, x: number, y: number, z: number, size = 1, red = false, life = 0.7) { if (words.length > 14) words.shift()!.el.remove(); const el = document.createElement("b"); el.textContent = text; if (red) el.className = "red"; $("words").append(el); words.push({ el, x, y, z, age: 0, life, size, tilt: (Math.random() - 0.5) * 22 }); }
const calls = CALLS.map((c) => { const el = document.createElement("b"), s = document.createElement("small"); el.className = "call"; el.append("Help!", s); el.hidden = true; $("words").append(el); return { el, s, c }; });
let target = -1;
const pick = (...a: string[]) => a[Math.floor(Math.random() * a.length)];
function letters(dt: number, now: number) {
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i]; w.age += dt; if (w.age > w.life) { w.el.remove(); words.splice(i, 1); continue; }
    const q = view.project(w.x, w.y, w.z), k = w.age / w.life, pop = Math.min(1, w.age / 0.09) * (1 + 0.25 * Math.max(0, 1 - w.age / 0.2)); w.el.style.transform = `translate(${q.x}px,${q.y - k * 26}px) translate(-50%,-50%) rotate(${w.tilt}deg) scale(${pop * w.size})`; w.el.style.opacity = q.back ? "0" : String(Math.min(1, (1 - k) * 3));
  }
  // Only the closest voice is lettered, so there is always one place to go
  let next = -1; CALLS.forEach((c, i) => { if (!sim.saved[i] && (next < 0 || Math.hypot(c.x - sim.p.x, c.y - sim.p.y) + (i === target ? -8 : 0) < Math.hypot(CALLS[next].x - sim.p.x, CALLS[next].y - sim.p.y) + (next === target ? -8 : 0))) next = i; }); target = next;
  calls.forEach(({ el, s, c }, i) => {
    el.hidden = menu || i !== next; if (el.hidden) return;
    const z = ground1(c.x, c.y), q = view.project(c.x, c.y, z + 2.4), d = Math.hypot(c.x - sim.p.x, c.y - sim.p.y), pad = 70, cx = innerWidth / 2, cy = innerHeight / 2; let { x, y } = q;
    if (q.back || x < pad || y < pad + 20 || x > innerWidth - pad || y > innerHeight - 170) { const a = Math.atan2(c.y - sim.p.y, c.x - sim.p.x), dx = Math.cos(a), dy = Math.sin(a), k = Math.min((cx - pad) / Math.max(0.01, Math.abs(dx)), (cy - 170) / Math.max(0.01, Math.abs(dy))); x = cx + dx * k; y = cy + dy * k; }
    const beat = Math.max(0, 1 - ((now + i * 0.7) % 2.2) / 0.5); el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 + beat * 0.3})`; el.style.opacity = String(0.55 + beat * 0.45); const t = `${Math.round(d)} m`; if (s.textContent !== t) s.textContent = t;
  });
}

// ---- The first minute teaches one move at a time ----
const did = (t: string) => sim.events.some((e) => e.type === t);
const LESSON: [string, () => boolean][] = [
  ["You only see what you hear. Press Q to tap your club", () => did("tap")],
  ["Hold Shift and run off the roof to the east. Press Space at the edge", () => sim.p.x > 30],
  ["Hold Space against a wall to run up it", () => sim.p.x > 30 && sim.p.z > 4.5 && sim.p.vz === 0],
  ["Face a red mark and press E to throw your line", () => did("line")],
  ["Follow the voice. Drop on a man from above, or strike with F", () => did("ko")],
  ["When no one is chasing you, go to the person who called", () => sim.saved.some(Boolean)],
];
let learned = new Set<number>();
function teach() {
  LESSON.forEach(([, ok], i) => { if (i >= lesson && ok()) learned.add(i); });
  while (lesson < LESSON.length && learned.has(lesson) && since > 1.2) { lesson++; since = 0; if (lesson === LESSON.length) { save.set("taught", "1"); lesson = 99; } }
}

// ---- Loop ----
const spots = (): Pos[] => [sim.p, ...sim.men].map((o) => ({ x: o.x, y: o.y, z: o.z, dir: o.dir }));
let a0 = spots(), a1 = a0, acc = 0, last = performance.now(), frames = 0, slow = 0, hud = "";
function snap() { a0 = a1 = spots(); acc = 0; }
const mix = (i: number, k: number): Pos => { const a = a0[i], b = a1[i]; if (Math.hypot(a.x - b.x, a.y - b.y) > 3) return b; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, dir: a.dir + angDiff(b.dir, a.dir) * k }; };
function heard() {
  view.events(sim); const p = sim.p;
  for (const e of sim.events) {
    const d = Math.hypot(e.x - p.x, e.y - p.y); if (e.type !== "noise" && e.type !== "bell" && d > 26) continue; sound(e.type, d, e.r ?? 0);
    if (e.type === "ko") { word(pick("KRAK!", "WHAM!", "THWACK!"), e.x, e.y, e.z + 2.1, 1.5, true, 0.9); slow = 0.16; }
    if (e.type === "hit") { word(pick("BIFF", "KRUNCH", "SMAK"), e.x, e.y, e.z + 2, 1.1, true); slow = 0.06; }
    if (e.type === "tap") word("TOK", e.x + 0.6, e.y, e.z + 0.4, 0.8); if (e.type === "land" && e.r! > 2.2) word(e.r! > 5 ? "THOOM" : "THUD", e.x, e.y + 0.8, e.z, Math.min(1.5, 0.7 + e.r! * 0.09));
    if (e.type === "bell") word("DONNNG", e.x, e.y, e.z + 2, 2.2, false, 2.2); if (e.type === "alert") word("!", e.x, e.y, e.z + 2.5, 1.7, true, 0.9); if (e.type === "shot") word("BLAM!", e.x, e.y, e.z + 0.8, 1.6, true, 0.6); if (e.type === "hurt") word("OOF", e.x, e.y, e.z + 2.2, 1.2, true); if (e.type === "saved") word("Thank you!", e.x, e.y, e.z + 2.4, 1.1, false, 2.4);
  }
}
function frame(ms: number) {
  const dt = Math.min(0.1, (ms - last) / 1000), now = ms / 1000; last = ms; slow = Math.max(0, slow - dt);
  if (!menu) {
    acc += dt * (slow > 0 ? 0.22 : 1);
    while (acc >= DT) {
      acc -= DT; since += DT; const on = (...c: string[]) => +c.some((k) => keys.has(k)); a0 = a1;
      sim.step({ mx: on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft"), my: on("KeyS", "ArrowDown") - on("KeyW", "ArrowUp"), run: !!on("ShiftLeft", "ShiftRight"), sneak, jump: once.jump > 0, hold: !!on("Space"), tap: once.tap > 0, strike: once.strike > 0, line: once.line > 0 });
      if (did("jump")) once.jump = 0; if (did("swing")) once.strike = 0; if (did("line")) once.line = 0; if (did("tap")) once.tap = 0;
      for (const k of ["jump", "tap", "strike", "line"] as const) once[k] = Math.max(0, once[k] - DT);
      a1 = spots(); heard(); teach(); if (sim.over) break;
    }
    if (sim.over && (done += dt) > 2.6) { const t = sim.t, best = +(save.get("best") ?? Infinity), first = t < best; if (first) save.set("best", String(t)); title(`All three are safe, in ${t.toFixed(1)} seconds. ${first ? "Your best night yet." : `Your best is ${best.toFixed(1)}.`}`, "Go again"); }
  }
  const k = Math.min(1, acc / DT);
  view.draw({ sim, now, dt, menu, player: mix(0, k), men: sim.men.map((_, i) => mix(i + 1, k)) });
  letters(dt, now);
  if (!menu) { const t = sim.t.toFixed(1); $("time").textContent = t; const h = String(sim.p.hp); if (h !== hud) { hud = h; $("hearts").innerHTML = [1, 2, 3].map((n) => `<i class="${n > sim.p.hp ? "lost" : ""}"></i>`).join(""); } const l = $("lesson"); l.hidden = lesson >= LESSON.length; if (!l.hidden && l.textContent !== LESSON[lesson][0]) l.textContent = LESSON[lesson][0]; }
  frames++; requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { __game: { get sim() { return sim; }, begin, get frames() { return frames; } } });

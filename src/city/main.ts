import "./style.css";
import { JOBS } from "./map.ts";
import { ground1, DT, Sim, angDiff } from "./sim.ts";
import { makeMap } from "./minimap.ts";
import { hush, sound, startRain, volume } from "./sound.ts";
import { makeView, type Pos } from "./view.ts";

const $ = (id: string) => document.getElementById(id)!;
const save = { get: (k: string) => { try { return localStorage.getItem("devil." + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem("devil." + k, v); } catch { /* private window */ } } };
const view = makeView(); view.el.className = "view"; document.body.prepend(view.el);
const resize = () => view.resize(innerWidth, innerHeight); addEventListener("resize", resize); resize();

const drawMap = makeMap($("map") as HTMLCanvasElement);

let sim = new Sim(), menu = true, paused = false, done = 0, sneak = false, lesson = 0, since = 0, mapOpen = false;
const keys = new Set<string>(), once = { jump: 0, tap: 0, strike: 0, counter: 0 };
view.reset();

// ---- Menu ----
type Item = [string, () => void];
let page = "", loud = save.get("sound") !== "off";
const soundName = () => `Sound: ${loud ? "on" : "off"}`;
const flipSound = () => { loud = !loud; save.set("sound", loud ? "on" : "off"); volume(loud); const b = document.activeElement; if (b) b.textContent = soundName(); };
function items(): Item[] {
  const more: Item[] = [["Controls", () => open("controls")], ["How he hears", () => open("hears")], [soundName(), flipSound]];
  if (paused) return [["Carry on", resume], ["Start again", () => begin(sim.training)], ...more, ["Leave to main menu", () => { paused = false; title("Five calls tonight. You can't see any of it. You can hear all of it."); }]];
  return [["Start the night", () => begin(false)], ["Training", () => begin(true)], ...more];
}
function open(name: string) { page = name; $("home").hidden = !!name; for (const id of ["controls", "hears"]) $(id).hidden = id !== name; $("back").hidden = !name; $("title").classList.toggle("reading", !!name); if (name) $("back").focus(); else show(); }
function show() { $("list").replaceChildren(...items().map(([name, act]) => { const b = document.createElement("button"); b.textContent = name; b.onclick = act; b.onpointerenter = () => b.focus(); return b; })); ($("list").firstElementChild as HTMLElement).focus(); }
function title(line: string) { menu = true; $("title").hidden = false; $("title").classList.toggle("paused", paused); $("hud").hidden = true; $("line").textContent = line; for (const w of words.splice(0)) w.el.remove(); hush(true); open(""); }
function resume() { paused = false; menu = false; $("title").hidden = true; $("hud").hidden = false; (document.activeElement as HTMLElement | null)?.blur(); snap(); startRain(); hush(false); grab(); }
function begin(training: boolean) {
  sim = new Sim(training); if (training) { Object.assign(sim.p, { x: 29, y: 61, z: 0, peak: 0, dir: -Math.PI / 2 }); } view.reset(); done = since = lesson = 0; sneak = false; swung = 0; got = false; yaw = sim.p.dir; pitch = 0.36; rested = 9; banner("", ""); resume();
}
$("back").onclick = () => open("");

// ---- Keys ----
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (menu) {
    if (e.code === "Escape") { if (page) open(""); else if (paused) resume(); return; }
    const step = +/^(ArrowDown|KeyS)$/.test(e.code) - +/^(ArrowUp|KeyW)$/.test(e.code), all = [...$("list").children] as HTMLElement[]; if (step && !page) { e.preventDefault(); all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length].focus(); }
    return;
  }
  if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "Space") once.jump = 0.12; // pressed a moment too early still counts
  if (e.code === "KeyQ") once.tap = 0.1; if (e.code === "KeyF" || e.code === "KeyJ") once.strike = 0.15; if (e.code === "KeyR" || e.code === "KeyK") once.counter = 0.1;
  if (e.code === "KeyM" || e.code === "Tab") mapOpen = !mapOpen;
  if (e.code === "KeyC") sneak = !sneak; if (e.code.startsWith("Shift")) sneak = false;
  if (e.code === "Escape" || e.code === "KeyP") pause();
});
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
addEventListener("contextmenu", (e) => { if (!menu) e.preventDefault(); });
view.el.addEventListener("pointerdown", (e) => { if (!menu) { if (!document.pointerLockElement) grab(); if (e.button === 2) once.counter = 0.1; else once.strike = 0.15; } });

// ---- Looking round: the mouse turns the view, and it swings back behind him when the mouse rests ----
let yaw = 0, pitch = 0.36, rested = 9;
addEventListener("mousemove", (e) => { if (menu || document.pointerLockElement !== view.el) return; yaw += e.movementX * 0.0032; pitch = Math.max(0.02, Math.min(1.1, pitch + e.movementY * 0.0024)); rested = 0; });
document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement && !menu && locked) pause(); locked = !!document.pointerLockElement; });
let locked = false;
const grab = () => { try { void (view.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* the page still plays with keys alone */ } };
function pause() { paused = true; keys.clear(); title("The rain keeps falling. They are still calling."); if (document.pointerLockElement) document.exitPointerLock(); }
function follow(dt: number) {
  rested += dt; const p = sim.p, v = Math.hypot(p.vx, p.vy); if (rested < 1 || v < 1 || sim.danger) return;
  const off = angDiff(Math.atan2(p.vy, p.vx), yaw); if (Math.abs(off) > 2.5) return; // running towards us: leave the view alone
  yaw += off * Math.min(1, dt * (sim.wire || !p.onGround ? 2.4 : 1.3)); if (rested > 2.5) pitch += (0.36 - pitch) * Math.min(1, dt);
}

// ---- Comic lettering ----
type Word = { el: HTMLElement; x: number; y: number; z: number; age: number; life: number; size: number; tilt: number };
const words: Word[] = [];
function word(text: string, x: number, y: number, z: number, size = 1, red = false, life = 0.7) { if (words.length > 14) words.shift()!.el.remove(); const el = document.createElement("b"); el.textContent = text; if (red) el.className = "red"; $("words").append(el); words.push({ el, x, y, z, age: 0, life, size, tilt: (Math.random() - 0.5) * 22 }); }
/** A label that stays on something: the call, the hook, the man about to swing. */
const tag = (cls: string) => { const el = document.createElement("b"), t = document.createElement("span"), s = document.createElement("small"); el.className = cls; el.append(t, s); el.hidden = true; $("words").append(el); return { el, set(text: string, small = "") { if (t.textContent !== text) t.textContent = text; if (s.textContent !== small) s.textContent = small; } }; };
const call = tag("call"), hook = tag("key"), warn = tag("key warn"), act = tag("key");
const CRY = { mugging: "Help!", bomb: "Tick", hostage: "Please!", car: "Vroom", machine: "Hummm" };
const put = (id: string, t: string) => { const el = $(id); if (el.textContent !== t) el.textContent = t; };
const pick = (...a: string[]) => a[Math.floor(Math.random() * a.length)];
function letters(dt: number, now: number) {
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i]; w.age += dt; if (w.age > w.life) { w.el.remove(); words.splice(i, 1); continue; }
    const q = view.project(w.x, w.y, w.z), k = w.age / w.life, pop = Math.min(1, w.age / 0.09) * (1 + 0.25 * Math.max(0, 1 - w.age / 0.2)); w.el.style.transform = `translate(${q.x}px,${q.y - k * 26}px) translate(-50%,-50%) rotate(${w.tilt}deg) scale(${pop * w.size})`; w.el.style.opacity = q.back ? "0" : String(Math.min(1, (1 - k) * 3));
  }
  const p = sim.p, job = sim.current(), goal = menu ? null : where(), pin = (g: typeof call, x: number, y: number, z: number, k = 1) => { const q = view.project(x, y, z); g.el.hidden = q.back; g.el.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-50%) scale(${k})`; };
  call.el.hidden = !goal || Math.hypot(goal.x - p.x, goal.y - p.y) < 3.5; view.guide = goal;
  if (goal) {
    const q = view.project(goal.x, goal.y, goal.z + 2.6), d = Math.hypot(goal.x - p.x, goal.y - p.y), pad = 80, cx = innerWidth / 2, cy = innerHeight / 2, a = Math.atan2(goal.y - p.y, goal.x - p.x) - yaw - Math.PI / 2; let { x, y } = q, out = false;
    if (q.back || x < pad || y < 80 || x > innerWidth - pad || y > innerHeight - 150) { out = true; const dx = Math.cos(a), dy = Math.sin(a), k = Math.min((cx - pad) / Math.max(0.01, Math.abs(dx)), (cy - 150) / Math.max(0.01, Math.abs(dy))); x = cx + dx * k; y = cy + dy * k; }
    const beat = Math.max(0, 1 - (now % 2.2) / 0.5), rise = goal.z - p.z; call.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 + beat * 0.25})`; call.el.classList.toggle("out", out); call.el.style.setProperty("--a", `${a}rad`);
    call.set(job ? CRY[job.kind] : "This way", `${Math.round(d)} m${rise > 2 ? ", up" : rise < -2 ? ", down" : ""}`);
  }
  hook.el.hidden = warn.el.hidden = act.el.hidden = true; if (menu) return;
  const hk = view.hook; if (hk && !sim.danger) { hook.set("E"); pin(hook, hk.x, hk.y, hk.z + 0.9); }
  const man = sim.men.find((m) => m.wind > 0 && Math.hypot(m.x - p.x, m.y - p.y) < 12); if (man) { const close = Math.hypot(man.x - p.x, man.y - p.y) < 2.9, now2 = man.wind < 0.62; warn.set(man.kind === "gun" && !close ? "Move!" : now2 ? "R" : "..."); pin(warn, man.x, man.y, man.z + 2.7, now2 ? 1.35 : 0.9); }
  if (job && goal && !sim.danger && Math.hypot(goal.x - p.x, goal.y - p.y) < 3.2 && Math.abs(goal.z - p.z) < 1.6) {
    const text = job.kind === "bomb" ? "Hold F" : job.kind === "machine" && sim.hold < 3 ? "F" : ""; if (text) { act.set(text, job.kind === "bomb" && sim.hold > 0 ? `${Math.round((sim.hold / 2.6) * 100)}%` : ""); pin(act, goal.x, goal.y, goal.z + 1.6); }
  } else if (p.riding) { act.set("F", `${sim.car.hp} more`); pin(act, p.x, p.y, p.z + 2.6); }
}
/** Where the arrows lead: the call itself, or the last man still guarding it. */
function where() {
  if (sim.training) { if (lesson >= 1 && lesson <= 3) return { x: 29, y: lesson < 3 ? 6 : 14, z: 0 }; const m = sim.men.find((o) => o.mode !== "down"); return m ? { x: m.x, y: m.y, z: m.z } : null; }
  const t = sim.target(), j = sim.current(); if (!t || !j) return null;
  const guards = j.kind === "mugging" || j.kind === "hostage" || (j.kind === "machine" && sim.hold >= 3), m = guards && Math.hypot(t.x - sim.p.x, t.y - sim.p.y) < 9 ? sim.men.filter((o) => o.job === sim.job && o.mode !== "down").sort((a, b) => Math.hypot(a.x - sim.p.x, a.y - sim.p.y) - Math.hypot(b.x - sim.p.x, b.y - sim.p.y))[0] : null;
  return m ? { x: m.x, y: m.y, z: m.z } : t;
}

// ---- Training: one move at a time, in a quiet street ----
const did = (t: string) => sim.events.some((e) => e.type === t);
let swung = 0, got = false;
const LESSON: [string, () => boolean][] = [
  ["You only see what you hear. Press Q to strike the ground and hear the street", () => did("tap")],
  ["Hold W and Shift to run, then press Space. Keep Shift held and he swings by himself", () => sim.wire?.kind === "swing"],
  ["Keep Shift held and steer with A and D or the mouse. Let go of Shift to land", () => swung >= 3 && sim.p.onGround],
  ["Look at a roof edge and press E to zip up to it. Or run at a wall in mid air", () => sim.p.onGround && sim.p.z > 3.5],
  ["He breathes in before he hits. When the ring turns red and closes, press R", () => did("counter")],
  ["He is off balance. Press F to finish him", () => did("ko")],
];
function teach() {
  if (did("let")) swung++; if (sim.p.hp < 4) sim.p.hp = 4;
  if (lesson >= LESSON.length) return; got ||= LESSON[lesson][1](); if (!got || since < 0.8) return; lesson++; since = 0; got = false; sound("saved", 0, 0);
  if (lesson === 4) spar(); if (lesson === 6) save.set("taught", "1");
}
/** A thug on the same roof, a few steps away. */
function spar() { const p = sim.p; let best: [number, number] = [p.x, p.y], far = 0; for (let a = 0; a < 6.28; a += 0.4) for (let d = 1; d < 5; d += 0.5) { const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (Math.abs(ground1(x, y) - p.z) > 0.1) break; if (d > far) { far = d; best = [x, y]; } } sim.add({ x: best[0], y: best[1], kind: "heavy" }); const m = sim.men[sim.men.length - 1]; m.mode = "chase"; m.wait = 999; m.hp = 4; m.tx = p.x; m.ty = p.y; }

// ---- The caption that opens each call ----
let bannerFor = 0;
function banner(big: string, small: string, time = 2.6) { $("big").textContent = big; $("small").textContent = small; $("banner").hidden = !big; bannerFor = time; }

// ---- Loop ----
const spots = (): Pos[] => [sim.p, ...sim.men].map((o) => ({ x: o.x, y: o.y, z: o.z, dir: o.dir }));
let a0 = spots(), a1 = a0, acc = 0, last = performance.now(), frames = 0, slow = 0, hud = "";
function snap() { a0 = a1 = spots(); acc = 0; }
const mix = (i: number, k: number): Pos => { const a = a0[i], b = a1[i]; if (!a || Math.hypot(a.x - b.x, a.y - b.y) > 3) return b; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, dir: a.dir + angDiff(b.dir, a.dir) * k }; };
function heard() {
  view.events(sim); const p = sim.p;
  for (const e of sim.events) {
    const d = Math.hypot(e.x - p.x, e.y - p.y); if (e.type !== "noise" && e.type !== "bell" && d > 26) continue; sound(e.type, d, e.r ?? 0);
    if (e.type === "job") { const j = JOBS[sim.job]; banner(j.name, j.brief); }
    if (e.type === "saved") banner(JOBS[sim.job - 1].done, "", 2.8); if (e.type === "failed") banner(sim.clock <= 0 ? "Too late" : "They got you", "Try that call again", 2.6);
    if (e.type === "counter") { word("KRACK!", e.x, e.y, e.z + 2.2, 1.5, true, 0.8); slow = 0.3; } if (e.type === "block") word("CLANG", e.x, e.y, e.z + 2.2, 1); if (e.type === "smash") { word("KRASSSH!", e.x, e.y, e.z + 2, 2, true, 1.4); slow = 0.3; } if (e.type === "wire") word("THWIP", sim.p.x, sim.p.y, sim.p.z + 2.6, 0.8); if (e.type === "tick") word("tick", e.x, e.y, e.z + 1.2, 0.8, false, 0.4);
    if (e.type === "ko") { word(pick("KRAK!", "WHAM!", "THWACK!"), e.x, e.y, e.z + 2.1, 1.5, true, 0.9); slow = 0.16; }
    if (e.type === "hit") { word(pick("BIFF", "KRUNCH", "SMAK"), e.x, e.y, e.z + 2, 1.1, true); slow = 0.06; }
    if (e.type === "tap") word("TOK", e.x + 0.6, e.y, e.z + 0.4, 0.8); if (e.type === "land" && e.r! > 2.2) word(e.r! > 5 ? "THOOM" : "THUD", e.x, e.y + 0.8, e.z, Math.min(1.5, 0.7 + e.r! * 0.09));
    if (e.type === "bell") word("DONNNG", e.x, e.y, e.z + 2, 2.2, false, 2.2); if (e.type === "alert") word("!", e.x, e.y, e.z + 2.5, 1.7, true, 0.9); if (e.type === "shot") word("BLAM!", e.x, e.y, e.z + 0.8, 1.6, true, 0.6); if (e.type === "hurt") word("OOF", e.x, e.y, e.z + 2.2, 1.2, true);
  }
}
function frame(ms: number) {
  const dt = Math.min(0.1, (ms - last) / 1000), now = ms / 1000; last = ms; slow = Math.max(0, slow - dt);
  if (!menu) {
    acc += dt * (slow > 0 ? 0.22 : 1);
    while (acc >= DT) {
      acc -= DT; since += DT; const on = (...c: string[]) => +c.some((k) => keys.has(k)); a0 = a1;
      const fx = on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown"), sx = on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft"), cy = Math.cos(yaw), sy = Math.sin(yaw); follow(DT);
      sim.step({ mx: fx * cy - sx * sy, my: fx * sy + sx * cy, run: !!on("ShiftLeft", "ShiftRight"), sneak, jump: once.jump > 0, hold: !!on("Space"), tap: once.tap > 0, strike: once.strike > 0, counter: once.counter > 0, wire: !!on("KeyE"), use: !!on("KeyF") });
      if (did("jump")) once.jump = 0; if (did("swing")) once.strike = 0; if (did("counter") || sim.p.counter > 0) once.counter = 0; if (did("tap")) once.tap = 0;
      for (const k of ["jump", "tap", "strike", "counter"] as const) once[k] = Math.max(0, once[k] - DT);
      a1 = spots(); heard(); if (sim.training) teach(); if (sim.over) break;
    }
    if (sim.over && (done += dt) > 3) { const t = sim.t, best = +(save.get("night") ?? Infinity), first = t < best, clock = (v: number) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`; if (first) save.set("night", String(t)); title(`The city sleeps. All five answered in ${clock(t)}. ${first ? "Your best night yet." : `Your best is ${clock(best)}.`}`); }
    if (sim.training && lesson >= LESSON.length && (done += dt) > 3.2) { title("You are ready. Five calls are waiting."); }
  }
  const k = Math.min(1, acc / DT);
  view.draw({ sim, now, dt, menu, player: mix(0, k), men: sim.men.map((_, i) => mix(i + 1, k)), yaw, pitch });
  letters(dt, now);
  if (!menu) {
    const h = `${sim.p.hp}`; if (h !== hud) { hud = h; $("hearts").innerHTML = [1, 2, 3, 4].map((n) => `<i class="${n > sim.p.hp ? "lost" : ""}"></i>`).join(""); }
    const j = sim.current(), left = Math.max(0, sim.clock); $("job").hidden = !j; if (j) { put("jobname", `${j.name}  ${sim.job + 1} of ${JOBS.length}`); put("time", `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`); $("time").classList.toggle("late", left < 20); }
    if (bannerFor > 0 && (bannerFor -= dt) <= 0) $("banner").hidden = true;
    $("combo").hidden = sim.p.combo < 2; put("combo", `${sim.p.combo} hits`);
    $("lesson").hidden = !sim.training; if (sim.training) put("lesson", LESSON[lesson]?.[0] ?? "That is everything. The rest is timing");
    const el = $("map") as HTMLCanvasElement; if (el.classList.contains("big") !== mapOpen) { el.classList.toggle("big", mapOpen); el.width = mapOpen ? 1050 : 420; el.height = mapOpen ? 800 : 420; }
    drawMap(sim, view.known, dt, where(), (i) => { const m = sim.men[i], d = Math.hypot(m.x - sim.p.x, m.y - sim.p.y); return d > 26 ? 0 : 1 - ((now * 0.9 + i * 0.37) % 1) * 0.6; }, yaw);
  }
  frames++; requestAnimationFrame(frame);
}
volume(loud); title("Five calls tonight. You can't see any of it. You can hear all of it.");
requestAnimationFrame(frame);
if (import.meta.env.DEV) Object.assign(window, { __game: { get sim() { return sim; }, begin, get lesson() { return lesson; }, face(a: number) { yaw = a; rested = 9; }, get frames() { return frames; } } });

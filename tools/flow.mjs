// Plays with real key presses: walk, run, sneak, throw, get caught, retry, get out.
// Waits on the game's own clock, so a slow machine gives the same result.
import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 480, height: 320 } });
const errors = []; p.on("pageerror", (e) => errors.push(e.message));
await p.goto(process.env.URL ?? "http://127.0.0.1:5199/"); await p.waitForFunction(() => window.__game?.frames > 2, null, { timeout: 120000 });
if (await p.locator("#v2, .note").count()) throw new Error("old menu parts are still there");
const at = () => p.evaluate(() => { const s = __game.sim; return { x: +s.p.x.toFixed(1), y: +s.p.y.toFixed(1), t: +s.t.toFixed(1), status: s.status, ammo: s.ammo }; });
const pass = async (s) => p.waitForFunction((t) => __game.sim.t >= t || __game.sim.status !== "playing", (await at()).t + s, { timeout: 60000 });
const hold = async (s, ...keys) => { for (const k of keys) await p.keyboard.down(k); await pass(s); const r = await p.evaluate(() => `${document.querySelector("#paceName").textContent} ${__game.sim.p.speed.toFixed(1)} m/s`); for (const k of keys) await p.keyboard.up(k); return r; };
const head = async (t) => { await p.waitForFunction((t) => document.querySelector("#menu").hidden === false && document.querySelector("#head").textContent === t, t, { timeout: 60000 }); return p.textContent("#blurb"); };
await p.keyboard.press("Enter"); await pass(0.2);
console.log("start", await at());
await hold(0.4, "KeyS"); console.log("left the cell", await at());
for (const keys of [["KeyA"], ["ShiftLeft", "KeyA"], ["KeyC", "KeyA"]]) {
  await p.keyboard.press("KeyR"); await pass(0.1);
  await p.evaluate(() => { Object.assign(__game.sim.p, { x: 40, y: 27 }); });
  console.log(await hold(0.5, ...keys));
}
await p.keyboard.press("Space"); await pass(0.3); console.log("threw", await at());
await p.evaluate(() => { const s = __game.sim, g = s.guards[0]; s.p.x = g.x + 0.7; s.p.y = g.y; g.mode = "chase"; });
await p.waitForFunction(() => __game.sim.sentBack > 0, null, { timeout: 30000 }); console.log("canteen robot sends you back:", await at(), await p.textContent("#alert p"));
await p.evaluate(() => { const s = __game.sim, g = s.guards[5]; s.p.x = g.x + 0.5; s.p.y = Math.max(47.5, g.y); g.y = s.p.y; });
console.log("gate robot catches you:", await head("Caught!"));
await p.keyboard.press("KeyR"); await pass(0.1);
await p.evaluate(() => Object.assign(__game.sim.p, { x: 33.5, y: 51.2 })); await p.keyboard.down("KeyS");
console.log("gate:", await head("You're out!"));
console.log("errors", errors); await b.close();

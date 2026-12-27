// Opens the game in a real browser, visits every area and checks for errors.
// node tools/shots.mjs <folder> [area ...]
import { chromium } from "playwright";
const [out = "/tmp/shots", ...only] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => ["error", "warning"].includes(m.type()) && !/ERR_|Failed to load|GPU stall/.test(m.text()) && errors.push(m.text().slice(0, 600)));
await p.goto(process.env.URL ?? "http://127.0.0.1:5199/");
await p.waitForFunction(() => window.__game?.frames > 2, null, { timeout: 240000 });
if (!only.length || only.includes("menu")) await p.screenshot({ path: `${out}/menu.png` });
const spots = { cells: [47, 33], tower: [62, 47], yard: [80, 73], garden: [77, 80.5], pen: [92, 77], control: [63, 13], pad: [99, 13], factory: [112, 36], canteen: [118, 61], medbay: [117, 81], barracks: [33, 21], tunnels: [14, 34], pumps: [17, 41], power: [13, 74], gate: [42, 88], boat: [125, 38] };
for (const [n, [x, y]] of Object.entries(spots)) {
  if (only.length && !only.includes(n)) continue;
  await p.evaluate(([x, y]) => { __game.start(); __game.sim.hidden = true; Object.assign(__game.sim.p, { x, y }); __game.settle(); }, [x, y]).catch((e) => errors.push(e.message));
  await p.waitForFunction((f) => __game.frames >= f, await p.evaluate(() => __game.frames + 3), { timeout: 120000 });
  await p.screenshot({ path: `${out}/${n}.png` });
}
console.log("errors:", [...new Set(errors)]);
await b.close();

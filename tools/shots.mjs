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
const spots = { cells: [33, 24.8], canteen: [11, 25], control: [34, 10.5], workshop: [55, 23], yard: [34, 40], pen: [27, 38], sewer: [11, 41], dock: [58, 41], pad: [58, 9], gate: [34, 48.6] };
for (const [n, [x, y]] of Object.entries(spots)) {
  if (only.length && !only.includes(n)) continue;
  await p.evaluate(([x, y]) => { __game.start(); __game.sim.hidden = true; Object.assign(__game.sim.p, { x, y }); __game.settle(); }, [x, y]).catch((e) => errors.push(e.message));
  await p.waitForFunction((f) => __game.frames >= f, await p.evaluate(() => __game.frames + 3), { timeout: 120000 });
  await p.screenshot({ path: `${out}/${n}.png` });
}
console.log("errors:", [...new Set(errors)]);
await b.close();

// Opens the game in a real browser, looks at both views and checks for errors.
import { chromium } from "playwright";
const out = process.argv[2] ?? "/tmp/shots";
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && !/ERR_|Failed to load/.test(m.text()) && errors.push(m.text()));
await p.goto(process.env.URL ?? "http://127.0.0.1:5199/");
await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}/menu3d.png` });
await p.evaluate(() => __game.start());
await p.waitForTimeout(3500);
await p.screenshot({ path: `${out}/play3d.png` });
const spots = { yard: [80, 73], control: [71, 11], factory: [111, 35], power: [15, 74], gate: [41.5, 83] };
for (const m of ["3d", "2d"]) {
  await p.evaluate((m) => __game.setView(m), m);
  for (const [n, [x, y]] of Object.entries(spots)) {
    await p.evaluate(([x, y]) => { __game.start(); Object.assign(__game.sim.p, { x, y }); }, [x, y]);
    await p.waitForTimeout(m === "3d" ? 2600 : 900);
    await p.screenshot({ path: `${out}/${n}${m}.png` });
  }
}
await p.keyboard.press("KeyM"); await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/map2d.png` });
console.log("errors:", errors);
await b.close();

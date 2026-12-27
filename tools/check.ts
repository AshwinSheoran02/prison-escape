// Prints the map and checks that every patrol, exit and pick-up can be reached.
import { BEACON, CAMERAS, CONSOLE, DONKEY, EXIT_AREA, H, PATROLS, PICKUPS, START, T, W, at, doors, heat, tiles } from "../src/map.ts";
import { field } from "../src/sim.ts";
const f = field(Math.floor(START.x), Math.floor(START.y));
if (process.argv[2]) for (let y = 0; y < H; y++) {
  let s = "";
  for (let x = 0; x < W; x++) {
    const k = tiles[at(x, y)], d = doors.find((d) => x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h);
    s += d ? d.kind[0].toUpperCase() : k === T.SOLID ? "#" : k === T.TALL ? "X" : k === T.LOW ? "o" : f[at(x, y)] === Infinity ? "!" : heat[at(x, y)] ? "~" : " ";
  }
  console.log(s);
}
let bad = 0;
const need = (what: string, x: number, y: number) => { if (tiles[at(Math.floor(x), Math.floor(y))] !== T.FLOOR || f[at(Math.floor(x), Math.floor(y))] === Infinity) { bad++; console.log("cannot reach", what, x, y); } };
PATROLS.forEach((r, i) => r.forEach(([x, y]) => need("patrol " + i, x, y)));
CAMERAS.forEach((c, i) => { if (tiles[at(Math.floor(c.x), Math.floor(c.y))] !== T.FLOOR) { bad++; console.log("camera in a wall", i, c.x, c.y); } });
for (const [n, a] of Object.entries(EXIT_AREA)) need(n, a.x + 1, a.y + 1);
PICKUPS.forEach((p) => need("can", p.x, p.y)); need("donkey", DONKEY.x, DONKEY.y); need("console", CONSOLE.x, CONSOLE.y); need("beacon", BEACON.x, BEACON.y);
let shut = 0; for (let k = 0; k < W * H; k++) if (tiles[k] === T.FLOOR && f[k] === Infinity) shut++;
console.log(bad ? `${bad} problems` : "map is sound", "| unreachable floor tiles:", shut);

// The whole prison on one level. One tile is one metre. Change a number here and
// the rules, both views and the route solver all follow.

export const W = 132;
export const H = 94;

export const T = { SOLID: 0, FLOOR: 1, TALL: 2, LOW: 3 } as const; // LOW blocks walking but not sight

export const SECTORS = [
  "Outside",
  "Cell hall",
  "Control centre",
  "Landing pad",
  "Factory",
  "Yard",
  "Service tunnels",
  "Power plant",
] as const;
export const S = { OUT: 0, CELLS: 1, CONTROL: 2, PAD: 3, FACTORY: 4, YARD: 5, TUNNELS: 6, POWER: 7 } as const;

export const tiles = new Uint8Array(W * H);
export const zone = new Uint8Array(W * H);
export const heat = new Uint8Array(W * H);
export const at = (x: number, y: number) => y * W + x;

export type Prop = { kind: "bed" | "crate" | "rack" | "desk" | "belt" | "generator" | "container" | "bench" | "tower"; x: number; y: number; w: number; h: number };
export const props: Prop[] = [];
export type Cell = { x: number; y: number; n: number };
export const cells: Cell[] = [];

function room(s: number, x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { tiles[at(i, j)] = T.FLOOR; zone[at(i, j)] = s; }
}
function wall(x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tiles[at(i, j)] = T.SOLID;
}
function prop(kind: Prop["kind"], x: number, y: number, w: number, h: number, low = false) {
  props.push({ kind, x, y, w, h });
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tiles[at(i, j)] = low ? T.LOW : T.TALL;
}
function heatFloor(x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) heat[at(i, j)] = 1;
}

// ---- Cell hall: 100 cells around a watchtower -----------------------------
room(S.CELLS, 32, 28, 66, 33);
// A row of cells. `front` is the wall with the doors, `back` the row the beds stand in.
function cellRow(x0: number, count: number, top: number, front: number, back: number) {
  wall(x0, Math.min(top, front), 1, 3);
  for (let i = 0; i < count; i++) {
    const x = x0 + 1 + i * 3;
    wall(x + 2, Math.min(top, front), 1, 3);
    wall(x + 1, front, 1, 1); // the door is the open tile beside this one
    prop("bed", x + 1, back, 1, 1, true);
    cells.push({ x, y: back, n: cells.length + 1 });
  }
}
for (const x of [33, 66]) cellRow(x, 10, 28, 30, 28);
for (const [x, n] of [[34, 8], [73, 7]]) {
  for (const y of [35, 47]) {
    wall(x, y, n * 3 + 1, 7);
    for (let i = 0; i < n; i++) {
      room(S.CELLS, x + 1 + i * 3, y + 1, 2, 2);
      room(S.CELLS, x + 1 + i * 3, y + 4, 2, 2);
      room(S.CELLS, x + 1 + i * 3, y, 1, 1);
      room(S.CELLS, x + 1 + i * 3, y + 6, 1, 1);
      prop("bed", x + 2 + i * 3, y + 2, 1, 1, true);
      prop("bed", x + 2 + i * 3, y + 4, 1, 1, true);
      cells.push({ x: x + 1 + i * 3, y: y + 2, n: cells.length + 1 });
      cells.push({ x: x + 1 + i * 3, y: y + 4, n: cells.length + 1 });
    }
  }
}
for (const x of [33, 66]) cellRow(x, 10, 58, 58, 60);
prop("tower", 64, 43, 3, 3, true);

// ---- Control centre --------------------------------------------------------
room(S.CONTROL, 40, 8, 36, 16);
wall(52, 8, 1, 16); room(S.CONTROL, 52, 18, 1, 3);
wall(68, 8, 1, 16); room(S.CONTROL, 68, 10, 1, 3);
for (const y of [15, 18, 21]) prop("rack", 43, y, 6, 1);
prop("rack", 43, 9, 6, 1);
prop("desk", 56, 11, 3, 1, true); prop("desk", 61, 11, 3, 1, true);
prop("desk", 56, 15, 3, 1, true); prop("desk", 61, 15, 3, 1, true);
prop("rack", 55, 20, 5, 1);
prop("desk", 71, 8, 3, 1, true);
prop("rack", 71, 16, 2, 1); prop("rack", 71, 20, 2, 1);
room(S.CONTROL, 64, 24, 2, 4); // to the cell hall
room(S.PAD, 76, 14, 6, 2); // to the landing pad

// ---- Landing pad -----------------------------------------------------------
room(S.PAD, 82, 5, 37, 18);
prop("container", 85, 11, 5, 2); prop("container", 92, 7, 2, 5); prop("container", 92, 16, 5, 2);
prop("container", 112, 6, 2, 5); prop("container", 109, 18, 2, 4); prop("container", 115, 14, 2, 2);
prop("crate", 98, 20, 2, 2); prop("crate", 99, 6, 1, 2);
room(S.PAD, 112, 23, 2, 5); // to the factory

// ---- Factory ---------------------------------------------------------------
room(S.FACTORY, 102, 28, 25, 21);
prop("belt", 105, 33, 14, 1, true); prop("belt", 105, 40, 14, 1, true); prop("belt", 107, 45, 14, 1, true);
prop("crate", 105, 30, 2, 2); prop("crate", 116, 30, 2, 1); prop("crate", 121, 33, 2, 2); prop("crate", 104, 42, 1, 2);
prop("crate", 110, 36, 2, 2); prop("crate", 116, 37, 2, 1); prop("crate", 121, 41, 1, 2); prop("crate", 113, 42, 2, 1);
room(S.CELLS, 98, 36, 4, 2); // cell hall to factory
room(S.FACTORY, 104, 49, 2, 23); room(S.FACTORY, 98, 70, 8, 2); // to the yard

// ---- Yard ------------------------------------------------------------------
room(S.YARD, 32, 65, 66, 20);
room(S.CELLS, 64, 61, 2, 4); // cell hall to yard
wall(56, 68, 1, 6); wall(74, 68, 1, 6); wall(48, 77, 6, 1); wall(86, 74, 6, 1); wall(66, 78, 1, 7);
prop("crate", 60, 70, 2, 2); prop("crate", 68, 73, 2, 1); prop("crate", 44, 70, 2, 2); prop("crate", 37, 74, 1, 3);
prop("crate", 58, 80, 2, 2); prop("crate", 78, 79, 2, 2); prop("crate", 90, 79, 1, 2); prop("crate", 47, 82, 2, 1);
prop("bench", 80, 68, 4, 1, true); prop("bench", 50, 71, 1, 3, true); prop("bench", 70, 81, 3, 1, true);
room(S.YARD, 40, 85, 4, 7); // the gate bridge

// ---- Service tunnels -------------------------------------------------------
for (const [x, y, w, h] of [
  [28, 44, 4, 2], [6, 44, 22, 2], // in from the cell hall
  [26, 33, 2, 12], [6, 33, 22, 2], [6, 22, 2, 12], [6, 22, 22, 2], [16, 12, 2, 11], [16, 12, 24, 2], // up to control
  [6, 45, 2, 8], [6, 52, 17, 2], [21, 52, 2, 9], [14, 59, 9, 2], [15, 60, 2, 5], // down to power
]) room(S.TUNNELS, x, y, w, h);
heatFloor(10, 33, 6, 2); heatFloor(18, 33, 5, 2); heatFloor(9, 22, 5, 2); heatFloor(16, 15, 2, 5); heatFloor(22, 12, 5, 2);
heatFloor(9, 52, 5, 2); heatFloor(16, 52, 4, 2); heatFloor(16, 59, 4, 2);

// ---- Power plant -----------------------------------------------------------
room(S.POWER, 6, 65, 22, 20);
for (const x of [10, 18]) for (const y of [68, 77]) prop("generator", x, y, 5, 4);
room(S.POWER, 28, 72, 4, 2); // to the yard
room(S.POWER, 1, 74, 5, 2); // the sea drain
heatFloor(7, 73, 3, 3);

export type Door = { kind: "staff" | "sector" | "tide"; x: number; y: number; w: number; h: number; sector: number };
export const doors: Door[] = [
  { kind: "staff", x: 64, y: 25, w: 2, h: 1, sector: S.CONTROL },
  { kind: "staff", x: 112, y: 25, w: 2, h: 1, sector: S.PAD },
  { kind: "staff", x: 30, y: 72, w: 1, h: 2, sector: S.POWER },
  { kind: "staff", x: 40, y: 86, w: 4, h: 1, sector: S.YARD },
  { kind: "staff", x: 99, y: 36, w: 1, h: 2, sector: S.FACTORY },
  { kind: "sector", x: 30, y: 44, w: 1, h: 2, sector: S.TUNNELS },
  { kind: "sector", x: 64, y: 62, w: 2, h: 1, sector: S.YARD },
  { kind: "sector", x: 78, y: 14, w: 1, h: 2, sector: S.PAD },
  { kind: "sector", x: 104, y: 60, w: 2, h: 1, sector: S.YARD },
  { kind: "sector", x: 15, y: 62, w: 2, h: 1, sector: S.POWER },
  { kind: "tide", x: 4, y: 74, w: 1, h: 2, sector: S.POWER },
];

export const EXITS = ["gate", "boat", "drain", "drone"] as const;
export type Exit = (typeof EXITS)[number];
export const EXIT_NAME: Record<Exit, string> = { gate: "Front gate", boat: "Supply boat", drain: "Sea drain", drone: "Cargo drone" };
export const EXIT_AREA: Record<Exit, { x: number; y: number; w: number; h: number }> = {
  gate: { x: 40, y: 90, w: 4, h: 2 },
  boat: { x: 124, y: 36, w: 3, h: 5 },
  drain: { x: 1, y: 74, w: 2, h: 2 },
  drone: { x: 102, y: 11, w: 5, h: 5 },
};

export const CONSOLE = { x: 72.5, y: 9.5 }; // cuts the cameras
export const BEACON = { x: 97.5, y: 9.5 }; // calls the cargo drone
export const DONKEY = { x: 82.5, y: 71.5 };
export const START = { x: 44.5, y: 40.5, n: 0 };
START.n = cells.findIndex((c) => Math.abs(c.x - 44) < 1 && c.y === 39) + 1;

// Robot guards walk these loops. Some of them open staff doors as they pass.
export const PATROLS: [number, number][][] = [
  [[33, 32], [96, 32], [96, 44], [70, 44], [70, 33]],
  [[96, 56], [33, 56], [33, 45], [60, 45], [60, 55]],
  [[65, 48], [65, 57], [61, 38], [70, 38]],
  [[65, 33], [65, 21], [54, 18], [54, 9], [66, 18], [65, 21]],
  [[41, 19], [50, 19], [50, 11], [41, 11]],
  [[70, 22], [70, 11], [75, 12], [74, 18]],
  [[84, 7], [90, 9], [108, 9], [117, 11], [117, 20], [100, 18], [84, 20]],
  [[112, 17], [112, 31], [123, 31], [112, 31]],
  [[103, 29], [125, 29], [125, 47], [103, 47]],
  [[119, 38], [103, 37], [96, 37], [103, 37], [114, 35]],
  [[34, 67], [95, 67], [95, 83], [70, 83], [70, 76], [34, 76]],
  [[62, 75], [50, 80], [36, 80], [46, 75]],
  [[41, 79], [41, 88], [42, 79]],
  [[93, 77], [76, 77], [76, 71], [93, 71]],
  [[7, 66], [26, 66], [26, 83], [7, 83]],
  [[25, 72], [35, 72], [35, 70], [34, 72]],
  [[8, 45], [25, 45]],
];

export type Cam = { x: number; y: number; dir: number; amp: number; period: number; range: number; fov: number };
const cam = (x: number, y: number, deg: number, amp = 40, period = 7, range = 10): Cam =>
  ({ x, y, dir: (deg * Math.PI) / 180, amp: (amp * Math.PI) / 180, period, range, fov: 0.75 });
export const CAMERAS: Cam[] = [
  cam(32.3, 34.6, -20), cam(97.7, 31.3, 160), cam(32.3, 54.3, 20), cam(97.7, 57.6, 200),
  cam(59.3, 46.5, 60, 50, 9), cam(72.7, 42.3, 240, 50, 8),
  cam(53.3, 8.3, 50), cam(67.7, 23.6, 225), cam(69.3, 23.6, -60, 25, 6), cam(40.3, 23.6, -50),
  cam(82.3, 5.3, 45), cam(118.7, 22.6, 215), cam(101, 5.3, 90, 50, 8),
  cam(102.3, 28.3, 45), cam(126.7, 48.6, 225, 35, 8), cam(126.7, 34.3, 170, 35, 6), cam(102.3, 48.6, -45),
  cam(39.3, 84.6, -45, 35, 6), cam(97.7, 65.3, 135), cam(57.3, 68.3, 40, 45, 8), cam(105.7, 50.3, 95, 8, 9),
  cam(27.7, 65.3, 135), cam(6.3, 84.6, -45, 35, 6),
];
export const TOWER = { x: 65.5, y: 44.5, period: 15, range: 26, fov: 0.3 };

/** Searchlights glide over the yard. */
export function searchlights(t: number) {
  return [
    { x: 50 + 13 * Math.sin(t * 0.42), y: 74 + 7 * Math.sin(t * 0.61), r: 2.6 },
    { x: 80 + 13 * Math.sin(t * 0.37 + 2), y: 75 + 7 * Math.cos(t * 0.55), r: 2.6 },
  ];
}

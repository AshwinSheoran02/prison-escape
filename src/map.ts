// The whole prison on one level. One tile is one metre. Change a number here and
// the rules, both views and the route solver all follow.

export const W = 132;
export const H = 94;

export const T = { SOLID: 0, FLOOR: 1, TALL: 2, LOW: 3 } as const; // LOW blocks walking but not sight

export const SECTORS = [
  "Outside", "Cell hall", "Control centre", "Landing pad", "Factory", "Yard",
  "Service tunnels", "Power plant", "Canteen", "Medbay", "Barracks",
] as const;
export const S = { OUT: 0, CELLS: 1, CONTROL: 2, PAD: 3, FACTORY: 4, YARD: 5, TUNNELS: 6, POWER: 7, CANTEEN: 8, MEDBAY: 9, BARRACKS: 10 } as const;
/** Short names for the map, with the middle of each area. */
export const LABELS: [string, number, number][] = [
  ["CELL HALL", 65, 44], ["CONTROL", 58, 16], ["LANDING PAD", 100, 8], ["FACTORY", 113, 32], ["YARD", 65, 75],
  ["TUNNELS", 17, 38], ["POWER", 17, 75], ["CANTEEN", 118, 62], ["MEDBAY", 118, 79], ["BARRACKS", 33, 20],
];

export const tiles = new Uint8Array(W * H);
export const zone = new Uint8Array(W * H);
export const heat = new Uint8Array(W * H);
export const at = (x: number, y: number) => y * W + x;

export type Kind =
  | "bed" | "tower" | "table" | "lockers" | "crate" | "barrel" | "container" | "shelf" | "forklift"
  | "rack" | "desk" | "screens" | "holo" | "radar" | "tank" | "belt" | "arm" | "press"
  | "fence" | "hoop" | "weights" | "planter" | "hay" | "booth" | "mast"
  | "reactor" | "pool" | "turbine" | "panel" | "pump" | "boiler"
  | "counter" | "vending" | "medbed" | "scanner" | "cabinet" | "charger";
export type Prop = { kind: Kind; x: number; y: number; w: number; h: number; low: boolean };
export const props: Prop[] = [];
export type Cell = { x: number; y: number; n: number };
export const cells: Cell[] = [];

function room(s: number, x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { tiles[at(i, j)] = T.FLOOR; zone[at(i, j)] = s; }
}
function wall(x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) tiles[at(i, j)] = T.SOLID;
}
function prop(kind: Kind, x: number, y: number, w: number, h: number, low = false) {
  props.push({ kind, x, y, w, h, low });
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
for (const [x, y] of [[61, 39], [69, 39], [61, 48], [69, 48]]) prop("table", x, y, 2, 2, true);
prop("lockers", 32, 38, 1, 3); prop("lockers", 32, 49, 1, 3); prop("lockers", 97, 41, 1, 3); prop("vending", 97, 50, 1, 2);

// ---- Control centre --------------------------------------------------------
room(S.CONTROL, 40, 8, 36, 16);
wall(52, 8, 1, 16); room(S.CONTROL, 52, 18, 1, 3);
wall(68, 8, 1, 16); room(S.CONTROL, 68, 10, 1, 3);
for (const y of [9, 12, 15]) { prop("rack", 42, y, 4, 1); prop("rack", 47, y, 4, 1); }
prop("rack", 43, 22, 7, 1); prop("crate", 40, 15, 1, 2);
prop("screens", 54, 8, 13, 1, true);
prop("desk", 54, 11, 4, 1, true); prop("desk", 62, 11, 4, 1, true); prop("desk", 54, 16, 2, 1, true); prop("desk", 65, 15, 2, 1, true);
prop("holo", 59, 14, 3, 3, true); prop("rack", 54, 21, 5, 1); prop("rack", 53, 13, 1, 2);
prop("desk", 71, 8, 3, 1, true); prop("lockers", 75, 18, 1, 5); prop("rack", 71, 16, 2, 1); prop("crate", 71, 20, 2, 1); prop("rack", 69, 15, 1, 2);
room(S.CONTROL, 64, 24, 2, 4); // to the cell hall
room(S.PAD, 76, 14, 6, 2); // to the landing pad

// ---- Barracks, where the robots recharge -----------------------------------
room(S.BARRACKS, 28, 16, 11, 9); room(S.BARRACKS, 39, 20, 1, 2);
for (const x of [29, 31, 33, 35]) prop("charger", x, 16, 1, 1);
prop("lockers", 28, 19, 1, 4); prop("crate", 31, 23, 2, 2); prop("shelf", 34, 24, 4, 1); prop("panel", 38, 17, 1, 2); prop("barrel", 33, 20, 1, 1);

// ---- Landing pad -----------------------------------------------------------
room(S.PAD, 82, 5, 37, 18);
prop("radar", 83, 6, 3, 3); prop("container", 86, 11, 5, 2); prop("container", 92, 6, 2, 5); prop("container", 91, 16, 5, 2); prop("container", 92, 18, 5, 2);
prop("tank", 115, 6, 3, 3); prop("tank", 111, 5, 3, 3); prop("container", 109, 18, 2, 4); prop("container", 115, 14, 2, 4);
prop("crate", 98, 20, 2, 2); prop("crate", 100, 5, 1, 2); prop("barrel", 109, 7, 1, 1); prop("barrel", 109, 6, 1, 1); prop("forklift", 104, 19, 2, 1, true);
prop("panel", 82, 11, 1, 2); prop("crate", 87, 20, 2, 1); prop("mast", 97, 13, 1, 1); prop("mast", 111, 13, 1, 1); prop("barrel", 118, 20, 1, 1);
room(S.PAD, 112, 23, 2, 5); // to the factory

// ---- Factory ---------------------------------------------------------------
room(S.FACTORY, 102, 28, 25, 21);
prop("belt", 105, 33, 14, 1, true); prop("belt", 105, 40, 14, 1, true); prop("belt", 107, 45, 14, 1, true);
for (const x of [107, 111, 115]) prop("arm", x, 34, 1, 1, true);
for (const x of [108, 112, 117]) prop("arm", x, 41, 1, 1, true);
for (const x of [110, 119]) prop("arm", x, 44, 1, 1, true);
prop("press", 105, 29, 4, 2); prop("press", 116, 29, 3, 2); prop("shelf", 102, 42, 1, 5); prop("shelf", 121, 47, 5, 1); prop("shelf", 109, 48, 4, 1);
prop("crate", 121, 33, 2, 2); prop("crate", 109, 37, 2, 2); prop("crate", 115, 37, 2, 1); prop("crate", 121, 41, 1, 2); prop("container", 123, 43, 2, 2);
prop("barrel", 120, 30, 1, 1); prop("barrel", 120, 36, 1, 1); prop("barrel", 104, 37, 1, 1); prop("barrel", 105, 48, 1, 1); prop("forklift", 122, 30, 2, 1, true); prop("panel", 102, 31, 1, 2);
room(S.CELLS, 98, 36, 4, 2); // cell hall to factory
room(S.FACTORY, 104, 49, 2, 23); room(S.YARD, 98, 70, 8, 2); // to the yard

// ---- Canteen and medbay ----------------------------------------------------
room(S.CANTEEN, 108, 53, 20, 18);
room(S.CANTEEN, 116, 49, 2, 4); room(S.CANTEEN, 106, 61, 2, 2);
prop("counter", 109, 55, 6, 1, true); prop("counter", 119, 55, 7, 1, true); prop("cabinet", 108, 53, 6, 1); prop("cabinet", 121, 53, 7, 1);
for (const y of [59, 63, 67]) for (const x of [110, 115, 121]) prop("table", x, y, 3, 1, true);
prop("vending", 127, 58, 1, 2); prop("vending", 127, 61, 1, 2); prop("barrel", 108, 57, 1, 1); prop("crate", 126, 69, 2, 2); prop("shelf", 108, 65, 1, 4);
room(S.MEDBAY, 108, 74, 20, 11);
room(S.MEDBAY, 117, 71, 2, 3); room(S.MEDBAY, 98, 79, 10, 2);
for (const x of [110, 113, 121, 124]) prop("medbed", x, 75, 1, 2, true);
prop("scanner", 113, 80, 3, 2); prop("scanner", 121, 80, 3, 2); prop("cabinet", 109, 84, 4, 1); prop("cabinet", 117, 84, 6, 1);
prop("cabinet", 127, 76, 1, 4); prop("lockers", 112, 78, 1, 1); prop("desk", 118, 78, 2, 1, true); prop("panel", 108, 75, 1, 2);

// ---- Yard: court, gym, garden, donkey pen ----------------------------------
room(S.YARD, 32, 65, 66, 20);
room(S.CELLS, 64, 61, 2, 4); // cell hall to yard
prop("fence", 67, 66, 1, 4, true); prop("fence", 67, 73, 1, 4, true); prop("fence", 68, 76, 7, 1, true); prop("fence", 78, 76, 8, 1, true); prop("fence", 85, 66, 1, 3, true); prop("fence", 85, 72, 1, 4, true);
prop("hoop", 68, 71, 1, 1, true); prop("hoop", 84, 71, 1, 1, true);
for (const x of [47, 50, 53, 56]) prop("weights", x, 67, 1, 2, true);
prop("lockers", 46, 65, 5, 1); prop("crate", 53, 65, 2, 1); prop("fence", 45, 70, 6, 1, true); prop("fence", 54, 70, 6, 1, true);
for (const [x, y] of [[50, 74], [56, 73], [60, 77], [52, 79]]) prop("table", x, y, 2, 2, true);
for (const y of [79, 82]) for (const x of [68, 74, 80]) prop("planter", x, y, 5, 1, true);
prop("fence", 88, 73, 3, 1, true); prop("fence", 93, 73, 4, 1, true); prop("fence", 88, 74, 1, 4, true); prop("fence", 88, 78, 9, 1, true); prop("hay", 94, 74, 2, 1); prop("hay", 95, 77, 1, 1);
prop("booth", 45, 81, 3, 3); prop("booth", 34, 81, 2, 3); prop("mast", 59, 71, 1, 1); prop("mast", 87, 81, 1, 1); prop("mast", 38, 76, 1, 1);
prop("container", 33, 66, 5, 2); prop("crate", 33, 76, 2, 2); prop("container", 40, 68, 2, 4); prop("barrel", 38, 69, 1, 1); prop("barrel", 60, 83, 1, 1); prop("crate", 57, 82, 2, 2);
prop("container", 91, 82, 5, 2); prop("crate", 63, 72, 1, 2); prop("crate", 64, 81, 2, 2); prop("crate", 91, 67, 2, 2); prop("shelf", 95, 65, 3, 1);
room(S.YARD, 40, 85, 4, 7); // the gate bridge

// ---- Service tunnels -------------------------------------------------------
for (const [x, y, w, h] of [
  [28, 44, 4, 2], [6, 44, 22, 2], // in from the cell hall
  [26, 33, 2, 12], [6, 33, 22, 2], [6, 22, 2, 12], [6, 22, 19, 2], [16, 12, 2, 11], [16, 12, 24, 2], // up to control
  [6, 45, 2, 8], [6, 52, 17, 2], [21, 52, 2, 9], [14, 59, 9, 2], [15, 60, 2, 5], // down to power
  [11, 26, 13, 5], [18, 24, 2, 2], [13, 31, 2, 2], // boiler room, a short cut
  [10, 37, 13, 5], [20, 35, 2, 2], [12, 42, 2, 2], // pump room
  [10, 48, 9, 2], [15, 46, 2, 2], [11, 50, 2, 2], // store
  [20, 15, 6, 5], [18, 17, 2, 2], // cable room
]) room(S.TUNNELS, x, y, w, h);
prop("boiler", 14, 27, 3, 2); prop("boiler", 20, 27, 3, 2); prop("barrel", 11, 26, 1, 1); prop("barrel", 11, 30, 1, 1); prop("panel", 23, 30, 1, 1);
prop("pump", 11, 38, 2, 2); prop("pump", 15, 38, 2, 2); prop("pump", 18, 40, 2, 2); prop("panel", 22, 37, 1, 2);
prop("shelf", 17, 48, 2, 1); prop("crate", 10, 48, 1, 1); prop("rack", 21, 15, 4, 1); prop("rack", 21, 19, 4, 1); prop("barrel", 25, 17, 1, 1);
heatFloor(9, 33, 4, 2); heatFloor(15, 33, 5, 2); heatFloor(9, 22, 5, 2); heatFloor(16, 14, 2, 3); heatFloor(22, 12, 5, 2);
heatFloor(9, 52, 5, 2); heatFloor(16, 52, 4, 2); heatFloor(16, 59, 4, 2);

// ---- Power plant -----------------------------------------------------------
room(S.POWER, 6, 65, 22, 20);
prop("reactor", 14, 71, 7, 7);
for (const x of [7, 22]) for (const y of [67, 79]) prop("pool", x, y, 5, 4, true);
prop("turbine", 18, 67, 3, 2); prop("turbine", 13, 81, 4, 2); prop("turbine", 18, 81, 3, 2); prop("panel", 27, 75, 1, 3); prop("panel", 6, 77, 1, 1); prop("barrel", 13, 67, 1, 1); prop("rack", 23, 65, 4, 1);
room(S.POWER, 28, 72, 4, 2); // to the yard
room(S.POWER, 1, 74, 5, 2); // the sea drain
heatFloor(8, 73, 3, 3);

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
  { kind: "sector", x: 116, y: 51, w: 2, h: 1, sector: S.CANTEEN },
  { kind: "sector", x: 117, y: 72, w: 2, h: 1, sector: S.MEDBAY },
  { kind: "staff", x: 102, y: 79, w: 1, h: 2, sector: S.MEDBAY },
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
export const DONKEY = { x: 91.8, y: 76 };
export const START = { x: 44.5, y: 40.5, n: 0 };
START.n = cells.findIndex((c) => Math.abs(c.x - 44) < 1 && c.y === 39) + 1;

// Robot guards walk these loops. Some of them open staff doors as they pass.
export const PATROLS: [number, number][][] = [
  [[33, 32], [96, 32], [96, 44], [72, 44], [71, 33]],
  [[96, 56], [33, 56], [33, 45], [60, 45], [60, 55]],
  [[65, 48], [65, 57], [60, 38], [71, 37]],
  [[65, 33], [65, 21], [54, 18], [58, 12], [66, 18], [65, 21]],
  [[41, 19], [50, 19], [46, 11], [41, 11]],
  [[70, 22], [70, 11], [74, 12], [73, 18]],
  [[87, 7], [90, 9], [107, 9], [117, 11], [117, 20], [101, 18], [89, 18]],
  [[112, 17], [112, 32], [120, 32], [112, 32]],
  [[103, 29], [125, 29], [125, 46], [103, 47]],
  [[119, 38], [103, 36], [96, 37], [103, 36], [113, 36]],
  [[43, 72], [66, 68], [66, 78], [94, 80], [66, 78], [44, 78]],
  [[62, 75], [54, 77], [37, 79], [48, 72]],
  [[41, 79], [41, 88], [42, 79]],
  [[86, 77], [76, 77], [76, 69], [86, 70], [92, 71]],
  [[7, 65], [26, 71], [26, 78], [7, 78]],
  [[25, 72], [35, 72], [35, 70], [34, 73]],
  [[8, 45], [25, 45]],
  [[109, 58], [125, 61], [125, 65], [109, 69]],
  [[117, 77], [105, 79], [96, 80], [105, 79], [117, 82], [126, 82]],
  [[30, 18], [37, 22], [44, 20], [37, 22]],
  [[21, 38], [21, 34], [14, 34], [13, 30], [19, 30]],
];

export type Cam = { x: number; y: number; dir: number; amp: number; period: number; range: number; fov: number };
const cam = (x: number, y: number, deg: number, amp = 40, period = 7, range = 10): Cam =>
  ({ x, y, dir: (deg * Math.PI) / 180, amp: (amp * Math.PI) / 180, period, range, fov: 0.75 });
export const CAMERAS: Cam[] = [
  cam(32.3, 34.6, -20), cam(97.7, 31.3, 160), cam(32.3, 54.3, 20), cam(97.7, 57.6, 200),
  cam(59.3, 46.5, 60, 50, 9), cam(72.7, 42.3, 240, 50, 8),
  cam(53.3, 9.4, 50), cam(67.7, 23.6, 225), cam(69.3, 23.6, -60, 25, 6), cam(40.3, 23.6, -50),
  cam(90.5, 5.3, 80), cam(118.7, 22.6, 215), cam(101, 5.3, 90, 50, 8),
  cam(102.3, 28.3, 45), cam(126.7, 48.6, 235, 35, 8), cam(126.7, 34.3, 170, 35, 6), cam(102.3, 48.6, -45),
  cam(39.3, 84.6, -45, 35, 6), cam(97.7, 66.3, 160), cam(59.5, 72.4, 90, 60, 8), cam(105.7, 50.3, 95, 8, 9),
  cam(127.7, 54.4, 150, 35, 7), cam(108.3, 70.6, -45, 40, 8), cam(127.7, 84.6, 215, 40, 7), cam(108.3, 74.3, 40, 30, 6),
  cam(23.7, 26.3, 130, 35, 6), cam(10.3, 41.6, -40, 35, 7),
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

/** Spare cans lying about. Walk over one to pick it up. */
export const PICKUPS = [
  { x: 36.5, y: 18.5 }, { x: 21.5, y: 41.5 }, { x: 124.5, y: 57.5 }, { x: 103.5, y: 40.5 }, { x: 62.5, y: 70.5 }, { x: 107.5, y: 21.5 },
];

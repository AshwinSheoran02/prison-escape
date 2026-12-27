// The whole prison on one level. One tile is one metre. Change a number here and
// the rules, both views and the route solver all follow.
//
// The plan is a cross. The cell block sits in the middle with a door on each side:
// canteen west, control room north, workshop east, yard south. Every way out is one
// room further on. Security rises with each room, so the start is safe to explore.

export const W = 66;
export const H = 56;

export const T = { SOLID: 0, FLOOR: 1, TALL: 2, LOW: 3 } as const; // LOW blocks walking but not sight

export const SECTORS = [
  "Outside", "Cell block", "Control room", "Landing pad", "Workshop", "Yard", "Sewer", "Canteen", "Dock", "Front gate",
] as const;
export const S = { OUT: 0, CELLS: 1, CONTROL: 2, PAD: 3, WORKSHOP: 4, YARD: 5, SEWER: 6, CANTEEN: 7, DOCK: 8, GATE: 9 } as const;
/** How strict each area is, from 1 (nobody minds you) to 4. */
export const LEVEL = [1, 1, 3, 4, 2, 2, 3, 2, 4, 4];
export const LEVEL_NAME = ["", "Safe", "Low", "Medium", "High"];
/** How fast suspicion grows, by level. In the cell block nobody cares. */
export const STRICT = [0, 0, 0.25, 0.4, 0.9];
/** Short names for the map, with the middle of each area. */
export const LABELS: [string, number, number][] = [
  ["CELLS", 33, 25], ["CONTROL", 34, 8.5], ["PAD", 52, 8], ["WORKSHOP", 55, 24.5], ["YARD", 33, 41], ["SEWER", 12, 41], ["CANTEEN", 11.5, 24.5], ["DOCK", 54.5, 41], ["GATE", 34, 50],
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

// ---- Cell block: twelve cells round one hall. The safe start ----------------
room(S.CELLS, 23, 22, 20, 6);
for (const [back, front] of [[18, 21], [31, 28]]) for (let i = 0; i < 7; i++) {
  if (i === 3) continue; // the middle slot is a way out of the block
  const x = 23 + i * 3, top = back === 18 ? 18 : 29;
  room(S.CELLS, x, top, 2, 3); room(S.CELLS, x, front, 1, 1);
  prop("bed", x + 1, top === 18 ? 18 : 30, 1, 2, true);
  cells.push({ x, y: top, n: cells.length + 1 });
}
prop("table", 27, 24, 2, 2, true); prop("table", 37, 24, 2, 2, true);

// ---- Canteen (west) ----
room(S.CELLS, 21, 24, 2, 2); room(S.CANTEEN, 19, 24, 2, 2);
room(S.CANTEEN, 4, 17, 15, 15);
prop("counter", 5, 19, 7, 1, true); prop("cabinet", 5, 17, 6, 1); prop("vending", 15, 17, 2, 1);
for (const y of [23, 27]) for (const x of [6, 13]) prop("table", x, y, 3, 1, true);

// ---- Control room (north) ----
room(S.CELLS, 32, 17, 2, 5); room(S.CONTROL, 32, 14, 2, 3);
room(S.CONTROL, 24, 4, 20, 10);
prop("screens", 27, 4, 12, 1, true); prop("holo", 32, 8, 3, 3, true);
prop("desk", 27, 7, 3, 1, true); prop("desk", 37, 7, 3, 1, true);
prop("rack", 27, 11, 3, 1); prop("rack", 37, 11, 3, 1);

// ---- Workshop (east) ----
room(S.CELLS, 43, 24, 2, 2); room(S.WORKSHOP, 45, 24, 2, 2);
room(S.WORKSHOP, 47, 17, 16, 15);
prop("belt", 50, 20, 10, 1, true); prop("belt", 50, 28, 10, 1, true);
for (const x of [52, 57]) { prop("arm", x, 21, 1, 1, true); prop("arm", x, 27, 1, 1, true); }
prop("press", 48, 17, 3, 2); prop("crate", 54, 24, 2, 2); prop("crate", 61, 26, 2, 2);

// ---- Yard (south) ----
room(S.CELLS, 32, 28, 2, 5); room(S.YARD, 32, 33, 2, 3);
room(S.YARD, 23, 36, 21, 10);
prop("fence", 23, 40, 4, 1, true); prop("fence", 28, 36, 1, 3, true); prop("hay", 23, 36, 1, 1); // the donkey's pen
prop("hoop", 43, 37, 1, 1, true); prop("weights", 24, 43, 2, 1, true); prop("weights", 28, 43, 2, 1, true); prop("table", 38, 43, 2, 2, true);

// ---- Front gate, past the yard ----
room(S.GATE, 32, 46, 4, 8);
prop("booth", 36, 50, 2, 2); room(S.GATE, 31, 50, 1, 2);

// ---- Sewer, below the canteen ----
room(S.CANTEEN, 10, 32, 2, 2); room(S.SEWER, 10, 34, 2, 2);
room(S.SEWER, 4, 36, 16, 10); room(S.SEWER, 20, 40, 3, 2); room(S.SEWER, 1, 40, 3, 2);
prop("pump", 8, 38, 2, 2); prop("pump", 14, 38, 2, 2); prop("pump", 11, 43, 2, 2); prop("panel", 17, 36, 2, 1);
heatFloor(5, 36, 2, 10);

// ---- Landing pad, off the control room and the workshop ----
room(S.CONTROL, 44, 8, 2, 2); room(S.PAD, 46, 8, 1, 2); room(S.WORKSHOP, 55, 15, 2, 2); room(S.PAD, 55, 13, 2, 2);
room(S.PAD, 47, 3, 16, 10);
prop("container", 50, 7, 2, 4); prop("tank", 47, 3, 2, 2); prop("crate", 53, 11, 1, 2);

// ---- Dock, below the workshop ----
room(S.WORKSHOP, 55, 32, 2, 2); room(S.DOCK, 55, 34, 2, 2);
room(S.DOCK, 47, 36, 16, 10); room(S.DOCK, 44, 40, 3, 2);
prop("container", 49, 37, 2, 4); prop("container", 52, 43, 5, 2); prop("crate", 57, 39, 2, 1); prop("forklift", 52, 38, 2, 1, true);

/** Edges that open on the sea, so no wall is drawn there. */
export const GAPS = [{ x: 63, y: 39, w: 1, h: 5 }, { x: 32, y: 54, w: 4, h: 1 }, { x: 0, y: 40, w: 1, h: 2 }];

export type Door = { kind: "staff" | "sector" | "tide"; x: number; y: number; w: number; h: number; sector: number };
export const doors: Door[] = [
  { kind: "sector", x: 20, y: 24, w: 1, h: 2, sector: S.CANTEEN },
  { kind: "sector", x: 32, y: 15, w: 2, h: 1, sector: S.CONTROL },
  { kind: "sector", x: 45, y: 24, w: 1, h: 2, sector: S.WORKSHOP },
  { kind: "sector", x: 32, y: 34, w: 2, h: 1, sector: S.YARD },
  { kind: "sector", x: 10, y: 33, w: 2, h: 1, sector: S.SEWER },
  { kind: "sector", x: 21, y: 40, w: 1, h: 2, sector: S.SEWER },
  { kind: "sector", x: 55, y: 14, w: 2, h: 1, sector: S.PAD },
  { kind: "sector", x: 55, y: 33, w: 2, h: 1, sector: S.DOCK },
  { kind: "sector", x: 45, y: 40, w: 1, h: 2, sector: S.DOCK },
  { kind: "staff", x: 45, y: 8, w: 1, h: 2, sector: S.PAD },
  { kind: "staff", x: 32, y: 47, w: 4, h: 1, sector: S.GATE },
  { kind: "tide", x: 3, y: 40, w: 1, h: 2, sector: S.SEWER },
];

export const EXITS = ["gate", "boat", "drain", "drone"] as const;
export type Exit = (typeof EXITS)[number];
export const EXIT_NAME: Record<Exit, string> = { gate: "Front gate", boat: "Supply boat", drain: "Sea drain", drone: "Cargo drone" };
export const EXIT_AREA: Record<Exit, { x: number; y: number; w: number; h: number }> = {
  gate: { x: 32, y: 52, w: 4, h: 2 },
  boat: { x: 60, y: 39, w: 3, h: 5 },
  drain: { x: 1, y: 40, w: 2, h: 2 },
  drone: { x: 57, y: 5, w: 5, h: 5 },
};

export const CONSOLE = { x: 41.5, y: 5.5 }; // cuts the cameras
export const BEACON = { x: 53.5, y: 4 }; // calls the cargo drone
export const DONKEY = { x: 25.8, y: 37.6 };
export const START = { x: 29.5, y: 19.5, n: 3 };
export const DRONE_HOME = [{ x: 48.5, y: 6.5 }, { x: 48.5, y: 8.5 }];

// Robot guards walk these loops. None of them enters the cell block. The one at the
// gate and the one between control room and pad open staff doors as they pass.
export const PATROLS: [number, number][][] = [
  [[5, 21], [17, 21], [17, 30], [5, 30]],
  [[41, 42], [41, 40], [35, 40], [35, 42]],
  [[48, 23], [61, 23], [61, 31], [48, 31]],
  [[25, 6], [25, 12], [42, 12], [42, 9], [48, 9], [42, 9], [42, 6]],
  [[17, 44], [17, 37], [12, 37], [12, 41]],
  [[34, 44], [34, 51], [33, 44]],
  [[48, 42], [51, 41], [61, 41], [60, 45], [48, 45]],
  [[52, 37], [61, 37], [55, 41]],
  [[53, 9], [55, 4], [62, 4], [62, 11], [55, 11]],
];

export type Cam = { x: number; y: number; dir: number; amp: number; period: number; range: number; fov: number };
const cam = (x: number, y: number, deg: number, amp = 40, period = 8, range = 7.5): Cam =>
  ({ x, y, dir: (deg * Math.PI) / 180, amp: (amp * Math.PI) / 180, period, range, fov: 0.7 });
export const CAMERAS: Cam[] = [
  cam(62.7, 17.3, 135), // workshop
  cam(24.3, 13.7, -45), cam(43.7, 13.7, 225, 35), // control room
  cam(19.7, 45.7, 225, 35), // sewer
  cam(62.7, 45.7, 225, 40, 7, 9), cam(47.3, 36.3, 45, 40, 7, 9), // dock
  cam(62.7, 12.7, 225, 40, 7, 9), cam(56, 3.3, 90, 50, 7, 9), // landing pad
  cam(35.7, 48.6, 120, 30, 6), // gate
];

/** One searchlight glides along the yard wall by the gate. */
export function searchlights(t: number) { return [{ x: 34 + 7.5 * Math.sin(t * 0.55), y: 43.2 + 1.3 * Math.sin(t * 0.8), r: 2 }]; }

/** Spare cans lying about. Walk over one to pick it up. */
export const PICKUPS = [{ x: 30.5, y: 24.5 }, { x: 8.5, y: 21 }, { x: 60.5, y: 25 }, { x: 40.5, y: 41.5 }, { x: 25.5, y: 8.5 }];

/** The other prisoners: where they are, which way they face (degrees) and what they do. */
export type Act = "sleep" | "sit" | "pushup" | "pace" | "wave" | "chat" | "eat" | "lift" | "dribble" | "cheer" | "stretch" | "sweep" | "pet";
export const INMATES: { x: number; y: number; dir: number; act: Act }[] = [
  { x: 24.5, y: 19.75, dir: 90, act: "sleep" }, { x: 26.5, y: 20, dir: 90, act: "pushup" }, { x: 35.5, y: 20.3, dir: 90, act: "wave" }, { x: 39.35, y: 19, dir: 180, act: "sit" }, { x: 41.4, y: 20, dir: 90, act: "stretch" },
  { x: 24.35, y: 31, dir: 180, act: "sit" }, { x: 26.5, y: 29.6, dir: 270, act: "wave" }, { x: 30.5, y: 30.25, dir: 270, act: "sleep" }, { x: 35.5, y: 30.2, dir: 90, act: "pace" }, { x: 38.5, y: 30.2, dir: 100, act: "stretch" }, { x: 41.5, y: 30, dir: 90, act: "pushup" },
  { x: 26.6, y: 25, dir: 0, act: "sit" }, { x: 29.4, y: 25, dir: 180, act: "sit" }, { x: 36.5, y: 23.2, dir: 20, act: "chat" }, { x: 38, y: 23, dir: 160, act: "chat" }, { x: 40.7, y: 26.6, dir: 180, act: "sweep" },
  { x: 7, y: 24.4, dir: 270, act: "eat" }, { x: 8.2, y: 22.6, dir: 90, act: "eat" }, { x: 14, y: 24.4, dir: 270, act: "eat" }, { x: 15, y: 28.4, dir: 270, act: "eat" }, { x: 7.4, y: 28.4, dir: 270, act: "eat" }, { x: 9.5, y: 20.5, dir: 270, act: "chat" },
  { x: 40.6, y: 37.8, dir: 0, act: "dribble" }, { x: 38.6, y: 39, dir: 340, act: "cheer" }, { x: 25, y: 42.7, dir: 90, act: "lift" }, { x: 29, y: 42.7, dir: 90, act: "lift" }, { x: 35.5, y: 37.2, dir: 30, act: "chat" }, { x: 36.9, y: 37.6, dir: 200, act: "chat" }, { x: 27.1, y: 38.4, dir: 200, act: "pet" },
];

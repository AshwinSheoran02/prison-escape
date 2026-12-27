// One city night. Every tile knows how high its ground is, and that is all the
// rules need: roofs, alleys, cars and water towers are the same thing to a jumper.
export const W = 84, H = 64;
export type Building = { x: number; y: number; w: number; h: number; z: number };
const b = (x: number, y: number, w: number, h: number, z: number): Building => ({ x, y, w, h, z });
/** Nine blocks, cut up by alleys. Heights step up and down so there is always a next roof. */
export const BUILDINGS: Building[] = [
  b(2, 2, 10, 9, 8), b(15, 2, 11, 9, 6), b(2, 14, 10, 6, 5), b(15, 14, 11, 6, 4),
  b(32, 2, 8, 18, 7), b(43, 2, 13, 8, 5), b(43, 13, 13, 7, 6),
  b(62, 2, 9, 10, 6), b(74, 2, 8, 18, 10), b(62, 15, 9, 5, 4),
  b(2, 26, 9, 16, 6), b(14, 26, 12, 7, 4), b(14, 36, 12, 6, 8),
  b(36, 31, 13, 8, 7), b(49, 32, 6, 6, 15), // the church and its tower
  b(62, 26, 8, 7, 5), b(73, 26, 9, 7, 7), b(62, 36, 20, 6, 4),
  b(2, 48, 11, 14, 9), b(16, 48, 10, 6, 5), b(16, 57, 10, 5, 6),
  b(32, 48, 11, 6, 4), b(46, 48, 10, 6, 6), b(32, 57, 24, 5, 8),
  b(62, 48, 8, 14, 7), b(73, 48, 9, 6, 5), b(73, 57, 9, 5, 9),
];
export const TOWER = BUILDINGS[14], CHURCH = BUILDINGS[13];
export type PropKind = "tank" | "shed" | "vent" | "chimney" | "car" | "bin" | "bench" | "tree" | "billboard" | "crate";
export type Prop = { kind: PropKind; x: number; y: number; w: number; h: number; z: number; top: number };
export const height = new Float32Array(W * H);
export const at = (x: number, y: number) => Math.floor(y) * W + Math.floor(x);
for (const o of BUILDINGS) for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) height[at(i, j)] = o.z;
export const props: Prop[] = [];
const put = (kind: PropKind, x: number, y: number, w: number, h: number, tall: number) => {
  const z = height[at(x, y)]; props.push({ kind, x, y, w, h, z, top: z + tall });
  if (tall) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) height[at(i, j)] = z + tall;
};
// Roofs
for (const [x, y] of [[3, 3], [22, 3], [34, 4], [78, 4], [4, 36], [21, 37], [4, 57], [51, 58], [77, 59], [66, 56]]) put("tank", x, y, 3, 3, 4);
for (const [x, y] of [[16, 8], [35, 15], [52, 3], [63, 3], [3, 28], [75, 27], [8, 50], [33, 58], [47, 49]]) put("shed", x, y, 3, 2, 2.3);
for (const [x, y] of [[8, 7], [19, 16], [45, 6], [47, 16], [53, 17], [64, 17], [18, 29], [23, 31], [66, 28], [79, 31], [66, 38], [74, 39], [79, 37], [19, 51], [18, 59], [35, 50], [40, 52], [43, 59], [64, 50], [75, 50], [5, 16]]) put("vent", x, y, 2, 1, 0.9);
for (const [x, y] of [[10, 3], [15, 3], [38, 18], [44, 14], [70, 10], [9, 40], [15, 41], [25, 53], [55, 53], [69, 61], [73, 61]]) put("chimney", x, y, 1, 1, 1.4);
for (const [x, y] of [[17, 14], [67, 41], [36, 48]]) put("billboard", x, y, 6, 1, 0);
// Streets and alleys
for (const [x, y] of [[8, 21], [18, 24], [66, 21], [76, 24], [10, 43], [40, 46], [68, 43], [78, 46]]) put("car", x, y, 4, 2, 1.3);
for (const [x, y] of [[27, 6], [30, 33], [27, 52], [57, 9], [60, 30], [57, 55]]) put("car", x, y, 2, 4, 1.3);
for (const [x, y] of [[12, 4], [14, 12], [41, 5], [44, 11], [72, 8], [64, 13], [12, 34], [20, 34], [71, 28], [76, 34], [14, 55], [44, 50], [39, 55], [71, 52]]) put("bin", x, y, 1, 1, 1.2);
for (const [x, y] of [[33, 28], [46, 28], [33, 40], [44, 40], [53, 28]]) put("bench", x, y, 2, 1, 0.5);
for (const [x, y] of [[33, 30], [38, 28], [33, 36], [38, 40], [50, 40], [54, 30], [54, 40]]) put("tree", x, y, 1, 1, 0);

/** Cables strung across the streets, high enough to swing under: two ends, and the hook in the middle. */
export const CABLES: [number, number, number, number, number][] = [
  [26, 7, 32, 7, 11], [26, 17, 32, 17, 11], [26, 30, 32, 30, 10.5], [26, 39, 32, 39, 11], [26, 52, 32, 52, 10.5], [26, 60, 32, 60, 11],
  [56, 7, 62, 7, 11], [56, 17, 62, 17, 11], [56, 30, 62, 30, 11], [56, 39, 62, 39, 10.5], [56, 52, 62, 52, 11], [56, 60, 62, 60, 11],
  [6, 20, 6, 26, 11], [19, 20, 19, 26, 10.5], [38, 20, 38, 26, 11], [49, 20, 49, 26, 11], [67, 20, 67, 26, 10.5], [77, 20, 77, 26, 12],
  [7, 42, 7, 48, 11], [19, 42, 19, 48, 11], [38, 42, 38, 48, 10.5], [50, 42, 50, 48, 11], [66, 42, 66, 48, 11], [77, 42, 77, 48, 10.5],
];
/** Street lamps. */
export const LAMPS: [number, number][] = [[27, 13], [31, 20], [57, 14], [61, 20], [27, 25], [31, 42], [61, 26], [57, 42], [27, 48], [31, 55], [57, 48], [61, 55]];
export type Hook = { x: number; y: number; z: number; free: boolean };
/** Everything the wire can bite: cables, water towers, and the edge of every roof. */
export const HOOKS: Hook[] = [
  ...CABLES.map(([a, c, d, e, z]) => ({ x: (a + d) / 2, y: (c + e) / 2, z: z - 0.3, free: true })),
  ...props.filter((p) => p.kind === "tank").map((p) => ({ x: p.x + 1.5, y: p.y + 1.5, z: p.top + 0.6, free: false })),
  ...BUILDINGS.flatMap((o) => { const out: Hook[] = [], nx = Math.max(1, Math.round(o.w / 4)), ny = Math.max(1, Math.round(o.h / 4)); for (let i = 0; i < nx; i++) for (const y of [o.y, o.y + o.h]) out.push({ x: o.x + ((i + 0.5) * o.w) / nx, y, z: o.z, free: false }); for (let i = 0; i < ny; i++) for (const x of [o.x, o.x + o.w]) out.push({ x, y: o.y + ((i + 0.5) * o.h) / ny, z: o.z, free: false }); return out; }),
];

export const START = { x: 20.5, y: 9.5 };
export type Kind = "thug" | "heavy" | "gun" | "boss";
export type Post = { x: number; y: number; to?: [number, number]; kind?: Kind };
export type JobKind = "mugging" | "bomb" | "hostage" | "car" | "machine";
export type Job = { kind: JobKind; name: string; brief: string; done: string; x: number; y: number; time: number; men: Post[] };
/** Five calls in one night. Each asks for something different. */
export const JOBS: Job[] = [
  { kind: "mugging", name: "Mugging", brief: "A woman is cornered on the street", done: "Mina gets home tonight", x: 45.5, y: 25.4, time: 90, men: [{ x: 43.8, y: 24.2 }, { x: 47.2, y: 24 }] },
  { kind: "bomb", name: "Bomb", brief: "Follow the ticking and stop it", done: "The ticking stops", x: 71.5, y: 30.5, time: 80, men: [{ x: 71.5, y: 27, to: [71.5, 24.5] }, { x: 71.5, y: 34.5, to: [66, 34.5] }, { x: 68, y: 34.4, kind: "heavy" }] },
  { kind: "hostage", name: "Hostage", brief: "They will hurt him if they hear you coming", done: "Dr. Rao is safe", x: 41.5, y: 60.5, time: 110, men: [{ x: 37.5, y: 58.5, to: [37.5, 61] }, { x: 46.5, y: 60.5, to: [50, 60.5] }, { x: 44.5, y: 58.6, kind: "gun" }, { x: 39, y: 60.5, kind: "heavy" }] },
  { kind: "car", name: "Getaway", brief: "She is in the car. Throw your line to its roof with E", done: "The car is stopped", x: 29, y: 30, time: 130, men: [] },
  { kind: "machine", name: "The Silence", brief: "A machine on the church drowns out the city. Go by memory", done: "The city can be heard again", x: 41, y: 35, time: 200, men: [{ x: 38.5, y: 33.5 }, { x: 46, y: 33 }, { x: 46, y: 37.5, kind: "heavy" }, { x: 41.5, y: 37.3, kind: "boss" }] },
];
/** Others walk the streets all night. */
export const STREET: Post[] = [{ x: 28.5, y: 3, to: [28.5, 14] }, { x: 13.5, y: 25, to: [13.5, 34] }, { x: 64, y: 45.5, to: [78, 45.5] }, { x: 27, y: 56, to: [27, 58.5] }];
/** The getaway car drives round these corners. */
export const LOOP: [number, number][] = [[29, 23.4], [59, 23.4], [59, 44.6], [29, 44.6]];
export const BELL = { every: 30, first: 14, x: TOWER.x + 3, y: TOWER.y + 3, z: 14 };

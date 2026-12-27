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
for (const [x, y] of [[8, 21], [18, 24], [36, 21], [48, 24], [66, 21], [76, 24], [10, 43], [40, 46], [51, 43], [68, 43], [78, 46]]) put("car", x, y, 4, 2, 1.3);
for (const [x, y] of [[27, 6], [30, 33], [27, 52], [57, 9], [60, 30], [57, 55]]) put("car", x, y, 2, 4, 1.3);
for (const [x, y] of [[12, 4], [14, 12], [41, 5], [44, 11], [72, 8], [64, 13], [12, 34], [20, 34], [71, 28], [76, 34], [14, 55], [44, 50], [39, 55], [71, 52]]) put("bin", x, y, 1, 1, 1.2);
for (const [x, y] of [[33, 28], [46, 28], [33, 40], [44, 40], [53, 28]]) put("bench", x, y, 2, 1, 0.5);
for (const [x, y] of [[33, 30], [38, 28], [33, 36], [38, 40], [50, 40], [54, 30], [54, 40]]) put("tree", x, y, 1, 1, 0);

/** Things the club's line can hook: x, y and how high. */
export const HOOKS: [number, number, number][] = [
  ...props.filter((p) => p.kind === "tank").map((p) => [p.x + 1.5, p.y + 1.5, p.top] as [number, number, number]),
  ...props.filter((p) => p.kind === "shed").map((p) => [p.x + 1.5, p.y + 1, p.top] as [number, number, number]),
  [TOWER.x + 1, TOWER.y + 1, 15], [TOWER.x + 5, TOWER.y + 5, 15], [CHURCH.x + 1, CHURCH.y + 4, 7],
];
/** Street lamps are hooks too: they throw you upwards. */
export const LAMPS: [number, number][] = [[27, 13], [31, 20], [57, 14], [61, 20], [27, 25], [31, 42], [61, 26], [57, 42], [27, 48], [31, 55], [57, 48], [61, 55], [12, 20.6], [44, 20.6], [70, 25.4], [8, 47.4], [38, 42.6], [70, 47.4]];
for (const [x, y] of LAMPS) HOOKS.push([x, y, 5]);

export const START = { x: 20.5, y: 9.5 };
export type Post = { x: number; y: number; to?: [number, number]; gun?: boolean };
/** Three people are calling. Each is held by more men than the last. */
export const CALLS = [
  { x: 49.5, y: 8.5, name: "Mina", men: [{ x: 45.5, y: 4.5, to: [50.5, 4.5] }, { x: 52.5, y: 8.5, to: [46.5, 8.5] }] as Post[] },
  { x: 71.5, y: 31.5, name: "Old Joe", men: [{ x: 71.5, y: 26.5, to: [71.5, 24.5] }, { x: 71.5, y: 34.5, to: [66, 34.5] }, { x: 63.5, y: 31.5, to: [68.5, 31.5], gun: true }] as Post[] },
  { x: 41.5, y: 60.5, name: "Dr. Rao", men: [{ x: 37.5, y: 58.5, to: [37.5, 61] }, { x: 46.5, y: 60.5, to: [50, 60.5] }, { x: 44.5, y: 55.5, to: [54, 55.5] }, { x: 48.5, y: 58.5, gun: true }] as Post[] },
];
/** Others walk the streets between them. */
export const STREET: Post[] = [
  { x: 28.5, y: 3, to: [28.5, 18] }, { x: 34, y: 23, to: [54, 23] }, { x: 59, y: 26, to: [59, 40] }, { x: 34, y: 44.5, to: [49.5, 44.5] }, { x: 13.5, y: 25, to: [13.5, 34] }, { x: 64, y: 44.5, to: [78, 44.5] }, { x: 28.5, y: 56, to: [28.5, 44] },
];
export const BELL = { every: 24, first: 9, x: TOWER.x + 3, y: TOWER.y + 3, z: 14 };

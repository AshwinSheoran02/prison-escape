// Builds models out of simple shapes. Shapes that share a surface are merged, so
// a whole room of furniture is only a handful of draw calls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { surfaceMaterial, type SurfaceName } from "./effects.ts";

export type Skin = SurfaceName | "glow";
const cache = new Map<Skin, THREE.Material>();
export function skin(name: Skin): THREE.Material {
  let m = cache.get(name);
  if (!m) {
    if (name === "glow") m = new THREE.MeshBasicMaterial({ vertexColors: true });
    else if (name === "glass") m = surfaceMaterial(name, { transparent: true, opacity: 0.38, depthWrite: false });
    else m = surfaceMaterial(name);
    cache.set(name, m);
  }
  return m;
}
/** A colour bright enough for the bloom to pick up. */
export const neon = (c: string, k = 2.4) => new THREE.Color(c).multiplyScalar(k);

export const ball = (r: number, sx = 1, sy = 1, sz = 1, n = 18) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(sx, sy, sz);
export const cyl = (top: number, bottom: number, h: number, n = 16) => new THREE.CylinderGeometry(top, bottom, h, n);
export const pill = (r: number, len: number, n = 12) => new THREE.CapsuleGeometry(r, len, 5, n);
export const ring = (r: number, t: number, n = 24) => new THREE.TorusGeometry(r, t, 8, n);
const plain = new THREE.BoxGeometry(1, 1, 1);

const spin = new THREE.Matrix4(), turn = new THREE.Euler(), white = new THREE.Color();
export class Kit {
  private parts = new Map<Skin, THREE.BufferGeometry[]>();
  private at = new THREE.Matrix4();
  /** Everything added next is placed here, turned by ry. */
  place(x: number, y: number, z: number, ry = 0) { this.at.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(s: Skin, color: string, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    g.applyMatrix4(spin.makeRotationFromEuler(turn.set(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(this.at);
    white.set(color);
    if (s === "glow") white.multiplyScalar(2.2);
    const n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) white.toArray(a, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    if (!this.parts.has(s)) this.parts.set(s, []);
    this.parts.get(s)!.push(g);
    return this;
  }
  /** A box standing on y. */
  box(s: Skin, color: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) {
    return this.add(s, color, plain.clone().scale(w, h, d), x, y + h / 2, z, 0, ry);
  }
  /** A box with softened edges, which catch the light. */
  block(s: Skin, color: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.05, ry = 0) {
    return this.add(s, color, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), x, y + h / 2, z, 0, ry);
  }
  /** A round bar between two points. */
  bar(s: Skin, color: string, a: [number, number, number], b: [number, number, number], r: number, n = 8) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p);
    const g = cyl(r, r, d.length(), n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return this.add(s, color, g, ...p.add(q).multiplyScalar(0.5).toArray());
  }
  build() {
    const out = new THREE.Group();
    for (const [s, list] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(list), skin(s));
      m.castShadow = s !== "glow" && s !== "glass"; m.receiveShadow = s !== "glow";
      out.add(m);
    }
    return out;
  }
}
/** One kit per square of the map, so what is off screen is skipped. */
export class Chunks {
  private kits = new Map<string, Kit>();
  constructor(private size = 22) {}
  at(x: number, z: number, ry = 0, y = 0) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    if (!this.kits.has(key)) this.kits.set(key, new Kit());
    return this.kits.get(key)!.place(x, y, z, ry);
  }
  build() { const g = new THREE.Group(); for (const k of this.kits.values()) g.add(...k.build().children); return g; }
}

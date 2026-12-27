// Builds models out of simple shapes. Shapes that share a surface are merged, so
// a whole room of furniture is only a handful of draw calls.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { surfaceMaterial, toonMaterial, type SurfaceName } from "./effects.ts";

import { LOOK, tone } from "./look.ts";

export type Skin = SurfaceName | "glow";
// These keep their rough, bumpy surface. Everything else is flat cartoon paint.
const ROUGH = new Set<Skin>(["concrete", "ground", "glow", "glass"]);
const inkMat = new THREE.MeshBasicMaterial({ color: "#1a1f3d", side: THREE.BackSide });
const cache = new Map<Skin, THREE.Material>();
export function skin(name: Skin): THREE.Material {
  let m = cache.get(name);
  if (!m) {
    if (name === "glow") m = new THREE.MeshBasicMaterial({ vertexColors: true });
    else if (name === "glass") m = surfaceMaterial(name, { transparent: true, opacity: 0.38, depthWrite: false });
    else m = ROUGH.has(name) ? surfaceMaterial(name) : toonMaterial();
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
  private lines: THREE.BufferGeometry[] = [];
  private at = new THREE.Matrix4();
  /** `line` is the width of the dark outline; 0 leaves it out. */
  constructor(private line = 0.03) { if (LOOK) this.line = 0; }
  /** Everything added next is placed here, turned by ry. */
  place(x: number, y: number, z: number, ry = 0) { this.at.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(s: Skin, color: string, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute("uv");
    if (this.line && s !== "glow" && s !== "glass") {
      g.computeBoundingBox(); const b = g.boundingBox!, q = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      if (Math.max(q.x, q.y, q.z) > this.line * 5 && Math.min(q.x, q.y, q.z) > this.line * 1.3) {
        const o = g.clone(), l = this.line * 2;
        o.translate(-c.x, -c.y, -c.z).scale(1 + l / q.x, 1 + l / q.y, 1 + l / q.z).translate(c.x, c.y, c.z);
        this.lines.push(o.applyMatrix4(spin.makeRotationFromEuler(turn.set(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(this.at));
      }
    }
    g.applyMatrix4(spin.makeRotationFromEuler(turn.set(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(this.at);
    white.set(tone(color, s === "glow"));
    if (s === "glow") white.multiplyScalar(LOOK ? 1 : 2.2);
    const n = g.getAttribute("position").count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) white.toArray(a, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    const key = ROUGH.has(s) ? s : "paint";
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key)!.push(g);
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
    if (this.lines.length) out.add(new THREE.Mesh(mergeGeometries(this.lines), inkMat));
    return out;
  }
}
/** One kit per square of the map, so what is off screen is skipped. */
export class Chunks {
  private kits = new Map<string, Kit>();
  constructor(private size = 22, private line = 0.03) {}
  at(x: number, z: number, ry = 0, y = 0) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`;
    if (!this.kits.has(key)) this.kits.set(key, new Kit(this.line));
    return this.kits.get(key)!.place(x, y, z, ry);
  }
  build() { const g = new THREE.Group(); for (const k of this.kits.values()) g.add(...k.build().children); return g; }
}

// Beams, rings and sparks.
import * as THREE from "three";
import { beamMaterial } from "./effects.ts";

const TAU = Math.PI * 2;
/** Everything made of light: beams, rings, sparks. One mesh, refilled each frame. */
export class Light {
  /** Everything on the ground is drawn this high up. */
  base = 0;
  private max = 60000; n = 0;
  private pos = new Float32Array(this.max * 3); private tint = new Float32Array(this.max * 4); private band = new Float32Array(this.max);
  private geo = new THREE.BufferGeometry(); mesh: THREE.Mesh; right = new THREE.Vector3(1, 0, 0); up = new THREE.Vector3(0, 1, 0);
  constructor() {
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute("tint", new THREE.BufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute("band", new THREE.BufferAttribute(this.band, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, beamMaterial()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  v(x: number, y: number, z: number, c: THREE.Color, a: number, band = -1) {
    const i = this.n; if (i >= this.max) return; this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y + this.base; this.pos[i * 3 + 2] = z; this.tint[i * 4] = c.r; this.tint[i * 4 + 1] = c.g; this.tint[i * 4 + 2] = c.b; this.tint[i * 4 + 3] = a; this.band[i] = band;
  }
  /** A flat bar on the ground from p to q. */
  line(px: number, pz: number, qx: number, qz: number, w: number, c: THREE.Color, a: number, b = a, y = 0.05) {
    const l = Math.hypot(qx - px, qz - pz) || 1, nx = (-(qz - pz) / l) * w * 0.5, nz = ((qx - px) / l) * w * 0.5;
    this.v(px - nx, y, pz - nz, c, a); this.v(px + nx, y, pz + nz, c, a); this.v(qx + nx, y, qz + nz, c, b); this.v(px - nx, y, pz - nz, c, a); this.v(qx + nx, y, qz + nz, c, b); this.v(qx - nx, y, qz - nz, c, b);
  }
  hoop(x: number, z: number, r: number, w: number, c: THREE.Color, a: number, y = 0.06, n = 48, from = 0, to = TAU) {
    if (a <= 0.002) return;
    for (let i = 0; i < n; i++) {
      const p = from + ((to - from) * i) / n, q = from + ((to - from) * (i + 1)) / n, r0 = Math.max(0, r - w), cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
      // Bright outer edge that fades towards the middle
      this.v(x + cp * r0, y, z + sp * r0, c, 0); this.v(x + cp * r, y, z + sp * r, c, a); this.v(x + cq * r, y, z + sq * r, c, a);
      this.v(x + cp * r0, y, z + sp * r0, c, 0); this.v(x + cq * r, y, z + sq * r, c, a); this.v(x + cq * r0, y, z + sq * r0, c, 0);
    }
  }
  /** A soft round puff that always faces the camera. */
  puff(x: number, y: number, z: number, r: number, c: THREE.Color, a: number) {
    if (a <= 0.002) return; const R = this.right, U = this.up;
    for (let i = 0; i < 8; i++) { const p = (i / 8) * TAU, q = ((i + 1) / 8) * TAU, f = (t: number) => { const s = Math.cos(t) * r, u = Math.sin(t) * r; this.v(x + R.x * s + U.x * u, y + R.y * s + U.y * u, z + R.z * s + U.z * u, c, 0); }; this.v(x, y, z, c, a); f(p); f(q); }
  }
  /** Light leaving a lens and landing on the ground: a solid beam, its footprint and a bright rim. */
  beam(x: number, y: number, z: number, footX: number, footZ: number, pts: number[], c: THREE.Color, k: number) {
    const n = pts.length / 2, G = 0.045, far = (i: number) => Math.hypot(pts[i * 2] - x, pts[i * 2 + 1] - z);
    for (let i = 0; i < n - 1; i++) {
      const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3], fa = far(i), fb = far(i + 1);
      this.v(x, y, z, c, 0.5 * k, 0); this.v(ax, G, az, c, 0.05 * k, fa); this.v(bx, G, bz, c, 0.05 * k, fb);
      this.v(footX, G, footZ, c, 0.12 * k, 0); this.v(ax, G, az, c, 0.3 * k, fa); this.v(bx, G, bz, c, 0.3 * k, fb);
      this.line(ax, az, bx, bz, 0.09, c, 1.5 * k);
    }
    for (const i of [0, n - 1]) {
      const ax = pts[i * 2], az = pts[i * 2 + 1];
      this.v(x, y, z, c, 0.55 * k, 0); this.v(footX, G, footZ, c, 0.1 * k, y); this.v(ax, G, az, c, 0.1 * k, far(i));
      this.line(footX, footZ, ax, az, 0.07, c, 0.3 * k, 1.5 * k);
    }
    this.puff(x, y, z, 0.42, c, 1.1 * k);
  }
  spot(x: number, y: number, z: number, gx: number, gz: number, r: number, c: THREE.Color, k: number) {
    const pts: number[] = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU; pts.push(gx + Math.cos(a) * r, gz + Math.sin(a) * r); }
    for (let i = 0; i < 28; i++) { const [ax, az, bx, bz] = pts.slice(i * 2, i * 2 + 4); this.v(x, y, z, c, 0.22 * k, 0); this.v(ax, 0.05, az, c, 0.05 * k, 6); this.v(bx, 0.05, bz, c, 0.05 * k, 6); this.v(gx, 0.05, gz, c, 0.42 * k); this.v(ax, 0.05, az, c, 0.2 * k); this.v(bx, 0.05, bz, c, 0.2 * k); this.line(ax, az, bx, bz, 0.1, c, 1.2 * k); }
  }
  flush() { this.geo.setDrawRange(0, this.n); for (const k of ["position", "tint", "band"]) { const a = this.geo.attributes[k] as THREE.BufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } this.n = 0; }
}

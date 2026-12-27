import * as T from "three";
import { H, T as TILE, W, at, tiles } from "./map.ts";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CITY, ECHO, LOOK } from "./look.ts";

// The lighting and surfaces of the beach racing game, reworked for the prison:
// "Realistic effects": procedural noise, normal maps, roughness maps, ambient
// occlusion, soft shadows, subsurface scattering, planar reflection, caustics,
// fresnel rim light, emissive bloom and ACES tone mapping.
// Everything is generated at load time. No image files are used.

export const WATER_Y = -1.1;
export const LAND = { slope: 1.15, top: -0.04 };
// Signed distance to the shore in metres, baked once: negative on land. The land
// is whatever the prison stands on, so the sea runs in between its buildings.
const FIELD = { n: 440, x: (W - 220) / 2, z: (H - 220) / 2, size: 220 };
const coastField = (() => {
  const { n, x: x0, z: z0, size } = FIELD, px = size / n;
  const used = (i: number, j: number) => {
    const x = Math.floor(x0 + (i + 0.5) * px), z = Math.floor(z0 + (j + 0.5) * px);
    return x >= 0 && z >= 0 && x < W && z < H && tiles[at(x, z)] !== TILE.SOLID;
  };
  const sweep = (inside: boolean) => {
    const d = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = used(i, j) === inside ? 0 : 1e4;
    const a = px, b = px * 1.4142;
    const relax = (i: number, j: number, s: number) => {
      const k = j * n + i; let v = d[k];
      if (i - s >= 0 && i - s < n) v = Math.min(v, d[k - s] + a);
      if (j - s >= 0 && j - s < n) {
        v = Math.min(v, d[k - s * n] + a);
        if (i > 0) v = Math.min(v, d[k - s * n - 1] + b);
        if (i < n - 1) v = Math.min(v, d[k - s * n + 1] + b);
      }
      d[k] = v;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) relax(i, j, 1);
    for (let j = n - 1; j >= 0; j--) for (let i = n - 1; i >= 0; i--) relax(i, j, -1);
    return d;
  };
  const out = sweep(true), inn = sweep(false), f = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = x0 + i * px, z = z0 + j * px;
    const rough = (noise(x * 0.35 + 99, z * 0.35 + 99, 999, 999, 3) - 0.5) * 1.5 + (noise(x * 0.09 + 99, z * 0.09 + 99, 999, 999, 5) - 0.35) * 2.4;
    f[k] = out[k] > 0 ? out[k] - 2.6 - Math.max(-0.6, rough) : -inn[k] - 2.6;
  }
  return f;
})();
/** Distance to the sea in metres at a point on the ground, negative inland. */
export function coastDistance(x: number, z: number) {
  const { n, x: x0, z: z0, size } = FIELD,
    u = Math.max(0, Math.min(n - 1.001, ((x - x0) / size) * n - 0.5)),
    v = Math.max(0, Math.min(n - 1.001, ((z - z0) / size) * n - 0.5)),
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    f = (q: number, w: number) => coastField[w * n + q];
  return (
    (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) +
    (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b
  );
}
const coastTexture = (() => {
  const half = new Uint16Array(coastField.length);
  coastField.forEach((d, i) => (half[i] = T.DataUtils.toHalfFloat(d)));
  const t = new T.DataTexture(
    half,
    FIELD.n,
    FIELD.n,
    T.RedFormat,
    T.HalfFloatType,
  );
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
})();
const SHADOW_RANGE = 440;
export const sunDir = (LOOK === "card" ? new T.Vector3(-90, 70, -60) : LOOK === "ink" ? new T.Vector3(-80, 48, -46) : new T.Vector3(-84, 100, -40)).normalize();
const sunColor = new T.Color(LOOK === "card" ? "#ffe9d2" : LOOK ? "#ffffff" : "#ffeccb");

// Shared by every shader. Setting a strength to 0 switches that effect off.
export const fx = {
  uTime: { value: 0 },
  uLand: { value: coastTexture as T.Texture },
  uNormal: { value: 1 },
  uRoughMap: { value: 1 },
  uNoise: { value: 1 },
  uSoft: { value: 1 },
  uShadowSize: { value: 60 }, // metres covered by the shadow map
  uScatter: { value: 1 },
  uRim: { value: 1 },
  uCaustic: { value: 1 },
  uReflect: { value: 1 },
  uAO: { value: 1 },
  uBloom: { value: 1 },
  // Where the hero is on screen, so walls in front of him can be cut away
  uSeen: { value: new T.Vector3(0, 0, -1) },
};

// ---------------------------------------------------------------- noise ---
const NOISE = /* glsl */ `
float fxHash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 fxHash2(vec2 p){ float n=fxHash(p); return vec2(n,fxHash(p+n+17.1)); }
float fxNoise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(fxHash(i),fxHash(i+vec2(1,0)),f.x),mix(fxHash(i+vec2(0,1)),fxHash(i+vec2(1,1)),f.x),f.y);
}
float fxFbm(vec2 p){
  float s=0.,a=.5;
  for(int i=0;i<4;i++){ s+=a*fxNoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; }
  return s;
}
float fxIGN(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;
const LANDGLSL = /* glsl */ `
uniform sampler2D uLand;
float landDist(vec2 p){ return texture2D(uLand,(p-vec2(${FIELD.x.toFixed(1)},${FIELD.z.toFixed(1)}))/${FIELD.size.toFixed(1)}).r; }
`;

function hash(x: number, y: number, s: number) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Value noise that repeats every px by py cells, so textures tile cleanly. */
function noise(x: number, y: number, px: number, py: number, s: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y);
  let fx = x - ix,
    fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const w = (v: number, m: number) => ((v % m) + m) % m;
  const x0 = w(ix, px),
    x1 = w(ix + 1, px),
    y0 = w(iy, py),
    y1 = w(iy + 1, py);
  const a = hash(x0, y0, s),
    b = hash(x1, y0, s),
    c = hash(x0, y1, s),
    d = hash(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u: number, v: number, px: number, py: number, s: number, oct = 4) {
  let sum = 0,
    amp = 0.5;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise(u * px, v * py, px, py, s + i);
    px *= 2;
    py *= 2;
    amp *= 0.5;
  }
  return sum;
}

// ------------------------------------------------ normal + roughness maps ---
type Kind = "wood" | "rock" | "leaf" | "cloth" | "plain" | "water" | "plate" | "tile" | "concrete" | "metal" | "grass";
const TAU = Math.PI * 2;
const heights: Record<Kind, (u: number, v: number) => number> = {
  // One repeat is four metres: riveted metre plates with a worn tread
  plate: (u, v) => {
    const x = (u * 4) % 1, y = (v * 4) % 1, e = Math.min(x, 1 - x, y, 1 - y);
    const tread = Math.max(0, Math.sin(TAU * 24 * (u + v)) * Math.sin(TAU * 24 * (u - v)) - 0.35);
    const rivet = Math.hypot(Math.min(x, 1 - x) - 0.09, Math.min(y, 1 - y) - 0.09) < 0.025 ? 0.35 : 0;
    return (e < 0.02 ? 0 : 0.5) + tread * 0.3 + rivet + fbm(u, v, 10, 10, 15, 3) * 0.25;
  },
  tile: (u, v) => {
    const x = (u * 8) % 1, y = (v * 8) % 1, e = Math.min(x, 1 - x, y, 1 - y);
    return (e < 0.035 ? 0 : 0.55) + fbm(u, v, 6, 6, 17, 3) * 0.2;
  },
  concrete: (u, v) => {
    const crack = Math.abs(fbm(u, v, 3, 3, 81, 5) - 0.47);
    const joint = Math.min((u * 2) % 1, 1 - ((u * 2) % 1), (v * 2) % 1, 1 - ((v * 2) % 1));
    return (crack < 0.006 ? 0.15 : 0.5) * (joint < 0.008 ? 0.3 : 1) + fbm(u, v, 24, 24, 83, 4) * 0.45;
  },
  metal: (u, v) => fbm(u, v, 3, 90, 91, 3) * 0.35 + fbm(u, v, 7, 7, 93, 3) * 0.4,
  grass: (u, v) => fbm(u, v, 60, 60, 95, 3) * 0.9 + fbm(u, v, 8, 8, 97, 3) * 0.6,
  wood: (u, v) => {
    const grain = fbm(u, v, 2, 36, 21, 4);
    const ring = Math.sin(TAU * (7 * v + fbm(u, v, 2, 5, 25, 2) * 3));
    return grain * 0.8 + ring * 0.08;
  },
  rock: (u, v) => {
    const a = Math.abs(fbm(u, v, 5, 5, 31, 5) * 2 - 1);
    return (1 - a) * 0.8 + fbm(u, v, 20, 20, 37, 3) * 0.3;
  },
  leaf: (u, v) =>
    Math.pow(Math.abs(Math.sin(TAU * 8 * u)), 0.5) * 0.3 +
    fbm(u, v, 24, 4, 41, 3) * 0.5,
  cloth: (u, v) =>
    (Math.sin(TAU * 48 * u) * Math.sin(TAU * 48 * v) + 1) * 0.12 +
    fbm(u, v, 5, 5, 51, 3) * 0.5,
  plain: (u, v) => fbm(u, v, 14, 14, 61, 4) * 0.7,
  water: (u, v) => fbm(u + fbm(u, v, 3, 3, 72, 2) * 0.12, v, 6, 9, 71, 4) * 1.1,
};
// Slope strength of the normal map, then mean and spread of the roughness map.
const mapSettings: Record<Kind, [number, number, number]> = {
  plate: [2.6, 0.5, 0.7],
  tile: [2.2, 0.34, 0.6],
  concrete: [4, 0.74, 0.7],
  metal: [2, 0.42, 0.8],
  grass: [7, 0.9, 0.2],
  wood: [5, 0.66, 0.6],
  rock: [9, 0.82, 0.45],
  leaf: [5, 0.5, 0.5],
  cloth: [5, 0.85, 0.3],
  plain: [3, 0.62, 0.7],
  water: [9, 0.1, 0.1],
};
const maps = new Map<Kind, { normal: T.DataTexture; rough: T.DataTexture }>();
function surfaceMaps(kind: Kind) {
  const found = maps.get(kind);
  if (found) return found;
  const n = 512,
    h = new Float32Array(n * n),
    [slope, mean, spread] = mapSettings[kind];
  let avg = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      avg += h[y * n + x] = heights[kind](x / n, y / n);
  avg /= n * n;
  const nd = new Uint8Array(n * n * 4),
    rd = new Uint8Array(n * n * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * slope,
        dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * slope,
        l = 1 / Math.hypot(dx, dy, 1),
        rel = h[i] - avg;
      nd.set(
        [byte(0.5 - dx * l * 0.5), byte(0.5 - dy * l * 0.5), byte(l), 255],
        i * 4,
      );
      // Green carries roughness (the glTF convention), red carries height.
      rd.set([byte(0.5 + rel), byte(mean - rel * spread), 0, 255], i * 4);
    }
  const make = (d: Uint8Array<ArrayBuffer>) => {
    const t = new T.DataTexture(d, n, n);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  const out = { normal: make(nd), rough: make(rd) };
  maps.set(kind, out);
  return out;
}

// --------------------------------------------------------- soft shadows ---
// Contact hardening: find the average blocker, then widen the filter with the
// gap between blocker and receiver.
{
  const src = T.ShaderChunk.shadowmap_pars_fragment;
  const a = src.indexOf("float getShadow("),
    b = src.indexOf("vec2 cubeToUV(");
  if (a < 0 || b < a) throw new Error("three.js shadow chunk has changed");
  T.ShaderChunk.shadowmap_pars_fragment =
    src.slice(0, a) +
    /* glsl */ `
uniform float uSoft,uShadowSize;
vec2 fxDisk(int i,float n,float r){ float a=float(i)*2.39996323+r; return vec2(cos(a),sin(a))*sqrt((float(i)+.5)/n); }
float getShadow(sampler2D shadowMap,vec2 shadowMapSize,float shadowIntensity,float shadowBias,float shadowRadius,vec4 shadowCoord){
  vec3 c=shadowCoord.xyz/shadowCoord.w;
  vec3 ddx=dFdx(c),ddy=dFdy(c);
  float det=ddx.x*ddy.y-ddx.y*ddy.x;
  vec2 plane=abs(det)<1e-12?vec2(0.):vec2(ddy.y*ddx.z-ddx.y*ddy.z,ddx.x*ddy.z-ddy.x*ddx.z)/det;
  plane=clamp(plane,-1.2,1.2);
  c.z+=shadowBias;
  if(c.x<=0.||c.x>=1.||c.y<=0.||c.y>=1.||c.z>1.) return 1.;
  float toUv=1./uShadowSize,rot=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float search=.55*toUv,sum=0.,count=0.;
  if(uSoft>.5){
    for(int i=0;i<10;i++){
      vec2 o=i==0?vec2(0.):fxDisk(i,10.,rot)*search;
      float d=unpackRGBAToDepth(texture2D(shadowMap,c.xy+o)),z=c.z+dot(plane,o);
      if(d<z){ sum+=z-d; count++; }
    }
  }
  float gap=uSoft>.5?sum/max(count,1.)*${SHADOW_RANGE.toFixed(1)}:0.;
  float radius=clamp(gap*.045,.045,.55)*toUv,lit=0.;
  if(uSoft<.5) return mix(1.,step(c.z,unpackRGBAToDepth(texture2D(shadowMap,c.xy))),shadowIntensity);
  for(int i=0;i<20;i++){
    vec2 o=fxDisk(i,20.,rot)*radius;
    lit+=step(c.z+dot(plane,o),unpackRGBAToDepth(texture2D(shadowMap,c.xy+o)));
  }
  lit/=20.;
  vec2 e=smoothstep(vec2(.5),vec2(.42),abs(c.xy-.5));
  return mix(1.,lit,shadowIntensity*e.x*e.y);
}
` +
    src.slice(b);
}

// ------------------------------------------------------ surface material ---
type Surface = {
  kind: Kind;
  scale: number; // texture repeats per metre
  bump: number;
  rough?: number; // offset added to the roughness map
  metal?: number;
  scatter?: number; // strength of light passing through
  rim?: number;
  tint?: number; // how far the height map varies the colour
};
/** Every surface in the game. Colours come from the shapes themselves. */
const SURFACES = {
  concrete: { kind: "plain", scale: 0.4, bump: 0.25, rim: 0.3, tint: 0.2 },
  metal: { kind: "metal", scale: 0.5, bump: 0.3, metal: 0.65, rough: -0.05, rim: 0.5, tint: 0.35 },
  paint: { kind: "plain", scale: 0.6, bump: 0.12, rough: -0.2, metal: 0.1, rim: 0.4, tint: 0.2 },
  rubber: { kind: "plain", scale: 2, bump: 0.2, rough: 0.2, rim: 0.3 },
  wood: { kind: "wood", scale: 0.6, bump: 0.8, rim: 0.3, tint: 0.8 },
  cloth: { kind: "cloth", scale: 1.4, bump: 0.35, scatter: 0.18, rim: 0.5, tint: 0.35 },
  skin: { kind: "plain", scale: 1.5, bump: 0.08, rough: -0.08, scatter: 0.6, rim: 0.55, tint: 0.12 },
  fur: { kind: "grass", scale: 0.8, bump: 0.35, scatter: 0.2, rim: 0.6, tint: 0.35 },
  leaf: { kind: "leaf", scale: 1.2, bump: 0.4, scatter: 0.9, rim: 0.3, tint: 0.4 },
  glass: { kind: "plain", scale: 0.4, bump: 0, rough: -0.5, metal: 0.3, rim: 1, tint: 0 },
  rock: { kind: "rock", scale: 0.22, bump: 1, rim: 0.35, tint: 0.7 },
  ground: { kind: "rock", scale: 0.1, bump: 0.4, rim: 0.2, tint: 0.25 },
  floorConcrete: { kind: "plain", scale: 0.3, bump: 0.2, rough: -0.1, tint: 0.15 },
  floorPlate: { kind: "tile", scale: 0.125, bump: 0.4, rough: -0.05, tint: 0.12 },
  floorTile: { kind: "tile", scale: 0.125, bump: 0.5, tint: 0.1 },
  floorGrass: { kind: "grass", scale: 0.16, bump: 0.5, scatter: 0.15, tint: 0.3 },
} satisfies Record<string, Surface>;
export type SurfaceName = keyof typeof SURFACES;

const SURFACE_PARS = /* glsl */ `
varying vec3 vFxP; varying vec3 vFxN; varying vec3 vFxW;
uniform mat3 normalMatrix;
uniform sampler2D fxNormalMap,fxRoughMap;
uniform float uTime,uNormal,uRoughMap,uNoise,uScatter,uRim,uCaustic;
uniform float fxScale,fxBump,fxRough,fxScatter,fxRimAmt,fxTint;
vec3 fxDelta=vec3(0.);
${NOISE}${LANDGLSL}
float fxWorley(vec2 p,float t){
  vec2 i=floor(p),f=fract(p); float m=1.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y),o=fxHash2(i+g); o=.5+.42*sin(t+6.2831*o);
    vec2 r=g+o-f; m=min(m,dot(r,r));
  }
  return sqrt(m);
}
float fxCaustics(vec2 p,float t){
  p+=.35*vec2(fxNoise(p*.8+t*.25),fxNoise(p*.8+9.-t*.22));
  float a=fxWorley(p*.55,t*1.1),b=fxWorley(p*.8+3.7,t*1.4);
  return pow(a,4.)*2.2+pow(b,4.)*1.6;
}
`;
const SURFACE_MAPS = /* glsl */ `
#include <roughnessmap_fragment>
// Antialiasing can sample just outside a thin leaf, where colours overshoot.
diffuseColor.rgb=clamp(diffuseColor.rgb,0.,1.);
{
  vec3 w=pow(abs(normalize(vFxN+vec3(1e-4))),vec3(4.)); w/=w.x+w.y+w.z;
  vec3 q=vFxP*fxScale;
  vec2 nx=texture2D(fxNormalMap,q.zy).xy*2.-1.,ny=texture2D(fxNormalMap,q.xz).xy*2.-1.,nz=texture2D(fxNormalMap,q.xy).xy*2.-1.;
  fxDelta=(w.x*vec3(0.,nx.y,nx.x)+w.y*vec3(ny.x,0.,ny.y)+w.z*vec3(nz,0.))*fxBump*uNormal;
  vec2 rh=w.x*texture2D(fxRoughMap,q.zy).rg+w.y*texture2D(fxRoughMap,q.xz).rg+w.z*texture2D(fxRoughMap,q.xy).rg;
  roughnessFactor=clamp(mix(roughnessFactor,rh.g+fxRough,uRoughMap),.06,1.);
  diffuseColor.rgb*=1.+(rh.r-.5)*fxTint*uNoise;
  #ifdef FX_SAND
    float big=fxFbm(vFxW.xz*.045),mid=fxFbm(vFxW.xz*.35+8.);
    diffuseColor.rgb*=1.+uNoise*((big-.47)*.42+(mid-.47)*.2);
    // Rock darkens and turns glossy where the sea keeps it wet.
    float wet=smoothstep(-.55,-.95,vFxW.y+(mid-.5)*.5)*uNoise;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.5,.56,.62),wet);
    roughnessFactor=mix(roughnessFactor,.22,wet);
    fxDelta*=1.-.75*wet;
  #endif
}
`;
const SURFACE_LIGHT = /* glsl */ `
#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
{
  vec3 L=directionalLights[0].direction,sunC=directionalLights[0].color,V=geometryViewDir;
  float nv=saturate(dot(geometryNormal,V));
  // Subsurface scattering. The shadow map gives the depth of material that the
  // sun crosses before it reaches this point.
  if(fxScatter*uScatter>0.){
    float thick=0.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec3 sc=vDirectionalShadowCoord[0].xyz;
      if(sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.)
        for(int i=0;i<6;i++){
          float d=unpackRGBAToDepth(texture2D(directionalShadowMap[0],sc.xy+fxDisk(i,6.,1.)*.0012));
          thick+=max(0.,sc.z-d)*${SHADOW_RANGE.toFixed(1)}/6.;
        }
    #endif
    float pass=exp(-thick*.9);
    float back=saturate((.35-dot(geometryNormal,L))/1.35);
    float ahead=pow(saturate(dot(V,-normalize(L+geometryNormal*.35))),5.)*1.6;
    vec3 tint=pow(diffuseColor.rgb,vec3(1.05))*vec3(1.35,1.2,.7);
    reflectedLight.directDiffuse+=fxScatter*uScatter*(back+ahead)*pass*tint*sunC*.4;
  }
  // Fresnel rim light, warmer on the side facing the sun.
  float rim=pow(1.-nv,3.5)*fxRimAmt*uRim;
  vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
  vec3 rimC=mix(vec3(.45,.7,.9),sunC*.35,saturate(dot(-V,L)*.5+.5));
  totalEmissiveRadiance+=rim*rimC*(.35+.65*saturate(dot(geometryNormal,up)*.5+.5))*.55;
  // Caustics: focused light on everything under water, and its flicker on
  // hulls and buoys just above the surface.
  float sea=landDist(vFxW.xz);
  if(sea>0.&&uCaustic>0.){
    float deep=${WATER_Y.toFixed(2)}-vFxW.y;
    float under=smoothstep(0.,.35,deep)*exp(-max(deep,0.)*.35);
    float above=(1.-step(0.,deep))*smoothstep(1.8,0.,-deep)*.3*step(.4,sea);
    #ifdef FX_SAND
    above=0.;
    #endif
    if(under+above>.001){
      vec2 cp=vFxW.xz+vFxW.y*vec2(.6,-.5);
      float c=fxCaustics(cp,uTime);
      reflectedLight.directDiffuse+=diffuseColor.rgb*sunC*c*(under*1.5+above)*uCaustic*.55;
    }
  }
}
#endif
`;
export function surfaceMaterial(name: SurfaceName, extra: T.MeshStandardMaterialParameters = {}) {
  const s: Surface = SURFACES[name], tex = surfaceMaps(s.kind);
  const m = new T.MeshStandardMaterial({ roughness: 0.8, metalness: s.metal ?? 0, vertexColors: true, ...extra });
  const own = {
    fxNormalMap: { value: tex.normal },
    fxRoughMap: { value: tex.rough },
    fxScale: { value: s.scale },
    fxBump: { value: s.bump },
    fxRough: { value: s.rough ?? 0 },
    fxScatter: { value: s.scatter ?? 0 },
    fxRimAmt: { value: s.rim ?? 0 },
    fxTint: { value: s.tint ?? 0.3 },
  };
  const sand = name === "ground";
  if (sand)
    (m as unknown as { defines: object }).defines = {
      STANDARD: "",
      FX_SAND: "",
    };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fx, own);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vFxP; varying vec3 vFxN; varying vec3 vFxW;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFxP=position; vFxN=normal; vFxW=position;\n#ifdef USE_INSTANCING\nvFxW=(instanceMatrix*vec4(vFxW,1.)).xyz;\n#endif\nvFxW=(modelMatrix*vec4(vFxW,1.)).xyz;",
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + SURFACE_PARS)
      .replace("#include <roughnessmap_fragment>", SURFACE_MAPS)
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\nnormal=normalize(normal+normalMatrix*fxDelta*faceDirection);",
      )
      .replace("#include <lights_fragment_begin>", SURFACE_LIGHT)
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight=min(max(outgoingLight,vec3(0.)),vec3(12.));\n#include <opaque_fragment>",
      );
  };
  m.customProgramCacheKey = () => "surface" + sand;
  return m;
}

// ------------------------------------------------------------------ sky ---
const SKY_FRAG = /* glsl */ `
varying vec3 vDir; uniform vec3 uSun,uSunColor; uniform float uTime,uDisc;
${NOISE}
void main(){
  vec3 d=normalize(vDir); float h=max(d.y,0.),s=max(dot(d,uSun),0.);
  vec3 c=mix(vec3(.50,.76,.92),vec3(.07,.27,.66),pow(smoothstep(0.,.75,h),.6));
  c+=uSunColor*(pow(s,6.)*.1+pow(s,60.)*.25);
  if(d.y>.015){
    vec2 p=d.xz/(d.y+.12)*1.1+uTime*.006;
    float n=fxFbm(p*1.3+fxFbm(p*2.)*.7),cov=smoothstep(.46,.70,n);
    float shade=fxFbm(p*1.3+uSun.xz*.22+.3);
    vec3 cloud=mix(vec3(1.5,1.45,1.38),vec3(.66,.76,.88),smoothstep(.35,.75,shade*.6+cov*.4));
    c=mix(c,cloud+uSunColor*pow(s,8.)*.5,cov*smoothstep(.015,.16,d.y)*.85);
  }
  c+=uSunColor*smoothstep(.99945,.9998,s)*24.*uDisc;
  gl_FragColor=vec4(c,1.);
}`;
const skyUniforms = {
  uSun: { value: sunDir },
  uSunColor: { value: sunColor },
  uTime: fx.uTime,
  uDisc: { value: 1 },
};
export function addSky(scene: T.Scene, renderer: T.WebGLRenderer) {
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 32, 16),
    new T.ShaderMaterial({
      uniforms: skyUniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: SKY_FRAG,
    }),
  );
  sky.frustumCulled = false;
  // Image based light from the same sky, without the disc to avoid speckles.
  const env = new T.Scene();
  env.add(sky);
  skyUniforms.uDisc.value = 0;
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(env, 0.02).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  skyUniforms.uDisc.value = 1;
  sky.renderOrder = -1;
  scene.add(sky);
  return sky;
}

// ---------------------------------------------------------------- water ---
/** The island itself: flat inland, rolling smoothly down to the sea floor. */
export function islandGeometry() {
  const nx = 260,
    nz = 210,
    x0 = -14,
    z0 = -16,
    w = W + 28,
    h = H + 30,
    height = (x: number, z: number) => {
      const d = coastDistance(x, z);
      if (d < -2) return LAND.top;
      return Math.max(
        -5,
        LAND.top - LAND.slope * 0.4 * Math.log(1 + Math.exp(Math.min(60, d / 0.4))),
      );
    };
  const v: number[] = [],
    m: number[] = [],
    ix: number[] = [],
    normal = new T.Vector3();
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = x0 + (w * i) / nx,
        z = z0 + (h * j) / nz;
      v.push(x, height(x, z), z);
      normal
        .set(
          height(x - 0.5, z) - height(x + 0.5, z),
          1,
          height(x, z - 0.5) - height(x, z + 0.5),
        )
        .normalize();
      m.push(normal.x, normal.y, normal.z);
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i,
          b = a + nx + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(m, 3));
  g.setIndex(ix);
  return g;
}
const waterUniforms = {
  ...fx,
  uSun: { value: sunDir },
  uSunColor: { value: sunColor },
  tReflect: { value: null as T.Texture | null },
  tNormal: { value: null as T.Texture | null },
  uMirror: { value: new T.Matrix4() },
};
export function makeWater() {
  waterUniforms.tNormal.value = surfaceMaps("water").normal;
  const g = new T.PlaneGeometry(900, 900, 220, 220).rotateX(-Math.PI / 2);
  const m = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: /* glsl */ `
varying vec3 vW; varying vec4 vM; varying float vCrest; uniform mat4 uMirror; uniform float uTime;
${LANDGLSL}
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vM=uMirror*w;
  float a=smoothstep(3.,30.,landDist(w.xz));
  vCrest=sin(w.x*.09+uTime*.9)*.6+cos(w.z*.07+w.x*.03+uTime*.8)*.4;
  w.y+=vCrest*.32*a;
  vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`,
      fragmentShader: /* glsl */ `
varying vec3 vW; varying vec4 vM; varying float vCrest;
uniform sampler2D tReflect,tNormal; uniform vec3 uSun,uSunColor; uniform float uTime,uReflect,uNormal;
${NOISE}${LANDGLSL}
vec2 wn(vec2 p){ return texture2D(tNormal,p).xy*2.-1.; }
void main(){
  vec3 toCam=cameraPosition-vW; float dist=length(toCam); vec3 V=toCam/dist;
  float d=landDist(vW.xz);
  if(d<0.) discard;
  vec2 p=vW.xz; float t=uTime;
  vec2 s=wn(p*.022+t*vec2(.006,.004))*.55+wn(p*.06-t*vec2(.011,-.008))*.5+wn(p.yx*.19+t*vec2(.022,.017))*.4;
  s*=uNormal*.42/(1.+dist*.006);
  vec3 N=normalize(vec3(s.x,1.,s.y));
  float swash=sin(t*.7+fxNoise(p*.05)*5.)*.09;
  float depth=max(0.,d*${LAND.slope.toFixed(3)}-${(LAND.top - WATER_Y).toFixed(2)}+swash);
  float nv=max(dot(N,V),.02);
  float F=.02+.98*pow(1.-nv,5.);
  vec2 uv=vM.xy/vM.w+s*vec2(.16,.22);
  vec3 refl=mix(vec3(.45,.68,.8),min(texture2D(tReflect,clamp(uv,.001,.999)).rgb,vec3(6.)),uReflect);
  vec3 body=mix(vec3(.10,.62,.62),vec3(.01,.20,.40),1.-exp(-depth*.32));
  // Light scattered through the crests.
  body+=vec3(.05,.32,.27)*(pow(max(dot(V,-uSun),0.),3.)+.12)*smoothstep(-.1,1.,vCrest)*smoothstep(8.,60.,d);
  vec3 H=normalize(V+uSun);
  float glint=pow(max(dot(N,H),0.),420.)*7.;
  vec3 c=mix(body,refl,F)+uSunColor*glint;
  float alpha=mix(1.-exp(-depth*.85),1.,F*.9);
  float n=fxFbm(p*.55+vec2(t*.12,0.)),lace=smoothstep(.40,.62,fxFbm(p*1.7-t*.1));
  float wave=sin(d*.42+t*.75+fxNoise(p*.045)*5.);
  float breaker=smoothstep(.86,1.,wave)*smoothstep(26.,5.,d)*smoothstep(.36,.62,n);
  float edge=smoothstep(.34,.04,depth)*smoothstep(0.,.03,depth);
  float foam=clamp(breaker*.8*lace+edge*(.35+.65*lace),0.,1.);
  // Glowing plankton stirred up where the waves move
  float glowy=pow(fxNoise(p*2.6+t*.35)*fxNoise(p*1.1-t*.2),4.)*smoothstep(.45,.8,fxFbm(p*.12+t*.03));
  c+=vec3(.05,1.1,.95)*glowy*1.5;
  c=mix(c,vec3(.72,.8,.88),foam*.85);
  c=mix(c,vec3(.50,.76,.92),smoothstep(230.,440.,dist)*.9*smoothstep(.75,.2,V.y)); // hides the edge of the sea plane
  gl_FragColor=vec4(c,max(alpha,foam)*smoothstep(0.,.03,depth));
}`,
    }),
  );
  m.position.set(W / 2, WATER_Y, H / 2);
  m.renderOrder = 1;
  return m;
}

// ------------------------------------------------------- frame pipeline ---
const QUAD_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`;
const HALF_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tDepth; uniform mat4 uInvProj,uProj; uniform vec2 uTexel; uniform float uAO;
${NOISE}
vec3 viewAt(vec2 uv){ vec4 p=uInvProj*vec4(vec3(uv,texture2D(tDepth,uv).x)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  float z=texture2D(tDepth,vUv).x; vec3 P=viewAt(vUv); float jitter=fxIGN(gl_FragCoord.xy);
  // Ambient occlusion: how much nearby geometry rises above the surface.
  float ao=1.;
  if(z<1.&&uAO>0.){
    vec3 r=viewAt(vUv+vec2(uTexel.x,0.))-P,l=P-viewAt(vUv-vec2(uTexel.x,0.));
    vec3 u=viewAt(vUv+vec2(0.,uTexel.y))-P,b=P-viewAt(vUv-vec2(0.,uTexel.y));
    vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(b.z)?u:b));
    float R=1.5,px=min(R*uProj[1][1]*.5/-P.z,.16),sum=0.;
    for(int i=0;i<14;i++){
      float a=float(i)*2.39996+jitter*6.2832,q=(float(i)+.5)/14.;
      vec2 o=vec2(cos(a)*uTexel.x/uTexel.y,sin(a))*q*px;
      vec3 v=viewAt(vUv+o)-P; float vv=dot(v,v),f=max(R*R-vv,0.)/(R*R);
      sum+=f*f*max(dot(v,N)-.02-.0015*-P.z,0.)/(sqrt(vv)+.05);
    }
    ao=mix(1.,clamp(1.-sum/14.*4.2,.15,1.),uAO*smoothstep(260.,120.,-P.z));
  }
  gl_FragColor=vec4(ao);
}`;
const MIX_FRAG = /* glsl */ `
varying vec2 vUv; uniform sampler2D tColor,tDepth,tHalf; uniform mat4 uInvProj; uniform vec2 uTexel;
float lin(float z){ vec4 p=uInvProj*vec4(0.,0.,z*2.-1.,1.); return -p.z/p.w; }
void main(){
  float z=texture2D(tDepth,vUv).x,d=lin(z); vec4 s=vec4(0.); float w=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    vec2 u=vUv+vec2(x,y)*uTexel; float k=1./(.0005+abs(lin(texture2D(tDepth,u).x)-d)/d);
    s+=texture2D(tHalf,u)*k; w+=k;
  }
  gl_FragColor=vec4(min(texture2D(tColor,vUv).rgb,vec3(40.))*(s.a/w),1.);
}`;

/** Sounds the screen can show at once. */
export const ECHOES = 26;
const LOOK_FRAG = /* glsl */ `
varying vec2 vUv; uniform sampler2D tColor,tDepth; uniform mat4 uInvProj,uCam; uniform vec2 uTexel; uniform vec3 uHero; uniform float uTime; uniform vec4 uEcho[${ECHOES}]; uniform vec2 uReach[${ECHOES}]; uniform sampler2D uMem; uniform vec2 uMemSize; uniform float uRain;
${NOISE}
vec3 P(vec2 u){ vec4 p=uInvProj*vec4(vec3(u,texture2D(tDepth,u).x)*2.-1.,1.); return p.xyz/p.w; }
vec3 nrm(vec2 u){ vec3 a=P(u); return normalize(cross(P(u+vec2(uTexel.x,0.))-a,P(u+vec2(0.,uTexel.y))-a)); }
float edge(float w){
  vec2 d=uTexel*w; vec3 c=P(vUv),n=nrm(vUv); float e=0.;
  for(int i=0;i<4;i++){ vec2 o=(i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1))*d; vec3 q=P(vUv+o);
    e=max(e,smoothstep(.12,.3,abs(dot(q-c,n)))); e=max(e,smoothstep(.35,.7,1.-dot(n,nrm(vUv+o)))); }
  return e;
}
float sat(vec3 c){ float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)); return (a-b)/max(a,.001); }
void main(){
  vec3 c=texture2D(tColor,vUv).rgb; vec3 w=(uCam*vec4(P(vUv),1.)).xyz; float l=dot(c,vec3(.3,.59,.11)); vec2 px=vUv/uTexel;
#if ${LOOK === "card" ? 1 : 0}
  // Tilt shift: only the band the prisoner stands in is sharp, as in a photo of a small model
  float off=abs(vUv.y-.5),r=smoothstep(.2,.55,off)*7.*uTexel.y/uTexel.y; vec3 s=c; float k=1.;
  for(int i=0;i<20;i++){ float a=float(i)*2.4,q=sqrt((float(i)+.5)/20.)*r; s+=texture2D(tColor,vUv+vec2(cos(a),sin(a))*q*uTexel).rgb; k++; }
  c=s/k; vec2 v=vUv-.5; c*=1.1-dot(v,v)*1.1;
#elif ${CITY ? 1 : 0}
  vec3 n=nrm(vUv),wn=normalize(mat3(uCam)*n); float e=edge(1.35),heard=0.,line=0.,wave=0.;
  for(int i=0;i<${ECHOES};i++){
    float R=uReach[i].x,age=uEcho[i].w; if(R<=0.) continue;
    float d=distance(w,uEcho[i].xyz),since=age-d/(R>60.?34.:22.); if(d>R||since<0.) continue;
    // A fade above 10 marks a quiet sound: it draws outlines and leaves the dark alone
    float soft=step(10.,uReach[i].y),far=1.-d/R,k=exp(-since*(uReach[i].y-10.*soft))*min(1.,far*2.4); line=max(line,k); heard=max(heard,k*(1.-soft));
    wave=max(wave,smoothstep(.05,0.,since)*far*(1.-.8*soft));
  }
  float me=length((w-uHero)*vec3(1.,.55,1.)); heard=max(heard,.5*smoothstep(1.9,.3,me));
  // Rain: every drop that lands is a tiny sound of its own
  float drop=0.;
  if(uRain>0.&&wn.y>.6){ vec2 g=w.xz*1.7,id=floor(g); float r=fxHash(id+floor(w.y)),ph=fract(uTime*(.5+r*.5)+r*9.); vec2 q=fract(g)-.5-(fxHash2(id+floor(uTime*(.5+r*.5)+r*9.))-.5)*.6;
    float k=length(q); drop=smoothstep(.07,0.,abs(k-ph*.42))*(1.-ph)*step(.45,r); }
  float near=smoothstep(26.,5.,me);
  // Memory: very light lines where he has already heard the shape of things
  vec2 mu=(w.xz-wn.xz*.5)/uMemSize; float mem=texture2D(uMem,mu).r*step(0.,mu.x)*step(mu.x,1.)*step(0.,mu.y)*step(mu.y,1.)*near;
  float lit=l*1.12*heard,h1=abs(fract((px.x+px.y)*.085)-.5)*2.,h2=abs(fract((px.x-px.y)*.06)-.5)*2.;
  float ink=lit>.62?1.:lit>.4?step(.26,h1):lit>.22?step(.6,h1):lit>.08?step(.84,h1):0.;
  vec3 paper=vec3(.95,.92,.85),night=vec3(.018,.018,.03),o=mix(night,paper,ink);
  o+=paper*mem*(.028+.05*step(.88,h2)*smoothstep(.2,.5,l));
  o=mix(o,mix(paper*clamp(mem*.36+max(heard*1.3,line*.8),0.,1.),night,smoothstep(.25,.5,lit)),e);
  o=mix(o,paper,drop*(.10+.5*heard)*near*uRain);
  o=mix(o,paper,wave*.75*step(.5,fract((px.x-px.y)*.05)+wave*.6));
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)),keep=smoothstep(.2,.36,sat(c))*smoothstep(.05,.14,hi)*step(c.b*1.12,max(c.r,c.g));
  if(me<1.35){ // the only colour in the city is his
    float red=smoothstep(.22,.4,sat(c))*step(c.b*1.05,c.r); vec3 q=c*((floor(l*5.)+.8)/5./max(l,.03))*1.25; c=mix(o,mix(min(q,1.),night,e*.8),red);
  } else { vec3 hot=(c-lo)/max(hi-lo,.001)*vec3(.98,.82,.7)+vec3(0.,.08,.08); c=mix(o,hot,keep*(1.-e*.5)); }
#elif ${ECHO ? 1 : 0}
  float e=edge(1.5),keep=smoothstep(.2,.36,sat(c))*smoothstep(.06,.16,max(c.r,c.g))*step(c.b*1.12,max(c.r,c.g)),heard=0.,wave=0.;
  // Every sound is a growing ball. What it touches is drawn, then fades from memory
  for(int i=0;i<${ECHOES};i++){
    float R=uReach[i].x,age=uEcho[i].w; if(R<=0.) continue;
    float d=distance(w,uEcho[i].xyz),since=age-d/20.; if(d>R||since<0.) continue;
    float far=1.-d/R; heard=max(heard,exp(-since*uReach[i].y)*min(1.,far*2.2));
    wave=max(wave,smoothstep(.055,0.,since)*far);
  }
  float me=length((w-uHero).xz); heard=max(heard,.55*smoothstep(1.7,.3,me));
  float lit=l*1.2*heard,h1=abs(fract((px.x+px.y)*.085)-.5)*2.;
  float ink=lit>.6?1.:lit>.38?step(.28,h1):lit>.2?step(.62,h1):lit>.09?step(.86,h1):0.;
  vec3 paper=vec3(.95,.92,.85),night=vec3(.02,.02,.035),o=mix(night,paper,ink);
  o=mix(o,mix(paper*clamp(.05*smoothstep(16.,4.,me)+heard*1.3,0.,1.),night,smoothstep(.25,.5,lit)),e);
  o=mix(o,paper,wave*.75*step(.5,fract((px.x-px.y)*.05)+wave*.6));
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b));
  vec3 hot=(c-lo)/max(hi-lo,.001)*vec3(.96,.8,.7)+vec3(0.,.1,.1);
  c=mix(o,hot,keep*(1.-e*.55)*smoothstep(.7,1.1,me));
  // The hero keeps flat comic colours
  if(me<.8&&w.y>uHero.y+.1&&abs(w.y-1.25)>.03){ vec3 q=texture2D(tColor,vUv).rgb; q*=(floor(l*4.)+.75)/4./max(l,.03)*1.15; c=mix(min(q,1.),night,e*.9); }
#elif ${LOOK === "ink" ? 1 : 0}
  float e=edge(1.6),d=distance(w.xz,uHero.xz),keep=smoothstep(.2,.36,sat(c))*smoothstep(.06,.16,max(c.r,c.g))*step(c.b*1.12,max(c.r,c.g));
  // The world is black. A little light follows you, robots carry the rest
  float lit=l*1.12*smoothstep(9.5,2.,d);
  float h1=abs(fract((px.x+px.y)*.085)-.5)*2.,h2=abs(fract((px.x-px.y)*.11)-.5)*2.;
  float ink=lit>.62?1.:lit>.4?step(.28,h1):lit>.2?step(.62,h1):lit>.09?step(.86,h1):0.;
  vec3 paper=vec3(.95,.92,.85),night=vec3(.035,.035,.055);
  vec3 o=mix(night,paper,ink);
  float bright=smoothstep(.25,.5,lit); o=mix(o,mix(paper*mix(.30,1.,smoothstep(26.,6.,d)),night,bright),e);
  float hi=max(c.r,max(c.g,c.b)),lo=min(c.r,min(c.g,c.b)); vec3 hot=mix(c/max(hi,.001),(c-lo)/max(hi-lo,.001)*vec3(.96,.8,.7)+vec3(0.,.1,.1),smoothstep(.7,1.1,d)); c=mix(o,hot,keep*(1.-e*.55));
#else
  float e=edge(1.1),keep=smoothstep(.5,.65,sat(c))*step(c.b,c.r);
  vec3 paper=mix(vec3(.04,.15,.40),vec3(.30,.55,.95),l*1.7)*(.94+.1*fxNoise(px*.7));
  vec3 o=mix(paper,vec3(.93,.97,1.),e*.92); c=mix(o,c*1.15,keep);
#endif
  gl_FragColor=vec4(c,1.);
}`;

const agent = navigator.userAgent;
export const PHONE = /iPhone|iPad|iPod|Android/i.test(agent);
export class Pipeline {
  adaptive = true;
  private scale = Math.min(devicePixelRatio, PHONE ? 1.25 : 1.5);
  private main: T.WebGLRenderTarget;
  private half: T.WebGLRenderTarget;
  private mixed: T.WebGLRenderTarget;
  private mirror: T.WebGLRenderTarget;
  private mirrorCam = new T.PerspectiveCamera();
  private bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.3, 0.5, 1.3);
  private output = new OutputPass();
  private shown!: T.WebGLRenderTarget;
  private lookQuad = null as FullScreenQuad | null;
  hero = new T.Vector3();
  /** Where each sound started, how old it is and how far it carries. */
  echo = Array.from({ length: ECHOES }, () => new T.Vector4(0, 0, 0, 99));
  reach = Array.from({ length: ECHOES }, () => new T.Vector2());
  /** What he remembers, one value for each square metre, and the size of that map. */
  memory: T.Texture | null = null;
  memorySize = new T.Vector2(1, 1);
  rain = 0;
  private frames = 0;
  private times: number[] = [];
  private strikes = 0;
  private shared = {
    ...fx,
    tDepth: { value: null as T.Texture | null },
    tColor: { value: null as T.Texture | null },
    tHalf: { value: null as T.Texture | null },
    uInvProj: { value: new T.Matrix4() },
    uProj: { value: new T.Matrix4() },
    uTexel: { value: new T.Vector2() },
    uHero: { value: new T.Vector3() },
    uCam: { value: new T.Matrix4() },
    uEcho: { value: [] as T.Vector4[] },
    uReach: { value: [] as T.Vector2[] },
    uMem: { value: null as T.Texture | null },
    uMemSize: { value: new T.Vector2(1, 1) },
    uRain: { value: 0 },
  };
  private halfQuad = this.quad(HALF_FRAG);
  private mixQuad = this.quad(MIX_FRAG);

  /** hidden: objects left out of the reflection, such as the water itself. */
  constructor(
    private renderer: T.WebGLRenderer,
    private scene: T.Scene,
    private camera: T.PerspectiveCamera,
    private sun: T.DirectionalLight,
    private hidden: T.Object3D[],
  ) {
    const type = T.HalfFloatType;
    this.main = new T.WebGLRenderTarget(4, 4, { type, samples: 4 });
    this.main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    this.half = new T.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
    this.mixed = new T.WebGLRenderTarget(4, 4, { type, depthBuffer: false });
    this.mirror = new T.WebGLRenderTarget(4, 4, { type });
    this.output.renderToScreen = !LOOK;
    this.shown = new T.WebGLRenderTarget(4, 4, { depthBuffer: false });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    sun.color.copy(sunColor);
    sun.intensity = 2.7;
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(PHONE ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { near: 1, far: 1 + SHADOW_RANGE });
    sun.shadow.bias = -0.00012;
    sun.shadow.normalBias = 0.05;
    this.resize();
  }
  private quad(fragmentShader: string) {
    return new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms: this.shared,
        vertexShader: QUAD_VERT,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        blending: T.NoBlending,
      }),
    );
  }
  resize() {
    this.renderer.setPixelRatio(this.scale);
    this.renderer.setSize(innerWidth, innerHeight);
    const s = this.renderer.getDrawingBufferSize(new T.Vector2()),
      w = Math.max(2, s.x),
      h = Math.max(2, s.y),
      hw = Math.ceil(w / 2),
      hh = Math.ceil(h / 2);
    this.main.setSize(w, h);
    this.mixed.setSize(w, h);
    this.shown?.setSize(w, h);
    this.half.setSize(hw, hh);
    this.mirror.setSize(hw, hh);
    this.bloom.setSize(hw, hh);
    this.shared.uTexel.value.set(1 / hw, 1 / hh);
  }
  /** Shadows cover a square of this many metres. Smaller is sharper. */
  shadowSize(size: number) {
    if (fx.uShadowSize.value === size && this.sun.shadow.camera.right === size / 2) return;
    fx.uShadowSize.value = size;
    Object.assign(this.sun.shadow.camera, { left: -size / 2, right: size / 2, top: size / 2, bottom: -size / 2 });
    this.sun.shadow.camera.updateProjectionMatrix();
  }
  /** Keep the shadow map around a point, moving in whole texels so it never shimmers. */
  aimSun(centre: T.Vector3) {
    const cam = this.sun.shadow.camera,
      texel = fx.uShadowSize.value / this.sun.shadow.mapSize.x;
    const right = new T.Vector3().crossVectors(cam.up, sunDir).normalize(),
      up = new T.Vector3().crossVectors(sunDir, right);
    const snap = (v: number) => Math.round(v / texel) * texel;
    this.sun.target.position
      .copy(right)
      .multiplyScalar(snap(centre.dot(right)))
      .addScaledVector(up, snap(centre.dot(up)))
      .addScaledVector(sunDir, centre.dot(sunDir));
    this.sun.position
      .copy(this.sun.target.position)
      .addScaledVector(sunDir, 200);
  }
  private renderMirror() {
    const c = this.camera,
      v = this.mirrorCam;
    const flip = (a: T.Vector3) => a.setY(2 * WATER_Y - a.y);
    const look = c.getWorldDirection(new T.Vector3()).add(c.position);
    v.position.copy(flip(c.position.clone()));
    v.up.set(0, 1, 0).applyQuaternion(c.quaternion);
    v.up.y *= -1;
    v.up.negate();
    v.lookAt(flip(look));
    v.updateMatrixWorld();
    v.projectionMatrix.copy(c.projectionMatrix);
    waterUniforms.uMirror.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix)
      .multiply(v.matrixWorldInverse);
    // Oblique near plane, so nothing below the water line gets reflected.
    const plane = new T.Plane(new T.Vector3(0, 1, 0), -WATER_Y).applyMatrix4(
      v.matrixWorldInverse,
    );
    const clip = new T.Vector4(
        plane.normal.x,
        plane.normal.y,
        plane.normal.z,
        plane.constant,
      ),
      e = v.projectionMatrix.elements;
    const q = new T.Vector4(
      (Math.sign(clip.x) + e[8]) / e[0],
      (Math.sign(clip.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    );
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const was = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => (o.visible = false));
    this.renderer.setRenderTarget(this.mirror);
    this.renderer.render(this.scene, v);
    this.hidden.forEach((o, i) => (o.visible = was[i]));
    waterUniforms.tReflect.value = this.mirror.texture;
  }
  render(time: number, frameSeconds: number) {
    const r = this.renderer,
      c = this.camera,
      u = this.shared;
    this.adapt(frameSeconds);
    fx.uTime.value = time;
    c.updateMatrixWorld();
    r.shadowMap.needsUpdate = true; // once per frame, shared by both views
    if (!LOOK) this.renderMirror();
    r.setRenderTarget(this.main);
    r.render(this.scene, c);
    u.tDepth.value = this.main.depthTexture;
    u.tColor.value = this.main.texture;
    u.tHalf.value = this.half.texture;
    u.uInvProj.value.copy(c.projectionMatrixInverse);
    u.uProj.value.copy(c.projectionMatrix);
    r.setRenderTarget(this.half);
    u.tHalf.value = null; // never read the target being written
    this.halfQuad.render(r);
    u.tHalf.value = this.half.texture;
    r.setRenderTarget(this.mixed);
    this.mixQuad.render(r);
    if (fx.uBloom.value > 0) {
      this.bloom.strength = 0.3 * fx.uBloom.value;
      this.bloom.render(r, this.main, this.mixed, 0, false);
    }
    if (LOOK) {
      this.output.render(r, this.shown, this.mixed, 0, false);
      u.tColor.value = this.shown.texture;
      u.uHero.value.copy(this.hero); u.uEcho.value = this.echo; u.uReach.value = this.reach; u.uMem.value = this.memory; u.uMemSize.value.copy(this.memorySize); u.uRain.value = this.rain; u.uCam.value.copy(c.matrixWorld);
      u.uTexel.value.set(1 / this.main.width, 1 / this.main.height);
      r.setRenderTarget(null);
      (this.lookQuad ??= this.quad(LOOK_FRAG)).render(r);
      u.uTexel.value.set(1 / this.half.width, 1 / this.half.height);
      return;
    }
    this.output.render(r, this.main, this.mixed, 0, false);
    r.setRenderTarget(null);
  }
  /** Lower the resolution a step when the machine keeps missing its target.
   *  Uses the median, so loading hitches do not cost picture quality. */
  private adapt(dt: number) {
    if (!this.adaptive || document.hidden || ++this.frames < 60) return;
    this.times.push(dt);
    if (this.times.length < 60) return;
    const median = this.times.sort((a, b) => a - b)[30];
    this.times = [];
    this.strikes = median > 1 / 48 ? this.strikes + 1 : 0;
    if (this.strikes < 2 || this.scale <= 0.7) return;
    this.strikes = 0;
    this.scale = Math.max(0.7, this.scale * 0.85);
    this.resize();
  }
}

// ------------------------------------------------- small glowing effects ---
/** Cooling water lit from below, with moving caustics. */
export function poolMaterial(color: string) {
  return new T.ShaderMaterial({
    uniforms: { uTime: fx.uTime, uColor: { value: new T.Color(color) } },
    vertexShader: "varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uColor;
${NOISE}
float worley(vec2 p,float t){ vec2 i=floor(p),f=fract(p); float m=1.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=fxHash2(i+g); o=.5+.42*sin(t+6.2831*o); vec2 r=g+o-f; m=min(m,dot(r,r)); } return sqrt(m); }
void main(){
  vec2 p=vW.xz+.2*vec2(fxNoise(vW.xz*2.+uTime*.5),fxNoise(vW.xz*2.-uTime*.4));
  float c=pow(worley(p*1.5,uTime*1.4),3.)*1.8+pow(worley(p*2.3+4.,uTime*1.7),4.)*1.4;
  gl_FragColor=vec4(uColor*(.28+c*1.5),1.);
}`,
  });
}
/** Beams, rings and dust: additive light with a moving scan band. */
export function beamMaterial() {
  return new T.ShaderMaterial({
    uniforms: { uTime: fx.uTime }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.NormalBlending,
    vertexShader: "attribute vec4 tint; attribute float band; varying vec4 vT; varying float vB; void main(){ vT=tint; vB=band; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec4 vT; varying float vB; uniform float uTime; void main(){ float s=vB<0.?1.:.72+.28*smoothstep(.55,1.,sin(vB*5.-uTime*6.)); gl_FragColor=vec4(vT.rgb,clamp(vT.a*s,0.,1.)); }",
  });
}

/** Cartoon paint: light falls in three clear steps, with the same soft shadows and
 *  a bright rim where a shape turns away from the camera. */
const CUT = /* glsl */ `
{ vec2 a=vViewPosition.xy/vViewPosition.z,b=uSeen.xy/uSeen.z; float r=length(a-b);
  if(uSeen.z>0.&&vViewPosition.z<uSeen.z-1.2&&r<.105+.02*sin(gl_FragCoord.x*.9)*sin(gl_FragCoord.y*.9)) discard; }
`;
export function toonMaterial() {
  const steps = new T.DataTexture(new Uint8Array([120, 185, 232, 255]), 4, 1, T.RedFormat);
  steps.needsUpdate = true;
  const m = new T.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fx);
    if (CITY) sh.fragmentShader = sh.fragmentShader.replace("void main() {", "uniform vec3 uSeen;\nvoid main() {\n" + CUT);
    sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight+=diffuseColor.rgb*pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.)*.55;\n#include <opaque_fragment>");
  };
  return m;
}

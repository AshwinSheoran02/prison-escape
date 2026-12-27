// Style trials, chosen with ?look=card, ?look=ink or ?look=blue in the address.
import * as THREE from "three";
export type LookName = "" | "card" | "ink" | "blue" | "echo";
/** The city page sets this before anything loads. */
export const CITY = !!(window as { CITY?: boolean }).CITY;
const asked = (CITY ? "echo" : new URLSearchParams(location.search).get("look") ?? "") as LookName;
/** The blind hero: ink, but only what makes a sound can be seen. */
export const ECHO = asked === "echo";
export const LOOK: LookName = ECHO ? "ink" : asked;
/** True while the prisoner is being built, so their colours are left alone. */
export const cast = { keep: false };
const hsl = { h: 0, s: 0, l: 0 }, c = new THREE.Color();
const near = (h: number, list: [number, string][]) => list.reduce((a, b) => (Math.abs(b[0] - h) < Math.abs(a[0] - h) ? b : a))[1];
/** Turns any colour of the game into one that belongs to the chosen look. */
export function tone(color: string, glow = false): string {
  if (!LOOK || cast.keep || !color.startsWith("#")) return color;
  c.set(color).getHSL(hsl, THREE.SRGBColorSpace);
  const { h, s, l } = hsl;
  if (LOOK === "blue") return glow ? "#7fb6ff" : `#${c.setHSL(0.605, 0.72, 0.2 + l * 0.2, THREE.SRGBColorSpace).getHexString()}`;
  if (LOOK === "ink") return glow ? "#e8e2d2" : `#${c.setHSL(0.1, 0.04, Math.min(0.92, l * 1.05), THREE.SRGBColorSpace).getHexString()}`;
  // Cardboard: greys and blues become board, strong colours become poster paint
  if (glow) return near(h, [[0, "#d8402f"], [0.12, "#f0b030"], [0.38, "#4f9a5a"], [0.52, "#3f8f9a"], [1, "#d8402f"]]);
  if (l > 0.86) return "#f3ead8";
  if (s < 0.32 || (h > 0.55 && h < 0.72)) return l < 0.32 ? "#6b5644" : l < 0.52 ? "#9c8265" : l < 0.7 ? "#b79c7c" : "#d0b897";
  return near(h, [[0, "#c8442f"], [0.08, "#c98645"], [0.13, "#e2ab3c"], [0.33, "#5f8f4a"], [0.47, "#3f8584"], [0.8, "#a8557a"], [1, "#c8442f"]]);
}

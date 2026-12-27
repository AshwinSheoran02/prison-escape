// Rain, bells and blows, all made in code.
let level = 0.9;
export const volume = (on: boolean) => { level = on ? 0.9 : 0; if (ctx) out.gain.setTargetAtTime(level, ctx.currentTime, 0.05); };
let ctx: AudioContext | null = null, out: GainNode, noiseBuf: AudioBuffer, rain: GainNode | null = null;
function ready() { try { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination); noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ctx.state === "suspended") void ctx.resume(); return true; } catch { return false; } }
function env(vol: number, len: number, delay = 0) { const g = ctx!.createGain(), t = ctx!.currentTime + delay; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); g.connect(out); return { g, t }; }
function tone(type: OscillatorType, a: number, b: number, len: number, vol: number, delay = 0) { const { g, t } = env(vol, len, delay), o = ctx!.createOscillator(); o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); o.connect(g); o.start(t); o.stop(t + len + 0.05); }
function hiss(freq: number, len: number, vol: number, q = 1, delay = 0) { const { g, t } = env(vol, len, delay), n = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(); n.buffer = noiseBuf; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; n.connect(f).connect(g); n.start(t, Math.random()); n.stop(t + len + 0.05); }
export function startRain() {
  if (!ready() || rain) return; rain = ctx!.createGain(); rain.gain.value = 0.035; rain.connect(out);
  for (const [f, q] of [[900, 0.4], [5200, 0.5]]) { const n = ctx!.createBufferSource(), b = ctx!.createBiquadFilter(); n.buffer = noiseBuf; n.loop = true; b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; n.connect(b).connect(rain); n.start(); }
}
export const hush = (on: boolean) => { if (rain && ctx) rain.gain.setTargetAtTime(on ? 0.012 : 0.035, ctx.currentTime, 0.3); };
export function sound(name: string, d: number, r: number) {
  if (!ctx) return; const v = 1 / (1 + d * 0.16);
  switch (name) {
    case "step": hiss(r ? 700 : 480, 0.06, r ? 0.16 : 0.07); return tone("sine", 95, 50, 0.07, r ? 0.12 : 0.05);
    case "jump": return hiss(1200, 0.16, 0.06, 0.7);
    case "land": hiss(260, 0.2, Math.min(0.5, 0.1 + r * 0.05)); return tone("sine", 110, 34, 0.25, Math.min(0.5, 0.12 + r * 0.05));
    case "tap": tone("square", 2100, 1500, 0.035, 0.08); return tone("sine", 1250, 1180, 0.9, 0.06, 0.02);
    case "swing": return hiss(1700, 0.13, 0.12 * v, 1.5);
    case "hit": hiss(900, 0.09, 0.4 * v); return tone("sine", 170, 55, 0.16, 0.4 * v);
    case "ko": hiss(500, 0.22, 0.6 * v); tone("sine", 150, 32, 0.35, 0.6 * v); return tone("square", 1700, 500, 0.06, 0.06 * v);
    case "wire": tone("sawtooth", 500, 1700, 0.18, 0.04); return hiss(3000, 0.3, 0.09, 2);
    case "let": return hiss(1400, 0.35, 0.08, 0.8);
    case "vault": return hiss(420, 0.16, 0.2);
    case "cock": hiss(1100, 0.5, 0.22 * v, 3); return tone("sine", 62, 48, 0.16, 0.4 * v);
    case "counter": tone("square", 2600, 900, 0.07, 0.12); hiss(700, 0.2, 0.6); return tone("sine", 190, 30, 0.4, 0.6);
    case "block": tone("square", 1900, 1700, 0.12, 0.09 * v); return hiss(2600, 0.1, 0.25 * v, 3);
    case "tick": return tone("square", 2300, 2100, 0.03, 0.12 * v);
    case "smash": hiss(1800, 0.7, 0.7, 0.4); return tone("sawtooth", 300, 25, 1.1, 0.3);
    case "job": return [220, 220].forEach((f, i) => tone("square", f, f * 1.5, 0.3, 0.05, i * 0.36));
    case "failed": return tone("triangle", 260, 90, 0.9, 0.2);
    case "alert": tone("square", 330, 330, 0.09, 0.07 * v); return tone("square", 495, 495, 0.16, 0.07 * v, 0.1);
    case "shot": hiss(1500, 0.3, 0.8 * v, 0.4); return tone("sine", 130, 38, 0.25, 0.6 * v);
    case "hurt": return tone("sawtooth", 170, 65, 0.25, 0.16);
    case "down": return tone("sine", 200, 40, 1.4, 0.3);
    case "saved": [392, 494, 587].forEach((f, i) => tone("triangle", f, f, 0.5, 0.1, i * 0.11)); return;
    case "won": [294, 440, 587, 740].forEach((f, i) => tone("triangle", f, f, 1.6, 0.1, 0.4 + i * 0.16)); return;
    case "bell": [110, 220, 262, 330, 440, 660].forEach((f, i) => tone("sine", f, f * 0.995, 5.5 - i * 0.7, 0.16 / (1 + i * 0.6) * (0.4 + v))); return;
  }
}

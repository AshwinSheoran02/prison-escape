// Every sound is made in code.
let ctx: AudioContext | null = null, on = true;
export const setSound = (v: boolean) => { on = v; };
function tone(type: OscillatorType, from: number, to: number, len: number, vol: number, delay = 0) {
  const t = ctx!.currentTime + delay, o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + len + 0.02);
}
export function play(name: string) {
  if (!on) return;
  try { ctx ??= new AudioContext(); if (ctx.state === "suspended") void ctx.resume(); } catch { return; }
  switch (name) {
    case "step": return tone("triangle", 130, 60, 0.07, 0.05);
    case "run": tone("triangle", 190, 55, 0.09, 0.13); return tone("square", 90, 50, 0.05, 0.035, 0.01);
    case "pickup": tone("sine", 880, 1320, 0.09, 0.06); return tone("sine", 1320, 1760, 0.12, 0.05, 0.07);
    case "door": return tone("sawtooth", 90, 180, 0.18, 0.04);
    case "throw": return tone("sine", 400, 900, 0.12, 0.06);
    case "clank": tone("square", 1900, 1200, 0.09, 0.05); return tone("square", 1300, 900, 0.14, 0.04, 0.09);
    case "jump": return tone("sine", 180, 420, 0.14, 0.05);
    case "land": tone("triangle", 120, 40, 0.16, 0.16); return tone("square", 70, 40, 0.08, 0.04);
    case "tap": tone("square", 2400, 1700, 0.05, 0.07); return tone("sine", 1500, 700, 0.5, 0.04, 0.04);
    case "stomp": tone("square", 300, 60, 0.2, 0.09); return tone("sawtooth", 900, 90, 0.5, 0.05, 0.05);
    case "use": tone("square", 520, 520, 0.08, 0.05); return tone("square", 780, 780, 0.12, 0.05, 0.09);
    case "alarm": case "siren": return tone("sawtooth", 520, 880, 0.4, 0.05);
    case "bray": for (let i = 0; i < 3; i++) { tone("sawtooth", 620, 700, 0.22, 0.08, i * 0.5); tone("sawtooth", 210, 170, 0.24, 0.1, i * 0.5 + 0.24); } return;
    case "caught": return tone("sawtooth", 420, 70, 0.7, 0.1);
    case "escaped": [523, 659, 784, 1047].forEach((f, i) => tone("triangle", f, f, 0.25, 0.12, i * 0.12));
  }
}

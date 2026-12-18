// Tiny synthesized sound: card flips, sparks, thuds and a victory arpeggio.
// No audio files, no network. M toggles mute.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.08, when = 0, slide = 0) {
  if (muted || !ensure()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sound = {
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
  draw() { tone(660, 0.09, "triangle", 0.05, 0, 220); },
  play() { tone(330, 0.12, "triangle", 0.09); tone(495, 0.14, "triangle", 0.07, 0.06); },
  attack() { tone(180, 0.16, "sawtooth", 0.06, 0, -110); },
  hurt() { tone(120, 0.2, "square", 0.05, 0, -50); },
  heal() { tone(523, 0.18, "sine", 0.07); tone(784, 0.22, "sine", 0.06, 0.09); },
  spark() { tone(1180, 0.1, "square", 0.04, 0, -700); },
  turn() { tone(440, 0.1, "sine", 0.06); tone(587, 0.12, "sine", 0.06, 0.08); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, "triangle", 0.09, i * 0.13)); },
  loss() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, "triangle", 0.08, i * 0.15)); },
};

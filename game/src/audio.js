// EMBERLINE GP — procedural WebAudio: engine, drift, impacts, countdown.
// No audio assets. AudioContext starts only after a user gesture; if audio
// is unavailable the game plays on silently — sound never blocks play.
export function makeAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    noise: null,
    noiseGain: null,
    muted: false,
    ready: false,
  };
}

export function initAudio(audio) {
  if (audio.ready) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    // Engine: sawtooth through a lowpass, pitch follows speed.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const eg = ctx.createGain();
    eg.gain.value = 0.0;
    osc.connect(lp); lp.connect(eg); eg.connect(master);
    osc.start();
    // Drift: looped white noise through a bandpass.
    const len = ctx.sampleRate * 1;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.8;
    const ng = ctx.createGain();
    ng.gain.value = 0.0;
    src.connect(bp); bp.connect(ng); ng.connect(master);
    src.start();
    audio.ctx = ctx;
    audio.master = master;
    audio.engineOsc = osc;
    audio.engineGain = eg;
    audio.noiseGain = ng;
    audio.ready = true;
  } catch {
    audio.ready = false;
  }
}

export function updateEngineSound(audio, speed, topSpeed, drifting, racing) {
  if (!audio.ready || audio.muted) return;
  try {
    const t = audio.ctx.currentTime;
    const frac = Math.min(1, Math.max(0, speed / topSpeed));
    audio.engineOsc.frequency.setTargetAtTime(52 + frac * 165 + (drifting ? 12 : 0), t, 0.06);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + frac * 0.075 : 0.0, t, 0.08);
    audio.noiseGain.gain.setTargetAtTime(drifting && racing ? 0.11 : 0.0, t, 0.05);
  } catch {
    // A failed update is never fatal to the frame.
  }
}

function beep(audio, freq, dur, type = 'sine', vol = 0.22) {
  if (!audio.ready || audio.muted) return;
  try {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g); g.connect(audio.master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // ignore
  }
}

export function playCountdownBeep(audio, final) {
  beep(audio, final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.16);
}

export function playThud(audio) {
  beep(audio, 90, 0.16, 'triangle', 0.3);
}

export function playWinJingle(audio) {
  if (!audio.ready || audio.muted) return;
  [523, 659, 784, 1046].forEach((f, i) => {
    setTimeout(() => beep(audio, f, 0.22, 'triangle', 0.2), i * 130);
  });
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.32;
  return audio.muted;
}

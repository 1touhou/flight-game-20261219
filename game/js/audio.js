// WebAudio engine hum, wind and cues. No audio files; silent until a user gesture.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lowpass).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = noise; wind.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(band).connect(windGain).connect(ctx.destination);
    wind.start();
  }

  function blip(freq, seconds, type = 'sine', volume = 0.16, slideTo = null) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + seconds);
  }

  return {
    ensureStarted,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    updateEngine(throttle, knots, running) {
      if (!ctx) return;
      const on = running && !muted;
      engineOsc.frequency.value = 52 + throttle * 95;
      engineGain.gain.value = on ? 0.028 + throttle * 0.05 : 0;
      windGain.gain.value = on ? Math.min(0.05, knots / 3200) : 0;
    },
    ringChime() { blip(880, 0.18); setTimeout(() => blip(1318, 0.26), 90); },
    dropThud() { blip(120, 0.22, 'triangle', 0.22, 55); },
    stallHorn() { blip(392, 0.14, 'square', 0.05); },
    touchdown() { blip(90, 0.3, 'triangle', 0.25, 45); },
    crash() { blip(160, 0.7, 'sawtooth', 0.2, 38); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.34), i * 130)); },
  };
}

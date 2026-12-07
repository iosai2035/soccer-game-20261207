// All sound is synthesised live with WebAudio — no audio files, no network.
// A kick is a low thump, the whistle is two tones, a goal is a crowd swell
// built from filtered noise, and the ambience is a quiet looped crowd bed.

export function createAudio() {
  let context = null;
  let master = null;
  let ambience = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  /** Call from any user gesture: unlocks audio and starts the crowd bed. */
  function unlock() {
    if (!ensure()) return;
    if (context.state === 'suspended') context.resume().catch(() => {});
    startAmbience();
  }

  function noiseBuffer(seconds) {
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startAmbience() {
    if (ambience || !context) return;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(3);
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    const gain = context.createGain();
    gain.gain.value = 0.035;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    ambience = { source, gain };
  }

  function setAmbience(level) {
    if (ambience) ambience.gain.gain.setTargetAtTime(0.02 + level * 0.05, context.currentTime, 0.4);
  }

  function thump(power) {
    if (!ensure()) return;
    const t = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 60, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.5 + power * 0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  function whistle(kind) {
    if (!ensure()) return;
    const t = context.currentTime;
    const notes = kind === 'long' ? [0, 0.35, 0.7] : kind === 'goal' ? [0, 0.22] : [0];
    const dur = kind === 'long' ? 0.32 : 0.2;
    notes.forEach((offset) => {
      const osc = context.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const gain = context.createGain();
      const start = t + offset;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.setValueAtTime(0.12, start + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /** A goal cheer: a noise swell that rises, holds, then fades. */
  function cheer() {
    if (!ensure()) return;
    const t = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(2.5);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1400, t + 0.5);
    filter.frequency.linearRampToValueAtTime(800, t + 2.2);
    filter.Q.value = 0.8;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.35);
    gain.gain.setValueAtTime(0.5, t + 1.1);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
    source.stop(t + 2.5);
    setAmbience(1);
    window.setTimeout(() => setAmbience(0.25), 2600);
  }

  function click() {
    if (!ensure()) return;
    const t = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  /** The crowd's groan when a shot flies just past the post. */
  function ooh() {
    if (!ensure()) return;
    const t = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer(1.2);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.linearRampToValueAtTime(420, t + 0.9);
    filter.Q.value = 0.7;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.22, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
    source.stop(t + 1.2);
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.9;
    return muted;
  }

  return {
    unlock,
    thump,
    whistle,
    cheer,
    ooh,
    click,
    toggleMute,
    setAmbience,
    isMuted: () => muted,
  };
}

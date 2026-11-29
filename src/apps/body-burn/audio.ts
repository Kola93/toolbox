let ctx: AudioContext | null = null;

// Must be called from a tap; browsers only allow audio after a user gesture.
export function unlockAudio() {
  try {
    if (!ctx) ctx = new AudioContext();
    void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function beep(freq = 880, ms = 130, volume = 0.25) {
  if (!ctx || ctx.state !== 'running') return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime;
  o.frequency.value = freq;
  g.gain.setValueAtTime(volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + ms / 1000 + 0.02);
}

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

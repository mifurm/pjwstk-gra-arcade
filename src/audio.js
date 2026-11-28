// Nokia-style piezo beeps: square-wave tones from [[frequencyHz, durationMs], ...] patterns
// (0 Hz = rest). The AudioContext is created lazily from a user gesture (browser autoplay rules).
export function createAudio({ storage = null, AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  let context = null;
  let enabled = storage ? storage.getBool('sound', true) : true;

  function ensureContext() {
    if (!AudioContextClass) return null;
    if (!context) {
      try {
        context = new AudioContextClass();
      } catch {
        return null;
      }
    }
    if (context.state === 'suspended') context.resume?.();
    return context;
  }

  function play(pattern) {
    if (!enabled || !pattern?.length) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    let at = now + 0.004;
    for (const [frequency, ms] of pattern) {
      const seconds = ms / 1000;
      if (frequency > 0) {
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = 'square';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.045, at + Math.min(0.003, seconds / 3));
        gain.gain.setValueAtTime(0.045, Math.max(at, at + seconds - 0.004));
        gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start(at);
        oscillator.stop(at + seconds + 0.01);
      }
      at += seconds;
    }
  }

  return {
    get enabled() {
      return enabled;
    },
    setEnabled(value) {
      enabled = Boolean(value);
      storage?.setBool('sound', enabled);
    },
    toggle() {
      this.setEnabled(!enabled);
      return enabled;
    },
    unlock: ensureContext,
    play,
  };
}

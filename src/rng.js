// Small deterministic PRNG (mulberry32). All game randomness must come from here so that
// runs are reproducible from a seed (`?seed=123` in the page URL, fixed seeds in tests).
export function createRng(seed = 1) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    next,
    // integer in [0, max)
    int: (max) => Math.floor(next() * max),
    // integer in [min, max] (inclusive)
    range: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)],
    shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
    getState: () => state,
    setState(value) {
      state = value >>> 0;
    },
  };
}

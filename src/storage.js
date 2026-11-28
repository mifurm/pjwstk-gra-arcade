// Persistent settings and records. localStorage can be missing or throw (private mode, blocked
// cookies, sandboxed iframes), so everything falls back to memory and never throws.
const PREFIX = 'arcade3310:';

export function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createStorage(backend = null) {
  const memory = new Map();
  let degraded = false; // once a write fails the backend can no longer be trusted to hold our latest values

  function read(key) {
    if (!degraded) {
      try {
        const value = backend?.getItem(PREFIX + key);
        if (value !== null && value !== undefined) return value;
      } catch {
        // fall through to memory
      }
    }
    return memory.get(key) ?? null;
  }

  function write(key, value) {
    memory.set(key, String(value));
    try {
      backend?.setItem(PREFIX + key, String(value));
    } catch {
      degraded = true; // e.g. quota exceeded: keep working from memory
    }
  }

  return {
    getNumber(key, fallback = 0) {
      const raw = read(key);
      const value = raw === null ? Number.NaN : Number(raw);
      return Number.isFinite(value) ? value : fallback;
    },
    setNumber: (key, value) => write(key, value),
    getString: (key, fallback = null) => read(key) ?? fallback,
    setString: (key, value) => write(key, value),
    getBool(key, fallback) {
      const raw = read(key);
      return raw === null ? fallback : raw === '1';
    },
    setBool: (key, value) => write(key, value ? '1' : '0'),
  };
}

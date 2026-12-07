/** Per-device storage. Every access is guarded: private mode or blocked storage must not break the page. */
const PREFIX = "qiskit2026:";

export function load<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: progress just isn't remembered */
  }
}

export function remove(key: string) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

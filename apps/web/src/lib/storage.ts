/** localStorage and sessionStorage, which can be missing (private windows) or full. */
const area = (session: boolean): Storage | null => {
  try {
    return session ? sessionStorage : localStorage;
  } catch {
    return null;
  }
};
export function load<T>(key: string, session = false): T | null {
  try {
    const v = area(session)?.getItem(`meridian.${key}`);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}
export function save(key: string, value: unknown, session = false): boolean {
  try {
    area(session)?.setItem(`meridian.${key}`, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function drop(key: string, session = false): void {
  try {
    area(session)?.removeItem(`meridian.${key}`);
  } catch {
    // Nothing to drop.
  }
}
export function keys(prefix: string): string[] {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith(`meridian.${prefix}`)).map((k) => k.slice(9));
  } catch {
    return [];
  }
}

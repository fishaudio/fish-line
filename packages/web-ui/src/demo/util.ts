/** Small seeded PRNG so every load of the demo produces the same data. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a: turns a string key into a PRNG seed or a short cache suffix. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function seededRandom(key: string): () => number {
  return mulberry32(hashString(key));
}

export function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export function timeOf(isoString: string): number {
  return new Date(isoString).getTime();
}

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Phone speech runs at about 15 characters per second; nothing is shorter than 1.2s. */
export function speakMs(text: string): number {
  return Math.max(1200, Math.round((text.length / 15) * SECOND));
}

/** `daysAgo` days before `now`, at a fixed local time of day. */
export function localTime(now: number, daysAgo: number, hours: number, minutes: number): number {
  const date = new Date(now);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() - daysAgo,
    hours,
    minutes,
  ).getTime();
}

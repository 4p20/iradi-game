/**
 * Pure deterministic Mulberry32 PRNG with zero Node or browser dependencies.
 */
export function hashStringToSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface Prng {
  next(): number;
  range(min: number, max: number): number;
}

export function createPrng(seedInput: string | number): Prng {
  let state = typeof seedInput === 'number' ? seedInput >>> 0 : hashStringToSeed(seedInput);
  if (state === 0) {
    state = 0x9e3779b9;
  }

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const range = (min: number, max: number): number => {
    return min + (max - min) * next();
  };

  return { next, range };
}

// rng.js -- the one source of chance in the game.
//
// Every region, item drop and encounter roll comes out of this file, so a seed is the whole
// mountain: the same seed always builds the same pass. There is no Math.random and no clock
// anywhere in game/src, which is what makes the screenshot modes reproducible frame for frame.

/** splitmix32: one 32-bit state in, one well-mixed 32-bit word out. */
function splitmix32(a) {
  a = (a + 0x9e3779b9) | 0;
  let t = a ^ (a >>> 16);
  t = Math.imul(t, 0x21f0aaad);
  t = t ^ (t >>> 15);
  t = Math.imul(t, 0x735a2d97);
  return (t ^ (t >>> 15)) >>> 0;
}

/** A 32-bit hash of a string: how region names and quest words become numbers. */
export function hashText(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return splitmix32(h);
}

/** A stable seed for one part of the world: rngFor(seed, 'region', 4, visits). */
export function mixSeed(...parts) {
  let h = 0x2545f491;
  for (const part of parts) {
    const n = typeof part === 'number' ? part | 0 : hashText(String(part));
    h = splitmix32((h ^ n) >>> 0);
  }
  return h >>> 0;
}

/**
 * A small deterministic generator: `next()` is a float in [0,1), `int(n)` one of [0,n), `range`
 * both ends included, `chance(p)` a coin of that weight, `pick` one of a list, `shuffle` a seeded
 * Fisher-Yates copy, `dice(count, sides)` the damage rolls, and `fork` a branch of the stream.
 */
export function makeRng(seed) {
  let state = (seed | 0) >>> 0;
  const next = () => splitmix32((state = (state + 1) | 0)) / 4294967296;
  return {
    next,
    int: (n) => Math.floor(next() * n),
    range: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    chance: (p) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle: (list) => {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const swap = out[i];
        out[i] = out[j];
        out[j] = swap;
      }
      return out;
    },
    dice: (count, sides) => {
      let total = 0;
      for (let i = 0; i < count; i++) total += 1 + Math.floor(next() * sides);
      return total;
    },
    // A fork never disturbs the parent stream, which is what keeps one seed one mountain.
    fork: (...parts) => makeRng(mixSeed(state, ...parts)),
  };
}

/** A generator for one named part of a run: rngFor(seed, 'quest'), rngFor(seed, 'region', 3, 1). */
export function rngFor(seed, ...parts) {
  return makeRng(mixSeed(seed, ...parts));
}

/** Turn a user-typed seed ("1", "frostmaw", "") into the integer the world is built from. */
export function parseSeed(text) {
  const trimmed = String(text ?? '').trim();
  if (trimmed === '') return 1;
  if (/^\d+$/.test(trimmed)) return (Number(trimmed) % 1000000) | 0;
  return hashText(trimmed) % 1000000;
}

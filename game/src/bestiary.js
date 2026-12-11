// bestiary.js -- what lives in the pass.
//
// The `tags` are the hooks the encounter card hangs its options on: an `animal` is bought off
// with meat, a `pack` beast is worth meeting in a chute, a `night` thing breaks off from a lantern
// flare, a `cursed` one is unmade by the charm alone, a `thief` takes gear instead of blood: a
// different right answer per creature, per piece of gear, per tile underfoot.

export const BEASTS = {
  wolf: {
    glyph: 'w', name: 'Ridge Wolf', fg: '#8595a1',
    hp: 7, dmg: [1, 3, 1], speed: 1, nerve: 4,
    tags: ['animal', 'pack', 'hungry'],
    line: 'lean, and it has been watching you climb',
  },
  lynx: {
    glyph: 'f', name: 'Snow Lynx', fg: '#d2aa99',
    hp: 6, dmg: [1, 5, 1], speed: 2, nerve: 3,
    tags: ['animal', 'night', 'quick'],
    line: 'fast over snow — it will be on you in one turn',
  },
  ibex: {
    glyph: 'y', name: 'Bellwether Ibex', fg: '#854c30',
    hp: 10, dmg: [2, 3, 1], speed: 1, nerve: 6,
    tags: ['animal', 'heavy', 'territory'],
    line: 'it holds the ledge and means to keep it',
  },
  serpent: {
    glyph: 's', name: 'Scree Serpent', fg: '#346524',
    hp: 5, dmg: [1, 3, 0], speed: 1, nerve: 2, venom: 2,
    tags: ['animal', 'venom', 'low'],
    line: 'coiled in the loose stone, hard to see and harder to miss',
  },
  raven: {
    glyph: 'v', name: 'Hoar Raven', fg: '#4e4a4e',
    hp: 4, dmg: [1, 2, 0], speed: 2, nerve: 1,
    tags: ['animal', 'thief', 'flier'],
    line: 'it wants what is in your pack, not what is in your veins',
  },
  shade: {
    glyph: 'm', name: 'Mire-Shade', fg: '#442434',
    hp: 8, dmg: [1, 4, 1], speed: 1, nerve: 9, warded: true,
    tags: ['cursed', 'night'],
    line: 'cold smoke in the shape of a man; iron goes straight through',
  },
  bear: {
    glyph: 'B', name: 'Hoarfrost Bear', fg: '#deeed6',
    hp: 16, dmg: [2, 4, 1], speed: 1, nerve: 7,
    tags: ['animal', 'heavy', 'hungry'],
    line: 'thin from the winter, and far too close',
  },
};

/** The quest beast: one per seed, named by src/quest.js, stronger than anything else in the pass. */
export const BEAST_LORD = {
  key: 'lord', glyph: 'W', fg: '#d04648',
  hp: 22, dmg: [2, 5, 1], speed: 1, nerve: 12,
  tags: ['animal', 'pack', 'heavy', 'lord'],
  line: 'the one the trailhead sent you for',
};

/** Make a live creature from a template: the live copy carries its own wounds and its own mood. */
export function spawn(key, x, y, template) {
  const def = template ?? BEASTS[key];
  return {
    key, x, y, def,
    glyph: def.glyph,
    name: def.name,
    hp: def.hp,
    maxHp: def.hp,
    // mood: 'asleep' has not seen you, 'watching' has, 'closing' is coming, 'fled' is done.
    mood: 'asleep',
    wounded: false,
    snared: 0,
    fed: false,
    turnsSeen: 0,
  };
}

export const hasTag = (creature, tag) => creature.def.tags.includes(tag);

/** The one-line state the encounter card prints under the creature's name. */
export function moodLine(creature) {
  if (creature.snared > 0) return `snared — ${creature.snared} turn${creature.snared === 1 ? '' : 's'} before it works free`;
  if (creature.fed) return 'nose down in the meat you threw';
  if (creature.wounded) return `bleeding (${creature.hp} of ${creature.maxHp} left) — one more may do it`;
  if (creature.mood === 'closing') return `closing — ${creature.def.line}`;
  if (creature.mood === 'watching') return `watching you — ${creature.def.line}`;
  return creature.def.line;
}

// gear.js -- what you can be carrying, and what each piece lets you do.
//
// Gear is the whole decision economy. A piece is never a +1: it is a door into ground you could
// not cross (`opens`) and a line on the encounter card you would not otherwise be offered
// (`offers`). Walk past the pick and the ice stays shut; walk past the meat and a hungry wolf can
// only be fought. Nothing is bought: it is all found lying in the pass.

export const GEAR = {
  pick: {
    glyph: '/', name: 'Iron Pick', short: 'pick',
    opens: 'chips through walls of ice',
    offers: 'strike for 2d4+2, loud',
    weight: 1,
  },
  rope: {
    glyph: ')', name: 'Coil of Rope', short: 'rope',
    opens: 'spans a chasm',
    offers: 'snare a beast where it stands',
    weight: 1,
  },
  lantern: {
    glyph: 'φ', name: 'Tallow Lantern', short: 'lantern',
    opens: 'lights the covered dark',
    offers: 'flare it: night things break off',
    weight: 1,
  },
  furs: {
    glyph: '[', name: 'Elk-Hide Furs', short: 'furs',
    opens: 'holds the cold at bay',
    offers: 'take a bite on the hide',
    weight: 2,
  },
  charm: {
    glyph: '=', name: 'Charm of Still Air', short: 'charm',
    opens: 'parts the hex-mist',
    offers: 'raise it: a shade is unmade',
    weight: 0,
  },
  sling: {
    glyph: '}', name: 'Hide Sling', short: 'sling',
    opens: 'reaches two tiles off',
    offers: 'sling a stone before it closes',
    weight: 1,
  },
  meat: {
    glyph: '%', name: 'Dried Meat', short: 'meat', stack: true,
    opens: 'buys off a hungry animal',
    offers: 'toss it: the beast takes the meat, not you',
    weight: 0,
  },
  draught: {
    glyph: '!', name: 'Bitter Draught', short: 'draught', stack: true,
    opens: 'mends 8 blood where you stand',
    offers: 'drink mid-fight, and lose the turn',
    weight: 0,
  },
  relic: {
    glyph: '†', name: 'The Relic', short: 'relic', quest: true,
    opens: 'the thing you came for',
    offers: 'it hums when the beast is near',
    weight: 1,
  },
};

/** The order the gear panel lists in, so the panel never jumps around between turns. */
export const GEAR_ORDER = ['pick', 'rope', 'lantern', 'furs', 'charm', 'sling', 'meat', 'draught', 'relic'];

// A pack is a plain count by key, which is all it needs to be.
export const emptyPack = () => ({});
export const carries = (pack, key) => (pack[key] ?? 0) > 0;
export const countOf = (pack, key) => pack[key] ?? 0;

/** Put gear in the pack; stackables stack, the rest are one each. */
export function take(pack, key, many = 1) {
  const def = GEAR[key];
  if (def === undefined) return pack;
  pack[key] = def.stack === true ? (pack[key] ?? 0) + many : 1;
  return pack;
}

/** Spend one of a stackable (meat, draught). Returns true when there was one to spend. */
export function spend(pack, key) {
  if (!carries(pack, key)) return false;
  pack[key] -= 1;
  if (pack[key] <= 0) delete pack[key];
  return true;
}

/** The lines the GEAR panel draws: glyph, name, what it opens, and how many are left. */
export function packLines(pack) {
  return GEAR_ORDER.filter((key) => carries(pack, key)).map((key) => ({
    key,
    glyph: GEAR[key].glyph,
    name: GEAR[key].name,
    opens: GEAR[key].opens,
    count: GEAR[key].stack === true ? pack[key] : 0,
  }));
}

/** The gear found in the pass that you are still without -- the panel shows this as what you lack. */
export function missingLines(pack) {
  return ['pick', 'rope', 'lantern', 'furs', 'charm'].filter((key) => !carries(pack, key)).map((key) => ({
    key,
    glyph: GEAR[key].glyph,
    name: GEAR[key].name,
    opens: GEAR[key].opens,
  }));
}

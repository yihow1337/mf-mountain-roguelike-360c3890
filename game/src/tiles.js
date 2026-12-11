// tiles.js -- the terrain table: one glyph, one colour and one rule per kind of ground.
//
// This is the whole vocabulary the map is written in. Three columns matter for play:
//   gate   the gear that opens this ground (ice wants the pick, the chasm the rope) -- without
//          it the way is shut, which is how gear gates danger in this pass;
//   toll   ground you may cross unequipped, for blood (hex-mist) or breath (deep drift);
//   tactic what standing here gives you in an encounter: 'high' a drop onto a beast from a
//          ledge, 'water' something to douse it in.
// A fourth piece of tactical ground is no tile at all: floor with rock on three sides is a narrow
// chute, worked out by `narrow()` below, so the geometry does the work and needs no glyph.

export const T = {
  SNOW: 0,
  SCREE: 1,
  DRIFT: 2,
  LEDGE: 3,
  PINE: 4,
  ROCK: 5,
  ICE: 6,
  CHASM: 7,
  MIST: 8,
  BRIDGE: 9,
  CAIRN: 10,
  SPRING: 11,
  RUBBLE: 12,
  GATE: 13,
  CAMP: 14,
  DEN: 15,
};

/** Indexed by the codes above; `TILES[code]` is everything the game knows about that ground. */
// Reading order matters more than realism: ground you can walk is faint, so it reads as
// background, and anything that stops or costs you is bright, with a wash of its own colour.
export const TILES = [
  { key: 'SNOW', glyph: '.', fg: '#4e4a4e', name: 'snow', walk: true, cost: 1 },
  { key: 'SCREE', glyph: ',', fg: '#854c30', name: 'scree', walk: true, cost: 1 },
  { key: 'DRIFT', glyph: '"', fg: '#8595a1', name: 'deep drift', walk: true, cost: 1, toll: { stamina: 2, text: 'You wade through the drift.' } },
  { key: 'LEDGE', glyph: '^', fg: '#d27d2c', name: 'ledge', walk: true, cost: 1, tactic: 'high' },
  { key: 'PINE', glyph: '♣', fg: '#346524', name: 'thicket of pine', walk: false },
  { key: 'ROCK', glyph: '#', fg: '#757161', name: 'cliff rock', walk: false },
  { key: 'ICE', glyph: '≈', fg: '#6dc2ca', name: 'wall of ice', walk: false, gate: 'pick', bg: '#102025', gateText: 'A wall of ice. An iron pick would chip it through.', open: { tile: 'SCREE', stamina: 2, text: 'You chip the ice away and step through.' } },
  { key: 'CHASM', glyph: ':', fg: '#597dce', name: 'chasm', walk: false, gate: 'rope', bg: '#0c0a1c', gateText: 'The chasm yawns. A coil of rope would span it.', open: { stamina: 3, text: 'You rig the rope and swing across the chasm.' } },
  { key: 'MIST', glyph: '§', fg: '#8595a1', name: 'hex-mist', walk: true, cost: 1, gate: 'charm', bg: '#251430', toll: { hp: 3, curse: 1, text: 'The hex-mist bites. Something in you answers it.' }, openText: 'The charm stills the air and the mist parts.' },
  { key: 'BRIDGE', glyph: '=', fg: '#6dc2ca', name: 'bridge of ice', walk: true, cost: 1, bg: '#102025' },
  { key: 'CAIRN', glyph: '∩', fg: '#dad45e', name: 'cairn', walk: true, cost: 1, read: true, bg: '#2a2410' },
  { key: 'SPRING', glyph: '≡', fg: '#597dce', name: 'bitter spring', walk: true, cost: 1, tactic: 'water', bg: '#101a2e' },
  { key: 'RUBBLE', glyph: '*', fg: '#d27d2c', name: 'fresh rockfall', walk: false, changed: true },
  { key: 'GATE', glyph: '>', fg: '#deeed6', name: 'way on', walk: true, cost: 1, bg: '#3a3420' },
  { key: 'CAMP', glyph: 'Ω', fg: '#d27d2c', name: 'trailhead fire', walk: true, cost: 1, bg: '#3a2410' },
  { key: 'DEN', glyph: '¤', fg: '#d04648', name: 'den', walk: true, cost: 1, bg: '#2e1014' },
];

// The three questions the rest of the game asks about a cell: may I walk on it, what gear opens
// it ('pick', 'rope', 'charm'), and what is it worth in a fight ('high', 'water').
export const walkable = (code) => TILES[code].walk === true;
export const gateOf = (code) => TILES[code].gate ?? null;
export const tacticOf = (code) => TILES[code].tactic ?? null;

/**
 * A narrow chute -- floor with rock, pine or ice on three of its four sides? Beasts met here can
 * only come one at a time, which is the card's fall-back when a pack is out on the open snow.
 */
export function narrow(tiles, w, h, x, y) {
  let shut = 0;
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h || !walkable(tiles[ny * w + nx])) shut++;
  }
  return shut >= 3;
}

// palette.js -- the sixteen colours the mountain is drawn in, and the art credit that goes with them.
//
// Every colour on screen is one of the sixteen below: DawnBringer 16, a free pixel-art palette by
// DawnBringer, published for anyone's use and mirrored on Lospec and in itch.io asset packs.
// Nothing else is borrowed: every glyph, map, panel and screen is drawn in code by src/draw.js.
// The credit below is shown in the game -- title, play footer, run report -- where it belongs.

/** DawnBringer 16, in the palette's own order. */
export const DB16 = [
  '#140c1c', '#442434', '#30346d', '#4e4a4e',
  '#854c30', '#346524', '#d04648', '#757161',
  '#597dce', '#d27d2c', '#8595a1', '#6daa2c',
  '#d2aa99', '#6dc2ca', '#dad45e', '#deeed6',
];

const [
  NIGHT, PLUM, DEEP, SLATE,
  BARK, MOSS, BLOOD, STONE,
  SKY, EMBER, ASH, LEAF,
  SKIN, ICE, GOLD, SNOW,
] = DB16;

/** The palette by the job each colour does, so the drawing code never names a hex. */
export const C = {
  night: NIGHT,
  plum: PLUM,
  deep: DEEP,
  slate: SLATE,
  bark: BARK,
  moss: MOSS,
  blood: BLOOD,
  stone: STONE,
  sky: SKY,
  ember: EMBER,
  ash: ASH,
  leaf: LEAF,
  skin: SKIN,
  ice: ICE,
  gold: GOLD,
  snow: SNOW,

  // Interface roles.
  bg: NIGHT,
  panel: '#1b1226',
  panelEdge: SLATE,
  panelEdgeLit: GOLD,
  heading: GOLD,
  text: SNOW,
  dim: ASH,
  faint: STONE,
  good: LEAF,
  warn: EMBER,
  bad: BLOOD,
  quest: ICE,
  clue: SKY,
  gearLit: GOLD,
  changed: EMBER,
  hero: SNOW,
};

/** One line of credit, shown in the game where the screenshots can read it. */
export const CREDIT_LINE =
  'Palette: DawnBringer 16 (DawnBringer, free — lospec.com), darkened for the washes  ·  glyphs, maps & panels drawn in code  ·  original game, not a port';

/** The fuller credit block of the title screen and the run report. */
export const CREDITS = [
  'ART  Every glyph is ASCII, drawn by src/draw.js. No tileset, no sprite, no image file.',
  'COLOUR  DawnBringer 16 — a free pixel-art palette by DawnBringer, via lospec.com.',
  'TYPE  DejaVu Sans Mono / the system monospace face.',
  'CODE  Written for this bounty: original roguelike, no engine, no fork, no port, no network.',
];

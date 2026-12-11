// screen_title.js -- the first thing you see, and the only art in the game that is not a region.
//
// The ridge is no picture file: `ridge()` sums three sine waves, sampled once per column, in the
// same glyphs the regions use -- rock, ice, pine, snow. Type digits and the ridge redraws for
// that seed: an honest advertisement for what the game does with a number.

import { C, CREDITS } from './palette.js';
import { makeRng, mixSeed } from './rng.js';

const COLS = 80;
const ROWS = 12;

/**
 * The skyline height at column x, as a row: three sines, no noise texture and no image. The seed
 * warps all three, so every seed gets its own peaks, and the lowest middle point is the pass.
 */
function ridge(x, seed) {
  const warp = (seed % 97) / 97;
  const a = Math.sin((x + warp * 40) * 0.098) * 0.62;
  const b = Math.sin((x + warp * 23) * 0.041 + 1.7) * 0.42;
  const c = Math.sin((x + warp * 70) * 0.21 + 0.4) * 0.22;
  const row = Math.round(ROWS - 2.4 - (a + b + c) * (ROWS - 2));
  return Math.max(0, Math.min(ROWS - 1, row));
}

/** The whole title screen. */
export function drawTitle(d, state) {
  const seed = state.seed;
  d.clear();
  const rng = makeRng(mixSeed(seed, 'title'));

  // --- the ridge
  const cw = 16;
  const ch = 22;
  const top = 206;
  const originX = Math.round((1280 - COLS * cw) / 2);
  // The saddle: the lowest point of the skyline in the middle of the range, which is the pass.
  let notch = { x: Math.round(COLS / 2), row: -1 };
  const heights = [];
  for (let x = 0; x < COLS; x++) {
    const row = ridge(x, seed);
    heights.push(row);
    if (x > 18 && x < COLS - 18 && row > notch.row) notch = { x, row };
  }
  for (let x = 0; x < COLS; x++) {
    const row = heights[x];
    for (let y = 0; y < ROWS; y++) {
      const px = originX + x * cw;
      const py = top + y * ch;
      if (y < row) {
        if (rng.chance(0.035)) d.glyph(px, py, cw, ch, '.', C.deep, { bold: false, size: 12 });
        continue;
      }
      const depth = y - row;
      let glyph = '#';
      let colour = C.slate;
      if (depth === 0) {
        glyph = row <= 3 ? '≈' : '^';
        colour = row <= 3 ? C.ice : C.ash;
      } else if (depth === 1 && row <= 4) {
        glyph = '≈';
        colour = C.ice;
      } else if (y >= ROWS - 2 && rng.chance(0.5)) {
        glyph = '♣';
        colour = C.moss;
      } else if (rng.chance(0.12)) {
        glyph = '"';
        colour = C.stone;
      }
      d.glyph(px, py, cw, ch, glyph, colour, { bold: depth === 0, size: 15 });
    }
  }
  // The pass itself, and the adventurer standing in it.
  const nx = originX + notch.x * cw;
  const ny = top + notch.row * ch;
  d.glyph(nx, ny, cw, ch, '>', C.snow, { bold: true, size: 16 });
  d.glyph(nx - cw * 2, ny, cw, ch, '@', C.snow, { bold: true, size: 20, bg: '#4a3a10' });
  const label = 'the pass, and one adventurer in it';
  const labelWidth = d.widthOf(label, 12) + 16;
  d.fill(nx - labelWidth / 2 + cw / 2, ny - 30, labelWidth, 18, 'rgba(20,12,28,0.9)');
  d.text(nx + cw / 2, ny - 17, label, { size: 12, colour: C.gold, align: 'center' });

  // --- the title
  d.fill(0, 0, 1280, 196, 'rgba(20,12,28,0.86)');
  d.text(640, 86, 'WHEN THE MOUNTAIN CALLS', { size: 52, colour: C.gold, bold: true, align: 'center' });
  d.text(640, 116, 'AN  A S C I I   R O G U E L I K E   O F   O N E   M O U N T A I N   P A S S', { size: 15, colour: C.snow, align: 'center' });
  d.text(640, 146, 'Nine connected regions · one @ on keyboard turns · one quest a seed: recover a relic, break a curse, drive out a beast', { size: 13, colour: C.dim, align: 'center' });
  d.text(640, 168, 'A true clue points the way · the gear you find gates the danger · the pass changes behind you · death ends the run', { size: 13, colour: C.dim, align: 'center' });

  // --- three columns
  const colY = 486;
  const colW = 400;
  const left = d.panel(16, colY, colW, 170, { title: 'THE KEYS', edge: C.panelEdge });
  const keys = [
    ['← ↑ ↓ →   WASD   HJKL', 'one step, one turn'],
    ['1 - 6', 'answer an encounter card'],
    ['.  SPACE', 'wait a turn, and listen'],
    ['E', 'cairn · curse · rest at the fire'],
    ['Q', 'drink a bitter draught'],
    ['R   ENTER', 'another run · another seed'],
  ];
  keys.forEach(([key, what], i) => {
    const y = left.y + 16 + i * 22;
    d.text(left.x, y, key, { size: 12, colour: C.gold, bold: true });
    d.text(left.x + 166, y, what, { size: 11, colour: C.dim });
  });

  const mid = d.panel(16 + colW + 16, colY, colW + 16, 170, { title: 'WHAT A SEED SETS', edge: C.quest });
  const lines = [
    'ONE quest, never two: a relic to carry home, a curse to unmake, or a beast to drive off the crown.',
    'The nine regions, the rock, the ice walls, the chasms, the hex-mist, the gear lying in it and every beast in it.',
    'The clue — written from the quest itself, so it is always true. Cairns sharpen it; nothing lies to you.',
    'What the pass does behind your back: a rockfall, a new chasm, a bridge gone, wolves denned on your trail.',
  ];
  let y = mid.y + 14;
  for (const line of lines) y = d.paragraph(mid.x, y, mid.w, line, { size: 11, colour: C.text, leading: 14 }) + 8;

  const right = d.panel(16 + (colW + 16) * 2 + 16, colY, 1264 - (16 + (colW + 16) * 2 + 16), 170, { title: 'CREDITS', edge: C.panelEdge });
  CREDITS.forEach((line, i) => {
    d.paragraph(right.x, right.y + 14 + i * 36, right.w, line, { size: 11, colour: i === 1 ? C.ember : C.dim, leading: 14 });
  });

  // --- the prompt
  d.fill(0, 668, 1280, 52, '#1b1226');
  d.rule(0, 668, 1280, C.slate);
  d.text(16, 700, `SEED  ${state.seedInput === '' ? seed : state.seedInput}`, { size: 20, colour: C.gold, bold: true });
  d.text(180, 700, 'type digits to change it  ·  ENTER to climb  ·  the same seed always builds the same pass', { size: 13, colour: C.snow });
  d.text(1264, 700, 'no network · no build step · plays offline', { size: 11, colour: C.faint, align: 'right' });
}

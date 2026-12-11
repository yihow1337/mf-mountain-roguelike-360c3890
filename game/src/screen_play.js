// screen_play.js -- the frame the game is actually played on.
//
// One screen, no scrolling, nothing behind a menu: the region on the left at a size that survives
// being shrunk, the five standing questions down the right (src/panels.js), the decision of the
// moment across the bottom (src/card.js). The map is drawn in three passes -- ground, what lies
// on it, what is alive on it -- so a wolf is never under a glyph of snow.

import { C, CREDIT_LINE } from './palette.js';
import { TILES, T, walkable } from './tiles.js';
import { creatureAt, itemAt } from './region.js';
import { GEAR } from './gear.js';
import { drawQuest, drawClue, drawGear, drawChart, drawVitals } from './panels.js';
import { drawCard } from './card.js';
import { stride } from './path.js';

/** Where everything sits on a 1280 by 720 field. */
export const LAYOUT = {
  width: 1280,
  height: 720,
  header: { x: 0, y: 0, w: 1280, h: 42 },
  map: { x: 12, y: 44, w: 850, h: 462 },
  cells: { x: 23, y: 62, cw: 18, ch: 23 },
  card: { x: 12, y: 512, w: 850, h: 196 },
  quest: { x: 872, y: 44, w: 396, h: 112 },
  clue: { x: 872, y: 160, w: 396, h: 140 },
  gear: { x: 872, y: 304, w: 396, h: 150 },
  chart: { x: 872, y: 458, w: 396, h: 164 },
  vitals: { x: 872, y: 626, w: 396, h: 82 },
  footer: { x: 12, y: 718 },
};

/** Draw a whole frame of play. */
export function drawPlay(d, state) {
  d.clear();
  drawHeader(d, state);
  drawMap(d, state);
  drawQuest(d, LAYOUT.quest, state);
  drawClue(d, LAYOUT.clue, state);
  drawGear(d, LAYOUT.gear, state);
  drawChart(d, LAYOUT.chart, state);
  drawVitals(d, LAYOUT.vitals, state);
  drawCard(d, LAYOUT.card, state);
  drawFooter(d, state);
}

function drawHeader(d, state) {
  const { region } = state;
  d.fill(0, 0, LAYOUT.width, LAYOUT.header.h, '#1b1226');
  d.rule(0, LAYOUT.header.h - 1, LAYOUT.width, C.slate);
  const width = d.text(14, 27, 'WHEN THE MOUNTAIN CALLS', { size: 20, colour: C.gold, bold: true });
  d.text(22 + width, 27, 'an ASCII roguelike of one pass · nine regions · one quest a seed', { size: 11, colour: C.dim });

  const chips = [
    { label: 'SEED', value: String(state.seed), colour: C.snow },
    { label: 'TURN', value: String(state.turn), colour: C.snow },
    { label: 'REGION', value: `${region.id}/9 ${region.def.name}`, colour: C.gold },
    { label: 'COLD', value: '•'.repeat(region.def.cold + 1), colour: region.def.cold >= 2 ? C.ice : C.dim },
    { label: 'NOISE', value: `${state.noise}/10`, colour: state.noise >= 5 ? C.warn : C.dim },
  ];
  let x = LAYOUT.width - 14;
  for (const chip of chips.reverse()) {
    const valueWidth = d.widthOf(chip.value, 13, true);
    d.text(x, 27, chip.value, { size: 13, colour: chip.colour, bold: true, align: 'right' });
    const labelWidth = d.widthOf(chip.label, 10);
    d.text(x - valueWidth - 6, 27, chip.label, { size: 10, colour: C.faint, align: 'right' });
    x -= valueWidth + labelWidth + 22;
  }
}

/** The region: ground, then gear, then beasts, then the @. */
function drawMap(d, state) {
  const { region, player } = state;
  const { x: ox, y: oy, cw, ch } = LAYOUT.cells;
  const inner = d.panel(LAYOUT.map.x, LAYOUT.map.y, LAYOUT.map.w, LAYOUT.map.h, {
    title: `REGION ${region.id} OF 9 — THE ${region.def.name.toUpperCase()}`,
    note: `${region.def.blurb}${region.visits > 1 ? `  ·  crossing ${region.visits}` : ''}`,
    edge: region.changes.length > 0 ? C.changed : C.panelEdge,
    fillColour: '#120a1a',
  });
  const lit = sight(state);

  for (let y = 0; y < region.h; y++) {
    for (let x = 0; x < region.w; x++) {
      const at = y * region.w + x;
      const px = ox + x * cw;
      const py = oy + y * ch;
      const seen = lit === 0 || stride(player, { x, y }) <= lit;
      if (seen) region.seen[at] = 1;
      if (!seen && region.seen[at] === 0) continue;
      const dim = !seen;
      const code = region.tiles[at];
      const def = TILES[code];
      const fresh = region.fresh[at] === 1;
      let glyph = def.glyph;
      let colour = fresh ? C.changed : def.fg;
      if (code === T.GATE) {
        const exit = region.exits.find((e) => e.x === x && e.y === y);
        glyph = exit?.glyph ?? '>';
        colour = C.snow;
      }
      // The walkable trail is tinted, so the route reads before any single glyph does.
      const wash = fresh ? '#63370a' : def.bg ?? (region.trail[at] === 1 && walkable(code) ? '#171020' : null);
      if (wash !== null) d.fill(px, py, cw, ch, wash);
      if (fresh) d.stroke(px, py, cw, ch, '#d27d2c');
      d.glyph(px, py, cw, ch, glyph, colour, { alpha: dim ? 0.3 : 1, bold: code === T.ROCK || code === T.ICE || fresh });
      if (code === T.GATE && !dim) {
        const exit = region.exits.find((e) => e.x === x && e.y === y);
        if (exit !== undefined) {
          const label = String(exit.to);
          const ly = y === 0 ? py + ch + 1 : y === region.h - 1 ? py - 3 : py + ch - 2;
          d.text(px + cw / 2, ly, label, { size: 9, colour: C.ash, align: 'center', bold: true });
        }
      }
    }
  }

  for (const item of region.items) {
    if (lit !== 0 && stride(player, item) > lit) continue;
    const def = GEAR[item.key];
    d.glyph(ox + item.x * cw, oy + item.y * ch, cw, ch, def.glyph, item.key === 'relic' ? C.gold : C.gold, { bg: '#2a2010', bold: true });
  }

  for (const beast of region.creatures) {
    if (beast.hp <= 0) continue;
    if (lit !== 0 && stride(player, beast) > lit) continue;
    const hostile = beast.mood === 'closing';
    d.glyph(ox + beast.x * cw, oy + beast.y * ch, cw, ch, beast.glyph, beast.lord === true ? C.bad : beast.def.fg, {
      bg: hostile ? '#3a1414' : '#1d1526',
      bold: true,
    });
  }

  // The @ gets a lit cell and a gold edge: shrunk to a thumbnail, this is the one mark that still
  // says a person is standing in there.
  const px = ox + player.x * cw;
  const py = oy + player.y * ch;
  d.glyph(px, py, cw, ch, '@', '#140c1c', { bg: C.gold, bold: true, size: 19 });
  drawLegend(d, inner);
}

/** How far the adventurer can see: everything, unless the region is roofed over. */
function sight(state) {
  if (!state.region.dark) return 0;
  return state.player.pack.lantern > 0 ? 7 : 2;
}

/** The key to the map, in two rows under it: every glyph that carries a rule. */
function drawLegend(d, inner) {
  const rows = [
    [
      ['@', C.snow, 'you'],
      ['w f y s v m B', C.ash, 'beasts'],
      ['/ ) φ [ = } % !', C.gold, 'gear lying in the pass'],
      ['≈', C.ice, 'ice wall — the pick'],
      [':', C.sky, 'chasm — the rope'],
      ['§', C.ash, 'hex-mist — the charm'],
    ],
    [
      ['"', C.ash, 'drift — 2 breath'],
      ['^', C.ember, 'ledge — high ground'],
      ['∩', C.gold, 'cairn — a true line'],
      ['*', C.changed, 'rockfall — new since you passed'],
      ['> <', C.snow, 'the ways on and back, numbered'],
    ],
  ];
  rows.forEach((row, r) => {
    let x = inner.x;
    const y = inner.y + inner.h - 26 + r * 15;
    for (const [glyph, colour, text] of row) {
      const gw = d.text(x, y, glyph, { size: 12, colour, bold: true });
      const tw = d.text(x + gw + 5, y, text, { size: 10, colour: C.dim });
      x += gw + tw + 18;
    }
  });
}

function drawFooter(d, state) {
  d.text(LAYOUT.footer.x, LAYOUT.footer.y, CREDIT_LINE, { size: 10, colour: C.faint });
  d.text(LAYOUT.width - 12, LAYOUT.footer.y, 'one turn a keypress  ·  death ends the run', { size: 10, colour: C.faint, align: 'right' });
}

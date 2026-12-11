// card.js -- the wide panel under the map, which is one of three things.
//
//   the encounter card  a beast in front of you: what it is doing, and every option with its true
//                       cost and honest consequence. The game is played here, so it gets the type.
//   the banner          the pass changed, or the quest turned: worth stopping the turn for.
//   the journal         otherwise: what has just happened, and the keys.

import { C } from './palette.js';
import { tail } from './journal.js';
import { regionById } from './pass.js';

const TONE = { plain: C.text, good: C.good, warn: C.warn, bad: C.bad, quest: C.quest, change: C.changed };

/** The panel under the map, in whichever of its three states the run is in. */
export function drawCard(d, box, state) {
  if (state.encounter !== null) return drawEncounter(d, box, state);
  if (state.banner !== null) return drawBanner(d, box, state);
  return drawJournal(d, box, state);
}

/** A beast, and the choice it puts in front of you. */
function drawEncounter(d, box, state) {
  const card = state.encounter;
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: 'ENCOUNTER — A CHOICE, NOT A SWING',
    note: 'press 1-6 · the cost and the consequence are exact',
    edge: C.warn,
    titleColour: C.warn,
    fillColour: '#21141f',
  });
  d.text(inner.x, inner.y + 18, card.glyph, { size: 24, colour: card.fg, bold: true });
  const nameWidth = d.text(inner.x + 28, inner.y + 18, card.name.toUpperCase(), { size: 19, colour: C.snow, bold: true });
  d.text(inner.x + 36 + nameWidth, inner.y + 18, card.pack > 0 ? `and ${card.pack} more within six steps` : 'alone, for the moment', { size: 11, colour: C.dim });
  d.text(inner.x + inner.w, inner.y + 16, `${card.lord === true ? 'THE BEAST OF THIS SEED' : 'AN ORDINARY BEAST OF THE PASS'} · region ${state.region.id}`, { size: 10, colour: C.faint, align: 'right' });
  d.text(inner.x, inner.y + 36, card.mood, { size: 12, colour: C.warn });
  d.text(inner.x, inner.y + 52, groundLine(state, card), { size: 11, colour: C.dim });

  const top = inner.y + 74;
  const costX = inner.x + 300;
  const tellsX = inner.x + 448;
  card.options.slice(0, 5).forEach((option, i) => {
    const y = top + i * 19;
    const short = (option.breath ?? 0) > state.player.stamina;
    d.fill(inner.x - 4, y - 13, inner.w + 8, 17, i % 2 === 0 ? '#2a1a26' : '#21141f');
    d.text(inner.x, y, `[${option.key}]`, { size: 13, colour: short ? C.slate : C.gold, bold: true });
    d.text(inner.x + 32, y, d.clip(option.label, costX - inner.x - 40, 13, true), { size: 13, colour: short ? C.faint : C.snow, bold: true });
    d.text(costX, y, d.clip(short ? 'no breath for it' : option.cost, tellsX - costX - 12, 11), { size: 11, colour: short ? C.bad : C.ember });
    d.text(tellsX, y, d.clip(option.tells, inner.x + inner.w - tellsX, 11), { size: 11, colour: C.dim });
  });
  const last = tail(state.journal, 1)[0];
  if (last !== undefined) d.text(inner.x, inner.y + inner.h - 2, `› ${d.clip(last.text, inner.w - 20, 11)}`, { size: 11, colour: C.faint });
}

/** The one-line read of the ground and the body, which is half of every decision. */
function groundLine(state, card) {
  const ground = card.ground;
  const parts = [];
  parts.push(ground.onLedge ? 'you are up on a ledge' : ground.inChute ? 'you are in a gap in the rocks' : 'you are out on open ground');
  if (ground.chute !== null && !ground.inChute) parts.push('a gap in the rocks one step away');
  if (ground.brink !== null) parts.push('a chasm at your elbow');
  if (ground.nearWater) parts.push('spring water within reach');
  parts.push(`breath ${state.player.stamina}/${state.player.maxStamina}`);
  parts.push(`noise ${state.noise}/10`);
  return parts.join('  ·  ');
}

/** The pass changed, or the quest turned. */
function drawBanner(d, box, state) {
  const banner = state.banner;
  const edge = banner.tone === 'quest' ? C.quest : C.changed;
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: banner.tone === 'quest' ? 'THE QUEST TURNS' : 'BACKTRACKING — THE PASS IS NOT AS YOU LEFT IT',
    note: 'any key to go on',
    edge,
    titleColour: edge,
    fillColour: banner.tone === 'quest' ? '#101c28' : '#241a12',
  });
  d.text(inner.x, inner.y + 24, banner.title, { size: 26, colour: edge, bold: true });
  if (banner.subtitle !== undefined) d.text(inner.x, inner.y + 44, banner.subtitle, { size: 13, colour: C.gold });
  banner.lines.slice(0, 4).forEach((line, i) => {
    const y = inner.y + 72 + i * 22;
    d.text(inner.x, y, '✦', { size: 13, colour: edge, bold: true });
    d.text(inner.x + 22, y, d.clip(line, inner.w - 40, 14), { size: 14, colour: C.snow });
  });
  d.text(inner.x + inner.w, inner.y + inner.h - 2, 'the ground marked in ember on the map is what moved', { size: 10, colour: C.dim, align: 'right' });
}

/** What has just happened, and the keys that do things. */
function drawJournal(d, box, state) {
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: `THE JOURNAL — REGION ${state.region.id}, THE ${state.region.def.name.toUpperCase()}`,
    note: `${state.region.visits > 1 ? `crossing ${state.region.visits} of this region` : 'first crossing'}`,
    edge: C.panelEdge,
  });
  const lines = tail(state.journal, 7);
  lines.forEach((line, i) => {
    d.text(inner.x, inner.y + 14 + i * 19, d.clip(line.text, inner.w - 10, 13), { size: 13, colour: TONE[line.tone] ?? C.text });
  });
  d.text(inner.x, inner.y + inner.h - 1, 'move ← ↑ ↓ → or WASD/HJKL  ·  . wait  ·  E read a cairn, break a curse, rest at the fire  ·  Q drink  ·  ? keys  ·  R new run', { size: 10, colour: C.faint });
}

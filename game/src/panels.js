// panels.js -- the right-hand column: quest, clue, gear, the pass chart, the meters.
//
// This column answers "what am I doing and what can I do about it". Five questions, each in a
// fixed place that never moves: QUEST, what this seed asked of you and the next step of it; CLUE,
// the true word pointing at it plus every cairn-line read since; GEAR, what you carry and, faint,
// what is still out there; PASS, the nine regions as a chart, with where you are, where the quest
// is, which you have walked and which changed behind you; VITALS, the four meters as bars.

import { C } from './palette.js';
import { GEAR, packLines, missingLines } from './gear.js';
import { REGIONS, regionById, chartLinks } from './pass.js';
import { questPanel, cluePanel } from './quest.js';
import { vitals } from './adventurer.js';

/** QUEST: the one thing this seed asks. */
export function drawQuest(d, box, state) {
  const quest = questPanel(state.quest);
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: 'QUEST',
    note: `seed ${state.seed} · one quest`,
    edge: C.quest,
  });
  d.text(inner.x, inner.y + 14, quest.title, { size: 17, colour: C.quest, bold: true });
  const after = d.paragraph(inner.x, inner.y + 36, inner.w, quest.now, { size: 13, colour: C.text, leading: 16, max: 2 });
  if (quest.then !== '') d.text(inner.x, after + 14, quest.then, { size: 11, colour: C.dim });
}

/** CLUE: a true line, and every stone you have read. */
export function drawClue(d, box, state) {
  const clue = cluePanel(state.quest);
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: 'THE CLUE',
    note: 'it does not lie',
    edge: C.clue,
  });
  let y = inner.y + 11;
  y = d.paragraph(inner.x, y, inner.w, clue.voice, { size: 10, colour: C.faint, leading: 11, max: 1 });
  y = d.paragraph(inner.x, y + 11, inner.w, clue.said, { size: 13, colour: C.clue, leading: 16, max: 3 });
  d.text(inner.x, y + 12, clue.note, { size: 10, colour: C.gold });
  if (clue.hints.length > 0) {
    const last = clue.hints[clue.hints.length - 1];
    const tag = `+${clue.hints.length} cairn${clue.hints.length === 1 ? '' : 's'}:`;
    const tagWidth = d.text(inner.x, y + 26, tag, { size: 10, colour: C.good, bold: true });
    const room = inner.w - tagWidth - 10;
    let line = last;
    while (line.length > 8 && d.widthOf(`${line}…`, 10) > room) line = line.slice(0, -1);
    d.text(inner.x + tagWidth + 6, y + 26, line === last ? line : `${line}…`, { size: 10, colour: C.dim });
  }
}

/** GEAR: what you carry, what it opens, and what you are still without. */
export function drawGear(d, box, state) {
  const carried = packLines(state.player.pack);
  const missing = missingLines(state.player.pack);
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: 'GEAR',
    note: `${carried.length} carried · ${missing.length} still out there`,
    edge: C.gearLit,
  });
  let y = inner.y + 14;
  for (const line of carried.slice(0, 5)) {
    d.text(inner.x, y, line.glyph, { size: 16, colour: C.gold, bold: true });
    const name = line.count > 1 ? `${line.name} ×${line.count}` : line.name;
    const width = d.text(inner.x + 18, y, name, { size: 13, colour: C.text, bold: true });
    d.text(inner.x + 22 + width, y, d.clip(line.opens, inner.w - 22 - width, 10), { size: 10, colour: C.dim });
    y += 18;
  }
  if (carried.length === 0) {
    d.text(inner.x, y, 'Nothing but the clothes and two strips of meat.', { size: 12, colour: C.dim });
    y += 18;
  }
  // The tail line gets the rows left under the carried gear and no more: with a full pack, one.
  const room = Math.floor((inner.y + inner.h - (y + 6)) / 12);
  if (missing.length > 0 && room >= 1) {
    d.rule(inner.x, y - 8, inner.w, C.slate);
    const names = missing.map((m) => `${m.glyph} ${m.name}`).join('   ');
    d.paragraph(inner.x, y + 6, inner.w, `still in the pass:  ${names}`, { size: 10, colour: C.faint, leading: 12, max: Math.min(2, room) });
  }
}

/**
 * PASS: the nine regions as a chart, drawn from pass.js's own graph, so it cannot disagree with
 * the ground: a line between two numbers is a way between those two regions.
 */
export function drawChart(d, box, state) {
  const inner = d.panel(box.x, box.y, box.w, box.h, {
    title: 'THE PASS — 9 REGIONS',
    note: `${state.run.visited.size} of 9 walked`,
    edge: C.panelEdge,
  });
  // Numbers and a state mark only: names would double the width and halve the legibility, so the
  // two that matter -- where you are, where the quest is -- are spelled out underneath.
  const colX = (col) => inner.x + 28 + col * 62;
  const rowY = (row) => inner.y + 16 + row * 19;
  const changed = (id) => {
    const region = state.regions[id];
    return region !== undefined && region.visits > 1 && region.changes.length > 0;
  };

  for (const link of chartLinks()) {
    const [ax, ay] = regionById(link.a).at;
    const [bx, by] = regionById(link.b).at;
    const mx = (colX(ax) + colX(bx)) / 2;
    const my = (rowY(ay) + rowY(by)) / 2 + 1;
    const lit = state.run.visited.has(link.a) && state.run.visited.has(link.b);
    const colour = lit ? C.ash : C.slate;
    if (link.run === true) {
      for (let i = -1; i <= 1; i++) d.text(mx + i * 8, my, '─', { size: 12, colour, align: 'center' });
    } else {
      d.text(mx, my, link.glyph, { size: 15, colour, align: 'center', bold: true });
    }
  }

  for (const region of REGIONS) {
    const [col, row] = region.at;
    const x = colX(col);
    const y = rowY(row);
    const here = state.region.id === region.id;
    const isTarget = state.quest.target === region.id;
    const walked = state.run.visited.has(region.id);
    const moved = changed(region.id);
    const colour = here ? C.gold : moved ? C.changed : isTarget ? C.quest : walked ? C.text : C.faint;
    d.fill(x - 17, y - 12, 34, 17, here ? '#4a3a10' : moved ? '#3a2208' : '#140c1c');
    d.stroke(x - 17, y - 12, 34, 17, here ? C.gold : moved ? C.changed : isTarget ? C.quest : walked ? C.slate : '#2a1f36');
    d.text(x - 4, y, String(region.id), { size: 13, colour, bold: true, align: 'center' });
    const mark = here ? '@' : moved ? '!' : isTarget ? '★' : walked ? '✓' : '·';
    d.text(x + 8, y, mark, { size: 12, colour: here ? C.snow : moved ? C.changed : isTarget ? C.quest : walked ? C.good : C.faint, bold: true, align: 'center' });
  }

  const target = regionById(state.quest.target);
  const movedIds = REGIONS.filter((r) => changed(r.id)).map((r) => r.id);
  const foot = inner.x + 190;
  d.text(foot, inner.y + 30, '@', { size: 12, colour: C.gold, bold: true });
  d.text(foot + 16, inner.y + 30, `you: ${state.region.id} ${state.region.def.name}`, { size: 11, colour: C.snow });
  d.text(foot, inner.y + 48, '★', { size: 12, colour: C.quest, bold: true });
  d.text(foot + 16, inner.y + 48, `quest: ${target.id} ${target.name}`, { size: 11, colour: C.quest });
  d.text(foot, inner.y + 66, '✓', { size: 12, colour: C.good, bold: true });
  d.text(foot + 16, inner.y + 66, `walked: ${[...state.run.visited].sort((a, b) => a - b).join(' ')}`, { size: 11, colour: C.dim });
  d.text(foot, inner.y + 84, '!', { size: 12, colour: C.changed, bold: true });
  d.text(foot + 16, inner.y + 84, movedIds.length === 0 ? 'changed: none yet' : `changed: ${movedIds.join(' ')}`, { size: 11, colour: movedIds.length === 0 ? C.dim : C.changed });
  d.text(foot, inner.y + 104, '─ ╱ ╲ │', { size: 11, colour: C.slate });
  d.text(foot + 48, inner.y + 104, 'the ten ways', { size: 10, colour: C.faint });
}

/** VITALS: blood, breath, warmth and hex, as four bars. */
export function drawVitals(d, box, state) {
  const inner = d.panel(box.x, box.y, box.w, box.h, { title: 'VITALS', note: `turn ${state.turn}`, edge: C.panelEdge });
  const tone = { good: C.good, warn: C.warn, bad: C.bad, dim: C.slate };
  vitals(state.player).forEach((meter, i) => {
    d.bar(inner.x, inner.y + i * 13, inner.w, meter.label, meter.value, meter.max, tone[meter.tone], { size: 11 });
  });
}

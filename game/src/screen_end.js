// screen_end.js -- the run report. Death ends the run, and the run reports its outcome.
//
// A roguelike owes you an account of the run, so this prints the whole of it: what killed you,
// the quest the seed set, the answer to the clue (check it against what you were told), which
// regions you walked and which moved behind you, what you carried, how far you got. R runs the
// same seed again; ENTER goes back for another.

import { C, CREDITS } from './palette.js';
import { REGIONS, regionById } from './pass.js';
import { GEAR } from './gear.js';
import { tail } from './journal.js';

/** The report, for a death or for a return. */
export function drawEnd(d, state) {
  const out = state.outcome;
  const won = out.won;
  const accent = won ? C.good : C.bad;
  d.clear();

  // --- the verdict
  d.fill(0, 0, 1280, 150, won ? '#0e1c14' : '#200e14');
  d.rule(0, 150, 1280, accent);
  d.text(640, 62, won ? 'YOU CAME BACK DOWN' : 'THE MOUNTAIN KEEPS YOU', { size: 48, colour: accent, bold: true, align: 'center' });
  d.text(640, 94, won
    ? `${out.name} is at the fire, and so are you. The pass is behind you.`
    : `Killed by ${out.cause}.`, { size: 17, colour: C.snow, align: 'center' });
  d.text(640, 124, won
    ? `Quest complete on seed ${out.seed} — ${out.turns} turns, ${out.crossings} crossings, ${out.visited.length} of 9 regions walked.`
    : `The run is over: there is no second chance in this pass. Seed ${out.seed}, turn ${out.turns}, region ${out.where} — the ${out.whereName}.`,
    { size: 13, colour: C.dim, align: 'center' });

  // --- the quest and the clue
  const questBox = d.panel(16, 170, 616, 168, { title: 'THE QUEST THIS SEED SET', edge: C.quest, note: out.kind.toUpperCase() });
  let y = d.paragraph(questBox.x, questBox.y + 16, questBox.w, out.quest, { size: 14, colour: C.text, leading: 18 });
  y = d.paragraph(questBox.x, y + 12, questBox.w, out.won
    ? 'Finished: carried home to region 1 and told at the fire.'
    : out.phase === 'carry'
      ? `Half done: ${out.kind === 'relic' ? 'the relic was in your pack' : 'the word was yours to carry'}, and region 1 was ${out.routeHome.length - 1} crossings away.`
      : `Unfinished: ${out.kind === 'relic' ? 'the relic is still where the clue said' : out.kind === 'curse' ? 'the anchor-stone still stands' : 'the beast still has the crown'}.`,
    { size: 13, colour: out.won ? C.good : C.warn, leading: 17 });
  d.rule(questBox.x, y + 10, questBox.w, C.slate);
  d.text(questBox.x, y + 30, 'THE CLUE WAS TRUE:', { size: 11, colour: C.gold, bold: true });
  d.text(questBox.x + 138, y + 30, `region ${out.target}, the ${regionById(out.target).name} — exactly where you were told.`, { size: 12, colour: C.clue });

  // --- the pass, region by region
  const passBox = d.panel(648, 170, 616, 168, { title: 'THE NINE REGIONS, AS YOU LEFT THEM', edge: C.panelEdge, note: `${out.visited.length} of 9 walked` });
  REGIONS.forEach((region, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = passBox.x + col * 200;
    const ry = passBox.y + 16 + row * 34;
    const built = state.regions[region.id];
    const walked = out.visited.includes(region.id);
    const moved = built !== undefined && built.visits > 1 && built.changes.length > 0;
    const colour = moved ? C.changed : walked ? C.snow : C.faint;
    d.text(x, ry, `${region.id}`, { size: 15, colour, bold: true });
    d.text(x + 16, ry, region.name, { size: 12, colour });
    d.text(x + 16, ry + 13, moved ? 'changed behind you' : walked ? `crossed ${built?.visits ?? 1}×` : 'never walked', { size: 10, colour: moved ? C.changed : C.dim });
  });

  // --- what you carried, and what you did
  const gearBox = d.panel(16, 348, 616, 150, { title: 'WHAT YOU WERE CARRYING', edge: C.gearLit, note: `${out.gear.length} of 9` });
  const gear = out.gear.filter((key) => GEAR[key] !== undefined);
  if (gear.length === 0) d.text(gearBox.x, gearBox.y + 18, 'Nothing at all. Not even the meat.', { size: 13, colour: C.dim });
  gear.forEach((key, i) => {
    const x = gearBox.x + (i % 2) * 300;
    const gy = gearBox.y + 18 + Math.floor(i / 2) * 22;
    d.text(x, gy, GEAR[key].glyph, { size: 15, colour: C.gold, bold: true });
    d.text(x + 18, gy, GEAR[key].name, { size: 13, colour: C.text });
    const opensX = x + 18 + d.widthOf(GEAR[key].name, 13) + 10;
    d.text(opensX, gy, d.clip(GEAR[key].opens, gearBox.x + (i % 2) * 300 + 288 - opensX, 10), { size: 10, colour: C.dim });
  });
  // What the pass still holds: the other half of the story of how a run ended.
  const missed = ['pick', 'rope', 'lantern', 'furs', 'charm'].filter((key) => !out.gear.includes(key));
  const rule = gearBox.y + 18 + Math.ceil(Math.max(gear.length, 1) / 2) * 22 + 2;
  d.rule(gearBox.x, rule, gearBox.w, C.slate);
  d.text(gearBox.x, rule + 20, 'STILL LYING IN THE PASS', { size: 10, colour: C.faint });
  d.text(gearBox.x, rule + 38, missed.length === 0
    ? 'nothing — you found every piece of gear in the nine regions'
    : missed.map((key) => `${GEAR[key].glyph} ${GEAR[key].name}`).join('   '), { size: 12, colour: missed.length === 0 ? C.good : C.dim });

  const tallyBox = d.panel(648, 348, 616, 150, { title: 'THE RUN', edge: C.panelEdge });
  const tally = [
    ['turns taken', String(out.turns)],
    ['steps walked', String(out.steps)],
    ['region crossings', String(out.crossings)],
    ['deepest region', `${out.deepest} — ${regionById(out.deepest).name}`],
    ['beasts felled', String(out.felled)],
    ['cairns read', String(out.stones)],
    ['hex in the blood', `${out.hex}/6`],
    ['way home from where it ended', out.routeHome.join(' → ')],
  ];
  tally.forEach(([label, value], i) => {
    const x = tallyBox.x + (i % 2) * 300;
    const ty = tallyBox.y + 18 + Math.floor(i / 2) * 26;
    d.text(x, ty, label.toUpperCase(), { size: 10, colour: C.faint });
    d.text(x, ty + 14, value, { size: 13, colour: C.snow, bold: true });
  });

  // --- the last of the journal
  const lastBox = d.panel(16, 508, 1248, 146, { title: 'THE LAST OF THE JOURNAL', edge: C.panelEdge });
  tail(state.journal, 6).forEach((line, i) => {
    const colour = line.tone === 'bad' ? C.bad : line.tone === 'good' ? C.good : line.tone === 'quest' ? C.quest : line.tone === 'change' ? C.changed : C.text;
    d.text(lastBox.x, lastBox.y + 14 + i * 19, line.text, { size: 13, colour });
  });

  // --- credits and the way out
  d.fill(0, 664, 1280, 56, '#1b1226');
  d.rule(0, 664, 1280, C.slate);
  d.text(16, 686, 'R', { size: 15, colour: C.gold, bold: true });
  d.text(34, 686, `another run on seed ${out.seed}`, { size: 13, colour: C.snow });
  d.text(240, 686, 'ENTER', { size: 15, colour: C.gold, bold: true });
  d.text(296, 686, 'the title, and another seed', { size: 13, colour: C.snow });
  d.text(16, 708, CREDITS[1], { size: 10, colour: C.faint });
  d.text(1264, 686, 'WHEN THE MOUNTAIN CALLS — an original ASCII roguelike, no engine, no port, no network', { size: 11, colour: C.dim, align: 'right' });
  d.text(1264, 708, CREDITS[0], { size: 10, colour: C.faint, align: 'right' });
}

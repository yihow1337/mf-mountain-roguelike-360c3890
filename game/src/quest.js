// quest.js -- the one thing a seed asks of you, and the clue that points at it.
//
// A seed sets one quest: recover a relic, break a curse, drive out a beast. It is chosen before
// any ground is laid and src/region.js builds the pass around it, so the clue is written from the
// quest's own target and cannot lie. A cairn sharpens it but never contradicts it, and the run
// report prints the answer, so a player can check it against what they were told.

import { rngFor } from './rng.js';
import { regionById, distance } from './pass.js';

const RELICS = [
  { name: 'the Sunforged Nail', of: 'a nail of warm iron, driven once into the mountain to hold it still' },
  { name: 'the Ember Bell', of: 'a hand-bell that keeps a coal alight inside it' },
  { name: 'the Antler Crown', of: 'nine points of elk-bone, bound with red thread' },
  { name: 'the Salt Reliquary', of: 'a stone box of salt, unopened since the last long winter' },
  { name: 'the Oathstone', of: 'the stone the pass-wardens swore on, and then lost' },
];

const CURSES = [
  { name: 'the Rime Hex', of: 'a hex that puts frost in the lungs of everyone below the pass' },
  { name: 'the Long Silence', of: 'a silence that has taken the voices of the valley' },
  { name: 'the Weeping Frost', of: 'a frost that melts and freezes and never lets the ground rest' },
  { name: 'the Still-Air Curse', of: 'air gone dead, and nothing in the valley will burn' },
];

const BEASTS_NAMED = [
  { name: 'Frostmaw', of: 'a white wolf the size of a pony, and twice as patient' },
  { name: 'the Whitemane', of: 'something that has eaten every goat on the shelf' },
  { name: 'Hollowtooth', of: 'an old bear with nothing left to lose' },
  { name: 'Gravelback', of: 'a thing that moves under the scree and comes up beneath you' },
];

const CLUE_VOICES = [
  'A raven dropped a strip of birch-bark by the fire. Scratched on it:',
  'The old warden at the trailhead holds your sleeve and says:',
  "The last traveller down the pass left a note under a stone:",
  'A goatherd who will not climb past the pines tells you:',
];

/** The quest of one seed: the kind, where it waits, and the words for the panels. */
export function makeQuest(seed) {
  const rng = rngFor(seed, 'quest');
  const kind = rng.pick(['relic', 'curse', 'beast']);
  // The deep regions: a quest never waits at the fire, and never in the first fork.
  const target = rng.pick([5, 6, 7, 8, 9]);
  const subject = kind === 'relic' ? rng.pick(RELICS) : kind === 'curse' ? rng.pick(CURSES) : rng.pick(BEASTS_NAMED);
  const voice = rng.pick(CLUE_VOICES);
  // The gear the quest cannot be finished without: the clue names it, so the player knows to look.
  const needs = kind === 'curse' ? 'charm' : kind === 'beast' ? 'pick' : 'rope';
  return {
    seed, kind, target, voice, needs,
    name: subject.name,
    of: subject.of,
    phase: 'seek',
    found: false,
    hints: [],
    turnsAtTarget: 0,
  };
}

const KIND_TITLE = { relic: 'RECOVER A RELIC', curse: 'BREAK A CURSE', beast: 'DRIVE OUT A BEAST' };

/** The QUEST panel: a title, what you are doing now, and what is still to do after that. */
export function questPanel(quest) {
  const where = regionById(quest.target);
  const title = KIND_TITLE[quest.kind];
  if (quest.phase === 'done') {
    return { title, now: 'Done. The fire has heard it.', then: '', target: where };
  }
  if (quest.phase === 'carry') {
    const now = quest.kind === 'relic'
      ? `Carry ${quest.name} down to the Trailhead Fire`
      : quest.kind === 'curse'
        ? `Get word of ${quest.name} down to the fire`
        : `Carry word of ${quest.name} down to the fire`;
    return { title, now, then: 'Region 1 — the pass has changed behind you', target: where };
  }
  const now = quest.kind === 'relic'
    ? `Find ${quest.name} in region ${quest.target}`
    : quest.kind === 'curse'
      ? `Unmake ${quest.name} at the cursed cairn, region ${quest.target}`
      : `Drive ${quest.name} out of region ${quest.target}`;
  const then = quest.kind === 'relic'
    ? 'then carry it home to region 1'
    : quest.kind === 'curse'
      ? 'the charm is the only thing that will do it'
      : 'then bring word home to region 1';
  return { title, now, then, target: where };
}

/** The CLUE panel. Every line of it is true of the world src/region.js built. */
export function cluePanel(quest) {
  const where = regionById(quest.target);
  const steps = distance(1, quest.target);
  const verb = quest.kind === 'relic' ? 'lies' : quest.kind === 'curse' ? 'is anchored' : 'dens';
  return {
    voice: quest.voice,
    said: `“${quest.name} ${verb} in the ${where.name} — ${where.blurb}. ${steps} ways on from this fire.”`,
    note: `Region ${quest.target}. The clue is true: the pass was built around it.`,
    hints: quest.hints,
  };
}

/** A cairn's hint: another true line, added when the adventurer reads the stones. */
export function addHint(quest, line) {
  if (!quest.hints.includes(line)) quest.hints.push(line);
  return quest;
}

/** One line for the run report: what the seed had asked for. */
export function questSummary(quest) {
  return `${KIND_TITLE[quest.kind]} — ${quest.name}: ${quest.of}. Region ${quest.target}, the ${regionById(quest.target).name}.`;
}

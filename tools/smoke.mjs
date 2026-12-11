// tools/smoke.mjs -- a Node check of the game's rules, with no browser involved.
//
// Everything under game/src that is not drawing is plain ES modules with no DOM, so the rules can
// be exercised straight from Node: build every region of many seeds, prove no seed can shut a
// region's ways out, play the screenshot runs to the end, and prove the same seed twice gives the
// same run. Run it with: node tools/smoke.mjs
//
// This file is not part of the game and is not shipped under game/.

import { makeQuest } from '../game/src/quest.js';
import { buildRegion, allExitsReachable, gearPlan } from '../game/src/region.js';
import { REGIONS, neighbours, distance } from '../game/src/pass.js';
import { changePass } from '../game/src/change.js';
import { newRun, act } from '../game/src/turn.js';
import { runShot } from '../game/src/shots.js';
import { T } from '../game/src/tiles.js';

let failures = 0;
const check = (ok, what) => {
  if (!ok) {
    failures++;
    console.log(`  FAIL  ${what}`);
  }
};

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 11, 17, 23, 42, 99, 404, 1234, 7777];

console.log(`regions: building all 9 of ${SEEDS.length} seeds`);
for (const seed of SEEDS) {
  const quest = makeQuest(seed);
  check(['relic', 'curse', 'beast'].includes(quest.kind), `seed ${seed}: quest kind`);
  check(quest.target >= 5 && quest.target <= 9, `seed ${seed}: quest target in the deep regions`);
  check(distance(1, quest.target) > 0, `seed ${seed}: quest target reachable from the fire`);
  const plan = gearPlan(seed);
  for (const key of ['pick', 'rope', 'lantern', 'furs', 'charm']) {
    check(Object.values(plan).some((list) => list.includes(key)), `seed ${seed}: ${key} is somewhere in the pass`);
  }
  for (const def of REGIONS) {
    const region = buildRegion(seed, def.id, quest);
    check(region.exits.length === neighbours(def.id).length, `seed ${seed} region ${def.id}: one way out per neighbour`);
    check(allExitsReachable(region), `seed ${seed} region ${def.id}: every way out reachable`);
    if (def.id === quest.target) {
      if (quest.kind === 'relic') check(region.items.some((i) => i.key === 'relic'), `seed ${seed}: the relic is where the clue says`);
      if (quest.kind === 'curse') check(region.cursedCairn !== null, `seed ${seed}: the cursed cairn is where the clue says`);
      if (quest.kind === 'beast') check(region.lord !== null, `seed ${seed}: the beast dens where the clue says`);
    }
    // Three return visits in a row: the pass may maul the route but must never seal it.
    for (let visit = 2; visit <= 4; visit++) {
      region.visits = visit;
      const changes = changePass(seed, region);
      check(changes.length > 0, `seed ${seed} region ${def.id}: visit ${visit} changed something`);
      check(allExitsReachable(region), `seed ${seed} region ${def.id}: still open after visit ${visit}`);
    }
  }
}

// The director plays the real game, so it can be killed like any climber: these are the odds over
// a field of seeds, not a promise about any one of them.
console.log('shots: playing the screenshot runs over a field of seeds');
const tally = { climbed: 0, carded: 0, changed: 0, ended: 0, runs: 0 };
for (const seed of SEEDS.slice(0, 8)) {
  for (const shot of ['title', 'cover', 'play', 'return', 'end']) {
    const state = runShot(shot, seed);
    tally.runs++;
    check(['title', 'play', 'dead', 'won'].includes(state.screen), `${shot}/${seed}: a screen`);
    if (shot === 'end') tally.ended += state.screen === 'dead' || state.screen === 'won' ? 1 : 0;
    if (shot === 'cover' || shot === 'play') {
      check(state.region.id > 1 || state.screen !== 'play', `${shot}/${seed}: climbed past the fire`);
      tally.climbed += state.run.visited.size >= 3 ? 1 : 0;
      tally.carded += state.encounter !== null ? 1 : 0;
    }
    if (shot === 'return') {
      tally.changed += Object.values(state.regions).some((r) => r.visits > 1 && r.changes.length > 0) ? 1 : 0;
    }
  }
}
check(tally.ended === 8, `every end shot reaches a run report (${tally.ended}/8)`);
check(tally.climbed >= 12, `most climbs reach a third region (${tally.climbed}/16)`);
check(tally.carded >= 10, `most climbs end on an encounter card (${tally.carded}/16)`);
// The return runs fetch gear, climb to the quest's own region and walk back down, and the pass
// kills the climber on about half of them before the walk back -- which is the game working, not
// the director failing. What is checked is that backtracking does rewrite the ground when it is
// reached at all, over a field of seeds.
check(tally.changed >= 4, `return runs find a region changed (${tally.changed}/8)`);

console.log('determinism: the same seed twice');
const fingerprint = (state) => JSON.stringify({
  screen: state.screen,
  turn: state.turn,
  region: state.region.id,
  at: [state.player.x, state.player.y],
  hp: state.player.hp,
  pack: state.player.pack,
  phase: state.quest.phase,
  journal: state.journal.lines.length,
  card: state.encounter?.options.map((o) => o.label) ?? null,
});
for (const shot of ['cover', 'return', 'end']) {
  for (const seed of [1, 3, 7, 42]) {
    check(fingerprint(runShot(shot, seed)) === fingerprint(runShot(shot, seed)), `${shot}/${seed}: identical twice`);
  }
}

console.log('turns: a long keyboard run does not throw');
for (const seed of [1, 5, 9]) {
  const state = newRun(seed);
  const keys = [{ kind: 'move', dx: 1, dy: 0 }, { kind: 'move', dx: 0, dy: 1 }, { kind: 'move', dx: -1, dy: 0 }, { kind: 'move', dx: 0, dy: -1 }, { kind: 'wait' }, { kind: 'act' }, { kind: 'choose', key: '1' }, { kind: 'drink' }];
  for (let i = 0; i < 1200; i++) act(state, keys[i % keys.length]);
  check(state.turn > 0, `seed ${seed}: turns were taken`);
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} checks failed`);
process.exitCode = failures === 0 ? 0 : 1;

// shots.js -- the deterministic screenshot modes: index.html?shot=play&seed=67
//
// Nothing here fakes a frame. The director plays the game: it hands src/turn.js the same move
// commands the arrow keys make and answers cards the way the number keys do, off the seeded
// stream and no input, so one URL is always the same turn of the same run.
//
//   ?shot=title   the title screen   ?shot=cover / ?shot=play   mid-climb, a beast's card open
//   ?shot=return  the quest turned, then a step back into a region that has changed
//   ?shot=end     the run played to its death, on the run report

import { newRun, act } from './turn.js';
import { T, walkable, gateOf, tacticOf, narrow } from './tiles.js';
import { creatureAt } from './region.js';
import { route, stride, adjacent, STEPS } from './path.js';
import { carries } from './gear.js';
import { gearPlan } from './region.js';
import { routeTo } from './pass.js';

/** Read the shot mode out of the page's query string. */
export function shotFromQuery(search) {
  const query = new URLSearchParams(search);
  const shot = query.get('shot');
  const seed = Number(query.get('seed') ?? 1);
  return { shot, seed: Number.isFinite(seed) ? seed : 1 };
}

/** Walkable given the pack: gates only with their gear, and with `shy` two tiles off anything awake. */
function passable(state, shy = false) {
  const { region, player } = state;
  const awake = shy ? region.creatures.filter((c) => c.hp > 0 && c.mood !== 'fled' && c.mood !== 'asleep') : [];
  return (x, y, i) => {
    const code = region.tiles[i];
    if (code === T.GATE) return false;
    if (creatureAt(region, x, y) !== null) return false;
    if (shy && awake.some((c) => stride(c, { x, y }) <= 2)) return false;
    if (walkable(code)) return !(code === T.MIST && !carries(player.pack, 'charm'));
    const gate = gateOf(code);
    return gate !== null && carries(player.pack, gate);
  };
}

/** The route the director walks: round the beasts if it can, straight through if it must. */
function bestRoute(state, goal) {
  const shy = route(state.region.w, state.region.h, state.player, goal, passable(state, true));
  if (shy.length > 0) return shy;
  return route(state.region.w, state.region.h, state.player, goal, passable(state));
}

/** TRAVELLING spends gear to make a beast go away; FIGHTING spends blood to put it down. */
const TRAVELLING = [
  'Raise the Charm',
  'Flare the lantern',
  'Toss the dried meat',
  'Kick the spring',
  'Pin it with',
  'Drop onto it',
  'Side-step at the brink',
  'Press the wound',
  'Strike with the Iron Pick',
  'Back into the gap',
  'Sling a stone',
  'Hold still',
  'Back off',
];

const FIGHTING = [
  'Raise the Charm',
  'Drop onto it',
  'Press the wound',
  'Side-step at the brink',
  'Strike with the Iron Pick',
  'Back into the gap',
  'Pin it with',
  'Sling a stone',
  'Strike bare-handed',
  'Hold still',
];

/**
 * Answer an open card with the best option the director can afford. Breath comes back only with
 * nothing beside you, so a climber who spends their last breath beside a bear is in real trouble:
 * about half of these runs end in the pass, which is the game working, not a gap in the director.
 */
function answerCard(state, avoid = [], order = TRAVELLING) {
  const card = state.encounter;
  if (card === null) return false;
  const affordable = card.options.filter((o) => (o.breath ?? 0) <= state.player.stamina && !avoid.some((bad) => o.label.startsWith(bad)));
  for (const want of order) {
    const option = affordable.find((o) => o.label.startsWith(want));
    if (option !== undefined) return act(state, { kind: 'choose', key: option.key });
  }
  const fallback = affordable[affordable.length - 1] ?? card.options[card.options.length - 1];
  return act(state, { kind: 'choose', key: fallback.key });
}

/** Walk to a cell, one real turn at a time. `onCard`: 'stop' leaves the card open, 'fight' answers it. */
function walkTo(state, goal, { onCard = 'fight', limit = 150, turns = 50 } = {}) {
  const startedIn = state.region.id;
  const deadline = state.turn + turns;
  let answered = 0;
  for (let guard = 0; guard < limit; guard++) {
    if (state.screen !== 'play') return 'over';
    // A turn budget: a director that wanders for a hundred turns is a director the cold kills.
    if (state.turn > deadline) return 'late';
    // Stepping onto a way out crosses regions, and the goal's coordinates mean nothing there.
    if (state.region.id !== startedIn) return 'crossed';
    if (state.banner !== null) act(state, { kind: 'dismiss' });
    if (state.encounter !== null) {
      if (onCard === 'stop') return 'card';
      // Twice backing off is how a director gets eaten standing still: then it settles the matter.
      answered++;
      answerCard(state, answered > 2 ? ['Back off', 'Hold still'] : [], answered > 2 ? FIGHTING : TRAVELLING);
      continue;
    }
    const { player } = state;
    // A climber with a draught in the pack and blood on the snow drinks it.
    if (player.hp <= player.maxHp * 0.45 && carries(player.pack, 'draught')) {
      act(state, { kind: 'drink' });
      continue;
    }
    if (player.x === goal.x && player.y === goal.y) return 'arrived';
    const steps = bestRoute(state, goal);
    if (steps.length === 0) return 'blocked';
    const next = steps[0];
    act(state, { kind: 'move', dx: next.x - player.x, dy: next.y - player.y });
  }
  return 'ranout';
}

/** Cross into a neighbouring region by walking onto its way out. */
function crossTo(state, neighbour, options = {}) {
  const exit = state.region.exits.find((e) => e.to === neighbour);
  if (exit === undefined) return 'noway';
  const how = walkTo(state, exit, options);
  if (state.region.id === neighbour) {
    // The arrival banner is the whole point of the `return` shot, so it is kept when asked for.
    if (state.banner !== null && options.keepBanner !== true) act(state, { kind: 'dismiss' });
    return 'arrived';
  }
  return how;
}

/** Travel across the pass the short way, re-planning from wherever the last hop left us. */
function travelTo(state, target, options = {}) {
  for (let guard = 0; guard < 16 && state.region.id !== target && state.screen === 'play'; guard++) {
    const hop = routeTo(state.region.id, target)[1];
    if (hop === undefined) break;
    const how = crossTo(state, hop, { turns: 45, ...options });
    if (how === 'over') return 'over';
    if (how === 'card' && (options.onCard ?? 'fight') === 'stop') return 'card';
  }
  return state.region.id === target ? 'arrived' : 'short';
}

/** Fetch what the run cannot do without: the furs, and what this seed's quest needs, from gearPlan. */
function fetchGear(state) {
  const plan = gearPlan(state.seed);
  for (const key of ['furs', state.quest.needs]) {
    if (carries(state.player.pack, key) || state.screen !== 'play') continue;
    const home = Number(Object.keys(plan).find((id) => plan[id].includes(key)));
    if (!Number.isFinite(home)) continue;
    state.note(`fetch ${key} from ${home}`, travelTo(state, home));
    state.note(`take ${key}`, takeOne(state, key));
  }
}

/** Walk to one named piece of gear: worth a longer budget than a sweep, since the cold is a clock. */
function takeOne(state, key) {
  for (let tries = 0; tries < 3 && state.screen === 'play'; tries++) {
    if (carries(state.player.pack, key)) return 'taken';
    const item = state.region.items.find((i) => i.key === key);
    if (item === undefined) return 'gone';
    const how = walkTo(state, item, { turns: 40 });
    if (how === 'over') return 'over';
  }
  return carries(state.player.pack, key) ? 'taken' : 'missed';
}

/** Pick the region clean: the five pieces that open ground first, then whatever else is near. */
const OPENERS = ['furs', 'pick', 'rope', 'charm', 'lantern'];

function sweepGear(state, want = 4) {
  for (let taken = 0; taken < want; taken++) {
    const loose = state.region.items.filter((item) => item.key !== 'relic');
    if (loose.length === 0) return 'clear';
    const rank = (item) => {
      const place = OPENERS.indexOf(item.key);
      return (place === -1 ? 9 : place) * 100 + stride(state.player, item);
    };
    loose.sort((a, b) => rank(a) - rank(b));
    const how = walkTo(state, loose[0], { turns: 26 });
    if (how === 'card' || how === 'over') return how;
    if (how !== 'arrived') return how;
  }
  return 'clear';
}

/** Stand on the best ground within reach of a beast, then let it come: the card opens itself. */
function meetABeast(state, { prefer = 'high' } = {}) {
  const { region } = state;
  const beasts = region.creatures.filter((c) => c.hp > 0 && c.mood !== 'fled');
  if (beasts.length === 0) return 'none';
  beasts.sort((a, b) => stride(state.player, a) - stride(state.player, b));
  const beast = beasts[0];
  // Ground worth meeting it on, a few steps from it: a ledge, a gap in the rocks, a chasm, water.
  // A player who knows the game does this, so the director does too, and the card shows its worth.
  let stand = null;
  let standScore = 0;
  for (let y = 1; y < region.h - 1; y++) {
    for (let x = 1; x < region.w - 1; x++) {
      const code = region.tiles[y * region.w + x];
      if (!walkable(code) || code === T.MIST) continue;
      const reach = stride({ x, y }, beast);
      if (reach > 4 || reach < 2) continue;
      const tactic = tacticOf(code);
      let worth = tactic === 'high' ? 4 : tactic === 'water' ? 2 : 0;
      if (narrow(region.tiles, region.w, region.h, x, y)) worth = Math.max(worth, 3);
      if (STEPS.some((s) => region.tiles[(y + s.dy) * region.w + (x + s.dx)] === T.CHASM)) worth = Math.max(worth, 3);
      if (tactic === prefer) worth += 2;
      if (worth <= standScore) continue;
      if (route(region.w, region.h, state.player, { x, y }, passable(state)).length === 0) continue;
      stand = { x, y };
      standScore = worth;
    }
  }
  if (stand !== null) {
    const how = walkTo(state, stand, { onCard: 'stop', turns: 22 });
    if (how === 'card') return 'card';
  }
  // Then step toward it until it is on us and the card opens.
  for (let guard = 0; guard < 30; guard++) {
    if (state.encounter !== null) return 'card';
    if (state.screen !== 'play') return 'over';
    if (adjacent(state.player, beast) || beast.hp <= 0) {
      if (state.encounter === null && beast.hp > 0) {
        act(state, { kind: 'move', dx: Math.sign(beast.x - state.player.x), dy: Math.sign(beast.y - state.player.y) });
      }
      if (state.encounter !== null) return 'card';
    }
    const steps = route(state.region.w, state.region.h, state.player, beast, passable(state));
    if (steps.length === 0) {
      act(state, { kind: 'wait' });
      continue;
    }
    const next = steps[0];
    act(state, { kind: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
  }
  return state.encounter !== null ? 'card' : 'missed';
}

/** Blood enough to go on with? A climber below this is a climber who should be walking home. */
const hurt = (state) => state.player.hp <= state.player.maxHp * 0.45;

/**
 * Turn the quest, if walking and choosing can turn it. `fight: false` takes what can be taken but
 * does not pick a fight with the lord: what the return shot wants, its subject being the walk back.
 */
function turnTheQuest(state, { fight = true } = {}) {
  const { quest } = state;
  fetchGear(state);
  // What a player does when the gear run has cost half their blood: not press on uphill.
  if (state.screen !== 'play' || hurt(state)) return 'hurt';
  if (travelTo(state, quest.target) === 'over') return 'over';
  if (hurt(state)) return 'hurt';
  if (quest.kind === 'relic') {
    const relic = state.region.items.find((item) => item.key === 'relic');
    if (relic !== undefined) walkTo(state, relic);
  } else if (quest.kind === 'curse') {
    const cairn = state.region.cursedCairn;
    if (cairn !== null) {
      walkTo(state, cairn);
      act(state, { kind: 'act' });
    }
  } else if (fight) {
    const lord = state.region.lord;
    for (let guard = 0; guard < 60 && lord !== null && lord.hp > 0 && lord.mood !== 'fled' && state.screen === 'play'; guard++) {
      if (state.encounter !== null) answerCard(state, ['Back off', 'Hold still'], FIGHTING);
      else meetABeast(state, { prefer: 'high' });
    }
  }
  return state.screen === 'play' ? 'done' : 'over';
}

/** Play until the pass wins, which it will: the frame for the run report. */
function playToDeath(state) {
  for (let guard = 0; guard < 600 && state.screen === 'play'; guard++) {
    if (state.banner !== null) act(state, { kind: 'dismiss' });
    if (state.encounter !== null) {
      answerCard(state, ['Back off', 'Hold still', 'Toss the dried meat', 'Flare the lantern'], FIGHTING);
      continue;
    }
    const beasts = state.region.creatures.filter((c) => c.hp > 0 && c.mood !== 'fled');
    if (beasts.length > 0) {
      meetABeast(state, { prefer: 'none' });
      continue;
    }
    // Nothing alive here: climb, and let the cold and the hex-mist have their turn.
    const next = state.region.id < 9 ? state.region.id + 1 : state.region.id - 1;
    if (travelTo(state, Math.max(1, Math.min(9, next))) === 'over') break;
  }
  return state.screen;
}

/** Build the state one screenshot wants. Returns the run, ready to draw. */
export function runShot(shot, seed) {
  const state = newRun(seed);
  // A trace of what the director did: how tools/smoke.mjs checks these runs without a browser.
  state.director = [];
  state.note = (stage, how) => state.director.push(`${stage}:${how} @turn ${state.turn} region ${state.region.id} hp ${state.player.hp}`);
  if (shot === 'title') {
    state.screen = 'title';
    return state;
  }
  if (shot === 'end') {
    // A real run first, then the pass takes its turn: the report has an actual run to report.
    state.note('quest', turnTheQuest(state));
    state.note('death', playToDeath(state));
    return state;
  }
  if (shot === 'return') {
    state.note('quest', turnTheQuest(state, { fight: false }));
    if (state.screen === 'play') {
      // One step back the way we came: that region is rewritten on arrival, and says so.
      const home = routeTo(state.region.id, 1)[1] ?? 1;
      state.note(`back to ${home}`, crossTo(state, home, { keepBanner: true }));
    }
    return state;
  }
  // cover and play: climb, pick the pass clean of gear, then meet an ordinary beast.
  const depth = shot === 'play' ? 5 : 4;
  for (const hop of routeTo(1, depth).slice(1)) {
    state.note('sweep', sweepGear(state, 2));
    if (state.screen !== 'play') return state;
    state.note(`cross to ${hop}`, crossTo(state, hop));
    if (state.screen !== 'play') return state;
  }
  state.note('sweep', sweepGear(state, 2));
  if (state.banner !== null) act(state, { kind: 'dismiss' });
  state.note('meet', meetABeast(state, { prefer: shot === 'play' ? 'water' : 'high' }));
  return state;
}

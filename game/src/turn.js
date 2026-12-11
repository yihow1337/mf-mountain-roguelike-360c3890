// turn.js -- one keypress, one turn, in this order:
//
//   1. the adventurer's action (a step, a choice on a card, a rite at a cairn, a rest);
//   2. the ground's answer (drift takes breath, mist takes blood, the pick chips the ice);
//   3. every beast's turn (wake, watch, close, bite, steal, flee);
//   4. upkeep (cold, hex, breath coming back, the noise of the pass settling);
//   5. the checks: quest turned, adventurer dead, a card to open.
//
// Nothing here touches a pixel or reads the keyboard. A whole run is the object newRun returns,
// which is what makes the screenshot modes real play: src/shots.js drives turns through `act`.

import { makeRng, mixSeed } from './rng.js';
import { T, TILES, walkable, gateOf, narrow } from './tiles.js';
import { regionById, neighbours, distance, routeTo } from './pass.js';
import { buildRegion, arrivalSpot, creatureAt, itemAt, gearPlan, W, H } from './region.js';
import { changePass } from './change.js';
import { makeQuest, addHint, questSummary } from './quest.js';
import { newAdventurer, wound, breathe, chill, hexBite } from './adventurer.js';
import { GEAR, carries, take, spend, countOf } from './gear.js';
import { newJournal, say, sayAll } from './journal.js';
import { openEncounter, chooseOption } from './encounter.js';
import { stepToward, stride, adjacent, STEPS } from './path.js';
import { hasTag } from './bestiary.js';

/** A whole run of the game, from the fire at the trailhead. */
export function newRun(seed) {
  const quest = makeQuest(seed);
  const regions = {};
  const state = {
    seed,
    quest,
    regions,
    luck: makeRng(mixSeed(seed, 'luck')),
    noise: 0,
    turn: 0,
    journal: newJournal(),
    screen: 'play',
    encounter: null,
    banner: null,
    help: false,
    outcome: null,
    readStones: new Set(),
    seedInput: '',
    run: { felled: 0, visited: new Set([1]), steps: 0, deepest: 1, crossings: 0, stones: 0, fed: 0, spared: 0 },
  };
  state.region = regionOf(state, 1);
  state.region.visits = 1;
  const spot = arrivalSpot(state.region, 0);
  state.player = newAdventurer(spot.x, spot.y);
  say(state.journal, `Seed ${seed}. Nine regions of pass, and one thing asked of you.`, 'quest');
  say(state.journal, quest.voice, 'quest');
  say(state.journal, `The fire is at your back. Region 1 of 9. ${quest.needs === 'charm' ? 'Find the charm before you go high.' : 'Take what gear the pass leaves lying.'}`);
  return state;
}

/** The region by id, built on first sight and kept, so a region you walk back into is the same one. */
function regionOf(state, id) {
  if (state.regions[id] === undefined) state.regions[id] = buildRegion(state.seed, id, state.quest);
  return state.regions[id];
}

/**
 * The one way in. `command` is what src/input.js made of a keypress -- {kind:'move', dx, dy},
 * 'wait', {kind:'choose', key}, 'act', 'drink' -- and true back means redraw.
 */
export function act(state, command) {
  if (state.screen !== 'play') return false;
  const { player } = state;
  if (state.banner !== null && command.kind !== 'dismiss') state.banner = null;
  switch (command.kind) {
    case 'dismiss':
      state.banner = null;
      return true;
    case 'choose':
      return answerCard(state, command.key);
    case 'move':
      if (state.encounter !== null) {
        say(state.journal, 'Answer the beast in front of you first — the numbers on the card.', 'warn');
        return true;
      }
      return step(state, command.dx, command.dy);
    case 'wait':
      if (state.encounter !== null) return answerCard(state, holdKey(state));
      say(state.journal, 'You wait, and listen to the pass.');
      return endTurn(state);
    case 'act':
      return useHere(state);
    case 'drink':
      if (!carries(player.pack, 'draught')) {
        say(state.journal, 'No draught left in the pack.', 'warn');
        return true;
      }
      spend(player.pack, 'draught');
      player.hp = Math.min(player.maxHp, player.hp + 8);
      say(state.journal, `You drink the bitter draught. Blood back to ${player.hp}.`, 'good');
      return endTurn(state);
    default:
      return false;
  }
}

/** The card's 'hold still' key: what the wait key means mid-encounter. */
function holdKey(state) {
  const held = state.encounter.options.find((o) => o.label.startsWith('Hold still'));
  return held?.key ?? '1';
}

/** Answer an open encounter card. */
function answerCard(state, key) {
  if (state.encounter === null) return false;
  const option = state.encounter.options.find((o) => o.key === key);
  if (option === undefined) return false;
  if ((option.breath ?? 0) > state.player.stamina) {
    say(state.journal, `Not enough breath for that (${option.breath} needed, ${state.player.stamina} left). Hold still, or give ground.`, 'warn');
    return true;
  }
  const done = chooseOption(state, key);
  if (done === null) return false;
  sayAll(state.journal, done.lines);
  return endTurn(state);
}

/** One step, with everything the ground can say about it. */
function step(state, dx, dy) {
  const { player, region } = state;
  const tx = player.x + dx;
  const ty = player.y + dy;
  if (tx < 0 || ty < 0 || tx >= region.w || ty >= region.h) return false;
  const at = ty * region.w + tx;
  const code = region.tiles[at];

  const beast = creatureAt(region, tx, ty);
  if (beast !== null) {
    openEncounter(state, beast);
    say(state.journal, `${beast.lord === true ? beast.name : beast.def.name} — the card is open. Pick a number.`, 'warn');
    return true;
  }

  const exit = region.exits.find((e) => e.x === tx && e.y === ty);
  if (exit !== undefined) return travel(state, exit);

  if (!walkable(code)) {
    const gate = gateOf(code);
    const def = TILES[code];
    if (gate === null) {
      say(state.journal, `${def.name.charAt(0).toUpperCase()}${def.name.slice(1)}. Not that way.`);
      return false;
    }
    if (!carries(player.pack, gate)) {
      say(state.journal, def.gateText, 'warn');
      return false;
    }
    return openGround(state, code, tx, ty, dx, dy);
  }

  // Walkable, but it may cost something.
  const def = TILES[code];
  if (code === T.MIST) {
    if (carries(player.pack, 'charm')) say(state.journal, def.openText, 'good');
    else {
      wound(player, def.toll.hp, 'the hex-mist, walked without the charm');
      player.hex = Math.min(player.maxHex, player.hex + def.toll.curse);
      say(state.journal, `${def.toll.text} (-${def.toll.hp} blood, hex ${player.hex}/${player.maxHex})`, 'bad');
    }
  }
  if (code === T.DRIFT) {
    if (player.stamina >= 2) player.stamina -= 2;
    else {
      wound(player, 1, 'the drift on the high shelf, with nothing left in the lungs');
      say(state.journal, 'Nothing left in the lungs: the drift takes blood instead of breath.', 'bad');
    }
  }
  player.x = tx;
  player.y = ty;
  state.run.steps++;
  if (player.guarded > 0) player.guarded--;
  onArrive(state);
  return endTurn(state);
}

/** Chipping ice, or rigging a rope over a chasm: the two ways gear opens shut ground. */
function openGround(state, code, tx, ty, dx, dy) {
  const { player, region } = state;
  if (code === T.ICE) {
    if (player.stamina < 2) {
      say(state.journal, 'No breath left to swing the pick. Rest first.', 'warn');
      return false;
    }
    player.stamina -= 2;
    region.tiles[ty * region.w + tx] = T.SCREE;
    state.noise += 2;
    say(state.journal, TILES[T.ICE].open.text, 'good');
    return endTurn(state);
  }
  // A rope crossing carries you over the whole run of the gap, if there is ground on the far side.
  let x = tx;
  let y = ty;
  let span = 0;
  while (span < 4 && region.tiles[y * region.w + x] === T.CHASM) {
    x += dx;
    y += dy;
    span++;
  }
  if (x < 0 || y < 0 || x >= region.w || y >= region.h || !walkable(region.tiles[y * region.w + x])) {
    say(state.journal, 'The rope reaches, but there is nothing to land on over there.', 'warn');
    return false;
  }
  if (player.stamina < 3) {
    say(state.journal, 'Crossing on a rope takes 3 breath, and you have not got it.', 'warn');
    return false;
  }
  player.stamina -= 3;
  player.x = x;
  player.y = y;
  say(state.journal, TILES[T.CHASM].open.text, 'good');
  onArrive(state);
  return endTurn(state);
}

/** Cross into a neighbouring region: the one move that can rewrite a place you have been. */
function travel(state, exit) {
  const from = state.region.id;
  const next = regionOf(state, exit.to);
  next.visits++;
  const again = next.visits > 1;
  if (again) {
    const changes = changePass(state.seed, next);
    if (changes.length > 0) {
      state.banner = {
        title: 'THE PASS HAS CHANGED',
        subtitle: `Region ${next.id}, the ${next.def.name} — your ${ordinal(next.visits)} crossing`,
        lines: changes,
        tone: 'change',
      };
      sayAll(state.journal, changes, 'change');
    }
  } else {
    next.changes = [];
    next.fresh.fill(0);
  }
  const spot = arrivalSpot(next, from);
  state.player.x = spot.x;
  state.player.y = spot.y;
  state.region = next;
  state.run.visited.add(next.id);
  state.run.crossings++;
  state.run.deepest = Math.max(state.run.deepest, next.id);
  say(state.journal, `Region ${next.id} of 9 — the ${next.def.name}: ${next.def.blurb}.`, 'quest');
  onArrive(state);
  return endTurn(state);
}

const ordinal = (n) => (n === 2 ? 'second' : n === 3 ? 'third' : n === 4 ? 'fourth' : `${n}th`);

/** What is underfoot where you have just landed: gear, stones to read, the relic, the fire. */
function onArrive(state) {
  const { player, region, quest } = state;
  const item = itemAt(region, player.x, player.y);
  if (item !== null) {
    take(player.pack, item.key, item.count);
    region.items = region.items.filter((i) => i !== item);
    const def = GEAR[item.key];
    if (item.key === 'relic') {
      quest.found = true;
      quest.phase = 'carry';
      state.banner = {
        title: 'YOU HAVE IT',
        subtitle: quest.name,
        lines: [
          `${quest.name} — ${quest.of}.`,
          `Now carry it down: region ${region.id} back to region 1, the Trailhead Fire.`,
          'The way you came up is not the way it is now.',
        ],
        tone: 'quest',
      };
      say(state.journal, `${quest.name} is in your hands. Now get it home.`, 'quest');
    } else {
      say(state.journal, `You pick up the ${def.name} — ${def.opens}.`, 'good');
    }
  }
  const code = region.tiles[player.y * region.w + player.x];
  if (code === T.CAIRN) readCairn(state);
  if (code === T.CAMP && quest.phase === 'carry') finish(state, true);
}

/** Every cairn is worth one true line about this pass. */
function readCairn(state) {
  const { region, player, quest, seed } = state;
  const key = `${region.id}:${player.x},${player.y}`;
  if (state.readStones.has(key)) {
    say(state.journal, 'You have read these stones already.');
    return;
  }
  state.readStones.add(key);
  state.run.stones++;
  if (region.cursedCairn !== null && region.cursedCairn.x === player.x && region.cursedCairn.y === player.y) {
    say(state.journal, `This is the anchor of ${quest.name}. ${carries(player.pack, 'charm') ? 'Hold the charm to it: press E.' : 'Nothing but the Charm of Still Air will shift it.'}`, 'quest');
    return;
  }
  const hint = cairnHint(state);
  addHint(quest, hint);
  say(state.journal, `The stones say: ${hint}`, 'quest');
}

/** A hint that is true of the world this seed built -- never a guess, never a lie. */
function cairnHint(state) {
  const { seed, quest, region } = state;
  const rng = state.luck.fork('cairn', region.id, state.run.stones);
  const plan = gearPlan(seed);
  const wanted = ['pick', 'rope', 'lantern', 'furs', 'charm'].filter((key) => !carries(state.player.pack, key));
  const choices = [];
  const steps = distance(region.id, quest.target);
  if (steps > 0) choices.push(`${quest.name} is ${steps} way${steps === 1 ? '' : 's'} on from this stone — region ${quest.target}, the ${regionById(quest.target).name}.`);
  for (const key of wanted) {
    const home = Number(Object.keys(plan).find((id) => plan[id].includes(key)));
    if (Number.isFinite(home)) choices.push(`The ${GEAR[key].name.toLowerCase()} lies in region ${home}, the ${regionById(home).name}. It ${GEAR[key].opens}.`);
  }
  const ways = neighbours(region.id);
  choices.push(`From here the pass goes ${ways.map((w) => `${w} (${regionById(w).name})`).join(' and ')}.`);
  if (quest.kind === 'beast') choices.push(`${quest.name} dens in region ${quest.target}. It is not alone there.`);
  if (quest.kind === 'curse') choices.push(`${quest.name} is anchored to a cairn in region ${quest.target}. Still air unmakes it.`);
  return rng.pick(choices);
}

/** The E key: break a curse, rest at the fire, or report what the ground under you is. */
function useHere(state) {
  const { player, region, quest } = state;
  const code = region.tiles[player.y * region.w + player.x];
  if (region.cursedCairn !== null && region.cursedCairn.x === player.x && region.cursedCairn.y === player.y && quest.phase === 'seek') {
    if (!carries(player.pack, 'charm')) {
      say(state.journal, `${quest.name} is anchored here, and the air will not hold still without the charm.`, 'warn');
      return true;
    }
    quest.phase = 'carry';
    quest.found = true;
    state.banner = {
      title: 'THE CURSE IS BROKEN',
      subtitle: quest.name,
      lines: [
        `You hold the Charm of Still Air to the anchor-stone. ${quest.name} comes apart like frost off a window.`,
        'Region 1, the Trailhead Fire: they will want to hear it from you.',
        'Everything you climbed through has had time to change.',
      ],
      tone: 'quest',
    };
    say(state.journal, `${quest.name} is unmade. Get down and tell them.`, 'quest');
    return endTurn(state);
  }
  if (code === T.CAMP) {
    if (quest.phase === 'carry') return finish(state, true);
    player.warmth = player.maxWarmth;
    player.stamina = player.maxStamina;
    player.hp = Math.min(player.maxHp, player.hp + 3);
    say(state.journal, 'You sit at the fire until the shivering stops. Breath, warmth, and three blood back.', 'good');
    state.turn += 3;
    return endTurn(state);
  }
  if (code === T.CAIRN) {
    readCairn(state);
    return endTurn(state);
  }
  say(state.journal, `${TILES[code].name.charAt(0).toUpperCase()}${TILES[code].name.slice(1)} underfoot, and nothing here to do with it.`);
  return true;
}

/** The end of the run, either way. */
function finish(state, won) {
  const { quest, player, run, region } = state;
  state.screen = won ? 'won' : 'dead';
  state.encounter = null;
  state.outcome = {
    won,
    seed: state.seed,
    quest: questSummary(quest),
    kind: quest.kind,
    name: quest.name,
    target: quest.target,
    phase: quest.phase,
    cause: won ? null : player.causeOfDeath ?? 'the mountain',
    where: region.id,
    whereName: region.def.name,
    turns: state.turn,
    steps: run.steps,
    crossings: run.crossings,
    visited: [...run.visited].sort((a, b) => a - b),
    deepest: run.deepest,
    felled: run.felled,
    stones: run.stones,
    gear: Object.keys(player.pack),
    routeHome: routeTo(region.id, 1),
    hex: player.hex,
  };
  say(state.journal, won ? 'The fire. You are home, and it is done.' : `The pass keeps you: ${state.outcome.cause}.`, won ? 'good' : 'bad');
  return true;
}

/** Everything after the adventurer's action. */
function endTurn(state) {
  state.turn++;
  const { player } = state;
  if (player.dead) return finish(state, false);
  beastsTurn(state);
  if (player.dead) return finish(state, false);
  upkeep(state);
  if (player.dead) return finish(state, false);
  turnQuest(state);
  if (state.encounter === null) openIfPressed(state);
  return true;
}

/** Wake, watch, close, bite, steal, flee: the whole mind of a beast. */
function beastsTurn(state) {
  const { region, player } = state;
  // How many can get at you this turn: two on open ground, one with rock on three sides -- which
  // is what makes backing into a gap worth a whole turn. The rest circle, and the journal says so.
  const maxBites = narrow(region.tiles, region.w, region.h, player.x, player.y) ? 1 : 2;
  let bites = 0;
  for (const beast of region.creatures) {
    if (beast.hp <= 0 || beast.mood === 'dead') continue;
    if (beast.snared > 0) {
      beast.snared--;
      if (beast.snared === 0) say(state.journal, `${beast.def.name} works free of the rope.`, 'warn');
      continue;
    }
    if (beast.slowed > 0) {
      beast.slowed--;
      if (state.turn % 2 === 0) continue;
    }
    const gap = stride(beast, player);
    if (beast.mood === 'fled') {
      walkBeast(state, beast, -1);
      continue;
    }
    if (beast.fed) {
      beast.fed = state.turn % 4 !== 0;
      walkBeast(state, beast, -1);
      continue;
    }
    if (beast.bored > 0) {
      beast.bored--;
      walkBeast(state, beast, -1);
      continue;
    }
    if (beast.mood === 'asleep') {
      if (gap <= 3 || state.noise >= 5) {
        beast.mood = 'watching';
        say(state.journal, `${beast.def.name} has seen you.`, 'warn');
      }
      continue;
    }
    if (beast.mood === 'watching') {
      // A hungry animal or a pack animal commits from further off; the rest want you closer.
      const bold = hasTag(beast, 'hungry') || hasTag(beast, 'pack') || state.noise >= 6;
      if (gap <= (bold ? 5 : 3)) beast.mood = 'closing';
      else walkBeast(state, beast, 0);
      continue;
    }
    if (gap > 7) {
      beast.mood = 'watching';
      continue;
    }
    // closing
    if (adjacent(beast, player)) {
      if (hasTag(beast, 'thief') && Object.keys(player.pack).length > 0) {
        robPlayer(state, beast);
        continue;
      }
      if (bites >= maxBites) {
        say(state.journal, `${beast.def.name} circles, waiting for a way in${maxBites === 1 ? ' — the rock is holding them off' : ''}.`, 'warn');
        continue;
      }
      bites++;
      bite(state, beast);
      continue;
    }
    const moves = hasTag(beast, 'quick') ? 2 : 1;
    for (let m = 0; m < moves; m++) {
      if (adjacent(beast, player)) break;
      walkBeast(state, beast, 1);
    }
  }
  region.creatures = region.creatures.filter((beast) => beast.hp > 0 && !(beast.mood === 'fled' && stride(beast, player) > 9));
}

/** A beast's step: toward the adventurer (1), away (-1), or a wander (0). */
function walkBeast(state, beast, pull) {
  const { region, player } = state;
  const free = (x, y) => {
    if (x < 1 || y < 1 || x >= region.w - 1 || y >= region.h - 1) return false;
    const code = region.tiles[y * region.w + x];
    if (!walkable(code) || code === T.GATE) return false;
    if (creatureAt(region, x, y) !== null) return false;
    return !(x === player.x && y === player.y);
  };
  if (pull === 1) {
    const dir = stepToward(region.w, region.h, beast, player, (x, y, i) => (walkable(region.tiles[i]) && creatureAt(region, x, y) === null) || (x === player.x && y === player.y));
    if (dir !== null && free(beast.x + dir.dx, beast.y + dir.dy)) {
      beast.x += dir.dx;
      beast.y += dir.dy;
    }
    return;
  }
  const rng = state.luck;
  const order = rng.shuffle(STEPS);
  for (const step of order) {
    const nx = beast.x + step.dx;
    const ny = beast.y + step.dy;
    if (!free(nx, ny)) continue;
    const now = stride(beast, player);
    const then = stride({ x: nx, y: ny }, player);
    if (pull === -1 && then <= now) continue;
    beast.x = nx;
    beast.y = ny;
    return;
  }
}

/** A beast's bite, with the furs and a guarded back counting for something. */
function bite(state, beast) {
  const { player } = state;
  const [count, sides, bonus] = beast.def.dmg;
  let dealt = state.luck.dice(count, sides) + bonus;
  const notes = [];
  if (player.guarded > 0) {
    dealt -= 2;
    player.guarded--;
    notes.push('the rock at your back takes some of it');
  }
  if (carries(player.pack, 'furs') && hasTag(beast, 'animal')) {
    dealt -= 1;
    notes.push('the elk-hide holds');
  }
  if (beast.def.venom !== undefined) player.stamina = Math.max(0, player.stamina - beast.def.venom);
  const taken = wound(player, Math.max(1, dealt), `${beast.lord === true ? beast.name : beast.def.name}, in region ${state.region.id}`);
  say(state.journal, `${beast.def.name} is on you for ${taken}${notes.length > 0 ? ` — ${notes.join(', ')}` : ''}. Blood ${player.hp}/${player.maxHp}.`, 'bad');
}

/** The raven's version of violence. */
function robPlayer(state, beast) {
  const { player } = state;
  const loose = Object.keys(player.pack).filter((key) => key !== 'relic');
  if (loose.length === 0) {
    bite(state, beast);
    return;
  }
  const taken = state.luck.pick(loose);
  if (GEAR[taken].stack === true) spend(player.pack, taken);
  else delete player.pack[taken];
  beast.mood = 'fled';
  say(state.journal, `${beast.def.name} takes the ${GEAR[taken].name} out of your pack and is gone with it.`, 'bad');
}

/** Cold, hex, breath, and the pass going quiet again. */
function upkeep(state) {
  const { player, region } = state;
  const calm = region.creatures.every((beast) => beast.hp <= 0 || stride(beast, player) > 2);
  breathe(player, calm);
  const code = region.tiles[player.y * region.w + player.x];
  const cold = code === T.CAMP ? 0 : region.def.cold;
  say(state.journal, chill(player, cold, carries(player.pack, 'furs'), state.turn), 'bad');
  say(state.journal, hexBite(player), 'bad');
  // Blood comes back, slowly, and only while nothing is beside you and the cold is not in you.
  if (calm && player.warmth > 20 && player.hex === 0 && state.turn % 14 === 0 && player.hp < player.maxHp) {
    player.hp++;
  }
  if (state.turn % 3 === 0) state.noise = Math.max(0, state.noise - 1);
}

/** Has the quest turned a corner this turn? */
function turnQuest(state) {
  const { quest, region } = state;
  if (quest.kind !== 'beast' || quest.phase !== 'seek' || region.id !== quest.target) return;
  const lord = region.lord;
  if (lord === null || lord === undefined) return;
  if (lord.hp > 0 && lord.mood !== 'fled') return;
  quest.phase = 'carry';
  quest.found = true;
  state.banner = {
    title: lord.hp <= 0 ? 'THE BEAST IS DOWN' : 'THE BEAST IS DRIVEN OUT',
    subtitle: quest.name,
    lines: [
      lord.hp <= 0 ? `${quest.name} will not be coming down into the valley.` : `${quest.name} has broken off and gone over the crown.`,
      'Region 1, the Trailhead Fire: bring them word of it.',
      'Nine regions of pass, and all of them had time to move while you were up here.',
    ],
    tone: 'quest',
  };
  say(state.journal, `${quest.name} is dealt with. Now get down.`, 'quest');
}

/** If something aggressive is standing next to you, the card opens itself. */
function openIfPressed(state) {
  const { region, player } = state;
  const near = region.creatures.find((beast) => beast.hp > 0 && beast.mood === 'closing' && !beast.fed && adjacent(beast, player));
  if (near !== undefined) openEncounter(state, near);
}

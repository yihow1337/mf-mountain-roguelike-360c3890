// encounter.js -- the choice an ordinary beast puts in front of you.
//
// This is the game. Walking into a wolf does not "attack" it: it opens a card built from your
// pack, the ground under you, and what the animal is doing. The same wolf is a different problem
// met hungry, met on a ledge, or met with its pack on open snow. Every option carries its real
// cost and an honest word on how it ends: a choice you cannot read is not a choice. No boss rule
// either -- the lord of the pass uses this card, with more blood and better nerve.

import { carries, countOf, spend, GEAR } from './gear.js';
import { T, tacticOf, narrow, walkable } from './tiles.js';
import { adjacent, stride, STEPS } from './path.js';
import { hasTag, moodLine } from './bestiary.js';
import { creatureAt } from './region.js';

/** The ground you are standing on and the ground within reach, as the card reads it. */
export function readGround(state) {
  const { region, player } = state;
  const here = region.tiles[player.y * region.w + player.x];
  const chute = [];
  const brink = [];
  const water = [];
  for (const step of STEPS) {
    const x = player.x + step.dx;
    const y = player.y + step.dy;
    if (x < 0 || y < 0 || x >= region.w || y >= region.h) continue;
    const code = region.tiles[y * region.w + x];
    if (code === T.CHASM) brink.push({ x, y });
    if (code === T.SPRING) water.push({ x, y });
    if (walkable(code) && narrow(region.tiles, region.w, region.h, x, y) && creatureAt(region, x, y) === null) chute.push({ x, y });
  }
  return {
    standing: tacticOf(here),
    onLedge: tacticOf(here) === 'high',
    inChute: narrow(region.tiles, region.w, region.h, player.x, player.y),
    nearWater: tacticOf(here) === 'water' || water.length > 0,
    chute: chute[0] ?? null,
    brink: brink[0] ?? null,
  };
}

/** The other beasts close enough to join in: the reason a chute is worth backing into. */
export function packNear(state, creature) {
  return state.region.creatures.filter((c) => c !== creature && c.hp > 0 && c.mood !== 'fled' && stride(c, state.player) <= 6);
}

const hit = (state, creature, count, sides, bonus) => {
  const roll = state.luck.dice(count, sides) + bonus;
  const dealt = Math.min(roll, creature.hp);
  creature.hp -= roll;
  creature.wounded = creature.hp > 0;
  if (creature.hp <= 0) {
    creature.hp = 0;
    creature.mood = 'dead';
    state.run.felled++;
  }
  return dealt;
};

const flee = (creature) => {
  creature.mood = 'fled';
  creature.fled = true;
};

/**
 * Every option this moment offers, in the order the card lists them. An option is
 * { key, label, cost, tells, act } -- `cost` is what it spends, `tells` is what it does, and `act`
 * does it and returns the lines for the journal.
 */
export function buildOptions(state, creature) {
  const { player } = state;
  const ground = readGround(state);
  const pack = packNear(state, creature);
  const close = adjacent(player, creature);
  const reach = stride(player, creature);
  const options = [];
  const warded = creature.def.warded === true;

  // --- strike it, with whatever you are holding
  if (close && !warded) {
    if (carries(player.pack, 'pick')) {
      options.push({
        label: 'Strike with the Iron Pick',
        cost: '2 breath · loud',
        breath: 2,
        tells: `2d4+2 into it (it holds ${creature.hp}) — and the noise carries`,
        act: () => {
          player.stamina -= 2;
          state.noise += 3;
          const dealt = hit(state, creature, 2, 4, 2);
          return [`The pick goes in for ${dealt}. The sound of it rolls down the gully.`];
        },
      });
    } else {
      options.push({
        label: 'Strike bare-handed',
        cost: '2 breath',
        tells: `1d3 only — you have no tool for this (it holds ${creature.hp})`,
        act: () => {
          player.stamina -= 2;
          state.noise += 1;
          const dealt = hit(state, creature, 1, 3, 0);
          return [`You hit it for ${dealt}, and it is not impressed.`];
        },
      });
    }
  }
  if (close && warded && !carries(player.pack, 'charm')) {
    options.push({
      label: 'Strike at it anyway',
      cost: '2 breath · wasted',
      tells: 'iron passes through it — only the charm unmakes a shade',
      act: () => {
        player.stamina -= 2;
        return ['Your arm passes through cold smoke. It does not even look at the pick.'];
      },
    });
  }

  // --- the charm: the only answer to a cursed thing
  if (warded && carries(player.pack, 'charm')) {
    options.push({
      label: 'Raise the Charm of Still Air',
      cost: 'free · silent',
      tells: 'the shade is unmade where it stands; no blood, no noise',
      act: () => {
        hit(state, creature, 20, 1, 20);
        return ['You hold the charm up. The air goes dead, and the shade simply stops being there.'];
      },
    });
  }

  // --- a ledge is worth more than a weapon
  if (close && ground.onLedge && !warded) {
    options.push({
      label: 'Drop onto it from the ledge',
      cost: '3 breath · the ledge',
      tells: `2d6${carries(player.pack, 'pick') ? '+2 with the pick' : ''} — a quiet kill, then you are level`,
      act: () => {
        player.stamina -= 3;
        state.noise += 1;
        const dealt = hit(state, creature, 2, 6, carries(player.pack, 'pick') ? 2 : 0);
        return [`You come down off the ledge onto it for ${dealt}.`, 'You are on the flat with it now, and it knows it.'];
      },
    });
  }

  // --- the sling: hurt it before it arrives
  if (!close && reach <= 3 && carries(player.pack, 'sling') && !warded) {
    options.push({
      label: 'Sling a stone before it closes',
      cost: '1 breath',
      tells: '1d4+1 at range — it still has to cross the ground to you',
      act: () => {
        player.stamina -= 1;
        state.noise += 1;
        const dealt = hit(state, creature, 1, 4, 1);
        return [`The stone cracks off it for ${dealt}. It comes on.`];
      },
    });
  }

  // --- the meat: the cheapest win in the game
  if (hasTag(creature, 'animal') && carries(player.pack, 'meat') && !creature.fed) {
    const hungry = hasTag(creature, 'hungry');
    options.push({
      label: 'Toss the dried meat',
      cost: `1 meat of ${countOf(player.pack, 'meat')} · silent`,
      tells: hungry
        ? 'thin and hungry: it eats, and the pack goes to the smell'
        : 'it looks at the meat long enough for you to be elsewhere',
      act: () => {
        spend(player.pack, 'meat');
        creature.fed = true;
        creature.mood = 'watching';
        for (const other of pack) if (hasTag(other, 'animal')) other.mood = 'watching';
        return [
          'You throw the strip of meat past its shoulder. It turns to it.',
          pack.length > 0 ? `${pack.length} more head for the smell instead of for you.` : 'The way past it is open.',
        ];
      },
    });
  }

  // --- the lantern: night things will not stand a flare
  if (hasTag(creature, 'night') && carries(player.pack, 'lantern')) {
    options.push({
      label: 'Flare the lantern in its face',
      cost: 'free',
      tells: 'a night hunter breaks off for good — it will not come back for you',
      act: () => {
        flee(creature);
        state.noise += 1;
        return ['You pull the shutter and the tallow flares. It goes, and keeps going.'];
      },
    });
  }

  // --- the rope: pin it instead of killing it
  if (close && carries(player.pack, 'rope') && !hasTag(creature, 'flier') && !warded && creature.snared === 0) {
    options.push({
      label: 'Pin it with the coil of rope',
      cost: '2 breath',
      tells: `held ${hasTag(creature, 'heavy') ? '2' : '3'} turns — walk past it, or strike it where it is`,
      act: () => {
        player.stamina -= 2;
        creature.snared = hasTag(creature, 'heavy') ? 2 : 3;
        return ['You get a loop over it and haul. It is held, for now, and furious about it.'];
      },
    });
  }

  // --- the rocks: make the pack come one at a time
  if (ground.chute !== null && !ground.inChute) {
    options.push({
      label: 'Back into the gap in the rocks',
      cost: '1 turn',
      tells: pack.length > 0
        ? `only 1 of the ${pack.length + 1} can reach you there; you strike first`
        : 'rock on three sides: it must come to you, one at a time',
      act: () => {
        player.x = ground.chute.x;
        player.y = ground.chute.y;
        player.guarded = 2;
        return ['You put your back in the gap. Rock on three sides, and one way in.'];
      },
    });
  }

  // --- the brink: let the mountain do it
  if (close && ground.brink !== null && !hasTag(creature, 'flier')) {
    const heavy = hasTag(creature, 'heavy') || creature.mood === 'closing';
    options.push({
      label: 'Side-step at the brink',
      cost: '2 breath · risky',
      tells: heavy
        ? 'coming hard: 2 in 3 it goes over the edge, not into you'
        : '1 in 3 it goes over — it is not committed enough yet',
      act: () => {
        player.stamina -= 2;
        if (state.luck.chance(heavy ? 0.66 : 0.34)) {
          hit(state, creature, 20, 1, 20);
          return ['You step aside at the last stride. It goes past you, and then down, and the sound stops.'];
        }
        return ['You step aside and it checks itself at the lip. That did not work.'];
      },
    });
  }

  // --- the spring: soak it
  if (close && ground.nearWater && hasTag(creature, 'animal')) {
    options.push({
      label: 'Kick the spring water over it',
      cost: '1 breath',
      tells: 'soaked in this cold: slow 3 turns, easy to hit or to leave',
      act: () => {
        player.stamina -= 1;
        creature.slowed = 3;
        creature.mood = 'watching';
        return ['Bitter water goes over it. It shudders, and everything it does gets slower.'];
      },
    });
  }

  // --- press a wound
  if (close && creature.wounded && !warded) {
    options.push({
      label: 'Press the wound',
      cost: '3 breath',
      tells: `down to ${creature.hp}: ${carries(player.pack, 'pick') ? '2d4+4' : '1d3+2'}, and it may break instead of fight`,
      act: () => {
        player.stamina -= 3;
        state.noise += 2;
        const dealt = carries(player.pack, 'pick') ? hit(state, creature, 2, 4, 4) : hit(state, creature, 1, 3, 2);
        if (creature.hp > 0 && creature.hp <= creature.def.nerve / 2 && state.luck.chance(0.5)) {
          flee(creature);
          return [`You put ${dealt} more into it and its nerve goes. It breaks and runs.`];
        }
        return [`You press it for ${dealt}.`];
      },
    });
  }

  // --- the draught
  if (carries(player.pack, 'draught') && player.hp < player.maxHp - 3) {
    options.push({
      label: 'Drink the bitter draught',
      cost: `1 draught of ${countOf(player.pack, 'draught')}`,
      tells: `8 blood back (you are on ${player.hp}/${player.maxHp}) — it bites for free`,
      act: () => {
        spend(player.pack, 'draught');
        player.hp = Math.min(player.maxHp, player.hp + 8);
        return [`You get the draught down. Blood back to ${player.hp}. It did not wait politely.`];
      },
    });
  }

  // --- do nothing, carefully
  options.push({
    label: 'Hold still and let it look at you',
    cost: '1 turn · silent',
    tells: state.noise >= 5
      ? `noise ${state.noise}/10 up here: it will not lose interest now`
      : hasTag(creature, 'hungry')
        ? 'it is hungry — about 1 in 4 that it drifts off'
        : 'about 1 in 2 that it loses interest and wanders off',
    act: () => {
      const odds = state.noise >= 5 ? 0.12 : hasTag(creature, 'hungry') ? 0.25 : 0.5;
      state.noise = Math.max(0, state.noise - 1);
      if (state.luck.chance(odds)) {
        creature.mood = 'watching';
        creature.bored = 2;
        return ['You stand still. It watches, decides you are not worth the walk, and turns away.'];
      }
      return ['You stand still. It keeps coming.'];
    },
  });

  // --- walk away
  const away = retreatCell(state, creature);
  if (away !== null) {
    options.push({
      label: 'Back off the way you came',
      cost: '1 turn',
      tells: hasTag(creature, 'quick') || hasTag(creature, 'flier')
        ? 'it is faster than you: it is on you again next turn'
        : 'you keep your ground, and it has to cross it again',
      act: () => {
        player.x = away.x;
        player.y = away.y;
        return ['You give ground, watching it the whole way.'];
      },
    });
  }

  return options.slice(0, 6).map((option, i) => ({
    ...option,
    key: String(i + 1),
    breath: option.breath ?? breathOf(option.cost),
  }));
}

/** The breath an option costs, read off the cost line itself, so the two can never disagree. */
function breathOf(cost) {
  const found = /(\d+) breath/.exec(cost);
  return found === null ? 0 : Number(found[1]);
}

/** A cell to step back into: away, walkable, unoccupied. */
function retreatCell(state, creature) {
  const { player, region } = state;
  let best = null;
  let bestGap = stride(player, creature);
  for (const step of STEPS) {
    const x = player.x + step.dx;
    const y = player.y + step.dy;
    if (x < 0 || y < 0 || x >= region.w || y >= region.h) continue;
    if (!walkable(region.tiles[y * region.w + x])) continue;
    if (creatureAt(region, x, y) !== null) continue;
    const gap = stride({ x, y }, creature);
    if (gap > bestGap) {
      bestGap = gap;
      best = { x, y };
    }
  }
  return best;
}

/** Open the card on a creature: the state the play screen draws and the keys 1-6 answer. */
export function openEncounter(state, creature) {
  state.encounter = {
    creature,
    name: creature.lord === true ? creature.name : creature.def.name,
    lord: creature.lord === true,
    glyph: creature.glyph,
    fg: creature.def.fg,
    mood: moodLine(creature),
    pack: packNear(state, creature).length,
    ground: readGround(state),
    options: buildOptions(state, creature),
  };
  return state.encounter;
}

/** Answer the card with one of its keys. Returns the journal lines, or null for an unknown key. */
export function chooseOption(state, key) {
  const card = state.encounter;
  if (card === null) return null;
  const option = card.options.find((o) => o.key === key);
  if (option === undefined) return null;
  const lines = option.act();
  state.encounter = null;
  return { lines, label: option.label };
}

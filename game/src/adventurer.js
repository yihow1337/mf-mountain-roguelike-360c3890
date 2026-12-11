// adventurer.js -- the @ himself: four meters, one pack, and no levels.
//
// No experience and no score. You spend blood, breath (swinging a pick, hauling on a rope),
// warmth (the cold takes it, the furs slow that, the fire gives it back) and nerve to the hex,
// which the mist puts in you and only the charm keeps out. All four are bars on the play screen:
// a meter you have to remember is a meter you will not use.

import { emptyPack, take } from './gear.js';

export const START = { hp: 26, stamina: 12, warmth: 100 };

/** A fresh adventurer at the trailhead fire, with nothing but a knife-edge of rations. */
export function newAdventurer(x, y) {
  const player = {
    x, y,
    hp: START.hp,
    maxHp: START.hp,
    stamina: START.stamina,
    maxStamina: START.stamina,
    warmth: START.warmth,
    maxWarmth: START.warmth,
    hex: 0,
    maxHex: 6,
    guarded: 0,
    rested: 0,
    pack: emptyPack(),
    dead: false,
    causeOfDeath: null,
  };
  take(player.pack, 'meat', 2);
  take(player.pack, 'draught', 1);
  return player;
}

/** Take a wound. Returns the amount actually taken, and sets the cause if it is the last one. */
export function wound(player, amount, cause) {
  const taken = Math.max(0, Math.round(amount));
  player.hp -= taken;
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
    player.causeOfDeath = player.causeOfDeath ?? cause;
  }
  return taken;
}

/** Breath comes back slowly, and only when nothing is standing next to you. */
export function breathe(player, calm) {
  if (!calm) return;
  player.rested++;
  if (player.rested >= 2 && player.stamina < player.maxStamina) {
    player.stamina++;
    player.rested = 0;
  }
}

/**
 * The cold, once a turn. `bite` is the region's own cold, 0 at the fire up to 3 on the crown. The
 * furs take two off it, which is the difference between a climb you can take your time over and a
 * clock you cannot beat. With warmth gone the cold takes blood, a point every other turn.
 */
export function chill(player, bite, hasFurs, turn) {
  // With the furs the cold bites only every other turn, which turns the highest ground from a
  // countdown into a long walk. Without them, three regions of this pass are a clock.
  const exposed = hasFurs ? Math.max(0, bite - 2) : bite;
  if (exposed === 0) {
    const before = player.warmth;
    player.warmth = Math.min(player.maxWarmth, player.warmth + (bite === 0 ? 6 : 2));
    return before === 0 && player.warmth > 0 ? 'The shivering stops. You have warmth in you again.' : null;
  }
  if (hasFurs && turn % 2 !== 0) return null;
  player.warmth = Math.max(0, player.warmth - exposed);
  if (player.warmth > 0) return player.warmth <= 20 ? 'Your hands are going. Find the furs, or find the fire.' : null;
  if (turn % 2 !== 0) return null;
  wound(player, 1, hasFurs ? 'the cold of the high pass' : 'the cold, on the high ground, without the furs');
  return 'The cold is through you now, and it is taking blood.';
}

/** The hex in the blood, from walking the mist without the charm. */
export function hexBite(player) {
  if (player.hex < player.maxHex) return null;
  wound(player, 1, 'the hex-mist of the Ossuary Field');
  return 'The hex has hold of you. Something is counting your heartbeats.';
}

/** The four meters, as the vitals panel draws them. */
export function vitals(player) {
  return [
    { label: 'BLOOD', value: player.hp, max: player.maxHp, tone: player.hp <= player.maxHp / 3 ? 'bad' : 'good' },
    { label: 'BREATH', value: player.stamina, max: player.maxStamina, tone: player.stamina <= 3 ? 'warn' : 'good' },
    { label: 'WARMTH', value: player.warmth, max: player.maxWarmth, tone: player.warmth <= 30 ? 'warn' : 'good' },
    { label: 'HEX', value: player.hex, max: player.maxHex, tone: player.hex > 0 ? 'bad' : 'dim', invert: true },
  ];
}

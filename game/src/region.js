// region.js -- building one region of the pass out of the seed.
//
// The build order is a promise to the player: rock first, in masses, so the region has a shape;
// then the ways out, notched into the rim on the side the chart puts that neighbour; then the
// trail between every way out, so no seed can shut you in; then hazards, laid off the trail, so
// gear gates the ground worth having and never the ground home; then gear, the quest's target and
// the beasts. All from rngFor(seed, 'region', id): region 4 of seed 1 is the same in every run.

import { T, TILES, walkable } from './tiles.js';
import { rngFor } from './rng.js';
import { regionById, neighbours } from './pass.js';
import { flood, STEPS } from './path.js';
import { spawn, BEASTS, BEAST_LORD } from './bestiary.js';

export const W = 46;
export const H = 17;

const BASE = { camp: T.SNOW, pine: T.SNOW, scree: T.SCREE, ice: T.SNOW, wind: T.SNOW, spring: T.SCREE, cave: T.SCREE, mist: T.SNOW, crown: T.SNOW };

const FAUNA = {
  camp: [],
  pine: ['wolf', 'wolf', 'lynx', 'raven'],
  scree: ['serpent', 'wolf', 'raven', 'serpent'],
  ice: ['ibex', 'lynx', 'raven', 'wolf'],
  wind: ['wolf', 'ibex', 'bear', 'wolf'],
  spring: ['bear', 'wolf', 'serpent', 'lynx'],
  cave: ['shade', 'lynx', 'raven', 'shade'],
  mist: ['shade', 'raven', 'wolf', 'shade'],
  crown: ['bear', 'wolf', 'ibex', 'lynx'],
};

const index = (x, y) => y * W + x;
const inside = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1;

/**
 * Where every piece of gear lies, for one seed: the five that open ground are spread over regions
 * 2 to 6, one each, so a careful climber is kitted before the high regions and a hasty one is not.
 */
export function gearPlan(seed) {
  const rng = rngFor(seed, 'gear-plan');
  const plan = {};
  const put = (id, key) => {
    plan[id] = plan[id] ?? [];
    plan[id].push(key);
  };
  const homes = rng.shuffle([2, 3, 4, 5, 6]);
  ['pick', 'rope', 'lantern', 'furs', 'charm'].forEach((key, i) => put(homes[i], key));
  put(rng.pick([2, 3, 4]), 'sling');
  for (const id of rng.shuffle([2, 3, 4, 5, 6, 7, 8]).slice(0, 3)) put(id, 'meat');
  for (const id of rng.shuffle([3, 4, 5, 6, 7, 8, 9]).slice(0, 3)) put(id, 'draught');
  return plan;
}

/** A fresh region: tiles, ways out, gear, beasts, and an empty change log. */
export function buildRegion(seed, id, quest) {
  const def = regionById(id);
  const rng = rngFor(seed, 'region', id);
  const region = {
    id, def, w: W, h: H,
    tiles: new Uint8Array(W * H).fill(BASE[def.theme]),
    fresh: new Uint8Array(W * H), // 1 where the pass has changed since you last stood here
    seen: new Uint8Array(W * H),
    trail: new Uint8Array(W * H),
    items: [],
    creatures: [],
    exits: [],
    visits: 0,
    changes: [],
    cursedCairn: null,
    relic: null,
    lord: null,
    dark: def.dark,
  };
  rim(region);
  rockMasses(region, rng);
  notchExits(region, rng);
  region.hub = carveTrail(region, rng);
  themeGround(region, rng);
  tacticalGround(region, rng);
  raiseCairns(region, rng);
  dropGear(region, rng, seed);
  plantQuest(region, rng, quest);
  stockFauna(region, rng, quest);
  clearTrail(region);
  return region;
}

const set = (region, x, y, code) => {
  if (!inside(x, y)) return;
  region.tiles[index(x, y)] = code;
};

/** The rim of cliff rock that makes a region a region. */
function rim(region) {
  for (let x = 0; x < W; x++) {
    region.tiles[index(x, 0)] = T.ROCK;
    region.tiles[index(x, H - 1)] = T.ROCK;
  }
  for (let y = 0; y < H; y++) {
    region.tiles[index(0, y)] = T.ROCK;
    region.tiles[index(W - 1, y)] = T.ROCK;
  }
}

/**
 * Cliff, grown as ridges rather than blobs: each mass picks a direction and mostly keeps to it,
 * thickening as it goes, so a region reads as walls and bays and not as a field of rubble. Fewer
 * and longer beats many and small: a glance has to read the map, and a glance cannot parse speckle.
 */
function rockMasses(region, rng) {
  const theme = region.def.theme;
  const ridges = theme === 'camp' ? 2 : rng.range(4, 6);
  for (let b = 0; b < ridges; b++) {
    let x = rng.range(3, W - 4);
    let y = rng.range(2, H - 3);
    const run = rng.range(16, 34);
    const lean = rng.pick(STEPS);
    const code = theme === 'pine' && rng.chance(0.45) ? T.PINE : T.ROCK;
    for (let s = 0; s < run; s++) {
      set(region, x, y, code);
      // Thicken across the ridge's own direction, so it has a face and not just a line.
      if (rng.chance(0.7)) set(region, x + lean.dy, y + lean.dx, code);
      if (rng.chance(0.3)) set(region, x - lean.dy, y - lean.dx, code);
      const step = rng.chance(0.72) ? lean : rng.pick(STEPS);
      x = Math.max(1, Math.min(W - 2, x + step.dx));
      y = Math.max(1, Math.min(H - 2, y + step.dy));
    }
  }
}

/**
 * One notch in the rim per neighbour, on the side the chart puts it: north for further up, south
 * for the way home, east or west for a cross-link. '>' leads up the pass, '<' leads back down.
 */
function notchExits(region, rng) {
  const [col, row] = region.def.at;
  for (const to of neighbours(region.id)) {
    const [ncol, nrow] = regionById(to).at;
    let x;
    let y;
    if (nrow === row) {
      x = ncol < col ? 0 : W - 1;
      y = rng.range(4, H - 5);
    } else {
      y = nrow < row ? 0 : H - 1;
      const lane = ncol < col ? rng.range(5, 13) : ncol > col ? rng.range(W - 14, W - 6) : rng.range(W / 2 - 5, W / 2 + 5);
      x = Math.round(lane);
    }
    region.tiles[index(x, y)] = T.GATE;
    region.exits.push({ to, x, y, glyph: to > region.id ? '>' : '<' });
  }
  region.exits.sort((a, b) => a.to - b.to);
}

/** The cell just inside a notch: where the adventurer stands after stepping through. */
const inward = (exit) => ({
  x: exit.x === 0 ? 1 : exit.x === W - 1 ? W - 2 : exit.x,
  y: exit.y === 0 ? 1 : exit.y === H - 1 ? H - 2 : exit.y,
});

/** Carve a dog-leg of open ground from a to b, marking it as trail. */
function carve(region, a, b, rng, code) {
  let { x, y } = a;
  // The first cell counts: it is the one just inside a notch, and a hazard landing there would
  // seal the way out.
  if (inside(x, y)) {
    region.tiles[index(x, y)] = code;
    region.trail[index(x, y)] = 1;
  }
  const horizontalFirst = rng.chance(0.5);
  const legs = horizontalFirst ? [['x', b.x], ['y', b.y]] : [['y', b.y], ['x', b.x]];
  for (const [axis, goal] of legs) {
    while (axis === 'x' ? x !== goal : y !== goal) {
      if (axis === 'x') x += x < goal ? 1 : -1;
      else y += y < goal ? 1 : -1;
      if (!inside(x, y)) continue;
      region.tiles[index(x, y)] = code;
      region.trail[index(x, y)] = 1;
      // A trail is two cells wide here and there, so the map does not read as a maze of corridors.
      if (rng.chance(0.4)) {
        const side = rng.pick(STEPS);
        if (inside(x + side.dx, y + side.dy)) {
          region.tiles[index(x + side.dx, y + side.dy)] = code;
          region.trail[index(x + side.dx, y + side.dy)] = 1;
        }
      }
    }
  }
}

/** Every way out joined to a hub in the middle, plus a spur or two worth walking. */
function carveTrail(region, rng) {
  const base = BASE[region.def.theme];
  const hub = { x: Math.round(W / 2) + rng.range(-7, 7), y: Math.round(H / 2) + rng.range(-3, 3) };
  for (const exit of region.exits) carve(region, inward(exit), hub, rng, base);
  for (let s = 0; s < 2; s++) {
    const spur = { x: rng.range(3, W - 4), y: rng.range(2, H - 3) };
    carve(region, hub, spur, rng, base);
  }
  return hub;
}

/** A clump of one tile code, grown off the trail: hazards never sit on the road home. */
function clump(region, rng, code, cells, { offTrail = true, near = null } = {}) {
  let x = near === null ? rng.range(2, W - 3) : Math.max(2, Math.min(W - 3, near.x + rng.range(-4, 4)));
  let y = near === null ? rng.range(2, H - 3) : Math.max(2, Math.min(H - 3, near.y + rng.range(-3, 3)));
  let placed = 0;
  for (let s = 0; s < cells * 5 && placed < cells; s++) {
    const at = index(x, y);
    const free = inside(x, y) && region.tiles[at] !== T.GATE && (!offTrail || region.trail[at] === 0);
    if (free) {
      region.tiles[at] = code;
      placed++;
    }
    const step = rng.pick(STEPS);
    x = Math.max(1, Math.min(W - 2, x + step.dx));
    y = Math.max(1, Math.min(H - 2, y + step.dy));
  }
}

/**
 * What makes the Glass Chimney not the Pine Shelf: each theme's ground, as [tile, clumps, size].
 * Pine and drift low down, ice and chasm high up: a region's character is one row of this table.
 */
const THEME_GROUND = {
  camp: [[T.PINE, 4, 6], [T.DRIFT, 2, 5]],
  pine: [[T.PINE, 5, 8], [T.DRIFT, 3, 5], [T.ICE, 1, 4]],
  scree: [[T.DRIFT, 2, 4], [T.CHASM, 2, 6], [T.ICE, 1, 5]],
  ice: [[T.ICE, 4, 7], [T.CHASM, 2, 7], [T.DRIFT, 2, 5]],
  wind: [[T.DRIFT, 4, 7], [T.CHASM, 2, 6], [T.ICE, 2, 4]],
  spring: [[T.SPRING, 2, 7], [T.CHASM, 2, 6], [T.ICE, 1, 4]],
  cave: [[T.ICE, 5, 8], [T.CHASM, 1, 5], [T.ROCK, 3, 10]],
  mist: [[T.MIST, 3, 12], [T.ICE, 1, 5], [T.CHASM, 1, 5]],
  crown: [[T.ICE, 3, 6], [T.CHASM, 3, 7], [T.DRIFT, 3, 6]],
};

function themeGround(region, rng) {
  const theme = region.def.theme;
  if (theme === 'camp') set(region, region.hub?.x ?? Math.round(W / 2), region.hub?.y ?? Math.round(H / 2), T.SNOW);
  for (const [code, clumps, size] of THEME_GROUND[theme] ?? []) {
    for (let i = 0; i < clumps; i++) clump(region, rng, code, size);
  }
  // The one themed detail that is not a clump: the spring's chasms freeze over, for now.
  if (theme === 'spring') bridgeTheChasms(region, rng);
}

/** Where a chasm crosses the trail in the Bitter Spring, an ice bridge spans it -- for now. */
function bridgeTheChasms(region, rng) {
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (region.tiles[index(x, y)] === T.CHASM && rng.chance(0.08)) region.tiles[index(x, y)] = T.BRIDGE;
    }
  }
}

/** Ledges to fight from, and drift to be slowed by, laid next to the trail where they will be used. */
function tacticalGround(region, rng) {
  const trailCells = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) if (region.trail[index(x, y)] === 1) trailCells.push({ x, y });
  }
  if (trailCells.length === 0) return;
  for (let i = 0; i < 4; i++) {
    const near = rng.pick(trailCells);
    clump(region, rng, T.LEDGE, rng.range(2, 4), { near, offTrail: true });
  }
  for (let i = 0; i < 2; i++) {
    const near = rng.pick(trailCells);
    clump(region, rng, T.DRIFT, rng.range(3, 6), { near, offTrail: true });
  }
}

/** Cairns: the stones a traveller reads. Each one is worth a true line about this pass. */
function raiseCairns(region, rng) {
  const count = region.def.theme === 'camp' ? 1 : rng.range(1, 2);
  for (let i = 0; i < count; i++) {
    const spot = openSpot(region, rng, { nearTrail: true });
    if (spot !== null) region.tiles[index(spot.x, spot.y)] = T.CAIRN;
  }
}

/** An open cell, by seeded search: `nearTrail` for things meant to be found, else anywhere. */
function openSpot(region, rng, { nearTrail = false, awayFrom = null, minAway = 0 } = {}) {
  for (let tries = 0; tries < 400; tries++) {
    const x = rng.range(2, W - 3);
    const y = rng.range(2, H - 3);
    const at = index(x, y);
    const code = region.tiles[at];
    if (!walkable(code) || code === T.GATE || code === T.CAIRN || code === T.DEN) continue;
    if (nearTrail && region.trail[at] === 0 && !touchesTrail(region, x, y)) continue;
    if (awayFrom !== null && Math.abs(x - awayFrom.x) + Math.abs(y - awayFrom.y) < minAway) continue;
    if (region.items.some((item) => item.x === x && item.y === y)) continue;
    return { x, y };
  }
  return null;
}

const touchesTrail = (region, x, y) => STEPS.some((s) => inside(x + s.dx, y + s.dy) && region.trail[index(x + s.dx, y + s.dy)] === 1);

/**
 * Gear on the ground: the five that open ground lie in the open; the extras are tucked behind ice
 * or a chasm, so a pick or a rope pays for itself twice over.
 */
function dropGear(region, rng, seed) {
  const plan = gearPlan(seed)[region.id] ?? [];
  for (const key of plan) {
    const opener = ['pick', 'rope', 'lantern', 'furs', 'charm'].includes(key);
    const spot = openSpot(region, rng, { nearTrail: opener });
    if (spot === null) continue;
    region.items.push({ x: spot.x, y: spot.y, key, count: 1 });
    if (!opener) wallOff(region, rng, spot);
  }
}

/** Put a hazard between a prize and the trail, so reaching it asks for the right gear. */
function wallOff(region, rng, spot) {
  const gate = rng.chance(0.5) ? T.ICE : T.CHASM;
  for (const step of rng.shuffle(STEPS)) {
    const x = spot.x + step.dx;
    const y = spot.y + step.dy;
    if (!inside(x, y)) continue;
    const at = index(x, y);
    if (region.trail[at] === 1 || !walkable(region.tiles[at])) continue;
    region.tiles[at] = gate;
    return;
  }
}

/** The seed's one quest, planted in its one region: the relic, the cursed cairn or the beast's den. */
function plantQuest(region, rng, quest) {
  if (quest.target !== region.id) return;
  const spot = openSpot(region, rng, { awayFrom: region.exits[0] ?? null, minAway: 8 }) ?? openSpot(region, rng, {});
  if (spot === null) return;
  if (quest.kind === 'relic') {
    region.tiles[index(spot.x, spot.y)] = T.DEN;
    region.items.push({ x: spot.x, y: spot.y, key: 'relic', count: 1, name: quest.name });
    region.relic = spot;
    wallOff(region, rng, spot);
  } else if (quest.kind === 'curse') {
    region.tiles[index(spot.x, spot.y)] = T.CAIRN;
    region.cursedCairn = spot;
    for (const step of STEPS) clump(region, rng, T.MIST, 4, { near: { x: spot.x + step.dx * 2, y: spot.y + step.dy * 2 } });
    region.tiles[index(spot.x, spot.y)] = T.CAIRN;
  } else {
    region.tiles[index(spot.x, spot.y)] = T.DEN;
    const lord = spawn('lord', spot.x, spot.y, { ...BEAST_LORD, name: quest.name });
    lord.lord = true;
    region.creatures.push(lord);
    region.lord = lord;
  }
}

/** What lives here: more of it the colder and the higher the region, none of it at the fire. */
function stockFauna(region, rng, quest) {
  const table = FAUNA[region.def.theme];
  if (table.length === 0) return;
  // Two or three to a region, four high up: enough that a crossing is a series of decisions, few
  // enough that one careless step is not a death three regions from the fire.
  const count = 2 + Math.floor(region.def.cold / 2) + (region.id >= 7 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const spot = openSpot(region, rng, { awayFrom: inward(region.exits[0] ?? { x: 2, y: 2 }), minAway: 5 });
    if (spot === null) continue;
    const key = rng.pick(table);
    const creature = spawn(key, spot.x, spot.y);
    // A pack animal brings company; a lone hunter does not.
    if (creature.def.tags.includes('pack') && rng.chance(0.35)) {
      const mate = openSpot(region, rng, { awayFrom: spot, minAway: 2 });
      if (mate !== null) region.creatures.push(spawn(key, mate.x, mate.y));
    }
    region.creatures.push(creature);
  }
  if (quest.kind === 'beast' && region.id === quest.target) {
    // The lord does not den alone.
    for (let i = 0; i < 1; i++) {
      const spot = openSpot(region, rng, { awayFrom: region.lord ?? null, minAway: 3 });
      if (spot !== null) region.creatures.push(spawn('wolf', spot.x, spot.y));
    }
  }
}

/** Last pass: anything that landed on the trail and blocks it is cleared back to open ground. */
function clearTrail(region) {
  const base = BASE[region.def.theme];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const at = index(x, y);
      if (region.trail[at] === 1 && !walkable(region.tiles[at])) region.tiles[at] = base;
    }
  }
}

/** Where you arrive in this region when you come from `fromId` (or the hub, starting out). */
export function arrivalSpot(region, fromId) {
  const exit = region.exits.find((e) => e.to === fromId);
  if (exit !== undefined) {
    const spot = inward(exit);
    if (walkable(region.tiles[index(spot.x, spot.y)])) return spot;
  }
  const hub = region.hub ?? { x: Math.round(W / 2), y: Math.round(H / 2) };
  if (walkable(region.tiles[index(hub.x, hub.y)])) return hub;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) if (walkable(region.tiles[index(x, y)])) return { x, y };
  }
  return { x: 1, y: 1 };
}

/** Can every way out be reached, given all the gear in the world? The guard tools/smoke.mjs uses. */
export function allExitsReachable(region) {
  const start = arrivalSpot(region, region.exits[0]?.to ?? 0);
  const { dist } = flood(W, H, start, (x, y, at) => {
    const code = region.tiles[at];
    return walkable(code) || TILES[code].gate !== undefined;
  });
  return region.exits.every((exit) => dist[index(exit.x, exit.y)] !== -1);
}

// What is standing on a cell, and what is lying on it.
export const creatureAt = (region, x, y) => region.creatures.find((c) => c.hp > 0 && c.mood !== 'fled' && c.x === x && c.y === y) ?? null;
export const itemAt = (region, x, y) => region.items.find((item) => item.x === x && item.y === y) ?? null;

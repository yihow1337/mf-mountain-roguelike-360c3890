// change.js -- the pass does not wait for you.
//
// Walk back into a region already crossed and this file rewrites some of it: a rockfall on the
// trail, a chasm across the shelf, the bridge gone, the cairn buried, wolves denned in the pines.
// Two rules hold it honest:
//   * seeded on (seed, region, visit), so the second crossing of region 4 of seed 1 is always the
//     same second crossing: backtracking is a different place, not a random one;
//   * nothing that shuts the way is kept unless every way out can still be walked with no gear at
//     all (`stillOpen`), so the pass can maul your route but never strand you.
// What changed is washed ember on the map (region.fresh) and listed in words on the play screen.

import { T, walkable } from './tiles.js';
import { rngFor } from './rng.js';
import { flood } from './path.js';
import { spawn, BEASTS } from './bestiary.js';
import { arrivalSpot } from './region.js';

const at = (region, x, y) => y * region.w + x;

/** Could every way out still be walked, with no gear at all? The guard on every sealing change. */
function stillOpen(region) {
  const start = arrivalSpot(region, region.exits[0]?.to ?? 0);
  const { dist } = flood(region.w, region.h, start, (x, y, i) => walkable(region.tiles[i]));
  return region.exits.every((exit) => dist[at(region, exit.x, exit.y)] !== -1);
}

/** Write cells, keep them only if the region stays walkable, and mark what took. */
function reshape(region, cells, code) {
  const before = cells.map((c) => region.tiles[at(region, c.x, c.y)]);
  for (const c of cells) region.tiles[at(region, c.x, c.y)] = code;
  if (!stillOpen(region)) {
    cells.forEach((c, i) => {
      region.tiles[at(region, c.x, c.y)] = before[i];
    });
    return false;
  }
  for (const c of cells) region.fresh[at(region, c.x, c.y)] = 1;
  return true;
}

// The trail cells, in map order -- where a rockfall actually hurts -- and the cells of one code.
function trailCells(region) {
  const out = [];
  for (let y = 1; y < region.h - 1; y++) {
    for (let x = 1; x < region.w - 1; x++) {
      const i = at(region, x, y);
      if (region.trail[i] === 1 && walkable(region.tiles[i]) && region.tiles[i] !== T.GATE) out.push({ x, y });
    }
  }
  return out;
}

function cellsOf(region, code) {
  const out = [];
  for (let y = 1; y < region.h - 1; y++) {
    for (let x = 1; x < region.w - 1; x++) if (region.tiles[at(region, x, y)] === code) out.push({ x, y });
  }
  return out;
}

/** A short run of cells along the trail, starting at one of them. */
function runAlong(region, rng, length) {
  const trail = trailCells(region);
  if (trail.length === 0) return [];
  const head = rng.pick(trail);
  const horizontal = rng.chance(0.5);
  const out = [];
  for (let i = 0; i < length; i++) {
    const c = horizontal ? { x: head.x + i, y: head.y } : { x: head.x, y: head.y + i };
    if (c.x < 1 || c.y < 1 || c.x >= region.w - 1 || c.y >= region.h - 1) break;
    out.push(c);
  }
  return out;
}

/**
 * The things the mountain does between visits. `can` keeps a change from being offered where it
 * makes no sense (no bridge to melt, no cairn to bury); `apply` returns the line the play screen
 * prints, or null when the change could not be made this time.
 */
const CHANGES = [
  {
    key: 'rockfall',
    can: (region) => trailCells(region).length > 6,
    apply: (region, rng) => {
      const cells = runAlong(region, rng, rng.range(3, 5));
      if (cells.length === 0 || !reshape(region, cells, T.RUBBLE)) return null;
      return 'A rockfall has come down across the trail you walked up — the stone is still warm.';
    },
  },
  {
    key: 'chasm',
    can: (region) => trailCells(region).length > 8,
    apply: (region, rng) => {
      const cells = runAlong(region, rng, rng.range(3, 6));
      if (cells.length === 0 || !reshape(region, cells, T.CHASM)) return null;
      return 'A crack has opened where the shelf was whole. The rope, or the long way round.';
    },
  },
  {
    key: 'ice',
    can: (region) => trailCells(region).length > 6,
    apply: (region, rng) => {
      const cells = runAlong(region, rng, rng.range(2, 4));
      if (cells.length === 0 || !reshape(region, cells, T.ICE)) return null;
      return 'Hoarfrost has sealed the gully with new ice since you came through.';
    },
  },
  {
    key: 'bridge',
    can: (region) => cellsOf(region, T.BRIDGE).length > 0,
    apply: (region, rng) => {
      const bridges = cellsOf(region, T.BRIDGE);
      if (!reshape(region, bridges, T.CHASM)) return null;
      return 'The bridge of ice has gone out. Only the gap is left where you crossed.';
    },
  },
  {
    key: 'buried',
    can: (region) => cellsOf(region, T.CAIRN).length > 0,
    apply: (region, rng) => {
      const cairn = rng.pick(cellsOf(region, T.CAIRN));
      if (region.cursedCairn !== null && cairn.x === region.cursedCairn.x && cairn.y === region.cursedCairn.y) return null;
      reshape(region, [cairn], T.DRIFT);
      return 'Drift has buried the cairn you read. Whatever else it said is under the snow.';
    },
  },
  {
    key: 'newcairn',
    can: () => true,
    apply: (region, rng) => {
      const trail = trailCells(region);
      if (trail.length === 0) return null;
      const spot = rng.pick(trail);
      reshape(region, [spot], T.CAIRN);
      return 'Someone has raised a new cairn on the trail, and it was not there this morning.';
    },
  },
  {
    key: 'denned',
    can: (region) => region.def.theme !== 'camp',
    apply: (region, rng) => {
      const trail = trailCells(region);
      if (trail.length === 0) return null;
      const key = rng.pick(['wolf', 'wolf', 'lynx', 'bear']);
      const made = [];
      for (let i = 0; i < 2; i++) {
        const spot = rng.pick(trail);
        const creature = spawn(key, spot.x, spot.y);
        creature.mood = 'watching';
        region.creatures.push(creature);
        region.fresh[at(region, spot.x, spot.y)] = 1;
        made.push(creature);
      }
      return `${BEASTS[key].name}s have moved onto the trail while you were above.`;
    },
  },
  {
    key: 'mist',
    can: (region) => region.def.cold >= 1,
    apply: (region, rng) => {
      const trail = trailCells(region);
      if (trail.length === 0) return null;
      const head = rng.pick(trail);
      const cells = [];
      for (let i = 0; i < 8; i++) {
        const c = { x: head.x + rng.range(-2, 2), y: head.y + rng.range(-1, 1) };
        if (c.x > 0 && c.y > 0 && c.x < region.w - 1 && c.y < region.h - 1 && walkable(region.tiles[at(region, c.x, c.y)])) cells.push(c);
      }
      if (cells.length === 0) return null;
      reshape(region, cells, T.MIST);
      return 'Hex-mist has crept down off the field and taken the low ground.';
    },
  },
  {
    key: 'frozen',
    can: (region) => cellsOf(region, T.SPRING).length > 0,
    apply: (region, rng) => {
      const spring = cellsOf(region, T.SPRING);
      if (!reshape(region, spring.slice(0, Math.max(1, spring.length - 1)), T.ICE)) return null;
      return 'The bitter spring has frozen over. There is no water here to douse anything in.';
    },
  },
  {
    key: 'robbed',
    can: (region) => region.items.some((item) => item.key !== 'relic'),
    apply: (region, rng) => {
      const loose = region.items.filter((item) => item.key !== 'relic');
      const taken = rng.pick(loose);
      region.items = region.items.filter((item) => item !== taken);
      region.fresh[at(region, taken.x, taken.y)] = 1;
      return 'Something has been at the gear you left lying. Only the marks in the snow are left.';
    },
  },
];

/**
 * Change one region for a return visit. Returns the lines to show; `region.changes` keeps them so
 * the play screen can go on showing them while the adventurer is still in the region.
 */
export function changePass(seed, region) {
  region.fresh.fill(0);
  const rng = rngFor(seed, 'change', region.id, region.visits);
  const wanted = region.visits >= 3 ? 3 : 2;
  const made = [];
  for (const change of rng.shuffle(CHANGES)) {
    if (made.length >= wanted) break;
    if (!change.can(region)) continue;
    const line = change.apply(region, rng);
    if (line !== null) made.push(line);
  }
  region.changes = made;
  region.changedOnVisit = region.visits;
  return made;
}

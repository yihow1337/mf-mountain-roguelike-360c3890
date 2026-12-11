// pass.js -- the nine regions of the pass and how they join.
//
// The pass is a graph, not a corridor: nine regions, ten ways between them, a fork at the Pine
// Shelf and a cross-link high up, so there is more than one road to the crown and more than one
// road home. Each region keeps its character (theme, cold, whether it is roofed over and dark)
// while everything inside it is built from the seed by src/region.js. `at` is the region's slot on
// the chart the play screen draws, so the chart and the graph can never disagree.

export const REGIONS = [
  { id: 1, name: 'Trailhead Fire', theme: 'camp', cold: 0, dark: false, at: [1, 5], blurb: 'the last fire, and the only way home' },
  { id: 2, name: 'Pine Shelf', theme: 'pine', cold: 1, dark: false, at: [1, 4], blurb: 'black pine, and a fork in the trail' },
  { id: 3, name: 'Scree Gullet', theme: 'scree', cold: 1, dark: false, at: [0, 3], blurb: 'loose stone that slides and hides' },
  { id: 4, name: 'Hoarfrost Ledge', theme: 'ice', cold: 2, dark: false, at: [2, 3], blurb: 'a shelf of ice over a long drop' },
  { id: 5, name: 'Whistling Steps', theme: 'wind', cold: 3, dark: false, at: [0, 2], blurb: 'wind-cut stairs; the cold has teeth' },
  { id: 6, name: 'Bitter Spring', theme: 'spring', cold: 2, dark: false, at: [2, 2], blurb: 'water that will not freeze' },
  { id: 7, name: 'Glass Chimney', theme: 'cave', cold: 2, dark: true, at: [0, 1], blurb: 'a roofed flue of ice — bring a light' },
  { id: 8, name: 'Ossuary Field', theme: 'mist', cold: 2, dark: false, at: [2, 1], blurb: 'bones under hex-mist, standing upright' },
  { id: 9, name: 'Crown of the Pass', theme: 'crown', cold: 3, dark: false, at: [1, 0], blurb: 'the top, the wind, and whatever waits' },
];

/** The ten ways between regions. A way is walked in either direction. */
export const EDGES = [
  [1, 2], [2, 3], [2, 4], [3, 5], [4, 6],
  [5, 6], [5, 7], [6, 8], [7, 9], [8, 9],
];

export const regionById = (id) => REGIONS[id - 1];

/** The regions one step from `id`, in ascending order, so a region's ways never shuffle. */
export function neighbours(id) {
  const out = [];
  for (const [a, b] of EDGES) {
    if (a === id) out.push(b);
    else if (b === id) out.push(a);
  }
  return out.sort((x, y) => x - y);
}

/** Steps between two regions, by breadth-first search: the clue uses it to say how far is left. */
export function distance(from, to) {
  if (from === to) return 0;
  const seen = new Set([from]);
  let edge = [from];
  let steps = 0;
  while (edge.length > 0) {
    steps++;
    const next = [];
    for (const id of edge) {
      for (const n of neighbours(id)) {
        if (n === to) return steps;
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    edge = next;
  }
  return -1;
}

/** The shortest way home, region by region: the end-of-run report names it. */
export function routeTo(from, to) {
  const back = new Map([[from, null]]);
  let edge = [from];
  while (edge.length > 0) {
    const next = [];
    for (const id of edge) {
      for (const n of neighbours(id)) {
        if (back.has(n)) continue;
        back.set(n, id);
        if (n === to) {
          const route = [to];
          let at = id;
          while (at !== null) {
            route.unshift(at);
            at = back.get(at);
          }
          return route;
        }
        next.push(n);
      }
    }
    edge = next;
  }
  return [from];
}

/**
 * The connector between two regions on the chart -- a bar, a stroke or a run of double rule --
 * worked out from their two `at` slots, so the chart cannot drift out of step with EDGES: change
 * a way between regions and the chart redraws itself.
 */
function chartLink(a, b) {
  const [ax, ay] = regionById(a).at;
  const [bx, by] = regionById(b).at;
  const low = ay > by ? [ax, ay] : [bx, by];
  const high = ay > by ? [bx, by] : [ax, ay];
  if (ay === by) return { glyph: '═', from: [ax, ay], to: [bx, by], run: true };
  const glyph = low[0] === high[0] ? '│' : low[0] < high[0] ? '╱' : '╲';
  return { glyph, from: low, to: high, run: false };
}

/** Every way, with the connector that draws it: what the pass chart iterates over. */
export const chartLinks = () => EDGES.map(([a, b]) => ({ a, b, ...chartLink(a, b) }));

// path.js -- breadth-first routes across one region's grid.
//
// Three callers share it: the beasts, deciding how to close on you; the region builder, checking
// every way out can be reached; and the screenshot director, which walks with real turns. The
// `passable` test is handed in, so one search answers both "where can I walk now" and "where
// could I walk fully kitted".

/** The four ways a turn can be spent moving. Diagonals are not walked in this pass. */
export const STEPS = [
  { dx: 0, dy: -1, name: 'north' },
  { dx: 1, dy: 0, name: 'east' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: -1, dy: 0, name: 'west' },
];

/**
 * Flood from `start`: { dist, from } is step counts by cell index and the cell each was reached
 * from. `passable(x, y, index)` says whether a cell may be entered.
 */
export function flood(w, h, start, passable) {
  const dist = new Int32Array(w * h).fill(-1);
  const from = new Int32Array(w * h).fill(-1);
  const startIndex = start.y * w + start.x;
  dist[startIndex] = 0;
  const queue = [startIndex];
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const x = index % w;
    const y = (index - x) / w;
    for (const step of STEPS) {
      const nx = x + step.dx;
      const ny = y + step.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (dist[next] !== -1) continue;
      if (!passable(nx, ny, next)) continue;
      dist[next] = dist[index] + 1;
      from[next] = index;
      queue.push(next);
    }
  }
  return { dist, from };
}

/** The cells from `start` to `goal`, start excluded, or [] when there is no way through. */
export function route(w, h, start, goal, passable) {
  const goalIndex = goal.y * w + goal.x;
  const { dist, from } = flood(w, h, start, (x, y, i) => i === goalIndex || passable(x, y, i));
  if (dist[goalIndex] === -1) return [];
  const out = [];
  let at = goalIndex;
  while (at !== -1 && at !== start.y * w + start.x) {
    out.unshift({ x: at % w, y: (at - (at % w)) / w });
    at = from[at];
  }
  return out;
}

/** The first step of the route to `goal`, or null: what a wolf asks before it moves. */
export function stepToward(w, h, start, goal, passable) {
  const first = route(w, h, start, goal, passable)[0];
  if (first === undefined) return null;
  return { dx: first.x - start.x, dy: first.y - start.y };
}

/** Straight-line-ish reach on a grid: the number of turns a walk would take at best. */
export const stride = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Are these two cells next to each other, the four ways? */
export const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

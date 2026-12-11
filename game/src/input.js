// input.js -- keys in, commands out. Nothing else in the game reads the keyboard.
//
// Three idioms at once, because roguelike players arrive with trained fingers: arrows, WASD and
// vi's HJKL. The number keys answer a card; the rest is one letter per verb. A command is a plain
// object -- what src/turn.js takes, and what src/shots.js hands in without a keyboard.

/** A step for each movement key. */
const MOVES = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
  h: [-1, 0], l: [1, 0], k: [0, -1], j: [0, 1],
  4: null, 6: null, 8: null, 2: null, // the number row answers cards, never moves
};

/** What a key means on the play screen. Returns null for a key the game does not use. */
export function playCommand(event) {
  const key = event.key;
  if (/^[1-6]$/.test(key)) return { kind: 'choose', key };
  const move = MOVES[key] ?? MOVES[key?.toLowerCase?.()];
  if (move !== undefined && move !== null) return { kind: 'move', dx: move[0], dy: move[1] };
  if (key === '.' || key === ' ' || key === '5') return { kind: 'wait' };
  if (key === 'e' || key === 'E') return { kind: 'act' };
  if (key === 'q' || key === 'Q') return { kind: 'drink' };
  if (key === 'Escape') return { kind: 'dismiss' };
  return null;
}

/** Keys that are about the program rather than the pass: restart, title, help. */
export function metaCommand(event) {
  const key = event.key;
  if (key === 'r' || key === 'R') return { kind: 'restart' };
  if (key === 'Enter') return { kind: 'enter' };
  if (key === '?' || key === '/') return { kind: 'help' };
  if (/^[0-9]$/.test(key)) return { kind: 'digit', digit: key };
  if (key === 'Backspace') return { kind: 'rub' };
  return null;
}

/** The keys, as the ? key prints them into the journal. */
export const KEY_HELP = [
  'Keys: ← ↑ ↓ → or WASD or HJKL step one tile and take one turn.',
  '1-6 answer the encounter card in front of you — each line shows its cost and what it does.',
  '. or SPACE waits a turn. E reads a cairn, breaks a curse with the charm, or rests at the fire.',
  'Q drinks a bitter draught. R starts another run. ENTER goes back to the title for another seed.',
];

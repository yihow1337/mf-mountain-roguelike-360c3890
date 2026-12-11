// main.js -- the boot: a canvas, a run, a keyboard, and one frame per turn.
//
// Turn-driven, not frame-driven: no animation loop, nothing moves between keypresses, so a turn
// costs one redraw. This file is deliberately thin -- the canvas, the three screens, the key
// routing. The rules are src/turn.js; the look is src/screen_*.js and src/draw.js.

import { painter } from './draw.js';
import { newRun, act } from './turn.js';
import { drawPlay } from './screen_play.js';
import { drawTitle } from './screen_title.js';
import { drawEnd } from './screen_end.js';
import { playCommand, metaCommand, KEY_HELP } from './input.js';
import { shotFromQuery, runShot } from './shots.js';
import { parseSeed } from './rng.js';
import { sayAll } from './journal.js';
import { wakeAudio, muteAudio, blip } from './audio.js';

const canvas = document.getElementById('pass');
const d = painter(canvas);
let state = null;

/** A run sitting on its title screen, for a seed. */
function titleFor(seed, typed = '') {
  const fresh = newRun(seed);
  fresh.screen = 'title';
  fresh.seedInput = typed;
  return fresh;
}

/** One frame of whichever screen the run is on. */
function render() {
  if (state === null) return;
  if (state.screen === 'title') drawTitle(d, state);
  else if (state.screen === 'play') drawPlay(d, state);
  else drawEnd(d, state);
}

/** The keys, routed by screen. */
function onKey(event) {
  if (state === null) return;
  const meta = metaCommand(event);
  wakeAudio();

  if (state.screen === 'title') {
    if (meta === null) return;
    event.preventDefault();
    if (meta.kind === 'digit') {
      state.seedInput = `${state.seedInput}${meta.digit}`.slice(0, 6);
    } else if (meta.kind === 'rub') {
      state.seedInput = state.seedInput.slice(0, -1);
    } else if (meta.kind === 'enter' || meta.kind === 'restart') {
      state = newRun(parseSeed(state.seedInput === '' ? String(state.seed) : state.seedInput));
      blip('quest');
    }
    render();
    return;
  }

  if (state.screen !== 'play') {
    if (meta === null) return;
    event.preventDefault();
    if (meta.kind === 'restart') state = newRun(state.seed);
    else if (meta.kind === 'enter') state = titleFor(state.seed);
    render();
    return;
  }

  // Playing.
  if (meta !== null && meta.kind === 'restart') {
    event.preventDefault();
    state = newRun(state.seed);
    render();
    return;
  }
  if (meta !== null && meta.kind === 'help') {
    event.preventDefault();
    sayAll(state.journal, KEY_HELP, 'quest');
    render();
    return;
  }
  if (meta !== null && meta.kind === 'enter') {
    event.preventDefault();
    state = titleFor(state.seed);
    render();
    return;
  }
  const command = playCommand(event);
  if (command === null) return;
  event.preventDefault();
  const before = { hp: state.player.hp, gear: Object.keys(state.player.pack).length, phase: state.quest.phase };
  if (!act(state, command)) {
    render();
    return;
  }
  if (state.screen === 'dead') blip('dead');
  else if (state.quest.phase !== before.phase) blip('quest');
  else if (state.player.hp < before.hp) blip('wound');
  else if (Object.keys(state.player.pack).length !== before.gear) blip('gear');
  else if (command.kind === 'choose') blip('hit');
  else blip('step');
  render();
}

/**
 * A frame that says what went wrong, rather than a black canvas: a game that fails silently is a
 * game nobody can fix.
 */
function drawCrash(error) {
  d.clear('#200e14');
  d.text(24, 60, 'WHEN THE MOUNTAIN CALLS — this frame did not draw', { size: 24, colour: '#d04648', bold: true });
  d.text(24, 92, String(error && error.message ? error.message : error), { size: 15, colour: '#deeed6' });
  String(error && error.stack ? error.stack : '').split('\n').slice(0, 14).forEach((line, i) => {
    d.text(24, 124 + i * 18, line.trim().slice(0, 150), { size: 12, colour: '#8595a1' });
  });
}

/** Boot: a screenshot mode if the query asks for one, otherwise the title screen. */
function boot() {
  const { shot, seed } = shotFromQuery(globalThis.location?.search ?? '');
  if (shot !== null && shot !== undefined && shot !== '') {
    muteAudio();
    state = runShot(shot, seed);
    render();
    document.body.setAttribute('data-shot', shot);
    document.body.setAttribute('data-ready', '1');
    return;
  }
  state = titleFor(1);
  render();
  globalThis.addEventListener('keydown', onKey, { passive: false });
}

try {
  boot();
} catch (error) {
  drawCrash(error);
  throw error;
}

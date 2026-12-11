// main.ts -- the hand-in program for "When the Mountain Calls" (Node 22, standard library only).
//
// It does three things, in order, and nothing else:
//   1. copies game/ to /output/game -- the whole game as static files, no build step, no network:
//      game/index.html and the ES modules under game/src that it imports;
//   2. copies screenshots/ to /output/screenshots -- four real renders of that same code, taken by
//      headless Chrome over the deterministic shot URLs in shots.json (see tools/capture.sh);
//   3. writes /output/dossier.json with buildDossier from the kit's vendored make.fun library,
//      unchanged, which is what the grader rebuilds and compares byte for byte.
//
// Nothing here reads the clock, the network or the environment beyond MAKEFUN_OUTPUT_DIR, and the
// copy is driven by a sorted walk, so two runs write identical bytes.
//
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   then open http://localhost:8080

import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's own caps. text_max_bytes is the only one that shapes the dossier's bytes. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/**
 * Copy a directory of plain files, deepest path last and every directory listed in name order, so
 * the output is a function of the input and nothing else. Anything that is not a regular file or a
 * directory (a symlink, a socket) is left behind: game/ is plain files only.
 */
function copyTree(from: string, to: string): { files: number; bytes: number } {
  mkdirSync(to, { recursive: true });
  let files = 0;
  let bytes = 0;
  for (const name of readdirSync(from).sort()) {
    const source = join(from, name);
    const target = join(to, name);
    const stats = statSync(source, { throwIfNoEntry: false });
    if (stats === undefined) continue;
    if (stats.isDirectory()) {
      const inner = copyTree(source, target);
      files += inner.files;
      bytes += inner.bytes;
    } else if (stats.isFile()) {
      copyFileSync(source, target);
      files++;
      bytes += stats.size;
    }
  }
  return { files, bytes };
}

/** Everything the dossier would refuse, said plainly, since the grader keeps its own run quiet. */
function explain(error: Error): string {
  const lines = [`main.ts: no dossier.json written — ${error.message}`];
  const shots = join(out, 'screenshots');
  const names = readdirSync(shots, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  lines.push(`  screenshots/: ${names.length} file(s) — ${names.join(', ')}`);
  for (const name of names) {
    const size = statSync(join(shots, name)).size;
    if (size > 262144) lines.push(`  screenshots/${name} is ${size} bytes, over the 262144 a dossier holds`);
  }
  const index = statSync(join(out, 'game', 'index.html'), { throwIfNoEntry: false });
  if (index === undefined) lines.push('  game/index.html is missing: it is the page a browser opens');
  else if (index.size > 1048576) lines.push(`  game/index.html is ${index.size} bytes, over the 1 MiB cap`);
  return lines.join('\n');
}

mkdirSync(out, { recursive: true });
const game = copyTree(join(here, 'game'), join(out, 'game'));
const shots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`game/: ${game.files} files, ${game.bytes} bytes`);
  console.log(`screenshots/: ${shots.files} files, ${shots.bytes} bytes`);
  console.log(`dossier.json: ${dossier.length} bytes`);
  console.log(`handed in to ${relative(here, out) === '' ? out : out}`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(explain(error));
  process.exitCode = 1;
}

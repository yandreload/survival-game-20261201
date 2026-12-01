// Emberwild: the hand-in program (Node 22, standard library only). The game is
// plain static files in game/ beside this file, and the screenshots are in
// screenshots/. This program copies both into the output directory and writes
// /output/dossier.json with the vendored make.fun library, so the gate can check
// the entry and the judge can read it.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES,
  GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: text_max_bytes shapes the dossier's bytes; the others
// refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; game/ over 993 entries or 48 MiB, or a path over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = findProblems(out, caps);
  if (problems.length === 0) {
    console.error('main.ts: no dossier.json written: ' + err.message);
  } else {
    console.error(
      'main.ts: no dossier.json written: buildDossier refuses this entry (' +
        problems.length + (problems.length === 1 ? ' reason' : ' reasons') + '):\n' +
        problems.map((line) => '  ' + line).join('\n') +
        '\n(buildDossier stopped at the first it met: ' + err.message + ')',
    );
  }
  process.exitCode = 1;
}

// Every problem buildDossier could find in `dir`, one line each: a cap with the
// path over it, or another rule a file breaks. Reads only directory listings,
// file sizes and each screenshot's first 8 bytes.
function findProblems(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  let gameEntries = 0;
  let gameBytes = 0;
  let indexBytes = -1;
  const walk = (path: string, rel: string): void => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push('dossier: game/' + (rel === '' ? '' : rel + '/') + ' cannot be read');
      return;
    }
    for (const e of entries) {
      const childRel = rel === '' ? e.name : rel + '/' + e.name;
      if (Buffer.byteLength(childRel) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        found.push('dossier cap: game/' + childRel + ' is a path of ' + n(Buffer.byteLength(childRel)) + ' bytes (max ' + n(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES) + ')');
      }
      gameEntries += 1;
      const child = join(path, e.name);
      const st = lstatSync(child);
      if (st.isDirectory()) {
        walk(child, childRel);
      } else if (st.isFile()) {
        gameBytes += st.size;
        if (childRel === 'index.html') indexBytes = st.size;
      } else {
        found.push('dossier: game/' + childRel + ' is a symbolic link or special file (game/ holds plain files and directories only)');
      }
    }
  };
  try {
    if (!lstatSync(gameDir).isDirectory()) throw new Error('not a directory');
    walk(gameDir, '');
  } catch {
    found.push('dossier: game/ is missing or not a directory (it is a directory of static files, its index.html at its root)');
  }
  if (gameEntries > (caps.game_max_files ?? 993)) {
    found.push('dossier cap: game/ has ' + n(gameEntries) + ' files and directories (max ' + n(caps.game_max_files ?? 993) + ')');
  }
  if (gameBytes > (caps.game_max_bytes ?? 50331648)) {
    found.push('dossier cap: game/ files come to ' + n(gameBytes) + ' bytes (max ' + n(caps.game_max_bytes ?? 50331648) + ')');
  }
  if (indexBytes === -1) {
    found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    found.push('dossier cap: game/index.html is ' + n(indexBytes) + ' bytes (max ' + n(INDEX_HTML_MAX_BYTES) + ')');
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  try {
    if (!lstatSync(shotsDir).isDirectory()) throw new Error('not a directory');
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push('dossier cap: screenshots/ has ' + n(shots.length) + ' files (max ' + n(maxShots) + ')');
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push('dossier: screenshots/' + name + ': a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -');
      }
      const shotPath = join(shotsDir, name);
      const bytes = lstatSync(shotPath).size;
      if (bytes > maxShotBytes) found.push('dossier cap: screenshots/' + name + ' is ' + n(bytes) + ' bytes (max ' + n(maxShotBytes) + ')');
      const head = Buffer.alloc(8);
      const fd = openSync(shotPath, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push('dossier: screenshots/' + name + ' is neither a PNG nor a JPEG (screenshots/ holds only the images)');
      }
    }
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  }
  return found;
}

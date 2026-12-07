// Harbour Lights Soccer — the entrypoint the grader runs (Node 22, standard
// library only). It copies the game's static files and the screenshots from
// beside this file into /output (or $MAKEFUN_OUTPUT_DIR outside the grader)
// and writes /output/dossier.json with the kit's vendored library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The dossier is the judge's view of the entry: the game sources, the
// vendored library, the assets and the screenshots, all under the scorer's
// caps. When buildDossier refuses, this program lists every refusal it can
// find — not just the first — so a local run tells you everything to fix.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the tree: game/ whole, then screenshots/ beside it.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The scorer's caps for a game entry (see the kit's RULES.txt, "The gate").
// text_max_bytes shapes the dossier text; the rest refuse an entry the
// scorer would refuse, so a local run fails loudly instead of silently.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const gameFiles = walkTree(join(outputDir, 'game')).filter((e) => !e.dir);
  const gameBytes = gameFiles.reduce((sum, f) => sum + f.bytes, 0);
  console.log(`dossier written to ${join(outputDir, 'dossier.json')} (${dossier.length.toLocaleString('en-US')} bytes; game/ ${gameFiles.length} files, ${gameBytes.toLocaleString('en-US')} bytes)`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(explainRefusal(outputDir, caps, error));
  process.exitCode = 1;
}

// ---- refusal reporting (local runs only; the grader keeps no output) ----

type Entry = { rel: string; bytes: number; dir: boolean };

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDir(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

/** Walk a tree the way buildDossier walks it, collecting every entry. */
function walkTree(root: string, problems: string[]): Entry[] {
  const found: Entry[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const dir = rel === '' ? root : join(root, rel);
    for (const item of readDir(dir, rel === '' ? root : rel, problems)) {
      const path = rel === '' ? item.name : `${rel}/${item.name}`;
      const full = join(root, path);
      let stat;
      try {
        stat = lstatSync(full);
      } catch {
        problems.push(`dossier: ${path} cannot be read`);
        continue;
      }
      if (stat.isDirectory()) {
        found.push({ rel: path, bytes: 0, dir: true });
        stack.push(path);
      } else if (stat.isFile()) {
        found.push({ rel: path, bytes: stat.size, dir: false });
      } else {
        problems.push(`dossier: ${path} is a symbolic link or special file (plain files and directories only)`);
      }
    }
  }
  return found;
}

/** Every refusal buildDossier would make of the staged output, one line each. */
function collectRefusals(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');

  const gameRoot = join(dir, 'game');
  if (!isDir(gameRoot)) {
    problems.push('dossier: game/ is missing or not a directory (static files, index.html at its root)');
  } else {
    const entries = walkTree(gameRoot, problems);
    const files = entries.filter((e) => !e.dir);
    const longPaths = entries.filter((e) => Buffer.byteLength(e.rel) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES));
    for (const entry of longPaths.slice(0, 5)) {
      problems.push(`dossier cap: game/${entry.rel} is a path of ${fmt(Buffer.byteLength(entry.rel))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
    }
    if (longPaths.length > 5) problems.push(`dossier cap: ... and ${fmt(longPaths.length - 5)} more paths under game/ over the path cap`);
    if (entries.length > (caps.game_max_files ?? Infinity)) {
      problems.push(`dossier cap: game/ has ${fmt(entries.length)} files and directories (max ${fmt(caps.game_max_files ?? 0)})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > (caps.game_max_bytes ?? Infinity)) {
      const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
        .map((f) => `game/${f.rel} (${fmt(f.bytes)} bytes)`).join(', ');
      problems.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes ?? 0)}); the largest: ${biggest}`);
    }
    const index = files.find((f) => f.rel === 'index.html');
    if (!index) problems.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds the PNG or JPEG screenshots, the first by name the cover)');
  } else {
    const shots = readDir(shotsDir, 'screenshots/', problems)
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      if (lstatSync(path).size > maxShotBytes) problems.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(path).size)} bytes (max ${fmt(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images)`);
      }
    }
  }
  return problems;
}

/** What main.ts prints when buildDossier refuses: every refusal, then its own words. */
function explainRefusal(dir: string, caps: DossierCaps, error: Error): string {
  let found: string[] = [];
  try {
    found = collectRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still follow.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${error.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${error.message})`,
  ].join('\n');
}

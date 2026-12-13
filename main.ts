// Tidebreak: a turn-based tactics game for the desktop browser, handed in to make.fun.
//
// The game (game/, static ES modules on a 2D canvas, no library and no network request): a three-battle
// campaign on a 14×10 grid where the Lanternwake (Warden, Harpooner, Tidecaller, Runner) fight the
// Brineborn (Husk, Spitter, Shellback and the Reeve of the Deep). Units act in speed order shown on a turn
// strip; every strike is previewed with its hit chance broken into named modifiers (cover, high ground,
// uphill, long shot, pincer, Brine Mark), damage and counter; terrain changes the plan (reeds, shallows, high
// ground, rock that blocks sight, deep water that sweeps away pushed foes, tideflats that flood when the tide
// rises); a miss says why. Keyboard and mouse.
//
// This program copies game/ and screenshots/ to /output (MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with the kit's buildDossier, after checking the screenshots against the gate's rules.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The gate's caps, as RULES.txt states them. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Width and height of a PNG or JPEG from its header, or null if it is neither. */
function imageSize(bytes: Buffer): { w: number; h: number } | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1]!;
      const len = bytes.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { w: bytes.readUInt16BE(i + 7), h: bytes.readUInt16BE(i + 5) };
      }
      i += 2 + len;
    }
  }
  return null;
}

/** Every way the screenshots break the gate's screenshot row, one line each. */
function screenshotProblems(dir: string): string[] {
  const problems: string[] = [];
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) problems.push(`screenshots/ holds ${names.length} images (3 to 4)`);
  for (const name of names) {
    const bytes = readFileSync(join(dir, name));
    const size = imageSize(bytes);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`${name}: bad file name`);
    if (bytes.length > CAPS.screenshots!.max_bytes) problems.push(`${name}: ${bytes.length} bytes (max ${CAPS.screenshots!.max_bytes})`);
    if (!size) problems.push(`${name}: not a PNG or JPEG`);
    else if (Math.max(size.w, size.h) > 1280 || Math.min(size.w, size.h) < 480) problems.push(`${name}: ${size.w}×${size.h} (long side ≤ 1280, short side ≥ 480)`);
  }
  return problems;
}

/** The source files the dossier shows as text: .html, .js, .mjs, .css, .json (and shader) files outside vendor/. */
const SOURCE = /\.(html|js|mjs|css|json|glsl|vert|frag|wgsl)$/;

/**
 * Walk game/ as the gate's game_files row does: count entries and bytes, refuse links, check index.html, and
 * total the source text the judge's outline is cut from. Returns {problems, entries, bytes, sourceBytes}.
 */
function auditGame(dir: string) {
  const problems: string[] = [];
  let entries = 0;
  let bytes = 0;
  let sourceBytes = 0;
  const walk = (rel: string) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      entries += 1;
      if (Buffer.byteLength(path) > CAPS.game_path_max_bytes!) problems.push(`game/${path}: path over ${CAPS.game_path_max_bytes} bytes`);
      if (e.isSymbolicLink()) problems.push(`game/${path}: a link (plain files only)`);
      else if (e.isDirectory()) walk(path);
      else {
        const size = statSync(join(dir, path)).size;
        bytes += size;
        const vendored = /(^|\/)vendor\//.test(path) || /\.min\.(js|mjs|css)$/.test(path);
        if (SOURCE.test(path) && !vendored) sourceBytes += size;
      }
    }
  };
  walk('');
  if (entries > CAPS.game_max_files!) problems.push(`game/ has ${entries} entries (max ${CAPS.game_max_files})`);
  if (bytes > CAPS.game_max_bytes!) problems.push(`game/ is ${bytes} bytes (max ${CAPS.game_max_bytes})`);
  if (!existsSync(join(dir, 'index.html'))) problems.push('game/index.html is missing');
  else if (statSync(join(dir, 'index.html')).size > 1048576) problems.push('game/index.html is over 1 MiB');
  return { problems, entries, bytes, sourceBytes };
}

mkdirSync(out, { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const game = auditGame(join(out, 'game'));
console.log(`main.ts: game/ ${game.entries} entries, ${game.bytes} bytes; source text ${game.sourceBytes} of ${CAPS.text_max_bytes} bytes the dossier shows whole`);
if (game.sourceBytes > CAPS.text_max_bytes) console.warn('main.ts: the source text is over the cap: the last files are cut from the dossier text');
const problems = [...game.problems, ...screenshotProblems(join(out, 'screenshots'))];
if (problems.length > 0) {
  console.error(`main.ts: the entry breaks the gate:\n  ${problems.join('\n  ')}`);
  process.exitCode = 1;
} else {
  try {
    const dossier = buildDossier(out, CAPS);
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log(`main.ts: wrote dossier.json (${dossier.length} bytes, max 1572864) for Tidebreak`);
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}

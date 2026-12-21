/**
 * The screenshot set: `npm run shots:set -- [--compare <commit>] [--jobs N] [--list]`. Runs every command
 * of the set (shots-set-commands.mjs) through this checkout's shots tool, several at a time, each with its
 * own --out folder and port, and hashes the pictures. With --compare it also runs the set on a commit,
 * exported to a folder of its own, and names every picture whose hash differs from the commit's: the proof
 * that a change moved no pixel. scripts/README.md, The screenshot set, has the rest.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { SET } from './shots-set-commands.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../..');
/** Each run's pictures: `now` for the working tree, and a base commit's under its short hash. */
const SETS = join(root, 'shots', 'set');
const HASHES = 'hashes.txt';
/** Beside a base's hashes: the set it ran, so a changed set runs the base again. */
const RAN = 'set.json';
/** Lines of a failed command's output to show. */
const LOG_TAIL = 12;

const USAGE = `npm run shots:set -- [options]

  --compare C   also run the set on commit C (main, HEAD~3, a hash), and name every picture whose hash
                differs from C's. C's pictures are kept in shots/set/<hash>, for the next compare.
  --jobs N      commands to run at once (default ${defaultJobs()})
  --list        print the set's commands and stop`;

function defaultJobs() {
  return Math.max(1, Math.min(8, Math.floor(availableParallelism() / 3)));
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

function options() {
  const fail = (msg) => {
    console.error(`${msg}\n\n${USAGE}`);
    process.exit(2);
  };
  let values;
  try {
    ({ values } = parseArgs({ options: { compare: { type: 'string' }, jobs: { type: 'string' }, list: { type: 'boolean', default: false } } }));
  } catch (err) {
    fail(err.message);
  }
  const jobs = values.jobs === undefined ? defaultJobs() : Number(values.jobs);
  if (!Number.isInteger(jobs) || jobs < 1) fail(`--jobs wants a whole number from 1, not "${values.jobs}".`);
  let base = null;
  if (values.compare !== undefined) {
    try {
      base = git('rev-parse', '--verify', '--quiet', `${values.compare}^{commit}`);
    } catch {
      fail(`--compare: "${values.compare}" is not a commit.`);
    }
  }
  return { base, jobs, list: values.list };
}

/** A port nothing listens on now, for one command's dev server. */
function freePort() {
  return new Promise((ok, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, () => {
      const { port } = probe.address();
      probe.close(() => ok(port));
    });
  });
}

/** Runs one command of the set with `tree`'s shots tool, its pictures into `out`/name. Resolves to its exit code and output. */
async function shoot(tree, out, { name, args }) {
  const port = await freePort();
  const argv = ['scripts/shots.mjs', ...args, '--out', join(out, name), '--port', String(port)];
  const child = spawn(process.execPath, argv, { cwd: tree, stdio: ['ignore', 'pipe', 'pipe'] });
  running.add(child);
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const code = await new Promise((done) => child.on('close', done));
  running.delete(child);
  return { name, args, code, log };
}

/** The commands' processes running now, stopped if this script is. */
const running = new Set();

/**
 * Runs the whole set in `tree`, `jobs` at a time, its pictures into `out` (emptied first). Prints a line per
 * command that fails, with the end of its output, and returns how many did.
 */
async function runSet(tree, out, jobs) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const started = Date.now();
  let failed = 0;
  const report = (r) => {
    if (r.code === 0) return;
    failed++;
    console.error(`\n${r.name} failed: npm run shots -- ${r.args.join(' ')}\n${r.log.trim().split('\n').slice(-LOG_TAIL).join('\n')}`);
  };
  // The first alone: it fills Vite's cache of prebundled dependencies, which commands started together would race to write.
  const [first, ...rest] = SET;
  report(await shoot(tree, out, first));
  const queue = [...rest];
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) report(await shoot(tree, out, next));
  };
  await Promise.all(Array.from({ length: jobs }, worker));
  const hashes = hashPictures(out);
  writeFileSync(join(out, HASHES), [...hashes].map(([file, hash]) => `${hash}  ${file}\n`).join(''));
  console.log(`${hashes.size} pictures from ${SET.length - failed} of ${SET.length} commands in ${((Date.now() - started) / 1000).toFixed(0)} s: ${out}`);
  return failed;
}

/** Every PNG under `dir`, by its path from there, with its SHA-256, in path order. */
function hashPictures(dir) {
  const files = readdirSync(dir, { recursive: true })
    .filter((f) => f.endsWith('.png'))
    .sort();
  return new Map(files.map((f) => [f, createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')]));
}

/** A run's hashes, read back from its folder. */
function readHashes(dir) {
  const lines = readFileSync(join(dir, HASHES), 'utf8').split('\n').filter(Boolean);
  return new Map(lines.map((l) => l.split('  ').reverse()));
}

/**
 * The base commit's pictures: kept from an earlier compare if that ran this same set, else taken now from
 * the commit's files, exported with git archive to a temporary folder. Returns their folder.
 */
async function baseSet(commit, jobs) {
  const out = join(SETS, commit.slice(0, 12));
  const ran = JSON.stringify(SET);
  if (existsSync(join(out, HASHES)) && existsSync(join(out, RAN)) && readFileSync(join(out, RAN), 'utf8') === ran) {
    console.log(`Base ${commit.slice(0, 12)}: its pictures from an earlier run, ${out}`);
    return out;
  }
  console.log(`Base ${commit.slice(0, 12)}: taking its pictures.`);
  const tree = mkdtempSync(join(tmpdir(), 'shots-set-base-'));
  cleanup.add(tree);
  try {
    exportCommit(commit, tree);
    const failed = await runSet(tree, out, jobs);
    if (failed) throw new Error(`${failed} commands failed on the base, so its pictures can't be compared.`);
    writeFileSync(join(out, RAN), ran);
    return out;
  } finally {
    rmSync(tree, { recursive: true, force: true });
    cleanup.delete(tree);
  }
}

/** Temporary folders to remove if this script is stopped. */
const cleanup = new Set();

/**
 * The commit's files in `tree`, with this checkout's dependencies and the files under src/ that git
 * ignores (the battle music), so the base differs from the working tree only in what the commits hold.
 * The dependencies are copied without Vite's cache, which each tree fills for itself.
 */
function exportCommit(commit, tree) {
  execFileSync('sh', ['-c', `git archive --format=tar ${commit} | tar -x -C "$0"`, tree], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  cpSync(join(root, 'node_modules'), join(tree, 'node_modules'), { recursive: true, verbatimSymlinks: true, filter: (src) => basename(src) !== '.vite' });
  const ignored = git('ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--', 'src').split('\0').filter(Boolean);
  for (const file of ignored) {
    mkdirSync(dirname(join(tree, file)), { recursive: true });
    cpSync(join(root, file), join(tree, file));
  }
}

/** Names each picture whose hash differs between the base's run and this one, or that only one has. Returns how many. */
function compare(baseDir, nowDir) {
  const then = readHashes(baseDir);
  const now = readHashes(nowDir);
  const files = [...new Set([...then.keys(), ...now.keys()])].sort();
  const differ = files.flatMap((f) => {
    if (!then.has(f)) return [`${f}: only in this run`];
    if (!now.has(f)) return [`${f}: only in the base's`];
    return then.get(f) === now.get(f) ? [] : [`${f}: differs`];
  });
  for (const line of differ) console.log(line);
  if (differ.length) console.log(`${differ.length} of ${files.length} pictures differ from the base's (${baseDir}).`);
  else console.log(`All ${files.length} pictures match the base's.`);
  return differ.length;
}

async function main() {
  const o = options();
  if (o.list) {
    for (const { name, args } of SET) console.log(`${name.padEnd(20)} npm run shots -- ${args.join(' ')}`);
    return 0;
  }
  const stop = () => {
    for (const child of running) child.kill('SIGINT');
    for (const dir of cleanup) rmSync(dir, { recursive: true, force: true });
    process.exit(130);
  };
  process.once('SIGINT', stop);
  const baseDir = o.base ? await baseSet(o.base, o.jobs) : null;
  const nowDir = join(SETS, 'now');
  const failed = await runSet(root, nowDir, o.jobs);
  if (failed) {
    console.error(`${failed} commands failed.`);
    return 1;
  }
  return baseDir && compare(baseDir, nowDir) ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);

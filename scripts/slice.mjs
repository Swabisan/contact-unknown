/**
 * The mechanical steps of building slices in git worktrees. slices/README.md has the protocol.
 *
 *   npm run slice:list                         every slice, with its status, branch and port
 *   npm run slice:start -- 07 [--no-install]   branch slice/07-<slug> in .worktrees/07-<slug>, installed, with its own port
 *   npm run slice:merge -- 07                  only after the owner approves: checks, fast-forward main, clean up
 *
 * start and merge run from the main checkout, on main. Uses only Node and git.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// What is specific to this repo. The rest of the file is meant to carry over to others.
const PROJECT = {
  mainBranch: 'main',
  // Vite's default port stays with main's dev server; slice NN gets basePort + NN. vite.config.ts serves on it.
  basePort: 5173,
  install: ['npm', ['ci', '--no-audit', '--no-fund']],
  checks: [
    ['npm', ['run', 'typecheck']],
    ['npm', ['test']],
  ],
};

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const slicesDir = join(root, 'slices');
const worktreesDir = '.worktrees';

function fail(message) {
  console.error(`slice: ${message}`);
  process.exit(1);
}

function git(args, cwd = root) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function gitOk(args, cwd = root) {
  return spawnSync('git', args, { cwd, stdio: 'ignore' }).status === 0;
}

function run(command, args, cwd) {
  console.log(`\n$ ${command} ${args.join(' ')}`);
  return spawnSync(command, args, { cwd, stdio: 'inherit' }).status === 0;
}

const today = () => new Date().toISOString().slice(0, 10);

// A slice file opens with a header between two '---' lines, one `key: value` per line, then a '# Title'.
function parseSlice(text) {
  const head = text.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  for (const line of head ? head[1].split('\n') : []) {
    const colon = line.indexOf(':');
    if (colon > 0) meta[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  const body = head ? text.slice(head[0].length) : text;
  const title = body.match(/^# (.+)$/m)?.[1].trim() ?? '';
  return { meta, body, title };
}

function writeSlice(file, meta, body) {
  const head = Object.entries(meta)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
  writeFileSync(file, `---\n${head}\n---\n${body}`);
}

function slices() {
  if (!existsSync(slicesDir)) return [];
  return readdirSync(slicesDir)
    .filter((f) => /^\d{2}-[a-z0-9-]+\.md$/.test(f))
    .sort()
    .map((f) => {
      const file = join(slicesDir, f);
      return { id: f.slice(0, 2), name: f.slice(0, -3), file, rel: `slices/${f}`, ...parseSlice(readFileSync(file, 'utf8')) };
    });
}

function findSlice(id) {
  if (!/^\d{1,2}$/.test(id ?? '')) fail('give the slice number, as in `npm run slice:start -- 07`.');
  const nn = id.padStart(2, '0');
  const slice = slices().find((s) => s.id === nn);
  if (!slice) fail(`there is no slices/${nn}-*.md.`);
  return slice;
}

function requireMainCheckout() {
  const gitDir = git(['rev-parse', '--absolute-git-dir']);
  const commonDir = resolve(root, git(['rev-parse', '--git-common-dir']));
  if (gitDir !== commonDir) fail('run this from the main checkout, not from inside a slice worktree.');
  const branch = git(['branch', '--show-current']);
  if (branch !== PROJECT.mainBranch) {
    fail(`the main checkout is on ${branch || 'a detached HEAD'}; it should be on ${PROJECT.mainBranch}.`);
  }
}

// A slice on a branch: the builder changes its status there, so the branch's copy is the current one.
function onBranch(slice) {
  const branch = slice.meta.branch;
  if (!branch || !gitOk(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])) return null;
  try {
    return parseSlice(git(['show', `${branch}:${slice.rel}`]) + '\n');
  } catch {
    return null;
  }
}

function list() {
  const all = slices();
  if (!all.length) return console.log('No slices yet. slices/README.md says how to write one.');
  for (const slice of all) {
    const current = onBranch(slice) ?? slice;
    const status = current.meta.status ?? 'draft';
    let line = `${slice.id}  ${status.padEnd(8)}  ${slice.title}`;
    if (status === 'building' || status === 'review') {
      line += `\n    ${slice.meta.worktree}  port ${slice.meta.port}`;
      if (!existsSync(join(root, slice.meta.worktree ?? ''))) line += '  (worktree missing)';
    }
    console.log(line);
  }
}

function start(id, { install }) {
  requireMainCheckout();
  const slice = findSlice(id);
  const status = slice.meta.status ?? 'draft';
  if (status !== 'draft') fail(`${slice.rel} is ${status}; only a draft can start.`);

  const branch = `slice/${slice.name}`;
  const worktree = `${worktreesDir}/${slice.name}`;
  const port = PROJECT.basePort + Number(slice.id);
  if (gitOk(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`])) fail(`branch ${branch} already exists.`);
  if (existsSync(join(root, worktree))) fail(`${worktree} already exists.`);

  // Commit the start on main, that file alone, so the branch carries the slice and every session on main sees it is taken.
  writeSlice(slice.file, { ...slice.meta, status: 'building', branch, worktree, port, started: today() }, slice.body);
  git(['add', '--', slice.rel]);
  git(['commit', '--quiet', '--only', '-m', `Start slice ${slice.id}: ${slice.title}`, '--', slice.rel]);
  try {
    git(['worktree', 'add', '--quiet', '-b', branch, worktree]);
  } catch (err) {
    fail(`${slice.rel} is committed as building, but the worktree failed:\n${err.stderr ?? err.message}`);
  }
  if (install && !run(PROJECT.install[0], PROJECT.install[1], join(root, worktree))) {
    fail(`the worktree is ready but the install failed. Retry it in ${worktree}.`);
  }

  console.log(`
Slice ${slice.id} is ready to build: ${slice.title}
  folder  ${worktree}
  branch  ${branch}
  port    ${port}   (npm run dev in that folder serves there)

Open a Claude Code session at that folder's root (code ${worktree}), not in a subfolder, and ask it to build the slice.
To play it, run npm run dev in a terminal in that folder.`);
}

// True for an empty file or a folder holding only empty things: the sandbox's placeholders.
function isEmpty(path) {
  try {
    const stat = statSync(path);
    return stat.isDirectory() ? readdirSync(path).every((f) => isEmpty(join(path, f))) : stat.size === 0;
  } catch {
    return true;
  }
}

function merge(id) {
  requireMainCheckout();
  const slice = findSlice(id);
  const { branch, worktree } = slice.meta;
  if (slice.meta.status !== 'building' || !branch || !worktree) {
    fail(`${slice.rel} is ${slice.meta.status ?? 'draft'} on ${PROJECT.mainBranch}; only a started slice can merge.`);
  }
  const dir = join(root, worktree);
  if (!existsSync(dir)) fail(`${worktree} is missing.`);
  const handedBack = onBranch(slice);
  if (handedBack?.meta.status !== 'review') {
    fail(`${branch} is not handed back: its slice file says ${handedBack?.meta.status ?? 'nothing'}, not review.`);
  }
  if (git(['status', '--porcelain', '--untracked-files=no'], dir)) {
    fail(`${worktree} has uncommitted changes. Commit or discard them there first.`);
  }
  const main = PROJECT.mainBranch;
  if (!gitOk(['merge-base', '--is-ancestor', main, branch])) {
    fail(`${branch} does not sit on top of ${main}. Rebase it in its worktree, where conflicts are safe to sort out:
  cd ${worktree} && git rebase ${main}
then run this again. If the rebase changed what the owner played, tell them before merging.`);
  }
  for (const [command, args] of PROJECT.checks) {
    if (!run(command, args, dir)) fail(`\`${command} ${args.join(' ')}\` failed in ${worktree}. Nothing was merged.`);
  }

  git(['merge', '--quiet', '--ff-only', branch]);
  const merged = parseSlice(readFileSync(slice.file, 'utf8'));
  writeSlice(slice.file, { ...merged.meta, status: 'merged', merged: today() }, merged.body);
  git(['commit', '--quiet', '--only', '-m', `Merge slice ${slice.id}: ${slice.title}`, '--', slice.rel]);

  // git keeps a worktree that holds untracked files. Empty placeholders are safe to lose; anything else is not.
  if (!gitOk(['worktree', 'remove', worktree])) {
    const untracked = git(['ls-files', '--others', '--exclude-standard', '--directory'], dir).split('\n').filter(Boolean);
    const kept = untracked.filter((path) => !isEmpty(join(dir, path)));
    if (kept.length) {
      fail(`merged into ${main}, but ${worktree} still holds untracked files, so it was left in place:
  ${kept.join('\n  ')}
Move anything worth keeping, then: git worktree remove --force ${worktree} && git branch -d ${branch}`);
    }
    git(['worktree', 'remove', '--force', worktree]);
  }
  git(['branch', '--quiet', '-d', branch]);

  console.log(`
Slice ${slice.id} is merged into ${main}: ${slice.title}
Its worktree and branch are gone. Next on main: apply its For main section. Pushing stays with the owner.`);
}

const [command, id, ...flags] = process.argv.slice(2);
try {
  if (command === 'list') list();
  else if (command === 'start') start(id, { install: !flags.includes('--no-install') });
  else if (command === 'merge') merge(id);
  else fail('usage: slice.mjs list | start <NN> [--no-install] | merge <NN>');
} catch (err) {
  fail(err.stderr?.toString().trim() || err.message);
}

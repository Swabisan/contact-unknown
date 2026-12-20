/**
 * The mechanical steps of building slices in git worktrees. slices/README.md has the protocol.
 *
 *   npm run slice:list                         every slice, with its status, branch and port
 *   npm run slice:start -- 07 [--no-install]   branch slice/07-<slug> in .worktrees/07-<slug>, installed, with its own port
 *   npm run slice:merge -- 07                  only after the owner approves: checks, bring it onto main, clean up
 *   npm run slice:merge -- 07 --continue       after resolving a merge's conflicts in .worktrees/merge-07-<slug>
 *   npm run slice:merge -- 07 --abort          drop a merge that is waiting on conflicts
 *
 * start and merge run from the main checkout, on main. Uses only Node and git.
 *
 * Builders never rebase. When main has moved past a branch's start, merge combines the two off to the side,
 * with `git merge-tree` and a throwaway index in .worktrees/merge-NN-<slug>, so main's own files (shared by
 * every session on main) only ever see the finished, checked result. Conflicts stop it there for the
 * session on main to resolve; --continue records the resolution.
 *
 * In a Claude Code sandbox the git folder's worktrees/ is read-only, so neither can make or remove a
 * worktree there. They check first, do every other step, and leave those to the worktree hook
 * (scripts/slice-worktrees.py, slices/README.md). Run again in a terminal, either finishes a start or
 * merge that stopped halfway.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// What is specific to this repo. The rest of the file is meant to carry over to others.
const PROJECT = {
  mainBranch: 'main',
  // Vite's default port stays with main's dev server; slice NN gets basePort + NN. vite.config.ts serves on it.
  basePort: 5173,
  install: ['npm', ['ci', '--no-audit', '--no-fund']],
  // A merge checked off to the side borrows main's installed dependencies while the lock file matches.
  deps: { dir: 'node_modules', lock: 'package-lock.json' },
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

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, in local time

const branchExists = (branch) => gitOk(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]);

// Whether this process may make and remove worktrees. A Claude Code sandbox mounts the git folder's
// worktrees/ read-only, where `git worktree add` and `remove` would fail halfway; so check before changing anything.
function canWriteWorktrees() {
  const common = resolve(root, git(['rev-parse', '--git-common-dir']));
  const dir = existsSync(join(common, 'worktrees')) ? join(common, 'worktrees') : common;
  const probe = join(dir, `.slice-probe-${process.pid}`);
  try {
    writeFileSync(probe, '');
    rmSync(probe);
    return true;
  } catch (err) {
    if (['EROFS', 'EACCES', 'EPERM'].includes(err.code)) return false;
    throw err;
  }
}

// What a sandboxed session leaves to the worktree hook, and how to finish without it.
function leftToHook(steps, slice, command) {
  console.log(`
This session's sandbox can't write the git folder's worktrees/, so ${steps} is left to the worktree hook (slices/README.md).
It runs as this command ends, and adds a note saying what it did.
If no note follows, run \`npm run slice:${command} -- ${slice.id}\` in a terminal in the main checkout to finish.`);
}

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

// A slice's branch, worktree and port follow from its filename alone, as the worktree hook derives them.
function where(slice) {
  return {
    branch: `slice/${slice.name}`,
    worktree: `${worktreesDir}/${slice.name}`,
    port: PROJECT.basePort + Number(slice.id),
  };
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
  const { branch } = where(slice);
  if (!branchExists(branch)) return null;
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
      const { worktree, port } = where(slice);
      line += `\n    ${worktree}  port ${port}`;
      if (!existsSync(join(root, worktree))) line += '  (worktree missing)';
      if (existsSync(scratchOf(slice).state)) line += `\n    merging: conflicts waiting in ${scratchOf(slice).rel}`;
    }
    console.log(line);
  }
}

function start(id, { install }) {
  requireMainCheckout();
  const slice = findSlice(id);
  const { branch, worktree, port } = where(slice);
  const dir = join(root, worktree);
  const local = canWriteWorktrees();
  const status = slice.meta.status ?? 'draft';

  if (status === 'draft') {
    if (branchExists(branch)) fail(`branch ${branch} already exists.`);
    if (existsSync(dir)) fail(`${worktree} already exists.`);
    // Commit the start on main, that file alone, so the branch carries the slice and every session on main sees it is taken.
    writeSlice(slice.file, { ...slice.meta, status: 'building', branch, worktree, port, started: today() }, slice.body);
    git(['add', '--', slice.rel]);
    git(['commit', '--quiet', '--only', '-m', `Start slice ${slice.id}: ${slice.title}`, '--', slice.rel]);
  } else if (status !== 'building') {
    fail(`${slice.rel} is ${status}; only a draft can start.`);
  } else if (existsSync(dir)) {
    fail(`${slice.rel} is started already, in ${worktree}.`);
  } else {
    console.log(`${slice.rel} is committed as building, but ${worktree} is missing: finishing the start.`);
  }

  const ready = `
  folder  ${worktree}
  branch  ${branch}
  port    ${port}   (npm run dev in that folder serves there)`;
  const next = `
Open a Claude Code session at that folder's root (code ${worktree}), not in a subfolder, and ask it to build the slice.
To play it, run npm run dev in a terminal in that folder.`;

  if (!local) {
    console.log(`\nSlice ${slice.id} is committed as building: ${slice.title}${ready}`);
    leftToHook(`making ${worktree}`, slice, 'start');
    console.log(`Nothing is installed there yet: the builder's first step is ${PROJECT.install.flat().join(' ')}.\n${next}`);
    return;
  }
  try {
    git(['worktree', 'add', '--quiet', ...(branchExists(branch) ? [worktree, branch] : ['-b', branch, worktree])]);
  } catch (err) {
    fail(`${slice.rel} is committed as building, but the worktree failed:\n${err.stderr ?? err.message}\nSort that out, then run this again to finish.`);
  }
  if (install && !run(PROJECT.install[0], PROJECT.install[1], dir)) {
    fail(`the worktree is ready but the install failed. Retry it in ${worktree}.`);
  }
  console.log(`\nSlice ${slice.id} is ready to build: ${slice.title}${ready}\n${next}`);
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

// Where merge combines a branch with a main that has moved on: a plain folder beside the worktrees, with its
// own index and a note of what it is merging. Never main's own files: every session on main shares those.
function scratchOf(slice) {
  const rel = `${worktreesDir}/merge-${slice.name}`;
  const dir = join(root, rel);
  return { rel, dir, index: `${dir}.index`, state: `${dir}.json` };
}

function dropScratch(scratch) {
  // rmSync never follows the borrowed node_modules link, so main's own stays put.
  for (const path of [scratch.dir, scratch.index, scratch.state]) rmSync(path, { recursive: true, force: true });
}

// git on the scratch folder, through its own index, so neither main's index nor its files are touched.
function scratchGit(scratch, args) {
  const env = {
    ...process.env,
    GIT_DIR: resolve(root, git(['rev-parse', '--git-common-dir'])),
    GIT_WORK_TREE: scratch.dir,
    GIT_INDEX_FILE: scratch.index,
  };
  return execFileSync('git', args, { cwd: scratch.dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

// Write a commit's or tree's files into the scratch folder, with dependencies to run the checks.
function materialize(scratch, treeish) {
  // The note of a waiting merge stays: --continue still needs it if what follows fails.
  for (const path of [scratch.dir, scratch.index]) rmSync(path, { recursive: true, force: true });
  mkdirSync(scratch.dir, { recursive: true });
  scratchGit(scratch, ['read-tree', treeish]);
  scratchGit(scratch, ['checkout-index', '--all', '--force', '-u']);
  const { dir, lock } = PROJECT.deps;
  if (existsSync(join(root, dir)) && gitOk(['diff', '--quiet', 'HEAD', treeish, '--', lock])) {
    symlinkSync(join(root, dir), join(scratch.dir, dir), 'dir');
  } else if (!run(PROJECT.install[0], PROJECT.install[1], scratch.dir)) {
    fail(`installing dependencies in ${scratch.rel} failed. Nothing was merged.`);
  }
}

function runChecks(dir, shown) {
  for (const [command, args] of PROJECT.checks) {
    if (!run(command, args, dir)) fail(`\`${command} ${args.join(' ')}\` failed in ${shown}. Nothing was merged.`);
  }
}

// Bring `target` (the slice's branch, or a resolved merge of it) onto main, checked. Returns false when it
// stopped on conflicts, which it leaves in the scratch folder.
function integrate(slice, target, scratch, branchOid) {
  const main = PROJECT.mainBranch;
  const mainOid = git(['rev-parse', main]);
  const targetOid = git(['rev-parse', target]);
  let commit = targetOid;

  if (gitOk(['merge-base', '--is-ancestor', mainOid, targetOid])) {
    // Nothing on main to combine with: check where the target's files already are, then fast-forward.
    const { worktree } = where(slice);
    if (targetOid === branchOid) runChecks(join(root, worktree), worktree);
    else runChecks(scratch.dir, scratch.rel);
  } else {
    const merged = spawnSync('git', ['merge-tree', '--write-tree', '--name-only', '--messages', mainOid, targetOid], {
      cwd: root,
      encoding: 'utf8',
    });
    if (merged.status !== 0 && merged.status !== 1) fail(`git merge-tree failed: ${merged.stderr.trim()}`);
    const [tree, ...rest] = merged.stdout.split('\n');
    const blank = rest.indexOf('');
    const files = [...new Set((blank < 0 ? rest : rest.slice(0, blank)).filter(Boolean))];
    const messages = (blank < 0 ? [] : rest.slice(blank + 1)).filter(Boolean);
    materialize(scratch, tree);

    if (merged.status === 1) {
      writeFileSync(scratch.state, JSON.stringify({ main: mainOid, other: targetOid, branch: branchOid, files }, null, 2) + '\n');
      fail(`${main} has moved since ${where(slice).branch} began, and combining them conflicts. Nothing on ${main} changed.
The combined files, conflict markers and all, are in ${scratch.rel}. The conflicted files:
  ${files.join('\n  ')}
${messages.length ? `git says:\n  ${messages.join('\n  ')}\n` : ''}
Resolve them there (that folder only; its dependencies are installed, so scripts run there too), then:
  npm run slice:merge -- ${slice.id} --continue
If they can't be settled without knowing what one of the slices meant, ask the owner, not the builder.
To give up instead: npm run slice:merge -- ${slice.id} --abort`);
    }
    commit = git(['commit-tree', tree, '-p', mainOid, '-p', targetOid, '-m', `Merge ${where(slice).branch} into ${main}`]);
    runChecks(scratch.dir, scratch.rel);
  }

  try {
    git(['merge', '--quiet', '--ff-only', commit]);
  } catch (err) {
    fail(`the checks passed, but ${main} couldn't move to the result:\n${err.stderr ?? err.message}
Uncommitted edits on ${main} to the same files block it: commit or set them aside, then run this again.`);
  }
  return commit !== targetOid || targetOid !== branchOid ? commit : null;
}

// --continue: turn the resolved scratch folder into a merge commit.
function resolved(slice, scratch, branchOid) {
  const state = JSON.parse(readFileSync(scratch.state, 'utf8'));
  if (state.branch !== branchOid) {
    fail(`${where(slice).branch} has new commits since this merge began. Run with --abort, then merge again.`);
  }
  const marker = /^(<{7}|>{7})( |$)/m;
  const left = state.files.filter((f) => existsSync(join(scratch.dir, f)) && marker.test(readFileSync(join(scratch.dir, f), 'utf8')));
  if (left.length) fail(`conflict markers remain in ${scratch.rel}:\n  ${left.join('\n  ')}`);
  // Tracked files only, changed or deleted: the borrowed node_modules link and stray files never go in.
  scratchGit(scratch, ['add', '--update']);
  const tree = scratchGit(scratch, ['write-tree']);
  return git(['commit-tree', tree, '-p', state.main, '-p', state.other, '-m', `Merge ${where(slice).branch} into ${PROJECT.mainBranch}`]);
}

function merge(id, { resume, abort }) {
  requireMainCheckout();
  const slice = findSlice(id);
  const { branch, worktree } = where(slice);
  const dir = join(root, worktree);
  const main = PROJECT.mainBranch;
  const local = canWriteWorktrees();
  const status = slice.meta.status ?? 'draft';
  const scratch = scratchOf(slice);
  const waiting = existsSync(scratch.state);

  if (abort) {
    if (!waiting) fail(`no merge of slice ${slice.id} is waiting on conflicts.`);
    dropScratch(scratch);
    return console.log(`Dropped the waiting merge of slice ${slice.id}. Nothing on ${main} changed.`);
  }

  if (status === 'building') {
    if (!existsSync(dir)) fail(`${worktree} is missing.`);
    const handedBack = onBranch(slice);
    if (handedBack?.meta.status !== 'review') {
      fail(`${branch} is not handed back: its slice file says ${handedBack?.meta.status ?? 'nothing'}, not review.`);
    }
    if (git(['status', '--porcelain', '--untracked-files=no'], dir)) {
      fail(`${worktree} has uncommitted changes. Commit or discard them there first.`);
    }
    if (waiting && !resume) {
      fail(`a merge of slice ${slice.id} is waiting on conflicts in ${scratch.rel}. Resolve them there, then
  npm run slice:merge -- ${slice.id} --continue
or drop it with --abort.`);
    }
    if (resume && !waiting) fail(`no merge of slice ${slice.id} is waiting on conflicts; run it without --continue.`);

    const branchOid = git(['rev-parse', branch]);
    const target = resume ? resolved(slice, scratch, branchOid) : branchOid;
    const mergeCommit = integrate(slice, target, scratch, branchOid);
    dropScratch(scratch);

    const merged = parseSlice(readFileSync(slice.file, 'utf8'));
    writeSlice(slice.file, { ...merged.meta, status: 'merged', merged: today() }, merged.body);
    git(['commit', '--quiet', '--only', '-m', `Merge slice ${slice.id}: ${slice.title}`, '--', slice.rel]);
    console.log(`\nSlice ${slice.id} is merged into ${main}: ${slice.title}`);
    if (mergeCommit) {
      console.log(`${main} had moved since the branch began, so it came in as a merge commit (${mergeCommit.slice(0, 7)}).`);
    }
    if (resume) {
      console.log(`Its conflicts were resolved on main's side. If that changed game code, tell the owner what changed before they push: they played the branch, not this.`);
    }
  } else if (status === 'merged') {
    if (!existsSync(dir) && !branchExists(branch)) fail(`${slice.rel} is merged already; its worktree and branch are gone.`);
    console.log(`${slice.rel} is merged already, but its worktree or branch is still here: finishing the clean-up.`);
  } else {
    fail(`${slice.rel} is ${status} on ${main}; only a started slice can merge.`);
  }

  const next = `Next on ${main}: apply its For main section. Pushing stays with the owner.`;
  if (!local) {
    leftToHook(`removing ${worktree} and the branch ${branch}`, slice, 'merge');
    return console.log(next);
  }
  // git keeps a worktree that holds untracked files. Empty placeholders are safe to lose; anything else is not.
  if (existsSync(dir) && !gitOk(['worktree', 'remove', worktree])) {
    const untracked = git(['ls-files', '--others', '--exclude-standard', '--directory'], dir).split('\n').filter(Boolean);
    const kept = untracked.filter((path) => !isEmpty(join(dir, path)));
    if (kept.length) {
      fail(`${worktree} still holds untracked files, so it was left in place:
  ${kept.join('\n  ')}
Move anything worth keeping, then run this again to finish.`);
    }
    git(['worktree', 'remove', '--force', worktree]);
  }
  if (branchExists(branch)) git(['branch', '--quiet', '-d', branch]);
  console.log(`Its worktree and branch are gone. ${next}`);
}

const [command, id, ...flags] = process.argv.slice(2);
try {
  if (command === 'list') list();
  else if (command === 'start') start(id, { install: !flags.includes('--no-install') });
  else if (command === 'merge') merge(id, { resume: flags.includes('--continue'), abort: flags.includes('--abort') });
  else fail('usage: slice.mjs list | start <NN> [--no-install] | merge <NN> [--continue | --abort]');
} catch (err) {
  fail(err.stderr?.toString().trim() || err.message);
}

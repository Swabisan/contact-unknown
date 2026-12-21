/**
 * Proof that a change touched only comments: `npm run same-code -- <base> [<head>]`. Each code file that
 * differs between the base commit and the working tree (untracked files included), or the head commit
 * if one is given, is parsed at both, and any whose code differs, comments and layout aside, is named.
 * Exits 1 if any is.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

/** The files it compares, by extension. */
const CODE = /\.(ts|mts|cts|js|mjs|cjs)$/;
const USAGE = 'npm run same-code -- <base> [<head>]: commits, such as main or HEAD~3. Without a head, the working tree.';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

function fail(message) {
  console.error(message);
  process.exit(2);
}

/** The commit `name` names, or a refusal. */
function commit(name) {
  try {
    return git('rev-parse', '--verify', '--quiet', `${name}^{commit}`).trim();
  } catch {
    return fail(`same-code: "${name}" is not a commit.\n${USAGE}`);
  }
}

/**
 * Each code file that differs between `base` and `head` (null: the working tree, untracked files
 * included): its path at the base (null if new) and at the head (null if deleted).
 */
function changedFiles(base, head) {
  const fields = git('diff', '--name-status', '-M', '-z', base, ...(head ? [head] : []), '--').split('\0');
  const files = [];
  for (let i = 0; i < fields.length - 1; ) {
    const status = fields[i];
    if (status.startsWith('R') || status.startsWith('C')) {
      files.push({ then: fields[i + 1], now: fields[i + 2] });
      i += 3;
    } else {
      files.push({ then: status === 'A' ? null : fields[i + 1], now: status === 'D' ? null : fields[i + 1] });
      i += 2;
    }
  }
  if (!head) for (const now of git('ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)) files.push({ then: null, now });
  return files.filter(({ then, now }) => CODE.test(now ?? then));
}

const [base, head] = process.argv.slice(2);
if (!base || process.argv.length > 4) fail(USAGE);
const baseCommit = commit(base);
const headCommit = head === undefined ? null : commit(head);
const { module } = await runnerImport(fileURLToPath(new URL('./same-code-tree.ts', import.meta.url)), { root, configFile: false, logLevel: 'error' });

const atHead = (path) => (headCommit ? git('show', `${headCommit}:${path}`) : readFileSync(join(root, path), 'utf8'));

/** Why a file's code differs, or null when only its comments and layout do. */
function difference({ then, now }) {
  if (!then) return 'new';
  if (!now) return 'deleted';
  try {
    return module.sameCode(now, git('show', `${baseCommit}:${then}`), atHead(now)) ? null : 'code differs';
  } catch (err) {
    return `does not parse: ${err.message.split('\n')[0]}`;
  }
}

const files = changedFiles(baseCommit, headCommit);
const differ = files.map((file) => ({ ...file, why: difference(file) })).filter((f) => f.why);
for (const { then, now, why } of differ) console.log(`${then && now && then !== now ? `${then} → ${now}` : (now ?? then)}: ${why}`);
const against = `${base}${head ? `..${head}` : ''}`;
if (differ.length) console.log(`${differ.length} of ${files.length} changed code files since ${against} differ in code.`);
else console.log(`${files.length} changed code files since ${against}: comments and layout only.`);
process.exit(differ.length ? 1 : 0);

#!/usr/bin/python3 -I
"""slice-worktrees: a Claude Code PostToolUse hook that makes and removes slice worktrees.

slices/README.md ("The worktree hook") has the protocol this serves. A session on a repo's main
checkout runs `npm run slice:start` or `slice:merge`. Its sandbox mounts the git folder's worktrees/
read-only, so the script commits the slice's new status and leaves the worktree to this hook, which
runs after the Bash call, outside the sandbox, and brings every slice in line with its status as
committed on HEAD:

  building  its worktree, .worktrees/NN-slug on branch slice/NN-slug, exists
  merged    its worktree and branch are gone, unless that would lose anything

Any other status, dropped included, is left to the owner.

It runs unsandboxed on a session's say-so, so it trusts nothing a session can write beyond a slice
number and a filename:
  - names come only from filenames in `git ls-tree HEAD slices/`, never from a slice's header;
  - it refuses a .worktrees, or a worktree folder, that is a symlink or resolves outside the repo;
  - it changes things only with `git worktree add`, `git worktree remove` and `git branch -d`. It
    checks a worktree itself before removing it, from the main repository, since git's own check
    would run git with the worktree's git files, which its builder can write. It passes --force only
    once that check finds nothing in the worktree but empty sandbox placeholders;
  - git runs from /usr/bin with a fixed environment: no system or global config, no hooks, no
    fsmonitor, and only in a repo whose own config holds plain settings (SAFE_CONFIG);
  - it never runs npm or any code from the repo.

It appends each action and refusal to ~/.local/state/slice-worktrees.log. What it did reaches
Claude as additionalContext; a refusal or failure reaches Claude through exit 2 and stderr.

  --open   also ask VS Code (`code --new-window`) to open each worktree it makes.

Standard library only, for the system Python: the installed copy runs where no project tooling does.
"""
import fcntl
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path

GIT = '/usr/bin/git'
GIT_TIMEOUT = 30  # seconds, per git command; the hook's own timeout is set where it is registered

# The Bash calls it acts on: npm run slice:start|merge, or scripts/slice.mjs start|merge.
TRIGGER = re.compile(r'\bslice:(?:start|merge)\b|\bslice\.mjs["\']?\s+(?:start|merge)\b')
SLICE_FILE = re.compile(r'^\d{2}-[a-z0-9-]+\.md$')

# The repo config keys git may hold here: plain settings that make no git command run a program.
# Any other key (core.fsmonitor, filter.*, include.*, core.worktree...) and the hook does nothing.
SAFE_CONFIG = re.compile(
    r'^(?:core\.(?:repositoryformatversion|filemode|bare|logallrefupdates|ignorecase|precomposeunicode'
    r'|symlinks|autocrlf|safecrlf|eol|quotepath|abbrev|compression|checkstat|trustctime)'
    r'|extensions\.objectformat'
    r'|remote\..+\.(?:url|pushurl|fetch|push|tagopt|prune|mirror)'
    r'|branch\..+\.(?:remote|pushremote|merge|rebase|description)'
    r'|user\.(?:name|email)|init\.defaultbranch|pull\.(?:rebase|ff)|push\.(?:default|autosetupremote)'
    r'|fetch\.prune|rebase\.(?:autostash|autosquash|updaterefs)|merge\.ff|rerere\.enabled|color\.ui)$'
)

# git's whole environment: nothing inherited.
GIT_ENV = {
    'PATH': '/usr/bin:/bin',
    'HOME': str(Path.home()),
    'LC_ALL': 'C',
    'GIT_CONFIG_NOSYSTEM': '1',
    'GIT_CONFIG_GLOBAL': '/dev/null',
    'GIT_ATTR_NOSYSTEM': '1',
    'GIT_TERMINAL_PROMPT': '0',
    'GIT_OPTIONAL_LOCKS': '0',
    'GIT_PAGER': 'cat',
}
GIT_OVERRIDES = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false']

STATE = Path.home() / '.local' / 'state'
LOG = STATE / 'slice-worktrees.log'
LOCK = STATE / 'slice-worktrees.lock'


class Refused(Exception):
    """A step the hook won't take, or one git failed: logged, and reported to Claude."""

    def __init__(self, reason, command=None):
        super().__init__(reason)
        self.command = command


def main(argv):
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    if not isinstance(event, dict) or event.get('tool_name', 'Bash') != 'Bash':
        return 0
    tool_input = event.get('tool_input')
    command = tool_input.get('command') if isinstance(tool_input, dict) else None
    if not isinstance(command, str) or not TRIGGER.search(command):
        return 0
    root = main_checkout(event.get('cwd'))
    if root is None:
        return 0

    hook = Hook(root, open_windows='--open' in argv)
    try:
        STATE.mkdir(parents=True, exist_ok=True)
        with open(LOCK, 'w') as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)  # two slice commands at once: the second waits, then finds little to do
            hook.run()
    except Exception as err:  # a bug in the hook: say so rather than fail without a word
        hook.problems.append(f'the hook itself failed: {err!r}')
        hook.log('-', '-', f'crashed: {err!r}')
    return hook.report()


def main_checkout(cwd):
    """The repo's main checkout holding cwd, if it has slices/: the folder whose .git is a folder.

    None in a linked worktree (its .git is a file), outside any repo, and in a repo without slices/.
    """
    if not isinstance(cwd, str) or not os.path.isabs(cwd):
        return None
    here = Path(os.path.realpath(cwd))
    for folder in (here, *here.parents):
        dot_git = folder / '.git'
        if os.path.lexists(dot_git):
            if dot_git.is_symlink() or not dot_git.is_dir():
                return None
            return folder if (folder / 'slices').is_dir() else None
    return None


def status_of(text):
    """A slice file's status: its header is `key: value` lines between two '---' lines. Draft if none."""
    head = re.match(r'---\n(.*?)\n---\n', text, re.S)
    for line in head.group(1).split('\n') if head else ():
        key, colon, value = line.partition(':')
        if colon and key.strip() == 'status':
            return value.strip()
    return 'draft'


def is_empty(path):
    """An empty file, or a folder of empty things: what the sandbox leaves where it mounted a placeholder.

    Inside a sandbox a placeholder file shows as /dev/null, a character device that no session could
    make itself (that takes mknod's privilege), so an empty one counts too.
    """
    try:
        info = os.lstat(path)
        if stat.S_ISREG(info.st_mode) or stat.S_ISCHR(info.st_mode):
            return info.st_size == 0
        if stat.S_ISDIR(info.st_mode):
            return all(is_empty(os.path.join(path, name)) for name in os.listdir(path))
        return False  # a symlink, a socket...: not a placeholder
    except FileNotFoundError:
        return True  # gone already, so nothing to lose


def one_line(text, limit=400):
    text = ' '.join(str(text).split())
    return text if len(text) <= limit else text[: limit - 3] + '...'


class Hook:
    def __init__(self, root, open_windows=False):
        self.root = root  # the main checkout, its real path
        self.git_dir = root / '.git'
        self.worktrees = root / '.worktrees'
        self.open_windows = open_windows
        self.done = []  # what it did, for Claude
        self.problems = []  # what it refused or failed to do

    # Bringing slices in line

    def run(self):
        try:
            self.check_config()
            slices = list(self.slices())
        except Refused as err:
            self.refuse('-', err)
            return
        for name, status in slices:
            try:
                if status == 'building':
                    self.make(name)
                elif status == 'merged':
                    self.remove(name)
            except Refused as err:
                self.refuse(name, err)

    def check_config(self):
        """Refuse a repo whose own config could make git run a program: core.fsmonitor, a filter, an include..."""
        listing = self.git('config', '--list', '--local', '--name-only', '-z').stdout
        names = {name for name in listing.decode('utf-8', 'replace').split('\0') if name}
        unsafe = sorted(name for name in names if not SAFE_CONFIG.match(name))
        if unsafe:
            raise Refused(
                f'.git/config sets {", ".join(unsafe)}. The hook runs git only in a repo whose config '
                'holds plain settings (SAFE_CONFIG in the hook), since a session could have written it.'
            )

    def slices(self):
        """(name, status) for each slice file committed on HEAD. A name comes from its filename alone."""
        listing = self.git('ls-tree', '-z', 'HEAD', '--', 'slices/').stdout.decode('utf-8', 'surrogateescape')
        for entry in filter(None, listing.split('\0')):
            info, _, path = entry.partition('\t')
            mode, kind, oid = info.split()
            filename = path.removeprefix('slices/')
            if not filename[:1].isdigit():
                continue  # the README and other notes
            if kind != 'blob' or mode not in ('100644', '100755') or not SLICE_FILE.match(filename):
                self.refuse(repr(filename), Refused(
                    f'slices/{filename!r} is not a slice file (a plain file named NN-lowercase-words.md); skipped'
                ))
                continue
            yield filename[: -len('.md')], status_of(self.git('cat-file', 'blob', oid).stdout.decode('utf-8', 'replace'))

    def make(self, name):
        """A building slice: make its worktree, on its branch (new, from HEAD, if it has none yet)."""
        rel, target, branch = f'.worktrees/{name}', self.worktrees / name, f'slice/{name}'
        self.check_folder(name, 'git worktree add')
        if os.path.lexists(target):
            if self.registered(target) is None:
                raise Refused(f'{rel} exists but is not a worktree of this repo; left for the owner', 'git worktree add')
            return  # in line already
        if self.has_branch(branch):
            self.act(name, 'worktree', 'add', '--quiet', str(target), branch)
            self.done.append(f'made the worktree {rel} on its existing branch {branch}')
        else:
            self.act(name, 'worktree', 'add', '--quiet', '-b', branch, str(target), 'HEAD')
            self.done.append(f'made the worktree {rel} on a new branch {branch}, from HEAD')
        self.check_folder(name, 'git worktree add')  # still a plain folder in the repo
        if self.open_windows:
            self.open_window(name, target)

    def remove(self, name):
        """A merged slice: remove its worktree and branch, if the branch is merged and nothing would be lost."""
        rel, target, branch = f'.worktrees/{name}', self.worktrees / name, f'slice/{name}'
        entry = self.registered(target)
        has_branch = self.has_branch(branch)
        if entry is None and not os.path.lexists(target) and not has_branch:
            return  # in line already
        self.check_folder(name, 'git worktree remove')
        if has_branch and self.git('merge-base', '--is-ancestor', f'refs/heads/{branch}', 'HEAD', ok=(0, 1)).returncode:
            raise Refused(f'slices/{name}.md says merged, but {branch} is not merged into HEAD; left in place', 'git branch -d')
        if entry is None and os.path.lexists(target):
            raise Refused(f'{rel} exists but is not a worktree of this repo; left for the owner', 'git worktree remove')
        if entry is not None:
            if os.path.lexists(target):
                self.check_nothing_lost(name, target, entry)
                self.act(name, 'worktree', 'remove', '--force', str(target))
            else:
                self.act(name, 'worktree', 'remove', str(target))  # its folder is gone: git forgets it
            self.done.append(f'removed the worktree {rel}')
        if has_branch:
            self.act(name, 'branch', '--quiet', '-d', branch)
            self.done.append(f'deleted the branch {branch}')

    # Checks

    def check_folder(self, name, command):
        """Refuse a .worktrees, or a worktree folder, that is a symlink or lies outside the repo."""
        rel, target = f'.worktrees/{name}', self.worktrees / name
        for path, shown in ((self.worktrees, '.worktrees'), (target, rel)):
            if path.is_symlink():
                raise Refused(f'{shown} is a symlink, to {os.readlink(path)}; left for the owner', command)
            if os.path.lexists(path) and not path.is_dir():
                raise Refused(f'{shown} is not a folder; left for the owner', command)
        if os.path.realpath(target) != str(target):
            raise Refused(f'{rel} resolves to {os.path.realpath(target)}, outside the repo; left for the owner', command)

    def check_nothing_lost(self, name, target, entry):
        """Refuse unless removing the worktree loses nothing: its files match its branch, and nothing
        untracked is there but empty placeholders. Ignored files (node_modules, dist) go with it, as
        with git's own check.

        The check runs from the main repository with a fresh index read from the branch, so git never
        reads the worktree's own git files (HEAD, index, commondir...), which its builder can write.
        """
        rel, branch = f'.worktrees/{name}', f'refs/heads/slice/{name}'
        command = 'git worktree remove'
        if entry.get('branch') != branch:
            checked_out = entry.get('branch', 'a detached HEAD')
            raise Refused(f'{rel} has {checked_out} checked out, not {branch}; left for the owner', command)
        if 'locked' in entry:
            raise Refused(f'{rel} is locked; left for the owner', command)
        with tempfile.TemporaryDirectory(prefix='slice-worktrees-') as scratch:
            env = {'GIT_INDEX_FILE': os.path.join(scratch, 'index')}
            tree = [f'--git-dir={self.git_dir}', f'--work-tree={target}']
            self.git('read-tree', branch, env=env)
            if self.git(*tree, 'diff', '--quiet', '--', env=env, ok=(0, 1)).returncode:
                raise Refused(f'{rel} has changes not on {branch}; left for the owner', command)
            listing = self.git(*tree, 'ls-files', '-z', '--others', '--exclude-standard', '--directory', env=env).stdout
        untracked = [path for path in listing.decode('utf-8', 'surrogateescape').split('\0') if path]
        kept = [path for path in untracked if not is_empty(target / path)]
        if kept:
            shown = ', '.join(kept[:10]) + (f' and {len(kept) - 10} more' if len(kept) > 10 else '')
            raise Refused(f'{rel} holds untracked files ({shown}); left for the owner', command)

    def registered(self, target):
        """git's entry for the worktree at target, from `git worktree list`: None if it has none.

        Refuses when another entry's path ends in target's, since git also matches a worktree by suffix.
        """
        listing = self.git('worktree', 'list', '--porcelain', '-z').stdout.decode('utf-8', 'surrogateescape')
        found = None
        for block in filter(None, listing.split('\0\0')):
            fields = dict(line.partition(' ')[::2] for line in block.split('\0') if line)
            path = fields.get('worktree', '')
            if path == str(target):
                found = fields
            elif path.endswith(str(target)):
                raise Refused(f'a worktree registered at {path} looks like {target}; left for the owner')
        return found

    def has_branch(self, branch):
        return self.git('show-ref', '--verify', '--quiet', f'refs/heads/{branch}', ok=(0, 1)).returncode == 0

    # Running things

    def git(self, *args, env=None, ok=(0,)):
        """Run git in the main checkout, in its fixed environment. Raises Refused on an exit code outside ok."""
        shown = self.shown(args)
        try:
            done = subprocess.run(
                [GIT, *GIT_OVERRIDES, *args], cwd=self.root, env={**GIT_ENV, **(env or {})},
                stdin=subprocess.DEVNULL, capture_output=True, timeout=GIT_TIMEOUT,
            )
        except (OSError, subprocess.TimeoutExpired) as err:
            raise Refused(f'`{shown}` failed: {err}', shown)
        if done.returncode not in ok:
            reason = one_line(done.stderr.decode('utf-8', 'replace')) or f'exit {done.returncode}'
            raise Refused(f'`{shown}` failed: {reason}', shown)
        return done

    def act(self, name, *args):
        """Run a git command that changes something, and log it."""
        self.git(*args)
        self.log(name, self.shown(args), 'ok')

    def open_window(self, name, target):
        """--open: ask VS Code for a new window on the worktree. A failure is only a note: the folder is named anyway."""
        code = shutil.which('code')
        if code is None:
            self.done.append('found no `code` command to open it with')
            return
        try:
            opened = subprocess.run(
                [code, '--new-window', str(target)], stdin=subprocess.DEVNULL, capture_output=True, timeout=GIT_TIMEOUT
            )
            result = 'ok' if opened.returncode == 0 else f'exit {opened.returncode}: {one_line(opened.stderr.decode("utf-8", "replace"))}'
        except (OSError, subprocess.TimeoutExpired) as err:
            result = f'failed: {err}'
        self.log(name, f'code --new-window .worktrees/{name}', result)
        self.done.append(f'asked VS Code to open it in a new window ({result})')

    def shown(self, args):
        """A git command as the log shows it, with paths relative to the repo."""
        prefix = str(self.root) + os.sep
        return 'git ' + ' '.join(arg.replace(prefix, '') for arg in map(str, args))

    # Reporting

    def refuse(self, name, err):
        self.problems.append(str(err))
        self.log(name, err.command or '-', f'refused: {err}')

    def log(self, name, command, result):
        fields = (time.strftime('%Y-%m-%dT%H:%M:%S%z'), str(self.root), name, command, result)
        try:
            STATE.mkdir(parents=True, exist_ok=True)
            with open(LOG, 'a', encoding='utf-8') as log:
                log.write('\t'.join(one_line(field, 1000) for field in fields) + '\n')
        except OSError as err:
            self.problems.append(f'could not write {LOG}: {err}')

    def report(self):
        if self.problems:
            lines = [f'- did: {line}' for line in self.done] + [f'- {line}' for line in self.problems]
            print('slice-worktrees hook (runs outside the sandbox):', *lines,
                  'Whatever it refused is as it was. Running the same slice command in a terminal on the '
                  'main checkout finishes it, or the owner sorts it out by hand.', sep='\n', file=sys.stderr)
            return 2
        if self.done:
            context = 'slice-worktrees hook (runs outside the sandbox): ' + '; '.join(self.done) + '.'
            print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PostToolUse', 'additionalContext': context}}))
        return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

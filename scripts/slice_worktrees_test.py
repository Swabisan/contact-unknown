"""Tests for the slice-worktrees hook (scripts/slice-worktrees.py): `npm run slice:test`.

Each test builds a throwaway repo with slices/ committed, runs the hook the way Claude Code does
(event JSON on stdin, through its own #! line) with HOME in a temp folder for its log, and looks at
what it did. Standard library only, like the hook.
"""
import json
import os
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

HOOK = Path(__file__).resolve().with_name('slice-worktrees.py')
GIT_ENV = {
    'PATH': '/usr/bin:/bin',
    'GIT_CONFIG_NOSYSTEM': '1',
    'GIT_CONFIG_GLOBAL': '/dev/null',
    'GIT_AUTHOR_NAME': 'Test',
    'GIT_AUTHOR_EMAIL': 'test@example.com',
    'GIT_COMMITTER_NAME': 'Test',
    'GIT_COMMITTER_EMAIL': 'test@example.com',
}
NAME = '05-thing'


def slice_file(status, header=''):
    return f'---\nstatus: {status}\n{header}---\n# A thing the owner can do\n'


class HookTest(unittest.TestCase):
    def setUp(self):
        # A space in every path, as git's porcelain output and the hook's parsing must allow.
        self.tmp = Path(tempfile.mkdtemp(prefix='slice hook test-')).resolve()
        self.addCleanup(shutil.rmtree, self.tmp)
        self.home = self.tmp / 'home'
        self.home.mkdir()
        self.outside = self.tmp / 'outside'
        self.outside.mkdir()
        self.repo = self.tmp / 'repo'
        self.git('init', '--quiet', '-b', 'main', str(self.repo), cwd=self.tmp)
        self.write('.gitignore', '.worktrees/\nnode_modules/\n')
        self.write('slices/README.md', 'The protocol.\n')
        self.commit('Start')
        self.worktree = self.repo / '.worktrees' / NAME

    # Helpers

    def git(self, *args, cwd=None):
        return subprocess.run(['git', *args], cwd=cwd or self.repo, env=GIT_ENV, check=True,
                              capture_output=True, text=True).stdout

    def write(self, rel, text, root=None):
        path = (root or self.repo) / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)

    def commit(self, message, cwd=None):
        self.git('add', '--all', cwd=cwd)
        self.git('commit', '--quiet', '-m', message, cwd=cwd)

    def set_status(self, status, name=NAME, header=''):
        self.write(f'slices/{name}.md', slice_file(status, header))
        self.commit(f'{name}: {status}')

    def started(self):
        """A building slice with its worktree, and a commit on its branch."""
        self.set_status('building')
        self.git('worktree', 'add', '--quiet', '-b', f'slice/{NAME}', str(self.worktree))
        self.write('feature.txt', 'built\n', root=self.worktree)
        self.commit('Build it', cwd=self.worktree)

    def merged(self):
        """started(), fast-forwarded into main and marked merged, as slice:merge leaves it."""
        self.started()
        self.git('merge', '--quiet', '--ff-only', f'slice/{NAME}')
        self.set_status('merged')

    def hook(self, command=f'npm run slice:start -- {NAME[:2]}', cwd=None, args=(), path='/usr/bin:/bin'):
        event = {
            'session_id': 'test', 'hook_event_name': 'PostToolUse', 'tool_name': 'Bash',
            'cwd': str(cwd or self.repo), 'tool_input': {'command': command},
            'tool_response': {'stdout': '', 'stderr': '', 'interrupted': False},
        }
        return subprocess.run([str(HOOK), *args], input=json.dumps(event), capture_output=True, text=True,
                              env={'HOME': str(self.home), 'PATH': path}, timeout=60)

    def branches(self):
        return self.git('branch', '--list', '--format=%(refname:short)').split()

    def log(self):
        path = self.home / '.local' / 'state' / 'slice-worktrees.log'
        return path.read_text() if path.exists() else ''

    def assert_silent(self, done):
        self.assertEqual((done.returncode, done.stdout, done.stderr), (0, '', ''))

    def assert_refused(self, done, *words):
        self.assertEqual(done.returncode, 2, done.stderr)
        self.assertEqual(done.stdout, '')
        for word in words:
            self.assertIn(word, done.stderr)
        self.assertIn('refused', self.log())

    # Making a worktree

    def test_building_slice_gets_its_worktree(self):
        self.set_status('building')
        done = self.hook()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(self.git('branch', '--show-current', cwd=self.worktree).strip(), f'slice/{NAME}')
        self.assertTrue((self.worktree / 'slices' / f'{NAME}.md').exists())
        context = json.loads(done.stdout)['hookSpecificOutput']
        self.assertEqual(context['hookEventName'], 'PostToolUse')
        self.assertIn(f'.worktrees/{NAME}', context['additionalContext'])
        when, repo, name, command, result = self.log().splitlines()[0].split('\t')
        self.assertEqual((repo, name, result), (str(self.repo), NAME, 'ok'))
        self.assertTrue(command.startswith('git worktree add'))

    def test_a_second_run_finds_nothing_to_do(self):
        self.set_status('building')
        self.hook()
        self.assert_silent(self.hook())

    def test_draft_slice_gets_nothing(self):
        self.set_status('draft')
        self.assert_silent(self.hook())
        self.assertFalse((self.repo / '.worktrees').exists())
        self.assertEqual(self.branches(), ['main'])

    def test_building_slice_reuses_its_branch(self):
        self.started()
        self.git('worktree', 'remove', str(self.worktree))
        done = self.hook()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertTrue((self.worktree / 'feature.txt').exists())

    def test_names_come_from_the_filename_not_the_header(self):
        self.set_status('building', header='branch: main\nworktree: ../outside/escaped\n')
        done = self.hook()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertTrue(self.worktree.is_dir())
        self.assertEqual(list(self.outside.iterdir()), [])

    def test_repo_hooks_never_run(self):
        marker = self.tmp / 'post-checkout-ran'
        hook = self.repo / '.git' / 'hooks' / 'post-checkout'
        hook.write_text(f'#!/bin/sh\ntouch "{marker}"\n')
        hook.chmod(0o755)
        self.set_status('building')
        self.assertEqual(self.hook().returncode, 0)
        self.assertTrue(self.worktree.is_dir())
        self.assertFalse(marker.exists())
        self.git('worktree', 'add', '--quiet', '--detach', str(self.tmp / 'control'))
        self.assertTrue(marker.exists(), 'control: plain git runs the post-checkout hook')

    def test_open_asks_vs_code_for_a_window(self):
        bin_dir = self.tmp / 'bin'
        bin_dir.mkdir()
        calls = self.tmp / 'code-calls'
        fake = bin_dir / 'code'
        fake.write_text(f'#!/bin/sh\necho "$@" >> "{calls}"\n')
        fake.chmod(0o755)
        self.set_status('building')
        done = self.hook(args=['--open'], path=f'{bin_dir}:/usr/bin:/bin')
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(calls.read_text(), f'--new-window {self.worktree}\n')

    # Removing a worktree

    def test_merged_slice_loses_its_worktree_and_branch(self):
        self.merged()
        (self.worktree / '.bashrc').write_text('')  # the sandbox's empty placeholders
        (self.worktree / '.vscode').mkdir()
        (self.worktree / 'node_modules' / 'x').mkdir(parents=True)  # ignored, so it goes too
        done = self.hook(f'npm run slice:merge -- {NAME[:2]}')
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertFalse(self.worktree.exists())
        self.assertEqual(self.branches(), ['main'])
        self.assertIn('removed the worktree', json.loads(done.stdout)['hookSpecificOutput']['additionalContext'])

    def test_merged_slice_whose_folder_is_gone_is_unregistered(self):
        self.merged()
        shutil.rmtree(self.worktree)
        done = self.hook(f'npm run slice:merge -- {NAME[:2]}')
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertNotIn(str(self.worktree), self.git('worktree', 'list'))
        self.assertEqual(self.branches(), ['main'])

    def test_merged_slice_with_untracked_files_is_kept(self):
        self.merged()
        (self.worktree / 'notes.txt').write_text('worth keeping\n')
        self.assert_refused(self.hook(f'npm run slice:merge -- {NAME[:2]}'), 'notes.txt')
        self.assertTrue((self.worktree / 'notes.txt').exists())
        self.assertIn(f'slice/{NAME}', self.branches())

    def test_merged_slice_with_uncommitted_changes_is_kept(self):
        self.merged()
        (self.worktree / 'feature.txt').write_text('changed since\n')
        self.assert_refused(self.hook(f'npm run slice:merge -- {NAME[:2]}'), 'changes')
        self.assertEqual((self.worktree / 'feature.txt').read_text(), 'changed since\n')

    def test_merged_status_on_an_unmerged_branch_is_refused(self):
        self.started()
        self.set_status('merged')  # but main never took the branch
        self.assert_refused(self.hook(f'npm run slice:merge -- {NAME[:2]}'), 'not merged into HEAD')
        self.assertTrue(self.worktree.is_dir())
        self.assertIn(f'slice/{NAME}', self.branches())

    # Refusals

    def test_symlinked_worktrees_folder_is_refused(self):
        (self.repo / '.worktrees').symlink_to(self.outside)
        self.set_status('building')
        self.assert_refused(self.hook(), '.worktrees is a symlink')
        self.assertEqual(list(self.outside.iterdir()), [])
        self.assertEqual(self.branches(), ['main'])

    def test_worktree_folder_linked_out_of_the_repo_is_refused(self):
        (self.repo / '.worktrees').mkdir()
        self.worktree.symlink_to(self.outside)
        self.set_status('building')
        self.assert_refused(self.hook(), f'.worktrees/{NAME} is a symlink')
        self.assertEqual(list(self.outside.iterdir()), [])

    def test_merged_worktree_swapped_for_a_link_out_of_the_repo_is_refused(self):
        self.merged()
        self.write('keep.txt', 'not the hook\'s to delete\n', root=self.outside)
        shutil.rmtree(self.worktree)
        self.worktree.symlink_to(self.outside)
        self.assert_refused(self.hook(f'npm run slice:merge -- {NAME[:2]}'), 'symlink')
        self.assertTrue((self.outside / 'keep.txt').exists())

    def test_bad_filename_is_refused(self):
        self.write('slices/05-Bad_Name.md', slice_file('building'))
        self.commit('A slice with a bad name')
        self.assert_refused(self.hook(), '05-Bad_Name.md')
        self.assertFalse((self.repo / '.worktrees').exists())
        self.assertEqual(self.branches(), ['main'])

    def test_config_that_could_run_a_program_is_refused(self):
        marker = self.tmp / 'config-ran'
        self.write('.gitattributes', '* filter=evil\n')
        self.set_status('building')
        self.git('config', 'core.fsmonitor', f'touch "{marker}"')  # after the commits, or the test's own git runs it
        self.git('config', 'filter.evil.smudge', f'touch "{marker}"; cat')
        self.assert_refused(self.hook(), 'core.fsmonitor', 'filter.evil.smudge')
        self.assertFalse(self.worktree.exists())
        self.assertFalse(marker.exists())

    # When it stays out of the way

    def test_other_commands_are_ignored(self):
        self.set_status('building')
        for command in ('ls -la', 'npm run slice:list', 'git status'):
            self.assert_silent(self.hook(command))
        self.assertFalse((self.repo / '.worktrees').exists())
        self.assertEqual(self.log(), '')

    def test_builder_sessions_are_ignored(self):
        self.started()
        self.set_status('merged')
        self.assert_silent(self.hook(f'npm run slice:merge -- {NAME[:2]}', cwd=self.worktree))
        self.assertTrue(self.worktree.is_dir())

    def test_repos_without_slices_are_ignored(self):
        other = self.tmp / 'other'
        self.git('init', '--quiet', str(other), cwd=self.tmp)
        self.assert_silent(self.hook(cwd=other))
        self.assertEqual(self.log(), '')

    def test_the_trigger_covers_each_way_to_run_the_script(self):
        self.set_status('building')
        for command in ('npm run slice:merge -- 05', 'node scripts/slice.mjs start 05', 'cd x && node ./scripts/slice.mjs merge 5'):
            done = self.hook(command)
            self.assertEqual(done.returncode, 0, done.stderr)
            self.assertTrue(self.worktree.is_dir(), command)
            self.git('worktree', 'remove', str(self.worktree))
            self.git('branch', '--quiet', '-D', f'slice/{NAME}')


if __name__ == '__main__':
    unittest.main()

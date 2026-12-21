import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { configDefaults } from 'vitest/config';

/** A module that writes the dev panel's edits into a file's source. */
type SourceEditor = { applyEdits: (src: string, edits: unknown[]) => string };

/**
 * Dev server only: the dev panel posts its edits to `route` as JSON, and `editor`'s applyEdits writes
 * them into `file`. Vite then reloads the page with the new file. The dev server loads the editor
 * itself, so the config imports nothing from src/ and saving a file never restarts the server.
 */
function saveEdits(route: string, file: string, editor: string): Plugin {
  return {
    name: `save-${basename(file, '.ts')}`,
    apply: 'serve',
    configureServer(server) {
      const path = resolve(server.config.root, file);
      server.middlewares.use(route, (req, res) => {
        const reply = (status: number, body: object) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        // JSON only, so a page on another site cannot post here without a CORS check.
        if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) {
          return reply(405, { error: 'POST JSON only' });
        }
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', async () => {
          try {
            const { edits } = JSON.parse(body) as { edits: unknown[] };
            const { applyEdits } = (await server.ssrLoadModule(editor)) as SourceEditor;
            writeFileSync(path, applyEdits(readFileSync(path, 'utf8'), edits));
            reply(200, { saved: edits.length });
          } catch (err) {
            reply(400, { error: (err as Error).message });
          }
        });
      });
    },
  };
}

// This checkout's folder: the main checkout, or a slice's worktree in .worktrees/NN-slug (slices/README.md).
const root = dirname(fileURLToPath(import.meta.url));

/**
 * The dev server's port. The main checkout keeps Vite's default, 5173; slice NN's worktree
 * serves on 5173 + NN and fails rather than take another, so builders and main never collide.
 * Tooling, not gameplay, so it stays out of tuning.ts.
 */
function devPort(): { port?: number; strictPort?: boolean } {
  const slice = basename(root).match(/^(\d{2})-/);
  if (basename(dirname(root)) !== '.worktrees' || !slice) return {};
  return { port: 5173 + Number(slice[1]), strictPort: true };
}

export default defineConfig(({ isSsrBuild }) => ({
  // Relative asset paths, so the build works from an itch.io subfolder.
  base: './',
  plugins: [
    saveEdits('/__dev/tuning', 'src/data/tuning.ts', '/src/dev/tuningSource.ts'),
    saveEdits('/__dev/text', 'src/data/text.ts', '/src/dev/textSource.ts'),
  ],
  // Slice worktrees live in .worktrees/ (slices/README.md): main's dev server and tests leave them alone.
  // Only this checkout's own .worktrees/: a worktree's path runs through main's, and a glob would ignore every file in it.
  server: { ...devPort(), watch: { ignored: [(path: string) => path.startsWith(resolve(root, '.worktrees') + sep)] } },
  test: { exclude: [...configDefaults.exclude, '.worktrees/**'] },
  // The ghost server (`npm run build:server`, src/server/server.ts) is one .mjs file, so Node runs it as a module wherever it is copied:
  // ws, its one dependency, is bundled in.
  ssr: { noExternal: ['ws'] },
  // Each build ships its bundled libraries' licenses beside it, as licenses.md: Phaser's MIT notice with the game, ws's with the server.
  ...(isSsrBuild
    ? { build: { rolldownOptions: { output: { entryFileNames: '[name].mjs' } }, license: { fileName: 'licenses.md' } } }
    : { build: { license: { fileName: 'licenses.md' } } }),
}));

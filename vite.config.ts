import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { configDefaults } from 'vitest/config';
import { applyEdits } from './src/dev/tuningSource.ts';

/**
 * Dev server only: the dev panel posts its changed numbers here, and they are
 * written into src/data/tuning.ts. Vite then reloads the page with the new file.
 */
function saveTuning(): Plugin {
  return {
    name: 'save-tuning',
    apply: 'serve',
    configureServer(server) {
      const file = resolve(server.config.root, 'src/data/tuning.ts');
      server.middlewares.use('/__dev/tuning', (req, res) => {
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
        req.on('end', () => {
          try {
            const { edits } = JSON.parse(body) as { edits: { path: string; value: number }[] };
            writeFileSync(file, applyEdits(readFileSync(file, 'utf8'), edits));
            reply(200, { saved: edits.length });
          } catch (err) {
            reply(400, { error: (err as Error).message });
          }
        });
      });
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works from an itch.io subfolder.
  base: './',
  plugins: [saveTuning()],
  // Slice worktrees live in .worktrees/ (slices/README.md): main's dev server and tests leave them alone.
  server: { watch: { ignored: ['**/.worktrees/**'] } },
  test: { exclude: [...configDefaults.exclude, '.worktrees/**'] },
});

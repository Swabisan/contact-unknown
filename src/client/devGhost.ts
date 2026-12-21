/**
 * Under `npm run dev`, ?ghost hands a new run's first fight a ghost to meet for sure: one of the ghost
 * server's seed builds (?ghost=N picks the Nth, from 1), so a fight against a ghost opens with no server
 * running and no tuning change. Only code behind `import.meta.env.DEV` calls it, so the release build leaves it out.
 */
import type { GhostBuild } from '../rules/ghost';
import { seedGhosts } from '../server/seeds';

/** The seed build ?ghost asks for, or null without ?ghost. */
export function devGhost(): GhostBuild | null {
  const asked = new URLSearchParams(location.search).get('ghost');
  if (asked === null) return null;
  const seeds = seedGhosts();
  const n = Math.max(1, Math.floor(Number(asked) || 1));
  return seeds[(n - 1) % seeds.length];
}

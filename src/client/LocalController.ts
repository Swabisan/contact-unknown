/** The local player as a controller: each request waits until the screen answers it. */
import type { Controller } from '../rules/driver';
import type { Commit, PlayerView } from '../rules/types';

export interface Pending {
  view: PlayerView;
  resolve: (c: Commit) => void;
}

export class LocalController implements Controller {
  constructor(private ask: (p: Pending) => void) {}

  commit(view: PlayerView) {
    return new Promise<Commit>((resolve) => this.ask({ view, resolve }));
  }
}

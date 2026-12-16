/** The local player as a controller: each request waits until the screen answers it. */
import type { CommitAnswer, Controller } from '../rules/driver';
import type { PlayerView } from '../rules/types';

export interface Pending {
  view: PlayerView;
  resolve: (c: CommitAnswer) => void;
}

export class LocalController implements Controller {
  constructor(private ask: (p: Pending) => void) {}

  commit(view: PlayerView) {
    return new Promise<CommitAnswer>((resolve) => this.ask({ view, resolve }));
  }
}

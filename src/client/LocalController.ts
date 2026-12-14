/** The local player as a controller: each request waits until the screen answers it. */
import type { Controller } from '../rules/driver';
import type { Commit, Decision, FoldPayment, PlayerView } from '../rules/types';

export type Pending =
  | { kind: 'commit'; view: PlayerView; resolve: (c: Commit) => void }
  | { kind: 'decide'; view: PlayerView; resolve: (d: Decision) => void }
  | { kind: 'pay'; view: PlayerView; cost: number; resolve: (p: FoldPayment) => void };

export class LocalController implements Controller {
  constructor(private ask: (p: Pending) => void) {}

  commit(view: PlayerView) {
    return new Promise<Commit>((resolve) => this.ask({ kind: 'commit', view, resolve }));
  }

  decide(view: PlayerView) {
    return new Promise<Decision>((resolve) => this.ask({ kind: 'decide', view, resolve }));
  }

  pay(view: PlayerView, cost: number) {
    return new Promise<FoldPayment>((resolve) => this.ask({ kind: 'pay', view, cost, resolve }));
  }
}

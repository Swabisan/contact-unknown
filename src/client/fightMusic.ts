/**
 * The fight's music: the battle song's ambient bridge as a fight opens, turning to the battle
 * song once the fight heats up (MUSIC.heat), and staying there to the end of the fight.
 */
import { MUSIC } from '../data/tuning';
import type { PlayerView } from '../rules/types';
import type { Sfx } from './sfx';

export class FightMusic {
  private heated = false;

  constructor(private readonly sfx: Pick<Sfx, 'playMusic'>) {}

  /** A fight opens on the bridge. */
  start() {
    this.heated = false;
    this.sfx.playMusic('bridge');
  }

  /** The fight heats up: its music turns from the bridge to the battle song, once. */
  heatUp() {
    if (this.heated) return;
    this.heated = true;
    this.sfx.playMusic('battle', MUSIC.heat.fadeMs);
  }
}

/**
 * Shots in flight at you worth MUSIC.heat.incomingShare of your hull, or their revealed hand able to
 * take MUSIC.heat.threatShare of it this turn.
 */
export function underThreat(view: PlayerView): boolean {
  const incoming = view.incoming.reduce((sum, shot) => sum + shot.damage, 0);
  if (view.incoming.length > 0 && incoming >= MUSIC.heat.incomingShare * view.me.hp) return true;
  return view.enemy.threat !== null && view.enemy.threat >= MUSIC.heat.threatShare * view.me.hp;
}

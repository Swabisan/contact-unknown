import { describe, expect, it } from 'vitest';
import { MUSIC } from '../src/data/tuning';
import type { PlayerView } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { FightMusic, underThreat } from '../src/client/fightMusic';
import { encounter } from './fixtures';

const HP = 20;
const base = viewFor(encounter(1, { hp: HP }), 0);
const view = (incoming: number[], threat: number | null): PlayerView => ({
  ...base,
  incoming: incoming.map((damage) => ({ card: 'railgun', damage, landsIn: 1 })),
  enemy: { ...base.enemy, threat },
});

describe('the fight music', () => {
  it('heats up for shots in flight worth their share of your hull', () => {
    const enough = Math.max(1, Math.ceil(MUSIC.heat.incomingShare * HP));
    expect(underThreat(view([enough], null))).toBe(true);
    expect(underThreat(view([], null))).toBe(false);
  });

  it('heats up for a revealed hand that threatens its share of your hull', () => {
    const enough = Math.ceil(MUSIC.heat.threatShare * HP);
    expect(underThreat(view([], enough))).toBe(true);
    if (enough > 0) expect(underThreat(view([], enough - 1))).toBe(false);
    expect(underThreat(view([], null))).toBe(false);
  });

  it('opens on the bridge and turns to the battle song once a fight', () => {
    const played: string[] = [];
    const music = new FightMusic({ playMusic: (track) => void played.push(track) });
    music.start();
    music.heatUp();
    music.heatUp();
    expect(played).toEqual(['bridge', 'battle']);
    music.start();
    music.heatUp();
    expect(played).toEqual(['bridge', 'battle', 'bridge', 'battle']);
  });
});

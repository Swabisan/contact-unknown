/**
 * The jump to a fight with a live server: the hyperspace jump over the queue, landing by how the queue
 * ended, or the short jump with no queue when the server was down. The client is a fake here.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PVP, UI_TIMING, type HullClassId } from '../src/data/tuning';
import { loadCallsign } from '../src/client/bankedStore';
import type { EncounterData } from '../src/client/EncounterScene';
import { afterFight, titleScreen } from '../src/client/flow';
import type { HyperspaceData } from '../src/client/HyperspaceScene';
import type { JumpData } from '../src/client/JumpScene';
import type { QueueAnswer, RemoteFight } from '../src/client/pvp';
import type { ShipData } from '../src/client/ShipScene';
import type { TitleData } from '../src/client/TitleScene';
import type { Next } from '../src/client/ui';
import type { PvpEntry } from '../src/rules/pvp';
import { applyEnd, type Run } from '../src/rules/run';

const fake = vi.hoisted(() => ({
  on: true,
  up: null as boolean | null,
  checks: 0,
  entries: [] as unknown[],
  answer: { kind: 'none' } as unknown,
}));

vi.mock('../src/client/pvp', async (real) => {
  const mod = await real<typeof import('../src/client/pvp')>();
  const client = {
    get on() {
      return fake.on;
    },
    get up() {
      return fake.up;
    },
    check: () => void fake.checks++,
    queue: (entry: unknown) => {
      fake.entries.push(entry);
      return Promise.resolve(fake.answer);
    },
  };
  return { ...mod, pvp: client };
});

beforeEach(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  Object.assign(fake, { on: true, up: null, checks: 0, entries: [], answer: { kind: 'none' } });
});

function opens<T>(next: Next, key: Next['key']): T {
  expect(next.key).toBe(key);
  return next.data as T;
}

/** Launch a new run from the title in `hullClass`. */
function launch(hullClass: HullClassId = 'monitor'): Next {
  const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
  return ship.onLaunch(hullClass);
}

/** Play the jump's wait to its end: where it lands, and whether another player interdicted it. */
async function land(next: Next) {
  const jump = opens<HyperspaceData>(next, 'hyperspace');
  const { interdicted, next: after } = await jump.wait();
  return { interdicted, data: opens<EncounterData>(after(), 'encounter') };
}

describe('the jump to a fight with a live server', () => {
  it('sees whether the server is up ahead of each fight', () => {
    titleScreen();
    expect(fake.checks).toBe(1);
  });

  it('is the hyperspace jump in your ship, your deck to read and its ETA the queue’s wait, with your run in the queue behind it', async () => {
    const ship = opens<ShipData>(opens<TitleData>(titleScreen(), 'title').onStart(), 'ship');
    const deck = ship.choices.find((c) => c.build.hullClass === 'interdictor')!.build.cards;
    const jump = opens<HyperspaceData>(ship.onLaunch('interdictor'), 'hyperspace');
    expect(jump.hullClass).toBe('interdictor');
    expect(jump.deck).toEqual(deck);
    expect(jump.etaMs).toBe(PVP.waitMs);
    expect(fake.entries).toEqual([]); // the queue starts with the jump, not before
    await jump.wait();
    const entry = fake.entries[0] as PvpEntry;
    expect(entry).toMatchObject({ callsign: loadCallsign(), hullClass: 'interdictor', encounter: 1 });
  });

  it('is interdicted when the queue makes a match, and lands against that player', async () => {
    const fight = { side: 1 } as RemoteFight;
    fake.answer = { kind: 'match', fight } satisfies QueueAnswer;
    const { interdicted, data } = await land(launch());
    expect(interdicted).toBe(true);
    expect(data.remote).toBe(fight);
    expect(data.run?.status).toBe('jump');
  });

  it("lands in the run's own contact when nobody came, fought as a live fight; or as a local fight, when the server was lost on the way", async () => {
    for (const answer of [{ kind: 'none' }, { kind: 'offline' }] as QueueAnswer[]) {
      fake.answer = answer;
      const { interdicted, data } = await land(launch());
      expect(interdicted).toBe(false); // it arrives at its ETA
      expect(data.remote).toBeUndefined();
      expect(data.run?.encounter).toBe(0);
      if (answer.kind === 'offline') expect(data.live).toBeUndefined(); // a plain fight
      else expect(data.live).toBe(true); // a person's time, and the round timer
    }
  });

  it('is the short jump with no server, or one that was down at its last check: no queue, and it always arrives in a local fight', async () => {
    // A queue joined by mistake would find this match and interdict the jump.
    fake.answer = { kind: 'match', fight: { side: 1 } as RemoteFight } satisfies QueueAnswer;
    for (const [on, up] of [[true, false], [false, null]] as const) {
      Object.assign(fake, { on, up });
      const next = launch();
      expect(opens<HyperspaceData>(next, 'hyperspace').etaMs).toBe(UI_TIMING.jump.offlineEtaMs);
      const { interdicted, data } = await land(next);
      expect(interdicted).toBe(false);
      expect(data.remote).toBeUndefined();
      expect(data.live).toBeUndefined(); // a plain fight, with no round timer
      expect(data.run).toMatchObject({ status: 'jump', encounter: 0 });
    }
    expect(fake.entries).toEqual([]);
  });

  it("jumps through hyperspace from the jump screen too, with the run's hull and next encounter", async () => {
    fake.up = false;
    const first = (await land(launch('frigate'))).data.run as Run;
    // The fight ends with the enemy disengaging, 4 hull down; then the server is up again.
    const { run, outcome } = applyEnd({ ...first, status: 'fighting', encounter: 1 }, {
      result: { winner: 0, how: 'disengage', destroyed: [false, false], toll: [0, 2] },
      hp: first.hp - 4,
      enemyDeck: null,
    }, 0);
    fake.up = true;
    const jumpScreen = opens<JumpData>(afterFight(run, outcome, { enemy: { hullClass: 'corvette', pilot: null }, lastHit: null, mutual: false }), 'jump');
    await opens<HyperspaceData>(jumpScreen.onFightOn(), 'hyperspace').wait();
    expect(fake.entries[0]).toMatchObject({ hullClass: 'frigate', encounter: 2, hp: first.hp - 4 });
  });
});

/**
 * The forecast, held to resolveTurn itself, since every projected number on screen reads it: by hand for
 * each interaction, then at every prompt of AI fights with random drafts.
 */
import { describe, expect, it } from 'vitest';
import { CARDS, TUNING, type CardId } from '../src/data/tuning';
import { npcCaptain } from '../src/ai/captain';
import { firesAt, flightOf, launchDamage } from '../src/rules/cards';
import { runEncounter, type Controller } from '../src/rules/driver';
import { EMPTY_COMMIT, NO_TACKLE, applyCommits, newEncounter, resolveTurn, revealLevel, rollNpc, validateCommit, type Landed } from '../src/rules/encounter';
import { asItStands, forecast, type Forecast } from '../src/rules/forecast';
import { mulberry32, pick, type Rng } from '../src/rules/rng';
import { threatAt } from '../src/rules/threat';
import type { Commit, Encounter, Landing, NpcPilot, PlayerView, Shot, TackleEffect } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { ONE_BAND, commit, encounter, pinBands, pinMoveDodge } from './fixtures';

/** A shot of theirs (side 1) in flight, landing on turn `lands`. */
const incoming = (card: CardId, damage: number, lands = 1): Shot => ({ from: 1, card, damage, launched: 0, lands });
const outgoing = (card: CardId, damage: number, lands = 1): Shot => ({ from: 0, card, damage, launched: 0, lands });
const hit = (damage: number, blocked = 0, pinned = false): Landing => ({ stop: null, blocked, hull: damage - blocked, pinned });
const stopped = (stop: Landing['stop']): Landing => ({ stop, blocked: 0, hull: 0, pinned: false });
const tackle = (t: Partial<TackleEffect>): TackleEffect => ({ ...NO_TACKLE, ...t });

/** Your view of a hand-built encounter with these shots in flight, and the forecast of a draft. */
function setup(e: Encounter, shots: Shot[]) {
  e.shots = shots;
  const v = viewFor(e, 0);
  return { v, f: (draft: Partial<Commit>, what = {}) => forecast(v, commit(draft), what) };
}

describe('the forecast, by hand', () => {
  pinBands();
  pinMoveDodge();

  it('with nothing drafted, projects nothing: the band, no lock or shield, every landing shot in full', () => {
    const { v, f } = setup(encounter(1, { hand: ['railgun', 'deflector'] }), [incoming('railgun', 7), incoming('torpedo', 9, 2)]);
    const reveal = TUNING.reveal.byRange[1];
    expect(f({})).toEqual<Forecast>({ range: 1, why: null, lock: 0, shield: 0, incoming: [hit(7), null], outgoing: [], threat: null, refused: null, theirsRefused: null, held: false, reveal, atOnce: [] });
    expect(asItStands(v)).toEqual<Forecast>({ range: 1, why: null, lock: 0, shield: 0, incoming: [null, null], outgoing: [], threat: null, refused: null, theirsRefused: null, held: false, reveal: v.revealLevel, atOnce: [] });
  });

  it('a move dodges the hardest kinetic shot landing on you; with Evasive Roll, the Roll takes it and the move the next', () => {
    const { f } = setup(encounter(1, { hand: ['evasive'] }), [incoming('autocannon', 4), incoming('railgun', 7)]);
    expect(f({ thrust: -1 }).incoming).toEqual([hit(4), stopped('move')]);
    expect(f({ cards: [0] }).incoming).toEqual([hit(4), stopped('card')]);
    expect(f({ cards: [0], thrust: -1 }).incoming).toEqual([stopped('move'), stopped('card')]);
  });

  it('a move that goes nowhere dodges nothing', () => {
    const { f } = setup(encounter(0, {}), [incoming('railgun', 7)]);
    expect(f({ thrust: -1 }).incoming).toEqual([hit(7)]);
  });

  it('Tackle on you pins the move, so the shot hits and says so; Evasive Roll still dodges under a Web, and a Jammer frees the move', () => {
    const { f } = setup(encounter(1, { hand: ['evasive', 'jammer'], tackle: tackle({ web: 2 }) }), [incoming('autocannon', 4), incoming('railgun', 7)]);
    expect(f({ thrust: -1 }).incoming).toEqual([hit(4), hit(7, 0, true)]);
    expect(f({ cards: [0], thrust: -1 }).incoming).toEqual([hit(4, 0, true), stopped('card')]);
    expect(f({ cards: [1], thrust: -1 }).incoming).toEqual([hit(4), stopped('move')]);
  });

  it('Point Defense shoots down the hardest missile landing on you', () => {
    const { f } = setup(encounter(1, { hand: ['pointDefense'] }), [incoming('swarm', 4), incoming('torpedo', 9)]);
    expect(f({ cards: [0] }).incoming).toEqual([hit(4), stopped('shotDown')]);
  });

  it('your shields take what they can from what lands, oldest shot first', () => {
    const shield = TUNING.brace.shield + CARDS.deflector.shield!;
    const { f } = setup(encounter(1, { hand: ['deflector'] }), [incoming('swarm', 4), incoming('railgun', 7)]);
    const out = f({ cards: [0], brace: true });
    expect(out.shield).toBe(shield);
    expect(out.incoming).toEqual([hit(4, Math.min(4, shield)), hit(7, Math.min(7, shield - Math.min(4, shield)))]);
  });

  it('a disengage leaves before anything lands or moves', () => {
    const { f } = setup(encounter(0, { hp: 10, tackle: tackle({ tractor: 1 }) }), [incoming('railgun', 7)]);
    expect(f({ disengage: true })).toMatchObject({ range: 0, why: null, incoming: [null] });
  });

  it('a Tractor pull alone moves the band, and says so; a Jammer breaks it, and Station Keep holds against it', () => {
    const { f } = setup(encounter(0, { hand: ['jammer', 'stationKeep'], tackle: tackle({ tractor: 1 }) }), []);
    expect(f({})).toMatchObject({ range: 1, why: 'pull' });
    expect(f({ cards: [0] })).toMatchObject({ range: 0, why: null });
    expect(f({ cards: [1] })).toMatchObject({ range: 0, why: null });
    expect(f({ thrust: 1 })).toMatchObject({ range: 2, why: 'move' });
  });

  it('your Tractor on them pulls them in too', () => {
    const { f } = setup(encounter(0, {}, { tackle: tackle({ tractor: 1 }) }), []);
    expect(f({})).toMatchObject({ range: 1, why: 'pull' });
  });

  it('the threat is their revealed hand at the band your draft leaves, and stays unknown while their hand is hidden', () => {
    const them = { hand: ['lance', 'laser', 'railgun'] as CardId[], energy: 6 };
    const { v, f } = setup(encounter(2, {}, them), []);
    expect(f({}).threat).toBe(v.enemy.threat);
    expect(f({ thrust: -1 }).threat).toBe(threatAt(them.hand, 1, null));
    expect(f({ thrust: -1 }).threat).not.toBe(v.enemy.threat);
    expect(setup(encounter(1, {}, them), []).f({ thrust: 1 }).threat).toBeNull();
  });

  it('their Target Lock is not yours: your lock counts unless their Jammer cancels it', () => {
    const { f } = setup(encounter(1, { hand: ['railgun', 'lock'] }), []);
    expect(f({ cards: [0, 1] }).lock).toBe(CARDS.lock.lock);
    expect(f({ cards: [0, 1] }, { theirs: ['jammer'] }).lock).toBe(0);
  });

  it('asks what a card would do: theirs played instead of nothing, yours on top of the draft whatever it costs', () => {
    const { f } = setup(encounter(1, { energy: 0, hand: ['evasive'] }), [outgoing('torpedo', 9), incoming('railgun', 7)]);
    expect(f({}, { theirs: ['pointDefense'] }).outgoing).toEqual([stopped('shotDown')]);
    expect(f({}, { mine: ['evasive'] }).incoming).toEqual([stopped('card')]);
  });

  it('says why the rules would refuse a card: a Scrambler stops maneuvers, Evasive Roll among them', () => {
    const { f } = setup(encounter(1, { tackle: tackle({ scramble: true }) }), [incoming('railgun', 7)]);
    expect(f({}, { mine: ['evasive'] })).toMatchObject({ refused: 'scrambledMove', incoming: [hit(7)] });
    expect(f({}, { mine: ['deflector'] }).refused).toBeNull();
  });

  it("says why the rules would refuse their card: your Scrambler on them stops their maneuvers", () => {
    const { f } = setup(encounter(1, {}, { tackle: tackle({ scramble: true }) }), []);
    expect(f({}, { theirs: ['afterburner'] })).toMatchObject({ theirsRefused: 'scrambledMove', refused: null, range: 1 });
    expect(f({}, { theirs: ['deflector'] }).theirsRefused).toBeNull();
  });

  it("says your sensors' level next round: at the band the maneuvers leave, with the scans played", () => {
    const reveal = TUNING.reveal;
    const { f } = setup(encounter(0, { hand: ['scan'], energy: 6 }), []);
    expect(f({}).reveal).toBe(reveal.byRange[0]);
    expect(f({ thrust: 1 }).reveal).toBe(reveal.byRange[1]);
    expect(f({ thrust: 1, cards: [0] }).reveal).toBe(Math.min(reveal.max, reveal.byRange[1] + CARDS.scan.scan!));
    expect(f({}, { theirs: ['jammer'] }).reveal).toBe(Math.max(reveal.min, reveal.byRange[0] - CARDS.jammer.jam!));
  });

  it('says when a Station Keep holds the range against a move', () => {
    const { f } = setup(encounter(1, { hand: ['stationKeep'] }), []);
    expect(f({ cards: [0], thrust: 1 })).toMatchObject({ held: true, range: 1 });
    expect(f({ cards: [0] }).held).toBe(false);
    expect(f({ thrust: 1 }).held).toBe(false);
  });
});

describe('the forecast of shots fired this round that land at once', () => {
  pinBands({ ...ONE_BAND, kinetic: [1, 1, 1] });
  pinMoveDodge();

  it('says what each does as it lands, yours and theirs', () => {
    const { f } = setup(encounter(2, { hand: ['laser'], energy: 6 }), []);
    expect(f({ cards: [0] }, { theirs: ['laser'] }).atOnce).toEqual([
      { mine: true, card: 'laser', landing: hit(CARDS.laser.damage!) },
      { mine: false, card: 'laser', landing: hit(CARDS.laser.damage!) },
    ]);
  });

  it('lists none that fly on', () => {
    const { f } = setup(encounter(1, { hand: ['railgun'], energy: 6 }), []);
    expect(f({ cards: [0] }).atOnce).toEqual([]);
  });

  it('a move dodges the hardest kinetic shot landing, fired this round or in flight', () => {
    // At Medium a light shot lands on you now; Thrust in takes you to Close, where their Railgun lands at once.
    const { f } = setup(encounter(1, { energy: 6 }), [incoming('autocannon', 2)]);
    const said = f({ thrust: 1 }, { theirs: ['railgun'] });
    expect(said.atOnce).toEqual([{ mine: false, card: 'railgun', landing: stopped('move') }]);
    expect(said.incoming).toEqual([hit(2)]);
  });
});

describe('the forecast, against the rules', () => {
  it('says what resolveTurn does with your commit and an enemy that plays nothing, at every prompt of 150 AI fights, whether or not your sensors show their hull', { timeout: 30_000 }, async () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    let checked = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const rng = mulberry32(seed);
      const e = newEncounter([rollNpc(rng), rollNpc(rng)], rng);
      const drafts = mulberry32(10_000 + seed); // the random drafts' own stream, so the fight plays as it would
      const [mine, theirs] = e.pilots.map((p) => npcCaptain((p as NpcPilot).persona, rng));
      const watched: Controller = {
        async commit(v) {
          const answer = await mine.commit(v);
          if ('redraw' in answer) return answer;
          for (const draft of [answer, EMPTY_COMMIT, ...randomDrafts(v, drafts, 6)]) {
            checked++;
            const said = disagreement(e, v, draft, seen);
            if (said) wrong.push(said);
          }
          return answer;
        },
      };
      await runEncounter(e, [watched, theirs], rng, { maxTurns: 40 });
    }
    expect(wrong.length, `${wrong.length} of ${checked} forecasts disagree with the rules; the first: ${wrong[0]}`).toBe(0);
    expect(checked).toBeGreaterThan(5000);
    // The fights reach every way a shot can land, every reason the band moves, and a Station Keep holding it.
    for (const what of ['card', 'move', 'shotDown', 'blocked', 'pinned', 'hit', 'held', 'why:move', 'why:pull']) expect(seen, what).toContain(what);
  });
});

/** What the forecast gets wrong about `draft` on side 0's prompt, or null. `seen` collects what the rules did. */
function disagreement(e: Encounter, v: PlayerView, draft: Commit, seen: Set<string>): string | null {
  const f = forecast(v, draft);
  // Their hull, shown or hidden, changes nothing projected: no forecast lets the true one through.
  const blind = forecast({ ...v, enemy: { ...v.enemy, hp: null, maxHp: null, startHp: null } }, draft);
  if (JSON.stringify(blind) !== JSON.stringify(f)) return JSON.stringify({ turn: v.turn, theirHull: v.enemy.hp, draft, shown: f, hidden: blind });
  const truth = structuredClone(e);
  const inFlight = new Set(truth.shots);
  const from = truth.events.length;
  applyCommits(truth, [draft, { ...EMPTY_COMMIT }]);
  const landed = resolveTurn(truth);
  const events = truth.events.slice(from);
  const verdict = (l: Landed): Landing => ({ stop: l.stop, blocked: l.blocked, hull: l.hull, pinned: l.pinned });
  for (const l of landed) seen.add(l.stop ?? (l.pinned ? 'pinned' : l.blocked ? 'blocked' : 'hit'));
  if (f.why) seen.add(`why:${f.why}`);
  const shieldsUp = events.find((ev) => ev.type === 'shieldsUp' && ev.side === 0);
  const refused = events.find((ev) => ev.type === 'commitRejected' && ev.side === 0);
  if (f.held) seen.add('held');
  // A disengage ends the fight: there is no next round to see.
  const goesOn = !events.some((ev) => ev.type === 'disengaged');

  const ids = f.refused || draft.disengage ? [] : draft.cards.map((i) => v.me.hand[i]);
  const said = {
    range: f.range,
    moved: f.why !== null,
    shield: f.shield,
    refused: f.refused,
    held: f.held,
    reveal: goesOn ? f.reveal : null,
    atOnce: f.atOnce,
    incoming: f.incoming.filter((l) => l),
    outgoing: f.outgoing.filter((l) => l),
    launched: ids.filter((id) => CARDS[id].type === 'weapon' && firesAt(CARDS[id], f.range)).map((id) => `${id} ${launchDamage(CARDS[id], f.range, f.lock)} T${v.turn + flightOf(CARDS[id], f.range)}`),
  };
  const real = {
    range: truth.range,
    moved: truth.range !== e.range,
    shield: shieldsUp?.type === 'shieldsUp' ? shieldsUp.shield : 0,
    refused: refused?.type === 'commitRejected' ? refused.reason : null,
    held: events.some((ev) => ev.type === 'rangeHeld'),
    reveal: goesOn ? revealLevel(truth, 0) : null,
    atOnce: landed.filter((l) => !inFlight.has(l.shot)).map((l) => ({ mine: l.shot.from === 0, card: l.shot.card, landing: verdict(l) })),
    incoming: landed.filter((l) => l.shot.from === 1).map(verdict),
    outgoing: landed.filter((l) => l.shot.from === 0 && inFlight.has(l.shot)).map(verdict),
    launched: events.flatMap((ev) => (ev.type === 'launched' && ev.side === 0 ? [`${ev.card} ${ev.damage} T${ev.lands}`] : [])),
  };
  return JSON.stringify(said) === JSON.stringify(real) ? null : JSON.stringify({ turn: v.turn, range: v.range, draft, said, real });
}

/** Up to `n` drafts the rules allow from your hand, at random: cards, Thrust, Brace, now and then a disengage. */
function randomDrafts(v: PlayerView, rng: Rng, n: number): Commit[] {
  const out: Commit[] = [];
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    const c: Commit = {
      cards: v.me.hand.flatMap((_, i) => (rng() < 0.35 ? [i] : [])),
      thrust: pick([-1, 0, 1] as const, rng),
      brace: rng() < 0.3,
      disengage: rng() < 0.05,
    };
    if (!validateCommit(v.me, c, v.disengage.blocked)) out.push(c);
  }
  return out;
}

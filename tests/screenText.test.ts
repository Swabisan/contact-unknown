/**
 * The screens' words carry tuning.ts's numbers: change one and the how-to-play panel shows it. Expected
 * sentences are filled from the text file, so rewording one breaks no test.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { TEXT } from '../src/data/text';
import { CARDS, CARD_ORDER, HULLS, PERSONAS, RANGE_NAMES, RUN, TUNING, type RangeIndex } from '../src/data/tuning';
import { getAt, setAt } from '../src/dev/tunables';
import { bestRange, damageAt, flightOf } from '../src/rules/cards';
import { aCard, capital, fill, joinAnd, joinCommas } from '../src/rules/words';
import { EMPTY_COMMIT } from '../src/rules/encounter';
import { asItStands, forecast } from '../src/rules/forecast';
import { newRun, NOTHING_BANKED, type RunOutcome } from '../src/rules/run';
import type { Encounter, TackleEffect } from '../src/rules/types';
import { viewFor } from '../src/rules/view';
import { pinText } from '../src/rules/describe';
import {
  causeText,
  cheatSheet,
  deckLines,
  extractedText,
  heldText,
  kindRows,
  lootText,
  nextNoteText,
  outcomeText,
  plateTexts,
  RESOLVE_STEPS,
  resultText,
  revealsText,
  share,
  staticCaption,
  statusText,
  tackleBannerEffect,
  wasteText,
} from '../src/client/screenText';
import { commit, encounter } from './fixtures';
import { keyless } from '../src/client/touch';

const H = TEXT.help;
const F = TEXT.fight;

/** Change config numbers for one test; afterEach puts them back. */
const changed: [string, number][] = [];
function tune(path: string, value: number) {
  changed.push([path, getAt(path)]);
  setAt(path, value);
}
afterEach(() => {
  for (const [path, value] of changed.reverse()) setAt(path, value);
  changed.length = 0;
});

/** The disengage toll at each band, as the sheet's band table shows it. */
const tolls = () => cheatSheet().disengage.tolls.map((t) => t.toll);

describe('how to play: the cheat sheet', () => {
  it('sets out the turn: draw, commit, reveal, then the steps it resolves in, in order', () => {
    const t = cheatSheet().turn;
    expect([t.commit, t.reveal, t.resolve]).toEqual([H.commit, H.reveal, H.resolve]);
    expect(t.spendAll).toBe(fill(H.spendAll, { max: TUNING.energyMax }));
    expect(t.steps.map((s) => s.step)).toEqual(['disengage', 'maneuvers', 'sensors', 'shields', 'weapons', 'hull']);
    expect(t.steps.map((s) => s.label)).toEqual(RESOLVE_STEPS.map((s) => H.steps[s]));
  });

  it("draws a hand, a turn's energy and the most you hold from tuning.ts, and fills the draw step's words with them", () => {
    const t = cheatSheet().turn;
    expect([t.hand, t.energy, t.max]).toEqual([TUNING.handSize, TUNING.energyPerTurn, TUNING.energyMax]);
    expect(t.draw).toBe(fill(H.draw, { hand: TUNING.handSize, energy: TUNING.energyPerTurn, max: TUNING.energyMax }));
  });

  it("shows what else a commit holds as the fight's buttons, with their numbers", () => {
    const pips = F.pip.repeat(TUNING.redraw.cost);
    expect(cheatSheet().turn.buttons).toEqual([
      fill(F.out, { web: '' }),
      fill(F.in, { web: '' }),
      fill(F.brace, { shield: TUNING.brace.shield }),
      fill(F.redraw, { pips }),
      fill(F.disengage, { toll: F.inspector.key.n }),
      F.commit,
    ]);
  });

  it('shows the buttons without their keys on a touch screen, and says to tap where it says to hover', () => {
    const keys = cheatSheet();
    const touch = cheatSheet({ touch: true });
    expect(touch.turn.buttons).toEqual(keys.turn.buttons.map(keyless));
    expect(touch.run.steps.map((s) => s.name)).toEqual(keys.run.steps.map((s) => keyless(s.name)));
    expect([keys.screen.danger, touch.screen.danger]).toEqual([H.danger, H.dangerTouch]);
  });

  it('follows a change to the numbers', () => {
    tune('TUNING.energyMax', 9);
    tune('TUNING.handSize', 6);
    tune('TUNING.brace.shield', 3);
    tune('TUNING.redraw.cost', 4);
    tune('TUNING.disengage.toll.2', 5);
    const s = cheatSheet();
    expect([s.turn.hand, s.turn.max]).toEqual([6, 9]);
    expect(s.turn.draw).toBe(fill(H.draw, { hand: 6, energy: TUNING.energyPerTurn, max: 9 }));
    expect(s.turn.buttons).toContain(fill(F.brace, { shield: 3 }));
    expect(s.turn.buttons).toContain(fill(F.redraw, { pips: F.pip.repeat(4) }));
    expect(tolls()[2]).toBe(fill(F.toll, { toll: 5 }));
  });

  it('shows the disengage toll at each band, as a band label does, and none where the rule bars it', () => {
    expect(tolls()).toEqual(TUNING.disengage.toll.map((toll) => fill(F.toll, { toll })));
    expect(cheatSheet().disengage.escape).toBe(H.escape);
    tune('TUNING.disengage.closest', 1);
    expect(tolls()).toEqual([fill(F.toll, { toll: TUNING.disengage.toll[0] }), fill(F.toll, { toll: TUNING.disengage.toll[1] }), null]);
  });

  it("tables each weapon kind's bands and flight from TUNING.weapons", () => {
    const rows = kindRows();
    expect(rows.map((r) => r.kind)).toEqual(['missile', 'kinetic', 'energy']);
    for (const row of rows) {
      const w = TUNING.weapons[row.kind];
      expect(row.shares).toEqual(w.bands.map(share));
      expect(row.flight).toEqual(w.flight);
    }
    expect(rows[0].stoppedBy).toBe(CARDS.pointDefense.name);
    expect(rows[1].stoppedBy).toBe(CARDS.evasive.name);
    expect(rows[2].stoppedBy).toBe(H.shieldsOnly);
    tune('TUNING.weapons.missile.bands.2', 0);
    expect(kindRows()[0].shares[2]).toBe(H.shares.none);
    tune('TUNING.weapons.energy.bands.1', 1);
    expect(kindRows()[2].full).toEqual([1, 2]);
  });

  it('shows a kind whose flight differs by band from each band, and the rest in one phrase', () => {
    for (const [r, n] of [2, 1, 0].entries()) tune(`TUNING.weapons.kinetic.flight.${r}`, n);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.missile.flight.${r}`, 2);
    const [missile, kinetic] = kindRows();
    expect([missile.byBand, missile.lands]).toEqual([false, fill(TEXT.lands.later, { turns: 2 })]);
    expect([kinetic.byBand, kinetic.flight]).toEqual([true, [2, 1, 0]]);
    for (const r of [0, 1, 2]) tune(`TUNING.weapons.kinetic.flight.${r}`, 1);
    expect([kindRows()[1].byBand, kindRows()[1].lands]).toEqual([false, TEXT.lands.next]);
  });

  it('says a move dodges kinetic shots and Tackle pins it, while that rule is on', () => {
    tune('TUNING.moveDodge', 1);
    expect(kindRows()[1].orMove).toBe(H.orMove);
    expect(cheatSheet().tackle.pin).toBe(capital(fill(TEXT.tackle.pin, { whose: TEXT.tackle.their })));
    tune('TUNING.moveDodge', 0);
    expect(kindRows()[1].orMove).toBeNull();
    expect(cheatSheet().tackle.pin).toBeNull();
    expect(kindRows().filter((r) => r.orMove)).toEqual([]);
  });

  it('names the Tackle cards, where they fire, and the card that breaks it', () => {
    const t = cheatSheet().tackle;
    expect(t.cards).toBe(joinCommas(CARD_ORDER.filter((id) => CARDS[id].type === 'tackle').map((id) => CARDS[id].name)));
    expect(t.bands).toEqual(TUNING.tackle.ranges);
    expect([t.hold, t.breaker, t.breaks]).toEqual([H.hold, CARDS.jammer.name, TEXT.effects.free]);
    tune('TUNING.tackle.ranges.0', 0);
    expect(cheatSheet().tackle.bands[0]).toBe(0);
  });

  it("says what your sensors show at each band, in the fight's words, and what a scan adds", () => {
    const { hullClass, deckList, hand, pilot, hull, energy } = F.reveals;
    const medium = joinAnd([deckList, hull]);
    const close = joinAnd([hand, pilot]);
    expect(cheatSheet().sensors).toEqual([
      { band: 0, seen: hullClass },
      { band: 1, seen: medium },
      { band: 2, seen: close },
    ]);
    expect(cheatSheet().scan).toEqual({ card: CARDS.scan.name, seen: energy });
    // A band that shows nothing more than the one before it gets no entry; one that shows two levels names both.
    tune('TUNING.reveal.byRange.1', 1);
    expect(cheatSheet().sensors).toEqual([
      { band: 0, seen: hullClass },
      { band: 2, seen: joinCommas([medium, close]) },
    ]);
  });

  it('names each thing your sensors show at the level tuning.ts gives it', () => {
    const { deckList, hand, pilot, hull } = F.reveals;
    // One part a level, joined with commas; no level shows three things, so none holds a comma of its own.
    expect(revealsText(0, TUNING.reveal.max).split(TEXT.list.comma)).toHaveLength(TUNING.reveal.max);
    tune('TUNING.reveal.hull', TUNING.reveal.hand);
    expect(cheatSheet().sensors[1].seen).toBe(deckList);
    expect(cheatSheet().sensors[2].seen).toBe(joinAnd([hand, pilot, hull]));
  });

  it('names what raises a shield', () => {
    const shields = CARD_ORDER.filter((id) => CARDS[id].type === 'shield' && (CARDS[id].shield ?? 0) > 0).map((id) => CARDS[id].name);
    expect(cheatSheet().shields).toEqual({ cards: joinCommas([TEXT.played.brace, ...shields]), note: H.shieldsNote });
  });

  it("draws a real shot at you: the first missile card's, at the band where it hits hardest", () => {
    const missile = CARD_ORDER.find((id) => CARDS[id].kind === 'missile')!;
    const best = bestRange(CARDS[missile]) as RangeIndex;
    expect(cheatSheet().screen.shot).toEqual({ card: missile, damage: damageAt(CARDS[missile], best), landsIn: flightOf(CARDS[missile], best) });
    tune('TUNING.weapons.missile.flight.0', 3);
    expect(cheatSheet().screen.shot.landsIn).toBe(flightOf(CARDS[missile], best));
  });

  it("names each screen between fights by the screen's own words", () => {
    expect(cheatSheet().run.steps).toEqual([
      { name: TEXT.loot.title, text: H.loot },
      { name: TEXT.jump.fightOn, text: H.fightOn },
      { name: TEXT.jump.extract, text: H.extract },
      { name: TEXT.destroyed.title, text: H.destroyed },
    ]);
    expect(cheatSheet().run.noRepair).toBe(H.noRepair);
  });
});

describe('what destroyed you', () => {
  const D = TEXT.destroyed;
  const hit = (card: 'lance' | 'autocannon', hull: 'corvette' | 'frigate') =>
    capital(fill(D.hitBy, { card: aCard(card), ship: fill(D.ship, { hull: HULLS[hull].name }) }));

  it('names the pilot only if your sensors identified it', () => {
    const [first, pilot] = causeText({ card: 'lance', hullClass: 'corvette', pilot: { kind: 'npc', persona: 'marrow' }, mutual: false });
    expect(first).toBe(fill(D.lastHull, { hit: hit('lance', 'corvette') }));
    expect(pilot).toContain(PERSONAS.marrow.name);
    expect(causeText({ card: 'autocannon', hullClass: 'frigate', pilot: null, mutual: true })).toEqual([
      fill(D.mutual, { hit: hit('autocannon', 'frigate') }),
      D.noPilot,
    ]);
  });

  it('says "a" or "an" by the name', () => {
    expect(aCard('lance')).toBe(fill(TEXT.article.a, { name: CARDS.lance.name }));
    expect(aCard('autocannon')).toBe(fill(TEXT.article.an, { name: CARDS.autocannon.name }));
  });
});

describe('the run between fights', () => {
  const J = TEXT.jump;

  it('says what a fight did to the run', () => {
    expect(outcomeText({ kind: 'kill', hullLost: 7, paid: 1300, lost: 0 })).toBe(fill(J.outcomes.kill, { paid: '1,300' }) + fill(J.cost, { hull: 7 }));
    expect(outcomeText({ kind: 'enemyRan', hullLost: 0, paid: 0, lost: 0 })).toBe(J.outcomes.enemyRan + J.unhurt);
    expect(outcomeText({ kind: 'youRan', hullLost: 2, paid: 0, lost: 0 })).toBe(J.outcomes.youRan + fill(J.cost, { hull: 2 }));
  });

  it('says tougher enemies join only when the next encounter starts a tier', () => {
    const starts = RUN.tiers.slice(1).map((t) => t.from);
    for (const n of starts) expect(nextNoteText(n)).toBe(J.nextTier);
    for (let n = 2; n <= Math.max(...starts) + 3; n++) if (!starts.includes(n)) expect(nextNoteText(n)).toBe(J.nextNote);
  });

  it('says what you did with the loot', () => {
    expect(lootText('autocannon')).toBe(fill(J.lootTaken, { card: capital(aCard('autocannon')) }));
    expect(lootText(null)).toBe(J.lootLeft);
  });

  it('says what an extraction banked', () => {
    const T = TEXT.title;
    expect(extractedText(1, 100, true)).toBe(fill(T.extracted, { encounters: 1, haul: '100', newBest: T.newBest }));
    expect(extractedText(4, 469, false)).toBe(fill(T.extracted, { encounters: 4, haul: '469', newBest: '' }));
  });
});

describe("the fight screen's words", () => {
  /** Your view of a hand-built encounter: you on side 0, at Medium unless the test says. */
  const view = (e: Encounter = encounter(1)) => viewFor(e, 0);
  /** Their shot of `damage` landing on you this round. */
  const landing = (damage: number) => {
    const e = encounter(1);
    e.shots = [{ from: 1, card: 'laser', damage, launched: 0, lands: 1 }];
    return view(e);
  };
  const S = F.status;

  it('captions the static with the farthest band that shows what is under it, and none where only a scan does', () => {
    const r = TUNING.reveal.byRange;
    expect(staticCaption(r[0])).toBe(fill(F.needs, { band: RANGE_NAMES[0] }));
    expect(staticCaption(r[2])).toBe(fill(F.needs, { band: RANGE_NAMES[2] }));
    expect(staticCaption(r[2] + 1)).toBeUndefined();
  });

  it('says what the status line says outside your prompt', () => {
    const v = view();
    expect(statusText(v, { watch: true, inRun: false, draft: null, forecast: null })).toBe(fill(S.watch, { turn: 1 }));
    expect(statusText(v, { watch: false, inRun: true, draft: null, forecast: null })).toBe(S.waiting);
    // A live fight's round timer was up before you committed: your ship commits nothing, and you wait.
    expect(statusText(v, { watch: false, inRun: true, draft: null, forecast: null, timedOut: true })).toBe(S.timeUp);
    const over = { ...v, result: { winner: 0 as const, how: 'hull' as const, destroyed: [false, true] as [boolean, boolean], toll: [0, 0] as [number, number] } };
    expect(statusText(over, { watch: false, inRun: true, draft: null, forecast: null })).toBe(S.overContinue);
    expect(statusText(over, { watch: false, inRun: false, draft: null, forecast: null })).toBe(S.over);
  });

  it('warns of the damage landing this round, and what your draft lets through', () => {
    const v = landing(4);
    const still = statusText(v, { watch: false, inRun: true, draft: EMPTY_COMMIT, forecast: asItStands(v) });
    expect(still).toContain(fill(S.landing, { damage: 4 }));
    const brace = commit({ brace: true });
    const braced = statusText(v, { watch: false, inRun: true, draft: brace, forecast: forecast(v, brace) });
    expect(braced).toContain(fill(S.landingTake, { damage: 4, hull: 4 - TUNING.brace.shield }));
  });

  it('leaves the instruction out of a short line, and keeps the round and its warnings', () => {
    const v = landing(4);
    const o = { watch: false, inRun: true, draft: EMPTY_COMMIT, forecast: asItStands(v) };
    const warn = fill(S.landing, { damage: 4 });
    expect(statusText(v, o)).toBe(fill(S.turn, { turn: 1, landing: warn, waste: '' }));
    expect(statusText(v, { ...o, short: true })).toBe(fill(S.turnShort, { turn: 1, landing: warn, waste: '' }));
  });

  it('names the buttons, not the keys, on a touch screen', () => {
    const v = landing(4);
    const o = { watch: false, inRun: true, draft: EMPTY_COMMIT, forecast: asItStands(v), touch: true };
    const warn = fill(S.landing, { damage: 4 });
    expect(statusText(v, o)).toBe(fill(S.turnTouch, { turn: 1, landing: warn, waste: '' }));
    expect(statusText(v, { ...o, short: true })).toBe(fill(S.turnShort, { turn: 1, landing: warn, waste: '' }));
    const draft = commit({ disengage: true });
    expect(statusText(view(), { ...o, draft, forecast: null })).toBe(fill(S.disengagingTouch, { turn: 1, toll: view().disengage.toll }));
    const over = { ...v, result: { winner: 0 as const, how: 'hull' as const, destroyed: [false, true] as [boolean, boolean], toll: [0, 0] as [number, number] } };
    expect(statusText(over, { ...o, draft: null, forecast: null })).toBe(S.overContinueTouch);
  });

  it('says a drafted disengage leaves first, at its toll', () => {
    const v = view();
    const draft = commit({ disengage: true });
    expect(statusText(v, { watch: false, inRun: true, draft, forecast: null })).toBe(fill(S.disengaging, { turn: 1, toll: v.disengage.toll }));
  });

  it('warns of energy the cap will take, only while a card in hand could still spend it', () => {
    const v = view(encounter(1, { hand: ['laser'], energy: TUNING.energyMax }));
    const lost = TUNING.energyMax + TUNING.energyPerTurn - TUNING.energyMax;
    expect(wasteText(v, EMPTY_COMMIT)).toBe(fill(S.waste, { energy: lost }));
    expect(wasteText(v, commit({ cards: [0] }))).toBe('');
    expect(wasteText(view(encounter(1, { hand: ['laser'], energy: 0 })), EMPTY_COMMIT)).toBe('');
  });

  it('says what Tackle holds a ship with, and leaves the Web cost and the pin unsaid under a Scrambler', () => {
    const none: TackleEffect = { web: 0, tractor: 0, scramble: false };
    const whose = TEXT.tackle.your;
    expect(heldText(none, whose)).toBe('');
    const webbed = heldText({ ...none, web: 2 }, whose);
    expect(webbed.startsWith(fill(F.held.webCost, { web: 2 }))).toBe(true);
    if (pinText(whose)) expect(webbed).toContain(pinText(whose));
    expect(heldText({ web: 2, tractor: 0, scramble: true }, whose)).toBe([F.held.web, F.held.scrambler].join(' · '));
  });

  it("words a Tackle card's effect for the banner", () => {
    expect(tackleBannerEffect('scrambler')).toBe(F.tackled.scrambler);
    expect(tackleBannerEffect('tractor')).toBe(fill(F.tackled.tractor, { bands: CARDS.tractor.tractor! }));
    expect(tackleBannerEffect('web')).toBe(fill(F.tackled.web, { web: CARDS.web.web! }));
  });

  it("plates a commit's base actions in the order they resolve, a disengage alone, and an empty commit as nothing", () => {
    const W = F.plates;
    expect(plateTexts(commit({ thrust: 1, brace: true, cards: [0] }), true)).toEqual([W.redraw, W.in, fill(W.brace, { shield: TUNING.brace.shield })]);
    expect(plateTexts(commit({ disengage: true, thrust: -1 }), true)).toEqual([W.disengage]);
    expect(plateTexts(commit(), false)).toEqual([W.nothing]);
    expect(plateTexts(commit({ cards: [0] }), false)).toEqual([]);
  });

  it('lists their deck a line a card, in card order', () => {
    const lines = deckLines(['railgun', 'laser', 'railgun']);
    const order = (id: string) => CARD_ORDER.indexOf(id as never);
    expect(lines.map((l) => l.id)).toEqual(['railgun', 'laser'].sort((a, b) => order(a) - order(b)));
    expect(lines.find((l) => l.id === 'railgun')!.line).toBe(fill(F.deckLine, { card: CARDS.railgun.name, count: 2 }));
  });

  describe('the result box', () => {
    const R = F.result;
    const ended = (result: Encounter['result']) => {
      const e = encounter(1);
      e.result = result;
      return view(e);
    };
    const outcome = (o: Partial<RunOutcome>): RunOutcome => ({ kind: 'kill', hullLost: 0, paid: 0, lost: 0, ...o });
    const run = newRun(NOTHING_BANKED, 1);

    it('says a kill pays the haul, and offers its loot', () => {
      const v = ended({ winner: 0, how: 'hull', destroyed: [false, true], toll: [0, 0] });
      const { title, lines } = resultText(v, { run: { ...run, loot: ['laser'] }, outcome: outcome({ paid: 100 }), watch: false });
      expect(title).toBe(R.killed);
      expect(lines).toEqual([fill(R.winPaid, { paid: 100 }), R.noPilot, R.loot]);
    });

    it('says who disengaged and what it cost, and that a run gets no haul from it', () => {
      const theyRan = ended({ winner: 0, how: 'disengage', destroyed: [false, false], toll: [0, 2] });
      expect(resultText(theyRan, { run, outcome: null, watch: false })).toEqual({
        title: R.theyRan,
        lines: [fill(R.theyPaid, { toll: 2, noHaul: R.noHaul }), R.noPilot],
      });
      const youRan = ended({ winner: 1, how: 'disengage', destroyed: [false, false], toll: [3, 0] });
      expect(resultText(youRan, { run: null, outcome: null, watch: true }).lines).toEqual([fill(R.youPaid, { toll: 3 }), R.noPilot, R.watchNext]);
    });

    it('says the run is over when you are destroyed, and the haul it lost', () => {
      const v = ended({ winner: 1, how: 'hull', destroyed: [true, false], toll: [0, 0] });
      const { title, lines } = resultText(v, { run: { ...run, status: 'destroyed' }, outcome: outcome({ kind: 'destroyed', lost: 130 }), watch: false });
      expect(title).toBe(R.lost);
      expect(lines.at(-1)).toBe(fill(R.runOver, { haulLost: fill(R.haulLost, { haul: 130 }) }));
    });
  });
});

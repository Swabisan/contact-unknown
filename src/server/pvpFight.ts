/**
 * A live PvP fight, run on the server (SPEC, Multiplayer; slice 22). It builds the encounter from
 * two players' entries (src/rules/pvp.ts: their builds, run hulls and callsigns) and runs it with
 * src/rules' own runEncounter. Each side's controller is the player's connection, behind the
 * `send` the lobby hands in and the messages it passes on (receive).
 *
 * - Each client gets only its own PlayerView and its side's events (eventsFor, through the driver's
 *   hooks): the full Encounter never leaves the server. After a kill, the winner's last step
 *   carries the enemy's deck, for the loot pick; nothing else the view hides is sent.
 * - The driver waits for both screens to play each step ('ready'), at most PVP.stepMs, as the local
 *   driver waits on the screen: then both see each step together and the round timer starts fair.
 * - A player who doesn't answer a prompt within PVP.turnMs of the round's first one commits
 *   nothing (SPEC, Turn timer). A redraw is answered with a second prompt, on the same round timer.
 * - A player whose connection drops (drop) is flown by the AI for the rest of the fight (SPEC,
 *   Disconnect): the captain of a persona from their encounter's tier, taking a person's time to
 *   commit. Nobody is told: the enemy sees the same ship fly on.
 *
 * No Node here, so tests run fights between fake clients.
 */
import { captainFor } from '../ai/captain';
import { thinking, thinkTime } from '../ai/thinking';
import { PVP } from '../data/tuning';
import { EMPTY_COMMIT, newEncounter, type Combatant } from '../rules/encounter';
import { runEncounter, type CommitAnswer, type Controller, type Step } from '../rules/driver';
import type { PvpEntry, ToClient, ToServer } from '../rules/pvp';
import { mulberry32, pick, rngFrom } from '../rules/rng';
import { encounterEnd, runHull, tierAt } from '../rules/run';
import { SIDES, type Encounter, type GameEvent, type PlayerView, type Result, type Side } from '../rules/types';

export interface FightOptions {
  /** Seeds the encounter's random stream. */
  seed: number;
  /** A person's time to commit, for the AI that takes over a dropped ship (thinkTime). Tests pass () => 0. */
  think?: () => number;
  /** The clock, in ms. */
  now?: () => number;
}

/** One side's link to its player: where its messages go, and what it is waiting on from them. */
interface Seat {
  send: (msg: ToClient) => void;
  dropped: boolean;
  /** The next message's seq. */
  seq: number;
  /** The open prompt, until it is answered, runs out or the player drops. */
  prompt: { seq: number; view: PlayerView; settle: (a: CommitAnswer) => void } | null;
  /** The step the driver waits for this screen to play. */
  step: { seq: number; done: () => void } | null;
  /** The round the round timer is running for, and when it runs out. */
  round: { turn: number; ends: number } | null;
  /** Flies the ship once the player drops. */
  ai: Controller;
}

const combatant = (entry: PvpEntry): Combatant => ({
  build: { hullClass: entry.hullClass, cards: [...entry.cards] },
  pilot: { kind: 'human', callsign: entry.callsign },
  hull: { hp: entry.hp, maxHp: runHull(entry.hullClass) },
});

export class PvpFight {
  readonly encounter: Encounter;
  private readonly seats: [Seat, Seat];
  private readonly now: () => number;

  /** `entries` and `send` in side order: side 0's first. */
  constructor(entries: [PvpEntry, PvpEntry], send: [(msg: ToClient) => void, (msg: ToClient) => void], options: FightOptions) {
    this.now = options.now ?? Date.now;
    const rng = mulberry32(options.seed);
    // The captain that flies a ship whose player drops: a persona from that player's tier, drawn before the fight begins.
    const personas = entries.map((en) => pick(tierAt(en.encounter).personas, rng));
    this.encounter = newEncounter([combatant(entries[0]), combatant(entries[1])], rng);
    const shared = rngFrom(this.encounter.rng);
    const think = options.think ?? thinkTime;
    const seat = (s: Side): Seat => {
      const out: Seat = { send: send[s], dropped: false, seq: 0, prompt: null, step: null, round: null, ai: null! };
      // Its time to commit never runs past the round timer a person would have had, and with both players gone it doesn't wait.
      const time = () => (this.seats.every((t) => t.dropped) ? 0 : Math.min(think(), Math.max(0, (out.round?.ends ?? 0) - this.now())));
      out.ai = thinking(captainFor({ kind: 'npc', persona: personas[s] }, shared), time, this.now);
      return out;
    };
    this.seats = [seat(0), seat(1)];
  }

  /** Run the fight to its end. Settles with the result once both clients have been sent the last step. */
  async run(): Promise<Result> {
    const e = this.encounter;
    const controllers = SIDES.map((s) => ({ commit: (view: PlayerView) => this.commit(s, view) })) as [Controller, Controller];
    const result = await runEncounter(e, controllers, rngFrom(e.rng), {
      onEvent: (step, view, events) => {
        const played = SIDES.map((s) => this.sendStep(s, step, view(s), events(s)));
        return step === 'over' ? undefined : Promise.all(played).then(() => undefined);
      },
    });
    return result!;
  }

  /** A message from side `side`'s player. Anything that isn't an answer to the open prompt, or the step awaited, is ignored. */
  receive(side: Side, msg: ToServer) {
    const seat = this.seats[side];
    if (seat.dropped) return;
    if (msg.t === 'answer' && seat.prompt?.seq === msg.seq) seat.prompt.settle(msg.answer);
    else if (msg.t === 'ready' && seat.step?.seq === msg.seq) seat.step.done();
  }

  /** Side `side`'s player is gone: the AI flies their ship from here, the prompt open now included. */
  drop(side: Side) {
    const seat = this.seats[side];
    if (seat.dropped) return;
    seat.dropped = true;
    seat.send = () => {};
    seat.step?.done();
    const open = seat.prompt;
    if (open) void seat.ai.commit(open.view).then(open.settle);
  }

  /** The prompt for side `side`: its player's answer, nothing once the round timer runs out, or the AI's once they drop. */
  private commit(side: Side, view: PlayerView): Promise<CommitAnswer> {
    const seat = this.seats[side];
    if (seat.round?.turn !== view.turn) seat.round = { turn: view.turn, ends: this.now() + PVP.turnMs };
    if (seat.dropped) return seat.ai.commit(view);
    const ms = Math.max(0, seat.round.ends - this.now());
    const seq = seat.seq++;
    return new Promise<CommitAnswer>((resolve) => {
      const timer = setTimeout(() => {
        if (seat.prompt?.seq !== seq) return;
        seat.prompt = null;
        seat.send({ t: 'timeUp', seq });
        resolve({ ...EMPTY_COMMIT });
      }, ms);
      seat.prompt = {
        seq,
        view,
        settle: (answer) => {
          if (seat.prompt?.seq !== seq) return;
          clearTimeout(timer);
          seat.prompt = null;
          resolve(answer);
        },
      };
      seat.send({ t: 'prompt', seq, view, ms });
    });
  }

  /** Send side `side` a step; settles once its screen has played it, it drops, or PVP.stepMs passes. */
  private sendStep(side: Side, step: Step, view: PlayerView, events: GameEvent[]): Promise<void> {
    const seat = this.seats[side];
    const seq = seat.seq++;
    const e = this.encounter;
    const enemyDeck = step === 'over' ? encounterEnd(e, side).enemyDeck : null;
    const msg: ToClient = enemyDeck ? { t: 'step', seq, step, view, events, enemyDeck } : { t: 'step', seq, step, view, events };
    // Nothing waits on the last step: the fight is over once it is sent.
    if (seat.dropped || step === 'over') {
      seat.send(msg);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        if (seat.step?.seq === seq) seat.step = null;
        resolve();
      };
      const timer = setTimeout(done, PVP.stepMs);
      seat.step = { seq, done };
      seat.send(msg);
    });
  }
}

/**
 * Jump, after a fight you survive (SPEC, Run: fight on, or extract). It shows what the run has
 * at stake: your hull, which nothing repairs, the streak, the haul you would lose if destroyed,
 * your best score, and the next encounter's number. FIGHT ON (F) jumps to the next fight;
 * EXTRACT (X) asks which card of your deck to stash for your next run, then banks the haul.
 */
import { CARDS, HULLS, type CardId, type HullClassId } from '../data/tuning';
import { P } from './palette';
import { PickScreen } from './picker';
import { amount } from './screenText';
import type { Next } from './ui';

export interface JumpData {
  /** How the fight you survived ended, and what it paid. */
  outcome: string;
  hullClass: HullClassId;
  hull: number;
  maxHull: number;
  /** Wins this run. */
  streak: number;
  /** What the run has gathered: lost if you are destroyed, banked if you extract. */
  haul: number;
  /** Your highest banked haul, or null before your first extraction. */
  best: number | null;
  /** The next encounter's number. */
  next: number;
  /** Your deck, to stash a card from. */
  deck: CardId[];
  /** The card in your stash now: an extraction replaces it. */
  stash: CardId | null;
  /** Whether extracting stashes a card at all (SPEC, Goal: the stash is a switch in the data file). */
  stashOn: boolean;
  /** Open on the stash step, as if EXTRACT were already chosen (the sample screens). */
  stashing?: boolean;
  onFightOn: () => Next;
  /** Bank the haul and end the run, stashing `card`. */
  onExtract: (card: CardId | null) => Next;
}

export class JumpScene extends PickScreen<JumpData> {
  /** 'stash': extracting, choosing the card to stash. */
  private step: 'choose' | 'stash' = 'choose';

  constructor() {
    super('jump');
  }

  /** No button starts focused: Enter alone should not choose between pushing on and banking. */
  protected reset() {
    super.reset();
    this.step = this.props.stashing ? 'stash' : 'choose';
  }

  protected draw() {
    if (this.step === 'stash') this.drawStash();
    else this.drawChoice();
  }

  private drawChoice() {
    const d = this.props;
    this.label(40, 26, 'JUMP', 30, P.bright);
    this.label(40, 68, d.outcome, 15, P.text, 1200);

    // Your ship, as the hull it has left.
    this.ship(d.hullClass, P.you, 240, 300, 1.2);
    const name = this.label(240, 400, `YOUR ${HULLS[d.hullClass].name.toUpperCase()}`, 13, P.dim);
    name.setX(240 - name.width / 2);

    const x = 480;
    const vx = 620;
    const row = (y: number, title: string, value: string, color: string, note: string, noteColor = P.dim) => {
      this.label(x, y + 6, title, 13, P.dim);
      this.label(vx, y, value, 24, color);
      this.label(vx, y + 32, note, 12, noteColor, 600);
    };
    this.label(x, 132, 'HULL', 13, P.dim);
    this.bar(vx, 132, 300, 18, d.hull, d.maxHull, P.you);
    this.label(vx + 312, 128, `${d.hull} / ${d.maxHull}`, 18, P.bright);
    this.label(vx, 158, 'Nothing repairs it: what you lose stays lost for the run.', 12, P.dim, 600);
    row(196, 'STREAK', String(d.streak), P.bright, 'Wins this run.');
    row(258, 'HAUL', amount(d.haul), P.you, 'Lost if you are destroyed. Extract to bank it as your score.');
    const newBest = d.best === null || d.haul > d.best;
    const bestNote = newBest && d.haul > 0 ? 'Extract now for a new best score.' : 'Your highest banked haul.';
    row(320, 'BEST', d.best === null ? '—' : amount(d.best), P.text, bestNote, newBest && d.haul > 0 ? P.you : P.dim);
    row(382, 'NEXT', `ENCOUNTER ${d.next}`, P.bright, 'Every encounter brings a tougher contact, and pays a bigger haul.');

    const stash = d.stashOn ? ', stash a card' : '';
    this.button('btn:fight', x, 470, 360, 64, 'FIGHT ON  F', 'idle', () => this.fightOn(), 20, `jump to encounter ${d.next}`);
    this.button('btn:extract', x + 380, 470, 360, 64, 'EXTRACT  X', 'idle', () => this.extract(), 20, `bank ${amount(d.haul)}${stash}, end the run`);
    this.footer('F fight on · X extract · or arrows and Enter');
  }

  private drawStash() {
    const d = this.props;
    this.label(40, 26, 'EXTRACT: STASH ONE CARD', 30, P.you);
    const replaces = d.stash ? ` It replaces the ${CARDS[d.stash].name} in your stash.` : '';
    this.label(40, 68, `It starts your next run in your deck.${replaces} Then your haul of ${amount(d.haul)} is banked.`, 15, P.text, 1200);
    this.panelList(d.deck, { x: 40, y: 112, w: 1200, h: 504 }, 'stash', (id) => (id === d.stash ? 'in your stash now' : ''), (id) => this.go(d.onExtract(id)));
    this.button('btn:back', 40, 630, 200, 50, 'BACK  Esc', 'idle', () => this.back());
    const id = this.chosen();
    const bank = id ? `STASH ${CARDS[id].name.toUpperCase()} · BANK  Space` : 'PICK A CARD';
    this.button('btn:bank', 820, 630, 420, 50, bank, id ? 'main' : 'off', () => this.takeChosen());
    this.footer('1–9 or arrows pick · Space or a second click stashes · Esc back');
  }

  protected onKey(key: string) {
    if (this.step === 'stash') {
      if (key === 'escape') this.back();
      else this.pickKey(key);
      return;
    }
    if (key === 'f') this.fightOn();
    else if (key === 'x') this.extract();
  }

  private fightOn() {
    this.go(this.props.onFightOn());
  }

  /** Ask for the card to stash, unless there is no stash or nothing to put in it. */
  private extract() {
    const d = this.props;
    if (!d.stashOn || d.deck.length === 0) return this.go(d.onExtract(null));
    this.step = 'stash';
    this.picked = null;
    this.focusId = null;
    this.render();
  }

  private back() {
    this.step = 'choose';
    this.focusId = 'btn:extract';
    this.render();
  }
}

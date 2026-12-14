/**
 * The encounter screen in plain gray shapes. It draws only what the player's
 * PlayerView contains, so the fog of war on screen is the same one the rules enforce.
 * Add ?watch to the URL to watch two AI captains play each other.
 */
import * as Phaser from 'phaser';
import { Captain } from '../ai/captain';
import { CAPTAINS, CARDS, CARD_ORDER, HULLS, RANGE_NAMES, TUNING, UI_TIMING, type CardId } from '../data/tuning';
import { cardText, describePayment, describePlayed } from '../rules/describe';
import { runEncounter } from '../rules/driver';
import { commitCost, commitSignature, newEncounter, rollBuild } from '../rules/encounter';
import { mulberry32, pick } from '../rules/rng';
import { other, type Commit, type PlayerView } from '../rules/types';
import { LocalController, type Pending } from './LocalController';

const FONT = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const COL = {
  panel: 0x202020,
  edge: 0x464646,
  card: 0x383838,
  cardEdge: 0x6a6a6a,
  cardPicked: 0x6a6a6a,
  cardPickedEdge: 0xf0f0f0,
  static: 0x2a2a2a,
  staticLine: 0x3e3e3e,
  barFill: 0xb4b4b4,
  barBack: 0x303030,
  barLost: 0x505050,
  button: 0x484848,
  buttonOn: 0xb0b0b0,
  buttonOff: 0x282828,
  band: 0x2a2a2a,
  bandOn: 0x585858,
  track: 0x5a5a5a,
  you: 0xdddddd,
  enemy: 0x8a8a8a,
  focus: 0xffffff,
  overlay: 0x0c0c0c,
};
const TXT = { normal: '#cfcfcf', dim: '#8a8a8a', off: '#555555', bright: '#ffffff', dark: '#161616' };
const REVEALS = ['hull class', 'deck list', 'hand and pilot', 'face-down cards'];
const PILOT_NAMES = { human: 'HUMAN', ghost: 'GHOST' } as const;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Focusable {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  act: () => void;
}

type ButtonState = 'idle' | 'on' | 'off';

export class EncounterScene extends Phaser.Scene {
  private layer!: Phaser.GameObjects.Container;
  private view: PlayerView | null = null;
  private pending: Pending | null = null;
  private picked = new Set<number>(); // hand indices: cards to commit, or cards to pay the disengage cost with
  private thrust: -1 | 0 | 1 = 0;
  private brace = false;
  private flash = '';
  private focusId: string | null = null;
  private focusables: Focusable[] = [];
  private keyboardNav = false;
  private encounterId = 0;
  private readonly watch = new URLSearchParams(location.search).has('watch');

  constructor() {
    super('encounter');
  }

  create() {
    this.layer = this.add.container(0, 0);
    const onKey = (ev: KeyboardEvent) => this.onKey(ev);
    window.addEventListener('keydown', onKey);
    this.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
    this.startEncounter();
  }

  // ── Encounter flow ────────────────────────────────────────────────

  private startEncounter() {
    const id = ++this.encounterId;
    this.pending = null;
    this.view = null;
    this.resetDraft();
    const rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    const e = newEncounter([rollBuild(rng), rollBuild(rng)], rng, this.watch ? ['ghost', 'ghost'] : ['human', 'ghost']);
    const captains = Object.values(CAPTAINS);
    const me = this.watch ? new Captain(pick(captains, rng), rng) : new LocalController((p) => this.onPending(p));
    const enemy = new Captain(pick(captains, rng), rng);

    void runEncounter(e, [me, enemy], rng, {
      onEvent: async (event, view) => {
        if (id !== this.encounterId) return;
        this.view = view(0);
        this.render();
        if (event === 'resolved') await wait(UI_TIMING.resolvePauseMs);
        if (this.watch && event !== 'over') await wait(UI_TIMING.watchPauseMs);
      },
    }).then(() => {
      if (this.watch && id === this.encounterId) setTimeout(() => this.startEncounter(), UI_TIMING.watchRestartMs);
    });
  }

  private onPending(p: Pending) {
    this.pending = p;
    this.view = p.view;
    this.resetDraft();
    this.focusId = p.kind === 'decide' || p.view.me.hand.length === 0 ? 'btn:primary' : 'card:0';
    this.render();
  }

  private resetDraft() {
    this.picked.clear();
    this.thrust = 0;
    this.brace = false;
    this.flash = '';
  }

  private draft(): Commit {
    return { cards: [...this.picked], thrust: this.thrust, brace: this.brace };
  }

  /** Accept a change to the face-down commit only if the energy covers it. */
  private tryDraft(next: Commit) {
    const v = this.view!;
    if (commitCost(v.me.hand, next) > v.me.energy) {
      this.flash = 'Not enough energy.';
      return;
    }
    this.picked = new Set(next.cards);
    this.thrust = next.thrust;
    this.brace = next.brace;
    this.flash = '';
  }

  // ── Player actions (mouse and keyboard both land here) ────────────

  private toggleCard(i: number) {
    const p = this.pending;
    const v = this.view;
    if (!p || !v || i >= v.me.hand.length) return;
    if (p.kind === 'commit') {
      const cards = this.picked.has(i) ? [...this.picked].filter((x) => x !== i) : [...this.picked, i];
      this.tryDraft({ ...this.draft(), cards });
    } else if (p.kind === 'pay') {
      if (this.picked.has(i)) this.picked.delete(i);
      else if (this.picked.size < p.cost) this.picked.add(i);
      else this.flash = `The disengage cost is ${p.cost}: you can give up at most ${p.cost} card${p.cost > 1 ? 's' : ''}.`;
    } else return;
    this.render();
  }

  private setThrust(dir: -1 | 1) {
    if (this.pending?.kind !== 'commit') return;
    this.tryDraft({ ...this.draft(), thrust: this.thrust === dir ? 0 : dir });
    this.render();
  }

  private toggleBrace() {
    if (this.pending?.kind !== 'commit') return;
    this.tryDraft({ ...this.draft(), brace: !this.brace });
    this.render();
  }

  /** Space: commit, engage, confirm payment, or start a new encounter. */
  private primary() {
    const p = this.pending;
    if (!p) {
      if (this.view?.result && !this.watch) this.startEncounter();
      return;
    }
    this.pending = null;
    if (p.kind === 'commit') p.resolve(this.draft());
    else if (p.kind === 'decide') p.resolve('engage');
    else p.resolve({ cards: [...this.picked] });
    this.resetDraft();
    this.render();
  }

  private disengage() {
    const p = this.pending;
    if (p?.kind === 'commit') {
      this.flash = 'You engage or disengage after both signatures are shown. Commit first.';
      this.render();
    }
    if (p?.kind !== 'decide') return;
    this.pending = null;
    p.resolve('disengage');
    this.render();
  }

  private onKey(ev: KeyboardEvent) {
    // Keys typed into a page control (the dev panel's number boxes, say) are not game input.
    if (ev.target instanceof HTMLElement && ev.target.closest('input, textarea, select, button')) return;
    const k = ev.key;
    if ([' ', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) ev.preventDefault();
    if (ev.repeat || this.watch) return;
    if (/^[1-9]$/.test(k)) return this.toggleCard(Number(k) - 1);
    switch (k.toLowerCase()) {
      case ' ':
        return this.primary();
      case 'enter':
        return this.focusables.find((f) => f.id === this.focusId)?.act();
      case 'd':
        return this.disengage();
      case 'q':
        return this.setThrust(-1);
      case 'e':
        return this.setThrust(1);
      case 'b':
        return this.toggleBrace();
      case 'tab':
        return this.moveFocus(ev.shiftKey ? -1 : 1);
      case 'arrowright':
        return this.moveFocus(1);
      case 'arrowleft':
        return this.moveFocus(-1);
      case 'arrowup':
        return this.focusRow('card');
      case 'arrowdown':
        return this.focusRow('btn');
    }
  }

  private moveFocus(d: number) {
    this.keyboardNav = true;
    const n = this.focusables.length;
    if (n === 0) return;
    const i = this.focusables.findIndex((f) => f.id === this.focusId);
    this.focusId = this.focusables[i < 0 ? 0 : (i + d + n) % n].id;
    this.render();
  }

  /** Up and down jump between the card row and the button row, keeping roughly the same column. */
  private focusRow(prefix: 'card' | 'btn') {
    this.keyboardNav = true;
    const row = this.focusables.filter((f) => f.id.startsWith(prefix));
    if (row.length === 0) return;
    const cur = this.focusables.find((f) => f.id === this.focusId);
    const near = cur ? row.reduce((a, b) => (Math.abs(b.x - cur.x) < Math.abs(a.x - cur.x) ? b : a)) : row[0];
    this.focusId = near.id;
    this.render();
  }

  // ── Drawing ───────────────────────────────────────────────────────

  private render() {
    this.layer.removeAll(true);
    this.focusables = [];
    const v = this.view;
    if (!v) return;
    this.drawEnemy(v);
    this.drawRange(v);
    this.drawPlayer(v);
    this.drawLog(v);
    if (v.result) this.drawResult(v);
    this.drawFocus();
  }

  private drawEnemy(v: PlayerView) {
    const e = v.enemy;
    this.rect(12, 8, 936, 224, COL.panel, COL.edge);
    const hull = e.hullClass ? HULLS[e.hullClass] : null;
    this.label(24, 18, `CONTACT: ${e.pilot ? PILOT_NAMES[e.pilot] : 'UNKNOWN'} · ${hull ? hull.name.toUpperCase() : 'UNKNOWN HULL'}`, 15, TXT.bright);
    this.label(290, 20, 'HP', 14, TXT.dim);
    this.bar(318, 20, 200, 16, e.hp, e.maxHp, hull?.hull ?? e.maxHp);
    this.label(526, 20, `${e.hp}/${e.maxHp}`, 14);
    this.label(590, 20, 'SIGNATURE', 14, TXT.dim);
    if (e.signature === null) {
      this.label(676, 21, v.phase === 'commit' ? 'shown once both commit' : '—', 13, TXT.dim);
    } else {
      this.label(676, 17, String(e.signature), 20, TXT.bright);
      this.pips(708, 20, Array(Math.min(e.signature, 12)).fill('full'), 7);
    }

    const seen = REVEALS.slice(0, v.revealLevel).join(', ');
    this.label(24, 46, `Sensors level ${v.revealLevel} of ${TUNING.reveal.max} at ${RANGE_NAMES[v.range]}: you see ${seen}.`, 13, TXT.dim);

    this.label(24, 80, 'DECK', 14, TXT.dim);
    if (e.deckList) {
      this.label(100, 70, countList(e.deckList), 13, TXT.normal, 830);
    } else {
      this.staticBlock(100, 68, 836, 40, 'deck list: needs Medium range');
    }

    this.label(24, 132, 'HAND', 14, TXT.dim);
    for (let i = 0; i < e.handCount; i++) {
      const x = 100 + i * 128;
      if (e.hand) this.miniCard(e.hand[i], x, 116, 120, 54);
      else this.staticBlock(x, 116, 120, 54);
    }
    if (!e.hand) this.label(100 + e.handCount * 128 + 6, 134, 'hand: needs Close range', 13, TXT.dim);

    this.label(24, 182, 'FACE-DOWN', 14, TXT.dim);
    if (e.committed) this.label(130, 182, describePlayed(e.committed), 14, TXT.bright, 800);
    else if (e.signature !== null && v.phase === 'decide')
      this.label(130, 182, 'hidden (needs Close range plus a scan)', 14, TXT.dim);
    else this.label(130, 182, '—', 14, TXT.dim);

    this.label(24, 206, 'LAST TURN', 14, TXT.dim);
    this.label(130, 206, v.lastReveal ? describePlayed(v.lastReveal.theirs) : '—', 14, TXT.normal, 800);
  }

  private drawRange(v: PlayerView) {
    this.rect(12, 240, 936, 108, COL.panel, COL.edge);
    const bandW = 280;
    const x0 = 60;
    for (let r = 0; r < 3; r++) {
      const on = r === v.range;
      this.rect(x0 + r * bandW + 4, 250, bandW - 8, 30, on ? COL.bandOn : COL.band, on ? 0xbbbbbb : COL.edge);
      const t = this.label(0, 256, RANGE_NAMES[r].toUpperCase(), 15, on ? TXT.bright : TXT.dim);
      t.setX(x0 + r * bandW + (bandW - t.width) / 2);
    }
    const g = this.graphics();
    g.lineStyle(1, COL.track);
    g.lineBetween(x0, 300, x0 + 3 * bandW, 300);
    const half = [360, 220, 70][v.range];
    const you = 480 - half;
    const foe = 480 + half;
    g.fillStyle(COL.you);
    g.fillTriangle(you - 14, 290, you - 14, 310, you + 14, 300);
    g.fillStyle(COL.enemy);
    g.fillTriangle(foe + 14, 290, foe + 14, 310, foe - 14, 300);
    this.label(you - 16, 312, 'YOU', 12, TXT.normal);
    this.label(foe - 16, 312, 'ENEMY', 12, TXT.dim);
    this.label(
      24,
      328,
      `Disengage cost at ${RANGE_NAMES[v.range]}: ${v.disengageCost} (cards or max HP). Weapons: L M C = ranges they fire at.`,
      13,
      TXT.dim,
    );
  }

  private drawPlayer(v: PlayerView) {
    const me = v.me;
    const p = this.pending;
    const hull = HULLS[me.hullClass];
    this.rect(12, 356, 936, 356, COL.panel, COL.edge);
    this.label(24, 365, `YOU · ${hull.name.toUpperCase()}`, 18, TXT.bright);
    this.label(220, 368, 'HP', 14, TXT.dim);
    this.bar(248, 368, 200, 16, me.hp, me.maxHp, hull.hull);
    const lost = hull.hull - me.maxHp;
    this.label(456, 368, `${me.hp}/${me.maxHp}${lost > 0 ? `  max −${lost}` : ''}`, 14);

    const spend = p?.kind === 'commit' ? commitCost(me.hand, this.draft()) : 0;
    this.label(590, 368, 'ENERGY', 14, TXT.dim);
    const states = Array.from({ length: TUNING.energyMax }, (_, i) =>
      i < me.energy - spend ? 'full' : i < me.energy ? 'spend' : 'empty',
    ) as PipState[];
    this.pips(656, 368, states, 7);
    this.label(790, 369, `deck ${me.deckCount} · discard ${me.discardCount}`, 13, TXT.dim);

    this.label(24, 396, this.statusText(v), 14, TXT.bright, 910);

    const cardW = 160;
    const cardH = 186;
    const y0 = 432;
    me.hand.forEach((id, i) => {
      const x = 24 + i * (cardW + 12);
      let picked = false;
      let tag = '';
      if (p?.kind === 'commit' || p?.kind === 'pay') {
        picked = this.picked.has(i);
        tag = picked ? (p.kind === 'commit' ? 'COMMIT' : 'GIVE UP') : '';
      } else if (me.commit && v.phase === 'decide') {
        picked = me.commit.cards.includes(i);
        tag = picked ? 'COMMITTED' : '';
      }
      const dim = p?.kind === 'commit' && !picked && CARDS[id].cost > me.energy - spend;
      const r = this.card(id, x, picked ? y0 - 18 : y0, cardW, cardH, { picked, tag, dim, key: String(i + 1) });
      if (p?.kind === 'commit' || p?.kind === 'pay') this.clickable(r, `card:${i}`, () => this.toggleCard(i));
    });
    if (me.hand.length === 0) this.label(24, 500, 'No cards in hand.', 15, TXT.dim);

    if (this.flash) this.label(24, 627, this.flash, 14, TXT.bright);

    const by = 652;
    if (v.result) {
      if (!this.watch) this.button('btn:primary', 700, by, 236, 'NEW ENCOUNTER  Space', 'idle', () => this.primary());
    } else if (p?.kind === 'commit') {
      const sig = commitSignature(me.hand, this.draft());
      this.button('btn:out', 24, by, 180, '◀ THRUST OUT ● Q', this.thrust === -1 ? 'on' : 'idle', () => this.setThrust(-1));
      this.button('btn:in', 212, by, 180, 'THRUST IN ▶ ● E', this.thrust === 1 ? 'on' : 'idle', () => this.setThrust(1));
      this.button('btn:brace', 400, by, 150, `BRACE +${TUNING.brace.shield} ● B`, this.brace ? 'on' : 'idle', () =>
        this.toggleBrace(),
      );
      this.button('btn:disengage', 558, by, 134, 'DISENGAGE  D', 'off', () => {});
      this.button('btn:primary', 700, by, 236, `COMMIT · sig ${sig}  Space`, 'idle', () => this.primary());
    } else if (p?.kind === 'decide') {
      this.button('btn:disengage', 24, by, 260, `DISENGAGE · pay ${v.disengageCost}  D`, 'idle', () => this.disengage());
      this.button('btn:primary', 700, by, 236, 'ENGAGE  Space', 'idle', () => this.primary());
    } else if (p?.kind === 'pay') {
      this.button('btn:primary', 700, by, 236, 'PAY  Space', 'idle', () => this.primary());
    }
  }

  private statusText(v: PlayerView): string {
    const p = this.pending;
    if (this.watch) return `WATCH MODE · AI vs AI · turn ${v.turn}. Reload without ?watch to play.`;
    if (v.result) return 'Encounter over.';
    if (!p) {
      if (v.phase === 'commit') return 'Waiting for the enemy to commit…';
      if (v.phase === 'decide') return 'Waiting for the enemy to engage or disengage…';
      if (v.phase === 'pay') return 'The enemy is paying its disengage cost…';
      return 'Resolving: maneuvers, sensors, shields, weapons…';
    }
    if (p.kind === 'commit')
      return `TURN ${v.turn} · COMMIT face-down: pick cards (1–5) and actions, then Space. The enemy sees only your signature.`;
    if (p.kind === 'decide')
      return `ENGAGE OR DISENGAGE · enemy signature ${v.enemy.signature}, yours ${v.me.signature}. Space engages; D disengages for ${v.disengageCost}.`;
    const n = this.picked.size;
    return `DISENGAGE COST ${p.cost}: pick cards to give the enemy (1–5); the rest is max HP. Now: ${n} card${n === 1 ? '' : 's'} + ${p.cost - n} max HP.`;
  }

  private drawLog(v: PlayerView) {
    this.rect(956, 8, 312, 704, COL.panel, COL.edge);
    this.label(968, 17, 'LOG', 15, TXT.bright);
    let y = 702;
    for (let i = v.log.length - 1; i >= 0; i--) {
      const line = v.log[i];
      const who = line.actor === null ? '' : line.actor === v.side ? 'YOU ' : 'ENEMY ';
      const color = line.actor === v.side ? TXT.bright : line.actor === null ? TXT.dim : TXT.normal;
      const t = this.label(968, 0, `T${line.turn} ${who}${line.text}`, 12, color, 290);
      y -= t.height + 3;
      if (y < 44) {
        t.destroy();
        break;
      }
      t.setY(y);
    }
  }

  private drawResult(v: PlayerView) {
    const r = v.result!;
    const me = v.side;
    const them = other(me);
    let title: string;
    const lines: string[] = [];
    if (r.how === 'hull') {
      title = r.winner === null ? 'MUTUAL DESTRUCTION' : r.winner === me ? 'ENEMY DESTROYED' : 'YOUR HULL IS GONE';
      lines.push(r.winner === me ? 'You win.' : r.winner === null ? 'Both hulls hit 0 in the same exchange.' : 'You were destroyed.');
    } else if (r.how === 'disengage') {
      const leaver = r.winner === me ? them : me;
      const paid = r.paid[leaver]!;
      title = leaver === me ? 'YOU DISENGAGED' : 'ENEMY DISENGAGED';
      lines.push(`${leaver === me ? 'You' : 'They'} paid ${describePayment(paid)}.`);
      const names = paid.cards.map((id) => CARDS[id].name).join(', ');
      if (leaver === me) lines.push(paid.cards.length ? `The enemy loots: ${names}.` : 'You paid in max HP, so the enemy loots nothing.');
      else lines.push(paid.cards.length ? `You win and loot: ${names}.` : 'You win. They paid in max HP, so there is nothing to loot.');
    } else {
      title = 'BOTH DISENGAGED';
      lines.push(`Both ships pay and nobody loots. You paid ${describePayment(r.paid[me]!)}.`);
    }
    if (r.how !== 'hull' && r.destroyed[me]) lines.push('Disengaging wore your max HP to 0: destroyed.');
    if (r.how !== 'hull' && r.destroyed[them]) lines.push('Disengaging wore their max HP to 0: destroyed.');
    lines.push(v.enemy.pilot ? `The pilot was ${v.enemy.pilot === 'human' ? 'a human' : 'a ghost'}.` : 'You never identified the pilot.');
    lines.push(this.watch ? 'Next encounter in a moment.' : 'Space or click for a new encounter.');

    const box = this.rect(170, 222, 620, 210, COL.overlay, 0xbbbbbb, 2, 0.96);
    if (!this.watch) {
      box.setInteractive({ useHandCursor: true });
      box.on('pointerdown', () => queueMicrotask(() => this.primary()));
    }
    this.label(194, 242, title, 26, TXT.bright);
    let y = 290;
    for (const [i, s] of lines.entries()) {
      const t = this.label(194, y, s, 15, i === lines.length - 1 ? TXT.dim : TXT.normal, 572);
      y += t.height + 8;
    }
  }

  private drawFocus() {
    if (!this.keyboardNav || this.watch) return;
    const f = this.focusables.find((x) => x.id === this.focusId);
    if (!f) return;
    const g = this.graphics();
    g.lineStyle(3, COL.focus);
    g.strokeRect(f.x - 5, f.y - 5, f.w + 10, f.h + 10);
  }

  // ── Shape helpers ─────────────────────────────────────────────────

  private graphics() {
    const g = this.add.graphics();
    this.layer.add(g);
    return g;
  }

  private rect(x: number, y: number, w: number, h: number, fill: number, edge?: number, lineWidth = 1, alpha = 1) {
    const r = this.add.rectangle(x, y, w, h, fill, alpha).setOrigin(0, 0);
    if (edge !== undefined) r.setStrokeStyle(lineWidth, edge);
    this.layer.add(r);
    return r;
  }

  private label(x: number, y: number, s: string, size = 15, color = TXT.normal, wrap?: number, bg?: string) {
    const t = this.add.text(x, y, s, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      ...(wrap ? { wordWrap: { width: wrap } } : {}),
      ...(bg ? { backgroundColor: bg, padding: { x: 4, y: 2 } } : {}),
    });
    this.layer.add(t);
    return t;
  }

  /** Make a shape clickable and reachable by Tab and arrow keys. */
  private clickable(obj: Phaser.GameObjects.Rectangle, id: string, act: () => void) {
    this.focusables.push({ id, x: obj.x, y: obj.y, w: obj.width, h: obj.height, act });
    obj.setInteractive({ useHandCursor: true });
    obj.on('pointerdown', () => {
      this.focusId = id;
      this.keyboardNav = false;
      queueMicrotask(act); // after Phaser finishes the input event, since act() redraws
    });
  }

  private button(id: string, x: number, y: number, w: number, text: string, state: ButtonState, act: () => void) {
    const h = 44;
    const fill = state === 'on' ? COL.buttonOn : state === 'off' ? COL.buttonOff : COL.button;
    const r = this.rect(x, y, w, h, fill, state === 'off' ? COL.edge : 0x7a7a7a);
    const t = this.label(0, 0, text, 15, state === 'off' ? TXT.off : state === 'on' ? TXT.dark : TXT.bright);
    t.setPosition(x + (w - t.width) / 2, y + (h - t.height) / 2);
    if (state !== 'off') this.clickable(r, id, act);
  }

  private bar(x: number, y: number, w: number, h: number, value: number, max: number, full: number) {
    const unit = w / Math.max(1, full);
    this.rect(x, y, w, h, COL.barBack, COL.edge);
    if (max < full) this.rect(x + max * unit, y, (full - max) * unit, h, COL.barLost);
    if (value > 0) this.rect(x, y, value * unit, h, COL.barFill);
  }

  private pips(x: number, y: number, states: PipState[], r: number) {
    const g = this.graphics();
    states.forEach((s, i) => {
      const cx = x + r + i * (2 * r + 5);
      const cy = y + r;
      if (s === 'full') {
        g.fillStyle(0xdddddd);
        g.fillCircle(cx, cy, r);
      } else if (s === 'spend') {
        g.fillStyle(0x666666);
        g.fillCircle(cx, cy, r);
      } else {
        g.lineStyle(1.5, 0x5a5a5a);
        g.strokeCircle(cx, cy, r - 1);
      }
    });
  }

  /** Hidden information: gray sensor static. The pattern depends only on position, so it does not flicker. */
  private staticBlock(x: number, y: number, w: number, h: number, caption?: string) {
    const g = this.graphics();
    g.fillStyle(COL.static);
    g.fillRect(x, y, w, h);
    g.lineStyle(1, COL.staticLine);
    let seed = (x * 7919 + y * 104729) & 0x7fffffff;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let yy = y + 2; yy < y + h - 1; yy += 3) {
      let xx = x + 2 + rnd() * 12;
      while (xx < x + w - 4) {
        const len = 3 + rnd() * 18;
        g.lineBetween(xx, yy, Math.min(x + w - 2, xx + len), yy);
        xx += len + 4 + rnd() * 16;
      }
    }
    if (caption) this.label(x + 8, y + h / 2 - 9, caption, 13, TXT.dim, undefined, '#202020');
  }

  private card(
    id: CardId,
    x: number,
    y: number,
    w: number,
    h: number,
    o: { picked: boolean; tag: string; dim: boolean; key: string },
  ) {
    const c = CARDS[id];
    const r = this.rect(x, y, w, h, o.picked ? COL.cardPicked : COL.card, o.picked ? COL.cardPickedEdge : COL.cardEdge, o.picked ? 2 : 1);
    this.label(x + 8, y + 6, o.key, 13, TXT.dim);
    if (c.cost > 0) this.pips(x + w - 8 - (c.cost * 15 - 5), y + 8, Array(c.cost).fill('full'), 5);
    else this.label(x + w - 20, y + 5, '0', 13, TXT.dim);
    this.label(x + 8, y + 26, c.name, 16, o.dim ? TXT.off : TXT.bright, w - 16);
    this.label(x + 8, y + 48, c.type.toUpperCase(), 11, TXT.dim);
    this.label(x + 8, y + 70, cardText(c), 13, o.dim ? TXT.off : TXT.normal, w - 16);
    if (c.ranges) {
      ['L', 'M', 'C'].forEach((letter, ri) => {
        const on = c.ranges!.includes(ri as 0 | 1 | 2);
        this.label(x + 8 + ri * 20, y + h - 24, letter, 14, on ? TXT.bright : TXT.off);
      });
    }
    if (o.tag) {
      const t = this.label(0, y + h - 23, o.tag, 12, TXT.bright);
      t.setX(x + w - 8 - t.width);
    }
    return r;
  }

  private miniCard(id: CardId, x: number, y: number, w: number, h: number) {
    const c = CARDS[id];
    this.rect(x, y, w, h, COL.card, COL.cardEdge);
    this.label(x + 6, y + 5, c.name, 12, TXT.bright, w - 12);
    this.label(x + 6, y + h - 17, c.type.toUpperCase(), 10, TXT.dim);
  }
}

type PipState = 'full' | 'spend' | 'empty';

/** "Railgun ×2 · Pulse Laser ×1 …" in card order. */
function countList(cards: CardId[]): string {
  const counts = new Map<CardId, number>();
  for (const id of cards) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([a], [b]) => CARD_ORDER.indexOf(a) - CARD_ORDER.indexOf(b))
    .map(([id, n]) => `${CARDS[id].name} ×${n}`)
    .join(' · ');
}

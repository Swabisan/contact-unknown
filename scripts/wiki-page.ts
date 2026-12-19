/**
 * The wiki: every game object in src/data/tuning.ts, and how a run strings them together, on one reference page, WIKI.md.
 * `npm run wiki` (scripts/wiki.mjs) writes it; tests/wiki.test.ts fails when WIKI.md
 * no longer matches tuning.ts, so it stays current as the numbers change.
 *
 * Everything on the page comes from tuning.ts and the rules code that reads it (damage at
 * each range, card text), and the captain numbers are described by their comments in
 * tuning.ts, so nothing here repeats a number or a description. Its prose uses the glossary's
 * words (src/data/glossary.ts), which it prints at the end.
 */
import {
  CAPTAINS,
  CARDS,
  CARD_ORDER,
  GHOSTS,
  HULLS,
  PERSONAS,
  RANGE_NAMES,
  RUN,
  TUNING,
  WEAPON_KINDS,
  type CaptainId,
  type CardDef,
  type CardId,
  type CardType,
  type HullClassId,
  type PersonaId,
  type RangeIndex,
  type WeaponKind,
} from '../src/data/tuning';
import { GLOSSARY } from '../src/data/glossary';
import { TEXT } from '../src/data/text';
import { RESOLVE_STEPS } from '../src/client/screenText';
import { bestRange, damageAt, flightOf } from '../src/rules/cards';
import { cardText } from '../src/rules/describe';
import { haulAt } from '../src/rules/run';

const RANGES: RangeIndex[] = [0, 1, 2];
const HULL_IDS = Object.keys(HULLS) as HullClassId[];
const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];
const CAPTAIN_IDS = Object.keys(CAPTAINS) as CaptainId[];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct = (x: number) => `${Math.round(100 * x)}%`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
const table = (head: string[], rows: (string | number)[][]) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');

/** When a shot lands, in words. */
const lands = (flight: number) => (flight === 0 ? 'at once' : `${plural(flight, 'round')} later`);
/** When a kind's shots land: one phrase when it is the same from every band, else one per band it fires from. */
function landsFrom(flight: readonly number[], fires: (r: RangeIndex) => boolean): string {
  const from = RANGES.filter(fires);
  if (new Set(from.map((r) => flight[r])).size <= 1) return lands(flight[from[0] ?? 0]);
  return from.map((r) => `${lands(flight[r])} from ${RANGE_NAMES[r]}`).join(', ');
}

/** The counter cards for a weapon kind: the cards whose stat stops that kind's shots (encounter.ts, shieldPhase). */
const COUNTER_STAT: Partial<Record<WeaponKind, keyof CardDef>> = { missile: 'intercept', kinetic: 'dodge' };
function countersOf(kind: WeaponKind): string {
  const stat = COUNTER_STAT[kind];
  const cards = stat ? CARD_ORDER.filter((id) => CARDS[id][stat]).map((id) => CARDS[id].name) : [];
  const move = kind === 'kinetic' && TUNING.moveDodge > 0 ? ['your own move'] : [];
  return [...cards, ...move, 'shields'].join(', ');
}

/** Where a card is found: hull classes that always carry it (core) or may draw it (pool, with its weight). */
function foundIn(id: CardId): string {
  const places = HULL_IDS.flatMap((h) => {
    const core = HULLS[h].core.filter((c) => c === id).length;
    const weight = HULLS[h].pool[id];
    const parts = [core ? `core ×${core}` : '', weight ? `pool ${weight}` : ''].filter(Boolean);
    return parts.length ? [`${HULLS[h].name} (${parts.join(', ')})`] : [];
  });
  return places.join(', ') || 'no hull class';
}

/** The comment after each number in the CaptainDef interface: what the number means. */
function captainNotes(tuningSource: string): Record<string, string> {
  const body = /export interface CaptainDef \{([\s\S]*?)\n\}/.exec(tuningSource)?.[1] ?? '';
  return Object.fromEntries([...body.matchAll(/^\s+(\w+): number; \/\/ (.+)$/gm)].map((m) => [m[1], m[2]]));
}

function cardSection(type: CardType, title: string, intro: string): string {
  const ids = CARD_ORDER.filter((id) => CARDS[id].type === type);
  const rows = ids.map((id) => [`**${CARDS[id].name}**`, CARDS[id].cost, cardText(CARDS[id]), foundIn(id)]);
  return [`### ${title}`, intro, table(['Card', 'Cost', 'Text', 'Found in'], rows)].filter(Boolean).join('\n\n');
}

function weaponSection(): string {
  const ids = CARD_ORDER.filter((id) => CARDS[id].type === 'weapon');
  const rows = ids.map((id) => {
    const c = CARDS[id];
    const best = bestRange(c);
    return [
      `**${c.name}**`,
      c.kind!,
      c.cost,
      ...RANGES.map((r) => (r === best ? `**${damageAt(c, r)}**` : damageAt(c, r) || '–')),
      landsFrom(RANGES.map((r) => flightOf(c, r)), (r) => damageAt(c, r) > 0),
      (damageAt(c, best) / Math.max(1, c.cost)).toFixed(1),
      foundIn(id),
    ];
  });
  return [
    '### Weapons',
    'Damage at each range, before Target Lock; the bold number is the range where it hits hardest. Per energy: its best damage for each point of energy it costs.',
    table(['Card', 'Kind', 'Cost', ...RANGE_NAMES, 'Lands', 'Per energy', 'Found in'], rows),
  ].join('\n\n');
}

/** How a run strings encounters together: hull, results, extraction, escalation and the haul (RUN). */
function runSection(): string {
  const { contact, tiers } = RUN;
  const names = (ids: string[], of: Record<string, { name: string }>) => ids.map((id) => of[id].name).join(', ');
  const tierRows = tiers.map((t, i) => {
    const last = i === tiers.length - 1 ? null : tiers[i + 1].from - 1;
    const span = last === null ? `${t.from} and on` : last === t.from ? `${t.from}` : `${t.from}–${last}`;
    return [span, names(t.hulls, HULLS), names(t.personas, PERSONAS)];
  });
  const shown = Array.from({ length: Math.max(8, tiers[tiers.length - 1].from + 3) }, (_, i) => i + 1);
  return [
    '## Runs',
    'A run strings encounters together with one build: the hull class you choose, its deck rolled from the class. Hull lost in a fight stays lost: nothing repairs it, so your hull is the run\'s clock.',
    [
      `- **Your hull:** ${RUN.hullScale}× your hull class's: ${HULL_IDS.map((h) => `${HULLS[h].name} ${Math.round(HULLS[h].hull * RUN.hullScale)}`).join(', ')}.`,
      `- **Contacts:** their max hull is ${contact.hullScale}× their class's, and they arrive with ${pct(contact.arriveMin)}–${pct(contact.arriveMax)} of it, as if mid-run.`,
      `- **Ghosts:** when the game has a ghost server, from encounter ${GHOSTS.from} on, ${pct(GHOSTS.share)} of contacts are a real player's build from a run that ended, flown by the AI with a captain drawn as an NPC's is, on the same hull scale. Close names the pilot by callsign, as it would a person.`,
      `- **A kill:** your streak goes up by 1, your haul grows by what the encounter pays, and you may take one of ${RUN.lootChoices} different cards drawn at random from their deck into yours. A pick not taken lapses at the next jump.`,
      '- **They disengage:** your streak goes up by 1. No haul, no loot.',
      '- **You disengage, or both do:** nothing changes but your hull.',
      '- **Your hull hits 0** (both ships at once included): the run is over, and its haul is lost.',
      RUN.stash
        ? '- **Extracting** between fights banks your haul as score (your best score is the highest you have banked) and stashes one card of your deck, added to every new run until the next extraction replaces it.'
        : '- **Extracting** between fights banks your haul as score (your best score is the highest you have banked). No card is stashed.',
    ].join('\n'),
    '### Escalation',
    'Every encounter, won or disengaged, counts toward the next tier: contacts get tougher by pattern, not by hull.',
    table(['Encounters', 'Hull classes', 'Personas'], tierRows),
    '### Haul',
    `What a kill pays: ${RUN.haul.first} at encounter 1, ×${RUN.haul.growth} for each encounter after, rounded.`,
    table(['Encounter', ...shown.map(String)], [['A kill pays', ...shown.map(haulAt)]]),
  ].join('\n\n');
}

/** The game's vocabulary (src/data/glossary.ts): each word the player reads, what it means, its name in the code, and the words it replaced. */
function glossarySection(): string {
  const retired = (t: (typeof GLOSSARY)[number]) => (t.retires ?? []).map((r) => (typeof r === 'string' ? r : r.shown)).join(', ');
  return [
    '## Glossary',
    "The one word the game uses for each mechanic, chosen by the owner; `tests/terms.test.ts` fails on a replaced word in anything the player reads. The code keeps its own names.",
    table(['Term', 'Means', 'In the code', 'Replaces'], GLOSSARY.map((t) => [`**${t.term}**`, t.means, t.code, retired(t)])),
  ].join('\n\n');
}

function hullSection(id: HullClassId): string {
  const h = HULLS[id];
  const count = (cards: CardId[]) => {
    const n = new Map<CardId, number>();
    for (const c of cards) n.set(c, (n.get(c) ?? 0) + 1);
    return CARD_ORDER.filter((c) => n.has(c)).map((c) => `${CARDS[c].name}${n.get(c)! > 1 ? ` ×${n.get(c)}` : ''}`);
  };
  const pool = CARD_ORDER.filter((c) => h.pool[c]);
  const weight = sum(pool.map((c) => h.pool[c]!));
  const drawn = Math.max(0, TUNING.deckSize - h.core.length);
  const coreGuns = (r: RangeIndex) => sum(h.core.map((c) => damageAt(CARDS[c], r)));
  return [
    `### ${h.name}`,
    h.about,
    [
      `- **Hull:** ${h.hull}`,
      `- **Core** (always in the deck): ${count(h.core).join(', ')}`,
      `- **Pool:** the other ${plural(drawn, 'card')} of its ${TUNING.deckSize}-card deck are drawn from these, by weight (no more than ${TUNING.maxCopies} of a card in all): ` +
        pool.map((c) => `${CARDS[c].name} ${h.pool[c]} (${pct(h.pool[c]! / weight)})`).join(', '),
      `- **Core weapons together deal:** ${RANGES.map((r) => `${coreGuns(r)} at ${RANGE_NAMES[r]}`).join(', ')}`,
    ].join('\n'),
  ].join('\n\n');
}

export function wiki(tuningSource: string): string {
  const notes = captainNotes(tuningSource);
  const params = Object.keys(CAPTAINS[CAPTAIN_IDS[0]]).filter((k) => typeof CAPTAINS[CAPTAIN_IDS[0]][k as keyof (typeof CAPTAINS)['reckless']] === 'number');
  const R = TUNING.reveal;
  const shows: [number, string][] = [
    [R.hullClass, 'their hull class'],
    [R.deckList, 'their deck list'],
    [R.hand, 'their hand'],
    [R.pilot, 'who the pilot is'],
    [R.hull, 'their hull'],
    [R.energy, 'their stored energy'],
  ];
  const levelRows = Array.from({ length: R.max - R.min + 1 }, (_, i) => R.min + i).map((level) => {
    const at = RANGES.filter((r) => R.byRange[r] === level).map((r) => RANGE_NAMES[r]);
    const below = RANGES.filter((r) => R.byRange[r] === level - 1).map((r) => RANGE_NAMES[r]);
    const reached = at.length ? at.join(', ') : below.length ? `${below.join(', ')}, with an Active Scan` : 'Active Scans';
    return [level, reached, shows.filter(([l]) => l === level).map(([, s]) => s).join(', ')];
  });

  const sections = [
    '# Contact: Unknown wiki',
    'Every ship, persona, card and weapon in the game, with its numbers from `src/data/tuning.ts`. ' +
      'This page is generated: run `npm run wiki` after changing tuning.ts, and don\'t edit it by hand (`tests/wiki.test.ts` fails when it falls behind). ' +
      'SPEC.md has the design and the reasons behind it.',
    '- [Rules at a glance](#rules-at-a-glance)\n- [Weapon kinds](#weapon-kinds)\n- [Cards](#cards)\n- [Hull classes](#hull-classes)\n- [NPC personas](#npc-personas)\n- [Captains](#captains)\n- [Runs](#runs)\n- [Glossary](#glossary)',

    '## Rules at a glance',
    [
      `- **Round:** both ships draw back to ${TUNING.handSize} cards and gain ${TUNING.energyPerTurn} energy (unspent energy carries over, up to ${TUNING.energyMax}), then commit their actions face-down; the actions reveal and resolve together, in steps: ${RESOLVE_STEPS.map((step) => TEXT.help.steps[step].toLowerCase()).join(', ')}. An action is a card or an ability.`,
      `- **Decks:** ${TUNING.deckSize} cards, no more than ${TUNING.maxCopies} of one card: the hull class's core, the rest drawn from its pool.`,
      `- **Range:** ${RANGE_NAMES.join(', ')}. Encounters start at ${RANGE_NAMES[TUNING.startRange]}. Both ships' moves add up.`,
      ...(TUNING.moveDodge > 0
        ? [
            `- **Moving dodges kinetic shots:** a ship whose own actions would move it from where the round started (Thrust, or a maneuver card that moves) dodges the ${TUNING.moveDodge === 1 ? 'hardest kinetic shot' : `${TUNING.moveDodge} hardest kinetic shots`} landing on it that round, after any Evasive Roll's. A move that can't go anywhere (in at Close, out at Long) dodges nothing, nor does one the enemy's move cancels or Station Keep holds: the range must change. A Tractor pull is not a move, and a ship held by any Tackle dodges nothing by moving, unless a Jammer breaks the Tackle. Moving never dodges missiles or energy shots.`,
          ]
        : []),
    ].join('\n'),
    '### Abilities',
    'Actions with no card: always available, whatever the hand holds.',
    table(
      ['Ability', 'Cost', 'Effect'],
      [
        ['**Thrust**', `${TUNING.thrust.cost} energy`, `Move ${plural(TUNING.thrust.move, 'range band')} in or out.`],
        ['**Brace**', `${TUNING.brace.cost} energy`, `Block ${TUNING.brace.shield} damage this round.`],
        ['**Redraw**', `${TUNING.redraw.cost} energy`, 'Draw a whole new hand, then discard the old one. Once a round, before you commit.'],
        [
          '**Disengage**',
          `${RANGES.map((r) => `${TUNING.disengage.toll[r]} hull at ${RANGE_NAMES[r]}`).join(', ')}`,
          `Leave before anything else resolves, escaping the shots in flight; the enemy wins. Allowed from Long to ${RANGE_NAMES[TUNING.disengage.closest]}; refused if the toll would take the last hull or a Scrambler holds the ship.`,
        ],
      ],
    ),
    '### Sensors',
    'Range sets how deep your sensors see; an Active Scan sees one level deeper next round, and an enemy Jammer one level less.',
    table(['Level', 'Reached at', 'Shows'], levelRows),

    '## Weapon kinds',
    'A weapon\'s kind sets its damage at each range (a share of the card\'s damage, rounded, at least 1; Target Lock adds after) and when its shot lands. Shots in flight are seen by both ships.',
    table(
      ['Kind', 'Hits hardest at', ...RANGE_NAMES, 'Lands', 'Stopped by'],
      WEAPON_KINDS.map((k) => {
        const w = TUNING.weapons[k];
        const best = RANGES.reduce((b, r) => (w.bands[r] > w.bands[b] ? r : b), RANGES[0]);
        return [`**${k}**`, RANGE_NAMES[best], ...RANGES.map((r) => (w.bands[r] ? pct(w.bands[r]) : 'can\'t fire')), landsFrom(w.flight, (r) => w.bands[r] > 0), countersOf(k)];
      }),
    ),

    '## Cards',
    `Card text fills in each card's numbers. Found in: the hull classes that always carry the card (core) or may draw it (pool, with its weight).`,
    weaponSection(),
    cardSection('maneuver', 'Maneuvers', 'Resolve first, so they set the range the weapons fire at.'),
    cardSection('sensor', 'Sensors', 'Resolve second.'),
    cardSection('shield', 'Shields', 'Resolve third, against the shots that land this round.'),
    cardSection('tackle', 'Tackle', `Fire with the weapons, at ${TUNING.tackle.ranges.map((r) => RANGE_NAMES[r]).join(' and ')}, and land at once; the effect holds the enemy next round.${TUNING.moveDodge > 0 ? " While any of them holds a ship, its own moves don't dodge kinetic shots." : ''} A Jammer breaks it.`),

    '## Hull classes',
    `Each contact's hull class is drawn at random from its encounter's tier ([Runs](#runs)). ${HULL_IDS.map((h) => `[${HULLS[h].name}](#${anchor(HULLS[h].name)})`).join(', ')}.`,
    ...HULL_IDS.map(hullSection),

    '## NPC personas',
    'Each NPC pilot is a persona: a name the sensors reveal at Close, a line on its habits (shown in the log then), and the captain it flies by. Any persona flies any hull class; each encounter draws both at random from its tier ([Runs](#runs)).',
    table(
      ['Persona', 'Captain', 'Habits'],
      PERSONA_IDS.map((p) => [`**${PERSONAS[p].name}**`, `[${CAPTAINS[PERSONAS[p].captain].name}](#captains)`, PERSONAS[p].blurb]),
    ),

    '## Captains',
    'A captain is a playstyle: the numbers the AI decides by. It scores every commit it can afford, and most numbers are what something is worth to it, in points of damage dealt.',
    table(
      ['Number', ...CAPTAIN_IDS.map((c) => CAPTAINS[c].name), 'What it means'],
      params.map((k) => [`\`${k}\``, ...CAPTAIN_IDS.map((c) => CAPTAINS[c][k as keyof (typeof CAPTAINS)[CaptainId]]), notes[k] ?? '']),
    ),

    runSection(),
    glossarySection(),
  ];
  return sections.join('\n\n') + '\n';
}

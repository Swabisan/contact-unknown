/**
 * The hand-made builds the ghost server starts from (SPEC, Multiplayer: "Seed the ghosts with
 * hand-made builds at launch"), so the first players meet ghosts before anyone has finished a run.
 * Each is a hull class's core cards, a deck filled out by hand in its style, and the loot a run
 * reaching `reached` might have taken. Real builds push them out once GHOSTS.server.cap is full.
 *
 * A seed's callsign is two places in TEXT.callsign's word lists, not words of its own, so it is
 * always one the lists make and passes checkGhost whatever words the owner writes there.
 */
import { TEXT } from '../data/text';
import type { CardId, HullClassId } from '../data/tuning';
import type { GhostBuild } from '../rules/ghost';
import { fill } from '../rules/words';

interface Seed {
  /** The callsign's words: a place in TEXT.callsign.first, and one in second (wrapping past the end). */
  words: [number, number];
  hullClass: HullClassId;
  cards: CardId[];
  reached: number;
}

const SEEDS: Seed[] = [
  {
    // A brawler that pins and burns, with a Railgun taken from a kill.
    words: [0, 10],
    hullClass: 'corvette',
    cards: ['laser', 'laser', 'lance', 'afterburner', 'tractor', 'evasive', 'lance', 'lock', 'lock', 'scrambler', 'deflector', 'laser', 'web', 'railgun'],
    reached: 4,
  },
  {
    // Kinetic at Medium, shields against missiles, and a Siege Lance for a brawler that gets past.
    words: [3, 4],
    hullClass: 'frigate',
    cards: ['railgun', 'railgun', 'autocannon', 'swarm', 'web', 'laser', 'autocannon', 'pointDefense', 'pointDefense', 'deflector', 'lock', 'evasive', 'lance', 'torpedo'],
    reached: 5,
  },
  {
    // Missiles from Long, held there with Station Keep and Hard Reverse.
    words: [13, 7],
    hullClass: 'monitor',
    cards: ['torpedo', 'torpedo', 'swarm', 'swarm', 'pointDefense', 'deflector', 'aegis', 'aegis', 'reverse', 'stationKeep', 'scan', 'torpedo', 'jammer'],
    reached: 3,
  },
  {
    // Webs and a Tractor to pin, Railguns to land on the pinned.
    words: [9, 9],
    hullClass: 'interdictor',
    cards: ['railgun', 'railgun', 'autocannon', 'laser', 'web', 'scrambler', 'web', 'tractor', 'stationKeep', 'deflector', 'pointDefense', 'pointDefense', 'lock', 'railgun', 'evasive'],
    reached: 6,
  },
  {
    // Shields first, and a big gun for every range.
    words: [11, 1],
    hullClass: 'ironclad',
    cards: ['aegis', 'deflector', 'pointDefense', 'torpedo', 'railgun', 'lance', 'aegis', 'deflector', 'lock', 'lock', 'stationKeep', 'scan', 'lance', 'laser', 'jammer'],
    reached: 7,
  },
  {
    // All in at Close: every laser and lance it could find.
    words: [4, 3],
    hullClass: 'corvette',
    cards: ['laser', 'laser', 'lance', 'afterburner', 'tractor', 'evasive', 'laser', 'lance', 'lance', 'lock', 'lock', 'jammer', 'laser', 'lance', 'afterburner', 'deflector'],
    reached: 8,
  },
  {
    // A missile boat that picked up Railguns for anyone who closes to Medium.
    words: [6, 13],
    hullClass: 'monitor',
    cards: ['torpedo', 'torpedo', 'swarm', 'swarm', 'pointDefense', 'deflector', 'scan', 'torpedo', 'swarm', 'aegis', 'aegis', 'reverse', 'jammer', 'railgun', 'railgun', 'stationKeep', 'pointDefense'],
    reached: 9,
  },
  {
    // Guns and missiles, early in a run.
    words: [15, 12],
    hullClass: 'frigate',
    cards: ['railgun', 'railgun', 'autocannon', 'swarm', 'web', 'laser', 'autocannon', 'autocannon', 'swarm', 'torpedo', 'deflector', 'pointDefense', 'scrambler'],
    reached: 3,
  },
];

/** The seed builds, their callsigns made from the word lists. */
export function seedGhosts(): GhostBuild[] {
  const { format, first, second } = TEXT.callsign;
  return SEEDS.map(({ words: [a, b], ...build }) => ({
    callsign: fill(format, { first: first[a % first.length], second: second[b % second.length] }),
    ...build,
    cards: [...build.cards],
  }));
}

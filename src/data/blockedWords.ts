/**
 * Words no callsign may hold: slurs, sexual words, profanity and hate symbols. Players see each
 * other's callsigns, so the check every callsign passes (checkCallsign in src/rules/callsign.ts)
 * refuses these, in the game and on the server alike. A word matches in any case, with a letter
 * repeated ("fuuuck"), or with a digit standing in for a letter ("sh1t").
 *
 * Write each in lower case, letters and digits only. Imports nothing.
 */
export const BLOCKED = {
  /** Refused wherever their letters appear in a row, inside a longer word or across spaces ("Fu Ck"). */
  anywhere: [
    // Profanity
    'fuck', 'fck', 'phuck', 'shit', 'shyt', 'cunt', 'bitch', 'biatch', 'btch', 'whore', 'slut', 'twat', 'wanker',
    'piss', 'bollock', 'asshole', 'arsehole', 'jackass', 'dumbass', 'bastard', 'dickhead', 'cocksuck', 'bellend',
    'douchebag',
    // Sexual
    'porn', 'dildo', 'penis', 'vagina', 'pussy', 'jizz', 'blowjob', 'handjob', 'rimjob', 'orgasm', 'clitoris',
    'titty', 'titties', 'nipple', 'milf', 'hentai', 'incest', 'pedophil', 'paedophil', 'molest', 'cumshot',
    'bukkake', 'fellatio', 'masturbat', 'jerkoff', 'testicle', 'scrotum', 'ballsack', 'nutsack', 'smegma',
    'buttplug', 'butthole', 'shemale', 'skank', 'cameltoe', 'queef', 'felch',
    // Slurs
    'nigg', 'faggot', 'fagot', 'tranny', 'retard', 'mongoloid', 'chink', 'wetback', 'jigaboo', 'porchmonkey',
    'junglebunny', 'towelhead', 'raghead', 'cameljockey', 'zipperhead', 'golliwog', 'redskin',
    // Hate
    'nazi', 'hitler', 'siegheil', 'kkk', '1488', 'whitepower', 'whitepride',
    // Harm
    'killyourself',
  ],
  /**
   * Refused only when whole words of the callsign spell them, with an s or more after ("Cock Pit",
   * "A S S"): short words that hide inside innocent ones, so "Cockpit", "Grape", "Bass" and "Sextant" pass.
   */
  whole: [
    'ass', 'arse', 'cock', 'dick', 'prick', 'wank', 'cum', 'anal', 'anus', 'rape', 'rapist', 'pedo', 'paedo',
    'sex', 'sexy', 'nude', 'horny', 'tits', 'boob', 'clit', 'thot', 'hoe', 'semen', 'sperm',
    'fag', 'dyke', 'spaz', 'spastic', 'gook', 'spic', 'spick', 'beaner', 'kike', 'yid', 'heeb', 'coon', 'sambo',
    'darkie', 'paki', 'wog', 'jap', 'wop', 'dago', 'squaw', 'negro', 'honky',
    'heil', 'klan', 'kys',
  ],
};

/**
 * Every sentence the player reads, in one place (CLAUDE.md rule 2): rewrite the words here and no
 * code changes, as tuning.ts holds every number. Card, hull class, persona and range names, card
 * text, hull blurbs (`about`) and persona blurbs stay in tuning.ts, beside their numbers.
 *
 * Slots: `{name}` is filled in by the code that shows the sentence, with a number from tuning.ts
 * or the game, or with other words from this file. `{s:name}` adds an s unless `name` is 1. A
 * sentence may drop a slot, but it can only use the slots it has now: one its caller doesn't fill
 * fails the typecheck and `npm test` (tests/text.test.ts).
 *
 * Some entries are pieces of a longer sentence. A piece's leading space or punctuation is part of
 * it: ' The fight cost you {hull} hull.' follows the sentence before it, and '' would leave it out.
 * Two spaces before a key on a button ('COMMIT  Space') set the key apart. Names the screen shows
 * in capitals (a card, a hull class, a weapon kind) are written in any case and set in capitals
 * there. Keys named in a sentence are only words: the keys themselves are bound in the code.
 * Imports nothing, so the rules (src/rules/, which the server will reuse) and the screens share it.
 */
export const TEXT = {
  /** Joining a list of words: "Long, Medium and Close"; "Long, Medium or Close". */
  list: { comma: ', ', and: ' and ', or: ' or ' },
  /** A card's name after "a" or "an", by its first letter ("an Autocannon"). */
  article: { an: 'an {name}', a: 'a {name}' },

  /** The game's name: the browser tab, and the title screen in capitals. */
  game: 'Contact: Unknown',

  // ── The title ──────────────────────────────────────────────────────
  title: {
    name: 'CONTACT: UNKNOWN',
    pitch:
      'Two warships make contact in uncharted space. The more you commit, the more you learn about your enemy. Winners loot, and losers start a new run.',
    stash: 'STASH',
    /** Over the stash card's details. */
    stashHeader: 'STARTS YOUR NEXT RUN',
    stashEmpty: 'Empty. Extracting from a run stashes one card here, to start your next run with.',
    best: 'BEST SCORE',
    /** Beside the best score: before your first extraction, then after. */
    bestNone: 'Extract from a run to bank your haul as a score.',
    bestNote: 'Your highest banked haul.',
    start: 'START RUN  Space',
    footer: 'Space or Enter starts',
    /** Under the name after an extraction. */
    extracted: 'Extracted after {encounters} encounter{s:encounters}: {haul} banked.{newBest}',
    newBest: ' A new best score!',
    /** Your callsign, shown only when the game has a ghost server (slice 14). */
    callsign: 'CALLSIGN',
    callsignNote: 'When a run ends, your ship and deck fly on under this name, and other players may meet them.',
    /** The button that rolls another callsign: about 20 characters fit it. */
    reroll: 'NEW CALLSIGN  C',
    /** The button that opens the guided first fight, and its key in the footer, after `footer`. */
    tutorial: '[write: button: play the tutorial, key T]',
    footerTutorial: '[write: footer: T tutorial]',
    /** A first launch, nothing saved yet: START RUN offers the tutorial first. */
    offer: {
      title: '[write: heading: first time here?]',
      text: '[write: one guided fight teaches the game a turn at a time; offered once, never forced, and it touches no run or score]',
      tutorial: '[write: button: play the tutorial, key T]',
      start: '[write: button: skip it and start a run, key Space]',
      footer: '[write: footer: T tutorial, Space start a run, Esc back]',
    },
  },

  /**
   * Callsigns (slice 14): the name other players meet your build under, a word from each list
   * joined by `format`, so there is no free text and nothing to moderate. The ghost server takes
   * only callsigns these lists make, so changing a word retires the stored builds that use it.
   * The contact line shows a whole callsign in capitals, where about 30 characters fit.
   */
  callsign: {
    format: '{first} {second}',
    first: ['Ashen', 'Amber', 'Bitter', 'Cobalt', 'Crimson', 'Distant', 'Frost', 'Grey', 'Hollow', 'Iron', 'Pale', 'Quiet', 'Silent', 'Solar', 'Static', 'Storm'],
    second: ['Altair', 'Anvil', 'Compass', 'Falcon', 'Heron', 'Hound', 'Kestrel', 'Lantern', 'Moth', 'Needle', 'Pike', 'Polaris', 'Raven', 'Rigel', 'Sextant', 'Vega'],
  },

  /** A number that isn't there yet: no best score before your first extraction. */
  none: '—',

  // ── The how-to-play panel: a cheat sheet (on the title, and H over any screen) ───
  /**
   * The core principles, drawn with the fight's own icons and few words. Where the game already
   * has words for an idea (the inspector's key, the buttons, the screens' titles, a card's name),
   * the sheet shows those. Each entry here says how much room it has: a label wraps past that,
   * and the rows below it move down. Entries marked [write: …] are the owner's to write.
   */
  help: {
    title: 'HOW TO PLAY',
    /** Top right, over a fight or a screen between fights. */
    close: 'H or Esc closes',
    keys: 'I deck inspector · M sound · H this panel',

    turnTitle: 'Each Round',
    /** Under a fan of {hand} cards and {energy} energy pips of {max}: about 15 characters a line, two lines. */
    draw: 'Draw {hand} cards\nGain +{energy} energy',
    /** Under your card's back and theirs, left of the buttons: about 14 characters a line, two lines. */
    commit: 'Spend energy on actions',
    /** Under both cards face-up: about 14 characters a line, two lines. */
    reveal: 'COMMIT to resolve round',
    /** Left of the six steps a turn resolves in: about 15 characters a line, two lines. */
    resolve: 'Action Resolution',
    /** Beside each step's glyph, in resolveTurn's order (src/rules/encounter.ts): about 10 characters a line, two lines. */
    steps: {
      disengage: 'DISENGAGE',
      maneuvers: 'MOVE',
      sensors: 'SCAN',
      shields: 'DEFEND',
      weapons: 'Attack',
      hull: 'New Round',
    },
    /** Drawn bright, after your energy going from full to none: one line, about 60 characters. */
    spendAll: 'You may store a maximum of 6 energy to play actions. \nActions are cards or abilities.',

    rangeTitle: 'RANGE AND WEAPONS',
    /** The weapon kinds' table: its column heads, and its words. */
    lands: 'LANDS',
    stoppedBy: 'STOPPED BY',
    shieldsOnly: 'only shields',
    /** After the card that stops kinetic shots, beside a move's glyph, while moving dodges them: about 14 characters. */
    orMove: 'Move',
    /** A kind's share of a card's damage at a band. */
    shares: { full: 'full', none: '—', half: '½', quarter: '¼', threeQuarters: '¾', over: '×{factor}', percent: '{percent}%' },
    /** The disengage row's words, after its toll at each band: one line, about 55 characters. */
    escape: 'Escaping damages your hull and skips the fight',
    /** The sensors row's head, beside the eye, about 16 characters. What each band shows is TEXT.fight.reveals. */
    sensors: 'Scan',
    /** The shields row's head, beside a shield, about 16 characters. */
    shields: 'DEFEND',
    /** After Brace and the shield cards' names: one line, about 45 characters. */
    shieldsNote: 'Certain actions (Point Defense) cancel the next attack. These effects are stackable.',

    screenTitle: 'LEGEND',
    /** Beside a shot in flight at you: about 32 characters a line, two lines. */
    incoming: 'Incoming missile. \n"Take 4 damage in 2 turns."',
    /** Beside a solid box and a dashed one: about 32 characters a line, two lines. */
    dashed: 'Different actions may change range.',
    /** Beside a red line: about 32 characters a line, two lines. */
    danger: 'Hover over actions to see effects.',
    /** Beside THREAT: about 32 characters a line, two lines. */
    threat: 'Max potential damage this round.',

    /** TACKLE's title is the card type's name (TEXT.types). Beside the hold glyph: about 32 characters a line, two lines. */
    hold: 'Some actions restrict movement.',

    runTitle: 'HP / HULL',
    /** Drawn bright on the head's line, beside a hull bar: about 60 characters. */
    noRepair: 'When your HP reaches 0, your run is finished.',
    /** Beside each screen's name (LOOT, FIGHT ON, EXTRACT, DESTROYED): one line, about 32 characters. */
    loot: 'Defeat opponents to loot cards.',
    fightOn: 'Opponents get stronger each encounter.',
    extract: 'End your run, stash a card reward.',
    destroyed: 'Forfeit loot, start a new run.',
  },

  // ── The guided first fight (src/client/tutorialFight.ts) ─────────
  tutorial: {
    /**
     * Each step's sentence, shown beside the part of the screen it points at, in the order the
     * fight reaches them (TUTORIAL_STEPS). Several steps may share one. Any step's sentence may use
     * any of these slots: {card} the card the step names; {band} the band the ships are in; {to} the
     * band your draft takes them to if they hold still; {hand} the hand size; {energy} and {max}
     * energy a turn and the cap; {toll} the disengage toll where the ships are; {hp} the enemy's hull.
     */
    steps: {
      // Turn 1, at Long.
      contact: '[write: a contact at {band} range; your sensors show only its hull class, and more as you close]',
      bands: '[write: the three range lines, Long, Medium and Close; each weapon kind hits hardest in its own band: missiles at Long, kinetic at Medium, energy at Close]',
      hand: '[write: your hand: {hand} cards, refilled every turn]',
      energy: '[write: your energy: {energy} more each turn, kept up to {max}; each card costs the pips in its corner]',
      hover: '[write: point at the {card} to read it]',
      details: '[write: its details: the damage at each band, the band you are in boxed, and when its shot lands]',
      projection: '[write: the viewport shows what it would do: where the shot flies, its damage, and the turns until it lands]',
      pick: '[write: pick the {card}: press its number or click it]',
      spendAll: '[write: a turn plays as many cards as your energy covers; spend it all: pick the {card} too]',
      commit: '[write: commit: your cards go face-down, and so do theirs; Space]',
      faceOff: '[write: the face-off: both commits turn over at once and resolve together]',
      inFlight: '[write: shots in flight: theirs fall toward you, yours climb toward them; the number is the damage, the ring the turns until it lands]',
      // Turn 2.
      incoming: '[write: two of their shots land next turn, a missile and a kinetic slug; each wears the icon of the card that stops it, lit when you hold that card]',
      inspect: '[write: open your deck inspector: press I or click your deck]',
      inspector: '[write: your whole deck, your draw pile and your discard, grouped so the draw order stays hidden; I or Esc closes it]',
      keepEnergy: '[write: fire one more {card} from {band}, and keep the rest of your energy: unspent energy carries over, and next turn you need it]',
      commitAgain: '[write: commit, Space]',
      // Turn 3: both their shots land.
      bothLand: '[write: both their shots land this turn, and your missiles land on them]',
      pointDefense: '[write: Point Defense shoots down the hardest missile landing on you: pick the {card}]',
      dodge: '[write: a move of your own dodges the hardest kinetic shot landing on you: Thrust in, E]',
      dashed: '[write: the dashed box: your move takes the fight to {to} if they hold still; their move counts too, so it is a forecast, not a fact]',
      web: '[write: at Medium their moves can dodge your kinetic shots too; a Web holds them so their moves won’t dodge next turn: pick the {card}]',
      railgun: '[write: the {card} hits hardest at Medium and lands next turn, while the Web holds them]',
      commitAll: '[write: all your energy is spent: commit]',
      stopped: '[write: Point Defense shot their missile down, and your move dodged their slug]',
      webbed: '[write: the Web landed: next turn their Thrust costs more, and their moves won’t dodge]',
      // Turn 4, at Medium.
      deckList: '[write: at {band} your sensors show their deck list]',
      closeIn: '[write: their slug lands this turn: Thrust in again, to dodge it and close to Close]',
      lance: '[write: energy hits hardest at Close and lands at once: pick the {card}]',
      pinned: '[write: they moved, but the Web held them: your Railgun hit]',
      identified: '[write: at {band} your sensors identify the pilot and show their hand]',
      // Turn 5, at Close.
      threat: '[write: the threat number: the most their hand could launch at this band this turn]',
      disengage: '[write: when the threat is more than you can take, Disengage, D, escapes every shot in flight but gives up the win; its toll in hull rises as you close: {toll} here]',
      finish: '[write: they have {hp} hull left: pick the {card}]',
      finishToo: '[write: and the {card}: from Close a kinetic shot lands at once]',
      shield: '[write: raise a {card} against what they fire back]',
      // After the fight.
      won: '[write: enemy destroyed; both ships took their damage at once]',
      hull: '[write: in a run your hull never repairs: what you lose stays lost from fight to fight]',
      loot: '[write: a kill lets you take a card from the wreck and grows your haul; between fights, fight on, or extract to bank the haul as your score and stash a card for your next run]',
      start: '[write: that is the game: start your first run]',
    },
    /** Under a step's sentence: what goes on to the next step. {card}: the card it names. */
    hints: {
      next: '[write: Space or click goes on]',
      hover: '[write: point at the {card}, or reach it with the arrow keys]',
      pick: '[write: press the {card}’s number, or click it]',
      thrust: '[write: press E, or click IN]',
      inspect: '[write: press I, or click your deck]',
      uninspect: '[write: press I or Esc]',
      commit: '[write: press Space, or click COMMIT]',
      start: '[write: Space starts a run]',
    },
    /** In place of the hint when you try something the step doesn't ask for. {hint}: the step's hint. */
    nudge: '[write: says that is not this step; then: {hint}]',
    /** Which step this is, of how many. */
    counter: '{n}/{total}',
    /** At the corner of every step's sentence. */
    leave: '[write: Esc leaves the tutorial]',
    /** The last step's button. */
    startRun: '[write: button: start a run, key Space]',
  },

  /** When a shot lands, from its flight time: the how-to-play panel and the card details both say it so. */
  lands: {
    now: 'at once',
    next: 'next turn',
    later: 'in {turns} turns',
    /** Its flight from one band, for a kind whose flight differs by band. */
    from: '{when} from {band}',
  },

  // ── The fight ──────────────────────────────────────────────────────
  fight: {
    /** The contact line, top left. {pilot}: the persona's name, or unknownPilot. */
    contact: 'CONTACT: {pilot} · {hull}',
    unknownPilot: 'UNKNOWN',
    unknownHull: 'UNKNOWN HULL',
    hull: 'HULL',
    hp: '{hp}/{max}',
    threat: 'THREAT',
    unknownThreat: '?',
    /** Between the threat now and the threat at the band your draft moves to. */
    threatTo: '→',
    /** {seen}: the reveals up to your level, joined with commas. */
    sensors: 'Sensors {level}/{max} at {band}: {seen}.',
    /** What each sensors level shows, level 1 first. */
    reveals: ['hull class', 'deck list', 'hand and pilot', 'stored energy'],
    /** The Tackle on the enemy. */
    onThem: 'On them: {tackle}',
    deckList: 'DECK LIST',
    hand: 'HAND',
    energy: 'ENERGY',
    /** On the static over what your sensors don't show yet. */
    needs: 'needs {band}',
    /** A band label's disengage toll. */
    toll: '−{toll}',
    /** On a shot landing on you: what the shield your draft raises takes off it. */
    shieldOff: '−{blocked}',

    /** Your ship's panel. */
    you: 'YOU · {hull}',
    deck: 'DECK {deck} · DISCARD {discard}  I',
    noCards: 'No cards in hand.',
    run: 'ENCOUNTER {encounter} · STREAK {streak} · HAUL {haul} · BEST {best}',
    /** On a card in your hand that is in your commit. */
    inCommit: 'COMMIT',
    /** The Tackle on you, under your hand. {when}: thisTurn or nextTurn. The short one when several need a third line. */
    tackleOnYou: 'Tackle on you {when}: {tackle} (a Jammer breaks it)',
    tackleOnYouShort: 'On you {when}: {tackle}',
    thisTurn: 'this turn',
    nextTurn: 'next turn',
    /** What Tackle holding a ship does, joined with ' · '. Under a Scrambler the Web's cost goes unsaid. */
    held: {
      web: 'Web',
      webCost: 'Web, Thrust +{web}',
      tractor: 'Tractor, pulled {bands} closer',
      scrambler: 'Scrambler, no Thrust, maneuvers or disengage',
    },

    /** Messages under your hand when an action isn't allowed. {reason}: rejects. */
    cant: "Can't: {reason}.",
    refused: {
      range: 'You cannot disengage this close.',
      hull: 'Not enough hull to pay the disengage toll.',
      scrambled: 'Scrambled: you cannot disengage this turn.',
    },
    redrawUsed: 'You can redraw once a turn.',
    redrawCost: 'A redraw costs {cost} energy.',

    /** The buttons. {web}: webCost while a Web makes Thrust dearer. {pips}: a pip for each energy it costs. */
    out: '◀ OUT{web}  Q',
    in: 'IN{web} ▶  E',
    webCost: ' +{web}',
    brace: 'BRACE +{shield}  B',
    redraw: 'REDRAW {pips}  R',
    pip: '●',
    redrawSpent: 'REDRAW used',
    disengage: 'DISENGAGE −{toll}  D',
    noDisengage: 'NO DISENGAGE',
    scrambled: 'SCRAMBLED',
    cantPay: "CAN'T PAY −{toll}",
    commit: 'COMMIT  Space',
    commitDisengage: 'DISENGAGE  Space',
    energyLeft: '{energy} energy left',
    continue: 'CONTINUE  Space',

    /** The status line, over your hand. */
    status: {
      turn: 'TURN {turn} · Play every card your energy covers, then Space.{landing}{waste}',
      landing: '  {damage} damage lands this turn.',
      /** The same, when your draft stops or blocks some of it: {hull} is what reaches your hull. */
      landingTake: '  {damage} damage lands, you take {hull}.',
      waste: '  {energy} energy will be wasted.',
      disengaging: 'TURN {turn} · DISENGAGE: you leave before anything else resolves, paying {toll} hull. Space commits; D takes it back.',
      waiting: 'Waiting for the enemy to commit…',
      resolving: 'Resolving: disengage, maneuvers, sensors, shields, weapons…',
      over: 'Encounter over.',
      overContinue: 'Encounter over. Space continues.',
      watch: 'WATCH MODE · AI vs AI · turn {turn}. Reload without ?watch to play.',
    },

    /** The face-off: the row labels, and the tags under a card that didn't launch a shot. */
    faceoff: {
      you: 'YOU',
      enemy: 'ENEMY',
      noEffect: 'NO EFFECT HERE',
      onThem: 'ON THEM next turn',
      onYou: 'ON YOU next turn',
    },
    /** The plates for a commit's base actions in the face-off. */
    plates: {
      disengage: 'DISENGAGE',
      redraw: 'REDRAW',
      in: 'IN ▶',
      out: '◀ OUT',
      brace: 'BRACE +{shield}',
      nothing: 'NOTHING',
    },

    /** Words that flash on the viewport as the turn resolves. */
    moments: {
      rejected: 'COMMIT REJECTED',
      youDisengage: 'YOU DISENGAGE',
      pullsYou: 'TRACTOR PULLS YOU IN',
      pulled: 'PULLED IN',
      tackleBroken: 'TACKLE BROKEN',
      /** {card}: the Tackle card; {effect}: tackled. */
      tackledYou: '{card} ON YOU · next turn: {effect}',
      identified: 'PILOT IDENTIFIED: {pilot}',
      hitYou: '{card} −{damage}',
      blockedYou: '{card} BLOCKED',
      hitThem: '−{damage}',
      blocked: 'BLOCKED',
      intercepted: 'INTERCEPTED',
      dodged: 'DODGED',
    },
    /** What a Tackle card that lands on you does, on its banner. */
    tackled: {
      scrambler: 'no Thrust, maneuvers or disengage',
      tractor: 'pulled {bands} closer',
      web: 'Thrust +{web}',
    },

    /** The box at the end of a fight. */
    result: {
      mutual: 'MUTUAL DESTRUCTION',
      killed: 'ENEMY DESTROYED',
      lost: 'YOUR HULL IS GONE',
      win: 'You win.',
      winPaid: 'You win, and your haul grows by {paid}.',
      bothZero: 'Both hulls hit 0 in the same exchange.',
      destroyed: 'You were destroyed.',
      youRan: 'YOU DISENGAGED',
      theyRan: 'ENEMY DISENGAGED',
      bothRan: 'BOTH DISENGAGED',
      /** {noHaul}: in a run, where only a kill pays. */
      theyPaid: 'They paid {toll} hull to get away. You win{noHaul}.',
      noHaul: ', but only a kill pays haul',
      youPaid: 'You got away for {toll} hull. The enemy wins.',
      bothPaid: 'Both ships leave, and nobody wins. You paid {toll} hull.',
      pilot: 'The pilot was {pilot}.',
      noPilot: 'You never identified the pilot.',
      runOver: 'The run is over{haulLost}.',
      haulLost: ', and its haul of {haul} is lost',
      loot: 'Take a card from its wreck, then jump.',
      watchNext: 'Next encounter in a moment.',
    },

    /** The log column. Each line is the turn, who acted, and the line (log, below). */
    log: 'LOG',
    logKeys: 'H help   M sound {sound}',
    logLine: 'T{turn} {who}{text}',
    logYou: 'YOU ',
    logEnemy: 'ENEMY ',

    /** The deck inspector (I). */
    inspector: {
      title: 'DECK INSPECTOR',
      note: 'Piles are grouped by card: the draw order stays hidden. I or Esc closes.',
      deck: 'YOUR DECK · {count}',
      hand: 'IN HAND · {count}',
      draw: 'DRAW PILE · {count}',
      discard: 'DISCARD · {count}',
      empty: 'empty',
      /** The key to its icons. n: the number a badge or label stands for. */
      key: {
        band: 'range band',
        n: 'n',
        damage: 'damage at that band',
        here: "the band you're in",
        turns: 'turns until it lands',
        now: 'lands at once',
        tackle: 'Tackle reaches',
        missile: 'Point Defense stops missiles',
        kinetic: 'Evasive Roll stops kinetic',
        toll: '−n',
        disengage: 'hull to disengage',
        strength: "a kind's strength there",
      },
    },
    /** A line of their deck list. */
    deckLine: '{card} ×{count}',
  },

  // ── A card's details: the panel, and its projection on the viewport ─
  details: {
    /** Over the card's name: whose card it is. */
    card: 'CARD',
    yourCard: 'YOUR CARD',
    theirCard: 'THEIR CARD',
    /** A weapon's type line. */
    weapon: '{kind} · WEAPON',
    /** Your draft moves the ships to {band} if the enemy holds still: the band your shots would fire from. */
    still: '{band} if they hold still',
    /** A Tractor pull moves the ships to {band}, your draft aside, if the enemy holds still. */
    pulled: 'Pulled to {band} if they hold still',
    /** The Target Locks in your draft, in a weapon's damage. */
    lock: '+{lock} from {card}',
    /** A Tackle card's band row. */
    fires: 'fires',
    noFire: '—',
    /** When a weapon's shot lands. {when}: a lands phrase, or a lands.from for each band when its kind's flight differs by band (kinetic). */
    lands: 'Lands {when}.',
    stop: '{card} stops it as it lands.',
    shieldsOnly: 'Only shields stop it.',
    reach: 'Fires at {bands}.',
    reachNowhere: 'Fires nowhere.',
  },

  /** Each verb of the action language, as the words beside its glyph in the details and on the viewport. */
  effects: {
    hit: '{kind} shot',
    /** {way}: closer or farther; {when}: thisTurn or nextTurn. */
    move: 'range {bands} band{s:bands} {way} {when}',
    closer: 'closer',
    farther: 'farther',
    thisTurn: 'this turn',
    nextTurn: 'next turn',
    holdBoth: 'nobody moves {when}',
    holdWeb: 'Thrust costs +{web} {when}',
    holdScramble: 'no Thrust, maneuvers or disengage {when}',
    block: 'blocks {amount} this turn',
    /** {shot}: stopped. */
    stopOne: 'stops the hardest {shot} this turn',
    stopMany: 'stops the {count} hardest {shot}s this turn',
    see: 'sees {levels} level{s:levels} deeper next turn',
    jam: 'enemy sensors fail, then see {levels} level{s:levels} less',
    lock: '+{amount} damage on each weapon this turn',
    free: 'breaks the Tackle on its own ship',
  },
  /** What a card that stops shots stops, by kind. */
  stopped: { missile: 'missile', kinetic: 'kinetic shot', energy: 'energy shot' },

  /** The projection on the viewport. {effect}: its verb's words (effects). */
  projection: {
    cantReach: "can't reach at {band}",
    cantFire: "can't fire at {band}",
    already: 'already at {band}',
    moveTo: '{effect} · {band}',
    landsOnYou: '{effect} · {damage} lands on you',
    /** A stop card with nothing to stop. {shot}: stopped; {where}: you or them. */
    nothingLands: 'no {shot} lands on {where} this turn',
    /** The same, when such shots land but the rest of your draft already stops them. */
    nothingElseLands: 'no other {shot} lands on {where} this turn',
    you: 'you',
    them: 'them',
    /** On what a scan clears. */
    nextTurn: 'NEXT TURN',
    nothingToSee: '{effect}: nothing more to see here',
  },

  /** What any Tackle does to the ship it holds, besides its own effect, while moves dodge kinetic shots. */
  tackle: {
    pin: "{whose} moves won't dodge kinetic shots",
    its: 'its',
    their: 'their',
    your: 'your',
    /** After a Tackle card's text ({pin} in tuning.ts), started with a capital. */
    cardPin: ' {pin}.',
  },

  /** The weapon kinds and card types, as words. */
  kinds: { missile: 'missile', kinetic: 'kinetic', energy: 'energy' },
  types: { maneuver: 'maneuver', sensor: 'sensor', shield: 'shield', weapon: 'weapon', tackle: 'tackle' },

  /** Who a pilot is. */
  pilot: {
    npc: '{name}, an NPC',
    human: 'a human',
    /** A pilot named by callsign: a player, as far as anyone can tell, since a ghost reads the same. */
    callsign: '{callsign}, a player',
    /** On the contact line and when identified, for a human with no callsign. */
    humanTag: 'HUMAN',
  },

  // ── The screens between fights ─────────────────────────────────────
  /** A deck's lines on the loot, jump and destroyed screens, and in the inspector. */
  count: '{count} × {card}',
  /** The keys every screen shares, along the bottom. {sound}: on or off. */
  keys: { help: 'H how to play', sound: 'M sound {sound}', on: 'on', off: 'off' },
  /** Picking a card: a list's line, a panel's header ({key}: its number key), and the panel's place before a pick. */
  picker: {
    key: '{key}  ',
    tagged: '{tag} · {note}',
    pickOne: 'Pick a card to see it in full.',
  },

  /** Choosing the ship a run starts in: after START RUN, and after the destroyed screen. */
  ship: {
    title: 'CHOOSE YOUR SHIP',
    intro: 'Pick your ship. Each ship has a different playstyle. Stashed cards will be added to your deck.',
    /** On a ship's tile, under its name: its run hull. */
    hull: 'HULL {hull}',
    /** Under the picked ship's name: its run hull and how many cards its deck holds. */
    stats: 'HULL {hull} · {cards} CARDS',
    /** After the stash card's line in a deck. */
    fromStash: 'from your stash',
    /** Over a deck card's details: how many of it the picked ship's deck holds. */
    panelHeader: 'the {hull} carries {count}',
    /** Where a card's details show, before one is pointed at. */
    pointAt: 'Point at a card to see it in full.',
    back: 'BACK  Esc',
    launch: 'LAUNCH {hull}  Space',
    footer: '1–5 or arrows pick · down into its deck · Space, Enter or a second click launches · Esc back',
  },

  loot: {
    title: 'LOOT',
    /** {ship}: ship or unknownShip; {pilot}: pilot or noPilot. */
    intro: 'From the wreck of {ship}: {pilot}. Take one card from its deck; it joins yours.',
    ship: 'the {hull}',
    unknownShip: 'the unknown contact',
    pilot: 'its pilot was {pilot}',
    noPilot: 'its pilot was never identified',
    have: 'you have {count}',
    isNew: 'new to your deck',
    /** In the picked card's header. */
    tag: 'take',
    deck: 'YOUR DECK · {count}',
    leave: 'LEAVE IT  Esc',
    leaveNote: 'keep your deck as it is',
    take: 'TAKE {card}  Space',
    pick: 'PICK A CARD',
    footer: '1–9 or arrows pick · Space or a second click takes{leave}',
    footerLeave: ' · Esc leaves it',
  },

  jump: {
    title: 'JUMP',
    ship: 'YOUR {hull}',
    hull: 'HULL',
    hullValue: '{hull} / {max}',
    hullNote: 'Nothing repairs it: what you lose stays lost for the run.',
    streak: 'STREAK',
    streakNote: 'Wins this run.',
    haul: 'HAUL',
    haulNote: 'Lost if you are destroyed. Extract to bank it as your score.',
    best: 'BEST',
    bestNew: 'Extract now for a new best score.',
    bestNote: 'Your highest banked haul.',
    next: 'NEXT',
    nextValue: 'ENCOUNTER {encounter}',
    nextNote: 'Every encounter brings a tougher contact, and pays a bigger haul.',
    fightOn: 'FIGHT ON  F',
    fightOnNote: 'jump to encounter {encounter}',
    extract: 'EXTRACT  X',
    extractNote: 'bank {haul}{stash}, end the run',
    extractStash: ', stash a card',
    footer: 'F fight on · X extract · or arrows and Enter',
    /** What the fight you survived did to the run, under the heading, then what it cost. */
    outcomes: {
      kill: 'Enemy destroyed: your haul grows by {paid}.',
      enemyRan: 'The enemy disengaged: your streak grows, but only a kill pays haul.',
      youRan: 'You disengaged.',
      bothRan: 'Both ships disengaged, and nobody won.',
      destroyed: 'You were destroyed.',
    },
    cost: ' The fight cost you {hull} hull.',
    unhurt: ' You took no damage.',
    /** After the outcome, once you have looted. */
    lootTaken: ' The {card} joins your deck.',
    lootLeft: ' You left its cards behind.',
  },

  /** The jump's extract step: stashing a card. */
  extract: {
    title: 'EXTRACT: STASH ONE CARD',
    intro: 'It starts your next run in your deck.{replaces} Then your haul of {haul} is banked.',
    replaces: ' It replaces the {card} in your stash.',
    inStash: 'in your stash now',
    /** In the picked card's header. */
    tag: 'stash',
    back: 'BACK  Esc',
    bank: 'STASH {card} · BANK  Space',
    pick: 'PICK A CARD',
    footer: '1–9 or arrows pick · Space or a second click stashes · Esc back',
  },

  destroyed: {
    title: 'DESTROYED',
    /** {hit}: hitBy (with "A" or "An") or the ship alone, started with a capital. */
    lastHull: '{hit} took your last hull.',
    mutual: '{hit} took your last hull as yours took its: you destroyed each other.',
    hitBy: '{card} from {ship}',
    ship: 'the {hull}',
    unknownShip: 'an unknown contact',
    pilot: 'Its pilot was {pilot}.',
    noPilot: 'You never identified its pilot.',
    haulLost: 'HAUL LOST',
    streak: 'STREAK',
    encounter: 'ENCOUNTER',
    best: 'BEST SCORE',
    newBuild: 'YOUR NEW BUILD',
    build: 'HULL {hull} · {cards} CARDS',
    fromStash: 'from your stash',
    next: 'NEXT RUN  Space',
    footer: 'Space or Enter: next run',
  },

  // ── The log ────────────────────────────────────────────────────────
  /** One line for each moment of a fight. {card}: a card's name. */
  log: {
    commitRejected: 'commit rejected ({reason}): commits nothing',
    /** {paid}: paid, if it cost hull; {left}: leftBehind, if shots were in flight. */
    disengaged: 'disengages{paid}{left}',
    paid: ', paying {toll} hull',
    leftBehind: ' and leaving {shots} shot{s:shots} behind',
    redraw: 'Redraw: discards the hand and draws {drawn} new cards',
    tackleBroken: '{card} breaks the Tackle',
    pulled: 'pulled {bands} band{s:bands} closer by {card}',
    /** A shot that lands later. One that lands at once has only its hit or dodge line. */
    launched: '{card} launched: {damage} damage, lands T{lands}',
    /** {effect}: what the Tackle card does, below. */
    tackled: '{card} lands: {effect}',
    scrambled: 'no Thrust, maneuvers or disengage next turn',
    tractored: 'pulled {bands} band{s:bands} closer next turn',
    webbed: 'Thrust costs +{web} next turn',
    /** {played}: the commit, below, joined with commas. */
    revealed: 'reveals {played}',
    rangeHeld: '{card}: nobody changes range',
    rangeChanged: 'range {from} → {to}',
    sensorsJammed: 'sensors jammed',
    shieldsUp: 'shields up: {shield}',
    outOfRange: '{card}: out of range at {range}',
    shotDown: '{card}: shot down by {by}',
    dodged: '{card}: dodged',
    dodgedByMove: '{card}: dodged by moving',
    /** {blocked}: blocked, if a shield took some; {pinned}: pinned, if Tackle kept the target from dodging. */
    hit: '{card} hits for {damage}{blocked}{pinned}',
    blocked: ' ({blocked} blocked)',
    pinned: ': the target moved, but Tackle kept it from dodging',
    destroyed: 'hull breached: destroyed',
    /** {habits}: habits, for an NPC. */
    identified: 'identifies the pilot: {pilot}.{habits}',
    habits: ' {blurb}',
  },
  /** A commit as the log reveals it: its cards' names, then these. */
  played: {
    disengage: 'Disengage',
    thrustIn: 'Thrust in',
    thrustOut: 'Thrust out',
    brace: 'Brace',
    nothing: 'nothing',
  },
  /** Why the rules refuse a commit: in the log, and after "Can't:" under your hand. */
  rejects: {
    notAList: 'cards must be a list',
    pickedTwice: 'a card was picked twice',
    notInHand: 'no such card in hand',
    badThrust: 'bad thrust',
    tooClose: 'too close to disengage',
    scrambledRun: 'scrambled: cannot disengage',
    noHull: 'not enough hull to pay the disengage toll',
    scrambledMove: 'scrambled: no Thrust or maneuvers',
    energy: 'not enough energy',
  },
} as const;

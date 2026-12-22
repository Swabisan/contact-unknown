/**
 * Every sentence the player reads; names, card text and blurbs live in tuning.ts beside their numbers.
 * `{name}` is a slot the code fills, and `{s:name}` adds an s unless `name` is 1. A sentence may drop
 * a slot but not add one its caller doesn't fill: the typecheck fails.
 *
 * A piece of a longer sentence keeps its leading space: ' The fight cost you {hull} hull.' Two spaces
 * set a key apart on a button ('COMMIT  Space'). Imports nothing, so the rules and the screens share it.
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
      'Two warships make contact in uncharted space. Destroy them and take a card from their deck. Extract to bank your haul, or fight on and risk it all.',
    stash: 'STASH',
    /** Over the stash card's details. */
    stashHeader: 'STARTS YOUR NEXT RUN',
    stashEmpty: 'Empty. Extract from a run to stash a card here.',
    best: 'BEST SCORE',
    /** Beside the best score: before your first extraction, then after. */
    bestNone: 'Extract from a run to bank your haul as a score.',
    bestNote: 'Your highest banked haul.',
    start: 'START RUN  Space',
    footer: 'Space or Enter starts',
    /** Under the name after an extraction. */
    extracted: 'Extracted after {encounters} encounter{s:encounters}: {haul} banked.{newBest}',
    newBest: ' A new best score!',
    /** Your callsign, shown only when the game has a ghost server. */
    callsign: 'CALLSIGN',
    callsignNote: 'When a run ends, your ship and deck fly on under this name, and other players may meet them.',
    /** The button that rolls another callsign: about 20 characters fit it. */
    reroll: 'NEW CALLSIGN  C',
    /** On CALLSIGN's line, at its right end: E, or a click or tap on the field, lets you type your own. About 45 characters. */
    callsignEdit: 'Select or press E to type your own',
    callsignEditTouch: 'Tap it to type your own',
    /** Under your callsign while you type it, in place of callsignNote: one line, about 60 characters. */
    callsignTyping: 'Enter to save · Esc to cancel',
    /** The same on a touch screen, where NEW CALLSIGN turns into `cancel` while you type. */
    callsignTypingTouch: 'Done to save · CANCEL to put it back',
    cancel: 'CANCEL',
    /** Under your callsign while you type it, when what you typed can't be kept: one line each, about 60 characters. */
    callsignRefused: {
      /** Enter with nothing typed. */
      empty: 'You ain\'t a nobody.',
      /** A key past the length cap. {max}: the most characters a callsign holds. */
      long: 'Keep it to {max} characters.',
      /** A key that is no letter, digit or space. */
      chars: 'Letters, numbers and spaces only.',
      /** What you typed holds a blocked word (src/data/blockedWords.ts). */
      word: "Contains a restricted word. Pick another.",
    },
    /** The button that opens the guided first fight, and its key in the footer, after `footer`. */
    tutorial: 'TUTORIAL  T',
    footerTutorial: 'T plays the tutorial',
    /** A first launch, nothing saved yet: START RUN offers the tutorial first. */
    offer: {
      title: 'FIRST TIME?',
      text: 'Learn the game in one guided fight. Play it any time from the title.',
      tutorial: 'TUTORIAL  T',
      start: 'START RUN  Space',
      footer: 'T tutorial · Space starts a run · Esc back',
    },
  },

  /**
   * Rolled callsigns: a word from each list joined by `format`, your callsign until you type your own,
   * and C rolls another. Each must pass checkCallsign (src/rules/callsign.ts): GHOSTS.callsignMax
   * characters at most, letters, digits and spaces, no blocked word.
   */
  callsign: {
    format: '{first} {second}',
    first: ['Ashen', 'Amber', 'Bitter', 'Cobalt', 'Crimson', 'Distant', 'Frost', 'Grey', 'Hollow', 'Iron', 'Pale', 'Quiet', 'Silent', 'Solar', 'Static', 'Storm'],
    second: ['Altair', 'Anvil', 'Compass', 'Falcon', 'Heron', 'Hound', 'Kestrel', 'Lantern', 'Moth', 'Needle', 'Pike', 'Polaris', 'Raven', 'Rigel', 'Sextant', 'Vega'],
  },

  /** A number that isn't there yet: no best score before your first extraction. */
  none: '—',

  // ── The credits: an overlay the title's CREDITS button opens ───
  credits: {
    /** The title's button, beside TUTORIAL: about 8 characters fit it. */
    button: 'CREDITS',
    title: 'CREDITS',
    close: 'Esc or a click closes',
    closeTouch: 'Tap anywhere to close',
    /** Each credit: the words before the name, the name (large), a line under it, and a link a click opens ('' for none). */
    entries: [
      { lead: 'Game developed by', name: 'Michael Swanson', note: '', link: 'https://github.com/Swabisan' },
      { lead: 'With music courtesy of', name: 'Carver Frazier', note: 'Sandevistan Shuffle', link: 'https://soundcloud.com/carver_frazier' },
    ],
  },

  // ── The how-to-play panel: a cheat sheet (on the title, and H over any screen) ───
  /** The core principles, in the fight's own icons. Each entry notes its room; a longer label wraps. */
  help: {
    title: 'HOW TO PLAY',
    /** Top right, over a fight or a screen between fights. */
    close: 'H or Esc closes',
    closeTouch: 'Tap anywhere to close',
    /** Top right: the keys over a fight, and on the title and the screens between fights, where I does nothing. */
    keys: 'I deck inspector · M sound · H this panel',
    screenKeys: 'M sound · H this panel',

    turnTitle: 'Each Round',
    /** Under a fan of {hand} cards and {energy} energy pips of {max}: about 15 characters a line, two lines. */
    draw: 'Draw up to {hand}\nGain +{energy} energy',
    /** Under your card's back and theirs, left of the buttons: about 14 characters a line, two lines. */
    commit: 'Spend energy on actions',
    /** Under both cards face-up: about 14 characters a line, two lines. */
    reveal: 'COMMIT to resolve round',
    /** Left of the six steps a turn resolves in: about 15 characters a line, two lines. */
    resolve: 'Action Resolution',
    /** Beside each step's glyph, in resolveTurn's order (src/rules/encounter.ts): about 10 characters a line, two lines. */
    steps: {
      disengage: 'DISENGAGE',
      maneuvers: 'THRUST',
      sensors: 'SENSORS',
      shields: 'DEFEND',
      weapons: 'ATTACK',
      hull: 'END ROUND',
    },
    /** Drawn bright, after your energy going from full to none: one line, about 60 characters. {max}: the energy cap. */
    spendAll: 'You may store a maximum of {max} energy to play actions.\nActions are cards or abilities.',

    rangeTitle: 'RANGE AND WEAPONS',
    /** The weapon kinds' table: its column heads, and its words. */
    lands: 'LANDS',
    stoppedBy: 'STOPPED BY',
    shieldsOnly: 'only shields',
    /** After the card that stops kinetic shots, beside a move's glyph, while moving dodges them: about 14 characters. */
    orMove: 'THRUST',
    /** A kind's share of a card's damage at a band. */
    shares: { full: 'full', none: '—', half: '½', quarter: '¼', threeQuarters: '¾', over: '×{factor}', percent: '{percent}%' },
    /** The disengage row's words, after its toll at each band: one line, about 55 characters. */
    escape: 'Escaping forfeits the fight and damages your hull.',
    /** The sensors row's head, beside the eye, about 16 characters. What each band shows is TEXT.fight.reveals. */
    sensors: 'SENSORS',
    /** The shields row's head, beside a shield, about 16 characters. */
    shields: 'DEFEND',
    /** After Brace and the shield cards' names: one line, about 45 characters. */
    shieldsNote: 'Point Defense shoots down a missile as it lands. These effects are stackable.',

    screenTitle: 'LEGEND',
    /** Beside a shot in flight at you: about 32 characters a line, two lines. {damage} and {turns}: the shot's damage and rounds until it lands. */
    incoming: 'Incoming missile.\n"Take {damage} damage in {turns} round{s:turns}."',
    /** Beside a solid box and a dashed one: about 32 characters a line, two lines. */
    dashed: 'Dashed: what your actions change, if they hold still.',
    /** Beside a red line: about 32 characters a line, two lines. */
    danger: 'Hover over actions to see effects.',
    dangerTouch: 'Tap actions to see effects.',
    /** Beside THREAT: about 32 characters a line, two lines. */
    threat: 'Max potential damage this round.',

    /** TACKLE's title is the card type's name (TEXT.types). Beside the hold glyph: about 32 characters a line, two lines. */
    hold: 'Tackle cards hinder movement next round.',

    runTitle: 'HP / HULL',
    /** Drawn bright on the head's line, beside a hull bar: about 60 characters. */
    noRepair: 'When your hull reaches 0, your run is finished.',
    /** Beside each screen's name (LOOT, FIGHT ON, EXTRACT, DESTROYED): one line, about 32 characters. */
    loot: 'Destroy enemies to loot cards.',
    fightOn: 'Enemies get stronger, and kills pay more.',
    extract: 'End your run, bank your haul, stash a card.',
    destroyed: 'Lose your haul, start a new run.',
  },

  // ── The guided first fight (src/client/tutorialFight.ts) ─────────
  tutorial: {
    /**
     * Each step's sentence, in the order the fight reaches them. Any may use these slots: {card} the card
     * the step names; {band} the band the ships are in; {to} the band your draft takes them to; {hand} the
     * hand size; {energy} and {max} energy a round and the cap; {toll} the disengage toll; {hp} their hull.
     */
    steps: {
      // Turn 1, at Long.
      contact: 'A contact at {band} range. Your sensors show only its hull class; the closer you get, the more they show.',
      bands: 'The range lines: Long, Medium and Close. Each weapon kind hits hardest in its own band: missiles at Long, kinetic at Medium, energy at Close.',
      hand: 'Your hand. It refills to {hand} cards every round.',
      energy: 'Your energy. You gain {energy} each round and keep up to {max}. A card costs the pips in its corner.',
      hover: 'Point at the {card} to read it.',
      details: 'Its details: the damage it deals at each band, with yours boxed, and when its shot lands.',
      projection: 'The view shows what it would do: where the shot flies, its damage, and the rounds until it lands.',
      pick: 'Play the {card}.',
      spendAll: 'You may play every action your energy covers in one round. Spend it all: play the {card} too.',
      commit: 'Commit. Your actions go face-down, and so do theirs.',
      faceOff: 'The face-off: all cards turn over at once and resolve together.',
      inFlight: 'Shots in flight. Each shows its damage, and the ring counts the rounds until it lands.',
      // Turn 2.
      incoming: 'Two of their shots land next round: a missile and a kinetic slug. Each wears the icon of what stops it, lit when you hold that card.',
      inspect: 'Open your deck to see what is left to draw.',
      inspector: 'Your whole deck: the draw pile and the discard.',
      keepEnergy: 'Fire one more {card} from {band}, and keep the rest of your energy. It carries over, and next round you will need it.',
      commitAgain: 'Commit.',
      // Turn 3: both their shots land.
      bothLand: 'Both their shots land this round, and your missiles land on them.',
      pointDefense: '{card} shoots down the hardest missile landing on you. Play it.',
      dodge: 'Moving dodges the hardest kinetic shot landing on you. Thrust in.',
      dashed: 'A dashed box is a forecast: your Thrust takes the fight to {to}, if they hold still. Their moves count too.',
      web: "Their moves dodge your kinetic shots too. A {card} holds them: next round, their moves won't dodge. Play it.",
      railgun: 'The {card} hits hardest at Medium and lands next round, while the Web holds them. Play it.',
      commitAll: 'Your energy is all spent. Commit.',
      stopped: 'Point Defense shot down their missile, and your move dodged their slug.',
      webbed: "The Web landed. Next round their Thrust costs more, and their moves won't dodge your kinetic shots.",
      // Turn 4, at Medium.
      deckList: 'At {band} your sensors show their deck list and hull.',
      closeIn: 'Their slug lands this round. Thrust in again: you dodge it, and close the range.',
      lance: 'Energy weapons hit hardest at Close and land at once. Play the {card}.',
      pinned: 'They moved, but the Web held them: your Railgun hit.',
      identified: 'At {band} your sensors identify the pilot and show their hand.',
      // Turn 5, at Close.
      threat: 'The threat: the most damage their hand could fire at you this round.',
      disengage: 'If the threat is more than you can take, disengage. At the cost of some damage, you escape every shot in flight. Escaping forfeits any loot.',
      finish: 'They have {hp} hull left. Play the {card}.',
      finishToo: 'And the {card}: from Close, a kinetic shot lands at once.',
      shield: 'Raise a {card} against what they fire back.',
      // After the fight.
      won: 'Enemy destroyed. Both ships fire at once, so their last shot still hit you.',
      hull: 'Your hull. In a run, it never repairs.',
      loot: 'A kill lets you take a card from the wreck, and grows your haul. Between fights, fight on, or extract to bank your haul as your score and stash a card for your next run.',
      start: "That's the game. Start your first run.",
    },
    /** A step's sentence on a touch screen, where it differs. */
    stepsTouch: {
      hover: 'Tap the {card} to read it.',
    },
    /** Under a step's sentence: what goes on to the next step. {card}: the card it names. */
    hints: {
      next: 'Space or click to go on',
      hover: 'Point at it, or reach it with the arrow keys',
      pick: "Press the {card}'s number, or click it",
      thrust: 'Press E, or click IN',
      inspect: 'Press I, or click your deck',
      uninspect: 'Press I or Esc to close it',
      commit: 'Press Space, or click COMMIT',
      start: 'Space starts a run',
    },
    /** The same on a touch screen. */
    hintsTouch: {
      next: 'Tap to go on',
      hover: 'Tap it',
      pick: 'Tap the {card}',
      thrust: 'Tap IN',
      inspect: 'Tap your deck',
      uninspect: 'Tap an empty spot to close it',
      commit: 'Tap COMMIT',
      start: 'Tap to start a run',
    },
    /** In place of the hint when you try something the step doesn't ask for. {hint}: the step's hint. */
    nudge: 'Not yet. {hint}',
    /** Which step this is, of how many. */
    counter: '{n}/{total}',
    /** At the corner of every step's sentence. */
    leave: 'Esc leaves',
    /** The same on a touch screen, as a small button. */
    leaveTouch: 'LEAVE',
    /** The last step's button. */
    startRun: 'START RUN  Space',
  },

  /** When a shot lands, from its flight time: the how-to-play panel and the card details both say it so. */
  lands: {
    now: 'at once',
    next: 'next round',
    later: 'in {turns} rounds',
    /** Its flight from one band, for a kind whose flight differs by band. */
    from: '{when} from {band}',
  },

  // ── The fight ──────────────────────────────────────────────────────
  fight: {
    /** The contact line, top left. {pilot}: the persona's name, or unknownPilot. */
    contact: 'CONTACT: {pilot} · {hull}',
    unknownPilot: 'UNKNOWN',
    unknownHull: 'UNKNOWN HULL',
    /**
     * Beside the contact line, in a fight against another player only (never a ghost or an NPC):
     * the enemy's challenge or insult, one drawn at random for each such fight. Each types in a character at a time
     * through the room left before their hull (`ominousRoom` in fightLayout.ts), scrolling on once it fills it: about
     * 34 characters beside an unidentified pilot on a Corvette, 30 on an Interdictor, 18 beside the longest callsign.
     */
    ominous: [
      'Going somewhere?',
      'Wrong jump, pilot.',
      "I've been waiting for you.",
      'This is as far as you go.',
      'You should have stayed docked.',
      'Nice ship. Shame about the pilot.',
      "I'll make this quick.",
      "Nobody's coming for you.",
      'This sector is mine.',
      "Last jump you'll ever make.",
      'Lost, little ship?',
      'Nothing personal.',
      "Don't bother calling for help.",
      "Hold still. This won't take long.",
      'Pray your hull holds.',
      'Smile for my targeting computer.',
    ],
    hull: 'HULL',
    hp: '{hp}/{max}',
    threat: 'THREAT',
    unknownThreat: '?',
    /** Between the threat now and the threat at the band your draft moves to. */
    threatTo: '→',
    /** {seen}: the reveals up to your level, joined with commas. */
    sensors: 'Sensors {level}/{max} at {band}: {seen}.',
    /** What sensors show of the enemy, keyed as in TUNING.reveal; one level's things join with "and": "deck list and hull". */
    reveals: { hullClass: 'hull class', deckList: 'deck list', hand: 'hand', pilot: 'pilot', hull: 'hull', energy: 'stored energy' },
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
    /** On a card in your hand that you are playing this round. */
    inCommit: 'PLAYING',
    /** The Tackle on you, under your hand. {when}: thisTurn or nextTurn. The short one when several need a third line. */
    tackleOnYou: 'Tackle on you {when}: {tackle} (a Jammer breaks it)',
    tackleOnYouShort: 'On you {when}: {tackle}',
    thisTurn: 'this round',
    nextTurn: 'next round',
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
      scrambled: 'Scrambled: you cannot disengage this round.',
    },
    redrawUsed: 'You can redraw once a round.',
    redrawCost: 'A redraw costs {cost} energy.',
    redrawDisengaging: "You can't redraw while you disengage.",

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
      turn: 'ROUND {turn} · Play every action your energy covers, then Space.{landing}{waste}',
      /** The same without the instruction, when the warnings leave no room for it on the line. */
      turnShort: 'ROUND {turn} ·{landing}{waste}',
      landing: '  {damage} damage lands this round.',
      /** The same, when your draft stops or blocks some of it: {hull} is what reaches your hull. */
      landingTake: '  {damage} damage lands, you take {hull}.',
      waste: '  {energy} energy will be wasted.',
      disengaging: 'ROUND {turn} · DISENGAGE for {toll} hull. Space commits, D takes it back.',
      /** The same on a touch screen, naming the buttons in place of the keys. */
      turnTouch: 'ROUND {turn} · Play every action your energy covers, then COMMIT.{landing}{waste}',
      disengagingTouch: 'ROUND {turn} · DISENGAGE for {toll} hull. Commit to go, or tap DISENGAGE −{toll} to take it back.',
      waiting: 'Waiting for the enemy to commit…',
      timeUp: "Time's up. Waiting for the enemy…",
      /** {steps}: the how-to-play panel's names for the steps (help.steps), all but the last, joined with commas. */
      resolving: 'Resolving: {steps}…',
      over: 'Encounter over.',
      overContinue: 'Encounter over. Space continues.',
      overContinueTouch: 'Encounter over. Tap CONTINUE.',
      watch: 'WATCH MODE · AI vs AI · round {turn}. Reload without ?watch to play.',
    },

    /** The face-off: the row labels, and the tags under a card that didn't launch a shot. */
    faceoff: {
      you: 'YOU',
      enemy: 'ENEMY',
      noEffect: 'NO EFFECT HERE',
      onThem: 'ON THEM next round',
      onYou: 'ON YOU next round',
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
      rejected: 'ACTIONS REJECTED',
      youDisengage: 'YOU DISENGAGE',
      pullsYou: 'TRACTOR PULLS YOU IN',
      pulled: 'PULLED IN',
      tackleBroken: 'TACKLE BROKEN',
      /** {card}: the Tackle card; {effect}: tackled. */
      tackledYou: '{card} ON YOU · next round: {effect}',
      identified: 'PILOT IDENTIFIED: {pilot}',
      hitYou: '{card} −{damage}',
      blockedYou: '{card} BLOCKED',
      hitThem: '−{damage}',
      blocked: 'BLOCKED',
      intercepted: 'SHOT DOWN',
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
      bothZero: 'Both hulls hit 0 in the same round.',
      youRan: 'YOU DISENGAGED',
      theyRan: 'ENEMY DISENGAGED',
      bothRan: 'BOTH DISENGAGED',
      /** {noHaul}: in a run, where only a kill pays. */
      theyPaid: 'They paid {toll} hull to get away. You won{noHaul}.',
      noHaul: ', but there\'s nothing left to loot',
      youPaid: 'You got away for {toll} hull.',
      bothPaid: 'You paid {toll} hull to get away.',
      pilot: 'The pilot was {pilot}.',
      noPilot: 'You never identified the pilot.',
      runOver: 'Your run is over.{haulLost}',
      haulLost: ' You lost your haul of {haul}.',
      loot: 'Take a card from its wreck, then jump.',
      watchNext: 'Next encounter in a moment.',
      /** Your connection to the server dropped before a live fight ended: for you, a disengage with no toll. */
      connectionLost: 'CONNECTION LOST',
      connectionLostLine: 'You dropped out of the fight at no cost.',
    },

    /** The log column. Each line is the turn, who acted, and the line (log, below). */
    log: 'LOG',
    logKeys: 'H help   M sound {sound}',
    logLine: 'R{turn} {who}{text}',
    logYou: 'YOU ',
    logEnemy: 'ENEMY ',

    /** The deck inspector (I). */
    inspector: {
      title: 'DECK INSPECTOR',
      note: 'Piles are grouped by card. I or Esc closes.',
      noteTouch: 'Piles are grouped by card. Tap a card to read it, anywhere else to close.',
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
        turns: 'rounds until it lands',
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
    /** Over an ability's name, as YOUR CARD is over a card's. */
    yourAbility: 'YOUR ABILITY',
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
    thisTurn: 'this round',
    nextTurn: 'next round',
    holdBoth: 'nobody moves {when}',
    holdWeb: 'Thrust costs +{web} {when}',
    holdScramble: 'no Thrust, maneuvers or disengage {when}',
    block: 'blocks {amount} this round',
    /** {shot}: stopped. */
    stopOne: 'stops the hardest {shot} this round',
    stopMany: 'stops the {count} hardest {shot}s this round',
    see: 'sees {levels} level{s:levels} deeper next round',
    jam: 'enemy sensors fail, then see {levels} level{s:levels} less',
    lock: '+{amount} damage on each weapon this round',
    free: 'breaks the Tackle on its own ship',
    /** The abilities' verbs: Redraw and Disengage. */
    redraw: 'draws a new hand at once',
    escape: 'leaves the fight, escaping every shot in flight',
  },
  /** What a card that stops shots stops, by kind. */
  stopped: { missile: 'missile', kinetic: 'kinetic shot', energy: 'energy shot' },

  /** An ability's details, as a card's: its name, and what it does, as a card's text says it. Disengage's is the how-to-play panel's (help.escape). */
  abilities: {
    names: { out: 'Thrust out', in: 'Thrust in', brace: 'Brace', redraw: 'Redraw', disengage: 'Disengage' },
    about: {
      /** Thrust in and out. {bands}: how far a Thrust moves the range. {dodge}: the next sentence while moves dodge kinetic shots, else nothing. */
      in: 'Move {bands} range band{s:bands} in. {dodge}',
      out: 'Move {bands} range band{s:bands} out. {dodge}',
      dodge: 'Moving dodges the hardest kinetic shot landing on you.',
      /** {shield}: the shield Brace raises. */
      brace: 'Block {shield} damage this round.',
      /** {cost}: its energy. {hand}: the cards you draw. */
      redraw: 'Once a round, discard your hand and draw {hand} new cards.\nPick your actions again.',
    },
  },

  /** The projection on the viewport. {effect}: its verb's words (effects). */
  projection: {
    cantReach: "can't reach at {band}",
    cantFire: "can't fire at {band}",
    already: 'already at {band}',
    moveTo: '{effect} · {band}',
    landsOnYou: '{effect} · {damage} lands on you',
    /** A stop card with nothing to stop. {shot}: stopped; {where}: you or them. */
    nothingLands: 'no {shot} lands on {where} this round',
    /** The same, when such shots land but the rest of your draft already stops them. */
    nothingElseLands: 'no other {shot} lands on {where} this round',
    /** Under your ship, for the shots your draft dodges by moving that land with the card: a move it cancels. {shot}: stopped. */
    lostDodge: 'you no longer dodge {count} {shot}{s:count}',
    you: 'you',
    them: 'them',
    /** On what a scan clears. */
    nextTurn: 'NEXT ROUND',
    nothingToSee: '{effect}: nothing more to see here',
    /** Disengage, under the Close line. {toll}: the hull it costs here. */
    leave: 'you leave the fight for {toll} hull',
    /** Disengage, over the first: the shots in flight at you, each ringed on the grid. */
    escape: 'you escape {count} shot{s:count} in flight',
    /** Redraw, over your hand. {cost}: its energy; {hand}: the cards you draw. */
    redraw: 'you draw a new hand for {cost} energy',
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
  keys: {
    help: 'H how to play',
    sound: 'M sound {sound}',
    on: 'on',
    off: 'off',
    /** On a touch screen, the same as small buttons, in capitals. */
    helpTouch: 'HOW TO PLAY',
    soundTouch: 'SOUND {sound}',
  },
  /** Picking a card: a list's line, a panel's header ({key}: its number key), and the panel's place before a pick. */
  picker: {
    key: '{key}  ',
    tagged: '{tag} · {note}',
    pickOne: 'Pick a card to see it in full.',
  },

  /** Choosing the ship a run starts in: after START RUN, and after the destroyed screen. */
  ship: {
    title: 'CHOOSE YOUR SHIP',
    intro: 'Pick your ship. Each ship has a different playstyle. Your stashed card joins your deck.',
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
    pointAtTouch: 'Tap a card to see it in full.',
    back: 'BACK  Esc',
    launch: 'LAUNCH {hull}  Space',
    footer: '1–5 or arrows pick · down into its deck · Space, Enter or a second click launches · Esc back',
  },

  loot: {
    title: 'LOOT',
    /** {ship}: ship or unknownShip; {pilot}: pilot or noPilot. */
    intro: 'From the wreck of {ship}: {pilot}. Take one card from its deck.',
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
    /** Over the cards on offer, lit as the tutorial lights a part of the screen, the first time loot opens. */
    pointAt: 'Pick one to add to your deck.',
  },

  jump: {
    title: 'JUMP',
    ship: 'YOUR {hull}',
    hull: 'HULL',
    hullValue: '{hull} / {max}',
    hullNote: 'No repairs until your run ends.',
    streak: 'STREAK',
    streakNote: 'Wins this run.',
    haul: 'HAUL',
    haulNote: 'Lost if you are destroyed. Extract to bank it as your score.',
    best: 'BEST',
    bestNew: 'Extract now for a new best score.',
    bestNote: 'Your highest banked haul.',
    next: 'NEXT',
    nextValue: 'ENCOUNTER {encounter}',
    /** Under NEXT, when the next encounter brings no tougher enemies. */
    nextNote: 'Bigger hauls ahead.',
    /** Under NEXT, when tougher enemies join at the next encounter (a tier of RUN.tiers starts there). */
    nextTier: 'Bigger hauls and tougher enemies ahead.',
    fightOn: 'FIGHT ON  F',
    fightOnNote: 'jump to encounter {encounter}',
    extract: 'EXTRACT  X',
    extractNote: 'bank {haul}{stash}, end the run',
    extractStash: ', stash a card',
    footer: 'F fight on · X extract · or arrows and Enter',
    /** What the fight you survived did to the run, under the heading, then what it cost. */
    outcomes: {
      kill: 'Enemy destroyed for {paid} haul.',
      enemyRan: 'The enemy disengaged. Your streak grows.',
      youRan: 'You disengaged.',
      bothRan: 'Both ships disengaged.',
      destroyed: 'You were destroyed.',
    },
    cost: ' You lost {hull} hull.',
    unhurt: ' You took no damage.',
    /** After the outcome, once you have looted. {card}: the card with "A" or "An". */
    lootTaken: ' {card} is added to your deck.',
    lootLeft: ' You left its cards behind.',
  },

  /** The hyperspace jump to every fight: the navigation hologram, and your deck to read on the way. */
  hyperspace: {
    active: '[JUMP DRIVE ACTIVE]',
    /** {countdown}: the time left until you arrive, as 00:08. */
    arriving: 'ARRIVING IN {countdown}',
    interdicted: '[DRIVE INTERRUPTED] CONTACT AHEAD',
    deck: 'YOUR DECK',
    footer: 'Select a card to see its details in full',
  },

  /** The jump's extract step: stashing a card. */
  extract: {
    title: 'EXTRACT: STASH ONE CARD',
    intro: 'Stash a card for your next run and bank your haul of {haul}.{replaces}',
    replaces: ' You give up the {card} in your stash.',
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
    mutual: '{hit} took your last hull as you took theirs.',
    hitBy: '{card} from {ship}',
    ship: 'the {hull}',
    unknownShip: 'an unknown contact',
    pilot: 'Its pilot was {pilot}.',
    noPilot: 'You never identified its pilot.',
    haulLost: 'HAUL LOST',
    streak: 'STREAK',
    encounter: 'ENCOUNTER',
    best: 'BEST SCORE',
    next: 'NEXT RUN  Space',
    footer: 'Space or Enter: next run',
  },

  // ── The log ────────────────────────────────────────────────────────
  /** One line for each moment of a fight. {card}: a card's name. */
  log: {
    commitRejected: 'actions rejected ({reason}): commits nothing',
    /** {paid}: paid, if it cost hull; {left}: leftBehind, if shots were in flight. */
    disengaged: 'disengages{paid}{left}',
    paid: ', paying {toll} hull',
    leftBehind: ' and leaving {shots} shot{s:shots} behind',
    redraw: 'Redraw: draws {drawn} new cards, then discards the old hand',
    tackleBroken: '{card} breaks the Tackle',
    pulled: 'pulled {bands} band{s:bands} closer by {card}',
    /** A shot that lands later. One that lands at once has only its hit or dodge line. */
    launched: '{card} fired: {damage} damage, lands R{lands}',
    /** {effect}: what the Tackle card does, below. */
    tackled: '{card} lands: {effect}',
    scrambled: 'no Thrust, maneuvers or disengage next round',
    tractored: 'pulled {bands} band{s:bands} closer next round',
    webbed: 'Thrust costs +{web} next round',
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

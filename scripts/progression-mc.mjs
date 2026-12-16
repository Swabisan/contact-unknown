// Monte Carlo of the redesign's run progression (SPEC, Open items, "Progression numbers").
// It models the redesign, which the game code doesn't play yet, so it uses none of src/.
// A fight is simulated turn by turn at the level of "net damage a ship lands per turn";
// a run strings fights together with permanent hull, escalation, loot and extraction.
//
// Usage: npm run progression -- <mode>   (no mode runs them all, about a minute)
//   calibrate   encounter-1 fights by enemy hull and strength, then fights at encounters 1-8
//   clock       what makes a run end: toll, wear, no disengage at Close, free running
//   length      player hull vs enemy hull and escalation
//   escalation  new patterns vs inflation, on the candidate numbers (CAND)
//   rewards     loot power, rarity, upgrades, forced-disengage pay, on the candidate numbers
//
// Every number here is a design hypothesis under test or a model of the player (PLAYER,
// courage), not a game number, so it stays here rather than in src/data/tuning.ts
// (CLAUDE.md rule 1). When the redesign is built, the chosen numbers move to tuning.ts.
// Seeded: the same mode prints the same numbers.

// ── Random numbers (seeded, so runs repeat) ───────────────────────────────
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rnd = mulberry32(1);
const reseed = (s) => { rnd = mulberry32(s); };
const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const logn = (s) => Math.exp(s * gauss() - (s * s) / 2); // mean 1
const pick = (a) => a[Math.floor(rnd() * a.length)];

// ── Design knobs: the numbers under test ───────────────────────────────────
export const BASE = {
  hull: 20, // player starting hull; nothing repairs it
  enemyHull: 10, // encounter 1 enemy hull
  dmg: [1.6, 2.2, 3.0], // mean net damage an equal ship lands per turn at Long, Medium, Close
  delay: [2, 1, 0], // turns until it lands: missile, kinetic, energy
  noise: 0.6, // spread of each volley (lognormal sigma): painful spikes
  gamma: 1.0, // damage scales with (attacker power / defender power)^gamma
  rule: 'toll', // disengage rule: free | toll | lock
  toll: [0, 1, 3], // hull paid to run, by band (rule toll)
  est: [0.4, 0.2, 0.05], // how wrong your read of the enemy's strength is, by band (fog of war)
  maxTurns: 20,
  esc: 'patterns', // escalation: patterns | inflation
  powerGrowth: 0.06, hullGrowth: 0.05, // per encounter (inflation uses its own, below)
  reward: 'horizontal', // horizontal | rarity | upgrades
  haul0: 100, haulGrowth: 1.3, // haul for the k-th win: haul0 * haulGrowth^(k-1)
  forcedShare: 1, forcedLoot: false, // what a forced disengage pays the winner
  lootPower: 0.02, lootSpread: 0.05, counterChance: 0.4, // a loot card: small power change, maybe a counter
  rareChance: 0.15, rarePower: 0.12,
  upgradeCost: 150, upgradeCostGrowth: 1.4, upgradePower: 0.08,
  buildSigma: 0.15, startCounters: 0.35, // how much random builds differ
  wear: 0, // hull lost on every jump between encounters (a run clock)
  enemyNerve: 6, // scales the AI captains' nerve
  enemyPower0: 0.75, // encounter 1 enemy strength vs a typical build
};
const INFLATION = { powerGrowth: 0.06, hullGrowth: 0.2 };

// Enemy patterns. bands: the band each turn of the approach (last one repeats).
// mult: the enemy's damage multiplier at Long, Medium, Close. counter: what blunts it.
const PATTERNS = {
  missileBoat: { from: 1, bands: [0, 0, 1, 2], mult: [1.6, 1.0, 0.7], counter: 'pointDefense' },
  brawler: { from: 1, bands: [0, 1, 2], mult: [0.6, 1.0, 1.4], counter: 'shields' },
  tackler: { from: 3, bands: [0, 1, 2], mult: [0.9, 1.1, 1.1], counter: 'jammer', scramble: true },
  combo: { from: 5, bands: [0, 2], mult: [0.8, 1.2, 1.5], counter: 'jammer', scramble: true, power: 1.1 },
};
const COUNTERS = ['pointDefense', 'shields', 'jammer'];

// ── One fight ──────────────────────────────────────────────────────────────
// Each turn: both decide to run (a disengage resolves first and escapes shots in flight),
// then both fire at the current band, then shots due this turn land.
// A ship runs when its read says the enemy will kill it faster than it can kill the enemy,
// scaled by courage, and it can pay the toll.
function fight(cfg, pl, en, courage, floorHull = 0) {
  const pat = PATTERNS[en.pattern];
  const hull = [pl.hull, en.hull];
  const power = [pl.power, en.power];
  const due = [[], []]; // shots in flight toward each side: {at, dmg}
  const brave = [courage, en.courage];
  const has = (c) => pl.counters.has(c);
  const enemyMult = (r) => {
    let m = pat.mult[r];
    if (pat.counter === 'pointDefense' && r === 0 && has('pointDefense')) m *= 0.5;
    if (pat.counter === 'shields' && r === 2 && has('shields')) m *= 0.7;
    return m;
  };
  for (let t = 1; t <= cfg.maxTurns; t++) {
    const r = pat.bands[Math.min(t - 1, pat.bands.length - 1)];
    const toll = cfg.rule === 'toll' ? cfg.toll[r] : 0;
    const allowed = cfg.rule !== 'lock' || r < 2;
    const run = [false, false];
    for (let s = 0; s < 2; s++) {
      const o = 1 - s;
      if (!allowed || hull[s] <= toll) continue;
      if (s === 0 && pat.scramble && r >= 1 && !has('jammer')) continue; // scrambled
      // A read of the enemy's strength, noisier from far off. Damage scales with power both ways,
      // so the race scales with the read squared; the noise is applied once, to the race.
      const ratio = power[o] / power[s];
      const read = ratio * logn(cfg.est[r] / 2);
      const theirs = cfg.dmg[2] * (s === 0 ? enemyMult(2) : 1) * read ** cfg.gamma;
      const mine = cfg.dmg[2] * (s === 1 ? enemyMult(2) : 1) * (1 / read) ** cfg.gamma;
      const inbound = due[s].filter((x) => x.at <= t + 1).reduce((a, x) => a + x.dmg, 0);
      const nowHit = cfg.delay[r] === 0 ? cfg.dmg[r] * (s === 0 ? enemyMult(r) : 1) * read ** cfg.gamma : 0;
      const left = hull[s] - inbound;
      const floor = s === 0 ? floorHull : 0;
      if (left - nowHit <= floor) { run[s] = true; continue; } // the next hits would finish it (a player keeps a margin)
      const tTheirs = left / theirs, tMine = hull[o] / mine;
      if (tTheirs * brave[s] < tMine) run[s] = true; // clearly losing the race, beyond its nerve
    }
    if (run[0] || run[1]) {
      if (run[0]) hull[0] -= toll;
      if (run[1]) hull[1] -= toll;
      pl.hull = hull[0];
      return { result: run[0] && run[1] ? 'both' : run[0] ? 'ran' : 'forced', turns: t, band: r };
    }
    for (let s = 0; s < 2; s++) {
      const o = 1 - s;
      const m = s === 1 ? enemyMult(r) : 1;
      const dmg = cfg.dmg[r] * m * (power[s] / power[o]) ** cfg.gamma * logn(cfg.noise);
      due[o].push({ at: t + cfg.delay[r], dmg });
    }
    for (let s = 0; s < 2; s++) {
      const land = due[s].filter((x) => x.at === t);
      due[s] = due[s].filter((x) => x.at !== t);
      hull[s] -= land.reduce((a, x) => a + x.dmg, 0);
    }
    if (hull[0] <= 0 || hull[1] <= 0) {
      pl.hull = Math.max(0, hull[0]);
      return { result: hull[0] <= 0 ? 'dead' : 'kill', turns: t, band: r };
    }
  }
  pl.hull = hull[0];
  return { result: 'stale', turns: cfg.maxTurns, band: 2 };
}

function makeEnemy(cfg, n) {
  const esc = cfg.esc === 'inflation' ? { ...cfg, ...INFLATION } : cfg;
  const names = Object.keys(PATTERNS).filter((k) => PATTERNS[k].from <= n && (cfg.esc === 'patterns' || !PATTERNS[k].scramble));
  const pattern = pick(names);
  return {
    pattern,
    hull: cfg.enemyHull * (1 + esc.hullGrowth * (n - 1)),
    power: cfg.enemyPower0 * (1 + esc.powerGrowth * (n - 1)) * (PATTERNS[pattern].power || 1) * Math.exp(0.1 * gauss()),
    courage: (rnd() < 0.5 ? 2.6 : 1.6) * cfg.enemyNerve, // reckless or cagey captain: how lopsided a race it stays in
  };
}

// ── One run ────────────────────────────────────────────────────────────────
// policy: { courage, stakes, extractAt (streak), hullFloor (share of starting hull), buy }
function run(cfg, policy, log) {
  const P0 = Math.exp(cfg.buildSigma * gauss());
  const pl = { hull: cfg.hull, power: P0, counters: new Set(COUNTERS.filter(() => rnd() < cfg.startCounters)) };
  let streak = 0, haul = 0, upgrades = 0, hull3 = null;
  for (let n = 1; n <= 40; n++) {
    const en = makeEnemy(cfg, n);
    const courage = policy.courage * Math.sqrt(pl.hull / cfg.hull) / (1 + policy.stakes * streak);
    const before = pl.hull;
    const f = fight(cfg, pl, en, courage, policy.floor * cfg.hull);
    if (log) log(n, f, before - pl.hull, en);
    if (f.result === 'dead') return { dead: true, rank: streak, score: 0, n, P0, hull3 };
    const won = f.result === 'kill' || f.result === 'forced';
    if (won) {
      streak++;
      haul += cfg.haul0 * cfg.haulGrowth ** (streak - 1) * (f.result === 'forced' ? cfg.forcedShare : 1);
      if (f.result === 'kill' || cfg.forcedLoot) {
        pl.power += cfg.lootPower + cfg.lootSpread * gauss();
        if (cfg.reward === 'rarity' && rnd() < cfg.rareChance) pl.power += cfg.rarePower;
        if (rnd() < cfg.counterChance) pl.counters.add(pick(COUNTERS));
      }
    }
    if (cfg.reward === 'upgrades' && policy.buy) {
      let cost = cfg.upgradeCost * cfg.upgradeCostGrowth ** upgrades;
      while (haul >= cost) { haul -= cost; pl.power += cfg.upgradePower; upgrades++; cost = cfg.upgradeCost * cfg.upgradeCostGrowth ** upgrades; }
    }
    pl.hull -= cfg.wear;
    if (pl.hull <= 0) return { dead: true, rank: streak, score: 0, n, P0, hull3 };
    if (n === 3) hull3 = pl.hull;
    if (streak >= policy.extractAt || pl.hull <= policy.hullFloor * cfg.hull) return { dead: false, rank: streak, score: haul, n, P0, hull3 };
  }
  return { dead: false, rank: streak, score: haul, n: 40, P0, hull3 };
}

// ── Statistics ─────────────────────────────────────────────────────────────
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
function rankOf(a) { const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); idx.forEach(([, i], k) => { r[i] = k; }); return r; }
function corr(a, b) { const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db || 1); }
const spearman = (a, b) => corr(rankOf(a), rankOf(b));
const pct = (x) => (100 * x).toFixed(0) + '%';

function fightStats(cfg, policy, encounter, N = 20000, seed = 7) {
  reseed(seed);
  const res = {}, turns = [], lost = [];
  for (let i = 0; i < N; i++) {
    const pl = { hull: cfg.hull, power: Math.exp(cfg.buildSigma * gauss()), counters: new Set(COUNTERS.filter(() => rnd() < cfg.startCounters)) };
    const en = makeEnemy(cfg, encounter);
    const f = fight(cfg, pl, en, policy.courage, policy.floor * cfg.hull);
    res[f.result] = (res[f.result] || 0) + 1;
    turns.push(f.turns);
    if (f.result !== 'dead') lost.push(cfg.hull - pl.hull);
  }
  const share = (k) => (res[k] || 0) / N;
  return { turns: mean(turns), kill: share('kill'), forced: share('forced'), ran: share('ran'), both: share('both'), dead: share('dead'), stale: share('stale'), disengage: share('forced') + share('ran') + share('both'), lost: mean(lost) };
}

function runStats(cfg, policy, N, seed = 11) {
  reseed(seed);
  const rs = [];
  for (let i = 0; i < N; i++) rs.push(run(cfg, policy));
  const alive3 = rs.filter((r) => r.hull3 !== null);
  return {
    dead: mean(rs.map((r) => (r.dead ? 1 : 0))),
    n: mean(rs.map((r) => r.n)),
    rank: mean(rs.map((r) => r.rank)),
    rankP: [q(rs.map((r) => r.rank), 0.1), q(rs.map((r) => r.rank), 0.5), q(rs.map((r) => r.rank), 0.9)],
    score: mean(rs.map((r) => r.score)),
    buildMatters: spearman(rs.map((r) => r.P0), rs.map((r) => r.rank)),
    readAt3: alive3.length > 50 ? spearman(alive3.map((r) => r.hull3), alive3.map((r) => r.rank)) : NaN,
    stall: mean(rs.map((r) => (r.n >= 40 ? 1 : 0))),
  };
}

// Best extraction policy by expected score (banked haul), then report the run at that policy.
function bestPolicy(cfg, base, N = 3000) {
  let best = null;
  for (const extractAt of [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 99]) {
    for (const hullFloor of [0, 0.2, 0.35, 0.5]) {
      const pol = { ...base, extractAt, hullFloor };
      const s = runStats(cfg, pol, N);
      if (!best || s.score > best.s.score) best = { pol, s };
    }
  }
  return best;
}

const PLAYER = { courage: 3.0, stakes: 0.08, floor: 0.25, buy: true }; // a decent player; calibrate courage below

function show(rows, cols) {
  const w = cols.map((c) => Math.max(c.h.length, ...rows.map((r) => String(c.f(r)).length)));
  const line = (cells) => cells.map((x, i) => String(x).padStart(w[i])).join('  ');
  console.log(line(cols.map((c) => c.h)));
  rows.forEach((r) => console.log(line(cols.map((c) => c.f(r)))));
}

// ── Experiments ────────────────────────────────────────────────────────────
const mode = process.argv[2] || 'all';
if (mode === 'calibrate' || mode === 'all') {
  console.log('\n== Calibration: encounter 1 fights (target 4-6 turns, ~25% end in a disengage, a win costs ~1/5 of your hull)');
  const rows = [];
  for (const enemyHull of [8, 10, 12]) for (const enemyPower0 of [0.65, 0.75, 0.85]) {
    const cfg = { ...BASE, enemyHull, enemyPower0 };
    rows.push({ enemyHull, enemyPower0, ...fightStats(cfg, PLAYER, 1, 8000) });
  }
  show(rows, [
    { h: 'enemy hull', f: (r) => r.enemyHull }, { h: 'enemy power', f: (r) => r.enemyPower0 }, { h: 'turns', f: (r) => r.turns.toFixed(1) },
    { h: 'kill', f: (r) => pct(r.kill) }, { h: 'they ran', f: (r) => pct(r.forced) }, { h: 'you ran', f: (r) => pct(r.ran) },
    { h: 'dead', f: (r) => pct(r.dead) }, { h: 'disengage', f: (r) => pct(r.disengage) }, { h: 'hull lost', f: (r) => r.lost.toFixed(1) },
    { h: 'formula', f: (r) => (r.enemyHull * r.enemyPower0 ** 2).toFixed(1) },
  ]);
  console.log('\n== Baseline through a run: fights at each encounter, fresh 20 hull vs the hull a run would have');
  const rows2 = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ n, ...fightStats(BASE, PLAYER, n, 8000) }));
  show(rows2, [
    { h: 'encounter', f: (r) => r.n }, { h: 'turns', f: (r) => r.turns.toFixed(1) }, { h: 'kill', f: (r) => pct(r.kill) }, { h: 'they ran', f: (r) => pct(r.forced) },
    { h: 'you ran', f: (r) => pct(r.ran) }, { h: 'dead', f: (r) => pct(r.dead) }, { h: 'disengage', f: (r) => pct(r.disengage) }, { h: 'hull lost', f: (r) => r.lost.toFixed(1) },
  ]);
}

const NEVER = { ...PLAYER, extractAt: 99, hullFloor: 0 };
const CAND = { hull: 40, enemyHull: 10, powerGrowth: 0.08, toll: [1, 2, 3] };
const polName = (p) => (p.extractAt === 99 ? 'never' : 'streak ' + p.extractAt) + (p.hullFloor ? ` / hull<${pct(p.hullFloor)}` : '');
function study(title, variants) {
  console.log('\n== ' + title);
  const rows = variants.map(([name, o]) => {
    const cfg = { ...BASE, ...o };
    const b = bestPolicy(cfg, PLAYER);
    const s = runStats(cfg, b.pol, 12000), nat = runStats(cfg, NEVER, 12000);
    const e1 = fightStats(cfg, PLAYER, 1, 6000), e5 = fightStats(cfg, PLAYER, 5, 6000);
    return { name, b, s, nat, e1, e5 };
  });
  show(rows, [
    { h: 'variant', f: (r) => r.name },
    { h: 'enc1 lost/diseng/dead', f: (r) => `${r.e1.lost.toFixed(1)} / ${pct(r.e1.disengage)} / ${pct(r.e1.dead)}` },
    { h: 'enc5 lost/diseng/dead', f: (r) => `${r.e5.lost.toFixed(1)} / ${pct(r.e5.disengage)} / ${pct(r.e5.dead)}` },
    { h: 'no-extract rank p10/50/90', f: (r) => r.nat.rankP.join('/') + (r.nat.stall > 0.01 ? ` (${pct(r.nat.stall)} stall)` : '') },
    { h: 'best extract', f: (r) => polName(r.b.pol) },
    { h: 'score', f: (r) => r.s.score.toFixed(0) },
    { h: 'rank p10/50/90', f: (r) => r.s.rankP.join('/') },
    { h: 'destroyed', f: (r) => pct(r.s.dead) },
    { h: 'build→rank', f: (r) => r.s.buildMatters.toFixed(2) },
    { h: 'hull@3→rank', f: (r) => (Number.isNaN(r.s.readAt3) ? '-' : r.s.readAt3.toFixed(2)) },
  ]);
}
if (mode === 'clock' || mode === 'all') study('The run clock: what makes a run end (hull 20, enemy hull 10, strength 0.75 +6%/encounter)', [
  ['toll 0/1/3 (spec draft)', {}],
  ['toll 1/2/3', { toll: [1, 2, 3] }],
  ['toll 0/1/3 + 1 hull wear per jump', { wear: 1 }],
  ['no disengage at Close', { rule: 'lock' }],
  ['no disengage at Close + 1 wear', { rule: 'lock', wear: 1 }],
  ['free running', { rule: 'free' }],
]);
if (mode === 'length' || mode === 'all') {
  const v = [];
  for (const hull of [20, 30, 40]) for (const enemyHull of [8, 10]) for (const powerGrowth of [0.04, 0.08])
    v.push([`hull ${hull}, enemy ${enemyHull} hull, +${powerGrowth * 100}%/enc`, { hull, enemyHull, powerGrowth, toll: [1, 2, 3] }]);
  study('Run length: player hull vs enemy hull and escalation (toll 1/2/3)', v);
}
if (mode === 'escalation' || mode === 'all') study('Escalation (candidate: hull 40, enemy 10 at 0.75, toll 1/2/3)', [
  ['new patterns, +8% strength', { ...CAND }],
  ['inflation: +20% enemy hull, +6% strength', { ...CAND, esc: 'inflation' }],
  ['patterns, no strength growth', { ...CAND, powerGrowth: 0 }],
]);
if (mode === 'rewards' || mode === 'all') study('Rewards (candidate: hull 40, enemy 10 at 0.75, +8%/enc, toll 1/2/3)', [
  ['loot +2% a win (baseline)', { ...CAND }],
  ['loot +0% (options only)', { ...CAND, lootPower: 0 }],
  ['loot +5% a win', { ...CAND, lootPower: 0.05 }],
  ['rarity: 25% chance of +15%', { ...CAND, reward: 'rarity', rareChance: 0.25, rarePower: 0.15 }],
  ['upgrades: 100 haul for +10%, x1.4', { ...CAND, reward: 'upgrades', upgradeCost: 100, upgradePower: 0.1 }],
  ['forced disengage pays half', { ...CAND, forcedShare: 0.5 }],
]);

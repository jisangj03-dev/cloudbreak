// The whole game as plain functions: no DOM, no clock, no randomness of its own.
// Positions are in field units: x and y run from 0 to 1, y down.

/** @typedef {{x:number, y:number}} Point */
/** @typedef {{foes:Point[], allies:Point[], beacon:Point, shape?:string, story?:string}} Layout */
/** @typedef {{foe:number, pin:number, miss:number, points:number}} Hit pin is -1 when none was placed */

/** Enemies to remember and how long the clouds stay open, round by round. */
export const ROUNDS = [
  { foes: 1, allies: 0, peek: 1400 },
  { foes: 2, allies: 0, peek: 1300 },
  { foes: 2, allies: 2, peek: 1200 },
  { foes: 3, allies: 2, peek: 1100 },
  { foes: 3, allies: 3, peek: 1000 },
  { foes: 4, allies: 3, peek: 900 },
  { foes: 4, allies: 4, peek: 800 },
  { foes: 5, allies: 5, peek: 700 },
];
export const ANSWER_MS = 7000;
export const BULLSEYE = 0.03; // full points inside this distance
export const EDGE = 0.25; // no points beyond this one
export const CLEAN = 0.08; // every pin this close: clean read
export const CLEAN_BONUS = 25; // per enemy

export const MAX_SCORE = ROUNDS.reduce((sum, r) => sum + r.foes * (100 + CLEAN_BONUS), 0);

/** Small seeded generator (mulberry32), so a run can be replayed from its seed. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function pointsFor(miss) {
  if (miss <= BULLSEYE) return 100;
  if (miss >= EDGE) return 0;
  return Math.round((100 * (EDGE - miss)) / (EDGE - BULLSEYE));
}

/**
 * Pairs pins with enemies in the way that is best for the player.
 * Tries every pairing; five enemies is only 120 of them.
 * @returns {Hit[]} one entry per enemy
 */
export function match(foes, pins) {
  let best = null;
  let bestCost = Infinity;
  const used = new Set();
  const pick = [];
  const walk = (i, cost) => {
    if (cost - CLEAN_BONUS * foes.length >= bestCost) return;
    if (i === foes.length) {
      // A clean read pays a bonus, so it can beat a pairing with more plain points.
      if (pick.every((p, f) => p >= 0 && distance(foes[f], pins[p]) <= CLEAN)) cost -= CLEAN_BONUS * foes.length;
      if (cost >= bestCost) return;
      bestCost = cost;
      best = pick.slice();
      return;
    }
    for (let p = 0; p < pins.length; p++) {
      if (used.has(p)) continue;
      used.add(p);
      pick[i] = p;
      const d = distance(foes[i], pins[p]);
      // Points first; distance settles pairings that score the same.
      walk(i + 1, cost + (100 - pointsFor(d)) + d);
      used.delete(p);
    }
    if (foes.length - i > pins.length - used.size) {
      pick[i] = -1;
      walk(i + 1, cost + 102);
    }
  };
  walk(0, 0);
  return best.map((pin, foe) => {
    if (pin < 0) return { foe, pin, miss: 1, points: 0 };
    const miss = distance(foes[foe], pins[pin]);
    return { foe, pin, miss, points: pointsFor(miss) };
  });
}

/** Scores one round. */
export function scoreRound(layout, pins) {
  const hits = match(layout.foes, pins);
  const clean = hits.every((h) => h.pin >= 0 && h.miss <= CLEAN);
  const bonus = clean ? CLEAN_BONUS * hits.length : 0;
  const points = hits.reduce((s, h) => s + h.points, 0) + bonus;
  // Did a pin land on a friendly that no enemy was near?
  const friendly = pins.some(
    (p) => layout.allies.some((a) => distance(a, p) < 0.05) && layout.foes.every((f) => distance(f, p) > 0.1),
  );
  return { hits, clean, bonus, points, friendly };
}

/** What the run says about the player: how much was kept, and where the misses were. */
export function readOut(rounds) {
  const all = rounds.flatMap((r) => r.result.hits.map((h) => ({ ...h, at: r.layout.foes[h.foe], from: r.layout.beacon })));
  const placed = all.filter((h) => h.pin >= 0);
  const mean = (list) => (list.length ? list.reduce((s, h) => s + Math.min(h.miss, EDGE), 0) / list.length : 0);
  const kept = all.filter((h) => h.miss <= CLEAN).length;
  const far = (h) => distance(h.at, h.from) > 0.35;
  const sides = [
    ['left', all.filter((h) => h.at.x < 0.5)],
    ['right', all.filter((h) => h.at.x >= 0.5)],
    ['top', all.filter((h) => h.at.y < 0.5)],
    ['bottom', all.filter((h) => h.at.y >= 0.5)],
  ].filter(([, list]) => list.length >= 5);
  const [side, list] = sides.sort((a, b) => mean(b[1]) - mean(a[1]))[0] ?? [null, []];
  const rest = all.filter((h) => !list.includes(h));
  // Only name a blind side when it is clearly worse than the rest of the field.
  const blind = side && rest.length >= 5 && mean(list) > 1.35 * mean(rest) && mean(list) > 0.05 ? side : null;
  const wide = all.filter(far);
  const near = all.filter((h) => !far(h));
  const wideWorse = wide.length >= 5 && near.length >= 5 && mean(wide) > 1.35 * mean(near) && mean(wide) > 0.05;
  return { total: all.length, kept, miss: mean(placed), blind, advice: adviceFor(rounds, { missed: all.length - kept, blind, wideWorse }) };
}

/** One sentence to take into the next run. There is always one. */
function adviceFor(rounds, { missed, blind, wideWorse }) {
  if (!missed) return 'You kept every one of them. Nothing left to fix.';
  if (blind) return `You lose track of the ${blind} of the map. Look there first next time.`;
  if (wideWorse) return 'You lose the ones far from the bomb. Check the edges first next time.';
  const lost = rounds.map((r) => ({ n: r.result.hits.length, lost: r.result.hits.filter((h) => h.miss > CLEAN).length }));
  const worst = lost.reduce((w, r, i) => (r.lost > lost[w].lost ? i : w), 0);
  const { n } = lost[worst];
  return `Round ${worst + 1} cost you most: you kept ${n - lost[worst].lost} of ${n}.`;
}

const TITLES = [
  [0.88, 'Unlimited visibility'],
  [0.74, 'Clear skies'],
  [0.58, 'Scattered cloud'],
  [0.4, 'Broken cloud'],
  [0.2, 'Low ceiling'],
  [0, 'Grounded by fog'],
];
export const titleFor = (score) => TITLES.find(([min]) => score / MAX_SCORE >= min)[1];

/**
 * Shapes an attack can take. `at` gives each enemy's angle around the bomb, measured from the
 * side the attack comes from; `sway` is how far it may drift from that.
 */
export const SHAPES = [
  { name: 'Lone scout', says: 'just one', sizes: [1], sway: 0.5, at: () => 0 },
  { name: 'Stack', says: 'all from one side', sizes: [2, 3, 4, 5], sway: 0.55, at: () => 0 },
  { name: 'Crossfire', says: 'two angles at once', sizes: [2, 3], sway: 0.25, at: (i) => (i % 2 ? 0.9 : -0.9) },
  { name: 'Pincer', says: 'from opposite sides', sizes: [2, 4, 5], sway: 0.4, at: (i) => (i % 2 ? Math.PI : 0) },
  { name: 'Lurker', says: 'one came round the back', sizes: [3, 4, 5], sway: 0.5, at: (i) => (i ? 0 : Math.PI) },
  { name: 'Surround', says: 'every side at once', sizes: [4, 5], sway: 0.25, at: (i, n) => (i / n) * Math.PI * 2 },
];

// Layouts keep this far from the edge of the field.
const MARGIN = 0.07;
/** How far you can go from a point in one direction before leaving the field. */
function reach(from, angle) {
  const room = (at, way) => (way > 0 ? (1 - MARGIN - at) / way : way < 0 ? (MARGIN - at) / way : Infinity);
  return Math.min(room(from.x, Math.cos(angle)), room(from.y, Math.sin(angle)));
}

/** Made-up layout: an attack with a shape, around a beacon. Used until real rounds are loaded. */
export function sampleLayout(random, foes, allies, avoid = '') {
  const span = (lo, hi) => lo + random() * (hi - lo);
  const fits = SHAPES.filter((s) => s.sizes.includes(foes));
  const fresh = fits.filter((s) => s.name !== avoid);
  const shape = (fresh.length ? fresh : fits)[Math.floor(random() * (fresh.length || fits.length))];
  for (let gap = 0.1; ; gap *= 0.999) { // always ends, even on a crowded field
    const beacon = { x: span(0.25, 0.75), y: span(0.25, 0.75) };
    const taken = [beacon];
    const place = (angle, far) => {
      const r = span(Math.min(0.16, far), Math.min(far, reach(beacon, angle)));
      taken.push({ x: beacon.x + Math.cos(angle) * r, y: beacon.y + Math.sin(angle) * r });
      return taken.at(-1);
    };
    const front = span(0, Math.PI * 2);
    const layout = {
      beacon,
      foes: Array.from({ length: foes }, (_, i) => place(front + shape.at(i, foes) + span(-shape.sway, shape.sway), 0.62)),
      allies: Array.from({ length: allies }, () => place(span(0, Math.PI * 2), 0.4)),
      shape: shape.name,
      story: `${shape.name}: ${shape.says}`,
    };
    if (taken.every((t, i) => taken.slice(i + 1).every((o) => distance(t, o) >= gap))) return layout;
  }
}

/**
 * The eight layouts of a run. Real rounds are used where the pool has one of the right size.
 * @param {number} seed
 * @param {Layout[]} pool
 */
export function buildRun(seed, pool = []) {
  const random = seeded(seed);
  const used = new Set();
  let shape = '';
  return ROUNDS.map((round) => {
    const fits = pool.filter((l) => l.foes.length === round.foes && !used.has(l));
    if (!fits.length) {
      const made = sampleLayout(random, round.foes, round.allies, shape);
      shape = made.shape;
      return made;
    }
    const layout = fits[Math.floor(random() * fits.length)];
    used.add(layout);
    return layout;
  });
}

// The clouds are still closing over the last field when a new round begins.
// Until they meet, that old field is what shows: never the one still to be found.
export const roundInView = ({ phase, open, index }) => (phase === 'brief' && open > 0 && index > 0 ? index - 1 : index);

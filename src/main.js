import { ANSWER_MS, ROUNDS, buildRun, distance, readOut, scoreRound, titleFor, roundInView } from './rules.js';
import { createSky } from './sky.js';
import { createAudio } from './audio.js';
import { createInitials } from './initials.js';
import { showRank } from './rank.js';
import { showEvent } from './event.js';
import { byRank, cleanName, store } from './store.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const BOT = query.has('bot'); // plays by itself, for soak tests: ?bot=1&speed=4
const SPEED = Number(query.get('speed')) || 1;
const IDLE_MS = 25000; // nobody there: longer than two whole rounds, so one missed round never ends a game
const SIGN_MS = 25000;

// Milliseconds of each part of a round. Peek lengths are in rules.js.
const BRIEF = 650;
const OPENING = 180;
const CLOSING = 340;
const REVEAL = 1500;
const PER_FOE = 130;

const sound = createAudio();
const initials = createInitials(document.querySelector('.slots'));
const marks = $('marks');
const ink = marks.getContext('2d');
const sky = createSky($('sky'));
if (!sky) alert('Cloudbreak needs WebGL. Please turn on hardware acceleration.');

let pool = []; // real layouts, when the data has been built locally
let view = { w: 1, h: 1, x: 0, y: 0, size: 1 };
let run = null;
let last = null; // the finished run on the result sheet
let idle = 0;
let clock = 0;
let aim = null; // keyboard reticle
const soak = { runs: 0, frames: 0, slow: 0, started: performance.now() };
globalThis.cloudbreak = { soak, get run() { return run; } };

// ---------------------------------------------------------------- a run

/** kind: 'demo' plays behind the start screen, 'free' is ranked, 'duel' repeats the champion's sky */
function begin(kind) {
  const champion = kind === 'duel' ? store.champion() : null;
  const seed = champion?.seed ?? Math.floor(Math.random() * 2 ** 32);
  run = { kind, seed, champion, layouts: champion?.layouts ?? buildRun(seed, pool), index: 0, score: 0, ms: 0, rounds: [], open: 0 };
  last = null;
  if (kind !== 'demo') {
    document.body.dataset.screen = 'play';
    idle = 0;
  }
  enter('brief');
}

function enter(phase) {
  run.phase = phase;
  run.t = 0;
  const layout = run.layouts[run.index];
  if (phase === 'brief') {
    run.pins = [];
    run.bot = null;
    run.summed = false;
    aim = null;
    say(run.kind === 'demo' ? '' : `Find ${layout.foes.length}`);
  } else if (phase === 'peek') {
    say('');
    noise('open');
  } else if (phase === 'shut') {
    noise('close');
  } else if (phase === 'reveal') {
    run.result = scoreRound(layout, run.pins);
    run.rounds.push({ layout, result: run.result, pins: run.pins });
    run.told = 0;
    noise('open');
  }
  hud();
}

const noise = (name, ...args) => run.kind !== 'demo' && !BOT && sound[name](...args);
const ease = (x) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

function step(ms) {
  run.t += ms;
  const { phase, t } = run;
  const layout = run.layouts[run.index];

  if (phase === 'brief') {
    run.open = Math.min(run.open, 1 - ease(t / CLOSING));
    if (t >= BRIEF) enter('peek');
  } else if (phase === 'peek') {
    run.open = ease(t / OPENING);
    if (t >= OPENING + ROUNDS[run.index].peek) enter('shut');
  } else if (phase === 'shut') {
    run.open = 1 - ease(t / CLOSING);
    if (t >= CLOSING) enter('answer');
  } else if (phase === 'answer') {
    run.open = 0;
    run.ms += ms;
    if (run.kind === 'demo' || BOT) botPlays(layout);
    if (run.phase === 'answer' && t >= ANSWER_MS) enter('reveal');
  } else if (phase === 'reveal') {
    run.open = ease(t / 380);
    while (run.told < layout.foes.length && t > 300 + run.told * PER_FOE) tell(run.told++);
    if (run.told === layout.foes.length && !run.summed && t > 420 + PER_FOE * run.told) sum();
    if (t >= REVEAL + PER_FOE * layout.foes.length) {
      if (run.index === ROUNDS.length - 1) return finish();
      run.index++;
      enter('brief');
    }
  }
}

function tell(i) {
  run.score += run.result.hits[i].points;
  noise('hit', run.result.hits[i].points, i);
  hud();
}
function sum() {
  run.summed = true;
  const { clean, bonus, friendly } = run.result;
  run.score += bonus;
  if (clean) noise('clean');
  if (run.kind !== 'demo') say(clean ? `Clean read +${bonus}` : friendly ? 'You pinned a friendly' : '', true);
  hud();
}

function botPlays(layout) {
  run.bot ??= layout.foes.map((f, i) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 0.09;
    return { at: 450 + i * 380, x: f.x + Math.cos(a) * r, y: f.y + Math.sin(a) * r };
  });
  while (run.phase === 'answer' && run.bot[0]?.at <= run.t) drop(run.bot.shift());
}

function drop({ x, y }) {
  if (run.phase !== 'answer' || x < 0 || y < 0 || x > 1 || y > 1) return;
  // Clicking a pin takes it back.
  const near = run.pins.findIndex((p) => distance(p, { x, y }) < 0.022);
  if (near >= 0) run.pins.splice(near, 1);
  else run.pins.push({ x, y, born: clock });
  noise('pin', run.pins.length);
  hud();
  if (run.pins.length === run.layouts[run.index].foes.length) enter('reveal');
}

function finish() {
  if (run.kind === 'demo') return begin('demo');
  soak.runs++;
  const read = readOut(run.rounds);
  const { champion } = run;
  const first = store.today()[0];
  last = {
    name: '', score: run.score, kept: read.kept, miss: read.miss, ms: run.ms, at: Date.now(),
    challenge: champion?.name,
    beat: champion ? run.score > champion.score : undefined,
  };
  $('title').textContent = titleFor(run.score);
  $('final').textContent = run.score.toLocaleString('en');
  $('kept').textContent = `${read.kept}/${read.total}`;
  $('miss').textContent = `${(read.miss * 100).toFixed(1)}%`;
  $('place').textContent = champion ? 'Duel' : `#${store.today().filter((r) => byRank(r, last) < 0).length + 1}`;
  $('advice').textContent = read.advice;
  $('versus').textContent = champion ? versus(run.score - champion.score, champion.name) : chase(run.score, first);
  initials.reset();
  $('sign').hidden = false;
  $('after').hidden = true;
  document.body.dataset.screen = 'over';
  say('');
  run.phase = 'over';
  run.t = 0;
  if (!BOT) sound.end();
  live();
}
const versus = (gap, who) => (gap > 0 ? `You lead ${who} by ${gap.toLocaleString('en')}` : gap < 0 ? `${who} leads by ${(-gap).toLocaleString('en')}` : `Level with ${who}`);
const chase = (score, first) => {
  if (!first) return 'First score of the day';
  const gap = first.score - score;
  return gap > 0 ? `${gap.toLocaleString('en')} short of today's first, ${first.name}` : gap < 0 ? 'New best of the day' : `Level with today's first, ${first.name}`;
};

function save() {
  if (!last || last.name) return;
  last.name = cleanName(initials.value());
  store.add(last);
  $('sign').hidden = true;
  $('after').hidden = false;
  $('again').focus({ preventScroll: true });
  run.t = Math.max(run.t, SIGN_MS - 9000);
}

function home() {
  // Untouched initials mean the player walked away: no "AAA" on the board.
  if (run?.phase === 'over' && initials.touched()) save();
  say('');
  document.body.dataset.screen = 'home';
  const champion = store.champion();
  $('duel').hidden = !champion;
  if (champion) $('duel').textContent = `Beat ${champion.name}: ${champion.score.toLocaleString('en')}`;
  showRank(document.querySelector('#homeboard .rank'), 5, 'Nobody yet. Set the first score.');
  begin('demo');
  live();
}

// ---------------------------------------------------------------- words on screen

function say(text, low = false) {
  const el = $('call');
  if (text) {
    el.textContent = text;
    el.classList.toggle('low', low);
  }
  el.classList.toggle('on', Boolean(text));
}

function hud() {
  if (run.kind === 'demo') return;
  const n = run.layouts[run.index].foes.length;
  $('round').textContent = run.index + 1;
  $('score').textContent = run.score.toLocaleString('en');
  const count = $('count');
  if (count.children.length !== n) count.replaceChildren(...Array.from({ length: n }, () => document.createElement('i')));
  [...count.children].forEach((el, i) => el.classList.toggle('used', i < run.pins.length));
  $('story').textContent = (run.phase === 'reveal' && run.layouts[run.index].story) || '';
  if (run.champion) {
    const done = run.rounds.slice(0, run.phase === 'reveal' && !run.summed ? -1 : undefined);
    const gap = done.reduce((s, r, i) => s + r.result.points - run.champion.rounds[i].points, 0);
    $('lead').textContent = done.length ? versus(gap, run.champion.name) : `Against ${run.champion.name}`;
  } else {
    const best = store.today()[0];
    $('lead').textContent = best ? `Best today ${best.score.toLocaleString('en')}` : '';
  }
  live();
}
const live = () => store.live({ screen: document.body.dataset.screen, round: run.index + 1, score: run.kind === 'demo' ? null : run.score });

// ---------------------------------------------------------------- drawing over the sky

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  view = { w, h, x: w / 2, y: h / 2, size: w / h <= 1.3 ? Math.min(w * 0.94, h * 0.5) : h * 0.86 };
  const ratio = Math.min(2, devicePixelRatio);
  marks.width = w * ratio;
  marks.height = h * ratio;
  ink.setTransform(ratio, 0, 0, ratio, 0, 0);
}
const toField = (x, y) => ({ x: (x - view.x) / view.size + 0.5, y: (y - view.y) / view.size + 0.5 });
const toScreen = (p) => [view.x + (p.x - 0.5) * view.size, view.y + (p.y - 0.5) * view.size];

function pinMark(p, r, ghost) {
  const [x, y] = toScreen(p);
  ink.beginPath();
  ink.arc(x, y, r, 0, Math.PI * 2);
  ink.fillStyle = ghost ? 'transparent' : '#0f2536';
  ink.fill();
  ink.lineWidth = r * 0.42;
  ink.strokeStyle = ghost ? '#ffd27a' : '#fff6e8';
  ink.stroke();
}

function paintMarks() {
  ink.clearRect(0, 0, view.w, view.h);
  if (run.phase === 'over' || run.phase === 'brief') return;
  const r = view.size * 0.0115;

  if (run.phase === 'answer') {
    // Time left runs along the top edge of the field.
    const left = 1 - run.t / ANSWER_MS;
    ink.fillStyle = left < 0.3 ? '#d8331a' : '#0f2536';
    ink.fillRect(view.x - view.size * 0.4 * left, view.y - view.size * 0.53, view.size * 0.8 * left, view.size * 0.008);
    if (aim) paintAim(r);
  }
  if (run.phase === 'reveal') paintReveal(r);
  for (const p of run.pins) pinMark(p, r * (1 + 0.9 * Math.max(0, 1 - (clock - p.born) / 0.16)));
}

function paintAim(r) {
  const [x, y] = toScreen(aim);
  ink.strokeStyle = '#0f2536';
  ink.lineWidth = 3;
  ink.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ink.moveTo(x + dx * r, y + dy * r);
    ink.lineTo(x + dx * r * 2.6, y + dy * r * 2.6);
  }
  ink.stroke();
}

function paintReveal(r) {
  const round = roundInView(run);
  const { foes } = run.layouts[round];
  if (run.champion && run.t > 300) for (const [x, y] of run.champion.rounds[round].pins) pinMark({ x, y }, r * 1.25, true);
  ink.lineCap = ink.lineJoin = 'round';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.font = `400 ${view.size * 0.034}px Display`;
  run.result.hits.forEach((hit, i) => {
    const s = ease((run.t - 300 - i * PER_FOE) / 200);
    if (s <= 0) return;
    const [fx, fy] = toScreen(foes[hit.foe]);
    if (hit.points) {
      const [px, py] = toScreen(run.pins[hit.pin]);
      ink.beginPath();
      ink.moveTo(px, py);
      ink.lineTo(px + (fx - px) * s, py + (fy - py) * s);
      ink.lineWidth = r * 0.45;
      ink.strokeStyle = '#fff6e8';
      ink.stroke();
    }
    const text = hit.points ? `+${hit.points}` : 'missed';
    // Above the enemy, unless the pin or the edge of the field is there.
    const above = foes[hit.foe].y > 0.08 && !(hit.points && run.pins[hit.pin].y < foes[hit.foe].y);
    const y = fy + (above ? -1 : 1) * view.size * (0.04 + 0.012 * s);
    ink.globalAlpha = s;
    ink.lineWidth = view.size * 0.009;
    ink.strokeStyle = '#0b1c29';
    ink.strokeText(text, fx, y);
    ink.fillStyle = hit.points === 100 ? '#ffd27a' : hit.points ? '#fff6e8' : '#ff9b86';
    ink.fillText(text, fx, y);
    ink.globalAlpha = 1;
  });
}

// ---------------------------------------------------------------- the clock

let before = 0;
let spent = 0;
let counted = 0;
function watchSpeed(real) {
  soak.frames++;
  if (real > 34) soak.slow++;
  if (real > 250) return; // a hidden tab, not a slow machine
  spent += real;
  if (++counted < 40) return;
  if (spent / 40 > 21) soak.pixels = sky?.slower();
  spent = counted = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  const real = now - before;
  before = now;
  watchSpeed(real);
  // A hitch must not eat the peek: time only moves as fast as frames are shown.
  const ms = Math.min(real, 50);
  clock += ms / 1000;

  step(ms * SPEED);
  if (run.phase === 'over') {
    run.open = Math.max(0, run.open - ms / 500);
    $('fuse').style.transform = `scaleX(${Math.max(0, 1 - run.t / SIGN_MS)})`;
    if (BOT && run.t > 1200) {
      save();
      begin('free');
    } else if (run.t >= SIGN_MS) home();
  } else if (!BOT && (idle += ms) > IDLE_MS) {
    idle = 0;
    $('help').close(); // someone walked away with the booth keys open
    if (run.kind !== 'demo') home();
  }

  const round = roundInView(run);
  const layout = run.layouts[round];
  const seen = run.open > 0 && run.phase !== 'over';
  sky?.draw(view, {
    time: clock,
    open: run.open,
    glow: run.phase === 'over' ? 0 : 1,
    seed: [(run.seed % 91) + round * 7.3, (run.seed % 67) + round * 3.1],
    beacon: layout.beacon,
    // While the sky is shut the shader is not even told where they are.
    foes: seen ? layout.foes : [],
    allies: seen ? layout.allies : [],
    pins: run.phase === 'answer' ? run.pins.map((p) => ({ x: p.x, y: p.y, age: clock - p.born })) : [],
  });
  paintMarks();
  sound.music(run.kind === 'demo' ? 0.5 : run.phase === 'answer' ? 0.7 : 1);
}

// ---------------------------------------------------------------- hands

addEventListener('resize', resize);
addEventListener('pointerdown', () => {
  idle = 0;
  if (run?.phase === 'over' && !last?.name) run.t = 0;
  sound.wake();
}, true);
addEventListener('pointermove', (e) => {
  // Chrome also fires this when the page moves under a still mouse.
  if (e.movementX || e.movementY) idle = 0;
});
addEventListener('contextmenu', (e) => e.preventDefault());
marks.addEventListener('pointerdown', (e) => {
  if (run.kind === 'demo') begin('free');
  else if (e.button === 0) drop(toField(e.clientX, e.clientY));
});
$('play').onclick = () => begin('free');
$('duel').onclick = () => begin('duel');
$('again').onclick = () => begin('free'); // new layouts, not the duel again
$('leave').onclick = home;
$('sign').onsubmit = (e) => {
  e.preventDefault();
  save();
};

function crown() {
  if (last && !run.champion) {
    save();
    store.setChampion({
      ...last,
      seed: run.seed,
      layouts: run.layouts,
      rounds: run.rounds.map((r) => ({ points: r.result.points, pins: r.pins.map((p) => [p.x, p.y]) })),
    });
    $('versus').textContent = `${last.name} is now the one to beat`;
  } else if (run.kind === 'demo' && store.champion() && confirm(`Remove ${store.champion().name} as the one to beat?`)) {
    store.setChampion(null);
    home();
  }
}
function exportScores() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([store.csv()], { type: 'text/csv' }));
  link.download = `cloudbreak-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function clearScores() {
  if (!confirm(`Clear all ${store.runs().length} saved scores? This cannot be undone.`)) return;
  store.clear();
  home();
}
const KEYS = {
  R: home,
  F: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()),
  M: sound.toggle,
  B: () => open('board.html', 'board', 'popup,width=960,height=1080'),
  '?': () => $('help').showModal(),
  'Shift+C': crown,
  'Shift+E': exportScores,
  'Shift+X': clearScores,
};
const MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

addEventListener('keydown', (e) => {
  idle = 0;
  if ($('help').open || e.ctrlKey || e.metaKey || e.altKey) return;
  const press = e.key === ' ' || e.key === 'Enter';
  const free = e.target === document.body; // no button has the focus
  const shifted = e.shiftKey && /^[a-z]$/i.test(e.key);
  const action = KEYS[(shifted ? 'Shift+' : '') + e.key.toUpperCase()];

  if (run.phase === 'over' && !last.name) {
    run.t = 0;
    // Swallow Enter: save() moves the focus, and the same press would start a new run.
    if (e.key in MOVES || e.key === 'Enter') e.preventDefault();
    if (e.key === 'Enter') save();
    else initials.key(e.key);
  } else if (action) {
    if (!e.repeat) action();
  } else if (run.kind === 'demo') {
    if (!press || !free) return;
    sound.wake();
    begin('free');
  } else if (run.phase === 'answer' && e.key in MOVES) {
    e.preventDefault();
    aim ??= { ...run.layouts[run.index].beacon };
    const reach = e.repeat ? 0.03 : 0.015;
    const [dx, dy] = MOVES[e.key];
    aim = { x: Math.min(1, Math.max(0, aim.x + dx * reach)), y: Math.min(1, Math.max(0, aim.y + dy * reach)) };
  } else if (run.phase === 'answer' && aim && press) {
    e.preventDefault();
    drop(aim);
  }
});

// ---------------------------------------------------------------- start

try {
  const reply = await fetch('data/layouts.json');
  if (reply.ok) pool = (await reply.json()).layouts;
} catch {
  // No real rounds on this machine; the sample generator covers it.
}
$('source').textContent = pool.length ? `Positions from ${pool.length} real pro rounds` : 'Sample layouts, not real rounds';
showEvent($('event'));
await document.fonts.load('20px Display');
resize();
home();
if (BOT) begin('free');
requestAnimationFrame((now) => {
  before = now;
  frame(now);
});
if ('serviceWorker' in navigator && !BOT) navigator.serviceWorker.register('sw.js').catch(() => {});

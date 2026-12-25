// Scores live in this browser only. No account, no network.

const RUNS = 'cloudbreak.runs';
const CHAMPION = 'cloudbreak.champion';
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('cloudbreak') : null;
let memory = {}; // stands in when storage is blocked or full

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? memory[key] ?? fallback;
  } catch {
    return memory[key] ?? fallback;
  }
}
function write(key, value) {
  memory[key] = value;
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep playing from memory.
  }
  channel?.postMessage({ type: 'saved' });
}

const BLOCKED = ['ASS', 'CUM', 'DIK', 'FAG', 'FUC', 'FUK', 'FUX', 'GAY', 'JEW', 'KKK', 'KYS', 'NIG', 'NGR', 'SEX', 'SUK', 'TIT', 'WTF'];
export const cleanName = (name) => {
  const letters = name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
  return !letters || BLOCKED.includes(letters) ? 'SKY' : letters;
};

export const byRank = (a, b) => b.score - a.score || a.ms - b.ms;
export const sameDay = (t) => new Date(t).toDateString() === new Date().toDateString();

export const store = {
  runs: () => read(RUNS, []),
  /** Ranked runs of today. Duels repeat one sky, so they are counted apart. */
  today: () => store.runs().filter((r) => sameDay(r.at) && !r.challenge).sort(byRank),
  add(run) {
    const runs = store.runs();
    runs.push(run);
    // ponytail: 5,000 runs is about a week of a busy booth; export and clear beyond that.
    write(RUNS, runs.slice(-5000));
  },
  clear: () => write(RUNS, []),
  champion: () => read(CHAMPION, null),
  setChampion: (run) => write(CHAMPION, run),
  csv() {
    const rows = store.runs().map((r) => [new Date(r.at).toISOString(), r.name, r.score, r.kept, r.miss.toFixed(4), Math.round(r.ms), r.beat ?? '']);
    return [['time', 'name', 'score', 'kept_of_24', 'mean_miss', 'answer_ms', 'beat_champion'], ...rows].map((r) => r.join(',')).join('\n');
  },
  live: (state) => channel?.postMessage({ type: 'live', ...state }),
  listen(onLive, onSaved) {
    channel?.addEventListener('message', ({ data }) => (data.type === 'live' ? onLive(data) : onSaved()));
    addEventListener('storage', onSaved);
  },
};

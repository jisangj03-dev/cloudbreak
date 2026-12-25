import { store } from './store.js';

/** Fills a list with today's best runs. The run saved last is marked for a minute. */
export function showRank(list, size, empty) {
  const rows = store.today();
  if (!rows.length) {
    return list.replaceChildren(Object.assign(document.createElement('li'), { className: 'none', textContent: empty }));
  }
  const newest = Math.max(...rows.map((r) => r.at));
  list.replaceChildren(
    ...rows.slice(0, size).map((r) => {
      const li = document.createElement('li');
      li.classList.toggle('fresh', r.at === newest && Date.now() - r.at < 60000);
      for (const text of [r.name, r.score.toLocaleString('en')]) li.append(Object.assign(document.createElement('span'), { textContent: text }));
      return li;
    }),
  );
}

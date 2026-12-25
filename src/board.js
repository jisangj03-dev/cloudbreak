// Second screen: today's ten best, plus the score of whoever is playing now.
import { showEvent } from './event.js';
import { showRank } from './rank.js';
import { sameDay, store } from './store.js';

const $ = (id) => document.getElementById(id);

function paint() {
  showRank(document.querySelector('.rank'), 10, 'Nobody yet today. The clouds are waiting.');
  const today = store.runs().filter((r) => sameDay(r.at));
  $('plays').textContent = today.length === 1 ? '1 run today' : `${today.length} runs today`;
  const champion = store.champion();
  const duels = champion ? store.runs().filter((r) => r.challenge === champion.name && r.at > champion.at) : [];
  $('duel').textContent = champion ? `${duels.filter((r) => r.beat).length} of ${duels.length} beat ${champion.name} (${champion.score.toLocaleString('en')})` : '';
}
store.listen(({ screen, round, score }) => {
  $('now').textContent = screen === 'play' && score !== null ? `Round ${round}: ${score.toLocaleString('en')}` : '';
}, paint);
paint();
setInterval(paint, 30000); // midnight, and un-marking the newest run
showEvent(document.getElementById('event'));

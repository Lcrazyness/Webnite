// The card shown after a duel.
import { needed, rankOf } from '../../shared/rules/progress.js';
import { SALVAGERS } from '../render/salvager.js';

const $ = (id) => document.getElementById(id);

export function showResult(r) {
  const now = r.progress, accuracy = r.stats.shots ? Math.round((100 * r.stats.hits) / r.stats.shots) : 0;
  $('result-title').textContent = r.won ? (r.custom ? 'Your team won' : 'You won') : r.custom ? 'Your team lost' : 'You lost';
  $('result-score').textContent = r.custom ? `${r.score[0]} to ${r.score[1]}, ${r.sides[0]} v ${r.sides[1]}` : `${r.score[0]} to ${r.score[1]} against ${r.friend ?? `${SALVAGERS[r.who]}, ${r.tier}`}`;
  $('result-stats').replaceChildren(...[...(r.custom ? [['Eliminations', r.stats.elims]] : []), ['Damage', Math.round(r.stats.damage)], ['Accuracy', `${accuracy}%`], ['Headshots', r.stats.heads]].flatMap(([k, v]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    return [dt, dd];
  }));
  $('result-xp').textContent = `${r.levels ? `Level up! You are now level ${now.level}` : `Level ${now.level}`}   +${r.gained} XP`;
  $('result-bar').style.transform = `scaleX(${now.xp / needed(now.level)})`;
  const rank = rankOf(now.points), was = rankOf(r.before.points);
  $('result-rank').hidden = !r.ranked;
  $('result-rank').textContent = `${rank.index > was.index ? 'Promoted to ' : rank.index < was.index ? 'Dropped to ' : ''}${rank.name}, ${rank.within} of ${rank.size}   ${r.points >= 0 ? '+' : ''}${r.points}`;
  $('result-next').hidden = r.nextTier === r.tier;
  $('result-next').textContent = `Your next opponent will play as a ${r.nextTier}.`;
  $('result').hidden = false;
  $('rematch').focus();
}

export const hideResult = () => { $('result').hidden = true; };

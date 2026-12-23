// The battle pass: 25 tiers, a free track and a second one bought with Cogs.
import { buyPass, canClaim, claimTier, itemOf, PASS, tierOfPass } from '../../../shared/rules/profile.js';
import { play } from '../../core/audio.js';
import { store } from '../../core/store.js';
import { artOf, rarityOf } from '../cards.js';
import { ask, toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const state = { pick: null };
export function passPage({ scene, refresh, go, scroll }) {
  const { profile } = store, tier = tierOfPass(profile), into = profile.pass.xp - tier * PASS.tierXp, ready = PASS.tiers.flatMap((_, i) => ['free', 'paid'].filter((t) => canClaim(profile, i + 1, t)).map((t) => [i + 1, t]));
  const claim = (list) => { let p = store.profile; for (const [n, t] of list) p = claimTier(p, n, t); store.set(p); play('buy', { bus: 'interface' }); toast(list.length > 1 ? `${list.length} rewards claimed` : 'Reward claimed', 'good'); refresh(); };
  const unlock = async () => { const need = PASS.price - profile.cogs; if (need > 0) { if (await ask({ title: 'Not enough Cogs', text: `The full pass costs ${PASS.price} Cogs. You need ${need} more. Matches, quests and the free track all pay Cogs.`, yes: 'See quests', no: 'Close' })) go('quests'); return; } if (await ask({ title: 'Unlock the full pass?', text: `This uses ${PASS.price} of your ${profile.cogs} Cogs and opens the upper track, with every tier you already reached.`, yes: `Unlock for ${PASS.price}` })) { store.set(buyPass(store.profile).profile); play('victory', { bus: 'interface' }); refresh(); } };
  const cell = (n, track) => {
    const r = PASS.tiers[n - 1][track];
    if (!r) return h('div.reward.none');
    const item = r.item && itemOf(r.item), can = canClaim(profile, n, track), got = profile.pass.claimed.includes(track + n), key = `${track}${n}`;
    return h(`button.reward.${track}${can ? '.can' : got ? '.got' : '.shut'}${state.pick === key ? '.on' : ''}`, { style: { '--r': item ? rarityOf(item).color : '#4C8DDB' }, 'data-reward': key, title: item?.name ?? `${r.cogs} Cogs`, onclick: () => { state.pick = key; if (can) claim([[n, track]]); else refresh(); scene.preview(item?.id ?? null); } }, item ? artOf(item) : h('div.art.coins', icon('cog'), h('b', String(r.cogs))), h('span', got ? icon('check') : can ? 'Claim' : icon('lock')));
  };
  const picked = state.pick && PASS.tiers[Number(state.pick.slice(4)) - 1][state.pick.slice(0, 4)], item = picked?.item && itemOf(picked.item);
  const row = h('div.tiers', { 'data-scroll': 'pass' }, PASS.tiers.map((_, i) => h(`div.tier${i < tier ? '.done' : ''}`, cell(i + 1, 'paid'), h('b', String(i + 1)), cell(i + 1, 'free'))));
  scroll(row, () => { row.scrollLeft = Math.max(0, tier - 2) * 128; });
  return h('div.page.pass', { 'aria-label': 'Battle pass' },
    h('section.intro', h('small', 'Battle pass'), h('h1', PASS.name), h('p', 'Every match, elimination and quest earns XP. Each tier takes ', h('b', String(PASS.tierXp)), ' XP.'),
      h('div.level', h('b', `Tier ${tier}`), h('div.track', h('i', { style: { transform: `scaleX(${tier >= PASS.tiers.length ? 1 : into / PASS.tierXp})` } })), h('span', tier >= PASS.tiers.length ? 'Complete' : `${into}/${PASS.tierXp}`)),
      h('div.row', profile.pass.paid ? h('span.tag', icon('check'), 'Full pass unlocked') : h('button.btn.yellow', { onclick: unlock }, 'Unlock full pass ', icon('cog'), String(PASS.price)), h('button.btn', { disabled: !ready.length, onclick: () => claim(ready) }, ready.length ? `Claim all (${ready.length})` : 'Nothing to claim')),
      item ? h('div.detail', { style: { '--r': rarityOf(item).color } }, h('div', h('small', rarityOf(item).name), h('h2', item.name), h('p', item.about ?? 'Looks only. It changes nothing about how you play.'))) : null),
    h('section.trackrow', h('div.labels', h('b', 'Full pass'), h('b', 'Free')), row));
}
passPage.place = 'shop';
passPage.open = () => { state.pick = null; };

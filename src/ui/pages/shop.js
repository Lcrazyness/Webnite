// The item shop. It takes Cogs earned by playing; there are no payments of any kind.
import { BUNDLES, bundlePrice, buy, equip, itemOf, shopFor, TYPES } from '../../../shared/rules/profile.js';
import { play } from '../../core/audio.js';
import { store } from '../../core/store.js';
import { artOf, card, rarityOf } from '../cards.js';
import { ask, toast } from '../dialog.js';
import { h, icon } from '../dom.js';

const state = { pick: null };
export function shopPage({ scene, refresh, go }) {
  const { profile } = store, stock = shopFor(Date.now()), { special } = stock, has = (id) => profile.owned.includes(id), left = Math.max(0, stock.endsAt - Date.now()), hours = Math.floor(left / 36e5);
  if (!state.pick) { state.pick = special.items[0]; queueMicrotask(() => scene.preview(state.pick)); }
  const now = itemOf(state.pick), choose = (id) => { state.pick = id; scene.preview(id); refresh(); };
  const purchase = async (id, name, price, art) => {
    const missing = price - store.profile.cogs;
    if (missing > 0) { play('refuse', { bus: 'interface' }); if (await ask({ title: 'Not enough Cogs', text: `${name} costs ${price}. You need ${missing} more. Matches and quests both pay Cogs.`, yes: 'See quests', no: 'Close' })) go('quests'); return; }
    if (!await ask({ title: `Buy ${name}?`, text: `This uses ${price} of your ${store.profile.cogs} Cogs.`, yes: `Buy for ${price}`, art })) return;
    const out = buy(store.profile, id);
    if (!out.ok) return toast(out.why, 'bad');
    store.set(out.profile); play('buy', { bus: 'interface' }); toast(`${name} is in your locker`, 'good'); refresh();
  };
  const sale = (i) => card(i, { selected: now.id === i.id, price: has(i.id) ? null : i.price, note: has(i.id) ? 'Owned' : TYPES[i.type], onclick: () => choose(i.id) });
  const buyButton = (b) => { const whole = b.items.every(has), price = bundlePrice(profile, b); return h('button.btn.yellow', { disabled: whole, 'data-bundle': b.id, onclick: () => purchase(b.id, b.name, price) }, whole ? 'Owned' : [icon('cog'), price.toLocaleString('en-US')]); };
  const tile = (id) => { const i = itemOf(id); return h(`button${now.id === id ? '.on' : ''}`, { style: { '--r': rarityOf(i).color }, 'aria-pressed': String(now.id === id), title: `${i.name}, ${TYPES[i.type]}`, onclick: () => choose(id) }, artOf(i)); };
  const bundleCard = (b) => h('div.bundle', { 'data-bundle-card': b.id }, h('div.items', b.items.map(tile)), h('div.bundle-copy', h('small', `${b.items.length} items`), h('h2', b.name), h('p', b.items.map((id) => itemOf(id).name).join(', '))), buyButton(b));
  const wearNow = () => { store.set(equip(store.profile, now.id)); scene.preview(null); toast(`${now.name} is on`); refresh(); };
  return h('div.page.shop', { 'aria-label': 'Item shop' },
    h('section.stock', h('header', h('h1', 'Item shop'), h('span', icon('clock'), `New items in ${hours} h ${Math.floor((left % 36e5) / 6e4)} min`)),
      h('div.bundle.special', h('div.words', h('small', `${special.items.length} items, full set`), h('h2', special.name), h('p', 'Outfit, pickaxe, back bling, glider, contrail, emote, wrap, banner and loading screen.'), buyButton(special)), h('div.items', special.items.map(tile))),
      h('h2', 'Featured'), h('div.grid.big', stock.featured.map(sale)),
      h('section.bundle-rack', { 'aria-label': 'Bundle rack' }, h('h2', 'Bundles'), BUNDLES.filter((b) => !b.always).map(bundleCard)),
      h('h2', 'Daily'), h('div.grid', stock.daily.map(sale))),
    h('aside.detail', { style: { '--r': rarityOf(now).color } }, h('small', `${rarityOf(now).name} ${TYPES[now.type].toLowerCase()}`), h('h2', now.name), h('p', now.about ?? 'Looks only. It changes nothing about how you play.'),
      has(now.id) ? h('button.btn.yellow', { disabled: Object.values(profile.equipped).includes(now.id) || now.type === 'emote', onclick: wearNow }, Object.values(profile.equipped).includes(now.id) ? 'Equipped' : now.type === 'emote' ? 'In your locker' : 'Equip') : h('button.btn.yellow', { onclick: () => purchase(now.id, now.name, now.price) }, 'Buy ', icon('cog'), String(now.price)),
      h('p.fine', 'Cogs are earned by playing. Nothing here costs real money.')));
}
shopPage.place = 'shop';
shopPage.open = () => { state.pick = null; };

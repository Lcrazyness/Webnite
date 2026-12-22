// Pictures and cards for cosmetic items, shared by the locker, shop and pass.
import weapons from '../../config/weapons.json' with { type: 'json' };
import { TYPES } from '../../shared/rules/profile.js';
import { portrait, thumb } from '../render/thumbs.js';
import { loadingArt } from './dialog.js';
import { h, icon } from './dom.js';

export const rarityOf = (item) => weapons.rarities[item.rarity];
/** Pictures are taken one per frame, so a page with many of them opens at once. */
const queue = [];
let busy = false;
function work() { const job = queue.shift(); if (!job) { busy = false; return; } if (job.img.isConnected) job.img.src = job.make(); requestAnimationFrame(work); }
function later(make, alt) { const img = h('img', { alt }); queue.push({ img, make }); if (!busy) { busy = true; requestAnimationFrame(work); } return img; }

export function artOf(item) {
  switch (item.type) {
    case 'outfit': return later(() => portrait(item.who, item.style ?? null, item.id), item.name);
    case 'wrap': return later(() => thumb('gun', 'ar', item.color), item.name);
    case 'contrail': return h('div.art.swirl', item.colors.map((c, i) => h('i', { style: { background: c, '--n': i } })));
    case 'emote': return h('div.art.move', icon('person'), h('span', '♪'));
    case 'banner': return h('div.art.flag', { style: { background: item.color } }, icon(item.icon));
    case 'loading': return h('div.art.scene', { html: loadingArt(item.colors) });
    default: return later(() => thumb(item.type, item.shape), item.name);
  }
}
export const bannerOf = (item, level) => h('div.banner', { style: { background: item?.color ?? '#2F86E8' } }, icon(item?.icon ?? 'anchor'), level ? h('b', level) : null);

/** A clickable item tile. */
export function card(item, { onclick, state = '', note = null, price = null, selected = false, wide = false }) {
  return h(`button.card${selected ? '.on' : ''}${wide ? '.wide' : ''}`, { onclick, style: { '--r': rarityOf(item).color }, 'data-item': item.id, 'aria-pressed': String(selected), title: `${item.name}, ${rarityOf(item).name} ${TYPES[item.type]}` },
    artOf(item), h('span.name', item.name), price !== null ? h('span.price', icon('cog'), String(price)) : null, note ? h('span.note', note) : null, state ? h('span.state', state === 'worn' ? icon('check') : state === 'lock' ? icon('lock') : state === 'star' ? icon('star') : state) : null);
}
/** Where something you do not own comes from. */
export const sourceOf = (i) => ({ start: 'Yours from the start', shop: 'Sold in the item shop', pass: 'Battle pass reward', win: 'Win a battle royale', level: `Reach level ${i.level}` })[i.from];

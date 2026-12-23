// What a player carries: a pickaxe, five slots, ammo and building materials.
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };

/**
 * @typedef {{kind: 'gun', type: string, rarity: number, ammo: number} | {kind: 'heal' | 'ammo' | 'mat', type: string, count: number}} Item
 */
const HEALS = items.heals;
export const describe = (item) => (item.kind === 'gun' ? { name: guns.types[item.type].name, rarity: item.rarity } : item.kind === 'heal' ? { name: HEALS[item.type].name, rarity: HEALS[item.type].rarity }
  : item.kind === 'ammo' ? { name: guns.ammo[item.type].name, rarity: 0 } : { name: items.mats[item.type].name, rarity: 0 });

export class Inventory {
  constructor() {
    /** @type {(Item | null)[]} */
    this.slots = Array(items.slots).fill(null);
    this.ammo = Object.fromEntries(Object.keys(guns.ammo).map((k) => [k, 0]));
    this.mats = Object.fromEntries(Object.keys(items.mats).map((k) => [k, 0]));
    /** 0 is the pickaxe, 1 to 5 are the slots. */
    this.active = 0;
  }

  get held() { return this.active ? this.slots[this.active - 1] : null; }

  /** Room for at least part of this without giving anything up? */
  fits(item) {
    if (item.kind === 'ammo') return this.ammo[item.type] < guns.ammo[item.type].most;
    if (item.kind === 'mat') return this.mats[item.type] < items.matMost;
    if (item.kind === 'heal' && this.slots.some((s) => s?.kind === 'heal' && s.type === item.type && s.count < HEALS[item.type].stack)) return true;
    return this.slots.includes(null);
  }

  /**
   * Take an item. With full slots, a gun or heal swaps with whatever is in hand.
   * @returns {{taken: boolean, left: Item | null, slot: number}} `left` goes back on the floor
   */
  add(item, swap = true) {
    if (item.kind === 'ammo' || item.kind === 'mat') {
      const store = item.kind === 'ammo' ? this.ammo : this.mats, most = item.kind === 'ammo' ? guns.ammo[item.type].most : items.matMost;
      const take = Math.min(item.count, most - store[item.type]);
      store[item.type] += take;
      return { taken: take > 0, left: item.count > take ? { ...item, count: item.count - take } : null, slot: -1 };
    }
    if (item.kind === 'heal') {
      const { stack } = HEALS[item.type];
      let { count } = item, slot = -1;
      this.slots.forEach((s, i) => { if (count && s?.kind === 'heal' && s.type === item.type && s.count < stack) { const n = Math.min(count, stack - s.count); s.count += n; count -= n; slot = i; } });
      if (!count) return { taken: true, left: null, slot };
      const empty = this.slots.indexOf(null);
      if (empty >= 0) { this.slots[empty] = { ...item, count }; return { taken: true, left: null, slot: empty }; }
      if (slot >= 0) return { taken: true, left: { ...item, count }, slot };
      item = { ...item, count };
    }
    let slot = this.slots.indexOf(null), left = null;
    if (slot < 0) {
      if (!swap) return { taken: false, left: item, slot: -1 };
      slot = this.active ? this.active - 1 : this.slots.length - 1;
      left = this.slots[slot];
    }
    this.slots[slot] = item;
    return { taken: true, left, slot };
  }

  /** Take one slot's item out. */
  remove(i) { const item = this.slots[i]; this.slots[i] = null; return item; }

  swap(a, b) { [this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]; }

  /** Empty everything, for dropping on elimination. */
  spill() {
    const out = this.slots.filter(Boolean);
    for (const [type, count] of Object.entries(this.ammo)) if (count) out.push({ kind: 'ammo', type, count });
    for (const [type, count] of Object.entries(this.mats)) if (count) out.push({ kind: 'mat', type, count });
    this.slots.fill(null); this.active = 0;
    for (const k in this.ammo) this.ammo[k] = 0;
    for (const k in this.mats) this.mats[k] = 0;
    return out;
  }
}

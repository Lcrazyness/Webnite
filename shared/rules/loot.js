// Random loot from the tables in config/royale.json, and the items lying in the world.
import royale from '../../config/royale.json' with { type: 'json' };
import guns from '../../config/weapons.json' with { type: 'json' };
import items from '../../config/items.json' with { type: 'json' };

const { loot } = royale;

/** Pick a key by weight. */
export function pick(table, random) {
  const entries = Object.entries(table);
  let at = random() * entries.reduce((n, [, w]) => n + w, 0);
  for (const [key, w] of entries) if ((at -= w) < 0) return key;
  return entries.at(-1)[0];
}

export function rollGun(from, random) {
  const type = pick(loot.guns, random), rarities = guns.types[type].rarities, weights = Object.fromEntries(rarities.map((r) => [r, loot.rarity[from][r] + 0.01]));
  return { kind: 'gun', type, rarity: Number(pick(weights, random)), ammo: guns.types[type].magazine };
}
export const rollHeal = (random) => { const type = pick(loot.heals, random); return { kind: 'heal', type, count: items.heals[type].gives }; };
export const rollAmmo = (random) => { const type = pick({ light: 30, medium: 30, heavy: 12, shells: 20, rockets: 1 }, random); return ammoFor(type, 1); };
export const ammoFor = (type, times = 1) => ({ kind: 'ammo', type, count: loot.ammo[type] * times });
export const rollMat = (random) => ({ kind: 'mat', type: pick({ wood: 3, stone: 2, metal: 1 }, random), count: 30 });

/** What one spot, chest, ammo box or supply crate gives. */
export function roll(from, random) {
  if (from === 'ammo') { const a = [rollAmmo(random), rollAmmo(random)]; a.forEach((x) => { x.count *= 2; }); return a; }
  if (from === 'floor') {
    const kind = pick(loot.floor, random);
    if (kind !== 'gun') return [kind === 'heal' ? rollHeal(random) : kind === 'ammo' ? rollAmmo(random) : rollMat(random)];
    const gun = rollGun('floor', random);
    return [gun, ammoFor(guns.types[gun.type].ammo)];
  }
  const gun = rollGun(from, random), out = [gun, ammoFor(guns.types[gun.type].ammo, 2), rollHeal(random), rollMat(random)];
  if (from === 'supply') out.push(rollGun(from, random), { kind: 'heal', type: 'chowder', count: 1 }, { kind: 'mat', type: 'metal', count: 60 });
  return out;
}

const CELL = 16;
/** Items on the ground, kept in a grid so a search only looks nearby. */
export class Ground {
  constructor(events) { this.events = events; this.cells = new Map(); this.all = new Map(); this.next = 1; this.version = 0; }

  #key(x, z) { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }

  drop(item, x, y, z) {
    const d = { id: this.next++, item, x, y, z }, key = this.#key(x, z);
    if (!this.cells.has(key)) this.cells.set(key, new Set());
    this.cells.get(key).add(d);
    this.all.set(d.id, d);
    this.version++;
    return d;
  }

  take(d) { this.cells.get(this.#key(d.x, d.z))?.delete(d); this.version++; return this.all.delete(d.id); }

  /** What the eliminated leave behind goes after a while. */
  expire(now) { for (const d of this.all.values()) if (d.until <= now) { this.take(d); this.events.emit('lootGone', { drop: d }); } }

  * near(x, z, r) {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const set = this.cells.get(`${i},${j}`);
      if (set) for (const d of set) if ((d.x - x) ** 2 + (d.z - z) ** 2 <= r * r) yield d;
    }
  }
}

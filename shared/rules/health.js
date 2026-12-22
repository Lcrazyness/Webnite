// Health, plus a second layer (armor plates in duels, shield in battle royale) that takes damage first.
import config from '../../config/combat.json' with { type: 'json' };
import { clamp } from '../sim/math.js';

export class Health {
  /** @param {{armorMost?: number, armorStart?: number}} rules */
  constructor({ armorMost = config.plates * config.plateHealth, armorStart = armorMost } = {}) {
    Object.assign(this, { most: config.health, armorMost, armorStart });
    this.reset();
  }

  reset() { this.now = this.most; this.armor = this.armorStart; }

  get alive() { return this.now > 0; }
  /** Everything left, as a share of the most possible. */
  get share() { return (this.now + this.armor) / (this.most + this.armorMost); }

  /**
   * Take damage. Armor goes first unless `pierce` is set, as for falls, drowning and the storm.
   * @returns {{taken: number, broke: boolean}} what was really lost, and whether the last armor went
   */
  hurt(amount, pierce = false) {
    if (!this.alive || amount <= 0) return { taken: 0, broke: false };
    const armor = pierce ? 0 : Math.min(this.armor, amount), flesh = Math.min(this.now, amount - armor);
    const broke = armor > 0 && armor === this.armor;
    this.armor -= armor;
    this.now -= flesh;
    if (this.now < 1e-6) this.now = 0;
    return { taken: armor + flesh, broke };
  }

  /** Can this heal do anything right now? */
  helps(heal) { return (!!heal.health && this.now < heal.healthTo) || (!!heal.shield && this.armor < heal.shieldTo); }

  heal(heal) {
    if (heal.health && this.now < heal.healthTo) this.now = clamp(this.now + heal.health, 0, heal.healthTo);
    if (heal.shield && this.armor < heal.shieldTo) this.armor = clamp(this.armor + heal.shield, 0, heal.shieldTo);
  }
}

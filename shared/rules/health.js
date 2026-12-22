// Health and armor plates.
import config from '../../config/combat.json' with { type: 'json' };

const FULL_ARMOR = config.plates * config.plateHealth;

export class Health {
  constructor() { this.reset(); }

  reset() { this.now = config.health; this.armor = FULL_ARMOR; }

  get alive() { return this.now > 0; }
  /** Everything left, as a share of a fresh start. */
  get share() { return (this.now + this.armor) / (config.health + FULL_ARMOR); }

  /**
   * Take damage. Armor goes first unless `pierce` is set, as for falls and drowning.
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
}

// A match between two sides, one against one or whole teams: countdown, rounds, score and stats. No rendering here.
import config from '../../config/combat.json' with { type: 'json' };
import { STEP } from '../sim/simulation.js';

const standard = config.duel;

export class Duel {
  /**
   * @param {import('../sim/simulation.js').Simulation} sim
   * @param {Array<import('./player.js').Player | import('./player.js').Player[]>} sides Your side first. A side is one player or a list.
   * @param {{spawns: Array<{position: number[], yaw: number}>, inside: (p: object) => boolean}} yard
   * @param {Partial<{roundsToWin: number, roundSeconds: number}>} rules What differs from a standard duel.
   */
  constructor(sim, sides, yard, rules = {}) {
    this.rules = { ...standard, ...rules };
    this.sides = sides.map((s) => (Array.isArray(s) ? s : [s]));
    const players = this.sides.flat();
    this.sides.forEach((side, i) => { for (const p of side) p.team = i; }); // Shots never hurt your own side.
    this.sim = sim;
    this.players = players;
    this.yard = yard;
    this.score = [0, 0];
    this.stats = players.map(() => ({ damage: 0, shots: 0, hits: 0, heads: 0, elims: 0 }));
    this.round = 0;
    this.seconds = 0;
    this.outside = players.map(() => 0);
    const fell = sim.events.on('playerFell', ({ player, from }) => { const i = players.indexOf(from); if (i >= 0 && player !== from && players.includes(player)) this.stats[i].elims++; });
    const hurt = sim.events.on('playerHurt', ({ player, from, taken }) => {
      const i = players.indexOf(from);
      if (i >= 0 && player !== from) this.stats[i].damage += taken;
    });
    this.stop = () => { fell(); hurt(); };
    this.#nextRound();
  }

  #nextRound() {
    this.round++;
    /** @type {'ready'|'fight'|'after'|'over'} */
    this.phase = 'ready';
    this.clock = this.rules.countdownSeconds;
    this.outside.fill(0);
    // Sides swap each round, so neither end is an advantage.
    this.sides.forEach((side, i) => side.forEach((p, n) => {
      const end = (i + this.round - 1) % 2, { position, yaw } = this.yard.spot?.(end, n) ?? this.yard.spawns[end];
      p.refresh();
      p.teleport(position, yaw);
    }));
    this.sim.events.emit('roundReady', { round: this.round });
  }

  /** Nobody can move or shoot during the countdown. */
  get frozen() { return this.phase === 'ready'; }

  /** @param {number} winner 0, 1, or -1 for a draw */
  #endRound(winner, reason) {
    if (winner >= 0) this.score[winner]++;
    this.players.forEach((p, i) => { for (const k of ['shots', 'hits', 'heads']) this.stats[i][k] += p.weapon[k]; });
    this.phase = 'after';
    this.clock = this.rules.afterSeconds;
    this.sim.events.emit('roundOver', { winner, reason });
  }

  step() {
    if (this.phase === 'over') return;
    this.clock -= STEP;
    this.seconds += STEP;
    if (this.phase === 'ready') {
      if (this.clock <= 0) { this.phase = 'fight'; this.clock = this.rules.roundSeconds; this.sim.events.emit('roundStarted', {}); }
      return;
    }
    if (this.phase === 'after') {
      if (this.clock > 0) return;
      if (Math.max(...this.score) >= this.rules.roundsToWin) {
        this.phase = 'over';
        this.stop();
        this.sim.events.emit('duelOver', { winner: this.score[0] > this.score[1] ? 0 : 1 });
      } else this.#nextRound();
      return;
    }
    this.players.forEach((p, i) => {
      this.outside[i] = this.yard.inside(p.position) ? 0 : this.outside[i] + STEP;
      if (this.outside[i] > this.rules.outsideSeconds) p.hurt(1e4, { pierce: true });
    });
    const [a, b] = this.sides.map((side) => side.some((p) => p.alive));
    if (!a || !b) this.#endRound(a ? 0 : b ? 1 : -1, 'down');
    else if (this.clock <= 0) {
      // Whoever has more health left, counted over the whole side.
      const [mine, theirs] = this.sides.map((side) => side.reduce((n, p) => n + (p.alive ? p.health.share : 0), 0) / side.length), d = mine - theirs;
      this.#endRound(Math.abs(d) < 0.01 ? -1 : d > 0 ? 0 : 1, 'time');
    }
  }

  cancel() { this.phase = 'over'; this.stop(); }
}

// Your level and rank, and how good the bots should be because of them.
import config from '../../config/progress.json' with { type: 'json' };
import { clamp } from '../sim/math.js';

const { level: levels, xp, ranks, rank, skill, tiers } = config;
const TOP = ranks.length * rank.size;

/** Experience needed to go from `level` to the next one. */
export const needed = (level) => levels.first + levels.more * (level - 1);

export const freshProgress = () => ({ level: 1, xp: 0, points: 0, wins: 0, losses: 0 });

/** Repair anything loaded from storage. */
export function cleanProgress(saved) {
  const out = freshProgress(), whole = (v, lo, hi, or) => (Number.isFinite(v) ? clamp(Math.floor(v), lo, hi) : or);
  if (!saved || typeof saved !== 'object') return out;
  out.level = whole(saved.level, 1, levels.most, 1);
  out.xp = whole(saved.xp, 0, needed(out.level) - 1, 0);
  out.points = whole(saved.points, 0, TOP, 0);
  out.wins = whole(saved.wins, 0, 1e9, 0);
  out.losses = whole(saved.losses, 0, 1e9, 0);
  return out;
}

export function rankOf(points) {
  const at = Math.min(Math.floor(points / rank.size), ranks.length - 1);
  return { name: ranks[at], index: at, within: points - at * rank.size, size: rank.size };
}

/** Bot skill from 0 to 1. Casual follows your level. Ranked follows your rank and is always a step harder. */
export function botSkill(progress, ranked) {
  const casual = skill.start + (skill.casualMost - skill.start) * (1 - Math.exp(-(progress.level - 1) / skill.levels));
  if (!ranked) return casual;
  return clamp(Math.max(casual + skill.rankedOverCasual, skill.rankedStart + ((1 - skill.rankedStart) * progress.points) / TOP), 0, 1);
}

export const tierOf = (s) => tiers.find((t) => s <= t.to)?.name ?? tiers.at(-1).name;

/** Add experience, going up as many levels as it is worth. */
export function addXp(progress, gain) {
  const next = { ...progress, xp: progress.xp + gain };
  while (next.level < levels.most && next.xp >= needed(next.level)) { next.xp -= needed(next.level); next.level++; }
  if (next.level >= levels.most) next.xp = Math.min(next.xp, needed(next.level) - 1);
  return next;
}

/** Move rank points, never below nothing or above the top. */
export const movePoints = (progress, change) => ({ ...progress, points: clamp(progress.points + change, 0, TOP) });

/**
 * Apply a finished duel. Leaving a ranked duel early counts as a loss.
 * @param {{won: boolean, ranked: boolean, damage: number, roundsWon: number, roundsLost: number}} result
 */
export function applyResult(progress, result) {
  let gain = (result.won ? xp.win : xp.loss) + Math.min(xp.mostDamage, result.damage * xp.perDamage);
  if (result.ranked) gain *= xp.rankedShare;
  gain = Math.round(gain);
  const next = addXp(progress, gain);
  if (result.won) next.wins++; else next.losses++;
  if (result.ranked) {
    const clean = result.won ? result.roundsLost === 0 : result.roundsWon === 0;
    const change = result.won ? rank.win + (clean ? rank.roundBonus : 0) : -(rank.loss + (clean ? rank.roundBonus : 0));
    next.points = clamp(next.points + change, 0, TOP);
  }
  return { progress: next, gained: gain, levels: next.level - progress.level, points: next.points - progress.points };
}

/** A custom duel pays for damage only: you choose who you meet, so winning proves nothing and rank stays put. */
export function applyCustom(progress, { damage }) {
  const gained = Math.round(Math.min(xp.mostDamage, damage * xp.perDamage)), next = addXp(progress, gained);
  return { progress: next, gained, levels: next.level - progress.level, points: 0 };
}

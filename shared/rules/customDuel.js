// The teams of a custom duel: who is on each side, how good they are and what they carry. Pure rules; the page keeps it in the settings.
import guns from '../../config/weapons.json' with { type: 'json' };
import people from '../../config/bots.json' with { type: 'json' };
import { clamp } from '../sim/math.js';

/** Bots on one side. The yard has a starting spot for this many. */
export const MOST = 24;
export const WHO = ['any', ...Object.keys(people.people)];
export const SKILLS = { level: ['Like my level', null], easy: ['Easy', 0.08], normal: ['Normal', 0.35], hard: ['Hard', 0.65], expert: ['Expert', 0.92] };
/** Every gun that shoots straight. The rocket needs an island to blow up. */
export const GUNS = Object.keys(guns.types).filter((t) => !guns.types[t].projectile);
export const ROUNDS = [1, 2, 3, 5, 10], SECONDS = [45, 90, 150, 240];
export const gunName = (type) => guns.types[type].name;
/** A gun as an item, in its best everyday rarity. */
export function gunItem(type) { const r = guns.types[type].rarities, spec = { ...guns.base, ...guns.types[type] }; return { kind: 'gun', type, rarity: r.length ? r[Math.floor((r.length - 1) / 2)] : 1, ammo: spec.magazine }; }

export const newBot = () => ({ who: 'any', skill: 'level', gun: 'rivet' });
export const freshDuel = () => ({ mates: [newBot()], foes: [newBot(), newBot()], gun: 'rivet', rounds: 2, seconds: 90 });

/** Repair anything loaded from storage. There is always someone to fight. */
export function cleanDuel(saved) {
  const out = freshDuel(), pick = (v, from, or) => (from.includes(v) ? v : or);
  if (!saved || typeof saved !== 'object') return out;
  const team = (list, or) => (Array.isArray(list) ? list.slice(0, MOST).map((b) => ({ who: pick(b?.who, WHO, 'any'), skill: pick(b?.skill, Object.keys(SKILLS), 'level'), gun: pick(b?.gun, GUNS, 'rivet') })) : or);
  out.mates = team(saved.mates, out.mates).slice(0, MOST - 1); out.foes = team(saved.foes, out.foes);
  if (!out.foes.length) out.foes = [newBot()];
  out.gun = pick(saved.gun, GUNS, 'rivet'); out.rounds = pick(saved.rounds, ROUNDS, 2); out.seconds = pick(saved.seconds, SECONDS, 90);
  return out;
}

/** 0 to 1, or your own level's skill. */
export const skillOf = (bot, own) => clamp(SKILLS[bot.skill]?.[1] ?? own, 0, 1);
/** "3 v 5" */
export const sizeOf = (duel) => `${duel.mates.length + 1} v ${duel.foes.length}`;

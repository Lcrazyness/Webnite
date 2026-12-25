// What a party agreed for a duel: the weapon, the rounds, the bots and who is on which side. Pure rules.
import { PEOPLE } from '../../shared/ai/persona.js';
import { GUNS, ROUNDS, SKILLS } from '../../shared/rules/customDuel.js';

/** Players and bots together, on one side. */
export const SIDE = 4;
export const BOT_SKILLS = Object.fromEntries(Object.entries(SKILLS).filter(([id]) => id !== 'level').map(([id, [name]]) => [id, name]));
export const BOT_WHO = ['any', ...Object.keys(PEOPLE)];
/** What two teams that never met play. */
export const FOUND = { gun: 'rivet', rounds: 3, seconds: 90 };

export const freshPlan = () => ({ gun: 'rivet', rounds: 2, seconds: 90, sides: { 0: 0 }, bots: [], busy: false });
const bot = (b) => ({ who: BOT_WHO.includes(b?.who) ? b.who : 'any', skill: Object.hasOwn(BOT_SKILLS, b?.skill) ? b.skill : 'normal', side: b?.side === 0 ? 0 : 1 });
export const newBot = (side) => bot({ side });
export const crew = (plan, side) => Object.values(plan.sides).filter((s) => s === side).length + plan.bots.filter((b) => b.side === side).length;

export function cleanPlan(d) {
  const sides = {}, out = { gun: GUNS.includes(d?.gun) ? d.gun : 'rivet', rounds: ROUNDS.includes(d?.rounds) ? d.rounds : 2, seconds: 90, sides, bots: [], busy: !!d?.busy };
  for (let seat = 0; seat < SIDE; seat++) if (d?.sides?.[seat] === 0 || d?.sides?.[seat] === 1) sides[seat] = d.sides[seat];
  // Bots make room for people.
  for (const b of Array.isArray(d?.bots) ? d.bots.slice(0, SIDE * 2) : []) { const c = bot(b); if (crew(out, c.side) < SIDE) out.bots.push(c); }
  return out;
}

/** The side with fewer people, so two friends start against each other. */
export function seatIn(plan, seat) { const n = [0, 1].map((s) => Object.values(plan.sides).filter((x) => x === s).length); return cleanPlan({ ...plan, sides: { ...plan.sides, [seat]: n[0] <= n[1] ? 0 : 1 } }); }
export function seatOut(plan, seat) { const { [seat]: _, ...sides } = plan.sides; return cleanPlan({ ...plan, sides }); }

/** Everyone in a match, in an order all computers share. Bots have seat -1. */
export function rosterOf(plan, random = Math.random) {
  const all = Object.keys(PEOPLE);
  return [...Object.entries(plan.sides).map(([seat, side]) => ({ seat: +seat, side })), ...plan.bots.map((b) => ({ seat: -1, side: b.side, skill: b.skill, who: b.who === 'any' ? all[Math.floor(random() * all.length)] : b.who }))];
}

/** Check a roster from another computer. `far` turns its seats into ours when it belongs to the other room. */
export function cleanRoster(list, far = false) {
  if (!Array.isArray(list) || list.length < 2 || list.length > SIDE * 2) return null;
  const out = [];
  for (const r of list) {
    if (r?.side !== 0 && r?.side !== 1) return null;
    if (r.seat === -1) { const b = bot(r); if (b.who === 'any') return null; out.push({ seat: -1, ...b }); } else if (Number.isInteger(r.seat) && r.seat >= 0 && r.seat < 8 && !out.some((o) => o.seat === (far ? r.seat ^ 4 : r.seat))) out.push({ seat: far ? r.seat ^ 4 : r.seat, side: r.side }); else return null;
  }
  return out.some((r) => r.side === 0) && out.some((r) => r.side === 1) ? out : null;
}
/** "2 v 1" */
export const sizeOf = (plan) => `${crew(plan, 0)} v ${crew(plan, 1)}`;

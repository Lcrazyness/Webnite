// What a room agreed to play: a duel (the weapon, the rounds and the bots) or a battle royale (its mode), and who is on which
// side. Pure rules.
import royale from '../../config/royale.json' with { type: 'json' };
import { PEOPLE } from '../../shared/ai/persona.js';
import { GUNS, ROUNDS, SKILLS } from '../../shared/rules/customDuel.js';

/** Players and bots together, on one side. */
export const SIDE = 4;
export const BOT_SKILLS = Object.fromEntries(Object.entries(SKILLS).filter(([id]) => id !== 'level').map(([id, [name]]) => [id, name]));
export const BOT_WHO = ['any', ...Object.keys(PEOPLE)];
/** What two teams that never met play. */
export const FOUND = { gun: 'rivet', rounds: 3, seconds: 90 };

/** Battle royale with friends: each side is one squad, and bots fill it and the rest of the island. */
export const ISLAND_MODES = ['squads', 'trios', 'duos', 'solo'], ISLAND_SIZES = [100, 60, 30];
export const FOUND_ISLAND = { kind: 'royale', mode: 'squads', noBuild: false, players: 100, skill: 'normal' };
export const teamSize = (mode) => royale.modes[mode].team;

export const freshPlan = () => ({ ...FOUND_ISLAND, gun: 'rivet', rounds: 2, seconds: 90, sides: { 0: 0 }, bots: [], busy: false });
const bot = (b) => ({ who: BOT_WHO.includes(b?.who) ? b.who : 'any', skill: Object.hasOwn(BOT_SKILLS, b?.skill) ? b.skill : 'normal', side: b?.side === 0 ? 0 : 1 });
export const newBot = (side) => bot({ side });
export const crew = (plan, side) => Object.values(plan.sides).filter((s) => s === side).length + plan.bots.filter((b) => b.side === side).length;

export function cleanPlan(d) {
  const sides = {}, or = (v, from, other) => (from.includes(v) ? v : other), out = { kind: or(d?.kind, ['royale', 'duel'], 'duel'), mode: or(d?.mode, ISLAND_MODES, 'squads'), noBuild: !!d?.noBuild, players: or(d?.players, ISLAND_SIZES, 100), skill: Object.hasOwn(BOT_SKILLS, d?.skill) ? d.skill : 'normal', gun: GUNS.includes(d?.gun) ? d.gun : 'rivet', rounds: ROUNDS.includes(d?.rounds) ? d.rounds : 2, seconds: 90, sides, bots: [], busy: !!d?.busy };
  for (let seat = 0; seat < SIDE; seat++) if (d?.sides?.[seat] === 0 || d?.sides?.[seat] === 1) sides[seat] = d.sides[seat];
  // Bots make room for people.
  for (const b of Array.isArray(d?.bots) ? d.bots.slice(0, SIDE * 2) : []) { const c = bot(b); if (crew(out, c.side) < SIDE) out.bots.push(c); }
  return out;
}

/** In a duel the side with fewer people, so two friends start against each other. On the island the first squad with room. */
export function seatIn(plan, seat) { const n = [0, 1].map((s) => Object.values(plan.sides).filter((x) => x === s).length); return cleanPlan({ ...plan, sides: { ...plan.sides, [seat]: (plan.kind === 'royale' ? n[0] < teamSize(plan.mode) || plan.mode === 'solo' : n[0] <= n[1]) ? 0 : 1 } }); }
export function seatOut(plan, seat) { const { [seat]: _, ...sides } = plan.sides; return cleanPlan({ ...plan, sides }); }

/** People in one squad of the island. */
export const squadOf = (plan, side) => Object.entries(plan.sides).filter(([, s]) => s === side).map(([seat]) => +seat);
/** Why this island cannot start, or nothing. */
export const islandProblem = (plan) => { const most = teamSize(plan.mode); return most > 1 && [0, 1].some((s) => squadOf(plan, s).length > most) ? `${royale.modes[plan.mode].name} takes ${most} in each squad. Move someone, or choose a bigger mode` : ''; };
/** Which place on the island each person gets. Places decide teams, so everyone must agree on them. @returns {Map<number, number>} place to position in the roster */
export function placesOf(roster, mode) { const most = teamSize(mode), used = [0, 0]; return new Map(roster.map((r, i) => [most > 1 ? r.side * most + used[r.side]++ : i, i])); }
/** Check who plays on the island. `far` as below. */
export function cleanSquads(list, far, mode) {
  if (!Array.isArray(list) || !list.length || list.length > 8) return null;
  const out = [], most = teamSize(mode);
  for (const r of list) { const seat = far ? r?.seat ^ 4 : r?.seat; if (!Number.isInteger(r?.seat) || seat < 0 || seat > 7 || out.some((o) => o.seat === seat) || (r.side !== 0 && r.side !== 1)) return null; out.push({ seat, side: r.side }); }
  return most > 1 && [0, 1].some((s) => out.filter((r) => r.side === s).length > most) ? null : out;
}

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

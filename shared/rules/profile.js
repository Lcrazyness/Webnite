// Everything you keep between matches: level, Cogs, cosmetics, pass, quests and career. Pure rules, no storage and no page.
import catalog from '../../config/cosmetics.json' with { type: 'json' };
import quests from '../../config/quests.json' with { type: 'json' };
import { createRandom } from '../sim/random.js';
import { addXp, cleanProgress, freshProgress, movePoints } from './progress.js';

export const ITEMS = catalog.items, TYPES = catalog.types, PASS = catalog.pass, BUNDLES = catalog.bundles;
const byKey = new Map(ITEMS.map((i) => [i.id, i])), KEEP = 60, DAY = 864e5;
export const itemOf = (id) => byKey.get(id) ?? null;
export const ofType = (type) => ITEMS.filter((i) => i.type === type);
const starters = ITEMS.filter((i) => i.from === 'start');
const firstEquipped = () => ({ ...Object.fromEntries(Object.keys(TYPES).map((t) => [t, starters.find((i) => i.type === t)?.id ?? null])), emote: null, emotes: ['wave', null, null, null, null, null] });

export const freshProfile = () => ({
  version: 1, name: 'Salvager', progress: freshProgress(), cogs: catalog.currency.start, owned: starters.map((i) => i.id), fresh: [], favorites: [], equipped: firstEquipped(), presets: [null, null, null],
  pass: { paid: false, xp: 0, claimed: [] }, quests: { day: 0, week: 0, now: {}, claimed: [] },
  stats: {}, history: [],
});

const whole = (v, or, hi = 1e9) => (Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), hi) : or);

/** Repair anything loaded from storage; unknown items are dropped. */
export function cleanProfile(saved) {
  const out = freshProfile();
  if (!saved || typeof saved !== 'object') return out;
  const known = (list) => (Array.isArray(list) ? [...new Set(list.filter((id) => byKey.has(id)))] : []);
  out.name = typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim().slice(0, 16) : out.name;
  out.progress = cleanProgress(saved.progress);
  if (saved.progress?.unfinished) out.progress.unfinished = true;
  out.cogs = whole(saved.cogs, out.cogs);
  out.owned = [...new Set([...out.owned, ...known(saved.owned)])];
  out.favorites = known(saved.favorites); out.fresh = known(saved.fresh);
  const wear = (e) => { const w = firstEquipped(); for (const t of Object.keys(TYPES)) if (t !== 'emote' && (out.owned.includes(e?.[t]) && itemOf(e[t]).type === t)) w[t] = e[t]; if (Array.isArray(e?.emotes)) w.emotes = w.emotes.map((_, i) => (out.owned.includes(e.emotes[i]) && itemOf(e.emotes[i]).type === 'emote' ? e.emotes[i] : null)); if (e?.back === null) w.back = null; return w; };
  out.equipped = wear(saved.equipped);
  if (Array.isArray(saved.presets)) out.presets = [0, 1, 2].map((i) => (saved.presets[i] ? wear(saved.presets[i]) : null));
  out.pass = { paid: !!saved.pass?.paid, xp: whole(saved.pass?.xp, 0), claimed: (Array.isArray(saved.pass?.claimed) ? saved.pass.claimed : []).filter((k) => /^(free|paid)\d+$/.test(k)) };
  const q = saved.quests ?? {};
  out.quests = { day: whole(q.day, 0), week: whole(q.week, 0), now: Object.fromEntries(Object.entries(q.now ?? {}).filter(([, v]) => Number.isFinite(v))), claimed: Array.isArray(q.claimed) ? q.claimed.filter((x) => typeof x === 'string') : [] };
  for (const [k, v] of Object.entries(saved.stats ?? {})) if (Number.isFinite(v)) out.stats[k] = v;
  out.history = Array.isArray(saved.history) ? saved.history.filter((h) => h && typeof h === 'object').slice(0, KEEP) : [];
  return out;
}

const give = (p, id) => (p.owned.includes(id) ? p : { ...p, owned: [...p.owned, id], fresh: [...p.fresh, id] });

/* ---- Item shop. Test currency only; nothing here touches real money. ---- */

/** Today's stock, the same for everyone on the same day. */
export function shopFor(now) {
  const day = Math.floor(now / DAY), random = createRandom(day * 7919 + 13), special = BUNDLES.find((b) => b.always), stock = ITEMS.filter((i) => i.from === 'shop' && !special.items.includes(i.id)), shuffled = stock.map((i) => [random(), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const featured = shuffled.filter((i) => i.type === 'outfit').slice(0, catalog.shop.featured), daily = shuffled.filter((i) => !featured.includes(i) && i.type !== 'outfit').slice(0, catalog.shop.daily);
  const turns = BUNDLES.filter((b) => !b.always);
  return { featured, daily, special, bundle: turns[day % turns.length], endsAt: (day + 1) * DAY };
}

/** What a bundle costs you now; things you own already come off the price. */
export function bundlePrice(profile, bundle) {
  const full = bundle.items.reduce((n, id) => n + itemOf(id).price, 0), left = bundle.items.filter((id) => !profile.owned.includes(id)).reduce((n, id) => n + itemOf(id).price, 0);
  return Math.ceil((bundle.price * left) / full / 10) * 10;
}

/** @returns {{profile: object, ok: boolean, why?: string}} */
export function buy(profile, id) {
  const bundle = BUNDLES.find((b) => b.id === id), item = itemOf(id);
  if (!bundle && item?.from !== 'shop') return { profile, ok: false, why: 'This is not for sale' };
  const ids = bundle ? bundle.items : [id], price = bundle ? bundlePrice(profile, bundle) : item.price;
  if (ids.every((i) => profile.owned.includes(i))) return { profile, ok: false, why: 'You already own this' };
  if (profile.cogs < price) return { profile, ok: false, why: `You need ${price - profile.cogs} more ${catalog.currency.name}` };
  return { profile: ids.reduce(give, { ...profile, cogs: profile.cogs - price }), ok: true };
}

/* ---- Locker ---- */

export function equip(profile, id, slot = 0) {
  const item = itemOf(id);
  if (!item || !profile.owned.includes(id)) return profile;
  const equipped = { ...profile.equipped, emotes: [...profile.equipped.emotes] };
  if (item.type === 'emote') equipped.emotes[slot] = id; else equipped[item.type] = id;
  return { ...profile, equipped, fresh: profile.fresh.filter((f) => f !== id) };
}
export const unequip = (profile, type) => (type === 'back' ? { ...profile, equipped: { ...profile.equipped, back: null } } : profile);
export const favorite = (profile, id) => ({ ...profile, favorites: profile.favorites.includes(id) ? profile.favorites.filter((f) => f !== id) : [...profile.favorites, id] });
export function shuffle(profile, random) {
  const any = (type) => { const own = ofType(type).filter((i) => profile.owned.includes(i.id)); return own[Math.floor(random() * own.length)]?.id ?? null; };
  return { ...profile, equipped: { ...profile.equipped, ...Object.fromEntries(['outfit', 'back', 'pick', 'glider', 'contrail', 'wrap'].map((t) => [t, any(t)])) } };
}
export const savePreset = (profile, i) => ({ ...profile, presets: profile.presets.map((p, n) => (n === i ? structuredClone(profile.equipped) : p)) });
export const loadPreset = (profile, i) => (profile.presets[i] ? { ...profile, equipped: structuredClone(profile.presets[i]) } : profile);

/** What the drawing code needs for a set of equipped items. */
export function kitOf(equipped) {
  const get = (t) => itemOf(equipped[t]);
  return { who: get('outfit').who, style: get('outfit').style ?? null, back: get('back')?.shape ?? null, pick: get('pick')?.shape ?? 'salvage', glider: get('glider')?.shape ?? 'tarp', wrap: get('wrap')?.color ?? null, trail: get('contrail')?.colors ?? ['#FFFFFF'] };
}

/* ---- Battle pass ---- */

export const tierOfPass = (profile) => Math.min(PASS.tiers.length, Math.floor(profile.pass.xp / PASS.tierXp));
export function canClaim(profile, tier, track) {
  return !!PASS.tiers[tier - 1]?.[track] && tierOfPass(profile) >= tier && (track === 'free' || profile.pass.paid) && !profile.pass.claimed.includes(track + tier);
}
export function claimTier(profile, tier, track) {
  if (!canClaim(profile, tier, track)) return profile;
  const reward = PASS.tiers[tier - 1][track], next = { ...profile, pass: { ...profile.pass, claimed: [...profile.pass.claimed, track + tier] } };
  return reward.item ? give(next, reward.item) : { ...next, cogs: next.cogs + reward.cogs };
}
export function buyPass(profile) {
  if (profile.pass.paid) return { profile, ok: false, why: 'You already have the pass' };
  if (profile.cogs < PASS.price) return { profile, ok: false, why: `You need ${PASS.price - profile.cogs} more ${catalog.currency.name}` };
  return { profile: { ...profile, cogs: profile.cogs - PASS.price, pass: { ...profile.pass, paid: true } }, ok: true };
}

/* ---- Quests ---- */

const dayOf = (now) => Math.floor(now / DAY), weekOf = (now) => Math.floor((dayOf(now) + 3) / 7);
function choose({ pool, count }, seed) { const random = createRandom(seed); return pool.map((q) => [random(), q]).sort((a, b) => a[0] - b[0]).slice(0, count).map(([, q]) => q); }

/** Start new daily and weekly quests when their time comes. */
export function refreshQuests(profile, now) {
  const day = dayOf(now), week = weekOf(now), q = profile.quests;
  if (q.day === day && q.week === week) return profile;
  const keep = (id) => (id.startsWith('d-') ? q.day === day : q.week === week);
  return { ...profile, quests: { day, week, now: Object.fromEntries(Object.entries(q.now).filter(([id]) => keep(id))), claimed: q.claimed.filter(keep) } };
}
export function questsFor(profile, now) {
  const list = (kind, seed) => choose(quests[kind], seed).map((q) => ({ ...q, kind, xp: quests[kind].xp, cogs: quests[kind].cogs, have: Math.min(q.goal, Math.floor(profile.quests.now[q.id] ?? 0)), claimed: profile.quests.claimed.includes(q.id) }));
  return { daily: list('daily', dayOf(now) * 31 + 5), weekly: list('weekly', weekOf(now) * 17 + 3) };
}
export function claimQuest(profile, id, now) {
  const { daily, weekly } = questsFor(profile, now), q = [...daily, ...weekly].find((x) => x.id === id);
  if (!q || q.claimed || q.have < q.goal) return profile;
  return earn({ ...profile, cogs: profile.cogs + q.cogs, quests: { ...profile.quests, claimed: [...profile.quests.claimed, id] } }, q.xp);
}

/** Experience for the level and the pass together, and whatever the new level unlocks. */
export function earn(profile, xp) {
  const progress = addXp(profile.progress, xp), up = progress.level - profile.progress.level;
  let next = { ...profile, progress, cogs: profile.cogs + up * quests.match.cogs.perLevel, pass: { ...profile.pass, xp: profile.pass.xp + xp } };
  for (const i of ITEMS) if (i.from === 'level' && progress.level >= i.level) next = give(next, i.id);
  return next;
}

const bonus = (list, place) => list.find(([to]) => place <= to)?.[1] ?? 0;

/**
 * A battle royale match is over.
 * @param {{mode: string, place: number, teams: number, seconds: number, elims: number, damage: number, heads: number, opened: number, mats: number, built: number, healed: number, places: number, revives: number, shots: number, hits: number, at: number}} r
 */
export function finishMatch(profile, r) {
  const { xp, cogs } = quests.match, won = r.place === 1, minutes = r.seconds / 60;
  const gained = Math.round(xp.play + xp.perMinute * minutes + xp.perElim * r.elims + bonus(xp.top, r.place)), coins = cogs.play + cogs.perElim * r.elims + bonus(cogs.top, r.place);
  let next = refreshQuests(profile, r.at);
  const counts = { ...r, minutes, matches: 1, wins: won ? 1 : 0, top10: r.place <= 10 ? 1 : 0, top25: r.place <= 25 ? 1 : 0 }, active = questsFor(next, r.at), now = { ...next.quests.now };
  for (const q of [...active.daily, ...active.weekly]) now[q.id] = Math.min(q.goal, (now[q.id] ?? 0) + (counts[q.count] ?? 0));
  const stats = { ...next.stats };
  for (const k of ['matches', 'wins', 'top10', 'top25', 'elims', 'damage', 'heads', 'opened', 'mats', 'built', 'healed', 'revives', 'shots', 'hits', 'minutes']) stats[k] = Math.round(((stats[k] ?? 0) + (counts[k] ?? 0)) * 10) / 10;
  // The same counts again for this mode alone, so the career page can show modes apart.
  tallyMode(stats, r.mode, counts);
  stats.bestElims = Math.max(stats.bestElims ?? 0, r.elims); stats.bestPlace = Math.min(stats.bestPlace ?? 999, r.place);
  stats[`${r.mode}Matches`] = (stats[`${r.mode}Matches`] ?? 0) + 1; if (won) stats[`${r.mode}Wins`] = (stats[`${r.mode}Wins`] ?? 0) + 1;
  next = { ...next, stats, quests: { ...next.quests, now }, history: [{ at: r.at, mode: r.mode, ranked: !!r.ranked, teams: r.teams, heads: r.heads, noBuild: !!r.noBuild, place: r.place, elims: r.elims, damage: Math.round(r.damage), seconds: Math.round(r.seconds), opened: r.opened, mats: r.mats, built: r.built, healed: r.healed, places: r.places, revives: r.revives, shots: r.shots ?? 0, hits: r.hits ?? 0, xp: gained }, ...next.history].slice(0, KEEP) };
  const level = next.progress.level;
  next = earn({ ...next, cogs: next.cogs + coins }, gained);
  const points = r.ranked ? bonus(quests.match.ranked.top, r.place) + Math.min(quests.match.ranked.mostElims, r.elims * quests.match.ranked.perElim) : 0;
  if (r.ranked) next = { ...next, progress: movePoints(next.progress, points) };
  if (won) for (const i of ITEMS) if (i.from === 'win') next = give(next, i.id);
  return { profile: next, xp: gained, cogs: coins + (next.progress.level - level) * cogs.perLevel, levels: next.progress.level - level, points: next.progress.points - profile.progress.points, unlocked: next.owned.filter((id) => !profile.owned.includes(id)) };
}

const PER_MODE = ['elims', 'damage', 'heads', 'top10', 'opened', 'mats', 'built', 'healed', 'revives', 'minutes', 'matches', 'wins', 'shots', 'hits', 'rounds'];
/** Add one match to the counts of one mode: stats['solo.heads'] and so on. */
function tallyMode(stats, mode, counts) {
  for (const k of PER_MODE) if (counts[k]) stats[`${mode}.${k}`] = Math.round(((stats[`${mode}.${k}`] ?? 0) + counts[k]) * 10) / 10;
  stats[`${mode}.best`] = Math.max(stats[`${mode}.best`] ?? 0, counts.elims ?? 0);
}

/**
 * A duel is over: keep it in the career. Level and rank are handled by applyResult.
 * @param {{mode: 'casual' | 'rankedDuel' | 'custom' | 'online', won: boolean, score: number[], sides: number[], elims: number, damage: number, heads: number, shots: number, hits: number, seconds: number, xp: number, at: number}} r
 */
export function finishDuel(profile, r) {
  const stats = { ...profile.stats };
  tallyMode(stats, r.mode, { ...r, matches: 1, wins: r.won ? 1 : 0, minutes: r.seconds / 60, rounds: r.score[0] });
  const { at, mode, won, score, sides, elims, heads, xp } = r;
  return { ...profile, stats, history: [{ at, mode, won, score, sides, elims, heads, damage: Math.round(r.damage), seconds: Math.round(r.seconds), xp }, ...profile.history].slice(0, KEEP) };
}

/** What the career page shows: every mode together, one group, or one mode. Matches from before modes were counted apart only have totals. */
export function careerOf(profile, modes) {
  const { stats: s } = profile, out = Object.fromEntries(PER_MODE.map((k) => [k, modes.reduce((n, m) => n + (s[`${m}.${k}`] ?? 0), 0)]));
  out.best = Math.max(0, ...modes.map((m) => s[`${m}.best`] ?? 0));
  for (const m of modes) { out.matches += Math.max(0, (s[`${m}Matches`] ?? 0) - (s[`${m}.matches`] ?? 0)); out.wins += Math.max(0, (s[`${m}Wins`] ?? 0) - (s[`${m}.wins`] ?? 0)); }
  return out;
}

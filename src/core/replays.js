// Compact, local match recordings. Nothing here is sent to a server or another player.
export const REPLAY_KEY = 'webnite.replays';
export const MAX_REPLAYS = 6, MAX_SNAPSHOTS = 600, MAX_EVENTS = 180;
const q = (value, scale = 10) => Math.round((Number.isFinite(value) ? value : 0) * scale);
const target = (storage) => storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const packedPlayer = (p) => Array.isArray(p) && p.length >= 8 && p.slice(0, 8).every(finite);
const objectiveState = (value) => value == null || value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.players) && value.players.every((p) => p && typeof p === 'object' && !Array.isArray(p));
const snapshot = (frame) => frame && finite(frame.t) && Array.isArray(frame.p) && frame.p.every(packedPlayer) && Array.isArray(frame.s) && frame.s.length === 7 && frame.s.every(finite) && objectiveState(frame.o);
const event = (value) => Array.isArray(value) && value.length >= 2 && finite(value[0]) && typeof value[1] === 'string';
const framesOf = (replay) => {
  const frames = replay?.snapshots;
  return Array.isArray(frames) && frames.every(snapshot) && frames.every((frame, i) => !i || frame.t >= frames[i - 1].t) ? frames : [];
};

/** Keep a save only when all of the data needed by the player has the expected shape. */
function cleanReplay(replay) {
  const basic = replay && typeof replay === 'object' && typeof replay.id === 'string' && Array.isArray(replay.players) && replay.players.every((p) => p && typeof p === 'object' && !Array.isArray(p)) && Array.isArray(replay.snapshots);
  if (!basic || !objectiveState(replay.objective) || replay.snapshots.length > 0 && !framesOf(replay).length) return null;
  const events = replay.events == null ? [] : replay.events;
  if (!Array.isArray(events) || !events.every(event)) return null;
  return { ...replay, events };
}

/** Read only recordings that can actually be played; a damaged save never blocks the lobby. */
export function readReplays(storage) {
  const box = target(storage);
  if (!box) return [];
  try {
    const value = JSON.parse(box.getItem(REPLAY_KEY) ?? '[]');
    return (Array.isArray(value) ? value : []).map(cleanReplay).filter(Boolean).slice(0, MAX_REPLAYS);
  } catch { return []; }
}

/**
 * Save the newest recording first. If the browser refuses the write, evict the oldest
 * recordings one at a time. The current recording is never silently discarded.
 */
export function saveReplay(replay, storage) {
  const box = target(storage);
  if (!box) return { ok: false, replays: [] };
  const clean = cleanReplay(replay);
  if (!clean) return { ok: false, replays: readReplays(box) };
  const list = [clean, ...readReplays(box).filter((r) => r.id !== clean.id)].slice(0, MAX_REPLAYS);
  while (list.length) {
    try { box.setItem(REPLAY_KEY, JSON.stringify(list)); return { ok: true, replays: list }; }
    catch { list.pop(); }
  }
  return { ok: false, replays: readReplays(box) };
}

export function deleteReplay(id, storage) {
  const box = target(storage), list = readReplays(box).filter((r) => r.id !== id);
  try { box?.setItem(REPLAY_KEY, JSON.stringify(list)); } catch { /* The old copy remains; the next save can evict it. */ }
  return list;
}

/** A recording owns plain data only: no player, physics, or Three.js objects are stored. */
export class ReplayRecorder {
  constructor({ match, player, mode, online = false, now = Date.now() }) {
    this.match = match; this.player = player; this.mode = mode; this.online = online;
    this.id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`; this.at = now;
    this.players = match.players.map((p) => ({ id: p.id, name: p.name, team: p.team, me: p === player }));
    this.snapshots = []; this.events = []; this.off = []; this.last = -Infinity; this.result = null;
    this.objective = match.objective ? {
      ...match.objective.snapshot(),
      points: (match.objective.viewMarkers?.() ?? []).map((point, i) => ({ x: point.x, y: point.y, z: point.z, r: point.r ?? 0, color: point.color ?? '#51B7FF', kind: point.kind ?? 'objective', id: point.id ?? i })),
    } : null;
  }

  start() {
    for (const name of ['eliminated', 'chestOpened', 'built', 'thingBroke', 'vehicleBroke', 'stormMoving', 'matchOver', 'playerRevived', 'relaunched', 'supplyLanded', 'playerHurt', 'beaconCaptured', 'rallyCheckpoint', 'rallyFinished', 'respawned']) {
      this.off.push(this.match.events.on(name, (event) => this.#event(name, event)));
    }
    this.capture(true);
    return this;
  }

  #index(player) { return player ? this.match.players.indexOf(player) : -1; }
  #event(name, event) {
    if (this.events.length >= MAX_EVENTS) return;
    const at = q(this.match.time), index = (p) => this.#index(p), add = (...data) => this.events.push([at, ...data]);
    if (name === 'eliminated') add('out', index(event.player), index(event.by), String(event.how ?? 'fell'), q(event.distance ?? 0), event.head ? 1 : 0, event.objective ? 1 : 0, q(event.respawnAt ?? 0));
    else if (name === 'chestOpened') add('chest', index(event.player));
    else if (name === 'built') add('build', index(event.player));
    else if (name === 'thingBroke') add('break', event.thing?.index ?? -1);
    else if (name === 'vehicleBroke') add('vehicleBreak', event.vehicle?.index ?? -1);
    else if (name === 'stormMoving') add('storm', event.phase ?? 0);
    else if (name === 'matchOver') add('over', String(event.reason ?? ''));
    else if (name === 'beaconCaptured') add('beacon', index(event.player), event.beacon?.id ?? -1);
    else if (name === 'rallyCheckpoint') add('checkpoint', index(event.player), event.checkpoint ?? 0, event.lap ?? 0);
    else if (name === 'rallyFinished') add('finish', index(event.player), q(event.player?.objective?.finishTime ?? 0));
    else if (name === 'respawned') add('respawn', index(event.player));
    else if (name === 'playerRevived' || name === 'relaunched') add('revive', index(event.player));
    else if (name === 'supplyLanded') add('supply', String(event.crate?.id ?? ''));
    else if (name === 'playerHurt' && (event.player === this.player || event.from === this.player)) add('hurt', index(event.player), index(event.from), q(event.taken ?? 0), event.head ? 1 : 0);
  }

  /** One second is enough for a map replay; the focus and nearby players keep each frame small. */
  capture(force = false) {
    const match = this.match;
    if (!force && match.time - this.last < 1) return;
    this.last = match.time;
    const focus = this.player.position;
    const seen = match.players.filter((p) => p === this.player || p.team === this.player.team || Math.hypot(p.position.x - focus.x, p.position.z - focus.z) < 220);
    const pack = seen.map((p) => {
      const flags = (p.out ? 1 : 0) | (p.knocked ? 2 : 0) | (p.aboard ? 4 : 0) | (p.vehicle ? 8 : 0) | (['dive', 'glide', 'swim'].includes(p.state) ? 16 : 0);
      return [this.#index(p), q(p.position.x), q(p.position.y), q(p.position.z), q(p.yaw, 100), flags, q(p.health?.now ?? 0), q(p.health?.armor ?? 0)];
    });
    const storm = match.storm, next = storm.next ?? storm;
    const frame = { t: q(match.time), p: pack, s: [q(storm.x, 1), q(storm.z, 1), q(storm.radius, 1), q(next.x, 1), q(next.z, 1), q(next.radius, 1), storm.phase ?? 0] };
    if (match.objective) frame.o = match.objective.snapshot();
    this.snapshots.push(frame);
    // Keep the whole match when possible, but thin old frames instead of growing storage without bound.
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      const last = this.snapshots.at(-1), stride = Math.ceil(this.snapshots.length / MAX_SNAPSHOTS);
      const kept = this.snapshots.filter((frame, i) => i % stride === 0);
      if (kept.at(-1) !== last) kept.push(last);
      this.snapshots = kept.length > MAX_SNAPSHOTS ? [...kept.slice(0, MAX_SNAPSHOTS - 1), last] : kept;
    }
  }

  finish(result) {
    this.result = { ...result };
    this.capture(true); this.dispose();
    return saveReplay(this.toJSON());
  }

  dispose() { for (const off of this.off.splice(0)) off(); }
  toJSON() {
    return { version: 1, id: this.id, at: this.at, mode: this.mode, seed: this.match.seed, online: this.online, players: this.players, snapshots: this.snapshots, events: this.events, result: this.result, ...(this.objective ? { objective: this.objective } : {}) };
  }
}

/** Decode and interpolate a frame for the replay canvas. Values are plain numbers, ready to draw. */
export function sampleReplay(replay, time) {
  const frames = framesOf(replay);
  if (!frames.length) return null;
  const seconds = finite(time) ? Math.max(0, time) : 0, at = seconds * 10;
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (frames[mid].t <= at) lo = mid; else hi = mid - 1; }
  const a = frames[lo], b = frames[Math.min(lo + 1, frames.length - 1)], k = b === a || b.t === a.t ? 0 : Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t)));
  const ids = new Set([...a.p.map((p) => p[0]), ...b.p.map((p) => p[0])]), players = [];
  for (const id of ids) {
    const x = a.p.find((p) => p[0] === id), y = b.p.find((p) => p[0] === id), at = x ?? y, other = y ?? x;
    const mix = (n, scale = 10) => ((at[n] ?? 0) + ((other[n] ?? at[n]) - (at[n] ?? 0)) * k) / scale;
    players.push({ index: id, x: mix(1), y: mix(2), z: mix(3), yaw: mix(4, 100), flags: (x ?? y)[5], health: mix(6), shield: mix(7) });
  }
  const s = a.s.map((v, i) => i === 6 ? v : v + ((b.s[i] ?? v) - v) * k);
  const sampled = (k < 0.5 ? a.o : b.o) ?? a.o ?? b.o ?? replay.objective ?? null;
  const objective = sampled ? { ...sampled, points: replay.objective?.points ?? sampled.points ?? [] } : null;
  return { t: seconds, players, storm: { x: s[0], z: s[1], radius: s[2], next: { x: s[3], z: s[4], radius: s[5] }, phase: s[6] }, objective };
}

export function replayDuration(replay) { const frames = framesOf(replay); return Math.max(0, (frames.at(-1)?.t ?? 0) / 10); }

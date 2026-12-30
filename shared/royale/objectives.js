// Small, host-authoritative rule sets for the alternate island modes.
// Everything stored here is plain data so the online host can send it to guests.
import guns from '../../config/weapons.json' with { type: 'json' };
import { clamp } from '../sim/math.js';

export const GUN_SEQUENCE = ['pistol', 'smg', 'ar', 'pump', 'sniper'];
const BEACON_PLACES = ['track', 'depot', 'arena'];
const RALLY_PLACES = ['clockwork', 'docks', 'pines', 'depot', 'glass', 'row'];
const COLORS = ['#FFE14D', '#51B7FF', '#7CFF9B', '#FF8A65', '#D877E8', '#F5CF2E'];
const integer = (value, fallback = 0) => Number.isFinite(value) ? Math.trunc(value) : fallback;
const number = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const indexOf = (match, player) => match.players.indexOf(player);

function pointAt(match, id, fallback = 0) {
  const place = match.island.places.find((p) => p.id === id) ?? match.island.places[fallback % match.island.places.length];
  const at = match.nav.nearest(place.x, place.z, 70) ?? place;
  return { x: at.x, z: at.z, y: match.nav.height(at.x, at.z) };
}

function validPoint(value) {
  return value && ['x', 'y', 'z'].every((k) => Number.isFinite(value[k]) && Math.abs(value[k]) < 5000);
}

class Objective {
  constructor(match) {
    this.match = match;
    this.type = match.mode.objective;
    this.elapsed = 0;
  }
  get duration() { return number(this.match.mode.duration, 180); }
  get timeLeft() { return Math.max(0, this.duration - this.elapsed); }
  touch() { this.match.events.emit('objectiveChanged', { objective: this }); }
  playerState(player) { return { ...player.objective }; }
  applyPlayer(player, state) {
    if (!state || typeof state !== 'object') return;
    for (const key of ['stage', 'score', 'captures', 'next', 'lap', 'completed', 'finishTime', 'respawnAt', 'vehicleIndex']) {
      if (Number.isFinite(state[key])) player.objective[key] = state[key];
    }
    if (typeof state.finished === 'boolean') player.objective.finished = state.finished;
  }
  snapshot() {
    return {
      type: this.type,
      elapsed: this.elapsed,
      players: this.match.players.map((p) => this.playerState(p)),
      respawns: this.match.respawns.map((r) => ({ player: indexOf(this.match, r.player), at: r.at, spot: r.spot, yaw: r.yaw })),
      ...this.extraSnapshot(),
    };
  }
  apply(state) {
    if (!state || state.type !== this.type || !Number.isFinite(state.elapsed)) return;
    this.elapsed = clamp(state.elapsed, 0, this.duration + 1);
    if (Array.isArray(state.players)) this.match.players.forEach((p, i) => {
      const saved = state.players[i]; this.applyPlayer(p, saved, i);
      if (saved && Number.isFinite(saved.elims) && p.score) p.score.elims = Math.max(0, integer(saved.elims));
    });
    if (Array.isArray(state.respawns)) {
      this.match.respawns = state.respawns.filter((r) => Number.isInteger(r?.player) && this.match.players[r.player] && Number.isFinite(r.at) && validPoint(r.spot)).map((r) => ({
        player: this.match.players[r.player], at: r.at, spot: { x: r.spot.x, y: r.spot.y, z: r.spot.z }, yaw: number(r.yaw),
      }));
    }
    this.applyExtra(state);
  }
  extraSnapshot() { return {}; }
  applyExtra() {}
  step() {}
  eliminated() {}
  plan() { return null; }
  vehicleGoal() { return null; }
  spawnFor() { return null; }
  markers() { return []; }
  viewMarkers() { return []; }
  status() { return ''; }
  ranked() {
    return [...this.match.players].sort((a, b) => integer(b.objective?.score) - integer(a.objective?.score) || integer(b.score?.elims) - integer(a.score?.elims) || indexOf(this.match, a) - indexOf(this.match, b));
  }
}

class GunGame extends Objective {
  constructor(match) {
    super(match);
    this.sequence = Array.isArray(match.mode.weapons) && match.mode.weapons.length ? match.mode.weapons.filter((type) => guns.types[type]) : GUN_SEQUENCE;
  }
  step(dt) {
    if (this.match.phase === 'over') return;
    this.elapsed += dt;
    if (this.elapsed < this.duration) return;
    const ranked = [...this.match.players].sort((a, b) => integer(b.objective?.stage) - integer(a.objective?.stage) || integer(b.score?.elims) - integer(a.score?.elims) || indexOf(this.match, a) - indexOf(this.match, b));
    if (ranked[0]) this.match.finishObjective([ranked[0]], 'time');
  }
  playerState(player) { return { elims: player.score?.elims ?? 0, stage: clamp(integer(player.objective?.stage), 0, this.sequence.length), score: clamp(number(player.objective?.score), 0, this.sequence.length), respawnAt: Math.max(0, number(player.objective?.respawnAt)) }; }
  applyPlayer(player, state) {
    if (!state) return;
    const stage = clamp(integer(state.stage), 0, this.sequence.length), old = integer(player.objective?.stage);
    player.objective = { ...player.objective, stage, score: clamp(number(state.score, stage), 0, this.sequence.length), respawnAt: Math.max(0, number(state.respawnAt)) };
    if (!player.out && (old !== stage || player.weapon.item?.type !== this.sequence[stage])) this.match.giveModeGun(player, stage);
  }
  spawnFor(n) {
    const places = this.match.island.places, place = places[(n * 7 + 3) % places.length], a = n * 2.399, r = Math.min(place.r * 0.55, 22);
    const x = place.x + Math.sin(a) * r, z = place.z + Math.cos(a) * r, at = this.match.nav.nearest(x, z, 45) ?? place;
    return { x: at.x, y: this.match.nav.height(at.x, at.z) + 0.1, z: at.z, yaw: a };
  }
  eliminated(player, by) {
    if (!by || by === player || by.out) return;
    const stage = clamp(integer(by.objective?.stage) + 1, 0, this.sequence.length);
    by.objective = { ...by.objective, stage, score: stage };
    this.match.giveModeGun(by, stage);
    this.touch();
    if (stage >= this.sequence.length) this.match.finishObjective([by], 'gunGame');
  }
  ranked() {
    return [...this.match.players].sort((a, b) => integer(b.objective?.stage) - integer(a.objective?.stage) || integer(b.score?.elims) - integer(a.score?.elims) || indexOf(this.match, a) - indexOf(this.match, b));
  }
  status(player) {
    const stage = clamp(integer(player.objective?.stage), 0, this.sequence.length);
    return stage >= this.sequence.length ? 'Gun Game complete' : `${guns.types[this.sequence[stage]].name} · ${stage + 1}/${this.sequence.length}`;
  }
}

class Beacon extends Objective {
  constructor(match) {
    super(match);
    const ids = Array.isArray(match.mode.beaconPlaces) && match.mode.beaconPlaces.length ? match.mode.beaconPlaces : BEACON_PLACES;
    this.beacons = ids.map((id, i) => ({ ...pointAt(match, id, i * 7), id: i, r: 18, owner: -1, captureBy: -1, progress: 0 }));
  }
  playerState(player) { return { elims: player.score?.elims ?? 0, score: Math.max(0, number(player.objective?.score)), captures: Math.max(0, integer(player.objective?.captures)), respawnAt: Math.max(0, number(player.objective?.respawnAt)) }; }
  applyPlayer(player, state) {
    if (!state) return;
    player.objective = {
      ...player.objective,
      score: Math.max(0, number(state.score)),
      captures: Math.max(0, integer(state.captures)),
      respawnAt: Math.max(0, number(state.respawnAt)),
    };
  }
  extraSnapshot() { return { beacons: this.beacons.map((b) => ({ id: b.id, owner: b.owner, captureBy: b.captureBy, progress: b.progress })) }; }
  applyExtra(state) {
    if (!Array.isArray(state.beacons)) return;
    for (const b of this.beacons) {
      const saved = state.beacons.find((x) => x?.id === b.id);
      if (!saved) continue;
      b.owner = clamp(integer(saved.owner, -1), -1, this.match.players.length - 1);
      b.captureBy = clamp(integer(saved.captureBy, -1), -1, this.match.players.length - 1);
      b.progress = clamp(number(saved.progress), 0, 1);
    }
  }
  step(dt) {
    if (this.match.phase === 'over') return;
    this.elapsed += dt;
    for (const beacon of this.beacons) {
      const inside = this.match.living.filter((p) => !p.out && !p.aboard && flat(p.position, beacon) <= beacon.r).sort((a, b) => flat(a.position, beacon) - flat(b.position, beacon));
      const player = inside[0];
      if (!player) continue;
      const i = indexOf(this.match, player);
      if (beacon.owner === i) {
        beacon.progress = 1; beacon.captureBy = -1;
        player.objective.score = number(player.objective.score) + dt;
        continue;
      }
      if (beacon.captureBy !== i) { beacon.captureBy = i; beacon.progress = 0; }
      beacon.progress = clamp(beacon.progress + dt / Math.max(0.2, number(this.match.mode.captureSeconds, 2)), 0, 1);
      if (beacon.progress >= 1) {
        beacon.owner = i; beacon.captureBy = -1; beacon.progress = 1;
        player.objective.captures = integer(player.objective.captures) + 1;
        this.match.events.emit('beaconCaptured', { player, beacon });
        this.touch();
      }
    }
    const target = number(this.match.mode.target, 100), ranked = this.ranked();
    if (ranked[0] && number(ranked[0].objective?.score) >= target) this.match.finishObjective([ranked[0]], 'beacon');
    else if (this.elapsed >= this.duration && ranked[0]) this.match.finishObjective([ranked[0]], 'time');
  }
  ranked() {
    return [...this.match.players].sort((a, b) => number(b.objective?.score) - number(a.objective?.score) || integer(b.objective?.captures) - integer(a.objective?.captures) || b.score.elims - a.score.elims || indexOf(this.match, a) - indexOf(this.match, b));
  }
  plan(bot) {
    const i = indexOf(this.match, bot.player), at = bot.player.position;
    const beacon = [...this.beacons].sort((a, b) => (a.owner === i ? 0 : 1) - (b.owner === i ? 0 : 1) || flat(a, at) - flat(b, at))[0];
    return beacon ? { kind: 'beacon', x: beacon.x, z: beacon.z, extra: beacon, name: 'capture the beacon' } : null;
  }
  spawnFor(n) {
    const beacon = this.beacons[n % this.beacons.length], a = n * 2.399, r = beacon.r + 9;
    const x = beacon.x + Math.sin(a) * r, z = beacon.z + Math.cos(a) * r, at = this.match.nav.nearest(x, z, 35) ?? beacon;
    return { x: at.x, y: this.match.nav.height(at.x, at.z) + 0.1, z: at.z, yaw: a };
  }
  markers(player) {
    const me = indexOf(this.match, player);
    return this.beacons.map((b) => {
      const owner = this.match.players[b.owner], own = b.owner === me;
      return [b.x, b.y + 2.5, b.z, own ? 'mate' : b.owner < 0 ? 'supply' : 'marker enemy', `Beacon ${b.id + 1}: ${owner?.name ?? 'open'}`];
    });
  }
  viewMarkers() {
    return this.beacons.map((b) => ({ ...b, color: b.owner < 0 ? '#51B7FF' : COLORS[b.owner % COLORS.length], kind: 'beacon' }));
  }
  status(player) { return `${Math.floor(number(player.objective?.score))}/${number(this.match.mode.target, 100)} points · ${integer(player.objective?.captures)} captures`; }
}

class Rally extends Objective {
  constructor(match) {
    super(match);
    let places = RALLY_PLACES.map((id) => match.island.places.find((p) => p.id === id)).filter(Boolean);
    if (places.length < 3) places = match.island.places.filter((p) => match.island.terrain.at(p.x, p.z) > 0);
    const count = Math.min(integer(match.mode.checkpoints, 5), places.length);
    this.course = Array.from({ length: count }, (_, i) => pointAt(match, places[Math.floor(i * places.length / count)]?.id, i * 5));
  }
  playerState(player) {
    return { elims: player.score?.elims ?? 0, next: Math.max(0, integer(player.objective?.next)), lap: Math.max(0, integer(player.objective?.lap)), completed: Math.max(0, integer(player.objective?.completed)), finished: !!player.objective?.finished, finishTime: Math.max(0, number(player.objective?.finishTime)), vehicleIndex: Math.max(0, integer(player.objective?.vehicleIndex)) };
  }
  applyPlayer(player, state) {
    if (!state) return;
    player.objective = {
      ...player.objective,
      next: Math.max(0, integer(state.next)), lap: Math.max(0, integer(state.lap)), completed: Math.max(0, integer(state.completed)), finished: !!state.finished,
      finishTime: Math.max(0, number(state.finishTime)), vehicleIndex: Math.max(0, integer(state.vehicleIndex)),
    };
  }
  step(dt) {
    if (this.match.phase === 'over') return;
    this.elapsed += dt;
    const radius = number(this.match.mode.checkpointRadius, 22), laps = Math.max(1, integer(this.match.mode.laps, 1));
    for (const player of [...this.match.living]) {
      const state = player.objective, vehicle = player.vehicle;
      if (state.finished || !vehicle || vehicle.riders[0] !== player) continue;
      const checkpoint = this.course[state.next];
      if (!checkpoint || Math.hypot(vehicle.x - checkpoint.x, vehicle.z - checkpoint.z) > radius) continue;
      const reached = state.next + 1, lap = state.lap;
      state.next++;
      state.completed = integer(state.completed) + 1;
      const completedLap = state.next >= this.course.length;
      if (completedLap) { state.next = 0; state.lap++; }
      // Report the checkpoint that was just reached before resetting the lap cursor. In particular,
      // the final checkpoint of a finished lap must not be recorded as checkpoint zero.
      this.match.events.emit('rallyCheckpoint', { player, checkpoint: reached, lap });
      if (completedLap && state.lap >= laps) {
        state.finished = true; state.finishTime = this.elapsed;
        this.match.events.emit('rallyFinished', { player });
        this.touch();
        this.match.finishObjective([player], 'rally');
        return;
      }
      this.touch();
    }
    if (this.elapsed >= this.duration) {
      const ranked = [...this.match.players].sort((a, b) => integer(b.objective?.completed) - integer(a.objective?.completed) || integer(b.objective?.lap) - integer(a.objective?.lap) || integer(b.objective?.next) - integer(a.objective?.next) || number(a.objective?.finishTime, Infinity) - number(b.objective?.finishTime, Infinity) || indexOf(this.match, a) - indexOf(this.match, b));
      if (ranked[0]) this.match.finishObjective([ranked[0]], 'time');
    }
  }
  plan(bot) {
    if (bot.player.vehicle) return null;
    const at = bot.player.position, vehicle = this.match.vehicles.all.filter((v) => !v.broken && !v.rules.water && v.riders.length < v.rules.seats.length).sort((a, b) => flat(a, at) - flat(b, at))[0];
    return vehicle ? { kind: 'vehicle', x: vehicle.x, z: vehicle.z, extra: vehicle, name: 'vehicle rally' } : null;
  }
  vehicleGoal(bot) {
    const checkpoint = this.course[bot.player.objective?.next ?? 0];
    if (!checkpoint) return null;
    // Approaching from different points inside the checkpoint keeps a whole grid of bots from
    // driving into the same patch of road. The offset is well inside the capture radius.
    const n = Math.max(0, this.match.players.indexOf(bot.player)), radius = Math.min(8, number(this.match.mode.checkpointRadius, 22) * 0.35), a = n * 2.399;
    return { x: checkpoint.x + Math.sin(a) * radius, z: checkpoint.z + Math.cos(a) * radius, kind: 'rally', until: Infinity };
  }
  spawnFor(n, player) {
    const cars = this.match.vehicles.all.filter((v) => !v.rules.water), vehicle = this.match.vehicles.all[player?.objective?.vehicleIndex] ?? cars[n % cars.length];
    if (!vehicle) return null;
    const a = vehicle.yaw + Math.PI, x = vehicle.x + Math.sin(a) * 4, z = vehicle.z + Math.cos(a) * 4, at = this.match.nav.nearest(x, z, 25) ?? vehicle;
    return { x: at.x, y: this.match.nav.height(at.x, at.z) + 0.2, z: at.z, yaw: vehicle.yaw };
  }
  markers(player) {
    const state = player.objective, checkpoint = this.course[state?.next ?? 0];
    return checkpoint && !state?.finished ? [[checkpoint.x, checkpoint.y + 3, checkpoint.z, 'supply', `Checkpoint ${(state.next ?? 0) + 1}/${this.course.length}`]] : [];
  }
  viewMarkers(player) {
    const next = player?.objective?.next ?? 0;
    return this.course.map((point, i) => ({ ...point, r: 9, color: i === next ? '#FFE14D' : '#51B7FF', kind: 'checkpoint' }));
  }
  ranked() {
    return [...this.match.players].sort((a, b) => Number(b.objective?.finished) - Number(a.objective?.finished) || number(a.objective?.finishTime, Infinity) - number(b.objective?.finishTime, Infinity) || integer(b.objective?.completed) - integer(a.objective?.completed) || integer(b.objective?.lap) - integer(a.objective?.lap) || integer(b.objective?.next) - integer(a.objective?.next) || indexOf(this.match, a) - indexOf(this.match, b));
  }
  status(player) {
    const state = player.objective;
    if (state?.finished) return `Finished in ${number(state.finishTime).toFixed(1)}s`;
    return `Checkpoint ${Math.min(integer(state?.next) + 1, this.course.length)}/${this.course.length} · Lap ${integer(state?.lap) + 1}/${Math.max(1, integer(this.match.mode.laps, 1))}`;
  }
}

export function createObjective(match) {
  if (match.mode.objective === 'gunGame') return new GunGame(match);
  if (match.mode.objective === 'beacon') return new Beacon(match);
  if (match.mode.objective === 'rally') return new Rally(match);
  return null;
}

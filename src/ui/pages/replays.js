// Local match replays: a compact map recording, playback controls and the full result card.
import royale from '../../../config/royale.json' with { type: 'json' };
import { PLACES, SIZE } from '../../../shared/world/island/terrain.js';
import { MAX_REPLAYS, readReplays, replayDuration, sampleReplay } from '../../core/replays.js';
import { clock, h, icon, ordinal } from '../dom.js';

let selected = null, playing = false, time = 0, speed = 1, animation = 0;
const modeName = (id) => royale.modes[id]?.name ?? id;
const playerName = (replay, index) => replay.players[index]?.name ?? `Player ${index + 1}`;
const OBJECTIVE_COLORS = ['#FFE14D', '#51B7FF', '#7CFF9B', '#FF8A65', '#D877E8', '#F5CF2E'];
const objectiveText = (result) => result.mode === 'gunGame' ? `${result.objectiveStage ?? 0}/5 weapons` : result.mode === 'beacon' ? `${Math.floor(result.objectiveScore ?? 0)} points · ${result.objectiveCaptures ?? 0} captures` : `${result.checkpoint ?? 0} checkpoints`;
const eventText = (replay, event) => {
  const [at, kind, a, b, c, d, e, f] = event, who = playerName(replay, a), other = playerName(replay, b);
  if (kind === 'out') return `${who} was eliminated${b >= 0 ? ` by ${other}` : ''}${Number.isFinite(d) && d ? ` · ${d / 10} m` : ''}${e ? ' · headshot' : ''}${f ? ' · respawning' : ''}`;
  if (kind === 'beacon') return `${who} captured beacon ${Number.isFinite(b) && b >= 0 ? b + 1 : ''}`;
  if (kind === 'checkpoint') return `${who} reached checkpoint ${Number.isFinite(c) ? c : '—'}${Number.isFinite(d) ? ` · lap ${d + 1}` : ''}`;
  if (kind === 'finish') return `${who} finished the rally${Number.isFinite(c) && c ? ` in ${(c / 10).toFixed(1)}s` : ''}`;
  if (kind === 'respawn') return `${who} is back in the round`;
  if (kind === 'hurt') { const amount = Number.isFinite(c) ? c / 10 : 0; return b >= 0 ? `${other} hit ${who} for ${amount}${d ? ' · headshot' : ''}` : `${who} took ${amount} environmental damage${d ? ' · headshot' : ''}`; }
  if (kind === 'chest') return `${who} opened a chest`;
  if (kind === 'build') return `${who} built`;
  if (kind === 'break') return 'A structure broke';
  if (kind === 'vehicleBreak') return 'A vehicle broke';
  if (kind === 'storm') return `Storm phase ${a} began moving`;
  if (kind === 'revive') return `${who} returned to the match`;
  if (kind === 'supply') return 'A supply drop landed';
  if (kind === 'over') return `The round ended${typeof a === 'string' && a ? ` · ${a}` : ''}`;
  return `${who} · ${kind}`;
};

function paint(canvas, replay, at, picture) {
  const g = canvas.getContext('2d'), w = canvas.width, k = w / SIZE, X = (x) => w / 2 - x * k, Y = (z) => w / 2 - z * k;
  g.clearRect(0, 0, w, w); g.fillStyle = '#1F6A9A'; g.fillRect(0, 0, w, w);
  if (picture) g.drawImage(picture, 0, 0, w, w);
  const frame = sampleReplay(replay, at); if (!frame) return;
  const { storm, objective } = frame;
  if (!objective) {
    g.save(); g.fillStyle = 'rgba(110,40,190,.42)'; g.beginPath(); g.rect(0, 0, w, w); g.arc(X(storm.x), Y(storm.z), Math.max(0, storm.radius * k), 0, Math.PI * 2, true); g.fill();
    g.strokeStyle = '#C58BFF'; g.lineWidth = 3; g.beginPath(); g.arc(X(storm.x), Y(storm.z), Math.max(0, storm.radius * k), 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.setLineDash([8, 7]); g.beginPath(); g.arc(X(storm.next.x), Y(storm.next.z), Math.max(1, storm.next.radius * k), 0, Math.PI * 2); g.stroke(); g.setLineDash([]); g.restore();
  } else {
    const meIndex = replay.players.findIndex((p) => p.me), next = objective.players?.[meIndex]?.next;
    g.save();
    for (const point of objective.points ?? []) {
      const beacon = objective.beacons?.find((b) => b.id === point.id);
      const color = point.kind === 'beacon' && beacon ? beacon.owner >= 0 ? OBJECTIVE_COLORS[beacon.owner % OBJECTIVE_COLORS.length] : '#51B7FF' : point.kind === 'checkpoint' && point.id === next ? '#FFE14D' : point.color;
      g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.arc(X(point.x), Y(point.z), Math.max(5, (point.r || 12) * k), 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  }

  const me = replay.players.findIndex((p) => p.me), meTeam = replay.players[me]?.team;
  // The focus player's trail makes the recorded route easy to follow without storing a second path.
  if (me >= 0) {
    g.strokeStyle = '#FFE14D'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); let started = false;
    for (const snap of replay.snapshots) {
      if (snap.t / 10 > at) break;
      const p = snap.p.find((p) => p[0] === me); if (!p) continue;
      const x = X(p[1] / 10), y = Y(p[3] / 10); if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
    }
    if (started) g.stroke();
  }
  for (const p of frame.players) {
    const meta = replay.players[p.index], out = p.flags & 1, mate = p.index === me || meta?.team === meTeam;
    g.fillStyle = out ? '#8B8B96' : p.index === me ? '#FFE14D' : mate ? '#7CFF9B' : '#FF6B5C';
    g.strokeStyle = 'rgba(8,20,45,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(X(p.x), Y(p.z), p.index === me ? 8 : 5, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  const focus = frame.players.find((p) => p.index === me);
  if (focus) { g.fillStyle = '#FFFFFF'; g.font = '700 16px Archivo, sans-serif'; g.textAlign = 'center'; g.fillText(replay.players[me]?.name ?? 'You', X(focus.x), Y(focus.z) - 14); }
  // A small place label helps orientation while the map is playing.
  if (focus) {
    const place = PLACES.find((p) => Math.hypot(p.x - focus.x, p.z - focus.z) < p.r);
    if (place) { g.fillStyle = 'rgba(10,21,51,.75)'; g.fillRect(12, 12, Math.min(w - 24, 310), 34); g.fillStyle = '#FFFFFF'; g.font = '700 16px Archivo, sans-serif'; g.textAlign = 'left'; g.fillText(place.name, 24, 35); }
  }
}

/** The page is also the replay library; no match simulation is running behind it. */
export function replaysPage(ui) {
  const list = readReplays();
  if (!list.some((r) => r.id === selected)) selected = list[0]?.id ?? null;
  const replay = list.find((r) => r.id === selected);
  if (!replay) return h('div.page.replays', { 'aria-label': 'Match replays' }, h('header', h('h1', 'Match replays'), h('button.btn', { onclick: () => ui.go('play') }, 'Play a match')), h('section.sheet', h('p', 'Finish a match and its compact recording will appear here. Oldest recordings are removed when browser storage is full.')));
  const duration = replayDuration(replay), result = replay.result ?? {}, objective = ['gunGame', 'beacon', 'rally'].includes(replay.mode);
  time = Math.max(0, Math.min(duration, time));
  const canvas = h('canvas.replay-map', { width: 768, height: 768, role: 'img', 'aria-label': `Replay map for ${modeName(replay.mode)}` });
  const range = h('input', { type: 'range', min: 0, max: Math.max(0.1, duration), step: 0.1, value: time, 'aria-label': 'Replay position' });
  const status = h('output', { role: 'status' }), playButton = h('button.btn.yellow', { onclick: toggle }, 'Play');
  const draw = () => {
    paint(canvas, replay, time, ui.scene?.view?.map);
    range.value = time; status.textContent = `${clock(time)} / ${clock(duration)} · ${playing ? 'playing' : 'paused'}`;
    playButton.textContent = playing ? 'Pause' : time >= duration ? 'Replay' : 'Play';
  };
  const tick = (now) => {
    animation = 0; if (!canvas.isConnected) return;
    if (playing) {
      const dt = Math.min(0.25, (now - (tick.last ?? now)) / 1000); tick.last = now; time += dt * speed;
      if (time >= duration) { time = duration; playing = false; }
    }
    draw(); if (playing) animation = requestAnimationFrame(tick);
  };
  function toggle() {
    if (playing) { playing = false; if (animation) cancelAnimationFrame(animation); animation = 0; }
    else { if (time >= duration) time = 0; playing = true; tick.last = performance.now(); animation = requestAnimationFrame(tick); }
    draw();
  }
  range.addEventListener('input', () => { time = Number(range.value); draw(); });
  const stat = (name, value) => h('div', h('b', value), h('span', name));
  const accuracy = result.shots ? `${Math.round((100 * result.hits) / result.shots)}%` : '—';
  const events = h('div.replay-events', replay.events.slice().reverse().map((event) => h('button.btn', { onclick: () => { time = Math.min(duration, event[0] / 10); draw(); } }, h('small', clock(event[0] / 10)), eventText(replay, event))));
  const library = h('div.replay-library', list.map((r) => h(`button.replay-card${r.id === replay.id ? '.on' : ''}`, { 'data-replay': r.id, 'aria-pressed': String(r.id === replay.id), onclick: () => { selected = r.id; time = 0; playing = false; ui.refresh(); } },
    h('b', modeName(r.mode)), h('span', `${ordinal(r.result?.place ?? 0)} · ${r.result?.elims ?? 0} elims · ${Math.round(r.result?.damage ?? 0)} damage`), h('small', `${new Date(r.at).toLocaleString()} · ${r.online ? 'online' : 'bots'}`))));
  queueMicrotask(draw);
  return h('div.page.replays', { 'aria-label': 'Match replays' },
    h('header', h('h1', 'Match replays'), h('span', `${list.length} of ${MAX_REPLAYS} saved · oldest is evicted when storage is full`)),
    h('div.replay-layout',
      h('section.sheet.replay-player', canvas, h('div.replay-controls', playButton, range, h('label', h('span', 'Speed'), h('select', { onchange: (e) => { speed = Number(e.target.value); } }, [0.5, 1, 2, 4].map((n) => h('option', { value: n, selected: n === speed }, `${n}×`))))), status, events),
      h('aside.replay-side', h('section.sheet', h('h2', modeName(replay.mode)), h('p', `${new Date(replay.at).toLocaleString()} · ${replay.online ? 'Online match' : 'Bots only'}`), h('div.numbers', ...(objective ? [stat('Objective', objectiveText(result))] : []), stat('Place', result.place ? ordinal(result.place) : '—'), stat('Survived', clock(result.seconds ?? 0)), stat('Eliminations', result.elims ?? 0), stat('Damage', Math.round(result.damage ?? 0)), stat('Accuracy', accuracy), stat('Headshots', result.heads ?? 0), stat('Chests', result.opened ?? 0), stat('Built', result.built ?? 0), stat('Healed', result.healed ?? 0), stat('Harvested', result.mats ?? 0), stat('Revives', result.revives ?? 0), stat('Places found', result.places ?? 0)), h('p.fine', 'Shots, hits, damage and placements are saved with this recording.'))),
      h('section.sheet', h('h2', 'Recorded matches'), library)));
}
replaysPage.place = 'hide';
replaysPage.open = (id) => { selected = id ?? null; playing = false; time = 0; if (animation) cancelAnimationFrame(animation); animation = 0; };

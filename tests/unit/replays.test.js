import { describe, expect, it } from 'vitest';
import { Events } from '../../shared/sim/events.js';
import { MAX_EVENTS, MAX_REPLAYS, MAX_SNAPSHOTS, REPLAY_KEY, ReplayRecorder, readReplays, replayDuration, sampleReplay, saveReplay } from '../../src/core/replays.js';

const recording = (id, padding = '') => ({ id, at: 1700000000000, mode: 'solo', players: [], snapshots: [], events: [], result: {}, padding });
const storage = (limit = Infinity) => {
  let value = null;
  return { getItem: () => value, setItem: (key, next) => { if (next.length > limit) throw new Error('quota'); value = next; } };
};

describe('local replays', () => {
  it('evicts the oldest recording when the browser refuses a full write', () => {
    const box = storage(500);
    expect(saveReplay(recording('old', 'x'.repeat(180)), box).ok).toBe(true);
    expect(saveReplay(recording('new', 'y'.repeat(180)), box).ok).toBe(true);
    expect(readReplays(box).map((r) => r.id)).toEqual(['new']);
  });

  it('keeps only the newest few recordings', () => {
    const box = storage();
    for (let i = 0; i < MAX_REPLAYS + 2; i++) expect(saveReplay(recording(String(i)), box).ok).toBe(true);
    expect(readReplays(box)).toHaveLength(MAX_REPLAYS);
    expect(readReplays(box)[0].id).toBe(String(MAX_REPLAYS + 1));
  });

  it('interpolates compact player and storm frames', () => {
    const replay = {
      snapshots: [
        { t: 0, p: [[0, 0, 20, 0, 0, 0, 1000, 0]], s: [0, 0, 100, 10, 10, 50, 0] },
        { t: 20, p: [[0, 100, 20, 50, 100, 1, 500, 100]], s: [10, 20, 80, 20, 30, 40, 1] },
      ],
    };
    const frame = sampleReplay(replay, 1), p = frame.players[0];
    expect([p.x, p.y, p.z, p.yaw, p.health, p.shield]).toEqual([5, 2, 2.5, 0.5, 75, 5]);
    expect(frame.storm).toMatchObject({ x: 5, z: 10, radius: 90, next: { x: 15, z: 20, radius: 45 }, phase: 0 });
    expect(replayDuration(replay)).toBe(2);
  });

  it('keeps optional objective state and objective events in recordings', () => {
    const player = { id: 'you', name: 'You', team: 0, position: { x: 0, y: 0, z: 0 }, yaw: 0 };
    let completed = 0;
    const match = {
      players: [player], seed: 1, time: 0, events: new Events(),
      storm: { x: 0, z: 0, radius: 100, phase: 0, next: { x: 10, z: 10, radius: 50 } },
      objective: {
        snapshot: () => ({ type: 'rally', elapsed: match.time, players: [{ completed }], respawns: [] }),
        viewMarkers: () => [{ x: 20, y: 2, z: 30, r: 9, color: '#51B7FF', kind: 'checkpoint' }],
      },
    };
    const recorder = new ReplayRecorder({ match, player, mode: 'rally', now: 1 }).start();
    completed = 1; match.time = 1;
    match.events.emit('rallyCheckpoint', { player, checkpoint: 1, lap: 0 });
    recorder.capture(true);
    const saved = recorder.toJSON();
    expect(saved.objective.points[0]).toMatchObject({ x: 20, kind: 'checkpoint' });
    expect(saved.snapshots[0].o.players[0].completed).toBe(0);
    expect(saved.snapshots[1].o.players[0].completed).toBe(1);
    expect(saved.events).toContainEqual([10, 'checkpoint', 0, 1, 0]);
    expect(sampleReplay(saved, 1).objective.players[0].completed).toBe(1);
    recorder.dispose();
  });

  it('selects the right interval when a recording has several frames', () => {
    const frame = (t, x) => ({ t, p: [[0, x, 20, 0, 0, 0, 1000, 0]], s: [0, 0, 100, 10, 10, 50, 0] });
    const replay = { snapshots: [frame(0, 0), frame(10, 100), frame(20, 200)] };
    expect(sampleReplay(replay, 1).players[0].x).toBe(10);
    expect(sampleReplay(replay, 1.5).players[0].x).toBe(15);
    expect(replayDuration(replay)).toBe(2);
  });

  it('keeps recorder snapshots and events within their bounds', () => {
    const player = { id: 'you', name: 'You', team: 0, position: { x: 0, y: 0, z: 0 }, yaw: 0 };
    const match = { players: [player], seed: 1, time: 0, events: new Events(), storm: { x: 0, z: 0, radius: 100, phase: 0, next: { x: 10, z: 10, radius: 50 } } };
    const recorder = new ReplayRecorder({ match, player, mode: 'solo', now: 1 }).start();
    const lastTime = MAX_SNAPSHOTS * 2 + 5;
    for (let i = 1; i <= lastTime; i++) { match.time = i; recorder.capture(true); }
    expect(recorder.snapshots.length).toBeLessThanOrEqual(MAX_SNAPSHOTS);
    expect(recorder.snapshots.at(-1).t).toBe(lastTime * 10);
    for (let i = 0; i < MAX_EVENTS + 20; i++) match.events.emit('chestOpened', { player });
    expect(recorder.events).toHaveLength(MAX_EVENTS);
    recorder.dispose();
  });

  it('ignores malformed records and malformed frame data', () => {
    const box = storage(), good = recording('good');
    good.snapshots = [{ t: 0, p: [], s: [0, 0, 100, 10, 10, 50, 0] }];
    good.events = [[0, 'over']];
    const badFrame = recording('bad-frame'), badEvent = recording('bad-event');
    badFrame.snapshots = [{ t: 0, p: [null], s: [0, 0, 100, 10, 10, 50, 0] }];
    badEvent.events = [null];
    box.setItem(REPLAY_KEY, JSON.stringify([badFrame, good, badEvent]));
    expect(readReplays(box).map((r) => r.id)).toEqual(['good']);
    expect(sampleReplay({ snapshots: [null] }, 0)).toBeNull();
    expect(replayDuration({ snapshots: [null] })).toBe(0);
    box.setItem(REPLAY_KEY, 'not json');
    expect(readReplays(box)).toEqual([]);
  });
});

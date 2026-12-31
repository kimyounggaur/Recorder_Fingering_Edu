// 박자(beat.js), 소리(tones.js), 두 손(pilot.js)을 화면 없이 돌려 본다: node --test scripts/recorder-beat.test.mjs (설치할 것 없음)
// 시계는 손으로 흘리고, 소리판은 맡긴 때만 적고, 3D는 손을 어디에 두라고 했는지만 적는다. 소리를 듣거나 화면을 보는 검사는 아니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getNotes } from '../public/recorder-3d/music.js';
import { attackSeconds, playTone, stopTone } from '../public/recorder-3d/audio.js';
import { SONGS } from '../public/recorder-3d/songs.js';
import { SPEEDS, GUIDE, readSong, moves, hardSpots, playPlan, strokeAt, secondsPerBeat } from '../public/recorder-3d/score.js';
import { makeTones, shapeOf, TONGUE, BREATH } from '../public/recorder-3d/tones.js';
import { makePilot, moveOf } from '../public/recorder-3d/pilot.js';
import { makeBeat } from '../public/recorder-3d/beat.js';

/* 흉내 시계. busy(몇째)는 화면을 그리느라 멎는 때(ms), gap은 화면을 한 번 그리는 틈(ms) */
let T = 0, ids = 0, jobs = [], turns = 0, busy = () => 0, gap = 1000 / 60;
const real = { setTimeout, setInterval, clearTimeout, clearInterval, now: performance.now };
const add = (f, ms, every = 0, draw = false) => { jobs.push({ id: ++ids, at: T + (ms || 0), f, every, draw }); return ids; };
const del = id => { jobs = jobs.filter(j => j.id !== id); };
const settle = async () => { for (let i = 0; i < 12; i++) await null; };
async function flow(ms) {
  const end = T + ms;
  await settle();
  for (;;) {
    const j = jobs.sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!j || j.at > end) break;
    T = Math.max(T, j.at);
    if (j.every) j.at = T + j.every;
    else del(j.id);
    j.f(T);
    if (j.draw) T += busy(turns++);
    await settle();
  }
  T = Math.max(T, end);
}

/* 흉내 소리판 */
let log = [], stuck = false, frozen = 0, alive = true;
const param = value => { const p = { value, set: [] }; for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (v, t) => { assert.ok(Number.isFinite(v) && t >= 0, k); p.set.push([v, t]); }; p.cancelScheduledValues = () => {}; return p; };
class Board {
  outputLatency = 0.03;
  sampleRate = 48000;
  destination = {};
  get state() { return alive ? 'running' : 'suspended'; }
  get currentTime() { return stuck ? frozen : T / 1000; }
  async resume() {}
  #node(extra) { const o = { connect: to => { o.to = to; return to; }, disconnect() {}, ...extra }; return o; }
  createGain() { return this.#node({ gain: param(1) }); }
  createBiquadFilter() { return this.#node({ frequency: param(0), Q: param(0) }); }
  createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
  #source(kind) { const s = this.#node({ kind, frequency: param(0), stops: [], start: t => { assert.ok(t >= this.currentTime - 1e-9, '지난 때에 맡김'); s.t = t; s.booked = this.currentTime; log.push(s); }, stop: t => s.stops.push(t) }); return s; }
  createBufferSource() { return this.#source('air'); }
  createOscillator() { return this.#source('osc'); }
}
globalThis.AudioContext = Board;

/** 한 벌을 차린다. 손을 두라는 말(몇째 음 사이의 어디)을 때와 함께 적는다 */
function setup({ calm = false } = {}) {
  const hands = [];
  let now = null;
  const viewer = { display(target) { now = target.pair; hands.push([T, ...now.map(x => x.index), target.progress]); }, seek(u) { hands.push([T, ...now.map(x => x.index), u]); } };
  const pilot = makePilot({ viewer, calm: () => calm }), tones = makeTones();
  return { hands, pilot, tones, beat: makeBeat({ tones, hand: pilot }) };
}
/** 계획을 돌려 음이 난 순간, 예비 박, 끝을 적는다 */
async function play(kit, plan, options, ms = 1e9) {
  const got = { notes: [], counts: [], lits: [], end: false, stuck: false };
  log = [];
  kit.hands.length = 0;
  kit.beat.start(plan, { ...options, onNote: (q, next) => got.notes.push([q, next, T]), onCount: n => got.counts.push(n), onLit: n => got.lits.push(n), onEnd: () => { got.end = true; }, onStuck: () => { got.stuck = true; } });
  for (let t = 0; t < ms && (kit.beat.on || !t); t += 50) await flow(50);
  // 음 하나에 숨소리가 하나 있다. 숨소리 → 거르개 → 세기 → 음 전체의 크기
  return { ...got, tones: log.filter(s => s.kind === 'air').map(s => ({ t: s.t, booked: s.booked, stops: s.stops, loop: s.loop, env: s.to.to.to.gain.set })), clicks: log.filter(s => s.kind === 'osc' && [1300, 1800].includes(s.frequency.value) && s.stops[0] - s.t < 0.1) };
}
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const songs = kit => SONGS.map(s => ({ ...s, read: readSong(s, kit) }));
/** 시계를 바꿔 끼우고 검사한 뒤 되돌린다 */
const timed = (name, run) => test(name, async () => {
  Object.assign(globalThis, { setTimeout: add, setInterval: (f, ms) => add(f, ms, ms), clearTimeout: del, clearInterval: del, requestAnimationFrame: f => add(f, gap, 0, true), cancelAnimationFrame: del });
  Object.defineProperty(performance, 'now', { value: () => T, configurable: true, writable: true });
  busy = () => 0; gap = 1000 / 60; jobs = []; alive = true;
  try { await run(); } finally {
    Object.assign(globalThis, { setTimeout: real.setTimeout, setInterval: real.setInterval, clearTimeout: real.clearTimeout, clearInterval: real.clearInterval });
    Object.defineProperty(performance, 'now', { value: real.now, configurable: true, writable: true });
  }
});

timed('소리: 모든 음이 박에 정확히 맡겨지고, 화면이 바빠도 밀리지 않는다', async () => {
  for (const kit of ['soprano', 'bass']) for (const s of songs(kit)) for (const v of SPEEDS) for (const f of [() => 0, k => [20, 90, 140, 30, 160][k % 5]]) {
    busy = f;
    const beat = secondsPerBeat(s.bpm, v), plan = playPlan(s.read, { beat }), r = await play(setup(), plan, { beat, count: s.beats, loud: GUIDE }), where = `${kit} ${s.title} ${v * 100}%`;
    assert.ok(r.end, where + ': 끝나지 않음');
    assert.equal(r.tones.length, plan.list.length, where + ': 음의 수');
    const early = attackSeconds[kit] / 2, t0 = r.tones[0].t + early;
    r.tones.forEach((h, k) => {
      assert.ok(near(h.t + early, t0 + plan.list[k].at * beat), `${where}: ${k + 1}째 음이 박에서 어긋남`);
      assert.equal(h.loop, true);
    });
    assert.equal(r.clicks.length, s.beats);
    r.clicks.forEach((c, k) => assert.ok(near(c.t, t0 - (s.beats - k) * beat), where + ': 딱 소리'));
    assert.deepEqual(r.counts, [...Array(s.beats).keys()].map(k => k + 1).concat(0), where + ': 예비 박의 수');
    assert.deepEqual(r.notes.map(([q]) => q.index), plan.list.map(q => q.index), where + ': 알리는 차례');
    assert.equal(r.notes.at(-1)[1], null);
  }
});

test('소리: 음마다 혀로 끊는 틈이 있고, 숨 자리에서는 더 길게 비고, 긴 음은 끝까지 난다', () => {
  for (const kit of ['soprano', 'german', 'alto', 'tenor', 'bass']) for (const note of [getNotes(kit)[7]]) for (const sec of [0.3, 0.375, 0.6, 1.2, 4.8]) for (const breath of [false, true]) {
    const a = shapeOf({ note, sec, breath }), next = sec + a.start, quiet = next - a.stop;
    assert.ok(near(quiet, breath ? Math.min(BREATH, sec * 0.3) : TONGUE), `${kit} ${sec}초: 비는 때 ${quiet}`);
    assert.ok(a.stop - a.start > sec * 0.6 && a.hold >= a.start + a.attack && a.hold < a.stop, `${kit} ${sec}초: 소리의 모양`);
  }
});

timed('두 손: 막는 손끝은 소리가 날 때 구멍에 닿고, 떼는 손끝은 소리가 날 때 떨어진다', async () => {
  for (const kit of ['soprano', 'german', 'bass']) for (const s of songs(kit)) for (const v of SPEEDS) for (const [frame, most] of [[1000 / 60, 0.02], [60, 0.07]]) {
    gap = frame;
    const beat = secondsPerBeat(s.bpm, v), plan = playPlan(s.read, { beat }), all = setup(), r = await play(all, plan, { beat }), early = attackSeconds[kit === 'german' ? 'soprano' : kit] / 2;
    let i = 0;
    plan.list.forEach((q, k) => {
      const before = plan.list[k - 1]?.note, heard = r.tones[k].t + early + 0.03;
      if (!before || before === q.note) return;
      const { lift, press } = moves(before, q.note), at = press.length ? (lift.length ? 0.7 : 0.85) : 0.2; // 이 자리에 온 때를 소리와 견준다
      while (!(all.hands[i][1] === before.index && all.hands[i][2] === q.note.index)) i++;
      while (all.hands[i][1] === before.index && all.hands[i][2] === q.note.index && all.hands[i][3] < at) i++;
      const off = all.hands[i][0] / 1000 - heard;
      assert.ok(off > -0.001 && off <= most, `${kit} ${s.title} ${v * 100}% ${k + 1}째 음: 손이 ${off.toFixed(3)}초 어긋남`);
    });
    const [, a, b, u] = all.hands.at(-1);
    assert.ok(a === b ? u === 0 : b === plan.list.at(-1).note.index && u === 1, '마지막 음을 짚고 끝난다');
  }
});

timed('두 손: 움직임 줄이기를 켜면 미끄러지지 않고 바로 바뀐다', async () => {
  const s = songs('soprano')[2], beat = secondsPerBeat(s.bpm, 0.7), all = setup({ calm: true });
  await play(all, playPlan(s.read, { beat }), { beat });
  assert.ok(all.hands.length > 50 && all.hands.every(h => h[3] === 0 || h[3] === 1));
});

test('두 손: 한 움직임이 끝나기 전에 다음 움직임이 떠나지 않는다', () => {
  for (const kit of ['soprano', 'german', 'alto', 'tenor', 'bass']) for (const s of songs(kit)) for (const v of SPEEDS) {
    const beat = secondsPerBeat(s.bpm, v), list = s.read.notes;
    for (let k = 1; k < list.length - 1; k++) {
      const [a, b, c] = [list[k - 1], list[k], list[k + 1]], one = moveOf(a.note, b.note, Math.min(a.dur, b.dur) * beat), two = moveOf(b.note, c.note, Math.min(b.dur, c.dur) * beat);
      assert.ok(one.time - one.lead <= b.dur * beat - two.lead + 1e-9, `${s.title} ${k + 1}째 음`);
    }
  }
});

timed('되풀이: 스무 바퀴를 돌아도 박이 같다', async () => {
  const s = songs('soprano')[0], beat = secondsPerBeat(s.bpm, 1), early = attackSeconds.soprano / 2;
  busy = k => (k % 7 ? 5 : 90);
  for (const plan of [playPlan(s.read, { index: 3, loop: true, beat }), playPlan(s.read, { spot: hardSpots(s.read)[0], beat })]) {
    const kit = setup(), r = await play(kit, plan, { beat }, plan.beats * beat * 20000);
    assert.ok(kit.beat.on && !r.end && r.tones.length >= plan.list.length * 19);
    r.tones.forEach((h, k) => assert.ok(near(h.t + early, r.tones[0].t + early + strokeAt(plan, k).at * beat, 1e-5)));
    kit.beat.stop();
  }
});

timed('긴 음: 지나간 박을 하나씩 알린다', async () => {
  const r = await play(setup(), playPlan(songs('soprano')[0].read, { index: 23, beat: 0.6 }), { beat: 0.6 });
  assert.deepEqual(r.lits, [1, 1, 2, 3, 4]);
});

timed('화면이 0.8초 멎었다 풀려도 그 뒤의 음은 제 박에 난다', async () => {
  const s = songs('soprano')[2], beat = secondsPerBeat(s.bpm, 1), plan = playPlan(s.read, { beat }), early = attackSeconds.soprano / 2;
  let k = 0;
  busy = () => (++k === 300 ? 800 : 0);
  const r = await play(setup(), plan, { beat }), t0 = r.tones[0].t + early, grid = plan.list.map(q => t0 + q.at * beat);
  assert.ok(r.end && r.tones.length >= plan.list.length - 2, '건너뛴 음이 둘보다 많음');
  const off = r.tones.filter(h => !grid.some(g => near(h.t + early, g)));
  assert.ok(off.length <= 1 && off.every(h => grid.some(g => h.t + early - g > 0 && h.t + early - g < 0.13)));
});

timed('멈춤: 미리 맡긴 소리까지 0.1초 안에 멎고, 더 맡기지 않는다', async () => {
  const s = songs('soprano')[2], beat = secondsPerBeat(s.bpm, 1), plan = playPlan(s.read, { beat }), kit = setup();
  for (let ms = 100; ms < 3000; ms += 85) {
    await play(kit, plan, { beat, count: 2 }, ms);
    const n = log.length, now = T / 1000;
    kit.beat.stop();
    await flow(2000);
    assert.equal(log.length, n);
    for (const h of log) assert.ok(h.stops.at(-1) <= now + 0.08 + 1e-9, '멎지 않은 소리');
  }
});

timed('소리판이 도중에 멎으면 1초 뒤에 알리고 멈춘다', async () => {
  const kit = setup(), plan = playPlan(songs('soprano')[0].read, { beat: 0.6 });
  assert.ok(!(await play(kit, plan, { beat: 0.6 }, 2000)).stuck);
  frozen = T / 1000;
  stuck = true;
  const r = await play(kit, plan, { beat: 0.6 }, 3000);
  stuck = false;
  assert.ok(r.stuck && !kit.beat.on);
});

timed('소리판이 열리지 않으면 화면의 시계로 소리 없이 끝까지 간다', async () => {
  alive = false;
  const s = songs('soprano')[0], r = await play(setup(), playPlan(s.read, { beat: 0.6 }), { beat: 0.6 });
  assert.ok(r.end && r.notes.length === 25 && log.length === 0);
  r.notes.forEach(([, , t], k) => assert.ok(Math.abs((t - r.notes[0][2]) / 1000 - s.read.notes[k].beat * 0.6) < 0.03));
});

timed('원래의 소리 듣기는 그대로다: 누른 때부터 0.78초, 한 번에 한 음', async () => {
  log = [];
  const note = getNotes('alto')[7], from = T / 1000;
  playTone(note);
  await settle();
  const air = log.filter(s => s.kind === 'air');
  assert.equal(air.length, 1);
  assert.ok(near(air[0].t, from) && near(air[0].stops[0], from + 0.78) && !air[0].loop);
  stopTone();
});

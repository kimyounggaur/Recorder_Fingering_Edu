// 곡 자료와 계산, 안내 문장을 본다: node --test scripts/recorder-song.test.mjs (설치할 것 없음)
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { getNotes } from '../public/recorder-3d/music.js';
import { SONGS } from '../public/recorder-3d/songs.js';
import * as S from '../public/recorder-3d/score.js';

const kits = ['soprano', 'german', 'alto', 'tenor', 'bass'];
const read = (id, kit = 'soprano') => S.readSong(SONGS.find(s => s.id === id), kit);
const n = (id, kit = 'soprano') => getNotes(kit).find(x => x.id === id);

test('곡: 다섯 곡이 다섯 벌의 운지로 모두 읽히고, 마디마다 박이 맞는다', () => {
  assert.equal(new Set(SONGS.map(s => s.id)).size, SONGS.length);
  for (const s of SONGS) for (const kit of kits) {
    const r = S.readSong(s, kit);
    assert.ok(s.origin.trim() && s.bpm > 0 && s.beats > 0, s.title);
    assert.equal(r.lines.length, s.lines.length);
    r.bars.forEach((sum, k) => assert.ok(Math.abs(sum - s.beats) < 1e-9, `${s.title}: ${k + 1}째 마디의 박이 ${sum}`));
  }
});

test('곡: 네 악기가 같은 운지로 연주하고, 부르는 이름과 조만 다르다', () => {
  for (const s of SONGS) {
    const base = S.readSong(s, 'soprano');
    for (const kit of ['alto', 'tenor', 'bass']) assert.deepEqual(S.readSong(s, kit).notes.map(x => x.note.mask), base.notes.map(x => x.note.mask), s.title + kit);
    const words = s.lines.join(' ').replaceAll('|', ' ').trim().split(/\s+/).map(t => t.split(':')[0].replace('낮은', ''));
    const inG = { 도: '솔', 레: '라', 미: '시', 파: '높은 도', 솔: '높은 레' }, inC = { 도: '도', 레: '레', 미: '미', 파: '파', 솔: '솔', 라: '라' };
    const low = s.lines.join(' ').replaceAll('|', ' ').trim().split(/\s+/).map(t => t.startsWith('낮은'));
    assert.deepEqual(base.notes.map(x => x.note.name), words.map((w, i) => (s.id === 'twinkle' ? inC[w] : low[i] ? { 솔: '레', 라: '미' }[w] : inG[w])), s.title);
  }
  assert.deepEqual(kits.map(k => read('airplane', k).key), ['사장조', '사장조', '다장조', '사장조', '다장조']);
  assert.deepEqual(kits.map(k => read('twinkle', k).key), ['다장조', '다장조', '바장조', '다장조', '바장조']);
});

test('곡: 구멍을 반만 막거나 엄지를 살짝 여는 음이 없고, 사장조 네 곡은 바로크식과 독일식의 운지가 같다', () => {
  for (const s of SONGS) for (const kit of kits) for (const x of S.readSong(s, kit).notes) assert.match(x.note.mask, /^[01]{8}$/, s.title + x.note.id);
  for (const s of SONGS) assert.equal(S.readSong(s, 'soprano').notes.every((x, i) => x.note.mask === S.readSong(s, 'german').notes[i].note.mask), s.id !== 'twinkle', s.title);
  for (const id of ['airplane', 'ode', 'butterfly']) assert.ok(read(id).notes.every(x => x.note.mask.endsWith('0000')), id + ': 오른손을 쓴다');
});

test('곡: 3D를 못 여는 기기에 보여 줄 그림이 모두 있다', () => {
  for (const s of SONGS) for (const kit of kits) for (const x of S.notesOf(S.readSong(s, kit))) assert.ok(existsSync(new URL(`../public/recorder-3d/poses/${kit}/${x.id}.webp`, import.meta.url)), kit + x.id);
});

test('곡: 읽을 수 없는 음은 곡 이름과 그 글을 알려 준다', () => {
  const bad = (line, kit = 'soprano') => () => S.readSong({ ...SONGS[0], lines: [line] }, kit);
  assert.throws(bad('미 레 도♭ 레'), /비행기: 읽을 수 없는 음이에요 \(도♭\)/);
  assert.throws(bad('미:0 레'), /읽을 수 없는 음이에요 \(미:0\)/);
  assert.throws(bad('높은솔', 'german'), /비행기: 이 악기에 없는 운지예요 \(높은솔\)/);
});

test('곡: 크기, 쓰는 음, 어려운 곳', () => {
  const facts = kit => Object.fromEntries(SONGS.map(s => {
    const r = S.readSong(s, kit);
    return [s.id, [r.notes.length, r.bars.length, r.beats, S.notesOf(r).map(x => x.letter).join(' '), S.hardSpots(r).map(p => `${p.a.name}·${p.b.name} ${p.times}`).join(', ')]];
  }));
  assert.deepEqual(facts('soprano'), {
    airplane: [25, 8, 32, 'G4 A4 B4 D5', '시·높은 레 2'],
    ode: [30, 8, 32, 'G4 A4 B4 C5 D5', '시·높은 도 4'],
    butterfly: [54, 16, 64, 'G4 A4 B4 C5 D5', '높은 레·시 7, 시·높은 도 7'],
    arirang: [57, 16, 48, 'D4 E4 G4 A4 B4 D5', '높은 레·시 1, 솔·높은 레 1'],
    twinkle: [42, 12, 48, 'C4 D4 E4 F4 G4 A4', '파·미 4, 도·솔 3, 솔·파 4'],
  });
  assert.equal(facts('german').twinkle[4], '도·솔 3, 레·솔 1');
  assert.equal(facts('bass').twinkle[3], 'F3 G3 A3 B♭3 C4 D4');
});

test('어려움: 움직이는 손가락마다 1점, 엇갈리면 1점, 뒤쪽 엄지가 움직이면 1점', () => {
  const score = (a, b) => S.hardness(n(a), n(b));
  assert.deepEqual([score('g4', 'a4'), score('b4', 'c5'), score('c5', 'd5'), score('b4', 'd5'), score('c4', 'g4'), score('g4', 'g4')], [1, 3, 2, 5, 4, 0]);
});

test('숨 자리: 줄 끝마다 쉬고, 한 줄이 6초보다 길면 마디마다 쉰다. 곡의 끝에는 없다', () => {
  for (const s of SONGS) {
    const r = read(s.id), at = v => S.breathsOf(r, S.secondsPerBeat(s.bpm, v));
    assert.deepEqual([...at(1)], r.lines.slice(0, -1).map(([, to]) => to - 1), s.title + ' 100%');
    for (const v of [0.5, 0.7]) assert.deepEqual([...at(v)], r.notes.filter((x, i) => r.notes[i + 1] && r.notes[i + 1].bar !== x.bar).map(x => x.index), s.title + v);
    for (const v of S.SPEEDS) { // 한 숨에 부는 때는 6초를 넘지 않는다
      let from = 0;
      for (const i of [...at(v), r.notes.length - 1]) { const last = r.notes[i], sec = (last.beat + last.dur - r.notes[from].beat) * S.secondsPerBeat(s.bpm, v); assert.ok(sec <= S.ONE_BREATH, `${s.title} ${v}: ${sec.toFixed(1)}초`); from = i + 1; }
    }
  }
});

test('재생 계획: 처음부터, 중간부터, 줄 되풀이, 어려운 곳', () => {
  const r = read('airplane'), beat = 0.6, whole = S.playPlan(r, { beat }), mid = S.playPlan(r, { index: 3, beat }), line = S.playPlan(r, { index: 3, loop: true, beat }), [spot] = S.hardSpots(r), two = S.playPlan(r, { index: 3, spot, beat });
  assert.deepEqual([whole.list.length, whole.beats, whole.cycle, whole.first], [25, 32, false, 0]);
  assert.deepEqual([mid.list.length, mid.beats, mid.first, mid.list[0].at], [22, 29, 3, 0]);
  assert.equal(S.playPlan(r, { index: 24, beat }).first, 0, '마지막 음에서 시작하면 처음부터');
  assert.deepEqual([line.first, line.list.length, line.beats, line.cycle, line.list.at(-1).breath], [0, 7, 8, true, true]);
  assert.equal(S.playPlan(r, { index: 23, loop: true, beat }).list.at(-1).breath, true, '마지막 줄을 되풀이하면 끝에서 쉰다');
  assert.equal(whole.list.at(-1).breath, false);
  assert.deepEqual([two.list.map(q => [q.note.id, q.at, q.breath]), two.beats, two.cycle, two.first], [[['b4', 0, false], ['d5', 2, true]], 4, true, 3]);
  assert.equal(S.strokeAt(whole, 25), null);
  assert.equal(S.strokeAt(whole, -1), null);
  assert.deepEqual([S.strokeAt(whole, 7).at, S.strokeAt(whole, 24).end, S.strokeAt(whole, 23).end], [8, true, false]);
  assert.equal(S.strokeAt(line, 700).at, 800);
  assert.equal(S.secondsPerBeat(100, 0.5), 1.2);
});

test('안내 문장', () => {
  const say = S.preview;
  assert.equal(say(n('b4'), n('a4')), '다음은 라예요. 2번을 막아요.');
  assert.equal(say(n('a4'), n('b4')), '다음은 시예요. 2번을 떼요.');
  assert.equal(say(n('b4'), n('d5')), '다음은 높은 레예요. 뒤쪽 엄지와 1번을 떼고 2번을 막아요.');
  assert.equal(say(n('c5'), n('d5')), '다음은 높은 레예요. 뒤쪽 엄지를 떼요.');
  assert.equal(say(n('d5'), n('b4'), true), '숨 쉬고 다음은 시예요. 2번을 떼고 뒤쪽 엄지와 1번을 막아요.');
  assert.equal(say(n('c4'), n('g4')), '다음은 솔이에요. 4~7번을 떼요.');
  assert.equal(say(n('g4'), n('f4')), '다음은 파예요. 4·6·7번을 막아요.');
  assert.equal(say(n('f4'), n('e4')), '다음은 미예요. 6·7번을 떼고 5번을 막아요.');
  assert.equal(say(n('a4'), n('a4')), '다음도 라예요. 손은 그대로 두고 혀로 ‘두’ 해요.');
  assert.equal(say(n('g4'), null), '마지막 음이에요.');
  // 테너와 베이스의 키는 따로 부른다. 시♭은 받침이 있는 말로 읽는다
  assert.equal(say(n('g3', 'bass'), n('f3', 'bass')), '다음은 파예요. 7번 두 키를 눌러요.');
  assert.equal(say(n('c4', 'bass'), n('as3', 'bass')), '다음은 시♭이에요. 6번을 막고 4번 키와 7번 두 키를 눌러요.');
  assert.equal(say(n('as3', 'bass'), n('a3', 'bass')), '다음은 라예요. 6번과 7번 두 키를 떼고 5번을 막아요.');
  assert.equal(say(n('g4', 'tenor'), n('f4', 'tenor')), '다음은 파예요. 4·6번을 막고 7번 두 키를 눌러요.');
  assert.equal(S.countText(n('b4')), '곧 시작해요. 첫 음은 시예요. 왼손 엄지와 검지로 0·1번만 막아요.');
  assert.equal(S.spotIntro({ a: n('b4'), b: n('d5') }), '시와 높은 레를 두 박씩 오가요. 떼는 손가락과 막는 손가락이 엇갈려요.');
  assert.equal(S.spotIntro({ a: n('c4'), b: n('g4') }), '도와 솔을 두 박씩 오가요. 손가락 4개를 함께 움직여요.');
  assert.equal(S.spotText({ a: n('b4'), b: n('d5') }), '엄지·1·2번');
  assert.equal(S.finished(0.5), '끝까지 했어요. 다음에는 70%로 해 보세요.');
  assert.equal(S.finished(1), '제 빠르기로 끝까지 했어요.');
});

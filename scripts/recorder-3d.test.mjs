import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { getBanks, getNotes } from '../public/recorder-3d/music.js';
import { systems, comparisonNotes, commonPitches, matchNote } from '../public/recorder-3d/match.js';

const read = path => readFileSync(new URL('../public/recorder-3d/' + path, import.meta.url));
const holes = ['T0', 'L1', 'L2', 'L3', 'R4', 'R5', 'R6', 'R7'];

// kit, number of notes, first sounding MIDI pitch, clef, key positions
for (const [system, count, base, clef, keyHoles] of [
  ['soprano', 25, 72, 'treble8', []],
  ['german', 17, 72, 'treble8', []],
  ['alto', 25, 65, 'treble', []],
  ['tenor', 25, 60, 'treble', [7]],
  ['bass', 25, 53, 'bass8', [3, 4, 7]],
]) {
  const notes = getNotes(system);
  const data = 'hands3d/data/' + system + '/';
  const kit = JSON.parse(read(data + 'play.json'));

  test(system + ' — 계이름, 양손 자세, 구멍 상태와 대체 그림', () => {
    assert.equal(notes.length, count);
    assert.deepEqual(notes.map(n => n.poseId), Object.keys(kit.notes));
    for (const { id, poseId, mask } of notes) {
      assert.match(mask, /^[01h][01]{5}[01p]{2}$/);
      const pose = kit.notes[poseId];
      assert.equal(read('poses/' + system + '/' + id + '.webp').toString('ascii', 8, 12), 'WEBP', id);
      for (const side of ['L', 'R']) assert.ok(kit.poses[side][pose[side]], id + side);
      const keys = {};
      const closed = holes.flatMap((h, i) => {
        if (keyHoles.includes(i)) {
          if (i === 7) {
            keys.K7b = Number(mask[i] !== '0'); // Outer key only for F♯3 or C♯4.
            keys.K7a = Number(mask[i] === '1');
          } else keys['K' + i] = Number(mask[i]);
          return [];
        }
        if (mask[i] === 'p') return [h + 'a'];
        if (mask[i] !== '1') return [];
        return i < 6 ? [h] : [h + 'a', h + 'b'];
      });
      assert.deepEqual(closed.sort(), [...pose.closed].sort(), id);
      assert.deepEqual(keys, pose.keys, id);
      assert.deepEqual(holes.filter((_, i) => mask[i] === 'h'), pose.half, id);
    }
  });

  test(system + ' — 모든 음 쌍의 양손 이동 경로', () => {
    // rest.txt starts with a little-endian JSON header size, then header and packed data.
    const bytes = gunzipSync(Buffer.from(read(data + 'rest.txt').toString(), 'base64'));
    const start = 4 + bytes.readUInt32LE();
    const { paths, frames, at, keys } = JSON.parse(bytes.subarray(4, start));
    const [offset, length] = at.paths;
    assert.ok(frames > 1 && start + offset + 2 * length <= bytes.length);
    assert.equal(length, paths.length * frames * (7 + 4 * kit.joints.length));
    const available = new Set(paths);
    for (const a of notes) for (const b of notes) for (const hand of ['L', 'R']) {
      const x = kit.notes[a.poseId][hand], y = kit.notes[b.poseId][hand];
      if (x === y) continue;
      const key = hand + ':' + Math.min(x, y) + '-' + Math.max(x, y);
      assert.ok(available.has(key), a.id + ' → ' + b.id + ' ' + key);
      for (const [lever, side] of Object.entries(kit.owner)) {
        if (hand !== side) continue;
        const track = keys[key][lever];
        assert.ok(track.length > 1 && track.every(v => v >= 0 && v <= 1));
        assert.equal(track.at(x < y ? 0 : -1), kit.notes[a.poseId].keys[lever], a.id);
        assert.equal(track.at(x < y ? -1 : 0), kit.notes[b.poseId].keys[lever], b.id);
      }
    }
  });

  test(system + ' — 음역별 버튼, 오선 위치, 실제 소리', () => {
    const banks = getBanks(system);
    assert.deepEqual(banks.map(b => b.ids.length), system === 'german' ? [8, 5, 5] : [8, 8, 5, 5]);
    const scale = base % 12 === 5 ? '파솔라시도레미파' : '도레미파솔라시도';
    assert.deepEqual(banks[0].ids.map(id => notes.find(n => n.id === id).name),
      [...scale.slice(0, -1), '높은 ' + scale[0]]);
    assert.equal(banks[1].ids[0], banks[0].ids.at(-1));
    assert.deepEqual(new Set(banks.flatMap(b => b.ids)), new Set(notes.map(n => n.id)));
    for (const note of notes) {
      assert.equal(note.system, system);
      assert.equal(note.clef, clef);
      assert.deepEqual(note.keyHoles, keyHoles);
      const i = 'cdefgab'.indexOf(note.id[0]), octave = Number(note.id.at(-1)) - 4;
      const sharp = note.id.includes('s');
      const semitones = octave * 12 + [0, 2, 4, 5, 7, 9, 11][i] + Number(sharp);
      const flat = clef !== 'treble8' && sharp && [1, 5].includes(i);
      const natural = i + Number(flat);
      const symbol = flat ? '♭' : sharp ? '♯' : '';
      const letter = 'CDEFGAB'[natural] + symbol;
      const midi = 60 + semitones + (clef === 'treble8' ? 12 : 0);
      assert.equal(note.index, midi - base);
      assert.equal(note.midi, midi);
      assert.equal(note.sounding, letter + (Math.floor(midi / 12) - 1));
      assert.equal(note.letter, letter + note.id.at(-1));
      assert.equal(note.step, octave * 7 + natural - (system === 'bass' ? 7 : 0));
      assert.equal(note.staffStep, octave * 7 + natural + (system === 'bass' ? 5 : 0));
      assert.equal(note.accidental, flat ? 'flat' : sharp ? 'sharp' : null);
      assert.ok(Math.abs(note.frequency - 440 * 2 ** ((midi - 69) / 12)) < 0.001, note.id);
    }
  });
}

test('바로크식의 같은 운지에서 소프라노·테너와 알토·베이스는 한 옥타브 차이', () => {
  for (const { index, mask, frequency } of getNotes('soprano')) {
    const tenor = getNotes('tenor')[index], alto = getNotes('alto')[index], bass = getNotes('bass')[index];
    for (const n of [tenor, alto, bass]) assert.equal(n.mask, mask);
    assert.ok(Math.abs(2 * tenor.frequency - frequency) < 0.001);
    assert.ok(Math.abs(2 * bass.frequency - alto.frequency) < 0.001);
    assert.equal(tenor.midi + 5, alto.midi);
  }
});

test('두 체계의 운지 차이는 파, 파♯, 높은 파뿐이다', () => {
  const masks = new Map(getNotes('soprano').map(n => [n.id, n.mask]));
  const different = getNotes('german').filter(n => masks.get(n.id) !== n.mask);
  assert.deepEqual(different.map(n => n.id), ['f4', 'fs4', 'f5']);
});

test('어떤 기준 악기를 골라도 음역과 비교 기준이 유지된다', () => {
  for (const system of systems) for (const n of getNotes(system)) {
    const shape = comparisonNotes(n, 'shape');
    assert.deepEqual(shape.map(x => x.system), systems);
    assert.ok(shape.every(x => x.mask === n.mask && x.index === n.index));
    const names = comparisonNotes(n, 'name');
    assert.ok(names.every(x => x.midi % 12 === n.midi % 12));
    assert.equal(names.find(x => x.system === system), n);
    assert.ok(matchNote(n, 'german', 'shape'));
    assert.ok(matchNote(n, 'german', 'name'));
  }
});

test('네 악기가 함께 낼 수 있는 실음은 C5부터 F5까지이다', () => {
  const overlap = getNotes('soprano').filter(n =>
    systems.every(system => getNotes(system).some(other => other.midi === n.midi)));
  assert.deepEqual(overlap.map(n => n.midi), commonPitches);
  for (const n of overlap) assert.ok(comparisonNotes(n, 'pitch').every(v => v.frequency === n.frequency));
  assert.deepEqual(comparisonNotes(overlap[0], 'pitch').map(n => n.id), ['c4','c5','c5','c5']);
});

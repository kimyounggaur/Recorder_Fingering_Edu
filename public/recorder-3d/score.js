// 곡의 계산: 곡 읽기, 어려운 곳, 숨 자리, 재생 계획, 안내 문장.
// 화면과 소리와 3D를 모르는 함수만 둔다. 검사(scripts/)도 이 파일을 쓴다.
import {byIndex} from './match.js';

export const SPEEDS = [0.5, 0.7, 1];  // 빠르기
export const GUIDE = 0.45;            // 따라 연주에서 길잡이 소리의 크기
export const ONE_BREATH = 6;          // 한 줄이 이보다 길면(초) 마디마다 숨을 쉰다
const SPOT_BEATS = 2;                 // 어려운 곳에서 한 음의 박 수
const HARD = 3;                       // 이 점수부터 어려운 곳으로 친다
const SOLFEGE = ['도', '도♯', '레', '레♯', '미', '파', '파♯', '솔', '솔♯', '라', '라♯', '시'];

/**
 * 곡 읽기: 적힌 계이름 → 도에서의 반음 수 → 운지 단계 → 고른 악기의 음(music.js).
 * notes[{note, beat(처음부터의 박), dur, line, bar, index}], lines[[처음, 끝 다음]], bars[마디마다 박의 합], beats, key(악기에서 부르는 조)
 */
export function readSong(song, system) {
  const list = [], lines = [], bars = [];
  let beat = 0;
  song.lines.forEach((text, line) => {
    const from = list.length;
    for (const barText of text.split('|')) {
      let sum = 0;
      for (const token of barText.trim().split(/\s+/)) {
        const [raw, len] = token.split(':');
        let name = raw, octave = 0;
        while (name.startsWith('낮은')) { octave -= 12; name = name.slice(2); }
        while (name.startsWith('높은')) { octave += 12; name = name.slice(2); }
        const degree = SOLFEGE.indexOf(name), dur = len === undefined ? 1 : Number(len);
        if (degree < 0 || !(dur > 0)) throw new Error(`${song.title}: 읽을 수 없는 음이에요 (${token})`);
        const note = byIndex(system, song.tonic + degree + octave);
        if (!note) throw new Error(`${song.title}: 이 악기에 없는 운지예요 (${token})`);
        list.push({note, beat, dur, line, bar: bars.length, index: list.length});
        beat += dur;
        sum += dur;
      }
      bars.push(sum);
    }
    lines.push([from, list.length]);
  });
  const tonic = byIndex(system, song.tonic).letter.slice(0, -1);
  return {notes: list, lines, bars, beats: beat, key: {C: '다장조', F: '바장조', G: '사장조'}[tonic] ?? tonic};
}
/** 곡이 쓰는 음(낮은 음부터) */
export const notesOf = read => [...new Set(read.notes.map(x => x.note))].sort((a, b) => a.index - b.index);

/* 손가락과 어려운 곳 */
/** a에서 b로 갈 때 떼는 구멍과 막는 구멍의 번호 */
export function moves(a, b) {
  const lift = [], press = [];
  for (let i = 0; i < 8; i++) if (a.mask[i] !== b.mask[i]) (b.mask[i] === '1' ? press : lift).push(i);
  return {lift, press};
}
/** 어려움: 움직이는 손가락마다 1점, 떼기와 막기가 엇갈리면 1점, 뒤쪽 엄지가 움직이면 1점 */
export function hardness(a, b) {
  const {lift, press} = moves(a, b), all = [...lift, ...press];
  return all.length + (lift.length && press.length ? 1 : 0) + (all.includes(0) ? 1 : 0);
}
export const pairKey = (a, b) => [a.index, b.index].sort((x, y) => x - y).join('|');
/** 3점 이상인 짝을 어려운 순, 자주 나오는 순, 먼저 나오는 순으로 많아야 most개. 방향만 다른 짝은 하나로 치고 먼저 나오는 방향으로 적는다 */
export function hardSpots(read, most = 3) {
  const found = new Map();
  for (let i = 1; i < read.notes.length; i++) {
    const a = read.notes[i - 1].note, b = read.notes[i].note, score = hardness(a, b);
    if (score < HARD) continue;
    const key = pairKey(a, b), seen = found.get(key);
    if (seen) seen.times++;
    else found.set(key, {a, b, key, score, times: 1, at: i});
  }
  return [...found.values()].sort((x, y) => y.score - x.score || y.times - x.times || x.at - y.at).slice(0, most);
}

/* 숨 자리 */
/** 다 불고 나서 숨을 쉴 음의 차례(index). 줄 끝마다 쉬고, 한 줄이 ONE_BREATH초보다 길면 줄 안의 마디 끝에서도 쉰다. beat: 한 박(초). 곡의 마지막 음은 뺀다 */
export function breathsOf(read, beat) {
  const out = new Set();
  read.notes.forEach((x, i) => {
    const next = read.notes[i + 1];
    if (!next) return;
    const [from, to] = read.lines[x.line], first = read.notes[from], last = read.notes[to - 1];
    const long = (last.beat + last.dur - first.beat) * beat > ONE_BREATH;
    if (next.line !== x.line || (long && next.bar !== x.bar)) out.add(i);
  });
  return out;
}

/* 재생 계획 */
/**
 * 어려운 곳이면 두 음을 두 박씩(멈출 때까지), 줄 되풀이면 지금 줄(멈출 때까지), 아니면 지금 음부터 끝까지(한 번).
 * list[{note, at(이 재생의 처음부터의 박), dur, breath(불고 나서 숨), index?}], beats(한 바퀴의 박), cycle(되풀이하는가), first(화면이 가 있을 음)
 */
export function playPlan(read, {index = 0, loop = false, spot = null, beat = 1} = {}) {
  if (spot) return {list: [spot.a, spot.b].map((note, k) => ({note, at: k * SPOT_BEATS, dur: SPOT_BEATS, breath: k === 1})), beats: 2 * SPOT_BEATS, cycle: true, first: index};
  const {notes: list, lines} = read, breaths = breathsOf(read, beat);
  let from = index, to = list.length;
  if (loop) [from, to] = lines[list[index].line];
  else if (from >= list.length - 1) from = 0; // 마지막 음에 있으면 처음부터
  const start = list[from].beat, last = list[to - 1];
  return {
    list: list.slice(from, to).map(x => ({note: x.note, at: x.beat - start, dur: x.dur, breath: breaths.has(x.index) || (loop && x === last), index: x.index})),
    beats: last.beat + last.dur - start, cycle: loop, first: from,
  };
}
/** 계획의 n째 음(0부터, 되풀이하면 끝없이 이어진다). 끝났으면 null. at은 늘 첫 음에서 센 박이라 되풀이해도 어긋남이 쌓이지 않는다 */
export function strokeAt(plan, n) {
  const size = plan.list.length;
  if (n < 0 || (!plan.cycle && n >= size)) return null;
  const x = plan.list[n % size];
  return {...x, n, at: Math.floor(n / size) * plan.beats + x.at, end: !plan.cycle && n === size - 1};
}
export const secondsPerBeat = (bpm, speed) => 60 / (bpm * speed);

/* 안내 문장. 앱의 말투(~해요)와 구멍 번호를 그대로 쓴다 */
const batchim = word => {
  const text = word.replace('♯', '샵').replace('♭', '플랫');
  return (text.charCodeAt(text.length - 1) - 0xac00) % 28 > 0;
};
const join = (word, yes, no) => word + (batchim(word) ? yes : no);
/** 1·2번, 네 개부터 이어지면 4~7번 */
const numbers = list => (list.length > 3 && list.at(-1) - list[0] === list.length - 1 ? `${list[0]}~${list.at(-1)}` : list.join('·')) + '번';
/** 구멍과 키를 부르는 말들. 테너와 베이스의 키는 따로 부른다 */
function parts(note, list) {
  const key = i => note.keyHoles.includes(i), holes = list.filter(i => i && !key(i)), keys = list.filter(i => key(i) && i !== 7);
  return {
    holes: [list.includes(0) && '뒤쪽 엄지', holes.length && numbers(holes)].filter(Boolean),
    keys: [keys.length && `${numbers(keys)} 키`, list.includes(7) && key(7) && '7번 두 키'].filter(Boolean),
  };
}
const phrase = words => join(words.reduce((a, b) => join(a, '과 ', '와 ') + b), '을 ', '를 ');
/** 손이 할 일 한 문장 */
export function moveText(a, b) {
  const {lift, press} = moves(a, b), up = parts(b, lift), down = parts(b, press), all = [...up.holes, ...up.keys], steps = [];
  if (all.length) steps.push([phrase(all) + '떼', '고', '요']);
  if (down.holes.length) steps.push([phrase(down.holes) + '막', '고', '아요']);
  if (down.keys.length) steps.push([phrase(down.keys) + '눌', '', '러요']);
  return steps.map(([stem, and, end], i) => stem + (i < steps.length - 1 ? and : end)).join(' ') + '.';
}
/** 다음 음을 알리는 글. breath: 넘어가기 전에 숨을 쉰다 */
export function preview(note, next, breath = false) {
  if (!next) return '마지막 음이에요.';
  const start = breath ? '숨 쉬고 ' : '', name = join(next.name, '이에요', '예요');
  if (note === next) return `${start}다음도 ${name}. 손은 그대로 두고 혀로 ‘두’ 해요.`;
  return `${start}다음은 ${name}. ${moveText(note, next)}`;
}
export const countText = first => `곧 시작해요. 첫 음은 ${join(first.name, '이에요', '예요')}. ${first.tip}`;
export function spotIntro({a, b}) {
  const {lift, press} = moves(a, b);
  return `${join(a.name, '과', '와')} ${join(b.name, '을', '를')} 두 박씩 오가요. ${lift.length && press.length ? '떼는 손가락과 막는 손가락이 엇갈려요.' : `손가락 ${lift.length + press.length}개를 함께 움직여요.`}`;
}
/** 짝의 단추에 적는 움직이는 구멍: 엄지·1·2번, 4~7번 */
export function spotText({a, b}) {
  const {lift, press} = moves(a, b), all = [...lift, ...press].sort(), rest = all.filter(Boolean);
  return [all.includes(0) && '엄지', rest.length && numbers(rest)].filter(Boolean).join('·');
}
export function finished(speed) {
  const next = SPEEDS[SPEEDS.indexOf(speed) + 1];
  return next ? `끝까지 했어요. 다음에는 ${Math.round(next * 100)}%로 해 보세요.` : '제 빠르기로 끝까지 했어요.';
}

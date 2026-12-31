// '곡 연습' 화면: 듣기, 한 음씩, 어려운 곳, 따라 연주.
// 박과 소리는 beat.js와 tones.js가, 두 손은 pilot.js가 맡고, 여기서는 고르기, 글, 계이름 줄, 구멍 지도의 표시, 단추를 맡는다.
import {SONGS} from './songs.js';
import {family, labels} from './match.js';
import {SPEEDS, GUIDE, readSong, moves, hardSpots, pairKey, breathsOf, playPlan, secondsPerBeat, preview, countText, spotIntro, spotText, finished} from './score.js';
import {makeTones} from './tones.js';
import {makeBeat} from './beat.js';
import {makePilot} from './pilot.js';

const LISTEN = 0, ONE = 1, SPOT = 2, ALONG = 3;
const WALKS = ['듣기', '한 음씩', '어려운 곳', '따라 연주'];
const ONE_SEC = 1.4;    // 한 음씩에서 소리를 내는 길이(초)
const ONE_MOVE = 750;   // 한 음씩에서 손이 옮겨 가는 때(ms). 운지 배우기와 같다
const $ = id => document.getElementById('rc-' + id);
const pressed = (el, yes) => el.setAttribute('aria-pressed', String(yes));
const icon = stop => `<svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="${stop ? 'M3 3h14v14H3Z' : 'M4 2L18 10L4 18Z'}"/></svg>`;

/** viewer: 3D 화면(viewer.js), updateStaff(음), updateMap(음): app.js가 큰 계이름과 오선, 구멍 지도를 그리는 함수 */
export function makeSongs({viewer, updateStaff, updateMap}) {
  const app = document.querySelector('.rc-app'), box = document.querySelector('.rc-song');
  let on = false, run = false, system = '', songs = [], pick = 0, walk = LISTEN, at = 0, spot = 0, loop = false;
  let note = null, next = null, painted = null, warmed = '', lit = 0, text = '', drawn = '', buttons = '', lock = null, seq = 0;
  const speed = [0.7, 0.5, 0.5, 0.5]; // 걸음마다의 빠르기
  const pilot = makePilot({viewer, calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches});
  const tones = makeTones();
  const beat = makeBeat({tones, hand: pilot});
  const song = () => songs[pick], list = () => song().read.notes, here = () => list()[at];
  const beatSec = () => secondsPerBeat(song().bpm, speed[walk]);

  $('walks').innerHTML = WALKS.map((name, i) => `<button type="button" data-walk="${i}">${name}</button>`).join('');

  /** 고른 악기의 음으로 곡을 다시 읽는다. 읽을 수 없는 곡은 목록에서 뺀다 */
  function load(value) {
    const id = songs[pick]?.id;
    system = value;
    songs = [];
    for (const s of SONGS) {
      try {
        const read = readSong(s, system);
        songs.push({...s, read, spots: hardSpots(read)});
      } catch (error) { console.error(error.message); }
    }
    pick = Math.max(0, songs.findIndex(s => s.id === id));
    spot = Math.min(spot, Math.max(0, song().spots.length - 1));
    drawn = '';
    $('song-pick').innerHTML = songs.map((s, i) => `<option value="${i}">${s.title}</option>`).join('');
  }

  /* 열고 닫기: app.js의 render()가 부른다 */
  function show(value, {view} = {}) {
    if (value !== system) load(value);
    on = true;
    painted = null;
    pilot.forget(); // 다른 화면이 손을 움직였을 수 있다
    if (view) viewer.setCamera(view);
    ready();
  }
  function leave() {
    if (!on) return;
    halt();
    on = false;
  }
  /** 3D를 열 수 없는 기기에서는 음마다 그림이 바뀐다. 처음 나올 때 늦지 않게 미리 받아 둔다 */
  function warmPictures() {
    if (!viewer.failed || warmed === system || globalThis.__recorderPoses) return;
    warmed = system;
    for (const id of new Set(songs.flatMap(s => s.read.notes.map(x => x.note.id)))) new Image().src = new URL(`./poses/${system}/${id}.webp`, import.meta.url).href;
  }

  /* 멈추기 */
  function rest() {
    run = false;
    lit = 0;
    $('count').textContent = '';
    app.classList.remove('is-playing');
    $('song-tip').setAttribute('aria-live', 'polite');
    lock?.release().catch(() => {});
    lock = null;
  }
  function halt() {
    seq++;
    beat.stop();
    tones.hush();
    pilot.stop();
    rest();
  }
  /** 화면이 가려질 때 */
  function pause() {
    if (!on) return;
    if (run) ready();
    else halt();
  }

  /* 멈춰 있는 화면 */
  const tip = () => preview(note, next, breaths().has(at));
  function breaths() {
    const {read} = song(), out = breathsOf(read, beatSec());
    if (loop && walk !== ONE) out.add(read.lines[here().line][1] - 1); // 줄을 되풀이하면 줄 끝에서도 쉰다
    return out;
  }
  function aim() {
    const s = song().spots[spot];
    note = walk === SPOT && s ? s.a : here().note;
    next = walk === SPOT && s ? s.b : list()[at + 1]?.note ?? null;
  }
  function ready(said = '') {
    halt();
    aim();
    warmPictures();
    const s = song().spots[spot];
    text = said || [
      `원곡: ${song().origin}. ${song().read.key}예요.`,
      tip(),
      s ? spotIntro(s) : '이 곡에는 따로 연습할 어려운 곳이 없어요.',
      `예비 박 ${song().beats}번 뒤에 시작해요. 리코더로 함께 불어 보세요. 앱의 소리는 작게 나요.`,
    ][walk];
    pilot.hold(note, next);
    paint();
  }
  function go(to, index = at) { walk = to; at = index; ready(); }
  function open(i) {
    pick = i;
    at = spot = 0;
    walk = LISTEN;
    ready();
  }
  function line(d) {
    const to = song().read.lines[here().line + d];
    if (walk !== SPOT && to) go(walk, to[0]);
  }

  /* 이어서 연주 */
  /** soon: 예비 박 없이(연주하는 동안 빠르기나 줄 되풀이를 바꾼 때) */
  function play(soon = false) {
    if (walk === SPOT && !song().spots[spot]) return;
    halt();
    const mine = seq, sounding = tones.wake(), plan = playPlan(song().read, {index: at, loop, spot: walk === SPOT ? song().spots[spot] : null, beat: beatSec()});
    const count = walk === ALONG && !soon ? song().beats : 0;
    run = true;
    if (walk !== SPOT) at = plan.first;
    aim();
    pilot.hold(note, next);
    text = '곧 시작해요.';
    app.classList.add('is-playing');
    $('song-tip').setAttribute('aria-live', 'off'); // 연주하는 동안에는 음마다 읽지 않는다
    paint();
    beat.start(plan, {
      beat: beatSec(), count, loud: walk === ALONG ? GUIDE : 1,
      onStart() {
        if (count) text = countText(note);
        if (!sounding) text = '이 기기에서는 소리를 낼 수 없어요. 손과 글을 보며 따라 하세요.';
        paint();
      },
      onNote(q, after) {
        if (q.index !== undefined) at = q.index;
        note = q.note;
        next = after?.note ?? null;
        lit = 1;
        text = preview(note, next, q.breath);
        paint();
      },
      onCount(n) { $('count').textContent = n || ''; },
      onLit(n) { lit = n; dots(); },
      onEnd() {
        rest();
        text = walk === ALONG ? finished(speed[ALONG]) : '끝까지 들었어요.';
        paint();
      },
      onStuck() { ready('소리가 멎어서 연습도 멈췄어요. 다시 눌러 주세요.'); },
    });
    navigator.wakeLock?.request('screen').then(l => { // 연주하는 동안 화면이 꺼지지 않게 부탁한다
      if (mine === seq && run) lock = l;
      else l.release();
    }).catch(() => {});
  }
  function again() {
    if (run) play(true);
    else ready();
  }

  /* 한 음씩 */
  function sing(from = null) {
    halt();
    tones.wake();
    aim();
    const mine = seq;
    text = tip();
    paint();
    pilot.travel(from ?? note, note, ONE_MOVE, () => {
      pilot.hold(note, next);
      if (mine === seq && tones.live) tones.play({note, sec: ONE_SEC}, tones.time + 0.05);
    });
  }
  function turn(d) {
    const from = here().note, to = at + d >= list().length ? 0 : at + d;
    if (to < 0) return;
    at = to;
    sing(from);
  }

  /* 화면 */
  function paint() {
    if (!on) return;
    const {lines} = song().read, l = here().line;
    $('song-pick').value = String(pick);
    $('song-name').textContent = song().title;
    $('song-key').textContent = song().read.key;
    $('song-kit').value = family(system);
    $('song-kit-name').textContent = labels[system];
    $('song-line').textContent = walk === SPOT ? '' : `${l + 1} / ${lines.length}줄`;
    $('song-prev').disabled = walk === SPOT || !l;
    $('song-next').disabled = walk === SPOT || l === lines.length - 1;
    $('song-tip').textContent = text;
    if (note !== painted) { painted = note; updateStaff(note); updateMap(note); }
    mark();
    for (const b of $('walks').children) pressed(b, Number(b.dataset.walk) === walk);
    strip();
    acts();
  }
  /** 구멍 지도에 다음에 뗄 곳(파랑)과 막을 곳(주황)을 표시한다. 3D의 고리와 같은 색이고, 앞에서 안 보이는 뒤쪽 엄지도 여기서 보인다 */
  function mark() {
    const {lift, press} = next ? moves(note, next) : {lift: [], press: []};
    $('map').querySelectorAll('.rc-hole').forEach((el, i) => {
      el.classList.toggle('will-lift', lift.includes(i));
      el.classList.toggle('will-press', press.includes(i));
    });
  }
  function acts() {
    const b = (act, label, {main = false, sign = '', on: yes} = {}) => `<button type="button" data-act="${act}"${main ? ' class="rc-solid"' : ''}${yes === undefined ? '' : ` aria-pressed="${yes}"`}>${sign}<span>${label}</span></button>`;
    const html = walk === ONE
      ? b('back', '이전 음') + b('sing', '다시 듣기') + b('turn', at === list().length - 1 ? '처음으로' : '다음 음', {main: true})
      : (run ? b('halt', '멈추기', {main: true, sign: icon(true)}) : b('play', ['듣기', '', '되풀이', '시작'][walk], {main: true, sign: icon(false)}))
        + b('speed', `빠르기 ${Math.round(speed[walk] * 100)}%`) + (walk === SPOT ? '' : b('loop', '줄 되풀이', {on: loop}));
    if (buttons === html) return; // 같은 단추이면 다시 만들지 않는다. 누르는 도중에 바뀌면 눌리지 않는다
    const el = $('acts'), focus = el.contains(document.activeElement) ? document.activeElement.dataset.act : '';
    el.innerHTML = buttons = html;
    if (focus) (el.querySelector(`[data-act="${focus}"]`) ?? el.querySelector('.rc-solid')).focus({preventScroll: true});
  }
  /** 계이름 줄. 줄이나 숨 자리가 바뀔 때만 새로 만들고, 그 밖에는 칸의 표시만 옮긴다 */
  function strip() {
    const el = $('strip'), {read, spots, id} = song(), [from, to] = read.lines[here().line], rests = breaths();
    const key = [system, id, walk === SPOT, from, [...rests].filter(i => i >= from && i < to)].join('/');
    if (key !== drawn) {
      drawn = key;
      el.classList.toggle('is-spots', walk === SPOT);
      if (walk === SPOT) {
        el.style.gridTemplateColumns = `repeat(${Math.max(1, spots.length)},minmax(0,1fr))`;
        el.innerHTML = spots.map((s, i) => `<li><button type="button" data-spot="${i}">${s.a.name} ↔ ${s.b.name}<small>${spotText(s)}</small></button></li>`).join('');
      } else {
        const cells = read.notes.slice(from, to), hard = new Set(spots.map(s => s.key));
        el.style.gridTemplateColumns = cells.map(x => `minmax(0,${x.dur + 0.6}fr)`).join(' ');
        el.innerHTML = cells.map((x, i) => {
          const before = cells[i - 1], bar = before && before.bar !== x.bar, tough = before && hard.has(pairKey(before.note, x.note)), high = x.note.name.includes(' '), sol = x.note.name.split(' ').at(-1);
          const say = [`${x.note.name} ${x.note.letter}`, `${x.dur}박`, tough && '어려운 곳', rests.has(x.index) && '불고 나서 숨 쉬기'].filter(Boolean).join(', ');
          return `<li class="${[bar && 'is-bar', tough && 'is-hard', x.dur < 1 && 'is-thin', rests.has(x.index) && 'is-breath'].filter(Boolean).join(' ')}" aria-label="${say}"><small>${high ? '높은' : ''}</small><b>${sol}</b><small>${x.note.letter}</small>${x.dur >= 2 ? `<span class="rc-beats">${'<i></i>'.repeat(x.dur)}</span>` : ''}</li>`;
        }).join('');
      }
    }
    if (walk === SPOT) { el.querySelectorAll('button').forEach((b, i) => pressed(b, i === spot)); return; }
    [...el.children].forEach((li, i) => {
      const d = i - (at - from);
      li.dataset.s = d === 0 ? 'now' : d < 0 && run ? 'done' : d === 1 ? 'next' : '';
      if (d === 0) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
    dots();
  }
  /** 두 박 이상인 음: 지나간 박만큼 점을 채운다 */
  function dots() {
    const now = at - song().read.lines[here().line][0];
    [...$('strip').children].forEach((li, i) => li.querySelectorAll('.rc-beats i').forEach((dot, k) => dot.classList.toggle('is-lit', i === now && k < lit)));
  }

  /* 누르기 */
  const actions = {
    play: () => play(), halt: () => ready(), turn: () => turn(1), back: () => turn(-1), sing: () => sing(),
    loop() { loop = !loop; again(); },
    speed() { speed[walk] = SPEEDS[(SPEEDS.indexOf(speed[walk]) + 1) % SPEEDS.length]; again(); },
    main() { actions[walk === ONE ? 'turn' : run ? 'halt' : 'play'](); },
  };
  $('song-pick').onchange = event => { open(Number(event.target.value)); event.target.blur(); };
  // 휴대폰에서는 3D를 크게 보이려고 악기 단추 줄 대신 이 작은 고르기를 보여 준다. 하는 일은 악기 단추와 같다
  $('song-kit').onchange = event => { document.querySelector(`[data-instrument="${event.target.value}"]`).click(); event.target.blur(); };
  $('song-prev').onclick = () => line(-1);
  $('song-next').onclick = () => line(1);
  box.addEventListener('click', event => {
    const b = event.target.closest('button');
    if (!b) return;
    const {walk: to, act, spot: chosen} = b.dataset;
    if (to) go(Number(to));
    else if (act) actions[act]();
    else if (chosen) {
      const was = run;
      spot = Number(chosen);
      ready();
      if (was) play();
    }
  });
  /** 곡 연습의 단축키. 숫자 곡 고르기, Space 큰 단추, ← → 앞뒤 줄(한 음씩에서는 앞뒤 음), Esc 멈추기. 멈출 것이 있었으면 true */
  function key(event) {
    if (event.key === 'Escape') {
      if (!run) return false;
      ready();
      return true;
    }
    if (event.key === ' ') {
      if (event.target.matches('button:focus-visible')) return true; // 키보드로 고른 단추가 스스로 눌린다
      event.preventDefault();
      if (!event.repeat) actions.main();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const d = event.key === 'ArrowLeft' ? -1 : 1;
      if (walk === ONE) turn(d);
      else line(d);
    } else if (/^[1-9]$/.test(event.key) && songs[event.key - 1] && !event.repeat) open(event.key - 1);
    return true;
  }
  return {show, leave, pause, key};
}

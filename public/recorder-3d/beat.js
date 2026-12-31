// 박자: 재생 계획(score.js의 playPlan)을 소리판의 시계에 맞춰 흘린다.
// 0.025초마다 시계를 보고 곧 날 소리를 미리 맡긴다. 손과 글은 화면을 그릴 때마다 같은 시계를 읽어 따라간다.
// 화면 타이머로 음을 하나씩 내면 3D를 그리느라 바쁠 때마다 박이 밀린다. 여기서는 때를 모두 첫 음에서 세므로 밀림이 쌓이지 않는다.
import {strokeAt} from './score.js';

export const START = 0.35;  // 누른 뒤 첫 박까지의 틈(초)
export const AHEAD = 0.4;   // 소리를 이만큼 앞까지 미리 맡긴다(초). 화면이 이보다 짧게 멎으면 소리는 밀리지 않는다
const TICK = 25;            // 시계를 보는 틈(ms)
const WAIT = 1000;          // 소리판이 열리기를, 또는 다시 흐르기를 기다리는 가장 긴 때(ms)
const pause = ms => new Promise(done => setTimeout(done, ms));

/** tones: 소리(tones.js), hand: 두 손(pilot.js) */
export function makeBeat({tones, hand}) {
  let run = null, turn = 0;
  function end() {
    clearInterval(run.timer);
    cancelAnimationFrame(run.frame);
    run = null;
    turn++;
  }
  function stop() {
    turn++;
    if (!run) return;
    end();
    tones.hush();
  }
  /** n째 음과 그 때(time, 첫 박에서 센 초), 길이(sec) */
  const stroke = (r, n) => { const q = strokeAt(r.plan, n); return q && {...q, time: q.at * r.beat, sec: q.dur * r.beat}; };

  /**
   * plan: 재생 계획, beat: 한 박(초), count: 예비 박의 수, loud: 소리의 크기
   * onStart(): 곧 시작한다, onNote(지금 음, 다음 음), onCount(몇째 예비 박, 끝나면 0), onLit(지금 음에서 몇째 박), onEnd(), onStuck(): 소리판이 멎었다
   */
  async function start(plan, options) {
    stop();
    const mine = turn, open = tones.wake();
    const r = run = {plan, count: 0, loud: 1, ...options, click: 0, book: 0, show: -1, lit: 0, said: 0, timer: 0, frame: 0};
    const until = performance.now() + WAIT;
    while (open && mine === turn && !tones.live && performance.now() < until) await pause(20);
    if (mine !== turn) return; // 기다리는 사이에 멈추거나 다른 것을 시작했다
    r.sound = open && tones.live;
    r.now = r.sound ? () => tones.time : () => performance.now() / 1000; // 소리판을 열 수 없으면 화면의 시계로 소리 없이 간다
    r.seen = r.now();
    r.seenAt = performance.now();
    r.t0 = r.seen + START + r.count * r.beat;
    r.timer = setInterval(book, TICK);
    r.onStart?.();
    book();
    if (run === r) r.frame = requestAnimationFrame(look);
  }

  /** 소리: 곧 날 딱 소리와 음을 미리 맡긴다. 화면이 바빠도 소리는 맡긴 때에 난다. 이미 0.1초 넘게 늦은 음은 건너뛴다 */
  function book() {
    const r = run, now = r.now(), at = performance.now();
    if (now !== r.seen) { r.seen = now; r.seenAt = at; } // 전화가 오거나 해서 소리판이 멎은 때
    else if (at - r.seenAt > WAIT) { stop(); r.onStuck(); return; }
    if (!r.sound) return;
    for (; r.click < r.count; r.click++) {
      const t = r.t0 - (r.count - r.click) * r.beat;
      if (t >= now + AHEAD) break;
      tones.click(Math.max(t, now), r.click === 0);
    }
    for (let q; (q = stroke(r, r.book)) && r.t0 + q.time < now + AHEAD; r.book++) {
      if (r.t0 + q.time > now - 0.1) tones.play(q, r.t0 + q.time, r.loud);
    }
  }

  /** 화면: 귀에 닿는 소리의 때에 맞춰 손을 두고, 예비 박의 수와 음이 난 순간과 지나간 박을 알린다 */
  function look() {
    const r = run;
    if (!r) return;
    const t = r.now() - (r.sound ? tones.late : 0) - r.t0;
    if (r.count) {
      const b = Math.floor(t / r.beat + 1e-6) + r.count + 1, said = b > 0 && b <= r.count ? b : 0;
      if (said !== r.said) { r.said = said; r.onCount(said); }
    }
    let moved = false;
    for (let q; (q = stroke(r, r.show + 1)) && t >= q.time - 1e-6;) { r.show++; moved = true; }
    if (moved) {
      r.lit = 0;
      r.onNote(stroke(r, r.show), stroke(r, r.show + 1));
      if (run !== r) return;
    }
    if (!r.plan.cycle && t >= r.plan.beats * r.beat) { end(); r.onEnd(); return; }
    hand.follow(Math.max(0, r.show), t, n => stroke(r, n));
    if (r.show >= 0) {
      const lit = Math.floor((t - stroke(r, r.show).time) / r.beat + 1e-6) + 1;
      if (lit !== r.lit) { r.lit = lit; r.onLit(lit); }
    }
    r.frame = requestAnimationFrame(look);
  }
  return {start, stop, get on() { return Boolean(run); }};
}

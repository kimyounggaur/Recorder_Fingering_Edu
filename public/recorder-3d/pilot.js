// 두 손을 소리의 시계에 맞춘다. 3D 엔진은 고치지 않고, '동작 연습'이 쓰는 viewer.display()와 viewer.seek()로
// 두 음 사이의 어디쯤에 손이 있을지를 화면을 그릴 때마다 정한다. 그래서 화면이 느려도 어긋남이 쌓이지 않는다.
import {moves} from './score.js';

export const MOVE = 0.24;                             // 손가락이 옮겨 가는 데 쓰는 때(초). 짧은 음에서는 음 길이의 절반
export const LAND = 0.85, LIFT = 0.2, SWAP = 0.7;     // 길의 어디에서 소리가 바뀌는가. 막는 손끝은 길의 0.85에서 구멍에 닿고, 떼는 손끝은 0.15에서 떨어진다

/** a에서 b로 가는 움직임이 b의 박에서 얼마나 먼저 떠나고(lead) 얼마 동안 가는가(time). short: 두 음 가운데 짧은 쪽의 길이(초) */
export function moveOf(a, b, short) {
  const {lift, press} = moves(a, b), time = Math.min(MOVE, short / 2);
  return {time, lead: time * (press.length ? lift.length ? SWAP : LAND : LIFT)};
}

/** viewer: viewer.js, calm(): 움직임 줄이기 */
export function makePilot({viewer, calm}) {
  let from = null, to = null, place = -1, walk = 0;
  /** 손을 a와 b 사이의 u(0~1)에 둔다. 바뀔 구멍의 고리는 a → b의 것이 보인다 */
  function put(a, b, u) {
    const at = calm() ? Math.round(u) : u;
    if (a !== from || b !== to) {
      from = a; to = b; place = at;
      viewer.display({system: a.system, note: a, hidden: false, slow: false, pair: [a, b], progress: at});
    } else if (at !== place) { place = at; viewer.seek(at); }
  }
  /** 지금 음을 짚고, 다음에 바뀔 구멍을 고리로 보여 준다. 다음 음이 없으면 고리도 없다 */
  function hold(note, next) { stop(); put(note, next ?? note, 0); }
  /**
   * 귀에 닿는 소리의 때(t, 첫 박에서 센 초)에 맞춰 손을 둔다.
   * n: 지금 나는 음의 차례(첫 박 전이면 0), stroke(n): 그 음 {note, time(첫 박에서 센 초), sec} 또는 null
   */
  function follow(n, t, stroke) {
    const now = stroke(n), before = stroke(n - 1), next = stroke(n + 1);
    if (before) { // 앞 음에서 오는 움직임이 아직 끝나지 않았으면 마저 간다
      const m = moveOf(before.note, now.note, Math.min(before.sec, now.sec)), u = (t - now.time + m.lead) / m.time;
      if (u < 1) return put(before.note, now.note, Math.max(0, u));
    }
    if (!next) return put(now.note, now.note, 0);
    const m = moveOf(now.note, next.note, Math.min(now.sec, next.sec));
    put(now.note, next.note, Math.min(1, Math.max(0, (t - next.time + m.lead) / m.time)));
  }
  /** 한 음씩: 천천히(ms) 옮겨 가고, 다 가면 done을 부른다 */
  function travel(a, b, ms, done) {
    stop();
    if (a === b || calm()) { put(b, b, 0); done(); return; }
    const since = performance.now(), step = now => {
      const u = Math.min(1, Math.max(0, (now - since) / ms));
      put(a, b, u);
      if (u < 1) walk = requestAnimationFrame(step);
      else { walk = 0; done(); }
    };
    put(a, b, 0);
    walk = requestAnimationFrame(step);
  }
  function stop() { cancelAnimationFrame(walk); walk = 0; }
  /** 다른 화면이 3D를 썼거나 악기가 바뀐 뒤: 다음에 꼭 다시 놓게 한다 */
  function forget() { stop(); from = to = null; }
  return {hold, follow, travel, stop, forget};
}

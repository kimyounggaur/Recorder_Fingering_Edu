// 곡의 소리: 앱의 합성음(audio.js)과 같은 배음과 숨소리로, 정한 때에 정한 길이만큼 낸다.
// audio.js의 playTone()은 누른 순간에 0.78초짜리 한 음만 낼 수 있어서 곡에는 쓰지 않는다. 음색 표와 소리판(AudioContext)은 함께 쓴다.
import {attackSeconds, breathLevel, fromDb, spectrum, soundboard} from './audio.js';

export const TONGUE = 0.04;   // 혀로 끊는 틈(초). 음과 음 사이에 소리가 비는 때
export const BREATH = 0.3;    // 숨 쉬는 틈(초). 짧은 음에서는 음의 30%까지만
const RELEASE = 0.04;         // 소리가 잦아드는 때(초)
const LEVEL = 0.146;          // audio.js와 같은 크기

const kitOf = note => (note.system === 'german' ? 'soprano' : note.system);
/** 음 하나의 때(초, 박이 떨어지는 순간에서 센다). 소리가 일어나는 데 걸리는 때의 절반만큼 먼저 시작한다 */
export function shapeOf({note, sec, breath = false}) {
  const attack = attackSeconds[kitOf(note)], gap = breath ? Math.min(BREATH, sec * 0.3) : TONGUE;
  const start = -attack / 2, stop = start + sec - gap;
  return {attack, start, stop, hold: Math.max(start + attack, stop - RELEASE)};
}

export function makeTones() {
  const playing = new Set();
  let board = null;
  function track(sources, out, start) {
    const voice = {sources, out, start};
    playing.add(voice);
    sources.at(-1).onended = () => { playing.delete(voice); out.disconnect(); };
  }
  return {
    /** 소리판을 깨운다. 사람이 누른 그 자리에서 불러야 휴대폰이 소리를 허락한다. 소리판이 없으면 false */
    wake() {
      try { board = soundboard(); } catch { return false; }
      if (board.context.state !== 'running') board.context.resume().catch(() => {});
      return true;
    },
    get live() { return board?.context.state === 'running'; },
    get time() { return board.context.currentTime; },
    /** 맡긴 소리가 귀에 닿기까지 늦는 때(초) */
    get late() { const v = board?.context.outputLatency; return v > 0 ? Math.min(v, 0.25) : 0.05; },

    /** 음 하나를 at(소리판의 시각)에 맡긴다. q: {note, sec(음의 길이, 초), breath} */
    play(q, at, loud = 1) {
      const {context: ctx, airBuffer} = board, {note} = q, kit = kitOf(note), noise = breathLevel[kit];
      const {attack, start, stop, hold} = shapeOf(q), begin = Math.max(ctx.currentTime, at + start), off = Math.max(begin + 0.02, at + stop), full = begin + attack;
      const [level, ...partials] = spectrum(kit, note.index), peak = LEVEL * fromDb(level) * loud, sources = [];
      const out = ctx.createGain(), upper = ctx.createGain();
      upper.gain.setValueAtTime(0, begin);
      upper.gain.linearRampToValueAtTime(1.25, begin + attack * 0.7);
      upper.gain.linearRampToValueAtTime(1, full + 0.05);
      upper.connect(out);
      [0, ...partials].forEach((dB, k) => {
        const hz = note.frequency * (k + 1);
        if (dB <= -45 || hz > 16000 || hz >= ctx.sampleRate / 2) return;
        const wave = ctx.createOscillator(), volume = ctx.createGain();
        wave.frequency.value = hz;
        volume.gain.value = fromDb(dB);
        wave.connect(volume).connect(k ? upper : out);
        sources.push(wave);
      });
      const air = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), blow = ctx.createGain();
      air.buffer = airBuffer;
      air.loop = true; // 숨소리 재료는 1초짜리라서, 되풀이하지 않으면 긴 음의 도중에 숨소리가 끊긴다
      filter.type = 'bandpass';
      filter.frequency.value = Math.min(3200, note.frequency * 3.5);
      filter.Q.value = 0.7;
      blow.gain.setValueAtTime(noise * 6, begin);
      blow.gain.exponentialRampToValueAtTime(noise, full + 0.03);
      air.connect(filter).connect(blow).connect(out);
      sources.push(air);
      out.gain.setValueAtTime(0, begin);
      out.gain.linearRampToValueAtTime(peak, full);
      out.gain.linearRampToValueAtTime(0.9 * peak, Math.max(full, at + hold));
      out.gain.linearRampToValueAtTime(0, off);
      out.connect(ctx.destination);
      for (const source of sources) { source.start(begin); source.stop(off + 0.01); }
      track(sources, out, begin);
    },

    /** 예비 박의 딱 소리. first: 첫 박 */
    click(at, first) {
      const {context: ctx} = board, wave = ctx.createOscillator(), out = ctx.createGain();
      wave.frequency.value = first ? 1800 : 1300;
      out.gain.setValueAtTime(0.0001, at);
      out.gain.exponentialRampToValueAtTime(0.16, at + 0.004);
      out.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
      wave.connect(out).connect(ctx.destination);
      wave.start(at);
      wave.stop(at + 0.09);
      track([wave], out, at);
    },

    /** 나고 있거나 맡겨 둔 소리를 모두 멈춘다 */
    hush() {
      for (const {sources, out, start} of playing) {
        const now = board.context.currentTime, soon = start > now;
        if (!soon) {
          out.gain.cancelScheduledValues(now);
          out.gain.setTargetAtTime(0, now, 0.015);
        }
        for (const source of sources) source.stop(soon ? now : now + 0.08);
      }
      playing.clear();
    },
  };
}

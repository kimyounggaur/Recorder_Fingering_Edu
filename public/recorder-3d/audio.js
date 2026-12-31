// Supplied toneTables.ts and recorderTimbre.ts, based on VCSL (CC0).
// Rows every four semitones from the lowest note. The first column gives
// fundamental gain in dB. Columns 2–12 are harmonic gains relative to it.
export const attackSeconds = { soprano: .030, alto: .036, tenor: .044, bass: .054 };
export const breathLevel = { soprano: .020, alto: .018, tenor: .015, bass: .013 };
const toneTables = {
  soprano: [
    [5.6, -23, -18, -38, -26, -34, -28, -38, -34, -39, -41, -46],
    [3.1, -23, -19, -30, -27, -34, -31, -39, -37, -43, -45, -46],
    [1.1, -40, -23, -35, -26, -37, -36, -41, -41, -45, -46, -46],
    [-0.4, -42, -28, -41, -33, -42, -42, -45, -45, -46, -46, -46],
    [-1.4, -29, -25, -38, -33, -41, -42, -43, -46, -46, -46, -46],
    [-1.9, -26, -22, -37, -38, -44, -45, -45, -46, -46, -46, -46],
    [-2.2, -29, -23, -36, -43, -44, -46, -46, -46, -46, -46, -46],
  ],
  alto: [
    [9.0, -25, -22, -41, -24, -31, -23, -30, -22, -30, -34, -38],
    [7.7, -26, -23, -34, -23, -31, -26, -36, -31, -38, -38, -42],
    [5.5, -28, -27, -32, -26, -36, -33, -38, -40, -43, -44, -43],
    [2.7, -35, -28, -39, -24, -43, -37, -42, -42, -45, -45, -45],
    [0.6, -35, -22, -36, -29, -40, -36, -43, -43, -46, -46, -46],
    [-0.8, -33, -20, -32, -30, -37, -40, -43, -46, -46, -46, -46],
    [-1.6, -29, -19, -27, -31, -36, -44, -44, -46, -46, -46, -46],
  ],
  tenor: [
    [4.1, -9, -6, -18, -12, -23, -22, -33, -24, -28, -37, -30],
    [6.9, -26, -11, -32, -17, -32, -21, -35, -27, -37, -36, -39],
    [8.3, -39, -20, -42, -24, -43, -24, -44, -33, -44, -40, -44],
    [5.9, -31, -19, -38, -26, -44, -34, -46, -39, -46, -46, -46],
    [3.2, -27, -21, -34, -31, -43, -42, -46, -45, -46, -46, -46],
    [1.1, -26, -26, -34, -35, -44, -45, -46, -46, -46, -46, -46],
    [-0.5, -29, -25, -33, -42, -42, -46, -46, -46, -46, -46, -46],
  ],
  bass: [
    [-0.7, 6, 2, -3, -14, -14, -20, -20, -12, -23, -23, -23],
    [6.9, -9, -7, -17, -19, -24, -20, -24, -23, -27, -28, -30],
    [9.9, -20, -16, -30, -22, -28, -21, -33, -28, -35, -34, -40],
    [8.7, -25, -15, -32, -23, -29, -26, -31, -36, -34, -40, -42],
    [7.9, -31, -23, -36, -29, -35, -35, -37, -41, -38, -41, -41],
    [5.6, -42, -23, -42, -39, -43, -44, -44, -44, -44, -44, -44],
    [2.7, -46, -28, -45, -42, -46, -46, -46, -46, -46, -46, -46],
  ],
};

let context, airBuffer, current;
let requestId = 0;
export const fromDb = dB => 10 ** (dB / 20);

export function spectrum(instrument, semitones) {
  const spectra = toneTables[instrument];
  const position = Math.max(0, Math.min(spectra.length - 1, semitones / 4));
  const i = Math.min(Math.floor(position), spectra.length - 2);
  return spectra[i].map((dB, k) => dB + (spectra[i + 1][k] - dB) * (position - i));
}

function makeAir(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

function start(ctx, { frequency, system, index }) {
  const instrument = system === 'german' ? 'soprano' : system;
  const attack = attackSeconds[instrument];
  const noise = breathLevel[instrument];
  const now = ctx.currentTime;
  const end = now + 0.78;
  const [level, ...partials] = spectrum(instrument, index);
  const peak = 0.146 * fromDb(level);
  const sources = [];
  const out = ctx.createGain();
  const upper = ctx.createGain();
  upper.gain.setValueAtTime(0, now);
  upper.gain.linearRampToValueAtTime(1.25, now + attack * .7);
  upper.gain.linearRampToValueAtTime(1, now + attack + .05);
  upper.connect(out);

  // Keep higher partials below the Nyquist frequency on each device.
  [0, ...partials].forEach((dB, k) => {
    const hz = frequency * (k + 1);
    if (dB <= -45 || hz > 16000 || hz >= ctx.sampleRate / 2) return;
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = hz;
    const volume = ctx.createGain();
    volume.gain.value = fromDb(dB);
    oscillator.connect(volume).connect(k ? upper : out);
    sources.push(oscillator);
  });

  const air = ctx.createBufferSource();
  air.buffer = airBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = Math.min(3200, frequency * 3.5);
  filter.Q.value = 0.7;
  const breath = ctx.createGain();
  breath.gain.setValueAtTime(noise * 6, now);
  breath.gain.exponentialRampToValueAtTime(noise, now + attack + .03);
  air.connect(filter).connect(breath).connect(out);
  sources.push(air);

  out.gain.setValueAtTime(0, now);
  out.gain.linearRampToValueAtTime(peak, now + attack);
  out.gain.linearRampToValueAtTime(0.9 * peak, end - 0.125);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  out.connect(ctx.destination);

  const voice = { ctx, sources, out, end };
  const finished = new Promise(resolve => {
    air.onended = () => {
      if (current === voice) current = null;
      out.disconnect();
      resolve();
    };
  });
  for (const source of sources) {
    source.start(now);
    source.stop(end);
  }
  current = voice;
  return finished;
}

/** Fade the previous sound and invalidate a pending resume on mobile. */
export function stopTone() {
  ++requestId;
  if (!current) return;
  const { ctx, sources, out, end } = current;
  current = null;
  const now = ctx.currentTime;
  if (ctx.state === 'closed' || end <= now) return;
  const stop = Math.min(now + 0.04, end);
  if (out.gain.cancelAndHoldAtTime) {
    out.gain.cancelAndHoldAtTime(now);
  } else {
    const value = out.gain.value;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(value, now);
  }
  out.gain.linearRampToValueAtTime(0, stop);
  for (const source of sources) source.stop(stop);
}

/** Shared with the song player (tones.js), so the page opens only one AudioContext. */
export function soundboard() {
  if (!context || context.state === 'closed') {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) throw new Error('이 기기에서는 소리를 들을 수 없어요.');
    context = new Audio();
    airBuffer = makeAir(context);
  }
  return { context, airBuffer };
}

/** Called by the listen button. Resolves at the end of the sound. */
export async function playTone(note) {
  stopTone();
  const request = requestId;
  soundboard();
  if (context.state !== 'running') await context.resume();
  if (request !== requestId) return;
  if (context.state !== 'running') throw new Error('소리를 다시 재생해 주세요.');
  return start(context, note);
}

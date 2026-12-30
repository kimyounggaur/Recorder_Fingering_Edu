// Source: four-recorder package, data/fingerings.ts and data/instrumentNotes.ts.
// The 8 mask positions are thumb, L1–3, R4–7. 1 = covered, 0 = open,
// h = vent the thumb, p = cover only the larger hole or press only the outer key.
// Each row is a fingering, not a fixed sounding pitch. The kits share row order.
const rows = [
  // id, German pose key, Baroque mask, guidance
  ['c4',  'do',       '11111111', '뒤쪽 엄지부터 7번까지 모두 막아요.'],
  ['cs4', 'doSharp',  '1111111p', '7번의 작은 구멍만 열고 나머지는 모두 막아요.'],
  ['d4',  're',       '11111110', '오른손 새끼손가락을 떼어 7번만 열어요.'],
  ['ds4', 'reSharp',  '111111p0', '0~5번을 막고, 6번은 큰 구멍만 막아요.'],
  ['e4',  'mi',       '11111100', '6번과 7번만 열어요.'],
  ['f4',  'fa',       '11111011', '5번만 열고 나머지는 모두 막아요.'],
  ['fs4', 'faSharp',  '11110110', '4번과 7번만 열어요.'],
  ['g4',  'sol',      '11110000', '왼손 엄지와 1·2·3번을 막아요.'],
  ['gs4', 'solSharp', '111011p0', '0·1·2·4·5번을 막고, 6번은 큰 구멍만 막아요.'],
  ['a4',  'la',       '11100000', '왼손 엄지와 1·2번만 막아요.'],
  ['as4', 'laSharp',  '11011000', '0·1·3·4번만 막아요.'],
  ['b4',  'si',       '11000000', '왼손 엄지와 검지로 0·1번만 막아요.'],
  ['c5',  'highDo',   '10100000', '왼손 엄지와 2번만 막아요.'],
  ['cs5', null,       '01100000', '뒤쪽 엄지를 떼고 1·2번만 막아요.'],
  ['d5',  'highRe',   '00100000', '뒤쪽 엄지를 떼고 2번만 막아요.'],
  ['ds5', null,       '00111110', '뒤쪽 엄지를 떼고 2~6번만 막아요.'],
  ['e5',  'highMi',   'h1111100', '엄지 구멍을 살짝 열고 1~5번을 막아요.'],
  ['f5',  'highFa',   'h1111010', '엄지 구멍을 살짝 열고 1·2·3·4·6번을 막아요.'],
  ['fs5', null,       'h1110100', '엄지 구멍을 살짝 열고 1·2·3·5번을 막아요.'],
  ['g5',  'highSol',  'h1110000', '엄지 구멍을 살짝 열고 1·2·3번을 막아요.'],
  ['gs5', null,       'h1101000', '엄지 구멍을 살짝 열고 1·2·4번을 막아요.'],
  ['a5',  null,       'h1100000', '엄지 구멍을 살짝 열고 1·2번을 막아요.'],
  ['as5', null,       'h1101110', '엄지 구멍을 살짝 열고 1·2·4·5·6번을 막아요.'],
  ['b5',  null,       'h1101100', '엄지 구멍을 살짝 열고 1·2·4·5번을 막아요.'],
  ['c6',  null,       'h1001100', '엄지 구멍을 살짝 열고 1·4·5번을 막아요.'],
];

const germanOverrides = {
  f4:  ['11111000', '5·6·7번만 열어요.'],
  fs4: ['11110111', '4번만 열고 나머지는 모두 막아요.'],
  f5:  ['h1111000', '엄지 구멍을 살짝 열고 1~4번을 막아요.'],
};

// Short instructions for the keyed instruments. Use the shared tip for all other rows.
const tenorTips = {
  0: '0~6번을 막고 7번 키 두 개를 함께 눌러요.',
  1: '0~6번을 막고 새끼손가락으로 바깥 키만 눌러요.',
  2: '0~6번을 막고 새끼손가락을 키에서 떼요.',
  3: '0~5번과 6번 큰 구멍만 막고 7번 키는 떼요.',
  4: '6번을 열고 7번 키에서 새끼손가락을 떼요.',
  5: '5번만 열고 7번 키 두 개를 함께 눌러요.',
  6: '4번을 열고 7번 키를 떼요. 나머지는 막아요.',
};
const bassTips = {
  0: '구멍을 모두 막고 3·4번 키와 7번 두 키를 눌러요.',
  1: '구멍을 막고 3·4번 키와 7번 바깥 키만 눌러요.',
  2: '구멍을 모두 막고 3·4번 키만 눌러요.',
  3: '3·4번 키를 눌러요. 0·1·2·5번과 6번 큰 구멍만 막아요.',
  4: '0·1·2·5번을 막고 3·4번 키를 눌러요.',
  5: '5번만 열고 3·4번 키와 7번 두 키를 눌러요.',
  6: '4·7번 키만 떼고 나머지를 모두 막아요.',
  7: '0·1·2번을 막고 3번 키를 눌러요.',
  8: '4번 키를 누르고 0·1·2·5번, 6번 큰 구멍만 막아요.',
  10: '0·1번을 막고 3·4번 키를 눌러요.',
  15: '2·5·6번을 막고 3·4번 키를 눌러요.',
  16: '엄지를 살짝 열고 1·2·5번을 막아요. 3·4번 키를 눌러요.',
  17: '엄지를 살짝 열고 1·2·6번을 막아요. 3·4번 키를 눌러요.',
  18: '엄지를 살짝 열고 1·2·5번을 막아요. 3번 키를 눌러요.',
  19: '엄지를 살짝 열고 1·2번을 막아요. 3번 키를 눌러요.',
  20: '엄지를 살짝 열고 1·2번을 막아요. 4번 키를 눌러요.',
  22: '엄지를 살짝 열고 1·2·5·6번을 막아요. 4번 키를 눌러요.',
  23: '엄지를 살짝 열고 1·2·5번을 막아요. 4번 키를 눌러요.',
  24: '엄지를 살짝 열고 1·5번을 막아요. 4번 키를 눌러요.',
};
const soprano = { lowest: 72, clef: 'treble8', keyHoles: [] };
const kits = {
  soprano, german: soprano,
  alto:  { lowest: 65, clef: 'treble', keyHoles: [] },
  tenor: { lowest: 60, clef: 'treble', keyHoles: [7], tips: tenorTips },
  bass:  { lowest: 53, clef: 'bass8', keyHoles: [3, 4, 7], tips: bassTips },
};
const pitchFiles = ['c', 'cs', 'd', 'ds', 'e', 'f', 'fs', 'g', 'gs', 'a', 'as', 'b'];

function buildNotes(system) {
  const { lowest, clef, keyHoles, tips } = kits[system];
  const german = system === 'german';
  const notes = [];
  rows.forEach(([sopranoId, germanPose, baroqueMask, guide], index) => {
    if (german && !germanPose) return;
    const [mask, tip] = (german && germanOverrides[sopranoId]) || [baroqueMask, tips?.[index] ?? guide];
    const midi = lowest + index;
    const pitch = pitchFiles[midi % 12];
    const soundOctave = Math.floor(midi / 12) - 1;
    // Soprano names follow the score. Bass names follow the sound but its score is an octave lower.
    const octave = soundOctave - Number(clef === 'treble8');
    const id = pitch + octave;
    const flat = clef !== 'treble8' && (pitch === 'ds' || pitch === 'as');
    const natural = 'cdefgab'.indexOf(pitch[0]) + Number(flat);
    const symbol = flat ? '♭' : pitch.endsWith('s') ? '♯' : '';
    const printed = 'CDEFGAB'[natural] + symbol;
    const prefix = ['', '높은 ', '아주 높은 '][Math.floor(index / 12)];
    const step = (octave - Number(clef === 'bass8') - 4) * 7 + natural;
    notes.push({
      system, index, id, clef, keyHoles, midi,
      poseId: german ? germanPose : id,
      name: prefix + '도레미파솔라시'[natural] + symbol,
      letter: printed + octave,
      sounding: printed + soundOctave,
      step, // Diatonic distance from written C4, across all clefs.
      staffStep: step + (clef === 'bass8' ? 12 : 0), // First lower ledger line is E2 or C4.
      accidental: flat ? 'flat' : symbol ? 'sharp' : null,
      mask,
      tip,
      frequency: 440 * 2 ** ((midi - 69) / 12),
    });
  });
  return notes;
}

const notesBySystem = Object.fromEntries(Object.keys(kits).map(id => [id, buildNotes(id)]));

export function getNotes(system = 'soprano') {
  return notesBySystem[system];
}

// The octave of the lowest note belongs to both natural banks.
export function getBanks(system = 'soprano') {
  const notes = getNotes(system);
  const subset = predicate => notes.filter(predicate).map(note => note.id);
  return [
    { label: '낮은 계이름', ids: subset(n => !n.accidental && n.index <= 12) },
    { label: '높은 계이름', ids: subset(n => !n.accidental && n.index >= 12) },
    { label: system === 'german' ? '반음' : '낮은 반음', ids: subset(n => n.accidental && n.index < 12) },
    { label: '높은 반음', ids: subset(n => n.accidental && n.index >= 12) },
  ].filter(bank => bank.ids.length);
}

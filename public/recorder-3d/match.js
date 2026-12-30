import {getNotes} from './music.js';

export const systems=['soprano','alto','tenor','bass'];
export const labels={soprano:'소프라노',alto:'알토',tenor:'테너',bass:'베이스',german:'소프라노'};
export const family=system=>system==='german'?'soprano':system;
export const byIndex=(system,index)=>getNotes(system).find(n=>n.index===index);
export const commonPitches=[72,73,74,75,76,77];

export function matchNote(n,system,mode) {
  const list=getNotes(system);
  if (mode==='pitch') return list.find(v=>v.midi===n.midi);
  if (mode==='name') {
    // Preserve the pitch class, then the lower/upper register. The top tonic
    // occurs three times. Other pitch classes occur at most twice.
    const names=list.filter(v=>v.midi%12===n.midi%12);
    if (names.length) return names[Math.min(Math.floor(n.index/12),names.length-1)];
  }
  // German soprano has only 17 available notes. Use the lower neighbour
  // when the original fingering is outside its available range.
  return list.filter(v=>v.index<=n.index).at(-1);
}

export function comparisonNotes(n,mode) {
  const kits=mode==='systems'?['soprano','german']:systems;
  return kits.map(system=>matchNote(n,system,mode));
}

export function holeLabel(n,i) {
  const key=n.keyHoles.includes(i);
  const words=key?{'0':'키 떼기','1':i===7?'두 키 누르기':'키 누르기',p:'바깥 키만 누르기'}
    :{'0':'열기','1':'막기',p:'큰 구멍만 막기',h:'살짝 열기'};
  return words[n.mask[i]];
}

export function holeDots(n,i) {
  const dots=document.createElement('span');
  const type={'0':'','1':'shut',p:'partial',h:'vent'}[n.mask[i]];
  dots.className='rc-dots '+type+(i>5?' dual':'')+(n.keyHoles.includes(i)?' keyed':'');
  dots.append(document.createElement('i'));
  if(i>5) dots.append(document.createElement('i'));
  dots.title=i+'번 '+holeLabel(n,i);
  return dots;
}

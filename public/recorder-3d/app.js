import {getNotes,getBanks} from './music.js';
import {playTone,stopTone} from './audio.js';
import {makeViewer} from './viewer.js';
import {makeComparison} from './comparison.js';
import {makeSongs} from './song.js';
import {systems,labels,family,matchNote,byIndex,commonPitches,holeDots,holeLabel} from './match.js';

const q = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const text = (selector,value) => {q(selector).textContent=value;};
const show = (selector,yes) => {q(selector).hidden=!yes;};
const pressed = (el,yes) => el.setAttribute('aria-pressed',String(yes));
const report = msg => text('#rc-status',msg);
function element(tag,caption,cls) {
  const el=document.createElement(tag);
  if (caption!==undefined) el.textContent=caption;
  if (cls) el.className=cls;
  return el;
}
function button(label,action) {
  const el=element('button',label);
  el.type='button';el.onclick=action;
  return el;
}

const cameras=['front','left','right','thumb','whole','player','key-7'];
const cameraLabels=['정면','왼손','오른손','뒤쪽 엄지','악기 전체','연주자','7번'];
const comparisons=['f4','fs4','f5'];
const exercises=[
  [7,9,'왼손 약지','left'],
  [4,5,'오른손','right'],
  [4,16,'뒤쪽 엄지','key-0'],
  [0,1,'오른손 새끼손가락','key-7'],
];
const storageKey='recorder-soprano-classroom-v1';
let stored={};
try { stored=JSON.parse(localStorage.getItem(storageKey))||{}; } catch {}
const params=new URLSearchParams(location.search);
const system=[params.get('system'),params.get('instrument'),stored.system,'soprano']
  .find(value=>[...systems,'german'].includes(value));
const first=[params.get('note'),stored.system===system?stored.id:null,byIndex(system,7).id]
  .find(id=>getNotes(system).some(n=>n.id===id));
const s={
  system,id:first,bank:getBanks(system).findIndex(b=>b.ids.includes(first)),
  screen:0,teacher:false,covered:false,slow:stored.slow===true,
  keep:stored.keep==='shape'?'shape':'name',mode:'shape',
  soprano:family(system)==='soprano'?system:stored.soprano==='german'?'german':'soprano',
  exercise:1,position:0,practiceSlow:true,repeat:false,
  problem:0,answer:null,
};
const note=id=>getNotes(s.system).find(n=>n.id===id);
const banks=()=>getBanks(s.system);
const bank=()=>banks()[s.bank];
const isComparison=()=>s.screen===2;
const isQuiz=()=>s.screen===3;
const isSong=()=>s.screen===4;
const current=()=>isQuiz()?byIndex(s.system,questions[s.problem].index):note(s.id);
const concealed=()=>isQuiz()?s.answer!==current().id:s.teacher&&s.covered;
const announceNote=()=>report(concealed()?'손 모양을 확인하세요.':current().name+'. '+current().tip);
function remember() {
  const {system,id,slow,keep,soprano}=s;
  try {localStorage.setItem(storageKey,JSON.stringify({system,id,slow,keep,soprano}));} catch {}
}

let camera='front';
function indicateCamera(id) {
  camera=id;
  all('button[data-view],button[data-map]').forEach(b=>pressed(b,cameras[Number(b.dataset.view??b.dataset.map)]===id));
  q(isComparison()?'#rc-ensemble':'#rc-viewer').dataset.view=id||'free';
  text('.rc-drag span',id?'드래그로 돌려 보세요':'자유 회전 중');
}
function enableViews(disabled) {
  all('.rc-views button,.rc-speed').forEach(el=>el.disabled=disabled);
}
const viewer=makeViewer({
  onManual:id=>{if(!isComparison())indicateCamera(id);},
  onError:()=>report('그림으로 전환했어요.'),
  onStatus:status=>{if(!isComparison())enableViews(status==='failed');},
});
const ensemble=makeComparison({
  select:n=>{
    if(n.system===s.system)return;
    setSelection(n);remember();render();
    report(labels[n.system]+' 기준으로 음을 골라요.');
  },
  listen,onCamera:id=>{if(isComparison())indicateCamera(id);},
  onStatus:offline=>{if(isComparison())enableViews(offline);},
});
const visibleViewer=()=>isComparison()?ensemble:viewer;
all('button[data-view],button[data-map]').forEach(b=>{
  b.onclick=()=>{
    const i=Number(b.dataset.view??b.dataset.map);
    visibleViewer().setCamera(cameras[i]);
    report(cameraLabels[i]);
  };
});
q('#rc-reset').onclick=()=>viewer.setCamera(s.screen===1?exercises[s.exercise][3]:'front');

function updateStaff(n) {
  text('#rc-ko',n.name);text('#rc-en',n.letter);
  q('#rc-ko').classList.toggle('long',n.name.length>=3);
  q('#rc-ko').classList.toggle('longer',n.name.length>=5);
  const y=106-n.staffStep*7,lines=[];
  const bass=n.clef==='bass8';
  q('#rc-bass-clef').style.display=bass?'':'none';
  q('#rc-treble-clef').style.display=bass?'none':'';
  q('#rc-octave').style.display=n.clef==='treble'?'none':'';
  q('#rc-octave').setAttribute('y',bass?27:14);
  for (let i=106;i<=y;i+=14) lines.push('M83 '+i+'h44');
  for (let i=22;i>=y;i-=14) lines.push('M83 '+i+'h44');
  q('.rc-staff').setAttribute('aria-label',n.name+' '+n.letter+' 악보. 실음 '+n.sounding);
  q('.rc-staff').setAttribute('viewBox',y<5?'0 -34 167 158':y<19?'0 -16 167 140':'0 0 167 124');
  q('#rc-ledger').setAttribute('d',lines.join(' '));
  q('#rc-mark').setAttribute('transform','translate(105 '+y+')');
  q('#rc-stem').setAttribute('d',y<=64?'M-10 0V42':'M10 0V-42');
  q('#rc-accidental').setAttribute('y',y+10);
  text('#rc-accidental',n.accidental==='flat'?'♭':n.accidental?'♯':'');
  q('#rc-audio').setAttribute('aria-label',n.name+' 소리 듣기');
}
function updateMap(n) {
  const groups=[[0],[1,2,3],[4,5,6,7]];
  all('[data-map]').forEach((btn,i)=>{
    const body=btn.querySelector('div');
    body.replaceChildren();
    const descriptions=[];
    for (const index of groups[i]) {
      const hole=element('span',index,'rc-hole');
      hole.append(holeDots(n,index));body.append(hole);
      descriptions.push(index+'번 '+holeLabel(n,index));
    }
    btn.setAttribute('aria-label',cameraLabels[+btn.dataset.map]+' 확대. '+descriptions.join(', '));
  });
}
const songs=makeSongs({viewer,updateStaff,updateMap});
let soundRequest=0;
function silence() {
  ++soundRequest;
  stopTone();
  all('#rc-audio,.rc-play-note').forEach(el=>el.removeAttribute('aria-busy'));
  text('#rc-audio span','소리 듣기');
}
async function listen(n,btn) {
  if(s.screen===1||concealed())return;
  silence();
  const id=++soundRequest;
  btn.setAttribute('aria-busy','true');
  try {await playTone(n);}
  catch {text('#rc-audio span','재생 오류');report('소리를 재생할 수 없어요.');}
  finally {if(id===soundRequest)btn.removeAttribute('aria-busy');}
}
q('#rc-audio').onclick=()=>listen(current(),q('#rc-audio'));

function keyIds(){
  if(isComparison()&&s.mode==='systems')return comparisons;
  if(isComparison()&&s.mode==='pitch')return getNotes(s.system).filter(n=>commonPitches.includes(n.midi)).map(n=>n.id);
  return bank().ids;
}

// 음역이 바뀔 때만 버튼을 다시 만들어 키보드 포커스를 보존한다.
let lastLayout='';
function keypad() {
  const limited=isComparison()&&['systems','pitch'].includes(s.mode),layout=[s.screen,s.system,s.bank,s.mode].join('/');
  const strip=q('#rc-banks'), keys=q('#rc-keys');
  show('#rc-banks',!limited);
  show('#rc-limit',limited);
  if(limited)text('#rc-limit',s.mode==='systems'?'두 체계의 운지가 다른 세 음':'네 악기로 함께 낼 수 있는 여섯 음');
  if(layout!==lastLayout) {
    lastLayout=layout;
    const ids=keyIds();
    strip.replaceChildren();keys.replaceChildren();
    const groups=limited?[]:banks().map(b=>b.label);
    strip.setAttribute('aria-label','음역 선택');
    groups.forEach((label,i)=>{
      const btn=button(label,()=>{
        s.bank=i;
        choose(bank().ids.includes(s.id)?s.id:bank().ids[0]);
        strip.children[i]?.focus({preventScroll:true});
      });
      if(label.endsWith(' 계이름')) {
        btn.setAttribute('aria-label',label);
        btn.dataset.short=label.replace(' 계이름','음');
      }
      strip.append(btn);
    });
    keys.style.setProperty('--count',ids.length);
    keys.dataset.count=ids.length;
    keys.setAttribute('aria-label',limited?q('#rc-limit').textContent:bank().label);
    for(const id of ids) {
      const n=note(id);
      const btn=button('',()=>choose(id));
      btn.dataset.note=id;
      btn.append(element('b',n.name,n.index>=12?'rc-high'+(n.index===24?' rc-very-high':''):''),element('span',n.letter));
      keys.append(btn);
    }
  }
  all('#rc-banks button').forEach((b,i)=>pressed(b,i===s.bank));
  all('#rc-keys button').forEach(b=>pressed(b,b.dataset.note===current().id&&!concealed()));
  pressed(q('.rc-speed'),s.slow);
}
function setSelection(n) {
  s.system=n.system;
  if(family(n.system)==='soprano')s.soprano=n.system;
  s.id=n.id;
  if(!banks()[s.bank]?.ids.includes(s.id))s.bank=banks().findIndex(b=>b.ids.includes(s.id));
}
function choose(id) {
  setSelection(note(id));
  remember();render();announceNote();
}
function changeSystem(value) {
  if(s.system===value)return;
  const before=note(s.id);
  const matched=matchNote(before,value,s.keep);
  setSelection(matched);
  s.answer=null;
  remember();render({instant:true});
  report(labels[value]+' '+(value==='german'?'독일식':'바로크식')+'으로 바꿨어요.');
}
all('[data-instrument]').forEach(b=>b.onclick=()=>{
  const value=b.dataset.instrument;
  changeSystem(value==='soprano'?s.soprano:value);
});
q('#rc-system').onchange=event=>changeSystem(event.target.value);
q('#rc-keep').onchange=event=>{s.keep=event.target.value;remember();};
q('.rc-speed').onclick=()=>{
  s.slow=!s.slow;
  pressed(q('.rc-speed'),s.slow);
  visibleViewer().speed(s.slow);remember();
};
function stepNote(step) {
  const list=keyIds();
  choose(list[(list.indexOf(current().id)+step+list.length)%list.length]);
}

function compareMode(mode,low,view) {
  const old=note(s.id);
  s.mode=mode;
  let n=old;
  if(mode==='systems') {
    const system=family(old.system)==='soprano'?old.system:'soprano';
    n=getNotes(system).find(item=>item.id===(comparisons.includes(old.id)?old.id:'f4'));
  } else {
    if(old.system==='german')n=byIndex('soprano',old.index);
    if(low!==undefined)n=byIndex(n.system,low);
    if(mode==='pitch'&&!commonPitches.includes(n.midi)) {
      const midi=commonPitches.find(v=>v%12===n.midi%12)??72;
      n=getNotes(n.system).find(item=>item.midi===midi);
    }
  }
  setSelection(n);
  remember();
  render({view:view||(low!==undefined?'key-7':mode==='systems'?'right':'front')});
}
all('[data-mode]').forEach(b=>b.onclick=()=>compareMode(b.dataset.mode));
all('[data-low]').forEach(b=>b.onclick=()=>compareMode('shape',Number(b.dataset.low)));

const questions=[
  [5,[4,7,5,11]], [9,[7,9,11,12]], [2,[2,5,7,0]], [12,[0,5,9,12]],
  [7,[9,7,0,4]], [4,[5,0,4,7]], [11,[11,9,5,12]], [0,[2,4,11,0]],
].map(([index,options])=>({index,options}));
function quiz() {
  const wrap=q('.rc-answer');wrap.replaceChildren();
  if(!concealed()) {
    const next=button('다음 문제 →',()=>{
      s.answer=null;
      s.problem=(s.problem+1)%questions.length;
      render({view:'front'});
      wrap.firstElementChild.focus({preventScroll:true});
    });
    next.dataset.question='next';wrap.append(next);
  } else {
    for(const index of questions[s.problem].options) {
      const {id}=byIndex(s.system,index);
      const el=button(note(id).name,()=>{
        s.answer=id;
        render();
        report(concealed()?'다른 손가락도 살펴보세요.':'정답이에요! '+current().name);
        wrap.querySelector('.miss,[data-question]')?.focus({preventScroll:true});
      });
      if(id===s.answer){el.textContent='× '+note(id).name;el.classList.add('miss');}
      wrap.append(el);
    }
  }
}

// 동작 연습은 별도 그림 대신, 학습과 같은 관절 경로를 시간 위치로 제어한다.
const track=q('#rc-range'), play=q('#rc-play');
let running=false,frameId=0,lastTime=0,holdUntil=0;
function pair() {return exercises[s.exercise].slice(0,2).map(index=>byIndex(s.system,index));}
function practicePanel() {
  const [a,b]=pair();
  const title=q('.rc-pair-name');
  title.dataset.long=String(b.name.length>2);
  title.replaceChildren(element('span',a.name),element('i','→'),element('b',b.name));
  text('#rc-zone',exercises[s.exercise][2]);
  text('#rc-start',a.name);text('#rc-end',b.name);
  q('#rc-guide').replaceChildren();
  [...b.mask].forEach((state,i)=>{
    if(a.mask[i]===state)return;
    const row=element('div',undefined,state==='1'?'rc-press':'');
    row.append(element('span',i),holeLabel(b,i));
    q('#rc-guide').append(row);
  });
  all('[data-ex]').forEach((b,i)=>{
    b.textContent=exercises[i].slice(0,2).map(index=>byIndex(s.system,index).name).join(' → ');
    pressed(b,s.exercise===i);
  });
  updateProgress();
}
function updateProgress() {
  track.value=String(Math.round(100*s.position));
  const label=s.position===0?'시작':s.position===1?'도착':track.value+'%';
  track.setAttribute('aria-valuetext',label);text('#rc-progress',label);
}
function playbackUI() {
  const label=running?'멈춤':s.position>=1?'다시 보기':s.position?'이어 보기':'재생';
  play.setAttribute('aria-label',label);text('#rc-play span',label);
  q('#rc-play path').setAttribute('d',running?'M3 2h5v16H3ZM12 2h5v16h-5Z':'M4 2L18 10L4 18Z');
  pressed(q('#rc-slow'),s.practiceSlow);
  pressed(q('#rc-loop'),s.repeat);
}
function pause() {
  cancelAnimationFrame(frameId);running=false;holdUntil=0;
  playbackUI();
}
function seek(value) {
  s.position=value;viewer.seek(value);updateProgress();
}
function tick(now) {
  if(!running)return;
  if(viewer.waiting)lastTime=now;
  else if(holdUntil) {
    if(now>=holdUntil){holdUntil=0;seek(0);lastTime=now+450;}
  } else if(now>lastTime) {
    const dt=Math.min(120,now-lastTime);
    lastTime=now;
    seek(Math.min(1,s.position+dt/(s.practiceSlow?1600:750)));
    if(s.position===1) {
      report(pair()[1].name+' 도착');
      if(!s.repeat){pause();return;}
      holdUntil=now+2000;
    }
  }
  frameId=requestAnimationFrame(tick);
}
play.onclick=()=>{
  if(running){pause();return;}
  if(s.position===1)seek(0);
  running=true;lastTime=performance.now();playbackUI();
  frameId=requestAnimationFrame(tick);
};
track.oninput=()=>{pause();seek(track.valueAsNumber/100);playbackUI();};
q('#rc-slow').onclick=()=>{s.practiceSlow=!s.practiceSlow;playbackUI();};
q('#rc-loop').onclick=()=>{s.repeat=!s.repeat;if(holdUntil&&!s.repeat)pause();playbackUI();};
all('[data-ex]').forEach((btn,i)=>btn.onclick=()=>{
  s.exercise=i;s.position=0;render({view:exercises[i][3]});
});

// The original 2D class has 17 soprano notes. Its solfège IDs match the
// German kit's pose keys, including sharps and upper-register notes.
function updateLessonLink() {
  const link=q('#rc-open-2d');
  const legacy=family(s.system)==='soprano' && getNotes('german').find(n=>n.id===s.id);
  const search=new URLSearchParams(legacy?
    {note:legacy.poseId,system:s.system==='german'?'german':'baroque'}:
    {return3d:'1'});
  const offline=location.protocol==='file:';
  link.href=(offline?'https://recorder-fingering-edu.vercel.app':'')+'/2d?'+search;
  link.title=(legacy?'소프라노 '+note(s.id).name+'의 2D 운지법 열기':'소프라노 전용 2D 운지법 열기')+(offline?' · 인터넷 연결 필요':'');
}
q('#rc-open-2d').addEventListener('click', remember);

function render(options={}) {
  silence();pause();songs.leave();
  const practice=s.screen===1;
  const cover=concealed();
  updateLessonLink();
  q('.rc-app').classList.toggle('is-class',s.teacher);
  q('#rc-main').dataset.page=String(s.screen);
  const soprano=family(s.system)==='soprano';
  show('.rc-instruments',!isComparison());
  show('.rc-stage',!isComparison());
  show('#rc-compare',isComparison());
  show('#rc-hold',s.screen===0);
  q('#rc-keep').value=s.keep;
  q('#rc-system').value=soprano?s.system:'soprano';
  show('#rc-system',soprano);show('#rc-fixed',!soprano);
  text('#rc-instrument-name',labels[s.system]);
  all('[data-instrument]').forEach(b=>pressed(b,b.dataset.instrument===family(s.system)));
  all('button[data-view]').forEach(b=>b.disabled=!isComparison()&&viewer.failed);
  pressed(q('#rc-teach'),s.teacher);
  text('#rc-teach span',s.teacher?'수업 종료':'수업 모드');
  all('#rclass nav button').forEach(b=>pressed(b,Number(b.dataset.page)===s.screen));
  show('.rc-study',!practice&&!isSong());show('.rc-motion',practice);show('.rc-song',isSong());
  show('#rc-audio',!isSong());
  show('#rc-unknown',!practice&&cover);show('#rc-note',!practice&&!cover);
  show('#rc-map',!practice&&!cover);show('#rc-pair',practice);show('#rc-guide',practice);
  show('.rc-strip',isComparison()||(s.screen===0&&!s.teacher));
  show('#rc-keys',isComparison()||(s.screen===0&&!s.teacher));
  show('.rc-teacher',s.teacher&&s.screen===0);
  show('.rc-answer',isQuiz());
  if(isComparison()){
    const n=current();
    const differences=ensemble.display(n,s.mode,s.slow,options);
    const basis=labels[n.system];
    const hints={
      shape:n.index<2?'7번을 보세요. 소프라노·알토는 구멍을 막고 테너·베이스는 키를 눌러요.':
        basis+' 기준 · 같은 번호를 막아도 악기마다 소리의 높이가 달라요.',
      name:basis+' 기준 · '+(differences.length?differences.join('·')+'번 운지가 달라요.':'같은 위치를 막아요.'),
      pitch:'실음 '+n.sounding+' · '+(differences.length?differences.join('·')+'번 운지가 달라요.':'같은 위치를 막아요.'),
      systems:'소프라노 '+n.name+' · '+differences.join('·')+'번 운지를 비교하세요.',
    };
    text('#rc-tip',hints[s.mode]);
    all('[data-mode]').forEach(b=>pressed(b,b.dataset.mode===s.mode));
    all('[data-low]').forEach(b=>pressed(b,s.mode==='shape'&&Number(b.dataset.low)===n.index));
    keypad();
    return;
  }
  enableViews(viewer.failed);
  if(isSong()){songs.show(s.system,options);indicateCamera(camera);return;}
  if(practice)practicePanel();
  else {
    const n=current();
    text('#rc-hide',s.covered?'정답 공개':'정답 가리기');
    let hint=n.tip;
    if(cover)hint=isQuiz()?(s.answer?'다시 한 번 손가락 위치를 살펴봐요.':'손 모양을 보고 계이름을 골라요.'):'손 모양을 먼저 살펴보세요.';
    else if(isQuiz())hint='정답이에요! '+n.name+' · '+hint;
    text('#rc-tip',hint);
    if(!cover){updateStaff(n);updateMap(n);}
    if(isQuiz())quiz();
    else keypad();
  }
  const targets=practice?pair():null;
  viewer.display({system:s.system,note:targets?.[0]??current(),hidden:cover,slow:s.slow,pair:targets,progress:s.position},options);
  indicateCamera(camera);
}
all('#rclass nav button').forEach(b=>b.onclick=()=>{
  const i=Number(b.dataset.page);
  if(i===s.screen)return;
  s.screen=i;s.covered=false;s.answer=null;s.position=0;
  if(i===2) {
    const mode=s.system==='german'?'systems':s.mode==='systems'?'shape':s.mode;
    compareMode(mode);
  } else render({view:i===1?exercises[s.exercise][3]:'front'});
  report(b.textContent);
});
q('#rc-teach').onclick=()=>{
  s.teacher=!s.teacher;s.covered=false;
  render();
  report(s.teacher?'수업 모드':'수업 종료');
};
q('#rc-hide').onclick=()=>{s.covered=!s.covered;render();announceNote();};
all('[data-next]').forEach(b=>b.onclick=()=>stepNote(+b.dataset.next));
document.addEventListener('keydown',ev=>{
  if(ev.altKey||ev.ctrlKey||ev.metaKey||ev.isComposing)return;
  if(ev.key==='Escape'&&isSong()&&songs.key(ev))return;
  if(ev.key==='Escape'&&s.teacher){q('#rc-teach').click();return;}
  if(ev.target.matches('input,select,canvas'))return;
  if(isSong()){songs.key(ev);return;}
  if(s.screen===0||isComparison()) {
    const ids=keyIds();
    if(/^[1-8]$/.test(ev.key)&&ids[+ev.key-1])choose(ids[+ev.key-1]);
    if(ev.key==='ArrowLeft'||ev.key==='ArrowRight'){
      ev.preventDefault();stepNote(ev.key==='ArrowRight'?1:-1);
    }
  }
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){silence();pause();songs.pause();}});
const startView=cameras.find(id=>id===params.get('view'));
const startMode=params.get('compare');
if (['shape','name','pitch','systems'].includes(startMode)) {
  s.screen=2;
  compareMode(startMode,undefined,startView);
} else {
  render({instant:true,view:startView||'front'});
  if(params.has('note')||params.has('instrument')||params.has('system'))remember();
}

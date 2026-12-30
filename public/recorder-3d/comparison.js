import {makeViewer} from './viewer.js';
import {comparisonNotes,labels,holeDots,holeLabel} from './match.js';

// The four smaller stages are created on first use. The first two are reused
// when comparing Baroque and German soprano fingerings.
export function makeComparison({select,listen,onCamera,onStatus}) {
  const grid=document.getElementById('rc-ensemble');
  const ghostButton=document.getElementById('rc-compare-ghost');
  const cards=[];
  let active=[], driver=null, camera='front', ghost=false, count=0;
  const sync=stage=>{
    if(driver!==stage || !grid.offsetWidth)return;
    for (const card of active) card.viewer?.syncFrom(stage);
  };
  function setCamera(id,instant=false) {
    driver=null;camera=id;
    for(const card of active) card.viewer?.setCamera(id,instant);
    onCamera(id);
  }
  function status() {
    const offline=active.length>0 && active.every(c=>c.viewer?.failed);
    document.getElementById('rc-sync').textContent=offline?'그림으로 운지를 비교하고 있어요.':
      '한 악기를 돌리면 모두 함께 돌아가요.';
    ghostButton.disabled=offline;
    onStatus(offline);
  }
  ghostButton.onclick=()=>{
    ghost=!ghost;
    ghostButton.setAttribute('aria-pressed',String(ghost));
    for(const card of cards)card.viewer?.setGhost(ghost);
  };
  function createCard() {
    const el=document.createElement('article');
    el.className='rc-instrument-card';
    el.innerHTML=`
      <div class="rc-card-top">
        <button class="rc-basis"><span></span><small>기준</small></button>
        <button class="rc-play-note">
          <svg viewBox="0 0 24 24" fill="none" width="18" height="18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/></svg>
        </button>
      </div>
      <div class="rc-compact" data-state="loading">
        <div class="rc-frame"><img alt="" draggable="false"><canvas tabindex="0"></canvas></div>
        <div class="rc-loading"><span>준비 중</span><button type="button" hidden>다시 시도</button></div>
      </div>
      <div class="rc-card-caption"><b></b><span></span></div>
      <div class="rc-mini-map" role="img"></div>
      <div class="rc-technique"></div>`;
    grid.append(el);
    const q=sel=>el.querySelector(sel);
    const card={el,q,host:q('.rc-compact'),viewer:null,n:null};
    q('.rc-basis').onclick=()=>select(card.n);
    q('.rc-play-note').onclick=()=>listen(card.n,q('.rc-play-note'));
    cards.push(card);
    return card;
  }
  function mount(card) {
    if(card.viewer || !active.includes(card))return;
    card.viewer=makeViewer({
      compact:true,host:card.host,onHome:()=>setCamera('front'),
      onManual:(id,source)=>{
        if(!source)return;
        driver=source;camera=null;onCamera(null);
      },
      onMove:sync,onReady:()=>{if(driver)sync(driver);status();},
      onError:status,
    });
    card.viewer.setGhost(ghost);
    card.viewer.display(card.target,{instant:true,view:camera||'front'});
  }
  function display(n,mode,slow,{view,instant=false}={}) {
    const notes=comparisonNotes(n,mode);
    if(view || count!==notes.length){
      camera=view||'front';
      driver=null;
      onCamera(camera);
    }
    const changedLayout=count!==notes.length;
    count=notes.length;
    grid.dataset.count=count;
    active=notes.map((_,i)=>cards[i]||createCard());
    cards.forEach((card,i)=>card.el.hidden=i>=count);
    const differences=[...n.mask].map((_,i)=>notes.some(v=>v.mask[i]!==notes[0].mask[i]));
    notes.forEach((v,i)=>{
      const card=active[i],{el,q}=card;
      const label=mode==='systems'?(v.system==='german'?'독일식':'바로크식'):labels[v.system];
      const basis=n.system===v.system;
      card.n=v;
      el.dataset.system=v.system;
      el.dataset.note=v.id;
      el.classList.toggle('is-basis',basis);
      q('.rc-basis').setAttribute('aria-pressed',String(basis));
      q('.rc-basis').setAttribute('aria-label',label+' 기준으로 음 고르기');
      q('.rc-basis span').textContent=label;
      q('.rc-play-note').setAttribute('aria-label',label+' '+v.name+' 소리 듣기');
      q('canvas').setAttribute('aria-label',label+' 3D. 드래그하거나 방향키로 네 악기를 함께 돌려요.');
      q('.rc-card-caption b').textContent=v.name;
      q('.rc-card-caption span').textContent='실음 '+v.sounding;
      const map=q('.rc-mini-map');
      map.replaceChildren();
      map.setAttribute('aria-label',[...v.mask].map((_,j)=>j+'번 '+holeLabel(v,j)).join(', '));
      [...v.mask].forEach((_,j)=>{
        const item=document.createElement('div');
        item.classList.toggle('diff',differences[j]);
        item.append(holeDots(v,j),String(j));
        map.append(item);
      });
      const seven=v.index<2 && mode==='shape';
      const keys=v.keyHoles;
      q('.rc-technique').textContent=seven?'7번 '+holeLabel(v,7):
        mode==='systems'?v.tip:keys.length?keys.join('·')+'번 키':'6·7번 이중 구멍';
      card.target={note:v,system:v.system,slow};
      if(card.viewer)card.viewer.display(card.target,{instant,view:view|| (changedLayout?camera:undefined)});
      else requestAnimationFrame(()=>mount(card));
    });
    status();
    return differences.flatMap((v,i)=>v?[i]:[]);
  }
  return { display, setCamera, speed:value=>active.forEach(c=>{
    c.target.slow=value;
    c.viewer?.speed(value);
  })};
}

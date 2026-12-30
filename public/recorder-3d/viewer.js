import { createStage } from './hands3d/stage.js';
import { createGuides } from './guides.js';

export function makeViewer({ host=document.getElementById('rc-viewer'), compact=false,
  onManual, onError, onReady, onMove, onHome, onStatus }) {
  const poster = host.querySelector('img');
  const message = host.querySelector('.rc-loading span');
  const retry = host.querySelector('.rc-loading button');
  const frame = host.querySelector('.rc-frame');
  const tools = compact ? [] : document.querySelectorAll('button[data-map], .rc-tools button');
  let stage, guides, target, canvas, loading, activeSystem;
  let camera = 'front', ghost = false, generation = 0;

  function status(value) {
    host.dataset.state = value;
    host.setAttribute('aria-busy',String(value === 'loading'));
    retry.hidden = value !== 'failed';
    frame.querySelector('canvas').inert = value !== 'ready';
    onStatus?.(value);
    for (const el of tools) el.disabled = value !== 'ready';
  }
  function fallback() {
    const n = target.pair && target.progress >= .5 ? target.pair[1] : target.note;
    const key = target.system + '/' + n.id;
    if (key !== poster.dataset.key) {
      poster.dataset.key = key;
      poster.src = globalThis.__recorderPoses?.[key] ?? new URL('./poses/' + key + '.webp',import.meta.url).href;
    }
    poster.alt = target.hidden ? '계이름을 맞힐 손 모양' : n.name + ' 운지';
  }
  function ready() { return host.dataset.state === 'ready' && activeSystem === target.system; }
  function fail(error) {
    console.warn('3D 무대', error);
    generation++;
    loading = activeSystem = null;
    const oldStage = stage;
    stage = null;
    status('failed');
    oldStage?.dispose();
    message.textContent = '3D를 열 수 없어 그림으로 보여 드려요.';
    fallback();
    onError?.();
  }
  function settle(id) {
    if (!stage || target.pair || target.system !== stage.system || target.note.poseId !== id) return;
    guides(target.hidden ? null : target.note.mask);
    host.dataset.pose = id;
    host.dataset.motion = 'still';
  }
  function apply(instant) {
    stage.state.slow = target.slow;
    if (stage.state.ghost !== ghost) stage.setGhost(ghost);
    if (target.pair) {
      const [from, to] = target.pair;
      guides(to.mask,from.mask);
      seek(target.progress);
    } else {
      const id = target.note.poseId;
      stage.setNote(id,{instant});
      if (stage.state.move) {
        guides(null);
        host.dataset.motion = 'transition';
      } else settle(id);
    }
  }
  function seek(progress) {
    if (!target.pair) return;
    target.progress = progress;
    if (stage && stage.system === target.system && stage.state.whole) {
      const [from,to] = target.pair;
      stage.seek(from.poseId,to.poseId,progress);
      host.dataset.motion = 'practice';
      host.dataset.pose = progress === 0 ? from.poseId : progress === 1 ? to.poseId : 'between';
    } else fallback();
  }
  // 같은 체계가 준비되는 동안에는 장면을 다시 만들지 않고 최신 선택만 유지한다.
  async function load() {
    const ticket = ++generation;
    loading = target.system;
    status('loading');
    message.textContent = '3D 손을 준비하고 있어요';
    try {
      if (!stage) {
        const old = frame.querySelector('canvas');
        canvas = old.cloneNode(false);
        old.replaceWith(canvas);
        canvas.addEventListener('webglcontextlost',event=>{
          event.preventDefault();
          if (event.target === canvas && host.dataset.state !== 'failed') fail(new Error('WebGL context lost'));
        });
        const home = onHome || (()=>setCamera('front'));
        canvas.addEventListener('dblclick',home);
        canvas.addEventListener('keydown',event=>{
          const delta = {ArrowLeft:[-.23,0],ArrowRight:[.23,0],ArrowUp:[0,-.19],ArrowDown:[0,.19],'+':[0,0,.82],'=':[0,0,.82],'-':[0,0,1.22]}[event.key];
          if (delta && ready()) { event.preventDefault(); stage.orbit(...delta); }
          if (event.key === 'Home') {event.preventDefault(); home();}
        });
        const created = await createStage(canvas,{
          system:loading, compact,
          onRest:settle,
          onManualView:()=>{camera = null; onManual(null,stage);},
          onProgress:compact?undefined:p=>{if (ticket === generation) message.textContent='3D 손 준비 중 · '+Math.round(p*100)+'%';}
        });
        if (ticket !== generation) {created.dispose();return;}
        stage = created;
        guides = createGuides(stage);
        if(onMove) stage.controls.addEventListener('change',()=>{
          if(stage && !stage.state.view && !stage.state.syncing && ready()) onMove(stage);
        });
      }
      // 체계를 빠르게 바꿔도 같은 WebGL 컨텍스트를 쓴다.
      while (ticket === generation) {
        loading = target.system;
        if (stage.system !== loading) await stage.setSystem(loading);
        if (ticket !== generation) return;
        await stage.learnRest();
        if (ticket !== generation) return;
        if (loading !== target.system) continue;
        activeSystem = loading;
        if (camera || !stage.state.note) stage.setView(camera || 'front',{instant:true});
        apply(true);
        stage.draw();
        host.dataset.system = activeSystem;
        status('ready');
        onReady?.(stage);
        loading = null;
        return;
      }
    } catch (error) { if (ticket === generation) fail(error); }
  }
  function setCamera(id, instant = false) {
    camera = id;
    if (ready()) stage.setView(id,{instant});
    onManual(id);
  }
  function display(next, {instant=false, view}={}) {
    const reset = target?.system !== next.system || !!target?.pair !== !!next.pair;
    target = next;
    if (view) setCamera(view,instant);
    if (!ready()) {
      fallback();
      if (!loading && host.dataset.state !== 'failed') load();
    } else apply(instant || reset);
  }
  retry.onclick = () => { if (!loading) load(); };
  function setGhost(value) {
    ghost = value;
    if(stage && stage.state.ghost !== ghost) stage.setGhost(ghost);
  }
  if (!compact) {
    const ghostButton = document.getElementById('rc-ghost');
    ghostButton.onclick = () => {
      setGhost(!ghost);
      ghostButton.setAttribute('aria-pressed',String(ghost));
    };
    document.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>stage?.orbit(0,0,Number(b.dataset.zoom)>0?.82:1.22));
  }
  return {
    display, seek, setCamera, setGhost,
    syncFrom(source) {
      if (stage && source !== stage && ready()) {camera=null;stage.syncFrom(source);}
    },
    speed:slow=>{if(target)target.slow=slow;if(stage)stage.state.slow=slow;},
    get waiting() {return host.dataset.state === 'loading' || !!stage?.state.fly;},
    get failed() {return host.dataset.state === 'failed';},
  };
}

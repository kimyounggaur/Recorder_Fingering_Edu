// 소프라노·알토·테너·베이스 리코더와 두 손을 그리는 3D 무대. 손은 한 벌을 두 번 쓰고 왼손은 좌우로 뒤집는다. 키는 손가락이 누른 만큼 움직인다.
// 길이 단위는 미터. 리코더의 좌표는 x = 연주자 오른쪽, y = 앞면 구멍 쪽, z = 부리 쪽이고, 화면에서는 부리가 위로 가게 통째로 돌려 놓는다.
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/controls/OrbitControls.js';
import { MeshoptDecoder } from './vendor/libs/meshopt_decoder.module.js';
import { buildHandMeshes, readHand, shapeSkin, writeSkin } from './hand.js';
import { createNailMaterial, createPlainMaterials, createSkinMaterial, createStudio, setShadowQuality } from './skin.js';
import { createKeyPlastic, createPlastic, paintKey, setPlasticQuality } from './plastic.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => t * t * (3 - 2 * t);

// ───────────────────────── 파일 읽기

async function bytes(file) {
  const response = await fetch(new URL(`data/${file}`, import.meta.url)); // 앱의 어느 주소에서 열어도 같은 자료를 받는다
  if (!response.ok) throw new Error(`${file} ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
/** base64 로 적은 gzip 파일을 푼다 */
async function unzip(file) {
  const text = new TextDecoder().decode(await bytes(file)).trim();
  const packed = Uint8Array.from(atob(text), c => c.charCodeAt(0));
  return new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/** 앞에 머리말(JSON)이 붙은 묶음: take(이름, 형) 으로 꺼낸다 */
function open(buffer) {
  const n = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n)));
  return { head, take: (name, Type) => new Type(buffer, 4 + n + head.at[name][0], head.at[name][1]) };
}
/** 칸마다 '앞 점과의 차이'로 적은 표(칸 x 점)를 되돌린다 */
function undo(steps, columns, Type) {
  const n = steps.length / columns;
  const out = new Type(steps.length);
  for (let c = 0; c < columns; c += 1) { let v = 0; for (let i = 0; i < n; i += 1) { v += steps[c * n + i]; out[i * columns + c] = v; } }
  return out;
}
/** 세모: 첫 꼭짓점은 앞 세모와의 차이, 나머지 둘은 첫 꼭짓점과의 차이 */
function undoFaces(steps) {
  const n = steps.length / 3;
  const out = new Uint16Array(steps.length);
  let a = 0;
  for (let i = 0; i < n; i += 1) { a = (a + steps[i]) & 65535; out[i * 3] = a; out[i * 3 + 1] = a + steps[n + i]; out[i * 3 + 2] = a + steps[2 * n + i]; }
  return out;
}
const plus = (a, b) => { const o = new Uint8Array(a.length); for (let i = 0; i < o.length; i += 1) o[i] = a[i] + b[i]; return o; };
/** WebAssembly 를 막아 둔 곳에서는 느리지만 같은 일을 하는 일반 스크립트로 바꾼다 */
async function unpacker() {
  try { await MeshoptDecoder.ready; return MeshoptDecoder; } catch { return (await import('./vendor/libs/meshopt_decoder_reference.js')).MeshoptDecoder; }
}
// 좌표·가중치와 그림 원본만 공유한다. 움직이는 정점과 WebGL 자원은 각 무대가 소유한다.
let handSource;
function sharedHand() {
  handSource ??= Promise.all([unzip('hand.txt'), unpacker()])
    .then(([data, decoder]) => readHand(data, decoder))
    .catch(error => { handSource = null; throw error; });
  return handSource;
}
const images = new Map();
async function loadImage(file, compact) {
  const url = URL.createObjectURL(new Blob([await bytes(file)], { type: 'image/webp' }));
  const image = new Image();
  image.src = url;
  try { await image.decode(); } finally { URL.revokeObjectURL(url); }
  if (!compact || image.naturalWidth <= 512) return image;
  const small = document.createElement('canvas');
  small.width = 512;
  small.height = Math.round(image.naturalHeight * small.width / image.naturalWidth);
  const ctx = small.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, small.width, small.height);
  return small;
}
async function picture(file, compact, color = false) {
  const key = (compact ? 'small/' : 'full/') + file;
  if (!images.has(key)) {
    images.set(key, loadImage(file, compact).catch(error => { images.delete(key); throw error; }));
  }
  const t = new THREE.Texture(await images.get(key));
  t.flipY = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = compact ? 2 : 6;
  t.needsUpdate = true;
  return t;
}

// ───────────────────────── 보는 자리

/** 보는 자리는 play.json 의 views 에 리코더 좌표(mm)로 적혀 있다. at: 가운데, from: 카메라 쪽 방향, w/h: 화면에 담을 반너비·반높이, tilt: 리코더를 세운 데서 부리를 연주자 쪽으로 눕힌 각도 */
const RIGHT = V(1, 0, 0);
const lean = (tilt = 0) => (tilt * Math.PI) / 180 - Math.PI / 2;
const FOV = 20;
// 이 앱에는 캔버스 위아래를 가리는 메뉴가 없다. 창의 크기와 관계없이 같은 구도를 유지한다.
const sopranoFraming = {
  front: { h: 108, w: 90, from: [0, 1, .03] },
  left: { h: 53, at: [-12, 2, 32] },
  right: { h: 56, at: [14, 2, -46] },
  thumb: { h: 49 }, whole: { h: 173 }
};
// 양손의 간격과 취구부터 끝까지의 길이는 악기마다 비율이 다르다.
const framing = {
  soprano: sopranoFraming, german: sopranoFraming,
  alto: {
    front: { h: 130, w: 96, from: [0, 1, .03] },
    left: { h: 66, at: [-12, 2, 51] }, right: { h: 69, at: [15, 2, -62] },
    thumb: { h: 65 }, whole: { h: 253 }, player: { h: 137 },
  },
  tenor: {
    front: { h: 148, w: 100, from: [0, 1, .03] },
    left: { h: 74, at: [-14, 3, 64] }, right: { h: 77, at: [18, 3, -77] },
    thumb: { h: 68 }, whole: { h: 348 }, player: { h: 153 },
  },
  bass: {
    front: { h: 225, w: 108, from: [0, 1, .03] },
    left: { h: 82, at: [-15, 3, 126] }, right: { h: 85, at: [16, 3, -134] },
    thumb: { h: 75 }, whole: { h: 455, at: [0, -58, -3] }, player: { h: 234 },
  },
};
const LIGHT = V(-0.42, 0.5, 0.6).normalize();
const LIGHT_NEAR = 0.3;
const LIGHT_FAR = 2.0;
const LIGHT_SIZE = 0.16;
const MOVE = 0.75; // 한 음에서 다음 음까지 걸리는 시간(초)
const STEPS = [{ ratio: 2, map: 2048, shade: 'full' }, { ratio: 1.6, map: 2048, shade: 'light' }, { ratio: 1.25, map: 1024, shade: 'light' }, { ratio: 1, map: 1024, shade: 'light' }];
/** 구멍을 맡은 손가락(엄지 0 ~ 새끼 4) */
const FINGERS = { T0: 0, L1: 1, L2: 2, L3: 3, R4: 1, R5: 2, R6a: 3, R6b: 3, R7a: 4, R7b: 4 };
const SIDE = hole => (hole[0] === 'R' ? 'R' : 'L');

export async function createStage(canvas, { system = 'soprano', onProgress, onNote, onWait, onRest, onManualView, still = false, compact = false } = {}) {
  const options = { antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: still };
  const context = canvas.getContext('webgl2', options);
  if (!context) throw new Error('WebGL 2를 사용할 수 없습니다.');
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...options });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const files = [
    sharedHand(), unzip(`${system}/body.txt`), unzip(`${system}/touch.txt`), bytes(`${system}/play.json`),
    picture('skin_color_2k.webp', compact, true), picture('skin_normal_2k.webp', compact), picture('skin_surface_2k.webp', compact),
    picture('nail_color.webp', compact, true), picture('nail_normal.webp', compact),
  ];
  let loaded = 0;
  const [handData, bodyFile, touchFile, playFile, color, normal, surface, nailColor, nailNormal] =
    await Promise.all(files.map(async file => {
      const result = await file;
      onProgress?.(++loaded / files.length);
      return result;
    }));

  const scene = new THREE.Scene();
  const turn = new THREE.Euler();
  const world = new THREE.Group(); // 리코더 좌표를 화면 좌표로: 부리가 위, 앞면 구멍이 −z 쪽
  world.rotation.x = lean();
  scene.add(world);
  scene.environment = createStudio(renderer);
  scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight(0xfffaf4, 2.2);
  sun.castShadow = true;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.0005;
  sun.shadow.camera.near = LIGHT_NEAR;
  sun.shadow.camera.far = LIGHT_FAR;
  scene.add(sun, sun.target);
  const softness = V(0, 0, 0);

  // ── 악기 하나에 한 벌(kit): 본체와 키, 음, 자세와 길, 눌린 살. 두 모양 사이의 길은 살이 본체를 뚫지 않게 미리 계산한 자세들을 잇는다
  const read = ({ p, r, q }) => ({ p: V(...p), r: new THREE.Quaternion(...r), q: q.map(v => new THREE.Quaternion(...v)) });
  const plastic = [createPlastic(turn, softness), createPlastic(turn, softness, true)]; // 겉면, 관 속
  const glossy = [...plastic]; // 품질을 함께 바꾸는 재질
  const inside = new THREE.MeshBasicMaterial({ color: 0x3a2818, side: THREE.DoubleSide, toneMapped: false }); // 열린 구멍 속의 색
  const kits = {};
  function buildKit(id, bodyFile_, touchFile_, playFile_) {
    const play = JSON.parse(new TextDecoder().decode(playFile_));
    const made = { id, play, first: play.first, last: play.first, group: new THREE.Group(), body: [], levers: [], paint: {}, track: {}, pose: {}, path: {}, touch: { L: {}, R: {} }, skins: { L: new Map(), R: new Map() }, whole: false, more: null };
    const file = open(bodyFile_);
    for (const { name, lo, s, n, outer, key, pivot, axis, angle } of file.head.parts) { // key 가 있으면 움직이는 키 조각이다. by: 음마다 손이 본체를 가리는 정도. 그릴 때 aOpen 에 써넣는다
      const q = undo(file.take(`${name}_P`, Uint16Array), 3, Uint16Array);
      const P = new Float32Array(n * 3);
      for (let i = 0; i < P.length; i += 1) P[i] = (lo[i % 3] + q[i] * s) * 0.001;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(undo(file.take(`${name}_N`, Uint8Array), 3, Int8Array), x => x / 127), 3));
      if (!key) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(undo(file.take(`${name}_C`, Uint8Array), 3, Uint8Array), x => (x / 255) ** 2.2), 3));
      const open_ = new THREE.BufferAttribute(new Float32Array(n), 1); // 4바이트로 맞춰야 아이폰에서도 빠르다
      open_.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aOpen', open_);
      g.setIndex(new THREE.BufferAttribute(undoFaces(file.take(`${name}_F`, Uint16Array)), 1));
      let mesh;
      if (key) { // 지레 하나: 축(pivot, axis)을 가운데로 돈다. 그려 둔 자리가 눌린 자리이고, angle 만큼 돌면 올라온 자리다
        if (!made.paint[key]) { made.paint[key] = createKeyPlastic(turn, softness); setPlasticQuality(made.paint[key], STEPS[quality.step].shade); glossy.push(made.paint[key]); }
        mesh = new THREE.Mesh(g, made.paint[key]);
        mesh.name = id + '/' + name;
        const hinge = new THREE.Group();
        hinge.position.set(...pivot);
        mesh.position.set(...pivot).negate();
        hinge.add(mesh);
        made.group.add(hinge);
        made.levers.push({ key, hinge, axis: V(...axis), angle });
      } else {
        g.addGroup(0, outer, 0);
        g.addGroup(outer, g.index.count - outer, 1);
        mesh = new THREE.Mesh(g, plastic);
        made.group.add(mesh);
      }
      mesh.castShadow = mesh.receiveShadow = true;
      made.body.push({ name, open: open_, by: { [made.first]: undo(file.take(`${name}_O`, Uint8Array), 1, Uint8Array) } });
    }
    // 1번 구멍과 뒤쪽 엄지 구멍이 함께 열리는 음에서는 뒤가 비쳐 구멍이 하얗게 보인다. 관 속에 어두운 판을 두어 다른 구멍과 같게 보이게 한다
    const [low, high, half] = play.card.map(x => x * 0.001);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, high - low), inside);
    card.position.z = (low + high) / 2;
    card.rotation.x = Math.PI / 2;
    made.group.add(card);
    const touch = open(touchFile_);
    for (const side of 'RL') { made.pose[side] = play.poses[side].map(read); learnTouch(made, side, made.first, touch); }
    made.group.visible = false;
    world.add(made.group);
    kits[id] = made;
    return made;
  }
  /** 모양마다: 눌린 살(점 번호와 이동)과 살이 트인 정도 */
  function learnTouch(made, side, shape, file, before) {
    const steps = file.take(`${side}_${shape}_i`, Uint16Array);
    const n = steps.length;
    const i = undo(steps, 1, Uint16Array);
    const packed = file.take(`${side}_${shape}_v`, Int8Array);
    const v = new Int8Array(n * 4);
    for (let k = 0; k < n; k += 1) for (let c = 0; c < 3; c += 1) v[k * 4 + c] = packed[c * n + k];
    const open7 = file.take(`${side}_${shape}_o`, Uint8Array);
    made.touch[side][shape] = { i, v, open7: before ? plus(open7, before.open7) : open7 };
  }
  function shadeBody(a, b, t) {
    for (const { open: o, by } of kit.body) { const A = by[a]; const B = by[b]; const O = o.array; for (let i = 0; i < O.length; i += 1) O[i] = (A[i] * (1 - t) + B[i] * t) / 127; o.needsUpdate = true; }
  }
  /** 키마다 눌린 정도(1 눌림, 0 올라옴)로 지레를 돌리고 색을 바꾼다 */
  const pushed = {};
  function setKeys(by) {
    for (const { key, hinge, axis, angle } of kit.levers) hinge.quaternion.setFromAxisAngle(axis, angle * (1 - by[key]));
    for (const [key, material] of Object.entries(kit.paint)) paintKey(material, by[key]);
    Object.assign(pushed, by);
  }
  const quality = { step: 0, slow: 0, count: 0 };
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const software = debug && /swiftshader|llvmpipe|software adapter/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
  if (software || compact) quality.step = STEPS.length - 1;
  let kit = buildKit(system, bodyFile, touchFile, playFile);
  kit.group.visible = true;

  // ── 손: 같은 손을 두 번 만들고 왼손은 좌우로 뒤집는다
  const boneAt = name => handData.bones.findIndex(b => b.name === name);
  const FORE = boneAt('forearm');
  const WRIST = boneAt('wrist');
  const JOINTS = kit.play.joints.map(boneAt);
  const N = JOINTS.length;
  const WRIST_J = kit.play.joints.indexOf('wrist');
  function buildHand(side) {
    const root = new THREE.Group();
    root.scale.x = side === 'L' ? -1 : 1;
    world.add(root);
    const press = new Float32Array(5); // 엄지부터 새끼까지 손끝이 눌린 정도
    const skin = createSkinMaterial({ color, normal, surface }, press, softness);
    const nail = createNailMaterial({ color: nailColor, normal: nailNormal }, press, softness);
    const { group, bones, skeleton, meshes } = buildHandMeshes(handData, { skin, nail });
    root.add(group);
    const hand = { side, press, skin, nail, bones, skeleton, wristAt: bones[WRIST].position.clone(), meshes, shells: [] };
    for (const mesh of meshes) {
      const isNail = mesh.name === 'nail';
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.renderOrder = isNail ? 2 : 3;
      // 비치는 손: 깊이만 먼저 그려 겉면 한 겹만 비치게 한다
      const shell = new THREE.SkinnedMesh(mesh.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, side: isNail ? THREE.DoubleSide : THREE.FrontSide }));
      shell.bind(skeleton, mesh.bindMatrix);
      shell.material.transparent = true;
      shell.renderOrder = 1;
      shell.frustumCulled = false;
      shell.visible = false;
      group.add(shell);
      hand.shells.push(shell);
    }
    return hand;
  }
  const hands = { R: buildHand('R'), L: buildHand('L') };
  if (software || compact) {
    for (const h of Object.values(hands)) {
      setShadowQuality(h.skin, 'light');
      setShadowQuality(h.nail, 'light');
    }
    for (const m of glossy) setPlasticQuality(m, 'light');
  }

  // ── 자세를 손에 입힌다
  const now = { p: V(0, 0, 0), r: new THREE.Quaternion(), q: Array.from({ length: N }, () => new THREE.Quaternion()) };
  const back = new THREE.Quaternion();
  const reach = V(0, 0, 0);
  function wear(hand, pose) {
    for (let i = 0; i < N; i += 1) hand.bones[JOINTS[i]].quaternion.copy(pose.q[i]);
    const fore = hand.bones[FORE];
    fore.quaternion.copy(pose.r).multiply(back.copy(pose.q[WRIST_J]).invert());
    fore.position.copy(pose.p).sub(reach.copy(hand.wristAt).applyQuaternion(fore.quaternion));
  }
  const WIDTH = 7 + N * 4; // 길의 한 칸: 손목 자리 3, 손의 방향 4, 관절마다 방향 4
  const next = new THREE.Quaternion();
  /** 길 하나를 푼다. 길이 악기마다 백 개가 넘어 처음 지나갈 때 풀어 둔다 */
  function pathOf(key) {
    const { at, steps, frames, ready } = kit.path;
    if (ready[key]) return ready[key];
    const out = new Float32Array(frames * WIDTH);
    for (let k = 0; k < WIDTH; k += 1) { let v = 0; for (let f = 0; f < frames; f += 1) { v += steps[(at.get(key) * WIDTH + k) * frames + f]; out[f * WIDTH + k] = k < 3 ? v * 1e-5 : v / 32767; } }
    for (let i = 3; i < out.length; i += WIDTH) for (let k = i; k < i + WIDTH - 3; k += 4) { const l = 1 / Math.hypot(out[k], out[k + 1], out[k + 2], out[k + 3]); for (let c = 0; c < 4; c += 1) out[k + c] *= l; }
    ready[key] = out;
    return out;
  }
  /** 두 모양 사이 t(0..1)의 자세 */
  function along(key, t, reverse) {
    const path = pathOf(key);
    const x = (reverse ? 1 - t : t) * (kit.path.frames - 1);
    const i = Math.min(kit.path.frames - 2, Math.floor(x));
    const u = x - i; const a = i * WIDTH; const b = a + WIDTH;
    now.p.set(path[a] + (path[b] - path[a]) * u, path[a + 1] + (path[b + 1] - path[a + 1]) * u, path[a + 2] + (path[b + 2] - path[a + 2]) * u);
    now.r.fromArray(path, a + 3).slerp(next.fromArray(path, b + 3), u);
    for (let k = 0; k < N; k += 1) now.q[k].fromArray(path, a + 7 + k * 4).slerp(next.fromArray(path, b + 7 + k * 4), u);
    return now;
  }

  // ── 피부: 모양마다 한 번만 계산해 둔다
  const inverse = hands.R.skeleton.boneInverses;
  const inHand = new THREE.Matrix4();
  function skinOf(side, k, made = kit) {
    const hand = hands[side];
    const skins = made.skins[side];
    if (skins.has(k)) {
      const skin = skins.get(k);
      if (compact) { skins.delete(k); skins.set(k, skin); }
      return skin;
    }
    const shape = made.play.shapes[side][k];
    const { w, s } = made.play.poses[side][k];
    const { i, v, open7 } = made.touch[side][shape];
    const was = hand.bones.map(b => [b.position.clone(), b.quaternion.clone()]);
    wear(hand, made.pose[side][k]);
    const whole = b => { hand.bones[b].updateMatrix(); const { parent } = handData.bones[b]; return parent < 0 ? hand.bones[b].matrix.clone() : whole(parent).multiply(hand.bones[b].matrix); };
    const model = new Float32Array(hand.bones.length * 12);
    for (let b = 0; b < hand.bones.length; b += 1) { const e = inHand.multiplyMatrices(whole(b), inverse[b]).elements; for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) model[b * 12 + r * 4 + c] = e[c * 4 + r]; }
    const skin = shapeSkin(handData, model, w, { i, v, s, open: open7.map(x => x * 2) });
    if (compact && skins.size >= 4) skins.delete(skins.keys().next().value);
    skins.set(k, skin);
    hand.bones.forEach((b, n) => { b.position.copy(was[n][0]); b.quaternion.copy(was[n][1]); });
    return skin;
  }

  // ── 나머지 음의 눌림·그늘·길을 읽는다
  function learn(made, buffer) {
    const file = open(buffer);
    const { order, paths, frames, keys } = file.head;
    made.track = keys ?? {}; // 길마다 키가 눌린 정도(33칸)
    for (const b of made.body) for (const [note, before] of order.body) b.by[note] = plus(file.take(`${b.name}_O_${note}`, Uint8Array), b.by[before]);
    for (const side of 'RL') for (const [shape, before] of order[side]) learnTouch(made, side, shape, file, made.touch[side][before]);
    made.path = { at: new Map(paths.map((key, i) => [key, i])), steps: file.take('paths', Int16Array).slice(), frames, ready: {} };
    made.whole = true;
  }
  /** 나머지 음은 첫 모습을 그린 뒤에 받는다. 받지 못하면 다시 부를 수 있다 */
  function learnRest() {
    const made = kit;
    if (made.whole) return Promise.resolve();
    made.more ??= unzip(`${made.id}/rest.txt`).then(buffer => {
      learn(made, buffer);
      if (kit !== made) return;
      state.whole = true;
      if (state.wait) setNote(state.wait);
      ahead(made);
    }).finally(() => { made.more = null; });
    return made.more;
  }
  const loading = {};
  /** 다른 악기로 바꾼다. 그 악기에서 마지막에 보던 음으로 가고, 처음이면 가장 낮은 음을 먼저 보여 준다(나머지 음은 learnRest 로 받는다). 받는 사이에 다시 바꾸면 마지막에 고른 것만 남는다 */
  async function setSystem(id) {
    state.asked = id;
    if (!kits[id]) {
      loading[id] ??= Promise.all([unzip(`${id}/body.txt`), unzip(`${id}/touch.txt`), bytes(`${id}/play.json`)]).then(files => buildKit(id, ...files)).finally(() => { delete loading[id]; });
      await loading[id];
    }
    if (disposed || state.asked !== id) return false;
    if (kit.id === id) return true;
    const manual = !state.view && captureView();
    kit.last = state.next ?? state.wait ?? state.note;
    kit.group.visible = false;
    kit.skins.L.clear();
    kit.skins.R.clear();
    for (const key of Object.keys(pushed)) delete pushed[key];
    kit = kits[id];
    kit.group.visible = true;
    state.whole = kit.whole;
    state.move = state.next = state.wait = state.note = null;
    setNote(kit.whole ? kit.last : kit.first, { instant: true });
    if (manual) restoreView(manual);
    else setView(state.view, { instant: true });
    if (kit.whole) ahead(kit); else if (kit.last !== kit.first) setNote(kit.last);
    return true;
  }

  // ── 상태와 움직임
  const state = { note: null, ghost: false, slow: false, view: 'front', syncing: false, move: null, next: null, fly: null, wait: null, whole: false, asked: system };
  const pressOf = (note, side) => { const p = [0, 0, 0, 0, 0]; const { closed, half, press } = kit.play.notes[note]; for (const h of [...closed, ...half]) if (SIDE(h) === side) p[FINGERS[h]] = 0.75; for (const [s, finger] of press) if (s === side) p[finger] = 0.75; return p; };
  /** 길을 가는 동안 키가 눌린 정도 */
  const trackAt = (values, t) => { const x = t * (values.length - 1); const i = Math.min(values.length - 2, Math.floor(x)); return values[i] + (values[i + 1] - values[i]) * (x - i); };
  function advance(u) {
    const { from, to } = state.move;
    const s = ease(clamp(u));
    const by = {};
    for (const [key, side] of Object.entries(kit.play.owner)) {
      const a = kit.play.notes[from][side]; const b = kit.play.notes[to][side];
      const track = kit.track[`${side}:${Math.min(a, b)}-${Math.max(a, b)}`]?.[key];
      by[key] = a !== b && track && s > 0 && s < 1 ? trackAt(track, a > b ? 1 - s : s) : kit.play.notes[s < 1 && a !== b ? from : to].keys[key];
    }
    setKeys(by);
    for (const side of 'RL') {
      const a = kit.play.notes[from][side]; const b = kit.play.notes[to][side]; const hand = hands[side];
      if (a === b) { wear(hand, kit.pose[side][b]); if (u >= 1 || from === to) writeSkin(hand.meshes, skinOf(side, b), skinOf(side, b), 1); } else {
        wear(hand, along(`${side}:${Math.min(a, b)}-${Math.max(a, b)}`, s, a > b));
        writeSkin(hand.meshes, skinOf(side, a), skinOf(side, b), s);
      }
      const A = pressOf(from, side); const B = pressOf(to, side);
      for (let i = 0; i < 5; i += 1) hand.press[i] = A[i] * (1 - s) + B[i] * s;
    }
    shadeBody(from, to, s);
  }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 손이 악기를 통과하지 않도록 미리 계산한 관절 경로를 지킨다.
  // 연타 시 남은 구간을 빨리 끝내고 마지막 요청으로 이어 간다.
  function setNote(note, { instant = false } = {}) {
    if (!(note in kit.play.notes)) throw new RangeError('Unknown pose: ' + note);
    if (!state.whole && note !== kit.first) { state.wait = note; onWait?.(note); return; } // 아직 받는 중이면 다 받은 뒤에 간다
    state.wait = null;
    if (instant || state.move?.manual) state.move = state.next = null;
    if (state.move) {
      if (state.move.from === note) {
        // 되돌아가기. ease(1-u) = 1-ease(u)이므로 손끝 위치는 그대로 이어진다.
        state.move = {from:state.move.to, to:note, u:1-state.move.u};
        state.note = note;
        state.next = null;
      } else state.next = state.move.to === note ? null : note;
      return;
    }
    if (note === state.note && !instant) return;
    const skipMotion = calm && !state.slow;
    state.move = { from: instant || skipMotion || !state.note ? note : state.note, to: note, u: 0 };
    state.note = note;
    if (state.move.from === note) { advance(1); state.move = null; }
    onNote?.(note);
    wake();
  }

  // 측정된 경로 위 임의의 시점에서 멈추고 다시 움직인다. 카메라는 독립적으로 회전한다.
  function seek(from, to, u) {
    if (!state.whole) return;
    if (!state.move?.manual || state.move.from !== from || state.move.to !== to) {
      setNote(from, { instant: true });
      state.move = { from, to, u: 0, manual: true };
    }
    state.move.u = clamp(u);
    advance(state.move.u);
    wake();
  }

  // ── 카메라
  const size = { w: 1, h: 1 };
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 8);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.rotateSpeed = 0.9;
  controls.minDistance = 0.17;
  controls.maxDistance = 3.8;
  controls.maxTargetRadius = 0.52;
  controls.dampingFactor = 0.17;
  let reference = 'front', coasting = false;
  function frameFor(name) {
    const { at, from: dir, w, h, tilt = 0 } = { ...kit.play.views[name], ...framing[kit.id]?.[name] };
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const stand = p => V(...p).applyAxisAngle(RIGHT, lean(tilt));
    return { at: stand(at).multiplyScalar(0.001), dir: stand(dir).normalize(), tilt: lean(tilt), far: Math.max(h, w / camera.aspect) * 0.001 / tan };
  }
  function place(f) { world.rotation.x = f.tilt; controls.target.copy(f.at); camera.position.copy(f.at).addScaledVector(f.dir, f.far); controls.update(); }
  function flyTo(f, instant) {
    if (instant || calm) { place(f); state.fly = null; wake(); return; }
    const d = camera.position.clone().sub(controls.target);
    const far = d.length();
    state.fly = { a: { at: controls.target.clone(), dir: d.divideScalar(far), far, tilt: world.rotation.x }, b: f, u: 0 };
    state.fly.angle = state.fly.a.dir.angleTo(f.dir);
    state.fly.length = 0.7 + 0.25 * state.fly.angle / Math.PI;
    wake();
  }
  const twist = new THREE.Spherical();
  function stepFly(dt) {
    const f = state.fly;
    f.u = Math.min(1, f.u + dt / f.length);
    const t = ease(f.u);
    controls.target.lerpVectors(f.a.at, f.b.at, t);
    world.rotation.x = f.a.tilt + (f.b.tilt - f.a.tilt) * t;
    const A = new THREE.Spherical().setFromVector3(f.a.dir); // 위아래가 뒤집히지 않게 각도로 돈다
    const B = new THREE.Spherical().setFromVector3(f.b.dir);
    let by = B.theta - A.theta;
    if (by > Math.PI) by -= 2 * Math.PI; else if (by < -Math.PI) by += 2 * Math.PI;
    twist.set(1, A.phi + (B.phi - A.phi) * t, A.theta + by * t);
    const far = Math.exp(Math.log(f.a.far) * (1 - t) + Math.log(f.b.far) * t) * (1 + 0.12 * Math.sin(Math.PI * t) * f.angle / Math.PI);
    camera.position.setFromSpherical(twist).multiplyScalar(far).add(controls.target);
    if (f.u >= 1) state.fly = null;
  }
  // 다른 화면에서 들어온 회전이 이전의 관성에 밀리지 않게 한다.
  function clearInertia() {
    coasting = false;
    controls.enableDamping = false;
    const changed = controls.update();
    controls.enableDamping = true;
    return changed;
  }
  function setView(name, { instant = false } = {}) {
    const eye = camera.position.clone(), at = controls.target.clone();
    state.view = reference = kit.play.views[name] ? name : 'front';
    clearInertia();
    controls.target.copy(at); camera.position.copy(eye);
    flyTo(frameFor(reference), instant);
  }
  // 마지막으로 고른 시점을 기준으로 이동과 거리를 정규화한다.
  // 전체에서 돌렸으면 새 악기의 전체가, 엄지를 확대했으면 새 악기의 엄지가 같은 각도에서 보인다.
  function captureView() {
    const base = frameFor(reference);
    const direction = camera.position.clone().sub(controls.target);
    return {
      reference, tilt: world.rotation.x,
      offset: controls.target.clone().sub(base.at).divideScalar(base.far),
      zoom: direction.length() / base.far,
      dir: direction.normalize(),
    };
  }
  function restoreView(view) {
    state.syncing = true;
    try {
      state.view = state.fly = null;
      reference = kit.play.views[view.reference] ? view.reference : 'front';
      const base = frameFor(reference);
      clearInertia();
      place({
        at: base.at.addScaledVector(view.offset, base.far),
        far: base.far * view.zoom, dir: view.dir, tilt: view.tilt,
      });
      wake();
    } finally {
      state.syncing = false;
    }
  }
  function syncFrom(source) {
    if (disposed || state.syncing || source.state.syncing || source.camera === camera) return;
    if (!source.state.view) return restoreView(source.captureView());
    state.syncing = true;
    try { setView(source.state.view, { instant: true }); }
    finally { state.syncing = false; }
  }
  function manualView() {
    state.fly = null;
    state.view = null;
    onManualView?.();
    wake();
  }
  function orbit(dx, dy, zoom = 1) {
    manualView();
    const a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    a.theta += dx;
    a.phi = clamp(a.phi + dy, 0.05, Math.PI - 0.05);
    a.radius *= zoom;
    camera.position.setFromSpherical(a).add(controls.target);
    controls.update();
  }

  function setGhost(on) {
    state.ghost = on;
    for (const hand of Object.values(hands)) {
      hand.skin.userData.ghost.value = on ? 1 : 0;
      hand.nail.transparent = on; hand.nail.opacity = on ? 0.4 : 1; hand.nail.needsUpdate = true;
      for (const m of hand.meshes) m.castShadow = !on;
      for (const s of hand.shells) s.visible = on;
    }
    wake();
  }

  // ── 그리기: 움직일 때만 그린다
  const spin = new THREE.Matrix4();
  const away = V(0, 0, 0);
  function applyQuality(i, moving = true) {
    const s = STEPS[i];
    const ratio = compact ? Math.min(globalThis.devicePixelRatio || 1, 1.5, (software ? 360 : 640) / Math.max(size.w, size.h)) :
      software ? Math.min(1, (moving ? 360 : 820) / Math.max(size.w,size.h)) :
      Math.min(globalThis.devicePixelRatio || 1, moving ? s.ratio : 2);
    if (Math.abs(renderer.getPixelRatio() - ratio) > 0.01) renderer.setPixelRatio(ratio);
    const map = software || compact ? 512 : s.map;
    if (sun.shadow.mapSize.x !== map) { sun.shadow.mapSize.setScalar(map); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  }
  function draw() {
    camera.updateMatrixWorld();
    const far = camera.position.distanceTo(controls.target);
    const cover = clamp(far * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * Math.max(1, camera.aspect) * 1.35, 0.09, 0.62);
    const c = sun.shadow.camera;
    if (Math.abs(c.right - cover) > cover * 0.02) { c.left = c.bottom = -cover; c.right = c.top = cover; c.updateProjectionMatrix(); }
    softness.set(((LIGHT_FAR - LIGHT_NEAR) * LIGHT_SIZE) / (cover * 2), 0.0006 * 0.36 / cover, 0.009 * 0.36 / cover);
    sun.target.position.copy(controls.target);
    sun.position.copy(controls.target).addScaledVector(away.copy(LIGHT).applyQuaternion(camera.quaternion), 1.12);
    turn.setFromRotationMatrix(spin.makeRotationFromQuaternion(camera.quaternion).transpose());
    scene.environmentRotation.copy(turn);
    renderer.shadowMap.needsUpdate = true;
    scene.updateMatrixWorld();
    for (const h of Object.values(hands)) for (const m of h.meshes) m.skeleton.update();
    renderer.render(scene, camera);
  }
  let frame = 0;
  let last = 0;
  let rest = 0;
  function loop(time) {
    frame = 0;
    const dt = last ? Math.min(0.12, (time - last) / 1000) : 1 / 60;
    if (last && !still) { // 느린 기기에서는 단계를 낮춘다
      quality.slow += time - last; quality.count += 1;
      if (quality.count >= 24) { if (quality.slow / quality.count > 36 && quality.step < STEPS.length - 1) { quality.step += 1; for (const h of Object.values(hands)) { setShadowQuality(h.skin, STEPS[quality.step].shade); setShadowQuality(h.nail, STEPS[quality.step].shade); } for (const m of glossy) setPlasticQuality(m, STEPS[quality.step].shade); } quality.slow = quality.count = 0; }
    }
    last = time;
    let busy = false;
    if (state.move && !state.move.manual) {
      const duration = state.next ? .23 : (state.slow ? 1.6 : MOVE);
      state.move.u = Math.min(1, state.move.u + dt / duration);
      advance(state.move.u);
      if (state.move.u >= 1) {
        state.move = null; const { next } = state; state.next = null;
        if (next) setNote(next); else onRest?.(state.note);
      }
      busy = true;
    }
    if (state.fly) { stepFly(dt); controls.update(); busy = true; }
    else if (controls.update()) { coasting = !state.view; busy = true; }
    else if (coasting && !clearInertia()) {
      // OrbitControls의 알림 임계값보다 작은 마지막 회전도 비교 중인 다른 악기에 전한다.
      controls.dispatchEvent({ type: 'change' });
    }
    applyQuality(quality.step, busy || quality.step === 0);
    draw();
    if (busy) { rest = 0; frame ||= requestAnimationFrame(loop); } else {
      last = 0; quality.slow = quality.count = 0;
      if (!compact && quality.step > 0 && !rest) rest = setTimeout(() => { rest = 0; if (!frame) { applyQuality(quality.step, false); draw(); } }, 160); // 멈추면 한 번 더 또렷하게
    }
  }
  let disposed = false;
  function wake() { if (disposed) return; if (rest) { clearTimeout(rest); rest = 0; } if (!frame) frame = requestAnimationFrame(loop); }
  controls.addEventListener('change', wake);
  controls.addEventListener('start', manualView);

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const manual = !state.view && captureView();
    size.w = Math.max(1, box.width); size.h = Math.max(1, box.height);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    if (manual) restoreView(manual);
    else {
      const f = frameFor(state.view);
      if (state.fly) state.fly.b = f; else place(f);
    }
    wake();
  }
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas.parentElement);

  // 피부 셰이더를 받지 못하는 기기에서는 기본 재질로 그린다
  renderer.debug.onShaderError = () => {
    if (state.plain) return;
    state.plain = true;
    const plain = createPlainMaterials({ color, normal, surface, nailColor });
    for (const h of Object.values(hands)) for (const m of h.meshes) m.material = m.name === 'nail' ? plain.nail : plain.skin;
    wake();
  };
  canvas.addEventListener('webglcontextrestored', wake);

  /** 쉬는 틈에 나머지 손 모양을 계산해 둔다 */
  function ahead(made) {
    if (compact) return;
    const todo = [...'RL'].flatMap(side => made.play.shapes[side].map((_, k) => [side, k, made]));
    const later = globalThis.requestIdleCallback ?? (f => setTimeout(f, 120));
    const one = () => { if (disposed || kit !== made) return; if ((state.move && !state.move.manual) || state.fly) { setTimeout(() => later(one), 200); return; } const job = todo.shift(); if (!job) return; skinOf(...job); later(one); };
    later(one);
  }

  /** 화면을 닫을 때: 그리기를 멈추고 그래픽 자원을 돌려준다 */
  function dispose() {
    disposed = true;
    cancelAnimationFrame(frame);
    clearTimeout(rest);
    watcher.disconnect();
    controls.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  resize();
  return { dispose, state, renderer, camera, controls, setNote, setView, setGhost, setSystem, learnRest, draw, wake, hands, world, pushed, seek, orbit, syncFrom, captureView, get play() { return kit.play; }, get system() { return kit.id; } };
}

// 리코더 플라스틱(ABS) 재질. 정점마다 얼마나 트였는지(aOpen)를 받아 구멍 속과 손가락 밑을 어둡게 한다.
import * as THREE from './vendor/three.module.min.js';
import { SOFT_SHADOW, replaceOrThrow, setShadowQuality, withSoftShadow } from './skin.js';

// 가리는 것을 몇 점으로 찾다가 놓친 화소가 흰 점으로 남지 않게, 여유가 있는 기기에서는 놓쳐도 좁게 한 번 더 잰다
const STEADY_SHADOW = replaceOrThrow(
  replaceOrThrow(SOFT_SHADOW, 'if (hits < .5) return 1.;', '\n#if SHADOW_TAPS < 20\n  if (hits < .5) return 1.;\n#endif\n'),
  'clamp((c.z - block / hits) * uShadow.x, uShadow.y, uShadow.z)',
  '(hits < .5 ? uShadow.y : clamp((c.z - block / hits) * uShadow.x, uShadow.y, uShadow.z))',
);

const OPEN_VERTEX = 'attribute float aOpen; varying float vOpen;\nvoid main() {\n  vOpen = aOpen;';

/** inside: 관 속 면. 거의 옆으로 선 면이 깊이 오차로 겉면을 뚫고 비치지 않게, 기운 만큼 뒤로 물려 그린다 */
export function createPlastic(turn, softness, inside = false) {
  const m = new THREE.MeshPhysicalMaterial({ name: 'Plastic', color: 0xfff4dc, vertexColors: true, roughness: 0.44, clearcoat: 0.35, clearcoatRoughness: 0.28, envMapIntensity: 0.95, polygonOffset: inside, polygonOffsetFactor: 2, polygonOffsetUnits: 1 });
  m.envMapRotation = turn;
  m.customProgramCacheKey = () => 'plastic';
  setPlasticQuality(m, 'full');
  m.onBeforeCompile = shader => {
    shader.uniforms.uShadow = { value: softness };
    shader.vertexShader = shader.vertexShader.replace('void main() {', OPEN_VERTEX);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vOpen; float gSh = 1.;\nvoid main() {')
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${STEADY_SHADOW}`)
      .replace('#include <lights_fragment_begin>', withSoftShadow(THREE.ShaderChunk.lights_fragment_begin, ' directLight.color *= gSh;')) // 멀리서 드리운 그림자일수록 부드럽다
      .replace('#include <aomap_fragment>', /* glsl */`
  { float open = clamp( vOpen, 0., 1. );
    reflectedLight.indirectDiffuse *= mix( vec3( .10, .055, .04 ), vec3( 1. ), pow( open, 1.1 ) ); // 손 가까이에서는 살빛이 돈다
    reflectedLight.indirectSpecular *= mix( .08, 1., open );
    reflectedLight.directDiffuse *= mix( .30, 1., smoothstep( .02, .35, open ) );
    clearcoatSpecularIndirect *= mix( .05, 1., smoothstep( .15, .8, open ) ); }`);
  };
  return m;
}

/** 밋밋한 상아색에서는 부드러운 그림자의 알갱이가 눈에 띄어, 여유가 있는 기기에서는 더 촘촘하게 잰다 */
export function setPlasticQuality(material, quality) {
  setShadowQuality(material, quality);
  if (quality === 'full') Object.assign(material.defines, { SHADOW_SEARCH: 10, SHADOW_TAPS: 32 });
}

/** 키: 관과 같은 재질이고, 눌리면 금색으로 바뀐다 */
const REST = new THREE.Color('#b7a685').multiply(new THREE.Color(0xfff4dc));
const DOWN = new THREE.Color('#dda348').multiply(new THREE.Color(0xfff4dc));
export function createKeyPlastic(turn, softness) {
  const m = createPlastic(turn, softness);
  m.name = 'Key';
  m.vertexColors = false;
  m.color.copy(DOWN);
  return m;
}
export function paintKey(material, pushed) { material.color.lerpColors(REST, DOWN, Math.min(1, Math.max(0, pushed))); }

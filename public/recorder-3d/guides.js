import * as THREE from './hands3d/vendor/three.module.min.js';

// holes_baroque.json, holes_german.json과 각 악기의 hole_layout.json.
// GLB의 좌표는 무대 기준 [-x, z, y]로 변환했다. 중심, 바깥 법선, 반지름(mm).
// R6·R7은 두 구멍을 함께 감싸는 자리, a·b는 각 구멍, K는 키의 손가락 판이다.
const soprano = {
  T0:  [[0,-10.25,60.566],[0,-1,-.006],2.75],
  L1:  [[0,10.212,55.566],[0,1,-.0121],2.45],
  L2:  [[0,9.972,34.574],[0,1,-.011],2.734],
  L3:  [[0,9.714,11.29],[0,1,-.0114],2.891],
  R4:  [[0,9.451,-11.427],[0,1,-.0116],1.95],
  R5:  [[0,9.162,-35.006],[0,1,-.0148],2.715],
  R6:  [[0,8.922,-54.9],[0,1,0],5.44],
  R7:  [[5.429,9.674,-79.576],[.4894,.8721,0],5.44],
  R6a: [[2.299,8.055,-54.23],[.2745,.9616,-.0063],2.332],
  R6b: [[-2.722,7.914,-55.504],[-.3252,.9456,-.005],1.637],
  R7a: [[7.171,7.672,-78.945],[.6814,.729,.0647],2.332],
  R7b: [[2.795,10.208,-80.219],[.2635,.9625,.0643],1.637],
};
const german = {
  ...soprano,
  R4: [[0,9.443,-12.191],[0,1,-.0115],2.715],
  R5: [[0,9.151,-35.77],[0,1,-.0148],1.95],
};
const alto = {
  T0:  [[0,-13.5,88.3],[0,-1,-.0084],3.25],
  L1:  [[0,13.4,82.3],[0,1,-.0148],3],
  L2:  [[0,13,50.9],[0,1,-.0114],3.55],
  L3:  [[-1.5,12.6,16.7],[-.1181,.9929,-.0116],3.65],
  R4:  [[0,12.2,-16.7],[0,1,-.0107],2.85],
  R5:  [[0,11.9,-50.7],[0,1,-.0091],3.55],
  R6:  [[.2,11.7,-77.7],[.0171,1,-.0095],6.6],
  R7:  [[8,11.6,-108],[.568,.823,.0562],6.3],
  R6a: [[3,10.5,-77.6],[.2735,.9618,-.0094],2.45],
  R6b: [[-2.7,10.6,-77.7],[-.2436,.9698,-.0097],1.45],
  R7a: [[9.7,9.3,-107.7],[.7186,.6932,.0561],2.3],
  R7b: [[4.9,12.5,-108.5],[.3651,.9293,.0563],1.6],
};
const tenor = {
  T0:  [[0,-15.6,119.1],[0,-1,-.0034],3.8],
  L1:  [[0,15.6,99.1],[0,1,-.0035],4],
  L2:  [[0,15.5,61.3],[0,1,-.0035],4.5],
  L3:  [[-4,14.8,24.2],[-.2614,.9652,-.0067],4.2],
  R4:  [[-2.1,14.7,-24.2],[-.1414,.9899,-.0043],3.55],
  R5:  [[-2.9,14.4,-71.1],[-.197,.9804,-.0041],4.5],
  R6:  [[-.5,14.5,-102.2],[-.0345,.9994,-.0046],6.4],
  R6a: [[1.8,13.6,-102],[.131,.9914,-.0046],2.6],
  R6b: [[-3.5,13.3,-102.4],[-.2552,.9669,-.0047],1.7],
  K7a: [[5.3,23.4,-122.9],[.2198,.9755,0],2.65],
  K7b: [[13.1,20,-122.7],[.5476,.8368,0],2.65],
};
const bass = {
  T0:  [[0,-20.6,189.7],[0,-1,-.0048],4],
  L1:  [[0,20.6,159.7],[0,1,-.0041],4.7],
  L2:  [[0,20.4,117.7],[0,1,-.0036],4.2],
  K3:  [[0,25.85,100.4],[0,1,0],4.5],
  K4:  [[-.8,24.25,-99],[-.0349,.9994,0],4.5],
  R5:  [[-8.2,16.1,-128.1],[-.453,.8913,-.0166],5.3],
  R6:  [[-1.4,17.6,-157.1],[-.0793,.9968,-.0113],7.4],
  R6a: [[1.3,16.9,-156.2],[.0793,.9968,-.0112],3.2],
  R6b: [[-4.7,16.2,-158.8],[-.2779,.9605,-.0114],2.15],
  K7a: [[18.8,23.2,-175.6],[.6293,.7771,0],3.3],
  K7b: [[25.5,15.6,-175.2],[.8526,.5225,0],3.3],
};
const locations = { soprano, german, alto, tenor, bass };
const widths = { soprano:.52, german:.52, alto:.64, tenor:.73, bass:.88 };
const identifiers = ['T0','L1','L2','L3','R4','R5','R6','R7'];

// 관의 곡률에 맞춰 고리를 휘어 옆에서도 관에 붙도록 한다.
function guideGeometry(pos,normal,radius,tube,isKey) {
  const geometry = new THREE.TorusGeometry(radius,tube,8,56);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),normal));
  if (!isKey) {
    const radial = new THREE.Vector3(pos[0],pos[1],0);
    const r = radial.length();
    radial.normalize();
    const v = new THREE.Vector3();
    const p = geometry.attributes.position;
    for (let i=0; i<p.count; ++i) {
      v.fromBufferAttribute(p,i);
      const x = v.x*radial.y - v.y*radial.x;
      v.addScaledVector(radial, Math.sqrt(Math.max(0,r*r-x*x)) - r);
      p.setXYZ(i,v.x,v.y,v.z);
    }
  }
  return geometry.scale(.001,.001,.001);
}

export function createGuides(stage) {
  const open = new THREE.MeshBasicMaterial({ color: 0x226ac4, toneMapped: false });
  const close = new THREE.MeshBasicMaterial({ color: 0xe18419, toneMapped: false });
  const rings = new Map();
  function show(id,pressed) {
    const key = stage.system + id;
    let ring = rings.get(key);
    if (!ring) {
      const [pos,normal,radius] = locations[stage.system][id];
      const n = new THREE.Vector3(...normal).normalize();
      const isKey = id.startsWith('K');
      const margin = isKey ? 0 : id === 'R6' || id === 'R7' ? .65 : id.length === 3 ? 1.1 : 1.7;
      const tube = widths[stage.system];
      ring = new THREE.Mesh(guideGeometry(pos,n,radius+margin,tube,isKey),open);
      ring.position.set(...pos).addScaledVector(n,tube*.85).multiplyScalar(.001);
      // 키를 누를 때 손가락 판(A)과 고리가 같은 지레를 따라 움직인다.
      const parent = isKey ? stage.world.getObjectByName(stage.system+'/'+id+'A') : stage.world;
      parent.add(ring);
      rings.set(key,ring);
    }
    ring.material = pressed ? close : open;
    ring.visible = true;
  }
  return function update(mask,previous) {
    for (const ring of rings.values()) ring.visible = false;
    const layout = locations[stage.system];
    if (mask) identifiers.forEach((id,i) => {
      const to = mask[i], from = previous?.[i] ?? '1';
      if (from === to) return;
      if (i === 7 && layout.K7a) {
        // 테너·베이스의 부분 운지는 바깥 키만 누른다.
        if ((to === '1') !== (from === '1')) show('K7a',to === '1');
        if ((to === '0') !== (from === '0')) show('K7b',to !== '0');
      } else if (i >= 6 && (to === 'p' || from === 'p')) {
        const large = from === '0' || to === '0';
        show(id + (large ? 'a' : 'b'),large ? to !== '0' : to === '1');
      } else {
        show(layout['K'+i] ? 'K'+i : id,to === '1');
      }
    });
    stage.wake();
  };
}

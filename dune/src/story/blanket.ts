// 우유의 후드 담요: 하얀 수건 천에 회색 물방울무늬. 마지막 밤에 식빵 자세로 덮고 잔다
import * as THREE from 'three';
import { smin, surfaceNets, type V3 } from '../cat';
import { clamp, lerp, smoothstep } from '../terrain';

const len = Math.hypot;
const ball = (x: number, y: number, z: number, c: V3, r: V3) => (len((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(...r);
const rod = (x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number) => {
  const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2), 0, 1);
  return len(x - a[0] - v[0] * t, y - a[1] - v[1] * t, z - a[2] - v[2] * t) - lerp(ra, rb, t);
};
/** 천: 덩어리의 겉껍질만 남기고 cut을 도려낸다. 도려낸 가장자리는 접어 박은 단처럼 도톰하다 */
const cloth = (solid: number, cut: number, thick = 0.011) => -smin(-(Math.abs(solid) - thick - 0.009 * smoothstep(0.035, 0.012, cut)), cut, 0.014);

/** 후드. 우유 머리의 좌표에 놓인다. 꼭지는 뒤로 처지고, 앞은 아치로 열렸다가 가슴에서 여며진다 */
function hoodSdf(x: number, y: number, z: number) {
  const a = Math.atan2(x, z + 0.06), low = smoothstep(-0.02, -0.3, y);
  let d = ball(x, y, z, [0, 0.055, -0.03], [0.272, 0.265, 0.262]);
  d = smin(d, ball(x, y, z, [0.03, 0.275, -0.13], [0.085, 0.075, 0.13]), 0.15);
  d = smin(d, rod(x, y, z, [0, 0, -0.05], [0, -0.27, -0.06], 0.262, 0.292), 0.06);
  d += 0.006 * Math.sin(Math.atan2(x, y + 0.02) * 6 + 1.3 * Math.sin(y * 9)) * smoothstep(0.1, 0.24, len(x, y + 0.02));
  d -= low * (0.016 + 0.014 * Math.sin(a * 7 + 0.8));
  d -= 0.012 * smoothstep(-0.01, 0.01, x * 0.9 + y + 0.26) * low * smoothstep(0.1, 0.18, z); // 한쪽 자락이 위로 겹친다
  // 얼굴 구멍: 위는 둥글고 아래는 가슴 쪽으로 뾰족하게 모인다
  const wide = y > -0.05 ? 0.2 * Math.sqrt(Math.max(0, 1 - ((y + 0.05) / 0.192) ** 2)) : 0.2 * (1 - smoothstep(-0.05, -0.33, y) ** 1.25);
  const face = Math.max((Math.abs(x + 0.012 * low) - wide) * 0.75, y - 0.142, 0.03 - z);
  return cloth(d, Math.min(face, (y + 0.325 + 0.03 * Math.cos(a) + 0.012 * Math.sin(a * 5)) * 0.95), 0.012);
}

/** 몸을 덮는 자락. 우유가 식빵을 구울 때의 몸통 좌표에 놓인다 */
function capeSdf(x: number, y: number, z: number) {
  const low = smoothstep(0.34, 0, y), a = Math.atan2(x, (z + 0.05) * 0.7);
  let d = rod(x, y, z, [0, 0.2, -0.32], [0, 0.22, 0.2], 0.29, 0.285);
  d = smin(d, rod(x, y, z, [0, 0.28, 0.2], [0, 0.46, 0.36], 0.235, 0.17), 0.1);
  d = (d - low * (0.045 + 0.02 * Math.sin(a * 9 + 1.6 * Math.sin(a * 3)))) * lerp(1, 0.86, low); // 바닥에서 퍼지며 주름진다
  const open = Math.max(Math.abs(x) - (0.26 - y) * 0.74, 0.22 - z) * 0.8;
  return cloth(d, Math.min(open, y + 0.03, Math.max(0.5 - y, 0.26 - z)), 0.012 + 0.005 * low);
}

/** 물방울을 고르게 흩뿌리고, 꼭짓점마다 가장 가까운 물방울까지의 거리를 적는다 */
function dots(g: THREE.BufferGeometry, gap: number) {
  const p = g.attributes.position, at: number[] = [], out = new Float32Array(p.count); let h = 7;
  for (let i = 0; i < 14000; i++) {
    h = (h * 16807) % 2147483647; const k = h % p.count, x = p.getX(k), y = p.getY(k), z = p.getZ(k); let free = true;
    for (let j = 0; j < at.length && free; j += 3) free = len(x - at[j], y - at[j + 1], z - at[j + 2]) > gap;
    if (free) at.push(x, y, z);
  }
  for (let i = 0; i < p.count; i++) { let m = 1; for (let j = 0; j < at.length; j += 3) m = Math.min(m, len(p.getX(i) - at[j], p.getY(i) - at[j + 1], p.getZ(i) - at[j + 2])); out[i] = m; }
  g.setAttribute('aDot', new THREE.BufferAttribute(out, 1)); return g;
}

function towel() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDot; varying float vDot; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDot=aDot; vRest=position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vDot; varying vec3 vRest;
        float th(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
        float tn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(th(i),th(i+vec3(1,0,0)),f.x),mix(th(i+vec3(0,1,0)),th(i+vec3(1,1,0)),f.x),f.y),mix(mix(th(i+vec3(0,0,1)),th(i+vec3(1,0,1)),f.x),mix(th(i+vec3(0,1,1)),th(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float loops(vec3 p){ return tn(p*190.)*.6+tn(p*420.)*.4; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float f=loops(vRest); vec3 a=vec3(.90,.875,.83)*(.8+.3*f); diffuseColor.rgb=mix(vec3(.135,.135,.17)*(.7+.6*f),a,smoothstep(.0082,.0128,vDot+(f-.5)*.006)); }`)
      .replace('#include <normal_fragment_maps>', `
        { float e=.0016; float q0=loops(vRest); vec3 g=vec3(loops(vRest+vec3(e,0.,0.))-q0,loops(vRest+vec3(0.,e,0.))-q0,loops(vRest+vec3(0.,0.,e))-q0)/e; normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*.0016); }`);
  };
  m.customProgramCacheKey = () => 'towel';
  return m;
}

export function hoodedBlanket() {
  const mat = towel(), make = (f: (x: number, y: number, z: number) => number, min: V3, max: V3, cell: number, gap: number) => { const o = new THREE.Mesh(dots(surfaceNets(f, min, max, cell), gap), mat); o.castShadow = o.receiveShadow = true; return o; };
  const hood = make(hoodSdf, [-0.38, -0.4, -0.43], [0.38, 0.42, 0.36], 0.0098, 0.056), cape = make(capeSdf, [-0.46, -0.06, -0.78], [0.46, 0.62, 0.66], 0.012, 0.058);
  return { hood, cape, dispose() { hood.geometry.dispose(); cape.geometry.dispose(); mat.dispose(); } };
}

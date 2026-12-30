// 幾何積木：把大量基本形狀合併成少數網格，降低 draw call
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { U } from './world.js';

export const MAT = {
  std: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 }),
  smooth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .75 }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .06, metalness: .55, envMapIntensity: 1.5 }),
  emit: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const cc = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
export class Kit {
  constructor() { this.b = {}; }
  add(g, color, x = 0, y = 0, z = 0, o = {}) {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    E3.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); g.applyMatrix4(M.compose(V.set(x, y, z), Q.setFromEuler(E3), o.s ? S.set(...o.s) : S.set(1, 1, 1)));
    cc.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3), j = o.jit || 0;
    for (let i = 0; i < n; i += 3) { const f = 1 + (Math.random() - .5) * j; for (let k = 0; k < 3; k++) c.set([cc.r * f, cc.g * f, cc.b * f], (i + k) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); (this.b[o.m || 'std'] ||= []).push(g); return this;
  }
  box(w, h, d, c, x, y, z, o) { return this.add(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, o); }
  cyl(r0, r1, h, c, x, y, z, o = {}) { return this.add(new THREE.CylinderGeometry(r1, r0, h, o.n || 14), c, x, y + h / 2, z, o); }
  cone(r, h, c, x, y, z, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.n || 12), c, x, y + h / 2, z, o); }
  ball(r, c, x, y, z, o = {}) { return this.add(new THREE.SphereGeometry(r, o.n || 14, o.k || 10), c, x, y, z, o); }
  ico(r, c, x, y, z, o = {}) { return this.add(new THREE.IcosahedronGeometry(r, o.d || 0), c, x, y, z, o); }
  tor(r, t, c, x, y, z, o = {}) { return this.add(new THREE.TorusGeometry(r, t, 7, o.n || 28, o.arc || Math.PI * 2), c, x, y, z, o); }
  cap(r, l, c, x, y, z, o = {}) { return this.add(new THREE.CapsuleGeometry(r, l, 4, 12), c, x, y, z, o); }
  // 人字屋頂：w 沿 x、d 沿 z，屋脊沿 x
  roof(w, h, d, c, x, y, z, o = {}) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return this.add(g, c, x, y, z, o);
  }
  ext(shape, depth, c, x, y, z, o) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 }); g.translate(0, 0, -depth / 2); return this.add(g, c, x, y, z, o); }
  build(shadow = true) {
    const G = new THREE.Group();
    for (const k in this.b) { const m = new THREE.Mesh(mergeGeometries(this.b[k]), MAT[k]); m.castShadow = shadow && k !== 'emit'; m.receiveShadow = k !== 'emit'; G.add(m); }
    return G;
  }
}
export function sign(text, w, h, { bg = '#0f4c4a', fg = '#fff', sub = '', px = 512 } = {}) {
  const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w); const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.globalAlpha = .55; g.lineWidth = px / 100; g.strokeRect(px / 50, px / 50, c.width - px / 25, c.height - px / 25); g.globalAlpha = 1;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = (s, t, max) => { do { g.font = `700 ${s}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; s -= 2; } while (g.measureText(t).width > max && s > 8); };
  f(c.height * (sub ? .42 : .56), text, c.width * .86); g.fillText(text, c.width / 2, c.height * (sub ? .4 : .53));
  if (sub) { f(c.height * .2, sub, c.width * .86); g.fillText(sub, c.width / 2, c.height * .74); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .6, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .18 }));
}
// 隨風擺動的材質：sway(y) 越高擺幅越大
export function swayMat(opts, amp, cloth = false) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = s => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; s.uniforms.uWindDir = U.uWindDir;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;uniform vec2 uWindDir;').replace('#include <project_vertex>', cloth ? `
      { float q=uv.x; transformed.z+=sin(q*7.-uTime*(4.+uWind*7.)+position.y*.8)*q*(.10+.22*uWind); transformed.y-=q*q*(1.-min(uWind,1.))*${amp.toFixed(2)}; }
      #include <project_vertex>` : `
      vec4 mvPosition=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      mvPosition=instanceMatrix*mvPosition; vec3 o3=instanceMatrix[3].xyz;
      #else
      vec3 o3=vec3(0.);
      #endif
      { float k=max(position.y,0.); float g=.55+.45*sin(uTime*1.1+dot(o3.xz,uWindDir)*.16); float w=(sin(uTime*(2.2+uWind*2.)+o3.x*.7+o3.z*.5)*.35+g)*uWind*k*k*${amp.toFixed(4)}; mvPosition.xz+=uWindDir*w; }
      mvPosition=modelViewMatrix*mvPosition; gl_Position=projectionMatrix*mvPosition;`);
  };
  m.customProgramCacheKey = () => 'sway' + amp + cloth; return m;
}
export function flag(w, h, color) {
  const g = new THREE.PlaneGeometry(w, h, 14, 3); g.translate(w / 2, 0, 0);
  const m = new THREE.Mesh(g, swayMat({ color, side: THREE.DoubleSide, roughness: .8 }, h * .7, true)); m.castShadow = true; return m;
}

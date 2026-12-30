// 地形、海洋、天空與日照
import * as THREE from 'three';

export const N = 1024;
export const U = {
  uTime: { value: 0 }, uWind: { value: 0.6 }, uWindDir: { value: new THREE.Vector2(-0.6, 0.8) },
  uTide: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.6, 0.6) }, uSunCol: { value: new THREE.Color() },
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uFogD: { value: 0.0005 },
};
export let H = null;            // Float32Array 高程（世界單位）
const clears = [];              // 不種樹的範圍
export const clear = (x, z, r) => clears.push([x, z, r]);
export const isClear = (x, z) => clears.some(c => (x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] ** 2);

export async function loadHeights(onProgress) {
  const res = await fetch('assets/height.bin');
  if (!res.ok) throw new Error('地形資料載入失敗');
  const buf = await res.arrayBuffer(); onProgress?.();
  const u = new Uint16Array(buf); H = new Float32Array(N * N);
  for (let i = 0; i < H.length; i++) H[i] = u[i] / 65535 * 64 - 20;
  for (let k = 0; k < 3; k++) { const s = H.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i; if (s[q] > 1.3 || s[q] < -1) continue; const v = (s[q] * 4 + 2 * (s[q - 1] + s[q + 1] + s[q - N] + s[q + N]) + s[q - N - 1] + s[q - N + 1] + s[q + N - 1] + s[q + N + 1]) / 16; if (Math.abs(v - s[q]) < 1.2) H[q] = v; } }
}
export function height(x, z) {
  const fx = Math.min(N - 1.001, Math.max(0, x + 511.5)), fz = Math.min(N - 1.001, Math.max(0, z + 511.5));
  const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, k = j * N + i;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
function edit(x, z, R, fn) {
  for (let j = Math.max(0, Math.floor(z + 511 - R)); j <= Math.min(N - 1, z + 513 + R); j++)
    for (let i = Math.max(0, Math.floor(x + 511 - R)); i <= Math.min(N - 1, x + 513 + R); i++) {
      const d = Math.hypot(i - 511.5 - x, j - 511.5 - z); if (d < R) H[j * N + i] = fn(H[j * N + i], d);
    }
}
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function flatten(x, z, r, h, blend = r * 0.8) {
  edit(x, z, r + blend, (v, d) => v <= 0 ? v : h + (v - h) * smooth(r, r + blend, d)); clear(x, z, r);
}
export function dig(x, z, r, h) { edit(x, z, r + 2, (v, d) => h + (v - h) * smooth(r - 2, r + 2, d)); }

// 道路：沿路平整地形並產生路面
export function makeRoad(pts, closed, width) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), closed, 'centripetal');
  const n = Math.ceil(c.getLength() / 1.5), P = c.getSpacedPoints(n);
  let ys = P.map(p => Math.max(0.45, height(p.x, p.z)));
  for (let k = 0; k < 14; k++) ys = ys.map((y, i) => (ys[closed ? (i + n - 1) % n : Math.max(0, i - 1)] + y * 2 + ys[closed ? (i + 1) % n : Math.min(n, i + 1)]) / 4);
  if (closed) ys[n] = ys[0];
  P.forEach((p, i) => { p.y = ys[i]; });
  P.forEach((p, i) => { edit(p.x, p.z, width * 1.7, (v, d) => v < 0.05 ? v : p.y + (v - p.y) * smooth(width * 0.7, width * 1.7, d)); if (i % 2 === 0) clear(p.x, p.z, width * 0.95); });
  return { P, closed, width, curve: new THREE.CatmullRomCurve3(closed ? P.slice(0, n) : P, closed) };
}
export function roadMesh(r) {
  const pos = [], uv = [], idx = [], t = new THREE.Vector3(); let L = 0;
  r.P.forEach((p, i) => {
    const a = r.P[Math.max(0, i - 1)], b = r.P[Math.min(r.P.length - 1, i + 1)];
    t.subVectors(b, a).setY(0).normalize(); if (i) L += p.distanceTo(r.P[i - 1]);
    for (const s of [-1, 0, 1]) {
      const x = p.x - t.z * s * r.width / 2, z = p.z + t.x * s * r.width / 2;
      pos.push(x, Math.max(p.y, height(x, z)) + 0.14, z); uv.push(s * 0.5 + 0.5, L);
    }
    if (i) for (const k of [0, 1]) { const q = (i - 1) * 3 + k; idx.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) { idx.reverse(); g.setIndex(idx); g.computeVertexNormals(); }
  const m = new THREE.MeshStandardMaterial({ color: 0x6d6b66, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vR;').replace('#include <color_fragment>', `
      float e=abs(vR.x-.5); float fw=fwidth(vR.x)+.004;
      float line=(1.-smoothstep(.012,.012+fw,e))*step(.5,fract(vR.y*.25));
      float edge=1.-smoothstep(.008,.008+fw,abs(e-.44));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.72,.36),line*.8); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85),edge*.6);`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

// 雜訊貼圖：R 為平滑雜訊、G 為四層碎形雜訊，週期 64 格；以貼圖取代逐像素計算，內顯也能順跑
const noiseTex = (() => {
  const S = 512, P = 64, g = new Float32Array(P * P).map(() => Math.random()), d = new Uint16Array(S * S * 2), q = (x, y) => g[((y % P + P) % P) * P + ((x % P + P) % P)];
  const v = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = x / 8, Y = y / 8; let f = 0, a = .5; for (let o = 1; o < 9; o *= 2) { f += a * v(X * o + o * 7, Y * o + o * 3); a /= 2; } d[(y * S + x) * 2] = THREE.DataUtils.toHalfFloat(v(X, Y)); d[(y * S + x) * 2 + 1] = THREE.DataUtils.toHalfFloat(f); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
})();
U.uN = { value: noiseTex };
export const NOISE = `uniform sampler2D uN;
float vn(vec2 p){return texture2D(uN,p/64.).r;} float fbm(vec2 p){return texture2D(uN,p/64.).g;}`;

export function makeTerrain(albedo, focus, coarse) {
  albedo.colorSpace = THREE.SRGBColorSpace; albedo.anisotropy = 8; albedo.flipY = false;
  const mat = new THREE.MeshStandardMaterial({ map: albedo, roughness: 0.96, metalness: 0 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uTide: U.uTide, uHor: U.uHor, uN: U.uN });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform float uTime,uTide;uniform vec3 uHor;' + NOISE)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 c=diffuseColor.rgb; float dist=length(vViewPosition); float near=1.-smoothstep(60.,260.,dist);
      vec3 gn=normalize(cross(dFdx(vW),dFdy(vW))); float steep=1.-abs(gn.y);
      float n1=fbm(vW.xz*.55),n2=fbm(vW.xz*2.7+7.),n3=vn(vW.xz*9.);
      float green=clamp((c.g-max(c.r,c.b))*14.,0.,1.); float sandy=smoothstep(.02,.10,c.r-c.b)*(1.-green);
      vec3 grass=mix(vec3(.085,.135,.035),vec3(.27,.31,.105),n1*.75+n2*.45);
      c=mix(c,mix(c,grass,.55),green*near);
      c*=1.+((n1-.47)*.5+(n2-.47)*.42+(n3-.5)*.16)*near*(1.-sandy*.6);
      float rock=smoothstep(.34,.62,steep+(n2-.5)*.2)*step(.2,vW.y); c=mix(c,vec3(.25,.23,.18)*(.6+n2),rock*.6*near);
      float wet=1.-smoothstep(uTide+.05,uTide+.42,vW.y+(n1-.5)*.12); c*=1.-wet*.38;
      if(vW.y<uTide){float d=uTide-vW.y;vec2 q=vW.xz*.85;float k=abs(vn(q+uTime*.35)-vn(q*1.1-uTime*.28+4.));c+=vec3(.5,.62,.5)*pow(1.-k,9.)*.32*exp(-d*.55)*near;}
      diffuseColor.rgb=c;`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
      float nh=smoothstep(-395.,-500.,vW.z+(fbm(vW.xz*.02)-.5)*70.); gl_FragColor.rgb=mix(gl_FragColor.rgb,uHor,nh);gl_FragColor.a*=1.;`);
  };
  const group = new THREE.Group(), C = 64;
  for (let cz = 0; cz < N; cz += C) for (let cx = 0; cx < N; cx += C) {
    let mx = -99; for (let j = 0; j <= C; j += 4) for (let i = 0; i <= C; i += 4) mx = Math.max(mx, H[Math.min(N - 1, cz + j) * N + Math.min(N - 1, cx + i)]);
    if (mx < -15.5) continue;
    const wx = cx + 32 - 512, wz = cz + 32 - 512;
    const dmin = Math.min(...focus.map(f => Math.hypot(f[0] - wx, f[1] - wz)));
    const wrap = new THREE.Group(); wrap.userData.c = new THREE.Vector3(wx, Math.max(0, mx), wz); wrap.userData.near = dmin < 85 ? 330 : 230; for (const st of [dmin < 85 ? 1 : 2, dmin < 85 && !coarse ? 4 : 8]) { const n = C / st, w = n + 3, pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), uv = new Float32Array(w * w * 2);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const gi = Math.min(N - 1, cx + Math.min(n, Math.max(0, i - 1)) * st), gj = Math.min(N - 1, cz + Math.min(n, Math.max(0, j - 1)) * st);
      const skirt = i === 0 || j === 0 || i === w - 1 || j === w - 1, k = (j * w + i), x = gi - 511.5, z = gj - 511.5;
      pos.set([x, H[gj * N + gi] - (skirt ? 1.2 : 0), z], k * 3); uv.set([(gi + .5) / N, (gj + .5) / N], k * 2);
      const q = (a, b) => H[Math.min(N - 1, Math.max(0, gj + b)) * N + Math.min(N - 1, Math.max(0, gi + a))];
      const nx = q(-1, 0) - q(1, 0), nz = q(0, -1) - q(0, 1), l = Math.hypot(nx, 2, nz); nor.set([nx / l, 2 / l, nz / l], k * 3);
    }
    const idx = []; for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.visible = st > 2; wrap.add(m); }
    group.add(wrap);
  }
  return group;
}

// 海浪：著色器與 JS 使用同一組公式，船隻與泳者才會跟著浪起伏
const WV = [[.21, .11, 1.1, .16], [-.13, .27, 1.5, .09], [.42, -.31, 2.1, .05]];
export function waveY(x, z) {
  const t = U.uTime.value, a = .5 + U.uWind.value * .9; let y = U.uTide.value;
  for (const w of WV) y += Math.sin(x * w[0] + z * w[1] + t * w[2]) * w[3] * a; return y;
}
const SKY = `uniform vec3 uSun,uSunCol,uZen,uHor;
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(h,.52));float s=max(dot(d,uSun),0.);c+=uSunCol*(pow(s,6.)*.10+pow(s,60.)*.22);return c;}`;

export function makeOcean() {
  const half = new Uint16Array(N * N); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
  const ht = new THREE.DataTexture(half, N, N, THREE.RedFormat, THREE.HalfFloatType); ht.minFilter = ht.magFilter = THREE.LinearFilter; ht.needsUpdate = true;
  const S = 180, g = new THREE.PlaneGeometry(2, 2, S, S); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.abs(v) ** 2.4 * 4500; p.setXYZ(i, f(p.getX(i)), 0, f(p.getZ(i))); }
  const m = new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...U, uH: { value: ht } },
    vertexShader: `uniform float uTime,uWind,uTide;varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);float a=(.5+uWind*.9)*exp(-length(position.xz)/170.);
      w.y=uTide+a*(${WV.map(v => `sin(w.x*${v[0]}+w.z*${v[1]}+uTime*${v[2]})*${v[3]}`).join('+').replace(/\+-/g, '-').replace(/\+w\.z\*-/g, '-w.z*')});vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader: `uniform float uTime,uWind,uTide,uFogD;uniform vec2 uWindDir;uniform sampler2D uH;varying vec3 vW;${SKY}${NOISE}
      vec2 rip(vec2 p,float t){float e=.09;float a=fbm(p+uWindDir*t);return vec2(a-fbm(p+vec2(e,0.)+uWindDir*t),a-fbm(p+vec2(0.,e)+uWindDir*t))/e;}
      void main(){
        vec2 uv=(vW.xz+512.)/1024.; float inb=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float bed=mix(-16.,texture2D(uH,uv).r,inb); float dep=vW.y-bed; float dist=length(cameraPosition-vW); vec3 V=(cameraPosition-vW)/dist;
        float nf=1./(1.+dist*.004); vec2 g=rip(vW.xz*.42,uTime*.5)*.34*nf+rip(vW.xz*.09,uTime*.16)*.30/(1.+dist*.0012);
        g+=rip(vW.xz*1.7,uTime*.9)*.16*(1.-smoothstep(20.,110.,dist)); g*=.55+uWind*.75;
        vec3 Nn=normalize(vec3(g.x,1.,g.y)); float fr=.02+.98*pow(1.-max(dot(Nn,V),0.),5.); fr=min(fr,.72);
        float lit=.25+.75*smoothstep(-.05,.45,uSun.y); float isl=1.-smoothstep(-150.,-60.,vW.x);
        vec3 sh=mix(vec3(.10,.42,.40),vec3(.06,.50,.50),isl),dp=vec3(.008,.085,.155); float k=1.-exp(-max(dep,0.)*mix(.42,.22,isl));
        vec3 c=mix(sh,dp,k)*lit; c+=vec3(.0,.05,.05)*max(g.x*uSun.x+g.y*uSun.z,0.)*2.*lit;
        vec3 R=reflect(-V,Nn);R.y=abs(R.y); c=mix(c,sky(R),fr);
        float sp=pow(max(dot(R,uSun),0.),260.)*3.+pow(max(dot(R,uSun),0.),40.)*.16; c+=uSunCol*sp;
        float n=fbm(vW.xz*1.3+uTime*.15),n2=fbm(vW.xz*.35-uTime*.05);
        float sw=sin(dep*5.5+uTime*1.1+n2*7.); float foam=smoothstep(.62,.95,sw*.5+.5)*(1.-smoothstep(mix(.25,.10,isl),mix(1.15,.62,isl),dep))*smoothstep(.32,.6,n);
        foam=max(foam,(1.-smoothstep(.04,.24,dep+n*.12))*.75);
        float cap=smoothstep(.70,.80,fbm(vW.xz*vec2(.16,.30)+uWindDir*uTime*.35)*.6+n*.55)*smoothstep(.45,1.1,uWind)*(1.-smoothstep(120.,520.,dist)); foam=max(foam,cap*.6);
        c=mix(c,vec3(.93,.96,.95)*(lit*.95),foam*(1.-smoothstep(300.,900.,dist)*.6));
        float al=mix(.18,.985,1.-exp(-max(dep,0.)*mix(.62,.17,isl))); al=max(max(al,fr*.9),foam); al=mix(al,1.,smoothstep(-9.,-15.,bed));
        float fg=1.-exp(-dist*dist*uFogD*uFogD); c=mix(c,uHor,fg); float nh=smoothstep(-430.,-540.,vW.z+(fbm(vW.xz*.02)-.5)*70.); c=mix(c,uHor,nh*.8);
        gl_FragColor=vec4(c,clamp(max(al,fg),0.,1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; return o;
}

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...U },
    vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `uniform float uTime,uWind;uniform vec2 uWindDir;varying vec3 vD;${SKY}${NOISE}
      void main(){vec3 d=normalize(vD);vec3 c=sky(d);c+=uSunCol*smoothstep(.99955,.99985,dot(d,uSun))*6.;
      if(d.y>.015){vec2 p=d.xz/(d.y+.12)*1.5+uWindDir*uTime*.006*(.4+uWind);float f=fbm(p*vec2(1.,1.6)+fbm(p*2.2)*.7);float a=smoothstep(.50,.80,f)*smoothstep(.015,.16,d.y);
      float s=smoothstep(.45,.85,fbm(p*vec2(1.,1.6)+uSun.xz*.12+fbm(p*2.2)*.7));vec3 cc=mix(vec3(1.02)*(.35+.65*smoothstep(0.,.4,uSun.y))+uSunCol*.12,uHor*.86,s*.75);c=mix(c,cc,a*.82);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); s.frustumCulled = false; s.renderOrder = 1; return s;
}

const KEY = [ // 太陽仰角（正弦）, 天頂, 地平線, 陽光色, 強度
  [0.00, 0x1b2f52, 0xd98c62, 0xff8a4a, 0.5], [0.16, 0x33659c, 0xeebb8c, 0xffb273, 2.1],
  [0.42, 0x2f74b8, 0xc3dbe6, 0xffe3bd, 3.2], [0.80, 0x2470bb, 0xbcdcec, 0xfff3e0, 3.7]];
export function setTime(h, sun, hemi, scene) {
  const f = (h - 6) / 12, el = Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * 0.93 + 0.035, az = Math.PI * f;
  U.uSun.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) * 0.8 + 0.15).normalize();
  const s = U.uSun.value.y; let i = 0; while (i < KEY.length - 2 && s > KEY[i + 1][0]) i++;
  const a = KEY[i], b = KEY[i + 1], t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))), mix = k => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  U.uZen.value.copy(mix(1)); U.uHor.value.copy(mix(2)); U.uSunCol.value.copy(mix(3));
  sun.color.copy(U.uSunCol.value); sun.intensity = a[4] + (b[4] - a[4]) * t;
  hemi.color.copy(U.uZen.value).lerp(new THREE.Color(0xffffff), .45); hemi.groundColor.set(0x5b5236); hemi.intensity = 1.5 - .7 * Math.min(1, s * 2);
  scene.fog.color.copy(U.uHor.value);
}

export function terrainLOD(t, cam) { for (const g of t.children) { const near = cam.position.distanceTo(g.userData.c) < g.userData.near; g.children[0].visible = near; g.children[1].visible = !near; } }
// 在衛星影像上補繪沙灘與鋪面，讓近景地面更清楚
export function paintGround(img) {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 2048, 2048);
  for (const [x, z, r, col, a] of [[51, 46, 11, '208,186,140', .95], [59, 36, 7, '208,186,140', .9], [47, 54, 9, '208,186,140', .9], [58, 53, 7, '208,186,140', .85], [128, 217, 15, '196,182,152', .8], [158, 240, 9, '150,146,104', .5], [-218, -209, 12, '190,176,142', .8], [-360, -168, 9, '208,190,150', .8], [345, -204, 9, '128,120,74', .55]]) { const X = (x + 512) * 2, Z = (z + 512) * 2, q = g.createRadialGradient(X, Z, 0, X, Z, r * 2); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(.7, `rgba(${col},${a * .85})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.arc(X, Z, r * 2, 0, 7); g.fill(); }
  return new THREE.CanvasTexture(c);
}

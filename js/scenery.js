// 地標、建築與植栽。所有建物皆為教學用意象模型，非實際比例
import * as THREE from 'three';
import { Kit, sign, flag, swayMat, MAT } from './kit.js';
import { height, isClear, clear, flatten, dig, makeRoad, roadMesh, waveY, U } from './world.js';

const R = (a = 1, b = 0) => b + Math.random() * (a - b), TAU = Math.PI * 2;
export const roads = {};
export const ticks = [];         // 每幀更新函式 (dt, t, wind)
export const spots = {};         // 供互動使用的錨點

export function prepareGround() {
  flatten(69, 45, 13, .85, 8); flatten(347, -204, 17, 9.6, 14); dig(352, -207, 8, 8.6);
  flatten(382, 238, 7, .75, 8); flatten(128, 217, 21, 1, 8); flatten(158, 236, 11, 1.05, 7);
  flatten(-218, -207, 19, 1.4, 8); flatten(-353, -166, 7, 1, 7);
  roads.penW = makeRoad([[73, 46], [73, 60], [78, 90], [85, 120], [96, 150], [106, 180], [105, 200], [106, 222], [114, 240], [132, 245], [150, 246]], false, 4.4);
  roads.penE = makeRoad([[150, 246], [168, 240], [178, 215], [195, 198], [223, 188], [262, 184], [300, 187], [320, 191], [327, 207], [338, 226], [352, 244], [366, 247], [380, 240]], false, 4.4);
  roads.mt = makeRoad([[73, 60], [95, 66], [114, 60], [126, 24], [155, -7], [185, -35], [213, -73], [245, -95], [275, -113], [305, -145], [326, -176], [338, -196], [341, -206]], false, 4);
  const c = [-300, -130], loop = [];
  for (let k = 0; k < 28; k++) { const a = k / 28 * TAU; let r = 20, last = 20; for (; r < 190; r++) if (height(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r) > .2) last = r; loop.push(Math.max(24, last - 15)); }
  const sm = loop.map((v, i) => Math.min(v, (loop[(i + 27) % 28] + v * 2 + loop[(i + 1) % 28]) / 4));
  roads.lq = makeRoad(sm.map((r, k) => [c[0] + Math.cos(k / 28 * TAU) * r, c[1] + Math.sin(k / 28 * TAU) * r]), true, 4);
}

function place(g, x, z, ry = 0, y) { g.position.set(x, y ?? height(x, z), z); g.rotation.y = ry; return g; }
function windows(k, w, rows, cols, y0, dy, z, o = {}) { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * w / cols; k.box(w / cols * .62, dy * .55, .12, o.f || 0xf2eee2, x, y0 + r * dy - .06, z); k.box(w / cols * .5, dy * .45, .16, 0x3d6573, x, y0 + r * dy, z, { m: 'glass' }); } }
function pv(k, x, y, z, nx, nz, ry = 0) { // 太陽能板陣列，朝南傾斜
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const px = x + (i - (nx - 1) / 2) * 1.55, pz = z + (j - (nz - 1) / 2) * 1.5;
    k.box(1.45, .07, 1.05, 0x16305e, px, y + .42, pz, { rx: .32, m: 'glass' }); k.box(1.5, .05, 1.1, 0xc7ccd0, px, y + .38, pz, { rx: .32, m: 'metal' });
    for (const l of [-.48, .48]) k.box(1.38, .02, .025, 0x9fb4d6, px, y + .5, pz + l * .3, { rx: .32 }); k.box(.06, .7, .06, 0x8b9094, px, y - .05, pz - .38);
  }
}
function house(k, x, z, w, d, h, wall, roof, ry = 0, flat = false) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (a, b) => [x + a * c + b * s, z - a * s + b * c], p = (fn, W, Hh, D, col, a, y, b, o = {}) => { const q = at(a, b); k[fn](W, Hh, D, col, q[0], y, q[1], { ...o, ry }); };
  p('box', w, h, d, wall, 0, -.6 + .6, 0); if (flat) { p('box', w + .3, .35, d + .3, roof, 0, h, 0); p('box', w * .3, 1, d * .35, wall, -w * .25, h + .3, 0); p('cyl', .5, .5, 1, 0xc9ced1, w * .25, h + .35, 0); }
  else p('roof', w + .7, h * .42, d + .9, roof, 0, h, 0);
  p('box', w * .2, h * .55, .12, 0x6d4a31, -w * .22, 0, d / 2 + .03); p('box', w * .28, h * .3, .12, 0x3d6573, w * .2, h * .32, d / 2 + .03, { m: 'glass' }); p('box', w * .34, h * .05, .22, 0xefe9d8, w * .2, h * .28, d / 2 + .05);
  for (const sd of [-1, 1]) p('box', .12, h * .28, d * .3, 0x3d6573, sd * (w / 2 + .02), h * .35, 0, { m: 'glass' });
}

/* ---------- 風向袋：五節錐筒依風速抬升 ---------- */
export function windsock(x, z, hgt = 9) {
  const g = place(new THREE.Group(), x, z), k = new Kit(); k.cyl(.6, .5, .4, 0x9a958a, 0, 0, 0).cyl(.13, .08, hgt, 0xe7e9e8, 0, 0, 0, { m: 'metal' }); g.add(k.build());
  const head = new THREE.Group(); head.position.y = hgt; g.add(head); const seg = []; let par = head;
  for (let i = 0; i < 6; i++) { const r0 = .78 - i * .07, geo = new THREE.CylinderGeometry(r0 - .07, r0, 1, 18, 1, true); geo.rotateX(Math.PI / 2); geo.translate(0, 0, .5); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf7f3e8 : 0xe8562a, side: THREE.DoubleSide, roughness: .8 })); m.castShadow = true; const s = new THREE.Group(); s.position.z = i ? .98 : .1; s.add(m); par.add(s); seg.push(s); par = s; }
  const ph = R(9);
  ticks.push((dt, t, w) => { const d = U.uWindDir.value; head.rotation.y = Math.atan2(d.x, d.y) + Math.sin(t * 1.3 + ph) * .14; const lift = Math.min(1, w * 1.05), droop = (1 - lift) * 1.35; seg.forEach((s, i) => { s.rotation.x = (i === 0 ? droop * .75 : droop * .16 * (i < 4 ? 1 : 0)) + Math.sin(t * (4 + w * 7) - i * 1.1 + ph) * .1 * (w + .12); s.rotation.y = Math.sin(t * (3 + w * 5) - i + ph) * .07 * w; }); });
  return g;
}
function pinwheel(x, z, h, colors, ry) {
  const g = place(new THREE.Group(), x, z, ry), k = new Kit(); k.cyl(.14, .1, h, 0xf2efe6, 0, 0, 0, { m: 'smooth' }); g.add(k.build());
  const b = new Kit(), n = 8, r = h * .3;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(r * .55, r * .1, r, 0); s.quadraticCurveTo(r * .75, r * .5, r * .3, r * .32); s.closePath(); const e = new THREE.ShapeGeometry(s, 6); e.rotateX(.32); e.rotateZ(a); b.add(e, colors[i % colors.length]); }
  b.ball(.28, 0xffffff, 0, 0, .1); const rot = b.build(); rot.traverse(o => { if (o.isMesh) { o.material = MAT.std.clone(); o.material.side = THREE.DoubleSide; } }); rot.position.set(0, h, .35); g.add(rot); let v = 0;
  ticks.push((dt, t, w) => { v += (w * 7 - v) * Math.min(1, dt); rot.rotation.z -= v * dt * (9 / h); }); return g;
}

function haikou(W) {
  const k = new Kit(), Y = .85; // 看海美術館：白色水平量體、面海大窗與屋頂平台
  const m = new THREE.Group(); place(m, 66.5, 43, -1.25, Y);
  k.box(19, .5, 11, 0xb7b1a3, 0, -.3, 0).box(16, 4, 7.6, 0xf1eee6, 0, .2, -.6).box(17, .5, 8.8, 0xfbf9f3, 0, 4.2, -.4).box(8.5, 3.2, 5.6, 0xf4f1e9, -3.2, 4.7, -.9).box(9.3, .4, 6.6, 0xffffff, -3.2, 7.9, -.8);
  k.box(13.6, 2.7, .14, 0x2c5a68, .4, .8, 3.24, { m: 'glass' }).box(6.8, 2, .14, 0x2c5a68, -3.2, 5.3, 1.94, { m: 'glass' });
  for (let i = 0; i <= 7; i++) k.box(.16, 2.8, .25, 0xf8f6ef, -6.4 + i * 1.95, .75, 3.28); for (let i = 0; i < 6; i++) k.cyl(.16, .16, 4, 0xffffff, -7.4 + i * 3, .2, 3.9);
  for (let i = 0; i <= 12; i++) k.box(.06, .9, .06, 0xd9ddda, 1.4 + i * .55, 4.7, 3.8); k.box(6.8, .08, .1, 0xd9ddda, 4.7, 5.55, 3.8); for (let i = 0; i < 8; i++) k.box(3, .22, .6, 0xdcd6c8, 9.6, .3 + i * .5, 2.4 - i * .6);
  m.add(k.build()); const sg = sign('看海美術館', 5.4, 1.3, { bg: '#f7f4ec', fg: '#1f4a57', sub: '車城 · 海口港' }); sg.position.set(-3.2, 7.1, 2.1); m.add(sg); W.add(m); spots.museum = [65, 7, 43];
  // 漁港：防波堤、碼頭與消波塊
  const h = new Kit(), pier = (x0, z0, x1, z1, w) => { const L = Math.hypot(x1 - x0, z1 - z0); h.box(L, 2.6, w, 0xa8a59c, (x0 + x1) / 2, -1.55, (z0 + z1) / 2, { ry: -Math.atan2(z1 - z0, x1 - x0) }); };
  pier(60, 26, 44, 17, 2.4); pier(44, 17, 40, 24, 2.4); pier(66, 26, 62, 9, 2.2); for (let i = 0; i < 34; i++) { const t = i / 34, x = 60 - 17 * t, z = 23.6 - 9.4 * t; for (const s of [0, 1, 2]) h.cone(.55, 1.5, 0x98958c, x + R(.5, -.5), -.6 + R(.5), z - 1.4 + R(.4, -.4), { n: 4, rx: s * 2.1, ry: R(TAU), rz: R(1) }); }
  h.cyl(.7, .55, 4, 0xf6f6f2, 40.5, 1, 23.4).cone(.8, .9, 0xc9432f, 40.5, 5.6, 23.4).cyl(.45, .45, .7, 0xffe9a8, 40.5, 5, 23.4, { m: 'emit' }); W.add(h.build());
  [[50, 24, .5, 0x2f7f9b], [54, 26.5, .6, 0xc4502f], [56, 19, 2.2, 0x3c8a63]].forEach(([x, z, r, c]) => { const b = boat(c); place(b, x, z, r, 0); W.add(b); ticks.push(() => { b.position.y = waveY(x, z) * .6 - .05; b.rotation.z = Math.sin(U.uTime.value + x) * .035; }); });
  // 沙灘地景藝術
  const pal = [[0xe8562a, 0xf7f3e8], [0x1f7f86, 0xf0c24b], [0xf0c24b, 0xe8562a], [0xffffff, 0x3f9fb0]];
  [[53, 37, 7], [49.5, 41, 5.4], [47.5, 46, 6.4], [57.5, 35.2, 5]].forEach(([x, z, s], i) => W.add(pinwheel(x, z, s, pal[i], -2.2 + i * .12)));
  const gate = place(new THREE.Group(), 55, 49, .9); const gk = new Kit(); for (let i = 0; i < 6; i++) gk.tor(3.6 + Math.sin(i) * .4, .11, i % 2 ? 0xe8562a : 0xf7f3e8, 0, .2, (i - 2.5) * 1.5, { arc: Math.PI, n: 36, m: 'smooth' }); gate.add(gk.build());
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const a = Math.PI * (j + 1) / 6, r = 3.6 + Math.sin(i) * .4, f = flag(1.5, .28, [0xe8562a, 0xf0c24b, 0x1f7f86, 0xf7f3e8, 0x74b6b0][(i + j) % 5]); f.position.set(Math.cos(a) * r, .2 + Math.sin(a) * r, (i - 2.5) * 1.5); gate.add(f); ticks.push(() => { const d = U.uWindDir.value; f.rotation.y = Math.atan2(-d.y, d.x) - .9; }); } W.add(gate); spots.art = [55, 5, 49];
  const wave = place(new THREE.Group(), 45, 53, .5), bl = []; for (let i = 0; i < 22; i++) { const b = new Kit().box(.16, 3.2, .7, [0x1f7f86, 0x2f9aa0, 0x74b6b0, 0xf7f3e8][i % 4], 0, 0, 0, { m: 'smooth' }).build(); b.position.set((i - 11) * .5, 0, 0); wave.add(b); bl.push(b); } ticks.push((d, t, w) => bl.forEach((b, i) => { b.rotation.x = Math.sin(t * (1 + w * 2.4) - i * .42) * (.12 + .5 * w); })); W.add(wave);
  const sand = new Kit(); for (let i = 1; i < 6; i++) sand.tor(i * .85, .1, 0xd9c79c, 0, 0, 0, { rx: Math.PI / 2, n: 40 }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; sand.ico(.2, 0x8f8069, Math.cos(a) * 4.9, .06, Math.sin(a) * 4.9); } const sm = sand.build(false); place(sm, 61.5, 53); sm.position.y += .05; W.add(sm);
  [[59, 40.6, 9], [70, 33.6, 8], [52, 53, 8]].forEach(a => W.add(windsock(...a))); spots.sock = [59, 9, 40.6];
  const v = new Kit(); [[64, 64], [70, 71, 1], [61, 72], [82, 66, 1], [83, 75], [66, 80, 1], [60, 81], [84, 84, 1]].forEach(([x, z, f], i) => { const y = height(x, z); v.add(new THREE.BoxGeometry(.01, .01, .01), 0, x, y, z); const q = new Kit(); house(q, 0, 0, R(6, 4.6), R(5, 4), R(4.4, 3), [0xe9dfc8, 0xd8c6a5, 0xeef0ea, 0xc7d4cf][i % 4], [0xa4482f, 0x7c5a43, 0x9b9a92][i % 3], R(.6, -.3), !!f); const b = q.build(); place(b, x, z, 0, y - .05); W.add(b); clear(x, z, 4.6); });
  W.add(stand(75.6, 39, -1.1, '低碳接駁站', '台 26 線 · 海口')); clear(69, 45, 15); clear(52, 46, 13); clear(60, 36, 7); clear(56, 56, 9);
}
function boat(c) {
  const k = new Kit(), s = new THREE.Shape(); s.moveTo(-2.6, -.8); s.lineTo(1.4, -.8); s.quadraticCurveTo(2.7, -.5, 3.1, 0); s.quadraticCurveTo(2.7, .5, 1.4, .8); s.lineTo(-2.6, .8); s.closePath();
  k.ext(s, .9, c, 0, .35, 0, { rx: Math.PI / 2 }).ext(s, .14, 0xf4f1e8, 0, .85, 0, { rx: Math.PI / 2 }).box(1.5, 1.1, 1.1, 0xf7f7f3, -.6, .9, 0).box(1.55, .45, 1.15, 0x2c5a68, -.6, 1.3, 0, { m: 'glass' }).box(1.9, .12, 1.4, 0xffffff, -.6, 2, 0).cyl(.05, .04, 1.8, 0xdddddd, -.3, 2.1, 0); return k.build();
}
function stand(x, z, ry, t, s) { const g = place(new THREE.Group(), x, z, ry), k = new Kit(); k.box(4.2, .15, 1.8, 0xb9b4a8, 0, 0, 0).box(4.4, .16, 2.1, 0x1f7f86, 0, 2.9, 0).box(3.6, .12, .5, 0x9c7449, 0, .7, -.4); for (const a of [-1.9, 1.9]) k.cyl(.07, .07, 2.9, 0xe7e9e8, a, 0, -.7, { m: 'metal' }); k.box(3.7, 1.6, .06, 0x9fc4c8, 0, 1, -.75, { m: 'glass' }); g.add(k.build()); const q = sign(t, 3.4, .8, { sub: s }); q.position.set(0, 3.45, 0); g.add(q); clear(x, z, 3); return g; }

function mudan(W) {
  const Y = 9.6, k = new Kit(); // 東源部落意象：石板牆、木構與菱形紋飾
  [[337.5, -213.5, .5], [335, -204, 1.4], [343, -218.5, .1], [351.5, -194, 3.3], [342, -192.5, 2.9]].forEach(([x, z, ry], i) => {
    const q = new Kit(); q.box(6.4, .5, 5, 0x5d5a55, 0, -.2, 0); for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) q.box(1.02, .46, 4.3, [0x5c5e60, 0x6e6d69, 0x4e5254, 0x7a756b][(r * 5 + c * 3 + i) % 4], -2.6 + c * 1.04 + (r % 2) * .06, .3 + r * .46, 0);
    q.roof(7.6, 1.7, 6.2, i % 2 ? 0x47423d : 0x6b4a33, 0, 3, 0).box(1.2, 2.1, .1, 0x51331f, 0, .3, 2.2).box(5.8, .4, .12, 0x9c2f26, 0, 2.55, 2.22); for (let j = 0; j < 7; j++) q.box(.28, .28, .06, j % 2 ? 0xf0c24b : 0xf5efe0, -2.4 + j * .8, 2.6, 2.32, { rz: Math.PI / 4 });
    for (const s of [-2, 2]) q.box(1, .9, .1, 0x3a5159, s, 1.1, 2.2, { m: 'glass' }); if (i < 2) pv(q, 0, 4, 1.1, 3, 1); const b = q.build(); place(b, x, z, ry, Y); W.add(b); clear(x, z, 5);
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(8.6, 48), new THREE.MeshStandardMaterial({ color: 0x1d4a45, roughness: .08, metalness: .35, transparent: true, opacity: .9 })); water.rotation.x = -Math.PI / 2; water.position.set(352, 9.3, -207); water.receiveShadow = true; W.add(water); clear(352, -207, 9.4);
  for (let i = 0; i < 9; i++) { const a = R(TAU), r = R(6.5, 1); k.cyl(R(1.5, .7), R(1.4, .6), .12, 0x6f8f3a, 352 + Math.cos(a) * r, 9.28, -207 + Math.sin(a) * r, { n: 9 }); } for (let i = 0; i < 26; i++) { const a = R(TAU); k.cyl(R(.4, .22), .3, .04, 0x4c8a4a, 352 + Math.cos(a) * R(7), 9.32, -207 + Math.sin(a) * R(7), { n: 8 }); }
  for (let i = 0; i < 70; i++) { const a = R(TAU), r = R(9.6, 8), x = 352 + Math.cos(a) * r, z = -207 + Math.sin(a) * r; k.cone(.09, R(2, 1.1), 0x5f8a3c, x, 9.2, z, { n: 4, rz: R(.3, -.3), rx: R(.3, -.3) }); if (i % 4 === 0) k.ico(.2, 0xfffdf2, x, 11, z); } // 野薑花
  const path = new THREE.CatmullRomCurve3([[341, -201], [343.5, -212], [350, -217.5], [358, -215.5], [362.5, -209], [360, -200], [366, -194], [374, -196]].map(p => new THREE.Vector3(p[0], 0, p[1]))); const P = path.getSpacedPoints(74);
  P.forEach((p, i) => { const q = P[Math.min(74, i + 1)], a = P[Math.max(0, i - 1)], ry = Math.atan2(q.x - a.x, q.z - a.z), y = Math.max(9.55, height(p.x, p.z) + .15); p.y = y; k.box(2, .12, .6, i % 3 ? 0x9b7648 : 0x89663d, p.x, y, p.z, { ry }); if (i % 5 === 0) for (const s of [-1, 1]) k.cyl(.07, .07, 1.8, 0x6f5232, p.x + Math.cos(ry) * s, y - .7, p.z - Math.sin(ry) * s, { n: 6 }); if (i % 6 === 0) clear(p.x, p.z, 2.4); }); spots.trail = P;
  k.box(.2, 3, .2, 0x6b4a33, 340, Y, -198.5); W.add(k.build()); const s = sign('哭泣湖生態步道', 4.6, 1.2, { bg: '#5b3a22', fg: '#f7ecd2', sub: '牡丹 · 東源部落' }); s.position.set(340, Y + 3, -198.3); s.rotation.y = .4; W.add(s); W.add(windsock(330, -211, 7));
}

function manzhou(W) {
  const k = new Kit(); // 佳樂水：層狀砂岩與海蝕地形
  for (let i = 0; i < 46; i++) {
    const t = R(1), x = 366 + t * 42 + R(3, -3); let z = 262; while (z > 190 && height(x, z) < -.35) z -= .5; z += R(4, .5); const w = R(3.6, 1), ry = R(TAU); let y = height(x, z) - .4; const n = 2 + (R(4) | 0);
    for (let j = 0; j < n; j++) { const s = w * (1 - j * .13) * R(1.1, .85), h = R(.55, .3); k.cyl(s, s * R(.96, .8), h, [0xb58a58, 0xc49a66, 0x9a7146, 0xd0ab78][j % 4], x + R(.3, -.3), y, z + R(.3, -.3), { n: 7, ry: ry + R(.4), s: [1, 1, R(.8, .5)], jit: .16 }); y += h * .92; }
  }
  const D = new THREE.IcosahedronGeometry(2.3, 3), p = D.attributes.position, v = new THREE.Vector3(); // 蜂窩岩
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = 1 + Math.sin(v.x * 4) * Math.sin(v.y * 5) * Math.sin(v.z * 4) * .13; p.setXYZ(i, v.x * f * 1.25, v.y * f, v.z * f); } D.computeVertexNormals(); k.add(D, 0xb98f5e, 390, 1.4, 239.5, { jit: .2 });
  for (let i = 0; i < 16; i++) { const x = 377.5 + i * .9, z = 243.6 - i * .28; k.box(.1, 1.1, .1, 0x7c5c3a, x, height(x, z), z); } k.box(14, .1, .1, 0x8f6c45, 384.2, 1.75, 241.5, { ry: .3 });
  const dk = new Kit(); dk.box(8, .2, 5, 0x9b7648, 0, .3, 0).box(7, .25, 4.4, 0x6b4a33, 0, 3.6, 0).roof(8, 1.3, 5.6, 0x8a6a45, 0, 3.8, 0); for (const a of [-3, 3]) for (const b of [-1.8, 1.8]) dk.cyl(.13, .13, 3.4, 0x6b4a33, a, .3, b); const d = dk.build(); place(d, 379, 233.5, -.5); W.add(d); const s = sign('滿州海岸觀景平台', 5, 1.1, { bg: '#5a4a33', sub: '佳樂水 · 太平洋' }); s.position.set(379.9, 5, 236); s.rotation.y = -.5; W.add(s); W.add(k.build()); W.add(windsock(374, 240, 8)); clear(382, 238, 9);
}

function gateHouse() { // 恆春古城門：石基券洞、磚砌雉堞
  const k = new Kit(), s = new THREE.Shape(); s.moveTo(-5, 0); s.lineTo(5, 0); s.lineTo(4.7, 5.2); s.lineTo(-4.7, 5.2); s.closePath(); const h = new THREE.Path(); h.moveTo(-1.35, .02); h.lineTo(-1.35, 2.1); h.absarc(0, 2.1, 1.35, Math.PI, 0, true); h.lineTo(1.35, .02); h.closePath(); s.holes.push(h);
  k.ext(s, 5, 0x9b8d78, 0, 0, 0); for (let r = 0; r < 7; r++) for (let c = 0; c < 9; c++) { const x = -4.45 + c * 1.08 + (r % 2) * .3; if (Math.abs(x) < 1.75 && r < 5.5 || x > 4.6) continue; for (const f of [-1, 1]) k.box(.98, .62, .1, [0xa4957e, 0x8f8270, 0xb0a28a][(r * 3 + c) % 3], x, .1 + r * .72, f * 2.52); }
  for (const f of [-1, 1]) k.tor(1.5, .16, 0xb56a48, 0, 2.1, f * 2.55, { arc: Math.PI, n: 18 }); k.box(9.8, .3, 5.4, 0xb56a48, 0, 5.2, 0); for (let i = 0; i < 9; i++) for (const f of [-1, 1]) k.box(.72, .85, .4, 0xb5674a, -4.4 + i * 1.1, 5.5, f * 2.45); for (let i = 0; i < 4; i++) for (const f of [-1, 1]) k.box(.4, .85, .72, 0xb5674a, f * 4.7, 5.5, -1.7 + i * 1.12); return k;
}
function hengchun(W) {
  const cx = 128, cz = 217, r = 17, k = new Kit(), Y = 1, gates = [[0, '東門'], [Math.PI / 2, '南門'], [Math.PI, '西門'], [-Math.PI / 2, '北門']]; const n = 72;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, near = gates.some(g => Math.abs(Math.atan2(Math.sin(a - g[0]), Math.cos(a - g[0]))) < .3); if (near) continue; const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, o = { ry: -a + Math.PI / 2, jit: .1 }; k.box(1.62, 2.9, 1.9, i % 2 ? 0x9c8d77 : 0x92846f, x, Y - .2, z, o).box(1.62, .22, 2.05, 0xb56a48, x, Y + 2.7, z, o); if (i % 2) k.box(1, .65, .36, 0xb5674a, cx + Math.cos(a) * (r + .8), Y + 2.9, cz + Math.sin(a) * (r + .8), o); }
  W.add(k.build()); gates.forEach(([a, t]) => { const g = gateHouse().build(); place(g, cx + Math.cos(a) * r, cz + Math.sin(a) * r, -a + Math.PI / 2, Y - .05); const s = sign(t, 2.1, .8, { bg: '#6f5b48', fg: '#f5e8cf' }); s.position.set(0, 4.5, 2.62); g.add(s); W.add(g); }); spots.gate = [cx, 6, cz + r];
  const t = new Kit(); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const x = i * 4 + R(.4, -.4), z = j * 4 + R(.4, -.4); if (Math.hypot(x, z) > 12.4 || i === 0 || j === 0) continue; const flat = R() > .5; house(t, x, z, 3, 2.8, R(3.6, 2), [0xe6dcc6, 0xd9c9ae, 0xeae6da, 0xc98d68, 0xdfe3dc][(i * 3 + j + 30) % 5], flat ? 0xa9a59a : [0xa8492f, 0x8f4a35][(i + j + 8) % 2], (i + j) % 2 ? 0 : Math.PI / 2, flat); } const b = t.build(); b.position.set(cx, Y - .02, cz); W.add(b);
  // 環保旅宿
  const e = new Kit(); e.box(17, .3, 13, 0xb9ae97, 0, -.1, 0).box(12, 3.6, 6.4, 0xf1eadb, 0, .2, -2).box(12.4, .3, 7, 0xb98a5a, 0, 3.8, -2).box(9, 3.3, 5.6, 0xf7f2e6, -1.2, 4.1, -2.1).box(10, .32, 6.6, 0xe4ddcc, -1.2, 7.4, -2.1);
  const wn = (w, c, y, z, x) => { const q = new Kit(); windows(q, w, 1, c, y, 3, z); for (const m in q.b) q.b[m].forEach(g => { g.translate(x, 0, 0); (e.b[m] ||= []).push(g); }); }; wn(8, 3, 1, 1.25, -1.8); wn(8, 4, 4.9, .74, -1.2); e.box(1.5, 2.5, .15, 0x7c5a38, 4.4, .2, 1.24).box(3, .14, 1.8, 0xb98a5a, 4.4, 3, 2);
  pv(e, -1.2, 7.8, -2, 5, 3); e.box(9, .12, .2, 0x7d8a8c, -1.2, 7.3, 1.2, { m: 'metal' }).cyl(.09, .09, 7, 0x7d8a8c, 3.5, .4, 1.15, { m: 'metal' }).cyl(.95, .95, 2.3, 0x2f7f86, 6.9, .2, .6, { n: 20, m: 'smooth' }).cyl(1, .7, .3, 0x25686e, 6.9, 2.5, .6, { n: 20 }).box(2.6, .1, .1, 0x7d8a8c, 5.3, 2.6, .9);
  for (let i = 0; i < 9; i++) e.ico(.55, i % 2 ? 0x5c8a3e : 0x74a04c, -7 + i * .95, .55, 2.6 + R(.3), { jit: .3 }); e.box(1, 1.7, .6, 0xf6f7f5, -7.6, .2, 5, { m: 'smooth' }).box(.7, .5, .05, 0x43c2a0, -7.6, 1.2, 5.32, { m: 'emit' }).tor(.5, .05, 0x2a2f31, -7.1, .9, 5.1); 
  const hot = e.build(); place(hot, 158, 234, .15, 1.05); const s = sign('半島環保旅宿', 5, 1.2, { bg: '#24584a', sub: '不提供一次性備品 · 太陽能 · 雨水回收' }); s.position.set(-1.5, 3.2, 1.95); hot.add(s); W.add(hot); spots.hotel = [158, 9.5, 234]; spots.pv = [156.5, 10, 232]; spots.rain = [165, 4.3, 233.6];
  W.add(stand(143.5, 240.5, Math.PI * .02, '恆春轉運站', '電動公車 · 電輔車租借')); W.add(windsock(168, 227, 8)); clear(158, 236, 12); clear(128, 217, 21.5);
}

function liuqiu(W) {
  const g = place(new THREE.Group(), -207, -236, 0, -.7), P = []; // 花瓶岩
  [[3.4, 0], [2.7, .7], [1.75, 1.7], [1.35, 2.8], [1.5, 3.7], [2.2, 4.6], [3.3, 5.5], [3.9, 6.4], [3.75, 7.3], [2.9, 8], [1.3, 8.4], [0, 8.5]].forEach(q => P.push(new THREE.Vector2(...q)));
  const l = new THREE.LatheGeometry(new THREE.SplineCurve(P).getPoints(56), 72), p = l.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), f = 1 + .07 * Math.sin(a * 3 + y) + .055 * Math.sin(a * 7 - y * 2.3) + .035 * Math.sin(a * 13 + y * 5) + .03 * Math.sin(y * 9); p.setXYZ(i, x * f, y + Math.sin(a * 5) * .06, z * f); } l.computeVertexNormals();
  const k = new Kit(); k.add(l, 0x9d907b, 0, 0, 0, { jit: .22 }); for (let i = 0; i < 24; i++) { const a = R(TAU), r = R(2.6); k.ico(R(.75, .4), [0x547c34, 0x6b9440, 0x456b30][i % 3], Math.cos(a) * r, 8.3 + R(.4) - r * .16, Math.sin(a) * r, { jit: .3 }); } for (let i = 0; i < 16; i++) { const a = R(TAU), r = R(6.5, 3.6); k.ico(R(1.1, .4), 0x857a68, Math.cos(a) * r, .15, Math.sin(a) * r, { d: 1, s: [1, .6, 1], jit: .25 }); } g.add(k.build()); W.add(g); spots.vase = [-207, 9.5, -236];
  // 無塑低碳商圈
  const Y = 1.4, shop = (x, z, ry, t, sub, wall, awn, i) => { const q = new Kit(); q.box(5.4, 3.4, 4.4, wall, 0, 0, 0).box(5.8, .3, 4.8, 0xd8d2c4, 0, 3.4, 0).box(2.4, 1.5, .12, 0x3d6573, -1, 1, 2.2, { m: 'glass' }).box(1.1, 2.3, .12, 0x7c5a38, 1.6, 0, 2.2); for (let j = 0; j < 9; j++) q.box(.6, .07, 1.6, j % 2 ? 0xfaf6ea : awn, -2.4 + j * .6, 2.45, 2.9, { rx: .3 }); q.box(2.8, .9, .7, 0xb98a5a, -1, 0, 3); for (let j = 0; j < 4; j++) q.cyl(.12, .16, .34, [0xf7f3e8, 0x74b6b0, 0xf0c24b, 0xe8562a][j], -1.9 + j * .55, .9, 3, { m: 'smooth' }); if (i % 2) pv(q, 0, 3.7, 0, 3, 2); else q.box(2.2, 1.4, 2, wall, -1, 3.7, -.6).cyl(.6, .6, 1.2, 0xc9ced1, 1.6, 3.7, -.8, { m: 'metal' }); for (const a of [-1.5, 0, 1.5]) q.box(.95, 1.2, .1, 0xf7f3e8, a, 1.3, -2.2).box(.75, 1, .14, 0x3d6573, a, 1.4, -2.2, { m: 'glass' }); q.box(5.5, .5, .1, awn, 0, .1, -2.21); const b = q.build(); place(b, x, z, ry, Y - .05); const s = sign(t, 4.2, .85, { bg: '#fbf6e8', fg: '#23555a', sub }); s.position.set(0, 3.15, 3.0); b.add(s); W.add(b); };
  shop(-229, -216, .5, '海味食堂', '咕咕碗合作店', 0xf0e4cd, 0xe8562a, 0); shop(-223, -219.2, .3, '島嶼茶飲', '自備杯友善', 0xdcebe6, 0x1f7f86, 1); shop(-216.6, -220.4, .1, '裸裝雜貨', '散裝秤重', 0xf7e8dd, 0xf0c24b, 2); shop(-210.4, -219.4, -.25, '海龜書店', '保育教育角', 0xe4ecd8, 0x74b6b0, 3); shop(-232, -202, 1.2, '海風民宿', '不供一次性備品', 0xf3efe4, 0x3c8a63, 1);
  const c = place(new THREE.Group(), -220, -211, .25, Y), q = new Kit(); q.box(5, .15, 3, 0xcabfa8, 0, 0, 0).box(3.8, 1.2, 1.1, 0x1f7f86, 0, .1, .4).box(4, .14, 1.4, 0xf0d9ae, 0, 1.3, .4).box(4, 2.7, .3, 0xeaf3ee, 0, .1, -1.1).box(4.8, .2, 3, 0xe8562a, 0, 3.4, -.1); for (const a of [-2.1, 2.1]) q.cyl(.07, .07, 3.4, 0xf2f2ee, a, 0, 1.1, { m: 'metal' }); for (let r = 0; r < 2; r++) for (let j = 0; j < 8; j++) q.cyl(.13, .18, .42, [0x74b6b0, 0xf0c24b, 0xf7f3e8, 0xe8562a][(j + r) % 4], -1.6 + j * .45, 1.55 + r * .62, -.85, { m: 'smooth' }); for (let j = 0; j < 4; j++) q.cyl(.16, .32, .2, 0xe9c58f, -1.3 + j * .8, 1.44, .5, { m: 'smooth' }); c.add(q.build()); const s1 = sign('循環餐具借還站', 4.4, .9, { bg: '#0f5b5e', sub: '琉行杯 · 咕咕碗' }); s1.position.set(0, 3.95, 1.2); c.add(s1); W.add(c); spots.cup = [-220, 6, -211];
  const w = place(new THREE.Group(), -211.5, -211.5, -.3, Y), f = new Kit(); f.box(1.6, .15, 1.4, 0xb9b4a8, 0, 0, 0).box(1.2, 2.7, .8, 0x2f93b0, 0, .1, 0, { m: 'smooth' }).box(.9, .7, .1, 0xdff4f7, 0, 1.75, .4, { m: 'emit' }).box(.9, .6, .3, 0x14323b, 0, .95, .4).cyl(.05, .05, .25, 0xdddddd, 0, 1.4, .5, { m: 'metal' }); w.add(f.build()); const s2 = sign('飲水補給站', 2.2, .7, { bg: '#2f93b0' }); s2.position.set(0, 3.25, 0); w.add(s2); W.add(w); spots.water = [-211.5, 5, -211.5];
  const h = new Kit(); h.box(22, 2.8, 3.4, 0xaaa79e, -186, -1.6, -217, { ry: -.35 }).box(4, 2.8, 8, 0xaaa79e, -177, -1.6, -214, { ry: -.35 }); for (let i = 0; i < 6; i++) h.cyl(.16, .2, .5, 0x3b3f40, -193 + i * 3, 1.2, -219 + i * 1.1); W.add(h.build()); 
  const y = place(new Kit().ext((() => { const s = new THREE.Shape(); s.moveTo(-6, -1.6); s.lineTo(3, -1.6); s.quadraticCurveTo(6, -1.2, 7.4, 0); s.quadraticCurveTo(6, 1.2, 3, 1.6); s.lineTo(-6, 1.6); return s; })(), 1.5, 0xf6f7f5, 0, .5, 0, { rx: Math.PI / 2 }).box(13, .2, 3.3, 0x1f7f86, 0, .55, 0).box(7, 1.3, 2.6, 0xffffff, -1.4, 1.2, 0).box(7.1, .6, 2.66, 0x2c5a68, -1.4, 1.6, 0, { m: 'glass' }).box(7.6, .15, 3, 0xffffff, -1.4, 2.5, 0).box(2.4, .9, 1.9, 0xffffff, .6, 2.65, 0).box(2.45, .5, 1.95, 0x2c5a68, .6, 2.9, 0, { m: 'glass' }).build(), -184, -224, -.35, 0); W.add(y); ticks.push(() => { y.position.y = waveY(-184, -224) * .5; y.rotation.z = Math.sin(U.uTime.value * .7) * .015; });
  W.add(stand(-226, -207.5, 1.1, '環島低碳接駁', '電動公車 · 電動機車')); W.add(windsock(-201, -214, 7));
  // 潮間帶保育區
  const r = new Kit(); for (let i = 0; i < 150; i++) { const a = R(TAU), d = R(26), x = -371 + Math.cos(a) * d * .5, z = -170 + Math.sin(a) * d, hh = height(x, z); if (hh > .1 || hh < -.95) continue; const o = { d: 1, s: [1, R(.5, .25), 1], jit: .3 }; r.ico(R(1.2, .3), [0x7d705a, 0x92836a, 0x6a5f4e][i % 3], x, hh + .05, z, o); if (i % 3 === 0) r.ico(R(.3, .15), [0x3c7a4a, 0xc9655a, 0xd9a441, 0x7a5a9a][i % 4], x + R(.8), hh + .15, z + R(.8), { d: 1 }); }
  for (let i = 0; i < 90; i++) { const x = -392 + R(20), z = -196 + R(56), hh = height(x, z); if (hh > -.7 || hh < -3) continue; const c = [0xd88a6a, 0xc8a05a, 0x9a6aa0, 0x5aa08a, 0xd96a72][i % 5]; if (i % 3) for (let j = 0; j < 5; j++) r.cone(.1, R(.9, .4), c, x + R(.5, -.5), hh, z + R(.5, -.5), { n: 5, rx: R(.6, -.6), rz: R(.6, -.6) }); else r.ball(R(.6, .3), c, x, hh + .1, z, { s: [1, .7, 1], n: 9, k: 6 }); } W.add(r.build(false));
  const st = new Kit(); for (let i = 0; i < 16; i++) { const x = -358 - i * .75, z = -161 - i * .15; st.cyl(.09, .09, 1.6, 0xf2efe6, x, height(x, z) - .1, z, { n: 6 }).cyl(.11, .11, .3, 0xe8562a, x, height(x, z) + 1.2, z, { n: 6 }); } st.box(.2, 3.4, .2, 0x7c5a38, -354.5, .9, -170).box(.2, 3.4, .2, 0x7c5a38, -351.5, .9, -170); W.add(st.build()); const s = sign('潮間帶保育示範區', 4.6, 1.5, { bg: '#10474b', sub: '合格解說員帶領 · 不翻動 · 不帶走' }); s.position.set(-353, 3.7, -170); s.rotation.y = -.9; W.add(s); spots.reef = [-368, 1.4, -168]; W.add(windsock(-352, -160, 7)); clear(-353, -166, 9); clear(-362, -173, 9); clear(-364, -161, 7); clear(-218, -207, 21);
  const L = new Kit().cyl(1.3, 1, 7, 0xffffff, 0, 0, 0, { m: 'smooth' }).cyl(1.3, 1.3, .3, 0xe6e6e0, 0, 7, 0).cyl(.8, .8, 1.3, 0xffeeb0, 0, 7.3, 0, { m: 'emit' }).cone(1.1, 1, 0x3b3f40, 0, 8.6, 0).build(); W.add(place(L, -352, -66)); clear(-352, -66, 4); // 白燈塔意象
}

/* ---------- 植栽 ---------- */
// 樹冠用球狀法線，低面數也有柔和的光影
function broadleaf() {
  const k = new Kit(), blob = (r, c, x, y, z, d) => { const g = new THREE.IcosahedronGeometry(r, d), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = 1 + .13 * Math.sin(v.x * 5 + x * 9) * Math.sin(v.y * 6 + 1) + .09 * Math.sin(v.z * 7 + v.x * 3); n.setXYZ(i, v.x / r, v.y / r + .25, v.z / r); p.setXYZ(i, v.x * f, v.y * f * .86, v.z * f); } k.add(g, c, x, y, z, { jit: .16 }); };
  k.cyl(.13, .08, 1.2, 0x6b5239, 0, 0, 0, { n: 5 }); blob(1, 0x5a8238, 0, 1.75, 0, 1); blob(.7, 0x6d9644, .58, 1.4, .25, 0); blob(.66, 0x4c7030, -.5, 1.45, -.35, 0); return mergeAll(k);
}
function palm() { const k = new Kit(); for (let i = 0; i < 4; i++) k.cyl(.13 - i * .015, .115 - i * .015, .95, 0x86725a, i * i * .045, i * .9, 0, { n: 6, rz: -.05 * i }); for (let i = 0; i < 9; i++) { const g = new THREE.PlaneGeometry(1.9, .42, 5, 1), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j) + .95; p.setXYZ(j, x, .28 * x - .32 * x * x, p.getY(j) * (1 - x * .42)); } g.computeVertexNormals(); k.add(g, i % 2 ? 0x6b9440 : 0x54803a, .46, 3.65, 0, { ry: i / 9 * TAU }); } k.ball(.13, 0x8a6a35, .62, 3.5, .1, { n: 6, k: 5 }).ball(.13, 0x8a6a35, .4, 3.5, -.15, { n: 6, k: 5 }); return mergeAll(k); }
function tuft() { const k = new Kit(); for (let i = 0; i < 5; i++) { const g = new THREE.BufferGeometry(), a = R(TAU), h = R(.75, .4), x = R(.2, -.2), z = R(.2, -.2), c = Math.cos(a) * .05, s = Math.sin(a) * .05, l = R(.25); g.setAttribute('position', new THREE.Float32BufferAttribute([x - c, 0, z - s, x + c, 0, z + s, x + l * s * 8, h, z + l * c * 8], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); k.add(g, i % 2 ? 0x8fa050 : 0xb3ae68); } return mergeAll(k); }
function mergeAll(k) { return k.build().children[0].geometry; }
function plants(W, coarse) {
  const geos = { b: broadleaf(), p: palm(), g: tuft() }, mats = { b: swayMat({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }, .035), p: swayMat({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }, .03), g: swayMat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, .45) };
  const q = coarse ? .35 : 1, o = new THREE.Object3D(), col = new THREE.Color();
  // [x, z, 半徑, 闊葉, 椰子, 草叢]
  [[70, 45, 62, 520, 60, 1100], [350, -204, 66, 1500, 0, 1000], [378, 226, 60, 900, 40, 1000], [140, 224, 62, 520, 60, 1000], [-226, -196, 62, 560, 90, 700], [-335, -160, 56, 520, 70, 600], [-300, -110, 100, 700, 60, 0]].forEach(([cx, cz, rad, nb, np, ng]) => {
    for (const [t, n] of [['b', nb], ['p', np], ['g', ng]]) {
      const L = []; let tries = 0; const want = Math.round(n * q); while (L.length < want && tries++ < want * 12) {
        const a = R(TAU), r = rad * (t === 'g' ? Math.random() ** .8 * .62 : Math.sqrt(R(1, t === 'b' ? .02 : 0))), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = height(x, z); if (y < (t === 'p' ? .5 : .62) || (t === 'p' && y > 2.4)) continue; if (isClear(x, z)) continue;
        const flat = y < 1.15 && cx > 0 && cx < 200; if (t === 'b' && flat && R() < .72) continue; L.push([x, y, z]);
      }
      if (!L.length) continue; const m = new THREE.InstancedMesh(geos[t], mats[t], L.length); L.forEach((p, i) => { o.position.set(p[0], p[1] - .08, p[2]); o.rotation.set(0, R(TAU), 0); const s = t === 'g' ? R(1.5, .7) : R(1.45, .75); o.scale.set(s, s * R(1.15, .88), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setHSL(.2 + R(.06), .15, R(.92, .66))); }); m.castShadow = t !== 'g'; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.max = t === 'g' ? 150 + rad : 9999; W.add(m);
    }
  });
}
export function buildScenery(scene, coarse) {
  const W = new THREE.Group(); for (const k in roads) W.add(roadMesh(roads[k])); haikou(W); mudan(W); manzhou(W); hengchun(W); liuqiu(W); plants(W, coarse); scene.add(W); return W;
}

// 依畫面大小隱藏遠處的小物件，減少繪製量
const box = new THREE.Box3(), sp = new THREE.Sphere(), C = new THREE.Vector3();
export function indexCull(...gs) { const L = []; for (const g of gs) for (const o of g.children) { if (o.userData.noCull || !o.visible) continue; if (o.isInstancedMesh) { L.push({ o, r: 0, c: o.boundingSphere?.center }); continue; } if (o.isMesh && o.frustumCulled === false || o.isLineSegments) continue; box.setFromObject(o).getBoundingSphere(sp); L.push({ o, r: sp.radius, c: o.position.lengthSq() > 1 ? null : sp.center.clone() }); } return L; }
export function cull(L, cam) { for (const e of L) { C.copy(e.c || e.o.position); const d = C.distanceTo(cam.position); e.o.visible = e.r ? d - e.r < e.r * 105 : d < (e.o.userData.max || 9999); } }

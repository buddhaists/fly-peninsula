// 人物、交通工具、綠蠵龜、候鳥、風絲與垃圾
import * as THREE from 'three';
import { Kit, MAT, flag, sign } from './kit.js';
import { height, waveY, U } from './world.js';
import { roads, ticks, spots } from './scenery.js';
import { NPCS } from './data.js';

const TAU = Math.PI * 2, R = (a = 1, b = 0) => b + Math.random() * (a - b);
export const people = {}, turtles = [], trash = [];
export const eco = { distance: 5, crowd: 8 };  // 賞龜距離（公尺）與同時段人數，由儀表板控制

export function person(o) { // 身高約 2.3 單位
  const g = new THREE.Group(), sk = o.skin || 0xc98f68, b = new Kit(), sw = o.swim;
  if (!sw) { for (const s of [-1, 1]) b.cap(.13, .62, o.pants || 0x3d4c58, s * .16, .52, 0).box(.2, .13, .38, o.shoe || 0x3a3330, s * .16, 0, .06); }
  b.cap(.29, .42, o.shirt, 0, 1.25, 0, { s: [1, 1, .74] }).cyl(.3, .3, .16, o.pants || 0x3d4c58, 0, .86, 0, { s: [1, 1, .76] }).cyl(.09, .09, .2, sk, 0, 1.68, 0);
  if (o.vest) b.cap(.31, .3, o.vest, 0, 1.27, -.01, { s: [1, 1, .77] }).box(.05, .5, .02, 0xf5f1de, -.12, 1.05, .235).box(.05, .5, .02, 0xf5f1de, .12, 1.05, .235);
  if (o.apron) b.box(.42, .62, .05, o.apron, 0, .82, .235); if (o.bag) b.box(.42, .52, .24, o.bag, 0, 1.08, -.33, { m: 'smooth' });
  const body = b.build(); g.add(body);
  const h = new Kit(); h.ball(.26, sk, 0, .22, 0, { s: [.92, 1.06, .95], n: 20, k: 14 }).ball(.275, o.hair || 0x2b211c, 0, .3, -.045, { s: [.96, .92, .95], n: 18, k: 12 }).ball(.03, 0x1b1512, -.09, .235, .238).ball(.03, 0x1b1512, .09, .235, .238).ball(.032, sk, 0, .17, .26).tor(.065, .012, 0x9a4a3c, 0, .13, .222, { arc: Math.PI, rz: Math.PI, n: 10 });
  if (o.long) h.cap(.2, .22, o.hair || 0x2b211c, 0, .1, -.15); if (o.hat) h.cyl(.44, .42, .05, o.hat, 0, .42, 0, { n: 22 }).cyl(.27, .22, .22, o.hat, 0, .45, 0, { n: 18 }); if (o.cap) h.ball(.285, o.cap, 0, .34, -.02, { s: [1, .72, 1] }).box(.34, .035, .26, o.cap, 0, .35, .3); if (o.helmet) h.ball(.31, o.helmet, 0, .33, -.02, { s: [1, .82, 1.08], m: 'smooth' });
  if (o.mask) h.box(.34, .17, .1, 0x9fdbe6, 0, .16, .22, { m: 'glass' }).tor(.2, .03, 0xe8562a, .24, .3, .05, { arc: 2.6, rz: -.3 });
  const head = h.build(); head.position.y = 1.72; g.add(head);
  const arm = s => { const p = new THREE.Group(), k = new Kit(); k.cap(.085, .3, o.shirt, 0, -.2, 0).cap(.07, .3, sk, 0, -.55, 0).ball(.09, sk, 0, -.78, 0); if (s > 0 && o.prop) o.prop(k); p.add(k.build()); p.position.set(s * .36, 1.55, 0); p.rotation.z = s * .14; g.add(p); return p; };
  g.userData = { head, body, L: arm(-1), Rr: arm(1), ph: R(9), wave: 0 }; g.scale.setScalar(o.scale || 1); return g;
}
const PROP = {
  flag: k => k.cyl(.025, .025, 1.5, 0xf2efe6, 0, -1, .1).box(.5, .34, .02, 0xe8562a, .26, .12, .1), tongs: k => k.box(.03, .9, .03, 0xb8bec0, 0, -1.55, .05, { m: 'metal' }).box(.03, .9, .03, 0xb8bec0, .07, -1.55, .05, { m: 'metal' }),
  cup: k => k.cyl(.08, .11, .26, 0x74b6b0, 0, -.86, .1, { m: 'smooth' }), scope: k => k.cyl(.07, .1, .5, 0x2c3133, 0, -.75, .25, { rx: Math.PI / 2 }), board: k => k.box(.42, .56, .04, 0xf7ecd2, 0, -.95, .12, { rx: -.4 }), bowl: k => k.cyl(.08, .19, .14, 0xe9c58f, 0, -.83, .12, { m: 'smooth' }),
};
function animate(g, t, active) {
  const u = g.userData, s = t + u.ph; u.body.scale.y = 1 + Math.sin(s * 1.7) * .008; u.head.rotation.y = Math.sin(s * .6) * .28; u.head.rotation.x = Math.sin(s * .9) * .05;
  u.wave += ((active ? 1 : 0) - u.wave) * .08; u.L.rotation.z = -.14 - u.wave * (2.5 + Math.sin(t * 9) * .3); u.L.rotation.x = Math.sin(s * 1.1) * .1; u.Rr.rotation.x = -.35 + Math.sin(s * .8) * .12;
}
function buildPeople(W) {
  for (const n of NPCS) {
    const L = { ...n.look, prop: PROP[n.look.prop] }, g = person(L), [x, z] = n.at; g.position.set(x, 0, z); g.rotation.y = n.ry || 0; W.add(g); people[n.id] = { g, n, active: false };
    if (n.look.swim) { const f = new Kit(); for (const s of [-1, 1]) f.cap(.12, .55, L.shirt, s * .16, .5, 0).box(.28, .05, .75, 0xf0c24b, s * .16, .02, -.1, { rx: 1.3 }); g.add(f.build()); const b = new THREE.Mesh(new THREE.TorusGeometry(.55, .15, 10, 28), new THREE.MeshStandardMaterial({ color: 0xe8562a, roughness: .5 })); W.add(b); ticks.push((d, t) => { const y = waveY(x, z); g.rotation.set(Math.PI / 2 - .14, n.ry || 0, 0, 'YXZ'); g.position.y = y + .02; b.position.set(x - 2.4, y + .12, z + .6); b.rotation.x = Math.PI / 2 + Math.sin(t) * .06; animate(g, t, people[n.id].active); }); }
    else { let y = Math.max(height(x, z), n.y || -9); g.position.y = y; ticks.push((d, t) => animate(g, t, people[n.id].active)); }
    n.pos = () => [g.position.x, g.position.y + (n.look.swim ? 1.6 : 2.9), g.position.z];
  }
  // 陪襯旅人
  [[62, 50, 2], [58.5, 44.5, 4], [349, -198, 1], [360, -203, 4], [373.5, 238, 1.4], [150, 238.6, 0], [121, 217, 1], [131, 217.6, 4], [-225, -213, 2.6], [-214, -215.5, .4], [-233, -209, 2]].forEach(([x, z, ry], i) => { const g = person({ shirt: [0xf0c24b, 0xe07a5f, 0x81b29a, 0xf2efe6, 0x5b8fb0][i % 5], pants: [0x3d4c58, 0x8a7a5e, 0x51626b][i % 3], skin: [0xd8a27c, 0xc08660, 0xe0b08c][i % 3], long: i % 2, hat: i % 3 === 0 ? 0xe5d3a4 : 0, cap: i % 3 === 1 ? 0x24584a : 0, bag: i % 2 ? 0xc4502f : 0x1f7f86, prop: i % 2 ? PROP.cup : 0, scale: R(1.02, .9) }); g.position.set(x, height(x, z) + (i === 3 ? .2 : 0), z); g.rotation.y = ry; W.add(g); ticks.push((d, t) => animate(g, t, false)); });
}

/* ---------- 低碳交通 ---------- */
function wheel(k, x, y, z, r, w = .22) { k.cyl(r, r, w, 0x24282a, x, y - w / 2, z, { rz: Math.PI / 2, n: 18 }); }
function bus(c) {
  const k = new Kit(); k.box(2.3, 2.3, 7.6, 0xf5f7f5, 0, .5, 0, { m: 'smooth' }).box(2.34, .62, 7.64, c, 0, .5, 0, { m: 'smooth' }).box(2.36, .92, 6.9, 0x23414b, 0, 1.55, -.1, { m: 'glass' }).box(2.05, 1.25, .1, 0x23414b, 0, 1.3, 3.8, { m: 'glass' }).box(1.9, .3, 5.2, 0xdde3e2, 0, 2.8, -.4).box(1.7, .05, 4.6, 0x16305e, 0, 3.1, -.4, { m: 'glass' });
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) k.box(.05, .95, .1, 0xf5f7f5, s * 1.18, 1.53, -3 + i * 1.15); k.box(.42, .18, .05, 0xfff3c4, s * .75, .85, 3.83, { m: 'emit' }).box(.3, .16, .05, 0xe0402f, s * .8, .9, -3.83, { m: 'emit' }); }
  const g = new THREE.Group(); g.add(k.build()); for (const z of [-2.4, 2.4]) { const w = new Kit(); wheel(w, -1.08, 0, 0, .48); wheel(w, 1.08, 0, 0, .48); w.box(2.42, .5, .1, 0xc2c7c8, 0, -.25, 0); const m = w.build(); m.position.set(0, .48, z); g.add(m); (g.userData.w ||= []).push(m); }
  const s = sign('電動接駁 · 低碳遊程', 1.9, .36, { bg: '#0f3b33', fg: '#ffd978' }); s.position.set(0, 2.62, 3.83); g.add(s); return g;
}
function rider(g, look, y, z) { const p = person({ ...look, scale: .8 }); const u = p.userData; u.L.rotation.x = u.Rr.rotation.x = -1.15; p.position.set(0, y, z); g.add(p); }
function scooter(c, look) {
  const k = new Kit(); k.box(.46, .55, 1, c, 0, .5, -.45, { m: 'smooth' }).box(.42, .14, .8, 0x2a2f31, 0, 1.05, -.45).box(.44, .1, .7, 0xdde3e2, 0, .32, .25).box(.5, .85, .16, c, 0, .4, .66, { rx: -.2, m: 'smooth' }).cyl(.05, .05, .7, 0x9aa0a2, 0, .95, .62, { rx: -.25 }).box(.95, .06, .08, 0x2a2f31, 0, 1.6, .5).ball(.12, 0xfff3c4, 0, 1.2, .78, { m: 'emit' });
  const g = new THREE.Group(); g.add(k.build()); for (const z of [-.75, .85]) { const w = new Kit(); wheel(w, 0, 0, 0, .3, .16); const m = w.build(); m.position.set(0, .3, z); g.add(m); (g.userData.w ||= []).push(m); } rider(g, look, .32, -.35); return g;
}
function bike(c, look) {
  const k = new Kit(), rod = (x0, y0, x1, y1, r = .035) => { const L = Math.hypot(x1 - x0, y1 - y0); k.cyl(r, r, L, c, 0, (y0 + y1) / 2 - L / 2, (x0 + x1) / 2, { rx: Math.atan2(x1 - x0, y1 - y0), n: 8, m: 'smooth' }); }; rod(-.75, .4, -.2, .42); rod(-.2, .42, -.35, 1.05); rod(-.35, .95, .5, 1); rod(-.2, .42, .5, .95, .06); rod(.5, 1.2, .75, .4); rod(-.75, .4, -.35, .95); k.box(.18, .08, .34, 0x2a2f31, 0, 1.08, -.36).box(.62, .05, .06, 0x2a2f31, 0, 1.24, .5).box(.14, .16, .5, 0x23414b, 0, .62, .15);
  const g = new THREE.Group(); g.add(k.build()); for (const z of [-.75, .75]) { const w = new Kit(); w.tor(.38, .04, 0x24282a, 0, 0, 0, { ry: Math.PI / 2, n: 22 }); for (let i = 0; i < 4; i++) w.box(.015, .72, .015, 0xbfc5c7, 0, -.36, 0, { rx: i * Math.PI / 4 }); const m = w.build(); m.position.set(0, .4, z); g.add(m); (g.userData.w ||= []).push(m); } rider(g, look, .22, -.3); return g;
}
export const vehicles = [];
function traffic(W) {
  const add = (obj, road, t, speed, dir, id) => { W.add(obj); const L = road.curve.getLength(), p = new THREE.Vector3(), d = new THREE.Vector3(), v = { obj, id }; vehicles.push(v); let s = t * L, sg = dir;
    ticks.push(dt => { s += sg * speed * dt; if (road.closed) s = (s + L) % L; else if (s > L - 2) { s = L - 2; sg = -1; } else if (s < 2) { s = 2; sg = 1; } const u = s / L; road.curve.getPointAt(u, p); road.curve.getTangentAt(u, d).multiplyScalar(sg); const h = Math.hypot(d.x, d.z), off = road.width * .23; obj.position.set(p.x - d.z / h * off, p.y + .16, p.z + d.x / h * off); obj.rotation.set(-Math.atan2(d.y, h), Math.atan2(d.x, d.z), 0, 'YXZ'); obj.userData.w.forEach(w => { w.rotation.x += speed * dt * 2; }); }); };
  const A = { shirt: 0xe07a5f, helmet: 0xf7f3e8 }, B = { shirt: 0x5b8fb0, helmet: 0xf0c24b, long: 1 }, C = { shirt: 0x81b29a, helmet: 0xe8562a };
  add(bus(0x1f7f86), roads.penW, .05, 6, 1, 'bus'); add(bus(0xe8862a), roads.penW, .8, 6, -1); add(bus(0x3c8a63), roads.penE, .3, 6, 1); add(bus(0x1f7f86), roads.mt, .85, 5, 1); add(bus(0x1f7f86), roads.lq, .82, 5, 1, 'lqbus');
  add(scooter(0xf7f3e8, A), roads.lq, .86, 4.6, 1); add(scooter(0x74b6b0, B), roads.lq, .55, 5, -1); add(scooter(0xf0c24b, C), roads.lq, .92, 4.4, -1); add(scooter(0x74b6b0, A), roads.penE, .05, 5, 1); add(scooter(0xf7f3e8, B), roads.penW, .1, 5.4, -1);
  add(bike(0xe8562a, C), roads.penW, .03, 2.6, 1); add(bike(0x1f7f86, B), roads.penE, .96, 2.6, -1); add(bike(0xf0c24b, A), roads.penW, .93, 2.8, 1); add(bike(0x1f7f86, C), roads.lq, .8, 2.8, 1); add(bike(0xe8562a, B), roads.mt, .94, 2.2, 1);
}

/* ---------- 綠蠵龜 ---------- */
function turtle() {
  const g = new THREE.Group(), geo = new THREE.SphereGeometry(1, 36, 20).toNonIndexed(), p = geo.attributes.position, c = new Float32Array(p.count * 3), v = new THREE.Vector3(), col = new THREE.Color(), A = new THREE.Color(0x6b5222), B = new THREE.Color(0xc79a4a), D = new THREE.Color(0x2a2a18), E = new THREE.Color(0xe6dcae);
  const seeds = []; for (let i = 0; i < 5; i++) seeds.push([0, -1 + i * .5]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) seeds.push([s * .56, -.75 + i * .5]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.y < -.12) col.copy(E); else { let a = 9, b = 9; for (const s of seeds) { const d = Math.hypot(v.x - s[0], v.z - s[1]); if (d < a) { b = a; a = d; } else if (d < b) b = d; } col.copy(B).lerp(A, Math.min(1, a * 2.6)); if (b - a < .07) col.lerp(D, .75); if (Math.hypot(v.x, v.z) > .93) col.lerp(E, .25); } c.set([col.r, col.g, col.b], i * 3); const taper = 1 - Math.max(0, -v.z) * .16; p.setXYZ(i, v.x * .92 * taper, v.y > 0 ? v.y * .46 : v.y * .26, v.z * 1.18); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.computeVertexNormals(); const sh = new THREE.Mesh(geo, MAT.smooth); sh.castShadow = true; g.add(sh);
  const h = new Kit(); h.ball(.29, 0x7c7546, 0, .1, 1.5, { s: [.9, .85, 1.2], n: 16 }).cyl(.2, .24, .5, 0xa39c6d, 0, -.18, 1.18, { rx: Math.PI / 2 }).ball(.05, 0x14130d, .2, .17, 1.62).ball(.05, 0x14130d, -.2, .17, 1.62).cone(.09, .2, 0x5d5833, 0, -.1, 1.78, { rx: 1.7 }); const head = h.build(); g.add(head);
  const fl = (x, z, l, w, ry) => { const s = new THREE.Shape(); s.moveTo(0, -w * .5); s.quadraticCurveTo(l * .6, -w * .9, l, -w * 1.5); s.quadraticCurveTo(l * .95, -w * .2, l * .5, w * .35); s.quadraticCurveTo(l * .2, w * .6, 0, w * .5); const k = new Kit(); k.ext(s, .07, 0x6d683c, 0, 0, 0, { rx: Math.PI / 2, jit: .35 }); const q = new THREE.Group(), i = k.build(); if (x < 0) i.scale.x = -1; i.children.forEach(m => { m.material = MAT.std.clone(); m.material.side = THREE.DoubleSide; }); q.add(i); q.position.set(x, -.06, z); q.userData.ry = ry; g.add(q); return q; };
  g.userData = { F: [fl(.72, .72, 1.45, .42, .1), fl(-.72, .72, 1.45, .42, -.1)], B: [fl(.6, -.85, .62, .32, -.7), fl(-.6, -.85, .62, .32, .7)], head }; return g;
}
function seaLife(W) {
  [[-391, -174, 5, 7, 0], [-396, -192, 6, 7, 1], [-385, -194, 4, 5, 2], [-404, -187, 6, 8, 3], [-214, -245, 5, 4, 4], [-224, -250, 7, 5, 5]].forEach(([cx, cz, rx, rz, i]) => {
    const g = turtle(); g.scale.setScalar(1.6); W.add(g); const T = { g, i }; turtles.push(T); let a = i * 1.7, py = 0; const nx = new THREE.Vector3();
    ticks.push((dt, t) => { const stress = Math.max(0, (5 - eco.distance) / 4) * .8 + Math.max(0, eco.crowd - 15) / 50, sp = (.10 + (i % 3) * .015) * (1 + stress * 2.4); T.stress = stress; a += sp * dt; const P = q => { const w = 1 + stress * .5; return [cx + Math.cos(q) * rx * w - stress * 3, cz + Math.sin(q * 1.0) * rz * w + Math.sin(q * 2) * 1.5]; };
      const [x, z] = P(a), [x2, z2] = P(a + .05), bed = height(x, z), surf = U.uTide.value - .6, cyc = Math.sin(t * .16 + i * 2) * .5 + .5; let y = bed + .55 + (surf - bed - .55) * (i % 2 && stress < .3 ? .25 + cyc * .4 : .5 + cyc * .5); y = Math.max(bed + .65, Math.min(surf + .12, y)); const vy = y - (py || y); py = y; g.position.set(x, y, z); nx.set(x2 - x, 0, z2 - z); g.rotation.set(-Math.max(-.4, Math.min(.4, vy * 22)), Math.atan2(nx.x, nx.z), Math.sin(t * .7 + i) * .1, 'YXZ');
      const f = Math.sin(t * (1.5 + stress * 3) + i), u = g.userData; u.F[0].rotation.set(0, .15 + f * .22, f * .55); u.F[1].rotation.set(0, -.15 - f * .22, -f * .55); u.B[0].rotation.set(0, -.6 + f * .15, 0); u.B[1].rotation.set(0, .6 - f * .15, 0); u.head.rotation.x = Math.sin(t * .8 + i) * .06; });
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(.975, 1, 96), new THREE.MeshBasicMaterial({ color: 0xffd978, transparent: true, opacity: .95, side: THREE.DoubleSide, depthTest: false })); ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; ring.visible = false; W.add(ring); spots.ring = ring;
  ticks.push(() => { if (ring.visible) { const T = turtles[0].g; ring.position.set(T.position.x, U.uTide.value + .3, T.position.z); ring.scale.setScalar(eco.distance * 3.2); ring.material.color.set(eco.distance >= 5 ? 0x8ff0c8 : 0xff7a50); } });
  // 魚群
  const fg = new THREE.SphereGeometry(.17, 8, 6); fg.scale(.35, .7, 1.4); const n = 90, F = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ roughness: .4 }), n), o = new THREE.Object3D(), c = new THREE.Color(), D = []; for (let i = 0; i < n; i++) { D.push([R(TAU), R(3.4, .6), R(1.2, -1), i % 3]); F.setColorAt(i, c.set([0xf0c24b, 0x4fa3d1, 0xe8956a][i % 3])); } F.frustumCulled = false; W.add(F); const C = [[-384, -167], [-388, -183], [-216, -249]];
  ticks.push((dt, t) => { D.forEach((d, i) => { const a = d[0] + t * .35 * (1 + d[3] * .2), q = C[d[3]], x = q[0] + Math.cos(a) * d[1] + Math.sin(t * .12) * 2, z = q[1] + Math.sin(a) * d[1], b = height(x, z); o.position.set(x, Math.max(b + .2, Math.min(U.uTide.value - .3, b + .9 + d[2] * .5)), z); o.rotation.y = -a; o.updateMatrix(); F.setMatrixAt(i, o.matrix); }); F.instanceMatrix.needsUpdate = true; });
}
function birds(W) { // 過境猛禽
  for (let i = 0; i < 9; i++) { const g = new THREE.Group(), k = new Kit(); k.cap(.13, .5, 0x6b5138, 0, 0, 0, { rx: Math.PI / 2 }).box(.3, .03, .4, 0x7c6146, 0, 0, -.55); g.add(k.build(false)); const w = [-1, 1].map(s => { const q = new THREE.Shape(); q.moveTo(0, -.25); q.lineTo(s * .8, -.3); q.lineTo(s * 1.5, -.1); q.lineTo(s * 1.45, .12); q.lineTo(s * .7, .28); q.lineTo(0, .25); const e = new THREE.ShapeGeometry(q); e.rotateX(Math.PI / 2); const m = new THREE.Mesh(e, new THREE.MeshStandardMaterial({ color: 0x5b432e, side: THREE.DoubleSide })); g.add(m); return m; }); W.add(g); const r = R(20, 8), h = R(24, 13), ph = i * .7; ticks.push((dt, t) => { const a = t * .16 + ph; g.position.set(376 + Math.cos(a) * r, h + Math.sin(t * .3 + i) * 1.4, 236 + Math.sin(a) * r); g.rotation.set(0, -a, .32, 'YXZ'); const f = Math.sin(t * 5 + i) * (Math.sin(t * .4 + i) > .5 ? .5 : .06) + .12; w[0].rotation.z = -f; w[1].rotation.z = f; }); }
}
function windStreaks(W, coarse) { // 風絲：以目標點周圍的空氣流線表現風向風速
  const n = coarse ? 70 : 150, pos = new Float32Array(n * 6), al = new Float32Array(n * 2), P = []; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(al, 1)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(1.,1.,1.,v);}' }); const L = new THREE.LineSegments(g, m); L.frustumCulled = false; L.renderOrder = 4; W.add(L); for (let i = 0; i < n; i++) P.push([R(1, -1), R(), R(1, -1), R(), R(1.2, .7)]);
  let last = null; return (dt, w, tgt, dist) => { const rad = Math.min(140, Math.max(26, dist * .8)), d = U.uWindDir.value, land = Math.max(0, height(tgt.x, tgt.z)); P.forEach((p, i) => { p[3] += dt * .35; if (p[3] > 1) { p[0] = R(1, -1); p[2] = R(1, -1); p[1] = R(); p[3] = 0; } const v = w * dt * 26 * p[4] / rad; p[0] += d.x * v; p[2] += d.y * v; const x = tgt.x + p[0] * rad, z = tgt.z + p[2] * rad, y = land + 1.5 + p[1] * rad * .22 + Math.sin(x * .15 + i) * .5, l = w * 4.5 * p[4] * (rad / 50 + .4); pos.set([x, y, z, x - d.x * l, y + Math.sin(i) * .2, z - d.y * l], i * 6); const o = Math.sin(p[3] * Math.PI) * Math.min(.5, w * .42) * (dist > 420 ? 0 : 1); al[i * 2] = o; al[i * 2 + 1] = 0; }); g.attributes.position.needsUpdate = g.attributes.a.needsUpdate = true; };
}
function litter(W) { // 淨灘任務
  [[60, 38], [57, 40.4], [54, 44.6], [51, 48], [58.6, 48.4], [49, 51], [57.5, 54], [62, 57]].forEach(([x, z], i) => { const k = new Kit(), t = i % 4; if (t === 0) k.cyl(.2, .2, .7, 0x9fdbe6, 0, 0, 0, { m: 'glass' }).cyl(.09, .09, .18, 0x2f7fb0, 0, .7, 0); else if (t === 1) k.cyl(.17, .24, .6, 0xf4f4f0, 0, 0, 0).cyl(.03, .03, .5, 0xe8562a, .05, .5, 0); else if (t === 2) k.box(.6, .22, .45, 0xf6f6f2, 0, 0, 0); else k.tor(.35, .06, 0x3c8a63, 0, .1, 0, { rx: 1.4 }).tor(.25, .05, 0x3c8a63, .2, .12, .1, { rx: 1.7 }); const g = k.build(); g.position.set(x, height(x, z) + .1, z); g.rotation.set(t < 2 ? 1.4 : 0, R(TAU), 0); g.scale.setScalar(1.5); g.userData.noCull = true; W.add(g); trash.push({ g, name: ['寶特瓶', '塑膠飲料杯', '免洗餐盒', '廢棄漁繩'][t], done: false }); });
}
export function buildActors(scene, coarse) { const W = new THREE.Group(); W.name = 'actors'; buildPeople(W); traffic(W); seaLife(W); birds(W); litter(W); const wind = windStreaks(W, coarse); scene.add(W); return { wind, group: W }; }

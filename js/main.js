import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import * as W from './world.js';
import { prepareGround, buildScenery, ticks, spots, indexCull, cull } from './scenery.js';
import { buildActors, people, trash, turtles, vehicles, eco } from './actors.js';
import { STATIONS, CARDS, NPCS, OBJECTS, QUESTS } from './data.js';
import * as P from './panels.js';
import * as A from './audio.js';
import * as V from './voice.js';
import { live, refresh, applyWind, applyTide, useReal } from './live.js';

const $ = s => document.querySelector(s), gsap = window.gsap, coarse = matchMedia('(pointer:coarse)').matches || innerWidth < 821, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const progress = (p, t) => { $('#load i').style.transform = `scaleX(${p})`; if (t) $('#ltext').textContent = t; }, breathe = () => new Promise(r => setTimeout(r, 20));
let R, scene, cam, ctl, sun, hemi, actors, dome, envScene, pm, envRT, ocean, land, cullL;
const S = { mode: 'free', st: 0, playing: false, run: 0, flying: false }; const v3 = a => new THREE.Vector3(...a);
let toastT; const toast = m => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); };

gsap.ticker.lagSmoothing(0);
async function boot() {
  try { R = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: true, powerPreference: 'high-performance' }); } catch { $('#ltext').textContent = '這台裝置無法啟用 WebGL，請更新瀏覽器或開啟硬體加速後再試。'; return; }
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .92; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false;
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xbcdcec, W.U.uFogD.value); cam = new THREE.PerspectiveCamera(42, 1, .5, 9000); cam.position.set(-330, 300, 560);
  sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; hemi = new THREE.HemisphereLight(); scene.add(sun, sun.target, hemi);
  dome = W.makeSky(); scene.add(dome); envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(dome.geometry, dome.material)); pm = new THREE.PMREMGenerator(R);
  progress(.1); const [, alb] = await Promise.all([W.loadHeights(() => progress(.4)), new THREE.ImageLoader().loadAsync('assets/albedo.jpg')]);
  progress(.5, '正在建立道路與聚落…'); await breathe(); prepareGround(); land = W.makeTerrain(W.paintGround(alb), STATIONS.slice(1).map(s => [s.look[0], s.look[2]]), coarse); scene.add(land); progress(.7, '正在放入建築、人物與海龜…'); await breathe();
  const world = buildScenery(scene, coarse); actors = buildActors(scene, coarse); ticks.forEach(f => f(.01, 0, .5)); cullL = indexCull(world, actors.group); ocean = W.makeOcean(); scene.add(ocean); progress(.85, '正在校正陽光與海面…'); await breathe();
  ctl = new OrbitControls(cam, R.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: .07, minDistance: 7, maxDistance: 950, maxPolarAngle: 1.52, rotateSpeed: .55, zoomSpeed: .9, zoomToCursor: false, screenSpacePanning: false }); ctl.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }; ctl.target.set(70, 0, 10); ctl.listenToKeyEvents($('#scene'));
  applyWind(); applyTide(); setSun(15.4); buildUI(); resize(); addEventListener('resize', resize); await R.compileAsync(scene, cam).catch(() => { }); frame(); R.setAnimationLoop(frame);
  progress(1, '準備好了'); document.body.className = 'intro free'; $('#go-tour').disabled = $('#go-free').disabled = false; refresh().then(() => { P.hud(); if (P.isOpen()) P.render(); }); setInterval(() => refresh().then(P.hud), 15 * 6e4);
}
function setSun(h) { W.setTime(h, sun, hemi, scene); const o = envRT; envRT = pm.fromScene(envScene, .02); scene.environment = envRT.texture; scene.environmentIntensity = .42; o?.dispose(); $('#sun-o').textContent = `${h | 0}:${String((h % 1) * 60 | 0).padStart(2, '0')}`; }
let ratio = Math.min(devicePixelRatio || 1, coarse ? 1.6 : 1.75);
function resize() {
  const w = innerWidth, h = innerHeight; R.setPixelRatio(ratio); R.setSize(w, h, false); const side = w > 820; cam.fov = w < h ? 58 : 42; cam.aspect = w / h; const o = P.isOpen(); if (o) cam.setViewOffset(w, h, side ? 200 : 0, side ? 0 : h * .28, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); document.documentElement.style.setProperty('--dock', $('#dock').offsetHeight + 'px');
}

/* ---------- 鏡頭 ---------- */
let tw = null; const ground = (x, z) => Math.max(W.height(x, z), 0);
const fit = (c, l) => { if (innerWidth >= innerHeight) return c; const d = c.clone().sub(l); return l.clone().add(d.multiplyScalar(d.length() > 300 ? 1.45 : 1.2)); };
function flyTo(cv, lv, dur) {
  tw?.kill(); const p0 = cam.position.clone(), t0 = ctl.target.clone(), p1 = fit(v3(cv), v3(lv)), t1 = v3(lv), D = p0.distanceTo(p1); const d = calm ? .01 : dur ?? Math.min(7.5, 1.6 + D / 95), mid = p0.clone().lerp(p1, .5); mid.y = Math.max(p0.y, p1.y) + Math.min(130, D * .26); let mx = 0; for (let i = 1; i < 12; i++) mx = Math.max(mx, ground(p0.x + (p1.x - p0.x) * i / 12, p0.z + (p1.z - p0.z) * i / 12)); if (D > 60) mid.y = Math.max(mid.y, mx + 22);
  const c = new THREE.QuadraticBezierCurve3(p0, mid, p1), q = { t: 0 }; S.flying = true; ctl.enabled = false;
  return new Promise(res => { tw = gsap.to(q, { t: 1, duration: d, ease: 'sine.inOut', onUpdate: () => { c.getPoint(q.t, cam.position); const k = q.t * q.t * (3 - 2 * q.t); ctl.target.lerpVectors(t0, t1, Math.min(1, k * 1.12)); cam.lookAt(ctl.target); }, onComplete: () => { S.flying = false; ctl.enabled = S.mode === 'free'; res(); }, onInterrupt: () => { S.flying = false; ctl.enabled = S.mode === 'free'; res(); } }); });
}
const GL = [[-20, 130, 330], [60, 48, 130], [28, 24, 62], [96, 42, 12], [215, 62, -60], [320, 40, -160], [385, 34, -178], [420, 48, -20], [428, 42, 170], [404, 20, 262], [300, 46, 250], [190, 34, 268], [120, 26, 262], [60, 40, 170], [-20, 34, 40], [-110, 26, -120], [-180, 20, -262], [-250, 28, -290], [-400, 24, -236], [-405, 14, -160]].map(v3), LK = [[90, 0, 60], [70, 0, 45], [66, 2, 43], [150, 6, -10], [280, 8, -120], [348, 10, -206], [350, 10, -208], [400, 0, 60], [390, 2, 230], [380, 3, 236], [220, 6, 216], [150, 2, 232], [130, 2, 220], [70, 0, 60], [-80, 0, -110], [-200, 3, -226], [-214, 3, -222], [-270, 2, -210], [-370, 0, -175], [-382, 0, -172]].map(v3);
let gp, gl, gt = null; function glide(t) { gp ||= new THREE.CatmullRomCurve3(GL, false, 'centripetal'); gl ||= new THREE.CatmullRomCurve3(LK, false, 'centripetal'); if (S.mode === 'tour') setMode('free'); tw?.kill(); gt ||= { t }; const n = gt.live ? gt.t : t; gt.t = n; gt.live = true; tw = gsap.to(gt, { t, duration: calm ? .01 : .9, ease: 'power2.out', onUpdate: () => { gp.getPoint(gt.t, cam.position); cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 6); gl.getPoint(gt.t, ctl.target); } }); mark(near()); }
const near = () => { let b = 0, d = 1e9; STATIONS.forEach((s, i) => { if (!i) return; const q = Math.hypot(ctl.target.x - s.look[0], ctl.target.z - s.look[2]); if (q < d) { d = q; b = i; } }); return d < 90 ? b : S.st; };

/* ---------- 模式與語音導覽 ---------- */
function mark(i, force) { if (S.st === i && !force) return; S.st = i; const s = STATIONS[i]; document.querySelectorAll('#rail button').forEach((b, j) => b.setAttribute('aria-current', j === i)); $('#i-name').textContent = s.name; $('#i-theme').textContent = s.theme; $('#i-geo').textContent = s.geo; if (s.preset && A.audio.cur !== s.preset) A.preset(s.preset); if (innerWidth < 821) { const r = $('#rail'), b = r.children[i]; r.scrollTo({ left: b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); } }
function setMode(m) { S.mode = m; if (m === 'free') demoWind(false); document.body.classList.toggle('tour', m === 'tour'); document.body.classList.toggle('free', m === 'free'); $('#m-tour').setAttribute('aria-pressed', m === 'tour'); $('#m-free').setAttribute('aria-pressed', m === 'free'); if (m === 'free') { pause(); $('#sub').textContent = ''; if (!S.flying) ctl.enabled = true; } else ctl.enabled = false; $('#pp').textContent = S.playing ? '暫停' : m === 'tour' ? '繼續' : '播放導覽'; requestAnimationFrame(resize); }
function pause() { S.playing = false; S.run++; V.stop(); A.duck(false); $('#pp').textContent = S.mode === 'tour' ? '繼續' : '播放導覽'; }
const pos = { i: 0, s: 0, l: 0 }; const TOTAL = STATIONS.flatMap(s => s.shots.flatMap(x => x.text)).length; const done = () => { let n = 0; STATIONS.forEach((s, i) => s.shots.forEach((x, j) => x.text.forEach((_, k) => { if (i < pos.i || (i === pos.i && (j < pos.s || (j === pos.s && k <= pos.l)))) n++; }))); return n; };
let drift = null;
async function play(from) {
  if (from) Object.assign(pos, from); setMode('tour'); const run = ++S.run; S.playing = true; $('#pp').textContent = '暫停'; if (P.isOpen()) P.hide(); if ($('#dlg').open) $('#dlg').close(); A.duck(true); const ok = () => run === S.run;
  for (; pos.i < STATIONS.length; pos.i++, pos.s = 0, pos.l = 0) { const st = STATIONS[pos.i]; mark(pos.i, true); demoWind(st.id === 'checheng');
    for (; pos.s < st.shots.length; pos.s++, pos.l = 0) { const sh = st.shots[pos.s]; drift = null; const f = flyTo(sh.cam, sh.look); let first = true;
      for (; pos.l < sh.text.length; pos.l++) { $('#sub').textContent = sh.text[pos.l]; $('#prog i').style.transform = `scaleX(${done() / TOTAL})`; requestAnimationFrame(resize); const talk = V.say(sh.text[pos.l]); if (first) { first = false; f.then(() => { if (ok()) drift = performance.now(); }); } await talk; if (!ok()) return; await new Promise(r => setTimeout(r, 260)); if (!ok()) return; }
      await f; if (!ok()) return; } }
  Object.assign(pos, { i: 0, s: 0, l: 0 }); drift = null; setMode('free'); toast('導覽結束，接著完成您的永續任務'); P.show('learn');
}
// 導覽車城時示範典型落山風，離開後回到即時風況
function demoWind(on) { if (on && !live.manual) { S.demo = true; Object.assign(live, { manual: true, ws: 13, gust: 19, dir: 45, src: 'manual' }); applyWind(); P.hud(); toast('情境示範：東北風 13 m/s'); } else if (!on && S.demo) { S.demo = false; useReal(); P.hud(); } }
function goto(i) { gt = null; if (S.mode === 'tour' && S.playing) { play({ i, s: 0, l: 0 }); return; } if (S.mode === 'tour') setMode('free'); mark(i, true); Object.assign(pos, { i, s: 0, l: 0 }); drift = null; const s = STATIONS[i].shots[0]; flyTo(s.cam, s.look); }

/* ---------- 對話、知識卡 ---------- */
const kc = k => { const c = CARDS[k]; return `<div class="kc"><span>ESG：${c.e}</span><strong>${c.t}</strong><p>${c.b}</p><p class="act">行動：${c.a}</p></div>`; }; let activeN = null;
function dlg(h) { const d = $('#dlg'); d.innerHTML = `<button class="x">關閉</button>` + h; d.querySelector('.x').onclick = () => d.close(); if (!d.open) d.showModal(); d.scrollTop = 0; if (S.playing) pause(); return d; }
function card(k) { P.unlock(k); dlg(`<h2 id="d-name">知識卡</h2>${kc(k)}`); }
function talk(id) {
  const o = people[id]; if (activeN) activeN.active = false; activeN = o; o.active = true; const n = o.n, d = dlg(`<h2 id="d-name">${n.name}<small>${n.role}</small></h2><p class="say">${n.say}</p><div class="ops"></div>${n.card ? kc(n.card) : ''}`), ops = d.querySelector('.ops'), say = d.querySelector('.say'); if (n.card) P.unlock(n.card);
  const base = () => { ops.innerHTML = ''; if (n.quest && !P.state.quests.includes(n.quest)) add(`任務：${QUESTS[n.quest].t}`, () => quest(n.quest, true), 'go'); n.opts.forEach(([q, a]) => add(q, () => { say.textContent = a; if (V.current()) V.say(a); })); }, add = (t, f, c) => { const b = document.createElement('button'); b.textContent = t; if (c) b.className = c; b.onclick = f; ops.append(b); }; base();
  if (S.mode === 'free') { const g = o.g.position, y = g.y + 1.7, a = n.look.swim ? 2.4 : o.g.rotation.y + .35, q = n.look.swim ? 11 : 8.5; flyTo([g.x + Math.sin(a) * q, Math.max(y + 2, ground(g.x + Math.sin(a) * q, g.z + Math.cos(a) * q) + 2.5), g.z + Math.cos(a) * q], [g.x, y - 1.6, g.z], 1.3); }
}
function step(who, text, ops) { const d = dlg(`<h2 id="d-name">${who}</h2><p class="say">${text}</p><div class="ops"></div>`); ops.forEach(([t, f]) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; d.querySelector('.ops').append(b); }); }
function quest(q, inPlace) {
  if (S.mode === 'tour') setMode('free'); const close = () => $('#dlg').close(), done = q => { P.complete(q); close(); }; const i = STATIONS.findIndex(s => s.id === QUESTS[q].st);
  if (q === 'clean') { close(); P.hide(); mark(i, true); flyTo([38, 19, 64], [55, 1, 47], inPlace ? 1.6 : undefined); toast('點選沙灘上的 8 件海廢'); S.clean = true; return; }
  if (q === 'carbon') { close(); P.show('carbon'); toast('調整交通方式，讓減碳比例達 50%'); if (P.calc().pct >= 50) P.complete('carbon'); return; } if (q === 'turtle') { close(); if (!P.state.quests.includes('turtle')) eco.distance = 2; P.show('tide'); goTurtle(); return; }
  if (!inPlace) { P.hide(); goto(i); }
  const hold = '阿杯 · 循環杯站';
  if (q === 'cup') step(hold, '要怎麼帶走這杯冬瓜茶？', [['掃描借一只琉行杯', () => step(hold, '借用成功！喝完了，接下來呢？', [['拿到另一家合作店歸還', () => { P.addPlastic('cup'); done('cup'); }], ['先放背包，回家再說', () => step(hold, '杯子離開小島，別人就借不到了。循環的關鍵是歸還喔。', [['馬上拿去歸還', () => { P.addPlastic('cup'); done('cup'); }]])]])], ['用一次性塑膠杯比較快', () => step(hold, '塑膠杯只用幾分鐘，垃圾卻要搭船運回本島。要不要換個選擇？', [['改借琉行杯', () => quest('cup', true)]])]]);
  if (q === 'refill') step('飲水補給站', '水壺快空了，天氣又熱。', [['裝滿 600 毫升的水壺', () => { P.addPlastic('bottle'); done('refill'); }], ['去買一瓶水', () => step('飲水補給站', '補給站就在旁邊，免費又不留寶特瓶。', [['好，改用水壺裝水', () => { P.addPlastic('bottle'); done('refill'); }]])]]);
  if (q === 'hotel') step('洋蔥姐 · 環保旅宿主人', '需要牙刷、梳子或小瓶沐浴乳嗎？', [['不用，我都自己帶了', () => step('洋蔥姐 · 環保旅宿主人', '太好了！您住兩晚，中間需要換床單和毛巾嗎？', [['不用，續住沿用就好', () => { P.addPlastic('kit', 2); done('hotel'); }], ['每天都要換', () => step('洋蔥姐 · 環保旅宿主人', '每次清洗都要用水、用電和清潔劑。恆春乾季很缺水，要不要隔天再換？', [['好，續住沿用', () => { P.addPlastic('kit', 2); done('hotel'); }]])]])], ['請給我一套', () => step('洋蔥姐 · 環保旅宿主人', '櫃檯可以提供，但下次帶自己的會更好用。這次要不要試試大瓶補充的沐浴乳？', [['好，我用大瓶的，牙刷自備', () => { P.addPlastic('kit'); done('hotel'); }]])]]);
}
function goTurtle() { if (S.mode === 'tour') setMode('free'); mark(STATIONS.length - 1, true); flyTo([-374, 19, -153], [-391, -1, -176], 2.4); if (innerWidth < 821) setTimeout(() => { P.hide(); spots.ring.visible = true; setTimeout(() => { if (!P.isOpen()) spots.ring.visible = false; }, 9000); }, 100); }
function pick(i) { const t = trash[i]; if (t.done) return; t.done = true; gsap.to(t.g.scale, { x: 0, y: 0, z: 0, duration: .35, onComplete: () => { t.g.visible = false; } }); gsap.to(t.g.position, { y: '+=3', duration: .35 }); const n = trash.filter(x => x.done).length; P.addPlastic(['bottle', 'cup', 'bowl', 'bag'][i % 4]); A.chime(); if (n === 8) { P.complete('clean'); S.clean = false; } else toast(`撿起${t.name}，還有 ${8 - n} 件`); }
function resetLitter() { trash.forEach(t => { if (t.done) { t.done = false; t.g.visible = true; t.g.scale.setScalar(1.5); t.g.position.y -= 3; } }); }
function help() { dlg(`<h2 id="d-name">操作說明</h2><h3>自由探索</h3><ul><li>電腦：拖曳旋轉，滾輪縮放，右鍵拖曳平移，方向鍵移動</li><li>手機：單指旋轉，雙指縮放與平移</li><li>點選人物可以對話，點選標記可以看知識卡</li><li>拖動「飛越航線」，沿半島滑行到小琉球</li></ul><h3>自動導覽</h3><ul><li>鏡頭依序停靠各站，並以台灣華語朗讀</li><li>可以隨時暫停或換站；語音在「音效」頁調整</li></ul><h3>場景說明</h3><p>地形依真實高程製作，高度略為誇張。小琉球放大並移近，建物、人物與道路為教學用示意模型。</p><p>地形：AWS Terrain Tiles。影像：<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX（含修改後 Copernicus Sentinel 資料 2016、2017）。氣象與海象：<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>。</p><h3>授權</h3><p>© 2026 David Kao。本網站採 <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/deed.zh-hant" target="_blank" rel="license noopener">CC BY-NC-ND 4.0（姓名標示─非商業性─禁止改作）</a> 國際授權。轉載時請標示「David Kao」並附上授權連結，不得作商業使用，也不得散布修改後的版本。</p><p>第三方函式庫（Three.js、GSAP、Tone.js）與上列外部資料不在此授權範圍，依各自的授權條款。</p>`); }
function voiceBox(el) { const v = V.voices(), c = V.current(); el.innerHTML = `${v.length ? `<label>語音<select id="vs">${v.map(x => `<option value="${x.voiceURI.replace(/"/g, '&quot;')}" ${x === c ? 'selected' : ''}>${x.name.replace(/</g, '')}</option>`).join('')}</select></label>` : '<div class="status warn"><strong>找不到台灣華語語音</strong><span>導覽會改為字幕。請在作業系統加入「中文（台灣）」語音，或改用 Edge、Chrome。</span></div>'}<label>語速 <output>${V.voice.rate.toFixed(2)}</output><input id="vr" type="range" min=".7" max="1.4" step=".05" value="${V.voice.rate}"></label><label style="display:flex;gap:10px;align-items:center;min-height:44px"><input id="ve" type="checkbox" ${V.voice.enabled ? 'checked' : ''} style="width:20px;height:20px"> 朗讀導覽與對話</label>`; el.querySelector('#vs')?.addEventListener('change', e => { V.setVoice(e.target.value); if (!S.playing) V.say('您好，歡迎來到恆春半島。'); }); el.querySelector('#vr').oninput = e => { V.voice.rate = +e.target.value; e.target.previousElementSibling.textContent = V.voice.rate.toFixed(2); }; el.querySelector('#ve').onchange = e => { V.voice.enabled = e.target.checked; if (!e.target.checked) speechSynthesis?.cancel(); }; }

/* ---------- 介面 ---------- */
const marks = [];
function buildUI() {
  const rail = $('#rail'); STATIONS.forEach((s, i) => { const b = document.createElement('button'); b.textContent = s.short; b.onclick = () => goto(i); rail.append(b); });
  const M = (cls, text, st, at, go, show) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.onclick = go; b.style.visibility = 'hidden'; $('#marks').append(b); marks.push({ b, st, at, go, show, cls }); };
  STATIONS.slice(1).forEach((s, i) => { if (s.id !== 'reef') M('place', s.short, null, () => [s.look[0], s.look[1] + 14, s.look[2]], () => goto(i + 1)); });
  NPCS.forEach(n => M('npc', n.name.length > 5 ? '阿樂' : n.name, n.st, n.pos, () => talk(n.id))); OBJECTS.forEach(o => M('obj', o.name, o.st, () => spots[o.spot], () => card(o.card)));
  M('obj', '哭泣湖', 'mudan', () => [355, 11, -204], () => card('wetland')); M('obj', '砂岩海岸', 'manzhou', () => [391, 5, 239], () => card('coast')); M('obj', '花瓶岩', 'liuqiu', () => spots.vase, () => dlg(`<h2 id="d-name">花瓶岩</h2><p class="say">花瓶岩是地殼抬升後的珊瑚礁岩塊。底部受到海水長期溶蝕，因此上寬下窄。請勿攀爬，也不要在礁石上刻字；在這片海域遇到海龜時，記得保持 5 公尺以上。</p>`));
  turtles.slice(0, 2).forEach((t, i) => M('obj', '綠蠵龜', 'reef', () => { const p = t.g.position; return [p.x, p.y + 1.6, p.z]; }, () => { P.unlock('turtle'); P.show('tide'); goTurtle(); })); trash.forEach((t, i) => M('trash', '撿', 'checheng', () => { const p = t.g.position; return [p.x, p.y + 1, p.z]; }, () => pick(i), () => S.clean && !t.done));
  const bus = vehicles.find(v => v.id === 'lqbus'), pb = vehicles.find(v => v.id === 'bus'); for (const [v, s] of [[pb, 'checheng'], [bus, 'liuqiu']]) M('obj', '電動接駁車', s, () => { const p = v.obj.position; return [p.x, p.y + 4.4, p.z]; }, () => dlg(`<h2 id="d-name">電動接駁公車</h2><p class="say">公車每延人公里約排放 0.040 公斤 CO₂e，約是自用小客車的三分之一。坐滿的電動公車還能減少停車需求與噪音。出發前，請查詢最新班次。</p>`));
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { if (S.playing) pause(); P.show(b.dataset.open); }); P.init({ toast, card, quest, goTurtle, voiceBox, resetLitter, layout: resize, syncAudio }); if (P.state.quests.includes('clean')) trash.forEach(t => { t.done = true; t.g.visible = false; t.g.position.y += 3; });
  $('#snd').onclick = async () => { if (!await A.toggle(!A.audio.on) && !window.Tone) toast('音效元件未載入'); syncAudio(); if (P.isOpen()) P.render(); }; $('#m-tour').onclick = () => { if (S.mode !== 'tour') play(); }; $('#m-free').onclick = () => setMode('free'); $('#pp').onclick = () => { if (S.playing) pause(); else play(); };
  const jump = d => goto((S.st + d + STATIONS.length) % STATIONS.length); $('#prev').onclick = () => jump(-1); $('#next').onclick = () => jump(1); $('#home').onclick = () => { if (S.mode === 'tour') setMode('free'); goto(0); }; $('#help').onclick = help; $('#glide').oninput = e => glide(e.target.value / 1000); let sT; $('#sun').oninput = e => { const h = +e.target.value; $('#sun-o').textContent = `${h | 0}:${String((h % 1) * 60 | 0).padStart(2, '0')}`; clearTimeout(sT); sT = setTimeout(() => setSun(h), 30); };
  const start = async t => { document.body.classList.remove('intro'); $('#intro').inert = true; try { await A.toggle(true); } catch { } syncAudio(); if (t) play({ i: 0, s: 0, l: 0 }); else { setMode('free'); goto(0); } }; $('#go-tour').onclick = () => start(true); $('#go-free').onclick = () => start(false); mark(0, true);
  $('#dlg').addEventListener('close', () => { if (activeN) { activeN.active = false; activeN = null; } if (!S.playing) V.stop(); }); $('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) $('#dlg').close(); });
  const c = $('#scene'); let dn = null; c.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; if (S.mode === 'tour' && S.playing) return; if (S.mode === 'free') { gt = null; if (S.flying || tw?.isActive()) { tw.kill(); S.flying = false; ctl.enabled = true; } } });
  c.addEventListener('pointermove', e => { if (dn && S.mode === 'tour' && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 14) { tw?.kill(); setMode('free'); toast('已切換為自由探索，按「播放導覽」可繼續'); } if (!dn && !coarse) c.classList.toggle('hit', !!hit(e)); }); addEventListener('pointerup', e => { if (dn && e.target === c && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) < 6) hit(e)?.go(); dn = null; }); c.addEventListener('wheel', () => { if (S.mode === 'free') { gt = null; if (tw?.isActive()) { tw.kill(); S.flying = false; ctl.enabled = true; } } }, { passive: true });
  addEventListener('keydown', e => { if (e.key === 'Escape' && P.isOpen() && !$('#dlg').open) P.hide(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && S.playing) pause(); });
}
function syncAudio() { $('#snd').setAttribute('aria-pressed', A.audio.on); }
const ray = new THREE.Ray(), rc = new THREE.Raycaster(), sph = new THREE.Sphere(); function hit(e) { rc.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); let b = null, bd = 130; for (const m of marks) { if (m.cls === 'place' || (m.show && !m.show())) continue; const p = m.at(); sph.center.set(p[0], p[1] - (m.cls === 'npc' ? 1.6 : 1), p[2]); sph.radius = m.cls === 'npc' ? 1.5 : 1.3; if (rc.ray.intersectsSphere(sph)) { const d = sph.center.distanceTo(cam.position); if (d < bd) { bd = d; b = m; } } } return b; }

const pv = new THREE.Vector3(); let used = [];
function layoutMarks() {
  used = []; const w = innerWidth, h = innerHeight, tour = S.mode === 'tour', lim = w < 821 ? 70 : 105, far = cam.position.distanceTo(ctl.target) > 170, L = []; for (const m of marks) { let vis = !document.body.classList.contains('intro') && (!m.show || m.show()), p, d = 0; if (vis) { p = m.at(); d = Math.hypot(cam.position.x - p[0], cam.position.y - p[1], cam.position.z - p[2]); vis = m.cls === 'place' ? d > 190 && far : d < lim && d > 3; if (vis) { pv.set(...p).project(cam); vis = pv.z < 1 && Math.abs(pv.x) < .97 && pv.y < .86 && pv.y > -.72; } } if (vis) L.push({ m, d, x: (pv.x * .5 + .5) * w, y: (.5 - pv.y * .5) * h }); else if (m.v) { m.v = false; m.b.style.visibility = 'hidden'; } }
  const pr = { trash: 0, npc: 1, place: 1, obj: 2 }; L.sort((a, b) => pr[a.m.cls] - pr[b.m.cls] || a.d - b.d); for (const { m, x, y } of L) { m.w ||= m.b.offsetWidth; const r = [x - m.w / 2 - 4, y - 46, x + m.w / 2 + 4, y - 6]; const ok = !used.some(u => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]); if (ok) { used.push(r); m.b.style.transform = `translate(${(x - m.w / 2).toFixed(1)}px,${(y - 44).toFixed(1)}px)`; } if (m.v !== ok) { m.v = ok; m.b.style.visibility = ok ? 'visible' : 'hidden'; } }
}
const clock = new THREE.Clock(); let slow = 0, fc = 0;
function frame() {
  const raw = clock.getDelta(), dt = Math.min(.05, raw), t = (W.U.uTime.value += dt); fc++; const wd = W.U.uWind.value; for (const f of ticks) f(dt, t, wd);
  if (drift && S.playing && !S.flying) { const a = dt * .018, o = cam.position.clone().sub(ctl.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a); cam.position.copy(ctl.target).add(o); cam.lookAt(ctl.target); } else if (document.body.classList.contains('intro') && !calm) { const o = cam.position.clone().sub(ctl.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * .015); cam.position.copy(ctl.target).add(o); cam.lookAt(ctl.target); }
  if (S.mode === 'free' && !S.flying) { ctl.target.x = Math.min(480, Math.max(-430, ctl.target.x)); ctl.target.z = Math.min(500, Math.max(-380, ctl.target.z)); ctl.update(dt); if (fc % 20 === 0) { const n = near(); if (cam.position.distanceTo(ctl.target) < 200 && n) mark(n); } }
  const gy = ground(cam.position.x, cam.position.z) + 1.6; if (cam.position.y < gy) cam.position.y = gy;
  const D = cam.position.distanceTo(ctl.target), ex = Math.min(260, Math.max(34, D * .9)); sun.target.position.copy(ctl.target); sun.position.copy(ctl.target).addScaledVector(W.U.uSun.value, 420); const sc = sun.shadow.camera; if (Math.abs(sc.right - ex) > 1) { sc.left = sc.bottom = -ex; sc.right = sc.top = ex; sc.near = 50; sc.far = 900; sc.updateProjectionMatrix(); }
  ocean.position.set(ctl.target.x, 0, ctl.target.z); actors.wind(dt, wd, ctl.target, D); A.wind(wd, t); if (fc % 6 === 1) { W.terrainLOD(land, cam); cull(cullL, cam); } if (fc % (D > 200 ? 8 : 2) === 1) R.shadowMap.needsUpdate = true; R.render(scene, cam); if (!P.isOpen() || innerWidth > 820) layoutMarks(); P.drawGauge(t);
  if (raw > .034 && raw < .3) slow++; else slow = Math.max(0, slow - 1); if (slow > 70 && ratio > .8) { ratio = Math.max(.8, ratio - .3); slow = 0; if (ratio <= 1) { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } resize(); }
}
window.__fly = { S, get cam() { return cam; }, get ctl() { return ctl; }, flyTo, goto, frame: () => frame(), P, get R() { return R; }, live, eco, setSun, scene: () => scene };
boot().catch(e => { console.error(e); $('#ltext').textContent = '載入失敗，請重新整理。若直接開啟檔案，請改用網址或本機伺服器瀏覽。'; });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));

// Tone.js 環境音：全部即時合成，不需音檔，離線可用
const T = () => window.Tone;
export const CHANNELS = [['wind', '落山風'], ['sea', '海浪'], ['life', '蟲鳥'], ['music', '月琴風配樂']];
export const PRESETS = {
  wind: { n: '海口強風', v: { wind: .85, sea: .4, life: .05, music: .3 }, sea: [420, .11] }, forest: { n: '牡丹山林', v: { wind: .25, sea: 0, life: .8, music: .3 }, sea: [300, .08] },
  pacific: { n: '太平洋岩岸', v: { wind: .5, sea: .95, life: .1, music: .2 }, sea: [900, .15] }, town: { n: '恆春古城', v: { wind: .4, sea: .05, life: .3, music: .65 }, sea: [300, .08] },
  reef: { n: '小琉球珊瑚海', v: { wind: .15, sea: .6, life: .15, music: .4 }, sea: [620, .07] },
};
const A = { on: false, master: .7, duck: 1, lv: { ...PRESETS.wind.v } }; export const audio = A;
let N = null;
function build() {
  const t = T(), out = new t.Gain(.7).connect(new t.Limiter(-3).toDestination()), ch = {}; for (const [k] of CHANNELS) ch[k] = new t.Gain(0).connect(out);
  const wn = new t.Noise('pink'), wf = new t.Filter(420, 'bandpass'), wf2 = new t.Filter(900, 'bandpass'), wg = new t.Gain(.5), wg2 = new t.Gain(.1); wf.Q.value = 1.1; wf2.Q.value = 7; wn.connect(wf); wn.connect(wf2); wf.connect(wg); wf2.connect(wg2); wg.connect(ch.wind); wg2.connect(ch.wind); wn.start();
  const sn = new t.Noise('brown'), sf = new t.Filter(500, 'lowpass'), sg = new t.Gain(.5), sl = new t.LFO(.1, .18, 1).start(); sl.connect(sg.gain); sn.chain(sf, sg, ch.sea); sn.start(); const hs = new t.Noise('white'), hf = new t.Filter(2600, 'highpass'), hg = new t.Gain(0), hl = new t.LFO(.1, 0, .05).start(); hl.phase = 60; hl.connect(hg.gain); hs.chain(hf, hg, ch.sea); hs.start();
  const bird = new t.FMSynth({ harmonicity: 1.4, modulationIndex: 3, envelope: { attack: .01, decay: .09, sustain: .05, release: .08 }, volume: -17 }).connect(ch.life), bug = new t.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: .005, decay: .03, sustain: 0, release: .02 }, volume: -27 }).connect(ch.life);
  const rev = new t.Freeverb({ roomSize: .72, dampening: 2600, wet: .28 }).connect(ch.music), pl = new t.PluckSynth({ attackNoise: .7, dampening: 2600, resonance: .93, volume: -5 }).connect(rev), pad = new t.PolySynth(t.Synth, { oscillator: { type: 'sine' }, envelope: { attack: 2.5, decay: 1, sustain: .5, release: 4 }, volume: -25 }).connect(rev);
  const sc = ['A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5']; let p = 3, bar = 0;
  const tm = [setInterval(() => { if (!A.on) return; if (A.lv.life > .02 && Math.random() < .32) { let n = t.now() + .02; const f = 1900 + Math.random() * 1700, c = 2 + (Math.random() * 4 | 0); for (let i = 0; i < c; i++) { bird.triggerAttackRelease(f * (1 + (i % 2 ? .13 : 0)), .06, n); n += .12 + Math.random() * .04; } } }, 1300),
    setInterval(() => { if (!A.on || A.lv.life < .02 || Math.random() < .35) return; let n = t.now() + .02; for (let i = 0; i < 5; i++) bug.triggerAttackRelease(4300, .02, n + i * .055); }, 620),
    setInterval(() => { if (!A.on || A.lv.music < .02) return; bar = (bar + 1) % 16; if (bar === 1) pad.triggerAttackRelease(['A2', 'E3', 'C4'], 5); if (bar === 9) pad.triggerAttackRelease(['G2', 'D3', 'A3'], 5); if (Math.random() < (bar % 2 ? .75 : .38)) { p = Math.max(0, Math.min(sc.length - 1, p + (Math.random() * 5 | 0) - 2)); pl.triggerAttack(sc[p], t.now() + .02); } }, 480)];
  N = { out, ch, wf, wf2, wg, wg2, sf, sl, hl, tm };
}
export function apply() { if (!N) return; N.out.gain.rampTo(A.on ? A.master * A.duck : 0, .5); for (const [k] of CHANNELS) N.ch[k].gain.rampTo(A.lv[k] * (k === 'wind' ? 1.5 : 1), .9); }
export async function toggle(on) { if (on && !T()) return false; if (on) { await T().start(); if (!N) build(); } A.on = on; apply(); return on; }
export function preset(k) { const p = PRESETS[k]; if (!p) return; A.cur = k; A.lv = { ...p.v }; if (N) { N.sf.frequency.rampTo(p.sea[0], 2); N.sl.frequency.rampTo(p.sea[1], 2); N.hl.frequency.rampTo(p.sea[1], 2); } apply(); }
export function duck(d) { A.duck = d ? .38 : 1; if (N) N.out.gain.rampTo(A.on ? A.master * A.duck : 0, .6); }
let gust = 0; export function wind(w, t) { if (!N || !A.on || t - gust < .25) return; gust = t; const g = w * (.7 + .3 * Math.sin(t * .7) * Math.sin(t * .23 + 1)); N.wf.frequency.rampTo(220 + g * 620, .5); N.wf2.frequency.rampTo(500 + g * 1050, .7); N.wg.gain.rampTo(.12 + g * .6, .5); N.wg2.gain.rampTo(g * g * .22, .6); }
export function chime(ok = true) { if (!N || !A.on) return; const t = T(); const s = new t.PolySynth(t.Synth, { oscillator: { type: 'sine' }, envelope: { attack: .005, decay: .3, sustain: 0, release: .4 }, volume: -14 }).connect(N.out), n = t.now(); (ok ? ['A4', 'D5', 'A5'] : ['E4', 'C4']).forEach((x, i) => s.triggerAttackRelease(x, .2, n + i * .11)); setTimeout(() => s.dispose(), 2500); }

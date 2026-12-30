// 台灣華語語音導覽：逐句朗讀並同步字幕；沒有語音時改為計時字幕
const S = window.speechSynthesis; let list = [], timer = 0, tok = 0;
export const voice = { rate: 1, uri: localStorage.getItem('fly.voice') || '', enabled: true };
const isTW = v => /zh[-_]?(Hant[-_])?TW/i.test(v.lang) || /cmn[-_]Hant[-_]TW/i.test(v.lang);
const RANK = [/HsiaoChen.*(Natural|Online)/i, /HsiaoYu.*(Natural|Online)/i, /(Natural|Online)/i, /Google.*(臺|台)/, /Mei-?Jia|美佳/i, /Hanhan|Yating|Zhiwei/i];
function refresh() { list = (S?.getVoices() || []).filter(isTW).sort((a, b) => { const r = v => { const i = RANK.findIndex(x => x.test(v.name)); return i < 0 ? 99 : i; }; return r(a) - r(b); }); voice.onchange?.(); }
if (S) { refresh(); S.addEventListener?.('voiceschanged', refresh); setTimeout(refresh, 800); }
export const voices = () => list; export const current = () => list.find(v => v.voiceURI === voice.uri) || list[0] || null;
export function setVoice(u) { voice.uri = u; localStorage.setItem('fly.voice', u); }
let settle = null;
export function stop() { tok++; clearTimeout(timer); S?.cancel(); settle?.(); settle = null; }
export function say(text) { // 回傳 Promise<boolean>：true 表示正常講完
  stop(); const my = tok, est = text.length * 235 / voice.rate + 900; return new Promise(res => {
    let done = false; const end = () => { if (done) return; done = true; clearTimeout(timer); res(my === tok); }; settle = end; const v = current(); if (!S || !voice.enabled || !v) { timer = setTimeout(end, est); return; }
    const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.voice = v; u.rate = voice.rate; const t0 = performance.now(), late = () => { if (my !== tok) return end(); const used = performance.now() - t0; if (used > est * .35) return end(); clearTimeout(timer); timer = setTimeout(end, est - used); }; // 語音異常提早結束時，字幕仍保留閱讀時間
    u.onend = late; u.onerror = late; voice._u = u; setTimeout(() => { if (my === tok) S.speak(u); else end(); }, 60); timer = setTimeout(end, est * 2.2 + 4000);
  });
}

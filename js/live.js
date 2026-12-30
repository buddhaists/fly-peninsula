// 即時資料：Open-Meteo 風速與海面高度；失敗時使用上次快取或情境模擬
import { U } from './world.js';
const d0 = new Date(), hr = d0.getHours() + d0.getMinutes() / 60;
export const live = { ws: 11, dir: 45, gust: 16, src: 'sim', time: '', manual: false, tide: [], tideSrc: 'sim', sst: null, wave: null, hour: hr, tideManual: false, hist: [], real: null };
const simTide = () => Array.from({ length: 25 }, (_, h) => .33 * Math.cos((h - 1.5) / 12.42 * 2 * Math.PI) + .2 * Math.cos((h - 4) / 24 * 2 * Math.PI));
live.tide = simTide();
export function tideAt(h) { const i = Math.min(23.999, Math.max(0, h)), a = i | 0; return live.tide[a] + ((live.tide[a + 1] ?? live.tide[a]) - live.tide[a]) * (i - a); }
export function applyWind() { U.uWind.value = Math.min(1.35, live.ws / 13); const r = live.dir * Math.PI / 180; U.uWindDir.value.set(-Math.sin(r), Math.cos(r)); }
export function applyTide() { const lo = Math.min(...live.tide), hi = Math.max(...live.tide), m = (lo + hi) / 2, s = Math.max(.15, (hi - lo) / 2); U.uTide.value = (tideAt(live.hour) - m) / s * .36; }
export const beaufort = v => { const t = [.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7]; let i = t.findIndex(x => v < x); return i < 0 ? 12 : i; };
export const BF = ['無風', '軟風', '輕風', '微風', '和風', '清風', '強風', '疾風', '大風', '烈風', '狂風', '暴風', '颶風'];
export const compass = d => ['北', '北北東', '東北', '東北東', '東', '東南東', '東南', '南南東', '南', '南南西', '西南', '西南西', '西', '西北西', '西北', '北北西'][Math.round(d / 22.5) % 16];
const get = async (k, u) => { try { const c = new AbortController(), t = setTimeout(() => c.abort(), 7000), r = await fetch(u, { signal: c.signal }); clearTimeout(t); if (!r.ok) throw 0; const j = await r.json(); try { localStorage.setItem('fly.' + k, JSON.stringify({ at: Date.now(), j })); } catch { } return [j, 'live']; } catch { try { const c = JSON.parse(localStorage.getItem('fly.' + k)); if (c && Date.now() - c.at < 6 * 36e5) return [c.j, 'cache']; } catch { } return [null, 'sim']; } };
export function useReal() { live.manual = false; if (live.real) Object.assign(live, live.real); else Object.assign(live, { ws: 11, dir: 45, gust: 16, src: 'sim' }); applyWind(); }
export async function refresh() {
  const [[w, ws], [m, ms]] = await Promise.all([get('wind', 'https://api.open-meteo.com/v1/forecast?latitude=22.09&longitude=120.71&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,temperature_2m&wind_speed_unit=ms&timezone=Asia%2FTaipei'), get('sea', 'https://marine-api.open-meteo.com/v1/marine?latitude=22.34&longitude=120.36&hourly=sea_level_height_msl,sea_surface_temperature,wave_height&forecast_days=1&timezone=Asia%2FTaipei')]);
  const c = w?.current; if (c && Number.isFinite(c.wind_speed_10m)) { live.real = { ws: c.wind_speed_10m, dir: c.wind_direction_10m, gust: c.wind_gusts_10m, src: ws, time: c.time.slice(11) }; if (!live.manual) useReal(); }
  const h = m?.hourly; if (h?.sea_level_height_msl?.length >= 24 && h.sea_level_height_msl.every(Number.isFinite)) { live.tide = h.sea_level_height_msl.slice(0, 24); live.tide.push(live.tide[23]); live.tideSrc = ms; const i = Math.min(23, Math.floor(hr)); live.sst = h.sea_surface_temperature?.[i]; live.wave = h.wave_height?.[i]; } applyTide();
}

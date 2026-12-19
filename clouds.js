// SOLAR PANEL · CLOUD COVER, NEXT 4 DAYS (Dec 9, 2026).
//
// William: in the DC-DC bar's right corner, the next 4 days' cloud cover, plain text for now. Today
// isn't needed ("you can just look out your window"). Over 50% is what matters, so those days stand
// out (brighter and bold, not just a different color).
//
// From the National Weather Service (api.weather.gov): free, no key. The only part of Solar Hub that
// needs internet: it fetches every 3 hours, keeps the last forecast, and shows its age when offline.
// Daylight cloud cover = the average from 8 AM to 4 PM local, from NWS's hourly sky-cover grid.
(() => {
  const here = () => (window.Place ? window.Place.get() : { lat: 40.85, lon: -77.69 });   // place.js
  const KEY = 'solarhub_clouds', EVERY = 3 * 3600000, DAYS = 4, FROM = 8, TO = 16;
  const floor = document.querySelector('.strips.floor');
  if (!floor || document.getElementById('clouds')) return;
  const host = document.createElement('div');
  host.id = 'clouds'; host.className = 'clouds'; host.setAttribute('aria-label', 'Cloud cover, next 4 days');
  floor.appendChild(host);
  // 16:01, William: a tap on the forecast opens the full Weather Service forecast for the same place
  host.setAttribute('role', 'link'); host.tabIndex = 0;
  // 16:56: …and it opens Solar Hub's own full forecast page (wxpage.js, from Outside In), not a website
  const openFull = () => { if (window.WxPage) return window.WxPage.show(true); const p = here(); window.open(`https://forecast.weather.gov/MapClick.php?lat=${p.lat}&lon=${p.lon}`, '_blank', 'noopener'); };
  host.addEventListener('click', openFull);
  host.addEventListener('keydown', (e) => { if (e.key === 'Enter') openFull(); });

  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };

  // "2026-12-10T12:00:00+00:00/PT3H" -> [start ms, end ms]
  function span(validTime) {
    const [t, d] = validTime.split('/');
    const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(d || 'PT1H') || [];
    const ms = ((+m[1] || 0) * 24 + (+m[2] || 0)) * 3600000 + (+m[3] || 0) * 60000;
    const a = Date.parse(t); return [a, a + (ms || 3600000)];
  }

  // Average sky cover over each day's daylight hours, weighted by how much of each value's span overlaps.
  function daily(values, now = new Date()) {
    const out = [];
    for (let k = 1; k <= DAYS; k++) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
      const a = new Date(day.getFullYear(), day.getMonth(), day.getDate(), FROM).getTime();
      const b = new Date(day.getFullYear(), day.getMonth(), day.getDate(), TO).getTime();
      let sum = 0, w = 0;
      for (const v of values) {
        if (v.value === null || v.value === undefined) continue;
        const [s, e] = span(v.validTime), o = Math.min(e, b) - Math.max(s, a);
        if (o > 0) { sum += v.value * o; w += o; }
      }
      out.push({ day: day.toLocaleDateString([], { weekday: 'short' }).toUpperCase(), date: day.toDateString(), pct: w ? Math.round(sum / w) : null });
    }
    return out;
  }

  async function fetchForecast() {
    if (!navigator.onLine) return false;
    try {
      if (!saved.grid || !saved.fc) {   // older saves have no daily-forecast address yet
        const p = await (await fetch(`https://api.weather.gov/points/${here().lat},${here().lon}`, { headers: { Accept: 'application/geo+json' } })).json();
        saved.grid = p && p.properties && p.properties.forecastGridData;
        saved.fc = p && p.properties && p.properties.forecast;
        if (!saved.grid) return false;
      }
      // 15:17, William: "whatever NOAA says" for each day (Sunny, Mostly Cloudy…), with an icon over it.
      // The words come from the NWS's own daytime forecast; a miss here keeps the cloud numbers going.
      if (saved.fc) try {
        const f = await (await fetch(saved.fc, { headers: { Accept: 'application/geo+json' } })).json();
        const per = f && f.properties && f.properties.periods;
        if (per && per.length) saved.words = per.filter((x) => x.isDaytime).map((x) => ({ date: new Date(x.startTime).toDateString(), text: x.shortForecast }));
      } catch (e) {}
      const g = await (await fetch(saved.grid, { headers: { Accept: 'application/geo+json' } })).json();
      const values = g && g.properties && g.properties.skyCover && g.properties.skyCover.values;
      if (!values || !values.length) return false;
      // 21:28, William: under each day, just the gusts in mph (NWS gives them in km/h)
      const wg = g.properties.windGust;
      if (wg && wg.values) saved.gusts = { uom: wg.uom || '', values: wg.values };
      saved.values = values; saved.at = Date.now(); saved.place = here().name; save();
      return true;
    } catch (e) { saved.grid = null; return false; }   // the grid address can change; look it up again next time
  }

  // The day's strongest gust, midnight to midnight, in mph.
  function gustMph(date) {
    const gs = saved.gusts; if (!gs || !gs.values) return null;
    const d = new Date(date), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), b = a + 86400000;
    const k = /m_s/.test(gs.uom) ? 2.23694 : /mi_h|mph/.test(gs.uom) ? 1 : /kn/.test(gs.uom) ? 1.15078 : 0.621371;
    let top = null;
    for (const v of gs.values) { if (v.value == null) continue; const [s, e] = span(v.validTime); if (e > a && s < b) top = Math.max(top == null ? 0 : top, v.value); }
    return top == null ? null : Math.round(top * k);
  }
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // If the NWS words are missing, the NWS's own sky-cover terms by percent.
  const nwsWords = (p) => p === null ? '' : p <= 5 ? 'Sunny' : p <= 25 ? 'Mostly Sunny' : p <= 50 ? 'Partly Sunny' : p <= 87 ? 'Mostly Cloudy' : 'Cloudy';

  // Small icons in natural colors: gold sun, gray cloud, blue rain, white snow, yellow lightning.
  const SUN = '#ffc83d', CLOUD = '#c3ccd6', CLOUD_DARK = '#8f9aa6', RAIN = '#4da3ff', SNOW = '#f2f6fa';
  const MOON = '#e9e4c9';
  function icon(text, night) {
    const t = (text || '').toLowerCase();
    // nights (on the full forecast page): a crescent moon where the day would have the sun
    const moon = (x, y, r) => `<path fill="${MOON}" d="M${x + r * 0.35} ${y - r} a${r} ${r} 0 1 0 ${r * 0.65} ${r * 1.75} a${r * 0.8} ${r * 0.8} 0 1 1 ${-r * 0.65} ${-r * 1.75}z"/>`;
    const sun = (x, y, r) => night ? moon(x, y, r) : `<circle cx="${x}" cy="${y}" r="${r}" fill="${SUN}"/>` + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const c = Math.cos(a * Math.PI / 180), s2 = Math.sin(a * Math.PI / 180); return `<line x1="${x + c * (r + 2)}" y1="${y + s2 * (r + 2)}" x2="${x + c * (r + 4.5)}" y2="${y + s2 * (r + 4.5)}" stroke="${SUN}" stroke-width="1.8" stroke-linecap="round"/>`; }).join('');
    const cloud = (dx, dy, col) => `<path transform="translate(${dx} ${dy})" fill="${col}" d="M7 20h15a5 5 0 0 0 .6-9.96A7 7 0 0 0 9.3 9.2 5.5 5.5 0 0 0 7 20z"/>`;
    let g;
    if (/thunder|t-storm/.test(t)) g = cloud(1, 0, CLOUD_DARK) + `<path d="M15 19l-3 6h4l-2 5 6-8h-4l2-3z" fill="${SUN}"/>`;
    else if (/snow|flurr|sleet|ice/.test(t)) g = cloud(1, -2, CLOUD) + [9, 16, 23].map((x) => `<circle cx="${x}" cy="26" r="1.8" fill="${SNOW}"/>`).join('');
    else if (/rain|shower|drizzle/.test(t)) g = cloud(1, -2, CLOUD_DARK) + [10, 16, 22].map((x) => `<line x1="${x}" y1="22" x2="${x - 2}" y2="28" stroke="${RAIN}" stroke-width="2" stroke-linecap="round"/>`).join('');
    else if (/fog|haze|mist|smoke/.test(t)) g = [10, 15, 20, 25].map((y, i) => `<line x1="${5 + i % 2 * 3}" y1="${y}" x2="${27 - i % 2 * 3}" y2="${y}" stroke="${CLOUD}" stroke-width="2.2" stroke-linecap="round"/>`).join('');
    else if (/^(sunny|clear|mostly sunny|mostly clear)$/.test(t.trim())) g = /mostly/.test(t) ? sun(13, 12, 7) + cloud(4, 11, CLOUD) : sun(16, 16, 8);   // mostly: a small cloud low, the sun or moon still showing
    else if (/partly/.test(t)) g = sun(11, 11, 6) + cloud(4, 6, CLOUD);
    else if (/mostly cloudy/.test(t)) g = sun(10, 9, 5) + cloud(2, 4, CLOUD);
    else g = cloud(1, 2, CLOUD);
    return `<svg class="cl-ico" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">${g}</svg>`;
  }

  function render() {
    if (!saved.values) { host.innerHTML = '<span class="cl-lbl">CLOUDS</span><span class="cl-none">waiting for internet</span>'; return; }
    const days = daily(saved.values);
    const age = Date.now() - saved.at;
    const asOf = age > EVERY * 1.5 ? `<span class="cl-age">as of ${new Date(saved.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>` : '';
    const words = saved.words || [];
    host.innerHTML = '<span class="cl-lbl">CLOUDS</span>' + days.map((d) => {
      const w = (words.find((x) => x.date === d.date) || {}).text || nwsWords(d.pct), gu = gustMph(d.date);
      return `<span class="cl-day${d.pct !== null && d.pct > 50 ? ' cl-high' : ''}" title="${esc(w)}">${icon(w)}<i>${d.day}</i><small>CLOUD COVER</small><b>${d.pct === null ? '--' : d.pct + '%'}</b><em>${gu == null ? 'Gusts --' : `Gusts ${gu} mph`}</em></span>`;
    }).join('') + asOf;
    requestAnimationFrame(fit);
    host.title = `Daytime cloud cover (8 AM to 4 PM) for ${here().name}, National Weather Service. Updated ${new Date(saved.at).toLocaleString()}.`;
  }

  // 16:51, William: "you got a lot of room at the top, make the numbers bigger … right below the top of
  // the gray part." So the forecast is scaled (--k) to the room it actually has: up to just under the
  // floor's top line, but never up into the DC-DC readings beside it.
  function fit() {
    if (floor.classList.contains('mag-on')) return;   // Dec 19: the magnifying glass is held on the floor; keep the size it had
    if (!document.body.classList.contains('radar') || getComputedStyle(host).position !== 'absolute') { host.style.removeProperty('--k'); return; }
    const fl = floor.getBoundingClientRect();
    const room = () => {
      const hl = host.getBoundingClientRect().left;
      let top = fl.top + 10;   // just under the floor's top line
      floor.querySelectorAll('#orion > *').forEach((el) => { const rg = document.createRange(); rg.selectNodeContents(el); const r = rg.getBoundingClientRect(); if (r.width && r.right > hl - 6) top = Math.max(top, r.bottom + 6); });   // the text itself, not its full-width box
      return fl.bottom - 8 - top;
    };
    host.classList.remove('cl-compact');
    let k = 1.2;   // Dec 12, William: capped lower so the forecast stays compact on the shorter floor
    for (let n = 0; n < 24; n++) {
      host.style.setProperty('--k', k.toFixed(2));
      host.classList.toggle('cl-one', k < 0.95);
      if (host.scrollHeight <= room() || k <= 0.8) break;
      k -= 0.05;
    }
    // still too tall at 0.8: the short-window layout, icon beside the day, everything kept
    if (host.scrollHeight > room()) { host.style.setProperty('--k', '1'); host.classList.add('cl-one', 'cl-compact'); }
    gustFit();
  }
  // 01:09, William: "Gusts 21 mph" ran into the next day on his screen (his font runs wider than ours).
  // Each gust line shrinks just enough to fit its own column, one line, never cut.
  function gustFit() {
    host.querySelectorAll('.cl-day em').forEach((em) => {
      em.style.fontSize = '';
      let f = parseFloat(getComputedStyle(em).fontSize);
      for (let n = 0; n < 20 && em.scrollWidth > em.clientWidth + 0.5 && f > 7; n++) { f -= 0.5; em.style.fontSize = f + 'px'; }
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(fit));
  new MutationObserver(() => requestAnimationFrame(fit)).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  async function tick() {
    const wordsDue = !saved.words && !(Date.now() - (saved.wordsTry || 0) < 30 * 60000);
    // 21:31: a forecast saved before gusts were added refetches right away (its own once-per-30-min guard)
    const gustsDue = !saved.gusts && !(Date.now() - (saved.gustTry || 0) < 30 * 60000);
    if (gustsDue) saved.gustTry = Date.now();
    if (!saved.at || Date.now() - saved.at >= EVERY || wordsDue || gustsDue) { saved.wordsTry = Date.now(); await fetchForecast(); }
    render();
  }
  // a new place: forget the old forecast and fetch the new one now
  if (window.Place) window.Place.on(() => { saved = {}; save(); render(); tick(); });
  // a forecast saved before the place was known belongs to Centre Hall; start over if the place differs
  if (saved.at && saved.place && window.Place && saved.place !== window.Place.get().name) saved = {};
  render();
  tick();
  setInterval(tick, 10 * 60000);                 // checks every 10 minutes whether a 3-hour refresh is due
  window.addEventListener('online', tick);
  window.Clouds = { daily, span, icon, nwsWords };
})();

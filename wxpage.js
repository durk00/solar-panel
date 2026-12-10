// SOLAR PANEL · THE FULL FORECAST PAGE (Dec 9, 2026).
// William: tapping the 4-day forecast on the floor should open a full weather page like Outside In's
// (Rising Code), in the same colors, instead of the Weather Service's website with all its extra words.
// So this is Outside In's forecast page (forecastpage.js, V198, William's own), brought over with three
// changes: the place comes from Solar Hub's place.js (INFO → CHANGE), the sky pictures are Solar Hub's
// own small icons (clouds.js) instead of Outside In's winter scene, and ← Back returns to the dashboard.
// Everything else is as it was there: NOAA's day and night forecasts, the numbers worked out from NOAA's
// hour-by-hour grid, UV from Open-Meteo. Needs internet; says so plainly when it can't get it.
(() => {
  const HOME = { lat: 40.85, lon: -77.69 };   // Centre Hall, until INFO → CHANGE says otherwise
  const GUSTY = 25;   // the gust line on William's solar alert; gusts at or over it are marked
  const css = `
  #forecast { position: fixed; inset: 0; z-index: 7; display: none; background: #05080c; color: #e8eef4; overflow-y: auto;
    font: 500 16px/1.45 ui-monospace, Menlo, monospace; letter-spacing: 0.03em;
    padding: calc(28px + env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px)) 48px max(20px, env(safe-area-inset-left, 0px)); }
  #forecast.show { display: block; }
  #forecast .wrap { max-width: 1100px; margin: 0 auto; }
  #forecast .back { margin-bottom: 14px; padding: 10px 16px; border-radius: 10px; border: 2px solid #ffb84a; background: #1e2a37; color: #ffb84a; font: 700 15px ui-monospace, monospace; cursor: pointer; }
  #forecast h1 { color: #ffb84a; font-size: 22px; font-weight: 800; letter-spacing: 0.08em; margin: 0 0 4px; }
  #forecast p.sub { color: #93a4b4; font-size: 13px; margin: 0 0 16px; }
  #forecast .day { margin-bottom: 14px; border-radius: 12px; background: #0d141c; border: 2px solid #1c2833; overflow: hidden; }
  #forecast .day h2 { margin: 0; padding: 10px 14px; font-size: 17px; letter-spacing: 0.08em; color: #ffb84a; border-bottom: 2px solid #1c2833; }
  #forecast .day h2 small { color: #93a4b4; font-size: 13px; font-weight: 600; margin-left: 8px; }
  #forecast .halves { display: grid; grid-template-columns: 1fr 1fr; }
  #forecast .half { padding: 12px 14px; min-width: 0; }
  #forecast .half + .half { border-left: 2px solid #1c2833; }
  #forecast .half.only { grid-column: 1 / -1; }
  /* Dec 9, 17:05, William: the dashboard's own colors: the page is the dark of the gauge area, and each
     day card is the gray of the floor, with the same thin lines. */
  #forecast { background: #0f151c; }
  #forecast .day { background: #151c25; border-color: #26303b; }
  #forecast .day h2, #forecast .half + .half { border-color: #26303b; }
  @media (max-width: 640px) { #forecast .half + .half { border-top-color: #26303b; } }
  #forecast .back-bottom { margin: 18px 0 0; }   /* Dec 9, 17:26: a second Back at the bottom, so there's no scrolling back up */
  #forecast .ic { float: right; width: 60px; height: 60px; margin: 2px 0 0 10px; }
  #forecast .ic svg { width: 60px; height: 60px; display: block; }
  #forecast .note a { color: #e8eef4; }
  #forecast .when { color: #93a4b4; font-size: 12px; font-weight: 800; letter-spacing: 0.12em; }
  #forecast .temp { font-size: 30px; font-weight: 800; color: #ffffff; line-height: 1.15; }
  #forecast .temp span { font-size: 14px; color: #93a4b4; font-weight: 700; margin-left: 6px; }
  #forecast .feels { color: #cfe0ee; font-size: 14px; margin-bottom: 6px; }
  #forecast .words { color: #dfe8f1; font-size: 14px; margin: 6px 0 10px; }
  #forecast dl { display: grid; grid-template-columns: auto 1fr; gap: 3px 14px; margin: 0; font-size: 14px; }
  #forecast dt { color: #93a4b4; }
  #forecast dd { margin: 0; color: #ffffff; font-weight: 700; }
  #forecast .tag { position: static; display: inline-block; vertical-align: 1px; margin-left: 8px; padding: 0 6px; border: 2px solid #f0a030; border-radius: 6px; color: #f0a030; font-size: 11px; font-weight: 800; letter-spacing: 0.1em; }   /* Dec 10: the page's general .tag style floated it to the bottom corner; it belongs beside the gust number */
  #forecast .note { color: #93a4b4; font-size: 12px; line-height: 1.6; margin-top: 18px; }
  #forecast .msg { color: #cfe0ee; padding: 20px 0; }
  @media (max-width: 640px) { #forecast .halves { grid-template-columns: 1fr; } #forecast .half + .half { border-left: 0; border-top: 2px solid #1c2833; } }`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  const el = document.createElement('div'); el.id = 'forecast'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="wrap"><button type="button" class="back" aria-label="Back to Solar Hub">← Back</button><h1>FORECAST</h1>
    <p class="sub" id="fc-sub"></p><div id="fc-days"><div class="msg">Getting the forecast…</div></div>
    <p class="note">From NOAA, the National Weather Service: the words are NOAA's own forecast for each day and night; the numbers are worked out from its hour-by-hour forecast over that day or night. Feels like is for the warmest hour of the day and the coldest of the night, shown when wind or humidity makes it 3° or more different. Wind and gusts are the strongest expected, gusts with about when. A number NOAA didn't give is left off. UV is each day's highest, from Open-Meteo's free forecast. <a href="#" class="nws">The Weather Service's own page</a> has the rest.</p><button type="button" class="back back-bottom" aria-label="Back to Solar Hub">← Back</button></div>`;
  document.body.appendChild(el);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---- NOAA's grid: each series is a list of { validTime: "start/PTnH", value } with a unit ----
  const hoursOf = (iso) => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?/.exec(iso || ''); return m ? (+(m[1] || 0)) * 24 + (+(m[2] || 0)) || 1 : 1; };
  function spans(s) {
    const u = String((s && s.uom) || '');
    const conv = /degC/.test(u) ? (v) => v * 9 / 5 + 32 : /km_h/.test(u) ? (v) => v / 1.609344 : /m_s/.test(u) ? (v) => v * 2.236936 : /mm/.test(u) ? (v) => v / 25.4 : (v) => v;
    return ((s && s.values) || []).filter((v) => v.value !== null && v.value !== undefined).map((v) => {
      const [st, d] = v.validTime.split('/'); const a = Date.parse(st);
      return { a, b: a + hoursOf(d) * 3600e3, v: conv(v.value) };
    });
  }
  const at = (sp, t) => { const x = sp.find((s) => t >= s.a && t < s.b); return x ? x.v : null; };
  // Hour by hour across [a, b): the values that fall in it.
  function hourly(sp, a, b) { const out = []; for (let t = a; t < b; t += 3600e3) { const v = at(sp, t); if (v !== null) out.push({ t, v }); } return out; }
  // An amount (rain, snow) added up over [a, b), each block counted for the part that falls inside.
  function total(sp, a, b) {
    let sum = 0, any = false;
    for (const s of sp) { const o = Math.min(b, s.b) - Math.max(a, s.a); if (o > 0) { sum += s.v * o / (s.b - s.a); any = true; } }
    return any ? sum : null;
  }
  const PTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const compass = (deg) => deg === null ? '' : PTS[Math.round(deg / 22.5) % 16];
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric' });

  /** One day or night's numbers, from the grid over its hours. Exposed for checking. */
  function halfOf(g, a, b, day) {
    const feels = hourly(spans(g.apparentTemperature), a, b);
    const wind = hourly(spans(g.windSpeed), a, b), gust = hourly(spans(g.windGust), a, b);
    const dir = spans(g.windDirection), pop = hourly(spans(g.probabilityOfPrecipitation), a, b);
    const thunder = hourly(spans(g.probabilityOfThunder), a, b), sky = hourly(spans(g.skyCover), a, b);
    const top = (xs) => xs.length ? xs.reduce((m, x) => (x.v > m.v ? x : m)) : null;
    const low = (xs) => xs.length ? xs.reduce((m, x) => (x.v < m.v ? x : m)) : null;
    const w = top(wind), gu = top(gust);
    // V195: feels like at the warmest hour of the day (coldest of the night), next to the air
    // temperature at that same hour. "This afternoon" starts late, after the morning's high: a
    // 32° feels-like under a 51° high read wrong when it was really 41° with an 18 mph wind then.
    const air = hourly(spans(g.temperature), a, b), hot = day ? top(air) : low(air);
    const fAt = hot ? at(spans(g.apparentTemperature), hot.t) : null;
    const rain = total(spans(g.quantitativePrecipitation), a, b), snow = total(spans(g.snowfallAmount), a, b);
    return {
      feels: fAt === null ? null : Math.round(fAt), feelsAir: hot ? Math.round(hot.v) : null,
      wind: w ? { mph: Math.round(w.v), from: compass(at(dir, w.t)) } : null,
      rainRaw: rain,
      gust: gu && gu.v > 0 ? { mph: Math.round(gu.v), t: gu.t } : null,
      pop: pop.length ? Math.round(top(pop).v) : null,
      thunder: thunder.length ? Math.round(top(thunder).v) : null,
      rain: rain === null ? null : Math.round(rain * 100) / 100,
      snow: snow === null ? null : Math.round(snow * 10) / 10,
      cloud: sky.length ? Math.round(sky.reduce((s, x) => s + x.v, 0) / sky.length) : null,
    };
  }

  // ---- UV for every day (V197) ----
  // William: "If OpenMeteo is going to give a UV index for all days, that would be better." EPA's
  // forecast covered only the day ahead; Open-Meteo (free, no key, already used for the Deep Sky
  // clouds outside the US) gives each day's highest UV for the whole week. Kept by date; a day
  // it doesn't answer for is left without a UV line.
  const uvWords = (n) => n >= 11 ? 'Extreme' : n >= 8 ? 'Very High' : n >= 6 ? 'High' : n >= 3 ? 'Moderate' : 'Low';
  async function uvFor(place) {
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&daily=uv_index_max&timezone=auto&forecast_days=8`);
      if (!r.ok) return null;
      const d = (await r.json()).daily || {}, out = {};
      (d.time || []).forEach((t, i) => {
        const v = d.uv_index_max && d.uv_index_max[i], m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t || '');
        if (m && typeof v === 'number') out[new Date(+m[1], +m[2] - 1, +m[3]).toDateString()] = Math.round(v);   // the local calendar day, not UTC midnight
      });
      return out;
    } catch (e) { return null; }   // not answering: UV is simply left off
  }

  let data = null, status = 'idle', loadedAt = 0, loadingFor = '';
  const where = () => { const p = window.Place ? Place.get() : { ...HOME, name: 'Centre Hall, PA' }; return { lat: p.lat, lon: p.lon, name: String(p.name).toUpperCase() }; };
  if (window.Place && Place.on) Place.on(() => { data = null; status = 'idle'; loadedAt = 0; if (el.classList.contains('show')) load(); });

  async function load() {
    const p = where(), key = `${p.lat},${p.lon}`;
    if (loadingFor === key) return;
    loadingFor = key; status = 'loading'; render();
    try {
      const pt = (await (await fetch(`https://api.weather.gov/points/${p.lat},${p.lon}`)).json()).properties;
      const [fc, grid, uv] = await Promise.all([
        fetch(pt.forecast).then((r) => r.json()), fetch(pt.forecastGridData).then((r) => r.json()), uvFor(p)]);
      if (loadingFor !== key) return;   // the place changed while this was out
      const g = grid.properties, periods = (fc.properties && fc.properties.periods) || [];
      const days = new Map();
      for (const per of periods) {
        const a = Date.parse(per.startTime), b = Date.parse(per.endTime), d = new Date(a);
        // A night belongs to the day it starts on (Tonight goes with today).
        const k = d.toDateString();
        if (!days.has(k)) days.set(k, { key: k, name: d.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase(), date: d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }), day: null, night: null });
        const half = { label: per.name, temp: per.temperature, words: per.detailedForecast || per.shortForecast || '', short: per.shortForecast || '', mid: a + (b - a) / 2, ...halfOf(g, a, b, !!per.isDaytime) };
        days.get(k)[per.isDaytime ? 'day' : 'night'] = half;
      }
      for (const d of days.values()) if (uv && d.day && uv[d.key] !== undefined) d.day.uv = uv[d.key];
      data = { place: p.name, updated: fc.properties.updateTime || fc.properties.generatedAt, days: [...days.values()] };
      status = 'ok'; loadedAt = Date.now();
    } catch (e) { if (loadingFor === key) status = 'offline'; }
    if (loadingFor === key) loadingFor = '';
    render();
  }

  // V195: only when wind or humidity moves it 3° or more; with the air temperature at that hour
  // when that isn't the high or low printed above it.
  function feelsLine(h) {
    if (h.feels === null || h.feelsAir === null || Math.abs(h.feels - h.feelsAir) < 3) return '';
    const when = Math.abs(h.feelsAir - h.temp) >= 3 ? ` (when it’s ${h.feelsAir}°)` : '';
    return `<div class="feels">Feels like ${h.feels}°${when}</div>`;
  }
  function halfHtml(h, isDay, only) {
    if (!h) return '';
    const rows = [];
    if (h.wind) rows.push(['Wind', h.wind.mph === 0 ? 'Calm' : `${h.wind.from} ${h.wind.mph} mph`]);
    if (h.gust) rows.push(['Gusts', `${h.gust.mph} mph, around ${clock(h.gust.t)}${h.gust.mph >= GUSTY ? '<span class="tag">GUSTY</span>' : ''}`]);
    if (h.pop !== null) rows.push(['Rain/snow chance', `${h.pop}%`]);
    if (h.thunder !== null) rows.push(['Thunder chance', `${h.thunder}%`]);
    // V195: under a hundredth of an inch, but not none, is "a trace", not "0.00 in" beside a 51% chance.
    if (h.rain !== null && (h.rainRaw > 0 || (h.snow ?? 0) === 0)) rows.push(['Precipitation', h.rain >= 0.01 ? `${h.rain.toFixed(2)} in` : h.rainRaw > 0 ? 'a trace' : '0.00 in']);
    if (h.snow !== null && h.snow > 0) rows.push(['Snow', `${h.snow.toFixed(1)} in`]);
    if (h.cloud !== null) rows.push(['Cloud cover', `${h.cloud}%`]);
    if (isDay && h.uv !== undefined) rows.push(['Max UV', `${h.uv} (${uvWords(h.uv)}) <span style="color:#93a4b4;font-weight:500">· Open-Meteo</span>`]);
    // V198: the sky in a picture, from NOAA's own short forecast for that day or night (the same
    // icons and rules as the box on Home: "Mostly Sunny" draws sun, only "Partly" adds a cloud, fog
    // draws fog). Nights show the moon as it will be that night.
    const pic = window.Clouds && Clouds.icon ? Clouds.icon(h.short, !isDay) : '';
    return `<div class="half${only ? ' only' : ''}"><span class="ic" role="img" aria-label="${esc(h.short)}">${pic}</span><div class="when">${esc(h.label.toUpperCase())}</div>
      <div class="temp">${esc(h.temp)}°<span>${isDay ? 'HIGH' : 'LOW'}</span></div>
      ${feelsLine(h)}
      <div class="words">${esc(h.words)}</div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>`;
  }

  function render() {
    const sub = el.querySelector('#fc-sub'), box = el.querySelector('#fc-days');
    const p = where();
    if (status !== 'ok' || !data) {
      sub.textContent = `NOAA · ${p.name}`;
      box.innerHTML = `<div class="msg">${status === 'offline' ? 'Couldn’t get the forecast. It needs the internet; it will try again when you come back to this page.' : 'Getting the forecast…'}</div>`;
      return;
    }
    const up = data.updated ? new Date(data.updated) : null;
    sub.textContent = `NOAA · ${data.place} · ${data.days.length} DAYS${up && !isNaN(up) ? ` · UPDATED ${up.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`;
    box.innerHTML = data.days.map((d) => {
      const both = d.day && d.night;
      return `<div class="day"><h2>${esc(d.name)}<small>${esc(d.date)}</small></h2><div class="halves">${halfHtml(d.day, true, !both)}${halfHtml(d.night, false, !both)}</div></div>`;
    }).join('');
  }

  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target.closest('.back')) page.show(false);
    if (e.target.closest('.nws')) { e.preventDefault(); const p = where(); window.open(`https://forecast.weather.gov/MapClick.php?lat=${p.lat}&lon=${p.lon}`, '_blank', 'noopener'); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && el.classList.contains('show')) page.show(false); });
  const page = window.WxPage = {
    halfOf,
    show(on) {
      el.classList.toggle('show', !!on); el.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) { render(); if (status !== 'loading' && (!data || Date.now() - loadedAt > 30 * 60e3)) load(); }   // fresh within half an hour
    },
  };
})();

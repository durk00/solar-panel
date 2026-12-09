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
  const LAT = 40.85, LON = -77.69;   // Centre Hall, PA (same spot as the sun arc)
  const KEY = 'solarhub_clouds', EVERY = 3 * 3600000, DAYS = 4, FROM = 8, TO = 16;
  const floor = document.querySelector('.strips.floor');
  if (!floor || document.getElementById('clouds')) return;
  const host = document.createElement('div');
  host.id = 'clouds'; host.className = 'clouds'; host.setAttribute('aria-label', 'Cloud cover, next 4 days');
  floor.appendChild(host);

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
      if (!saved.grid) {
        const p = await (await fetch(`https://api.weather.gov/points/${LAT},${LON}`, { headers: { Accept: 'application/geo+json' } })).json();
        saved.grid = p && p.properties && p.properties.forecastGridData;
        if (!saved.grid) return false;
      }
      const g = await (await fetch(saved.grid, { headers: { Accept: 'application/geo+json' } })).json();
      const values = g && g.properties && g.properties.skyCover && g.properties.skyCover.values;
      if (!values || !values.length) return false;
      saved.values = values; saved.at = Date.now(); save();
      return true;
    } catch (e) { saved.grid = null; return false; }   // the grid address can change; look it up again next time
  }

  function render() {
    if (!saved.values) { host.innerHTML = '<span class="cl-lbl">CLOUDS</span><span class="cl-none">waiting for internet</span>'; return; }
    const days = daily(saved.values);
    const age = Date.now() - saved.at;
    const asOf = age > EVERY * 1.5 ? `<span class="cl-age">as of ${new Date(saved.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>` : '';
    host.innerHTML = '<span class="cl-lbl">CLOUDS</span>' + days.map((d) =>
      `<span class="cl-day${d.pct !== null && d.pct > 50 ? ' cl-high' : ''}"><i>${d.day}</i><b>${d.pct === null ? '--' : d.pct + '%'}</b></span>`).join('') + asOf;
    host.title = `Daytime cloud cover (8 AM to 4 PM), National Weather Service. Updated ${new Date(saved.at).toLocaleString()}.`;
  }

  async function tick() {
    if (!saved.at || Date.now() - saved.at >= EVERY) await fetchForecast();
    render();
  }
  render();
  tick();
  setInterval(tick, 10 * 60000);                 // checks every 10 minutes whether a 3-hour refresh is due
  window.addEventListener('online', tick);
  window.Clouds = { daily, span };
})();

// SOLAR HUB · THE ODOMETERS (Dec 8, 2026).
//
// William, 11:42: "keep a running tally ... monthly ... even yearly, with the ability to clear it. It doesn't
// even have to be the word clear ... another creative shape."
//
// Three mechanical counters in kWh, like a car's odometer and trip meter: MONTH and YEAR roll over on
// their own (the 1st, January 1), TRIP runs until you reset it. Each has a reset knob like the trip stem on
// a dashboard: press and HOLD it; a ring fills around it over 2 s and the counter rolls back to zero. A tap
// does nothing, so it can't be wiped by accident; let go early and the ring drains.
//
// Where the numbers come from: each controller's own "taken in today" (the ticker's TAKEN IN TODAY). One
// number per day is kept (the day's highest, since the controllers count up from sunup), so a year is 365
// small numbers in this browser. Counting starts the day Solar Hub first runs.
(() => {
  const KEY = 'solarhub_odo', HOLD = 2000;
  const $ = (id) => document.getElementById(id);
  const dkey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let st = { days: {}, clear: {} };   // days: 'YYYY-MM-DD' -> Wh; clear: counter -> { day, wh } at the moment it was zeroed
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && v.days) st = v; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  /** Energy since a starting day, minus what that day already had when the counter was zeroed. */
  function sumSince(fromDay, offset) {
    let wh = 0;
    for (const [d, v] of Object.entries(st.days)) if (d >= fromDay) wh += v;
    return Math.max(0, wh - (offset || 0));
  }
  function value(which) {
    const today = dkey(), monthStart = today.slice(0, 8) + '01', yearStart = today.slice(0, 5) + '01-01';
    const c = st.clear[which];
    if (which === 'trip') return c ? sumSince(c.day, c.wh) : sumSince('0000');
    const start = which === 'month' ? monthStart : yearStart;
    if (c && c.day >= start) return sumSince(c.day, c.wh);   // zeroed during this month / year
    return sumSince(start);                                    // otherwise rolls over by itself
  }
  function reset(which) {
    const today = dkey();
    st.clear[which] = { day: today, wh: st.days[today] || 0 };
    save(); draw(true);
  }
  /** Fed by the ticker: today's total so far (Wh). Keeps the day's highest. */
  function today(wh) {
    const k = dkey();
    // Dec 10: the ticker's day total is now right from midnight on, so take it as it is (it can come down
    // once, when yesterday's carried-over count is set aside). Before, the day's highest was kept.
    if (!(wh >= 0) || Math.round(wh) === st.days[k]) return;
    st.days[k] = Math.round(wh);
    // a year and a bit is plenty to keep
    const keys = Object.keys(st.days).sort(); while (keys.length > 400) delete st.days[keys.shift()];
    save(); draw();
  }

  // ---- drawing: rolling digits ----
  const COUNTERS = [['month', 'MONTH'], ['year', 'YEAR'], ['trip', 'TRIP']];
  function build() {
    const host = $('odo'); if (!host) return false;
    host.innerHTML = COUNTERS.map(([k, label]) => `<div class="odo" data-k="${k}"><span class="odo-l">${label}</span><span class="odo-d" aria-live="off"></span><span class="odo-u">kWh</span><button type="button" class="odo-knob" data-k="${k}" aria-label="Hold to reset ${label.toLowerCase()}" title="Hold to reset"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" class="odo-ring"/><circle cx="10" cy="10" r="8.5" class="odo-fill"/><circle cx="10" cy="10" r="5" class="odo-cap"/><line x1="10" y1="10" x2="14.2" y2="10" class="odo-notch"/></svg></button></div>`).join('');
    host.querySelectorAll('.odo-d').forEach((d) => {
      d.innerHTML = [0, 1, 2, 3, '.', 4].map((i) => i === '.' ? '<span class="odo-dot">.</span>' : `<span class="odo-w"><span class="odo-col">${'0123456789'.split('').map((n) => `<b>${n}</b>`).join('')}</span></span>`).join('');
    });
    host.querySelectorAll('.odo-knob').forEach(knob);
    return true;
  }
  let ready = false;
  function draw() {
    if (!ready) ready = build(); if (!ready) return;
    COUNTERS.forEach(([k]) => {
      const kwh = Math.min(9999.9, value(k) / 1000), tenths = Math.round(kwh * 10);
      const digits = String(tenths).padStart(5, '0').slice(-5).split('').map(Number);
      const cols = document.querySelectorAll(`#odo .odo[data-k="${k}"] .odo-col`);
      cols.forEach((c, i) => { const y = `translateY(${-digits[i] * 10}%)`; if (c.style.transform !== y) c.style.transform = y; });
      const box = document.querySelector(`#odo .odo[data-k="${k}"]`);
      box.title = `${COUNTERS.find((x) => x[0] === k)[1]}: ${kwh.toFixed(1)} kWh` + (k === 'trip' && st.clear.trip ? ` since ${st.clear.trip.day}` : '');
    });
  }
  // ---- the hold-to-reset knob ----
  function knob(btn) {
    const fill = btn.querySelector('.odo-fill'), C = 2 * Math.PI * 8.5;
    fill.style.strokeDasharray = `0 ${C}`;
    let t0 = 0, raf = 0;
    const step = (now) => {
      const f = Math.min(1, (now - t0) / HOLD);
      fill.style.strokeDasharray = `${C * f} ${C}`;
      if (f < 1) raf = requestAnimationFrame(step);
      else { t0 = 0; btn.classList.add('spin'); reset(btn.dataset.k); setTimeout(() => { btn.classList.remove('spin'); fill.style.strokeDasharray = `0 ${C}`; }, 700); }
    };
    const down = (e) => { e.preventDefault(); if (t0) return; t0 = performance.now(); raf = requestAnimationFrame(step); };
    const up = () => { if (!t0) return; t0 = 0; cancelAnimationFrame(raf); fill.style.transition = 'stroke-dasharray 0.4s'; fill.style.strokeDasharray = `0 ${C}`; setTimeout(() => { fill.style.transition = ''; }, 420); };
    btn.addEventListener('pointerdown', down);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, up));
    btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') down(e); });
    btn.addEventListener('keyup', up);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (/[?&]demo=1/.test(location.search)) {   // a sample month for the preview
      const d = new Date(); st = { days: {}, clear: {} };
      for (let i = 0; i < 8; i++) { const x = new Date(d); x.setDate(d.getDate() - i); st.days[dkey(x)] = 1800 + i * 137; }
      st.clear.trip = { day: dkey(new Date(d.getTime() - 3 * 864e5)), wh: 500 };
    }
    // one time: today's entry made before this fix, in the small hours, is yesterday's total again; drop it
    // and let the corrected count fill it back in
    if (!st.fix1 && new Date().getHours() < 10) { delete st.days[dkey()]; }
    if (!st.fix1) { st.fix1 = 1; save(); }
    draw();
    setInterval(draw, 60000);   // catches the roll-over at midnight and on the 1st
  });
  window.Odo = { today, value, reset };
})();

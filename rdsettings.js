// SOLAR HUB · CONTROLLER SETTINGS, READ ONLY (Dec 10, 2026).
//
// William, 13:37: "when you click on one of the Redodo charge controllers... is there any way to get into the
// settings?" Shown, never changed: link.js only ever sends read requests (Protocols.isReadOnly), and nothing
// here writes. The settings block (0x0200, 24 words) is read every 3 hours per controller and changes are announced.
//
// The layout below is the SRNE/Renogy one these controllers share for their live block. It is NOT confirmed on
// Redodo yet: William's Redodo app (Dec 10) shows equalize 14.6, boost 14.4, float 13.6, boost
// reconnect 12.9, over-discharge reconnect 12.0 / disconnect 11.9 V, equalize 60 min, boost 30 min,
// interval 0 days, temp comp -3 mV/2V/°C. Until a reading lines up with those, every row says so.
(() => {
  // 0x0200 block (LiTime/Redodo manual), word index from 0x0200. Voltages x0.01 V. The manual disagrees with
  // itself by one word around 0x0204, so the charge voltages are located by shape: equalize ≥ boost > float,
  // all 12.00-16.00 V, three in a row at 0x0205 (or one word earlier). Everything else is placed from there.
  const V = (w) => (w / 100).toFixed(1) + ' V';
  const TYPES = { 0: 'Flooded', 1: 'Sealed', 2: 'Gel', 3: 'Lithium' };
  const ok3 = (w, i) => [w[i], w[i + 1], w[i + 2]].every((x) => x >= 1200 && x <= 1600) && w[i] >= w[i + 1] && w[i + 1] > w[i + 2];
  const shift = (w) => !w || w.length < 18 ? null : ok3(w, 5) ? 0 : ok3(w, 4) ? -1 : null;
  const sane = (w) => shift(w) !== null;
  // [word index at 0x0200 (before the shift), label as the Redodo app words it, how to show it]
  const MAP = [
    [2, 'System Voltage', (w) => (w === 255 ? 'AUTO' : `${w}V`)],
    [3, 'Battery Type', (w) => TYPES[w] || `USER? (code ${w})`],
    [5, 'Equalize Charge Voltage', V],
    [6, 'Boost Charge Voltage', V],
    [7, 'Float Charge Voltage', V],
    [8, 'Boost Charge Reconnect Voltage', V],
    [9, 'Over Discharge Reconnect Voltage', V],
    [10, 'Over Discharge Disconnect Voltage', V],
    [13, 'Boost Charge Time', (w) => `${w} mins`],
    [16, 'Temperature Compensation', (w) => `-${w} mV/2V/°C`],
    [17, 'Equalize Charge Duration', (w) => `${w} mins`],
  ];
  const val = (w, i) => { const k = i + (i >= 4 ? shift(w) : 0); return w[k]; };
  // ---- change watch (13:51, William: "if anything changes in settings ... it should alert me that something
  // was changed in the settings and what was changed") ----
  // Only the named settings are compared, and only when both reads pass the sanity check, so a garbled or
  // mis-laid-out answer can never raise a change.
  function diff(a, b) {
    if (!sane(a) || !sane(b)) return [];
    return MAP.filter(([i]) => val(a, i) !== val(b, i)).map(([i, label, fmt]) => ({ label, from: fmt(val(a, i)), to: fmt(val(b, i)) }));
  }
  const LOG = 'solarhub_rdset_changes', SEEN = 'solarhub_rdset_seen';
  const getj = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch (e) { return JSON.parse(d); } };
  const setj = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const bankOf = (id) => (String(id).match(/b(\d)/) || [])[1] || '?';
  const spoken = (t) => t.replace(/ V$/, ' volts').replace(/ mins$/, ' minutes').replace(/mV\/2V\/°C/, 'millivolts per degree');
  function changed(id, list) {
    const log = getj(LOG, '[]'); log.unshift({ id, at: Date.now(), list }); setj(LOG, log.slice(0, 30));
    paint();
    let sound = false; try { sound = localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) {}
    if (sound && window.ChargeWatch) window.ChargeWatch.say(`Heads up. Bank ${bankOf(id)}'s controller settings changed. ` +
      list.map((c) => `${c.label}, from ${spoken(c.from)} to ${spoken(c.to)}`).join('. ') + '.');
  }
  const lastChange = (id) => getj(LOG, '[]').find((c) => c.id === id) || null;
  // a banner across the top until dismissed, like the weather warnings
  const css = document.createElement('style');
  css.textContent = `.rdset-bar { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 9; max-width: min(760px, calc(100vw - 24px));
    display: flex; gap: 12px; align-items: flex-start; padding: 10px 14px; border-radius: 10px; background: #2a1a05; border: 2px solid #f0a030; color: #ffe2b0;
    font: 600 13px ui-monospace, monospace; line-height: 1.45; box-shadow: 0 6px 24px rgba(0,0,0,0.6); }
  .rdset-bar b { color: #f0a030; letter-spacing: 0.08em; }
  .rdset-bar button { flex: 0 0 auto; background: none; border: 1px solid #f0a030; color: #f0a030; border-radius: 6px; font: 700 13px ui-monospace, monospace; cursor: pointer; padding: 2px 8px; }`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.className = 'rdset-bar'; bar.setAttribute('role', 'alert'); bar.hidden = true;
  document.body.appendChild(bar);
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function paint() {
    const seen = getj(SEEN, '0'), fresh = getj(LOG, '[]').filter((c) => c.at > seen);
    if (!fresh.length) { bar.hidden = true; bar.style.display = 'none'; return; }
    bar.innerHTML = `<div><b>SETTINGS CHANGED</b><br>` + fresh.map((c) => `Bank ${bankOf(c.id)} controller, ${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}: ` +
      c.list.map((x) => `${esc(x.label)} ${esc(x.from)} → ${esc(x.to)}`).join(' · ')).join('<br>') + `</div><button type="button" aria-label="Dismiss">✕</button>`;
    bar.hidden = false; bar.style.display = 'flex';
  }
  bar.addEventListener('click', (e) => { if (e.target.closest('button')) { setj(SEEN, Date.now()); paint(); } });
  paint();
  // ?settingsdemo=1 shows a SAMPLE banner, never saved
  if (/[?&]settingsdemo=1/.test(location.search)) { bar.innerHTML = '<div><b>SETTINGS CHANGED · SAMPLE</b><br>Bank 2 controller: Float Charge Voltage 13.6 V → 13.5 V</div><button type="button">✕</button>'; bar.hidden = false; bar.style.display = 'flex'; bar.onclick = () => { bar.style.display = 'none'; }; }

  function html(set, rows, id) {
    const head = (t) => `<h3 style="font-size:12px;color:var(--dim);margin-top:14px">${t}</h3>`;
    if (!set || !set.w) return head('SETTINGS · READ ONLY') + '<p class="help">Not read yet. It’s read on this controller’s next turn, then every 3 hours.</p>';
    const raw = ['Raw words (0x0200…)', `<span style="font-weight:500">${set.w.map((x) => x.toString(16).padStart(4, '0')).join(' ')}</span>`];
    const when = new Date(set.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    if (!sane(set.w)) return head(`SETTINGS · READ ONLY · read ${when}`) + '<p class="help">These didn’t line up with the expected layout, so no numbers are shown. The raw words below will pin it down.</p>' + rows([raw]);
    return head(`SETTINGS · READ ONLY · read ${when}`) +
      '<p class="help">Being checked against the Redodo app. Change settings in the Redodo app; this page never writes to the controller.</p>' +
      rows(MAP.map(([i, label, fmt]) => [label, val(set.w, i) == null ? '—' : fmt(val(set.w, i))]).concat([changeRow(id), raw]));
  }
  function changeRow(id) {
    const c = id && lastChange(id);
    return ['Last change seen', c ? `${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}: ${c.list.map((x) => `${esc(x.label)} ${esc(x.from)} → ${esc(x.to)}`).join(' · ')}` : 'None since watching began (checked every 3 hours)'];
  }
  window.RdSettings = { html, diff, changed };
})();

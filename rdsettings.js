// SOLAR HUB · CONTROLLER SETTINGS, READ ONLY (Dec 10, 2026).
//
// William, 13:37: "when you click on one of the Redodo charge controllers... is there any way to get into the
// settings?" Shown, never changed: link.js only ever sends read requests (Protocols.isReadOnly), and nothing
// here writes. The settings block (0x0200, 24 words) is read every 30 minutes per controller and changes are announced.
//
// The layout below is the SRNE/Renogy one these controllers share for their live block. It is NOT confirmed on
// Redodo yet: William's Redodo app (Dec 10) shows equalize 14.6, boost 14.4, float 13.6, boost
// reconnect 12.9, over-discharge reconnect 12.0 / disconnect 11.9 V, equalize 60 min, boost 30 min,
// interval 0 days, temp comp -3 mV/2V/°C. Until a reading lines up with those, every row says so.
(() => {
  // 0x0200 block, CONFIRMED Dec 10 against William's Redodo app screens, word for word:
  //   Bank 3 (2:04 PM read): 0000 0001 000c 0000 0092 0090 0088 0082 0065 0078 0064 003c 001e 002d 0005 000f 0003 0000
  //     app: equalize 14.6, boost 14.4, float 13.6 (later 13.5), boost reconnect 13.0, over-discharge reconnect 10.1,
  //     disconnect 10.0, equalize 60 min, boost 30 min, light delay 45 s, light 5 V, temp comp -3, interval 0
  //   Bank 4 (2:18 PM read): 0000 0001 000c 0000 0092 0090 0087 0086 007d 0078 0077 0000 001e 000f 0005 000f 0000 0000
  //     app: 14.6, 14.4, 13.5, boost reconnect 13.4, over-discharge 12.5 / 11.9, equalize 0 min, boost 30 min,
  //     light delay 15 s, 5 V, temp comp -0, interval 0
  //   Voltages x0.1 V. Word 9 (120 on both) and word 15 (15 on both) aren't on the app's screen.
  const V = (w) => (w / 10).toFixed(1) + ' V';
  const TYPES = { 0: 'USER', 1: 'Flooded', 2: 'Sealed', 3: 'Gel', 4: 'Lithium' };
  // a read counts only if it has the confirmed shape: equalize ≥ boost > float, all 12.0-16.0 V, at [4]-[6]
  const sane = (w) => !!w && w.length >= 18 && [w[4], w[5], w[6]].every((x) => x >= 120 && x <= 160) && w[4] >= w[5] && w[5] > w[6];
  // [word index from 0x0200, label as the Redodo app words it, how to show it]
  const MAP = [
    [2, 'System Voltage', (w) => (w === 255 ? 'AUTO' : `${w}V`)],
    [3, 'Battery Type', (w) => TYPES[w] || `code ${w}`],
    [4, 'Equalize Charge Voltage', V],
    [5, 'Boost Charge Voltage', V],
    [6, 'Float Charge Voltage', V],
    [7, 'Boost Charge Reconnect Voltage', V],
    [8, 'Over Discharge Reconnect Voltage', V],
    [10, 'Over Discharge Disconnect Voltage', V],
    [11, 'Equalize Charge Duration', (w) => `${w} mins`],
    [12, 'Boost Charge Time', (w) => `${w} mins`],
    [13, 'Light Control Delay Time', (w) => `${w}s`],
    [14, 'Light Control Voltage', (w) => `${w}V`],
    [16, 'Temperature Compensation', (w) => `-${w} mV/2V/°C`],
    [17, 'Equalize Charge Interval', (w) => `${w} Days`],
  ];
  // words not on the app's screen still count for the change alert, so nothing changes unnoticed
  const UNNAMED = [9, 15];
  const val = (w, i) => w[i];
  // ---- change watch (13:51, William: "if anything changes in settings ... it should alert me that something
  // was changed in the settings and what was changed") ----
  // Only the named settings are compared, and only when both reads pass the sanity check, so a garbled or
  // mis-laid-out answer can never raise a change.
  function diff(a, b) {
    if (!sane(a) || !sane(b)) return [];
    return MAP.filter(([i]) => val(a, i) !== val(b, i)).map(([i, label, fmt]) => ({ label, from: fmt(val(a, i)), to: fmt(val(b, i)) }))
      .concat(UNNAMED.filter((i) => a[i] !== b[i]).map((i) => ({ label: `A setting the page can't name yet (word ${i})`, from: String(a[i]), to: String(b[i]) })));
  }
  const LOG = 'solarhub_rdset_changes', SEEN = 'solarhub_rdset_seen';
  const getj = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || d); } catch (e) { return JSON.parse(d); } };
  const setj = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const bankOf = (id) => (String(id).match(/b(\d)/) || [])[1] || '?';
  const spoken = (t) => t.replace(/ V$/, ' volts').replace(/ mins$/, ' minutes').replace(/mV\/2V\/°C/, 'millivolts per degree');
  function changed(id, list) {
    // never announce the same change twice in a row for the same controller
    const prev = getj(LOG, '[]').find((c) => c.id === id);
    if (prev && JSON.stringify(prev.list) === JSON.stringify(list)) return;
    const log = getj(LOG, '[]'); log.unshift({ id, at: Date.now(), list }); setj(LOG, log.slice(0, 30));
    paint();
    let sound = false; try { sound = localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) {}
    // 15:38, William didn't hear it minimized: the same ding-dong the other alerts use goes first
    if (sound && window.ChargeWatch && window.ChargeWatch.tone) window.ChargeWatch.tone([[0, 880], [0.28, 1320], [0.56, 880]]);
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
  // one time (v193): entries saved under a Bluetooth id instead of a bank were the "Bank ?" ones; drop them
  setj(LOG, getj(LOG, '[]').filter((c) => /^b\d/.test(c.id)));
  paint();
  // ?settingsdemo=1 shows a SAMPLE banner, never saved
  if (/[?&]settingsdemo=1/.test(location.search)) { bar.innerHTML = '<div><b>SETTINGS CHANGED · SAMPLE</b><br>Bank 2 controller: Float Charge Voltage 13.6 V → 13.5 V</div><button type="button">✕</button>'; bar.hidden = false; bar.style.display = 'flex'; bar.onclick = () => { bar.style.display = 'none'; }; }

  function html(set, rows, id) {
    const head = (t) => `<h3 id="rdset" style="font-size:12px;color:var(--dim);margin-top:14px;scroll-margin-top:8px">${t}</h3>`;
    if (!set || !set.w) return head('SETTINGS · READ ONLY') + '<p class="help">Not read yet. It’s read on this controller’s next turn, then every 30 minutes.</p>';
    const raw = ['Raw words (0x0200…)', `<span style="font-weight:500">${set.w.map((x) => x.toString(16).padStart(4, '0')).join(' ')}</span>`];
    const when = new Date(set.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    if (!sane(set.w)) return head(`SETTINGS · READ ONLY · read ${when}`) + '<p class="help">These didn’t line up with the confirmed layout, so no numbers are shown. The raw words below will pin it down.</p>' + rows([raw]);
    return head(`SETTINGS · READ ONLY · read ${when}`) +
      '<p class="help">Matched word for word to the Redodo app on Banks 3 and 4. Change settings in the Redodo app; this page never writes to the controller.</p>' +
      rows(MAP.map(([i, label, fmt]) => [label, val(set.w, i) == null ? '—' : fmt(val(set.w, i))]).concat([changeRow(id), raw]));
  }
  function changeRow(id) {
    const c = id && lastChange(id);
    return ['Last change seen', c ? `${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}: ${c.list.map((x) => `${esc(x.label)} ${esc(x.from)} → ${esc(x.to)}`).join(' · ')}` : 'None since watching began (checked every 30 minutes)'];
  }
  window.RdSettings = { html, diff, changed };
})();

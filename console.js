// SOLAR HUB · THE CONSOLE (Dec 8, 2026).
//
// William's layout:
//   Bank 1  Redodo controller + WattCycle battery      Bank 4  Redodo (solar room)
//   Bank 2  Redodo (out back)                          Bank 5  Redodo + WattCycle battery
//   Bank 3  Redodo (solar room)                        Victron Charge Controller (SmartSolar 30 A)
//   Victron DC-DC Charger (Orion-Tr Smart 12/12-18), shown as a strip along the bottom
//
// Banks don't pool, so nothing here adds them together. Alerts are words plus a pulsing border,
// never color alone, and only for things the gear itself reports; a false alarm is worse than none.
// Add ?demo=1 to the address to see the layout with made-up numbers (every card says DEMO).
(() => {
  const P = window.Protocols, L = window.Link;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = /[?&]demo=1/.test(location.search);

  const SLOTS = [
    { slot: 'b1-wc', bank: 1, family: 'wattcycle', label: 'Bank 1 battery' },
    { slot: 'b1-rd', bank: 1, family: 'redodo', label: 'Bank 1 controller' },
    { slot: 'b2-rd', bank: 2, family: 'redodo', label: 'Bank 2 controller' },
    { slot: 'b3-rd', bank: 3, family: 'redodo', label: 'Bank 3 controller' },
    { slot: 'b4-rd', bank: 4, family: 'redodo', label: 'Bank 4 controller' },
    { slot: 'b5-wc', bank: 5, family: 'wattcycle', label: 'Bank 5 battery' },
    { slot: 'b5-rd', bank: 5, family: 'redodo', label: 'Bank 5 controller' },
    { slot: 'vic-solar', bank: 'V', family: 'victron', label: 'Victron Charge Controller' },
    { slot: 'vic-dcdc', bank: 'O', family: 'victron', label: 'Victron DC-DC Charger' },
  ];
  const state = {};          // slot -> { status, data, at, note }
  let missing = [], soundOn = false;
  try { soundOn = localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) {}

  // ---- the ding (absorption reached) ----
  let ac;
  function ding() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28].forEach((t, i) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = i ? 1320 : 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.6);
        o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.65);
      });
    } catch (e) {}
  }
  const isAbsorb = (s) => s && ((s.data?.stage && s.data.stage.code === 4) || s.data?.state === 'Absorption');

  // ---- reading the numbers ----
  const slotOfId = (id) => (L.records().find((r) => r.id === id) || {}).slot;
  const f1 = (n) => (n == null || isNaN(n) ? '—' : (Math.round(n * 10) / 10).toFixed(1));
  const f2 = (n) => (n == null || isNaN(n) ? '—' : n.toFixed(2));
  const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`; };
  // Dec 9, William: Battery 1 said Resting while its controller put in 1.1 A (a 4 W bulb the only load).
  // The WattCycle app said 0 too: the battery's own meter doesn't register small currents. So when the
  // battery says ~0 but its bank's controller (read in the last 5 minutes) is putting amps in, say so.
  function trickle(bank) {
    const rd = bank && state[`b${bank}-rd`], l = rd && rd.data && rd.data.live;
    if (!l || !rd.at || Date.now() - rd.at > 300000 || !(l.chargeA >= 0.3)) return null;
    return l.chargeA;
  }
  function runway(i, bank) {
    // 17:29 / 18:13, William: on Batteries 1 and 5 a draw counts from 4 W (as on their dials) and gets a time
    // to empty, however long.
    const drawing = i && i.volts * i.amps <= -4;
    if (i && !drawing && Math.abs(i.amps) < 0.5) { const a = trickle(bank); if (a !== null) return `Trickle · controller in ${a.toFixed(1)} A`; }
    if (!i || (!drawing && Math.abs(i.amps) < 0.5)) return 'Resting';
    if (i.amps < 0) { const h = i.remainAh / -i.amps; return `About ${h >= 48 ? Math.round(h / 24) + ' days' : Math.round(h) + ' h'} to empty at this draw`; }
    const h = (i.fullAh - i.remainAh) / i.amps; return `About ${h >= 48 ? Math.round(h / 24) + ' days' : (h < 1 ? Math.round(h * 60) + ' min' : Math.round(h * 10) / 10 + ' h')} to full at this rate`;
  }
  function batteryWarnings(d) {
    const w = [], i = d.info; if (!i) return w;
    protectWordsOf(i).forEach((x) => w.push(x.toUpperCase()));
    if (!i.chargeOn) w.push('CHARGING SWITCHED OFF BY BATTERY');
    if (!i.dischargeOn) w.push('OUTPUT SWITCHED OFF BY BATTERY');
    if (i.soc <= 15) w.push(`LOW · ${i.soc}%`);
    if (d.cells && d.cells.length > 1) { const sp = Math.max(...d.cells) - Math.min(...d.cells); if (sp >= 0.15) w.push(`CELLS ${Math.round(sp * 1000)} mV APART`); }
    return w;
  }
  const protectWordsOf = (i) => (i.protection ? P.protectWords(i.protection) : []);

  // ---- drawing ----
  function ring(pct) {
    const r = 46, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct || 0));
    return `<svg width="96" height="96" viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="#16232e" stroke-width="10"/>
      <circle cx="60" cy="60" r="${r}" fill="none" stroke="#cfe8ee" stroke-width="10" stroke-linecap="round"
        stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 60 60)"/>
      <text x="60" y="66" text-anchor="middle" fill="#f3fbff" font-size="24" font-weight="800" font-family="ui-monospace,monospace">${pct == null ? '—' : pct + '%'}</text></svg>`;
  }
  const numCell = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  const tagFor = (s) => !s ? '' : s.status === 'paused' ? 'DISCONNECTED' : (s.status === 'live' || (s.at && Date.now() - s.at < (s.staleAfter || 120000))) ? (Date.now() - s.at > (s.staleAfter || 120000) ? `STALE · ${ago(s.at)}` : `LIVE · ${ago(s.at)}`) : s.status === 'connecting' ? 'CONNECTING…' : 'OFFLINE';

  function bankCard(bank) {
    const wcS = SLOTS.find((x) => x.bank === bank && x.family === 'wattcycle');
    const rdS = SLOTS.find((x) => x.bank === bank && x.family === 'redodo');
    const wc = wcS && state[wcS.slot], rd = state[rdS.slot];
    const have = (sl) => sl && L.records().some((r) => r.slot === sl.slot);
    const where = bank === 3 || bank === 4 ? 'solar room' : '';
    let body = '', warn = [], notes = [];
    if (wcS) {
      if (wc && wc.data && wc.data.info) {
        const i = wc.data.info;
        warn = batteryWarnings(wc.data);
        body += ring(i.soc) + `<div class="nums">${numCell('AMPS', (i.amps > 0 ? '+' : '') + f2(i.amps))}${numCell('WATTS', Math.round(i.volts * i.amps))}${numCell('VOLTS', f2(i.volts))}${numCell('TEMP', i.tempsC.length ? f1(Math.max(...i.tempsC)) + '°C' : '—')}</div>`;
        notes.push(runway(i, bank));
      } else if (have(wcS)) { body += ring(null); notes.push(wc?.note || 'Waiting for the battery…'); }
      else notes.push('Battery not set up yet.');
    }
    if (rd && rd.data && rd.data.live) {
      const l = rd.data.live, st = rd.data.stage;
      body += `<div class="nums" style="margin-top:8px">${numCell('CHARGING', l.chargeA >= 0.05 ? f1(l.chargeA) + ' A' : 'No')}${numCell('WATTS', l.chargeA >= 0.05 ? l.chargeW : '0')}${numCell('BATTERY V', f1(l.volts))}${numCell('PANELS V', f1(l.pvV))}</div>`;
    } else if (have(rdS)) notes.push(rd?.note || 'Waiting for the controller…');
    else notes.push('Controller not set up yet.');
    const anyMissing = SLOTS.some((x) => x.bank === bank && missing.includes(x.slot));
    if (anyMissing) notes.push('Tap to reconnect.');
    const fresh = (s) => s && s.at && Date.now() - s.at < (s.staleAfter || 120000);
    const live = [wc, rd].some(fresh);
    const tag = tagFor(fresh(wc) ? wc : rd);
    return `<article class="card${warn.length ? ' warn' : ''}${live ? '' : ' offline'}" data-bank="${bank}" tabindex="0">
      <h2>BANK ${bank}<small>${where ? where.toUpperCase() : ''}${DEMO ? '<span class="demo">DEMO</span>' : ''}</small></h2>
      <div class="what">${wcS ? 'Battery + controller' : 'Controller'}</div>${body}
      ${warn.map((w) => `<div class="warnword">${esc(w)}</div>`).join('')}
      ${notes.map((n) => `<div class="note">${esc(n)}</div>`).join('')}
      <div class="tag">${tag}</div>${window.Magnify ? window.Magnify.button() : ''}</article>`;
  }
  // The Victron strips are built once and then only their numbers change, each in a slot of fixed
  // width with the digits right-aligned, so a number going from 9.8 to 10.2 can't push anything over.
  // The tag just says LIVE while readings are fresh, instead of ticking every second.
  function stripTag(s) {
    if (!s || s.status !== 'live') return tagFor(s);
    const age = Date.now() - s.at;
    return age < 15000 ? 'LIVE' : age > (s.staleAfter || 120000) ? `STALE · ${ago(s.at)}` : `LIVE · ${ago(s.at)}`;
  }
  function stripRender(id, title, s, cells, note) {
    const host = $(id);
    const key = cells ? cells.map((c) => c[0]).join('|') : 'note';
    if (host.dataset.key !== key) {
      host.dataset.key = key;
      host.innerHTML = `<h2>${title}</h2><span class="help stag"></span>` + (cells
        ? cells.map(([label, v, w]) => `<span class="sv"><i>${label}</i><b style="min-width:${w}ch;text-align:${/^[-\d]/.test(v) ? 'right' : 'left'}"></b></span>`).join('') + '<span class="warnword sw" hidden></span>'
        : '<span class="help snote"></span>');
    }
    const put = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
    put(host.querySelector('.stag'), stripTag(s) + (DEMO ? ' · DEMO' : ''));
    if (cells) {
      host.querySelectorAll('.sv b').forEach((b, n) => put(b, cells[n][1]));
      const sw = host.querySelector('.sw'), err = s && s.data && s.data.error;
      sw.hidden = !err; put(sw, err ? `ERROR ${err}` : '');
    } else put(host.querySelector('.snote'), note);
    host.classList.toggle('warn', !!(s && s.data && s.data.error));
  }
  function victronCard() {
    const s = state['vic-solar'], set = L.records().some((r) => r.slot === 'vic-solar');
    if (s && s.data && s.data.kind === 'solar') {
      const d = s.data;
      stripRender('vsolar', 'VICTRON SOLAR', s, [['STAGE', d.state, 10], ['PANEL', `${d.pvW} W`, 6], ['CHARGE', `${f1(d.amps)} A`, 6], ['BATT', `${f2(d.volts)} V`, 7], ['TODAY', `${f2(d.yieldKWh)} kWh`, 9]]);
    } else stripRender('vsolar', 'VICTRON SOLAR', s, null, missing.includes('vic-solar') ? 'Not reconnected yet. Tap here, then RECONNECT.' : s?.note || (set ? 'Starting…' : 'Not set up yet (still on its way).'));
  }
  function orionStrip() {
    const s = state['vic-dcdc'], set = L.records().some((r) => r.slot === 'vic-dcdc');
    if (s && s.data && s.data.kind === 'dcdc') {
      const d = s.data;
      stripRender('orion', 'VICTRON DC-DC', s, [['STATE', d.state, 10], ['IN', `${f2(d.inVolts)} V`, 7], ['OUT', `${f2(d.outVolts)} V`, 7]]);
      $('orion').title = 'Tap to check it again';
    } else stripRender('orion', 'VICTRON DC-DC', s, null, missing.includes('vic-dcdc') ? 'Not reconnected yet. Tap here, then RECONNECT.' : s?.note || (set ? 'Tap to check the DC-DC charger.' : 'Not set up yet.'));
  }
  function hero() {
    if (!$('hero')) return;   // the big top panel was dropped to fit the Chromebook screen
    const bats = ['b1-wc', 'b5-wc'].map((sl) => [sl, state[sl]]).filter(([, s]) => s && s.data && s.data.info);
    if (!bats.length) {
      $('hero').innerHTML = `<div class="label">SOLAR HUB</div><div class="big" style="font-size:28px">${L.records().length ? 'Connecting to your gear…' : 'Nothing set up yet'}</div><div class="sub">${L.records().length ? 'Banks fill in as each device answers.' : 'Tap SET UP DEVICES and pick each one from Chrome’s list.'}</div>`;
      return;
    }
    const [lowSl, low] = bats.sort((a, b) => a[1].data.info.soc - b[1].data.info.soc)[0];
    const others = bats.filter(([sl]) => sl !== lowSl).map(([sl, s]) => `BANK ${sl[1]} <b>${s.data.info.soc}%</b>`).join(' · ');
    $('hero').innerHTML = `<div class="label">LOWEST BATTERY · BANK ${lowSl[1]}</div><div class="big">${low.data.info.soc}%</div>
      <div class="sub">${esc(runway(low.data.info, +lowSl[1]))} · ${f2(low.data.info.volts)} V · ${low.data.info.amps > 0 ? '+' : ''}${f2(low.data.info.amps)} A</div>${others ? `<div class="soc">${others}</div>` : ''}`;
  }
  function rail() {
    $('rail').innerHTML = SLOTS.map((x) => {
      const s = state[x.slot], set = L.records().some((r) => r.slot === x.slot) || DEMO;
      if (!set) return '';
      const w = s && s.data && ((s.data.info && batteryWarnings(s.data).length) || s.data.error);
      const short = x.bank === 'V' ? 'VIC' : x.bank === 'O' ? 'DCDC' : `B${x.bank}${x.family === 'wattcycle' ? ' BAT' : ' CTL'}`;
      return `<div class="lamp${w ? ' warn' : s && s.at && Date.now() - s.at < (s.staleAfter || 120000) ? ' on' : ''}" title="${esc(x.label)}"><i></i>${short}</div>`;
    }).join('');
  }
  function draw() {
    $('grid').innerHTML = [1, 2, 3, 4, 5].map(bankCard).join('');
    victronCard(); orionStrip(); hero(); rail();
    if (window.Radar) window.Radar.draw(api);
    if (openBank != null && $('detail').open) detail(openBank, null, true);
    const counted = L.records().filter((r) => !r.paused);   // a paused battery isn't missing
    const live = counted.filter((r) => state[r.slot]?.at && Date.now() - state[r.slot].at < (state[r.slot].staleAfter || 120000)).length, total = counted.length;
    const rn = $('rcnext');
    if (rn) { rn.hidden = DEMO || !missing.length; if (missing.length) rn.textContent = `RECONNECT ${(SLOTS.find((x) => x.slot === missing[0]) || {}).label || ''}`.toUpperCase() + (missing.length > 1 ? ` (1 OF ${missing.length})` : ''); }
    $('status').innerHTML = DEMO ? '<b>DEMO</b> · MADE-UP NUMBERS' : !total ? 'NOTHING SET UP YET · TAP <b>SET UP DEVICES</b>' : `${live} OF ${total} ANSWERING${missing.length ? ` · <b>${missing.length} TO RECONNECT</b>` : ''}`;
  }

  // What the radar look (radar.js) reads to draw its instruments.
  const api = { state, SLOTS, DEMO, missing: () => missing, records: () => L.records(), detail: (b, t) => detail(b, t), batteryWarnings, runway, f1, f2 };

  // ---- detail (tap a bank) ----
  // Banks 1 and 5 have a battery and a controller: two buttons at the top switch between them, and the
  // box keeps updating while it's open. Nothing is disconnected to switch; both are read all along.
  let openBank = null, openTab = 'battery', lastDetail = '', pressedAt = 0;
  function detail(bank, tab, refresh) {
    // 13:39: on a device with nothing set up yet, a tap on any dial opens SET UP DEVICES instead of an empty box
    if (!refresh && !DEMO && !L.records().length) return setup();
    const box = $('detail');
    openBank = bank; if (tab) openTab = tab;

    const both = bank === 1 || bank === 5;
    const showBat = !both || openTab === 'battery', showCtl = !both || openTab === 'controller';
    const rows = (pairs) => `<dl class="rows">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
    let html = '';
    // Dec 12, William: a MONITORING ON / OFF button right beside SETTINGS. Off, the page stops listening to
    // that one device (cloudy day, a battery he doesn't need to watch) and its dial says DISCONNECTED.
    // The page only: nothing is sent to the device, and its charging carries on as normal.
    const monSlot = bank === 'V' ? 'vic-solar' : bank === 'O' ? 'vic-dcdc' : both && openTab === 'battery' ? `b${bank}-wc` : `b${bank}-rd`;
    const monRec = L.records().find((r) => r.slot === monSlot);
    const monBtn = monRec ? `<button type="button" data-mon="${monSlot}" aria-pressed="${!monRec.paused}">${monRec.paused ? 'MONITORING OFF' : 'MONITORING ON'}</button>` : '';
    let monDone = false;
    const missHere = SLOTS.filter((x) => String(x.bank) === String(bank) && missing.includes(x.slot));
    if (missHere.length) html += `<p class="help">Chrome didn’t hand these back on its own: ${missHere.map((x) => `<button type="button" data-rc="${x.slot}">RECONNECT ${esc(x.label.toUpperCase())}</button>`).join(' ')}</p>`;
    if (bank === 'V' || bank === 'O') {
      const s = state[bank === 'V' ? 'vic-solar' : 'vic-dcdc'];
      html = `<h3>${bank === 'V' ? 'VICTRON CHARGE CONTROLLER' : 'VICTRON DC-DC CHARGER'}</h3>` + html +
        (s && s.status === 'paused' ? '' : s && s.data ? rows(Object.entries(s.data).filter(([k]) => k !== 'kind').map(([k, v]) => [esc(k), esc(v)])) : `<p class="help">${esc(s?.note || 'No broadcast heard yet.')}</p>`);
    } else {
      // 10:56, William: Battery 1 / Battery 5 open to just the battery, with no CONTROLLER button; their
      // controllers ride the wheel and open on their own. So the box shows one or the other, no tabs.
      html = `<h3>${both && openTab === 'battery' ? `BATTERY ${bank}` : both ? `BANK ${bank} · CONTROLLER` : `BANK ${bank}`}</h3>` + html;
      const wc = state[`b${bank}-wc`];
      if (showBat && wc && wc.status !== 'paused' && !(wc.data && wc.data.info)) html += `<p class="help">${esc(wc.note || 'Waiting for the battery…')}</p>`;
      if (showBat && wc && wc.data && wc.data.info) {
        const i = wc.data.info, cells = wc.data.cells || [];
        const hi = Math.max(...cells), lo = Math.min(...cells);
        html += `<h3 style="font-size:12px;color:var(--dim)">BATTERY · ${cells.length || i.cellCount} CELLS</h3><div class="cells">` +
          cells.map((v, n) => `<div class="cell${cells.length > 1 && v === hi ? ' hi' : ''}${cells.length > 1 && v === lo && hi !== lo ? ' lo' : ''}"><div class="bar"><i style="height:${Math.max(4, Math.min(100, ((v - 2.8) / 0.85) * 100))}%"></i></div>CELL ${n + 1}<br><b>${v.toFixed(3)} V</b>${cells.length > 1 && v === hi ? ' · HIGH' : ''}${cells.length > 1 && v === lo && hi !== lo ? ' · LOW' : ''}</div>`).join('') + '</div>';
        const balancingCells = []; for (let b = 0; b < 32; b++) if (i.balancing & (1 << b)) balancingCells.push(b + 1);
        const pw = protectWordsOf(i);
        html += rows([
          ['Charge', `${i.soc}% · ${f2(i.remainAh)} of ${f2(i.fullAh)} Ah`],
          ['Now', `${f2(i.volts)} V · ${i.amps > 0 ? '+' : ''}${f2(i.amps)} A · ${Math.round(i.volts * i.amps)} W`],
          ['Runway', esc(runway(i, bank))],
          ['Cell spread', cells.length > 1 ? `${Math.round((hi - lo) * 1000)} mV (highest ${hi.toFixed(3)}, lowest ${lo.toFixed(3)})` : '—'],
          ['Balancing', balancingCells.length ? `Yes · cell ${balancingCells.join(', ')}` : 'Not right now'],
          ['Temperatures', i.tempsC.map((t) => f1(t) + '°C').join(' · ') || '—'],
          ['Cycles', i.cycles],
          ['Charge switch (MOS)', i.chargeOn ? 'On' : '<span class="warnword">OFF</span>'],
          ['Discharge switch (MOS)', i.dischargeOn ? 'On' : '<span class="warnword">OFF</span>'],
          ['Protection', pw.length ? pw.map((x) => `<span class="warnword">${esc(x.toUpperCase())}</span>`).join(' ') : 'Nothing tripped'],
        ]);
      }
      const rd = state[`b${bank}-rd`];
      if (showCtl && both && !(rd && rd.status === 'paused') && !(rd && rd.data && rd.data.live)) html += `<p class="help">${esc(missing.includes(`b${bank}-rd`) ? 'The controller hasn’t been reconnected yet: use the RECONNECT button above.' : (rd && rd.note) || 'Waiting for the controller; it’s read when it comes around on the wheel.')}</p>`;
      if (showCtl && rd && rd.data && rd.data.live) {
        const l = rd.data.live;
        // 14:09, William: a SETTINGS button that goes straight to this controller's settings
        if (window.RdSettings) { html += `<p style="margin:10px 0 0"><button type="button" data-jump="rdset">SETTINGS ↓</button> ${monBtn}</p>`; monDone = true; }
        html += `<h3 style="font-size:12px;color:var(--dim);margin-top:14px">CONTROLLER · ${Date.now() - rd.at < (rd.staleAfter || 120000) ? `LIVE · read ${ago(rd.at)}` : 'STALE · last read ' + new Date(rd.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</h3>` + rows([
          ['Charging', l.chargeA >= 0.05 ? `${f2(l.chargeA)} A · ${l.chargeW} W into the battery` : 'Not right now'],
          ['Panels', `${f1(l.pvV)} V`],
          ['Stage', rd.data.stage ? `${esc(rd.data.stage.name)} (from 0x010D)` : '—'],
          // Dec 9: 0x010A read 192 with 46 W going in and no load on Bank 3, so it isn't live panel watts.
          // It climbed 7, 9, 10 with the sun on Dec 8 morning; William confirmed it's the day's peak watts (11:07).
          ['Peak today', l.pvW != null ? `${l.pvW} W (most it's put in at once today)` : '—'],
          ['Alerts', window.ChargeWatch ? esc(window.ChargeWatch.status(`b${bank}-rd`)) : '—'],
          ['Taken in today', l.todayWh != null ? `${l.todayWh.toLocaleString()} Wh` : '—'],
          ['Load terminals', l.loadA != null ? (l.loadW >= 5 ? `${f2(l.loadA)} A · ${l.loadW} W drawn (${f1(l.loadV)} V)` : l.loadA >= 0.05 ? `Standby · ${l.loadW} W (shows on the gauge at 5 W and up)` : 'Nothing drawing') : '—'],
          ['Battery', `${f1(l.volts)} V`],
          ['Controller temp', l.controllerC == null ? '—' : l.controllerC + '°C'],
          ['Battery sensor', l.batteryC == null ? 'None fitted' : l.batteryC + '°C'],
          ['Last visit took', rd.data.visitMs ? `${(rd.data.visitMs / 1000).toFixed(1)} s · ${esc(rd.note && rd.status !== 'live' ? rd.note : 'answered')}` : '—'],
          ['Raw words (0x0100…)', `<span style="font-weight:500">${l.raw.map((w) => w.toString(16).padStart(4, '0')).join(' ')}</span>`],
          ['Raw words (0x010E…)', `<span style="font-weight:500">${rd.data.today ? rd.data.today.map((w) => w.toString(16).padStart(4, '0')).join(' ') : '— (comes around on its next turn)'}</span>`],
          ['Raw words (0x010A…)', `<span style="font-weight:500">${rd.data.more ? rd.data.more.map((w) => w.toString(16).padStart(4, '0')).join(' ') : '—'}</span>`],
        ]);
        if (window.RdSettings) html += window.RdSettings.html(rd.data.settings || (window.RdSettingsStore && window.RdSettingsStore.get(`b${bank}-rd`)), rows, `b${bank}-rd`);   // Dec 10: settings, read only
      }
      if (!both && !(rd && rd.status === 'paused') && !(rd && rd.data)) html += `<p class="help">${esc((rd && rd.note) || 'No readings yet.')}</p>`;
    }
    if (monBtn && !monDone) { const at = html.indexOf('</h3>') + 5; html = html.slice(0, at) + `<p style="margin:10px 0 0">${monBtn}</p>` + html.slice(at); }
    if (monRec && monRec.paused) { const at = html.indexOf('</p>', html.indexOf('data-mon=')) + 4; html = html.slice(0, at) + '<p class="help">Monitoring off: Solar Hub isn’t connecting to it or listening for it, and its alerts are paused. The device itself carries on charging as normal. Tap MONITORING OFF to turn it back on.</p>' + html.slice(at); }
    html += '<p style="margin-top:14px"><button type="button" data-close>CLOSE</button></p>';
    if (window.Magnify) html = window.Magnify.button('mag-detail') + html;   // Dec 16: hold to magnify the box
    // Redraw only when something changed, and never just after a press: replacing a button between
    // press and release loses the click.
    if (refresh && (html === lastDetail || Date.now() - pressedAt < 2500)) return;
    lastDetail = html;
    const top = box.scrollTop;
    box.innerHTML = html;
    if (refresh) box.scrollTop = top; else box.showModal();
  }
  $('detail').addEventListener('close', () => { openBank = null; lastDetail = ''; });
  $('detail').addEventListener('pointerdown', () => { pressedAt = Date.now(); });
  $('detail').addEventListener('click', async (e) => {
    if (e.target === $('detail') || e.target.closest('[data-close]')) return $('detail').close();
    const tb = e.target.closest('[data-tab]');
    if (tb) return detail(openBank, tb.dataset.tab, true);
    const jp = e.target.closest('[data-jump]');
    if (jp) { const t = $('detail').querySelector('#' + jp.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const mb = e.target.closest('[data-mon]');
    if (mb) {
      const sl = mb.dataset.mon, rec = L.records().find((r) => r.slot === sl); if (!rec) return;
      const off = !rec.paused;
      if (!L.pause(sl, off) && !off && !missing.includes(sl)) missing = [...missing, sl];   // Chrome didn't hand it back: RECONNECT shows
      pressedAt = 0; lastDetail = ''; detail(openBank, openTab, true); draw();
      return;
    }
    const rc = e.target.closest('[data-rc]');
    if (rc) { try { await L.reconnect(rc.dataset.rc); missing = missing.filter((m) => m !== rc.dataset.rc); $('detail').close(); draw(); } catch (err) { rc.textContent = 'NOT PICKED'; } }
  });

  // ---- setup ----
  function setup() {
    const box = $('setupBox'), recs = L.records();
    box.innerHTML = `<h3>SET UP DEVICES</h3>
      <p class="help">One at a time: tap PICK, choose the device in Chrome’s list, and it’s remembered for next time. WattCycles show up as WTDH… / WTaH…; Redodo controllers as BT1–BT5. Close the phone apps first. Victron needs its Instant Readout key (VictronConnect → the device → ⚙ → Product info → Instant readout details → Show) and chrome://flags “Experimental Web Platform features” turned on.</p>
      ${L.handedBack() ? `<p class="help">When this page opened, Chrome handed back ${L.handedBack().length} of ${recs.length}: ${esc(L.handedBack().join(', ') || 'none')}. If that keeps coming up short, turn on chrome://flags/#enable-web-bluetooth-new-permissions-backend.</p>` : ''}
      <div class="slots">${SLOTS.map((x) => {
        const r = recs.find((q) => q.slot === x.slot);
        return `<div class="slot"><div><b>${esc(x.label)}</b><div class="who">${r ? `${esc(r.name || 'unnamed device')} · ${r.family}` : 'not set up'}</div></div>
          <div class="btns"><button type="button" data-pick="${x.slot}">${r ? 'CHANGE' : 'PICK'}</button>${r ? `<button type="button" data-forget="${x.slot}">FORGET</button>` : ''}</div>
          ${x.family === 'victron' ? `<div class="keyrow"><input type="text" autocomplete="off" autocapitalize="off" maxlength="40" spellcheck="false" placeholder="Instant Readout key (32 characters)" data-key="${x.slot}" aria-label="Victron key"></div>` : ''}</div>`;
      }).join('')}</div><p class="help" id="setupMsg"></p><p><button type="button" data-close>DONE</button></p>`;
    box.showModal();
  }
  $('setupBox').addEventListener('click', async (e) => {
    const box = $('setupBox'), msg = () => $('setupMsg');
    if (e.target === box || e.target.closest('[data-close]')) { box.close(); return draw(); }
    const fg = e.target.closest('[data-forget]');
    if (fg) { L.forget(fg.dataset.forget); delete state[fg.dataset.forget]; return setup(); }
    const pk = e.target.closest('[data-pick]'); if (!pk) return;
    const sl = SLOTS.find((x) => x.slot === pk.dataset.pick);
    if (!navigator.bluetooth) { msg().textContent = 'This browser has no Bluetooth. Use Chrome on the Chromebook.'; return; }
    let key = '';
    if (sl.family === 'victron') {
      key = (box.querySelector(`[data-key="${sl.slot}"]`)?.value || '').replace(/[^0-9a-f]/gi, '');
      if (key.length !== 32) { msg().textContent = 'Paste the 32-character key first, then PICK.'; return; }
    }
    try {
      msg().textContent = 'Choose it in Chrome’s list…';
      const { dev, family } = await L.pick();
      if (family && family !== sl.family) { msg().textContent = `That looks like a ${family}, not a ${sl.family}. Pick again.`; return; }
      L.remember(dev, sl.family, sl.slot, key);
      missing = missing.filter((m) => m !== sl.slot);
      setup(); $('setupMsg').textContent = `Saved ${dev.name || 'the device'} as ${sl.label}.`;
    } catch (err) { msg().textContent = /cancel/i.test(err.message) ? 'Nothing picked.' : `Didn’t work: ${err.message}`; }
  });

  // ---- wiring ----
  $('setup').addEventListener('click', setup);
  // INFO: click an address to copy it (a page can't open chrome:// links itself)
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('.ri-flag'); if (!b) return;   // 12:03: clicking the address copies it
    const done = b.nextElementSibling;
    try { await navigator.clipboard.writeText(b.dataset.copy); done.textContent = 'Copied to clipboard · now right-click the address bar, Paste, Enter'; b.classList.add('copied'); }
    catch (err) { const r = document.createRange(); r.selectNodeContents(b); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); done.textContent = 'Selected: press Ctrl+C'; }
    setTimeout(() => { done.textContent = ''; b.classList.remove('copied'); }, 4000);
  });
  document.addEventListener('click', (e) => { const d = document.querySelector('.railinfo'); if (d && d.open && !e.target.closest('.railinfo')) d.open = false; });   // INFO closes on a click elsewhere
  // One button walks through whatever Chrome didn't hand back: each tap opens Chrome's list for the next one.
  if ($('rcnext')) $('rcnext').addEventListener('click', async () => {
    const sl = missing[0]; if (!sl) return;
    try { await L.reconnect(sl); missing = missing.filter((m) => m !== sl); }
    catch (err) { if (!/cancel/i.test(err.message)) missing = [...missing.filter((m) => m !== sl), sl]; }   // skipped: move it to the back
    draw();
  });
  const soundBtn = () => { $('sound').textContent = soundOn ? 'SOUND ON' : 'SOUND OFF'; };
  $('sound').addEventListener('click', () => { soundOn = !soundOn; try { localStorage.setItem('solarpanel_sound', soundOn ? 'on' : 'off'); } catch (e) {} soundBtn(); if (soundOn) { ding(); if (window.ChargeWatch) window.ChargeWatch.say('Sound on.'); } });
  soundBtn();
  $('grid').addEventListener('click', (e) => { const c = e.target.closest('[data-bank]'); if (c) detail(c.dataset.bank === 'V' ? 'V' : +c.dataset.bank, 'battery'); });
  $('grid').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = e.target.closest('[data-bank]'); if (c) detail(c.dataset.bank === 'V' ? 'V' : +c.dataset.bank); } });
  // 13:59: the DC-DC bar is on demand: a tap listens for the Orion until it's heard once (a reconnect still opens the box)
  $('orion').addEventListener('click', () => { if (DEMO || missing.includes('vic-dcdc') || !L.askDcdc) return detail('O'); L.askDcdc(); });
  $('vsolar').addEventListener('click', () => detail('V'));

  L.on((id, s) => {
    const sl = slotOfId(id); if (!sl) return;
    const prev = state[sl];
    // a message without numbers keeps the last ones; Monitoring Off drops them, so nothing old looks live
    const keep = prev && prev.data && !s.data && s.status !== 'paused' ? { data: prev.data, at: prev.at } : {};
    state[sl] = { ...keep, ...s };
    // 12:58: Bank 4 went Boost -> Float between two visits and no ding. Float only comes after Boost, so a
    // controller seen going from charging straight to Float counts as reaching absorption too.
    const code = (x) => x && x.data && x.data.stage ? x.data.stage.code : x && x.data && x.data.state === 'Absorption' ? 4 : x && x.data && x.data.state === 'Float' ? 5 : null;
    const was = code(prev), now = code(state[sl]);
    const reachedTop = (now === 4 && was !== 4) || (now === 5 && was != null && was !== 4 && was !== 5);
    // Dec 8, 19:13: the stage-number ding never went off (the Redodo's stage number doesn't move). The
    // heads-up at 14.1 V and the done ding at float now go by voltage, in chargewatch.js.
    void reachedTop;
    if (window.ChargeWatch) window.ChargeWatch.observe(sl, state[sl]);
    if (window.Ticker) window.Ticker.observe(sl, state[sl], api);   // the ticker along the bottom
    draw();
  });
  setInterval(draw, 10000);   // keeps the "seconds ago" honest

  if (DEMO) {
    const info = (soc, amps, volts) => ({ volts, amps, remainAh: 314 * soc / 100, fullAh: 314, cycles: 16, balancing: 0, protection: 0, soc, chargeOn: true, dischargeOn: true, cellCount: 4, tempsC: [16.5, 16.5, 16.4, 16.6] });
    const now = Date.now();
    state['b1-wc'] = { status: 'live', at: now, data: { info: info(69, 8.4, 13.31), cells: [3.317, 3.32, 3.32, 3.321] } };
    state['b5-wc'] = { status: 'live', at: now, data: { info: info(54, -3.2, 13.18), cells: [3.29, 3.296, 3.301, 3.294] } };
    ['b1-rd', 'b2-rd', 'b3-rd', 'b4-rd', 'b5-rd'].forEach((sl, n) => { state[sl] = { status: 'live', at: now, data: { live: { volts: 13.2 + n / 10, chargeA: 2.4 + n, chargeW: Math.round((2.4 + n) * 13.4), pvV: 31.5 + n, controllerC: 21, batteryC: null, raw: [0, 0, 132 + n, 0, 0, 0x15ff, 0, 0, 0, 0] }, stage: { code: 2, name: 'MPPT (bulk)' } } }; });
    state['vic-solar'] = { status: 'live', at: now, data: { kind: 'solar', state: 'Bulk', stateCode: 3, error: 0, volts: 13.34, amps: 11.2, yieldKWh: 0.42, pvW: 152 } };
    state['vic-dcdc'] = { status: 'live', at: now, data: { kind: 'dcdc', state: 'Off', stateCode: 0, error: 0, inVolts: 12.61, outVolts: 13.3, offReason: 0 } };
    L.records = () => SLOTS.map((x) => ({ slot: x.slot, family: x.family, name: 'demo', id: x.slot }));
    draw();
  } else {
    draw();
    if (navigator.bluetooth) L.resume().then((m) => { missing = m; draw(); });
    else $('status').innerHTML = '<b>NO BLUETOOTH IN THIS BROWSER</b> · USE CHROME ON THE CHROMEBOOK';
  }
})();

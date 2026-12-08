// SOLAR PANEL · THE ANKER C1000 ON THE FLOOR (Dec 8, 2026).
//
// William: "a power station with an expansion battery … sitting next to it. And right on the
// power station could be the relevant numbers: how many watts are coming in (doesn't do amps),
// and the two batteries' charge." So: a small drawing of the C1000 with the expansion battery
// beside it, on the left half of the floor next to the DC-DC bar. On demand: tap it, it connects,
// takes one reading (anker.js, read only), lets go, and shows the time of that reading.
(() => {
  const A = window.Anker, L = window.Link;
  if (!A) return;
  const KEY = 'solarhub_anker';
  const $ = (id) => document.getElementById(id);
  const floor = document.querySelector('.strips.floor');
  if (!floor || $('anker')) return;
  const host = document.createElement('section');
  host.className = 'strip anker'; host.id = 'anker'; host.tabIndex = 0;
  host.title = 'Tap to read the Anker C1000';
  floor.insertBefore(host, floor.firstChild);
  document.body.classList.add('has-anker');

  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };
  let busy = false, note = '', device = null, why = '', steps = [];

  // Same ring colors as the batteries: amber up to 65, toward blue through the 70s, deep blue at 100.
  const AMBER = [255, 179, 71], SKY = [120, 176, 255], DEEP = [38, 92, 232];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
  const socColor = (s) => `rgb(${(s <= 65 ? AMBER : s < 80 ? mix(AMBER, SKY, (s - 65) / 15) : mix(SKY, DEEP, (s - 80) / 20)).join(',')})`;
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  const pct = (v) => (v === null || v === undefined ? '--' : `${v}%`);
  const watts = (v) => (v === null || v === undefined ? '--' : `${v} W`);

  // The drawing: the C1000 (handle on top, numbers on its face) and the shorter expansion battery
  // beside it, both standing on the same floor line, each with a charge bar along its bottom.
  function draw(r) {
    const b = r && r.battery, x = r && r.expansion, hasExp = !r || r.expansions === null || r.expansions > 0;
    const bar = (x0, w, v) => v === null || v === undefined ? '' : `<rect class="ak-fill" x="${x0 + 4}" y="49" width="${Math.max(0, Math.min(100, v)) / 100 * (w - 8)}" height="4" rx="2" fill="${socColor(v)}"/>`;
    return `<svg class="ak-draw" viewBox="0 0 250 60" width="250" height="60" aria-hidden="true">
      <path class="ak-line" d="M20 11 V4 H124 V11"/>
      <rect class="ak-box" x="2" y="11" width="142" height="46" rx="6"/>
      <rect class="ak-track" x="6" y="49" width="134" height="4" rx="2"/>${bar(2, 142, b)}
      <text class="ak-big" x="12" y="36">${pct(b)}</text>
      <text class="ak-lbl" x="80" y="24">WATTS IN</text>
      <text class="ak-mid ak-in" x="80" y="42">${r && r.inW !== null && r.inW !== undefined ? r.inW : '--'}</text>
      ${hasExp ? `<rect class="ak-box" x="152" y="23" width="96" height="34" rx="6"/>
      <rect class="ak-track" x="156" y="49" width="88" height="4" rx="2"/>${bar(152, 96, x)}
      <text class="ak-lbl" x="160" y="34">EXPANSION</text>
      <text class="ak-mid" x="160" y="46">${pct(x)}</text>` : ''}
    </svg>`;
  }

  // 18:04, William: in the radar look the floor rises to just under the BANK 1…VICTRON marks, and
  // the drawing gets big: closer to the real C1000 (a carry handle at each end of the top) with the
  // expansion battery beside it, amber trim, and the face blacked out like its screen with the
  // numbers glowing in it.
  function drawBig(r) {
    const b = r && r.battery, x = r && r.expansion, hasExp = !r || r.expansions === null || r.expansions > 0;
    const inW = r && r.inW !== null && r.inW !== undefined ? r.inW : '--';
    const bar = (x0, w, v) => v === null || v === undefined ? '' : `<rect x="${x0}" y="138" width="${Math.max(0, Math.min(100, v)) / 100 * w}" height="7" rx="3.5" fill="${socColor(v)}"/>`;
    const handle = (a, z, top, low) => `<path class="akb-handle" d="M${a} ${low} V${top + 4} Q${a} ${top} ${a + 4} ${top} H${z - 4} Q${z} ${top} ${z} ${top + 4} V${low}"/>`;
    return `<svg class="ak-draw ak-big-draw" viewBox="0 0 340 160" width="340" height="160" aria-hidden="true">
      ${handle(16, 66, 6, 22)}${handle(142, 192, 6, 22)}
      <rect class="akb-body" x="4" y="22" width="200" height="134" rx="12"/>
      <rect class="akb-face" x="16" y="34" width="176" height="82" rx="8"/>
      <text class="akb-pct" x="26" y="88">${pct(b)}</text>
      <text class="akb-lbl" x="128" y="56">WATTS</text>
      <text class="akb-lbl" x="128" y="68">IN</text>
      <text class="akb-in" x="128" y="100">${inW}</text>
      <rect class="akb-trim" x="16" y="124" width="176" height="3" rx="1.5"/>
      <rect class="akb-track" x="16" y="138" width="176" height="7" rx="3.5"/>${bar(16, 176, b)}
      ${hasExp ? `${handle(224, 252, 50, 62)}${handle(298, 326, 50, 62)}
      <rect class="akb-body" x="214" y="62" width="122" height="94" rx="12"/>
      <rect class="akb-face" x="224" y="72" width="102" height="48" rx="7"/>
      <text class="akb-lbl" x="234" y="89">EXPANSION</text>
      <text class="akb-xp" x="234" y="113">${pct(x)}</text>
      <rect class="akb-trim" x="224" y="126" width="102" height="3" rx="1.5"/>
      <rect class="akb-track" x="224" y="138" width="102" height="7" rx="3.5"/>${bar(224, 102, x)}` : ''}
    </svg>`;
  }

  function render() {
    const r = saved.reading;
    const tag = busy ? note || 'READING…' : note ? note : r ? `NUMBERS FROM ${ago(r.at).toUpperCase()}` : saved.id ? 'TAP TO GET ITS NUMBERS' : 'TAP TO SET UP';
    host.innerHTML = `<h2>ANKER C1000</h2><span class="help stag">${tag}</span>${document.body.classList.contains('radar') ? drawBig(r) : draw(r)}` +
      (why && !busy ? `<span class="help snote ak-why">${why}</span>` : r ? `<span class="sv"><i>WATTS OUT</i><b>${r.outW === null || r.outW === undefined ? '--' : r.outW}</b></span>` : '<span class="help snote">Tap to get its numbers.</span>');
    host.classList.toggle('busy', busy);
  }

  async function findDevice() {
    if (device) return device;
    if (saved.id && navigator.bluetooth.getDevices) {
      try { device = (await navigator.bluetooth.getDevices()).find((d) => d.id === saved.id) || null; } catch (e) {}
      if (device) return device;
    }
    device = await navigator.bluetooth.requestDevice(A.PICK);
    saved.id = device.id; saved.name = device.name || 'Anker'; save();
    return device;
  }

  async function tap() {
    if (busy || !navigator.bluetooth) return;
    busy = true; note = 'CONNECTING…'; why = ''; steps = []; render();
    if (L && L.rest) L.rest(true);    // hold the wheel's controller visits so there's room for one more link
    try {
      const d = await findDevice();
      const reading = await A.read(d, {
        log: (t) => { steps.push(t); const st = /^Step: (.*)/.exec(t); if (st) { note = st[1].toUpperCase() + '…'; render(); } if (/^[←→]/.test(t)) { note = `SHAKING HANDS… ${steps.filter((x) => /^[←→]/.test(x)).length}`; render(); } },
        confirm: () => { note = 'PRESS THE C1000’S IOT BUTTON'; render(); },
      });
      saved.reading = reading; save(); note = '';
    } catch (e) {
      if (/cancel|chosen/i.test(e.message)) note = '';
      else {
        note = 'NO NUMBERS · TAP TO TRY AGAIN';
        // Say in plain words how far it got, so a screenshot tells Claude where it stopped.
        const m = e.message, last = steps.filter((x) => /^[←→]/.test(x)).slice(-2).join(' ');
        why = /could not connect/i.test(m) ? 'Couldn’t connect. Is the Anker app closed on the phone?'
          : /disconnected/i.test(m) ? `It hung up during the handshake.${last ? ' Last: ' + last : ''}`
          : /no answer/i.test(m) ? 'Connected, but it never answered the handshake.'
          : /stalled/i.test(m) ? `Handshake started, then it went quiet. Last: ${last}`
          : /no reading came/i.test(m) ? 'Handshake worked, but no numbers came.'
          : `${m}${last ? ' · Last: ' + last : ''}`;
        // Wrong device, or one Chrome hid services on: forget it so the next tap asks again.
        if (/no Anker service|older Anker/i.test(m)) { delete saved.id; save(); device = null; why += ' · Tap to pick again.'; }
        why = why.replace(/[<>&]/g, '');
      }
    } finally {
      if (L && L.rest) L.rest(document.hidden);
      busy = false; render();
    }
  }

  host.addEventListener('click', tap);
  host.addEventListener('keydown', (e) => { if (e.key === 'Enter') tap(); });
  render();
  setInterval(() => { if (!busy) render(); }, 30000);
  new MutationObserver(() => { if (!busy) render(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();

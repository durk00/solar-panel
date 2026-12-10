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
  // Dec 9, 19:32, William: in LITE the bottom line of every bank card ran under the floor. The floor got
  // taller with this card, so the page now measures the floor and keeps the cards clear of it.
  const setFloorH = () => document.documentElement.style.setProperty('--floor-h', `${floor.offsetHeight}px`);
  try { new ResizeObserver(setFloorH).observe(floor); } catch (e) { window.addEventListener('resize', setFloorH); }
  setFloorH();
  document.body.classList.add('has-anker');

  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };
  let busy = false, note = '', device = null, why = '', steps = [];

  // Same ring colors as the batteries: amber up to 65, toward blue through the 70s, deep blue at 100.
  const AMBER = [255, 179, 71], SKY = [120, 176, 255], DEEP = [38, 92, 232];
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
  const GOLD = [255, 222, 160], ICE = [178, 208, 255];   // Dec 9: no gray in the 70s, same as the rings
  const socColor = (s) => `rgb(${(s <= 65 ? AMBER : s < 72 ? mix(AMBER, GOLD, (s - 65) / 7) : s < 76 ? mix(GOLD, ICE, (s - 72) / 4) : s < 80 ? mix(ICE, SKY, (s - 76) / 4) : mix(SKY, DEEP, (s - 80) / 20)).join(',')})`;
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

  // 18:08, William sent a photo of his: charcoal bodies with rounded corners, a warm yellow light bar
  // across the top of the C1000, a small black screen in the middle, teal lights in the side vents
  // and a teal-ringed button on the expansion. 18:12: the two set apart, joined by the thick black
  // expansion cable. 18:16: it's stiff; it leaves the C1000 a quarter of the way up and enters the
  // expansion at its middle. No logo needed, and the expansion can be slimmer than
  // the real one. The numbers glow on the screens; the face is otherwise plain.
  function drawBig(r) {
    const b = r && r.battery, x = r && r.expansion, hasExp = !r || r.expansions === null || r.expansions > 0;
    const inW = r && r.inW !== null && r.inW !== undefined ? r.inW : '--';
    const bar = (x0, y, w, v) => v === null || v === undefined ? '' : `<rect x="${x0}" y="${y}" width="${Math.max(0, Math.min(100, v)) / 100 * w}" height="6" rx="3" fill="${socColor(v)}"/>`;
    const vents = (x0, y0, y1) => [0, 5].map((d) => `<line class="akb-vent" x1="${x0 + d}" y1="${y0}" x2="${x0 + d}" y2="${y1}"/>`).join('');
    return `<svg class="ak-draw ak-big-draw" viewBox="0 0 390 160" width="390" height="160" aria-hidden="true">
      <rect class="akb-body" x="4" y="10" width="200" height="146" rx="14"/>
      <rect class="akb-light" x="18" y="22" width="166" height="7" rx="3.5"/>
      <rect class="akb-face" x="34" y="40" width="140" height="74" rx="6"/>
      <text class="akb-pct" x="42" y="86">${pct(b)}</text>
      <text class="akb-lbl" x="124" y="58">WATTS</text>
      <text class="akb-lbl" x="124" y="69">IN</text>
      <text class="akb-in" x="124" y="98">${inW}</text>
      <rect class="akb-track" x="34" y="124" width="140" height="6" rx="3"/>${bar(34, 124, 140, b)}
      ${vents(188, 50, 140)}
      ${hasExp ? `<path class="akb-cable-edge" d="M211 120 C228 127 249 125 267 117"/>
      <path class="akb-cable" d="M211 120 C228 127 249 125 267 117"/>
      <rect class="akb-plug" x="203" y="114" width="9" height="12" rx="2"/><rect class="akb-plug" x="266" y="111" width="9" height="12" rx="2"/>
      <rect class="akb-body" x="264" y="78" width="122" height="78" rx="14"/>
      <rect class="akb-face" x="274" y="90" width="76" height="42" rx="6"/>
      <text class="akb-lbl" x="281" y="104">EXPANSION</text>
      <text class="akb-xp" x="281" y="126">${pct(x)}</text>
      <circle class="akb-ring" cx="366" cy="104" r="8"/><circle class="akb-dot" cx="366" cy="104" r="2.5"/>
      <rect class="akb-track" x="274" y="140" width="96" height="6" rx="3"/>${bar(274, 140, 96, x)}
      ${vents(375, 122, 146)}` : ''}
    </svg>`;
  }

  // 19:48, William: the LITE drawing looked squished; it now uses the same drawing as RADAR, sized to LITE's floor.
  void draw;
  function render() {
    const r = saved.reading;
    const tag = busy ? note || 'READING…' : note ? note : r ? `NUMBERS FROM ${ago(r.at).toUpperCase()}` : saved.id ? 'TAP TO GET ITS NUMBERS' : 'TAP TO SET UP';
    host.innerHTML = `<h2>ANKER C1000</h2><span class="help stag">${tag}</span>${drawBig(r)}` +
      (why && !busy ? `<span class="help snote ak-why">${why}</span>` : r ? `<span class="sv"><i>WATTS OUT</i><b>${r.outW === null || r.outW === undefined ? '--' : r.outW}</b></span>` : '<span class="help snote">Tap to get its numbers.</span>');
    host.classList.toggle('busy', busy);
  }

  async function findDevice(quiet) {
    if (device) return device;
    if (saved.id && navigator.bluetooth.getDevices) {
      try { device = (await navigator.bluetooth.getDevices()).find((d) => d.id === saved.id) || null; } catch (e) {}
      if (device) return device;
    }
    if (quiet) throw new Error('quiet: not found without asking');   // Chrome's list needs a tap
    device = await navigator.bluetooth.requestDevice(A.PICK);
    saved.id = device.id; saved.name = device.name || 'Anker'; save();
    return device;
  }

  async function tap(auto) {
    if (busy || !navigator.bluetooth) return;
    auto = auto === true; lastTry = Date.now();
    busy = true; note = auto ? 'CHECKING ON ITS OWN…' : 'CONNECTING…'; if (!auto) why = ''; steps = []; render();
    if (L && L.hold) L.hold(true); else if (L && L.rest) L.rest(true);    // hold the wheel's controller visits so there's room for one more link
    try {
      const hooks = {
        log: (t) => { steps.push(t); const st = /^Step: (.*)/.exec(t); if (st) { note = st[1].toUpperCase() + '…'; render(); } if (/^[←→]/.test(t)) { note = `SHAKING HANDS… ${steps.filter((x) => /^[←→]/.test(x)).length}`; render(); } },
        confirm: () => { note = 'PRESS THE C1000’S IOT BUTTON'; render(); },
      };
      let reading;
      try { reading = await A.read(await findDevice(auto), hooks); }
      catch (e) {
        // Dec 9, William: with the page open a long time it failed twice, and a refresh fixed it.
        // Chrome's handle on the C1000 can go stale; a refresh gets a fresh one. So do what the
        // refresh did: drop the handle, get a fresh one from Chrome, and try once more.
        if (auto || !/could not connect|disconnected|no answer/i.test(e.message)) throw e;   // a check on its own stays light: no second round
        device = null; note = 'TRYING A FRESH CONNECTION…'; render();
        // 15:58: four tries failed, then a tap a few seconds later went straight in. Give the C1000 and the
        // Chromebook's Bluetooth that same few seconds to settle before the fresh round.
        await new Promise((r) => setTimeout(r, 5000));
        reading = await A.read(await findDevice(true), hooks);
      }
      saved.reading = reading; save(); note = ''; why = ''; host.title = 'Tap to read the Anker C1000';
    } catch (e) {
      // A check on its own that fails says nothing: the last numbers stay up with their age showing.
      if (auto) note = '';
      else if (/cancel|chosen/i.test(e.message)) note = '';
      else {
        // 15:57, William: when all the tries fail, just say tap again. The last numbers stay up with their
        // age; the reason (for Claude) goes in the hover text instead of on the card.
        note = 'DIDN’T CONNECT · TAP TO TRY AGAIN';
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
        host.title = `Last try: ${why}`;
        // Only the cases a tap can't fix (wrong device picked) stay on the card.
        if (!/pick again/i.test(why)) why = '';
      }
    } finally {
      if (L && L.hold) L.hold(false); else if (L && L.rest) L.rest(document.hidden);
      busy = false; render();
    }
  }

  host.addEventListener('click', () => tap());
  host.addEventListener('keydown', (e) => { if (e.key === 'Enter') tap(); });
  // 18:24, William: "even every 45 minutes would be fine." It checks on its own every 45 minutes
  // while the page is open on screen (not when it's minimized), after a tap has set it up. If a
  // check fails (the Anker app has it, it's out of range) it waits 10 minutes and tries again.
  const EVERY = 45 * 60000, RETRY = 10 * 60000;
  let lastTry = 0;
  setInterval(() => {
    if (busy || document.hidden || !saved.id || !saved.reading) return;
    if (Date.now() - saved.reading.at >= EVERY && Date.now() - lastTry >= RETRY) tap(true);
  }, 60000);
  render();
  setInterval(() => { if (!busy) render(); }, 30000);
  new MutationObserver(() => { if (!busy) render(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
})();

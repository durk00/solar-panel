// SOLAR HUB · THE RADAR LOOK (Dec 8, 2026).
//
// A second look for the same console, flipped with the LOOK button. William: "a solar terminal ...
// doesn't have to be square, it could be round ... amber ... when they're charging, a blue outline."
//
//   Each bank is a round instrument. Battery banks: a charge ring with the % in the middle.
//   Controller-only banks: a voltmeter needle (volts, not a guessed %).
//   Charging: a blue ring that flows clockwise, faster the harder it charges. Being drawn down: a dim
//   amber ring flowing the other way. Resting: no ring, no motion. Direction tells them apart even if
//   blue and amber ever look alike to him.
//   Warning: a bright white flashing outline and the word.
//   Across the top: the sun's real arc over Centre Hall today, worked out on the Chromebook (works
//   offline, no weather service).
//
// Light on a 4 GB Chromebook: each instrument is built once and only its numbers and angles change;
// the only motion is one dashed ring per charging bank.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const here = () => (window.Place ? window.Place.get() : { lat: 40.85, lon: -77.69 });   // Dec 9: place.js (Centre Hall until changed)
  const KEY = 'solarhub_look';
  let api = null, built = false, wheel = null;
  const slotFor = (b) => (b === 6 ? 'vic-solar' : `b${b}-rd`);
  const els = {};                     // bank -> { svg parts, text parts }
  const $ = (id) => document.getElementById(id);
  const on = () => document.body.classList.contains('radar');

  // ---- the sun over Centre Hall ----
  const rad = Math.PI / 180;
  function sun(now = new Date()) {
    const start = Date.UTC(now.getUTCFullYear(), 0, 0), n = Math.floor((now - start) / 864e5);
    const B = (360 / 365) * (n - 81) * rad;
    const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);       // minutes
    const P = here(), dec = 23.44 * Math.sin(B) * rad, lat = P.lat * rad;
    const noon = 720 - 4 * P.lon - eot;                                                     // UTC minutes
    const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
    const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad;
    const mins = now.getUTCHours() * 60 + now.getUTCMinutes() + now.getUTCSeconds() / 60;
    const elev = (m) => Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(((m - noon) / 4) * rad)) / rad;
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const at = (m) => new Date(day.getTime() + m * 60000);
    return { rise: at(noon - 4 * H), set: at(noon + 4 * H), noonEl: elev(noon), el: elev(mins), frac: (mins - (noon - 4 * H)) / (8 * H) };
  }
  const hm = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function drawSun() {
    const s = sun(), W = 1000, x0 = 70, x1 = 930, base = 74, top = 14;
    const peak = base - top;
    const y = (el) => base - (Math.max(el, 0) / Math.max(s.noonEl, 1)) * peak;
    let path = '';
    for (let i = 0; i <= 40; i++) { const f = i / 40; path += `${i ? 'L' : 'M'}${x0 + f * (x1 - x0)},${base - Math.sin(f * Math.PI) * peak} `; }
    const up = s.frac > 0 && s.frac < 1;
    const f = Math.max(0, Math.min(1, s.frac)), mx = x0 + f * (x1 - x0), my = up ? base - Math.sin(f * Math.PI) * peak : base;
    const word = up ? `SUN ${Math.round(s.el)}° UP · SETS ${hm(s.set)}` : s.frac <= 0 ? `SUN DOWN · RISES ${hm(s.rise)}` : `SUN DOWN · SET ${hm(s.set)}`;
    $('rsun').innerHTML = `<svg viewBox="0 0 ${W} 92" preserveAspectRatio="xMidYMid meet" aria-label="${word}">
      <line x1="30" y1="${base}" x2="970" y2="${base}" class="r-dim" stroke-width="1"/>
      <path d="${path}" fill="none" class="r-dim" stroke-width="1.5" stroke-dasharray="3 6"/>
      ${up ? `<path d="${path.split(' ').slice(0, Math.max(2, Math.round(f * 40) + 1)).join(' ')}" fill="none" class="r-amber" stroke-width="2"/>` : ''}
      <circle cx="${mx}" cy="${my}" r="${up ? 9 : 6}" class="${up ? 'r-sun' : 'r-sundown'}"/>
      <text x="${x0}" y="${base + 15}" class="r-lab" text-anchor="middle">RISE ${hm(s.rise)}</text>
      <text x="${x1}" y="${base + 15}" class="r-lab" text-anchor="middle">SET ${hm(s.set)}</text>
      <text x="500" y="${base + 15}" class="r-lab r-bright" text-anchor="middle">${word}</text></svg>`;
  }

  // ---- one round instrument per bank ----
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const RING = 2 * Math.PI * 70;
  // Dec 13, 19:25, William: "the needle looks one notch behind the actual reading." The outer ring was 60
  // decorative marks, 6° apart with a big one at 12 o'clock, while the scale ran 11.5–14.8 V over 240° (72.7° a
  // volt), so 13.0 sat 10.9° left of the top mark and 13.2 landed just past it: read against the ring, 13.1.
  // The ring is a true scale now: 13.0 V on the top mark, one mark per 0.1 V (7.5°, so 75° a volt), a long mark
  // on every whole volt with its label, a middle one on each half volt. 11.4–14.6 V is exactly ±1.6 V = ±120°,
  // so the arc keeps its 240° and its gap at the bottom; above 14.6 the needle rests on the end mark.
  const VMIN = 11.4, VMAX = 14.6, SWEEP = 240;       // voltmeter scale: 0.1 V = 7.5°, 13.0 V straight up
  // Dec 13, William: "the sender gauge says 13.2, the needle's sitting at 13.1." The needle and the fill now
  // take the volts as printed (to the tenth), so a Victron reading of 13.16 that prints 13.2 puts the needle
  // on 13.2, not 13.16. (The Redodos report tenths already.) The fill's round end is gone too; see radar.css.
  const vTenth = (v) => Math.round(v * 10) / 10;
  const vAngle = (v) => -SWEEP / 2 + (Math.max(VMIN, Math.min(VMAX, vTenth(v))) - VMIN) / (VMAX - VMIN) * SWEEP;
  function build() {
    const host = $('rbanks');
    // 10:34, William: Battery 1 on the left, Battery 5 on the right (the WattCycles only); all five
    // controllers plus B6 (the Victron) ride the wheel, so only one controller is ever connected.
    host.innerHTML = '<div class="rside" data-side="1"></div><div class="rwheel"></div><div class="rside" data-side="5"></div><div class="rdots"></div>';
    const drum = host.querySelector('.rwheel'), faces = [];
    ['bat1', 'bat5', 1, 2, 3, 4, 5, 6].forEach((key) => {
      const battery = typeof key === 'string', bank = battery ? +key.slice(3) : key;
      const card = document.createElement('div'); card.className = 'rg'; card.tabIndex = 0; card.dataset.bank = bank;
      card.dataset.tab = !battery && (bank === 1 || bank === 5) ? 'controller' : 'battery';
      const svg = el('svg', { viewBox: '0 0 200 200', class: 'rg-svg', 'aria-hidden': 'true' });
      const g = {};
      if (battery) for (let i = 0; i < 60; i++) {   // tick marks around the dial (6° = 2.5%; 0 / 50 / 100 sit on long ones)
        const a = (i * 6) * rad, long = i % 5 === 0, r1 = long ? 83 : 87;   // Dec 16: a little longer, into the space the outer ring left
        el('line', { x1: 100 + Math.sin(a) * r1, y1: 100 - Math.cos(a) * r1, x2: 100 + Math.sin(a) * 94, y2: 100 - Math.cos(a) * 94, class: long ? 'r-tick' : 'r-tick r-faint' }, svg);
      } else for (let n = Math.round(VMIN * 10); n <= Math.round(VMAX * 10); n++) {   // the voltmeter's scale: one mark per 0.1 V
        const a = vAngle(n / 10) * rad, whole = n % 10 === 0, half = n % 5 === 0, r1 = whole ? 80 : half ? 84 : 87;   // Dec 16: longer, see radar.css
        el('line', { x1: 100 + Math.sin(a) * r1, y1: 100 - Math.cos(a) * r1, x2: 100 + Math.sin(a) * 94, y2: 100 - Math.cos(a) * 94, class: whole ? 'r-tick r-major' : half ? 'r-tick' : 'r-tick r-faint', 'data-v': (n / 10).toFixed(1) }, svg);
      }
      g.flow = el('circle', { cx: 100, cy: 100, r: 80, class: 'r-flow', fill: 'none' }, svg);
      g.dots = el('circle', { cx: 100, cy: 100, r: 80, class: 'r-dots', fill: 'none' }, svg);   // a dark dot in the middle of each blue piece
      g.warn = el('circle', { cx: 100, cy: 100, r: 97, class: 'r-warn', fill: 'none' }, svg);
      const arcPath = (r) => { const a0 = -SWEEP / 2 * rad, a1 = SWEEP / 2 * rad; return `M${100 + Math.sin(a0) * r},${100 - Math.cos(a0) * r} A${r},${r} 0 1 1 ${100 + Math.sin(a1) * r},${100 - Math.cos(a1) * r}`; };
      if (battery) {
        // Dec 13, William: Battery 1 / 5 match the centre dials. No full thick circle: the same 240° arc inside
        // the marks, over the top with the gap at the bottom. It fills with the % the battery's BMS reports
        // (0% at the left end, 100% at the right end), not a voltage guess. The % is written in the middle.
        el('path', { d: arcPath(70), class: 'r-track', fill: 'none' }, svg);
        g.arc = el('path', { d: arcPath(70), class: 'r-arc r-socarc', fill: 'none', pathLength: 100, 'stroke-dasharray': '0 100' }, svg);
        [0, 50, 100].forEach((p) => { const a = (-SWEEP / 2 + p / 100 * SWEEP) * rad; el('text', { x: 100 + Math.sin(a) * 52, y: 104 - Math.cos(a) * 52, class: 'r-lab r-soclab', 'text-anchor': 'middle' }, svg).textContent = p; });
        g.big = el('text', { x: 100, y: 112, class: 'r-big', 'text-anchor': 'middle' }, svg);
        g.small = el('text', { x: 100, y: 152, class: 'r-lab', 'text-anchor': 'middle' }, svg);
      } else {
        // Dec 13, William: the centre dials get the same half grey track as Battery 1 / 5 (240°, over the top,
        // gap at the bottom), with the electron riding it. It fills blue along the voltage scale while charging
        // (all blue once the controller says Float), amber while the load output draws, grey only when idle.
        el('path', { d: arcPath(70), class: 'r-track', fill: 'none' }, svg);
        g.fill = el('path', { d: arcPath(70), class: 'r-arc r-ctlfill', fill: 'none', pathLength: 100, 'stroke-dasharray': '0 100' }, svg);
        g.fill.style.opacity = '0';
        [12, 13, 14].forEach((v) => { const a = vAngle(v) * rad; el('text', { x: 100 + Math.sin(a) * 54, y: 104 - Math.cos(a) * 54, class: 'r-lab', 'text-anchor': 'middle' }, svg).textContent = v; });
        g.needle = el('line', { x1: 100, y1: 100, x2: 100, y2: 36, class: 'r-needle' }, svg);
        g.needle.style.transform = `rotate(${-SWEEP / 2}deg)`;
        el('circle', { cx: 100, cy: 100, r: 5, class: 'r-hub' }, svg);
        g.big = el('text', { x: 100, y: 150, class: 'r-big r-mid', 'text-anchor': 'middle' }, svg);
        g.small = el('text', { x: 100, y: 170, class: 'r-lab', 'text-anchor': 'middle' }, svg);
      }
      if (battery) {   // 15:31: a white dot rides the ring on Battery 1 / 5: forward charging, backward drawn down
        const dial = document.createElement('div'); dial.className = 'rg-dial';
        dial.appendChild(svg);
        g.orbit = document.createElement('div'); g.orbit.className = 'bat-orbit'; g.orbit.innerHTML = '<b class="trail"></b><i></i>';   // 15:59: an electron, a glowing core with a comet tail
        // Dec 13, William: the white line flashing along the bottom and right edge. The electron's layer is a
        // square that turns, and at 45° its corners reach about a fifth past the dial; with Battery 5 against
        // the right edge of a narrow window that made the page a few pixels too wide, so Chrome flashed its
        // scrollbars. It now turns inside a still box that clips those empty corners. Nothing visible is cut.
        // Dec 13 (later): the arc is 240° now, so the electron rides it like the controllers' does, inside the
        // same still mask (which also keeps its turning corners from widening the page).
        dial.classList.add('rg-ctl', 'rg-bat');
        const box = document.createElement('div'); box.className = 'ctl-arcmask';
        box.appendChild(g.orbit); dial.appendChild(box);
        card.appendChild(dial);
      } else {
        // Dec 10, 16:47, William: the electron on the controllers too, riding the dark gray arc while it's
        // charging, then starting over at the beginning. Same cheap trick as the batteries: one layer that
        // turns (the graphics chip does it, not the processor), paused whenever the controller isn't charging.
        // A fixed mask hides the gap at the bottom, so the electron fades out at the top of the scale and back in at the bottom.
        const dial = document.createElement('div'); dial.className = 'rg-dial rg-ctl';
        dial.appendChild(svg);
        const mask = document.createElement('div'); mask.className = 'ctl-arcmask';
        g.orbit = document.createElement('div'); g.orbit.className = 'bat-orbit'; g.orbit.innerHTML = '<b class="trail"></b><i></i>';
        mask.appendChild(g.orbit); dial.appendChild(mask);
        card.appendChild(dial);
      }
      // Dec 16, William: a magnifying glass in the top-right corner of every dial; hold it to read from across the room
      if (window.Magnify) card.querySelector('.rg-dial').insertAdjacentHTML('beforeend', window.Magnify.button());
      const t = document.createElement('div'); t.className = 'rg-text';
      t.innerHTML = '<div class="rg-name"></div><div class="rg-l1"></div><div class="rg-l2"></div><div class="rg-l3"></div><div class="rg-w"></div>';
      card.appendChild(t);
      if (battery) host.querySelector(`[data-side="${bank}"]`).appendChild(card);
      else { card.classList.add('rface'); drum.appendChild(card); faces.push(card); }
      els[key] = { solid: true,   // 14:35: every ring is solid now (blue = charging, dim amber = drawn down); only the wheel moves
        card, g, name: t.children[0], l1: t.children[1], l2: t.children[2], l3: t.children[3], w: t.children[4], flowKey: '' };
    });
    // The dial at the top of the wheel is the one connected (Link.focus); B6 is the Victron charge controller.
    if (window.Wheel) wheel = window.Wheel.mount(drum, faces, [1, 2, 3, 4, 5, 6], host.querySelector('.rdots'), {
      onApproach: (label) => { if (on() && window.Link) window.Link.focus(slotFor(label)); },
      onLeave: (label) => { if (window.Link) window.Link.release(slotFor(label)); },
      onHidden: () => { if (window.Link) window.Link.unfocus(); },
    });
    // Battery 1 / 5: one click opens the box, a double-click pauses or wakes the battery (12:47). The single
    // click waits a moment so a double-click doesn't open the box first.
    let clickT = 0;
    // Dec 9, 15:36, William: only a click inside the dial itself opens anything, not the words around it,
    // so a stray click near a dial doesn't pull up a box.
    const inDial = (e, c) => {
      const svg = c.querySelector('.rg-svg'); if (!svg) return false;
      const r = svg.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      return Math.hypot(e.clientX - cx, e.clientY - cy) <= Math.min(r.width, r.height) / 2;
    };
    host.addEventListener('click', (e) => {
      const c = e.target.closest('[data-bank]'); if (!c || !api || !inDial(e, c)) return;
      const open = () => api.detail(c.dataset.bank === '6' ? 'V' : +c.dataset.bank, c.dataset.tab);
      if (!c.closest('.rside')) return open();
      clearTimeout(clickT); clickT = setTimeout(open, 280);
    });
    host.addEventListener('dblclick', (e) => {
      const c = e.target.closest('.rside [data-bank]'); if (!c || !window.Link || !inDial(e, c)) return;
      clearTimeout(clickT);
      const slot = `b${c.dataset.bank}-wc`, rec = window.Link.records().find((r) => r.slot === slot);
      if (rec) window.Link.pause(slot, !rec.paused);
    });
    host.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = e.target.closest('[data-bank]'); if (c && api) api.detail(c.dataset.bank === '6' ? 'V' : +c.dataset.bank, c.dataset.tab); } });
    built = true;
  }
  // 16:04, William: no green. Amber when low; shifting from amber toward blue through the high 60s-70s;
  // blue from 80, getting deeper as it fills (darker at 100 than at 80, so brightness tells it too).
  const AMBER = [255, 179, 71], GOLD = [255, 222, 160], ICE = [178, 208, 255], SKY = [120, 176, 255], DEEP = [38, 92, 232], GRASS = [38, 150, 52];
  function socColor(soc) {
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
    // Dec 9, 13:14, William: "when the 2 batteries hit 86%, make that deep grass green."
    if (soc >= 86) return GRASS;
    if (soc <= 65) return AMBER;
    // Dec 9: a straight amber-to-blue blend went silver-gray in the 70s (74% looked gray). Now it goes
    // amber -> pale gold -> pale blue -> sky, so the 70s stay bright and read as turning from amber to blue.
    if (soc < 72) return mix(AMBER, GOLD, (soc - 65) / 7);
    if (soc < 76) return mix(GOLD, ICE, (soc - 72) / 4);
    if (soc < 80) return mix(ICE, SKY, (soc - 76) / 4);
    return mix(SKY, DEEP, (soc - 80) / 20);
  }
  const SHORT = { 0: 'OFF', 1: 'STARTING', 2: 'MPPT', 3: 'EQUALIZE', 4: 'BOOST', 5: 'FLOAT', 6: 'LIMITING' };
  // The Redodo stage spot isn't confirmed yet (it said Off while charging), so amps decide: current flowing = CHARGING.
  const charging = (l) => l && l.chargeA >= 0.05;
  // 17:03, William: the fridge's control panel alone draws about 1 W around the clock; only 5 W and up counts as a draw
  const LOAD_W = 5;
  // Dec 15, William: amber means low volts now, not a draw. "Just make thirteen amber ... the rest are the normal
  // blue." The centre dials' fill and every outer ring are blue above 13.0 V and amber at 13.0 V and below,
  // whether charging or drawn down. A draw still shows: the electron runs backward and the LOAD line stays.
  // Judged on the volts as printed: tenths on the controllers (13.04 prints 13.0 = amber), hundredths on Battery 1 / 5.
  const LOW_V = 13.0;
  const lowV = (v, places = 1) => v != null && isFinite(v) && Math.round(v * 10 ** places) / 10 ** places <= LOW_V;
  const stageWord = (st, l) => (charging(l) ? (st && !st.unconfirmed && st.code >= 2 ? SHORT[st.code] : 'CHARGING') : l ? 'NOT CHARGING' : '');
  /** The amps | watts row under a controller's voltmeter. */
  function aw(e, amps, watts, blank) {
    const html = blank ? '' : `<span><i>AMPS</i> ${amps == null ? '—' : api.f1(amps)}</span><span><i>WATTS</i> ${watts == null ? '—' : Math.round(watts)}</span>`;
    if (e.l1.innerHTML !== html) { e.l1.innerHTML = html; e.l1.classList.toggle('rg-aw', !blank); }
  }
  const put = (node, text) => set(node, text);
  const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function flow(e, mode, speed, low) {   // mode: 'charge' | 'draw' | ''; low: volts at or under 13.0 (ring goes amber)
    const key = mode + ':' + speed + ':' + !!low;
    if (e.flowKey === key) return;  // don't restart the motion unless it changed
    e.flowKey = key;
    // 11:06, William: on Battery 1 / Battery 5 a solid ring, like the WattCycle app: solid blue = charging,
    // solid dim amber = being drawn down, none = resting. Only the controllers' rings spin.
    e.g.flow.setAttribute('class', 'r-flow' + (mode ? ' r-' + mode : '') + (mode && low ? ' r-low' : '') + (e.solid ? ' r-solid' : ''));
    e.g.flow.style.animationDuration = mode && !e.solid ? speed + 's' : '';
    // 14:11: the smooth spin repainted each dial up to 60 times a second (Task Manager: 35% CPU). In small
    // ticks, about 8 a second whatever the speed, it looks the same at this pace for a fraction of the work.
    const ticks = mode && !e.solid ? `steps(${Math.max(5, Math.round(speed * 6))})` : '';   // ~6 ticks a second
    e.g.flow.style.animationTimingFunction = ticks; e.g.dots.style.animationTimingFunction = ticks;
    e.g.dots.setAttribute('class', 'r-dots' + (mode && !e.solid ? ' r-' + mode : ''));
    e.g.dots.style.animationDuration = mode ? speed + 's' : '';
  }
  /** The centre dials' track: how far along the voltage scale while charging or drawn down, empty idle.
   *  Blue above 13.0 V, amber at 13.0 V and below (Dec 15, William). */
  const vPct = (v) => (Math.max(VMIN, Math.min(VMAX, vTenth(v))) - VMIN) / (VMAX - VMIN) * 100;
  function ctlFill(e, volts, mode, full) {
    const f = e.g.fill; if (!f) return;
    const kind = volts == null ? '' : mode === 'draw' ? 'draw' : mode === 'charge' || full ? 'charge' : '';
    const pct = kind ? (kind === 'charge' && full ? 100 : Math.round(vPct(volts) * 10) / 10) : 0;
    const dash = `${pct} 100`, col = lowV(volts) ? 'var(--amber)' : 'var(--blue)';
    if (f.style.strokeDasharray !== dash) f.style.strokeDasharray = dash;
    if (f.style.stroke !== col) f.style.stroke = col;
    f.style.opacity = kind && pct > 0 ? '1' : '0';
    f.dataset.kind = kind; f.dataset.pct = pct;
  }
  function updateVictron(e) {
    const s = api.state['vic-solar'], d = s && s.data && s.data.kind === 'solar' ? s.data : null, set = api.records().some((r) => r.slot === 'vic-solar');
    put(e.name, 'B6 · VICTRON SOLAR');
    let mode = '', speed = 6, low = false;
    if (d) {
      e.g.needle.style.transform = `rotate(${vAngle(d.volts)}deg)`;
      put(e.g.big, api.f1(d.volts) + ' V'); put(e.g.small, String(d.state).toUpperCase());
      aw(e, d.amps, d.pvW);
      put(e.l2, d.yieldKWh != null ? `TODAY ${api.f2(d.yieldKWh)} kWh` : '');
      if (d.amps >= 0.05) { mode = 'charge'; speed = Math.max(1.2, Math.min(8, 30 / d.amps)); }
      ctlFill(e, d.volts, mode, d.state === 'Float');
      low = lowV(d.volts);
    } else {
      ctlFill(e, null, '');
      e.g.needle.style.transform = `rotate(${-SWEEP / 2}deg)`;
      put(e.g.big, '—'); put(e.g.small, s && s.status === 'paused' ? 'DISCONNECTED' : ''); aw(e, null, null, true);   // Dec 12: Monitoring Off
      put(e.l2, set ? (s && s.note) || 'Listens while it’s up top' : 'Not set up yet (still on its way)');
    }
    put(e.l3, '');
    flow(e, mode, Math.round(speed * 10) / 10, low);
    // Dec 13, William: the Victron's electron was built with the dial but never switched on here, so its ring
    // turned blue with nothing riding it. Same line, same shared 6 s clock, as the other controllers.
    if (e.g.orbit) { const cls = 'bat-orbit' + (mode ? ' ' + mode : ''); if (e.g.orbit.className !== cls) { e.g.orbit.style.animationDelay = `-${(Date.now() % 6000) / 1000}s`; e.g.orbit.className = cls; } }
    const w = d && d.error ? `ERROR ${d.error}` : '';
    put(e.w, w); e.g.warn.setAttribute('class', 'r-warn' + (w ? ' r-on' : ''));
    e.card.classList.toggle('lit', api.DEMO || !!(s && s.at && s.at >= +(e.card.dataset.since || 0)));
    e.card.classList.toggle('rg-off', false);
  }
  function update(key) {
    if (key === 6) return updateVictron(els[6]);
    const battery = typeof key === 'string', bank = battery ? +key.slice(3) : key;
    const e = els[key], st = api.state;
    const wc = battery ? st[`b${bank}-wc`] : null, rd = battery ? null : st[`b${bank}-rd`];
    const miss = api.missing().filter((m) => m === `b${bank}-${battery ? 'wc' : 'rd'}`);
    const recs = api.records();
    set(e.name, battery ? `BATTERY ${bank}` : `BANK ${bank}${bank === 3 || bank === 4 ? ' · SOLAR ROOM' : ''}`);
    let warn = [], mode = '', speed = 6, low = false;
    if (battery) {
      const i = wc && wc.data && wc.data.info;
      const paused = !!(wc && wc.status === 'paused');
      e.card.classList.toggle('paused', paused);
      if (paused) {
        // Dec 12, William: Monitoring Off says DISCONNECTED on the dial, with no old numbers on it
        e.g.arc.style.strokeDasharray = '0 100'; e.g.arc.style.opacity = '0'; set(e.g.big, '—'); set(e.g.small, 'DISCONNECTED');
        set(e.l1, 'Monitoring off');
        set(e.l3, '');
      } else if (i) {
        { const c = socColor(i.soc).join(','); e.g.arc.style.stroke = `rgb(${c})`; e.g.arc.style.filter = `drop-shadow(0 0 4px rgba(${c},0.5))`; }
        // Dec 13: the outer ring now works like the centre dials' (blue while charging, dim amber while drawn
        // down), so the battery dials read the same way as the rest; the arc keeps the % colours.
        e.g.arc.style.strokeDasharray = `${Math.max(0, Math.min(100, i.soc))} 100`; e.g.arc.style.opacity = i.soc > 0 ? '1' : '0';
        set(e.g.big, i.soc + '%');
        set(e.g.small, `${api.f2(i.volts)} V`);
        set(e.l1, `${i.amps > 0 ? '+' : ''}${api.f2(i.amps)} A · ${Math.round(i.volts * i.amps)} W · ${i.tempsC.length ? api.f1(Math.max(...i.tempsC)) + '°C' : ''}`);
        set(e.l3, api.runway(i, bank));
        warn = api.batteryWarnings(wc.data);
        if (i.amps >= 0.5) { mode = 'charge'; speed = Math.max(1.2, Math.min(8, 30 / i.amps)); }
        // 17:26 / 18:13, William: Batteries 1 and 5 show as drawn down from 4 W
        else if (i.volts * i.amps <= -4) { mode = 'draw'; speed = Math.max(2, Math.min(10, 40 / -i.amps)); }
        low = lowV(i.volts, 2);
      } else {
        e.g.arc.style.strokeDasharray = '0 100'; e.g.arc.style.opacity = '0';
        set(e.g.big, '—'); set(e.g.small, '');
        set(e.l1, miss.includes(`b${bank}-wc`) ? 'Battery: tap to reconnect' : recs.some((r) => r.slot === `b${bank}-wc`) ? 'Waiting for the battery…' : 'Battery not set up');
        set(e.l3, '');
      }
      // Dec 9, 17:08, William: show when the battery is balancing its cells. The BMS says which cells it's
      // evening out right now; the line is empty the rest of the time.
      const bi = !paused && wc && wc.data && wc.data.info, bal = [];
      if (bi && bi.balancing) for (let c = 0; c < Math.min(32, bi.cellCount || 32); c++) if (bi.balancing & (1 << c)) bal.push(c + 1);
      set(e.l2, bal.length ? `BALANCING · CELL${bal.length > 1 ? 'S' : ''} ${bal.join(' & ')}` : '');
      e.l2.classList.toggle('rg-bal', bal.length > 0);
    } else {
      const l = rd && rd.data && rd.data.live;
      if (l) {
        e.g.needle.style.transform = `rotate(${vAngle(l.volts)}deg)`;
        set(e.g.big, api.f1(l.volts) + ' V');
        set(e.g.small, stageWord(rd.data.stage, l));
        aw(e, l.chargeA, l.chargeW);   // amps and watts going into the battery, as the Redodo app shows them
        set(e.l2, `PANELS ${api.f1(l.pvV)} V${l.controllerC == null ? '' : ` · CONTROLLER ${l.controllerC}°C`}`);
        if (charging(l)) { mode = 'charge'; speed = Math.max(1.2, Math.min(8, 30 / l.chargeA)); }
        // 16:57, William: Bank 5's controller runs the refrigerator off its LOAD terminals. Something drawing
        // there shows under the gauge, and with no sun the electron runs backward, like a battery drawn down.
        else if (l.loadW >= LOAD_W) mode = 'draw';
        const stg = rd.data.stage;
        ctlFill(e, l.volts, mode, mode !== 'draw' && !!(stg && !stg.unconfirmed && stg.code === 5));
        low = lowV(l.volts);
      } else {
        ctlFill(e, null, '');
        e.g.needle.style.transform = `rotate(${-SWEEP / 2}deg)`;
        set(e.g.big, '—'); set(e.g.small, rd && rd.status === 'paused' ? 'DISCONNECTED' : '');   // Dec 12: Monitoring Off
        aw(e, null, null, true);
        set(e.l2, miss.length ? 'Tap to reconnect' : rd && rd.note ? rd.note : recs.some((r) => r.slot === `b${bank}-rd`) ? 'Waiting for the controller…' : 'Not set up');
      }
      const ll = rd && rd.data && rd.data.live;
      set(e.l3, ll && ll.loadW >= LOAD_W ? `LOAD ${api.f2(ll.loadA)} A · ${ll.loadW} W` : '');
    }
    flow(e, mode, Math.round(speed * 10) / 10, low);
    // 16:08: both electrons run off one shared clock (a 6 s lap), so whenever both batteries are charging they
    // sit at the same point on their rings; one charging and one drawn down mirror each other.
    if (e.g.orbit) { const cls = 'bat-orbit' + (mode ? ' ' + mode : ''); if (e.g.orbit.className !== cls) { e.g.orbit.style.animationDelay = `-${(Date.now() % 6000) / 1000}s`; e.g.orbit.className = cls; } }
    const w = warn.join(' · ');
    set(e.w, w);
    e.card.classList.toggle('rg-warning', !!w);
    e.g.warn.setAttribute('class', 'r-warn' + (w ? ' r-on' : ''));
    const live = [wc, rd].some((s) => s && s.at && Date.now() - s.at < (s.staleAfter || 120000));   // a missed round doesn't dim a fresh reading
    e.card.classList.toggle('rg-off', !live);
    if (!battery) e.card.classList.toggle('lit', api.DEMO || !!(rd && rd.at && rd.at >= +(e.card.dataset.since || 0)));   // lit by a reading from this pass; stays lit through the eye-candy fade
    e.card.setAttribute('aria-label', `Bank ${bank}. ${e.g.big.textContent}. ${e.l1.textContent}. ${e.l2.textContent} ${w}`);
  }

  function draw(a) {
    api = a;
    if (!on()) return;
    if (!built) build();
    ['bat1', 'bat5', 1, 2, 3, 4, 5, 6].forEach(update);
    drawSun();
  }
  function setLook(radar) {
    document.body.classList.toggle('radar', radar);
    try { localStorage.setItem(KEY, radar ? 'radar' : 'plain'); } catch (e) {}
    const b = $('look'); if (b) b.textContent = radar ? 'LITE' : 'PRO';   // 16:49: the plain look is called LITE; Dec 9: the full look is PRO
    if (radar && api) { draw(api); if (wheel) wheel.refresh(); }   // the dial in the connect window gets the Bluetooth again
    else if (!radar && window.Link && window.Link.unfocus) window.Link.unfocus();
  }
  document.addEventListener('DOMContentLoaded', () => {
    let saved = 'radar'; try { saved = localStorage.getItem(KEY) || 'radar'; } catch (e) {}
    if (/[?&]look=radar/.test(location.search)) saved = 'radar';
    setLook(saved === 'radar');
    $('look').addEventListener('click', () => setLook(!on()));
    setInterval(() => { if (on()) drawSun(); }, 60000);
  });
  window.Radar = { draw };
})();

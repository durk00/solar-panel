// SOLAR HUB · A MESSAGE IN THE SUN'S ARCH (Dec 13, 2026).
//
// William: "Where the arch is, where the sun comes up, put Merry Christmas in there." Then: solid deep red,
// like Santa's suit, with "little tiny supernovas" going off inside the letters. Then: "Might as well add a
// Happy New Year ... click inside the arch and it brings up a menu ... you pick, it closes and there it is"
// in shiny gold, like the New Year's signs and masks.
//
// The words sit inside the sun's arc (radar.js drawSun), in their own SVG laid exactly over it with the same
// viewBox, so they line up at any window size and radar.js is left alone. Sparks are clipped to the letters.
//
// Tap the middle of the arch: a small menu lists the messages in season plus Off. The pick is kept through
// restarts. With no pick (or a pick out of season), it shows the date's default: Christmas through Dec 30,
// New Year from Dec 31.
//
// Dec 13, William added the major holidays: Easter in white and gold (the Church's colour for Easter Sunday),
// the 4th of July in red, white and blue, and the rest. Each is one line in MESSAGES with its words, look and dates.
(() => {
  // date helpers: Easter moves (computed), some holidays are "the Nth / last <weekday> of a month"
  const ymd = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const easter = (y) => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); };
  const nthDow = (y, mo, dow, n) => { const f = new Date(y, mo, 1); return new Date(y, mo, 1 + ((dow - f.getDay() + 7) % 7) + (n - 1) * 7); };
  const lastDow = (y, mo, dow) => { const l = new Date(y, mo + 1, 0); return new Date(y, mo, l.getDate() - ((l.getDay() - dow + 7) % 7)); };
  const near = (fn, before, after = 0) => (d) => { const t = ymd(d), h = fn(t.getFullYear()), ms = 864e5; return t >= new Date(h - before * ms) && t <= new Date(+h + after * ms); };
  const span = (m1, d1, m2, d2) => (d) => { const v = d.getMonth() * 100 + d.getDate(), lo = m1 * 100 + d1, hi = m2 * 100 + d2; return lo <= hi ? v >= lo && v <= hi : v >= lo || v <= hi; };
  const inXmas = span(11, 1, 0, 6), inNY = span(11, 1, 0, 15);
  // Each line: the words, the look (see LOOKS), when it's in the menu, and when it's the default with no pick.
  // Holidays come before Hump Day, so a holiday that falls on a Wednesday wins the default.
  const MESSAGES = [
    { id: 'xmas', text: 'Merry Christmas', look: 'red', when: inXmas, def: span(11, 1, 11, 30) },
    { id: 'newyear', text: 'Happy New Year', look: 'gold', when: inNY, def: span(11, 31, 0, 15) },
    { id: 'valentine', text: "Happy Valentine's Day", look: 'valentine', when: span(1, 7, 1, 14), def: span(1, 7, 1, 14) },
    { id: 'stpat', text: "Happy St. Patrick's Day", look: 'shamrock', when: span(2, 10, 2, 17), def: span(2, 10, 2, 17) },
    { id: 'easter', text: 'Happy Easter', look: 'easter', when: near(easter, 7, 1), def: near(easter, 7, 1) },           // Palm Sunday to the Monday after
    { id: 'memorial', text: 'Memorial Day', look: 'usa', when: near((y) => lastDow(y, 4, 1), 3), def: near((y) => lastDow(y, 4, 1), 3) },
    { id: 'pride', text: 'Happy Pride', look: 'pride', when: span(5, 1, 5, 30), def: span(5, 1, 5, 30) },
    { id: 'july4', text: 'Happy 4th of July', look: 'usa', when: span(5, 28, 6, 5), def: span(6, 1, 6, 5) },
    { id: 'halloween', text: 'Happy Halloween', look: 'halloween', when: span(9, 20, 9, 31), def: span(9, 20, 9, 31) },
    { id: 'veterans', text: 'Happy Veterans Day', look: 'usa', when: span(10, 8, 10, 11), def: span(10, 8, 10, 11) },
    { id: 'thanks', text: 'Happy Thanksgiving', look: 'autumn', when: near((y) => nthDow(y, 10, 4, 4), 4, 1), def: near((y) => nthDow(y, 10, 4, 4), 4, 1) },
    { id: 'humpday', text: 'Hump Day', look: 'amber', when: (d) => d.getDay() === 3, def: (d) => d.getDay() === 3 },
  ];
  // Looks other than red and gold: fill stops left to right, spark colours (flash, mid, fade), glow, sheen, flicker.
  // Everything is bright on dark, so each reads by brightness as well as colour.
  const LOOKS = {
    valentine: { stops: [[0, '#ff4f8b'], [0.5, '#ff9cc0'], [1, '#e0144a']], sparks: ['#ffffff', '#ffd0e0', '#ff4f8b'], glow: 'rgba(255,80,140,0.6)' },
    shamrock: { stops: [[0, '#2ee86a'], [0.5, '#8dffb0'], [1, '#19c457']], sparks: ['#ffffff', '#fff0b0', '#ffc23a'], glow: 'rgba(60,240,120,0.55)' },
    easter: { stops: [[0, '#ffffff'], [0.45, '#fff8e4'], [0.7, '#f6d57a'], [1, '#ffffff']], stroke: '#c9971f', sparks: ['#ffffff', '#fff0b0', '#e7b437'], glow: 'rgba(255,225,150,0.7)', sheen: true },
    usa: { stops: [[0, '#e8283a'], [0.333, '#e8283a'], [0.333, '#ffffff'], [0.667, '#ffffff'], [0.667, '#3d7dff'], [1, '#3d7dff']], sparks: ['#ffffff', '#ffffff', '#9cc0ff'], glow: 'rgba(255,255,255,0.45)' },
    pride: { stops: [[0, '#ff3b3b'], [0.167, '#ff3b3b'], [0.167, '#ff9a2e'], [0.333, '#ff9a2e'], [0.333, '#ffe53b'], [0.5, '#ffe53b'], [0.5, '#3bd65c'], [0.667, '#3bd65c'], [0.667, '#3d8bff'], [0.833, '#3d8bff'], [0.833, '#a35cff'], [1, '#a35cff']], sparks: ['#ffffff', '#ffffff', '#ffe53b'], glow: 'rgba(255,255,255,0.4)' },
    halloween: { stops: [[0, '#ff7a1a'], [0.5, '#ffb04a'], [1, '#ff6a00']], sparks: ['#fff3c0', '#ffb04a', '#a35cff'], glow: 'rgba(150,70,255,0.75)', flicker: true },
    autumn: { stops: [[0, '#e36414'], [0.5, '#f4b942'], [1, '#c0392b']], sparks: ['#ffffff', '#ffd27a', '#e36414'], glow: 'rgba(240,160,60,0.55)' },
    amber: { stops: [[0, '#ffb84a'], [1, '#ffd27a']], sparks: ['#ffffff', '#ffe2a8', '#ffb84a'], glow: 'rgba(255,184,74,0.55)' },
  };
  const NS = 'http://www.w3.org/2000/svg';
  const PICK = 'solarhub_arch_pick';                     // a message id, or 'off'
  const getPick = () => { try { return localStorage.getItem(PICK) || (localStorage.getItem('solarhub_arch_xmas') === 'off' ? 'off' : null); } catch (e) { return null; } };   // v228's tap-off still counts
  const setPick = (v) => { try { localStorage.setItem(PICK, v); } catch (e) {} };
  const today = () => { const q = location.search.match(/[?&]archdate=(\d{4})-(\d\d)-(\d\d)/); return q ? new Date(+q[1], q[2] - 1, +q[3]) : new Date(); };   // ?archdate= for testing

  // The space inside the arc: radar.js draws it from x 70 to 930 on a base at y 74, peaking at y 14 (viewBox
  // 1000 x 92). The words run x 315–685 with their base at y 64, under the arc and clear of the sun and labels.
  const X0 = 315, X1 = 685, BASE = 64;
  const NOVAS = 90;                                        // sparks inside the letters; the ones between letters are clipped away
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  let host, svg, menu, drawnKey = null;
  function align() { const s = document.querySelector('#rsun svg'), r = document.getElementById('radar'); if (!host || !s || !r) return; const a = s.getBoundingClientRect(), b = r.getBoundingClientRect(); if (a.height) host.style.top = `${a.top - b.top}px`; }
  const available = (d) => MESSAGES.filter((m) => m.when(d));
  function current(d) {
    const av = available(d), p = getPick();
    if (p === 'off') return { off: true, av };
    const m = av.find((x) => x.id === p) || av.find((x) => x.def(d)) || av[0] || null;
    return { m, av, off: false };
  }
  function letters(m, cls, parent) {
    const t = el('text', { x: (X0 + X1) / 2, y: BASE, 'text-anchor': 'middle', textLength: X1 - X0, lengthAdjust: 'spacingAndGlyphs', class: cls }, parent);
    t.textContent = m.text;
    return t;
  }
  function goldDefs(defs) {
    // shiny foil: gold bands with a bright sheen that sweeps across now and then
    const g = el('linearGradient', { id: 'am-gold', x1: '0', y1: '0', x2: '1', y2: '0.35', gradientUnits: 'objectBoundingBox' }, defs);
    [['0', '#8a5a12'], ['0.18', '#e7b437'], ['0.32', '#fff1b0'], ['0.42', '#d9a12a'], ['0.6', '#9c6a16'], ['0.78', '#f3c74e'], ['0.9', '#fff6c8'], ['1', '#b07b1c']]
      .forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, g));
    const sh = el('linearGradient', { id: 'am-sheen', x1: '0', y1: '0', x2: '1', y2: '0', gradientUnits: 'objectBoundingBox' }, defs);
    [['0', 'rgba(255,255,255,0)'], ['0.44', 'rgba(255,255,255,0)'], ['0.5', 'rgba(255,255,240,0.9)'], ['0.56', 'rgba(255,255,255,0)'], ['1', 'rgba(255,255,255,0)']]
      .forEach(([o, c]) => { const s = el('stop', { offset: o, 'stop-color': c.replace(/rgba\((\d+),(\d+),(\d+),([\d.]+)\)/, 'rgb($1,$2,$3)'), 'stop-opacity': c.match(/([\d.]+)\)$/)[1] }, sh); });
    el('animateTransform', { attributeName: 'gradientTransform', type: 'translate', values: '-1 0; -1 0; 1 0', keyTimes: '0; 0.6; 1', dur: '6s', repeatCount: 'indefinite' }, sh);
  }
  function closeMenu() { if (menu) { menu.remove(); menu = null; } }
  function openMenu() {
    closeMenu();
    const d = today(), cur = current(d);
    menu = document.createElement('div'); menu.id = 'archmenu'; menu.setAttribute('role', 'menu');
    const add = (label, val, on) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.textContent = (on ? '▸ ' : '') + label;
      if (on) b.classList.add('on');
      b.addEventListener('click', (e) => { e.stopPropagation(); setPick(val); closeMenu(); draw(true); });
      menu.appendChild(b);
    };
    cur.av.forEach((m) => add(m.text, m.id, !cur.off && cur.m === m));
    add('Off', 'off', cur.off);
    host.after(menu);
    const r = document.getElementById('radar').getBoundingClientRect(), s = svg.getBoundingClientRect();
    menu.style.top = `${s.top - r.top + s.height * 0.3}px`;
    menu.querySelector('button').focus();
    setTimeout(() => document.addEventListener('click', outside, { once: true }), 0);
  }
  function outside(e) { if (menu && !menu.contains(e.target)) closeMenu(); else if (menu) document.addEventListener('click', outside, { once: true }); }

  function draw(force) {
    const d = today(), cur = current(d);
    if (!cur.av.length) { if (host) host.remove(); host = null; closeMenu(); drawnKey = null; return; }
    if (!host) {
      const radar = document.getElementById('radar'), sun = document.getElementById('rsun'); if (!radar || !sun) return;
      host = document.createElement('div'); host.id = 'archmsg';
      svg = el('svg', { viewBox: '0 0 1000 92', preserveAspectRatio: 'xMidYMid meet' }, host);
      sun.after(host);
      addEventListener('resize', () => { align(); closeMenu(); });
    }
    align();
    const key = cur.off ? 'off' : cur.m.id;
    if (!force && key === drawnKey) return;
    drawnKey = key; svg.textContent = '';
    host.classList.toggle('off', cur.off);
    const defs = el('defs', {}, svg);
    if (!cur.off) {
      const m = cur.m;
      const L = LOOKS[m.look];
      if (m.look === 'gold' || (L && L.sheen)) goldDefs(defs);
      const words = el('g', { class: `am-words am-${m.look}${L && L.flicker ? ' am-flicker' : ''}` }, svg);
      const body = letters(m, 'am-body', words);
      if (L) {
        const g = el('linearGradient', { id: 'am-fill', x1: '0', y1: '0', x2: '1', y2: '0', gradientUnits: 'objectBoundingBox' }, defs);
        L.stops.forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, g));
        body.setAttribute('fill', 'url(#am-fill)');
        if (L.stroke) { body.setAttribute('stroke', L.stroke); body.setAttribute('stroke-width', '0.7'); }
        words.style.filter = `drop-shadow(0 0 3px ${L.glow})`;
        ['--n1', '--n2', '--n3'].forEach((k, i) => words.style.setProperty(k, L.sparks[i]));
      }
      if (m.look === 'gold' || (L && L.sheen)) letters(m, 'am-shine', words);
      const clip = el('clipPath', { id: 'am-clip' }, defs);
      letters(m, 'am-clipt', clip);
      const novas = el('g', { class: 'am-novas', 'clip-path': 'url(#am-clip)' }, words);
      for (let i = 0; i < NOVAS; i++) {
        const g = el('g', { transform: `translate(${(X0 + Math.random() * (X1 - X0)).toFixed(1)} ${(38 + Math.random() * 27).toFixed(1)})` }, novas);
        const p = el('path', { d: 'M0,-6 L1.1,-1.1 L6,0 L1.1,1.1 L0,6 L-1.1,1.1 L-6,0 L-1.1,-1.1 Z', class: 'am-nova' }, g);
        p.style.setProperty('--nd', `${(2.2 + Math.random() * 3.3).toFixed(2)}s`);
        p.style.setProperty('--nl', `${(-Math.random() * 6).toFixed(2)}s`);
      }
    }
    // Dec 13, William: other people won't know to tap the arch. A small down-arrow sits centred under the words,
    // like a dropdown, always. Until this device's first tap it reads "▾ Tap to change" and pulses gently.
    const SEEN = 'solarhub_arch_seen';
    const seen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch (e) { return true; } };
    const mark = el('text', { x: (X0 + X1) / 2, y: 73.5, 'text-anchor': 'middle', class: seen() ? 'am-mark' : 'am-mark am-hint' }, svg);
    mark.textContent = seen() ? '▾' : '▾ Tap to change';
    // the tap spot: the middle of the arch, there whether words are showing or not; it opens the menu
    const hit = el('rect', { x: X0 - 10, y: 24, width: X1 - X0 + 20, height: 52, class: 'am-hit', tabindex: 0, role: 'button', 'aria-label': 'Choose the arch message' }, svg);
    const toggle = (e) => {
      if (e) e.stopPropagation();
      if (!seen()) { try { localStorage.setItem(SEEN, '1'); } catch (er) {} mark.textContent = '\u25be'; mark.setAttribute('class', 'am-mark'); }
      menu ? closeMenu() : openMenu();
    };
    hit.addEventListener('click', toggle);
    hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('visibilitychange', () => { if (host) host.classList.toggle('paused', document.hidden); });
  document.addEventListener('DOMContentLoaded', () => { draw(); setInterval(() => draw(), 30 * 60000); });   // the date is checked every half hour
  window.ArchMessage = { draw, MESSAGES };
})();

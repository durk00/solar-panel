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
// To add a message later (Happy Easter, hump day): add one line to MESSAGES with its words, look and dates.
(() => {
  const inXmas = (d) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 6);     // Dec 1 – Jan 6
  const inNY = (d) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 15);       // Dec 1 – Jan 15
  const MESSAGES = [
    { id: 'xmas', text: 'Merry Christmas', look: 'red', when: inXmas, def: (d) => d.getMonth() === 11 && d.getDate() <= 30 },
    { id: 'newyear', text: 'Happy New Year', look: 'gold', when: inNY, def: (d) => (d.getMonth() === 11 && d.getDate() === 31) || d.getMonth() === 0 },
    // { id: 'humpday', text: 'Hump Day', look: 'gold', when: (d) => d.getDay() === 3, def: (d) => d.getDay() === 3 },
  ];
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
      if (m.look === 'gold') goldDefs(defs);
      const words = el('g', { class: `am-words am-${m.look}` }, svg);
      letters(m, 'am-body', words);
      if (m.look === 'gold') letters(m, 'am-shine', words);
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
    // the tap spot: the middle of the arch, there whether words are showing or not; it opens the menu
    const hit = el('rect', { x: X0 - 10, y: 24, width: X1 - X0 + 20, height: 48, class: 'am-hit', tabindex: 0, role: 'button', 'aria-label': 'Choose the arch message' }, svg);
    const toggle = (e) => { if (e) e.stopPropagation(); menu ? closeMenu() : openMenu(); };
    hit.addEventListener('click', toggle);
    hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('visibilitychange', () => { if (host) host.classList.toggle('paused', document.hidden); });
  document.addEventListener('DOMContentLoaded', () => { draw(); setInterval(() => draw(), 30 * 60000); });   // the date is checked every half hour
  window.ArchMessage = { draw, MESSAGES };
})();

// SOLAR HUB · A MESSAGE IN THE SUN'S ARCH (Dec 13, 2026).
//
// William: "Where the arch is, where the sun comes up, put Merry Christmas in there ... twinkling but not
// annoying lights ... changing colors, red, green, blue, silver." Then: "tap the centre of the arch to turn
// it off, tap the same spot on the blank arch to turn it back on."
//
// The words sit inside the sun's arc (radar.js drawSun), in their own SVG laid exactly over it with the same
// viewBox, so they line up at any window size and radar.js is left alone. Each letter is a soft body with
// small bulbs running along its outline in two strings that twinkle out of step (slow fades, 2.4 s or
// longer). Colours step slowly through red, green, blue, silver and gold; the twinkle is in brightness, so
// it reads without telling red from green.
//
// Light on the Chromebook: about 45 small text pieces, CSS animations only, nothing in JavaScript once it
// is drawn. Paused while the tab is hidden; a slow, gentle version when the system asks for less motion.
//
// To add a message later (Happy Easter, hump day on Wednesdays): add one line to MESSAGES. `when` gets
// today's date and says yes or no; the first message that says yes is shown. Each message remembers its own
// on/off tap, so turning one off doesn't hide the next.
(() => {
  const MESSAGES = [
    { id: 'xmas', text: 'Merry Christmas', when: (d) => (d.getMonth() === 11 && d.getDate() >= 1) || (d.getMonth() === 0 && d.getDate() <= 6) },   // Dec 1 – Jan 6
    // { id: 'humpday', text: 'Hump Day', when: (d) => d.getDay() === 3 },
  ];
  const NS = 'http://www.w3.org/2000/svg';
  const KEY = (m) => `solarhub_arch_${m.id}`;            // 'off' once tapped off; gone when tapped back on
  const isOff = (m) => { try { return localStorage.getItem(KEY(m)) === 'off'; } catch (e) { return false; } };
  const setOff = (m, off) => { try { off ? localStorage.setItem(KEY(m), 'off') : localStorage.removeItem(KEY(m)); } catch (e) {} };
  const today = () => { const q = location.search.match(/[?&]archdate=(\d{4})-(\d\d)-(\d\d)/); return q ? new Date(+q[1], q[2] - 1, +q[3]) : new Date(); };   // ?archdate= for testing

  // The space inside the arc: radar.js draws it from x 70 to 930 on a base at y 74, peaking at y 14 (viewBox
  // 1000 x 92). The words run x 315–685 with their base at y 64, under the arc and clear of the sun and the
  // RISE / SET / SUN line below.
  const X0 = 315, X1 = 685, BASE = 64;
  const PALETTE = 5;
  const NOVAS = 90;                                        // sparks inside the letters; most land on a letter, the rest are clipped away
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };

  let host, svg, shown = null;
  // sit exactly on the sun's SVG (its top margin can fold into #radar's, so measure rather than assume)
  function align() { const s = document.querySelector('#rsun svg'), r = document.getElementById('radar'); if (!host || !s || !r) return; const a = s.getBoundingClientRect(), b = r.getBoundingClientRect(); if (a.height) host.style.top = `${a.top - b.top}px`; }
  function letters(m, cls, parent) {
    const t = el('text', { x: (X0 + X1) / 2, y: BASE, 'text-anchor': 'middle', textLength: X1 - X0, lengthAdjust: 'spacingAndGlyphs', class: cls }, parent);
    [...m.text].forEach((ch, i) => {
      const s = el('tspan', {}, t); s.textContent = ch;
      if (ch === ' ') return;
      // each letter starts at its own place in the colour cycle, and its two bulb strings at their own place in the twinkle
      s.style.setProperty('--c', `${-(i % PALETTE) * 6 - Math.random() * 2}s`);
      s.style.setProperty('--tw', `${(2.4 + Math.random() * 2.2).toFixed(2)}s`);
      s.style.setProperty('--td', `${(-Math.random() * 5).toFixed(2)}s`);
    });
    return t;
  }
  function draw() {
    const d = today(), m = MESSAGES.find((x) => x.when(d)) || null;
    if (!m) { if (host) host.remove(); host = null; shown = null; return; }
    if (!host) {
      const radar = document.getElementById('radar'), sun = document.getElementById('rsun'); if (!radar || !sun) return;
      host = document.createElement('div'); host.id = 'archmsg';
      svg = el('svg', { viewBox: '0 0 1000 92', preserveAspectRatio: 'xMidYMid meet' }, host);
      sun.after(host);
      addEventListener('resize', align);
    }
    align();
    if (shown === m && host.classList.contains('off') === isOff(m)) return;
    shown = m; svg.textContent = '';
    // Dec 13, William: solid deep red, Santa's-suit red, with "little tiny supernovas" going off inside the
    // letters instead of lights around the edges. The sparks are clipped to the letter shapes.
    const words = el('g', { class: 'am-words' }, svg);
    letters(m, 'am-body', words);
    const clip = el('clipPath', { id: 'am-clip' }, el('defs', {}, svg));
    letters(m, 'am-clipt', clip);
    const novas = el('g', { class: 'am-novas', 'clip-path': 'url(#am-clip)' }, words);
    for (let i = 0; i < NOVAS; i++) {
      const g = el('g', { transform: `translate(${(X0 + Math.random() * (X1 - X0)).toFixed(1)} ${(38 + Math.random() * 27).toFixed(1)})` }, novas);
      const p = el('path', { d: 'M0,-6 L1.1,-1.1 L6,0 L1.1,1.1 L0,6 L-1.1,1.1 L-6,0 L-1.1,-1.1 Z', class: 'am-nova' }, g);
      p.style.setProperty('--nd', `${(2.2 + Math.random() * 3.3).toFixed(2)}s`);
      p.style.setProperty('--nl', `${(-Math.random() * 6).toFixed(2)}s`);
    }
    // the tap spot: the middle of the arch, there whether the words are lit or not
    const hit = el('rect', { x: X0 - 10, y: 24, width: X1 - X0 + 20, height: 48, class: 'am-hit', tabindex: 0, role: 'button' }, svg);
    const label = () => hit.setAttribute('aria-label', isOff(m) ? `Turn ${m.text} back on` : `Turn ${m.text} off`);
    const flip = () => { setOff(m, !isOff(m)); host.classList.toggle('off', isOff(m)); label(); };
    hit.addEventListener('click', flip);
    hit.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    host.classList.toggle('off', isOff(m)); label();
  }
  document.addEventListener('visibilitychange', () => { if (host) host.classList.toggle('paused', document.hidden); });
  document.addEventListener('DOMContentLoaded', () => { draw(); setInterval(draw, 30 * 60000); });   // the date is checked every half hour
  window.ArchMessage = { draw, MESSAGES };
})();

// SOLAR HUB · HOLD TO MAGNIFY (Dec 16, 2026, William).
// "Put a magnifying glass on every gauge, at the top, a decent size, matching the app. As long as I hold the
// mouse button down on it, that gauge gets bigger so I can read it from across the room. Click the gauge
// itself and it does what it always did. Same glass in the upper right corner of the box with the details."
// The glass only changes how big things look on the screen while it's held: nothing is read, sent or changed.
(() => {
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="6.3"/><line x1="14.7" y1="14.7" x2="21" y2="21"/></svg>';
  const button = (extra) => `<button type="button" class="mag${extra ? ' ' + extra : ''}" title="Hold to magnify" aria-label="Hold to magnify">${ICON}</button>`;
  window.Magnify = { button };

  // The shade goes inside the page's own layer (.wrap), so the held gauge can sit above it.
  const shade = document.createElement('div'); shade.className = 'mag-shade'; (document.querySelector('.wrap') || document.body).appendChild(shade);
  let cur = null;   // { el, kind, sel }

  // What a glass makes bigger: the box it sits in; on the wheel, the whole wheel (the dial on top fills it);
  // a LITE card by its bank number, because those cards are drawn fresh every few seconds.
  function targetFor(b) {
    const d = b.closest('dialog'); if (d) return { el: d, kind: 'dialog' };
    const f = b.closest('.rface'); if (f) return { el: f.closest('.rwheel'), kind: 'gauge' };
    const c = b.closest('#grid .card'); if (c) return { el: c, kind: 'gauge', sel: `#grid .card[data-bank="${c.dataset.bank}"]` };
    const g = b.closest('.rg'); return g ? { el: g, kind: 'gauge' } : null;
  }
  function apply(t) {
    const el = t.el, vw = innerWidth, vh = innerHeight;
    el.style.transform = '';
    el.classList.add('mag-on');   // first, so a LITE card drops to its own height before it's measured
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    el.style.transformOrigin = '50% 50%';
    if (t.kind === 'dialog') {
      // The box stays centred and grows to nearly the width of the screen; it gets shorter first, so the
      // part being read stays where it was and still fits top to bottom. Scroll it while holding to read on.
      const s = Math.max(1, Math.min(vw * 0.98 / r.width, 2.6));
      if (s < 1.1) return;   // a narrow window: the box already fills it
      el.style.boxSizing = 'border-box';
      el.style.maxHeight = Math.min(r.height, vh * 0.97 / s) + 'px';
      el.style.transform = `scale(${s})`;
    } else {
      let s = Math.max(1, Math.min(vw * 0.94 / r.width, vh * 0.94 / r.height, 4));
      let dx = vw / 2 - (r.left + r.width / 2), dy = vh / 2 - (r.top + r.height / 2);
      const face = t.kind === 'gauge' && el.classList.contains('rwheel') && el.querySelector('.rface.front');
      if (face && s < 1.5) {
        // In a narrow window the wheel already fills the width: grow the dial on top to fill the screen
        // instead, and let the empty sides of the wheel run off the edges.
        const f = face.getBoundingClientRect();
        const fs = Math.max(1, Math.min(vw * 0.94 / f.width, vh * 0.94 / f.height, 4));
        if (fs > s) {
          const wx = r.left + r.width / 2, wy = r.top + r.height / 2, fx = f.left + f.width / 2, fy = f.top + f.height / 2;
          s = fs; dx = vw / 2 - wx - s * (fx - wx); dy = vh / 2 - wy - s * (fy - wy);
        }
      }
      el.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
      document.body.classList.add('magnifying');
    }
  }
  function release() {
    if (!cur) return;
    const el = cur.el; cur = null;
    el.classList.remove('mag-on');
    el.style.transform = ''; el.style.transformOrigin = ''; el.style.maxHeight = ''; el.style.boxSizing = '';
    document.body.classList.remove('magnifying');
    el.dispatchEvent(new CustomEvent('magnify', { detail: false }));
  }
  function press(b) {
    const t = targetFor(b); if (!t || !t.el) return false;
    release(); cur = t; apply(t);
    t.el.dispatchEvent(new CustomEvent('magnify', { detail: true }));   // the wheel holds its dial on top
    return true;
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.mag'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (e.button > 0) return;   // left button, a finger or a pen
    if (press(b)) { try { b.setPointerCapture(e.pointerId); } catch (err) {} }
  }, true);
  // Let go anywhere (even if the box redrew under the pointer) and it goes back to normal size.
  ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, release, true));
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  window.addEventListener('resize', () => { if (cur) apply(cur); });
  // A click or double-click on the glass never opens the box or pauses the battery under it.
  ['click', 'dblclick', 'contextmenu'].forEach((n) => document.addEventListener(n, (e) => {
    if (e.target.closest && e.target.closest('.mag')) { e.preventDefault(); e.stopPropagation(); }
  }, true));
  // Keyboard: hold Space or Enter on the glass.
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('.mag'); if (!b || (e.key !== ' ' && e.key !== 'Enter')) return;
    e.preventDefault(); e.stopPropagation(); if (!e.repeat) press(b);
  }, true);
  document.addEventListener('keyup', (e) => { if (e.target.closest && e.target.closest('.mag')) { e.preventDefault(); e.stopPropagation(); release(); } }, true);
  // LITE cards are drawn fresh every few seconds: keep the new copy of the held card magnified.
  const grid = document.getElementById('grid');
  if (grid) new MutationObserver(() => {
    if (!cur || !cur.sel) return;
    const el = document.querySelector(cur.sel);
    if (el && el !== cur.el) { cur.el = el; apply(cur); }
  }).observe(grid, { childList: true });
})();

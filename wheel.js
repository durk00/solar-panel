// SOLAR HUB · THE WHEEL (Dec 8, 2026).
//
// William, 9:08-9:26: the wheel turns toward you, bottom to top, "it doesn't stop for anything, it just
// keeps moving slowly" ... it starts connecting as it rolls up, before it's in view (a connect takes
// about 3 s) ... a few seconds on top is plenty to read it ... then as it rolls over it slowly goes dim
// and disconnects, and only then does the next one coming up start to connect.
//
// 9:26: "we need more time for it to connect ... slow it down ... let it slowly get brighter and brighter."
// So the wheel rolls without stopping, a quarter turn every TURN ms. Each dial's position decides its
// Bluetooth: crossing CONNECT_AT on the way up it is handed to link.js (onApproach), crossing LEAVE_AT
// past the top it is let go (onLeave) and fades. The two windows never overlap. While moving, each dial
// is foreshortened around the wheel with a slight lean (a mild Dali melt); on top it reads flat.
// Light on a 4 GB Chromebook: about 20 frames a second, four transforms a frame. Hover holds the wheel.
(() => {
  const TURN = 16000;          // ms per quarter turn (about a minute all the way around)
  // 9:27: "that last 2 seconds can be fake, just like eye candy. So the other one gets 2 more seconds to connect."
  // The connect window scales with how many dials share the wheel (10:34: six now, 60 degrees apart):
  // start connecting 87% of a step below the top, let go ~1 s past it, keep glowing ~3 s past it (eye
  // candy). Start + let-go stays under one step, so two are never connected at once.
  let CONNECT_AT = 82, LEAVE_AT = -6, FADE_AT = -18;
  function mount(wheel, faces, labels, dots, hooks) {
    const n = faces.length, step = 360 / n, speed = step / TURN;   // degrees per ms
    // 10:36, William: give the next one ~3 more seconds to connect; the one on top can let go a bit before
    // the top, since the dial holds what it last read, and its fade can run a second longer.
    // Six dials, 60 apart, 16 s each: connect at 63 (~16.8 s before the top), let go at +4 (~1 s before
    // the top), the next starts ~0.3 s later (63 - 60 = 3 < 4); stay lit to -16 (~4.3 s past), then fade.
    // 10:53: one second earlier again: connect at ~66.75 (~17.8 s before the top), let go by ~7.75 (~2 s before),
    // still 59 apart so never two at once; the dial holds its reading and fades as before.
    CONNECT_AT = step * 1.1125; LEAVE_AT = step * 0.129; FADE_AT = -step * 0.267;
    let phi = 0, held = false, last = 0, raf = 0, W = 0, H = 0, R = 0, owner = null, jumpTo = null;
    const angleOf = (i) => (((i * step - phi) % 360) + 540) % 360 - 180;   // 0 = top, + = still coming up
    // 14:40: each frame touches only the dials in view and only what changed; sizes are measured once.
    let FW = 0, FH = 0;
    const prevOf = faces.map(() => ({ vis: '', tf: '', z: '', front: null }));
    function geometry() {
      W = wheel.clientWidth; H = wheel.clientHeight; R = Math.round(H * 0.72);
      FW = faces[0] ? faces[0].offsetWidth : 0; FH = faces[0] ? faces[0].offsetHeight : 0;
      prevOf.forEach((l) => { l.vis = l.tf = l.z = ''; });
      draw();
    }
    function draw() {
      let top = 0, best = 999;
      faces.forEach((f, i) => {
        const a = angleOf(i), r = (a * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r), L = prevOf[i];
        if (Math.abs(a) < best) { best = Math.abs(a); top = i; }
        const vis = c <= 0.05 ? 'hidden' : 'visible';
        if (L.vis !== vis) { f.style.visibility = vis; L.vis = vis; }
        const shown = a <= CONNECT_AT && a > FADE_AT;
        if (L.front !== shown) { if (shown) f.dataset.since = String(Date.now()); f.classList.toggle('front', shown); L.front = shown; }   // readings from this pass light it
        if (vis === 'hidden') return;
        // 14:49: flat 2D instead of real 3D perspective (12-29% CPU on the Chromebook): the dial slides along the
        // wheel and squashes by cos(angle) as it comes up and goes over, with the same gentle lean; to the eye it
        // reads as the same roll, and a 2D move is far cheaper without a strong graphics chip.
        const sq = Math.max(0.05, c), shrink = 0.86 + 0.14 * c;
        const tf = `translate(${Math.round((W - FW) / 2)}px, ${((H - FH) / 2 + R * 0.92 * sn).toFixed(1)}px) scale(${(shrink * (1 + Math.abs(sn) * 0.12)).toFixed(3)}, ${(shrink * sq).toFixed(3)}) skewX(${(sn * 9).toFixed(2)}deg)`;
        if (L.tf !== tf) { f.style.transform = tf; L.tf = tf; }
        const z = String(Math.round(c * 100));
        if (L.z !== z) { f.style.zIndex = z; L.z = z; }
      });
      if (wheel.dataset.front !== String(labels[top])) wheel.dataset.front = labels[top];
      // Who has the Bluetooth: the dial inside the connect window, if any.
      const inWin = faces.findIndex((_, i) => { const a = angleOf(i); return a <= CONNECT_AT && a > LEAVE_AT; });
      const want = inWin < 0 ? null : labels[inWin];
      if (want !== owner) {
        if (owner != null) hooks.onLeave && hooks.onLeave(owner);
        owner = want;
        if (owner != null) hooks.onApproach && hooks.onApproach(owner);
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(now - last, 100) : 0;
      if (dt && dt < 80) return;            // ~12 frames a second (14:40): about a pixel and a half per frame at this speed
      last = now;
      if (jumpTo != null) {                 // a tapped mark: hurry there, then carry on rolling
        const d = jumpTo - phi;
        if (d <= 0.5) { phi = jumpTo; jumpTo = null; } else phi += Math.min(d, Math.max(1.5, d * 0.12));
      } else if (!held) phi += speed * dt;
      draw();
    }
    dots.innerHTML = labels.map((l) => `<span role="button" data-go="${l}">${l === 6 ? 'VICTRON' : 'BANK ' + l}</span>`).join('');
    dots.addEventListener('click', (e) => {
      const d = e.target.closest('[data-go]'); if (!d) return;
      const i = labels.indexOf(+d.dataset.go);
      let target = i * step;                                  // phi at which face i is on top
      while (target < phi) target += 360;
      jumpTo = target;
    });
    // Holds only with the pointer on the dial itself, not anywhere over the wide middle column.
    const hold = (on) => { if (held !== on) { held = on; wheel.classList.toggle('held', on); } };
    wheel.addEventListener('mousemove', (e) => hold(!!e.target.closest('.rface.front .rg-svg')));
    wheel.addEventListener('mouseleave', () => hold(false));
    window.addEventListener('resize', geometry);
    // In the background nobody sees the wheel and Chrome pauses its frames: hand the Bluetooth back to the
    // steady rotation until the window is looked at again.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { owner = null; hooks.onHidden && hooks.onHidden(); }
      else { last = 0; draw(); }
    });
    geometry();
    raf = requestAnimationFrame(frame);
    return { front: () => wheel.dataset.front, owner: () => owner, refresh: () => { owner = null; geometry(); } };
  }
  window.Wheel = { mount };
})();

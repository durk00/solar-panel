// SOLAR HUB · THE FERRIS WHEEL (Dec 8, 2026).
//
// William's wheel: the dials ride a wheel that turns toward you, bottom to top. A dial rests on top, lit,
// then the wheel rolls and the next one comes up from below while the last tips over the top and fades.
// The dial on top only looks connected (it took its reading on the way up); the next one, waiting just
// below, connects while the top one rests, so it arrives lit. (9:08-14:57)
//
// 15:14: built as one drum turned by Chrome's own animation. The page sets "turn 60 degrees over 4 s" and
// Chrome does every frame on its graphics side; the page draws nothing per frame, during rests or rolls.
// (Moving each dial from script every frame was what spiked the Chromebook's CPU to ~27% on each roll.)
(() => {
  const REST = 8000, ROLL = 4000;   // 15:04: rest on top, then a 4 s roll. Dec 13, William: a full 8 s on top (was 6 s; he counted 6-7)
  function mount(wheel, faces, labels, dots, hooks) {
    const n = faces.length, step = 360 / n;
    let k = 0, held = false, owner = null, restT = 0, rolling = false, R = 0;
    const drum = document.createElement('div'); drum.className = 'rdrum';
    faces.forEach((f) => drum.appendChild(f));
    wheel.appendChild(drum);
    const idx = (i) => ((i % n) + n) % n;

    // Dec 12, William: on the roll some dials looked a different size and up to half of the next controller
    // showed at the bottom. Each face used to be as tall as its own text (a LOAD or warning line makes it
    // taller, "Not set up" shorter), and the drum was sized from Bank 1's height at load time, so faces
    // turned about different centers. Now every face is the same box (the dial plus three text lines, the
    // same for all six, sized like the Victron's); extra lines hang below it. The gap pushes the next dial
    // down so only a sliver of its top shows under the one on top.
    const TEXT = 72, GAP = window.WHEEL_GAP != null ? window.WHEEL_GAP : 18;
    function geometry() {
      const dial = faces[n - 1] && faces[n - 1].querySelector('.rg-dial');   // the Victron's dial sets the size
      const FH = dial && dial.offsetHeight ? dial.offsetHeight + TEXT : 300;
      R = Math.round((FH / 2) / Math.tan(Math.PI / n)) + GAP;
      faces.forEach((f, i) => { f.style.boxSizing = 'border-box'; f.style.height = `${FH}px`; f.style.overflow = 'visible';
        f.style.transform = `rotateX(${-i * step}deg) translateZ(${R}px)`; f.style.marginTop = `${-FH / 2}px`; });
      turn(false);
      if (rolling) rest();   // a resize mid-roll stops the roll where it lands
    }
    function turn(animate, ms = ROLL) {
      drum.style.transition = animate ? `transform ${ms}ms cubic-bezier(0.65, 0, 0.35, 1)` : 'none';
      drum.style.transform = `translateZ(${-R}px) rotateX(${k * step}deg)`;
    }
    // Which dials show: the one on top, and the next one waiting just below (it's connecting).
    function mark() {
      const top = idx(k), next = idx(k + 1);
      faces.forEach((f, i) => {
        const shown = i === top || i === next;
        if (shown && !f.classList.contains('front')) f.dataset.since = String(Date.now());   // readings from now light it
        f.classList.toggle('front', shown);
        f.classList.toggle('waiting', i === next);
        f.tabIndex = i === top ? 0 : -1;
      });
      wheel.dataset.front = labels[top];
      // Dec 13, William: the BANK row marks the dial on top (underlined and outlined, not by colour alone)
      if (dots) dots.querySelectorAll('[data-go]').forEach((d) => d.classList.toggle('on', +d.dataset.go === labels[top]));
    }
    // The Bluetooth follows the wheel: while a dial rests on top, the next one connects.
    function handOff() {
      const want = labels[idx(k + 1)];
      if (want === owner) return;
      if (owner != null) hooks.onLeave && hooks.onLeave(owner);
      owner = want;
      hooks.onApproach && hooks.onApproach(owner);
    }
    function rest() {
      rolling = false;
      mark(); handOff();
      clearTimeout(restT); restT = setTimeout(roll, REST);
    }
    const magged = () => wheel.classList.contains('mag-on');   // Dec 16: the magnifying glass is held on the wheel
    function roll(toK, ms = ROLL) {
      if (held || magged() || document.hidden) { restT = setTimeout(roll, 1000); return; }   // hovering (or the magnifying glass) holds it
      rolling = true;
      const leaving = faces[idx(k)];
      k = toK != null ? toK : k + 1;
      // the one going over the top keeps glowing a moment, then fades (eye candy)
      setTimeout(() => { if (rolling && leaving !== faces[idx(k)]) leaving.classList.remove('front'); }, ms * 0.35);
      turn(true, ms);
      // Dec 9, 20:56, William: the wheel sometimes stopped until he clicked a BANK label. A roll that gets
      // cut short (window resized, LITE/PRO switched, page hidden mid-roll) never says it finished, so the
      // wheel waited forever. Now it carries on by itself a moment after the roll should have ended.
      clearTimeout(restT); restT = setTimeout(() => { if (rolling) { turn(false); rest(); } }, ms + 800);
    }
    drum.addEventListener('transitionend', (e) => { if (e.target === drum && e.propertyName === 'transform' && rolling) rest(); });
    drum.addEventListener('transitioncancel', (e) => { if (e.target === drum && e.propertyName === 'transform' && rolling) { turn(false); rest(); } });

    dots.innerHTML = labels.map((l) => `<span role="button" data-go="${l}">${l === 6 ? 'VICTRON' : 'BANK ' + l}</span>`).join('');
    dots.addEventListener('click', (e) => {
      const d = e.target.closest('[data-go]'); if (!d) return;
      const i = labels.indexOf(+d.dataset.go), ahead = (i - idx(k) + n) % n;
      if (!ahead) return;
      clearTimeout(restT);
      roll(k + ahead, Math.min(ROLL * 1.5, ROLL * 0.6 * ahead));
    });
    // Holds only with the pointer on the dial on top.
    // Dec 14, William: hovering the dial on top keeps it live and at full brightness. Normally, halfway
    // through its rest the Bluetooth moves on to the next one down; while the pointer is on the dial, the
    // dial on top keeps it (and keeps updating). Let go and the next one picks up as usual.
    const hold = (on) => {
      if (held === on) return;
      held = on; wheel.classList.toggle('held', on);
      // the Bluetooth only switches once the pointer has settled (a pass across the dial's edge doesn't count)
      clearTimeout(holdT);
      holdT = setTimeout(() => {
        if (rolling || held !== on) return;
        const front = labels[idx(k)];
        if (on && owner !== front) { if (owner != null) hooks.onLeave && hooks.onLeave(owner); owner = front; hooks.onApproach && hooks.onApproach(owner); }
        else if (!on) handOff();
      }, on ? 500 : 1500);
    };
    let holdT = 0;
    // Dec 16: while the magnifying glass is held, the dial on top stays put and live, like a hover on it
    wheel.addEventListener('mousemove', (e) => { const f = e.target.closest('.rface'); hold(magged() || !!(f && f === faces[idx(k)] && (e.target.closest('.rg-svg') || e.target.closest('.mag')))); });
    wheel.addEventListener('mouseleave', () => { if (!magged()) hold(false); });
    wheel.addEventListener('magnify', (e) => { if (e.detail) hold(true); });
    window.addEventListener('resize', geometry);
    // Minimized: the page hands the Bluetooth to rest mode; coming back, the wheel picks up where it was.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { owner = null; hooks.onHidden && hooks.onHidden(); }
      else if (!rolling) handOff();
    });
    geometry();
    // At the start the dial on top hasn't been read yet: read it first, then carry on as usual.
    mark(); owner = labels[idx(k)]; hooks.onApproach && hooks.onApproach(owner);
    setTimeout(() => { if (!rolling) handOff(); }, REST / 2);   // then the next one starts connecting
    restT = setTimeout(roll, REST);
    return { front: () => wheel.dataset.front, owner: () => owner, refresh: () => { owner = null; geometry(); if (!rolling) handOff(); } };
  }
  window.Wheel = { mount };
})();

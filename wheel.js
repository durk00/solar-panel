// SOLAR HUB · THE FERRIS WHEEL (Dec 8, 2026).
//
// William: "think of a Ferris wheel ... it starts out with an open space, and then as the gauge comes
// up, it lights up. It connects. And it takes its time to go around. And then you start seeing the tip
// of another one start to come around. As that one's disappearing, the one on top ... disconnects ...
// The Victron is just going to be B6."
//
// William, 9:08: "think of it coming from bottom to top and around ... the controller dial can even, like,
// warp as it ... almost like Salvador Dali. Not that intense." Every DWELL the wheel turns a quarter toward
// you: the next dial rises from the bottom and the one on top rolls up and over. The dial at the top is
// the one connected (link.js follows Wheel's onFront); the others are dark. Hover holds it. Only the dials'
// transforms change, for ~2.6 s per turn, so it's light on a 4 GB Chromebook.
(() => {
  const DWELL = 30000, TURN = 2600;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function mount(wheel, faces, labels, dots, onFront) {
    const n = faces.length, step = 360 / n;
    let k = 0, phi = 0, held = false, timer = null, anim = null;
    // The wheel turns toward you: a dial rises from the bottom, rolls over the front into full view, then
    // tips up and back over the top. Each dial is bent by the turn (foreshortened around the wheel) with a
    // slight Dali-style lean that is only there while it moves; on top it sits flat and readable.
    let W = 0, H = 0, R = 0;
    function geometry() { W = wheel.clientWidth; H = wheel.clientHeight; R = Math.round(H * 0.72); draw(); }
    function draw() {
      faces.forEach((f, i) => {
        let a = (((i * step - phi) % 360) + 540) % 360 - 180;   // 0 = on top/front, + = still below, - = gone over the top
        const r = (a * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
        const hide = c <= 0.05;
        f.style.visibility = hide ? 'hidden' : 'visible';
        if (hide) return;
        const y = (H - f.offsetHeight) / 2 + R * sn, z = R * (c - 1);
        const lean = sn * 9, melt = 1 + Math.abs(sn) * 0.12;   // the gentle melt: lean and stretch while turning
        f.style.transform = `translate3d(${Math.round((W - f.offsetWidth) / 2)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${(-a).toFixed(2)}deg) skewX(${lean.toFixed(2)}deg) scaleX(${melt.toFixed(3)})`;
        f.style.zIndex = String(Math.round(c * 100));
      });
    }
    const frontIdx = () => ((k % n) + n) % n;
    function settle() {
      const f = frontIdx();
      faces.forEach((x, i) => { x.classList.toggle('front', i === f); x.tabIndex = i === f ? 0 : -1; });
      dots.querySelectorAll('span').forEach((d, i) => d.classList.toggle('on', i === f));
      wheel.dataset.front = labels[f];
      onFront && onFront(labels[f]);
    }
    function turnTo(kNew) {
      const from = phi, to = kNew * step, t0 = performance.now();
      k = kNew;
      faces.forEach((x) => x.classList.remove('front'));   // the one leaving goes dark as the wheel starts to turn
      cancelAnimationFrame(anim);
      const frame = (now) => {
        const t = Math.min(1, (now - t0) / TURN);
        phi = from + (to - from) * ease(t); draw();
        if (t < 1) anim = requestAnimationFrame(frame); else settle();
      };
      anim = requestAnimationFrame(frame);
    }
    const next = () => { if (!held && !document.hidden) turnTo(k + 1); };
    dots.innerHTML = labels.map((l) => `<span role="button" data-go="${l}">${l === 6 ? 'B6 VICTRON' : 'BANK ' + l}</span>`).join('');
    dots.addEventListener('click', (e) => {
      const d = e.target.closest('[data-go]'); if (!d) return;
      const i = labels.indexOf(+d.dataset.go); turnTo(k + ((i - frontIdx() + n) % n || 0));
      clearInterval(timer); timer = setInterval(next, DWELL);
    });
    wheel.addEventListener('mouseenter', () => { held = true; wheel.classList.add('held'); });
    wheel.addEventListener('mouseleave', () => { held = false; wheel.classList.remove('held'); });
    window.addEventListener('resize', geometry);
    geometry(); settle();
    timer = setInterval(next, DWELL);
    return { front: () => labels[frontIdx()], refresh: geometry };
  }
  window.Wheel = { mount };
})();

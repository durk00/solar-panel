// SOLAR HUB · THE FERRIS WHEEL (Dec 8, 2026).
//
// William: "think of a Ferris wheel ... it starts out with an open space, and then as the gauge comes
// up, it lights up. It connects. And it takes its time to go around. And then you start seeing the tip
// of another one start to come around. As that one's disappearing, the one on top ... disconnects ...
// The Victron is just going to be B6."
//
// A big dark wheel (the dial background color) with a faint rim and spokes; only its top shows. The
// dials ride the rim like gondolas and stay upright. Every DWELL the wheel turns a quarter clockwise:
// the next dial rises around the left, the one on top sinks away to the right. The dial at the top is
// the one connected (link.js follows Wheel's onFront); the others are dark. Hover holds it. Only the
// four gondola positions and the spokes move, for ~2.5 s per turn, so it's light on a 4 GB Chromebook.
(() => {
  const DWELL = 30000, TURN = 2600;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function mount(wheel, faces, labels, dots, onFront) {
    const n = faces.length, step = 360 / n;
    let k = 0, phi = 0, held = false, timer = null, anim = null;
    const rim = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    rim.setAttribute('class', 'rrim'); rim.setAttribute('aria-hidden', 'true');
    wheel.prepend(rim);
    let W = 0, H = 0, R = 0, cx = 0, cy = 0;
    function geometry() {
      W = wheel.clientWidth; H = wheel.clientHeight;
      R = Math.max(260, Math.min(W * 0.62, 420));           // gondolas ride this circle
      cx = W / 2; cy = H * 0.5 + R;                          // the top gondola sits mid-height; the hub is out of sight below
      rim.setAttribute('viewBox', `0 0 ${W} ${H}`); rim.setAttribute('width', W); rim.setAttribute('height', H);
      rim.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${R + 135}" class="rrim-disk"/><circle cx="${cx}" cy="${cy}" r="${R + 135}" class="rrim-edge" fill="none"/>` +
        `<circle cx="${cx}" cy="${cy}" r="${R}" class="rrim-track" fill="none"/><g class="rrim-spokes"></g>`;
      draw();
    }
    function draw() {
      faces.forEach((f, i) => {
        const a = ((-i * step + phi) * Math.PI) / 180;
        const x = cx + R * Math.sin(a), y = cy - R * Math.cos(a);
        f.style.transform = `translate(${Math.round(x - f.offsetWidth / 2)}px, ${Math.round(y - f.offsetHeight / 2)}px)`;
        f.style.visibility = y - f.offsetHeight / 2 > H ? 'hidden' : 'visible';
      });
      const sp = rim.querySelector('.rrim-spokes');
      if (sp) sp.innerHTML = faces.map((_, i) => { const a = ((-i * step + phi) * Math.PI) / 180; return `<line x1="${cx}" y1="${cy}" x2="${cx + (R + 135) * Math.sin(a)}" y2="${cy - (R + 135) * Math.cos(a)}" class="rrim-spoke"/>`; }).join('');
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

// SOLAR HUB · THE WHEEL (Dec 8, 2026).
//
// William: leave Bank 1 and Bank 5 up; put the others "more like a wheel ... like a wheel on a car ...
// in view for like 5 seconds, and then as soon as the other one starts coming up, that drops off ...
// if it looked 3D, that would even be better."
//
// Banks 2, 3 and 4 sit on the faces of a drum that turns toward you every 5 seconds: the next dial
// rises from below as the current one tips up and away over the top. Hovering holds it still; the
// marks under it show which bank is in front. Only the drum's angle animates (one transform every
// 5 s), so it stays light on a 4 GB Chromebook. This is display only: the Bluetooth keeps its own pace.
(() => {
  const EVERY = 5000;
  function mount(wheel, drum, dots, faces, labels) {
    const n = faces.length, step = 360 / n;
    let k = 0, held = false, timer = null;
    const R = () => Math.round((wheel.clientHeight / 2) / Math.tan(Math.PI / n));
    function place() {
      const r = R();
      faces.forEach((f, i) => { f.style.transform = `rotateX(${-i * step}deg) translateZ(${r}px)`; });
      turn(false);
    }
    function turn(animate = true) {
      drum.style.transition = animate ? '' : 'none';
      drum.style.transform = `translateZ(${-R()}px) rotateX(${k * step}deg)`;
      const front = ((k % n) + n) % n;
      faces.forEach((f, i) => { f.classList.toggle('front', i === front); f.setAttribute('aria-hidden', i === front ? 'false' : 'true'); f.tabIndex = i === front ? 0 : -1; });
      dots.querySelectorAll('span').forEach((d, i) => d.classList.toggle('on', i === front));
      wheel.dataset.front = labels[front];
    }
    const next = () => { if (!held && !document.hidden) { k++; turn(); } };
    dots.innerHTML = labels.map((l) => `<span role="button" tabindex="-1" data-go="${l}">BANK ${l}</span>`).join('');
    dots.addEventListener('click', (e) => {
      const d = e.target.closest('[data-go]'); if (!d) return;
      const i = labels.indexOf(+d.dataset.go), cur = ((k % n) + n) % n;
      k += (i - cur + n) % n; turn();
      clearInterval(timer); timer = setInterval(next, EVERY);   // give the picked one its full 5 seconds
    });
    wheel.addEventListener('mouseenter', () => { held = true; wheel.classList.add('held'); });
    wheel.addEventListener('mouseleave', () => { held = false; wheel.classList.remove('held'); });
    wheel.addEventListener('focusin', () => { held = true; });
    wheel.addEventListener('focusout', () => { held = false; });
    window.addEventListener('resize', place);
    place();
    timer = setInterval(next, EVERY);
    return { front: () => labels[((k % n) + n) % n] };
  }
  window.Wheel = { mount };
})();

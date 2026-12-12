// SOLAR HUB · COUNTDOWN TO THE WATCHDOG'S RESTART (Dec 12, 2026).
//
// William: "a very simple countdown until the watchdog's going to refresh", on the left, right under INFO and
// VOICE. It has no clock of its own: it reads the time recover.js loaded and its interval, 60 minutes since
// the later Dec 12 change (it was 90) (window.SolarWatchdog), so it always matches the restart that will actually happen. Every reload starts a
// fresh 60 minutes, and so does this. With ?demo=1 the watchdog is off, so there is nothing to count down.
//
// Later Dec 12, William: "put the actual counter in that amber color, that darker amber color like you have it,
// underneath, right underneath where it says restart in". So RESTART IN is the label on its own line and the
// counter (or RESTARTING… at zero) sits on the line below it, in the darker amber (#f0a030, console.css).
(() => {
  const wd = window.SolarWatchdog;
  if (!wd || document.querySelector('.railcount')) return;
  const el = document.createElement('div');
  el.className = 'railcount';
  el.title = 'Solar Hub restarts itself 60 minutes after it loads. A reload starts the 60 minutes over.';
  const after = document.querySelector('.railvoice') || document.querySelector('.railinfo');
  if (after) after.insertAdjacentElement('afterend', el); else document.body.appendChild(el);
  const pad = (n) => String(n).padStart(2, '0');
  function paint() {
    const left = Math.max(0, wd.restartAt - Date.now());
    if (left <= 0) { el.innerHTML = 'RESTART IN<b>RESTARTING…</b>'; return; }
    const s = Math.ceil(left / 1000);
    el.innerHTML = `RESTART IN<b>${Math.floor(s / 60)}:${pad(s % 60)}</b>`;
  }
  paint();
  setInterval(paint, 1000);
})();

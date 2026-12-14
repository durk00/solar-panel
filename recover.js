// SOLAR HUB · THE WATCHDOG: A FULL RESTART EVERY 60 MINUTES, NO MATTER WHAT (Dec 9, rebuilt Dec 12, 2026).
//
// Dec 9, William: everything dropped (0 OF 8 ANSWERING) and stayed down until he hit refresh.
// Dec 12, William: "No three minute." "Every ninety minutes ... no matter what ... I don't care if things are
// connected or not ... reset the entire system." So there is ONE rule and no dropout checks at all:
// Dec 12, later, William: "Everything fell off. So, I think 90 minutes is too long. I would set it for 60
// minutes ... Let's try 60 minutes and see if that helps out." So the interval is now 60 minutes; nothing
// else about the restart changed.
//   - 60 minutes after the page loads, it restarts. Connected or not, answering or not, a box open or not,
//     minimized or not, Bluetooth on or off. Nothing holds it up and nothing triggers it early.
//   - The restart is one he can SEE: a full-screen RESTARTING panel shows, every connection is cut on purpose,
//     then the page reloads normally and the dials start over empty and fill back in, like closing and
//     reopening the app. The reload starts the next 60 minutes.
//   - For 3 minutes afterwards a line under the status says when it restarted and why.
// What a page can't do: quit Chrome, reset the Chromebook's Bluetooth, or clear Chrome's whole cache. A device
// Chrome doesn't hand back by itself after the reload still needs a tap on RECONNECT (Chrome's rule: picking a
// device needs a person's tap). While the Chromebook sleeps nothing runs; if 60 minutes have passed by the time
// it wakes, the restart happens within about 20 seconds of waking.
(() => {
  if (/[?&]demo=1/.test(location.search)) return;
  const M = 60000, PLANNED = 60 * M, NOTE = 'solarhub_restart_note';
  const loadedAt = Date.now();
  let restarting = false;
  // Dec 12: the countdown in the side rail (countdown.js) reads these, so it shows this watchdog's own
  // clock and the two can't drift apart.
  // Dec 13: dropwatch.js uses restart() for its early restart when every watched device has gone silent, so both
  // restarts take the same path (RESTARTING panel, everything cut, normal reload, voice check, offline copy).
  window.SolarWatchdog = Object.freeze({ loadedAt, planned: PLANNED, restartAt: loadedAt + PLANNED, restart: (why) => restart(why, 'watchdog') });
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
  // the old watchdogs' dropout bookkeeping is no longer used
  ['solarhub_recovered', 'solarhub_recover_tries'].forEach((k) => { try { localStorage.removeItem(k); } catch (e) {} });
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  // a small line under the status line: when the next restart is, or that one just happened
  let noteEl = null;
  function note(html) {
    if (!noteEl) {
      const s = document.getElementById('status'); if (!s) return;
      noteEl = document.createElement('div'); noteEl.id = 'wdnote'; noteEl.className = 'status';
      noteEl.style.cssText = 'font-size:11px;opacity:.8';
      s.insertAdjacentElement('afterend', noteEl);
    }
    noteEl.innerHTML = html;
  }

  function restart(why, src = 'planned') {
    if (restarting) return false;
    restarting = true;
    const now = Date.now();
    put(NOTE, JSON.stringify({ at: now, why, src }));
    console.log(`Solar Hub watchdog: ${why}. Disconnecting everything and reloading.`);
    const o = document.createElement('div'); o.id = 'wdrestart';
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(4,7,10,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:600 14px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.2em;color:#ffb84a;text-align:center';
    o.innerHTML = `<div style="font-size:26px">RESTARTING SOLAR HUB</div><div style="color:#b0926a">${why.toUpperCase()}</div><div id="wdstep">DISCONNECTING EVERYTHING…</div>`;
    document.body.appendChild(o);
    let n = 0; try { n = window.Link && window.Link.shutdown ? window.Link.shutdown() : 0; } catch (e) {}
    const s = document.getElementById('status'); if (s) s.textContent = 'RESTARTING · DISCONNECTING EVERYTHING…';
    // give the disconnects a moment to settle, then a normal reload
    setTimeout(() => { const st = document.getElementById('wdstep'); if (st) st.textContent = `${n} DISCONNECTED · RELOADING…`; }, 2500);
    setTimeout(() => location.reload(), 3500);
    return true;
  }

  // after a restart: say so for 3 minutes, so it's clear it happened
  let shown = null; try { shown = JSON.parse(get(NOTE) || 'null'); } catch (e) {}
  const showUntil = shown && shown.at && Date.now() - shown.at < 60000 ? Date.now() + 3 * M : 0;

  function tick() {
    if (restarting) return;
    const now = Date.now();
    if (now - loadedAt >= PLANNED) return restart('Planned restart (every 60 minutes)');
    const next = `AUTO-RESTART ${clock(loadedAt + PLANNED)}`;
    if (showUntil && now < showUntil) note(`<b>RESTARTED ${clock(shown.at)}</b> · ${shown.why.toUpperCase()} · NEXT ${clock(loadedAt + PLANNED)}`);
    else note(next);
  }
  setTimeout(tick, 1000);
  setInterval(tick, 20000);
})();

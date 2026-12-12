// SOLAR HUB · THE WATCHDOG: GET BACK ON ITS FEET BY ITSELF (Dec 9, rebuilt Dec 12, 2026).
//
// Dec 9, William: everything dropped (0 OF 8 ANSWERING) and stayed down until he hit refresh.
// Dec 12, ~2 a.m., William: on v207 every light went dark after about two hours and the watchdog never brought
// it back. The screen froze on the last numbers ("zombie": looks live, nothing new coming in). What he asked for:
//   - a planned restart every 90 minutes, to keep things fresh;
//   - a restart when nothing has answered for 3 minutes. "Nothing answering" is any one of these, held for 3 min:
//       1. no device has sent a NEW reading (Link.lastHeard), even if the numbers on screen still look live;
//       2. the status line says 0 OF n ANSWERING;
//       3. every lamp on the left rail is dark AND the battery dials are muted (dimmed);
//   - a restart he can SEE: every connection is cut on purpose, a full-screen RESTARTING panel shows, then the
//     page reloads and the dials start over empty and fill back in, like closing and reopening the app.
// What a page can't do: quit Chrome, reset the Chromebook's Bluetooth, or clear Chrome's whole cache. A device
// Chrome doesn't hand back by itself after the reload still needs a tap on RECONNECT (Chrome's rule: picking a
// device needs a person's tap).
// Brakes, so it can never get stuck restarting over and over:
//   - at least 10 minutes between dropout restarts; if they keep finding nothing answering, 20, then 30 minutes;
//     (a planned restart doesn't start that clock: if nothing answers after one, the 3-minute rescue still runs);
//   - not while SET UP DEVICES or a bank's box is open (it waits until it's closed);
//   - not when Chrome says Bluetooth is off (it says so on screen and waits);
//   - not when Chrome handed back none of the devices (only RECONNECT can fix that; it says so);
//   - minimized with SOUND OFF and no battery to read, the controllers rest on purpose: no dropout restart then.
(() => {
  if (/[?&]demo=1/.test(location.search)) return;
  const M = 60000, QUIET = 3 * M, PLANNED = 90 * M, GAPS = [10 * M, 20 * M, 30 * M];
  const KEY = 'solarhub_recovered', TRIES = 'solarhub_recover_tries', NOTE = 'solarhub_restart_note';
  const loadedAt = Date.now();
  let baseline = loadedAt, statusZeroSince = 0, darkSince = 0, restarting = false;
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const L = () => window.Link;

  // a small line under the status line: when the next planned restart is, or what the watchdog is doing
  let noteEl = null;
  function note(text, loud) {
    if (!noteEl) {
      const s = document.getElementById('status'); if (!s) return;
      noteEl = document.createElement('div'); noteEl.id = 'wdnote'; noteEl.className = 'status';
      noteEl.style.cssText = 'font-size:11px;opacity:.8';
      s.insertAdjacentElement('afterend', noteEl);
    }
    noteEl.innerHTML = loud ? `<b>${text}</b>` : text;
  }

  function statusCount() {
    const t = (document.getElementById('status') || {}).textContent || '';
    const m = /(\d+)\s+OF\s+(\d+)\s+ANSWERING/i.exec(t);
    return m ? { live: +m[1], total: +m[2] } : null;
  }
  // the left rail's lamps all dark, and (in the radar look) every battery dial muted
  function looksDark() {
    const lamps = [...document.querySelectorAll('#rail .lamp')];
    if (!lamps.length || lamps.some((l) => l.classList.contains('on'))) return false;
    if (!document.body.classList.contains('radar')) return true;
    const dials = [...document.querySelectorAll('[data-side] .rg')].filter((d) => !d.classList.contains('paused'));
    return dials.length > 0 && dials.every((d) => d.classList.contains('rg-off'));
  }
  async function bluetoothOn() {
    try { return navigator.bluetooth && navigator.bluetooth.getAvailability ? await navigator.bluetooth.getAvailability() : true; } catch (e) { return true; }
  }
  const boxOpen = () => ['setupBox', 'detail'].some((id) => { const d = document.getElementById(id); return d && d.open; });
  const soundOn = () => get('solarpanel_sound') === 'on';

  function restart(why, dropout) {
    if (restarting) return;
    restarting = true;
    const now = Date.now();
    if (dropout) put(KEY, now);   // the 10/20/30-minute brakes count dropout restarts; a planned one doesn't hold up a rescue
    put(TRIES, dropout ? (+get(TRIES) || 0) + 1 : 0);
    put(NOTE, JSON.stringify({ at: now, why }));
    console.log(`Solar Hub watchdog: ${why}. Disconnecting everything and reloading.`);
    const o = document.createElement('div'); o.id = 'wdrestart';
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(4,7,10,.94);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:600 14px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.2em;color:#ffb84a;text-align:center';
    o.innerHTML = `<div style="font-size:26px">RESTARTING SOLAR HUB</div><div style="color:#b0926a">${why.toUpperCase()}</div><div id="wdstep">DISCONNECTING EVERYTHING…</div>`;
    document.body.appendChild(o);
    let n = 0; try { n = L() && L().shutdown ? L().shutdown() : 0; } catch (e) {}
    const s = document.getElementById('status'); if (s) s.textContent = 'RESTARTING · DISCONNECTING EVERYTHING…';
    // give the disconnects a moment to settle, then reload
    setTimeout(() => { const st = document.getElementById('wdstep'); if (st) st.textContent = `${n} DISCONNECTED · RELOADING…`; }, 2500);
    setTimeout(() => location.reload(), 3500);
  }

  async function check() {
    if (restarting) return;
    const now = Date.now(), link = L();
    const recs = link && link.records ? link.records().filter((r) => !r.paused) : [];

    // a planned restart every 90 minutes
    if (now - loadedAt >= PLANNED) {
      if (boxOpen()) return note('PLANNED RESTART WAITING · CLOSE THE BOX FIRST');
      return restart('Planned restart (every 90 minutes)', false);
    }
    const plannedLine = `AUTO-RESTART ${clock(loadedAt + PLANNED)}`;
    if (!link || !recs.length) { statusZeroSince = darkSince = 0; return note(plannedLine); }

    // minimized with SOUND OFF and no battery to read: the controllers rest on purpose, so silence means nothing
    const anyBattery = recs.some((r) => r.family === 'wattcycle');
    if (document.hidden && !soundOn() && !anyBattery) { baseline = now; statusZeroSince = darkSince = 0; return note(plannedLine); }

    // the three signs of nothing answering
    const lastHeard = link.lastHeard ? link.lastHeard() : 0;
    if (lastHeard && now - lastHeard < 60000) put(TRIES, 0);   // a real new reading: the restarts worked, start the brakes over
    const heardAgo = now - Math.max(lastHeard, baseline);
    const c = statusCount();
    if (c && c.total && c.live === 0) statusZeroSince = statusZeroSince || now; else statusZeroSince = 0;
    if (looksDark()) darkSince = darkSince || now; else darkSince = 0;
    const quiet = Math.max(heardAgo, statusZeroSince ? now - statusZeroSince : 0, darkSince ? now - darkSince : 0);
    if (quiet < 60000) return note(plannedLine);
    const mmss = `${Math.floor(quiet / M)}:${String(Math.floor((quiet % M) / 1000)).padStart(2, '0')}`;
    if (quiet < QUIET) return note(`NOTHING NEW FOR ${mmss} · RESTART AT 3:00`, true);

    if (link.held && link.held() === 0) return note('CHROME HANDED BACK NO DEVICES · TAP RECONNECT', true);
    const tries = +get(TRIES) || 0, gap = GAPS[Math.min(Math.max(tries - 1, 0), GAPS.length - 1)], last = +get(KEY) || 0;
    if (now - last < gap) return note(`NOTHING ANSWERING · NEXT RESTART ${clock(last + gap)}`, true);
    if (boxOpen()) return note('NOTHING ANSWERING · RESTART WAITING FOR THE BOX TO CLOSE', true);
    if (!(await bluetoothOn())) return note('CHROME SAYS BLUETOOTH IS OFF · WAITING FOR IT', true);
    const why = heardAgo >= QUIET ? 'No new readings for 3 minutes' : darkSince && now - darkSince >= QUIET ? 'Every lamp dark for 3 minutes' : 'Nothing answering for 3 minutes';
    restart(why, true);
  }

  // after a restart: say so for 3 minutes, so it's clear it happened
  let shown = null; try { shown = JSON.parse(get(NOTE) || 'null'); } catch (e) {}
  const showUntil = shown && shown.at && Date.now() - shown.at < 60000 ? Date.now() + 3 * M : 0;
  const tick = () => {
    if (showUntil && Date.now() < showUntil) { check(); if (!restarting && !(noteEl && noteEl.querySelector('b'))) note(`<b>RESTARTED ${clock(shown.at)}</b> · ${shown.why.toUpperCase()}`); }
    else check();
  };
  setTimeout(tick, 1000);
  setInterval(tick, 20000);
})();

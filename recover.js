// SOLAR PANEL · GET BACK ON ITS FEET BY ITSELF (Dec 9, 2026).
//
// William, 17:17: everything dropped (0 OF 8 ANSWERING) and stayed down until he hit refresh, which
// brought it all straight back. When the Chromebook's Bluetooth hiccups, the page's hold on every device
// goes stale, and a refresh is what gets fresh ones. So the page does that refresh itself:
//   - only after things HAD been answering, and then NOTHING has answered for 2 minutes;
//   - only if Bluetooth is switched on (no point refreshing into a dead radio);
//   - not while the Anker card is in the middle of a reading;
//   - at most once every 10 minutes, so it can never get stuck refreshing over and over;
//   - minimized, only with SOUND ON (that's when the dings are counting on it).
(() => {
  const QUIET = 2 * 60000, GAP = 10 * 60000, KEY = 'solarhub_recovered';
  let seenAnswering = false, zeroSince = 0;

  function answering() {
    const m = /(\d+)\s+OF\s+(\d+)\s+ANSWERING/i.exec((document.getElementById('status') || {}).textContent || '');
    return m ? { live: +m[1], total: +m[2] } : null;
  }
  async function bluetoothOn() {
    try { return navigator.bluetooth && navigator.bluetooth.getAvailability ? await navigator.bluetooth.getAvailability() : true; } catch (e) { return true; }
  }
  async function check() {
    const a = answering(); if (!a || !a.total) return;
    if (a.live > 0) { seenAnswering = true; zeroSince = 0; return; }
    if (!seenAnswering) return;
    if (!zeroSince) { zeroSince = Date.now(); return; }
    if (Date.now() - zeroSince < QUIET) return;
    let last = 0; try { last = +localStorage.getItem(KEY) || 0; } catch (e) {}
    if (Date.now() - last < GAP) return;
    if (document.querySelector('#anker.busy')) return;
    // minimized with SOUND OFF, the controllers rest on purpose and paused batteries say nothing: wait till it's up
    let sound = false; try { sound = localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) {}
    if (document.hidden && !sound) return;
    if (!(await bluetoothOn())) return;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    console.log('Solar Hub watchdog: nothing answering for 2 minutes, refreshing the page');
    const s = document.getElementById('status'); if (s) s.textContent = 'NOTHING ANSWERING · RECONNECTING EVERYTHING…';
    setTimeout(() => location.reload(), 1500);
  }
  if (!/[?&]demo=1/.test(location.search)) setInterval(check, 20000);
})();

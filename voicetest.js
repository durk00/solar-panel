// SOLAR HUB · AUTOMATIC VOICE CHECK ON EVERY LOAD (Dec 12, 2026; changed Dec 13).
//
// William, Dec 12: no button. After a reload the page should try to talk by itself, with nobody touching
// anything, to find out whether Chrome's autoplay rule blocks speech on a freshly loaded page.
// Dec 13, William: on every refresh, manual or automatic (the 60-minute restart), the voice says just
// "Voice on." (Dec 24, William: was "Voice check."; "voice on" says what it means.) Hearing it after an automatic restart proves the voice works unattended. It goes through
// ChargeWatch.say, the same call the bank and Victron alerts use (same voice, same 0.9 s pause), and
// only with SOUND on; with SOUND off it says nothing and logs SKIPPED. Once per load, about 5 seconds in.
// Not in ?demo=1.
//
// What it reports, and how it knows (nothing is marked SPOKE just because the page asked to speak):
//   SPOKE      Chrome fired the utterance's start event: it really began speaking.
//   BLOCKED    Chrome answered with the error "not-allowed": the autoplay rule stopped it.
//   ERROR      Chrome answered with another error (named).
//   NO ANSWER  12 seconds passed with no start and no error: unknown, Chrome said nothing either way.
//   SKIPPED    SOUND was off, so it didn't try.
// Each result says whether that load came from the automatic restart or a manual refresh, whether the page
// had been touched before the attempt (then the test isn't clean), and whether Chrome's sound engine came up
// "running" or "suspended" on its own (a second hint; no sound).
// Dec 13, William: "it has to be honest... it can't just be wrong." "Touched" now means only a click, tap or
// key press the page itself saw after this load and before the voice attempt (pointerdown, mousedown,
// touchstart, keydown, caught in the capture phase). Moving or hovering the mouse doesn't count. Chrome's
// navigator.userActivation.hasBeenActive is no longer used for this: Chrome carries it over from earlier
// clicks on the site across a reload, so after an automatic restart nobody touched, it still said "touched".
// When Chrome says that but the page saw no touch, the detail adds a separate note, "Chrome remembers
// earlier use of this site (not a touch on this load)". That note is information only, never a touch.
// The result shows as a short tag in the top right corner for 30 minutes (hover it for the detail), and
// the last three are listed, with the detail, at the bottom of the VOICE box in the side rail.
// Nothing is sent to the gear; the alerts and the SOUND setting are not changed.
(() => {
  if (/[?&]demo=1/.test(location.search) || !document.getElementById('status')) return;
  const VER = 'v214', SEEN = 'solarhub_voicetest_seen', AUTO = 'solarhub_voicetest_auto', LOG = 'solarhub_voicetest_log';
  const RESTART_NOTE = 'solarhub_restart_note';
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const loadedAt = Date.now();

  // touches this load: only input the page itself sees after it loaded (mouse movement and hover don't count)
  let firstTouch = null;   // { at, how } of the first click/tap/key after load
  const seeTouch = (e) => {
    if (firstTouch) return;
    firstTouch = { at: Date.now(), how: e.type === 'keydown' ? 'keyed' : (e.type === 'touchstart' ? 'tapped' : 'clicked') };
  };
  ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach((t) => { try { window.addEventListener(t, seeTouch, { capture: true, passive: true }); } catch (e) {} });
  const clockSec = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });

  function log() { try { return JSON.parse(get(LOG) || '[]'); } catch (e) { return []; } }
  function keep(r) { const l = log().concat(r).slice(-6); put(LOG, JSON.stringify(l)); paintBox(); }

  // the last results, inside the VOICE box (voice.js), so they can be read later
  function paintBox() {
    const box = document.querySelector('.railvoice'); if (!box) return;
    let p = box.querySelector('.rv-test');
    if (!p) { p = document.createElement('p'); p.className = 'rv-note rv-test'; box.appendChild(p); }
    const l = log().slice(-3).reverse();
    p.innerHTML = l.length ? '<b>Automatic voice tests</b><br>' + l.map((r) => `${clock(r.at)} · ${r.why}: <b>${r.result}</b>${r.detail ? ' · ' + r.detail : ''}`).join('<br>') : '';
  }

  // a short tag pinned in the top right corner, above the month/year/trip counters (pinned, so nothing on the
  // page moves or grows); the full detail is in its tooltip and in the VOICE box
  let lineEl = null, lineUntil = 0;
  function line(html, detail) {
    if (!lineEl) {
      lineEl = document.createElement('div'); lineEl.id = 'vtnote';
      lineEl.style.cssText = 'position:fixed;top:3px;right:12px;z-index:50;font:600 10px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.16em;color:#b0926a;white-space:nowrap;pointer-events:auto';
      document.body.appendChild(lineEl);
    }
    lineEl.innerHTML = html;
    lineEl.title = detail || '';
  }

  // which test, if any, this load is for
  // Dec 13, William: every load, manual or automatic, gets its one check. The log says which it was.
  let rn = null; try { rn = JSON.parse(get(RESTART_NOTE) || 'null'); } catch (e) {}
  const afterRestart = rn && rn.at && loadedAt - rn.at < 60000 && get(AUTO) !== String(rn.at);
  if (afterRestart) put(AUTO, rn.at);
  put(SEEN, VER);   // (the old once-per-version test is no longer used)
  // Dec 13: a restart from the dropout watchdog (dropwatch.js) says so, so the tag tells the two restarts apart
  const why = afterRestart ? (rn.src === 'watchdog' ? 'After a watchdog restart (all devices silent)' : 'After the 60-minute restart') : 'Page loaded (manual refresh)';
  paintBox(); setTimeout(paintBox, 1500);
  if (get('solarpanel_sound') !== 'on') { keep({ at: loadedAt, why, result: 'SKIPPED', detail: 'SOUND off' }); line('VOICE CHECK: SKIPPED (SOUND OFF)', why + ': SOUND is off, so it stayed quiet'); setTimeout(() => { if (lineEl) { lineEl.remove(); lineEl = null; } }, 30 * 60000); return; }
  if (!('speechSynthesis' in window)) { keep({ at: loadedAt, why, result: 'ERROR', detail: 'this browser has no speech' }); line('VOICE TEST: ERROR', 'This browser has no speech'); return; }

  line("VOICE TEST IN 5 SEC · DON'T TOUCH", 'Automatic voice test: ' + why);
  // Chrome's own memory of earlier use of the site (it survives a reload): an informational note only
  const chromeRemembers = () => { try { return !!(navigator.userActivation && navigator.userActivation.hasBeenActive); } catch (e) { return false; } };
  let engine = '';
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { const ac = new AC(); engine = ac.state; setTimeout(() => { try { ac.close(); } catch (e) {} }, 500); } } catch (e) {}

  function attempt() {
    const touch = firstTouch ? { ...firstTouch } : null;   // what was seen up to this moment, not after
    const remembered = !touch && chromeRemembers();
    const r = { at: Date.now(), why, result: 'NO ANSWER', detail: '' };
    const touchText = touch ? `page was touched after it loaded (${touch.how} at ${clockSec(touch.at)}), not a clean test` : 'nobody touched the page since it loaded';
    const extra = () => [touchText, remembered ? 'note: Chrome remembers earlier use of this site (not a touch on this load)' : '', engine ? 'sound engine ' + engine : '', 'SOUND ' + (get('solarpanel_sound') === 'on' ? 'on' : 'off')].filter(Boolean).join(' · ');
    let done = false;
    const finish = (result, detail) => {
      if (done) return; done = true;
      r.result = result; r.detail = [detail, extra()].filter(Boolean).join(' · ');
      keep(r);
      console.log(`Solar Hub voice test (${why}): ${result} · ${r.detail}`);
      line(`VOICE TEST ${clock(r.at).toUpperCase()}: <b style="color:${result === 'SPOKE' ? '#7fd38a' : '#ffb84a'}">${result}</b>`, `${why}: ${result} · ${r.detail}`);
      lineUntil = Date.now() + 30 * 60000;
    };
    line('VOICE TEST · TRYING…', 'Automatic voice test: ' + why);
    try {
      if (!window.ChargeWatch || !window.ChargeWatch.say) return finish('ERROR', 'the alert voice (chargewatch.js) did not load');
      window.ChargeWatch.say('Voice on.', {
        onstart: () => finish('SPOKE', 'Chrome started speaking'),
        onerror: (e) => { const er = (e && e.error) || 'unknown'; finish(er === 'not-allowed' ? 'BLOCKED' : 'ERROR', er === 'not-allowed' ? 'Chrome said not-allowed (autoplay rule)' : 'Chrome error: ' + er); },
      });
    } catch (e) { finish('ERROR', 'could not start: ' + (e && e.message || e)); }
    setTimeout(() => finish('NO ANSWER', 'no start and no error from Chrome in 12 seconds'), 12000);
  }
  // give Chrome a moment to load its voices, then try about 5 seconds after the page loaded
  try { speechSynthesis.getVoices(); } catch (e) {}
  setTimeout(attempt, 5000);
  setInterval(() => { if (lineEl && lineUntil && Date.now() > lineUntil) { lineEl.remove(); lineEl = null; lineUntil = 0; } }, 60000);
  window.VoiceTest = { log };
})();

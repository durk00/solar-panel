// SOLAR HUB · AUTOMATIC VOICE TEST AFTER A RELOAD (Dec 12, 2026).
//
// William, Dec 12: no button. After a reload the page should try to talk by itself, with nobody touching
// anything, to find out whether Chrome's autoplay rule blocks speech on a freshly loaded page.
//
// When it runs (each one ONCE, then never again; reloading again does not repeat it):
//   1. The first load of this version (the hard refresh after the merge).
//   2. The first automatic 60-minute restart after that (recover.js leaves a note just before it reloads;
//      the test only counts it if the page came back within a minute of that note).
//   Add ?voicetest=1 to the address to run it again by hand.
// About 5 seconds after the page loads it says "Solar Hub voice check." It runs whether SOUND is on or off,
// because the question is whether Chrome lets the page speak at all.
//
// What it reports, and how it knows (nothing is marked SPOKE just because the page asked to speak):
//   SPOKE      Chrome fired the utterance's start event: it really began speaking.
//   BLOCKED    Chrome answered with the error "not-allowed": the autoplay rule stopped it.
//   ERROR      Chrome answered with another error (named).
//   NO ANSWER  12 seconds passed with no start and no error: unknown, Chrome said nothing either way.
// It also notes whether the page had been touched before the attempt (then the test isn't clean),
// and whether Chrome's sound engine came up "running" or "suspended" on its own (a second hint; no sound).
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
  let why = '';
  if (/[?&]voicetest=1/.test(location.search)) why = 'Run by hand (?voicetest=1)';
  else {
    let rn = null; try { rn = JSON.parse(get(RESTART_NOTE) || 'null'); } catch (e) {}
    const afterRestart = rn && rn.at && loadedAt - rn.at < 60000;
    if (get(SEEN) !== VER) { why = 'First load of ' + VER; put(SEEN, VER); }
    else if (afterRestart && get(AUTO) !== VER) { why = 'After the 60-minute restart'; put(AUTO, VER); }
  }
  paintBox(); setTimeout(paintBox, 1500);
  if (!why) return;
  if (!('speechSynthesis' in window)) { keep({ at: loadedAt, why, result: 'ERROR', detail: 'this browser has no speech' }); line('VOICE TEST: ERROR', 'This browser has no speech'); return; }

  line("VOICE TEST IN 5 SEC · DON'T TOUCH", 'Automatic voice test: ' + why);
  const touched = () => { try { return !!(navigator.userActivation && navigator.userActivation.hasBeenActive); } catch (e) { return false; } };
  let engine = '';
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { const ac = new AC(); engine = ac.state; setTimeout(() => { try { ac.close(); } catch (e) {} }, 500); } } catch (e) {}

  function voice() {
    try {
      const vs = speechSynthesis.getVoices(), pick = get('solarhub_voice') || '';
      return (pick && vs.find((x) => x.name === pick)) || vs.find((x) => /chrome ?os us english 6\b/i.test(x.name)) || vs.find((x) => /^en[-_]US/i.test(x.lang)) || null;
    } catch (e) { return null; }
  }

  function attempt() {
    const wasTouched = touched();
    const r = { at: Date.now(), why, result: 'NO ANSWER', detail: '' };
    const extra = () => [wasTouched ? 'page was touched first, not a clean test' : 'nobody touched the page', engine ? 'sound engine ' + engine : '', 'SOUND ' + (get('solarpanel_sound') === 'on' ? 'on' : 'off')].filter(Boolean).join(' · ');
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
      const u = new SpeechSynthesisUtterance('Solar Hub voice check.'); u.rate = 0.95; u.lang = 'en-US';
      const v = voice(); if (v) { u.voice = v; u.lang = v.lang; }
      u.onstart = () => finish('SPOKE', 'Chrome started speaking');
      u.onerror = (e) => { const er = (e && e.error) || 'unknown'; finish(er === 'not-allowed' ? 'BLOCKED' : 'ERROR', er === 'not-allowed' ? 'Chrome said not-allowed (autoplay rule)' : 'Chrome error: ' + er); };
      speechSynthesis.speak(u);
    } catch (e) { finish('ERROR', 'could not start: ' + (e && e.message || e)); }
    setTimeout(() => finish('NO ANSWER', 'no start and no error from Chrome in 12 seconds'), 12000);
  }
  // give Chrome a moment to load its voices, then try about 5 seconds after the page loaded
  try { speechSynthesis.getVoices(); } catch (e) {}
  setTimeout(attempt, 5000);
  setInterval(() => { if (lineEl && lineUntil && Date.now() > lineUntil) { lineEl.remove(); lineEl = null; lineUntil = 0; } }, 60000);
  window.VoiceTest = { log };
})();

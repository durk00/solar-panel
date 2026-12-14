// SOLAR HUB · DROPOUT WATCHDOG: RESTART EARLY WHEN EVERY DEVICE HAS GONE SILENT (Dec 13, 2026).
//
// Dec 13, William: about 18 minutes after the 60-minute restart the devices dropped one by one (the Victron
// first), and the last one went with 42 minutes still on the countdown, so the page sat dead until the planned
// restart. A restart brings them back. So, beside the 60-minute restart (recover.js, unchanged):
//   - Every device the page is reading right now (Link.watching(): monitoring on, handed back by Chrome; paused
//     devices never count and stay disconnected after any restart) has its last fresh reading time kept.
//   - A device is SILENT when it has had no fresh reading for GRACE (3 minutes), or for its own stale time if
//     that is longer (the same stale time its dial uses, 4 minutes for a controller on the wheel).
//   - Only when ALL of them are silent does it restart, through the same path as the 60-minute restart
//     (SolarWatchdog.restart). Some silent and some answering: logged, no restart. The per-device loops in
//     link.js already keep retrying a dropped device by themselves; a page can't re-pick a device without a tap.
//   - Never in the first 2 minutes after a load (or a wake from sleep), while devices are still connecting.
//   - At most one watchdog restart per 10 minutes. If a watchdog restart brings nothing back, the next waits
//     longer: 10, then 20, then 30 minutes, and stays at 30 until a device answers again.
//   - The reload starts a full new 60 minutes on the countdown, as any reload does.
//   - Every drop, return, all-silent and restart is logged with the time and minutes since the page loaded
//     (kept across reloads, last 40), shown under RESTART IN in the side rail; click it for the log. Each entry
//     also says how many devices had monitoring on, how many Bluetooth links were open and how many answered.
// Nothing is sent to the gear. Not in ?demo=1.
(() => {
  const wd = window.SolarWatchdog, L = window.Link;
  if (!wd || !wd.restart || !L || !L.watching || /[?&]demo=1/.test(location.search)) return;
  const M = 60000;
  const GRACE = 3 * M;            // all watched devices silent this long: restart
  const STARTUP = 2 * M;          // no watchdog restart this soon after a load or a wake
  const BACKOFF = [10 * M, 20 * M, 30 * M];   // gap after a watchdog restart; longer each time one brings nothing back
  const TICK = 5000, WAKE_GAP = 150000;       // a pause between checks this long means the Chromebook slept
  const STATE = 'solarhub_dropwatch', LOG = 'solarhub_dropwatch_log';
  const NAMES = { 'b1-wc': 'Bank 1 battery', 'b1-rd': 'Bank 1 controller', 'b2-rd': 'Bank 2 controller', 'b3-rd': 'Bank 3 controller', 'b4-rd': 'Bank 4 controller', 'b5-wc': 'Bank 5 battery', 'b5-rd': 'Bank 5 controller', 'vic-solar': 'Victron charge controller', 'vic-dcdc': 'Victron DC-DC' };
  const loadedAt = wd.loadedAt;
  const get = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const minsIn = (t) => Math.max(0, Math.round((t - loadedAt) / M));
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nameOf = (slot) => NAMES[slot] || slot || '?';

  // restart history: { at, fails, back }. back = a device answered after that watchdog restart.
  let st = get(STATE) || { at: 0, fails: 0, back: true };
  const log = () => get(LOG) || [];
  // Dec 13, William: every device on at once may be past what the Chromebook's Bluetooth can hold, so each entry
  // also says how many devices had monitoring on, how many links were open and how many were answering.
  function counts() {
    const on = L.records().filter((r) => !r.paused).length;
    let open = 0; try { open = L.linked ? L.linked() : 0; } catch (e) {}
    return `${on} on · ${open} linked · ${answering().length} answering`;
  }
  function note(what) {
    const now = Date.now(), e = { at: now, min: minsIn(now), what: `${what} · ${counts()}` };
    put(LOG, log().concat(e).slice(-40));
    console.log(`Solar Hub dropout watch ${clock(now)} (${e.min} min after load): ${what}`);
    paint();
  }

  // fresh readings, from link.js's own updates: a reading with numbers and a time (not a held last value)
  const slotOfId = (id) => (L.records().find((r) => r.id === id) || {}).slot;
  const fresh = new Map(), staleMs = new Map(), dropped = new Set();
  L.on((id, s) => {
    if (!s || s.status !== 'live' || !s.at || !s.data) return;
    const slot = slotOfId(id); if (!slot) return;
    fresh.set(slot, s.at);
    if (s.staleAfter) staleMs.set(slot, s.staleAfter);
    if (st.at && !st.back && s.at > st.at) { st.back = true; st.fails = 0; put(STATE, st); }
    if (dropped.delete(slot)) note(`${nameOf(slot)} back`);
  });

  // answering = a fresh reading within its stale time; a device not heard yet this load and not silent yet is waiting
  const answering = () => watched.filter((sl) => !silent.includes(sl) && (fresh.get(sl) || 0) > base);
  let base = loadedAt, lastTick = Date.now(), allSilent = false, heldNoted = 0, watched = [], silent = [];
  function tick() {
    const now = Date.now();
    if (now - lastTick > WAKE_GAP) { base = now; note(`Woke after ${Math.round((now - lastTick) / M)} min asleep; giving devices time to reconnect`); }
    lastTick = now;
    watched = L.watching();
    // a device no longer watched (paused, minimized rest) is forgotten, not counted as a drop
    for (const sl of [...dropped]) if (!watched.includes(sl)) dropped.delete(sl);
    silent = watched.filter((sl) => now - Math.max(fresh.get(sl) || 0, base) > Math.max(GRACE, staleMs.get(sl) || 0));
    for (const sl of silent) if (fresh.has(sl) && !dropped.has(sl) && (fresh.get(sl) || 0) > base) { dropped.add(sl); note(`${nameOf(sl)} dropped (silent ${Math.round((now - fresh.get(sl)) / 60000)} min)`); }
    const all = watched.length > 0 && silent.length === watched.length;
    if (all && !allSilent) note(`All ${watched.length} watched devices silent`);
    allSilent = all;
    paint();
    if (!all || now - base < STARTUP) return;
    const gap = st.at ? BACKOFF[Math.min(st.fails, BACKOFF.length - 1)] : 0;
    const okAt = st.at + gap;
    if (st.at && now < okAt) {
      if (heldNoted !== okAt) { heldNoted = okAt; note(`Restart held until ${clock(okAt)} (${Math.round(gap / M)} min since the last watchdog restart${st.fails ? ', it brought nothing back' : ''})`); }
      return;
    }
    const fails = st.at && !st.back ? st.fails + 1 : 0;
    const why = `Watchdog: all ${watched.length} devices silent, ${minsIn(now)} min after load`;
    note(`RESTART · all ${watched.length} silent`);
    st = { at: now, fails, back: false }; put(STATE, st);
    wd.restart(why);
  }

  // ---- the side rail: under RESTART IN. Amber words, no colour-only signals. Click for the log. ----
  const el = document.createElement('div');
  el.className = 'railwd'; el.setAttribute('role', 'button'); el.tabIndex = 0;
  el.title = 'Dropout watch: restarts Solar Hub early if every watched device goes silent for 3 minutes. Click for the log.';
  const box = document.createElement('div'); box.className = 'railwd-log'; box.hidden = true;
  const after = document.querySelector('.railcount') || document.querySelector('.railvoice') || document.querySelector('.railinfo');
  if (after) after.insertAdjacentElement('afterend', el); else document.body.appendChild(el);
  el.insertAdjacentElement('afterend', box);
  const toggle = (e) => { if (e) e.stopPropagation(); box.hidden = !box.hidden; paint(); };
  el.addEventListener('click', toggle);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(e); } });
  box.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', () => { if (!box.hidden) { box.hidden = true; } });
  function paint() {
    const n = watched.length, s = silent.length, a = answering().length, w = n - s - a;
    const now = !n ? 'NONE WATCHED' : s === n ? `ALL ${n} SILENT` : a === n ? `ALL ${n} ANSWERING`
      : [`${a} OF ${n} ANSWERING`, s ? `${s} SILENT` : '', w ? `${w} WAITING` : ''].filter(Boolean).join('</b><b>');
    const last = log().filter((e) => /^RESTART/.test(e.what)).pop();
    el.innerHTML = `DROPOUT WATCH<b>${now}</b>${last ? `<b>WD RESTART ${esc(clock(last.at))}</b><b>${last.min} MIN IN</b>` : ''}`;
    if (!box.hidden) {
      const l = log().slice(-14).reverse();
      box.innerHTML = '<p class="rw-h">DROPOUT LOG · NEWEST FIRST · MIN = MINUTES AFTER THAT LOAD</p>' +
        (l.length ? l.map((e) => `<p>${esc(clock(e.at))} · ${e.min} MIN · ${esc(e.what)}</p>`).join('') : '<p>Nothing yet.</p>');
    }
  }
  paint();
  setTimeout(tick, 1000);
  setInterval(tick, TICK);
  window.DropWatch = { log, state: () => ({ ...st, watched, silent, dropped: [...dropped] }), GRACE, STARTUP, BACKOFF };
})();

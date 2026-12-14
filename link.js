// SOLAR PANEL · KEEPING IN TOUCH WITH THE GEAR (Dec 8, 2026).
//
// William: the two WattCycles "just keep them live ... when I open the app up, that they're
// connected", every bank on one screen "instead of having to constantly scroll through the
// different ones as to connect and reconnect."
//
//   WattCycle  stays connected; asks for its numbers every 5 s, its cells every 15 s.
//   Redodo     visited in turn: connect, ask, let go, next one. A Chromebook holds only a handful
//              of connections, and with two batteries live there isn't room for five controllers
//              too, so each controller is read about every half minute. Solar numbers don't move
//              faster than that.
//   Victron    never connected: its encrypted broadcast is heard and decoded with its key.
//
// Each device is picked in Chrome's list once; the page remembers it (device id -> family, slot,
// key) and finds it again on the next visit when Chrome allows (navigator.bluetooth.getDevices).
// Every message sent goes through Protocols.isReadOnly first.
(() => {
  const P = window.Protocols;
  const KEY = 'solarpanel_devices';
  // Timers run from a tiny worker: Chrome slows a background tab's own timers to about once a minute,
  // which froze every reading at once when Solar Hub wasn't the window in front. Worker timers keep pace.
  const later = (() => {
    let w = null, n = 0; const cbs = new Map();
    try {
      w = new Worker(URL.createObjectURL(new Blob(['const t=new Map();onmessage=(e)=>{const d=e.data;if(d.c){clearTimeout(t.get(d.id));t.delete(d.id);}else t.set(d.id,setTimeout(()=>{t.delete(d.id);postMessage(d.id);},d.ms));};'], { type: 'text/javascript' })));
      w.onmessage = (e) => { const f = cbs.get(e.data); cbs.delete(e.data); if (f) f(); };
    } catch (e) { w = null; }
    const set = (f, ms) => { if (!w) return setTimeout(f, ms); const id = ++n; cbs.set(id, f); w.postMessage({ id, ms }); return id; };
    set.clear = (id) => { if (!w) return clearTimeout(id); cbs.delete(id); w.postMessage({ id, c: 1 }); };
    return set;
  })();
  const wait = (ms) => new Promise((r) => later(r, ms));
  /** Gives up on a Bluetooth step after `ms`, so one stuck device can't freeze the rest. */
  const limit = (p, ms) => Promise.race([p, new Promise((_, no) => later(() => no(new Error('timed out')), ms))]);
  const OFF_NOTE = 'Monitoring off';
  let listeners = [], records = [], handles = new Map(), handedBack = null;   // id -> BluetoothDevice

  const load = () => { try { records = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { records = []; } return records; };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(records)); } catch (e) {} };
  const emit = (id, state) => listeners.forEach((f) => f(id, state));
  const nonBlank = (dv) => new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength).some((b) => b);

  async function send(ch, msg) {
    if (!P.isReadOnly(msg)) throw new Error('refused: not a read request');
    if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(msg); else await ch.writeValue(msg);
  }
  /** Sends a read request and gathers notifications until `frame(buf)` returns a whole answer. */
  function ask(tx, rx, msg, frame, ms = 4000) {
    return new Promise(async (resolve) => {
      let buf = [], done = false;
      const on = (ev) => {
        if (!nonBlank(ev.target.value)) return;   // the Redodo bridge sends a blank 128-byte buffer
        buf.push(...new Uint8Array(ev.target.value.buffer, ev.target.value.byteOffset, ev.target.value.byteLength));
        const f = frame(Uint8Array.from(buf)); if (f && !done) { done = true; rx.removeEventListener('characteristicvaluechanged', on); resolve(f); }
      };
      rx.addEventListener('characteristicvaluechanged', on);
      try { await limit(send(tx, msg), 5000); } catch (e) { rx.removeEventListener('characteristicvaluechanged', on); return resolve(null); }
      later(() => { if (!done) { done = true; rx.removeEventListener('characteristicvaluechanged', on); resolve(null); } }, ms);
    });
  }
  /** Waits until the device is heard broadcasting (or `ms` pass). Chrome often won't connect to a
      device it handed back on reopening (getDevices) until it has heard it in range again. */
  function heardNearby(dev, ms = 10000) {
    if (!dev.watchAdvertisements) return wait(1500);
    return new Promise((resolve) => {
      const ac = new AbortController();
      const done = () => { later.clear(t); dev.removeEventListener('advertisementreceived', done); try { ac.abort(); } catch (e) {} resolve(); };
      const t = later(done, ms);
      dev.addEventListener('advertisementreceived', done);
      dev.watchAdvertisements({ signal: ac.signal }).catch(done);
    });
  }
  async function connect(dev, tries = 3, ms = 15000, listenMs = 10000) {
    for (let t = 1; t <= tries; t++) {
      if (stopped) return null;   // the watchdog is restarting the page: no new connections
      try { const s = await limit(dev.gatt.connect(), ms); if (stopped) { try { dev.gatt.disconnect(); } catch (x) {} return null; } return s; } catch (e) { try { dev.gatt.disconnect(); } catch (x) {} if (t < tries) await heardNearby(dev, listenMs); }
    }
    return null;
  }

  // When the batteries last answered (id -> time). If every connected battery has gone quiet for 40 s,
  // controllers are left alone until they're back.
  const batOk = new Map();
  function batteriesQuiet() {
    // only batteries that have answered at least once count (one out of range never blocks the controllers)
    const bats = records.filter((r) => r.family === 'wattcycle' && !r.paused && handles.get(r.id) && batOk.has(r.id));
    if (!bats.length) return false;
    return bats.every((r) => Date.now() - (batOk.get(r.id) || 0) > 40000);
  }
  // ---- WattCycle: live ----
  async function runWattCycle(rec, dev) {
    let tick = 0, last = {}, misses = 0;
    while (handles.get(rec.id) === dev) {
      // 12:47, William: a double-click on Battery 1 / 5 turns it off for a while (full, sunny, not watching it).
      // Paused: disconnected and left alone, across reloads, until it's double-clicked again.
      if (rec.paused) {
        try { dev.gatt.disconnect(); } catch (e) {}
        emit(rec.id, { status: 'paused', note: OFF_NOTE });
        while (rec.paused && handles.get(rec.id) === dev) await wait(500);
        continue;
      }
      emit(rec.id, { status: 'connecting' });
      const server = await connect(dev);
      if (!server) { emit(rec.id, { status: 'offline', note: 'Can’t reach it. Is the phone app holding it?' }); await wait(15000); continue; }
      try {
        const svc = await limit(server.getPrimaryService(P.SVC.jbd), 8000);
        const tx = await limit(svc.getCharacteristic(P.CH.jbdTx), 8000), rx = await limit(svc.getCharacteristic(P.CH.jbdRx), 8000);
        await limit(rx.startNotifications(), 8000);
        while (dev.gatt.connected && handles.get(rec.id) === dev && !rec.paused) {
          const f = await ask(tx, rx, P.JBD_INFO, P.jbdFrame);
          const info = f && P.jbdInfo(f);
          if (info) { last.info = info; misses = 0; batOk.set(rec.id, Date.now()); } else if (++misses >= 4) break;
          if (tick++ % 3 === 0) { const c = await ask(tx, rx, P.JBD_CELLS, P.jbdFrame); const cells = c && P.jbdCells(c); if (cells) last.cells = cells; }
          if (last.info) emit(rec.id, { status: 'live', staleAfter: 60000, data: { ...last }, at: Date.now() });
          for (let i = 0; i < 30 && !rec.paused && dev.gatt.connected; i++) await wait(500);   // every 15 s (10:41); a pause or wake is noticed within half a second
        }
      } catch (e) { /* dropped: loop and reconnect */ }
      try { dev.gatt.disconnect(); } catch (e) {}
      if (rec.paused) continue;   // Monitoring Off: the top of the loop says so
      emit(rec.id, { status: 'offline', note: 'Lost the connection; trying again.' });
      await wait(5000);
    }
  }

  // ---- Redodo: visited in turn ----
  // William, Dec 8: keep the two batteries live; Banks 1, 2 and 5 matter most; the solar room (3, 4) can wait.
  // One controller at a time, the one most overdue first, with a breather between visits so the
  // Chromebook's Bluetooth isn't connecting, listening and holding both batteries all in one rush
  // (that rush knocked everything offline at once). A gauge dims only when its controller is overdue.
  const EVERY = { 'b1-rd': 60000, 'b2-rd': 60000, 'b5-rd': 60000, 'b3-rd': 180000, 'b4-rd': 180000 };   // plain look only
  const everyOf = (rec) => EVERY[rec.slot] || 120000;
  const staleOf = (rec) => Math.round(everyOf(rec) * 2.5);
  let visiting = false, held = false;
  const HIDDEN_EVERY = 240000;
  const watchHidden = () => { try { return localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) { return false; } };
  // the Anker card: room for one more link while it reads. Dec 9, 17:13: everything dropped (0 of 8) while
  // the Anker was retrying and the DC-DC was being listened for, so the DC-DC listening pauses too.
  function hold(on) { held = !!on; records.filter((r) => r.family === 'victron').forEach(applyVictronWatch); }
  const due = new Map();   // id -> time it's next due
  // ---- The wheel drives it (radar look) ----
  // William: the dial at the top of the wheel connects and lights up; when the wheel turns it disconnects
  // and the next one coming up connects. So: stay connected to the controller in front and read it every
  // 10 s; let go the moment the wheel turns. Each turn, Bank 1's or Bank 5's controller gets one quick read.
  let wheelMode = false, focused = null, focusSince = 0, sideNext = 0, sideFor = -1;
  const WHEEL_STALE = 240000, SIDE = ['b1-rd', 'b5-rd'];
  function focus(slot) {
    wheelMode = true; focused = slot; focusSince = Date.now();
    records.filter((r) => r.family === 'victron').forEach(applyVictronWatch);
  }
  function release(slot) {   // the wheel rolled it past the top: let it go
    if (focused !== slot) return;
    focused = null; focusSince = Date.now();
    records.filter((r) => r.family === 'victron').forEach(applyVictronWatch);
  }
  function unfocus() {
    wheelMode = false; focused = null; focusSince = Date.now();
    records.filter((r) => r.family === 'victron').forEach(applyVictronWatch);
  }
  async function dwell(rec, stay) {
    const dev = handles.get(rec.id); if (!dev) return;
    const slot = rec.slot, here = () => (stay ? stay() : focused === slot && !peeking) && handles.get(rec.id) === dev && !rec.paused;
    emit(rec.id, { status: 'connecting', staleAfter: WHEEL_STALE, note: 'Connecting…' });
    let server = null;
    // 12:29: everything (batteries too) froze while Bank 1's controller sat on "Connecting…": retrying a
    // controller that won't answer can lock up the Chromebook's Bluetooth. One try per turn; if it doesn't
    // answer, it waits for its next trip around the wheel.
    // 12:41: but the Chromebook usually won't connect to a controller it hasn't just heard (learned this
    // morning), so listen first, up to 3 s, then the one try. Never a retry loop.
    if (here()) await heardNearby(dev, 3000);
    if (here()) server = await connect(dev, 1, 8000);
    if (!server) {
      if (here()) emit(rec.id, { status: 'offline', staleAfter: WHEEL_STALE, note: 'Didn’t answer this turn; next time around.' });
      while (here()) await wait(500);
      return;
    }
    try {
      const svc = await limit(server.getPrimaryService(P.SVC.redodo), 8000);
      const ch = await limit(svc.getCharacteristic(P.CH.rdTx), 8000);
      await limit(ch.startNotifications(), 8000);
      while (here() && dev.gatt.connected) {
        const t0 = Date.now();
        const lf = await ask(ch, ch, P.RD_LIVE, P.modbusFrame);
        await wait(600);
        const mf = await ask(ch, ch, P.RD_MORE, P.modbusFrame);
        await wait(400);
        const tf = await ask(ch, ch, P.RD_TODAY, P.modbusFrame);   // daily totals, raw for now
        const data = {};
        data.settings = await settings(rec, ch);
        if (tf) data.today = P.words(tf);
        if (lf) data.live = P.redodoLive(P.words(lf));
        if (mf) { data.more = P.words(mf); const m = P.redodoMore(data.more); data.stage = m.stage; if (data.live) { data.live.pvW = m.pvW; data.live.todayWh = m.todayWh; } }
        data.visitMs = Date.now() - t0;
        if (rec.paused) break;
        if (data.live) { emit(rec.id, { status: 'live', staleAfter: WHEEL_STALE, data, at: Date.now(), connected: true }); if (!stay) break; }
        for (let i = 0; i < 8 && here(); i++) await wait(500);   // no answer yet: ask again shortly
      }
    } catch (e) {}
    // 10:53, William: "it can connect, and then if it connects, it can just disconnect. But it can still look
    // like it's connected until it fades out." One good reading per pass, then let go at once; the dial holds it.
    try { dev.gatt.disconnect(); } catch (e) {}
    if (!stay) while (here()) await wait(500);   // its turn isn't over: don't connect it again this pass
    const st = { status: 'live', connected: false, staleAfter: WHEEL_STALE };
    if (!rec.paused) emit(rec.id, st);   // gone dark: keeps its last numbers; turned off meanwhile: stays DISCONNECTED
  }
  // 9:47, William: Bank 1's and Bank 5's controllers connect only on demand, while their CONTROLLER view
  // is open in the box, and the connection is dropped the moment it's closed. Nothing reads them otherwise.
  let peeking = null;
  const peek = (slot) => { peeking = slot; };
  const unpeek = () => { peeking = null; };
  async function sideVisit() {
    const slot = SIDE[sideNext++ % 2], rec = records.find((r) => r.slot === slot && !r.paused && handles.get(r.id));
    if (rec) await visit(rec);
  }
  async function visitRedodos() {
    if (visiting) return; visiting = true;
    while (true) {
      const rds = records.filter((r) => r.family === 'redodo' && !r.paused && handles.get(r.id));   // Monitoring Off: skipped entirely
      if (!rds.length) { await wait(5000); continue; }
      // Dec 9, William: the heads-up and done dings are what keep the sun from going to waste, so they
      // have to work minimized too. With SOUND ON, minimized still checks the controllers, just slowly:
      // one every 45 s or so, each about every 4 minutes. SOUND OFF and minimized: batteries only, as before.
      if (held || (resting && !watchHidden())) { await wait(1000); continue; }
      if (peeking) {   // someone's looking at Bank 1's or Bank 5's controller: that one, and only that one
        const rec = rds.find((r) => r.slot === peeking);
        if (rec) { const slot = rec.slot; await dwell(rec, () => peeking === slot); continue; }
        await wait(500); continue;
      }
      if (wheelMode && !resting) {
        const rec = rds.find((r) => r.slot === focused);
        if (rec && batteriesQuiet()) {   // the batteries come first: let the Bluetooth recover
          emit(rec.id, { status: 'offline', staleAfter: WHEEL_STALE, note: 'Holding off: the batteries aren’t answering right now.' });
          const slot = rec.slot; while (focused === slot) await wait(500);
          continue;
        }
        if (rec) { await dwell(rec); continue; }
        await wait(300);
        continue;
      }
      const sched = rds;   // 10:34: Banks 1 and 5 are back in the rotation (on the wheel in the radar look)
      if (!sched.length) { await wait(1000); continue; }
      const now = Date.now();
      const rec = sched.reduce((a, b) => ((due.get(a.id) || 0) - now <= (due.get(b.id) || 0) - now ? a : b));
      const wait0 = (due.get(rec.id) || 0) - now;
      if (wait0 > 0) { await wait(Math.min(wait0, 5000)); continue; }
      if (resting && batteriesQuiet()) { await wait(5000); continue; }
      due.set(rec.id, Date.now() + (resting ? HIDDEN_EVERY : everyOf(rec)));
      await visit(rec);
      await wait(resting ? 30000 : 8000);   // the breather
    }
  }
  async function visit(rec) {
    const dev = handles.get(rec.id); if (!dev || rec.paused) return;
    const staleAfter = staleOf(rec), t0 = Date.now();
    // Listen for it first (Chrome often won't connect until it has just heard it), then up to two quick tries.
    const server = await connect(dev, 2, 10000, 3000);   // straight to connect; listens only if the first try fails
    if (server && rec.paused) { try { dev.gatt.disconnect(); } catch (e) {} return; }   // turned off while it was connecting
    if (!server) { emit(rec.id, { status: 'offline', staleAfter, note: 'Missed it this time (Bluetooth busy, or the Redodo app holding it). It gets another turn shortly.' }); due.set(rec.id, Date.now() + Math.min(everyOf(rec), 45000)); return; }
    try {
      const svc = await limit(server.getPrimaryService(P.SVC.redodo), 8000);
      const ch = await limit(svc.getCharacteristic(P.CH.rdTx), 8000);
      await limit(ch.startNotifications(), 8000);
      const lf = await ask(ch, ch, P.RD_LIVE, P.modbusFrame);
      await wait(800);
      const mf = await ask(ch, ch, P.RD_MORE, P.modbusFrame);   // 0x0120 is no longer asked: the stage isn't there on Redodo
      const data = {};
      data.settings = await settings(rec, ch);
      if (lf) data.live = P.redodoLive(P.words(lf));
      if (mf) { data.more = P.words(mf); const m = P.redodoMore(data.more); data.stage = m.stage; if (data.live) { data.live.pvW = m.pvW; data.live.todayWh = m.todayWh; } }
      data.visitMs = Date.now() - t0;
      if (rec.paused) { /* turned off during the visit: nothing shown */ }
      else if (data.live) emit(rec.id, { status: 'live', staleAfter, data, at: Date.now() });
      else emit(rec.id, { status: 'offline', staleAfter, note: 'It connected but didn’t answer this time.' });
    } catch (e) { if (!rec.paused) emit(rec.id, { status: 'offline', staleAfter, note: 'Read failed; it gets another turn shortly.' }); }
    try { dev.gatt.disconnect(); } catch (e) {}
  }

  // Dec 10: the controller's settings, read (never written) at most every 12 hours per controller and kept
  // on this device; rdsettings.js shows them in the controller's detail box.
  // 13:51, William: if anything in the settings changes, tell me what changed. Read every 30 minutes; a
  // difference is read a second time on the spot and only counts if both reads agree (no false alarms from
  // one garbled answer). rdsettings.js decides what counts as a change and raises the alert.
  const SET_KEY = 'solarhub_rdset2', SET_EVERY = 30 * 60e3;   // 15:04, William: every 30 minutes, to catch a change soon
  const setStore = () => { try { return JSON.parse(localStorage.getItem(SET_KEY) || '{}'); } catch (e) { return {}; } };
  // 15:08, William: the banner said "Bank ?" and came straight back after he closed it. The bank: the alert was
  // given the Bluetooth id, not the slot (b3-rd). Coming back: if this device can't save the new settings, the
  // old ones stay as "before" and every visit finds the same change again; a copy kept in memory stops that,
  // and rdsettings.js also refuses to repeat a change it has already announced.
  const setMem = {};
  async function settings(rec, ch) {
    const id = rec.id, all = setStore();
    const was = setMem[id] && (!all[id] || setMem[id].at > all[id].at) ? setMem[id] : all[id];
    if (!was || Date.now() - was.at > SET_EVERY) {
      await wait(400);
      const sf = await ask(ch, ch, P.RD_SET, P.modbusFrame, 5000);
      if (sf) {
        let w = P.words(sf), changed = was && window.RdSettings ? window.RdSettings.diff(was.w, w) : [];
        if (changed.length) {
          await wait(600);
          const again = await ask(ch, ch, P.RD_SET, P.modbusFrame, 5000);
          const w2 = again && P.words(again);
          if (!w2 || window.RdSettings.diff(w, w2).length) { was.at = Date.now() - SET_EVERY + 600e3; changed = []; w = null; }   // didn't hold: look again in 10 min
        }
        if (w) all[id] = setMem[id] = { at: Date.now(), w }; else if (was) setMem[id] = was;
        try { localStorage.setItem(SET_KEY, JSON.stringify(all)); } catch (e) { console.warn('settings not saved', e); }
        if (changed.length) window.RdSettings.changed(rec.slot || id, changed);
      }
    }
    return setMem[id] || all[id] || null;
  }
  window.RdSettingsStore = { get: (id) => setStore()[id] || null };

  // ---- Victron: heard, not connected ----
  async function listenVictron(rec, dev) {
    if (!dev.watchAdvertisements) { if (rec.paused) return; emit(rec.id, { status: 'offline', note: 'Turn on chrome://flags “Experimental Web Platform features” to hear Victron.' }); return; }
    if (!rec.key && !rec.paused) { emit(rec.id, { status: 'offline', note: 'Needs its Instant Readout key (VictronConnect → Product info).' }); return; }
    let heard = 0, withData = 0;
    later(() => {
      if (!vwatch.has(rec.id)) return;   // not being listened to right now (B6 waiting its turn on the wheel)
      if (!heard) emit(rec.id, { status: 'offline', note: 'Nothing heard from it yet. In VictronConnect, check Instant readout via Bluetooth is on, then close the app.' });
      else if (!withData) emit(rec.id, { status: 'offline', note: 'Hearing it, but Chrome isn’t passing its readings. FORGET it in SET UP DEVICES and pick it again.' });
    }, 20000);
    dev.addEventListener('advertisementreceived', async (ev) => {
      if (rec.paused) return;   // Monitoring Off: a broadcast already on its way is ignored
      heard++;
      const md = ev.manufacturerData.get(P.VICTRON_ID); if (!md) return;
      withData++;
      try {
        const d = await P.victronDecode(new Uint8Array(md.buffer, md.byteOffset, md.byteLength), rec.key);
        if (rec.paused) return;
        if (d && d.error) emit(rec.id, { status: 'offline', note: `Key problem: ${d.error}.` });
        else if (d && d.kind !== 'other') { emit(rec.id, { status: 'live', data: d, at: Date.now(), connected: true, staleAfter: wheelMode ? WHEEL_STALE : 120000 }); heardAt.set(rec.id, Date.now()); applyVictronWatch(rec); }
        else if (d && d.kind === 'other') emit(rec.id, { status: 'offline', note: `Hearing it (record type ${d.record}), but that kind isn’t decoded yet.` });
      } catch (e) {}
    });
    vdev.set(rec.id, dev);
    applyVictronWatch(rec);
  }
  // The Victron charge controller (B6 on the wheel) is listened to only while it's at the top of the
  // wheel: constant listening keeps the Chromebook's Bluetooth scanning, which can knock the batteries off.
  const vdev = new Map(), vwatch = new Map(), heardAt = new Map();
  // 13:59, William: the DC-DC charger is on demand: never listened to unless its bar is tapped, then only
  // until it's heard once (or 25 s). B6, the Victron charge controller, is heard like the Redodos: on its
  // turn at the top of the wheel. And minimized is rest mode: no controllers, no Victrons, no scanning.
  let resting = false, dcdcAsk = 0;
  function wantVictron(rec) {
    if (stopped) return false;   // the watchdog is restarting the page
    if (rec.paused) return false;   // Monitoring Off
    // Dec 9: with SOUND ON the DC-DC can still be listened for minimized, so its dings come through.
    if (resting && !(rec.slot === 'vic-dcdc' && watchHidden())) return false;
    if (held) return false;   // the Anker is reading
    const heardSince = (t) => (heardAt.get(rec.id) || 0) >= t;
    if (rec.slot === 'vic-dcdc') return dcdcAsk > 0 && Date.now() - dcdcAsk < dcdcWindow && !heardSince(dcdcAsk);
    if (wheelMode) return focused === 'vic-solar' && !heardSince(focusSince);
    return true;   // plain look, window up: B6 heard steadily
  }
  // Dec 9, 17:21, William: if it doesn't hear the DC-DC, try once more by itself (a second tap usually
  // works), and if that misses too, just say tap to try again.
  // Dec 14, William: after the page opens or restarts (the hourly restart included), listen for the DC-DC by
  // itself for about 12 seconds; it's usually heard almost at once. If it isn't (engine off), stay quiet:
  // the bar just says tap to check, as before.
  let dcdcWindow = 25000;
  function autoDcdc() {
    const rec = records.find((r) => r.slot === 'vic-dcdc'); if (!rec || rec.paused) return;
    dcdcAsk = Date.now(); dcdcWindow = 12000;
    emit(rec.id, { status: 'connecting', note: 'Listening for the DC-DC charger…' });
    applyVictronWatch(rec);
    const asked = dcdcAsk;
    later(() => {
      dcdcWindow = 25000; applyVictronWatch(rec);
      if (asked === dcdcAsk && !((heardAt.get(rec.id) || 0) >= asked)) emit(rec.id, { status: 'offline', note: 'Tap to check the DC-DC charger.' });
    }, 12500);
  }
  function askDcdc(again) {
    const rec = records.find((r) => r.slot === 'vic-dcdc'); if (!rec || rec.paused) return;
    dcdcAsk = Date.now(); dcdcWindow = 25000;
    emit(rec.id, { status: 'connecting', note: again ? 'Listening again…' : 'Listening for the DC-DC charger…' });
    applyVictronWatch(rec);
    const asked = dcdcAsk;
    later(() => {
      applyVictronWatch(rec);
      if (asked === dcdcAsk && !((heardAt.get(rec.id) || 0) >= asked)) {
        if (again !== true) return later(() => { if (asked === dcdcAsk) askDcdc(true); }, 2000);
        emit(rec.id, { status: 'offline', note: 'Didn’t hear it · tap to try again' });
      }
    }, 25500);
  }
  function rest(on) {
    if (resting === on) return;
    resting = on;
    records.filter((r) => r.family === 'victron').forEach(applyVictronWatch);
  }
  document.addEventListener('visibilitychange', () => rest(document.hidden));
  async function applyVictronWatch(rec) {
    const dev = vdev.get(rec.id); if (!dev) return;
    const want = wantVictron(rec);
    const ac = vwatch.get(rec.id);
    if (want && !ac) {
      const c = new AbortController(); vwatch.set(rec.id, c);
      try { await dev.watchAdvertisements({ signal: c.signal }); emit(rec.id, { status: 'connecting', note: 'Listening for its broadcast…', staleAfter: wheelMode ? WHEEL_STALE : 120000 }); }
      catch (e) { vwatch.delete(rec.id); emit(rec.id, { status: 'offline', note: `Can’t listen: ${e.message}` }); }
    } else if (!want && ac) { try { ac.abort(); } catch (e) {} vwatch.delete(rec.id); }
  }

  function start(rec, dev) {
    handles.set(rec.id, dev);
    dev.addEventListener('gattserverdisconnected', () => {});
    if (rec.paused && rec.family !== 'wattcycle') emit(rec.id, { status: 'paused', note: OFF_NOTE });   // the WattCycle loop says it itself
    if (rec.family === 'wattcycle') runWattCycle(rec, dev);
    else if (rec.family === 'redodo') visitRedodos();
    else if (rec.family === 'victron') { listenVictron(rec, dev); if (rec.slot === 'vic-dcdc') later(autoDcdc, 6000); }
  }

  /** Chrome's list: pick one device. Returns { dev, family } for the page to place in a slot. */
  async function pick() {
    const dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [P.SVC.jbd, P.SVC.redodo], optionalManufacturerData: [P.VICTRON_ID] });
    let family = /orion|smartsolar|victron|mppt/i.test(dev.name || '') ? 'victron' : null;
    if (!family) {
      const server = await connect(dev);
      if (server) {
        try { await server.getPrimaryService(P.SVC.jbd); family = 'wattcycle'; } catch (e) {}
        if (!family) { try { await server.getPrimaryService(P.SVC.redodo); family = 'redodo'; } catch (e) {} }
        try { dev.gatt.disconnect(); } catch (e) {}
      }
    }
    return { dev, family };
  }
  function remember(dev, family, slot, key) {
    records = records.filter((r) => r.id !== dev.id && r.slot !== slot);
    const rec = { id: dev.id, name: dev.name || '', family, slot, key: key || '' };
    records.push(rec); save(); start(rec, dev); return rec;
  }
  /** Monitoring Off (true) or On (false) for one device: batteries, Redodo controllers and both Victrons.
      Dec 12, William: "I don't need to watch that battery ... turn it off, so it's not listening anymore. So I
      can take some of the load off." Off: the page lets go of it, never visits, listens for or reconnects to
      it, and its dial says DISCONNECTED. Remembered with the device, so a refresh and the 60-minute restart
      leave it off. This is the page only: nothing is sent to the gear, its charging carries on as normal. */
  function pause(slot, on) {
    const r = records.find((x) => x.slot === slot); if (!r) return false;
    r.paused = !!on; save();
    const dev = handles.get(r.id);
    if (on) {   // 13:31: right away, not at the next read
      try { dev && dev.gatt && dev.gatt.connected && dev.gatt.disconnect(); } catch (e) {}
      if (r.family === 'victron') applyVictronWatch(r);
      emit(r.id, { status: 'paused', note: OFF_NOTE });
      return true;
    }
    if (!dev) { emit(r.id, { status: 'offline', note: 'Monitoring on · Chrome didn’t hand it back: tap RECONNECT.', reconnect: true }); return false; }
    emit(r.id, { status: 'connecting', note: 'Monitoring on · connecting…' });
    if (r.family === 'victron') { if (r.slot === 'vic-dcdc') askDcdc(); else applyVictronWatch(r); }
    return true;
  }
  function forget(slot) {
    const r = records.find((x) => x.slot === slot); if (!r) return;
    const dev = handles.get(r.id); handles.delete(r.id);
    try { dev && dev.gatt.connected && dev.gatt.disconnect(); } catch (e) {}
    records = records.filter((x) => x !== r); save();
  }
  /** On opening: find the devices Chrome already allowed, and start them. Returns the slots still to reconnect by hand. */
  async function resume() {
    load();
    let known = [];
    try { known = navigator.bluetooth.getDevices ? await navigator.bluetooth.getDevices() : []; } catch (e) {}
    handedBack = known.map((d) => d.name || 'unnamed');
    const missing = [];
    for (const rec of records) {
      const dev = known.find((d) => d.id === rec.id);
      if (dev) start(rec, dev);
      else if (rec.paused) emit(rec.id, { status: 'paused', note: OFF_NOTE });   // off: not asked to reconnect
      else missing.push(rec.slot);
    }
    return missing;
  }
  /** One tap to bring back a remembered device when Chrome didn't hand it over by itself. */
  async function reconnect(slot) {
    const rec = records.find((r) => r.slot === slot); if (!rec) return;
    const more = { optionalServices: [P.SVC.jbd, P.SVC.redodo], optionalManufacturerData: [P.VICTRON_ID] };
    const opts = rec.name ? { filters: [{ name: rec.name }], ...more } : { acceptAllDevices: true, ...more };
    const dev = await navigator.bluetooth.requestDevice(opts);
    if (dev.id !== rec.id) { rec.id = dev.id; save(); }
    start(rec, dev);
  }

  // Dec 12, William: when the watchdog restarts the page, it first cuts every connection on purpose, as close
  // as a page gets to closing the app and opening it again. Every loop stops (its device is no longer held),
  // every Victron listen is stopped, and no new connection is started until the page has reloaded.
  let stopped = false;
  function shutdown() {
    stopped = true;
    for (const ac of vwatch.values()) { try { ac.abort(); } catch (e) {} }
    vwatch.clear();
    const devs = [...handles.values()]; handles.clear();
    devs.forEach((d) => { try { if (d.gatt && d.gatt.connected) d.gatt.disconnect(); } catch (e) {} });
    return devs.length;
  }

  /** Dec 13: the devices the page is trying to read right now, for the dropout watchdog (dropwatch.js): monitoring
      on, handed back by Chrome, and not left alone on purpose. Left out: paused devices, ones still waiting for a
      RECONNECT tap, the DC-DC charger (heard only when its bar is tapped), and while minimized, whatever rest mode
      stops reading (the controllers unless SOUND is on, and the Victron charge controller). */
  function watching() {
    if (stopped) return [];
    return records.filter((r) => !r.paused && handles.has(r.id) && r.slot !== 'vic-dcdc'
      && (r.family === 'wattcycle' || !resting || (r.family === 'redodo' && watchHidden()))).map((r) => r.slot);
  }

  /** Dec 13: how many Bluetooth links the page holds open right now, for the dropout log (Victrons are only heard,
      never linked, so they aren't in it). */
  function linked() {
    let n = 0; for (const d of handles.values()) { try { if (d.gatt && d.gatt.connected) n++; } catch (e) {} }
    return n;
  }

  window.Link = { watching, linked, shutdown, askDcdc, rest, hold, pause, focus, release, unfocus, peek, unpeek, since: () => focusSince, on: (f) => listeners.push(f), pick, remember, forget, resume, reconnect, records: () => records, handedBack: () => handedBack };
})();

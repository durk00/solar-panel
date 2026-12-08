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
      try { return await limit(dev.gatt.connect(), ms); } catch (e) { try { dev.gatt.disconnect(); } catch (x) {} if (t < tries) await heardNearby(dev, listenMs); }
    }
    return null;
  }

  // ---- WattCycle: live ----
  async function runWattCycle(rec, dev) {
    let tick = 0, last = {}, misses = 0;
    while (handles.get(rec.id) === dev) {
      emit(rec.id, { status: 'connecting' });
      const server = await connect(dev);
      if (!server) { emit(rec.id, { status: 'offline', note: 'Can’t reach it. Is the phone app holding it?' }); await wait(15000); continue; }
      try {
        const svc = await limit(server.getPrimaryService(P.SVC.jbd), 8000);
        const tx = await limit(svc.getCharacteristic(P.CH.jbdTx), 8000), rx = await limit(svc.getCharacteristic(P.CH.jbdRx), 8000);
        await limit(rx.startNotifications(), 8000);
        while (dev.gatt.connected && handles.get(rec.id) === dev) {
          const f = await ask(tx, rx, P.JBD_INFO, P.jbdFrame);
          const info = f && P.jbdInfo(f);
          if (info) { last.info = info; misses = 0; } else if (++misses >= 4) break;
          if (tick++ % 3 === 0) { const c = await ask(tx, rx, P.JBD_CELLS, P.jbdFrame); const cells = c && P.jbdCells(c); if (cells) last.cells = cells; }
          if (last.info) emit(rec.id, { status: 'live', data: { ...last }, at: Date.now() });
          await wait(5000);
        }
      } catch (e) { /* dropped: loop and reconnect */ }
      try { dev.gatt.disconnect(); } catch (e) {}
      emit(rec.id, { status: 'offline', note: 'Lost the connection; trying again.' });
      await wait(5000);
    }
  }

  // ---- Redodo: visited in turn ----
  let visiting = false;
  async function visitRedodos() {
    if (visiting) return; visiting = true;
    while (true) {
      const rds = records.filter((r) => r.family === 'redodo' && handles.get(r.id));
      if (!rds.length) { await wait(5000); continue; }
      for (const rec of rds) {
        const dev = handles.get(rec.id); if (!dev) continue;
        // Listen for it first (Chrome often won't connect to a controller until it has just heard it), then
        // up to two quick tries. A controller that still won't answer is skipped and caught next round,
        // so it can't hold up the others for a minute.
        const t0 = Date.now();
        await heardNearby(dev, 6000);
        const server = await connect(dev, 2, 10000, 6000);
        if (!server) { emit(rec.id, { status: 'offline', note: 'Missed it this round (Bluetooth busy, or the Redodo app holding it). Trying again next round.' }); continue; }
        try {
          const svc = await limit(server.getPrimaryService(P.SVC.redodo), 8000);
          const ch = await limit(svc.getCharacteristic(P.CH.rdTx), 8000);
          await limit(ch.startNotifications(), 8000);
          const lf = await ask(ch, ch, P.RD_LIVE, P.modbusFrame);
          await wait(800);
          const sf = await ask(ch, ch, P.RD_STAGE, P.modbusFrame);
          await wait(800);
          const mf = await ask(ch, ch, P.RD_MORE, P.modbusFrame);
          const data = {};
          if (lf) data.live = P.redodoLive(P.words(lf));
          if (mf) data.more = P.words(mf);
          if (sf) data.stage0120 = P.words(sf);
          if (mf) { const m = P.redodoMore(data.more); data.stage = m.stage; if (data.live) { data.live.pvW = m.pvW; data.live.pvA = m.pvA; } }
          data.visitMs = Date.now() - t0;
          if (data.live) emit(rec.id, { status: 'live', data, at: Date.now() });
          else emit(rec.id, { status: 'offline', note: 'It connected but didn’t answer this time.' });
        } catch (e) { emit(rec.id, { status: 'offline', note: 'Read failed; trying again next round.' }); }
        try { dev.gatt.disconnect(); } catch (e) {}
        await wait(1500);
      }
      await wait(Math.max(2000, 30000 - rds.length * 7000));
    }
  }

  // ---- Victron: heard, not connected ----
  async function listenVictron(rec, dev) {
    if (!dev.watchAdvertisements) { emit(rec.id, { status: 'offline', note: 'Turn on chrome://flags “Experimental Web Platform features” to hear Victron.' }); return; }
    if (!rec.key) { emit(rec.id, { status: 'offline', note: 'Needs its Instant Readout key (VictronConnect → Product info).' }); return; }
    let heard = 0, withData = 0;
    later(() => {
      if (!heard) emit(rec.id, { status: 'offline', note: 'Nothing heard from it yet. In VictronConnect, check Instant readout via Bluetooth is on, then close the app.' });
      else if (!withData) emit(rec.id, { status: 'offline', note: 'Hearing it, but Chrome isn’t passing its readings. FORGET it in SET UP DEVICES and pick it again.' });
    }, 20000);
    dev.addEventListener('advertisementreceived', async (ev) => {
      heard++;
      const md = ev.manufacturerData.get(P.VICTRON_ID); if (!md) return;
      withData++;
      try {
        const d = await P.victronDecode(new Uint8Array(md.buffer, md.byteOffset, md.byteLength), rec.key);
        if (d && d.error) emit(rec.id, { status: 'offline', note: `Key problem: ${d.error}.` });
        else if (d && d.kind !== 'other') emit(rec.id, { status: 'live', data: d, at: Date.now() });
        else if (d && d.kind === 'other') emit(rec.id, { status: 'offline', note: `Hearing it (record type ${d.record}), but that kind isn’t decoded yet.` });
      } catch (e) {}
    });
    try { await dev.watchAdvertisements(); emit(rec.id, { status: 'connecting', note: 'Listening for its broadcast…' }); }
    catch (e) { emit(rec.id, { status: 'offline', note: `Can’t listen: ${e.message}` }); }
  }

  function start(rec, dev) {
    handles.set(rec.id, dev);
    dev.addEventListener('gattserverdisconnected', () => {});
    if (rec.family === 'wattcycle') runWattCycle(rec, dev);
    else if (rec.family === 'redodo') visitRedodos();
    else if (rec.family === 'victron') listenVictron(rec, dev);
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
      if (dev) start(rec, dev); else missing.push(rec.slot);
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

  window.Link = { on: (f) => listeners.push(f), pick, remember, forget, resume, reconnect, records: () => records, handedBack: () => handedBack };
})();

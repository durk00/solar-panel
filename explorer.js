// SOLAR PANEL · STEP 1: THE EXPLORER (Dec 8, 2026).
//
// William's Chromebook can reach his solar gear over Bluetooth: the Victron Orion-Tr Smart and
// SmartSolar MPPT, two WattCycle 314 Ah smart batteries, and Redodo charge controllers. Before a
// real dashboard can read them, we need to know which "language" each one speaks. This page
// connects to one device at a time and writes down what it offers and what it says, so that
// report can be sent to Claude.
//
// READ ONLY, ON PURPOSE (William: "as long as no one can go into the controls and change shit
// around"). This page never writes to a device: it only lists services, reads values the device
// already allows anyone to read, listens to what it sends on its own, and records its public
// broadcast. There is no code here that sends a command. Bluetooth also only reaches devices
// within a few dozen feet, and Chrome makes the person at the keyboard pick the device by hand.
(() => {
  // Chrome only lets a page see the services it names up front. These are the ones solar gear
  // commonly uses: Victron, the usual battery boards (JBD/Xiaoxiang, JK, Daly), Renogy-style and
  // generic serial bridges (HM-10, Nordic UART), plus the standard device-information services.
  const SERVICES = [
    0x1800, 0x1801, 0x180a, 0x180f, 0xff00, 0xff01, 0xffe0, 0xffe5, 0xfff0, 0xffd0, 0xffc0, 0xffb0, 0xfee7, 0xfe59,
    '306b0001-b081-4037-83dc-e59fcc3cdfd0',   // Victron
    '6e400001-b5a3-f393-e0a9-e50e24dcca9e',   // Nordic UART
    '0000ffe0-0000-1000-8000-00805f9b34fb',
  ];
  // Dec 8: a Redodo module ("BT2") connected but showed "No Services found": Chrome hides any service
  // the page didn't name up front, so its service wasn't on the short list. Now every short (16-bit)
  // service number from 0xAE00-0xAEFF and 0xFE00-0xFFFF is named too (the ranges cheap Bluetooth
  // modules use), plus a few common 128-bit ones. Reading them is still read-only.
  for (let u = 0xae00; u <= 0xaeff; u++) SERVICES.push(u);
  for (let u = 0xfe00; u <= 0xffff; u++) SERVICES.push(u);
  SERVICES.push(0x1910, 0x18f0, 0xfee0,
    '0000ff00-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455',   // Microchip serial
    '0000fff0-0000-1000-8000-00805f9b34fb', '0000ffd0-0000-1000-8000-00805f9b34fb');
  const ALLOWED = [...new Set(SERVICES)];
  const LISTEN_MS = 20000;

  const $ = (id) => document.getElementById(id);
  const logEl = $('log');
  const lines = [];
  const stamp = () => new Date().toLocaleTimeString([], { hour12: false });
  function log(text, cls) {
    lines.push(text);
    const div = document.createElement('div'); if (cls) div.className = cls; div.textContent = text; logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
  }
  const hex = (dv) => [...new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
  const ascii = (dv) => [...new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength)].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
  const props = (p) => Object.entries({ read: p.read, write: p.write, 'write-no-reply': p.writeWithoutResponse, notify: p.notify, indicate: p.indicate }).filter(([, v]) => v).map(([k]) => k).join(', ');

  if (!navigator.bluetooth) {
    $('pick').disabled = true;
    log('This browser has no Bluetooth for web pages. Use Chrome on the Chromebook.', 'bad');
  }

  // Dec 8: the first report came back empty. The page now writes down, from the start, whether
  // Chrome's Bluetooth is there and on, and every press of Pick a device, so a report is never blank.
  if (navigator.bluetooth) {
    log(`Ready · ${new Date().toLocaleString()}`, 'dim');
    (navigator.bluetooth.getAvailability ? navigator.bluetooth.getAvailability() : Promise.resolve(null)).then((on) => {
      if (on === false) log('Bluetooth looks OFF on this Chromebook: turn it on (clock, bottom right → Bluetooth), then reload this page.', 'bad');
      else if (on === true) log('Bluetooth is on. Tap Pick a device.', 'dim');
    }, () => {});
  }

  // Dec 8: devices kept getting picked while the last one was still being read, which tangled the
  // report and broke connections. The button now locks while a device is being read.
  const pickBtn = $('pick');
  let busy = false;
  const lock = (on, name) => { busy = on; pickBtn.disabled = on; pickBtn.textContent = on ? `Reading ${name}… wait for Done` : 'Pick a device'; };
  pickBtn.addEventListener('click', async () => {
    if (busy) return;
    let device;
    log(`${stamp()} · Pick a device pressed: opening Chrome's device list…`, 'dim');
    try {
      device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: ALLOWED });
    } catch (e) { log(`No device picked: ${e.name}: ${e.message}`, 'bad'); return; }
    lock(true, device.name || 'device');
    try { await explore(device); } finally { lock(false); }
  });

  async function explore(device) {
    log('');
    log(`===== ${stamp()} · DEVICE: ${device.name || '(no name)'} · id ${device.id} =====`, 'head');

    // 1. The public broadcast (Victron's live readings ride here). Needs Chrome's
    //    "Experimental Web Platform features" flag; skipped quietly without it.
    if (device.watchAdvertisements) {
      try {
        const seen = new Set();
        const onAd = (ev) => {
          ev.manufacturerData.forEach((dv, company) => {
            const h = `MANUFACTURER 0x${company.toString(16).padStart(4, '0')}${company === 0x02e1 ? ' (Victron)' : ''}: ${hex(dv)}`;
            if (!seen.has(h) && seen.size < 6) { seen.add(h); log(`  broadcast · rssi ${ev.rssi} · ${h}`); }
          });
          ev.serviceData.forEach((dv, uuid) => {
            const h = `SERVICE DATA ${uuid}: ${hex(dv)}`;
            if (!seen.has(h) && seen.size < 6) { seen.add(h); log(`  broadcast · ${h}`); }
          });
        };
        device.addEventListener('advertisementreceived', onAd);
        await device.watchAdvertisements();
        log('  Listening to its broadcast for 8 seconds…', 'dim');
        await new Promise((r) => setTimeout(r, 8000));
        device.removeEventListener('advertisementreceived', onAd);
        try { await device.unwatchAdvertisements?.(); } catch (e) {}
        if (!seen.size) log('  (no broadcast heard)', 'dim');
      } catch (e) { log(`  Broadcast listening not available (${e.message}).`, 'dim'); }
    } else {
      log('  Broadcast listening is off in this Chrome (turn on chrome://flags "Experimental Web Platform features" for Victron).', 'dim');
    }

    // 2. Connect and list what it offers. Read what it lets anyone read; listen to what it sends.
    let server;
    // Dec 8: "Unknown error when connecting" is often a passing hiccup, especially right after
    // another device let go; try up to three times, a couple of seconds apart.
    for (let tries = 1; tries <= 3 && !server; tries++) {
      try { server = await device.gatt.connect(); }
      catch (e) {
        log(`  Could not connect (try ${tries} of 3): ${e.message}`, tries === 3 ? 'bad' : 'dim');
        if (tries < 3) await new Promise((r) => setTimeout(r, 2500));
      }
    }
    if (!server) { log('  Gave up on this one. Turn the Chromebook\'s Bluetooth off and on, make sure the phone apps have let go, and try it again.', 'bad'); return; }
    log('  Connected.', 'dim');
    try {
      const services = await server.getPrimaryServices();
      if (!services.length) log('  No services this page is allowed to see. Send this report anyway: the name tells me what to add.', 'bad');
      const listening = [];
      for (const s of services) {
        log(`  SERVICE ${s.uuid}`);
        let chars = [];
        try { chars = await s.getCharacteristics(); } catch (e) { log(`    (could not list: ${e.message})`, 'dim'); }
        for (const c of chars) {
          log(`    CHAR ${c.uuid} [${props(c.properties)}]`);
          if (c.properties.read) {
            try { const v = await c.readValue(); log(`      read: ${hex(v)}  |${ascii(v)}|`); }
            catch (e) { log(`      read failed: ${e.message}`, 'dim'); }
          }
          if (c.properties.notify || c.properties.indicate) {
            try {
              let n = 0;
              c.addEventListener('characteristicvaluechanged', (ev) => {
                if (++n <= 12) log(`      ${stamp()} sent ${c.uuid.slice(4, 8)}: ${hex(ev.target.value)}  |${ascii(ev.target.value)}|`);
              });
              await c.startNotifications(); listening.push(c);
            } catch (e) { log(`      listen failed: ${e.message}`, 'dim'); }
          }
        }
      }
      if (listening.length) {
        log(`  Listening for ${LISTEN_MS / 1000} seconds to whatever it sends on its own…`, 'dim');
        await new Promise((r) => setTimeout(r, LISTEN_MS));
        for (const c of listening) { try { await c.stopNotifications(); } catch (e) {} }
      }
      // Dec 8: the Redodos and WattCycles only answer when asked (asking.js: read requests only).
      if (window.AskReadings && $('ask') && $('ask').checked) await AskReadings.run(server, log, hex, ascii);
    } catch (e) {
      log(`  Error while exploring: ${e.name}: ${e.message}`, 'bad');
      if (/No Services/i.test(e.message)) log('  Its service is still outside the list this page may see. To find it: open chrome://bluetooth-internals in a new tab → Devices → Start scan → Inspect on this device, and send a screenshot of its service list.', 'bad');
    }
    try { device.gatt.disconnect(); } catch (e) {}
    log(`  Done with ${device.name || 'this device'}. Disconnected. Pick the next one, or copy the report.`, 'head');
  }

  $('copy').addEventListener('click', async () => {
    const text = `SOLAR PANEL EXPLORER REPORT · ${new Date().toString()}\n${navigator.userAgent}\n\n${lines.join('\n')}`;
    try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied ✓'; }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove(); $('copy').textContent = 'Copied ✓';
    }
    setTimeout(() => { $('copy').textContent = 'Copy the report'; }, 2500);
  });
  $('clear').addEventListener('click', () => { lines.length = 0; logEl.textContent = ''; });
})();

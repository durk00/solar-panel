// SOLAR PANEL · ANKER SOLIX C1000 + EXPANSION BATTERY (Dec 8, 2026).
//
// Ported from SolixBLE by Harvey Lelliott (flip-dots) and kb1ibt, MIT licence:
// https://github.com/flip-dots/SolixBLE. The C1000 talks over Bluetooth with no cloud, but it
// won't hand over its readings until the page does a short handshake (an ECDH key exchange, then
// AES). After that it sends its readings on its own every few seconds.
//
// READ ONLY. send() below refuses anything but the handshake messages (pattern 030001) and, for
// the Gen 2 only, the one "start sending readings" request (4100, a1=21). There is no code here
// that can switch an outlet, the light, the display or any setting.
(() => {
  const SVC = '0000ff09-0000-1000-8000-00805f9b34fb';
  const CMD = '8c850002-0302-41c5-b46e-cf057c562025';
  const TEL = '8c850003-0302-41c5-b46e-cf057c562025';
  // Dec 8: William's C1000 showed only 1800/1801 to the page: ff09 is just what it advertises,
  // and its characteristics sit under a 128-bit service Chrome hides unless named. SolixBLE never
  // needs the service number (bleak goes straight to the characteristics), so these are the
  // likely ones from the same family as the characteristic numbers.
  const TRANSPORTS = [{ svc: SVC, cmd: CMD, tel: TEL },
    { svc: '8c850001-0302-41c5-b46e-cf057c562025', cmd: CMD, tel: TEL },
    { svc: '8c850000-0302-41c5-b46e-cf057c562025', cmd: CMD, tel: TEL },
    { svc: '22150001-4002-81c5-b46e-cf057c562025', cmd: '22150002-4002-81c5-b46e-cf057c562025', tel: '22150003-4002-81c5-b46e-cf057c562025' },
    { svc: '00002215-0000-1000-8000-00805f9b34fb', cmd: '22150002-4002-81c5-b46e-cf057c562025', tel: '22150003-4002-81c5-b46e-cf057c562025' }];
  // Every service Chrome should let the page see on an Anker unit, so a miss can say what IS there.
  const SERVICES = [...TRANSPORTS.map((t) => t.svc), '00001780-0000-1000-8000-00805f9b34fb', 0x1800, 0x1801, 0x180a, 0x180f];
  for (let u = 0xfe00; u <= 0xffff; u++) SERVICES.push(u);
  const PICK = { filters: [{ services: [SVC] }, { services: ['00002215-0000-1000-8000-00805f9b34fb'] }, { namePrefix: 'Anker' }, { namePrefix: 'SOLIX' }, { namePrefix: 'A17' }, { namePrefix: 'APC' }], optionalServices: [...new Set(SERVICES)] };
  const CLIENT_ID = 'b2dc0b17-b75d-4abf-ba6e-ec7c997c23e7';
  const NEG_KEY = 'b8ff7422955d4eb6d554a2c470280559', NEG_NONCE = '6ba3e3f2f3a60f2971ce5d1f';
  const AAD = '3322110077665544bbaa9988ffeeddcc';
  const HANDSHAKE = new Set([0x001, 0x003, 0x029, 0x005, 0x021, 0x022, 0x027]);
  const GEN1_TEL = new Set([0x402, 0x300, 0x405]), GEN2_TEL = new Set([0x421, 0x900]);

  const enc = new TextEncoder();
  const h2b = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
  const b2h = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const le = (v, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = Number((BigInt(v) >> BigInt(8 * i)) & 255n); return o; };
  const uint = (b) => b.reduce((v, x, i) => v + x * 2 ** (8 * i), 0);
  const sint = (b) => { const v = uint(b), top = 2 ** (8 * b.length); return b.length && v >= top / 2 ? v - top : v; };

  // ---- frames: ff09 <len 2 LE> <pattern 3> <cmd 2> <payload> <xor> ----
  function frame(pattern, cmdWord, payload) {
    const body = cat(h2b('ff09'), le(10 + payload.length, 2), h2b(pattern), Uint8Array.of(cmdWord >> 8, cmdWord & 255), payload);
    return cat(body, Uint8Array.of(body.reduce((x, b) => x ^ b, 0)));
  }
  function parseFrame(b) {
    if (b[0] !== 0xff || b[1] !== 0x09) throw new Error('not an ff09 frame');
    const len = b[2] | (b[3] << 8);
    if (b.length < len) throw new Error('short frame');
    if (b.slice(0, len - 1).reduce((x, y) => x ^ y, 0) !== b[len - 1]) throw new Error('bad checksum');
    const cmd = (b[7] << 8) | b[8];
    return { pattern: b2h(b.slice(4, 7)), channel: b[6], cmd, frag: !!(cmd & 0x8000), enc: !!(cmd & 0x4000), msgtype: cmd & 0xfff, payload: b.slice(9, len - 1) };
  }
  // Parameters: optional status byte (< a1), then <tag> <len> <bytes>. Values are kept raw.
  function params(list) { return cat(...list.map(([t, v]) => cat(Uint8Array.of(parseInt(t, 16), v.length), v))); }
  function parseParams(b) {
    let i = 0, status = null; const p = {};
    if (b.length && b[0] < 0xa1) { status = b[0]; i = 1; }
    while (i + 1 < b.length) {
      const tag = b[i].toString(16), n = b[i + 1];
      if (i + 2 + n > b.length) break;
      p[tag] = b.slice(i + 2, i + 2 + n); i += 2 + n;
    }
    return { status, p };
  }

  // ---- crypto (WebCrypto) ----
  const subtle = () => globalThis.crypto.subtle;
  const aes = (raw, alg, use) => subtle().importKey('raw', raw, alg, false, use);
  async function cbc(raw, iv, data, dec) {
    const k = await aes(raw, 'AES-CBC', [dec ? 'decrypt' : 'encrypt']);
    return new Uint8Array(await subtle()[dec ? 'decrypt' : 'encrypt']({ name: 'AES-CBC', iv }, k, data));
  }
  async function gcmSeal(raw, nonce, data) {
    const k = await aes(raw, 'AES-GCM', ['encrypt']);
    return new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce, additionalData: h2b(AAD), tagLength: 128 }, k, data));
  }
  async function gcmOpen(raw, nonce, data) {
    try {
      const k = await aes(raw, 'AES-GCM', ['decrypt']);
      return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: nonce, additionalData: h2b(AAD), tagLength: 128 }, k, data));
    } catch (e) {
      // SolixBLE decrypts even when the tag doesn't check out, so a bad frame shows rather than
      // vanishing. GCM is counter mode underneath: counter = nonce || 00000002.
      const k = await aes(raw, 'AES-CTR', ['decrypt']);
      return new Uint8Array(await subtle().decrypt({ name: 'AES-CTR', counter: cat(nonce, Uint8Array.of(0, 0, 0, 2)), length: 32 }, k, data.slice(0, -16)));
    }
  }
  const splitKeys = (s) => ({ key: s.slice(0, 16), iv: s.slice(16), nonce: s.slice(16, 28) });
  const STATIC = splitKeys(h2b(NEG_KEY + NEG_NONCE));

  // POSIX time zone for x022. The C1000 uses it for its clock; a wrong one only skews its clock.
  const POSIX = { 'America/New_York': 'EST5EDT,M3.2.0,M11.1.0', 'America/Detroit': 'EST5EDT,M3.2.0,M11.1.0', 'America/Chicago': 'CST6CDT,M3.2.0,M11.1.0',
    'America/Denver': 'MST7MDT,M3.2.0,M11.1.0', 'America/Phoenix': 'MST7', 'America/Los_Angeles': 'PST8PDT,M3.2.0,M11.1.0' };
  function posixTz() {
    let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
    if (POSIX[zone]) return POSIX[zone];
    const m = new Date().getTimezoneOffset(), h = Math.abs(m / 60);   // minutes west
    return `<${m > 0 ? '-' : '+'}${String(Math.floor(h)).padStart(2, '0')}>${m < 0 ? '-' : ''}${h}`;
  }

  /**
   * One handshake. `write(bytes)` sends a frame; feed every complete frame from the device to
   * `onFrame`. Calls back `status(text)`, `confirm(seconds)` when the C1000's button must be
   * pressed, and `telemetry(params, msgtype)` for each reading once authorized.
   * opts.outer: 'plain' (C1000 Gen 1, what SolixBLE recorded) or 'encrypted' (newer firmware).
   * opts.now / opts.tzWest / opts.tz / opts.privateJwk exist for the tests.
   */
  function Session(opts) {
    const outer = opts.outer || 'plain';
    const log = opts.log || (() => {});
    const now = () => (opts.now ? opts.now() : Math.floor(Date.now() / 1000));
    let keys = null, priv = null, mtu = 0xf000, auth = null;
    const st = { authorized: false, replied: false, serial: null, telemetry: 0 };
    const ts = () => le(now(), 4);
    const withId = (list) => outer === 'plain' ? [list[0], ['a2', enc.encode(CLIENT_ID)], ...list.slice(1)] : list;

    async function seal(b) { return keys ? (outer === 'plain' ? cbc(keys.key, keys.iv, b) : gcmSeal(keys.key, keys.nonce, b)) : (outer === 'plain' ? b : gcmSeal(STATIC.key, STATIC.nonce, b)); }
    async function open(b) { const k = keys || (outer === 'plain' ? null : STATIC); if (!k) return b; return outer === 'plain' ? cbc(k.key, k.iv, b, true) : gcmOpen(k.key, k.nonce, b); }

    // The only way out. Handshake messages, plus the Gen 2's "start sending" request; nothing else.
    async function send(pattern, msgtype, list) {
      const payload = params(list);
      const ok = (pattern === '030001' && HANDSHAKE.has(msgtype))
        || (pattern === '03000f' && msgtype === 0x100 && b2h(payload).startsWith('a10121') && keys);
      if (!ok) throw new Error(`refused: ${pattern}/${msgtype.toString(16)} is not a read`);
      const encFlag = outer === 'encrypted' || !!keys;
      const f = frame(pattern, (encFlag ? 0x4000 : 0) | msgtype, await seal(payload));
      log(`→ ${msgtype.toString(16).padStart(3, '0')}${encFlag ? ' (sealed)' : ''}`);
      await opts.write(f);
      return f;
    }

    async function start() { return send('030001', 0x001, withId([['a1', ts()]])); }

    async function generate() {
      if (opts.privateJwk) {
        const k = await subtle().importKey('jwk', opts.privateJwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
        const pubJwk = { kty: 'EC', crv: 'P-256', x: opts.privateJwk.x, y: opts.privateJwk.y };
        const pub = await subtle().importKey('jwk', pubJwk, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
        return { privateKey: k, publicKey: pub };
      }
      return subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    }

    async function onFrame(f) {
      const body = f.enc ? await open(f.payload) : f.payload;
      if (f.channel === 0x01) return onNegotiation(f, body);
      if (f.channel !== 0x0f && f.channel !== 0x11) return;
      if (GEN1_TEL.has(f.msgtype) || GEN2_TEL.has(f.msgtype)) {
        if (f.enc && keys) st.authorized = true;     // a sealed reading proves we're in
        st.telemetry++;
        opts.telemetry && opts.telemetry(parseParams(body).p, f.msgtype, body);
      } else log(`(device sent ${f.cmd.toString(16)}, ignored)`);
    }

    async function onNegotiation(f, body) {
      st.replied = true;
      const { status, p } = parseParams(body);
      log(`← ${f.msgtype.toString(16).padStart(3, '0')}${status !== null ? ' status ' + status : ''}`);
      switch (f.msgtype) {
        case 0x801: return send('030001', 0x003, withId([['a1', ts()], ['a3', Uint8Array.of(0x20)], ['a4', le(0xf000, 2)]]));
        case 0x803:
          if (p.a2) mtu = uint(p.a2);
          if (p.a5) auth = p.a5[0];
          return send('030001', 0x029, withId([['a1', ts()]]));
        case 0x829: {
          if (p.a4) st.serial = new TextDecoder().decode(p.a4.slice(1));
          const list = withId([['a1', ts()], ['a3', Uint8Array.of(0x20)], ['a4', le(outer === 'plain' ? 0xf000 : mtu, 2)], ['a5', Uint8Array.of(outer === 'plain' ? 0x40 : 0x44)]]);
          if (outer === 'encrypted' && auth !== null) list.push(['a6', Uint8Array.of(auth)]);
          return send('030001', 0x005, list);
        }
        case 0x805: {
          priv = await generate();
          const raw = new Uint8Array(await subtle().exportKey('raw', priv.publicKey)).slice(1);
          return send('030001', 0x021, [['a1', raw]]);
        }
        case 0x821: {
          const dev = await subtle().importKey('raw', cat(Uint8Array.of(4), p.a1), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
          keys = splitKeys(new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: dev }, priv.privateKey, 256)));
          if (outer === 'plain') st.authorized = true;
          const west = opts.tzWest !== undefined ? opts.tzWest : new Date().getTimezoneOffset() * 60;
          return send('030001', 0x022, withId([['a1', ts()], ['a3', le(west < 0 ? west + 2 ** 32 : west, 4)], ['a5', enc.encode(opts.tz || posixTz())]]));
        }
        case 0x822:
          if (!st.authorized) return send('030001', 0x027, [['a1', ts()], ['a2', enc.encode(CLIENT_ID)]]);
          return;
        case 0x827:
          if (status === 0) { st.authorized = true; opts.status && opts.status('authorized'); }
          else if (status === 9) opts.confirm && opts.confirm(p.a1 ? uint(p.a1) : 0);
          else opts.status && opts.status(`refused (status ${status})`);
      }
    }
    return { start, onFrame, send, st, keysForTest: () => keys };
  }

  // Frames can split or stack across notifications: collect bytes and cut whole frames out,
  // and glue fragmented payloads (first byte = index<<4 | total) back together.
  function Framer(onFrame) {
    let buf = new Uint8Array(0); const parts = {};
    return (chunk) => {
      buf = cat(buf, chunk);
      for (;;) {
        const s = buf.findIndex((b, i) => b === 0xff && buf[i + 1] === 0x09);
        if (s < 0) { buf = new Uint8Array(0); return; }
        if (s > 0) buf = buf.slice(s);
        if (buf.length < 4) return;
        const len = buf[2] | (buf[3] << 8);
        if (buf.length < len) return;
        const raw = buf.slice(0, len); buf = buf.slice(len);
        let f; try { f = parseFrame(raw); } catch (e) { continue; }
        if (f.frag) {
          const k = f.pattern + f.cmd, idx = f.payload[0] >> 4, tot = f.payload[0] & 15;
          const list = parts[k] = idx === 1 ? [] : (parts[k] || []);
          list.push(f.payload.slice(1));
          if (list.length !== idx) { delete parts[k]; continue; }
          if (idx < tot) continue;
          delete parts[k]; f.payload = cat(...list);
        }
        onFrame(f);
      }
    };
  }

  // ---- what the readings mean (SolixBLE devices/c1000.py; each value: type byte, then LE) ----
  function decodeGen1(p) {
    const n = (t, s = false) => (p[t] ? (s ? sint : uint)(p[t].slice(1)) : null);
    return {
      gen: 1, battery: n('c1'), expansion: n('c2'), expansions: n('c5'),
      inW: n('af'), outW: n('b0'), solarW: n('ae'), acInW: n('a5'), acOutW: n('a6'),
      hours: n('a4') === null ? null : n('a4') / 10, tempC: n('bd', true), expTempC: n('be', true),
      health: n('c3'), expHealth: n('c4'),
      serial: p.d0 ? new TextDecoder().decode(p.d0.slice(1)).replace(/\0/g, '') : null,
    };
  }
  function decodeGen2(p) {   // SolixBLE has no expansion fields for the Gen 2 yet
    const at = (t, a, b) => (p[t] ? uint(p[t].slice(a, b)) : null);
    const solar = at('a8', 2), ac = at('a6', 3, 5);
    return { gen: 2, battery: at('a5', 3, 4), expansion: null, expansions: null,
      inW: solar === null && ac === null ? null : (solar || 0) + (ac || 0), outW: at('a6', 1, 3), solarW: solar, acInW: ac };
  }

  // ---- Bluetooth: connect, handshake, take one reading, let go ----
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const outerKey = (d) => `solarhub_anker_outer_${d.id}`;
  function rememberedOuter(d) { try { return localStorage.getItem(outerKey(d)) || 'encrypted'; } catch (e) { return 'encrypted'; } }
  // Dec 8: William's C1000 broadcasts capability byte 04 ("takes the sealed handshake"), so that's tried first.
  function rememberOuter(d, o) { try { localStorage.setItem(outerKey(d), o); } catch (e) {} }

  /**
   * Read the C1000 once. Resolves { battery, expansion, inW, outW, ... , raw } or rejects.
   * hooks: log(text), confirm(seconds) when its button must be pressed, keep (ms to stay after
   * the first reading, default 0).
   */
  async function read(device, hooks = {}) {
    const log = hooks.log || (() => {});
    let outer = rememberedOuter(device);
    for (let round = 0; round < 2; round++) {
      const r = await attempt(device, outer, hooks, log);
      if (r.reading) { rememberOuter(device, outer); return r.reading; }
      if (r.refused && round === 0) { const other = outer === 'plain' ? 'encrypted' : 'plain'; log(`It hung up on the ${outer} handshake; trying the ${other} one…`); outer = other; await wait(1500); continue; }
      throw new Error(r.why || 'no reading');
    }
    throw new Error('no reading');
  }

  function hear(dev, ms) {
    if (!dev.watchAdvertisements) return wait(1500).then(() => false);
    return new Promise((resolve) => {
      const ac = new AbortController(); let t;
      const done = (heard) => { clearTimeout(t); dev.removeEventListener('advertisementreceived', got); try { ac.abort(); } catch (e) {} resolve(heard); };
      const got = () => done(true);
      t = setTimeout(() => done(false), ms);
      dev.addEventListener('advertisementreceived', got);
      dev.watchAdvertisements({ signal: ac.signal }).catch(() => done(false));
    });
  }

  async function attempt(device, outer, hooks, log) {
    let server;
    // Dec 8: the card sat on CONNECTING. Every Bluetooth step now has a time limit and says when it's done.
    const limit = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error(`${what} took too long`); })]);
    // Dec 9, William: "Couldn't connect" now and then, mostly after closing and reopening the app.
    // Chrome on a Chromebook often won't connect to something it hasn't just heard (the Redodos taught
    // us that), so listen for the C1000's broadcast first, then connect; if that fails, listen and try
    // once more.
    let lastErr = null;
    for (let t = 1; t <= 2 && !server; t++) {
      log(t === 1 ? 'Step: listening for it' : 'Step: listening again');
      const heard = await hear(device, t === 1 ? 8000 : 12000);
      log(heard ? 'Step: heard it, connecting' : 'Step: connecting');
      try { server = await limit(device.gatt.connect(), 15000, 'connecting'); }
      catch (e) { lastErr = e; try { device.gatt.disconnect(); } catch (x) {} }
    }
    if (!server) return { why: `could not connect: ${lastErr ? lastErr.message : 'no answer'}` };
    log('Step: connected, finding its service');
    let done, result = {};
    const finished = new Promise((r) => { done = r; });
    const gone = () => done({ refused: !(session && session.st.replied), why: 'it disconnected' });
    device.addEventListener('gattserverdisconnected', gone);
    let session, tel;
    try {
      // Most C1000s use service ff09; some Anker gear puts the same protocol on 2215.
      let svc = null, cmdCh, pair = null;
      for (const t of TRANSPORTS) { try { svc = await limit(server.getPrimaryService(t.svc), 8000, 'service'); pair = t; break; } catch (e) {} }
      if (!svc) {
        let seen = []; try { seen = (await limit(server.getPrimaryServices(), 8000, 'listing its services')).map((x) => x.uuid.startsWith('0000') ? x.uuid.slice(4, 8) : x.uuid.slice(0, 8)); } catch (e) {}
        const legacy = seen.includes('1780');
        throw new Error(legacy ? `older Anker protocol (service 1780) · ${device.name || ''}`
          : `no Anker service on "${device.name || 'this device'}" · it has: ${seen.slice(0, 8).join(' ') || 'none visible'}`);
      }
      log(`Using service ${pair.svc.slice(0, 8)}`);
      // Dec 11, William: the card sat on CONNECTING for five hours. These two had no time limit; now they do.
      cmdCh = await limit(svc.getCharacteristic(pair.cmd), 8000, 'finding its command line');
      tel = await limit(svc.getCharacteristic(pair.tel), 8000, 'finding its readings line');
      const write = (b) => (cmdCh.properties.write ? cmdCh.writeValueWithResponse(b) : cmdCh.writeValueWithoutResponse(b));
      const gen2 = /gen ?2|plus/i.test(device.name || '');
      session = Session({ outer, write, log,
        confirm: (s) => { log(`It wants a button press on the C1000 to OK this Chromebook (${s || 'a few'} seconds).`); hooks.confirm && hooks.confirm(s); },
        status: (t) => log(`Handshake: ${t}`),
        telemetry: (p, msgtype, body) => {
          const reading = (GEN2_TEL.has(msgtype) ? decodeGen2 : decodeGen1)(p);
          reading.raw = b2h(body); reading.at = Date.now(); reading.outer = outer;
          result.reading = reading; done(result);
        } });
      const feed = Framer((f) => session.onFrame(f).catch((e) => log(`frame error: ${e.message}`)));
      tel.addEventListener('characteristicvaluechanged', (ev) => feed(new Uint8Array(ev.target.value.buffer.slice(ev.target.value.byteOffset, ev.target.value.byteOffset + ev.target.value.byteLength))));
      log('Step: listening');
      await limit(tel.startNotifications(), 10000, 'listening');
      log('Step: handshake');
      await limit(session.start(), 10000, 'first handshake message');
      // Gen 2 sends nothing until asked once it's authorized.
      const askGen2 = (async () => {
        for (let i = 0; i < 60 && !session.st.authorized; i++) await wait(500);
        if (gen2 && session.st.authorized && !session.st.telemetry) await session.send('03000f', 0x100, [['a1', Uint8Array.of(0x21)], ['fe', cat(Uint8Array.of(3), le(Math.floor(Date.now() / 1000), 4))]]);
      })().catch(() => {});
      const timer = wait(hooks.timeout || 45000).then(() => done({ why: session.st.authorized ? 'handshake OK but no reading came' : session.st.replied ? 'handshake stalled' : 'no answer' }));
      result = await finished; void askGen2; void timer;
      if (result.reading && hooks.keep) await wait(hooks.keep);
    } catch (e) {
      result = { why: e.message };
    } finally {
      device.removeEventListener('gattserverdisconnected', gone);
      try { device.gatt.disconnect(); } catch (e) {}
    }
    return result;
  }

  window.Anker = { SVC, CMD, TEL, PICK, read, Session, Framer, frame, parseFrame, params, parseParams, decodeGen1, decodeGen2, h2b, b2h };
})();

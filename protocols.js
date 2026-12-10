// SOLAR PANEL · WHAT EACH DEVICE SAYS, TURNED INTO NUMBERS (Dec 8, 2026). See PROTOCOLS.md.
//
// Three families, decoded from William's own gear with the explorer:
//   WattCycle 314 Ah  JBD battery-board protocol over service FFF0 (write FFF2, answers on FFF1)
//   Redodo BT1-BT5    Modbus RTU address 1 over a Beken serial bridge, service FFE0 (FFE1)
//   Victron           Instant Readout: encrypted broadcasts, no connection (needs each device's key)
//
// READ ONLY. The only messages this file can build are read requests (JBD 0xA5, Modbus 03);
// isReadOnly() checks every outgoing message and link.js refuses anything it rejects.
(() => {
  const SVC = { jbd: '0000fff0-0000-1000-8000-00805f9b34fb', redodo: '0000ffe0-0000-1000-8000-00805f9b34fb' };
  const CH = { jbdTx: '0000fff2-0000-1000-8000-00805f9b34fb', jbdRx: '0000fff1-0000-1000-8000-00805f9b34fb',
    rdTx: '0000ffe1-0000-1000-8000-00805f9b34fb', rdRx: '0000ffe1-0000-1000-8000-00805f9b34fb' };
  const VICTRON_ID = 0x02e1;

  // ---- read-only guard ----
  function crc16(bytes) {
    let crc = 0xffff;
    for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1; }
    return [crc & 0xff, crc >>> 8];
  }
  const readRegs = (addr, start, count) => { const f = [addr, 3, start >> 8, start & 255, count >> 8, count & 255]; return Uint8Array.from([...f, ...crc16(f)]); };
  function isReadOnly(m) {
    if (m[0] === 0xdd) return m[1] === 0xa5;                                  // JBD: A5 = read
    if (m.length === 8) { const c = crc16(m.slice(0, 6)); return m[1] === 3 && m[6] === c[0] && m[7] === c[1]; }   // Modbus 03
    return false;
  }

  // ---- WattCycle (JBD) ----
  const JBD_INFO = Uint8Array.from([0xdd, 0xa5, 0x03, 0x00, 0xff, 0xfd, 0x77]);
  const JBD_CELLS = Uint8Array.from([0xdd, 0xa5, 0x04, 0x00, 0xff, 0xfc, 0x77]);
  /** A complete JBD frame from the bytes collected so far, or null if more are coming. */
  function jbdFrame(buf) {
    const s = buf.indexOf(0xdd); if (s < 0 || buf.length < s + 4) return null;
    const len = buf[s + 3], end = s + 4 + len + 3;
    if (buf.length < end) return null;
    return buf[end - 1] === 0x77 ? buf.slice(s, end) : null;
  }
  const u16 = (b, i) => (b[i] << 8) | b[i + 1];
  const s16 = (b, i) => { const v = u16(b, i); return v & 0x8000 ? v - 0x10000 : v; };
  function jbdInfo(f) {
    if (f[1] !== 0x03 || f[2] !== 0x00) return null;
    const d = f.slice(4, 4 + f[3]);
    if (d.length < 23) return null;
    const ntc = d[22], temps = [];
    for (let i = 0; i < ntc && 23 + i * 2 + 1 < d.length; i++) temps.push(Math.round(((u16(d, 23 + i * 2) - 2731) / 10) * 10) / 10);
    const bal = (u16(d, 12) | (u16(d, 14) << 16)) >>> 0;
    return {
      volts: u16(d, 0) / 100, amps: s16(d, 2) / 100, remainAh: u16(d, 4) / 100, fullAh: u16(d, 6) / 100,
      cycles: u16(d, 8), balancing: bal, protection: u16(d, 16), soc: d[19],
      chargeOn: !!(d[20] & 1), dischargeOn: !!(d[20] & 2), cellCount: d[21], tempsC: temps,
    };
  }
  function jbdCells(f) {
    if (f[1] !== 0x04 || f[2] !== 0x00) return null;
    const d = f.slice(4, 4 + f[3]), cells = [];
    for (let i = 0; i + 1 < d.length; i += 2) cells.push(u16(d, i) / 1000);
    return cells;
  }
  // JBD protection bits, by the common JBD layout.
  const JBD_PROTECT = ['cell over-voltage', 'cell under-voltage', 'pack over-voltage', 'pack under-voltage', 'too hot to charge', 'too cold to charge',
    'too hot to discharge', 'too cold to discharge', 'charge over-current', 'discharge over-current', 'short circuit', 'front-end chip error', 'software lock'];
  const protectWords = (bits) => JBD_PROTECT.filter((_, i) => bits & (1 << i));

  // ---- Redodo (Modbus, address 1) ----
  // Live block 0x0100 x10. Confirmed at night on BT1 (Dec 8): word 2 = battery volts x0.1 (13.2 V,
  // matching Bank 1's WattCycle), word 5 = temperatures (high byte controller C, low byte battery,
  // 0xFF = no sensor). The panel volts/amps/watts positions are confirmed on the first sunny run;
  // until then the raw words are kept and shown in the bank's detail so they can be matched.
  const RD_LIVE = readRegs(0x01, 0x0100, 0x0a), RD_STAGE = readRegs(0x01, 0x0120, 0x03);
  // Dec 8, dawn: BT1's word 9 went 0x0000 -> 0x0021 as the sun came up (3.3 V, likely panel volts). The
  // panel amps and watts likely sit just past the block above, so a second small read collects 0x010A-0x010D.
  const RD_MORE = readRegs(0x01, 0x010a, 0x04);
  // 11:31: the controller's own "energy today" for the ticker's watt-hours line; the Renogy-style daily totals
  // sit after the live block, so 0x010E-0x0117 is read raw until a reading matched to the Redodo app pins it down.
  const RD_TODAY = readRegs(0x01, 0x010e, 0x0a);
  // Dec 10, William: show the controller's settings (read only, never written). 0xE000 (the SRNE/Renogy spot)
  // answered with five empty words on Bank 3 at 1:55 PM, so it isn't there. The LiTime MPPT manual (same
  // family: its live block matches ours word for word, 0x0101 SOC, 0x0102 V, 0x0103 A, 0x010D stage) keeps
  // the settings at 0x0200, voltages x0.01 V. Matched against the Redodo app before any of it is trusted.
  const RD_SET = readRegs(0x01, 0x0200, 0x18);
  function modbusFrame(buf) {
    if (buf.length < 5 || buf[1] !== 3) return null;
    const end = 3 + buf[2] + 2; if (buf.length < end) return null;
    const f = buf.slice(0, end), c = crc16(f.slice(0, end - 2));
    return f[end - 2] === c[0] && f[end - 1] === c[1] ? f : null;
  }
  const words = (f) => { const w = []; for (let i = 3; i + 1 < 3 + f[2]; i += 2) w.push(u16(f, i)); return w; };
  function redodoLive(w) {
    const t = w[5] ?? 0xffff, ct = t >> 8, bt = t & 0xff;
    // Confirmed Dec 8, 7:56 AM on Bank 2 against the Redodo app (23-25 V panels, 0.5 A, 6 W, 13.2 V, 25 C):
    // word 3 = charge current x0.01 A, word 4 = charge power W, word 9 = panel volts x0.1.
    // Dec 10, 16:57: words 6-8 are the LOAD terminals (volts x0.1, amps x0.01, watts), per the LiTime manual
    // whose live block matches ours word for word. Bank 5's controller runs William's refrigerator.
    return { volts: (w[2] ?? 0) / 10, chargeA: (w[3] ?? 0) / 100, chargeW: w[4] ?? 0, pvV: (w[9] ?? 0) / 10,
      loadV: (w[6] ?? 0) / 10, loadA: (w[7] ?? 0) / 100, loadW: w[8] ?? 0,
      controllerC: ct === 0xff ? null : (ct & 0x80 ? -(ct & 0x7f) : ct), batteryC: bt === 0xff ? null : (bt & 0x80 ? -(bt & 0x7f) : bt), raw: w };
  }
  const RD_STAGES = ['Off', 'Starting', 'MPPT (bulk)', 'Equalizing', 'Boost (absorption)', 'Float', 'Current limiting'];
  // The fault words are not used yet: at night BT1 reported 0x0055 there with nothing wrong, so
  // their meaning on Redodo is unconfirmed, and a false alarm is worse than none.
  // Dec 8, 7:56 AM: this spot read 0 (Off) while the Redodo app said MPPT, so the stage is somewhere else.
  // Kept raw (shown in the detail) and marked unconfirmed until a reading shows where it lives.
  const redodoStage = (w) => { const s = (w[0] ?? 0) & 0xff; return { code: s, name: RD_STAGES[s] || `stage ${s}`, raw: w, unconfirmed: true }; };
  // Dec 8, 7:56-8:06 AM, Bank 2: 0x010A-0x010D read 0007 0003 0000 0002, 0009 0003 0000 0002, 000a 0004 0000 0002
  // while the app showed MPPT and 7, 9, 10 W: 0x010A = panel W, 0x010B = panel A x0.1, 0x010D low byte = stage
  // (2 = MPPT). The stage is fully confirmed once it is seen changing (off at night, float, boost).
  // 11:38: 0x010B is energy taken in today, in Wh: Bank 2 read 692 at 11:36 and the Redodo app said 701 Wh at
  // 11:38 (about 300 W for 2 minutes adds ~10 Wh); this morning's 3 and 4 were the first few Wh, not amps.
  const redodoMore = (w) => ({ pvW: w[0] ?? 0, todayWh: w[1] ?? 0, stage: { code: (w[3] ?? 0) & 0xff, name: RD_STAGES[(w[3] ?? 0) & 0xff] || `stage ${(w[3] ?? 0) & 0xff}`, raw: w } });

  // ---- Victron Instant Readout ----
  // Manufacturer data after the 0x02E1 ID: 0x10 and one more prefix byte, model (2, LE), record type
  // (1), IV (2, LE), key check (1, = first byte of the key), then the AES-128-CTR payload.
  // Counter block = IV little-endian, rest zero (the payload fits in one block).
  const VIC_STATE = { 0: 'Off', 1: 'Low power', 2: 'Fault', 3: 'Bulk', 4: 'Absorption', 5: 'Float', 6: 'Storage', 7: 'Equalize', 9: 'Inverting', 11: 'Power supply', 245: 'Starting up', 252: 'External control' };
  const hexKey = (k) => Uint8Array.from((String(k || '').replace(/[^0-9a-f]/gi, '').match(/../g) || []).map((h) => parseInt(h, 16)));
  async function victronDecode(bytes, keyHex) {
    const key = hexKey(keyHex);
    if (bytes.length < 9 || bytes[0] !== 0x10 || key.length !== 16) return null;
    const record = bytes[4], iv = bytes[5] | (bytes[6] << 8);
    if (bytes[7] !== key[0]) return { error: 'key does not match this device' };
    const counter = new Uint8Array(16); counter[0] = iv & 0xff; counter[1] = iv >> 8;
    const k = await crypto.subtle.importKey('raw', key, 'AES-CTR', false, ['decrypt']);
    const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CTR', counter, length: 128 }, k, bytes.slice(8)));
    const le16 = (i) => p[i] | (p[i + 1] << 8), sle16 = (i) => { const v = le16(i); return v & 0x8000 ? v - 0x10000 : v; };
    if (record === 0x01) {   // solar charger
      return { kind: 'solar', state: VIC_STATE[p[0]] || `state ${p[0]}`, stateCode: p[0], error: p[1],
        volts: sle16(2) / 100, amps: sle16(4) / 10, yieldKWh: le16(6) / 100, pvW: le16(8) };
    }
    if (record === 0x04) {   // DC/DC converter (Orion)
      return { kind: 'dcdc', state: VIC_STATE[p[0]] || `state ${p[0]}`, stateCode: p[0], error: p[1],
        inVolts: le16(2) / 100, outVolts: sle16(4) / 100, offReason: (p[6] | (p[7] << 8) | (p[8] << 16) | (p[9] << 24)) >>> 0 };
    }
    return { kind: 'other', record };
  }

  window.Protocols = { SVC, CH, VICTRON_ID, isReadOnly, readRegs, crc16, JBD_INFO, JBD_CELLS, jbdFrame, jbdInfo, jbdCells, protectWords,
    RD_LIVE, RD_STAGE, RD_MORE, RD_TODAY, RD_SET, modbusFrame, words, redodoLive, redodoStage, redodoMore, victronDecode };
})();

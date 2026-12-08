// SOLAR PANEL · ASK FOR READINGS (Dec 8, 2026).
//
// The explorer found that William's Redodo controllers (Beken "BK-BLE-1.0" serial bridge, service
// FFE0) and WattCycle batteries (service FFF0) say nothing until asked: like their phone apps, a
// page has to send "give me your readings" first. This file sends ONLY such questions, and only
// when the "Also ask for readings" box is ticked.
//
// WHY IT CAN'T CHANGE ANYTHING (William: "as long as no one can go into the controls and change
// shit around"). Every message this file can send is in the fixed list below, and each one is a
// read request in its own protocol:
//   Modbus function 03 "read holding registers"  (built by readRegs(), which only makes 03)
//   JBD-style 0xDD 0xA5 frames                    (0xA5 is that protocol's READ; writes are 0x5A)
//   Daly-style 0xA5 0x40 0x9x frames             (0x90-0x98 are its status queries)
// isReadOnly() checks each message again right before it goes out and refuses anything else.
// There is no code here that builds a settings command (Modbus 06/16, JBD 0x5A, Daly writes).
(() => {
  // Modbus CRC-16 (polynomial 0xA001), low byte first.
  function crc16(bytes) {
    let crc = 0xffff;
    for (const b of bytes) { crc ^= b; for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1; }
    return [crc & 0xff, crc >>> 8];
  }
  /** A Modbus "read holding registers" request. Function 03 only. */
  function readRegs(addr, start, count) {
    const f = [addr, 0x03, start >> 8, start & 0xff, count >> 8, count & 0xff];
    return Uint8Array.from([...f, ...crc16(f)]);
  }
  const daly = (cmd) => { const f = [0xa5, 0x40, cmd, 0x08, 0, 0, 0, 0, 0, 0, 0, 0]; return Uint8Array.from([...f, f.reduce((s, b) => s + b, 0) & 0xff]); };

  function isReadOnly(m) {
    if (m[0] === 0xdd) return m[1] === 0xa5;                                     // JBD read
    if (m[0] === 0xa5 && m[1] === 0x40) return m[2] >= 0x90 && m[2] <= 0x98;     // Daly status query
    if (m.length === 8) {                                                        // Modbus: function 03, CRC correct
      const c = crc16(m.slice(0, 6));
      return m[1] === 0x03 && m[6] === c[0] && m[7] === c[1];
    }
    return false;
  }

  // What to ask, by the service the device offers. [label, message]
  const PROBES = {
    '0000ffe0-0000-1000-8000-00805f9b34fb': {   // Redodo controllers (Beken serial bridge)
      notify: 'ffe1', write: ['ffe1', 'ffe2'],
      // Dec 8: BT1 answered the model question ("RO-MPPTCC2440", Renogy Rover layout) but the
      // 34-register live read came back as a blank 128-byte buffer. Smaller reads, longer pauses.
      wait: 3000,
      asks: [
        ['Modbus address 1, model and ratings (registers 0x000A, 17)', readRegs(0x01, 0x000a, 0x11)],
        ['Modbus address 1, battery and solar (registers 0x0100, 10)', readRegs(0x01, 0x0100, 0x0a)],
        ['Modbus address 1, today\'s totals (registers 0x010B, 11)', readRegs(0x01, 0x010b, 0x0b)],
        ['Modbus address 1, charge stage and faults (registers 0x0120, 3)', readRegs(0x01, 0x0120, 0x03)],
      ],
    },
    '0000fff0-0000-1000-8000-00805f9b34fb': {   // WattCycle batteries
      notify: 'fff1', write: ['fff2'],
      asks: [
        ['Daly-style Modbus, address 0xD2 (registers 0x0000, 62)', readRegs(0xd2, 0x0000, 0x3e)],
        ['Modbus address 1 (registers 0x0000, 32)', readRegs(0x01, 0x0000, 0x20)],
        ['JBD-style, basic info', Uint8Array.from([0xdd, 0xa5, 0x03, 0x00, 0xff, 0xfd, 0x77])],
        ['JBD-style, cell voltages', Uint8Array.from([0xdd, 0xa5, 0x04, 0x00, 0xff, 0xfc, 0x77])],
        ['Daly-style, charge and voltage (0x90)', daly(0x90)],
      ],
    },
  };
  const full = (short) => `0000${short}-0000-1000-8000-00805f9b34fb`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Asks the device for its readings, if it offers one of the services above. */
  async function run(server, log, hex, ascii) {
    for (const [svcId, plan] of Object.entries(PROBES)) {
      let svc;
      try { svc = await server.getPrimaryService(svcId); } catch (e) { continue; }
      log(`  ASKING FOR READINGS on ${svcId.slice(4, 8)} (read requests only)…`, 'head');
      let notify;
      try { notify = await svc.getCharacteristic(full(plan.notify)); } catch (e) { log(`    no ${plan.notify} to listen on`, 'bad'); continue; }
      let replies = [];
      const onValue = (ev) => replies.push(ev.target.value);
      notify.addEventListener('characteristicvaluechanged', onValue);
      try { await notify.startNotifications(); } catch (e) { log(`    could not listen on ${plan.notify}: ${e.message} (will still read after asking)`, 'dim'); }
      for (const [label, msg] of plan.asks) {
        if (!isReadOnly(msg)) { log(`    REFUSED to send "${label}": not a read request`, 'bad'); continue; }
        let answered = false;
        for (const w of plan.write) {
          let ch;
          try { ch = await svc.getCharacteristic(full(w)); } catch (e) { continue; }
          replies = [];
          try {
            if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(msg); else await ch.writeValue(msg);
          } catch (e) { log(`    ${label} via ${w}: could not send (${e.message})`, 'dim'); continue; }
          await wait(plan.wait || 1500);
          if (!replies.length) {   // some bridges hold the answer to be read instead of sending it
            try { const v = await notify.readValue(); if (v.byteLength && [...new Uint8Array(v.buffer)].some((b) => b)) replies.push(v); } catch (e) {}
          }
          log(`    ${label} via ${w}: sent ${hex(new DataView(msg.buffer))}`);
          const real = replies.filter((v) => [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)].some((x) => x));   // a blank buffer is not an answer
          if (real.length) {
            for (const v of real.slice(0, 8)) log(`      answer: ${hex(v)}  |${ascii(v)}|`);
            answered = true; break;
          } else log(replies.length ? '      (only a blank buffer came back)' : '      (no answer)', 'dim');
        }
        if (!answered) await wait(200);
      }
      try { await notify.stopNotifications(); } catch (e) {}
      notify.removeEventListener('characteristicvaluechanged', onValue);
    }
  }

  window.AskReadings = { run, isReadOnly, readRegs };
})();

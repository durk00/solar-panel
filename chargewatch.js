// SOLAR PANEL · HEADS-UP AND DONE DINGS, BY VOLTAGE (Dec 8, 2026).
//
// William: the old ding waited for the Redodo's stage number to say Boost/Float, and that number
// never moved, so 14.2 and 14.4 came and went with no ding. Voltage is what the page reads right
// (it matches the Redodo app), so these go by voltage:
//   HEADS-UP: a bank's battery reaches 14.1 V while charging. "Bank 3 at 14.1. About an hour and a half."
//             It slows down there, then absorbs about half an hour.
//   DONE:     after it has been up at absorb (14.2 or more), it settles at float, about 13.5 V,
//             with the amps gone and the panels still up, and holds there 3 minutes.
//             "Bank 3 is done. It's on float."
// The 13.5 it sits at for two hours on the way UP doesn't count: it hasn't been to absorb yet, and
// the amps are high. Bleeding the surface charge off after (down to 13.0, back up to 13.4-13.8)
// comes after the done ding. One of each per charge; it starts over at night (panels dark) or when
// the battery's voltage falls below 13.2 (a swap, or a real draw-down).
(() => {
  const HEADS_UP = 14.1, PEAK = 14.2, FLOAT_LO = 13.3, FLOAT_HI = 13.7, AMPS_GONE = 1.5, HOLD = 3 * 60000, RESET_V = 13.2;
  const KEY = 'solarhub_chargewatch', CHECK = 'solarhub_floatcheck';
  let mem = {}; try { mem = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };

  /** One controller reading in, the events it causes out. Pure, so it can be tested. */
  function step(m, r, now) {
    const ev = [];
    const v = r.volts, a = r.chargeA, dark = !(r.pvV > v + 1);
    if (!(v > 5)) return ev;                                   // no battery reading
    m.lastV = v; m.lastA = a; m.lastAt = now;                  // for the controller box: what the dings are waiting on
    const day = new Date(now).toDateString(); if (m.maxDay !== day) { m.maxDay = day; m.maxV = 0; } m.maxV = Math.max(m.maxV || 0, v);
    // 11:44, William: "it just has to give you one alert, that's it." Shade and clouds move the volts
    // around all day, so nothing about the voltage starts the dings over any more. Only two things do:
    // night (panels dark), and a swap (after the done call, the controller back in bulk taking amps).
    if (dark) { m.warned = false; m.peaked = false; m.done = false; m.floatSince = null; m.boostAt = null; return ev; }
    // Dec 9, 11:30: William swapped a fresh battery onto Bank 3 right after the done call. A fresh
    // battery under charge can read above 13.2, so also start over when, after absorb or done, the
    // controller is back in bulk taking real amps (stage 2, or under 13.4 V with more than 2 A).
    // 11:38: that re-armed too eagerly: a bank reaching 14.2 still in MPPT with amps counted as
    // "been to absorb" and then "back in bulk" on the next reading, so Bank 1 got a second heads-up.
    // Start over only after the done call, or after a real drop back under 13.4 V with amps going in.
    if (m.done && a > 2 && (r.stage === 2 || v < 13.4)) { m.warned = false; m.peaked = false; m.done = false; m.floatSince = null; m.warnedAt = 0; m.boostAt = null; }   // a swap: the new battery gets its own
    // and never two heads-ups for one bank inside 2 hours, whatever happens
    if (!m.warned && v >= HEADS_UP && a > 0.3) { m.warned = true; if (!(m.warnedAt && now - m.warnedAt < 2 * 3600000)) { m.warnedAt = now; ev.push('heads-up'); } }
    // 12:06: Bank 1 touched 14.2 while still in MPPT (the controller hunting after a cloud), and that
    // counted as "been to absorb". Then a cloud bank at 13.5 with low amps could fake a done. Now that
    // the stage number is known to work, absorb means the controller says Boost (4); the voltage rule
    // is only the fallback when there's no stage reading.
    const hasStage = r.stage !== null && r.stage !== undefined;
    if (v >= PEAK) m.warned = true;
    if (hasStage ? r.stage === 4 : v >= PEAK) m.peaked = true;
    // 15:54, William: how long does each controller really hold boost? Clock it: first Boost reading to
    // the first Float reading (or the voltage done). On screen that's to within a minute, minimized ~4.
    if (hasStage && r.stage === 4 && !m.boostAt && !m.done) m.boostAt = now;
    const clockBoost = () => { if (m.boostAt) { m.lastBoost = { min: Math.round((now - m.boostAt) / 60000), at: now }; m.boostAt = null; } };
    // Dec 9: the stage number was seen at 4 (Boost) on Bank 3, so it does move. If it reports 5
    // (Float) after absorb, that counts as done right away, whichever comes first with the voltage.
    if (m.peaked && !m.done && r.stage === 5) { m.done = true; m.doneAt = now; clockBoost(); ev.push('done'); return ev; }
    const onFloat = m.peaked && !m.done && v >= FLOAT_LO && v <= FLOAT_HI && a < AMPS_GONE && !(hasStage && r.stage === 2);   // never while it says MPPT
    if (onFloat) {
      m.floatSince = m.floatSince || now;
      if (now - m.floatSince >= HOLD) { m.done = true; m.doneAt = now; clockBoost(); ev.push('done'); }
    } else if (!m.done) m.floatSince = null;
    return ev;
  }

  // Dec 9, 11:31: the voice came through minimized but the ding-dong didn't. Chrome only lets a page
  // make sound from an audio player started by a click or key press; this one was started later, on
  // its own, so Chrome kept it silent. Now it's started (or woken) on the first click or key press.
  let ac;
  function unlock() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) {}
  }
  try { ['pointerdown', 'keydown', 'touchstart'].forEach((t) => document.addEventListener(t, unlock, { capture: true, passive: true })); } catch (e) {}
  function tone(notes) {
    try {
      unlock();
      notes.forEach(([t, f]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.6);
        o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.65);
      });
    } catch (e) {}
  }
  // 19:24, William picked the voice: "Chrome OS US English 6". Falls back to any US English voice.
  const VOICE = /chrome ?os us english 6\b/i;
  function pickVoice() {
    try {
      const vs = speechSynthesis.getVoices();
      let pick = ''; try { pick = localStorage.getItem('solarhub_voice') || ''; } catch (e) {}   // 21:49: voice.js, the VOICE button
      return (pick && vs.find((x) => x.name === pick)) || vs.find((x) => VOICE.test(x.name)) || vs.find((x) => /^en[-_]US/i.test(x.lang)) || null;
    } catch (e) { return null; }
  }
  try { speechSynthesis.addEventListener('voiceschanged', pickVoice); speechSynthesis.getVoices(); } catch (e) {}
  // Dec 13: hooks (optional) lets the voice check after a restart (voicetest.js) hear whether Chrome
  // really started speaking, on this same path the alerts use. The alerts pass none.
  function say(text, hooks) {
    try {
      const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.lang = 'en-US';
      const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; }
      if (hooks && hooks.onstart) u.onstart = hooks.onstart;
      if (hooks && hooks.onerror) u.onerror = hooks.onerror;
      setTimeout(() => speechSynthesis.speak(u), 900);
    } catch (e) {}
  }
  const soundOn = () => { try { return localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) { return false; } };

  // Dec 13: a bank number says "Bank 3"; a name ("Victron") is said as it is.
  function announce(kind, bank, v) {
    if (!soundOn()) return;
    const who = /^\d+$/.test(String(bank)) ? `Bank ${bank}` : String(bank);
    if (kind === 'heads-up') { tone([[0, 880]]); say(`${who} at ${v.toFixed(1)}. About an hour and a half to go.`); }
    else { tone([[0, 880], [0.28, 1320]]); say(`${who} is done. It's on float.`); }
  }

  // Dec 9, William tops off at night with the Victron Orion DC-DC. It reports its own charge state,
  // so: heads-up when its output reaches 14.1 while charging, done when it stops charging. Once he taps
  // the DC-DC bar and it's charging, the page listens again every 90 s (a short listen for its
  // broadcast, no connection) until it's done or off, so the dings can come.
  let dcdcNext = null;
  const INVERTER = "Don't forget to turn the inverter on.";
  function observeDcdc(s) {
    if (!s || s.status !== 'live' || !s.data || s.data.kind !== 'dcdc') return;
    const d = s.data, m = mem['vic-dcdc'] = mem['vic-dcdc'] || {};
    const charging = d.stateCode === 3 || d.stateCode === 4;
    // 09:21, William: the useful moment is when it STOPS charging (float, or it shuts off). So the done
    // ding is the first non-charging state after it was charging, and it says why when the Orion does.
    if (!charging && m.charged && !m.done) {
      m.done = true;
      const r = d.offReason || 0;
      const why = d.stateCode === 5 ? 'It is on float.'
        : r & 0x80 ? 'It shut off: the input battery got low.'
        : r & 0x01 ? 'It shut off: no input power.'
        : r & 0x10 ? 'It shut off: protection tripped.'
        : r & 0x02 ? 'It was switched off.'
        : 'It stopped charging.';
      const finished = d.stateCode === 5 || why === 'It stopped charging.';
      // Dec 19, William: the chest freezer's inverter is switched off while the DC-DC charges Battery 5, and
      // it's easy to forget to switch it back on after unhooking. So whenever the DC-DC is done or stops:
      // "Don't forget to turn the inverter on."
      if (soundOn()) { tone([[0, 880], [0.28, 1320]]); say(`${finished ? `The DC-DC is done. ${why}` : `The DC-DC stopped. ${why}`} ${INVERTER}`); }
    }
    if (d.stateCode === 0 && m.done) { m.warned = false; m.charged = false; }   // ready for the next top-off
    // 17:58: moved from Battery 1 to Battery 5 without the Orion going Off in between: charging again after
    // its done call is a new battery, so it gets its own heads-up too
    if (charging) { if (m.done) m.warned = false; m.charged = true; m.done = false; }
    if (charging && !m.warned && d.outVolts >= HEADS_UP) {
      m.warned = true;
      if (soundOn()) { tone([[0, 880]]); say(`The DC-DC has it at ${d.outVolts.toFixed(1)}. Getting close.`); }
    }
    save();
    clearTimeout(dcdcNext); dcdcNext = null;
    if ((charging || (m.charged && !m.done)) && window.Link && window.Link.askDcdc) dcdcNext = setTimeout(() => window.Link.askDcdc(), 90000);
  }

  /** console.js calls this with every controller message. */
  // Dec 9, 17:38, William: Battery 1 was full (100%, his clamp meter read 0 A in and out) while the
  // Orion still said Absorption: it holds its absorb voltage on a timer even after the battery stops
  // taking current. The battery itself knows: Battery 1 and 5 report their charge and amps. So when one
  // that's been charging sits at 100% with the amps gone for 3 minutes: "Battery 1 is full." Once per
  // charge; it re-arms when the battery drops below 97% or is being drawn on.
  function stepFull(m, i, now) {
    if (!i || typeof i.soc !== 'number') return null;
    if (i.soc < 97 || i.amps < -2) { m.charging = false; m.full = false; m.fullSince = null; }
    if (i.amps > 1) m.charging = true;
    if (m.charging && !m.full && i.soc >= 100 && Math.abs(i.amps) < 0.3) {
      m.fullSince = m.fullSince || now;
      if (now - m.fullSince >= HOLD) { m.full = true; m.fullAt = now; return 'full'; }
    } else if (!m.full) m.fullSince = null;
    return null;
  }
  // Dec 10, 18:55, William: a voltage alarm on the batteries and the controllers (never the DC-DC). "If a
  // battery hits 12.2 ... that's either I forgot about something or there's an issue with the battery." He
  // keeps them above 13. False alarms are worse than misses, so it has to stay at or under 12.2 V across
  // readings at least a minute apart (a heavy load starting up can dip it for a moment). Once per dip;
  // it re-arms when the voltage is back to 12.8 V or more.
  const LOW_V = 12.2, LOW_V_REARM = 12.8, LOW_V_HOLD = 60e3;
  function stepVolts(m, v, now) {
    if (typeof v !== 'number' || !isFinite(v)) return null;
    if (v >= LOW_V_REARM) { m.lowV = false; m.lowVSince = null; }
    if (v > LOW_V + 1e-9) { m.lowVSince = null; return null; }
    if (m.lowV) return null;
    m.lowVSince = m.lowVSince || now;
    if (now - m.lowVSince >= LOW_V_HOLD) { m.lowV = true; m.lowVAt = now; return 'lowV'; }
    return null;
  }
  const lowVoltsAlarm = (who, v) => { if (soundOn()) { tone([[0, 1320], [0.22, 990], [0.44, 660]]); say(`Warning. ${who} is down to ${v.toFixed(1)} volts.`); } };

  // Dec 10, 17:39, William tops a big battery off once it's down around 68-72%: "Battery 5 is down to 70
  // percent", once per discharge. It re-arms when the battery is back up to 75% or more.
  const LOW = 70, LOW_REARM = 75;
  function stepLow(m, i) {
    if (!i || typeof i.soc !== 'number') return null;
    if (i.soc >= LOW_REARM) m.low = false;
    if (!m.low && i.soc <= LOW) { m.low = true; m.lowAt = Date.now(); return 'low'; }
    return null;
  }
  function observeBattery(slot, s) {
    const mm = /^b(\d)-wc$/.exec(slot);
    if (!mm || !s || s.status !== 'live' || !s.data || !s.data.info) return;
    const m = mem[slot] = mem[slot] || {};
    if (stepFull(m, s.data.info, Date.now()) && soundOn()) { tone([[0, 880], [0.28, 1320]]); say(`Battery ${mm[1]} is full.`); }
    // its own chime: two notes going down (the "done" ding-dong goes up)
    if (stepVolts(m, s.data.info.volts, Date.now())) lowVoltsAlarm(`Battery ${mm[1]}`, s.data.info.volts);
    if (stepLow(m, s.data.info) && soundOn()) { tone([[0, 1320], [0.28, 880]]); say(`Battery ${mm[1]} is down to ${s.data.info.soc} percent.`); }
    save();
  }

  // Dec 13, William: the Victron SmartSolar 100/30 gets the same heads-up and done calls as the banks,
  // through the same step(), announce(), tone and voice, so anything that fixes the bank calls (after the
  // hourly restart, minimized) fixes these too. Its own charge state stands in for the Redodo stage number:
  // Bulk = MPPT (2), Absorption = Boost (4), Float = Float (5); with no state, the voltage rules decide.
  // It broadcasts no panel volts, so "panels up" means it's charging or holding (Bulk/Absorption/Float/
  // Equalize) or putting in watts; Off at night starts it over, like the banks' dark panels.
  // Monitoring Off: a paused Victron is never 'live', so it stays silent.
  const VIC_STAGE = { 3: 2, 4: 4, 5: 5, 7: 4 };
  function observeVicSolar(s) {
    if (!s || s.status !== 'live' || !s.data || s.data.kind !== 'solar') return;
    const d = s.data, m = mem['vic-solar'] = mem['vic-solar'] || {};
    if (typeof d.volts !== 'number') return;
    const up = d.pvW > 0 || [3, 4, 5, 7].includes(d.stateCode);
    const stage = VIC_STAGE[d.stateCode] ?? null;
    const ev = step(m, { volts: d.volts, chargeA: d.amps || 0, pvV: up ? d.volts + 5 : 0, stage }, Date.now());
    ev.forEach((k) => announce(k, 'Victron', d.volts));
    save();
  }

  function observe(slot, s) {
    if (slot === 'vic-dcdc') return observeDcdc(s);
    if (slot === 'vic-solar') return observeVicSolar(s);
    if (/-wc$/.test(slot)) return observeBattery(slot, s);
    const mm = /^b(\d)-rd$/.exec(slot);
    if (!mm || !s || s.status !== 'live' || !s.data || !s.data.live) return;
    const m = mem[slot] = mem[slot] || {};
    const r = s.data.live;
    if (stepVolts(m, r.volts, Date.now())) lowVoltsAlarm(`Bank ${mm[1]}`, r.volts);   // the controller's view of its battery
    const ev = step(m, { ...r, stage: s.data.stage ? s.data.stage.code : null }, Date.now());
    ev.forEach((k) => {
      announce(k, mm[1], r.volts);
      // The first float seen: write down the stage number at that moment, to finally confirm it.
      if (k === 'done') try {
        const list = JSON.parse(localStorage.getItem(CHECK) || '[]');
        list.push({ slot, at: Date.now(), volts: r.volts, amps: r.chargeA, stage: s.data.stage ? s.data.stage.code : null, raw: r.raw });
        localStorage.setItem(CHECK, JSON.stringify(list.slice(-20)));
      } catch (e) {}
    });
    save();
  }

  // One line for a bank's controller box, so it's plain what the dings have done or are waiting on.
  function status(slot) {
    const m = mem[slot]; if (!m || !m.lastAt) return 'No readings yet today';
    const t = (x) => new Date(x).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const parts = [];
    // a heads-up from before Dec 9 10:55 has no time saved; 'warned' alone still means it went out
    parts.push(m.warned ? (m.warnedAt ? `Heads-up sent ${t(m.warnedAt)}` : 'Heads-up already sent') : `Heads-up waits for ${HEADS_UP} V while charging`);
    parts.push(m.doneAt && m.done ? `done sent ${t(m.doneAt)}` : m.peaked ? (m.floatSince ? 'settling on float…' : 'been to absorb, done waits for float') : `done waits for absorb (${PEAK} V), then float`);
    if (m.boostAt) parts.push(`in boost ${Math.round((Date.now() - m.boostAt) / 60000)} min so far`);
    else if (m.lastBoost) parts.push(`last boost lasted ${m.lastBoost.min} min (ended ${t(m.lastBoost.at)})`);
    parts.push(`last ${m.lastV.toFixed(2)} V · ${(m.lastA || 0).toFixed(1)} A at ${t(m.lastAt)}, highest today ${(m.maxV || 0).toFixed(2)} V`);
    return parts.join(' · ');
  }

  window.ChargeWatch = { observe, step, stepFull, stepLow, stepVolts, announce, say, status, tone };
})();

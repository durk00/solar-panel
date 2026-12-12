// SOLAR HUB · THE TICKER (Dec 8, 2026).
//
// William, 11:21: the ticker "has like all that information that you really want." A slow line of what
// happened, like an old terminal printout, along the bottom; hover holds it, a tap opens the day's log.
//
// Only what the gear itself reports becomes an event (a false alarm is worse than none), and a reading
// has to move clearly past a line before it counts, so nothing chatters back and forth:
//   batteries    charging / drawn on / resting (2 A in, 1 A out), heavy draw (40 A+), every 10%,
//                protection and switch warnings the battery raises and their clearing, lost / back
//   controllers  started / stopped charging, stage changes, a new high for the day (25% over the last)
//   Victrons     state changes, errors
// The day's events are kept in this browser (localStorage, best effort) so a reload doesn't lose them.
(() => {
  const KEY = 'solarhub_ticker', KEEP_MS = 24 * 3600 * 1000, MAX = 300;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hm = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  let events = [], seen = {}, built = false, opened = false, snaps = {};
  // 11:29, William: "it can even say what batteries made it to absorption." Kept for the day.
  let absorb = { day: '', who: [] };
  try { absorb = JSON.parse(localStorage.getItem(KEY + '_absorb') || '{}'); } catch (e) {}
  if (!absorb || absorb.day !== new Date().toDateString()) absorb = { day: new Date().toDateString(), who: [] };
  const saveAbsorb = () => { try { localStorage.setItem(KEY + '_absorb', JSON.stringify(absorb)); } catch (e) {} };
  function reached(name) {
    if (absorb.day !== new Date().toDateString()) absorb = { day: new Date().toDateString(), who: [] };
    if (!absorb.who.includes(name)) { absorb.who.push(name); saveAbsorb(); }
    add(`${name} reached absorption`);
  }
  // 11:38: energy taken in today, from each controller's own count (Redodo 0x010B Wh; Victron yield), kept with
  // the day so a reload doesn't start from zero. Counted out of the controllers that are set up.
  let todayWh = {};
  try { todayWh = JSON.parse(localStorage.getItem(KEY + '_wh') || '{}'); } catch (e) {}
  function setWh(slot, wh) {
    // 13:53: swapping a battery reboots its controller and its own "today" count restarts at zero. When a count
    // drops mid-day, what it had before is kept (base) and the new count adds on top, so the day isn't lost.
    // Dec 10, 00:47, William: the MONTH counter looked too high. The controllers don't zero their "today"
    // count at midnight; they keep showing yesterday's total until they start a new day at sunup. So right
    // after midnight the new day was handed all of yesterday again. Now, a first reading of the day that just
    // carries on from yesterday's last count (before 10 AM) is set aside as "carry" and only what's added on
    // top counts. When the controller rolls its day over (the count drops), carry goes away.
    const now = new Date(), d = now.toDateString(), was = todayWh[slot];
    const yday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString();
    let base = 0, carry = 0;
    if (was && was.day === d) {
      base = was.base || 0;
      // saved before this fix, in the small hours: that count was yesterday's carried over
      carry = 'carry' in was ? was.carry || 0 : now.getHours() < 10 ? was.wh : 0;
      if (carry && wh < carry - 5) carry = 0;                                   // the controller started its new day
      else if (wh < was.wh - 5) base += Math.max(0, was.wh - carry);           // a swap restarted its count mid-day
    } else if (was && was.day === yday && wh >= was.wh - 5 && now.getHours() < 10) carry = Math.round(wh);
    todayWh[slot] = { wh: Math.round(wh), base, carry, day: d };
    try { localStorage.setItem(KEY + '_wh', JSON.stringify(todayWh)); } catch (e) {}
    if (window.Odo) window.Odo.today(whTotal().wh);   // the month / year / trip counters
    render();
  }
  function whTotal() {
    const d = new Date().toDateString(), got = Object.values(todayWh).filter((x) => x.day === d);
    // a count saved before the fix in the small hours is yesterday's, even for a bank that hasn't answered yet
    const early = new Date().getHours() < 10;
    return { wh: got.reduce((a, x) => a + Math.max(0, x.wh - ('carry' in x ? x.carry || 0 : early ? x.wh : 0)) + (x.base || 0), 0), n: got.length };
  }
  // out of however many controllers are set up (the Victron charge controller counts once it's paired)
  const expected = () => { try { const n = window.Link.records().filter((r) => r.family === 'redodo' || r.slot === 'vic-solar').length; return n || 5; } catch (e) { return 5; } };
  const whText = () => { const t = whTotal(), e = expected(); return t.n ? `${t.wh.toLocaleString()} Wh${t.n < e ? ` (${t.n} of ${e} so far)` : ''}` : ''; };
  // 11:29: one opening line, once both batteries have answered (or after 30 s with what's known)
  const flowWord = (i) => (i.amps >= 2 ? `charging +${Math.round(i.amps * 10) / 10} A` : i.amps <= -2 ? `drawing ${Math.round(-i.amps * 10) / 10} A` : 'resting');
  function openLine(force) {
    if (opened) return;
    const keys = Object.keys(snaps).sort();
    if (!force && keys.length < 2) return;
    opened = true;
    add('Opened' + (whTotal().n ? ` · ${whText()} in today` : '') + (keys.length ? ' · ' + keys.map((k) => `Battery ${k[1]} ${snaps[k].soc}% ${flowWord(snaps[k])}`).join(' · ') : ''));
  }
  setTimeout(() => openLine(true), 30000);
  try { events = JSON.parse(localStorage.getItem(KEY) || '[]').filter((e) => Date.now() - e.t < KEEP_MS); } catch (e) { events = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(events.slice(-MAX))); } catch (e) {} };

  function add(text, warn) {
    events.push({ t: Date.now(), text, warn: !!warn });
    if (events.length > MAX) events = events.slice(-MAX);
    save(); render();
  }
  const nameOf = (slot) => slot === 'vic-solar' ? 'Victron solar' : slot === 'vic-dcdc' ? 'Victron DC-DC' : slot.endsWith('-wc') ? `Battery ${slot[1]}` : `Bank ${slot[1]}`;
  const STAGE = { 0: 'OFF', 1: 'STARTING', 2: 'MPPT', 3: 'EQUALIZE', 4: 'BOOST', 5: 'FLOAT', 6: 'LIMITING' };
  const r1 = (n) => Math.round(n * 10) / 10;
  const today = () => new Date().toDateString();

  /** Called by console.js after each update for a device: compares with what it saw last. */
  function observe(slot, s, api) {
    if (!s) return;
    const me = seen[slot] || (seen[slot] = { first: true }), name = nameOf(slot);
    // connection lost / back (only after it has been heard from)
    if (s.status === 'paused' && !me.paused) { me.paused = true; if (!me.first) add(`${name} monitoring off`); return; }
    if (s.status !== 'paused' && me.paused) { me.paused = false; add(`${name} monitoring on`); }
    const up = s.status === 'live' || (s.at && Date.now() - s.at < (s.staleAfter || 120000));
    if (!me.first && me.up && !up && s.status === 'offline' && slot.endsWith('-wc')) add(`${name} lost its connection`);
    if (!me.first && me.up === false && up && slot.endsWith('-wc')) add(`${name} back`);
    me.up = up;
    const d = s.data; if (!d || s.at === me.at) return;   // nothing new
    me.at = s.at;

    if (slot.endsWith('-wc') && d.info) {
      const i = d.info;
      if (me.first) { snaps[slot] = i; openLine(false); }
      const flow = i.amps >= 2 || (me.flow === 'charging' && i.amps >= 1) ? 'charging' : i.amps <= -2 || (me.flow === 'drawing' && i.amps <= -1) ? 'drawing' : 'resting';
      const w = Math.round(Math.abs(i.volts * i.amps));
      const heavy = i.amps <= -40 || (me.heavy && i.amps <= -30);
      const heavyNow = !me.first && heavy && !me.heavy;
      if (heavyNow) add(`${name} heavy draw ${r1(-i.amps)} A · ${w} W`);   // one line, not "drawing" and "heavy draw"
      else if (!me.first && flow !== me.flow) add(flow === 'charging' ? `${name} charging +${r1(i.amps)} A · ${w} W` : flow === 'drawing' ? `${name} drawing ${r1(-i.amps)} A · ${w} W` : `${name} resting`);
      me.flow = flow; me.heavy = heavy;
      const tens = Math.floor(i.soc / 10);
      if (!me.first && me.tens != null && tens !== me.tens) add(`${name} ${tens > me.tens ? 'up' : 'down'} to ${i.soc}%`);
      me.tens = tens;
      const warns = (api.batteryWarnings(d) || []).join(' · ');
      if (warns !== (me.warns || '')) { if (warns) add(`${name}: ${warns}`, true); else if (!me.first) add(`${name}: warning cleared`); }
      me.warns = warns;
    } else if (slot.endsWith('-rd') && d.live) {
      const l = d.live, on = l.chargeA >= 0.1 || (me.on && l.chargeA >= 0.05);
      const code = d.stage && d.stage.code, stageMoved = !me.first && code != null && me.stage != null && code !== me.stage;
      const onOff = !me.first && on !== me.on;
      // starting or stopping usually comes with OFF -> MPPT or -> OFF: one line, not two
      if (onOff) add(on ? `${name} started charging ${r1(l.chargeA)} A · ${l.chargeW} W` : `${name} stopped charging`);
      else if (stageMoved && code === 4) reached(name);   // BOOST is the Redodo's absorption
      else if (stageMoved && code === 5 && me.stage !== 4) { reached(name); add(`${name} on to FLOAT`); }   // Boost happened between visits
      else if (stageMoved) add(`${name} ${STAGE[me.stage] || me.stage} → ${STAGE[code] || code}`);
      me.on = on;
      if (code != null) me.stage = code;
      if (l.todayWh != null) setWh(slot, l.todayWh);
      if (me.day !== today()) { me.day = today(); me.high = 0; }
      if (l.chargeW >= 50 && l.chargeW >= (me.high || 0) * 1.25) { if (me.high) add(`${name} new high today: ${l.chargeW} W`); me.high = l.chargeW; }
      else if (l.chargeW > (me.high || 0)) me.high = l.chargeW;
    } else if (slot.startsWith('vic-') && d.state) {
      if (slot === 'vic-solar' && d.yieldKWh != null) setWh(slot, d.yieldKWh * 1000);
      if (!me.first && me.state && d.state !== me.state) { if (d.state === 'Absorption' || (d.state === 'Float' && me.state !== 'Absorption')) reached(name); else add(`${name} ${String(me.state).toUpperCase()} → ${String(d.state).toUpperCase()}`); }
      me.state = d.state;
      if (d.error && d.error !== me.err) add(`${name} reports error ${d.error}`, true);
      me.err = d.error;
    }
    me.first = false;
  }

  // ---- drawing ----
  function build() {
    const host = $('ticker'); if (!host) return;
    host.innerHTML = '<div class="tk-window" title="Tap for today’s log"><div class="tk-track"></div></div>';
    host.addEventListener('click', openLog);
    built = true;
  }
  let lastHtml = '';
  function render() {
    if (!built) build();
    const track = document.querySelector('#ticker .tk-track'); if (!track) return;
    const recent = events.slice(-14).reverse();
    const wt = whText();
    const tally = (wt ? `<span class="tk-item tk-tally">TAKEN IN TODAY: ${esc(wt)}</span><span class="tk-sep">·</span>` : '') + `<span class="tk-item tk-tally">ABSORPTION TODAY: ${absorb.who.length ? esc(absorb.who.join(' · ')) : 'none yet'}</span><span class="tk-sep">·</span>`;
    const items = tally + (recent.length ? recent.map((e) => `<span class="tk-item${e.warn ? ' tk-warn' : ''}"><i>${hm(e.t)}</i> ${esc(e.text)}</span>`).join('<span class="tk-sep">·</span>')
      : '<span class="tk-item"><i>—</i> Waiting for the first readings…</span>');
    const html = items + '<span class="tk-sep">·</span>';
    if (html === lastHtml) return;
    lastHtml = html;
    track.innerHTML = html + html;   // twice, so the loop is seamless
    const w = track.scrollWidth / 2;
    track.style.animationDuration = Math.max(20, w / 38) + 's';   // ~38 px a second
  }
  function openLog() {
    let box = $('tickerLog');
    if (!box) { box = document.createElement('dialog'); box.id = 'tickerLog'; document.body.appendChild(box); box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-close]')) box.close(); }); }
    const list = events.slice().reverse();
    box.innerHTML = `<h3>TODAY’S LOG</h3><p class="help" style="margin:0 0 8px">${whText() ? `Taken in today: ${esc(whText())} · ` : ''}Absorption today: ${absorb.who.length ? esc(absorb.who.join(', ')) : 'none yet'}</p><div class="tk-log">${list.length ? list.map((e) => `<div class="${e.warn ? 'tk-warn' : ''}"><i>${hm(e.t)}</i>${esc(e.text)}</div>`).join('') : '<p class="help">Nothing logged yet today.</p>'}</div><p style="margin-top:12px"><button type="button" data-close>CLOSE</button></p>`;
    box.showModal();
  }

  function demo() {
    const now = Date.now(), m = 60000;
    events = [
      [-95, 'Bank 2 started charging 0.6 A · 7 W'], [-80, 'Battery 1 charging +2.1 A · 28 W'], [-58, 'Battery 1 heavy draw 83.3 A · 1086 W'],
      [-56, 'Battery 1 charging +11.6 A · 156 W'], [-41, 'Bank 2 new high today: 304 W'], [-30, 'Battery 5 up to 60%'], [-12, 'Bank 3 reached absorption'],
    ].map(([dt, text]) => ({ t: now + dt * m, text, warn: false }));
    absorb = { day: new Date().toDateString(), who: ['Bank 3'] };
    render();
  }

  document.addEventListener('DOMContentLoaded', () => { if (/[?&]demo=1/.test(location.search)) demo(); else render(); });
  window.Ticker = { observe, add, render };
})();

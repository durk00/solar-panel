// SOLAR PANEL · WEATHER WARNINGS (Dec 9, 2026).
//
// William: when the Weather Service puts out a major alert for here, let it come down on the page,
// and a tap shows what it says. Major only: Warnings, plus anything the NWS rates Severe or Extreme.
// Advisories, watches and statements stay off (false alarms are worse than misses). Checks every
// 10 minutes with internet; an alert stays up until the NWS says it ends, even if the internet drops.
(() => {
  const here = () => (window.Place ? window.Place.get() : { lat: 40.85, lon: -77.69 });   // place.js
  const KEY = 'solarhub_alerts', EVERY = 10 * 60000;
  let saved = []; try { saved = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} };
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // 19:42, William: an X on the left of the banner to get rid of it for good; the rest of the banner still
  // opens the full warning. Dismissed warnings are remembered by their NWS id, so a NEW warning still shows.
  const bar = document.createElement('div');
  bar.id = 'wxalert'; bar.className = 'wxalert'; bar.hidden = true; bar.setAttribute('role', 'alert');
  const GONE = 'solarhub_alerts_dismissed';
  let gone = []; try { gone = JSON.parse(localStorage.getItem(GONE) || '[]'); } catch (e) {}
  document.body.appendChild(bar);
  // Dec 9, 19:38, William: a tap on the banner opens a full page like the forecast page, with just what
  // the warning says, and Back at the top and bottom (nothing to swipe away).
  const box = document.createElement('div');
  box.id = 'wxalertPage'; box.className = 'wxalert-page'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Weather alert');
  document.body.appendChild(box);
  const st = document.createElement('style');
  st.textContent = `
  .wxalert-page { position: fixed; inset: 0; z-index: 8; display: none; background: #0f151c; color: #e8eef4; overflow-y: auto;
    font: 500 16px/1.5 ui-monospace, Menlo, monospace; letter-spacing: 0.03em; padding: 28px 20px 48px; }
  .wxalert-page.show { display: block; }
  .wxalert-page .wrap { max-width: 1100px; margin: 0 auto; }
  .wxalert-page .back { margin-bottom: 14px; padding: 10px 16px; border-radius: 10px; border: 2px solid #ffb84a; background: #1e2a37; color: #ffb84a; font: 700 15px ui-monospace, monospace; cursor: pointer; }
  .wxalert-page .back-bottom { margin: 18px 0 0; }
  .wxalert-page h1 { color: #ffb84a; font-size: 22px; font-weight: 800; letter-spacing: 0.08em; margin: 0 0 4px; }
  .wxalert-page p.sub { color: #93a4b4; font-size: 13px; margin: 0 0 16px; }
  .wxalert-page .one { margin-bottom: 14px; border-radius: 12px; background: #151c25; border: 2px solid #e8eef4; overflow: hidden; }
  .wxalert-page .one h2 { margin: 0; padding: 12px 16px; font-size: 19px; letter-spacing: 0.08em; color: #ffb84a; border-bottom: 2px solid #26303b; }
  .wxalert-page .one h2 .wx-ico { margin-right: 8px; }
  .wxalert-page .meta { color: #93a4b4; font-size: 13px; padding: 10px 16px 0; margin: 0; }
  .wxalert-page .body { padding: 6px 16px 14px; }
  .wxalert-page .body p { margin: 10px 0; }
  .wxalert-page .text { white-space: pre-wrap; }
  .wxalert-page .todo { border-top: 2px solid #26303b; padding-top: 10px; }
  .wxalert-page .todo b { color: #ffb84a; letter-spacing: 0.08em; }
  .wxalert-page .note { color: #93a4b4; font-size: 12px; margin-top: 14px; }`;
  document.head.appendChild(st);

  const major = (p) => /warning/i.test(p.event || '') || p.severity === 'Severe' || p.severity === 'Extreme';
  const ends = (a) => Date.parse(a.ends || a.expires || '') || 0;
  const live = () => saved.filter((a) => (!ends(a) || ends(a) > Date.now()) && !gone.includes(a.id));
  const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  async function check() {
    if (!navigator.onLine) return render();
    try {
      const r = await fetch(`https://api.weather.gov/alerts/active?point=${here().lat},${here().lon}`, { headers: { Accept: 'application/geo+json' } });
      if (!r.ok) return render();
      const j = await r.json();
      saved = (j.features || []).map((f) => f.properties || {}).filter(major).map((p) => ({
        id: p.id, event: p.event, severity: p.severity, headline: p.headline, description: p.description,
        instruction: p.instruction, sender: p.senderName, onset: p.onset || p.effective, ends: p.ends || p.expires, area: p.areaDesc,
      }));
      save();
      speak();
    } catch (e) {}
    render();
  }

  // 16:28, William: weather warnings get a chime and a voice too, like the charge and settings alerts.
  // Each warning is announced once (remembered by its NWS id), with SOUND on. Its chime is its own:
  // four notes, low-high-low-high, so it can't be mistaken for a battery alert.
  const SAID = 'solarhub_alerts_said';
  function speak(list) {
    let said = []; try { said = JSON.parse(localStorage.getItem(SAID) || '[]'); } catch (e) {}
    const fresh = (list || live()).filter((x) => x.id && !said.includes(x.id));
    if (!fresh.length) return;
    let sound = false; try { sound = localStorage.getItem('solarpanel_sound') === 'on'; } catch (e) {}
    if (!list) { said = said.concat(fresh.map((x) => x.id)).slice(-50); try { localStorage.setItem(SAID, JSON.stringify(said)); } catch (e) {} }
    if (!sound || !window.ChargeWatch) return;
    if (window.ChargeWatch.tone) window.ChargeWatch.tone([[0, 660], [0.25, 990], [0.5, 660], [0.75, 990]]);
    const spoken = (t) => new Date(t).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' }).replace(':00', '');
    window.ChargeWatch.say('Weather warning. ' + fresh.map((x) => `${String(x.event).replace(/^SAMPLE · /, 'Sample. ')}${ends(x) ? `, until ${spoken(ends(x))}` : ''}`).join('. Also, ') + '. Tap the banner for details.');
  }

  function render() {
    const a = live();
    if (!a.length) { bar.hidden = true; document.body.classList.remove('has-wxalert'); return; }
    const first = a[0], more = a.length > 1 ? ` · +${a.length - 1} more` : '';
    const html = `<button type="button" class="wx-x" aria-label="Dismiss this warning" title="Dismiss">✕</button><button type="button" class="wx-open"><span class="wx-ico" aria-hidden="true">⚠</span><b>${esc(String(first.event).toUpperCase())}</b>${ends(first) ? `<span>until ${esc(when(ends(first)))}</span>` : ''}<span class="wx-tap">${esc(more)} · tap for details</span></button>`;
    if (bar.innerHTML !== html) bar.innerHTML = html;
    bar.hidden = false; document.body.classList.add('has-wxalert');
  }

  function open() {
    const a = live(); if (!a.length) return;
    const back = (cls) => `<button type="button" class="back${cls}" data-close aria-label="Back to Solar Hub">← Back</button>`;
    box.innerHTML = `<div class="wrap">${back('')}<h1>WEATHER ALERT${a.length > 1 ? 'S' : ''}</h1><p class="sub">NOAA · ${esc(String(here().name || '').toUpperCase())}</p>` +
      a.map((x) => `<section class="one">
        <h2><span class="wx-ico" aria-hidden="true">⚠</span>${esc(String(x.event).toUpperCase())}</h2>
        <p class="meta">${x.onset ? 'From ' + esc(when(x.onset)) : ''}${ends(x) ? ' · until ' + esc(when(ends(x))) : ''}${x.sender ? ' · ' + esc(x.sender) : ''}</p>
        <div class="body">
          ${x.headline ? `<p><b>${esc(x.headline)}</b></p>` : ''}
          ${x.description ? `<p class="text">${esc(x.description)}</p>` : ''}
          ${x.instruction ? `<p class="text todo"><b>WHAT TO DO</b><br>${esc(x.instruction)}</p>` : ''}
        </div>
      </section>`).join('') +
      `<p class="note">From the National Weather Service. Warnings and severe alerts only; it goes away by itself when the alert ends.</p>${back(' back-bottom')}</div>`;
    box.classList.add('show'); box.scrollTop = 0;
  }
  const close = () => box.classList.remove('show');
  bar.addEventListener('click', (e) => {
    if (e.target.closest('.wx-x')) {
      // dismissing hides every warning showing right now (the banner shows the first, "+N more" the rest)
      live().forEach((x) => { if (x.id && !gone.includes(x.id)) gone.push(x.id); });
      if (/[?&]alertdemo=1/.test(location.search)) { bar.hidden = true; return; }
      gone = gone.slice(-50); try { localStorage.setItem(GONE, JSON.stringify(gone)); } catch (err) {}
      return render();
    }
    if (e.target.closest('.wx-open')) open();
  });
  box.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('show')) close(); });

  if (window.Place) window.Place.on(() => { saved = []; save(); render(); check(); });
  // 16:01, William wanted to see what an alert looks like: ?alertdemo=1 shows a made-up one, marked SAMPLE,
  // never saved and never checked against the Weather Service.
  if (/[?&]alertdemo=1/.test(location.search)) {
    gone = [];   // the sample can be dismissed, but it never stays dismissed (nothing about it is saved)
    saved = [{ id: 'sample', event: 'SAMPLE · Winter Storm Warning', severity: 'Severe',
      headline: 'SAMPLE ONLY, not a real alert: Winter Storm Warning until Friday 7 PM',
      description: '* WHAT...Heavy snow. Total snow accumulations of 8 to 12 inches.\n\n* WHERE...Centre County.\n\n* WHEN...From 7 AM Thursday to 7 PM Friday.\n\n* IMPACTS...Travel could be very difficult.',
      instruction: 'This is a sample so you can see the layout. Real alerts come from the National Weather Service.',
      sender: 'Solar Hub sample', onset: new Date(Date.now() + 3600e3).toISOString(), ends: new Date(Date.now() + 50 * 3600e3).toISOString() }];
    render(); setTimeout(() => speak(saved), 1500); return;   // the sample speaks once per load (never remembered)
  }
  render();
  check();
  setInterval(check, EVERY);
  setInterval(render, 60000);                      // drops an alert the minute it ends
  window.addEventListener('online', check);
  window.WxAlerts = { check, major };
})();

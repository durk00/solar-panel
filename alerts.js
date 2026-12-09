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

  const bar = document.createElement('button');
  bar.type = 'button'; bar.id = 'wxalert'; bar.className = 'wxalert'; bar.hidden = true;
  document.body.appendChild(bar);
  const box = document.createElement('dialog');
  box.id = 'wxalertBox'; box.className = 'wxbox';
  document.body.appendChild(box);

  const major = (p) => /warning/i.test(p.event || '') || p.severity === 'Severe' || p.severity === 'Extreme';
  const ends = (a) => Date.parse(a.ends || a.expires || '') || 0;
  const live = () => saved.filter((a) => !ends(a) || ends(a) > Date.now());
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
    } catch (e) {}
    render();
  }

  function render() {
    const a = live();
    if (!a.length) { bar.hidden = true; document.body.classList.remove('has-wxalert'); return; }
    const first = a[0], more = a.length > 1 ? ` · +${a.length - 1} more` : '';
    const html = `<span class="wx-ico" aria-hidden="true">⚠</span><b>${esc(String(first.event).toUpperCase())}</b>${ends(first) ? `<span>until ${esc(when(ends(first)))}</span>` : ''}<span class="wx-tap">${esc(more)} · tap for details</span>`;
    if (bar.innerHTML !== html) bar.innerHTML = html;
    bar.hidden = false; document.body.classList.add('has-wxalert');
  }

  function open() {
    const a = live(); if (!a.length) return;
    box.innerHTML = `<h3>WEATHER ALERTS</h3>` + a.map((x) => `<section class="wx-one">
      <h4>${esc(x.event)}</h4>
      <p class="wx-meta">${x.onset ? 'From ' + esc(when(x.onset)) : ''}${ends(x) ? ' · until ' + esc(when(ends(x))) : ''}${x.sender ? ' · ' + esc(x.sender) : ''}</p>
      ${x.headline ? `<p><b>${esc(x.headline)}</b></p>` : ''}
      ${x.description ? `<p class="wx-text">${esc(x.description)}</p>` : ''}
      ${x.instruction ? `<p class="wx-text"><b>What to do:</b> ${esc(x.instruction)}</p>` : ''}
    </section>`).join('') + `<p class="help">For ${esc(here().name)}, from the National Weather Service. Warnings and severe alerts only.</p><button type="button" data-close>CLOSE</button>`;
    box.showModal();
  }
  bar.addEventListener('click', open);
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-close]')) box.close(); });

  if (window.Place) window.Place.on(() => { saved = []; save(); render(); check(); });
  // 16:01, William wanted to see what an alert looks like: ?alertdemo=1 shows a made-up one, marked SAMPLE,
  // never saved and never checked against the Weather Service.
  if (/[?&]alertdemo=1/.test(location.search)) {
    saved = [{ id: 'sample', event: 'SAMPLE · Winter Storm Warning', severity: 'Severe',
      headline: 'SAMPLE ONLY, not a real alert: Winter Storm Warning until Friday 7 PM',
      description: '* WHAT...Heavy snow. Total snow accumulations of 8 to 12 inches.\n\n* WHERE...Centre County.\n\n* WHEN...From 7 AM Thursday to 7 PM Friday.\n\n* IMPACTS...Travel could be very difficult.',
      instruction: 'This is a sample so you can see the layout. Real alerts come from the National Weather Service.',
      sender: 'Solar Hub sample', onset: new Date(Date.now() + 3600e3).toISOString(), ends: new Date(Date.now() + 50 * 3600e3).toISOString() }];
    render(); return;
  }
  render();
  check();
  setInterval(check, EVERY);
  setInterval(render, 60000);                      // drops an alert the minute it ends
  window.addEventListener('online', check);
  window.WxAlerts = { check, major };
})();

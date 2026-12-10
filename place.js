// SOLAR PANEL · WHERE THIS PAGE IS (Dec 9, 2026).
//
// William: someone else should be able to use their own location, even just a ZIP code, without it
// being a lot to deal with when they're just checking the app out. So it's one line in INFO: the
// sun arc, the cloud cover and the weather warnings are for <place> · CHANGE. A ZIP code, or "use my
// location" (Chrome asks once). Saved on this device. Until someone changes it: Centre Hall, PA.
(() => {
  const KEY = 'solarhub_place';
  const HOME = { lat: 40.85, lon: -77.69, name: 'Centre Hall, PA' };
  let place = HOME; try { place = JSON.parse(localStorage.getItem(KEY)) || HOME; } catch (e) {}
  const subs = [];
  const get = () => place;
  function set(p) {
    place = { lat: Math.round(p.lat * 10000) / 10000, lon: Math.round(p.lon * 10000) / 10000, name: p.name || 'Your location' };
    try { localStorage.setItem(KEY, JSON.stringify(place)); } catch (e) {}
    subs.forEach((f) => { try { f(place); } catch (e) {} });
    paint();
  }
  window.Place = { get, set, on: (f) => subs.push(f) };

  // ---- the line in INFO ----
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let ui = null, open = false, msg = '', geoState = '';
  try { navigator.permissions.query({ name: 'geolocation' }).then((st) => { geoState = st.state; st.onchange = () => { geoState = st.state; paint(); }; paint(); }); } catch (e) {}
  // 20:09, William: show the little upside-down-teardrop location pin Chrome puts at the top of the window
  const PIN = '<svg class="pl-pin" viewBox="0 0 24 24" width="15" height="15" aria-label="location pin"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>';
  function paint() {
    if (!ui) return;
    ui.innerHTML = `<span class="pl-line">Sun and weather for <b>${esc(place.name)}</b></span> <button type="button" class="pl-change">${open ? 'CANCEL' : 'CHANGE'}</button>` +
      (open ? `<span class="pl-form"><input class="pl-zip" inputmode="numeric" maxlength="5" placeholder="ZIP code" aria-label="ZIP code"><button type="button" class="pl-set">SET</button><button type="button" class="pl-geo">${PIN}USE MY LOCATION</button></span>` : '') +
      // 20:25, William: the pin, in amber, right with CHANGE, and a few words on where to click. Gone once location is allowed.
      (open && geoState !== 'granted' ? `<span class="pl-hint">${PIN}<span>For USE MY LOCATION: click this pin at the top right of the window and choose Allow.</span></span>` : '') +
      (msg ? `<span class="pl-msg">${esc(msg).replace('[PIN]', PIN)}</span>` : '');
    if (open) { const z = ui.querySelector('.pl-zip'); if (z) z.focus(); }
  }
  async function byZip(zip) {
    if (!/^\d{5}$/.test(zip)) { msg = 'A 5-digit US ZIP code, please.'; return paint(); }
    msg = 'Looking it up…'; paint();
    try {
      const r = await fetch(`https://api.zippopotam.us/us/${zip}`);
      if (!r.ok) throw new Error('not found');
      const j = await r.json(), p = j.places && j.places[0];
      if (!p) throw new Error('not found');
      open = false; msg = '';
      set({ lat: +p.latitude, lon: +p.longitude, name: `${p['place name']}, ${p['state abbreviation']}` });
    } catch (e) { msg = navigator.onLine ? 'Couldn’t find that ZIP. Try USE MY LOCATION.' : 'Needs internet to look a ZIP up.'; paint(); }
  }
  async function byGeo() {
    if (!navigator.geolocation) { msg = 'This browser can’t share its location.'; return paint(); }
    // 20:05, William: the tap should bring up Chrome's Allow box. It does, unless the answer was already
    // "Block" (then Chrome stays quiet for good, and only its settings can undo it). Say that up front.
    try {
      const st = navigator.permissions && await navigator.permissions.query({ name: 'geolocation' });
      if (st && st.state === 'denied') {
        msg = 'Chrome is set to Block location for Solar Hub, so it won’t ask. Click the location pin [PIN] at the top right of this window, next to the ⋮, and choose Allow (or ⋮ → App info → Location → Allow). Then tap again. Or use a ZIP.';
        return paint();
      }
    } catch (e) {}
    msg = 'Asking Chrome for your location…'; paint();
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = pos.coords.latitude, lon = pos.coords.longitude;
      let name = `Your location (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
      try {   // the Weather Service knows the nearest town
        const j = await (await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { Accept: 'application/geo+json' } })).json();
        const rl = j && j.properties && j.properties.relativeLocation && j.properties.relativeLocation.properties;
        if (rl && rl.city) name = `near ${rl.city}, ${rl.state}`;
      } catch (e) {}
      open = false; msg = ''; set({ lat, lon, name });
    }, (err) => {
      // Dec 9, 20:03, William: "use my location doesn't work". Say which of the three ways it failed.
      msg = err && err.code === 1
        ? 'Location is blocked. In ChromeOS Settings → Privacy and security → Location access, turn it on (and allow it for this page), or use a ZIP.'
        : err && err.code === 3
          ? 'The Chromebook took too long to find itself. Try again, or use a ZIP.'
          : 'The Chromebook couldn’t work out where it is (it needs Wi-Fi on for that). A ZIP code works too.';
      paint();
    }, { timeout: 25000, maximumAge: 3600000, enableHighAccuracy: false });
  }
  function mount() {
    const tools = document.querySelector('.railinfo .ri-tools');
    if (!tools || ui) return;
    ui = document.createElement('p'); ui.className = 'ri-place';
    tools.insertAdjacentElement('afterend', ui);
    ui.addEventListener('click', (e) => {
      e.stopPropagation();   // the redraw detaches the clicked button, which INFO's click-elsewhere rule would take as outside
      if (e.target.closest('.pl-change')) { open = !open; msg = ''; paint(); }
      else if (e.target.closest('.pl-set')) byZip(ui.querySelector('.pl-zip').value.trim());
      else if (e.target.closest('.pl-geo')) byGeo();
    });
    ui.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.pl-zip')) byZip(e.target.value.trim()); });
    paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();

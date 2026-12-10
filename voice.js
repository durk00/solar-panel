// SOLAR HUB · PICK THE VOICE (Dec 9, 2026).
//
// William, 21:49: like g and Lyra, a small VOICE button in the side rail under INFO that opens the
// same way INFO does. Tap a voice to hear it; that's the one the dings use from then on. Saved on this
// device. Until someone picks: Chrome OS US English 6 (chargewatch.js falls back to it).
(() => {
  const KEY = 'solarhub_voice', DEFAULT = /chrome ?os us english 6\b/i;
  const info = document.querySelector('.railinfo');
  if (!info || !('speechSynthesis' in window) || document.querySelector('.railvoice')) return;
  const box = document.createElement('details');
  box.className = 'railinfo railvoice';
  box.innerHTML = '<summary>VOICE</summary><p class="rv-note">Tap a voice to hear it. The dings use the one you pick.</p><div class="rv-list" role="radiogroup" aria-label="Voice"></div>';
  info.insertAdjacentElement('afterend', box);
  const list = box.querySelector('.rv-list');
  const saved = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function voices() {
    const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
    return vs.sort((a, b) => (/US/i.test(b.lang) - /US/i.test(a.lang)) || a.name.localeCompare(b.name));
  }
  function current(vs) { const s = saved(); return (s && vs.find((v) => v.name === s)) || vs.find((v) => DEFAULT.test(v.name)) || vs.find((v) => /^en[-_]US/i.test(v.lang)) || vs[0]; }
  function paint() {
    const vs = voices(), cur = current(vs);
    list.innerHTML = vs.length ? vs.map((v) => `<button type="button" role="radio" aria-checked="${v === cur}" class="rv-v${v === cur ? ' on' : ''}" data-name="${esc(v.name)}">${esc(v.name.replace(/^Chrome ?OS /i, ''))}</button>`).join('')
      : '<p class="rv-note">No voices yet. Chrome loads them in a moment.</p>';
  }
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.rv-v'); if (!b) return;
    try { localStorage.setItem(KEY, b.dataset.name); } catch (err) {}
    paint();
    const v = speechSynthesis.getVoices().find((x) => x.name === b.dataset.name);
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance('Bank 1 is getting close to full.'); u.rate = 0.95; if (v) { u.voice = v; u.lang = v.lang; } speechSynthesis.speak(u); } catch (err) {}
  });
  // one open at a time, and a click elsewhere closes it, like INFO
  box.addEventListener('toggle', () => { if (box.open) { info.open = false; paint(); } });
  info.addEventListener('toggle', () => { if (info.open) box.open = false; });
  box.addEventListener('click', (e) => e.stopPropagation());   // the redraw detaches the tapped button, which would read as a click elsewhere
  document.addEventListener('click', () => { if (box.open) box.open = false; });
  try { speechSynthesis.addEventListener('voiceschanged', () => { if (box.open) paint(); }); speechSynthesis.getVoices(); } catch (e) {}
})();

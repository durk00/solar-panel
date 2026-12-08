// SOLAR PANEL · EXPLORER: TRY THE ANKER C1000 (Dec 8, 2026).
// One button: pick the C1000, do the handshake (anker.js, read only), print every step and the
// first reading, then let go. Close the Anker app on the phone first.
(() => {
  const btn = document.getElementById('anker'), logEl = document.getElementById('log');
  if (!btn || !window.Anker) return;
  const stamp = () => new Date().toLocaleTimeString([], { hour12: false });
  const log = (t, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = t; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight; };
  btn.addEventListener('click', async () => {
    let dev;
    try {
      dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [Anker.SVC] }, { namePrefix: 'Anker' }, { namePrefix: 'SOLIX' }], optionalServices: [Anker.SVC] });
    } catch (e) { log(`No device picked: ${e.message}`, 'bad'); return; }
    btn.disabled = true; btn.textContent = 'Reading the Anker… wait';
    log(''); log(`===== ${stamp()} · ANKER: ${dev.name || '(no name)'} =====`, 'head');
    try {
      const r = await Anker.read(dev, { log: (t) => log(`  ${stamp()} ${t}`), confirm: () => log('  >>> Press the IoT button on the C1000 now <<<', 'bad') });
      log(`  BATTERY ${r.battery}% · EXPANSION ${r.expansion}% (${r.expansions} attached) · IN ${r.inW} W (solar ${r.solarW}, wall ${r.acInW}) · OUT ${r.outW} W · ${r.tempC} °C · handshake: ${r.outer}`, 'head');
      log(`  raw: ${r.raw}`, 'dim');
    } catch (e) { log(`  No reading: ${e.message}`, 'bad'); }
    btn.disabled = false; btn.textContent = 'Try the Anker C1000';
  });
})();

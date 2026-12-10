// SOLAR HUB · CONTROLLER SETTINGS, READ ONLY (Dec 10, 2026).
//
// William, 13:37: "when you click on one of the Redodo charge controllers... is there any way to get into the
// settings?" Shown, never changed: link.js only ever sends read requests (Protocols.isReadOnly), and nothing
// here writes. The settings block (0xE000, 32 words) is read at most every 12 hours per controller.
//
// The layout below is the SRNE/Renogy one these controllers share for their live block. It is NOT confirmed on
// Redodo yet: William's Redodo app (Dec 10) shows equalize 14.6, boost 14.4, float 13.6, boost
// reconnect 12.9, over-discharge reconnect 12.0 / disconnect 11.9 V, equalize 60 min, boost 30 min,
// interval 0 days, temp comp -3 mV/2V/°C. Until a reading lines up with those, every row says so.
(() => {
  const V = (w) => (w / 10).toFixed(1) + ' V';
  const TYPES = { 0: 'USER', 1: 'Flooded', 2: 'Sealed', 3: 'Gel', 4: 'Lithium', 5: 'USER' };
  // [word index from 0xE000, label as the Redodo app words it, how to show it]
  const MAP = [
    [3, 'System Voltage', (w) => `${w >> 8 || w & 255}V`],
    [4, 'Battery Type', (w) => TYPES[w] || `code ${w}`],
    [7, 'Equalize Charge Voltage', V],
    [8, 'Boost Charge Voltage', V],
    [9, 'Float Charge Voltage', V],
    [10, 'Boost Charge Reconnect Voltage', V],
    [11, 'Over Discharge Reconnect Voltage', V],
    [13, 'Over Discharge Disconnect Voltage', V],
    [17, 'Equalize Charge Duration', (w) => `${w} mins`],
    [18, 'Boost Charge Time', (w) => `${w} mins`],
    [19, 'Equalize Charge Interval', (w) => `${w} Days`],
    [20, 'Temperature Compensation', (w) => `-${w} mV/2V/°C`],
  ];
  // The layout counts as matched only when the three charge voltages all land in a sane 12 V range in order
  // (equalize ≥ boost > float, all 12.0-16.0 V). Anything else: show raw words only, no guessed numbers.
  const sane = (w) => w && w.length > 20 && [w[7], w[8], w[9]].every((x) => x >= 120 && x <= 160) && w[7] >= w[8] && w[8] > w[9];
  function html(set, rows) {
    const head = (t) => `<h3 style="font-size:12px;color:var(--dim);margin-top:14px">${t}</h3>`;
    if (!set || !set.w) return head('SETTINGS · READ ONLY') + '<p class="help">Not read yet. It’s read once on this controller’s next turn, then every 12 hours.</p>';
    const raw = ['Raw words (0xE000…)', `<span style="font-weight:500">${set.w.map((x) => x.toString(16).padStart(4, '0')).join(' ')}</span>`];
    const when = new Date(set.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    if (!sane(set.w)) return head(`SETTINGS · READ ONLY · read ${when}`) + '<p class="help">These didn’t line up with the expected layout, so no numbers are shown. The raw words below will pin it down.</p>' + rows([raw]);
    return head(`SETTINGS · READ ONLY · read ${when}`) +
      '<p class="help">Being checked against the Redodo app. Change settings in the Redodo app; this page never writes to the controller.</p>' +
      rows(MAP.map(([i, label, fmt]) => [label, set.w[i] == null ? '—' : fmt(set.w[i])]).concat([raw]));
  }
  window.RdSettings = { html };
})();

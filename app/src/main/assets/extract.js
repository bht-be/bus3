(function () {
  try {
    var m = document.querySelector('#map');
    if (!m) return JSON.stringify({ err: 'carte introuvable dans la page source' });
    var buses = [].map.call(document.querySelectorAll('#buses .bus'), function (g) {
      var s = g.getAttribute('style') || '', tr = g.getAttribute('transform') || '';
      var t = /translate\(\s*(-?[\d.]+)(?:px)?[\s,]+(-?[\d.]+)/.exec(s) || /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(tr);
      if (!t) return null;
      var tx = g.querySelector('.bus-l') || g.querySelector('text');
      var lbl = tx ? tx.textContent.trim() : 'x';
      var c = g.querySelector('circle');
      return { l: lbl ? (g.getAttribute('data-l') || '') : '', x: +t[1], y: +t[2], fill: c ? c.getAttribute('fill') : null };
    }).filter(Boolean);
    var deps = [].map.call(document.querySelectorAll('#deps .dep'), function (d) {
      var ch = d.querySelector('.chip');
      if (!ch) return null;
      var tt = ((d.querySelector('.t') || {}).textContent || '').trim();
      var mm = /approche/i.test(tt) ? 0 : +((/(\d+)\s*min/.exec(tt) || [0, 999])[1]);
      return { l: ch.textContent.trim(), to: ((d.querySelector('.to') || {}).textContent || '').trim(), t: tt, m: mm };
    }).filter(Boolean);
    var out = { buses: buses, deps: deps, t: Date.now() };
    if (window.__needMap && m.querySelectorAll('.rt').length) {
      var c2 = m.cloneNode(true);
      var b = c2.querySelector('#buses');
      if (b) b.parentNode.removeChild(b);
      out.map = c2.innerHTML;
    }
    return JSON.stringify(out);
  } catch (e) {
    return JSON.stringify({ err: String(e) });
  }
})();

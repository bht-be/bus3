(function () {
  try {
    var m = document.querySelector('#map');
    if (!m) return JSON.stringify({ err: 'carte introuvable dans la page source' });
    function findId(g, at) {                       // numéro du bus (ex. 63207) : attributs, <title>, textes...
      var pri = [], oth = [];
      Object.keys(at).forEach(function (k) { (/id|bus|num|veh|immat|plate|matric/i.test(k) ? pri : oth).push(String(at[k])); });
      var tt = [].map.call(g.querySelectorAll('title,desc'), function (e) { return e.textContent; });
      var tx = [].map.call(g.querySelectorAll('text'), function (e) { return e.textContent; });
      var all = pri.concat(tt, oth, tx, [g.getAttribute('aria-label') || '']);
      for (var i = 0; i < all.length; i++) { var m = /\d{4,}/.exec(all[i]); if (m) return m[0]; }
      for (var j = 0; j < pri.length; j++) if (pri[j]) return pri[j];
      return '';
    }
    var buses = [].map.call(document.querySelectorAll('#buses .bus'), function (g) {
      var s = g.getAttribute('style') || '', tr = g.getAttribute('transform') || '';
      var t = /translate\(\s*(-?[\d.]+)(?:px)?[\s,]+(-?[\d.]+)/.exec(s) || /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(tr);
      if (!t) return null;
      var tx = g.querySelector('.bus-l') || g.querySelector('text');
      var lbl = tx ? tx.textContent.trim() : 'x';
      var c = g.querySelector('circle');
      var at = {};
      [].forEach.call(g.attributes, function (a) { if (a.name !== 'style' && a.name !== 'transform' && a.name !== 'class' && a.name !== 'data-l') at[a.name] = a.value; });
      var id = findId(g, at);
      return { l: lbl ? (g.getAttribute('data-l') || '') : '', id: String(id), at: at, x: +t[1], y: +t[2], fill: c ? c.getAttribute('fill') : null };
    }).filter(Boolean);
    var deps = [].map.call(document.querySelectorAll('#deps .dep'), function (d) {
      var ch = d.querySelector('.chip');
      if (!ch) return null;
      var tt = ((d.querySelector('.t') || {}).textContent || '').trim();
      var mm = /approche/i.test(tt) ? 0 : +((/(\d+)\s*min/.exec(tt) || [0, 999])[1]);
      return { l: ch.textContent.trim(), to: ((d.querySelector('.to') || {}).textContent || '').trim(), t: tt, m: mm };
    }).filter(Boolean);
    var b0 = document.querySelector('#buses .bus');
    var out = { buses: buses, deps: deps, t: Date.now(), battrs: buses.length ? buses[0].at : null,
      bhtml: b0 ? b0.outerHTML.slice(0, 700) : null,
      bids: buses.filter(function (x) { return x.id; }).length,
      bnum: ((document.body && document.body.innerText || '').match(/bus\s*n?°?\s*\d{4,}/ig) || []).slice(0, 3) };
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

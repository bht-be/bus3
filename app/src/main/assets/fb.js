(function () {
  if (!window.firebase) return;
  firebase.initializeApp({ apiKey: "AIzaSyA-C6lMQBdtTE8h4hNHQz28NStDuG9g4Yg", authDomain: "bus-4e535.firebaseapp.com", projectId: "bus-4e535",
    storageBucket: "bus-4e535.firebasestorage.app", messagingSenderId: "975708501114", appId: "1:975708501114:web:3a36c22683b97150b277c3" });
  const db = firebase.firestore();
  db.enablePersistence().catch(() => {});            // sans internet : les écritures attendent
  let uid = null, me = null, err = '', lastCall = 0, lastSnap = 0;
  const seen = {}, empty = {};
  let trips = [], cutUntil = 0;
  let lost = {}; try { lost = JSON.parse(localStorage.getItem('fb-lost') || '{}'); } catch (e) {}
  const fail = e => { err = e.code || String(e); };
  const day = () => new Date().toLocaleDateString('en-CA');
  const add = (col, o) => me && me.collection(col).add(Object.assign({ t: Date.now(), d: day() }, o)).catch(fail);

  firebase.auth().onAuthStateChanged(u => {
    if (!u) return firebase.auth().signInAnonymously().catch(fail);
    uid = u.uid; me = db.collection('rec').doc(uid);
    db.doc('public/stops').onSnapshot(s => { const x = s.data(); if (x && window.__applyStops) window.__applyStops(x.stops || {}); }, fail);
  });

  function allStops() {
    const r = [];
    document.querySelectorAll('.pl[aria-label]').forEach(p => {
      const m = /translate\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/.exec(p.getAttribute('transform') || '');
      if (m) r.push({ n: p.getAttribute('aria-label'), x: +m[1], y: +m[2] });
    });
    return r;
  }
  function nearest(b, stops) {
    let best = { n: '', d: 1e9 };
    stops.forEach(s => { const d = Math.hypot(s.x - b.x, s.y - b.y); if (d < best.d) best = { n: s.n, d: d }; });
    return best;
  }

  window.fbStops = stops => {
    if (!uid) return;
    db.doc('proposals/' + uid).set({ stops: stops, t: Date.now() }).catch(fail);
    db.doc('public/stops').set({ stops: stops }, { merge: true }).catch(() => {});   // accepté seulement pour l'admin
  };

  window.fbRecord = buses => {
    if (!me) return;
    const now = Date.now(), gap = lastCall && now - lastCall > 30000;
    lastCall = now;
    const gone = buses.filter(b => b.off && !b._off).length, mass = gone >= 3 && gone >= buses.filter(b => !b._off).length / 2;
    if (gap || mass || !navigator.onLine) {                  // connexion douteuse : rien n'est compté pendant 90 s
      if (now > cutUntil) add('events', { type: 'coupure' });
      cutUntil = now + 90000;
    }
    if (now < cutUntil) { buses.forEach(b => { b._at = null; b._wait = 0; }); for (const l in seen) seen[l] = now; return; }
    const stops = allStops();
    buses.forEach(b => {
      const near = nearest(b, stops);
      const info = () => ({ num: b.id || '', ligne: b.l || '', arret: near.n, x: Math.round(b.x), y: Math.round(b.y) });
      if (b.off) {
        b._at = null;
        if (!b._off) { b._off = 1; b._wait = now; }
        else if (b._wait && now - b._wait > 60000) {          // confirmé après 1 min d'absence
          add('events', Object.assign({ type: 'off' }, info(), { t: b._wait, d: new Date(b._wait).toLocaleDateString('en-CA') }));
          if (b.id) lost[b.id] = b._wait;
          b._conf = b._wait; b._wait = 0;
        }
        return;
      }
      const since = (b.id && lost[b.id]) || b._conf;
      if (since) { add('events', Object.assign({ type: 'retour', sec: Math.round((now - since) / 1000) }, info())); delete lost[b.id]; }
      b._off = b._wait = b._conf = 0;
      if (b.l) { seen[b.l] = now; delete empty[b.l]; }
      if (b.l && near.d < 2.5) {                              // à moins d'environ 100 m d'un arrêt
        const a = b._at;
        if (a && a.n !== near.n && now - a.t < 20 * 60000) trips.push({ a: a.n, b: near.n, l: b.l, sec: Math.round((now - a.t) / 1000), t: now });
        if (!a || a.n !== near.n) b._at = { n: near.n, t: now };
        else a.t = now;                                       // départ = dernière lecture à l'arrêt
      }
    });
    for (const l in seen) if (now - seen[l] > 20 * 60000 && !empty[l]) {
      empty[l] = 1; add('events', { type: 'ligne_vide', ligne: l });
      if (window.AppNative && AppNative.notifyUser) AppNative.notifyUser('Ligne ' + l, 'Aucun bus depuis 20 minutes');
    }
    try { localStorage.setItem('fb-lost', JSON.stringify(lost)); } catch (e) {}
    if (now - lastSnap >= 60000) {
      lastSnap = now;
      add('snaps', { tr: trips.splice(0), buses: buses.map(b => ({ num: b.id || '', ligne: b.l || '', x: Math.round(b.x), y: Math.round(b.y), v: Math.round(b.v || 0), off: !!b.off, arret: nearest(b, stops).n })) });
    }
  };

  function replay(box, sn) {
    const stops = allStops();
    if (!sn.length || !stops.length) return;
    const xs = stops.map(s => s.x), ys = stops.map(s => s.y), x0 = Math.min(...xs) - 10, y0 = Math.min(...ys) - 10;
    const w = Math.max(...xs) - x0 + 10, h = Math.max(...ys) - y0 + 10, k = 1000 / w;
    const c = document.createElement('canvas'), r = document.createElement('input'), lab = document.createElement('div'), play = document.createElement('button');
    c.width = 1000; c.height = h * k; c.style.width = '100%'; r.type = 'range'; r.max = sn.length - 1; r.value = 0; r.style.width = '100%'; play.textContent = '▶ Replay';
    const g = c.getContext('2d');
    const dot = (p, rad, col) => { g.fillStyle = col; g.beginPath(); g.arc((p.x - x0) * k, (p.y - y0) * k, rad, 0, 7); g.fill(); };
    const draw = () => {
      const s = sn[r.value]; g.clearRect(0, 0, c.width, c.height); lab.textContent = hm(s.t);
      stops.forEach(p => dot(p, 3, '#bbb'));
      s.buses.forEach(b => { dot(b, 9, b.off || !b.ligne ? '#888' : '#d33'); g.fillStyle = '#000'; g.font = '18px sans-serif'; g.fillText(b.ligne + ' ' + b.num, (b.x - x0) * k + 10, (b.y - y0) * k); });
    };
    let timer = null;
    play.onclick = () => {
      if (timer) { clearInterval(timer); timer = null; return; }
      timer = setInterval(() => { if (!box.isConnected || +r.value >= +r.max) { clearInterval(timer); timer = null; return; } r.value = +r.value + 1; draw(); }, 300);
    };
    r.oninput = draw;
    box.append(play, lab, r, c); draw();
  }

  const hm = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  async function report(date) {
    const sel = typeof date === 'string' ? date : day();
    document.querySelectorAll('#fbrep').forEach(x => x.remove());
    const box = document.createElement('div'); box.id = 'fbrep';
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;overflow:auto;padding:16px;background:#fff;color:#111;font:13px/1.6 sans-serif';
    box.innerHTML = '<button>✕ Fermer</button><div>Chargement…</div>';
    box.firstChild.onclick = () => box.remove();
    document.body.appendChild(box);
    const out = box.lastChild, pick = document.createElement('input');
    pick.type = 'date'; pick.value = sel; pick.onchange = () => report(pick.value); box.insertBefore(pick, out);
    if (!me) { out.textContent = 'Firebase non connecté ' + err; return; }
    try {
      const get = async c => (await me.collection(c).where('d', '==', sel).get()).docs.map(d => d.data()).sort((a, b) => a.t - b.t);
      const ev = await get('events'), sn = await get('snaps');
      const lines = {}, nums = new Set(), spots = {}; let max = 0;
      sn.forEach(s => {
        const on = s.buses.filter(b => !b.off && b.ligne);
        max = Math.max(max, on.length);
        on.forEach(b => { if (b.num) nums.add(b.num); (lines[b.ligne] = lines[b.ligne] || [s.t, s.t])[1] = s.t; });
      });
      ev.filter(e => e.type === 'off' && e.arret).forEach(e => { spots[e.arret] = (spots[e.arret] || 0) + 1; });
      const stopped = {}, pairs = {}, hours = {};
      sn.forEach(s => {
        s.buses.filter(b => !b.off && b.ligne && !b.v && b.arret).forEach(b => { stopped[b.arret] = (stopped[b.arret] || 0) + 1; });
        (s.tr || []).forEach(t => {
          const key = t.l + ' : ' + t.a + ' → ' + t.b, h = new Date(t.t).getHours();
          (pairs[key] = pairs[key] || []).push(t.sec); (hours[h] = hours[h] || []).push(t.sec);
        });
      });
      const avg = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
      const offs = {}; ev.forEach(e => { if (e.type === 'off') offs[e.num || '?'] = e.t; else if (e.type === 'retour') delete offs[e.num || '?']; });
      const txt = e => e.type === 'coupure' ? 'Connexion douteuse (non compté)'
        : e.type === 'ligne_vide' ? '⚠ Ligne ' + e.ligne + ' sans bus depuis 20 min'
        : (e.type === 'off' ? 'Hors ligne' : 'Retour après ' + Math.round(e.sec / 60) + ' min') + ' · bus ' + (e.num || '?') + ' · ' + e.ligne + ' · ' + e.arret;
      const list = a => a.map(x => '<div>' + esc(x) + '</div>').join('') || '<div>—</div>';
      out.innerHTML = '<h3>Rapport ' + sel + '</h3>'
        + list(['Max de bus en ligne : ' + max, 'Bus différents (numéros lus) : ' + nums.size, 'Disparitions : ' + ev.filter(e => e.type === 'off').length])
        + '<h4>Premier / dernier bus vu</h4>' + list(Object.keys(lines).map(l => l + ' : ' + hm(lines[l][0]) + ' → ' + hm(lines[l][1])))
        + '<h4>Où les bus disparaissent le plus</h4>' + list(Object.entries(spots).sort((a, b) => b[1] - a[1]).slice(0, 5).map(s => s[0] + ' (' + s[1] + ')'))
        + '<h4>Encore hors ligne</h4>' + list(Object.entries(offs).map(o => 'bus ' + o[0] + ' depuis ' + hm(o[1])))
        + '<h4>Arrêts où les bus stationnent le plus (minutes)</h4>' + list(Object.entries(stopped).sort((a, b) => b[1] - a[1]).slice(0, 5).map(s => s[0] + ' : ' + s[1]))
        + '<h4>Temps moyen entre arrêts</h4>' + list(Object.entries(pairs).sort((a, b) => b[1].length - a[1].length).slice(0, 40).map(p => p[0] + ' : ' + avg(p[1]) + ' s'))
        + '<h4>Trajet moyen par heure (heures lentes)</h4>' + list(Object.entries(hours).map(h => h[0] + ' h : ' + avg(h[1]) + ' s'))
        + '<h4>Événements</h4>' + list(ev.reverse().slice(0, 200).map(e => hm(e.t) + ' · ' + txt(e)))
        + '<p>ID de ce téléphone : ' + esc(uid) + (err ? '<br>Dernière erreur : ' + esc(err) : '') + '</p>';
      replay(out, sn);
    } catch (e) { out.textContent = 'Erreur : ' + (e.code || e); }
  }
  const btn = document.createElement('button'); btn.textContent = '📊'; btn.onclick = () => report();
  (document.querySelector('header .wrap') || document.body).appendChild(btn);
})();

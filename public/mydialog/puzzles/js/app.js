/* App shell: daily puzzle selection, storage/streaks, modals, sharing, SuperApp bridge, routing. */
(function () {
  var DP = window.DP, t = DP.t;
  var EPOCH = Date.UTC(2026, 0, 1), DAY = 864e5, TZ = 5.5 * 3600e3; // puzzles roll over at midnight Sri Lanka time

  /* ---------- time ---------- */
  var override = new URLSearchParams(location.search).get('date'); // ?date=2026-12-01 for QA
  DP.today = function () {
    if (override && !isNaN(Date.parse(override + 'T00:00:00Z'))) return Math.floor((Date.parse(override + 'T00:00:00Z') - EPOCH) / DAY);
    return Math.floor((Date.now() + TZ - EPOCH) / DAY);
  };
  DP.weekday = function (d) { return new Date(EPOCH + d * DAY).getUTCDay(); };
  DP.dateLabel = function (d) {
    return new Date(EPOCH + d * DAY).toLocaleDateString(DP.lang === 'en' ? 'en-GB' : DP.lang + '-LK',
      { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  };
  DP.msToNext = function () { return DAY - ((Date.now() + TZ - EPOCH) % DAY); };
  DP.fmtTime = function (ms) { var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };
  DP.fmtCountdown = function (ms) {
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h + 'h ' + ('0' + m).slice(-2) + 'm ' + ('0' + (s % 60)).slice(-2) + 's';
  };
  DP.puzzleFor = function (game, d) {
    var tier = DP.PUZZLES[game][DP.weekday(d)], k = Math.floor(d / 7);
    return tier[((k % tier.length) + tier.length) % tier.length];
  };

  /* ---------- storage ---------- */
  var mem = {};
  DP.store = {
    get: function (k, dflt) { try { var v = localStorage.getItem('dp:' + k); return v == null ? dflt : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : dflt; } },
    set: function (k, v) { try { localStorage.setItem('dp:' + k, JSON.stringify(v)); } catch (e) { mem[k] = v; } },
    del: function (k) { try { localStorage.removeItem('dp:' + k); } catch (e) { delete mem[k]; } }
  };
  DP.result = function (game, d) { return DP.store.get('res:' + game + ':' + d, null); };
  DP.stats = function (game) {
    var s = DP.store.get('stats:' + game, { played: 0, won: 0, streak: 0, best: 0, last: null });
    if (s.last != null && s.last < DP.today() - 1) s.streak = 0; // streak broken by a missed day
    return s;
  };
  DP.recordResult = function (game, d, res) {
    if (DP.result(game, d)) return; // first completion of the day is the one that counts
    DP.store.set('res:' + game + ':' + d, res);
    var s = DP.stats(game);
    s.played++;
    if (res.won) { s.won++; s.streak = s.last === d - 1 ? s.streak + 1 : 1; } else s.streak = 0;
    s.best = Math.max(s.best, s.streak); s.last = d;
    DP.store.set('stats:' + game, s);
    DP.fresh = game;
    DP.bridge.emit('puzzle_complete', { game: game, day: d, puzzle: d + 1, result: res, streak: s.streak });
    var m = DP.metaStreak();
    if (DP.GAME_IDS.every(function (g) { return DP.result(g, d); })) {
      DP.bridge.emit('daily_set_complete', { day: d, metaStreak: m });
    }
  };
  /** Consecutive days (ending today, or yesterday if today isn't finished yet) with all games completed. */
  DP.metaStreak = function () {
    var d = DP.today(), n = 0;
    var full = function (x) { return DP.GAME_IDS.every(function (g) { return DP.result(g, x); }); };
    if (!full(d)) d--;
    while (full(d)) { n++; d--; }
    return n;
  };

  /* ---------- SuperApp bridge ---------- */
  DP.bridge = {
    emit: function (name, payload) {
      var msg = JSON.stringify({ source: 'daily-puzzles', event: name, payload: payload });
      try {
        if (window.SuperAppBridge && window.SuperAppBridge.postMessage) window.SuperAppBridge.postMessage(msg); // Android JS interface
        else if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(msg);
        else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.superapp) window.webkit.messageHandlers.superapp.postMessage(msg);
        else if (window.parent !== window) window.parent.postMessage(msg, '*');
      } catch (e) {}
      window.dispatchEvent(new CustomEvent('dp:event', { detail: { event: name, payload: payload } }));
    }
  };

  /* ---------- UI helpers ---------- */
  DP.h = function (html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
  DP.esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  DP.toast = function (msg) {
    var el = DP.h('<div class="toast">' + DP.esc(msg) + '</div>');
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 10);
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 1800);
  };
  DP.modal = function (inner, opts) {
    opts = opts || {};
    var el = DP.h('<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true"><button class="modal-x" aria-label="' + t('close') + '">×</button></div></div>');
    var box = el.firstChild;
    if (typeof inner === 'string') box.insertAdjacentHTML('beforeend', inner); else box.appendChild(inner);
    function close() { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 200); if (opts.onClose) opts.onClose(); }
    el.addEventListener('click', function (e) { if (e.target === el || e.target.classList.contains('modal-x') || e.target.hasAttribute('data-close')) close(); });
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    return { el: box, close: close };
  };
  DP.howTo = function (game) {
    var g = DP.GAMES[game];
    var html = '<h2>' + g.icon + ' ' + t(g.nameKey) + '</h2><h3>' + t('howTo') + '</h3><ol class="howto">' +
      t(g.howKey).map(function (x) { return '<li>' + DP.esc(x) + '</li>'; }).join('') + '</ol>' +
      (g.howArt ? g.howArt() : '') + '<button class="btn primary wide" data-close>' + t('gotIt') + '</button>';
    DP.store.set('seenHelp:' + game, true);
    return DP.modal(html);
  };

  DP.share = function (text) {
    if (navigator.share) { navigator.share({ text: text }).catch(function () {}); return; }
    DP.copy(text);
  };
  DP.copy = function (text) {
    var done = function () { DP.toast(t('copied')); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); done(); }
  };
  DP.whatsapp = function (text) { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank'); };

  /** End of game: the board makes way for a results screen with the contacts leaderboard (LinkedIn style).
      Kept the old name so the games don't change. lines = [[label, value], ...] */
  DP.resultModal = function (game, d, o) {
    var main = app.querySelector('main.game'); if (!main) return;
    if (DP.rankShareLine) o.share += DP.rankShareLine(game, d);
    var old = app.querySelector('.res'); if (old) old.remove();
    var strip = app.querySelector('.ct-strip'); if (strip) strip.remove();
    main.hidden = true;
    var sec = DP.h(DP.resultView(game, d, o));
    main.insertAdjacentElement('afterend', sec);
    DP.paintHost(); DP.askHost();
    if (DP.fresh === game) { DP.fresh = null; DP.chestPop(); }
    window.scrollTo(0, 0);
    sec.addEventListener('click', function (e) {
      var a = e.target.closest('[data-act]'), boop = e.target.closest('[data-boop]');
      if (boop) { boop.disabled = true; boop.textContent = 'Booped ✓'; DP.toast('👋 Boop sent to ' + boop.dataset.boop); return; }
      if (!a) return;
      var k = a.dataset.act;
      if (k === 'copy') DP.copy(o.share);
      if (k === 'coupon') { a.disabled = true; a.textContent = 'Saved ✓'; DP.toast('🎟️ Coupon saved to My Offers'); }
      if (k === 'share') DP.share(o.share);
      if (k === 'all') { sec.classList.toggle('all'); a.textContent = sec.classList.contains('all') ? 'Show less' : 'See full leaderboard'; }
      if (k === 'board') {
        sec.hidden = true; main.hidden = false;
        var back = main.querySelector('.to-res');
        if (!back) { back = DP.h('<button class="btn primary wide to-res">Back to results</button>'); main.appendChild(back); back.onclick = function () { main.hidden = true; sec.hidden = false; window.scrollTo(0, 0); }; }
        window.scrollTo(0, 0);
      }
    });
    return { el: sec, close: function () {} };
  };
  setInterval(function () {
    document.querySelectorAll('[data-countdown]').forEach(function (el) { el.textContent = DP.fmtCountdown(DP.msToNext()); });
  }, 1000);

  /** A timer that only runs while the page is visible. */
  DP.Timer = function (initial, onTick) {
    var acc = initial || 0, since = null, iv = null, self = this;
    function vis() { if (document.hidden) self.pause(); else if (self.running) self.resume(); }
    this.running = false;
    this.start = function () { if (this.running) return; this.running = true; this.resume(); };
    this.resume = function () { if (since == null) since = Date.now(); if (!iv) iv = setInterval(function () { onTick && onTick(self.ms()); }, 500); };
    this.pause = function () { if (since != null) { acc += Date.now() - since; since = null; } clearInterval(iv); iv = null; };
    this.stop = function () { this.pause(); this.running = false; document.removeEventListener('visibilitychange', vis); };
    this.add = function (ms) { acc += ms; onTick && onTick(self.ms()); };
    this.ms = function () { return acc + (since != null ? Date.now() - since : 0); };
    document.addEventListener('visibilitychange', vis);
  };


  /* ---------- MyDialog link: daily chest + streak strip ----------
     The host app owns Star Points. It sends sp_state; we draw a lean strip on the hub and a chest card on results.
     Tapping an unlocked chest asks the host to open it (open_chest); ? asks for the rules (sp_info). */
  DP.host = null;
  var CHEST = '<svg class="chest" viewBox="0 0 48 44" aria-hidden="true"><ellipse cx="24" cy="41" rx="18" ry="2.5" fill="rgba(0,0,0,.12)"/>' +
    '<rect x="5" y="19" width="38" height="21" rx="3" fill="#7a1268"/><rect x="5" y="25" width="38" height="3" fill="#5c0d4f" opacity=".5"/>' +
    '<rect x="21" y="19" width="6" height="21" fill="#fbb823"/><g class="lid"><path d="M5 20 Q5 7 24 7 Q43 7 43 20Z" fill="#a3247f"/><rect x="5" y="17" width="38" height="4" fill="#fbb823"/>' +
    '<rect x="21" y="7.5" width="6" height="12" fill="#fbb823"/></g><rect x="19.5" y="20" width="9" height="9" rx="2" fill="#fff6d6" stroke="#c98a00" stroke-width="1.2"/>' +
    '<circle cx="24" cy="24" r="1.4" fill="#c98a00"/></svg>';
  var FLAME = '<svg class="flame" viewBox="0 0 24 28" aria-hidden="true"><defs><linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbb823"/><stop offset="1" stop-color="#f37021"/></linearGradient></defs>' +
    '<path d="M12 1c1 6 8 8 8 16a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 4 3 4-1-4-1-8 1-12z" fill="url(#fg)"/></svg>';
  DP.chestSVG = CHEST;
  // Today's progress comes from this app's own results, so the bar can never lag behind a solve.
  // The host only adds what it owns: whether the chest was opened, the streak and the monthly cap.
  // the chest unlocks after any 2 of the day's 3 puzzles are finished
  var GOAL = 2; DP.CHEST_AT = GOAL;
  var pct = function (n) { return Math.min(100, n / GOAL * 100); };
  function today() {
    var d = DP.today(), n = DP.GAME_IDS.filter(function (g) { return DP.result(g, d); }).length, h = DP.host || {};
    return { n: n, state: h.state === 'open' ? 'open' : n < GOAL ? 'locked' : 'ready' };
  }
  // the bar is drawn where it was last seen, then grows to the new value
  function bar(n) { return '<div class="sps-bar"><i data-bar="' + n + '" style="width:' + pct(DP.barShown == null ? n : DP.barShown) + '%"></i></div>'; }
  function growBars(n) {
    setTimeout(function () {
      document.querySelectorAll('[data-bar]').forEach(function (i) {
        var was = i.style.width; i.style.width = pct(n) + '%';
        if (was !== i.style.width) { i.classList.remove('grow'); void i.offsetWidth; i.classList.add('grow'); }
      });
      DP.barShown = n;
    }, 120);
  }
  function stripHTML(t) {
    var h = DP.host; if (!h) return '';
    var lab = { locked: t.n + '/' + GOAL + ' puzzles · ' + (GOAL - t.n) + ' more to unlock today’s chest', ready: 'Chest unlocked · tap to open',
      open: h.pts ? 'Chest opened · +' + h.pts + ' Star Point' + (h.pts === 1 ? '' : 's') : 'Chest opened' }[t.state];
    var days = h.days.map(function (x, i) {
      if (i === 6) return '<span class="sps-day ms' + (x.on ? ' on' : '') + '" title="Streak chest">' + CHEST + '</span>';
      return '<span class="sps-day' + (x.on ? ' on' : '') + (x.today ? ' today' : '') + '">' + x.l + '</span>';
    }).join('');
    return '<div class="sps-r1"><div class="sps-prog">' + bar(t.n) + '<span>' + lab + '</span></div>' +
      '<button class="sps-chest ' + t.state + '"' + (t.state === 'ready' ? ' data-openchest aria-label="Open today’s chest"' : ' tabindex="-1"') + '>' + CHEST + '</button></div>' +
      '<div class="sps-r2"><span class="sps-flame">' + FLAME + '<b>' + h.count + '</b></span><div class="sps-days">' + days + '</div><button class="sps-q" data-spinfo aria-label="How rewards work">?</button></div>' +
      (h.capped ? '<p class="sps-cap">Monthly Star Points limit reached · resets on the 1st</p>' : '');
  }
  // results screen: the same bar, so you see this solve move you towards the chest
  DP.chestCta = function (t) {
    t = t || today(); if (!DP.host) return '';
    if (t.state === 'ready') return '<button class="res-chest ready" data-openchest>' + CHEST + '<span><b>Chest unlocked!</b>' + bar(t.n) + '<small>Tap to open today’s chest</small></span></button>';
    if (t.state === 'locked') return '<div class="res-chest">' + CHEST + '<span><b>' + t.n + ' of ' + GOAL + ' puzzles</b>' + bar(t.n) + '<small>' + (GOAL - t.n) + ' more to unlock today’s chest</small></span></div>';
    return '';
  };
  DP.paintHost = function () {
    var t = today(), el = document.getElementById('spStrip');
    if (el) { el.innerHTML = stripHTML(t); el.hidden = !DP.host; }
    document.querySelectorAll('[data-chestcta]').forEach(function (c) { c.innerHTML = DP.chestCta(t); });
    growBars(t.n);
  };
  /** Right after a puzzle: a card drops in, the bar fills to the new count, and when it's full the chest opens. */
  DP.chestPop = function () {
    var t = today(); if (!DP.host || t.state === 'open') return;
    var from = Math.min(GOAL, t.n - 1), full = t.n >= GOAL;
    var lab = function (n) { return n >= GOAL ? 'Chest unlocked!' : n + '/' + GOAL + ' puzzles · ' + (GOAL - n) + ' more to unlock'; };
    var el = DP.h('<div class="cpop" role="status"><div class="cpop-in"><span class="cpop-t">Daily chest</span><div class="cpop-row"><div class="sps-bar"><i style="width:' + pct(from) + '%"></i></div>' +
      '<span class="cpop-chest">' + CHEST + '</span></div><span class="cpop-l">' + lab(from) + '</span></div></div>');
    document.body.appendChild(el);
    var i = el.querySelector('i'), l = el.querySelector('.cpop-l'), c = el.querySelector('.cpop-chest');
    setTimeout(function () { el.classList.add('show'); }, 30);
    setTimeout(function () { i.style.width = pct(t.n) + '%'; i.classList.add('grow'); l.textContent = lab(t.n); }, 550);
    if (full) {
      setTimeout(function () { c.classList.add('ready'); }, 1250);
      setTimeout(function () { DP.bridge.emit('open_chest', { day: DP.today(), auto: true }); el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 2300);
    } else setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 2900);
  };
  // ask MyDialog for the latest chest / streak state
  DP.askHost = function () { DP.bridge.emit('hub_ready', {}); };
  window.addEventListener('message', function (e) {
    var m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (_) { return; }
    if (!m || m.source !== 'mydialog' || m.event !== 'sp_state') return;
    DP.host = m.payload; DP.paintHost();
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-openchest]')) DP.bridge.emit('open_chest', { day: DP.today() });
    if (e.target.closest('[data-spinfo]')) DP.bridge.emit('sp_info', {});
  });

  /* ---------- hub + routing ---------- */
  var app = document.getElementById('app'), current = null;

  function renderHub() {
    var d = DP.today(), wd = DP.weekday(d);
    var langs = Object.keys(DP.LANGS).map(function (l) { return '<button class="lang' + (l === DP.lang ? ' on' : '') + '" data-lang="' + l + '">' + DP.LANGS[l] + '</button>'; }).join('');
    var cards = DP.GAME_IDS.map(function (id) {
      var g = DP.GAMES[id], res = DP.result(id, d), prog = DP.store.get('prog:' + id + ':' + d, null), s = DP.stats(id);
      var status = res ? '<span class="badge done">✓ ' + t('solved') + '</span>' : '';
      return '<a class="card game-card ' + id + '" href="#/' + id + '"><div class="card-art">' + g.icon + '</div><div class="card-body">' +
        (DP.sponsor ? '<span class="spn-by">Presented by <b>' + DP.SPONSOR[id].brand + '</b></span>' : '') +
        '<h3>' + t(g.nameKey) + '</h3><p>' + t(g.descKey) + '</p><div class="card-meta"><span class="badge">' + t('diff')[wd] + '</span>' +
        (DP.contactsCount ? '<span class="badge ct">👥 ' + DP.contactsCount(id, d) + ' played</span>' : '') + status + '</div></div>' +
        '<span class="btn ' + (res ? 'ghost' : 'primary') + ' small">' + (res ? t('share') : prog ? t('continue') : t('play')) + '</span></a>';
    }).join('');
    var allDone = DP.GAME_IDS.every(function (g) { return DP.result(g, d); });
    app.innerHTML = '<header class="hub-head"><div class="langs">' + langs + '</div><h1>' + t('appTitle') + '</h1>' +
      '<p class="date">' + DP.esc(DP.dateLabel(d)) + ' · ' + t('puzzleNo', { n: d + 1 }) + '</p><p class="muted">' + t('tagline') + '</p></header>' +
      '<main class="hub"><section class="sp-strip" id="spStrip" hidden></section>' +
      (DP.sponsor ? '<section class="spn-bar"><small>Today’s puzzles are brought to you by</small><div>' + DP.GAME_IDS.map(function (id) { var x = DP.SPONSOR[id];
        return '<span style="--b:' + x.color + '">' + x.icon + ' ' + x.brand + '</span>'; }).join('') + '</div></section>' : '') + cards +
      (allDone ? '<p class="all-done">' + t('allDone') + '</p>' : '') +
      '<p class="countdown">' + t('nextIn') + ' <b data-countdown>' + DP.fmtCountdown(DP.msToNext()) + '</b></p></main>';
    app.querySelectorAll('[data-lang]').forEach(function (b) { b.onclick = function () { DP.setLang(b.dataset.lang); route(); }; });
    DP.paintHost(); DP.askHost();
  }

  function renderGame(id) {
    var g = DP.GAMES[id], d = DP.today();
    app.innerHTML = '<header class="game-head"><a class="icon-btn" href="#/" aria-label="' + t('back') + '">‹</a>' +
      '<div class="title"><h1>' + g.icon + ' ' + t(g.nameKey) + '</h1><p>' + t('puzzleNo', { n: d + 1 }) + ' · ' + t('diff')[DP.weekday(d)] +
      (DP.sponsor ? ' · <span class="spn-by inline">Presented by <b>' + DP.SPONSOR[id].brand + '</b></span>' : '') + '</p></div>' +
      '<button class="icon-btn" data-help aria-label="' + t('howTo') + '">?</button></header><main class="game ' + id + '"></main>';
    app.querySelector('[data-help]').onclick = function () { DP.howTo(id); };
    var ctx = {
      day: d, puzzle: DP.puzzleFor(id, d),
      load: function () { return DP.store.get('prog:' + id + ':' + d, null); },
      save: function (p) { DP.store.set('prog:' + id + ':' + d, p); },
      result: function () { return DP.result(id, d); },
      finish: function (res) { DP.recordResult(id, d, res); }
    };
    if (!DP.result(id, d) && DP.contactsStrip) app.querySelector('main').insertAdjacentHTML('beforebegin', DP.contactsStrip(id, d));
    current = g.mount(app.querySelector('main'), ctx) || null;
    if (!DP.store.get('seenHelp:' + id, false)) DP.howTo(id);
  }

  function route() {
    if (current && current.destroy) current.destroy();
    current = null;
    document.querySelectorAll('.modal-bg').forEach(function (m) { m.remove(); });
    var m = location.hash.match(/^#\/(\w+)(?:\/(\w+))?/) || [], id = m[1];
    window.scrollTo(0, 0);
    document.body.dataset.view = DP.GAMES[id] ? id : 'hub';
    if (DP.GAMES[id]) renderGame(id); else renderHub();
  }

  // redraw the hub when the host sends fresh data (e.g. today's real players); never interrupt a game
  DP.refresh = function () { if (document.body.dataset.view === 'hub') renderHub(); };

  DP.GAME_IDS = ['rush', 'mines', 'olinda'];
  DP.start = function () {
    if (DP.sponsor) DP.GAME_IDS.forEach(function (id) { DP.GAMES[id].icon = DP.SPONSOR[id].icon; }); document.documentElement.lang = DP.lang; window.addEventListener('hashchange', route); route(); };
})();

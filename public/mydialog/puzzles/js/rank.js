/* Ranking tracker, in the style of LinkedIn's daily games:
   - your percentile against everyone who played today ("Top 12%"), plus a playful brag line
   - a contacts leaderboard (MyDialog contacts) shown on each game's results screen, with Boop! nudges
   - your rank in Sri Lanka and in your district, under See full leaderboard
   Other players are simulated with a seeded generator, so a day's board stays the same across reloads.
   For signed-in testers, MyDialog sends today's real players (other testers) and they replace the simulated
   contacts on the board; the Sri Lanka percentile stays simulated. English only for now. */
(function () {
  var DP = window.DP;
  var GAMES = ['rush', 'mines', 'olinda'];
  var ICON = { rush: '🛺', mines: '🚧', olinda: '🔴', all: '🏆' };
  var TAB = { all: 'All 3', rush: 'Rush', mines: 'Potholes', olinda: 'Olinda' };
  var NAME = { rush: 'Tuk-Tuk Rush', mines: 'Pothole Patrol', olinda: 'Olinda', all: 'All 3 puzzles' };
  var MED = { rush: 95e3, mines: 120e3, olinda: 150e3 };   // median solve time on a Medium day
  var DIFF = [1.4, 0.8, 0.9, 1, 1.1, 1.2, 1.4];             // by weekday, same order as t('diff')
  var BRAG = { rush: 'Faster than {p}% of tuk-tuk drivers', mines: 'Sharper than {p}% of road inspectors',
    olinda: 'Wiser than {p}% of Avurudu champions', all: 'Quicker than {p}% of office lunch-break solvers' };
  // name, colour, skill (1 = median), streak
  var FRIENDS = [['Kasun', '#ca8a04', 0.72, 12], ['Amaya', '#0891b2', 0.85, 5], ['Malli', '#7c3aed', 0.95, 2],
    ['Shanika', '#db2777', 1.0, 9], ['Dinuk', '#2563eb', 0.9, 0], ['Thaththa', '#0f766e', 1.15, 1],
    ['Amma', '#e11d48', 1.3, 3], ['Ravi', '#ea580c', 1.1, 4]];

  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed = (seed + 0x6D2B79F5) | 0; var t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { var u = r() || 1e-9, v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function phi(z) { var t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2),
    p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function fmt(n) { return n.toLocaleString('en-US'); }
  function esc(s) { return DP.esc(s); }

  /* ---------- scoring ---------- */
  // Ranked by time, plus seconds for sloppiness, so a fast but messy solve doesn't beat a clean one.
  DP.score = function (game, r) {
    if (!r || !r.won) return null;
    if (game === 'rush') return r.ms + 5e3 * Math.max(0, r.moves - r.par);
    if (game === 'mines') return r.ms + 10e3 * (r.mistakes || 0);
    if (game === 'olinda') return r.ms + 15e3 * Math.max(0, (r.tries || 1) - 1);
    return r.ms;
  };
  function penalty(game, r) {
    if (!r || !r.won) return '';
    var W = { rush: [5, 'extra move', 'extra moves'], mines: [10, 'pothole hit', 'pothole hits'], olinda: [15, 'retry', 'retries'] }[game];
    var n = game === 'rush' ? Math.max(0, r.moves - r.par) : game === 'mines' ? (r.mistakes || 0) : Math.max(0, (r.tries || 1) - 1);
    return n ? 'incl. +' + (n * W[0]) + 's for ' + n + ' ' + (n > 1 ? W[2] : W[1]) : '';
  }
  function myScore(game, d) {
    if (game !== 'all') return DP.score(game, DP.result(game, d));
    var tot = 0;
    for (var i = 0; i < GAMES.length; i++) { var s = DP.score(GAMES[i], DP.result(GAMES[i], d)); if (s == null) return null; tot += s; }
    return tot;
  }

  /* ---------- the field ---------- */
  function median(game, d) {
    if (game === 'all') return GAMES.reduce(function (t, g) { return t + median(g, d); }, 0);
    return MED[game] * DIFF[DP.weekday(d)];
  }
  function players(game, d) { var base = 38000 + Math.floor(rng(hash('n' + d))() * 24000); return game === 'all' ? Math.round(base * 0.46) : Math.round(base * (0.8 + rng(hash(game + d))() * 0.2)); }
  function beat(game, d, ms) {
    var z = (Math.log(ms) - Math.log(median(game, d))) / (game === 'all' ? 0.32 : 0.45);
    return Math.max(1, Math.min(99, Math.round((1 - phi(z)) * 100)));
  }
  function friendTime(f, game, d) {
    if (game === 'all') {
      var tot = 0;
      for (var i = 0; i < GAMES.length; i++) { var x = friendTime(f, GAMES[i], d); if (x == null) return null; tot += x; }
      return tot;
    }
    var r = rng(hash(f[0] + game + d));
    if (r() < 0.2) return null; // hasn't played yet
    return Math.round(median(game, d) * f[2] * Math.exp(gauss(r) * 0.28));
  }
  /* ---------- real players (signed-in testers), from MyDialog ---------- */
  var REAL = null; // { day, players: [{ name, you, results: { game: result } }] }
  var PAL = ['#e11d48', '#0891b2', '#7c3aed', '#c026d3', '#ca8a04', '#0e7490', '#db2777', '#2563eb', '#ea580c', '#16a34a'];
  function realOn(d) { return REAL && REAL.day === d; }
  function realTime(p, game) {
    if (game !== 'all') return DP.score(game, p.results[game]);
    var tot = 0;
    for (var i = 0; i < GAMES.length; i++) { var x = DP.score(GAMES[i], p.results[GAMES[i]]); if (x == null) return null; tot += x; }
    return tot;
  }
  /** What the board calls the people on it */
  DP.peopleWord = function (d) { return realOn(d == null ? DP.today() : d) ? 'testers' : 'contacts'; };
  window.addEventListener('message', function (e) {
    var m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (_) { return; }
    if (!m || m.source !== 'mydialog' || m.event !== 'players' || !m.payload) return;
    REAL = m.payload;
    if (DP.refresh) DP.refresh();
  });

  DP.board = function (game, d) {
    var rows = realOn(d)
      ? REAL.players.filter(function (p) { return !p.you; }).map(function (p) {
          return { name: p.name, color: PAL[hash(p.name) % PAL.length], ms: realTime(p, game), streak: 0 };
        }).filter(function (r) { return r.ms != null; })
      : FRIENDS.map(function (f) { var ms = friendTime(f, game, d); return { name: f[0], color: f[1], ms: ms, streak: ms == null ? Math.max(0, f[3] - 1) : f[3] }; });
    rows.push({ name: 'You', color: 'var(--maroon)', ms: myScore(game, d), streak: game === 'all' ? DP.metaStreak() : DP.stats(game).streak, you: true });
    var played = rows.filter(function (r) { return r.ms != null; }).sort(function (a, b) { return a.ms - b.ms; });
    played.forEach(function (r, i) { r.rank = i + 1; });
    return { played: played, waiting: rows.filter(function (r) { return r.ms == null; }) };
  };
  DP.rankInfo = function (game, d) {
    var ms = myScore(game, d); if (ms == null) return null;
    var b = DP.board(game, d), me = b.played.filter(function (r) { return r.you; })[0];
    var pct = beat(game, d, ms), n = players(game, d), dn = Math.round(n * 0.22);
    var brag = Math.max(1, Math.min(99, pct + Math.round((rng(hash('b' + game + d))() - 0.5) * 12)));
    return { ms: ms, pct: pct, top: Math.max(1, 100 - pct), n: n, natRank: Math.max(1, Math.round((1 - pct / 100) * n)),
      district: 'Colombo', dn: dn, dRank: Math.max(1, Math.round((1 - pct / 100) * dn * (0.9 + rng(hash('d' + d))() * 0.2))),
      fRank: me.rank, fTotal: b.played.length, brag: BRAG[game].replace('{p}', brag) };
  };

  /* ---------- UI: everything lives inside the game, LinkedIn style ---------- */
  function avatar(r) { return '<span class="lb-av" style="background:' + r.color + '">' + (r.you ? 'You' : esc(r.name[0])) + '</span>'; }
  function flawless(name, game, d) { return rng(hash('fl' + name + game + d))() < 0.3; }
  function gameName(game) { return DP.GAMES[game] ? DP.t(DP.GAMES[game].nameKey) : NAME[game]; }
  function contacts(game, d) { return DP.board(game, d).played.filter(function (r) { return !r.you; }); }

  /** Strip on the game screen and hub: how many of your contacts played today. */
  DP.contactsCount = function (game, d) { return contacts(game, d).length; };
  DP.contactsStrip = function (game, d) {
    var c = contacts(game, d), lead = c[0];
    if (!c.length) return '<div class="ct-strip"><span class="ct-txt">Be the first of your ' + DP.peopleWord(d) + ' to play today</span></div>';
    return '<div class="ct-strip"><span class="ct-stack">' + c.slice(0, 4).map(avatar).join('') + '</span><span class="ct-txt"><b>' + c.length + ' ' + DP.peopleWord(d) + '</b> played today' +
      (lead ? ' · ' + esc(lead.name) + ' leads in ' + DP.fmtTime(lead.ms) : '') + '</span></div>';
  };

  /** The results screen that replaces the board once you've finished. */
  DP.resultView = function (game, d, o) {
    var res = DP.result(game, d), info = DP.rankInfo(game, d), b = DP.board(game, d), g = DP.GAMES[game];
    var others = b.played.filter(function (r) { return !r.you; });
    var waiting = b.waiting.filter(function (r) { return !r.you; });
    var won = res && res.won;
    var chips = o.lines.filter(function (l) { return l[0] !== DP.t('time'); })
      .map(function (l) { return '<span>' + esc(l[0]) + ' <b>' + esc(l[1]) + '</b></span>'; }).join('') + (o.sub ? '<span>' + esc(o.sub) + '</span>' : '');
    // you plus the top of the board; the rest opens with "See full leaderboard"
    var mine = b.played.findIndex(function (r) { return r.you; });
    var show = function (i) { return i < 4 || i === mine; };
    var rows = b.played.map(function (r, i) {
      var flaw = r.you ? (won && !penalty(game, res)) : flawless(r.name, game, d);
      var sub = r.you ? (info ? '🌍 You outplayed ' + info.pct + '% of players in Sri Lanka today!' : '') :
        flaw ? 'Flawless 💎' : r.streak ? '🔥 ' + r.streak + '-day streak' : '';
      if (r.you && flaw) sub += ' Flawless 💎';
      return '<div class="res-row' + (r.you ? ' you' : '') + (show(i) ? '' : ' more') + '"><span class="res-rk">' + r.rank + '</span>' + avatar(r) +
        '<span class="res-nm">' + (r.you ? 'You' : esc(r.name)) + (sub ? '<small>' + sub + '</small>' : '') + '</span><b class="res-t">' + DP.fmtTime(r.ms) + '</b></div>';
    }).join('');
    var hidden = b.played.some(function (r, i) { return !show(i); });
    var next = DP.GAME_IDS.filter(function (x) { return x !== game && !DP.result(x, d); })[0];
    return '<section class="res" data-game="' + game + '">' +
      '<div class="res-hero"><span class="res-ic">' + (o.icon || g.icon) + '</span><p class="res-no">' + esc(gameName(game)) + ' #' + (d + 1) + '</p>' +
        '<h2>' + (won ? 'Solved in ' + DP.fmtTime(res.ms) : esc(o.title)) + '</h2>' + (chips ? '<div class="res-chips">' + chips + '</div>' : '') +
        '<div class="res-acts"><button class="res-btn" data-act="copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>Copy score</button>' +
        '<button class="res-btn" data-act="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>Share via</button></div></div>' +
      (DP.sponsor ? '<div class="spn-offer" style="--b:' + DP.SPONSOR[game].color + '"><span class="spn-ic">' + DP.SPONSOR[game].icon + '</span><span><small>Presented by ' + esc(DP.SPONSOR[game].brand) + '</small><b>' + esc(DP.SPONSOR[game].offer) + '</b></span><button data-act="coupon">Get coupon</button></div>' : '') +
      '<div class="res-card">' +
        '<div class="res-ch"><span class="ct-stack">' + others.slice(0, 3).map(avatar).join('') + '</span><span><b>' + others.length + ' ' + DP.peopleWord(d) + '</b> played today</span></div>' +
        (info ? '' : '<p class="res-note">Revealed solutions aren’t ranked. Solve tomorrow’s to get on the board.</p>') +
        '<div class="res-list">' + rows + '</div>' +
        (info ? '<div class="res-stats more"><span>Top <b>' + info.top + '%</b> of ' + fmt(info.n) + ' in Sri Lanka</span><span><b>#' + fmt(info.dRank) + '</b> in ' + info.district + '</span>' +
          (penalty(game, res) ? '<span>Ranked on ' + DP.fmtTime(info.ms) + ' · ' + penalty(game, res) + '</span>' : '') + '</div>' : '') +
        (waiting.length ? '<p class="res-nudge-h">Nudge contacts who haven’t played yet 👇</p>' + waiting.map(function (r) {
          return '<div class="res-row wait">' + avatar(r) + '<span class="res-nm">' + esc(r.name) + '</span><button class="res-boop" data-boop="' + esc(r.name) + '">👋 Boop!</button></div>';
        }).join('') : '') +
        (hidden || info ? '<button class="res-all" data-act="all">See full leaderboard</button>' : '') +
      '</div>' +
      '<div data-chestcta></div>' +
      (next ? '<a class="btn primary wide" href="#/' + next + '">Next: ' + DP.GAMES[next].icon + ' ' + esc(gameName(next)) + '</a>' : '') +
      '<p class="countdown">' + DP.t('nextIn') + ' <b data-countdown>' + DP.fmtCountdown(DP.msToNext()) + '</b></p>' +
      '<div class="res-foot"><button class="btn ghost" data-act="board">View my board</button><a class="btn ghost" href="#/">All puzzles</a></div></section>';
  };
  DP.rankShareLine = function (game, d) { var i = DP.rankInfo(game, d); return i ? '\n🏆 Top ' + i.top + '% today · #' + i.fRank + ' of ' + i.fTotal + ' ' + DP.peopleWord(d) : ''; };
})();

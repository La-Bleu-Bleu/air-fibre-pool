/* Sponsored puzzles: with ?sponsor=1 the pieces become a partner's products and the games carry light branding
   (a "Presented by" tag, a partner strip on the hub and an offer on each results screen).
   The brands below are placeholders. Swap in real partners (name, colours, offer) once a deal is signed;
   the drawings in rush.js / styles.css pick their colours up from here and from the .sponsor CSS. */
(function () {
  var DP = window.DP;
  var on = new URLSearchParams(location.search).get('sponsor') === '1';
  DP.sponsor = on;
  DP.SPONSOR = {
    rush: { brand: 'Nacho Crunch', name: 'Nacho Rush', icon: '🌮', desc: 'Slide the snack packs to free the special edition.',
      offer: 'Rs 100 off a Nacho Crunch party pack', color: '#d7261e',
      // flavour packs: [foil, dark, label, highlight]; the blue one is the pack you free
      packs: [['#d7261e', '#7e1009', 'NACHO CHEESE', '#ff6a4d'], ['#ef8200', '#9a4d00', 'SPICY CHILLI', '#ffb24a'], ['#7b1fa2', '#3f0c57', 'SWEET CHILLI', '#b866dc'],
        ['#2e7d32', '#173f19', 'SOUR CREAM & ONION', '#62c067'], ['#c2185b', '#6a0b31', 'FLAMIN HOT', '#ff5c9a']],
      hero: ['#1e88e5', '#0b3d8c', 'SPECIAL EDITION', '#86c8ff'] },
    mines: { brand: 'Golden Crumb', name: 'Cookie Hunt', icon: '🍪', desc: 'Find every hidden choc chip cookie — pure logic, no guessing.',
      offer: 'Buy 1, get 1 free on Golden Crumb choc chip cookies', color: '#9a5a1c' },
    olinda: { brand: 'ChocoDrops', name: 'ChocoDrop Sweep', icon: '🍫', desc: 'Sow candy-coated ChocoDrops for the perfect combo.',
      offer: 'Free ChocoDrops with any Rs 1,000 shop', color: '#6a1b9a' }
  };
  if (!on) return;
  document.documentElement.classList.add('sponsor');
  // realistic product art (sponsor-art.js) for the game icons and the Cookie Hunt tiles
  var A = DP.ART, R = DP.SPONSOR.rush;
  DP.SPONSOR.rush.icon = A.packFront(R.packs[0], R.brand);
  DP.SPONSOR.mines.icon = A.cookie(false);
  DP.SPONSOR.olinda.icon = A.drops();
  var uri = function (svg) { return 'url("data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')) + '")'; };
  var st = document.createElement('style');
  st.textContent = 'html.sponsor .mc.flag{background:#e8f1ff ' + uri(A.cookie(false)) + ' center/88% no-repeat}' +
    'html.sponsor .mc.hit{background:#fbf7ef ' + uri(A.cookie(true)) + ' center/90% no-repeat}';
  document.head.appendChild(st);
  // game names and blurbs read from here first (see DP.t in i18n.js)
  DP.over = {
    rushName: DP.SPONSOR.rush.name, rushDesc: DP.SPONSOR.rush.desc,
    minesName: DP.SPONSOR.mines.name, minesDesc: DP.SPONSOR.mines.desc,
    olindaName: DP.SPONSOR.olinda.name, olindaDesc: DP.SPONSOR.olinda.desc,
    modeFlag: 'Mark cookie', minesLeft: 'Cookies', minesWin: 'All cookies found!',
    minesHow: ['Tap a tile to inspect the tray. A number shows how many hidden choc chip cookies touch it (diagonals too).',
      'Sure a tile hides a cookie? Switch to Mark cookie and tap it.', 'Find every cookie without biting into one. Pure logic, no guessing.']
  };
})();

/* Product art for sponsored puzzles: drawn to read like real photographed packs and cookies
   (foil sheen, crimped seals, seasoned chips, an embossed cookie) but with our own placeholder
   brand names and wordmarks, so no real logo or trade dress is copied. */
(function () {
  var DP = window.DP, uid = 0;
  function id(p) { return p + (++uid); }

  // a tortilla chip: rounded triangle, toasted gradient, seasoning specks
  function chip(x, y, s, rot, g) {
    var d = 'M0 -' + s + ' Q' + (s * .12) + ' -' + (s * .9) + ' ' + (s * .86) + ' ' + (s * .5) + ' Q' + (s * .82) + ' ' + (s * .62) + ' ' + (s * .7) + ' ' + (s * .62) +
      ' L-' + (s * .7) + ' ' + (s * .62) + ' Q-' + (s * .82) + ' ' + (s * .62) + ' -' + (s * .86) + ' ' + (s * .5) + ' Q-' + (s * .12) + ' -' + (s * .9) + ' 0 -' + s + ' Z';
    var specks = '';
    for (var i = 0; i < 9; i++) { var a = i * 2.39, r = s * (.15 + (i % 4) * .12); specks += '<circle cx="' + (Math.cos(a) * r).toFixed(1) + '" cy="' + (Math.sin(a) * r * .8 + s * .1).toFixed(1) + '" r="' + (s * .045).toFixed(1) + '" fill="' + (i % 3 ? '#c4401a' : '#e2702a') + '" opacity=".8"/>'; }
    return '<g transform="translate(' + x + ' ' + y + ') rotate(' + rot + ')"><path d="' + d + '" fill="rgba(0,0,0,.25)" transform="translate(1.5 2)"/>' +
      '<path d="' + d + '" fill="url(#' + g + ')" stroke="#a65a10" stroke-width="' + (s * .05).toFixed(1) + '" stroke-linejoin="round"/>' + specks +
      '<path d="M-' + (s * .3) + ' ' + (s * .1) + ' Q0 -' + (s * .5) + ' ' + (s * .25) + ' ' + (s * .05) + '" stroke="rgba(255,240,200,.6)" stroke-width="' + (s * .06).toFixed(1) + '" fill="none" stroke-linecap="round"/></g>';
  }

  // crinkled foil: specular glints and crease shading from stretched noise
  function foilFilters(k, seed, fx, fy) {
    return '<filter id="' + k + 's" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="' + fx + ' ' + fy + '" numOctaves="3" seed="' + seed + '" result="n"/>' +
      '<feSpecularLighting in="n" surfaceScale="7" specularConstant="1.25" specularExponent="22" lighting-color="#fff" result="s"><feDistantLight azimuth="250" elevation="58"/></feSpecularLighting>' +
      '<feComposite in="s" in2="SourceGraphic" operator="in"/></filter>' +
      '<filter id="' + k + 'd" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="' + fx + ' ' + fy + '" numOctaves="3" seed="' + seed + '" result="n"/>' +
      '<feDiffuseLighting in="n" surfaceScale="6" diffuseConstant="1.35" lighting-color="#fff" result="l"><feDistantLight azimuth="250" elevation="58"/></feDiffuseLighting>' +
      '<feComposite in="l" in2="SourceGraphic" operator="in"/></filter>';
  }

  /** A snack pack lying on its side, (L x 100). p = [foil, dark, flavour, highlight] */
  function packSide(L, p, hero, brand) {
    var f = id('pf'), s = id('ps'), r = id('pr'), b = id('pb'), c = id('pc'), k = id('pk'), cg = id('pg');
    var mid = L * .4, bw = L * .52;
    var teeth = function (x, dir) { var d = 'M' + x + ' 12'; for (var y = 12; y < 88; y += 4) d += ' L' + (x - dir * 3) + ' ' + (y + 2) + ' L' + x + ' ' + (y + 4); return d; };
    return '<defs>' +
      '<linearGradient id="' + f + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + p[1] + '"/><stop offset=".14" stop-color="' + p[0] + '"/><stop offset=".33" stop-color="' + p[3] + '"/>' +
        '<stop offset=".52" stop-color="' + p[0] + '"/><stop offset=".86" stop-color="' + p[1] + '"/><stop offset="1" stop-color="#1a0605"/></linearGradient>' +
      '<linearGradient id="' + s + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".13" stop-color="#000" stop-opacity="0"/>' +
        '<stop offset=".87" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>' +
      '<pattern id="' + r + '" width="3.4" height="10" patternUnits="userSpaceOnUse"><rect width="1.5" height="10" fill="rgba(0,0,0,.3)"/><rect x="1.5" width=".8" height="10" fill="rgba(255,255,255,.18)"/></pattern>' +
      '<filter id="' + b + '" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.6"/></filter>' +
      '<radialGradient id="' + c + '" cx=".4" cy=".35" r=".85"><stop offset="0" stop-color="#ffdf8a"/><stop offset=".55" stop-color="#f3ad3e"/><stop offset="1" stop-color="#c9741c"/></radialGradient>' +
      foilFilters(k, (L * 3 + p[0].length) % 97, '.006', '.05') + grainFilter(cg, '.3', .55, 5, null) + '</defs>' +
      '<ellipse cx="' + (L / 2) + '" cy="93" rx="' + (L * .44) + '" ry="5" fill="rgba(0,0,0,.35)" filter="url(#' + b + ')"/>' +
      // crimped seals
      '<path d="' + teeth(5, 1) + ' L22 88 L22 12 Z" fill="' + p[1] + '"/><rect x="5" y="12" width="17" height="76" fill="url(#' + r + ')"/>' +
      '<path d="' + teeth(L - 5, -1) + ' L' + (L - 22) + ' 88 L' + (L - 22) + ' 12 Z" fill="' + p[1] + '"/><rect x="' + (L - 22) + '" y="12" width="17" height="76" fill="url(#' + r + ')"/>' +
      // pillow body, curvature and edge falloff
      '<path d="M20 13 C' + (L * .3) + ' 4 ' + (L * .7) + ' 4 ' + (L - 20) + ' 13 L' + (L - 20) + ' 87 C' + (L * .7) + ' 96 ' + (L * .3) + ' 96 20 87 Z" fill="url(#' + f + ')"/>' +
      '<path d="M20 13 C' + (L * .3) + ' 4 ' + (L * .7) + ' 4 ' + (L - 20) + ' 13 L' + (L - 20) + ' 87 C' + (L * .7) + ' 96 ' + (L * .3) + ' 96 20 87 Z" fill="url(#' + s + ')"/>' +
      // foil crinkles: crease shading multiplied in, glints on top
      '<path d="M20 13 C' + (L * .3) + ' 4 ' + (L * .7) + ' 4 ' + (L - 20) + ' 13 L' + (L - 20) + ' 87 C' + (L * .7) + ' 96 ' + (L * .3) + ' 96 20 87 Z" fill="#fff" filter="url(#' + k + 'd)" style="mix-blend-mode:multiply" opacity=".75"/>' +
      '<path d="M20 13 C' + (L * .3) + ' 4 ' + (L * .7) + ' 4 ' + (L - 20) + ' 13 L' + (L - 20) + ' 87 C' + (L * .7) + ' 96 ' + (L * .3) + ' 96 20 87 Z" fill="#000" filter="url(#' + k + 's)" opacity=".55"/>' +
      // foil wrinkles
      '<path d="M' + (L * .18) + ' 20 q10 30 -2 64 M' + (L * .62) + ' 16 q-8 34 4 70 M' + (L * .82) + ' 22 q6 28 -3 60" stroke="rgba(255,255,255,.14)" stroke-width="2" fill="none"/>' +
      '<path d="M' + (L * .2) + ' 22 q10 30 -2 62 M' + (L * .64) + ' 18 q-8 34 4 68" stroke="rgba(0,0,0,.14)" stroke-width="1.5" fill="none"/>' +
      // our wordmark: heavy italic white with an ink outline and a gold swoosh
      '<path d="M' + (mid - bw / 2) + ' 54 Q' + mid + ' 64 ' + (mid + bw / 2) + ' 50" stroke="#ffc928" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<text x="' + mid + '" y="45" text-anchor="middle" font-family="Arial Black,Impact,Arial,sans-serif" font-weight="900" font-style="italic" font-size="' + (L > 250 ? 26 : 22) + '"' +
        ' fill="#fff" stroke="#1d1d1d" stroke-width="3.2" paint-order="stroke" textLength="' + bw + '" lengthAdjust="spacingAndGlyphs">' + brand.toUpperCase() + '</text>' +
      '<rect x="' + (mid - bw * .36) + '" y="64" width="' + (bw * .72) + '" height="15" rx="7.5" fill="rgba(0,0,0,.55)"/>' +
      '<text x="' + mid + '" y="75" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="9.5" fill="#ffd54a" textLength="' + (bw * .6) + '" lengthAdjust="spacingAndGlyphs">' + p[2] + '</text>' +
      // product shot: chips at the right
      '<g filter="url(#' + cg + ')">' + chip(L - 58, 55, 21, -18, c) + chip(L - 38, 62, 17, 24, c) + '</g>' +
      // specular highlight on the foil
      '<ellipse cx="' + (L * .36) + '" cy="23" rx="' + (L * .26) + '" ry="5" fill="#fff" opacity=".38" filter="url(#' + b + ')"/>' +
      (hero ? '<g transform="translate(' + (L - 40) + ' 26)"><circle r="13" fill="#ffd54a" stroke="#b78100" stroke-width="1.5"/><text y="4" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="7.5" fill="#0d47a1">NEW</text></g>' : '');
  }

  /** The same pack standing up, front on (64 x 84): used as the game icon. */
  function packFront(p, brand) {
    var f = id('ff'), c = id('fc'), b = id('fb'), k = id('fk'), cg = id('fg');
    var words = brand.toUpperCase().split(' ');
    return '<svg class="pz-ico" viewBox="0 0 64 84" aria-hidden="true"><defs>' +
      '<linearGradient id="' + f + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + p[1] + '"/><stop offset=".25" stop-color="' + p[0] + '"/><stop offset=".42" stop-color="' + p[3] + '"/>' +
        '<stop offset=".6" stop-color="' + p[0] + '"/><stop offset="1" stop-color="' + p[1] + '"/></linearGradient>' +
      '<radialGradient id="' + c + '" cx=".4" cy=".35" r=".85"><stop offset="0" stop-color="#ffdf8a"/><stop offset=".55" stop-color="#f3ad3e"/><stop offset="1" stop-color="#c9741c"/></radialGradient>' +
      '<filter id="' + b + '"><feGaussianBlur stdDeviation="1.6"/></filter>' + foilFilters(k, 11, '.05', '.012') + grainFilter(cg, '.5', .5, 5, null) + '</defs>' +
      '<path d="M8 6 H56 L58 2 L60 6 L62 2 V12 Q60 42 62 72 V82 L60 78 L58 82 L56 78 H8 L6 82 L4 78 L2 82 V72 Q4 42 2 12 V2 L4 6 L6 2 Z" fill="url(#' + f + ')"/>' +
      '<path d="M8 6 H56 L58 2 L60 6 L62 2 V12 Q60 42 62 72 V82 L60 78 L58 82 L56 78 H8 L6 82 L4 78 L2 82 V72 Q4 42 2 12 V2 L4 6 L6 2 Z" fill="#fff" filter="url(#' + k + 'd)" style="mix-blend-mode:multiply" opacity=".75"/>' +
      '<path d="M8 6 H56 L58 2 L60 6 L62 2 V12 Q60 42 62 72 V82 L60 78 L58 82 L56 78 H8 L6 82 L4 78 L2 82 V72 Q4 42 2 12 V2 L4 6 L6 2 Z" fill="#000" filter="url(#' + k + 's)" opacity=".5"/>' +
      '<rect x="2" y="2" width="60" height="7" fill="rgba(0,0,0,.25)"/><rect x="2" y="75" width="60" height="7" fill="rgba(0,0,0,.25)"/>' +
      '<path d="M10 40 Q32 48 54 36" stroke="#ffc928" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<text x="32" y="25" text-anchor="middle" font-family="Arial Black,Impact,sans-serif" font-weight="900" font-style="italic" font-size="12" fill="#fff" stroke="#1d1d1d" stroke-width="2" paint-order="stroke" textLength="44" lengthAdjust="spacingAndGlyphs">' + words[0] + '</text>' +
      '<text x="32" y="37" text-anchor="middle" font-family="Arial Black,Impact,sans-serif" font-weight="900" font-style="italic" font-size="10" fill="#fff" stroke="#1d1d1d" stroke-width="2" paint-order="stroke" textLength="44" lengthAdjust="spacingAndGlyphs">' + (words[1] || '') + '</text>' +
      '<text x="32" y="48" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="5.5" fill="#ffd54a">' + p[2] + '</text>' +
      '<g filter="url(#' + cg + ')">' + chip(24, 62, 11, -14, c) + chip(39, 64, 10, 20, c) + '</g>' +
      '<ellipse cx="22" cy="18" rx="6" ry="16" fill="#fff" opacity=".3" filter="url(#' + b + ')"/></svg>';
  }

  /* ---------- texture filters: SVG noise + lighting gives a baked / crinkled surface instead of flat fills ---------- */
  // surface grain lit from the top left, multiplied into whatever it's applied to
  function grainFilter(fid, freq, depth, seed, warp) {
    return '<filter id="' + fid + '" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">' +
      (warp ? '<feTurbulence type="fractalNoise" baseFrequency="' + warp[0] + '" numOctaves="2" seed="' + seed + '" result="w"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="w" scale="' + warp[1] + '" xChannelSelector="R" yChannelSelector="G" result="shape"/>'
        : '<feOffset in="SourceGraphic" result="shape"/>') +
      '<feTurbulence type="fractalNoise" baseFrequency="' + freq + '" numOctaves="3" seed="' + (seed + 7) + '" result="g"/>' +
      '<feDiffuseLighting in="g" surfaceScale="' + depth + '" diffuseConstant="1.5" lighting-color="#fff" result="l"><feDistantLight azimuth="225" elevation="42"/></feDiffuseLighting>' +
      '<feBlend in="shape" in2="l" mode="multiply" result="t"/><feComposite in="t" in2="shape" operator="in"/></filter>';
  }

  /** Chocolate chip cookie seen from above (100 x 100). Bitten shows a bite and crumbs. */
  function cookie(bitten, seed) {
    seed = seed || 4;
    var g = id('kg'), f = id('kf'), c = id('kc'), m = id('km'), b = id('kb'), d = id('kd');
    // chocolate chunks: [x, y, size, rotation]
    var CH = [[38, 34, 7, 10], [60, 30, 6, 60], [70, 52, 7.5, 30], [47, 52, 6.5, 80], [30, 58, 6, 140], [56, 70, 7, 200], [40, 74, 5, 250], [66, 40, 4, 120], [26, 42, 4.5, 300], [50, 40, 3.8, 170], [74, 66, 4.2, 20]];
    var chunk = function (x, y, s, r) { // a lumpy five-sided chunk
      var p = [[0, -1], [.95, -.35], [.7, .85], [-.6, .9], [-1, -.2]].map(function (q, i) { var k = s * (0.85 + ((i * 7 + x) % 5) * .07); return (q[0] * k).toFixed(1) + ' ' + (q[1] * k).toFixed(1); });
      return '<path d="M' + p.join(' L') + ' Z" transform="translate(' + x + ' ' + y + ') rotate(' + r + ')"/>';
    };
    var chunks = CH.map(function (q) { return chunk(q[0], q[1], q[2], q[3]); }).join('');
    var cookieBody =
      '<circle cx="50" cy="50" r="41" fill="url(#' + g + ')" filter="url(#' + f + ')"/>' +
      // the dough browns and sinks around each chunk
      '<g fill="#7a3f14" opacity=".45" filter="url(#' + b + ')" transform="translate(1.2 1.6)">' + chunks + '</g>' +
      '<g fill="#3a1f10" filter="url(#' + c + ')">' + chunks + '</g>' +
      // a couple of bake cracks
      '<path d="M30 46 q8 -4 14 2 M58 60 q6 6 14 2 M44 28 q4 6 0 12" stroke="#9a5420" stroke-width="1.4" fill="none" opacity=".55" filter="url(#' + d + ')"/>';
    return '<svg class="pz-ico" viewBox="0 0 100 100" aria-hidden="true"><defs>' +
      '<radialGradient id="' + g + '" cx=".44" cy=".4" r=".62"><stop offset="0" stop-color="#f6d39b"/><stop offset=".5" stop-color="#e9b26a"/><stop offset=".8" stop-color="#cf8a40"/><stop offset="1" stop-color="#9c561f"/></radialGradient>' +
      grainFilter(f, '.16', 1.5, seed, ['.04', 6]) +
      '<filter id="' + c + '" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">' +
        '<feTurbulence type="fractalNoise" baseFrequency=".25" numOctaves="2" seed="' + (seed + 2) + '" result="n"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="blob"/>' +
        '<feGaussianBlur in="blob" stdDeviation="1.1" result="bl"/>' +
        '<feSpecularLighting in="bl" surfaceScale="5" specularConstant="1" specularExponent="16" lighting-color="#fff2e0" result="s"><feDistantLight azimuth="225" elevation="48"/></feSpecularLighting>' +
        '<feComposite in="s" in2="blob" operator="in" result="si"/>' +
        '<feComposite in="blob" in2="si" operator="arithmetic" k1="0" k2="1" k3=".7" k4="0"/></filter>' +
      '<filter id="' + b + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>' +
      '<filter id="' + d + '"><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="2" seed="' + seed + '" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>' +
      '<mask id="' + m + '"><rect width="100" height="100" fill="#fff"/><circle cx="90" cy="20" r="17" fill="#000"/><circle cx="76" cy="9" r="9" fill="#000"/><circle cx="97" cy="36" r="9" fill="#000"/></mask></defs>' +
      '<ellipse cx="52" cy="92" rx="38" ry="5" fill="rgba(60,30,10,.35)" filter="url(#' + b + ')"/>' +
      (bitten ? '<g mask="url(#' + m + ')">' + cookieBody + '</g>' +
        '<g fill="#d69a52" filter="url(#' + d + ')"><circle cx="84" cy="44" r="2.2"/><circle cx="70" cy="22" r="1.6"/><circle cx="90" cy="52" r="1.3"/><circle cx="62" cy="12" r="1.2"/></g>' +
        '<circle cx="78" cy="40" r="1.6" fill="#3a1f10"/>' : cookieBody) + '</svg>';
  }

  /** A little pile of candy-coated chocolate drops (icon). */
  function drops() {
    var cols = [['#e53935', '#a31d1a'], ['#fbc02d', '#c08b00'], ['#1e88e5', '#0d5aa7'], ['#43a047', '#24702a'], ['#8e24aa', '#5c1470']];
    var at = [[30, 60, 15], [56, 58, 15], [43, 40, 15], [70, 40, 13], [18, 38, 12]], out = '', g = '';
    at.forEach(function (a, i) { var gid = id('dg'); g += '<radialGradient id="' + gid + '" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".18" stop-color="' + cols[i][0] + '"/><stop offset="1" stop-color="' + cols[i][1] + '"/></radialGradient>';
      out += '<ellipse cx="' + a[0] + '" cy="' + (a[1] + 3) + '" rx="' + a[2] + '" ry="' + (a[2] * .55) + '" fill="rgba(0,0,0,.25)"/><ellipse cx="' + a[0] + '" cy="' + a[1] + '" rx="' + a[2] + '" ry="' + (a[2] * .78) + '" fill="url(#' + gid + ')"/>'; });
    return '<svg class="pz-ico" viewBox="0 0 90 80" aria-hidden="true"><defs>' + g + '</defs>' + out + '</svg>';
  }

  DP.ART = { packSide: packSide, packFront: packFront, cookie: cookie, drops: drops };
})();

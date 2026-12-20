// The look-back: hold the up arrow on land and the whole route he has walked shows in miniature below him, one post
// for each checkpoint with its name and a light that grows brighter at night. The banyan seed he planted at the lake
// has become a pink Ritulo sprout. Nothing here changes the game; it only reads where he has been.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js'), U = T.u || require('./util.js'), world = T.world || require('./world.js');

  // The posts of every checkpoint he has passed, in order.
  function posts(maxX) {
    var out = [], n = C.checkpointsUpTo(maxX);
    for (var i = 1; i <= n; i++) { var cp = C.checkpoint(i); out.push({ n: i, id: cp.id, name: cp.name, x: cp.x }); }
    return out;
  }
  function reuseThreads(list, finds) {
    var collected = new Set(finds), latest = Object.create(null), threads = [];
    list.forEach(function (post) {
      var cp = C.checkpoint(post.n);
      if (!collected.has(cp.id)) return;
      (cp.reuseFrom || []).forEach(function (kind) {
        if (latest[kind]) threads.push({ from: latest[kind], to: post });
      });
      latest[cp.sketch] = post;
    });
    return threads;
  }

  function drawThreads(threads, px, lightY, ceiling) {
    if (!threads.length) return;
    var newest = threads[threads.length - 1].to.n;
    g.save();
    g.strokeStyle = C.RITULO.pink;
    g.lineCap = 'round';
    threads.forEach(function (edge) {
      var x0 = px(edge.from.x), x1 = px(edge.to.x), y0 = lightY(edge.from.x), y1 = lightY(edge.to.x);
      var arch = Math.max(ceiling, Math.min(y0, y1) - Math.min(58, 12 + (x1 - x0) * 0.12));
      g.globalAlpha = edge.to.n === newest ? 1 : 0.57;
      g.lineWidth = edge.to.n === newest ? 2.2 : 1.35;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2, arch, x1, y1); g.stroke();
    });
    g.restore();
  }

  var cv = null, g = null, W = 0, H = 0, dpr = 1, lastCount = -1, page = 0, pageCount = 1;
  function pageBy(delta) { page = Math.max(0, Math.min(pageCount - 1, page + delta)); }
  function init() {
    cv = document.getElementById('look'); if (!cv) return;
    g = cv.getContext('2d');
    window.addEventListener('resize', size); size();
  }
  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }

  function draw(v) {
    if (!cv) return;
    var a = v.reduced ? (v.a >= 0.5 ? 1 : 0) : v.a;
    cv.style.opacity = a.toFixed(3);
    cv.setAttribute('aria-hidden', a < 0.01 ? 'true' : 'false');
    if (a < 0.01) return;
    if (cv.clientWidth !== W || cv.clientHeight !== H) size();
    var list = posts(v.maxX);
    if (list.length !== lastCount) { lastCount = list.length; cv.setAttribute('aria-label', 'Looking back. Checkpoints so far: ' + list.map(function (p) { return p.name; }).join(', ') + '. Pink threads connect finds to later rests that reuse them.'); }

    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var threads = reuseThreads(list, v.finds);
    var padL = W * 0.06, padR = W * 0.06;
    // Everything is laid out above the arrow pad, measured where it really sits, so no post, number or name is ever
    // covered by it: the status line, then the names, then the route with its numbers beneath the trail.
    var padEl = document.querySelector('.pad'), padTop = H * 0.8;
    if (padEl) padTop = padEl.getBoundingClientRect().top - cv.getBoundingClientRect().top;
    var areaBottom = Math.max(60, Math.min(H - 6, padTop - 6)), statusH = 20;
    var routeShare = Math.max(32, Math.min(90, (areaBottom - statusH) * 0.4));
    var threadRoom = threads.length ? Math.max(0, Math.min(14, areaBottom - routeShare - statusH - 24)) : 0;
    var postHeight = routeShare >= 60 ? 15 : 6, bottom = areaBottom - 16, top = bottom - (routeShare - 16 - postHeight);
    var X = Math.max(v.maxX, v.x, 1000) + 400;
    function px(x) { return padL + (W - padL - padR) * x / X; }
    // the profile: heights of the trail along the way, sampled evenly
    var N = 160, hs = [], lo = Infinity, hi = -Infinity, i;
    for (i = 0; i <= N; i++) { var h = world.surface(X * i / N); hs.push(h); if (h < lo) lo = h; if (h > hi) hi = h; }
    function py(h) { return bottom - (bottom - top) * (h - lo) / Math.max(1, hi - lo); }
    var night = v.night;
    g.fillStyle = 'rgba(20,14,37,' + (0.79 + 0.1 * night) + ')'; g.fillRect(0, 0, W, H);
    g.beginPath(); g.moveTo(px(0), bottom + 18);
    for (i = 0; i <= N; i++) g.lineTo(px(X * i / N), py(hs[i]));
    g.lineTo(px(X), bottom + 18); g.closePath();
    g.fillStyle = 'rgba(252,250,244,0.14)'; g.fill();
    g.beginPath();
    for (i = 0; i <= N; i++) { var xx = px(X * i / N), yy = py(hs[i]); if (i) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
    g.strokeStyle = 'rgba(252,250,244,0.82)'; g.lineWidth = 1.6; g.stroke();

    g.font = '12px "Iowan Old Style", Palatino, Georgia, serif';
    var angle = -Math.PI / 18, maxWidth = 0, labelLeft = 12;
    var nameTop = statusH, nameBottom = top - postHeight - 6 - threadRoom;
    list.forEach(function (p) { maxWidth = Math.max(maxWidth, g.measureText(p.n + '. ' + p.name).width); });
    maxWidth = Math.min(maxWidth, Math.max(1, W - labelLeft - 12) / Math.cos(angle));
    var rowHeight = Math.max(18, maxWidth * Math.sin(-angle) + 16);
    // in a window too short for the full tilt, the names lean less so one row still fits
    if (nameBottom - nameTop < rowHeight) {
      rowHeight = Math.max(18, nameBottom - nameTop);
      angle = -Math.asin(Math.max(0, Math.min(Math.PI / 18, (rowHeight - 16) / Math.max(1, maxWidth))));
    }
    var colWidth = Math.max(1, maxWidth * Math.cos(angle) + 18);
    var columns = Math.max(1, Math.floor((W - labelLeft - 12) / colWidth));
    // names lean the same way, so only the first row needs the tilt's height; later rows sit 18 px apart
    var ROW_GAP = 18, rows = Math.max(1, 1 + Math.floor((nameBottom - nameTop - rowHeight) / ROW_GAP));
    var pageSize = columns * rows;
    pageCount = Math.max(1, Math.ceil(list.length / pageSize));
    page = Math.min(page, pageCount - 1);
    drawThreads(threads, px, function (x) { return py(world.surface(x)) - postHeight - 2; }, nameBottom);
    // Posts remain visible while the name pages change.
    list.forEach(function (p) {
      var x = px(p.x), y = py(world.surface(p.x));
      var lightY = y - postHeight - 2;
      g.strokeStyle = 'rgba(252,250,244,0.8)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - postHeight); g.stroke();
      var glow = 0.35 + 0.65 * night, gr = g.createRadialGradient(x, lightY, 0, x, lightY, postHeight < 15 ? 4 : 11);
      gr.addColorStop(0, 'rgba(255,224,160,' + glow + ')'); gr.addColorStop(1, 'rgba(255,224,160,0)');
      g.fillStyle = gr; g.fillRect(x - 12, lightY - 12, 24, 24);
      g.fillStyle = '#fff1c8'; g.beginPath(); g.arc(x, lightY, 2.4, 0, 6.3); g.fill();
      if (p.id === 'lake' && v.sprout > 0.01) sprout(x + 7, y, v.sprout);
    });

    var lastNumberEnd = -Infinity;
    list.slice(page * pageSize, (page + 1) * pageSize).forEach(function (p, i) {
      var label = p.n + '. ' + p.name;
      var width = Math.min(g.measureText(label).width, maxWidth);
      var x = labelLeft + (i % columns) * colWidth, y = nameTop + rowHeight + ROW_GAP * Math.floor(i / columns) - 4;
      g.save(); g.translate(x, y); g.rotate(angle); g.textAlign = 'left';
      g.fillStyle = 'rgba(252,250,244,0.95)'; g.fillText(label, 0, 0, width); g.restore();
      var postX = px(p.x), postY = py(world.surface(p.x));
      var numberHalf = g.measureText(String(p.n)).width / 2;
      if (postX - numberHalf >= lastNumberEnd + 2) {
        g.fillStyle = '#fff1c8'; g.textAlign = 'center'; g.fillText(String(p.n), postX, postY + 13);
        lastNumberEnd = postX + numberHalf;
      }
    });

    // he is the bright ring, and the rope team trails behind him
    var hx = px(v.x), hy = py(world.surface(v.x));
    for (i = 1; i <= v.team; i++) { g.fillStyle = 'rgba(252,250,244,0.7)'; g.beginPath(); g.arc(px(Math.max(0, v.x - i * X * 0.006)), py(world.surface(Math.max(0, v.x - i * X * 0.006))) - 3, 1.8, 0, 6.3); g.fill(); }
    g.strokeStyle = '#FFBCD6'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy - 4, 5, 0, 6.3); g.stroke();

    g.textAlign = 'left'; g.fillStyle = 'rgba(252,250,244,0.9)'; g.font = '12px -apple-system, "SF Pro Text", system-ui, sans-serif';
    var alt = v.alt.toLocaleString('en-US');
    var status = W < 500 ? 'Day ' + v.day + '  \u00b7  ' + alt + ' m  \u00b7  ' + v.finds.length + ' finds  \u00b7  team ' + v.team : 'Looking back  \u00b7  Day ' + v.day + '  \u00b7  ' + alt + ' m  \u00b7  ' + v.finds.length + ' finds in the satchel  \u00b7  rope team of ' + v.team;
    if (pageCount > 1) status += '  \u00b7  Names ' + (page + 1) + '/' + pageCount + (W < 500 ? '  \u2190/\u2192' : '  \u00b7  \u2190/\u2192 page');
    g.fillText(status, padL, 14, W - padL - padR);
  }

  // The Ritulo sprout: a stem and two pink leaves, drawn in the same pink as the mark; k is how grown it is, 0..1.
  function sprout(x, y, k) {
    var s = 0.4 + 0.9 * k;
    g.strokeStyle = '#22211D'; g.fillStyle = '#FFBCD6'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 12 * s); g.strokeStyle = '#8fc47a'; g.lineWidth = 1.6; g.stroke();
    g.strokeStyle = '#22211D'; g.lineWidth = 0.9;
    [[1, 0.6], [-1, 0.2]].forEach(function (l) {
      g.beginPath(); g.ellipse(x + l[0] * 4.5 * s, y - 12 * s * (0.55 + l[1] * 0.5), 5 * s, 2.4 * s, l[0] * -0.5, 0, 6.3); g.fill(); g.stroke();
    });
  }

  T.look = { init: init, draw: draw, posts: posts, reuseThreads: reuseThreads, pageBy: pageBy };
  if (typeof module === 'object' && module.exports) module.exports = T.look;
})();

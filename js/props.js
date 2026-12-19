// Scenery for chapters 5 to 8 and the camps of the climb, built from primitives like the first slice's props.
// Each builder returns a group in local coordinates (x along the trail, y up from the ground, z toward the camera);
// the caller places it. ctx owns the bookkeeping: ctx.own(geometry) for disposal, ctx.tinted(material) for the
// storm and night darkening, ctx.glow(...) and ctx.smoke(...) for lights and chimneys that change with the hour.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var U = T.u, G = T.gfx;

  function pal(S) {
    var sil = S.silhouette;
    return {
      wood: U.mix(S.cols[5], '#6b4a34', sil ? 0.25 : 0.65),
      stone: sil ? U.mix(S.cols[2], S.ink, 0.2) : '#a39e94',
      stoneLight: sil ? U.mix(S.cols[1], S.ink, 0.1) : '#c9c3b6',
      roof: U.mix(S.cols[2], S.ink, 0.25),
      rock: sil ? U.mix(S.cols[3], S.ink, 0.35) : '#8d8794',
      ice: U.mix(S.snow, '#9fd3ee', sil ? 0.3 : 0.5),
      iceDeep: sil ? U.mix('#6a8fc8', S.ink, 0.25) : '#6fb2dc',
      win: sil ? '#ffcf8a' : '#ffe3a8',
      flags: sil ? ['#ffcf8a', '#ff9fb8', '#f4cfd2', '#9fd3ee', '#cf7b88'] : ['#ffffff', '#6fb7e0', '#d8604a', '#8fc47a', '#f0c84a']
    };
  }
  function mesh(ctx, parts) { return new THREE.Mesh(ctx.own(G.merge(parts)), ctx.tinted(G.mat({}))); }

  // A cheap house: walls, a hipped roof and a lit window. The chimney's smoke is registered with the caller.
  function house(ctx, S, P, w, h, d, tone) {
    var g = new THREE.Group(), wall = U.mix(P.stoneLight, P.wood, tone), roof = U.mix(P.roof, P.wood, 0.3 * tone);
    g.add(mesh(ctx, [
      { g: G.box(w, h, d), c: wall, p: [0, h / 2, 0] },
      { g: G.cone(Math.max(w, d) * 0.82, h * 0.55, 4), c: roof, p: [0, h + h * 0.27, 0], r: [0, Math.PI / 4, 0], s: [w / Math.max(w, d) * 1.05, 1, d / Math.max(w, d) * 1.05] },
      { g: G.box(0.7, 1.4, 0.2), c: P.wood, p: [-w * 0.2, 0.7, d / 2 + 0.05] },
      { g: G.box(0.5, 1.2, 0.35), c: P.rock, p: [w * 0.3, h + h * 0.4, 0] }
    ]));
    ctx.glow(g, [w * 0.2, h * 0.58, d / 2 + 0.12], 1.5, P.win, 0.9);
    ctx.glow(g, [-w * 0.2, 0.9, d / 2 + 0.12], 1.4, P.win, 0.6);
    ctx.smoke(g, [w * 0.3, h + h * 0.8, 0]);
    return g;
  }

  // ---- chapter V: the waterfall cave ----------------------------------------------------------------------
  // A cliff with a falling curtain of water, and a low ceiling of rock over the trail so the walk goes under it.
  // groundAt(u) is the ground height at scene x u, in scene units.
  function cave(ctx, S, groundAt, x0, x1, fallX) {
    var P = pal(S), g = new THREE.Group(), parts = [], i;
    var rockDark = S.silhouette ? S.cols[3] : U.mix(P.rock, S.ink, 0.3), rockMid = S.silhouette ? S.cols[2] : U.mix(P.rock, S.ink, 0.12);
    var baseY = groundAt(fallX);
    // the cliff behind the fall, taller than the view
    parts.push({ g: G.box(x1 - x0 + 40, 60, 6), c: rockMid, p: [(x0 + x1) / 2, baseY + 24, -11] });
    for (i = 0; i < 9; i++) parts.push({ g: G.ico(7 + (i % 3) * 3, 1), c: i % 2 ? rockMid : rockDark, p: [x0 - 10 + i * ((x1 - x0 + 20) / 8), baseY + 16 + (i * 7 % 5) * 3, -7.5], s: [1.2, 1.5, 0.7] });
    // the back wall of the cave and its dark mouth, in front of the cliff
    parts.push({ g: G.box(x1 - x0 - 10, 16, 1), c: rockDark, p: [(x0 + x1) / 2, baseY + 7, -5.6] });
    // The ceiling is one ribbon that follows the slope of the ground: a front face and an underside, rising at both mouths.
    var cols = Math.ceil((x1 - x0) / 4) + 1, cp = new Float32Array(cols * 9), cc = new Float32Array(cols * 9), ci = [];
    var faceC = U.hex(U.mix(rockDark, rockMid, 0.3)), underC = U.hex(rockDark);
    for (i = 0; i < cols; i++) {
      var cx0 = Math.min(x1, x0 + i * 4), edge = Math.min(1, Math.min(cx0 - x0, x1 - cx0) / 36), yb = groundAt(cx0) + 7.2 + (1 - edge) * 4;
      cp.set([cx0, yb + 5, 2.2, cx0, yb, 2.2, cx0, yb + 1.5, -6], i * 9);
      cc.set([faceC[0], faceC[1], faceC[2], faceC[0], faceC[1], faceC[2], underC[0], underC[1], underC[2]], i * 9);
      if (i < cols - 1) { var q = i * 3; ci.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); }
    }
    var ceilGeo = ctx.own(new THREE.BufferGeometry());
    ceilGeo.setAttribute('position', new THREE.BufferAttribute(cp, 3)); ceilGeo.setAttribute('color', new THREE.BufferAttribute(cc, 3)); ceilGeo.setIndex(ci);
    g.add(new THREE.Mesh(ceilGeo, ctx.tinted(G.mat({}))));
    for (var u = x0 + 12; u < x1 - 12; u += 9) {
      if ((u * 7 | 0) % 3 === 0) continue;
      var edge2 = Math.min(1, Math.min(u - x0, x1 - u) / 36);
      parts.push({ g: G.cone(0.5 + (u * 3 % 4) * 0.12, 1.8 + (u * 5 % 3) * 0.7, 5), c: rockDark, p: [u, groundAt(u) + 7.2 + (1 - edge2) * 4 - 0.8, 0.4 + (u % 3)], r: [Math.PI, 0, 0] });
    }
    g.add(mesh(ctx, parts));
    // crystals that glow a little in the dark
    var cr = [];
    for (i = 0; i < 9; i++) {
      var cx = x0 + 14 + (x1 - x0 - 28) * ((i * 37 % 100) / 100), cgy = groundAt(cx);
      cr.push({ g: G.cone(0.35, 1.3 + (i % 3) * 0.5, 4), c: S.silhouette ? '#9fe6ff' : '#bff0ff', p: [cx, cgy + 0.6, -4.8 + (i % 2) * 0.4], r: [0, 0, (i % 3 - 1) * 0.25] });
      ctx.glow(g, [cx, cgy + 1.2, -4.4], 3.2, '#9fe6ff', 0.5);
    }
    g.add(new THREE.Mesh(ctx.own(G.merge(cr)), G.mat({})));
    // the falling water: a curtain with scrolling streaks, in front of him so he walks behind it
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
    var c2 = cv.getContext('2d'); c2.clearRect(0, 0, 128, 256);
    var gr = c2.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c2.fillStyle = gr; c2.fillRect(0, 0, 128, 256);
    for (i = 0; i < 70; i++) {
      var sx = (U.hash(i, 5) * 128) | 0, sy = (U.hash(i, 6) * 256) | 0, sl = 50 + U.hash(i, 7) * 110, edge = 1 - Math.abs(sx - 64) / 64;
      c2.fillStyle = 'rgba(255,255,255,' + (0.25 + U.hash(i, 8) * 0.5) * (0.3 + edge) + ')'; c2.fillRect(sx, sy, 1 + (i % 2), sl);
      c2.fillRect(sx, sy - 256, 1 + (i % 2), sl);
    }
    var tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 3); ctx.own(tex);
    var fallMat = new THREE.MeshBasicMaterial({ map: tex, color: (function (c) { return new THREE.Color(c[0], c[1], c[2]).getHex(); })(U.mix(S.water[0], '#ffffff', 0.55)), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    var fallGeo = ctx.own(new THREE.PlaneGeometry(7, 40));
    var fall = new THREE.Mesh(fallGeo, fallMat); fall.position.set(fallX, baseY + 19, 1.1); fall.renderOrder = 8; g.add(fall);
    var fallBack = new THREE.Mesh(ctx.own(new THREE.PlaneGeometry(9, 40)), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.water[0]).getHex(), transparent: true, opacity: 0.35, depthWrite: false }));
    fallBack.position.set(fallX, baseY + 19, -9); g.add(fallBack);
    // mist at the foot: soft white sprites that breathe
    var mist = [];
    for (i = 0; i < 7; i++) {
      var m = new THREE.Mesh(ctx.own(new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ map: ctx.glowTex('#ffffff'), transparent: true, depthWrite: false, opacity: 0.3, fog: false }));
      m.scale.set(8 + i % 3 * 2, 5, 1); m.position.set(fallX + (i - 3) * 1.8, baseY + 1.5 + (i % 3) * 0.7, 1.6 + (i % 2) * 0.4); m.renderOrder = 9; g.add(m); mist.push(m);
    }
    g.userData.tex = tex; g.userData.mist = mist;
    return g;
  }

  // ---- chapter VI: the village -----------------------------------------------------------------------------
  function village(ctx, S, groundAt, x0, x1) {
    var P = pal(S), g = new THREE.Group(), n = 7, i;
    for (i = 0; i < n; i++) {
      var hx = x0 + 6 + (x1 - x0 - 12) * (i / (n - 1)) + ((i * 7) % 3 - 1) * 2, w = 5 + (i * 3 % 4), h = 3 + (i % 3) * 0.6, d = 4 + (i % 2) * 1.5;
      var hz = -4.6 - (i % 3) * 3.2, hs = house(ctx, S, P, w, h, d, 0.25 + (i % 3) * 0.2);
      hs.position.set(hx, groundAt(hx) - 0.2, hz); g.add(hs);
    }
    // a low stone wall along the near side and a few poles with prayer flags between them
    var wall = [], flags = [];
    for (var u = x0; u < x1; u += 3.2) if ((u * 3 | 0) % 7 > 1) wall.push({ g: G.box(3, 0.9 + (u * 5 % 3) * 0.2, 0.8), c: (u | 0) % 2 ? P.stone : P.stoneLight, p: [u, groundAt(u) + 0.35, -2.2] });
    var pole1 = x0 + 30, pole2 = x0 + 52;
    [pole1, pole2].forEach(function (px) { flags.push({ g: G.cyl(0.08, 0.1, 7, 4), c: P.wood, p: [px, groundAt(px) + 3.4, -2.8] }); });
    for (i = 0; i < 11; i++) {
      var t = (i + 0.5) / 11, fx = U.lerp(pole1, pole2, t), fy = U.lerp(groundAt(pole1), groundAt(pole2), t) + 6.6 - Math.sin(t * Math.PI) * 0.9;
      flags.push({ g: G.box(1.0, 0.8, 0.04), c: P.flags[i % P.flags.length], p: [fx, fy - 0.4, -2.8] });
    }
    g.add(mesh(ctx, wall.concat(flags)));
    // terrace steps behind the houses, cut per segment so each sits on the sloping ground instead of floating as one slab
    var ter = [];
    for (i = 0; i < 4; i++) for (var tx = x0 - 10; tx < x1 + 10; tx += 8) {
      if ((Math.floor(tx / 8) + i) % 3 === 0) continue;
      ter.push({ g: G.box(8, 0.7, 5), c: U.mix(S.grass, S.cols[3], i * 0.2), p: [tx + 4, groundAt(tx + 4) + 0.1 + i * 1.3, -11 - i * 5] });
    }
    g.add(mesh(ctx, ter));
    return g;
  }

  // ---- chapter VII: the cairn field ------------------------------------------------------------------------
  // Many small cairns and one large one, with a flag line. Returns the group; userData.topStone is the river stone he adds.
  function cairns(ctx, S, groundAt, x0, x1, mainX) {
    var P = pal(S), g = new THREE.Group(), parts = [], i, k;
    function stack(x, z, n, sc) {
      var gy = groundAt(x) - 0.1;
      for (var j = 0; j < n; j++) {
        var r = (1.0 - j * 0.14) * sc, c = j % 2 ? P.stone : P.stoneLight;
        parts.push({ g: G.ico(r, 1), c: c, p: [x + (U.hash(j + (x | 0), 3) - 0.5) * 0.15 * sc, gy + r * 0.3 + j * 0.62 * sc, z], s: [1.15, 0.6, 1.0] });
      }
    }
    for (i = 0; i < 26; i++) {
      var x = x0 + (x1 - x0) * U.hash(i, 31), z = -1.4 - U.hash(i, 32) * 9;
      if (Math.abs(x - mainX) < 3) continue;
      stack(x, z, 2 + (i % 4), 0.55 + U.hash(i, 33) * 0.5);
    }
    stack(mainX, -1.6, 6, 1.35);
    // prayer-flag string from the big cairn to a pole
    var pole = mainX - 16;
    parts.push({ g: G.cyl(0.09, 0.12, 6, 4), c: P.wood, p: [pole, groundAt(pole) + 2.9, -2.4] });
    for (k = 0; k < 9; k++) {
      var t = (k + 0.5) / 9, fx = U.lerp(pole, mainX, t), fy = U.lerp(groundAt(pole) + 5.7, groundAt(mainX) + 4.4, t) - Math.sin(t * Math.PI) * 0.7;
      parts.push({ g: G.box(0.9, 0.7, 0.04), c: P.flags[k % P.flags.length], p: [fx, fy - 0.3, -2.4] });
    }
    g.add(mesh(ctx, parts));
    var top = new THREE.Mesh(ctx.own(G.merge([{ g: G.ico(0.55, 1), c: U.mix(S.path, S.acc, 0.35), s: [1.3, 0.7, 1] }])), ctx.tinted(G.mat({})));
    top.position.set(mainX, groundAt(mainX) + 4.6, -1.6); top.visible = false; g.add(top); g.userData.topStone = top;
    return g;
  }

  // ---- chapter VIII: the glacier lake -----------------------------------------------------------------------
  // Ice cliffs on the far shore, floes on the water and a sprout where he plants the seed.
  function glacier(ctx, S, waterY, x0, x1) {
    var P = pal(S), g = new THREE.Group(), parts = [], i;
    for (i = 0; i < 16; i++) {
      var x = x0 + (x1 - x0) * U.hash(i, 51), z = -255 - U.hash(i, 52) * 70, w = 16 + U.hash(i, 53) * 26, h = 7 + U.hash(i, 54) * 15;
      parts.push({ g: G.ico(w * 0.5, 1), c: i % 3 ? P.ice : U.mix(P.ice, '#ffffff', 0.5), p: [x, waterY + h * 0.2, z], s: [1, h / (w * 0.5), 0.8] });
    }
    g.add(mesh(ctx, parts));
    var floes = [];
    for (i = 0; i < 12; i++) {
      var fx = x0 + 60 + (x1 - x0 - 120) * U.hash(i, 61), fz = -14 - U.hash(i, 62) * 90, fw = 1.2 + U.hash(i, 63) * 3;
      floes.push({ g: G.box(fw, 0.5, fw * 0.8), c: i % 2 ? '#ffffff' : P.ice, p: [fx, waterY + 0.05, fz], r: [0, U.hash(i, 64) * 3, 0] });
    }
    g.add(mesh(ctx, floes));
    return g;
  }

  // The Ritulo sprout: a stem and two pink leaves, the same pink as the mark. Grown by scale from the caller.
  function sprout(ctx) {
    var g = new THREE.Group();
    g.add(new THREE.Mesh(ctx.own(G.merge([
      { g: G.cyl(0.06, 0.09, 1.6, 5), c: '#6f9a5a', p: [0, 0.8, 0] },
      { g: G.ico(0.5, 1), c: '#FFBCD6', p: [0.45, 1.65, 0], s: [1.1, 0.35, 0.8], r: [0, 0, 0.5] },
      { g: G.ico(0.42, 1), c: '#FFBCD6', p: [-0.4, 1.35, 0], s: [1.1, 0.35, 0.8], r: [0, 0, -0.5] }
    ])), G.mat({})));
    return g;
  }

  // ---- the camps of the climb --------------------------------------------------------------------------------
  // place 0..5 follows the pool in the route data; each stands on level ground by design (see the plateau calculation in world.js).
  var CAMPS = [
    function bivouac(ctx, S, P, g) {                                        // a tent, a fire and a lantern post
      g.add(mesh(ctx, [
        { g: G.cone(3.2, 3.6, 4), c: S.silhouette ? '#cf7b88' : '#d8604a', p: [3, 1.8, -1.2], r: [0, Math.PI / 4, 0], s: [1.2, 1, 0.9] },
        { g: G.cyl(0.07, 0.07, 3.2, 4), c: P.wood, p: [-3.2, 1.6, 1.4] },
        { g: G.box(1.4, 0.35, 0.5), c: P.wood, p: [-1.6, 0.2, 1.3] }, { g: G.box(1.4, 0.35, 0.5), c: P.wood, p: [-1.6, 0.2, 2.2] }
      ]));
      var fire = new THREE.Mesh(ctx.own(G.merge([{ g: G.cone(0.35, 0.9, 5), c: '#ffb04a', p: [0, 0.45, 0] }, { g: G.cone(0.22, 0.7, 5), c: '#ffe08a', p: [0.05, 0.4, 0.05] }, { g: G.ico(0.35, 0), c: P.rock, p: [-0.5, 0.1, 0.2] }, { g: G.ico(0.3, 0), c: P.rock, p: [0.5, 0.1, -0.1] }])), ctx.material(G.mat({})));
      fire.position.set(-0.2, 0, 1.6); g.add(fire);
      ctx.glow(g, [-0.2, 1.4, 1.8], 7, '#ffb04a', 0.55); ctx.glow(g, [-3.2, 3.3, 1.5], 3.5, '#ffd9a0', 0.8);
    },
    function ledge(ctx, S, P, g) {                                          // a rock ledge above a sea of cloud
      var parts = [{ g: G.box(16, 0.8, 4), c: P.stoneLight, p: [0, -0.1, 1.2] }];
      for (var i = 0; i < 5; i++) parts.push({ g: G.cyl(0.08, 0.1, 1.4, 4), c: P.wood, p: [-6 + i * 3, 0.8, 3.1] });
      parts.push({ g: G.box(13, 0.07, 0.07), c: P.wood, p: [0, 1.3, 3.1] }, { g: G.box(13, 0.07, 0.07), c: P.wood, p: [0, 0.8, 3.1] });
      g.add(mesh(ctx, parts));
      for (var c = 0; c < 12; c++) {
        var m = new THREE.Mesh(ctx.own(new THREE.PlaneGeometry(1, 1)), ctx.material(new THREE.MeshBasicMaterial({ map: ctx.glowTex(S.cloud), transparent: true, depthWrite: false, opacity: 0.85, fog: false })));
        m.scale.set(44 + (c * 13 % 22), 10 + c % 3 * 3, 1); m.position.set(-90 + c * 17, -9 - (c % 3) * 3, -22 - (c * 11 % 40)); m.renderOrder = -6; g.add(m);
      }
    },
    function ladder(ctx, S, P, g) {                                         // an ice wall with a ladder tied to it
      g.add(mesh(ctx, [
        { g: G.ico(6, 1), c: P.ice, p: [3, 4, -4.5], s: [1.4, 1.3, 0.6] }, { g: G.ico(3.5, 1), c: U.mix(P.ice, '#ffffff', 0.5), p: [-3, 2.5, -6], s: [1.2, 1, 0.6] },
        { g: G.box(0.14, 7, 0.14), c: P.wood, p: [-0.4, 3.3, -0.9], r: [0, 0, -0.18] }, { g: G.box(0.14, 7, 0.14), c: P.wood, p: [0.6, 3.3, -0.9], r: [0, 0, -0.18] },
        { g: G.box(1.4, 0.7, 0.9), c: P.iceDeep, p: [-4.5, 0.05, 0.6] }
      ].concat([0, 1, 2, 3, 4, 5].map(function (r) { return { g: G.box(1.1, 0.1, 0.1), c: P.wood, p: [0.1 - r * 0.1, 0.8 + r * 1.0, -0.9], r: [0, 0, -0.18] }; }))));
    },
    function bench(ctx, S, P, g) {                                          // a bench that faces the next peak
      g.add(mesh(ctx, [
        { g: G.box(2.6, 0.18, 0.7), c: P.wood, p: [0, 0.8, 0.8] }, { g: G.box(2.6, 0.5, 0.12), c: P.wood, p: [0, 1.25, 0.45] },
        { g: G.box(0.14, 0.8, 0.6), c: P.wood, p: [-1.1, 0.4, 0.8] }, { g: G.box(0.14, 0.8, 0.6), c: P.wood, p: [1.1, 0.4, 0.8] },
        { g: G.cone(26, 62, 5), c: U.mix(S.cols[0], S.snow, 0.5), p: [70, 30, -170], s: [1, 1, 0.5] }
      ]));
    },
    function hut(ctx, S, P, g) {                                            // a herder's stone hut, a pen and smoke
      var hs = house(ctx, S, P, 6, 3, 4.5, 0.15); hs.position.set(0, -0.1, -2); g.add(hs);
      var pen = [];
      for (var i = 0; i < 6; i++) pen.push({ g: G.cyl(0.07, 0.09, 1.3, 4), c: P.wood, p: [4.5 + i * 1.1, 0.6, 0.6] });
      pen.push({ g: G.box(6, 0.07, 0.07), c: P.wood, p: [7, 1.0, 0.6] }, { g: G.box(6, 0.07, 0.07), c: P.wood, p: [7, 0.55, 0.6] });
      g.add(mesh(ctx, pen));
    },
    function icecave(ctx, S, P, g) {                                        // an arch of blue ice with a glow inside
      var parts = [{ g: G.ico(5, 1), c: P.ice, p: [-4.4, 3.6, -3.4], s: [0.9, 1.3, 0.8] }, { g: G.ico(5, 1), c: P.ice, p: [4.4, 3.6, -3.4], s: [0.9, 1.3, 0.8] }, { g: G.ico(5.2, 1), c: U.mix(P.ice, '#ffffff', 0.35), p: [0, 8.2, -3.6], s: [1.5, 0.55, 0.8] },
        { g: G.box(8, 6.5, 0.8), c: P.iceDeep, p: [0, 3.2, -6.4] }];
      for (var i = 0; i < 9; i++) parts.push({ g: G.box(0.5 + i % 3 * 0.2, 0.05, 0.02), c: '#ffffff', p: [-3 + i * 0.75, 1.6 + (i * 5 % 4) * 0.9, -5.95] });
      g.add(mesh(ctx, parts));
      ctx.glow(g, [0, 3, -4.5], 11, '#9fe6ff', 0.6);
    }
  ];
  function camp(ctx, S, place) {
    var g = new THREE.Group(), P = pal(S);
    CAMPS[place % CAMPS.length](ctx, S, P, g);
    return g;
  }

  T.props = { cave: cave, village: village, cairns: cairns, glacier: glacier, sprout: sprout, camp: camp };
})();

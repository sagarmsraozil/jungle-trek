// The 3D world, drawn with three.js as an unlit, vertex-coloured diorama: layered ridges, fog equal to the
// horizon colour, a cutaway river and the walker. One scene is built per art direction; changing the
// direction disposes it and builds the other. No blur filters, no shadow blur, no lights.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C, U = T.u, G = T.gfx, M = T.models, world = T.world, PX = C.PX;

  var X0 = -40, SX = C.CLIMB_X * PX;                 // the fixed span covers X0 to SX; streamed chunks of CH units follow
  var CH = 400;
  var FRONT = 3;                                     // z of the cutaway's front edge

  function createScene(canvas, styleId, seed, startX) {
    G.setup();
    var S = C.STYLES[styleId];
    var hash = U.hash;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    var scene = new THREE.Scene();
    var fogC = new THREE.Color(S.fog);
    scene.fog = new THREE.Fog(fogC.getHex(), 30, 640);
    var camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 1600);
    scene.add(camera);
    var tints = [];                                   // materials that darken in storms and brighten in lightning
    var disposables = [];
    function tinted(m) { tints.push(m); return m; }
    function own(o) { disposables.push(o); return o; }

    // ---- sky: a vertex-gradient plane that rides with the camera ------------------------------
    var skyGeo = own(new THREE.PlaneGeometry(2800, 1500, 1, 4));
    var skyCols = new Float32Array(10 * 3);
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCols, 3));
    var sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false }));
    sky.position.set(0, 0, -1050); sky.renderOrder = -10; sky.frustumCulled = false; camera.add(sky);
    var skyRows = [-750, -90, 40, 280, 750];          // y of each vertex row, bottom to top

    var sunTex = own(G.glowTexture(G.rgba(S.sun, 1), G.rgba(S.sun, 0)));
    var sunDisc = own(G.glowTexture(G.rgba(S.sun, 1), G.rgba(S.sun, 1)));
    var glowMat = new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, opacity: 0.55 * S.sunGlow, blending: styleId === 'air' ? THREE.AdditiveBlending : THREE.NormalBlending });
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), glowMat); glow.position.set(330, 130, -1000); glow.renderOrder = -9; camera.add(glow);
    var disc = new THREE.Mesh(new THREE.CircleGeometry(30, 28), new THREE.MeshBasicMaterial({ map: sunDisc, transparent: true, depthWrite: false, fog: false })); disc.position.set(330, 130, -999); disc.renderOrder = -8; camera.add(disc);

    var stars = null;
    {
      var sp = new Float32Array(160 * 3);
      for (var i = 0; i < 160; i++) { sp[i * 3] = (hash(i, 31) - 0.5) * 1500; sp[i * 3 + 1] = 160 + hash(i, 32) * 360; sp[i * 3 + 2] = -1000; }
      var sg = own(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff3dc, size: 3.2, sizeAttenuation: false, transparent: true, opacity: S.stars, fog: false, depthWrite: false }));
      stars.renderOrder = -9; stars.frustumCulled = false; camera.add(stars);
    }
    var moonTex = own(G.glowTexture('rgba(255,252,238,1)', 'rgba(255,252,238,1)')), moonGlowTex = own(G.glowTexture('rgba(255,252,238,0.9)', 'rgba(255,252,238,0)'));
    var moon = new THREE.Mesh(new THREE.CircleGeometry(20, 28), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    moon.position.set(-260, 190, -999); moon.renderOrder = -8; camera.add(moon);
    var moonGlow = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ map: moonGlowTex, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    moonGlow.position.set(-260, 190, -1000); moonGlow.renderOrder = -9; camera.add(moonGlow);

    // clouds: soft ellipses drifting in the far sky
    var cloudTex = own(G.glowTexture(G.rgba(S.cloud, 0.9), G.rgba(S.cloud, 0)));
    var clouds = [];
    for (var ci = 0; ci < 9; ci++) {
      var cm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0.55, fog: false }));
      cm.scale.set(110 + hash(ci, 41) * 120, 22 + hash(ci, 42) * 14, 1);
      cm.userData = { x: ci * 170 + hash(ci, 43) * 120, y: 85 + hash(ci, 44) * 70, v: 0.5 + hash(ci, 45) * 0.8 };
      cm.position.z = -420; cm.renderOrder = -7; scene.add(cm); clouds.push(cm);
    }

    // ---- spans: the fixed world, then chunks streamed in as he climbs --------------------------------------------
    // A span holds the ridges, ground, trees and (on the climb) the camps of one stretch of the route. Everything in it
    // is a pure function of x, so a chunk built later looks exactly like one built now, and an old chunk can be dropped.
    var spans = [], glowCache = {};
    function newSpan(x0, x1) { return { x0: x0, x1: x1, group: new THREE.Group(), geos: [], mats: [], glows: [], smokes: [] }; }
    function glowTex(c) { return glowCache[c] || (glowCache[c] = own(G.glowTexture(G.rgba(c, 1), G.rgba(c, 0)))); }
    function ctxFor(span) {
      return {
        own: function (o) { span.geos.push(o); return o; },
        tinted: function (m) { tints.push(m); span.mats.push(m); return m; },
        material: function (m) { span.mats.push(m); return m; },
        glowTex: glowTex,
        glow: function (group, pos, size, color, base) {
          var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTex(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: base, fog: false }));
          span.geos.push(m.geometry); span.mats.push(m.material); m.position.set(pos[0], pos[1], pos[2]); m.renderOrder = 4; group.add(m);
          span.glows.push({ m: m, base: base });
        },
        smoke: function (group, pos) {
          var puffs = [];
          for (var i = 0; i < 4; i++) {
            var m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: glowTex('#f3efe8'), transparent: true, depthWrite: false, opacity: 0.4 }));
            span.geos.push(m.geometry); span.mats.push(m.material); m.renderOrder = 4; group.add(m); puffs.push(m);
          }
          span.smokes.push({ puffs: puffs, at: pos, group: group });
        }
      };
    }
    function disposeSpan(sp) {
      scene.remove(sp.group);
      sp.geos.forEach(function (g) { g.dispose(); });
      sp.mats.forEach(function (m) { var i = tints.indexOf(m); if (i >= 0) tints.splice(i, 1); m.dispose(); });
      var i = spans.indexOf(sp); if (i >= 0) spans.splice(i, 1);
    }

    // what grows where, by chapter: [broad, tall, bamboo, pine, fern, rock] weights
    var BIOME = {
      jungle: [1, 0, 0, 0.1, 0.5, 0.05], river: [0.5, 0, 0, 0.1, 0.4, 0.1], bamboo: [0.2, 0, 1, 0, 0.5, 0.05], rain: [0.3, 1, 0, 0, 0.9, 0.05],
      cave: [0.3, 0.4, 0, 0.3, 0.9, 0.5], village: [0.35, 0, 0.3, 0.5, 0.4, 0.3], pass: [0, 0, 0, 0.55, 0.05, 1.1], lake: [0, 0, 0, 0.25, 0, 0.9], climb: [0, 0, 0, 0.04, 0, 1.2]
    };
    var KINDS = ['broad', 'tall', 'bamboo', 'pine', 'fern', 'rock'];
    var treeGeoCache = {};
    function kindGeo(k) { return treeGeoCache[k] || (treeGeoCache[k] = own(M.treeGeo(k, S))); }
    var kindMat = {};
    function matFor(k) { if (!kindMat[k]) kindMat[k] = tinted(G.mat({})); return kindMat[k]; }

    // Trees and rocks never stand in the river, the gully or the lake, which fills the ground behind the trail.
    function clearOf(u, z) {
      if (u > C.RIVER.x0 * PX - 9 && u < C.RIVER.x1 * PX + 9) return false;
      if (u > C.BRIDGE.x0 * PX - 6 && u < C.BRIDGE.x1 * PX + 6) return false;
      if (z < -5 && u > C.LAKE.x0 * PX - 12 && u < C.LAKE.x1 * PX + 12) return false;
      if (u > C.CAVE.x0 * PX - 8 && u < C.CAVE.x1 * PX + 8 && z > -9) return false;
      if (u > C.VILLAGE.x0 * PX - 4 && u < C.VILLAGE.x1 * PX + 4 && z > -14 && z < -1) return false;
      return true;
    }
    function cpUnits(x0, x1) {
      var out = [], n = Math.max(1, C.checkpointsUpTo(x0 / PX));
      for (; ; n++) { var cx = C.checkpoint(n).x * PX; if (cx > x1 + 20) break; if (cx > x0 - 20) out.push(cx); }
      return out;
    }

    // Ridge height at column x: noise layers of the far hills, taller around the lake and on the climb.
    function ridgeParts(o, x) {
      var px = x / PX, boost = o.peaks ? 1 + 0.7 * U.smooth(22000, 25000, px) * (1 - U.smooth(27500, 29000, px)) + 0.4 * U.smooth(27500, 31000, px) : 1, e = 0;
      for (var k = 0; k < o.amp.length; k++) {
        var v = U.noise(x / o.wave[k], seed + o.salt + k);
        e += o.amp[k] * boost * (o.peaks ? Math.pow(1 - Math.abs(v), 1.7) : v);
      }
      return { y: o.follow * world.surface(px) * PX + o.lift + e, e: e, px: px };
    }
    // Each column has three vertices: a top (snow-capped on the far peaks), a shoulder 12 units lower in the plain
    // ridge colour so snow stays a cap, and a base that fades to the fog colour.
    function ridge(o, span, x0, x1) {
      var n = Math.ceil((x1 - x0) / o.step) + 1, pos = new Float32Array(n * 9), col = new Float32Array(n * 9), idx = [];
      var top = U.hex(o.col), bot = U.mix(o.col, S.fog, o.fogMix == null ? 0.55 : o.fogMix), snow = U.hex(S.snow);
      for (var i = 0; i < n; i++) {
        var x = Math.min(x1, x0 + i * o.step), r = ridgeParts(o, x), y = r.y;
        var line = o.snowLine != null ? o.snowLine - 22 * U.smooth(18000, 30000, r.px) : null;
        var cap = line != null ? U.smooth(line, line + 6, r.e) : 0;
        var c = [U.lerp(top[0], snow[0], cap), U.lerp(top[1], snow[1], cap), U.lerp(top[2], snow[2], cap)];
        pos.set([x, y, o.z, x, y - 12, o.z, x, y - o.depth, o.z], i * 9);
        col.set([c[0], c[1], c[2], top[0], top[1], top[2], bot[0], bot[1], bot[2]], i * 9);
        if (i < n - 1) { var a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
      span.geos.push(g);
      var m = new THREE.Mesh(g, ctxFor(span).tinted(G.mat({})));
      span.group.add(m); return m;
    }
    var RIDGES = [
      { z: -380, step: 4, follow: 0.97, lift: 6, depth: 260, col: S.cols[0], amp: [62, 30, 10], wave: [300, 110, 38], peaks: true, salt: 10, snowLine: 38 },
      { z: -210, step: 3, follow: 0.93, lift: 3, depth: 200, col: S.cols[1], amp: [34, 16, 6], wave: [220, 80, 30], peaks: true, salt: 20, snowLine: 22 },
      { z: -125, step: 2, follow: 0.9, lift: 1, depth: 140, col: S.cols[2], amp: [10, 4], wave: [120, 36], peaks: false, salt: 30 },
      { z: -60, step: 2, follow: 0.96, lift: 0, depth: 90, col: S.cols[3], amp: [5, 2], wave: [90, 28], peaks: false, salt: 40, fogMix: 0.3 }
    ];

    // The ground tints with the chapter: green, then rock around the pass, then snow on the climb.
    var rockG = U.mix(S.cols[3], S.snow, 0.35), rockP = U.mix(S.path, S.snow, 0.3), snowG = U.mix(S.snow, S.fog, 0.15), snowP = U.mix(S.snow, S.cols[1], 0.28);
    var grass0 = U.hex(S.grass), path0 = U.hex(S.path), water = U.hex(S.water[1]), earth = U.mix(S.path, S.ink, 0.82);
    function zoneMix(base, rock, snow, px) {
      var u1 = U.smooth(19000, 23000, px), u2 = U.smooth(27000, 30500, px);
      var a = U.mix(base, rock, u1); return U.mix(a, snow, u2);
    }
    var ROWS = [-90, -48, -26, -14, -7, -3, 0, FRONT], LK = C.LAKE;
    function rowColor(z, y, x, bw) {
      var px = x / PX, grass = zoneMix(grass0, rockG, snowG, px), pathC = zoneMix(path0, rockP, snowP, px);
      var t = U.smooth(-14, -2, z), c = [U.lerp(grass[0], pathC[0], t), U.lerp(grass[1], pathC[1], t), U.lerp(grass[2], pathC[2], t)];
      var patch = z > -8 ? 0.05 * (hash(Math.floor(x * 0.7), Math.floor(z)) - 0.5) : 0;
      c = [c[0] + patch, c[1] + patch, c[2] + patch];
      if (bw > 0.5 && y < world.waterLevel() * PX + 0.2 && x > C.RIVER.x0 * PX - 8 && x < C.RIVER.x1 * PX + 8) {
        var b = U.smooth(0.4, -3, y - world.waterLevel() * PX);
        c = [U.lerp(c[0], water[0] + 0.12, b * 0.8), U.lerp(c[1], water[1] + 0.1, b * 0.8), U.lerp(c[2], water[2] + 0.06, b * 0.8)];
      }
      return c;
    }
    // How deep the lake basin cuts behind the trail at scene x, 0..1.
    function basin(x) { return U.smooth(LK.x0 * PX - 40, LK.x0 * PX + 40, x) * (1 - U.smooth(LK.x1 * PX - 40, LK.x1 * PX + 40, x)); }

    function groundMesh(span, x0, x1) {
      var nx = Math.ceil(x1 - x0) + 1, nr = ROWS.length;
      var gpos = new Float32Array(nx * (nr + 1) * 3), gcol = new Float32Array(nx * (nr + 1) * 3), gidx = [];
      for (var ix = 0; ix < nx; ix++) {
        var gx = x0 + ix, gy = world.ground(gx / PX) * PX, gs = world.surface(gx / PX) * PX, bs = basin(gx);
        for (var r = 0; r < nr; r++) {
          // The river and the gully fade out behind the trail, so they read as a crossing and not a trench to the horizon.
          var rz = ROWS[r], bw = 1 - U.smooth(-14, -34, rz), ryBase = U.lerp(gs, gy, bw), ry = ryBase + Math.max(0, -rz) * 0.1 + (rz < -20 ? 2.2 * U.noise(gx / 18 + r, seed + 60) : 0);
          ry -= bs * 40 * U.smooth(-5, -9, rz);
          var o = (ix * (nr + 1) + r) * 3; gpos[o] = gx; gpos[o + 1] = ry; gpos[o + 2] = rz;
          var rc = rowColor(rz, ry, gx, bw); gcol[o] = rc[0]; gcol[o + 1] = rc[1]; gcol[o + 2] = rc[2];
          if (ix < nx - 1 && r < nr - 1) { var a0 = ix * (nr + 1) + r, b0 = (ix + 1) * (nr + 1) + r; gidx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
        }
        // skirt vertex: the cutaway face under the front edge
        var so = (ix * (nr + 1) + nr) * 3; gpos[so] = gx; gpos[so + 1] = gy - 14; gpos[so + 2] = FRONT;
        gcol[so] = earth[0]; gcol[so + 1] = earth[1]; gcol[so + 2] = earth[2];
        if (ix < nx - 1) { var f0 = ix * (nr + 1) + (nr - 1), f1 = ix * (nr + 1) + nr, g0 = (ix + 1) * (nr + 1) + (nr - 1), g1 = (ix + 1) * (nr + 1) + nr; gidx.push(f0, f1, g0, f1, g1, g0); }
      }
      var gg = new THREE.BufferGeometry(); span.geos.push(gg);
      gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3)); gg.setIndex(gidx);
      span.group.add(new THREE.Mesh(gg, ctxFor(span).tinted(G.mat({}))));
    }

    var dummy = new THREE.Object3D();
    function instances(span, geo, list, mat) {
      var im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      im.count = list.length;
      var col = new THREE.Color();
      list.forEach(function (it, i) {
        dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.ry || 0, 0); dummy.scale.set(it.sx || it.s, it.s, it.sz || it.s); dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        var v = 0.92 + (it.tone || 0) * 0.16; col.setRGB(v, v, v); im.setColorAt(i, col);
      });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false; span.group.add(im); span.geos.push(im); return im;
    }

    function buildSpan(x0, x1) {
      var span = newSpan(x0, x1), ctx = ctxFor(span), cpXs = cpUnits(x0, x1);
      RIDGES.forEach(function (o) { ridge(o, span, x0, x1); });
      groundMesh(span, x0, x1);

      var lists = { broad: [], tall: [], bamboo: [], pine: [], fern: [], rock: [] };
      function scatter(zMin, zMax, step, density, sizeK, onlyKinds) {
        for (var x = x0; x < x1; x += step) {
          var px = x / PX, id = hash(Math.floor(x), seed + zMin);
          if (id > density) continue;
          var ch = C.CHAPTERS[world.chapterAt(px)], w = BIOME[ch.id] || BIOME.rain;
          var jx = x + hash(Math.floor(x), 7 + zMin) * step, z = U.lerp(zMin, zMax, hash(Math.floor(x), 11 + zMin));
          if (!clearOf(jx, z)) continue;
          var near = cpXs.some(function (cx) { return Math.abs(jx - cx) < (zMax > -8 ? 14 : 6); });
          if (near && zMax > -8) continue;
          var tot = 0, roll = hash(Math.floor(x), 13 + zMin), k = 0;
          var earlyKinds = [['broad', 'bamboo', 'fern'], ['broad', 'tall', 'bamboo', 'fern'], ['broad', 'tall', 'bamboo'], ['broad', 'tall', 'bamboo', 'pine']];
          var row = zMin === -4.6 ? 0 : zMin === -14 ? 1 : zMin === -34 ? 2 : 3;
          var kinds = px < 13900 ? earlyKinds[row] : onlyKinds;
          var weights = w.map(function (v, i) { return kinds.indexOf(KINDS[i]) >= 0 ? v : 0; });
          weights.forEach(function (v) { tot += v; });
          if (!tot) continue;
          roll *= tot; for (k = 0; k < weights.length; k++) { roll -= weights[k]; if (roll <= 0) break; }
          k = Math.min(k, weights.length - 1);
          var y = world.ground(jx / PX) * PX + Math.max(0, -z) * 0.1;
          var s = sizeK * (0.75 + hash(Math.floor(x), 17 + zMin) * 0.6);
          lists[KINDS[k]].push({ x: jx, y: y - 0.2, z: z, s: s, ry: hash(Math.floor(x), 19) * 6.28, tone: hash(Math.floor(x), 23) });
        }
      }
      scatter(-4.6, -2.6, 14, 0.55, 0.55, ['broad', 'bamboo', 'fern', 'rock']);
      scatter(-14, -7, 8, 0.6, 0.7, ['broad', 'tall', 'bamboo', 'fern', 'pine', 'rock']);
      scatter(-34, -18, 6, 0.8, 0.85, ['broad', 'tall', 'bamboo', 'pine', 'rock']);
      scatter(-70, -45, 5, 0.85, 1.2, ['broad', 'tall', 'bamboo', 'pine', 'rock']);
      KINDS.forEach(function (k) { if (lists[k].length) instances(span, kindGeo(k), lists[k], matFor(k)); });

      // foreground ferns in front of the cutaway, kept low so they never cover him
      var fg = [];
      for (var fx = x0; fx < x1; fx += 7) {
        var fpx = fx + hash(Math.floor(fx), 71) * 7;
        if (hash(Math.floor(fx), 72) > 0.55 || !clearOf(fpx, 6) || fpx / PX > 22000) continue;
        fg.push({ x: fpx, y: world.ground(fpx / PX) * PX - 0.5, z: 6 + hash(Math.floor(fx), 73) * 3, s: 0.45 + hash(Math.floor(fx), 74) * 0.4, ry: hash(Math.floor(fx), 75) * 6 });
      }
      if (fg.length) instances(span, kindGeo('fern'), fg, matFor('fern'));

      // story: meadow flowers along the path in the lowlands; air: none (its look is colour and haze only)
      if (S.flowers) {
        var fl = [];
        for (var q = 0; q < 900; q++) {
          var qx = X0 + hash(q, 81) * (13900 * PX + 120 - X0);
          if (qx < x0 || qx >= x1 || !clearOf(qx, -2) || qx / PX > 22000) continue;
          fl.push({ x: qx, y: world.ground(qx / PX) * PX + 0.08, z: -5 + hash(q, 82) * 8, s: 0.7 + hash(q, 83) * 0.7 });
        }
        if (fl.length) {
          var flGeo = ctx.own(G.merge([{ g: G.ico(0.13, 0), c: '#ffffff' }])), flM = instances(span, flGeo, fl, matFor('flower'));
          var cc = new THREE.Color();
          for (var qi = 0; qi < fl.length; qi++) { cc.set(S.flowers[Math.floor(hash(qi, 84) * S.flowers.length)]); flM.setColorAt(qi, cc); }
          flM.instanceColor.needsUpdate = true;
        }
      }

      // the camps of the climb: each stands on its own level plateau
      for (var n = Math.max(6, C.checkpointsUpTo(x0 / PX)); ; n++) {
        var cp = C.checkpoint(n), cxu = cp.x * PX;
        if (cxu >= x1) break;
        if (cxu < x0) continue;
        var cg = T.props.camp(ctx, S, cp.place); cg.position.set(cxu, world.ground(cp.x) * PX - 0.2, 0); span.group.add(cg);
      }
      scene.add(span.group); spans.push(span);
      return span;
    }

    // The fixed world, then the first chunks; later chunks stream in as the camera moves.
    var staticSpan = buildSpan(X0, SX), chunks = {};
    function chunkIndex(x) { return Math.max(0, Math.floor((x - SX) / CH)); }
    function wantChunks(cx) {
      var k = chunkIndex(cx), out = [];
      if (cx < SX - CH) return out;
      for (var d = -1; d <= 2; d++) if (k + d >= 0) out.push(k + d);
      return out;
    }
    // budget: how many missing chunks to build this call; old ones far behind are dropped.
    function ensureChunks(cx, budget) {
      var want = wantChunks(cx);
      Object.keys(chunks).forEach(function (key) { if (want.indexOf(+key) < 0) { disposeSpan(chunks[key]); delete chunks[key]; } });
      for (var i = 0; i < want.length && budget > 0; i++) {
        if (!chunks[want[i]]) { chunks[want[i]] = buildSpan(SX + want[i] * CH, SX + (want[i] + 1) * CH); budget--; }
      }
    }

    // ---- checkpoint props -------------------------------------------------------------------------
    var props = {};
    var stoneX = C.CHECKPOINTS[1].x * PX;
    props.stone = new THREE.Group();
    props.stone.add(new THREE.Mesh(own(G.merge([{ g: G.ico(1.5, 1), c: U.mix(S.path, S.acc, 0.35), s: [1.4, 0.8, 1] }, { g: G.ico(0.9, 1), c: U.mix(S.path, S.ink, 0.1), p: [2.1, -0.3, 0.6], s: [1.2, 0.7, 1] }])), tinted(G.mat({}))));
    props.stone.position.set(stoneX + 4, world.ground(C.CHECKPOINTS[1].x + 40) * PX + 0.6, -1.4); scene.add(props.stone);
    var warm = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: own(G.glowTexture(G.rgba(S.acc, 0.8), G.rgba(S.acc, 0))), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 }));
    warm.position.set(stoneX + 4, world.ground(C.CHECKPOINTS[1].x + 40) * PX + 1.2, -0.6); scene.add(warm); props.warm = warm;

    // the banyan gate at checkpoint 1
    var ban = new THREE.Mesh(own(M.banyanGeo(S)), tinted(G.mat({})));
    ban.position.set(C.CHECKPOINTS[0].x * PX + 5, world.ground(C.CHECKPOINTS[0].x) * PX - 0.3, -3.2); ban.scale.setScalar(1.05); scene.add(ban);

    var teaX = C.CHECKPOINTS[2].x * PX + 7, teaY = world.ground(C.CHECKPOINTS[2].x + 70) * PX;
    var wood = U.mix(S.cols[5], '#6b4a34', S.silhouette ? 0.2 : 0.6), roofC = U.mix(S.cols[2], S.ink, 0.25);
    var tea = new THREE.Mesh(own(G.merge([
      { g: G.box(7, 4, 5), c: wood, p: [0, 2, 0] }, { g: G.cone(5.6, 2.8, 4), c: roofC, p: [0, 5.4, 0], r: [0, Math.PI / 4, 0], s: [1.15, 1, 0.8] },
      { g: G.box(1.2, 2.2, 0.2), c: S.silhouette ? '#ffcf8a' : '#ffe3a8', p: [-1.5, 2.2, 2.55] }, { g: G.box(1.2, 1.2, 0.2), c: S.silhouette ? '#ffcf8a' : '#ffe3a8', p: [1.8, 2.5, 2.55] },
      { g: G.cyl(0.07, 0.07, 3, 4), c: wood, p: [3.4, 1.5, 3.2] }, { g: G.box(1.8, 0.1, 0.9), c: wood, p: [-3.8, 0.9, 3] }])), tinted(G.mat({})));
    tea.position.set(teaX, teaY - 0.2, -3.8); scene.add(tea); props.tea = tea;
    var lantern = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: own(G.glowTexture(G.rgba('#ffd9a0', 0.9), G.rgba('#ffd9a0', 0))), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    lantern.position.set(teaX + 3.4, teaY + 3.2, -0.4); scene.add(lantern);

    // the bamboo bridge: planks and rails over the gully, with a narrow stream below
    var bx0 = C.BRIDGE.x0 * PX, bx1 = C.BRIDGE.x1 * PX, bridgeParts = [], bwood = U.mix(S.cols[3], '#8a6a3f', S.silhouette ? 0.3 : 0.7);
    var bn = Math.floor((bx1 - bx0) / 0.9);
    for (var bi = 0; bi < bn; bi++) {
      var bxp = bx0 + (bi + 0.5) * 0.9, by = world.deck(bxp / PX) * PX;
      bridgeParts.push({ g: G.box(0.78, 0.14, 3.2), c: bi % 2 ? bwood : U.mix(bwood, S.ink, 0.1), p: [bxp, by - 0.07, 0] });
      if (bi % 6 === 0) { bridgeParts.push({ g: G.cyl(0.07, 0.07, 1.5, 4), c: bwood, p: [bxp, by + 0.7, 1.55] }); bridgeParts.push({ g: G.cyl(0.07, 0.07, 1.5, 4), c: bwood, p: [bxp, by + 0.7, -1.55] }); }
      bridgeParts.push({ g: G.box(0.95, 0.05, 0.05), c: bwood, p: [bxp, by + 1.2, 1.55] }); bridgeParts.push({ g: G.box(0.95, 0.05, 0.05), c: bwood, p: [bxp, by + 1.2, -1.55] });
    }
    scene.add(new THREE.Mesh(own(G.merge(bridgeParts)), tinted(G.mat({}))));
    var stream = new THREE.Mesh(own(new THREE.PlaneGeometry(bx1 - bx0 - 6, 33)), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.water[0]).getHex(), transparent: true, opacity: 0.8 }));
    stream.rotation.x = -Math.PI / 2; stream.position.set((bx0 + bx1) / 2, world.ground((C.BRIDGE.x0 + C.BRIDGE.x1) / 2) * PX + 0.9, -14); scene.add(stream);

    // ---- the river: a translucent cutaway, surface plus front face -----------------------------------
    var wl = world.waterLevel() * PX, rx0 = C.RIVER.x0 * PX, rx1 = C.RIVER.x1 * PX;
    var surfGeo = own(new THREE.PlaneGeometry(rx1 - rx0 + 6, 39)); surfGeo.rotateX(-Math.PI / 2);
    var surfMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(S.water[0]).getHex(), transparent: true, opacity: 0.62, depthWrite: false });
    var surf = new THREE.Mesh(surfGeo, surfMat); surf.position.set((rx0 + rx1) / 2, wl, -16.5); surf.renderOrder = 5; scene.add(surf);
    var wn = Math.ceil((rx1 - rx0) / 0.5) + 1, wp = new Float32Array(wn * 6), wc = new Float32Array(wn * 6), wi = [];
    var w0 = U.hex(S.water[0]), w1 = U.hex(S.water[1]);
    for (var wx = 0; wx < wn; wx++) {
      var wxx = rx0 + wx * 0.5, bed = world.ground(wxx / PX) * PX, bot = Math.min(wl - 0.02, bed);
      wp.set([wxx, wl, FRONT + 0.03, wxx, bot, FRONT + 0.03], wx * 6);
      wc.set([w0[0], w0[1], w0[2], w1[0], w1[1], w1[2]], wx * 6);
      if (wx < wn - 1) { var wa = wx * 2; wi.push(wa, wa + 1, wa + 2, wa + 1, wa + 3, wa + 2); }
    }
    var wg = own(new THREE.BufferGeometry()); wg.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.BufferAttribute(wc, 3)); wg.setIndex(wi);
    var wface = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.46, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    wface.renderOrder = 6; scene.add(wface);
    var rip = [];                                       // surface highlights that slide with the current
    for (var ri = 0; ri < 14; ri++) {
      var rm = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + hash(ri, 91) * 2, 0.07), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false }));
      rm.position.set(rx0 + hash(ri, 92) * (rx1 - rx0), wl + 0.02, FRONT + 0.05); rm.renderOrder = 7; rm.userData.v = 0.3 + hash(ri, 93) * 0.4; scene.add(rm); rip.push(rm);
    }
    var river = { fish: [], turtle: null, crab: null, group: new THREE.Group() };
    for (var fi = 0; fi < 7; fi++) { var fm = M.buildFish(S); fm.userData = { ox: rx0 + 22 + hash(fi, 101) * 40, oy: 0.3 + hash(fi, 102) * 0.5, sp: 0.5 + hash(fi, 103) * 0.6, ph: hash(fi, 104) * 6.28 }; river.group.add(fm); river.fish.push(fm); }
    river.turtle = M.buildTurtle(S); river.crab = M.buildCrab(S); river.group.add(river.turtle, river.crab);
    river.group.visible = false; scene.add(river.group);
    // the medal that sinks on his first dive
    var medal = new THREE.Mesh(own(G.merge([{ g: G.cyl(0.18, 0.18, 0.05, 12), c: '#ffd36a', r: [Math.PI / 2, 0, 0] }, { g: G.box(0.1, 0.35, 0.03), c: G_PINK_S(), p: [0, 0.3, 0] }])), G.mat({ side: THREE.FrontSide }));
    medal.visible = false; scene.add(medal);
    function G_PINK_S() { return '#FFBCD6'; }


    // ---- chapters V to VIII: cave, village, cairn field and lake ----------------------------------------------------
    var sctx = ctxFor(staticSpan);
    function gAt(u) { return world.ground(u / PX) * PX; }
    props.cave = T.props.cave(sctx, S, gAt, C.CAVE.x0 * PX, C.CAVE.x1 * PX, C.CAVE.fall * PX); scene.add(props.cave);
    props.village = T.props.village(sctx, S, gAt, C.VILLAGE.x0 * PX, C.VILLAGE.x1 * PX); scene.add(props.village);
    // villagers stand beside the trail, face him as he comes and wave when he is near
    var villagers = [];
    [[1766, '#c0614e', '#6a8f5a'], [1832, '#5a7fa8', '#a8854a'], [1896, '#d8b04a', '#7a5a86'], [1948, '#8f6a9a', '#5a8a6a']].forEach(function (v, i) {
      var vw = M.buildWalker(Object.assign({}, S, { shirt: v[1], pack: v[2] })); vw.userData.j.medal.visible = false;
      vw.traverse(function (n) { if (n.material) tints.push(n.material); }); vw.rotation.y = Math.PI; vw.position.set(v[0], gAt(v[0]), -0.9 + (i % 2) * 0.5); scene.add(vw); villagers.push({ g: vw, x: v[0], i: i });
    });
    var cp4 = C.CHECKPOINTS[3], cp5 = C.CHECKPOINTS[4];
    props.cairns = T.props.cairns(sctx, S, gAt, cp4.x * PX - 26, cp4.x * PX + 26, cp4.x * PX + 6); scene.add(props.cairns);

    var LKX0 = C.LAKE.x0 * PX, LKX1 = C.LAKE.x1 * PX, wy = world.lakeLevel() * PX;
    var lakeGeo = own(new THREE.PlaneGeometry(LKX1 - LKX0 + 80, 375.5, 1, 1)); lakeGeo.rotateX(-Math.PI / 2);
    var lw0 = U.hex(S.water[0]), lw1 = U.hex(S.water[1]);
    lakeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([].concat(lw0, lw0, lw1, lw1)), 3));
    var lake = new THREE.Mesh(lakeGeo, tinted(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })));
    lake.position.set((LKX0 + LKX1) / 2, wy, -190.25); lake.renderOrder = 3; scene.add(lake);
    // mountains reflected in the water: the two far ridges mirrored about the waterline
    function mirror(o) {
      var x0m = LKX0 - 60, x1m = LKX1 + 60, n = Math.ceil((x1m - x0m) / o.step) + 1, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), idx = [];
      var top = U.hex(o.col), snow = U.hex(S.snow), deep = U.hex(S.water[1]);
      for (var i = 0; i < n; i++) {
        var x = x0m + i * o.step, r = ridgeParts(o, x), hh = Math.max(0, r.y - wy) * 0.95, line = o.snowLine - 22 * U.smooth(18000, 30000, r.px), cap = U.smooth(line, line + 6, r.e);
        var pk = [U.lerp(top[0], snow[0], cap), U.lerp(top[1], snow[1], cap), U.lerp(top[2], snow[2], cap)];
        pos.set([x, wy, o.z + 1, x, wy - hh, o.z + 1], i * 6);
        col.set([top[0], top[1], top[2], U.lerp(pk[0], deep[0], 0.3), U.lerp(pk[1], deep[1], 0.3), U.lerp(pk[2], deep[2], 0.3)], i * 6);
        if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      var mg = own(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.BufferAttribute(col, 3)); mg.setIndex(idx);
      scene.add(new THREE.Mesh(mg, tinted(G.mat({}))));
    }
    mirror(RIDGES[0]); mirror(RIDGES[1]);
    props.glacier = T.props.glacier(sctx, S, wy, LKX0, LKX1); scene.add(props.glacier);
    var glints = [];
    for (var gi = 0; gi < 36; gi++) {
      var gm = new THREE.Mesh(own(new THREE.PlaneGeometry(1.5 + hash(gi, 201) * 3, 0.14)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      gm.geometry.rotateX(-Math.PI / 2); gm.position.set(LKX0 + hash(gi, 202) * (LKX1 - LKX0), wy + 0.05, -4 - hash(gi, 203) * 70); gm.renderOrder = 4; gm.userData = { ph: hash(gi, 204) * 6.28, sp: 0.6 + hash(gi, 205) }; scene.add(gm); glints.push(gm);
    }
    props.sprout = T.props.sprout(sctx); props.sprout.position.set(cp5.x * PX + 3, gAt(cp5.x * PX + 3) - 0.1, 0.9); props.sprout.visible = false; scene.add(props.sprout);
    props.sproutGlow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glowTex('#FFBCD6'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
    props.sproutGlow.position.set(cp5.x * PX + 3, gAt(cp5.x * PX + 3) + 1.4, 1.2); scene.add(props.sproutGlow);

    // ---- the rope team: up to five strangers tied behind him ---------------------------------------------------------
    var SHIRTS = [['#5a7fa8', '#a8854a'], ['#c0614e', '#6a8f5a'], ['#d8b04a', '#7a5a86'], ['#6a9a7a', '#8a5a4a'], ['#8f6a9a', '#5a8a6a']];
    var team = [], ropeGeo = own(new THREE.BufferGeometry()), ropePos = new Float32Array(C.ROPE_MAX * 6);
    for (var ti = 0; ti < C.ROPE_MAX; ti++) {
      var tw = M.buildWalker(Object.assign({}, S, { shirt: SHIRTS[ti][0], pack: SHIRTS[ti][1] })); tw.userData.j.medal.visible = false; tw.visible = false; scene.add(tw); team.push(tw);
    }
    ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePos, 3));
    var rope = new THREE.LineSegments(ropeGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(S.silhouette ? '#ffcf8a' : '#8a6a3f').getHex(), fog: false })); rope.frustumCulled = false; scene.add(rope);
    var lamp = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: glowTex('#ffe3a8'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false }));
    lamp.renderOrder = 10; scene.add(lamp);

    // ---- walker and the lives -------------------------------------------------------------------------------
    var walker = M.buildWalker(S); scene.add(walker);
    var lifeObjs = {}, lifeGroup = new THREE.Group(); scene.add(lifeGroup);
    function lifeFor(kind) {
      if (!lifeObjs[kind]) {
        var o = M.buildLife(kind, S); o.visible = false;
        o.traverse(function (n) { if (n.material) { n.material.transparent = true; } });
        lifeGroup.add(o); lifeObjs[kind] = o;
      }
      return lifeObjs[kind];
    }
    function setOpacity(o, a) { o.traverse(function (n) { if (n.material) n.material.opacity = a; }); }

    // ---- weather: rain streaks, gust leaves, one bolt of lightning -----------------------------------------------
    // rs holds each drop's place relative to the camera (x, y, z); rp is the vertex buffer built from it each frame
    var RAIN = 900, rp = new Float32Array(RAIN * 6), rs = new Float32Array(RAIN * 3), rv = new Float32Array(RAIN);
    for (var rr = 0; rr < RAIN; rr++) { rs[rr * 3] = (hash(rr, 111) - 0.5) * 48; rs[rr * 3 + 1] = hash(rr, 112) * 22 - 6; rs[rr * 3 + 2] = -22 + hash(rr, 113) * 30; rv[rr] = 22 + hash(rr, 114) * 12; }
    var rg = own(new THREE.BufferGeometry()); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    var rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: S.silhouette ? 0xe9d6e6 : 0xf4fbff, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
    rain.frustumCulled = false; rain.renderOrder = 9; scene.add(rain);
    var LEAF = 36, lp = new Float32Array(LEAF * 3);
    var lg = own(new THREE.BufferGeometry()); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    var leaves = new THREE.Points(lg, new THREE.PointsMaterial({ color: new THREE.Color(S.acc).getHex(), size: 0.32, transparent: true, opacity: 0, depthWrite: false }));
    leaves.frustumCulled = false; scene.add(leaves);
    var boltGeo = own(new THREE.BufferGeometry()), boltPos = new Float32Array(16 * 6);
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3)); boltGeo.setIndex((function () { var a = []; for (var b = 0; b < 15; b++) a.push(b * 2, b * 2 + 1, b * 2 + 2, b * 2 + 1, b * 2 + 3, b * 2 + 2); return a; })());
    var bolt = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide }));
    bolt.frustumCulled = false; bolt.renderOrder = -5; scene.add(bolt);
    var lastBolt = -9;

    // drifting motes: fireflies in Gradient air, petals in Storybook pastel
    var MOTE = 110, mp = new Float32Array(MOTE * 3);
    var mg = own(new THREE.BufferGeometry()); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    var motes = new THREE.Points(mg, new THREE.PointsMaterial({ color: new THREE.Color(S.silhouette ? S.acc : '#ffffff').getHex(), size: 0.2, transparent: true, opacity: 0.8, depthWrite: false }));
    motes.frustumCulled = false; scene.add(motes);
    // bubbles that follow him under water
    var BUB = 24, bp = new Float32Array(BUB * 3);
    var bg = own(new THREE.BufferGeometry()); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    var bubbles = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, transparent: true, opacity: 0.7, depthWrite: false }));
    bubbles.frustumCulled = false; bubbles.visible = false; scene.add(bubbles);
    // lights from the finds: a glow sprite near him that rises at a rest
    var findGlow = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: own(G.glowTexture(G.rgba('#fff1c8', 1), G.rgba('#fff1c8', 0))), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    findGlow.renderOrder = 10; scene.add(findGlow);

    // ---- colour of the moment ------------------------------------------------------------------------------------
    var skyBase = [U.hex(S.sky[0]), U.hex(S.sky[1]), U.hex(S.sky[2])], fogBase = U.hex(S.fog), stormGrey = U.hex('#59607a');
    var nightBase = [U.hex(S.night.sky[0]), U.hex(S.night.sky[1]), U.hex(S.night.sky[2])];
    function mixc(a, b, t) { return [U.lerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)]; }
    function setSky(storm, flash, under, night, cave) {
      var b0 = mixc(skyBase[0], nightBase[0], night), b1 = mixc(skyBase[1], nightBase[1], night), b2 = mixc(skyBase[2], nightBase[2], night);
      var top = mixc(b0, stormGrey, storm * 0.55), mid = mixc(b1, stormGrey, storm * 0.7), hor = mixc(b2, mixc(stormGrey, [0.74, 0.76, 0.82], 0.4), storm * 0.65);
      var f = flash * 0.55, white = [1, 1, 1];
      top = mixc(top, white, f * 0.7); mid = mixc(mid, white, f); hor = mixc(hor, white, f);
      var rows = [hor, hor, mid, mixc(mid, top, 0.7), top];
      for (var v = 0; v < 5; v++) { var c = rows[v]; skyCols.set(c, v * 6); skyCols.set(c, v * 6 + 3); }
      skyGeo.attributes.color.needsUpdate = true;
      fogC.setRGB(hor[0], hor[1], hor[2]); scene.fog.color.copy(fogC);
      // Night and the cave darken the ground and shift it blue; the walker's own materials are untinted, so he stays readable.
      var dark = (1 - storm * 0.28 + flash * 0.5) * (1 - night * 0.5) * (1 - cave * 0.2);
      var blue = 1 + storm * 0.05 + night * 0.16 + cave * 0.08, green = 1 + night * 0.05;
      tints.forEach(function (m) { m.color.setRGB(dark, dark * green, dark * blue); });
      disc.material.opacity = (1 - storm * 0.85) * (1 - night); glowMat.opacity = (0.55 * S.sunGlow) * (1 - storm * 0.7) * (1 - night);
      stars.material.opacity = Math.max(S.stars * (1 - night), S.night.stars * night) * (1 - storm);
      moon.material.opacity = night * (1 - storm * 0.8); moonGlow.material.opacity = night * 0.5 * (1 - storm);
    }

    // ---- per frame -------------------------------------------------------------------------------------------------
    var reduced = false;
    function update(v) {
      reduced = !!v.reduced;
      var t = v.t, cx = v.cam.x, cy = v.cam.y;
      camera.position.set(cx, cy, v.cam.d);
      camera.lookAt(cx + v.cam.lookDX, cy + v.cam.lookDY, 0);
      var wk = v.walker, wxu = wk.x * PX, wyu = wk.y * PX;

      setSky(v.weather.level, v.weather.flash, v.under, v.night || 0, v.cave || 0);
      ensureChunks(cx, 1);

      // walker
      walker.position.set(wxu, wyu, 0);
      var pose = { mode: wk.mode, phase: wk.phase, lean: wk.lean, t: t, slipT: wk.slipT, sit: wk.sit, speedK: wk.speedK, swimPhase: wk.swimPhase };
      M.poseWalker(walker, pose);
      walker.userData.j.medal.visible = !v.medalSunk;

      // clouds drift
      clouds.forEach(function (c) { var d = c.userData; c.position.set(((d.x + t * d.v) % 1400) - 150 + cx * 0.82, d.y + cy * 0.8, -420); });

      // lives
      for (var k in lifeObjs) lifeObjs[k].visible = false;
      if (v.lives.site && v.lives.alpha > 0.02) {
        var site = v.lives.site, o = lifeFor(site.kind), sx = site.x * PX, gy = world.walkSurface(site.x) * PX;
        o.visible = true; setOpacity(o, Math.min(1, v.lives.alpha)); animateLife(o, site, sx, gy, t);
      }

      // river creatures
      river.group.visible = v.riverUnlocked > 0.01;
      if (river.group.visible) {
        river.group.traverse(function (n) { if (n.material) { n.material.transparent = true; n.material.opacity = Math.min(1, v.riverUnlocked); } });
        river.fish.forEach(function (f, i) {
          var d = f.userData, x = d.ox + Math.sin(t * d.sp + d.ph) * 14 + i * 1.5, bedY = world.ground(x / PX) * PX;
          f.position.set(x, Math.max(bedY + 1.2, wl - 1.2 - d.oy * 6 - (i % 3) * 1.4), -1.2 + (i % 4) * 0.6);
          f.rotation.y = Math.cos(t * d.sp + d.ph) > 0 ? 0 : Math.PI; f.rotation.z = Math.sin(t * 4 * d.sp + d.ph) * 0.12;
          f.scale.setScalar(0.8 + (i % 3) * 0.12);
        });
        var tx = rx0 + 48 + Math.sin(t * 0.07) * 4, ty = world.ground(tx / PX) * PX;
        river.turtle.position.set(tx, Math.max(ty + 2.5, wl - 6.5 + Math.sin(t * 0.5) * 0.3), 0.8); river.turtle.rotation.y = Math.cos(t * 0.07) > 0 ? 0 : Math.PI;
        var cxx = rx0 + 74 + Math.sin(t * 0.3) * 0.6; river.crab.position.set(cxx, world.ground(cxx / PX) * PX + 0.35, 0.8); river.crab.rotation.y = 0;
      }
      // the medal drifts down to the bed after it comes off
      if (v.medal.sinking) {
        medal.visible = true;
        var my = Math.max(v.medal.y, world.ground(v.medal.x) * PX + 0.2);
        medal.position.set(v.medal.x * PX, my, 0.3); medal.rotation.z = Math.sin(t * 2) * 0.5 * (my > world.ground(v.medal.x) * PX + 0.3 ? 1 : 0);
      } else medal.visible = false;

      // rain, gusts
      var lv = v.weather.level, n = Math.floor(RAIN * Math.min(1, lv * 1.3) * (reduced ? 0.4 : 1));
      rain.visible = n > 0; rg.setDrawRange(0, n * 2);
      if (n > 0) {
        var arr = rg.attributes.position.array, slant = -0.12 - v.weather.wind * 0.22, dt = v.dt;
        for (var i = 0; i < n; i++) {
          var o3 = i * 3, o6 = i * 6; rs[o3 + 1] -= rv[i] * dt; rs[o3] += slant * rv[i] * dt;
          if (rs[o3 + 1] < -7) { rs[o3 + 1] += 24; rs[o3] = (hash(i + Math.floor(t * 3), 5) - 0.5) * 48; }
          arr[o6] = cx + rs[o3]; arr[o6 + 1] = cy + rs[o3 + 1]; arr[o6 + 2] = rs[o3 + 2];
          arr[o6 + 3] = arr[o6] + slant * 1.8; arr[o6 + 4] = arr[o6 + 1] - 1.7; arr[o6 + 5] = arr[o6 + 2];
        }
        rg.attributes.position.needsUpdate = true;
      }
      var gl = v.weather.gustLevel;
      leaves.material.opacity = Math.min(0.9, gl * 1.2);
      if (gl > 0.02) {
        var la = lg.attributes.position.array;
        for (var li = 0; li < LEAF; li++) {
          var ph = (t * (7 + hash(li, 121) * 5) + hash(li, 122) * 60) % 60;
          la[li * 3] = cx - 16 + ph * 0.75; la[li * 3 + 1] = cy - 4 + hash(li, 123) * 8 + Math.sin(t * 3 + li) * 0.5; la[li * 3 + 2] = -3 + hash(li, 124) * 8;
        }
        lg.attributes.position.needsUpdate = true;
      }
      // lightning bolt: placed once per flash, at the random place the weather module chose
      var fl = v.weather.flash;
      if (v.weather.boltAt !== lastBolt) {
        lastBolt = v.weather.boltAt;
        var bxx = cx + (v.weather.boltX - 0.5) * 70, by0 = cy + 40, bz = -150, ax = bxx, yy = by0;
        for (var bj = 0; bj < 16; bj++) { boltPos.set([ax - 0.7, yy, bz, ax + 0.7, yy, bz], bj * 6); ax += (hash(bj + Math.floor(lastBolt * 7), 131) - 0.5) * 9; yy -= 4.2; }
        boltGeo.attributes.position.needsUpdate = true;
      }
      bolt.material.opacity = fl * (reduced ? 0.4 : 0.95);

      // motes
      var ma = mg.attributes.position.array;
      for (var mi = 0; mi < MOTE; mi++) {
        ma[mi * 3] = cx + (hash(mi, 141) - 0.5) * 34 + Math.sin(t * 0.4 + mi) * 1.2;
        ma[mi * 3 + 1] = cy - 5 + ((hash(mi, 142) * 12 + t * 0.15 * (0.5 + hash(mi, 143))) % 12) + Math.sin(t * 0.8 + mi * 1.7) * 0.3;
        ma[mi * 3 + 2] = -10 + hash(mi, 144) * 16;
      }
      mg.attributes.position.needsUpdate = true;
      motes.material.opacity = (0.8 - v.weather.level * 0.6) * (S.silhouette ? (0.5 + 0.5 * Math.sin(t * 1.3)) : 1);

      // water: highlights slide, bubbles follow him down
      rip.forEach(function (m) { var u = m.userData; m.position.x -= u.v * v.dt * 1.2; if (m.position.x < rx0) m.position.x = rx1; });
      bubbles.visible = v.under;
      if (v.under) {
        var ba = bg.attributes.position.array;
        for (var bi2 = 0; bi2 < BUB; bi2++) { var age = (t * 0.7 + bi2 * 0.37) % 2.5; ba[bi2 * 3] = wxu + 0.5 + Math.sin(bi2 * 3 + t) * 0.3; ba[bi2 * 3 + 1] = wyu + 1.2 + age * 1.2; ba[bi2 * 3 + 2] = 0.4; }
        bg.attributes.position.needsUpdate = true;
      }
      // find glow, at a rest
      findGlow.material.opacity = v.glow * (0.5 + 0.25 * Math.sin(t * 5));
      findGlow.position.set(wxu + 1.2, wyu + 0.4, 0.6);
      props.warm.material.opacity = 0.3 + 0.2 * Math.sin(t * 1.3) + v.glow * 0.3;

      var night = v.night || 0, lit = 0.35 + 0.75 * night + 0.25 * v.weather.level;

      // lit windows, fires and crystals brighten after dark and in storms; chimneys breathe out smoke
      spans.forEach(function (sp) {
        sp.glows.forEach(function (g) { g.m.material.opacity = g.base * lit * (0.9 + 0.1 * Math.sin(t * 3 + g.m.position.x)); });
        sp.smokes.forEach(function (sm) {
          sm.puffs.forEach(function (pf, i) {
            var age = ((t * 0.18 + i / sm.puffs.length) % 1);
            pf.position.set(sm.at[0] + age * 1.4 + Math.sin(t + i) * 0.2, sm.at[1] + age * 5, sm.at[2]);
            pf.scale.setScalar(0.6 + age * 2.2); pf.material.opacity = 0.42 * (1 - age) * (1 - 0.5 * night);
          });
        });
      });

      // the waterfall streams down and its mist breathes; the lake glints
      var fallTex = props.cave.userData.tex; fallTex.offset.y -= v.dt * 0.55;
      props.cave.userData.mist.forEach(function (m, i) { m.material.opacity = 0.22 + 0.1 * Math.sin(t * 0.9 + i * 1.7); });
      glints.forEach(function (gm) { var u = gm.userData; gm.material.opacity = Math.max(0, Math.sin(t * u.sp + u.ph)) * (0.3 + 0.35 * (1 - night * 0.5)); });

      // villagers wave when he comes near
      villagers.forEach(function (vl) {
        var near = Math.abs(wxu - vl.x) < 16 && wxu < vl.x + 2;
        M.poseWalker(vl.g, { mode: near ? 'wave' : 'stand', t: t + vl.i * 2, phase: 0, lean: 0 });
      });

      // the cairn stone and the Ritulo sprout, which only ever grow
      props.cairns.userData.topStone.visible = !!v.cairnStone;
      props.sprout.visible = v.sprout > 0.01; props.sprout.scale.setScalar(Math.max(0.01, v.sprout));
      props.sproutGlow.material.opacity = v.sprout > 0.01 ? (0.2 + 0.15 * Math.sin(t * 2)) * (0.5 + night) : 0;

      // the rope team: each stranger follows a little behind, tied to the one in front
      var rp0 = rope.geometry.attributes.position.array, prev = [wxu - 0.1, wyu + 1.15, 0];
      for (var ti = 0; ti < team.length; ti++) {
        var tm = team[ti], on = ti < (v.team || 0);
        tm.visible = on; if (!on) { rp0.set([prev[0], prev[1], prev[2], prev[0], prev[1], prev[2]], ti * 6); continue; }
        var tx = wxu - 1.35 * (ti + 1), ty = world.walkSurface(tx / PX) * PX;
        tm.position.set(tx, ty, (ti % 2 ? 0.35 : -0.3));
        var tmode = wk.mode === 'walk' ? 'walk' : wk.mode === 'sit' ? 'sit' : 'stand';
        M.poseWalker(tm, { mode: tmode, phase: wk.phase - (ti + 1) * 0.9, lean: wk.lean, t: t + ti, sit: wk.sit, speedK: wk.speedK });
        var hand = [tx + 0.15, ty + 1.15 + (tmode === 'sit' ? -0.55 : 0), tm.position.z];
        rp0.set([prev[0], prev[1], prev[2], hand[0], hand[1] + Math.sin(t * 2 + ti) * 0.03, hand[2]], ti * 6); prev = hand;
      }
      rope.geometry.attributes.position.needsUpdate = true; rope.geometry.setDrawRange(0, Math.min(team.length, v.team || 0) * 2);
      lamp.position.set(wxu + 0.5, wyu + 1.3, 0.8); lamp.material.opacity = night * 0.55 * (1 - v.weather.level * 0.4);
    }

    function animateLife(o, site, sx, gy, t) {
      var a = o.userData.anim, kind = o.userData.kind;
      if (kind === 'butterflies') {
        o.position.set(sx + 7, gy + 2.2, 0);
        a.wings.forEach(function (b) {
          var i = b.userData.i, f = Math.sin(t * 14 + i * 2) * 0.9;
          b.position.set(Math.sin(t * 0.8 + i * 1.7) * 3 + i - 2, Math.sin(t * 1.3 + i) * 0.9 + (i % 3) * 0.5, Math.cos(t * 0.6 + i) * 1.2);
          b.userData.wl.rotation.x = f; b.userData.wr.rotation.x = -f;
        });
      } else if (kind === 'hornbill') {
        var k2 = (t * 0.12) % 1, hx = sx - 16 + k2 * 44;
        o.position.set(hx, gy + 9 + Math.sin(t * 0.9) * 0.8, -3);
        var fl = Math.sin(t * 7) * 0.5; a.w1.rotation.x = fl; a.w2.rotation.x = -fl;
      } else if (kind === 'langurs') {
        o.position.set(sx + 8, gy + 0.1, -1.2);
        a.heads.forEach(function (h, i) { h.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.12; h.rotation.y = Math.sin(t * 0.4 + i) * 0.3; });
      } else if (kind === 'deer') {
        o.position.set(sx + 9, gy + 0.1, -1.6);
        a.neck.rotation.z = -0.8 * (0.5 + 0.5 * Math.sin(t * 0.5)) + 0.2;
      } else if (kind === 'bats') {
        o.position.set(sx + 3, gy + 6.5, -3);
        a.bats.forEach(function (b) {
          var i = b.userData.i, f = Math.sin(t * 9 + i * 1.3) * 0.8;
          b.position.set(Math.sin(t * 0.35 + i * 1.9) * 7 + i - 3, Math.sin(t * 0.7 + i) * 1.2 + (i % 3) * 0.6, Math.cos(t * 0.3 + i) * 1.5);
          b.userData.wl.rotation.x = f; b.userData.wr.rotation.x = -f; b.rotation.y = Math.cos(t * 0.35 + i * 1.9) > 0 ? 0 : Math.PI;
        });
      } else if (kind === 'goats') {
        o.position.set(sx + 8, gy + 0.1, -2.2);
        a.heads.forEach(function (h, i) { h.rotation.z = -0.5 * (0.5 + 0.5 * Math.sin(t * 0.8 + i * 2.1)); });
      } else if (kind === 'marmot') {
        o.position.set(sx + 8, gy, -1.6);
        a.body.rotation.z = -0.5 * (0.5 + 0.5 * Math.sin(t * 0.45));
      } else if (kind === 'ducks') {
        o.position.set(sx, world.lakeLevel() * PX + 0.02, -14);
        a.ducks.forEach(function (d) { var i = d.userData.i; d.position.set(Math.sin(t * 0.12 + i) * 9 + i * 2.4, Math.sin(t * 1.1 + i * 2) * 0.05, i * 1.1); d.rotation.y = Math.cos(t * 0.12 + i) > 0 ? 0 : Math.PI; });
      } else if (kind === 'vulture') {
        var ang = t * 0.12;
        o.position.set(sx + Math.cos(ang) * 22, gy + 16 + Math.sin(ang * 1.7) * 2.2, -6 + Math.sin(ang) * 6);
        o.rotation.y = -ang + Math.PI; o.rotation.x = 0.12;
        a.w1.rotation.x = Math.sin(t * 0.8) * 0.06; a.w2.rotation.x = -Math.sin(t * 0.8) * 0.06;
      }
    }

    function resize(w, h, dpr) {
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    function render() { renderer.render(scene, camera); }
    function dispose() {
      disposables.forEach(function (d) { if (d.dispose) d.dispose(); });
      spans.forEach(function (sp) { sp.geos.forEach(function (g) { g.dispose(); }); });
      scene.traverse(function (n) { if (n.material) { var m = n.material; if (m.map) m.map.dispose(); m.dispose(); } });
      renderer.dispose();
    }
    function setPixelRatio(p) { renderer.setPixelRatio(p); renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); }

    // the board of things that tests read
    var info = renderer.info;
    ensureChunks((startX || 0) * PX, 99);
    return {
      update: update, render: render, resize: resize, dispose: dispose, setPixelRatio: setPixelRatio, canvas: canvas, style: styleId,
      // Build the streamed chunks around x at once, so a teleport or a resume never shows bare ground.
      warm: function (x) { ensureChunks(x * PX, 99); },
      stats: function () { return { calls: info.render.calls, triangles: info.render.triangles, chunks: Object.keys(chunks).map(Number) }; }
    };
  }

  T.createScene = createScene;
})();

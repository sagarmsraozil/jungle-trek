// Low-poly models built from primitives: the walker, trees, the jungle's lives and the river's creatures.
// Each builder takes the style so the same shapes can be silhouettes (Gradient air) or painted colour (Storybook pastel).
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var U = T.u, G = T.gfx;

  function mixHex(a, b, t) { var m = U.mix(a, b, t); return m; }
  function group() { return new THREE.Group(); }
  function mesh(geo, opts) { return new THREE.Mesh(geo, G.mat(opts || {})); }
  function part(g, c) { return { g: g, c: c }; }

  // ---- the walker --------------------------------------------------------------------------
  function buildWalker(S) {
    var root = group(), body = group(), joints = {};
    body.position.y = 0.95; root.add(body);

    function limb(w, h, color, x, y, z) {
      var pivot = group(); pivot.position.set(x, y, z);
      var m = mesh(G.merge([{ g: G.box(w, h, w), c: color, p: [0, -h / 2, 0] }]));
      pivot.add(m); return pivot;
    }
    joints.legF = limb(0.22, 0.95, mixHex(S.cols[2], S.ink, 0.5), 0, 0, 0.1);
    joints.legB = limb(0.22, 0.95, mixHex(S.cols[2], S.ink, 0.35), 0, 0, -0.1);
    body.add(joints.legF, joints.legB);

    joints.torso = group(); body.add(joints.torso);
    joints.torso.add(mesh(G.merge([
      { g: G.box(0.5, 0.78, 0.34), c: S.shirt, p: [0, 0.4, 0] },
      { g: G.ico(0.21, 1), c: S.skin, p: [0.03, 0.98, 0] },
      { g: G.box(0.34, 0.16, 0.38), c: S.pack, p: [-0.3, 0.45, 0], s: [1, 2.2, 1] },
      { g: G.box(0.56, 0.12, 0.38), c: G_PINK, p: [0.02, 0.8, 0] }
    ])));
    // The scarf tail is its own piece so wind can flap it.
    joints.scarf = group(); joints.scarf.position.set(-0.2, 0.78, 0);
    joints.scarf.add(mesh(G.merge([{ g: G.box(0.55, 0.09, 0.12), c: G_PINK, p: [-0.27, 0, 0] }])));
    joints.torso.add(joints.scarf);
    joints.armF = limb(0.14, 0.62, S.shirt, 0, 0.74, 0.28); joints.armB = limb(0.14, 0.62, mixHex(S.shirt, S.ink, 0.25), 0, 0.74, -0.28);
    joints.torso.add(joints.armF, joints.armB);
    // Medal on his chest until the river takes it.
    joints.medal = mesh(G.merge([{ g: G.cyl(0.09, 0.09, 0.03, 10), c: '#ffd36a', r: [Math.PI / 2, 0, 0] }]), { side: THREE.FrontSide });
    joints.medal.position.set(0.1, 0.6, 0.19); joints.torso.add(joints.medal);
    root.userData.j = joints; root.userData.body = body;
    return root;
  }
  var G_PINK = '#FFBCD6';

  // Poses are set from a plain description so tests and the loop stay readable.
  // p: {mode, phase, lean, slipT, depth, swimPhase}. Facing +x.
  function poseWalker(root, p) {
    var j = root.userData.j, body = root.userData.body, a, k;
    var lean = p.lean || 0;
    root.rotation.set(0, 0, 0); body.position.y = 0.95; body.rotation.set(0, 0, 0);
    j.torso.rotation.set(0, 0, -lean * 0.3); j.legF.rotation.set(0, 0, 0); j.legB.rotation.set(0, 0, 0);
    j.armF.rotation.set(0, 0, 0); j.armB.rotation.set(0, 0, 0);
    j.scarf.rotation.z = 0.15 + lean * 0.9 + Math.sin((p.t || 0) * 11) * 0.12 * (0.3 + lean);
    if (p.mode === 'walk') {
      a = Math.sin(p.phase) * 0.62 * (p.speedK || 1);
      j.legF.rotation.z = a; j.legB.rotation.z = -a;
      j.armF.rotation.z = -a * 0.8; j.armB.rotation.z = a * 0.8;
      body.position.y = 0.95 + Math.abs(Math.cos(p.phase)) * 0.05 * (p.speedK || 1);
    } else if (p.mode === 'stand') {
      var br = Math.sin((p.t || 0) * 1.6) * 0.012;
      j.torso.rotation.z = -lean * 0.3 + br;
      j.armF.rotation.z = 0.05; j.armB.rotation.z = -0.05;
    } else if (p.mode === 'swim') {
      var sw = p.swimPhase || 0;
      body.position.y = 0.55; root.rotation.z = -1.25 + Math.sin(sw * 0.5) * 0.05;
      j.legF.rotation.z = Math.sin(sw) * 0.5; j.legB.rotation.z = -Math.sin(sw) * 0.5;
      j.armF.rotation.z = -2.7 + Math.sin(sw) * 0.5; j.armB.rotation.z = -2.7 - Math.sin(sw) * 0.5;
    } else if (p.mode === 'wave') {
      j.armF.rotation.z = -2.6 + Math.sin((p.t || 0) * 6) * 0.35;
      j.armB.rotation.z = -0.05;
    } else if (p.mode === 'sit') {
      var s = p.sit == null ? 1 : p.sit;
      body.position.y = U.lerp(0.95, 0.32, s);
      j.legF.rotation.z = U.lerp(0, -1.45, s); j.legB.rotation.z = U.lerp(0, -1.25, s);
      j.torso.rotation.z = U.lerp(0, 0.05, s);
      j.armF.rotation.z = U.lerp(0, -0.9, s); j.armB.rotation.z = U.lerp(0, -0.7, s);
    } else if (p.mode === 'slip') {
      // fall 0.5 s, kneel 1.8 s, rise 0.9 s (see walker.js SLIP)
      var t = p.slipT, k0 = t < 0.5 ? U.smooth(0, 0.5, t) : t < 2.3 ? 1 : 1 - U.smooth(2.3, 3.2, t);
      body.position.y = U.lerp(0.95, 0.52, k0);
      j.legF.rotation.z = U.lerp(0, 0.9, k0); j.legB.rotation.z = U.lerp(0, -1.5, k0);
      j.torso.rotation.z = U.lerp(-lean * 0.3, -0.45, k0);
      j.armF.rotation.z = U.lerp(0, -1.3, k0); j.armB.rotation.z = U.lerp(0, -0.8, k0);
    }
  }

  // ---- trees -----------------------------------------------------------------------------
  // Each returns a merged geometry about 1 unit wide per radius; height is part of the shape.
  function treeGeo(kind, S) {
    var leaf = [S.cols[2], S.cols[5], S.cols[3]], trunk = mixHex(S.cols[5], '#6b4a34', S.silhouette ? 0.15 : 0.6);
    var parts = [];
    if (kind === 'broad') {
      parts.push({ g: G.cyl(0.22, 0.32, 5.5, 5), c: trunk, p: [0, 2.7, 0] });
      parts.push({ g: G.ico(2.5, 1), c: leaf[0], p: [0, 6.2, 0], s: [1.1, 0.85, 1.1] });
      parts.push({ g: G.ico(1.9, 1), c: leaf[2], p: [-1.6, 5.4, 0.3] });
      parts.push({ g: G.ico(1.8, 1), c: leaf[1], p: [1.7, 5.7, -0.3] });
    } else if (kind === 'tall') {
      parts.push({ g: G.cyl(0.3, 0.5, 15, 5), c: trunk, p: [0, 7.5, 0] });
      parts.push({ g: G.ico(4.2, 1), c: leaf[1], p: [0, 15, 0], s: [1.25, 0.55, 1.1] });
      parts.push({ g: G.ico(2.6, 1), c: leaf[0], p: [-2.8, 13.3, 0.4], s: [1, 0.6, 1] });
      parts.push({ g: G.ico(2.4, 1), c: leaf[2], p: [3, 13.8, -0.2], s: [1, 0.6, 1] });
      parts.push({ g: G.cyl(0.05, 0.05, 6, 3), c: leaf[1], p: [-1.2, 10, 0.5] });
      parts.push({ g: G.cyl(0.05, 0.05, 5, 3), c: leaf[1], p: [1.6, 10.5, 0.2] });
    } else if (kind === 'bamboo') {
      for (var i = 0; i < 6; i++) {
        var h = 8 + (i * 7 % 5), x = (i - 2.5) * 0.45, z = ((i * 5) % 3 - 1) * 0.4;
        parts.push({ g: G.cyl(0.09, 0.12, h, 5), c: i % 2 ? S.cols[3] : mixHex(S.cols[3], S.cols[2], 0.4), p: [x, h / 2, z], r: [0, 0, (i - 2.5) * 0.03] });
        parts.push({ g: G.cone(0.9, 1.6, 5), c: leaf[0], p: [x + (i - 2.5) * 0.12, h + 0.2, z], r: [0, 0, (i - 2.5) * 0.18], s: [1, 1, 1] });
        parts.push({ g: G.cone(0.7, 1.3, 5), c: leaf[2], p: [x, h * 0.72, z], r: [0, 0, -(i - 2.5) * 0.2] });
      }
    } else if (kind === 'pine') {
      parts.push({ g: G.cyl(0.18, 0.25, 1.6, 4), c: trunk, p: [0, 0.8, 0] });
      parts.push({ g: G.cone(1.6, 3.2, 6), c: leaf[1], p: [0, 3, 0] });
      parts.push({ g: G.cone(1.25, 2.8, 6), c: leaf[0], p: [0, 4.6, 0] });
      parts.push({ g: G.cone(0.8, 2.4, 6), c: leaf[0], p: [0, 6.1, 0] });
    } else if (kind === 'fern') {
      for (var f = 0; f < 7; f++) {
        var an = f / 7 * Math.PI * 2;
        parts.push({ g: G.cone(0.28, 2.4, 3), c: f % 2 ? leaf[2] : leaf[0], p: [Math.cos(an) * 0.5, 0.8, Math.sin(an) * 0.5], r: [Math.sin(an) * 0.9, 0, -Math.cos(an) * 0.9] });
      }
    }
    return G.merge(parts);
  }

  // A banyan is one big tree with hanging roots: the first checkpoint's gate.
  function banyanGeo(S) {
    var leaf = [S.cols[2], S.cols[5], S.cols[3]], trunk = mixHex(S.cols[2], S.cols[5], 0.35), root = mixHex(trunk, '#6b4a34', S.silhouette ? 0.1 : 0.4);
    var parts = [];
    parts.push({ g: G.cyl(0.8, 1.4, 11, 7), c: trunk, p: [0, 5.5, 0] });
    parts.push({ g: G.ico(9, 1), c: leaf[0], p: [0, 13.5, 0], s: [1.6, 0.6, 1.1] });
    parts.push({ g: G.ico(6, 1), c: leaf[2], p: [-8, 11.5, 0.5], s: [1.3, 0.6, 1] });
    parts.push({ g: G.ico(6.4, 1), c: leaf[1], p: [8, 11.8, -0.5], s: [1.3, 0.6, 1] });
    // aerial roots drop from the canopy and become pillars either side of the trail
    for (var i = 0; i < 12; i++) {
      var x = (i - 5.5) * 1.7 + ((i * 7) % 3 - 1) * 0.4, h = 7 + (i * 5 % 4) * 1.4;
      parts.push({ g: G.cyl(0.07 + (i % 3) * 0.03, 0.17 + (i % 2) * 0.06, h, 4), c: root, p: [x, 11.2 - h / 2, ((i * 3) % 5 - 2) * 0.35] });
    }
    return G.merge(parts);
  }

  // ---- lives ----------------------------------------------------------------------------------
  function animalColors(S) {
    return S.silhouette
      ? { body: '#6b4a76', dark: '#2a2045', light: '#f1c9a8', accent: '#ffcf8a', beak: '#ffcf8a' }
      : { body: '#8a6a4a', dark: '#4b3b35', light: '#f2e4c8', accent: '#d8604a', beak: '#f0a93a' };
  }


  // ---- lives of the cave, village, pass and lake ---------------------------------------------------
  function buildMoreLife(kind, S, c, g, anim) {
    var dc = S.silhouette ? '#7a5a80' : '#a97a4a';
    if (kind === 'bats') {
      anim.bats = [];
      for (var i = 0; i < 6; i++) {
        var b = group();
        b.add(mesh(G.merge([{ g: G.ico(0.16, 0), c: c.dark, s: [1, 1.2, 1] }, { g: G.cone(0.05, 0.12, 3), c: c.dark, p: [0.06, 0.18, 0] }])));
        var wl = mesh(G.merge([{ g: G.box(0.42, 0.03, 0.2), c: c.dark, p: [0, 0, 0.21] }])), wr = mesh(G.merge([{ g: G.box(0.42, 0.03, 0.2), c: c.dark, p: [0, 0, -0.21] }]));
        b.add(wl, wr); b.userData = { wl: wl, wr: wr, i: i }; g.add(b); anim.bats.push(b);
      }
    } else if (kind === 'goats') {
      anim.heads = [];
      for (var gi = 0; gi < 2; gi++) {
        var m = group(); m.position.set(gi * 2.2, 0, gi ? 0.4 : 0);
        var fur = gi ? c.light : mixHex(c.light, dc, 0.35);
        m.add(mesh(G.merge([{ g: G.ico(0.5, 1), c: fur, p: [0, 0.75, 0], s: [1.3, 0.85, 0.75] }, { g: G.cyl(0.05, 0.04, 0.6, 4), c: c.dark, p: [-0.4, 0.3, 0.14] }, { g: G.cyl(0.05, 0.04, 0.6, 4), c: c.dark, p: [-0.4, 0.3, -0.14] },
          { g: G.cyl(0.05, 0.04, 0.6, 4), c: c.dark, p: [0.4, 0.3, 0.14] }, { g: G.cyl(0.05, 0.04, 0.6, 4), c: c.dark, p: [0.4, 0.3, -0.14] }])));
        var head = mesh(G.merge([{ g: G.ico(0.2, 1), c: fur, s: [1.3, 1, 0.9] }, { g: G.cone(0.04, 0.3, 3), c: c.dark, p: [-0.05, 0.25, 0.08], r: [0, 0, 0.5] }, { g: G.cone(0.04, 0.3, 3), c: c.dark, p: [-0.05, 0.25, -0.08], r: [0, 0, 0.5] }, { g: G.cone(0.05, 0.22, 3), c: c.light, p: [0.05, -0.28, 0] }]));
        head.position.set(0.7, 1.05, 0); m.add(head); anim.heads.push(head); g.add(m);
      }
    } else if (kind === 'marmot') {
      var body = mesh(G.merge([{ g: G.ico(0.45, 1), c: mixHex(dc, c.light, 0.3), p: [0, 0.5, 0], s: [1.15, 1.2, 0.9] }, { g: G.ico(0.26, 1), c: mixHex(dc, c.light, 0.45), p: [0.2, 1.1, 0], s: [1.1, 1, 0.9] }, { g: G.ico(0.07, 0), c: c.dark, p: [0.4, 1.15, 0.12] }, { g: G.ico(0.07, 0), c: c.dark, p: [0.4, 1.15, -0.12] }]));
      body.position.y = 0.05; g.add(body); anim.body = body;
    } else if (kind === 'ducks') {
      anim.ducks = [];
      for (var di = 0; di < 3; di++) {
        var d = group();
        d.add(mesh(G.merge([{ g: G.ico(0.38, 1), c: S.silhouette ? '#8f5f84' : '#8a6a4a', s: [1.4, 0.7, 0.8] }, { g: G.ico(0.2, 1), c: S.silhouette ? '#3f8f84' : '#2f8a6e', p: [0.5, 0.35, 0] }, { g: G.cone(0.07, 0.22, 3), c: c.beak, p: [0.74, 0.32, 0], r: [0, 0, -Math.PI / 2] }])));
        d.userData = { i: di }; g.add(d); anim.ducks.push(d);
      }
    } else if (kind === 'vulture') {
      g.add(mesh(G.merge([{ g: G.ico(0.35, 1), c: c.dark, s: [1.5, 0.7, 0.7] }, { g: G.ico(0.18, 1), c: c.light, p: [0.6, 0.1, 0] }, { g: G.cone(0.06, 0.25, 3), c: c.beak, p: [0.82, 0.05, 0], r: [0, 0, -Math.PI / 2] }, { g: G.box(0.7, 0.04, 0.3), c: c.dark, p: [-0.9, 0, 0] }])));
      var v1 = mesh(G.merge([{ g: G.box(0.9, 0.05, 2.2), c: c.dark, p: [0, 0, 1.1] }])), v2 = mesh(G.merge([{ g: G.box(0.9, 0.05, 2.2), c: c.dark, p: [0, 0, -1.1] }]));
      g.add(v1, v2); anim.w1 = v1; anim.w2 = v2;
    } else return false;
    return true;
  }

  function buildLife(kind, S) {
    var c = animalColors(S), g = group(), parts = [];
    var anim = {};
    if (buildMoreLife(kind, S, c, g, anim)) { g.userData.anim = anim; g.userData.kind = kind; return g; }
    if (kind === 'butterflies') {
      anim.wings = [];
      for (var i = 0; i < 5; i++) {
        var b = group();
        var wingL = mesh(G.merge([{ g: new THREE.CircleGeometry(0.28, 5), c: i % 2 ? c.accent : (S.silhouette ? '#ff9fb8' : '#6fb7e0'), p: [0, 0, 0.2] }]));
        var wingR = mesh(G.merge([{ g: new THREE.CircleGeometry(0.28, 5), c: i % 2 ? c.accent : (S.silhouette ? '#ff9fb8' : '#6fb7e0'), p: [0, 0, -0.2] }]));
        wingL.rotation.x = 0; wingR.rotation.x = 0;
        b.add(wingL, wingR); b.userData = { wl: wingL, wr: wingR, i: i }; g.add(b); anim.wings.push(b);
      }
    } else if (kind === 'hornbill') {
      var hb = [part(G.ico(0.45, 1), c.dark), { g: G.box(0.9, 0.38, 0.4), c: c.dark, p: [-0.5, -0.05, 0] }, { g: G.cone(0.2, 1.1, 4), c: c.beak, p: [0.95, 0.05, 0], r: [0, 0, -Math.PI / 2] },
        { g: G.box(0.5, 0.2, 0.2), c: c.accent, p: [0.65, 0.35, 0] }, { g: G.box(0.6, 0.05, 0.35), c: c.light, p: [-0.95, -0.05, 0] }];
      g.add(mesh(G.merge(hb)));
      var w1 = mesh(G.merge([{ g: G.box(1.5, 0.05, 0.8), c: c.dark, p: [0, 0, 0.45] }])), w2 = mesh(G.merge([{ g: G.box(1.5, 0.05, 0.8), c: c.dark, p: [0, 0, -0.45] }]));
      g.add(w1, w2); anim.w1 = w1; anim.w2 = w2;
    } else if (kind === 'langurs') {
      anim.heads = [];
      for (var l = 0; l < 2; l++) {
        var m = group(); m.position.set(l * 1.7, 0, l ? 0.5 : 0);
        var fur = l ? mixHex(c.body, c.light, 0.25) : c.body;
        m.add(mesh(G.merge([{ g: G.ico(0.55, 1), c: fur, p: [0, 0.7, 0], s: [1, 1.2, 0.9] }, { g: G.cyl(0.07, 0.04, 1.8, 4), c: fur, p: [-0.65, 0.9, 0], r: [0, 0, 0.9] }, { g: G.box(0.2, 0.6, 0.2), c: fur, p: [0.3, 0.2, 0.2] }, { g: G.box(0.2, 0.6, 0.2), c: fur, p: [0.3, 0.2, -0.2] }])));
        var head = mesh(G.merge([{ g: G.ico(0.32, 1), c: c.dark, p: [0, 0, 0] }, { g: G.ico(0.4, 1), c: c.light, p: [0, 0.2, 0], s: [1, 0.55, 1] }]));
        head.position.set(0.12, 1.55, 0); m.add(head); anim.heads.push(head);
        g.add(m);
      }
    } else if (kind === 'deer') {
      var dc = S.silhouette ? '#7a5a80' : '#a97a4a';
      var body = mesh(G.merge([{ g: G.ico(0.8, 1), c: dc, p: [0, 1.15, 0], s: [1.35, 0.8, 0.7] }, { g: G.cyl(0.07, 0.05, 1.1, 4), c: c.dark, p: [-0.55, 0.55, 0.18] }, { g: G.cyl(0.07, 0.05, 1.1, 4), c: c.dark, p: [-0.55, 0.55, -0.18] },
        { g: G.cyl(0.07, 0.05, 1.1, 4), c: c.dark, p: [0.55, 0.55, 0.18] }, { g: G.cyl(0.07, 0.05, 1.1, 4), c: c.dark, p: [0.55, 0.55, -0.18] }, { g: G.cone(0.1, 0.4, 4), c: c.light, p: [-1.05, 1.35, 0], r: [0, 0, 1.2] }]));
      g.add(body);
      var neck = group(); neck.position.set(0.75, 1.3, 0);
      neck.add(mesh(G.merge([{ g: G.cyl(0.12, 0.16, 0.7, 5), c: dc, p: [0.18, 0.28, 0], r: [0, 0, -0.5] }, { g: G.ico(0.22, 1), c: dc, p: [0.5, 0.58, 0], s: [1.4, 1, 0.9] }, { g: G.cone(0.04, 0.3, 3), c: c.dark, p: [0.43, 0.88, 0.1] }, { g: G.cone(0.04, 0.3, 3), c: c.dark, p: [0.43, 0.88, -0.1] }])));
      g.add(neck); anim.neck = neck;
    }
    g.userData.anim = anim; g.userData.kind = kind;
    return g;
  }

  // ---- the river's creatures ------------------------------------------------------------------
  function buildFish(S) {
    var col = S.silhouette ? '#ffcf8a' : '#e0a34a';
    return mesh(G.merge([{ g: G.ico(0.5, 1), c: col, s: [1.6, 0.6, 0.35] }, { g: G.cone(0.32, 0.6, 3), c: mixHex(col, S.ink, 0.25), p: [-0.9, 0, 0], r: [0, 0, Math.PI / 2] }, { g: G.ico(0.1, 0), c: S.ink, p: [0.55, 0.1, 0.12] }]));
  }
  function buildTurtle(S) {
    var shell = S.silhouette ? '#8f5f84' : '#5f8a5a';
    return mesh(G.merge([{ g: G.ico(0.8, 1), c: shell, s: [1.2, 0.55, 1] }, { g: G.ico(0.3, 1), c: mixHex(shell, S.cols[4], 0.4), p: [1.05, 0.05, 0] }, { g: G.ico(0.28, 0), c: mixHex(shell, S.cols[4], 0.4), p: [0.6, -0.25, 0.65], s: [1.4, 0.4, 0.8] }, { g: G.ico(0.28, 0), c: mixHex(shell, S.cols[4], 0.4), p: [0.6, -0.25, -0.65], s: [1.4, 0.4, 0.8] }, { g: G.ico(0.26, 0), c: mixHex(shell, S.cols[4], 0.4), p: [-0.6, -0.25, 0.55], s: [1.3, 0.4, 0.8] }, { g: G.ico(0.26, 0), c: mixHex(shell, S.cols[4], 0.4), p: [-0.6, -0.25, -0.55], s: [1.3, 0.4, 0.8] }]));
  }
  function buildCrab(S) {
    var col = S.silhouette ? '#ff9fb8' : '#d8604a';
    var parts = [{ g: G.ico(0.4, 1), c: col, s: [1.4, 0.55, 1] }, { g: G.ico(0.2, 0), c: col, p: [0.75, 0.25, 0.45] }, { g: G.ico(0.2, 0), c: col, p: [0.75, 0.25, -0.45] }];
    for (var i = 0; i < 3; i++) { parts.push({ g: G.cyl(0.03, 0.03, 0.6, 3), c: col, p: [(i - 1) * 0.3, -0.15, 0.55], r: [0.9, 0, 0] }); parts.push({ g: G.cyl(0.03, 0.03, 0.6, 3), c: col, p: [(i - 1) * 0.3, -0.15, -0.55], r: [-0.9, 0, 0] }); }
    return mesh(G.merge(parts));
  }

  T.models = { buildWalker: buildWalker, poseWalker: poseWalker, treeGeo: treeGeo, banyanGeo: banyanGeo, buildLife: buildLife, buildFish: buildFish, buildTurtle: buildTurtle, buildCrab: buildCrab };
})();

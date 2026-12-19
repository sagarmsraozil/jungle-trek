// Three.js helpers: merged vertex-coloured geometry, soft textures drawn on a 2D canvas, and colour setup.
// Colours are used as raw sRGB values (colour management off), so palette hex codes reach the screen unchanged.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var U = T.u;

  function setup() {
    THREE.ColorManagement.enabled = false;
  }

  var tmpObj = null;
  function placed(g, o) {
    if (!tmpObj) tmpObj = new THREE.Object3D();
    var p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s || [1, 1, 1];
    tmpObj.position.set(p[0], p[1], p[2]);
    tmpObj.rotation.set(r[0], r[1], r[2]);
    tmpObj.scale.set(typeof s === 'number' ? s : s[0], typeof s === 'number' ? s : s[1], typeof s === 'number' ? s : s[2]);
    tmpObj.updateMatrix();
    g.applyMatrix4(tmpObj.matrix);
    return g;
  }

  // parts: [{g: BufferGeometry, c: '#hex' or [r,g,b], p, r, s}] -> one non-indexed geometry with a colour attribute.
  function merge(parts) {
    var pos = [], col = [];
    parts.forEach(function (part) {
      var g = part.g.index ? part.g.toNonIndexed() : part.g.clone();
      placed(g, part);
      var c = U.hex(part.c), a = g.attributes.position.array;
      for (var i = 0; i < a.length; i++) pos.push(a[i]);
      for (var j = 0; j < a.length / 3; j++) col.push(c[0], c[1], c[2]);
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }

  function mat(opts) {
    var o = { vertexColors: true, side: THREE.DoubleSide };
    for (var k in opts) o[k] = opts[k];
    return new THREE.MeshBasicMaterial(o);
  }

  // Radial soft disc (sun, clouds, glows). Drawn with a 2D gradient, never a blur filter.
  function glowTexture(inner, outer) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, inner); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; return t;
  }
  function rgba(c, a) { c = U.hex(c); return 'rgba(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ',' + a + ')'; }

  function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
  function cyl(rt, rb, h, seg) { return new THREE.CylinderGeometry(rt, rb, h, seg || 6); }
  function ico(r, d) { return new THREE.IcosahedronGeometry(r, d || 0); }
  function cone(r, h, seg) { return new THREE.ConeGeometry(r, h, seg || 6); }

  T.gfx = { setup: setup, merge: merge, mat: mat, glowTexture: glowTexture, rgba: rgba, box: box, cyl: cyl, ico: ico, cone: cone, placed: placed };
})();

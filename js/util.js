// Small math and noise helpers. Every game file shares one global, Trek, because classic
// script tags (no modules) are what work when index.html is opened from disk.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  // Integer hash to [0,1). Same input always gives the same value, so the world needs no stored terrain.
  function hash(i, s) {
    var h = (Math.imul(i | 0, 374761393) + Math.imul(s | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // Smooth value noise in [-1,1] along one axis.
  function noise(x, s) {
    var i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
    return lerp(hash(i, s), hash(i + 1, s), u) * 2 - 1;
  }

  // mulberry32: a small seeded generator; the tests use it for a repeatable weather rng.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Colours are [r,g,b] floats in 0..1, in sRGB space, because the renderer's colour management is off
  // so palette hex values reach the screen unchanged.
  function hex(s) {
    if (typeof s !== 'string') return s;
    var n = parseInt(s.slice(1), 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function mix(a, b, t) {
    a = hex(a); b = hex(b);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  T.u = { clamp: clamp, lerp: lerp, smooth: smooth, hash: hash, noise: noise, mulberry32: mulberry32, hex: hex, mix: mix };
  if (typeof module === 'object' && module.exports) module.exports = T.u;
})();

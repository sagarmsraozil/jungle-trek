// The ground along the trail as a pure function of x (world px), so the route needs no stored terrain.
// Heights are in world px, up is positive.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js'), U = T.u || require('./util.js');
  var R = C.RIVER;
  var seed = 7, baseAtRiver = null;

  function setSeed(s) { seed = s | 0; baseAtRiver = null; }

  // How steeply the trail climbs, in px per px, chapter by chapter: gentle jungle, the cave and village, the steep pass,
  // a level lake, then the climb. The terrain only ever gains height over the whole route.
  var RISE = [[0, 0.03], [13900, 0.06], [20000, 0.09], [24000, 0], [C.CLIMB_X, 0.1]];
  function rise(x) {
    var h = 0;
    for (var i = 0; i < RISE.length; i++) {
      var a = RISE[i][0], b = i + 1 < RISE.length ? RISE[i + 1][0] : Infinity;
      if (x <= a) break;
      h += (Math.min(x, b) - a) * RISE[i][1];
    }
    return h;
  }

  // The hill near x 3200 is steep enough to slow him before river flattening.
  function land(x) {
    var rise_ = rise(x);
    var hills = 42 * U.noise(x / 520, seed) + 16 * U.noise(x / 170, seed + 1) + 30 * U.noise(x / 1500, seed + 2);
    var hill = 80 * U.smooth(2700, 3300, x) * (1 - U.smooth(3300, 3900, x));
    return rise_ + hills + hill;
  }

  function riverBase() { if (baseAtRiver === null) baseAtRiver = land(R.x0); return baseAtRiver; }

  // Water sits a little below the banks.
  function waterLevel() { return riverBase() - R.lip; }

  // The lake and the camps are level on purpose: the lake so it can hold still water, the camps so a tent or a hut can stand.
  var lakeBase = null;
  function lakeBaseY() { if (lakeBase === null) lakeBase = land(C.LAKE.x0); return lakeBase; }
  function lakeLevel() { return lakeBaseY() - 5; }
  function campPlateau(x) {
    if (x < C.CLIMB_X + C.CAMP_GAP / 2) return null;
    var k = Math.round((x - C.CLIMB_X) / C.CAMP_GAP), cx = C.CLIMB_X + k * C.CAMP_GAP;
    return { cx: cx, f: 1 - U.smooth(90, 320, Math.abs(x - cx)) };
  }

  // The land with the river, lake and camp flattening applied but no river bowl: far ridges follow this.
  function surface(x) {
    var f = U.smooth(R.x0 - 650, R.x0 - 150, x) * (1 - U.smooth(R.x1 + 150, R.x1 + 650, x));
    var y = U.lerp(land(x), riverBase(), f);
    var L = C.LAKE, fl = U.smooth(L.x0 - 500, L.x0 - 100, x) * (1 - U.smooth(L.x1 + 100, L.x1 + 500, x));
    if (fl > 0) y = U.lerp(y, lakeBaseY(), fl);
    var p = campPlateau(x);
    if (p && p.f > 0) y = U.lerp(y, land(p.cx), p.f);
    return y;
  }

  function ground(x) {
    var y = surface(x);
    var bowl = U.smooth(R.x0 - 40, R.x0 + 70, x) * (1 - U.smooth(R.x1 - 70, R.x1 + 40, x));
    var floor = R.bedDepth * (0.78 + 0.22 * Math.sin((x - R.x0) / 140)) + 6 * U.noise(x / 40, seed + 5);
    var B = C.BRIDGE, gully = U.smooth(B.x0, B.x0 + 45, x) * (1 - U.smooth(B.x1 - 45, B.x1, x));
    return y - bowl * floor - gully * B.depth;
  }

  // Where his feet are: the ground, except on the bamboo bridge, whose deck spans the gully flat.
  function walkSurface(x) {
    var B = C.BRIDGE;
    if (x > B.x0 && x < B.x1) return deck(x);
    return ground(x);
  }
  // Straight between the two banks, so he never steps up or down at either end.
  function deck(x) {
    var B = C.BRIDGE;
    return U.lerp(surface(B.x0), surface(B.x1), (x - B.x0) / (B.x1 - B.x0));
  }

  function isWater(x) { return x > R.x0 && x < R.x1 && ground(x) < waterLevel(); }

  // Uphill slope in px per px. Downhill never slows him.
  function slope(x) { return (walkSurface(x + 6) - walkSurface(x - 6)) / 12; }
  function slopeFactor(x) { return 1 - 0.5 * U.smooth(0.07, 0.26, slope(x)); }

  function chapterAt(x) {
    var list = C.CHAPTERS;
    for (var i = 0; i < list.length; i++) if (x >= list[i].from && x < list[i].to) return i;
    return x < 0 ? 0 : list.length - 1;
  }

  // Altitude only rises: it follows the farthest point he has reached, never the dip into the river.
  // Three legs: the first slice's gentle rate, a steeper rise to the lake, then the climb from 4,600 m.
  function altitude(maxX) {
    var a = C.START_ALT, rain = 13900;
    if (maxX <= rain) return Math.round(a + maxX * 0.03 * 0.9);
    var atRain = a + rain * 0.03 * 0.9;
    if (maxX <= C.CLIMB_X) return Math.round(atRain + (C.ALT_AT_CLIMB - atRain) * (maxX - rain) / (C.CLIMB_X - rain));
    return Math.round(C.ALT_AT_CLIMB + (maxX - C.CLIMB_X) * C.ALT_PER_PX);
  }

  // Night as 0..1: none before the climb, then half a day each of daylight and dark, with soft dusks.
  function night(x) {
    if (x < C.CLIMB_X) return 0;
    var t = 0.5 - 0.5 * Math.cos(Math.PI * (x - C.CLIMB_X) / C.DAY_HALF);
    return U.smooth(0.2, 0.8, t);
  }
  // A new day begins at each dawn on the climb, counted from the farthest point reached.
  function day(maxX) { return 1 + Math.floor(Math.max(0, maxX - C.CLIMB_X + C.DAY_HALF / 2) / (2 * C.DAY_HALF)); }

  T.world = { lakeLevel: lakeLevel, night: night, day: day, setSeed: setSeed, ground: ground, walkSurface: walkSurface, deck: deck, surface: surface, land: land, waterLevel: waterLevel, isWater: isWater, slope: slope, slopeFactor: slopeFactor, chapterAt: chapterAt, altitude: altitude };
  if (typeof module === 'object' && module.exports) module.exports = T.world;
})();

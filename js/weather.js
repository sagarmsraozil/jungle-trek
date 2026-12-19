// Random weather: clear spells, rain, storms with lightning and thunder, and gusts. Nothing here runs on a
// schedule: every length is drawn from the rng each time. One slip per storm, never during a rest.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js');
  var W = C.WEATHER;

  function between(rng, r) { return r[0] + rng() * (r[1] - r[0]); }

  function create(rng) {
    rng = rng || Math.random;
    var w = {
      t: 0, kind: 0,            // 0 clear, 1 rain, 2 storm
      level: 0,                 // eased 0..1, rain reaches 0.5 and a storm 1
      until: between(rng, [4, 12]),
      slipAt: 0, slipPending: false,
      gust: 0, gustLevel: 0, gustUntil: between(rng, W.gustGap),
      flashAt: 0, boltAt: -99, boltX: 0.5,
      thunderAt: 0,
      events: [],               // consumed by the game each step: {type:'flash'|'thunder'|'slip'|'spell', ...}
      slips: 0, storms: 0, rains: 0
    };

    function startSpell() {
      var len = between(rng, W.spell);
      w.kind = rng() < W.stormShare ? 2 : 1;
      w.until = w.t + len;
      if (w.kind === 2) {
        w.storms++;
        w.flashAt = w.t + 2 + rng() * 3;
        // Somewhere in the first 80% of the storm, at random.
        w.slipAt = w.t + 2 + rng() * Math.max(1, len * 0.8 - 2);
        w.slipPending = true;
      } else {
        w.rains++;
        w.slipPending = false;
      }
      w.events.push({ type: 'spell', kind: w.kind });
    }

    w.update = function (dt, resting) {
      w.t += dt;
      if (w.t >= w.until) {
        if (w.kind) { w.kind = 0; w.slipPending = false; w.until = w.t + between(rng, W.clear); w.events.push({ type: 'spell', kind: 0 }); }
        else startSpell();
      }
      var target = [0, 0.5, 1][w.kind];
      w.level += (target - w.level) * (1 - Math.exp(-dt * 0.7));

      if (w.t >= w.gustUntil) {
        w.gust = w.gust ? 0 : 1;
        w.gustUntil = w.t + (w.gust ? between(rng, W.gustLen) : between(rng, W.gustGap));
      }
      w.gustLevel += (w.gust - w.gustLevel) * (1 - Math.exp(-dt * 1.5));

      if (w.kind === 2 && w.level > 0.6 && w.t >= w.flashAt) {
        w.flashAt = w.t + between(rng, W.bolt);
        w.boltAt = w.t;
        w.boltX = 0.1 + rng() * 0.8;
        w.thunderAt = w.t + 0.4 + rng() * 2.1;
        w.events.push({ type: 'flash', x: w.boltX });
      }
      if (w.thunderAt && w.t >= w.thunderAt) { w.thunderAt = 0; w.events.push({ type: 'thunder' }); }

      // A slip waits for a rest to end; it is dropped when its storm ends.
      if (w.slipPending && w.t >= w.slipAt && !resting) {
        w.slipPending = false; w.slips++;
        w.events.push({ type: 'slip' });
      }
    };

    // Seconds since the last bolt, for the flash curve.
    w.flash = function () {
      var a = w.t - w.boltAt;
      if (a < 0 || a > 0.6) return 0;
      return a < 0.08 ? 1 : a < 0.16 ? 0.3 : a < 0.24 ? 0.8 : 0.8 * (1 - (a - 0.24) / 0.36);
    };

    // Rain slows him to about two thirds of his pace; a full storm to about a third.
    w.speedFactor = function () { return 1 - w.level * W.rainSlow; };
    // How hard he leans into the wind, 0..1.
    w.wind = function () { return Math.max(w.level * 0.9, w.gustLevel); };

    return w;
  }

  T.weather = { create: create };
  if (typeof module === 'object' && module.exports) module.exports = T.weather;
})();

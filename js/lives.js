// Lives he notices on the way. He stops beside each one for 3.4 s; a life shows once he has stood still
// for 0.9 s, and fades when he walks on. Standing still anywhere near a site shows it again.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js'), U = T.u || require('./util.js');
  var NEAR = 150;

  function create() { return { done: {}, active: -1, pauseT: 0, stillT: 0, alpha: 0, shown: -1 }; }

  // w: walker state. Returns whether he should stand still beside a life right now.
  function update(l, w, dt, blocked) {
    var moving = Math.abs(w.vx) > 6;
    l.stillT = moving || blocked ? 0 : l.stillT + dt;

    var close = C.livesNear(w.x, NEAR);
    if (!blocked && l.pauseT <= 0) {
      for (var c = 0; c < close.length; c++) {
        var i = close[c], site = C.lifeAt(i);
        if (!l.done[i] && Math.abs(w.x - site.x) < 6 && w.x <= site.x + 6) { l.done[i] = true; l.pauseT = C.LIFE_PAUSE; l.active = i; break; }
      }
    }
    if (l.pauseT > 0) l.pauseT = Math.max(0, l.pauseT - dt);

    var near = -1, best = NEAR;
    if (!blocked) for (var q = 0; q < close.length; q++) {
      var d = Math.abs(w.x - C.lifeAt(close[q]).x);
      if (d < best) { best = d; near = close[q]; }
    }
    var want = near >= 0 && l.stillT >= C.STILL_FOR_LIFE ? near : -1;
    if (want >= 0) l.shown = want;
    l.alpha += ((want >= 0 ? 1 : 0) - l.alpha) * (1 - Math.exp(-dt * (want >= 0 ? 3 : 2)));
    if (l.alpha < 0.01 && want < 0) l.shown = -1;
    return l.pauseT > 0;
  }

  T.lives = { create: create, update: update };
  if (typeof module === 'object' && module.exports) module.exports = T.lives;
})();

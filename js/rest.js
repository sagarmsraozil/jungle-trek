// A rest at a checkpoint, as a pure timeline in seconds after he arrives.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js'), U = T.u || require('./util.js');
  var R = C.REST;

  function create(cp) { return { cp: cp, t: 0, skipped: false }; }
  function update(r, dt) { r.t += dt; }
  function done(r) { return r.t >= R.leave; }

  // Right arrow skips ahead once the page has been open long enough to read.
  function skip(r) {
    if (r.t >= R.skipAfter && r.t < R.leave) { r.t = R.leave; r.skipped = true; return true; }
    return false;
  }

  // Everything the screen needs at time t, each value 0..1.
  function phase(r) {
    var t = r.t;
    var cardEnd = R.card + R.cardLen;
    return {
      sit: U.smooth(0, R.sit, t),
      push: U.smooth(0, 1.6, t) * (1 - U.smooth(R.leave - 1, R.leave, t)),      // camera eases in, then back out
      bars: U.smooth(R.barsIn, R.barsIn + 0.5, t) * (1 - U.smooth(R.barsOut - 0.5, R.barsOut, t)),
      line: U.smooth(R.barsIn + 0.2, R.barsIn + 0.8, t) * (1 - U.smooth(R.barsOut - 0.5, R.barsOut, t)),
      glow: U.smooth(R.glow, R.glow + 0.6, t) * (1 - U.smooth(R.card + 0.6, R.card + 1.4, t)),
      card: U.smooth(R.card, R.card + 0.5, t) * (1 - U.smooth(cardEnd - 0.6, cardEnd, t)),
      satchel: U.smooth(cardEnd - 0.6, cardEnd + 0.2, t),
      canSkip: t >= R.skipAfter && t < R.leave
    };
  }

  T.rest = { create: create, update: update, done: done, skip: skip, phase: phase };
  if (typeof module === 'object' && module.exports) module.exports = T.rest;
})();

// The walker's body as pure state: where he is, whether he walks, swims, slips or sits.
// Speeds are world px per second. Nothing here can fail him: breath always ends in a rise, a slip always ends in a stand.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js'), U = T.u || require('./util.js'), world = T.world || require('./world.js');

  var SLIP = { fall: 0.5, kneel: 1.8, rise: 0.9 };
  SLIP.total = SLIP.fall + SLIP.kneel + SLIP.rise;
  var DIVE_SPEED = 30, MAX_BELOW_SURFACE_GAP = 18;

  function create(x) {
    return { x: x || 0, vx: 0, mode: 'walk', depth: 0, targetDepth: 0, breath: C.BREATH, diving: false, autoDived: false,
      medalSunk: false, slipT: 0, maxX: x || 0, walked: 0, events: [] };
  }

  function bedDepth(x) { return Math.max(0, world.waterLevel() - world.ground(x)); }

  // Begin a slip. Refused in water, which keeps the storm's one slip for the bank.
  function slip(s) {
    if (s.mode === 'slip' || s.mode === 'sit' || world.isWater(s.x)) return false;
    s.mode = 'slip'; s.slipT = 0; return true;
  }

  // inp: {right,left,down,up}. env: {weather: speed factor 0..1, resting, standStill}.
  function step(s, inp, env, dt) {
    s.events.length = 0;
    var inWater = world.isWater(s.x);

    if (env.resting) { s.mode = 'sit'; s.vx = 0; return; }
    if (s.mode === 'sit') s.mode = 'walk';

    if (s.mode === 'slip') {
      s.slipT += dt; s.vx = 0;
      if (s.slipT >= SLIP.total) { s.mode = 'walk'; s.events.push('stood'); }
      return;
    }

    var fast = inp.right ? C.FAST : 1;
    var target;
    if (inWater) {
      s.mode = 'swim';
      // Even a full storm leaves him a slow forward pace against the current.
      target = inp.left ? -C.CURRENT : Math.max(8, C.WALK * fast * env.weather - C.CURRENT);
    } else {
      s.mode = (inp.left || env.standStill) ? 'stand' : 'walk';
      target = s.mode === 'stand' ? 0 : C.WALK * fast * env.weather * world.slopeFactor(s.x);
    }
    s.vx += (target - s.vx) * (1 - Math.exp(-dt * 5));
    var nx = Math.max(0, Math.min(C.MAX_X, s.x + s.vx * dt));
    // Only the start of the trail is a wall: the climb has no end.
    s.x = nx;
    s.walked += Math.abs(s.vx * dt);
    if (s.x > s.maxX) s.maxX = s.x;

    updateDepth(s, inp, inWater, dt);
  }

  function updateDepth(s, inp, inWater, dt) {
    if (!inWater) { s.depth = Math.max(0, s.depth - 90 * dt); s.diving = false; s.targetDepth = 0; s.breath = C.BREATH; s.autoDived = s.autoDived && s.x > C.RIVER.x0; return; }
    var maxDepth = Math.max(0, bedDepth(s.x) - MAX_BELOW_SURFACE_GAP);

    if (!s.autoDived && s.x > C.RIVER.x0 + C.DIVE_IN && s.breath >= C.BREATH - 0.01) {
      s.autoDived = true; s.diving = true; s.targetDepth = Math.min(55, maxDepth * 0.6); s.events.push('dive');
    }
    if (inp.down) { s.diving = true; s.targetDepth = Math.min(maxDepth, Math.max(s.targetDepth, s.depth) + 45 * dt); }
    if (inp.up) { s.targetDepth = Math.max(0, s.targetDepth - 45 * dt); if (s.targetDepth <= 0) s.diving = false; }

    if (s.depth > 10) {
      s.breath -= dt;
      if (s.breath <= 0) { s.breath = 0; s.diving = false; s.targetDepth = 0; s.events.push('rose'); }
    } else if (s.depth < 4) {
      s.breath = Math.min(C.BREATH, s.breath + 4 * dt);
    }
    var goal = s.diving ? Math.min(s.targetDepth, maxDepth) : 0;
    s.depth += Math.max(-DIVE_SPEED * 1.4, Math.min(DIVE_SPEED, goal - s.depth)) * Math.min(1, dt * 4) * 2.2;
    if (s.depth < 0) s.depth = 0;
    if (!s.medalSunk && s.depth > 12) { s.medalSunk = true; s.events.push('medal'); }
  }

  T.walker = { create: create, step: step, slip: slip, SLIP: SLIP, bedDepth: bedDepth };
  if (typeof module === 'object' && module.exports) module.exports = T.walker;
})();

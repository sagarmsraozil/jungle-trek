// The game loop and everything that ties the modules together: a fixed 60 Hz update, an eased camera,
// and a render each animation frame that blends between the last two updates.
(function () {
  var T = globalThis.Trek, C = T.C, U = T.u, world = T.world, W = T.walker, PX = C.PX;
  var params = new URLSearchParams(location.search);
  var seedParam = parseInt(params.get('seed'), 10);
  var seed = isFinite(seedParam) ? seedParam : 2416167689;
  world.setSeed(seed);
  var dev = params.has('dev');

  var store = null;
  try { store = window.localStorage; store.getItem(C.SAVE_KEY); } catch (e) { store = null; }
  var saved = store ? T.save.load(store) : T.save.sanitize(null);

  var canvas = document.getElementById('stage');
  var why = document.getElementById('why');
  var climbIntro = C.CLIMB_INTRO;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduced = mq.matches;
  if (mq.addEventListener) mq.addEventListener('change', function (e) { reduced = e.matches; });

  var startX = T.save.resumeX(saved.x);
  var S = {
    started: false, paused: false, t: 0, acc: 0,
    walker: W.create(startX), weather: T.weather.create(), lives: T.lives.create(), rest: null, restCp: null,
    finds: saved.finds.slice(), medalSunk: saved.medalSunk, style: saved.style, volume: saved.volume, muted: saved.muted,
    phase: 0, swimPhase: 0, lean: 0, sit: 0, underA: 0,
    chapter: world.chapterAt(startX), chapterT: 99,
    seenClimbLook: saved.seenClimbLook, autoLook: 0,
    cam: { x: 0, y: 0, d: 30, lookDX: 0, lookDY: 0.75 }, prevCam: null, prevWalker: { x: startX, y: 0 },
    caption: { text: '', t: 99, len: 4 }, medal: { sinking: false, x: 0, y: 0 }, riverUnlocked: saved.medalSunk ? 1 : 0,
    pendingSlip: 0, keys: {}, saveT: 0, slips: 0, frames: 0, dpr: 1, night: world.night(startX), look: 0, padLook: false, nextCp: 1, hintLook: false
  };
  S.nextCp = nextUnfound();
  S.walker.maxX = Math.max(saved.maxX, startX);
  S.walker.medalSunk = saved.medalSunk;
  var CAM_H = 2.9;                                    // camera height above his feet, in scene units
  var devCtl = { stepsPerFrame: 1 }, padUpToggle = false;

  // ---- scene --------------------------------------------------------------------------------
  var scene = null;
  function buildScene(id) {
    if (scene) scene.dispose();
    S.style = id;
    scene = T.createScene(canvas, id, seed, S.walker.x);
    resize();
  }
  function resize() {
    var maxDpr = S.dprCap || 2;
    S.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    scene.resize(window.innerWidth, window.innerHeight, S.dpr);
  }
  window.addEventListener('resize', function () { if (scene) resize(); });

  // ---- helpers ----------------------------------------------------------------------------------
  function feetY(w) { return world.isWater(w.x) ? world.waterLevel() - w.depth - 3 : world.walkSurface(w.x); }
  function say(text, len) { S.caption.text = text; S.caption.t = 0; S.caption.len = len || 4; }
  function resting() { return !!S.rest; }
  function canLook() { return !world.isWater(S.walker.x) && !resting() && S.walker.mode !== 'slip'; }
  // The first checkpoint whose find is not in the satchel yet. Finds only ever grow, so this only moves forward.
  function nextUnfound() { var n = 1; while (S.finds.indexOf(C.checkpoint(n).id) >= 0) n++; return n; }
  function saveNow() {
    if (!store) return;
    var w = S.walker;
    T.save.save(store, { x: S.rest ? S.restCp.x : (w.x), maxX: w.maxX, finds: S.finds, medalSunk: S.medalSunk, seenClimbLook: S.seenClimbLook, style: S.style, volume: S.volume, muted: S.muted });
  }

  function updateAutoLook(dt) {
    S.autoLook = Math.max(0, S.autoLook - dt);
    if (!S.seenClimbLook && C.CHAPTERS[S.chapter].id === 'climb' &&
        S.chapterT >= climbIntro.lookDelay && !resting()) {
      S.autoLook = climbIntro.lookTime;
      S.seenClimbLook = true;
      S.padLook = false;
      saveNow();
    }
  }
  function dismissAutoLook() { S.autoLook = 0; S.keys = {}; }

  // ---- the update step ----------------------------------------------------------------------------
  function step(dt) {
    var w = S.walker, wea = S.weather, keys = S.keys;
    S.t += dt;
    S.chapterT += dt; S.caption.t += dt;

    wea.update(dt, resting());
    while (wea.events.length) {
      var ev = wea.events.shift();
      if (ev.type === 'thunder') T.audio.thunder();
      else if (ev.type === 'slip') S.pendingSlip = 12;
    }
    if (S.pendingSlip > 0) {
      S.pendingSlip -= dt;
      if (W.slip(w)) { S.pendingSlip = 0; S.slips++; T.audio.thud(); }
    }

    var inp = { right: !!keys.ArrowRight, left: !!keys.ArrowLeft, down: !!keys.ArrowDown, up: !!keys.ArrowUp };
    if (S.rest) { inp.right = inp.left = inp.down = inp.up = false; }

    var inWater = world.isWater(w.x);
    // On land the up arrow is the look-back: he stops, the camera rises and the whole route shows below him.
    if (!canLook()) S.padLook = false;
    updateAutoLook(dt);
    var wantLook = S.autoLook > 0 || ((keys.ArrowUp || S.padLook) && canLook()) ? 1 : 0;
    S.look += (wantLook - S.look) * (reduced ? 1 : 1 - Math.exp(-dt * 2.6));
    var looking = S.look > 0.15 && wantLook;
    var pause = T.lives.update(S.lives, w, dt, resting() || inWater || w.mode === 'slip');
    var env = { weather: wea.speedFactor() * (1 - 0.12 * wea.gustLevel), resting: resting(), standStill: pause || looking || S.autoLook > 0 };
    W.step(w, inp, env, dt);

    w.events.forEach(function (e) {
      if (e === 'medal') { S.medalSunk = true; S.medal.sinking = true; S.medal.x = w.x; S.medal.y = (world.waterLevel() - w.depth) * PX; say('To stay afloat, he let the medal sink.', 5); }
      else if (e === 'rose') say('He rose for air. The river waited.', 4);
    });
    if (S.medal.sinking) {
      var floor = world.ground(S.medal.x) * PX + 0.25;
      S.medal.y = Math.max(floor, S.medal.y - 0.9 * dt);
    }
    S.riverUnlocked += ((S.medalSunk ? 1 : 0) - S.riverUnlocked) * (1 - Math.exp(-dt * 1.2));

    // walk cycle, lean and posture
    S.phase += Math.abs(w.vx) * dt * 0.115;
    S.swimPhase += (2 + Math.abs(w.vx) * 0.05) * dt * 3;
    var leanT = Math.min(1, wea.wind()) * (w.mode === 'walk' ? 1 : 0.35);
    S.lean += (leanT - S.lean) * (1 - Math.exp(-dt * 3));
    S.underA += ((w.depth > 10 ? 1 : 0) - S.underA) * (1 - Math.exp(-dt * 3));

    // checkpoints
    if (!S.rest && !inWater) {
      var cp = C.checkpoint(S.nextCp);
      if (w.x >= cp.x) { w.x = cp.x; w.vx = 0; S.rest = T.rest.create(cp); S.restCp = cp; S.look = 0; saveNow(); }
    }
    if (S.rest) {
      T.rest.update(S.rest, dt);
      S.sit = T.rest.phase(S.rest).sit;
      if (S.rest.t >= C.REST.card + C.REST.cardLen - 0.6 && S.finds.indexOf(S.restCp.id) < 0) { S.finds.push(S.restCp.id); S.nextCp = nextUnfound(); T.audio.chime(); saveNow(); }
      if (T.rest.done(S.rest)) { S.rest = null; S.sit = 0; saveNow(); }
    }

    var ci = world.chapterAt(w.x);
    if (ci !== S.chapter) { S.chapter = ci; S.chapterT = 0; }
    if (!S.hintLook && w.x > C.CLIMB_X + 400 && S.finds.indexOf('lake') >= 0) { S.hintLook = true; say('Hold \u2191 to look back.', 5); }

    S.night += (world.night(w.x) - S.night) * (1 - Math.exp(-dt * 1.2));

    stepCamera(dt);

    S.saveT += dt;
    if (S.saveT > 2) { S.saveT = 0; saveNow(); }
  }

  // ---- camera: a wide shot at each chapter start, a push-in at rests ---------------------------------------
  function visibleHalfWidth(d) { return d * Math.tan(17 * Math.PI / 180) * (window.innerWidth / window.innerHeight); }
  function stepCamera(dt) {
    var w = S.walker, cam = S.cam, ph = S.rest ? T.rest.phase(S.rest) : null;
    var wide = 1 - U.smooth(0, 7, S.chapterT);
    var d = 24 + 7 * wide;
    if (ph) d *= 1 - 0.1 * ph.push;
    d += S.look * 18;
    var lead = visibleHalfWidth(d) / 3;
    var tx = w.x * PX + lead, ty = feetY(w) * PX + CAM_H + S.look * 7;
    var k = reduced ? 1 : null;
    cam.x += (tx - cam.x) * (k || 1 - Math.exp(-dt * 3));
    cam.y += (ty - cam.y) * (k || 1 - Math.exp(-dt * 2.2));
    cam.d += (d - cam.d) * (k || 1 - Math.exp(-dt * 1.2));
    cam.lookDY = 0.75 - S.look * (CAM_H + 7.75);
  }
  function snapCamera() {
    var w = S.walker, d = 31, lead = visibleHalfWidth(d) / 3;
    S.cam.x = w.x * PX + lead; S.cam.y = feetY(w) * PX + CAM_H; S.cam.d = d;
  }

  // ---- render, blending the last two updates ------------------------------------------------------------------
  function viewModel(alpha, dt) {
    var w = S.walker, wea = S.weather, ph = S.rest ? T.rest.phase(S.rest) : null, cam = S.cam, pc = S.prevCam || cam;
    var wx = U.lerp(S.prevWalker.x, w.x, alpha), wy = feetY(w);
    var ch = C.CHAPTERS[S.chapter], chEnd = ch.id === 'climb' ? climbIntro.lineTime : 4.4;
    var chA = U.smooth(0.3, 1.1, S.chapterT) * (1 - U.smooth(chEnd - 1, chEnd, S.chapterT));
    var climbLine = '';
    if (ch.id === 'climb') {
      if (S.rest) chA = 0;
      if (S.started && chA) climbLine = 'No summit from here. Each rest gives him something for the next.';
    }
    if (!S.started) chA = 0;
    var bars = Math.max(ph ? ph.bars : 0, chA * 0.9);
    var capA = S.caption.t < S.caption.len ? U.smooth(0, 0.5, S.caption.t) * (1 - U.smooth(S.caption.len - 0.8, S.caption.len, S.caption.t)) : 0;
    var site = S.lives.shown >= 0 ? C.lifeAt(S.lives.shown) : null;
    var capText = capA > 0.01 ? S.caption.text : (site && S.lives.alpha > 0.05 ? site.text : '');
    var capAlpha = capA > 0.01 ? capA : (site ? Math.min(1, S.lives.alpha * 1.2) : 0);
    return {
      scene: {
        t: S.t, dt: dt, reduced: reduced, under: S.underA > 0.5, glow: ph ? ph.glow : 0,
        cam: { x: U.lerp(pc.x, cam.x, alpha), y: U.lerp(pc.y, cam.y, alpha), d: U.lerp(pc.d, cam.d, alpha), lookDX: cam.lookDX, lookDY: cam.lookDY },
        walker: { x: wx, y: wy, mode: S.started ? w.mode : 'stand', phase: S.phase, lean: S.lean, slipT: w.slipT, sit: S.sit, speedK: U.clamp(Math.abs(w.vx) / C.WALK, 0.5, 1.4), swimPhase: S.swimPhase },
        weather: { level: wea.level, flash: wea.flash(), wind: wea.wind(), gustLevel: wea.gustLevel, boltAt: wea.boltAt, boltX: wea.boltX },
        lives: { site: site, alpha: S.lives.alpha },
        riverUnlocked: S.riverUnlocked, medal: S.medal, medalSunk: S.medalSunk,
        night: S.night, cave: cave(w.x), team: C.ropeTeam(S.finds), cairnStone: cairnStone(), sprout: sproutScale()
      },
      ui: {
        reduced: reduced, bars: bars,
        chapter: { n: ch.n, name: ch.name, a: chA, line: climbLine },
        autoLook: S.autoLook > 0 && !S.paused,
        restline: { n: S.restCp ? 'Checkpoint ' + S.restCp.n : '', name: S.restCp ? S.restCp.name : '', line: S.restCp ? S.restCp.line : '', a: ph ? ph.line : 0 },
        altitude: (w.maxX >= C.CLIMB_X ? 'Day ' + world.day(w.maxX) + ' \u00b7 ' : '') + world.altitude(w.maxX).toLocaleString('en-US') + ' m',
        caption: { text: capText, a: capAlpha },
        find: { cp: S.restCp, a: ph ? ph.card : 0, satchel: ph ? ph.satchel : 0 },
        under: S.underA, flash: wea.flash(), paused: S.paused
      },
      look: { a: S.look, x: w.x, maxX: w.maxX, finds: S.finds, team: C.ropeTeam(S.finds), night: S.night, sprout: sproutScale(), day: world.day(w.maxX), alt: world.altitude(w.maxX), reduced: reduced }
    };
  }

  var last = 0, frameTimes = [], slowWindows = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!(dt > 0)) return;
    S.frames++;
    if (S.started && !S.paused) {
      S.acc += dt;
      var guard = 0;
      while (S.acc >= C.STEP && guard++ < 6 * devCtl.stepsPerFrame) {
        for (var n = 0; n < devCtl.stepsPerFrame; n++) {
          S.prevCam = { x: S.cam.x, y: S.cam.y, d: S.cam.d }; S.prevWalker = { x: S.walker.x, y: 0 };
          step(C.STEP);
        }
        S.acc -= C.STEP;
      }
      if (S.acc > C.STEP * 4) S.acc = 0;
    } else {
      S.t += dt; S.chapterT += dt * (S.started ? 0 : 0);
      S.prevCam = null; S.prevWalker = { x: S.walker.x, y: 0 };
      if (!S.started) idleCamera(dt);
    }
    var vm = viewModel(S.started && !S.paused ? S.acc / C.STEP : 1, dt);
    scene.update(vm.scene); scene.render(); T.ui.update(vm.ui); T.look.draw(vm.look);
    audioFrame();
    adapt(dt);
  }
  function idleCamera(dt) {
    var tx = S.walker.x * PX + visibleHalfWidth(31) / 3, ty = feetY(S.walker) * PX + CAM_H;
    S.cam.x += (tx - S.cam.x) * (1 - Math.exp(-dt * 2)); S.cam.y += (ty - S.cam.y) * (1 - Math.exp(-dt * 2)); S.cam.d += (31 - S.cam.d) * (1 - Math.exp(-dt * 2));
  }
  function audioFrame() {
    var w = S.walker, wea = S.weather;
    var distRiver = Math.min(Math.abs(w.x - C.RIVER.x0), Math.abs(w.x - C.RIVER.x1));
    var inRiver = w.x > C.RIVER.x0 && w.x < C.RIVER.x1;
    var fall = U.clamp(1 - Math.abs(w.x - C.CAVE.fall) / 700, 0, 1);
    var piano = U.smooth(24000, 25000, w.x) * (1 - U.smooth(31000, 34000, w.x));
    T.audio.update({ piano: piano, cave: cave(w.x), wind: wea.wind(), rain: wea.level, water: inRiver ? 1 : Math.max(fall, U.clamp(1 - distRiver / 700, 0, 1)), insects: (S.chapter === 0 || S.chapter === 3 ? 1 : 0.4) * (1 - wea.level), under: S.underA > 0.5, paused: S.paused });
  }
  // If frames run long for two seconds in a row, lower the pixel density a step instead of dropping frames.
  function adapt(dt) {
    frameTimes.push(dt); if (frameTimes.length < 120) return;
    var avg = frameTimes.reduce(function (a, b) { return a + b; }, 0) / frameTimes.length; frameTimes.length = 0;
    if (avg > 1 / 45 && S.dpr > 1) { S.dprCap = Math.max(1, S.dpr - 0.25); resize(); }
  }

  // ---- input ----------------------------------------------------------------------------------------------------
  var HANDLED = { ArrowRight: 1, ArrowLeft: 1, ArrowUp: 1, ArrowDown: 1, Space: 1, KeyM: 1 };
  function begin() {
    if (S.started) return;
    S.started = true; S.chapterT = 0;
    T.audio.start(); T.audio.setVolume(S.volume); T.audio.setMuted(S.muted);
    T.ui.hideTitle(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    saveNow();
  }
  // The cave's darkness as he walks under the rock, 0..1.
  function cave(x) { var K = C.CAVE; return U.smooth(K.x0 - 60, K.x0 + 100, x) * (1 - U.smooth(K.x1 - 100, K.x1 + 60, x)); }
  // The river stone he sets on the big cairn, once the rest at the cairn field reaches its reuse line.
  function cairnStone() { return S.finds.indexOf('cairn') >= 0 || (S.rest && S.restCp.id === 'cairn' && S.rest.t >= C.REST.card); }
  // The banyan seed he plants at the lake: it appears during the rest and then only grows as he climbs.
  function sproutScale() {
    if (S.finds.indexOf('lake') >= 0) return 0.35 + 0.65 * U.smooth(0, 40000, S.walker.maxX - C.CHECKPOINTS[4].x);
    return S.rest && S.restCp.id === 'lake' ? 0.35 * U.smooth(C.REST.card, C.REST.card + 2, S.rest.t) : 0;
  }
  function key(code, down) {
    if (!S.started) { if (down && (code === 'ArrowRight' || code === 'ArrowLeft' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'Space' || code === 'Enter')) begin(); return; }
    if (!S.paused) T.audio.start();
    if ((S.keys.ArrowUp || S.padLook) && canLook() && (code === 'ArrowLeft' || code === 'ArrowRight')) {
      if (down) T.look.pageBy(code === 'ArrowRight' ? 1 : -1);
      S.keys[code] = false; return;
    }
    if (code === 'KeyM') { if (down) toggleMute(); return; }
    if (code === 'Space') { if (down) togglePause(); return; }
    if (down && code === 'ArrowRight' && S.rest) T.rest.skip(S.rest);
    S.keys[code] = down;
    if (down) T.ui.wakeChrome();
  }
  function togglePause() { S.paused = !S.paused; T.audio.pause(S.paused); }
  function toggleMute() { S.muted = !S.muted; T.audio.setMuted(S.muted); T.ui.setSound(S.muted, S.volume); saveNow(); }
  window.addEventListener('keydown', function (e) {
    if (why.open) return;
    if (S.autoLook > 0 && !S.paused) { e.preventDefault(); if (!e.repeat) dismissAutoLook(); return; }
    var code = e.code;
    if (HANDLED[code] || code === 'Enter') {
      if (!S.started && (code === 'Space' || code === 'Enter') && e.target.closest('button')) return;
      if (code === 'Enter' && e.target.closest('a')) return;
      e.preventDefault(); if (e.repeat) return; key(code, true);
    }
  });
  window.addEventListener('keyup', function (e) {
    if (!S.keys[e.code]) return;
    if (why.open) { delete S.keys[e.code]; return; }
    e.preventDefault(); key(e.code, false);
  });
  window.addEventListener('blur', function () { S.keys = {}; });
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () { if (document.hidden) { saveNow(); if (S.started && !S.paused) { S.paused = true; T.audio.pause(true); } } });
  document.getElementById('title').addEventListener('click', function (e) { if (!e.target.closest('button, a')) begin(); });

  T.look.init();
  T.ui.init({
    onBegin: begin,
    onDismissLook: dismissAutoLook,
    onStyle: function (id) { buildScene(id); T.ui.setLooks(id); saveNow(); },
    onMute: toggleMute,
    onVolume: function (v) { S.volume = v; T.audio.setVolume(v); saveNow(); },
    onKey: function (code, down) {
      if (code === 'ArrowUp') {
        if (down) { padUpToggle = S.started && canLook(); if (padUpToggle) S.padLook = !S.padLook; }
        if (padUpToggle) { if (!down) padUpToggle = false; return; }
      }
      if (code === 'Space') { if (down) key('Space', true); } else key(code, down);
    }
  });

  // ---- test and debug access ----------------------------------------------------------------------------------------
  T.snapshot = function () {
    var w = S.walker, ph = S.rest ? T.rest.phase(S.rest) : null;
    return {
      started: S.started, paused: S.paused, t: S.t, x: w.x, vx: w.vx, mode: w.mode, depth: w.depth, breath: w.breath, medalSunk: S.medalSunk, maxX: w.maxX,
      chapter: S.chapter, finds: S.finds.slice(), rest: S.rest ? { id: S.restCp.id, t: S.rest.t, phase: ph } : null, night: S.night, day: world.day(S.walker.maxX), team: C.ropeTeam(S.finds), look: S.look, nextCp: S.nextCp, altitude: world.altitude(S.walker.maxX),
      weather: { kind: S.weather.kind, level: S.weather.level, flash: S.weather.flash(), slips: S.weather.slips, storms: S.weather.storms, rains: S.weather.rains, gust: S.weather.gustLevel },
      slipsDone: S.slips, life: S.lives.shown, lifeAlpha: S.lives.alpha, style: S.style, dpr: S.dpr, audio: T.audio.state(), caption: S.caption.t < S.caption.len ? S.caption.text : '',
      riverUnlocked: S.riverUnlocked, render: scene.stats(), reduced: reduced, saveKey: C.SAVE_KEY
    };
  };
  if (dev) {
    T.dev = {
      teleport: function (x) { S.walker.x = x; S.walker.maxX = Math.max(S.walker.maxX, x); S.walker.vx = 0; S.cam.x = x * PX + visibleHalfWidth(24) / 3; S.cam.y = feetY(S.walker) * PX + CAM_H; S.chapter = world.chapterAt(x); S.night = world.night(x); scene.warm(x); },
      // Put every find up to checkpoint n in the satchel, as if he had rested at each.
      fillFinds: function (n) { for (var i = 1; i <= n; i++) { var id = C.checkpoint(i).id; if (S.finds.indexOf(id) < 0) S.finds.push(id); } S.nextCp = nextUnfound(); },
      speed: function (n) { devCtl.stepsPerFrame = n; },
      forceSpell: function (kind) { var w = S.weather; w.kind = kind; w.until = w.t + 60; w.level = kind === 2 ? 1 : kind === 1 ? 0.5 : 0; if (kind === 2) { w.flashAt = w.t + 0.5; w.slipAt = w.t + 3; w.slipPending = true; w.storms++; } },
      state: S, saveNow: saveNow
    };
  }

  // ---- start -----------------------------------------------------------------------------------------------------------------
  buildScene(S.style);
  T.ui.setLooks(S.style); T.ui.setSound(S.muted, S.volume);
  if (saved.x > 0) T.ui.setResumeNote('Your walk is kept. It continues where you stopped.', 'Continue');
  snapCamera();
  requestAnimationFrame(function (t0) { last = t0; frame(t0); });
})();

// Saving: everything goes under one localStorage key. If storage is missing or blocked the game plays on without resume.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C || require('./config.js');

  var DEFAULTS = { v: 1, x: 0, maxX: 0, finds: [], medalSunk: false, seenClimbLook: false, style: C.DEFAULT_STYLE, volume: 0.7, muted: false };

  function sanitize(raw) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    if (!raw || typeof raw !== 'object') return o;
    if (typeof raw.x === 'number' && isFinite(raw.x)) o.x = Math.max(0, Math.min(C.MAX_X, raw.x));
    if (typeof raw.maxX === 'number' && isFinite(raw.maxX)) o.maxX = Math.max(o.x, Math.min(C.MAX_X, raw.maxX));
    if (Array.isArray(raw.finds)) {
      var seen = Object.create(null);
      o.finds = [];
      for (var i = 0; i < raw.finds.length && o.finds.length < 5000; i++) {
        var id = raw.finds[i];
        if (C.isFindId(id) && !seen[id]) { seen[id] = true; o.finds.push(id); }
      }
    }
    if (raw.medalSunk === true) o.medalSunk = true;
    if (raw.seenClimbLook === true) o.seenClimbLook = true;
    if (C.STYLE_IDS.indexOf(raw.style) >= 0) o.style = raw.style;
    if (typeof raw.volume === 'number' && isFinite(raw.volume)) o.volume = Math.max(0, Math.min(1, raw.volume));
    if (raw.muted === true) o.muted = true;
    return o;
  }

  function load(store) {
    try { return sanitize(JSON.parse(store.getItem(C.SAVE_KEY))); } catch (e) { return sanitize(null); }
  }
  function save(store, data) {
    try { store.setItem(C.SAVE_KEY, JSON.stringify(sanitize(data))); return true; } catch (e) { return false; }
  }

  // Resume spot: inside the river he would restart on the bank, because the swim starts at the bank.
  function resumeX(x) {
    return x > C.RIVER.x0 - 60 && x < C.RIVER.x1 + 20 ? C.RIVER.x0 - 60 : x;
  }

  T.save = { load: load, save: save, sanitize: sanitize, resumeX: resumeX };
  if (typeof module === 'object' && module.exports) module.exports = T.save;
})();

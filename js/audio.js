// Sound, all synthesized with Web Audio and created only after the first click or key press, so nothing plays
// before a gesture. Wind, water, rain and insects are filtered pink noise; the music is slow pentatonic
// plucks through a 0.42 s echo; under water everything passes a 620 Hz low-pass.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});

  var ctx = null, master = null, lowpass = null, echoIn = null, beds = {}, volume = 0.7, muted = false;
  var nextPluck = 0, lastUnder = false, started = false, fbGain = null, piano = null, pianoLevel = 0, pianoOn = false, pianoBlocked = false, pianoFailed = false, paused = false;
  var SCALE = [0, 2, 4, 7, 9];                           // major pentatonic
  var ROOT = 146.83;                                     // D3

  function pinkBuffer(c) {
    var len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
    }
    return buf;
  }

  function bed(kind, filterType, freq, q) {
    var src = ctx.createBufferSource(); src.buffer = pinkBuffer(ctx); src.loop = true;
    var f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q || 0.7;
    var g = ctx.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(lowpass); src.start();
    beds[kind] = { gain: g, filter: f };
  }

  // Called from the first pointer or key event. Safe to call again.
  function start() {
    if (started) { if (ctx && ctx.state === 'suspended') ctx.resume(); if (pianoBlocked && !pianoFailed) { pianoBlocked = false; playPiano(); } return; }
    var AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    started = true;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : volume; master.connect(ctx.destination);
    lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 18000; lowpass.connect(master);
    echoIn = ctx.createGain();
    var delay = ctx.createDelay(1); delay.delayTime.value = 0.42;
    var fb = ctx.createGain(); fb.gain.value = 0.34; fbGain = fb;
    echoIn.connect(lowpass); echoIn.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(lowpass);
    bed('wind', 'bandpass', 420, 0.6); bed('water', 'lowpass', 900, 0.5); bed('rain', 'highpass', 2400, 0.5); bed('insects', 'bandpass', 5200, 6);
    nextPluck = ctx.currentTime + 1;
    // The lake piece is a recording played through an audio element, which works from a file address. It is created
    // here, after the first gesture, so nothing is fetched or played before it.
    try {
      piano = new Audio('music/lake-piano.mp3'); piano.loop = true; piano.preload = 'auto'; piano.volume = 0;
      playPiano();
    } catch (e) { piano = null; }
  }

  function pianoVolume() { return muted ? 0 : Math.min(1, pianoLevel * volume * 0.8); }
  function playPiano() {
    if (!piano || pianoOn || pianoBlocked || pianoFailed) return;
    pianoOn = true;
    var result = piano.play();
    if (result && result.then) result.then(function () {
      if (pianoLevel <= 0.01 || paused) { piano.pause(); pianoOn = false; }
    }).catch(function (e) {
      pianoOn = false;
      if (e.name === 'NotAllowedError') pianoBlocked = true;
      else if (e.name !== 'AbortError') pianoFailed = true;
    });
    else if (pianoLevel <= 0.01 || paused) { piano.pause(); pianoOn = false; }
  }
  function updatePiano(level) {
    pianoLevel = level;
    if (!piano) return;
    if (level > 0.01 && !paused) playPiano();
    if (level <= 0.01 && pianoOn) { pianoOn = false; piano.pause(); }
    piano.volume = pianoVolume();
  }

  function pluck(freq, when, vel) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = freq; o2.frequency.value = freq * 2.003;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vel, when + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, when + 2.4);
    var g2 = ctx.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(echoIn);
    o.start(when); o2.start(when); o.stop(when + 2.6); o2.stop(when + 2.6);
  }

  // m: {wind, rain, water, insects, under, paused}
  function update(m, now) {
    if (!ctx) return;
    var t = ctx.currentTime;
    function lvl(k, v) { beds[k].gain.gain.setTargetAtTime(v, t, 0.6); }
    lvl('wind', 0.05 + m.wind * 0.22); lvl('rain', m.rain * 0.16); lvl('water', m.water * 0.2); lvl('insects', m.insects * 0.025);
    beds.wind.filter.frequency.setTargetAtTime(380 + m.wind * 700, t, 0.5);
    fbGain.gain.setTargetAtTime(0.34 + 0.3 * m.cave, t, 0.5);
    updatePiano(m.piano || 0);
    if (m.under !== lastUnder) { lowpass.frequency.setTargetAtTime(m.under ? 620 : 18000, t, 0.25); lastUnder = m.under; }
    if (t > nextPluck && !m.paused) {
      var n = Math.floor(Math.random() * 10);
      pluck(ROOT * Math.pow(2, (SCALE[n % 5] + 12 * (1 + Math.floor(n / 5))) / 12), t + 0.05, 0.1 * (1 - m.rain * 0.5) * (1 - 0.8 * (m.piano || 0)));
      nextPluck = t + 1.6 + Math.random() * 3.2 + (m.rain > 0.5 ? 1.5 : 0);
    }
  }

  function thunder() {
    if (!ctx) return;
    var t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = pinkBuffer(ctx);
    var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(70, t + 3);
    var g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
    src.connect(f); f.connect(g); g.connect(lowpass); src.start(t); src.stop(t + 3.8);
  }
  // A soft low thud when he slips; the ground, not a cartoon sound.
  function thud() {
    if (!ctx) return;
    var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.25);
    g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g); g.connect(lowpass); o.start(t); o.stop(t + 0.4);
  }
  function chime() {
    if (!ctx) return;
    var t = ctx.currentTime;
    [0, 7, 12].forEach(function (s, i) { pluck(ROOT * 2 * Math.pow(2, s / 12), t + i * 0.28, 0.12); });
  }

  function setVolume(v) { volume = Math.max(0, Math.min(1, v)); if (piano) piano.volume = pianoVolume(); if (master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05); }
  function setMuted(m) { muted = !!m; if (piano) piano.volume = pianoVolume(); if (master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.05); }
  function pause(p) {
    paused = p;
    if (!ctx) return;
    if (p) { ctx.suspend(); if (piano && pianoOn) { piano.pause(); pianoOn = false; } } else ctx.resume();
  }

  T.audio = {
    start: start, update: update, thunder: thunder, thud: thud, chime: chime, setVolume: setVolume, setMuted: setMuted, pause: pause,
    state: function () { return { created: !!ctx, running: !!ctx && ctx.state === 'running', volume: volume, muted: muted, under: lastUnder, piano: { level: pianoLevel, playing: !!piano && !piano.paused, volume: piano ? piano.volume : 0, error: !!(piano && piano.error) } }; }
  };
})();

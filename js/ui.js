// The film screen as plain DOM over the canvas. While he walks nothing is shown but the faint altitude and the
// Ritulo mark; bars, the chapter title, captions and the find card appear only at their moments.
(function () {
  var T = (globalThis.Trek = globalThis.Trek || {});
  var C = T.C;
  var $ = function (s) { return document.querySelector(s); };
  var el = {}, last = {}, shownCp = null, idleTimer = 0;

  var SKETCH = {
    seed: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round"><path d="M45 8c14 8 20 22 12 34-5 8-17 10-24 3-8-9-4-26 12-37z" fill="#FFBCD6" fill-opacity=".55"/><path d="M45 12c-3 10-4 20-1 31M33 30c4 2 9 3 14 2M56 30c-4 3-8 4-12 4"/><path d="M20 56h50M30 52h28" stroke-opacity=".5"/></svg>',
    stone: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 46c-2-14 10-28 28-30 18-2 34 8 34 22 0 8-10 12-26 12-20 0-34 0-36-4z" fill="#FFBCD6" fill-opacity=".4"/><path d="M26 30c5-5 12-7 19-6M48 42c8 0 15-2 20-6M32 40l5 2M58 28l4 1" stroke-opacity=".7"/><path d="M12 54h66" stroke-opacity=".5"/></svg>',
    marker: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M30 50c-6 0-9-4-7-8 2-3 7-4 12-4 4 0 8 1 9 4 1 3-2 8-14 8z" fill="#FFBCD6" fill-opacity=".4"/><path d="M34 36c-4-1-5-5-3-7 3-2 9-2 12 0 2 2 1 6-2 7z" fill="#FFBCD6" fill-opacity=".4"/><path d="M38 28c-2-1-2-4 0-5 2-1 6-1 7 1 1 2-1 4-3 4z" fill="#FFBCD6" fill-opacity=".4"/><path d="M62 52V18M62 18l14 5-14 5" stroke-opacity=".7"/><path d="M14 56h64" stroke-opacity=".5"/></svg>',
    reflection: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 34l16-18 10 10 12-14 16 22z" fill="#FFBCD6" fill-opacity=".35"/><path d="M10 34h66" stroke-opacity=".6"/><path d="M12 40l14 14 10-10 12 12 14-14" stroke-opacity=".6" stroke-dasharray="3 3"/><path d="M14 58h58" stroke-opacity=".4"/></svg>',
    lantern: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M34 20h22l3 6v22c0 4-4 7-14 7s-14-3-14-7V26z" fill="#FFBCD6" fill-opacity=".4"/><path d="M38 20c0-6 4-9 7-9s7 3 7 9M30 26h30M45 30v18" stroke-opacity=".7"/><path d="M20 58h50" stroke-opacity=".5"/></svg>',
    feather: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 52C26 30 44 14 70 10c-2 22-16 38-40 44z" fill="#FFBCD6" fill-opacity=".4"/><path d="M20 52C34 38 48 26 66 14M34 46l6-8M42 38l6-8M50 30l5-7" stroke-opacity=".7"/></svg>',
    rung: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 24h62v10H14z" fill="#FFBCD6" fill-opacity=".4"/><path d="M14 24v-6h8M76 24v-6h-8M20 34v14M70 34v14" stroke-opacity=".7"/><path d="M14 56h62" stroke-opacity=".5"/></svg>',
    pencil: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 44l34-26 12 12-34 26z" fill="#FFBCD6" fill-opacity=".4"/><path d="M20 44l-4 12 12-4M54 18l12 12M28 52l-8-8" stroke-opacity=".7"/><path d="M30 58h44" stroke-opacity=".5"/></svg>',
    map: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18l20-6 22 6 20-6v34l-20 6-22-6-20 6z" fill="#FFBCD6" fill-opacity=".35"/><path d="M34 12v34M56 18v34" stroke-opacity=".6"/><path d="M40 30c6-4 10 4 16 0" stroke-opacity=".7" stroke-dasharray="3 3"/></svg>',
    journal: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 14h42c4 0 6 2 6 6v34H24c-4 0-6-2-6-6z" fill="#FFBCD6" fill-opacity=".4"/><path d="M18 48c0-4 2-6 6-6h42M30 24h24M30 30h24M30 36h16" stroke-opacity=".7"/><path d="M20 58h50" stroke-opacity=".5"/></svg>',
    cup: '<svg viewBox="0 0 90 62" fill="none" stroke="#22211D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M26 24h34l-3 24c-1 6-6 8-14 8s-13-2-14-8z" fill="#FFBCD6" fill-opacity=".45"/><path d="M60 28c10-2 14 4 10 11-2 4-8 5-12 5"/><path d="M36 14c-3-4 3-6 0-10M46 14c-3-4 3-6 0-10M54 14c-3-4 3-6 0-10" stroke-opacity=".6"/><path d="M20 58h50" stroke-opacity=".5"/></svg>'
  };

  function set(node, key, prop, v) {
    var k = key + prop;
    if (last[k] === v) return;
    last[k] = v; node.style[prop] = v;
  }
  function text(node, key, v) { if (last[key] === v) return; last[key] = v; node.textContent = v; }

  function init(h) {
    el.game = $('#game'); el.top = $('.bar.top'); el.bottom = $('.bar.bottom'); el.chapter = $('#chapter'); el.restline = $('#restline');
    el.alt = $('#altitude'); el.caption = $('#caption'); el.find = $('#find'); el.tint = $('#tint'); el.flash = $('#flash');
    el.title = $('#title'); el.pause = $('#pause'); el.chrome = $('#chrome'); el.mute = $('#mute'); el.vol = $('#volume');
    el.autoLookEnd = $('#end-auto-look'); el.begin = $('#begin'); el.looks = $('.looks'); el.note = $('#resume-note');

    Object.keys(C.STYLES).forEach(function (id) {
      var b = document.createElement('button'); b.type = 'button'; b.dataset.style = id; b.textContent = C.STYLES[id].name; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function (e) { e.stopPropagation(); h.onStyle(id); });
      el.looks.appendChild(b);
    });
    el.autoLookEnd.addEventListener('click', h.onDismissLook);
    el.begin.addEventListener('click', function () { h.onBegin(); });
    el.mute.addEventListener('click', function () { h.onMute(); });
    el.vol.addEventListener('input', function () { h.onVolume(parseFloat(el.vol.value)); });

    // The pad drives the same virtual keys as the keyboard.
    Array.prototype.forEach.call(document.querySelectorAll('.pad button'), function (b) {
      function down(e) { e.preventDefault(); b.classList.add('on'); h.onKey(b.dataset.key, true); }
      function up(e) { e.preventDefault(); b.classList.remove('on'); h.onKey(b.dataset.key, false); }
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', function (e) { if (b.classList.contains('on')) up(e); });
    });
    // The pad and sound controls show when the pointer moves and fade after a few seconds.
    function wake() { el.chrome.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(function () { el.chrome.classList.add('idle'); }, 3500); }
    window.addEventListener('pointermove', wake); window.addEventListener('pointerdown', wake);
    el.chrome.addEventListener('focusin', wake);
  }

  function setLooks(id) {
    el.game.dataset.style = id;
    Array.prototype.forEach.call(el.looks.children, function (b) { b.setAttribute('aria-pressed', b.dataset.style === id ? 'true' : 'false'); });
  }
  function setSound(muted, vol) { el.mute.textContent = muted ? 'Sound off' : 'Sound on'; el.mute.setAttribute('aria-pressed', muted ? 'true' : 'false'); el.vol.value = vol; }
  function hideTitle() { el.title.inert = true; el.title.classList.add('gone'); el.game.dataset.state = 'play'; }
  function setResumeNote(t, label) { el.note.textContent = t || ''; el.begin.textContent = label || 'Begin'; }
  function wakeChrome() { el.chrome.classList.remove('idle'); clearTimeout(idleTimer); idleTimer = setTimeout(function () { el.chrome.classList.add('idle'); }, 3500); }

  // vm values 0..1 are already eased; reduced motion turns them into cuts.
  function update(vm) {
    var r = vm.reduced, cut = function (a) { return r ? (a >= 0.5 ? 1 : 0) : a; };
    var bars = cut(vm.bars);
    set(el.top, 'top', 'transform', 'translateY(' + (-100 + bars * 100).toFixed(1) + '%)');
    set(el.bottom, 'bot', 'transform', 'translateY(' + (100 - bars * 100).toFixed(1) + '%)');

    var ch = vm.chapter; text(el.chapter.children[0], 'chn', ch.n ? 'Chapter ' + ch.n : ''); text(el.chapter.children[1], 'cht', ch.name);
    text(el.chapter.children[2], 'climb-line', ch.line);
    el.chapter.classList.toggle('climb', !!ch.line);
    set(el.chapter, 'ch', 'opacity', cut(ch.a).toFixed(3));
    el.autoLookEnd.hidden = !vm.autoLook;
    var rl = vm.restline; text(el.restline.children[0], 'rln', rl.n); text(el.restline.children[1], 'rlt', rl.name); text(el.restline.children[2], 'rll', rl.line);
    set(el.restline, 'rl', 'opacity', cut(rl.a).toFixed(3));

    text(el.alt, 'alt', vm.altitude); 
    var cp = vm.caption; text(el.caption, 'cap', cp.text); set(el.caption, 'cap', 'opacity', cut(cp.a).toFixed(3));

    var f = vm.find;
    if (f.cp && f.cp !== shownCp) {
      shownCp = f.cp;
      el.find.querySelector('.sketch').innerHTML = SKETCH[f.cp.sketch] || '';
      el.find.querySelector('.name').textContent = f.cp.find; el.find.querySelector('.wisdom').textContent = f.cp.wisdom;
      el.find.querySelector('.reuse').textContent = f.cp.reuse ? '\u21ba ' + f.cp.reuse : '';
    }
    var fa = cut(f.a), sat = r ? (f.satchel >= 0.5 ? 1 : 0) : f.satchel;
    set(el.find, 'fo', 'opacity', (fa * (1 - sat)).toFixed(3));
    set(el.find, 'ft', 'transform', 'translate(' + (-sat * 52).toFixed(1) + 'vw,' + (sat * 7).toFixed(1) + 'vh) scale(' + (1 - sat * 0.85).toFixed(3) + ') translateY(' + ((1 - fa) * 14).toFixed(1) + 'px)');

    set(el.tint, 'tint', 'opacity', vm.under.toFixed(3));
    set(el.flash, 'flash', 'opacity', (vm.flash * (r ? 0.12 : 0.32)).toFixed(3));
    el.pause.hidden = !vm.paused;
  }

  T.ui = { init: init, update: update, setLooks: setLooks, setSound: setSound, hideTitle: hideTitle, setResumeNote: setResumeNote, wakeChrome: wakeChrome };
})();

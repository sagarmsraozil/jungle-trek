(function () {
  var dialog = document.getElementById('why');
  var steps = Array.from(dialog.querySelectorAll('.why-step'));
  var count = dialog.querySelector('.why-count');
  var prev = dialog.querySelector('[data-step="-1"]');
  var next = dialog.querySelector('[data-step="1"]');
  var trigger, index;

  function show(i) {
    index = i;
    steps.forEach(function (step, n) { step.hidden = n !== i; });
    count.textContent = 'Step ' + (i + 1) + ' of ' + steps.length;
    prev.disabled = i === 0;
    next.disabled = i === steps.length - 1;
    steps[i].querySelector('h3').focus();
  }
  function turn(delta) {
    var i = index + delta;
    if (i >= 0 && i < steps.length) show(i);
  }

  document.querySelectorAll('[data-open-why]').forEach(function (control) {
    control.addEventListener('click', function (event) {
      event.preventDefault(); event.stopPropagation();
      trigger = control;
      dialog.showModal();
      show(0);
    });
  });
  prev.addEventListener('click', function () { turn(-1); });
  next.addEventListener('click', function () { turn(1); });
  dialog.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); dialog.close(); return;
    }
    var delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (delta) { event.preventDefault(); if (!event.repeat) turn(delta); }
  });
  dialog.addEventListener('close', function () {
    if (!trigger.getClientRects().length) {
      trigger = document.getElementById(trigger.id === 'title-banner' ? 'title-why' : 'title-banner');
    }
    trigger.focus();
  });
})();

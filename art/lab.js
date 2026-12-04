/* The generative lab's controls (art/index.html): seed navigation, parameter sliders and actions.
   Kept out of the page so the page can run under a Content Security Policy with no inline script. */
(function () {
  'use strict';
  const D = window.SignalField.DEFAULTS;
  // every parameter the algorithm exposes, with the range that keeps it inside the philosophy
  const SLIDERS = [
    { key: 'density',    label: 'Node density',          min: 0.3, max: 2.5, step: 0.05 },
    { key: 'clusters',   label: 'Neighbourhoods',        min: 2,   max: 10,  step: 1 },
    { key: 'linkDist',   label: 'Link distance (px)',    min: 60,  max: 260, step: 5 },
    { key: 'drift',      label: 'Drift speed',           min: 0,   max: 3,   step: 0.05 },
    { key: 'packets',    label: 'Packets per second',    min: 0,   max: 6,   step: 0.1 },
    { key: 'eventEvery', label: 'Seconds between events', min: 6,  max: 120, step: 1 },
    { key: 'glow',       label: 'Brightness',            min: 0.3, max: 1.6, step: 0.05 }
  ];
  const params = Object.assign({}, D);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let field, sketch, paused = reduce, last = 0;

  // build the sliders
  const box = document.getElementById('params');
  box.innerHTML = SLIDERS.map((s) => `
    <div class="control-group">
      <label for="p-${s.key}"><span>${s.label}</span><span class="value-display" id="p-${s.key}-v">${params[s.key]}</span></label>
      <input type="range" id="p-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${params[s.key]}">
    </div>`).join('');
  SLIDERS.forEach((s) => {
    const el = document.getElementById('p-' + s.key);
    el.addEventListener('input', () => {
      params[s.key] = parseFloat(el.value);
      document.getElementById('p-' + s.key + '-v').textContent = el.value;
      field && field.set({ [s.key]: params[s.key] });
      if (paused && field) { field.draw(); }
    });
  });

  const host = document.getElementById('canvas-container');
  const seedInput = document.getElementById('seed-input');

  sketch = new p5(function (p) {
    p.setup = function () {
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 1.5));
      p.createCanvas(host.clientWidth, host.clientHeight);
      field = window.SignalField(p, params);
      field.init(p.width, p.height);
      field.warm(2);
      field.draw();
      last = performance.now();
      if (paused) { p.noLoop(); setPause(true); document.getElementById('note').hidden = false; }
    };
    p.draw = function () {
      const now = performance.now();
      field.step((now - last) / 1000); last = now;
      field.draw();
    };
    p.windowResized = function () {
      p.resizeCanvas(host.clientWidth, host.clientHeight);
      field.init(p.width, p.height); field.warm(2); field.draw();
    };
  }, host);

  function regenerate() {
    params.seed = Math.max(1, parseInt(seedInput.value, 10) || 1);
    seedInput.value = params.seed;
    field.set(Object.assign({}, params, { seed: params.seed }));
    field.init(sketch.width, sketch.height); field.warm(2); field.draw();
    last = performance.now();
  }
  function setSeed(n) { seedInput.value = Math.max(1, n); regenerate(); }
  function setPause(on) {
    paused = on;
    const b = document.getElementById('pause');
    b.textContent = on ? 'Play' : 'Pause';
    b.setAttribute('aria-pressed', String(on));
    if (on) sketch.noLoop(); else { last = performance.now(); sketch.loop(); }
  }

  seedInput.addEventListener('change', regenerate);
  document.getElementById('prev').addEventListener('click', () => setSeed(params.seed - 1));
  document.getElementById('next').addEventListener('click', () => setSeed(params.seed + 1));
  document.getElementById('random').addEventListener('click', () => setSeed(1 + Math.floor(Math.random() * 99999)));
  document.getElementById('regen').addEventListener('click', regenerate);
  document.getElementById('pause').addEventListener('click', () => setPause(!paused));
  document.getElementById('event').addEventListener('click', () => { field.trigger(); if (paused) setPause(false); });
  document.getElementById('reset').addEventListener('click', () => {
    Object.assign(params, D);
    SLIDERS.forEach((s) => { document.getElementById('p-' + s.key).value = D[s.key]; document.getElementById('p-' + s.key + '-v').textContent = D[s.key]; });
    seedInput.value = D.seed; regenerate();
  });
  document.getElementById('download').addEventListener('click', () => sketch.saveCanvas('signal-through-noise-' + params.seed, 'png'));
  document.addEventListener('visibilitychange', () => { if (!paused) { if (document.hidden) sketch.noLoop(); else { last = performance.now(); sketch.loop(); } } });
})();

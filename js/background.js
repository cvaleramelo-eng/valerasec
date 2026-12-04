/*
  The portfolio's fixed background: art/signal.js on a full-screen canvas behind the content.
  No controls here (the lab at /art/ has them). Node count follows the viewport's area,
  pixel density is capped at 1.5, the loop pauses while the tab is hidden, and under
  prefers-reduced-motion it draws one settled frame and stops.
*/
(function () {
  'use strict';
  const host = document.getElementById('signal');
  if (!host || typeof window.p5 !== 'function' || typeof window.SignalField !== 'function') return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SEED = 1207;

  new window.p5(function (p) {
    let field, last = 0, w = 0, h = 0;

    function size() { w = window.innerWidth; h = window.innerHeight; }

    function still() {
      field.init(w, h);
      field.warm(4);          // a settled frame, before any rare event can begin
      field.draw();
      p.noLoop();
    }

    p.setup = function () {
      size();
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 1.5));
      const c = p.createCanvas(w, h);
      c.elt.setAttribute('aria-hidden', 'true');
      c.elt.setAttribute('tabindex', '-1');
      field = window.SignalField(p, { seed: SEED, glow: 0.8, density: w < 640 ? 0.85 : 1 });
      if (reduce.matches) { still(); return; }
      field.init(w, h);
      field.warm(2);
      last = performance.now();
    };

    p.draw = function () {
      const now = performance.now();
      field.step((now - last) / 1000);
      last = now;
      field.draw();
    };

    // a phone's address bar changes innerHeight on scroll: only rebuild on a real change of size
    let t = 0;
    p.windowResized = function () {
      clearTimeout(t);
      t = setTimeout(function () {
        const ow = w, oh = h; size();
        if (Math.abs(w - ow) < 2 && Math.abs(h - oh) < 120) return;
        p.resizeCanvas(w, h);
        if (reduce.matches) { still(); return; }
        field.init(w, h); field.warm(2);
      }, 200);
    };

    document.addEventListener('visibilitychange', function () {
      if (reduce.matches) return;
      if (document.hidden) p.noLoop();
      else { last = performance.now(); p.loop(); }
    });

    const onReduce = function () {
      if (reduce.matches) still();
      else { field.init(w, h); field.warm(2); last = performance.now(); p.loop(); }
    };
    if (reduce.addEventListener) reduce.addEventListener('change', onReduce);
  }, host);
})();

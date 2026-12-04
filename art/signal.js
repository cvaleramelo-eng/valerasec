/*
  Signal Through Noise — the generator (see art/philosophy.md).
  One engine, two hosts: the portfolio's fixed background (js/background.js) and the lab (art/index.html).
  p5.js instance mode. Everything that varies comes from the seed: cluster layout, each node's noise
  offset, packet timing and the schedule of the rare event.

  window.SignalField(p, params) -> { init(w, h), step(dt), draw(), set(params), warm(s), trigger(), params }
*/
(function () {
  'use strict';

  const DEFAULTS = {
    seed: 1207,
    density: 1.0,     // nodes per 13,000 px² of canvas (scaled), so the rhythm holds on a phone and a wide screen
    linkDist: 150,    // px: links surface inside this distance and dissolve outside it
    drift: 1.0,       // speed of the noise weather
    packets: 1.0,     // packets per second per 100 nodes (Poisson)
    eventEvery: 38,   // mean seconds between rare events
    glow: 1.0,        // overall brightness of the signal layer (the site keeps it low)
    clusters: 5       // loose neighbourhoods (tenants)
  };

  // palette: near-black ground, muted cyan-teal signal, amber kept for the event alone
  const BG = [11, 15, 18];
  const SIGNAL = [94, 196, 191];
  const AMBER = [232, 168, 76];

  // a small seeded generator for everything p5's random() should not share (the event schedule)
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // the event's phases, in seconds: deviation, recognition, isolation, return
  const PHASES = [['warm', 3.2], ['ring', 2.6], ['isolate', 2.2], ['return', 4.5]];
  const EVENT_LEN = PHASES.reduce((s, x) => s + x[1], 0);

  function SignalField(p, params) {
    const P = Object.assign({}, DEFAULTS, params || {});
    let W = 0, H = 0, T = 0, rng = mulberry32(1);
    let nodes = [], centres = [], packets = [], ev = null, nextEvent = 0;
    let grid = new Map(), cell = 150;

    function nodeCount() {
      const n = Math.round((W * H) / 13000 * P.density);
      return clamp(n, 18, 240);
    }

    function init(w, h) {
      W = w; H = h; T = 0;
      p.randomSeed(P.seed); p.noiseSeed(P.seed);
      rng = mulberry32(P.seed * 7919 + 17);
      const k = Math.max(2, Math.round(P.clusters));
      centres = [];
      for (let i = 0; i < k; i++) {
        centres.push({ x: p.random(0.14, 0.86) * W, y: p.random(0.16, 0.84) * H, ox: p.random(1000), oy: p.random(1000), spread: p.random(0.12, 0.22) * Math.min(W, H) + 60 });
      }
      nodes = [];
      const n = nodeCount();
      for (let i = 0; i < n; i++) {
        // most nodes belong to a neighbourhood, a few drift alone between them
        const loner = p.random() < 0.18;
        const c = loner ? null : centres[Math.floor(p.random(k))];
        const x = c ? c.x + p.randomGaussian(0, c.spread * 0.55) : p.random(W);
        const y = c ? c.y + p.randomGaussian(0, c.spread * 0.55) : p.random(H);
        nodes.push({ x: clamp(x, 0, W), y: clamp(y, 0, H), vx: 0, vy: 0, c, off: p.random(10000), r: p.random(1.1, 2.3), heat: 0, damp: 0 });
      }
      packets = [];
      ev = null;
      nextEvent = 6 + expo(P.eventEvery * 0.5);
      cell = P.linkDist;
    }

    function expo(mean) { return -Math.log(1 - rng()) * mean; }

    function rebuildGrid() {
      grid = new Map();
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        const key = ((nd.x / cell) | 0) + ',' + ((nd.y / cell) | 0);
        let b = grid.get(key); if (!b) grid.set(key, (b = [])); b.push(i);
      }
    }

    function neighbours(i, out) {
      out.length = 0;
      const a = nodes[i], gx = (a.x / cell) | 0, gy = (a.y / cell) | 0, L2 = P.linkDist * P.linkDist;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const b = grid.get((gx + dx) + ',' + (gy + dy)); if (!b) continue;
        for (const j of b) {
          if (j === i) continue;
          const d2 = (nodes[j].x - a.x) ** 2 + (nodes[j].y - a.y) ** 2;
          if (d2 < L2) out.push(j);
        }
      }
      return out;
    }

    const scratch = [];
    function spawnPacket(from) {
      const i = from == null ? Math.floor(rng() * nodes.length) : from;
      neighbours(i, scratch);
      if (!scratch.length) return;
      const j = scratch[Math.floor(rng() * scratch.length)];
      const len = Math.hypot(nodes[j].x - nodes[i].x, nodes[j].y - nodes[i].y) || 1;
      packets.push({ a: i, b: j, t: 0, speed: 70 / len, broken: null, fade: 1 });
    }

    function startEvent() {
      // a node in the open middle of the frame, never on the very edge
      let best = -1, tries = 0;
      while (tries++ < 40) {
        const i = Math.floor(rng() * nodes.length), nd = nodes[i];
        if (nd.x > W * 0.12 && nd.x < W * 0.88 && nd.y > H * 0.15 && nd.y < H * 0.85) { best = i; break; }
      }
      if (best < 0) best = Math.floor(rng() * nodes.length);
      ev = { i: best, t: 0 };
    }

    function phaseAt(t) {
      let acc = 0;
      for (const [name, len] of PHASES) { if (t < acc + len) return { name, u: (t - acc) / len }; acc += len; }
      return { name: 'done', u: 1 };
    }

    function step(dt) {
      dt = clamp(dt, 0, 0.05);
      T += dt;
      const ns = 0.0016, tz = T * 0.045 * P.drift;
      // the neighbourhoods wander too, slower than their nodes
      for (const c of centres) {
        c.x += (p.noise(c.ox, tz * 0.4) - 0.5) * 6 * dt * P.drift;
        c.y += (p.noise(c.oy, tz * 0.4) - 0.5) * 6 * dt * P.drift;
        c.x = clamp(c.x, W * 0.12, W * 0.88); c.y = clamp(c.y, H * 0.14, H * 0.86);
      }
      for (const nd of nodes) {
        const a = p.noise(nd.x * ns, nd.y * ns, tz + nd.off * 0.0001) * Math.PI * 4;
        let ax = Math.cos(a) * 5.5 * P.drift, ay = Math.sin(a) * 5.5 * P.drift;
        if (nd.c) { ax += (nd.c.x - nd.x) * 0.012; ay += (nd.c.y - nd.y) * 0.012; }
        // soft walls: a push that grows across a wide margin, so nodes turn back gently instead of
        // lining up against the edge
        const m = 90;
        if (nd.x < m) ax += (1 - nd.x / m) * 9; else if (nd.x > W - m) ax -= (1 - (W - nd.x) / m) * 9;
        if (nd.y < m) ay += (1 - nd.y / m) * 9; else if (nd.y > H - m) ay -= (1 - (H - nd.y) / m) * 9;
        const inertia = 0.965 - nd.damp * 0.06;
        nd.vx = nd.vx * inertia + ax * dt * (1 - nd.damp * 0.85);
        nd.vy = nd.vy * inertia + ay * dt * (1 - nd.damp * 0.85);
        nd.x += nd.vx * dt * 8; nd.y += nd.vy * dt * 8;
      }
      rebuildGrid();

      // packets: a seeded Poisson process, not a metronome
      const rate = P.packets * nodes.length / 100;
      let k = rate * dt;
      while (k > 0) { if (rng() < Math.min(1, k)) spawnPacket(); k -= 1; }
      const L = P.linkDist * 1.08;
      for (const pk of packets) {
        const A = nodes[pk.a], B = nodes[pk.b];
        if (!pk.broken && Math.hypot(B.x - A.x, B.y - A.y) > L) pk.broken = { ax: A.x, ay: A.y, bx: B.x, by: B.y };
        pk.t += pk.speed * dt;
        if (pk.broken) pk.fade -= dt * 1.4;
      }
      packets = packets.filter((pk) => pk.t < 1 && pk.fade > 0);

      // the rare event
      if (!ev && T >= nextEvent && nodes.length) startEvent();
      if (ev) {
        ev.t += dt;
        const nd = nodes[ev.i], ph = phaseAt(ev.t);
        if (ph.name === 'warm') { nd.heat = easeInOut(ph.u); if (rng() < dt * 3) spawnPacket(ev.i); }
        else if (ph.name === 'ring') { nd.heat = 1; if (rng() < dt * 2) spawnPacket(ev.i); }
        else if (ph.name === 'isolate') { nd.heat = 1; nd.damp = smooth(ph.u); }
        else if (ph.name === 'return') { nd.heat = 1 - easeInOut(ph.u); nd.damp = 1 - smooth(ph.u); }
        else { nd.heat = 0; nd.damp = 0; ev = null; nextEvent = T + 10 + expo(P.eventEvery); }
      }
    }

    const nb = [];
    function draw() {
      const g = P.glow;
      p.background(BG[0], BG[1], BG[2]);
      const ctx = p.drawingContext;
      const evNode = ev ? nodes[ev.i] : null;
      const isolate = ev ? (phaseAt(ev.t).name === 'isolate' ? smooth(phaseAt(ev.t).u) : phaseAt(ev.t).name === 'return' ? 1 - smooth(phaseAt(ev.t).u) : 0) : 0;

      // links: opacity follows a smooth falloff of distance, so nothing switches on or off
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        neighbours(i, nb);
        const a = nodes[i];
        for (const j of nb) {
          if (j < i) continue;
          const b = nodes[j];
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          let al = Math.pow(smooth(1 - d / P.linkDist), 1.6) * 0.30 * g;
          const hot = Math.max(a.heat, b.heat);
          if (evNode && (a === evNode || b === evNode)) al *= 1 + 0.6 * hot - 0.75 * isolate;
          if (al < 0.004) continue;
          const c = hot > 0 ? mix(SIGNAL, AMBER, hot * 0.7) : SIGNAL;
          ctx.strokeStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al.toFixed(3)})`;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }

      // packets: small, bright only where they pass
      for (const pk of packets) {
        const A = pk.broken ? { x: pk.broken.ax, y: pk.broken.ay } : nodes[pk.a];
        const B = pk.broken ? { x: pk.broken.bx, y: pk.broken.by } : nodes[pk.b];
        const x = A.x + (B.x - A.x) * pk.t, y = A.y + (B.y - A.y) * pk.t;
        const edge = Math.sin(Math.PI * pk.t);
        const hot = Math.max(nodes[pk.a].heat, nodes[pk.b].heat);
        const c = hot > 0 ? mix(SIGNAL, AMBER, hot) : SIGNAL;
        const al = 0.75 * edge * pk.fade * g;
        ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${(al * 0.22).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      }

      // nodes
      for (const nd of nodes) {
        const c = nd.heat > 0 ? mix(SIGNAL, AMBER, nd.heat) : SIGNAL;
        const al = (0.42 + 0.5 * nd.heat) * g;
        if (nd.heat > 0.02) {
          ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${(0.16 * nd.heat * g).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r + 7 * nd.heat, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.min(1, al).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r + nd.heat * 1.2, 0, Math.PI * 2); ctx.fill();
      }

      // recognition: a thin ring tightening around the node in a few eased pulses, then letting go
      if (ev) {
        const ph = phaseAt(ev.t), nd = nodes[ev.i];
        let ringA = 0, rad = 0;
        if (ph.name === 'ring') {
          const pulses = 3, u = ph.u * pulses, k = Math.floor(u), f = u - k;
          rad = 64 - k * 14 - easeInOut(f) * 22;
          ringA = Math.sin(Math.PI * f) * 0.75;
        } else if (ph.name === 'isolate') {
          rad = 22; ringA = 0.55;
        } else if (ph.name === 'return') {
          rad = 22 + ph.u * 10; ringA = 0.55 * (1 - smooth(ph.u * 1.6));
        }
        if (ringA > 0.01) {
          ctx.lineWidth = 1;
          ctx.strokeStyle = `rgba(${AMBER[0]},${AMBER[1]},${AMBER[2]},${(ringA * g).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(nd.x, nd.y, Math.max(8, rad), 0, Math.PI * 2); ctx.stroke();
        }
      }
    }

    function set(next) {
      const structural = ['seed', 'density', 'clusters', 'linkDist'].some((k) => k in next && next[k] !== P[k]);
      Object.assign(P, next);
      if (structural && W) init(W, H);
    }

    // run the weather forward without drawing (a settled first frame, the reduced-motion still)
    function warm(seconds) { const n = Math.round(seconds / 0.04); for (let i = 0; i < n; i++) step(0.04); }

    // the lab's "Show an event" button: start the rare event now (no-op while one runs)
    function trigger() { if (!ev && nodes.length) startEvent(); }

    return { init, step, draw, set, warm, trigger, params: P, defaults: Object.assign({}, DEFAULTS) };
  }

  SignalField.DEFAULTS = DEFAULTS;
  window.SignalField = SignalField;
})();

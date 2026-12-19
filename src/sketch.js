/* The "how it was made" sketchbook: draws a project's process (content/process/<id>.json) on a
   canvas at any moment of its timeline. It keeps no clock of its own: the page asks for the
   picture at time t (seconds), so playing, pausing and replaying are the page's business.
   Coordinates in the scene are the logo picture's pixels; box is the square of them the page
   shows. The build puts this file in front of app.js, which uses N3Sketch.create(). */
var N3Sketch = (function () {
  'use strict';

  var TAU = Math.PI * 2;
  var ease = function (x) { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var easeOut = function (x) { x = clamp01(x); return 1 - Math.pow(1 - x, 3); };
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // a path's absolute coordinates (as written by the scene maker: x y pairs) turned about o
  function turnPath(d, deg, o) {
    if (!deg) return d;
    var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, function (_, x, y) {
      x = +x - o[0]; y = +y - o[1];
      return (Math.round((o[0] + c * x - s * y) * 10) / 10) + ' ' + (Math.round((o[1] + s * x + c * y) * 10) / 10);
    });
  }
  function rnd(seed) { var s = seed * 9301 + 49297; return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

  // ---- the hand and its tools, drawn in the pen's frame: the tip at 0,0, the pen along +x.
  var HAND = {
    palm: 'M205 -62C262 -94 352 -98 410 -70C454 -48 472 2 464 62C454 122 400 152 336 148C280 144 232 120 206 84C188 58 184 -38 205 -62Z',
    knuckles: 'M214 -44C226 -58 246 -60 258 -50M252 -62C266 -76 288 -76 300 -64M298 -72C314 -84 336 -82 346 -70',
    index: 'M252 -40C204 -34 144 -28 102 -26C76 -25 72 -6 98 -4C152 -2 208 -2 254 -4',
    thumb: 'M240 40C200 47 150 45 118 35C95 28 88 52 108 60C150 76 210 78 254 68',
    crease: 'M200 -30C204 -22 204 -14 200 -8M190 42C195 50 196 58 192 66'
  };  var TOOLS = {
    marker: [
      ['#2b2b2b', 'M36 -15L290 -15Q302 -15 302 0Q302 15 290 15L36 15Z'],
      ['#4a4a4a', 'M22 -12L40 -12L40 12L22 12Z'],
      ['ink', 'M0 -4L0 4L24 10L24 -10Z'],
      ['rgba(255,255,255,.18)', 'M60 -10L280 -10L280 -6L60 -6Z']
    ],
    pencil: [
      ['#e7b43f', 'M62 -14L300 -14L300 14L62 14Z'],
      ['#c9962c', 'M62 -4L300 -4L300 4L62 4Z'],
      ['#ecd3a6', 'M18 -5L62 -14L62 14L18 5Z'],
      ['#4b4b4b', 'M0 0L18 -5L18 5Z'],
      ['#b9b9b9', 'M300 -15L330 -15L330 15L300 15Z']
    ],
    eraser: [
      ['#f0a3a0', 'M0 -24L120 -24L120 24L0 24Z'],
      ['#e48d8a', 'M0 -24L10 -24L10 24L0 24Z'],
      ['#6f8fb4', 'M120 -26L190 -26L190 26L120 26Z']
    ]
  };
  var HAND_ANGLE = 0.70; // the pen leans down and to the right, as a right hand holds it
  var HAND_SCALE = 0.58;

  function Sketch(canvas, scene, opts) {
    this.cv = canvas;
    this.sc = scene;
    this.rtl = !!(opts && opts.rtl);
    this.ctx = canvas.getContext('2d');
    this.pg = document.createElement('canvas'); // the first page, drawn whole, then turned
    this.mk = document.createElement('canvas'); // the ink being revealed along the pen's path
    this.pieces = scene.pieces.map(function (d) { return new Path2D(d); });
    // the whole word as one path, and the four turned words as one path: a reveal keeps the ink
    // under the pen's path with a single fill (a second fill in 'source-in' would wipe the first)
    var o = scene.centre;
    this.word0 = new Path2D(scene.pieces.join(''));
    this.wordAll = new Path2D(scene.turns.map(function (deg) { return scene.pieces.map(function (d) { return turnPath(d, deg, o); }).join(''); }).join(''));
    this.hand = {};
    for (var k in HAND) if (Object.prototype.hasOwnProperty.call(HAND, k)) this.hand[k] = new Path2D(HAND[k]);
    this.tools = {};
    for (var t in TOOLS) if (Object.prototype.hasOwnProperty.call(TOOLS, t)) this.tools[t] = TOOLS[t].map(function (x) { return [x[0], new Path2D(x[1])]; });
    this.lens = scene.strokes.map(function (pts) {
      var acc = [0];
      for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return acc;
    });
    this.compile();
    this.px = 0;
  }

  /** Sizes the canvas: side in CSS pixels, at the screen's pixel density. */
  Sketch.prototype.size = function (side, dpr) {
    var px = Math.max(1, Math.round(side * Math.min(dpr || 1, 2)));
    if (px === this.px) return;
    this.px = px;
    [this.cv, this.pg, this.mk].forEach(function (c) { c.width = px; c.height = px; });
  };

  // where the pen is a fraction of the way along a stroke, by length
  Sketch.prototype.along = function (s, f) {
    var pts = this.sc.strokes[s], acc = this.lens[s], L = acc[acc.length - 1] * clamp01(f);
    for (var i = 1; i < pts.length; i++) if (acc[i] >= L) {
      var u = (L - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1);
      return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)];
    }
    return [pts[pts.length - 1][0], pts[pts.length - 1][1]];
  };

  /** Works out when each step starts and ends, and where the hand goes, once. */
  Sketch.prototype.compile = function () {
    var sc = this.sc, b = sc.box, self = this;
    var off = [b[0] + b[2] * 1.25, b[1] + b[3] * 1.2];
    var t = 0, items = [];
    sc.steps.forEach(function (s) { items.push({ s: s, t0: t, t1: t + s.d }); t += s.d; });
    this.items = items;
    this.duration = t;
    var startOf = function (s) {
      if (s.k === 'write') return self.along(s.s, 0);
      if (s.k === 'dot') return [sc.dots[s.i].x, sc.dots[s.i].y];
      if (s.k === 'ring') { var r = sc.rings[s.i]; return [r.x + r.r * Math.cos(-2.2), r.y + r.r * Math.sin(-2.2)]; }
      if (s.k === 'erase') return [sc.rings[s.i].x, sc.rings[s.i].y];
      return null;
    };
    // each item knows where the hand comes from and where its own work starts
    var at = off.slice(), tool = 'marker';
    items.forEach(function (it, n) {
      var s = it.s;
      if (s.tool) tool = s.tool;
      it.tool = tool;
      it.from = at.slice();
      var next = null;
      for (var j = n + 1; j < items.length && !next; j++) next = startOf(items[j].s);
      it.next = next || off;
      var st = startOf(s);
      if (st) it.start = st;
      if (s.k === 'write') at = self.along(s.s, 1);
      else if (st) at = st.slice();
      else if (s.k === 'enter' || s.k === 'tool') at = (next || off).slice();
      else if (s.k === 'leave') at = off.slice();
    });
    this.off = off;
  };

  /** Everything that is on the pages at time t. */
  Sketch.prototype.state = function (t) {
    var sc = this.sc;
    var st = {
      stroke: sc.strokes.map(function () { return 0; }),
      dot: sc.dots.map(function () { return 0; }),
      dotA: sc.dots.map(function () { return 1; }),
      ring: sc.rings.map(function () { return 0; }),
      ringA: sc.rings.map(function () { return 1; }),
      crumbs: [], pin: 0, angle: 0, ghosts: [], wordA: 1, fade: 0, turn: 0, ink: 0,
      hand: null
    };
    var self = this;
    var travel = function (it, u, from, to) { // the hand's way to where its work starts
      var e = ease(u);
      return { x: lerp(from[0], to[0], e), y: lerp(from[1], to[1], e), lift: Math.sin(Math.PI * u), tool: it.tool };
    };
    for (var n = 0; n < this.items.length; n++) {
      var it = this.items[n], s = it.s;
      if (t < it.t0) break;
      var u = clamp01((t - it.t0) / s.d), now = t < it.t1;
      var trv = Math.min(0.2, s.d * 0.3) / s.d; // share of the step spent getting there
      var w = clamp01((u - trv) / (1 - trv)); // progress of the work itself
      var hand = null;
      if (s.k === 'enter') hand = travel(it, u, it.from, it.next);
      else if (s.k === 'write') {
        st.stroke[s.s] = ease(w) * 0.98 + w * 0.02;
        if (u < trv) hand = travel(it, u / trv, it.from, it.start);
        else { var p = this.along(s.s, st.stroke[s.s]); hand = { x: p[0], y: p[1], lift: 0, tool: it.tool }; }
      } else if (s.k === 'dot') {
        st.dot[s.i] = easeOut(w);
        hand = u < trv ? travel(it, u / trv, it.from, it.start) : { x: it.start[0], y: it.start[1], lift: 0.3 * (1 - w), tool: it.tool };
      } else if (s.k === 'tool') {
        hand = u < 0.5 ? travel(it, u * 2, it.from, this.off) : travel({ tool: s.tool }, (u - 0.5) * 2, this.off, it.next);
        if (u < 0.5) hand.tool = this.items[Math.max(0, n - 1)].tool;
      } else if (s.k === 'ring') {
        var r = sc.rings[s.i];
        st.ring[s.i] = easeOut(w);
        if (u < trv) hand = travel(it, u / trv, it.from, it.start);
        else { var a = -2.2 + TAU * 1.04 * st.ring[s.i]; hand = { x: r.x + r.r * Math.cos(a), y: r.y + r.r * Math.sin(a), lift: 0, tool: it.tool }; }
      } else if (s.k === 'erase') {
        var rr = sc.rings[s.i], k = ease(w);
        st.ringA[s.i] = 1 - k;
        for (var d = 0; d < sc.dots.length; d++) if (sc.dots[d].group === s.i) st.dotA[d] = 1 - k;
        if (u < trv) hand = travel(it, u / trv, it.from, it.start);
        else hand = { x: rr.x + rr.r * 0.55 * Math.sin(w * 26), y: rr.y + rr.r * 0.35 * Math.sin(w * 15 + 1), lift: 0, tool: it.tool };
        // crumbs of eraser and graphite: they appear as it rubs, then roll off and fade
        var g = rnd(7 + s.i * 13);
        for (var c = 0; c < 9; c++) {
          var born = g() * 0.8, age = (t - (it.t0 + born * s.d));
          if (age < 0) continue;
          var ang = g() * TAU, dist = rr.r * (0.6 + g() * 0.7), life = 1.6;
          if (age > life) continue;
          st.crumbs.push({ x: rr.x + Math.cos(ang) * dist + age * 22, y: rr.y + Math.sin(ang) * dist + age * age * 60, r: 3 + g() * 4, a: 1 - age / life });
        }
      } else if (s.k === 'leave') hand = travel(it, u, it.from, this.off);
      else if (s.k === 'pin') st.pin = u;
      else if (s.k === 'swing') {
        var from = st.angle;
        if (now || u >= 1) { st.ghosts.push(from); st.angle = lerp(from, s.to, ease(u)); }
      } else if (s.k === 'fade') st.fade = ease(u);
      else if (s.k === 'turn') st.turn = ease(u);
      else if (s.k === 'ink') st.ink = u;
      if (now) st.hand = hand;
    }
    if (st.fade > 0) st.pin = st.pin * (1 - st.fade);
    return st;
  };

  // the page's own transform: scene pixels to canvas pixels
  Sketch.prototype.base = function (c) {
    var b = this.sc.box, k = this.px / b[2];
    c.setTransform(k, 0, 0, k, -b[0] * k, -b[1] * k);
  };

  Sketch.prototype.paper = function (c, color, rule) {
    var b = this.sc.box;
    c.fillStyle = color;
    c.fillRect(b[0], b[1], b[2], b[3]);
    c.strokeStyle = rule;
    c.lineWidth = 2;
    c.beginPath();
    for (var y = b[1] + 72; y < b[1] + b[3]; y += 60) { c.moveTo(b[0], y); c.lineTo(b[0] + b[2], y); }
    c.stroke();
    // the spiral binding on the spine side
    var sx = this.rtl ? b[0] + b[2] - 22 : b[0] + 22;
    c.fillStyle = 'rgba(0,0,0,.08)';
    c.fillRect(this.rtl ? b[0] + b[2] - 44 : b[0], b[1], 44, b[3]);
    for (var yy = b[1] + 40; yy < b[1] + b[3]; yy += 66) {
      c.beginPath(); c.ellipse(sx, yy, 9, 9, 0, 0, TAU); c.fillStyle = 'rgba(40,35,30,.55)'; c.fill();
    }
  };

  /** The word (or the four words) revealed along the pen's paths up to progress, in one colour. */
  Sketch.prototype.word = function (c, angles, prog, color, alpha) {
    if (alpha <= 0) return;
    var self = this, done = prog.every(function (p) { return p >= 1; });
    var fillAll = function (g) {
      angles.forEach(function (ang) {
        g.save(); self.rotate(g, ang);
        self.pieces.forEach(function (p) { g.fill(p); });
        g.restore();
      });
    };
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = color;
    if (done) { fillAll(c); c.restore(); return; }
    var m = this.mk.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, this.px, this.px);
    this.base(m);
    m.strokeStyle = '#000';
    m.lineCap = 'round';
    m.lineJoin = 'round';
    angles.forEach(function (ang) {
      m.save(); self.rotate(m, ang);
      self.sc.strokes.forEach(function (pts, s) {
        var p = prog[s];
        if (p <= 0) return;
        var acc = self.lens[s], L = acc[acc.length - 1] * p;
        for (var i = 1; i < pts.length && acc[i - 1] < L; i++) {
          var u = Math.min(1, (L - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1));
          m.lineWidth = Math.max(pts[i - 1][2], pts[i][2]) * 2.5 + 7;
          m.beginPath();
          m.moveTo(pts[i - 1][0], pts[i - 1][1]);
          m.lineTo(lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u));
          m.stroke();
        }
      });
      m.restore();
    });
    m.globalCompositeOperation = 'source-in';
    m.fillStyle = color;
    if (angles.length === 1) { m.save(); this.rotate(m, angles[0]); m.fill(this.word0); m.restore(); }
    else m.fill(this.wordAll);
    m.globalCompositeOperation = 'source-over';
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.mk, 0, 0);
    c.restore();
  };

  Sketch.prototype.rotate = function (c, deg) {
    if (!deg) return;
    var o = this.sc.centre;
    c.translate(o[0], o[1]); c.rotate(deg * Math.PI / 180); c.translate(-o[0], -o[1]);
  };

  Sketch.prototype.page1 = function (st) {
    var c = this.pg.getContext('2d'), sc = this.sc, col = sc.colors, self = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.base(c);
    this.paper(c, col.paper, col.rule);
    // faint pencil copies left where the word was
    var ghosts = st.ghosts.slice();
    if (st.fade > 0) ghosts.push(st.angle);
    ghosts.forEach(function (a, i) { self.word(c, [a], [1, 1, 1], col.pencil, i === ghosts.length - 1 && st.fade > 0 ? 0.3 * st.fade : 0.3); });
    // the word in marker, then its dots
    this.word(c, [st.angle], st.stroke, col.ink, st.wordA * (1 - st.fade));
    this.base(c);
    sc.dots.forEach(function (d, i) {
      var k = st.dot[i], a = st.dotA[i] * (1 - st.fade);
      if (k <= 0 || a <= 0) return;
      c.save();
      self.rotate(c, st.angle);
      c.translate(d.x, d.y); c.rotate(d.a * Math.PI / 180); c.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k);
      c.globalAlpha = a;
      c.fillStyle = col.ink;
      c.beginPath(); c.moveTo(-d.w / 2, 0); c.lineTo(0, -d.h / 2); c.lineTo(d.w / 2, 0); c.lineTo(0, d.h / 2); c.closePath(); c.fill();
      c.restore();
    });
    // pencil rings round the dots
    c.save();
    c.strokeStyle = col.pencil; c.lineWidth = 3.5; c.setLineDash([9, 8]); c.lineCap = 'round';
    sc.rings.forEach(function (r, i) {
      if (st.ring[i] <= 0 || st.ringA[i] <= 0) return;
      c.globalAlpha = st.ringA[i] * 0.9;
      c.beginPath(); c.arc(r.x, r.y, r.r, -2.2, -2.2 + TAU * st.ring[i]); c.stroke();
    });
    c.restore();
    st.crumbs.forEach(function (k) {
      c.globalAlpha = k.a * 0.8;
      c.fillStyle = '#c98c88';
      c.beginPath(); c.arc(k.x, k.y, k.r, 0, TAU); c.fill();
    });
    c.globalAlpha = 1;
    // the pin in the centre
    if (st.pin > 0) {
      var o = sc.centre, drop = 1 - easeOut(Math.min(1, st.pin * 1.4)), bounce = Math.sin(Math.min(1, st.pin) * Math.PI) * 0.12;
      var s = 1 + drop * 0.9 + bounce;
      c.save();
      c.globalAlpha = Math.min(1, st.pin * 3);
      c.fillStyle = 'rgba(0,0,0,.22)';
      c.beginPath(); c.ellipse(o[0] + 10 * s, o[1] + 12 * s, 17, 13, 0, 0, TAU); c.fill();
      c.translate(o[0], o[1] - drop * 60); c.scale(s, s);
      c.fillStyle = '#b8402f'; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.arc(-5, -6, 6, 0, TAU); c.fill();
      c.restore();
    }
  };

  Sketch.prototype.drawHand = function (c, h) {
    var col = this.sc.colors, tool = this.tools[h.tool] || this.tools.marker;
    c.save();
    this.base(c);
    var lift = h.lift || 0;
    // its shadow on the paper, further away when lifted
    c.save();
    c.translate(h.x + 14 + lift * 26, h.y + 18 + lift * 34);
    c.rotate(HAND_ANGLE); c.scale(HAND_SCALE, HAND_SCALE);
    c.globalAlpha = 0.13 - lift * 0.04;
    c.fillStyle = '#000';
    c.fill(this.hand.palm);
    c.fillRect(30, -15, 270, 30);
    c.restore();
    c.translate(h.x, h.y);
    c.rotate(HAND_ANGLE);
    var s = HAND_SCALE * (1 + lift * 0.05);
    c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = '#fbf8f2'; c.strokeStyle = '#55524d'; c.lineWidth = 5;
    c.fill(this.hand.palm); c.stroke(this.hand.palm);
    tool.forEach(function (x) { c.fillStyle = x[0] === 'ink' ? col.ink : x[0]; c.fill(x[1]); });
    c.fillStyle = '#fbf8f2';
    c.fill(this.hand.index); c.stroke(this.hand.index);
    c.fill(this.hand.thumb); c.stroke(this.hand.thumb);
    c.lineWidth = 3; c.stroke(this.hand.crease); c.stroke(this.hand.knuckles);
    c.restore();
  };

  /** Draws the sketchbook as it is t seconds into the timeline. */
  Sketch.prototype.render = function (t) {
    if (!this.px) return;
    var st = this.state(t), c = this.ctx, px = this.px, col = this.sc.colors;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, px, px);
    if (st.turn < 1) this.page1(st);
    if (st.turn > 0) {
      // the clean page underneath, then the four words inked on it
      this.base(c);
      this.paper(c, col.page, 'rgba(0,0,0,.05)');
      this.word(c, this.sc.turns, this.sc.strokes.map(function (_, i, all) { return clamp01(st.ink * all.length - i); }), col.pageInk, 1);
      if (st.turn < 1) this.turnPage(c, st.turn);
    } else {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(this.pg, 0, 0);
    }
    if (st.hand) this.drawHand(c, st.hand);
    return st;
  };

  // The first page lifts at its outer edge and folds over towards the spine.
  Sketch.prototype.turnPage = function (c, p) {
    var px = this.px, rtl = this.rtl;
    var f = px * (1 - p); // how far from the spine the fold is
    var flap = Math.min(px - f, f); // the folded part lying over the page, back side up
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    // what is left of the first page, from the spine to the fold
    c.beginPath(); c.rect(rtl ? px - f : 0, 0, f, px); c.clip();
    c.drawImage(this.pg, 0, 0);
    c.restore();
    // the shadow the lifted page throws on the clean page
    var sx = rtl ? px - f : f;
    var g = c.createLinearGradient(sx, 0, sx + (rtl ? -1 : 1) * px * 0.12, 0);
    g.addColorStop(0, 'rgba(0,0,0,' + (0.28 * Math.sin(Math.PI * p)).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(rtl ? sx - px * 0.12 : sx, 0, px * 0.12, px);
    // the back of the turning page
    if (flap > 0) {
      var x0 = rtl ? px - f : f - flap;
      var bg = c.createLinearGradient(x0, 0, x0 + flap, 0);
      bg.addColorStop(rtl ? 1 : 0, '#e9e2d4');
      bg.addColorStop(rtl ? 0 : 1, '#fbf8f1');
      c.fillStyle = bg;
      c.fillRect(x0, 0, flap, px);
      c.fillStyle = 'rgba(0,0,0,.12)';
      c.fillRect(rtl ? x0 : x0 + flap - 2, 0, 2, px);
    }
  };

  return {
    create: function (canvas, scene, opts) { return new Sketch(canvas, scene, opts); }
  };
})();

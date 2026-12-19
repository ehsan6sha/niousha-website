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

  // what both kinds of drawing need: the canvases, the hand and its tools
  function equip(self, canvas, scene, opts) {
    self.cv = canvas;
    self.sc = scene;
    self.rtl = !!(opts && opts.rtl);
    self.ctx = canvas.getContext('2d');
    self.pg = document.createElement('canvas'); // the page being turned, drawn whole
    self.mk = document.createElement('canvas'); // the ink being revealed as the pen goes
    self.hand = {};
    for (var k in HAND) if (Object.prototype.hasOwnProperty.call(HAND, k)) self.hand[k] = new Path2D(HAND[k]);
    self.tools = {};
    for (var t in TOOLS) if (Object.prototype.hasOwnProperty.call(TOOLS, t)) self.tools[t] = TOOLS[t].map(function (x) { return [x[0], new Path2D(x[1])]; });
    self.tools.hand = []; // nothing held: a finger that taps and drags
    self.px = 0;
  }

  function Sketch(canvas, scene, opts) {
    equip(this, canvas, scene, opts);
    this.pieces = scene.pieces.map(function (d) { return new Path2D(d); });
    // the whole word as one path, and the four turned words as one path: a reveal keeps the ink
    // under the pen's path with a single fill (a second fill in 'source-in' would wipe the first)
    var o = scene.centre;
    this.word0 = new Path2D(scene.pieces.join(''));
    this.wordAll = new Path2D(scene.turns.map(function (deg) { return scene.pieces.map(function (d) { return turnPath(d, deg, o); }).join(''); }).join(''));
    this.lens = scene.strokes.map(function (pts) {
      var acc = [0];
      for (var i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return acc;
    });
    this.compile();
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
    tool.forEach(function (x) { c.fillStyle = x[0] === 'ink' ? (h.tip || col.ink) : x[0]; c.fill(x[1]); });
    c.fillStyle = '#fbf8f2';
    c.fill(this.hand.index); c.stroke(this.hand.index);
    c.fill(this.hand.thumb); c.stroke(this.hand.thumb);
    c.lineWidth = 3; c.stroke(this.hand.crease); c.stroke(this.hand.knuckles);
    c.restore();
  };

  /** Draws the sketchbook as it is t seconds into the timeline. */
  Sketch.prototype.render = function (t, bare) {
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
    if (st.hand && !bare) this.drawHand(c, st.hand);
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

  /* ---- A drawing over several pages (scene.kind "pages"): shapes come in as the pen goes round
     them (a wedge from their centre sweeps open), dots pop in, the eraser rubs shapes out, and
     the page turns to a new one. Each shape belongs to one page:
       { id, p: page, d: path, c: colour name, a: opacity, lw: drawn as a line this wide,
         show: there from the start, pop: [x, y] it grows from,
         w: { c: [x, y], a0, a1 (radians), track: [[x, y], ...] the pen's way, even in angle } }
     Steps: draw {i}, pop {i}, erase {i: [ids], at: [x, y], r: [rx, ry]}, tool {tool, tip},
     enter {tool, tip}, leave, turn; each with its length d in seconds. */
  function Pages(canvas, scene, opts) {
    equip(this, canvas, scene, opts);
    var by = {};
    // a shape may reuse another's outline (`same`: that shape's id), to keep the file small
    scene.items.forEach(function (it) {
      var sh = by[it.id] = { it: it };
      if (it.img) { // a picture, drawn once it has loaded, decoded ahead so its first frame doesn't stall
        sh.pic = new Image(); sh.pic.src = it.img;
        if (sh.pic.decode) sh.pic.decode().catch(function () {});
      }
      else if (it.d || it.same) sh.path = it.d ? new Path2D(it.d) : by[it.same].path;
    });
    this.shapes = by;
    this.compile();
  }
  Pages.prototype.size = Sketch.prototype.size;
  Pages.prototype.base = Sketch.prototype.base;
  Pages.prototype.paper = Sketch.prototype.paper;
  Pages.prototype.drawHand = Sketch.prototype.drawHand;
  Pages.prototype.turnPage = Sketch.prototype.turnPage;

  // a point of a shape that belongs to a turning group, where the group's turn (rot, by group) puts it
  Pages.prototype.turned = function (it, pt, rot) {
    var g = it.g && this.sc.groups[it.g], r = g && rot ? rot[it.g] || 0 : 0;
    if (!r) return pt;
    var c = Math.cos(r), s = Math.sin(r), dx = pt[0] - g.c[0], dy = pt[1] - g.c[1];
    return [g.c[0] + c * dx - s * dy, g.c[1] + s * dx + c * dy];
  };
  // where the pen is on a shape's way round, a fraction p of it along
  Pages.prototype.penAt = function (id, p, rot) {
    var it = this.shapes[id].it, tr = it.w.track, f = clamp01(p) * (tr.length - 1), i = Math.min(tr.length - 2, Math.floor(f)), u = f - i;
    return this.turned(it, [lerp(tr[i][0], tr[i + 1][0], u), lerp(tr[i][1], tr[i + 1][1], u)], rot);
  };
  Pages.prototype.mid = function (r) { return [r[0] + r[2] / 2, r[1] + r[3] / 2]; };
  // where a picture being taken is, k of the way from where it was (from) to where it goes (rect)
  Pages.prototype.place = function (it, k) {
    if (!it.from) return it.rect;
    return [0, 1, 2, 3].map(function (n) { return lerp(it.from[n], it.rect[n], k); });
  };
  // each turning group's starting angle, in radians
  Pages.prototype.rot0 = function () {
    var gs = this.sc.groups || {}, r = {};
    Object.keys(gs).forEach(function (k) { r[k] = (gs[k].from || 0) * Math.PI / 180; });
    return r;
  };

  Pages.prototype.compile = function () {
    var sc = this.sc, b = sc.box, self = this;
    var off = [b[0] + b[2] * 1.25, b[1] + b[3] * 1.2];
    var t = 0, items = [];
    sc.steps.forEach(function (s) { items.push({ s: s, t0: t, t1: t + s.d }); t += s.d; });
    this.items = items;
    this.duration = t;
    var rot = this.rot0();
    var startOf = function (s) {
      if (s.k === 'draw') return self.penAt(s.i, 0, rot);
      if (s.k === 'pop') { var p = self.shapes[s.i].it; return self.turned(p, p.pop.slice(), rot); }
      if (s.k === 'erase' && !s.quiet) return s.at.slice();
      if (s.k === 'take') return self.mid(self.shapes[s.i].it.from);
      return null;
    };
    var at = off.slice(), tool = 'marker', tip = null;
    items.forEach(function (it, n) {
      var s = it.s;
      if (s.tool) { tool = s.tool; tip = s.tip || null; }
      it.tool = tool;
      it.tip = tip ? sc.colors[tip] : null;
      it.from = at.slice();
      var next = null;
      for (var j = n + 1; j < items.length && !next; j++) {
        if (items[j].s.k === 'turn' || items[j].s.k === 'spin') break; // the hand does not reach across a turning page
        next = startOf(items[j].s);
      }
      it.next = next || off;
      var st = startOf(s);
      if (st) it.start = st;
      if (s.k === 'draw') at = self.penAt(s.i, 1, rot);
      else if (s.k === 'take') at = self.mid(self.shapes[s.i].it.rect);
      else if (st) at = st.slice();
      else if (s.k === 'enter' || s.k === 'tool') at = (next || off).slice();
      else if (s.k === 'leave' || s.k === 'turn' || s.k === 'spin' || s.k === 'erase') at = off.slice();
      if (s.k === 'spin') rot[s.g] = (s.to || 0) * Math.PI / 180;
    });
    this.off = off;
  };

  Pages.prototype.state = function (t) {
    var sc = this.sc, self = this;
    var st = { page: 0, turn: 0, prog: {}, alpha: {}, pop: {}, crumbs: [], hand: null, rot: this.rot0(), move: {} };
    sc.items.forEach(function (it) { st.prog[it.id] = it.show ? 1 : 0; st.alpha[it.id] = 1; st.pop[it.id] = it.show ? 1 : 0; });
    var travel = function (it, u, from, to) {
      var e = ease(u);
      return { x: lerp(from[0], to[0], e), y: lerp(from[1], to[1], e), lift: Math.sin(Math.PI * u), tool: it.tool, tip: it.tip };
    };
    for (var n = 0; n < this.items.length; n++) {
      var it = this.items[n], s = it.s;
      if (t < it.t0) break;
      var u = clamp01((t - it.t0) / s.d), now = t < it.t1;
      var trv = Math.min(0.2, s.d * 0.3) / s.d;
      var w = clamp01((u - trv) / (1 - trv));
      var hand = null, at = function (p, lift) { return { x: p[0], y: p[1], lift: lift || 0, tool: it.tool, tip: it.tip }; };
      if (s.k === 'enter') hand = travel(it, u, it.from, it.next);
      else if (s.k === 'draw') {
        st.prog[s.i] = ease(w) * 0.98 + w * 0.02;
        hand = u < trv ? travel(it, u / trv, it.from, it.start) : at(this.penAt(s.i, st.prog[s.i], st.rot));
      } else if (s.k === 'pop') {
        st.pop[s.i] = easeOut(w);
        hand = u < trv ? travel(it, u / trv, it.from, it.start) : at(it.start, 0.3 * (1 - w));
      } else if (s.k === 'erase') {
        var k = ease(w);
        s.i.forEach(function (id) { st.alpha[id] = Math.min(st.alpha[id], 1 - k); });
        if (s.quiet) { // taken off the page, not rubbed out: the hand only goes away meanwhile
          if (now) st.hand = u < 0.5 ? travel(it, u * 2, it.from, this.off) : null;
          continue;
        }
        hand = u < trv ? travel(it, u / trv, it.from, it.start)
          : at([s.at[0] + s.r[0] * Math.sin(w * 26), s.at[1] + s.r[1] * Math.sin(w * 15 + 1)]);
        var g = rnd(7 + n * 13);
        for (var c = 0; c < 9; c++) {
          var born = g() * 0.8, age = t - (it.t0 + born * s.d), ang = g() * TAU, dist = 0.6 + g() * 0.7, size = 3 + g() * 4;
          if (age < 0 || age > 1.6) continue;
          st.crumbs.push({ x: s.at[0] + Math.cos(ang) * s.r[0] * dist + age * 22, y: s.at[1] + Math.sin(ang) * s.r[1] * dist + age * age * 60, r: size, a: 1 - age / 1.6 });
        }
      } else if (s.k === 'tool') {
        hand = u < 0.5 ? travel(this.items[Math.max(0, n - 1)], u * 2, it.from, this.off) : travel(it, (u - 0.5) * 2, this.off, it.next);
      } else if (s.k === 'leave') hand = travel(it, u, it.from, this.off);
      else if (s.k === 'take') { // the finger goes to a picture, presses on it, and draws it out onto the page
        var pic = this.shapes[s.i].it, go = clamp01((u - 0.45) / 0.55), mv = ease(go);
        st.move[s.i] = mv;
        (s.fade || []).forEach(function (id) { st.alpha[id] = Math.min(st.alpha[id], 1 - mv); });
        if (u < 0.3) hand = travel(it, u / 0.3, it.from, it.start);
        else if (u < 0.45) hand = at(it.start, 0.35 * (1 - Math.sin(Math.PI * (u - 0.3) / 0.15)));
        else hand = at(this.mid(this.place(pic, mv)), 0.25 * Math.sin(Math.PI * go));
      } else if (s.k === 'spin') { // a group of shapes turns on the page about its point
        var r0 = st.rot[s.g], r1 = (s.to || 0) * Math.PI / 180;
        st.rot[s.g] = now ? lerp(r0, r1, ease(u)) : r1;
        if (now && u < 0.4) hand = travel(it, u / 0.4, it.from, this.off);
      } else if (s.k === 'turn') {
        if (now) { st.turn = ease(u); if (u < 0.4) hand = travel(it, u / 0.4, it.from, this.off); }
        else { st.page += 1; st.turn = 0; st.crumbs = []; }
      }
      if (now) st.hand = hand;
    }
    // the last crumbs are gone by the end: the finished page is clean
    var left = clamp01((this.duration - t) / 0.3);
    st.crumbs.forEach(function (k) { k.a *= left; });
    return st;
  };

  Pages.prototype.paint = function (g, it, color) {
    if (it.lw) { g.strokeStyle = color; g.lineWidth = it.lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(this.shapes[it.id].path); }
    else { g.fillStyle = color; g.fill(this.shapes[it.id].path, it.eo ? 'evenodd' : 'nonzero'); }
  };

  Pages.prototype.shape = function (c, it, st) {
    var col = this.sc.colors[it.c], a = st.alpha[it.id] * (it.a || 1);
    if (a <= 0) return;
    if (it.img) { // a picture: where it has been taken to so far, gaining a white border as it comes
      var pic = this.shapes[it.id].pic, mv = it.from ? st.move[it.id] || 0 : 1, rc = this.place(it, mv), b = (it.mat || 0) * mv;
      c.save();
      c.globalAlpha = a;
      if (b) {
        c.fillStyle = 'rgba(40,30,20,.16)'; c.fillRect(rc[0] - b + 7, rc[1] - b + 9, rc[2] + 2 * b, rc[3] + 2 * b);
        c.fillStyle = '#fff'; c.fillRect(rc[0] - b, rc[1] - b, rc[2] + 2 * b, rc[3] + 2 * b);
      }
      if (pic.complete && pic.naturalWidth) c.drawImage(pic, rc[0], rc[1], rc[2], rc[3]);
      c.restore();
      return;
    }
    if (it.text) { // a line of words, such as a name
      c.save();
      c.globalAlpha = a;
      c.fillStyle = col;
      c.font = (it.weight || 600) + ' ' + it.size + 'px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      if ('direction' in c) c.direction = 'ltr';
      c.fillText(it.text, it.at[0], it.at[1]);
      c.restore();
      return;
    }
    var grp = it.g && this.sc.groups[it.g], r = grp ? st.rot[it.g] : 0;
    var turn = function (g) { if (r) { g.translate(grp.c[0], grp.c[1]); g.rotate(r); g.translate(-grp.c[0], -grp.c[1]); } };
    if (it.pop) {
      var k = st.pop[it.id];
      if (k <= 0) return;
      var s = 0.5 + 0.5 * k;
      c.save();
      c.globalAlpha = a;
      turn(c);
      c.translate(it.pop[0], it.pop[1]); c.scale(s, s); c.translate(-it.pop[0], -it.pop[1]);
      this.paint(c, it, col);
      c.restore();
      return;
    }
    var p = st.prog[it.id];
    if (p <= 0) return;
    if (p >= 1) { c.save(); c.globalAlpha = a; turn(c); this.paint(c, it, col); c.restore(); return; }
    // only the part the pen has gone round: a wedge from the shape's centre, opened so far
    var m = this.mk.getContext('2d'), wd = it.w;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, this.px, this.px);
    this.base(m);
    turn(m);
    m.fillStyle = '#000';
    m.beginPath();
    m.moveTo(wd.c[0], wd.c[1]);
    m.arc(wd.c[0], wd.c[1], 4000, wd.a0, wd.a0 + (wd.a1 - wd.a0) * p, wd.a1 < wd.a0);
    m.closePath();
    m.fill();
    m.globalCompositeOperation = 'source-in';
    this.paint(m, it, col);
    m.globalCompositeOperation = 'source-over';
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = a;
    c.drawImage(this.mk, 0, 0);
    c.restore();
  };

  Pages.prototype.page = function (c, n, st) {
    var sc = this.sc, pg = sc.pages[n], self = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    this.base(c);
    this.paper(c, sc.colors[pg.bg], pg.rule || sc.colors.rule);
    sc.items.forEach(function (it) { if (it.p === n) self.shape(c, it, st); });
    if (n === st.page) st.crumbs.forEach(function (k) {
      c.globalAlpha = k.a * 0.8;
      c.fillStyle = '#c98c88';
      c.beginPath(); c.arc(k.x, k.y, k.r, 0, TAU); c.fill();
    });
    c.globalAlpha = 1;
  };

  Pages.prototype.render = function (t, bare) {
    if (!this.px) return;
    var st = this.state(t), c = this.ctx, px = this.px;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, px, px);
    if (st.turn > 0) {
      this.page(this.pg.getContext('2d'), st.page, st); // the page lifting away
      this.page(c, st.page + 1, st); // the next one underneath
      this.turnPage(c, st.turn);
    } else this.page(c, st.page, st);
    if (st.hand && !bare) this.drawHand(c, st.hand);
    return st;
  };

  // The moments the film lays out as sketches behind the finished work: on each page, just before
  // its first rubbing out (the pencil still there) and just before it turns. The last page is the
  // finished one, which the film shows itself.
  function sheetTimes() {
    var out = [], has = false;
    var add = function (t) { t = Math.max(0, t - 0.02); if (!out.length || t - out[out.length - 1] > 0.3) out.push(t); };
    this.items.forEach(function (it) {
      var k = it.s.k;
      if (k === 'erase' && !has) { add(it.t0); has = true; }
      if (k === 'turn') { add(it.t0); has = false; }
    });
    return out;
  }
  Sketch.prototype.sheets = sheetTimes;
  Pages.prototype.sheets = sheetTimes;

  return {
    create: function (canvas, scene, opts) { return scene.kind === 'pages' ? new Pages(canvas, scene, opts) : new Sketch(canvas, scene, opts); }
  };
})();

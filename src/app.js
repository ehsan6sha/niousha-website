/* Niousha Fatemi portfolio: interactions, ported from the Version 4 design.
   No framework. Everything is driven by what the build wrote into the page:
   dots and tiles carry the id of their project in data-k, worlds in data-world,
   and images that are not needed yet wait in data-src / data-srcset. */
(function () {
  'use strict';
  var root = document.querySelector('[data-n3="root"]');
  if (!root) return;

  var INK = '#121413';
  var q = function (sel) { return root.querySelector(sel); };
  var qa = function (sel, scope) { return Array.prototype.slice.call((scope || root).querySelectorAll(sel)); };
  var lang = document.documentElement.lang || 'en';
  var rtl = document.documentElement.dir === 'rtl';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  var num = function (n) {
    var s = String(n);
    return lang === 'fa' ? s.replace(/[0-9]/g, function (d) { return FA_DIGITS.charAt(+d); }) : s;
  };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  var home = q('[data-n3="home"]');
  var track = q('[data-n3="track"]');
  var holdEl = q('[data-n3="hold"]');
  var lap = q('[data-n3="lap"]');
  var lid = q('[data-n3="lid"]');
  var scene = q('[data-n3="scene"]');
  var zoom = q('[data-n3="zoom"]');
  var table = q('[data-n3="table"]');
  var tlight = q('[data-n3="tlight"]');
  var lsh = q('[data-n3="lsh"]');
  var ph = q('[data-n3="ph"]');
  var phoff = q('[data-n3="phoff"]');
  var scr = q('[data-n3="scr"]');
  var scr2 = q('[data-n3="scr2"]');
  var phpg = q('.n3-phpg'); // the phone's page arrows, beside the phone
  var cap = q('[data-n3="cap"]');
  var resume = q('[data-n3="resume"]');
  var view = q('[data-n3="view"]');
  var vimg = q('[data-n3="vimg"]');
  var vcap = q('[data-n3="vcap"]');
  var vcount = q('[data-n3="vcount"]');
  var closeBtn = q('[data-n3="close"]');
  var vcloseBtn = q('[data-n3="vclose"]');
  var langLink = q('[data-n3="lang"]');
  var langBase = langLink ? langLink.getAttribute('href') : '';

  // Lookup tables built once from the page.
  var worlds = {};
  var order = [];
  qa('[data-world]').forEach(function (w) { worlds[w.getAttribute('data-world')] = w; order.push(w.getAttribute('data-world')); });
  var minis = {};
  qa('[data-mini]').forEach(function (m) { minis[m.getAttribute('data-k')] = m; });
  var indexBy = {};
  qa('.n3-it').forEach(function (b) { indexBy[b.getAttribute('data-k')] = b; });
  var pageCount = parseInt(root.getAttribute('data-pages'), 10) || 1;
  var GROUP = 10; // dock shows ten projects at a time

  var reduced = false;
  try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (err) {}
  var conn = navigator.connection || {};
  // "Go easy on data": the visitor asked for it, or the browser reports a 2G class connection. A 3G
  // class one is treated as normal: mobile data often reports it. (Browsers that do not report a
  // connection type at all are treated as normal too.)
  var saveData = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
  var canHover = false;
  try { canHover = window.matchMedia('(hover: hover)').matches; } catch (err) {}
  // A few browser builds cannot draw CSS 3D at all. There the laptop would collapse into a thin
  // strip, so it is shown as a flat screen instead. The check measures a turned square: with
  // perspective it is not exactly half as wide.
  var flat = false;
  try {
    var probe = document.createElement('div');
    var probeIn = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-9999px;top:0;width:400px;height:300px;perspective:500px;visibility:hidden';
    probeIn.style.cssText = 'width:200px;height:200px;transform:rotateY(60deg)';
    probe.appendChild(probeIn);
    root.appendChild(probe);
    flat = Math.abs(probeIn.getBoundingClientRect().width - 100) < 1.5;
    root.removeChild(probe);
  } catch (err) {}
  if (flat) root.classList.add('n3-flat');
  var idle = function (fn, ms) {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: ms || 2500 });
    else window.setTimeout(fn, ms || 1200);
  };

  var S = {
    z: 0,
    ptr: { x: -1e5, y: -1e5, on: false, mouse: false },
    bl: { k: null, a: 0, t: 0, rad: 230, color: INK },
    dots: [], dotBy: {},
    goal: null, addrT: 0, // the project open or opening (null: the home page); a wait to follow the address
    cat: '', // the category chosen on the screens ('' is All)
    hot: null, hotEls: [],
    open: null, busy: false, tr: null, sim: null, pv: null, origin: null,
    page: 0, tilesReady: false,
    dirty: true, last: 0, suppress: 0,
    idleT: 0, coolT: 0, sraf: 0,
    W: 0, H: 0, dpr: 1, g: 16, gx: [], gy: [], field: null, flood: null,
    dragB: null,
    vSeq: 0, hb: null, hbFor: null, hbUntil: 0,
    press: null, pressUntil: 0, drag: null, carry: null, keyAt: -1, away: null,
    auto: false, autoT: 0, autoNext: null,
    devScr: null, falling: false, landed: true
  };

  // ---------------------------------------------------------------- lazy images
  function hydrate(img) {
    if (!img || img.getAttribute('data-done')) return;
    var set = img.getAttribute('data-srcset');
    var src = img.getAttribute('data-src');
    if (!set && !src) return;
    img.setAttribute('data-done', '1');
    if (set) img.srcset = set;
    if (src) img.src = src;
  }
  function hydrateAll(scope) { qa('img[data-src]', scope).forEach(hydrate); }
  function deviceScreen() {
    // On narrow screens the whole table scene is hidden (not the laptop itself), so ask the scene.
    var lapShown = false;
    try { lapShown = !!scene && window.getComputedStyle(scene).display !== 'none'; } catch (err) {}
    return lapShown ? scr : scr2;
  }
  function loadTiles(page) {
    var s = deviceScreen();
    if (s) qa('.n3-tile[data-page="' + page + '"] img', s).forEach(hydrate);
  }
  /**
   * The lid picture and the wood of the table, fetched only where the laptop is shown (not on a
   * phone). A browser that cannot draw 3D never shows the closed lid, so it skips that picture.
   */
  function dressTable() {
    if (deviceScreen() !== scr) return;
    if (!flat) qa('img[data-lazy]', track).forEach(hydrate);
    var bg = table && table.getAttribute('data-bg');
    if (bg && !table.style.backgroundImage) table.style.backgroundImage = 'url("' + bg.replace(/["\\\r\n\f]/g, '') + '")';
  }
  /**
   * The picture on the back of the phone, fetched only where the phone is shown and turns over:
   * never on a laptop, nor without 3D, nor for visitors who asked for less motion (they see the
   * phone face up). Like the lid on a laptop it is part of the first view, so a slow connection or
   * data saving still gets it (14 KB): mobile data often reports a 3G class connection.
   */
  function dressPhone() {
    if (flat || reduced || deviceScreen() !== scr2) return;
    qa('img[data-phback]').forEach(hydrate);
  }
  function tilesNear() {
    if (S.tilesReady) return;
    S.tilesReady = true;
    loadTiles(S.page);
    dressTable();
    dressPhone();
    if (pageCount > 1 && !saveData) idle(function () { loadTiles(S.page + 1); });
  }

  // ---------------------------------------------------------------- geometry helpers
  function loc(e) {
    var rr = root.getBoundingClientRect();
    var s = rr.width / (root.offsetWidth || rr.width) || 1;
    return { x: (e.clientX - rr.left) / s, y: (e.clientY - rr.top) / s };
  }
  function metrics(el) {
    var rr = root.getBoundingClientRect();
    var W = root.offsetWidth || rr.width, H = root.offsetHeight || rr.height;
    var s = rr.width / W || 1;
    if (!el) return { x: W / 2, y: H / 2, r: 0, W: W, H: H };
    var b = el.getBoundingClientRect();
    if (!b.width && !b.height) return { x: W / 2, y: H / 2, r: 0, W: W, H: H };
    return { x: (b.left + b.width / 2 - rr.left) / s, y: (b.top + b.height / 2 - rr.top) / s, r: b.width / 2 / s, W: W, H: H };
  }
  function cover(m) {
    var dx = Math.max(m.x, m.W - m.x), dy = Math.max(m.y, m.H - m.y);
    return Math.sqrt(dx * dx + dy * dy) + 8;
  }
  function circle(r, m) { return 'circle(' + Math.max(0, r).toFixed(1) + 'px at ' + m.x.toFixed(1) + 'px ' + m.y.toFixed(1) + 'px)'; }
  function focusEl(el) { if (el) { try { el.focus({ preventScroll: true }); } catch (err) {} } }

  function homes() {
    for (var i = 0; i < S.dots.length; i++) {
      var d = S.dots[i], m = metrics(d.el);
      d.hx = m.x - d.ox; d.hy = m.y - d.oy; d.r = m.r;
    }
  }

  function resize() {
    var W = root.offsetWidth, H = root.offsetHeight;
    if (!W || !H) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    S.W = W; S.H = H; S.dpr = dpr;
    var g = W < 700 ? 13 : 16;
    S.g = g;
    var xs = [], ys = [], row = 0;
    for (var y = g / 2; y < H + g; y += g, row++) {
      for (var x = (row % 2 ? g : g / 2); x < W + g; x += g) { xs.push(x); ys.push(y); }
    }
    S.gx = xs; S.gy = ys;
    ['field', 'flood'].forEach(function (name) {
      var c = q('[data-n3="' + name + '"]');
      if (!c || !c.getContext) return;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      S[name] = c.getContext('2d');
    });
    homes();
    S.devScr = deviceScreen(); // the laptop or the phone, which swap at the breakpoint
    applyScroll();
    S.dirty = true;
    S.hbUntil = performance.now() + 1200;
    if (S.tilesReady) { loadTiles(S.page); dressTable(); dressPhone(); } // the laptop / phone swap at the breakpoint
    if (S.open && !S.tr) startSim(worlds[S.open]);
  }

  // ---------------------------------------------------------------- the hot dot
  function originOf(k) {
    var d = S.dotBy[k];
    if (!d) return null;
    var big = d.el.querySelector('.n3-big');
    return (S.hot === String(k) && big) ? big : d.el;
  }

  /** Moves a tapped dot's preview (picture and label) sideways just enough to stay inside the screen. */
  function keepInView(d) {
    d.el.style.removeProperty('--nx');
    var big = d.el.querySelector('.n3-big'), tag = d.el.querySelector('.n3-tag');
    if (!big) return;
    var half = Math.max(big.offsetWidth, tag ? tag.offsetWidth : 0) / 2;
    var r = d.el.getBoundingClientRect(), v = root.getBoundingClientRect();
    var cx = r.left + r.width / 2, m = 6;
    var x = Math.min(Math.max(cx, v.left + m + half), v.right - m - half);
    if (Math.abs(x - cx) >= 1) d.el.style.setProperty('--nx', Math.round(x - cx) + 'px');
  }
  // tap: a finger asked for this preview (see tapHot)
  function setHot(k, hold, tap) {
    if (S.open || S.busy) return;
    if (S.idleT) { window.clearTimeout(S.idleT); S.idleT = 0; }
    if (S.coolT) { window.clearTimeout(S.coolT); S.coolT = 0; }
    S.hotEls.forEach(function (el) { el.classList.remove('is-hot'); });
    S.hotEls = [];
    S.hot = k ? String(k) : null;
    S.hbUntil = performance.now() + 1200;
    if (k) {
      root.setAttribute('data-hot', '1');
      if (hold) root.setAttribute('data-hold', '1'); else root.removeAttribute('data-hold');
      if (tap) root.setAttribute('data-tap', '1'); else root.removeAttribute('data-tap');
      var d = S.dotBy[S.hot];
      if (d) {
        d.el.classList.add('is-hot'); S.hotEls.push(d.el);
        // a hovered dot rests where it is; one coming back from being dragged rests at home
        var home = hold || S.carry === d;
        d.restX = home ? 0 : d.ox; d.restY = home ? 0 : d.oy;
        hydrate(d.el.querySelector('.n3-pv'));
        // only a finger's preview moves in; the mouse hover and the turns stay as they were
        if (tap) keepInView(d); else d.el.style.removeProperty('--nx');
      }
      if (indexBy[S.hot]) { indexBy[S.hot].classList.add('is-hot'); S.hotEls.push(indexBy[S.hot]); }
      S.bl.k = S.hot; S.bl.color = d ? d.color : INK; S.bl.rad = hold ? 190 : 240; S.bl.t = 1;
    } else {
      root.removeAttribute('data-hot'); root.removeAttribute('data-hold'); root.removeAttribute('data-tap');
      S.bl.t = 0;
      // While the dots are still taking turns, the first dot comes back; once a visitor has
      // touched a dot, nothing opens by itself any more.
      S.idleT = window.setTimeout(function () {
        S.idleT = 0;
        if (S.auto && !S.hot && !S.open && !S.busy && S.firstKey && !isCaught(S.dotBy[S.firstKey])) setHot(S.firstKey, true);
      }, 1400);
    }
    syncHint();
    S.dirty = true;
  }
  function cool() {
    if (root.hasAttribute('data-hold')) return;
    if (S.coolT) window.clearTimeout(S.coolT);
    S.coolT = window.setTimeout(function () { S.coolT = 0; setHot(null); }, 420);
  }
  function onEnter(e) {
    if (e.pointerType !== 'mouse') return;
    autoStop();
    // Also the dot whose turn it is: its small preview becomes the full hover preview, and it
    // closes when the mouse leaves, like any other dot.
    setHot(e.currentTarget.getAttribute('data-k'));
  }
  function onFocus(e) {
    var ok = false;
    try { ok = e.currentTarget.matches(':focus-visible'); } catch (err) {}
    if (ok) { autoStop(); setHot(e.currentTarget.getAttribute('data-k')); }
  }
  /** A dot with no project yet: show its "coming soon" preview for a moment. */
  function peekSoon(k) {
    setHot(k);
    if (S.coolT) window.clearTimeout(S.coolT);
    S.coolT = window.setTimeout(function () { S.coolT = 0; if (S.hot === k) setHot(null); }, 2400);
  }
  // A touch screen has no hover, so there a tap is the hover: the first tap on a dot expands it
  // to the full preview with its label, the way a mouse hover does, and opens nothing. A second
  // tap on the dot, or on its big picture, opens the project. A tap anywhere else closes the
  // preview (a tap on another dot moves it there); scrolling leaves it. A mouse click and the
  // keyboard still open a dot in one step: only a finger that went down on that dot, with no key
  // pressed since, counts (d.tapAt, per dot for two fingers, kept apart from S.press, which is gone
  // by the time the click comes).
  function tapHot(k) { setHot(k, false, true); }
  // The second tap is easy to miss, so a finger's expanded dot also shows a small tip beside it:
  // tap again to open. Its × hides it for the rest of the visit, and so does opening a project
  // with a second tap (the visitor has found out). Only a finger expands a dot this way, so a
  // mouse never sees it.
  var hint = q('[data-n3="hint"]'), hintX = q('[data-n3="hintx"]');
  function syncHint() {
    if (!hint) return;
    var show = !!(S.hot && root.hasAttribute('data-tap') && !S.hintOff && !S.open && S.dotBy[S.hot]);
    if (show === S.hintOn) return;
    S.hintOn = show;
    if (show) { hint.hidden = false; placeHint(); hint.classList.add('is-on'); }
    else { hint.classList.remove('is-on'); hint.hidden = true; }
  }
  /** Beside the expanded picture, on the side with room, else above it or below its label; never over either. */
  function placeHint() {
    var d = S.hintOn && S.dotBy[S.hot];
    if (!d) return;
    var big = d.el.querySelector('.n3-big'), tag = d.el.querySelector('.n3-tag');
    if (!big) return;
    var br = big.getBoundingClientRect(), cx = br.left + br.width / 2, cy = br.top + br.height / 2;
    var bw = big.offsetWidth / 2, bh = big.offsetHeight / 2; // its full size, also while it grows in
    var b = { l: cx - bw, r: cx + bw, t: cy - bh, b: cy + bh };
    var tr = tag && tag.offsetWidth ? tag.getBoundingClientRect() : null;
    var w = hint.offsetWidth, h = hint.offsetHeight, W = window.innerWidth, H = window.innerHeight, gap = 8, m = 6;
    var fits = function (x, y) {
      if (x < m || y < m || x + w > W - m || y + h > H - m) return false;
      var over = function (o) { return !(x >= o.r || x + w <= o.l || y >= o.b || y + h <= o.t); };
      return !over(b) && !(tr && over({ l: tr.left, r: tr.right, t: tr.top, b: tr.bottom }));
    };
    var midX = clamp(cx - w / 2, m, W - m - w), sideY = cy - h / 2;
    var first = W - b.r >= b.l ? 'r' : 'l';
    var spots = [first === 'r' ? [b.r + gap, sideY] : [b.l - gap - w, sideY], first === 'r' ? [b.l - gap - w, sideY] : [b.r + gap, sideY],
      [midX, b.t - gap - h], [midX, (tr ? Math.max(b.b, tr.bottom) : b.b) + gap]];
    var at = spots[spots.length - 1];
    for (var i = 0; i < spots.length; i++) if (fits(spots[i][0], spots[i][1])) { at = spots[i]; break; }
    hint.style.transform = 'translate(' + Math.round(at[0]) + 'px,' + Math.round(at[1]) + 'px)';
  }
  if (hintX) hintX.addEventListener('click', function () { S.hintOff = true; syncHint(); });
  function tappedHere(d) {
    var t = d.tapAt;
    d.tapAt = 0;
    return t > 0 && t > S.keyAt && performance.now() - t < 1000;
  }
  function onTapAway(e) {
    if (e.type === 'pointerdown') {
      S.away = e.pointerType !== 'mouse' && root.hasAttribute('data-tap') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      return;
    }
    var a = S.away;
    S.away = null;
    if (!a || e.type !== 'pointerup' || e.pointerId !== a.id) return; // a scroll ends in pointercancel
    if (Math.abs(e.clientX - a.x) + Math.abs(e.clientY - a.y) > 12) return;
    var d = S.hot ? S.dotBy[S.hot] : null;
    if (!root.hasAttribute('data-tap') || (d && e.target && d.el.contains(e.target))) return;
    if (hint && e.target && hint.contains(e.target)) return; // the tip beside it, or its ×
    setHot(null);
  }
  // Holding a dot (mouse or finger, 0.4 s):
  // - On a touch screen the held dot expands like a tapped one, and stays so after the finger
  //   lifts; the click some browsers send after a long press opens nothing, and the next tap
  //   opens the project. Held on a dot a finger had already expanded, it opens it, as a tap would.
  // - Moving while held drags the dot: it follows the pointer, pushes the other dots, the
  //   background dots and the ink of the lettering aside, and springs home when let go. Dragging
  //   does not stop the turns (with a mouse, the hover before it already has), and opens nothing.
  // A held mouse let go without moving is a click.
  var LONG_PRESS = 400;
  function pressStart(e) {
    if ((e.pointerType === 'mouse' && e.button !== 0) || S.open || S.busy) return;
    var el = e.currentTarget, k = el.getAttribute('data-k'), touch = e.pointerType !== 'mouse';
    var dd = S.dotBy[k];
    if (dd) dd.tapAt = touch ? performance.now() : 0;
    pressEnd();
    // a new press: whatever click comes next is its own, not the one after an earlier long press
    S.pressUntil = 0;
    var p0 = loc(e);
    var pr = { k: k, el: el, id: e.pointerId, touch: touch, fired: false, dragging: false, x0: p0.x, y0: p0.y,
      wasOpen: touch && S.hot === k && root.hasAttribute('data-tap') };
    pr.t = window.setTimeout(function () {
      if (S.press !== pr) return;
      pr.fired = true;
      if (touch) tapHot(k);
      try { el.setPointerCapture(pr.id); } catch (err) {}
    }, LONG_PRESS);
    S.press = pr;
  }
  function pressMove(e) {
    var pr = S.press;
    if (!pr || e.pointerId !== pr.id || !pr.fired) return; // before the hold, a move is a scroll or an ordinary mouse move
    var p = loc(e);
    if (!pr.dragging) {
      if (Math.abs(p.x - pr.x0) + Math.abs(p.y - pr.y0) < 6) return;
      startDrag(pr, p);
    }
    S.drag.x = p.x; S.drag.y = p.y;
    S.dirty = true;
    if (e.cancelable) e.preventDefault();
  }
  /** Finger lifted or mouse let go, or the browser took the touch over for scrolling. */
  function pressEnd(e) {
    var pr = S.press;
    if (!pr || (e && e.pointerId !== undefined && e.pointerId !== pr.id)) return;
    window.clearTimeout(pr.t);
    S.press = null;
    try { pr.el.releasePointerCapture(pr.id); } catch (err) {}
    if (pr.dragging) { endDrag(); S.pressUntil = performance.now() + 700; return; }
    if (!pr.fired || !pr.touch) return;
    autoStop();
    S.pressUntil = performance.now() + 700; // the preview stays; the click after the press opens nothing
    // ... unless a finger had already expanded this dot: then a longer press is just a slow tap
    if (pr.wasOpen) activate(pr.k);
  }
  function startDrag(pr, p) {
    var d = S.dotBy[pr.k];
    if (!d) return;
    pr.dragging = true;
    if (S.hot === pr.k) setHot(null); // the dot itself is carried, not its preview
    // held at the point where the press began, so the dot stays exactly under the pointer
    S.drag = { d: d, gx: pr.x0 - (d.hx + d.ox), gy: pr.y0 - (d.hy + d.oy), x: p.x, y: p.y };
    S.carry = d;
    d.el.classList.add('is-held');
    root.classList.add('n3-dragging');
  }
  function endDrag() {
    if (S.drag) S.drag.d.el.classList.remove('is-held');
    S.drag = null; // the dot springs home; S.carry keeps the push going until it has settled
    root.classList.remove('n3-dragging');
    S.dirty = true;
    onScroll(); // let go past the line at the top (it was scrolled there while held): it is caught now
  }

  // The ink push: one displacement picture per hole size, drawn once and reused. Inside the hole
  // (blue 0) the ink is cut away; between the hole and the rim, ink from the whole circle is
  // squeezed outwards into the ring, so the letters look shoved aside rather than erased.
  var inks = qa('.n3-ink').map(function (svg) {
    var f = document.getElementById('n3-push-' + svg.getAttribute('data-ink'));
    var vb = String(svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    return { svg: svg, path: svg.querySelector('path'), f: f, img: f && f.querySelector('feImage'), disp: f && f.querySelector('feDisplacementMap'), vb: vb, on: false, map: null };
  }).filter(function (k) { return k.path && k.img && k.disp && k.vb.length === 4 && k.vb.every(isFinite); });
  var pushMaps = {};
  function pushMap(h) {
    var key = h.toFixed(2);
    if (pushMaps[key]) return pushMaps[key];
    var N = 96, c = document.createElement('canvas');
    c.width = N; c.height = N;
    var g = c.getContext('2d'), im = g.createImageData(N, N), a = im.data;
    for (var j = 0; j < N; j++) {
      for (var i = 0; i < N; i++) {
        var u = (i + 0.5) / (N / 2) - 1, v = (j + 0.5) / (N / 2) - 1, r = Math.sqrt(u * u + v * v), o = (j * N + i) * 4;
        var R = 128, G = 128, B = 255;
        if (r < h) B = 0;
        else if (r < 1) {
          var m = -(1 - r) / (1 - h); // -1 at the hole's edge, 0 at the rim: sample from nearer the centre
          R = Math.round(128 + 127 * m * u / r); G = Math.round(128 + 127 * m * v / r);
        }
        a[o] = R; a[o + 1] = G; a[o + 2] = B; a[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return (pushMaps[key] = c.toDataURL('image/png'));
  }
  /** Pushes the ink away from a circle at (cx, cy) in page units; R 0 takes the push away. */
  function pushInk(cx, cy, R, hole) {
    var rr = R > 0 ? root.getBoundingClientRect() : null, s = rr ? rr.width / (root.offsetWidth || rr.width) || 1 : 1;
    for (var i = 0; i < inks.length; i++) {
      var k = inks[i], b = rr ? k.svg.getBoundingClientRect() : null;
      var L = b ? (b.left - rr.left) / s : 0, T = b ? (b.top - rr.top) / s : 0, W = b ? b.width / s : 0, H = b ? b.height / s : 0;
      if (!b || !W || !H || cx + R < L || cx - R > L + W || cy + R < T || cy - R > T + H) {
        if (k.on) { k.path.removeAttribute('filter'); k.on = false; }
        continue;
      }
      var ux = k.vb[2] / W, uy = k.vb[3] / H, h = Math.min(0.9, hole / R), map = pushMap(h);
      if (k.map !== map) { k.img.setAttribute('href', map); k.img.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', map); k.map = map; }
      k.img.setAttribute('x', (k.vb[0] + (cx - R - L) * ux).toFixed(1));
      k.img.setAttribute('y', (k.vb[1] + (cy - R - T) * uy).toFixed(1));
      k.img.setAttribute('width', (2 * R * ux).toFixed(1));
      k.img.setAttribute('height', (2 * R * uy).toFixed(1));
      k.disp.setAttribute('scale', (2 * R * ux * h).toFixed(1));
      if (!k.on) { k.path.setAttribute('filter', 'url(#' + k.f.id + ')'); k.on = true; }
    }
  }
  // ---------------------------------------------------------------- the dots take turns
  // Until a visitor points at, clicks, taps or holds a dot (or its entry in the index), a random
  // dot with a project takes the small preview every three seconds (the size the first dot shows
  // at load) and the one before it closes. The first touch of a dot stops this for good. The next
  // dot's picture is fetched one turn ahead, so it is ready when its turn comes. On a slow or
  // data-saving connection only pictures already fetched take part, so the turns fetch nothing.
  // Turns pause while a project is open, the lettering is scrolled out of view or the tab is hidden.
  var AUTO_EVERY = 3000;
  var lockEl = q('.n3-lock');
  function previewOf(d) { return d && (d.pv || (d.pv = d.el.querySelector('.n3-pv'))); }
  function isCaught(d) { return !!d && d.el.classList.contains('is-caught'); }
  function autoPool(except) {
    return S.dots.filter(function (d) {
      if (d.k === except || d.k.indexOf('soon-') === 0 || isCaught(d)) return false;
      var img = previewOf(d);
      return !saveData || !!(img && img.getAttribute('src'));
    });
  }
  function autoPick(except) {
    var pool = autoPool(except);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)].k : null;
  }
  function autoStop() {
    S.auto = false;
    if (S.autoT) { window.clearTimeout(S.autoT); S.autoT = 0; }
  }
  function lockInView() {
    if (!lockEl) return false;
    var b = lockEl.getBoundingClientRect(), r = root.getBoundingClientRect();
    return b.bottom > r.top && b.top < r.bottom;
  }
  function autoStep() {
    S.autoT = window.setTimeout(autoStep, AUTO_EVERY);
    if (!S.auto || document.hidden || S.open || S.busy || !lockInView()) return;
    if (S.hot && !root.hasAttribute('data-hold')) return; // a full preview someone asked for is showing
    var k = S.autoNext && S.autoNext !== S.hot && !isCaught(S.dotBy[S.autoNext]) ? S.autoNext : autoPick(S.hot);
    if (!k) return;
    setHot(k, true);
    S.autoNext = autoPick(k);
    if (S.autoNext && !saveData) hydrate(previewOf(S.dotBy[S.autoNext]));
  }
  function autoStart() {
    S.auto = !reduced && autoPool(null).length >= 2;
    if (!S.auto) return;
    S.autoNext = autoPick(S.firstKey);
    // The first dot's preview pops in about two seconds after load; the first turn comes three
    // seconds later, and its picture is fetched two seconds ahead of it.
    window.setTimeout(function () { if (S.auto && S.autoNext && !saveData) hydrate(previewOf(S.dotBy[S.autoNext])); }, 3000);
    S.autoT = window.setTimeout(autoStep, 2000 + AUTO_EVERY);
  }

  function activate(k) {
    autoStop();
    if (k.indexOf('soon-') === 0) { peekSoon(k); return; }
    open(k, originOf(k), false);
  }

  // ---------------------------------------------------------------- scroll: the laptop opens
  function onScroll() {
    if (S.sraf) return;
    S.sraf = window.requestAnimationFrame(function () { S.sraf = 0; applyScroll(); });
  }
  /** Scroll distance over which the laptop opens: the laptop section less one view and the pause after it. */
  function openRun() {
    return track.offsetHeight - home.clientHeight - (holdEl ? holdEl.offsetHeight : 0);
  }
  function applyScroll() {
    if (!home || !track || !lap || !lid || !scene) return;
    var H = home.clientHeight, span = openRun();
    var p = span > 0 ? (home.scrollTop - track.offsetTop) / span : 0;
    p = clamp(p, 0, 1);
    if (reduced) p = 1; // no spin: the screen is simply there
    var sm = function (a, b) { var t = clamp((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    // 1 the closed laptop turns on the table  2 the camera drops and the lid opens  3 the whole table comes closer
    var e1 = sm(0, 0.4), e2 = sm(0.24, 0.78), e3 = sm(0.42, 1);
    var spin = 156 * (1 - e1), tilt = 72 * e2, openA = 108 * e2;
    var stage = scene.parentNode, SW = stage.clientWidth, SH = stage.clientHeight;
    var W0 = Math.min(0.58 * root.clientWidth, 0.92 * root.clientHeight), RATIO = 892 / 1434;
    if (SW > 0 && SH > 0 && W0 > 0 && zoom && scene.offsetWidth > 0) {
      var topPad = 62, rad = Math.PI / 180;
      // At the end the open screen nearly fills the view and the keyboard runs off the bottom edge.
      var endW = Math.min(0.86 * SW, (0.9 * SH - topPad) / RATIO);
      var s0 = 0.8, s1 = Math.max(s0, endW / W0), sc = s0 + (s1 - s0) * e3;
      // The laptop and the objects are laid out once at their final size (--w) and shrunk with a
      // transform until the end of the scroll, where the scale is exactly 1: the screen is sharp
      // when it fills the view, and the zoom costs no layout on each frame.
      var LW = W0 * sc, LH = LW * RATIO, wpx = (W0 * s1).toFixed(1) + 'px', k = (sc / s1).toFixed(4);
      if (S.wpx !== wpx) { S.wpx = wpx; zoom.style.setProperty('--w', wpx); }
      zoom.style.transform = k === '1.0000' ? 'none' : 'scale3d(' + k + ',' + k + ',' + k + ')';
      var tsc = 'scale(' + sc.toFixed(4) + ')';
      if (table) table.style.transform = tsc;
      if (tlight) tlight.style.transform = tsc;
      var ty;
      if (flat) {
        ty = (W0 * RATIO - LH) / 2; // seen from above: the screen stays centred while it grows
      } else {
        // keep lid and keyboard centred while the camera drops, then settle with the screen filling the view
        var up = Math.min(0, Math.cos((openA + tilt) * rad)), down = Math.cos(tilt * rad);
        var hingeC = SH / 2 - LH * (up + down) / 2, hinge1 = topPad + W0 * s1 * RATIO;
        var lift = 0.019 * LW * Math.sin(tilt * rad); // the lid sits a little above the table plane
        ty = hingeC + (hinge1 - hingeC) * e3 + lift - (SH - W0 * RATIO) / 2;
      }
      scene.style.transform = 'translate3d(0,' + ty.toFixed(1) + 'px,0)' + (flat ? '' : ' rotateX(' + tilt.toFixed(2) + 'deg)');
    }
    if (flat) {
      lap.style.transform = 'none';
      lid.style.transform = 'none';
    } else {
      lap.style.transform = 'translateZ(var(--t)) rotateZ(' + spin.toFixed(2) + 'deg)';
      if (lsh) lsh.style.transform = 'translate3d(calc(var(--w)*.018),calc(var(--w)*.03),1px) rotateZ(' + spin.toFixed(2) + 'deg)';
      lid.style.transform = 'translateZ(calc(var(--w)*.006)) rotateX(' + openA.toFixed(2) + 'deg)';
    }
    // The screens light up before the first falling dot lands, so the dots land on a lit screen.
    var f2 = sm(0.42, 0.64);
    if (ph) {
      var f1 = sm(0, 0.55), f3 = sm(0.76, 1);
      var tilt = 58 * (1 - f1), spin = -32 * (1 - f1);
      // The phone lies face down at first, showing its back, and turns over about its long side as
      // the page scrolls, before its screen lights and the first dot falls (0.4). Without 3D, or for
      // visitors who asked for less motion (p is 1), it is face up from the start.
      var turn = flat ? 0 : 180 * (1 - sm(0.02, 0.36));
      ph.style.transform = 'scale(' + (0.7 + 0.3 * f1 + 0.04 * f3).toFixed(4) + ') rotateX(' + tilt.toFixed(2) + 'deg) rotateZ(' + spin.toFixed(2) + 'deg)' + (turn >= 0.01 ? ' rotateY(' + turn.toFixed(2) + 'deg)' : '');
      // While it faces away from the visitor it is seen from behind: the back shows (drawn mirrored,
      // see .n3-phb) and the screen hides. It faces away when its turned, tilted and spun normal
      // points away from the viewer; as the tilt leans it, that is not at a quarter turn but some
      // way before (about 74 degrees at a 390 x 844 view). The phone turns about its own centre,
      // which sits on the line of sight (.n3-ph fills .n3-phw, whose centre is the perspective
      // origin), so the sign of that normal's depth decides, whatever the perspective.
      var d = Math.PI / 180;
      var facing = Math.cos(turn * d) * Math.cos(tilt * d) + Math.sin(turn * d) * Math.sin(spin * d) * Math.sin(tilt * d);
      ph.classList.toggle('is-back', facing < 0);
      if (phoff) phoff.style.opacity = (1 - f2).toFixed(3);
    }
    if (scr) scr.style.opacity = f2.toFixed(3);
    if (cap) cap.style.opacity = sm(0.84, 1).toFixed(3);
    S.hbUntil = performance.now() + 1200;
    // The screen's pictures are fetched once the laptop section has started to enter the view,
    // well before the lid opens. Measured from scroll position: the section touches the bottom
    // edge of the view from the start, so an observer would fire at page load.
    if (!S.tilesReady && home.scrollTop + H >= track.offsetTop + H * 0.2) tilesNear();
    homes();
    dropDots(p);
    // The screen takes clicks once it is open and every falling dot has become its circle.
    if (scr) scr.style.pointerEvents = e2 > 0.6 && S.landed ? 'auto' : 'none';
    if (scr2) scr2.style.pointerEvents = f2 > 0.6 && S.landed ? 'auto' : 'none';
    if (phpg) phpg.classList.toggle('is-on', f2 > 0.6 && S.landed); // the phone's arrows show with its screen
    S.dirty = true;
  }

  // ---------------------------------------------------------------- the dots are caught, then fall
  // As the name scrolls up, each dot of the name that has a project rises with it until its top
  // meets a line just under the top edge of the view. There it is caught and stays while the name
  // scrolls on, rolling sideways only as far as it must to sit beside its neighbours, so the dots
  // wait in one row, tops on the line, in the order of the name. As the lid opens, each falls from
  // that row into its circle on the first page of the screen and becomes that circle. All of it
  // follows the scroll, so scrolling back up runs it backwards. Coming-soon dots stay in the name.
  // The flying dot is the dot (its colour); its picture fades in near the end of the fall and is
  // the one the circle has already loaded, so none of this fetches anything.
  var FALL_BASE = 256; // drawn at this size and scaled, so moving it costs no layout
  var FALL_ORDER = [3, 7, 0, 5, 9, 2, 6, 1, 8, 4]; // which dot sets off first: a fixed shuffle
  var ROW_EDGE = 8, ROW_GAP = 6; // the row keeps this far from the sides; neighbours this far apart
  var flyers = [];
  function buildFlyers() {
    if (reduced || !home) return;
    S.dots.forEach(function (d, i) {
      if (d.k.indexOf('soon-') === 0) return;
      var el = document.createElement('span');
      el.className = 'n3-fl';
      el.setAttribute('data-k', d.k);
      el.style.background = d.color;
      var inner = d.el.querySelector('.n3-fill-in');
      if (inner) el.appendChild(inner.cloneNode(false));
      var img = document.createElement('img');
      img.alt = ''; img.draggable = false;
      el.appendChild(img);
      // each dot sets off between 0.40 and 0.56 of the way and lands 0.26 later (0.66 to 0.82)
      var a = FALL_ORDER[i % FALL_ORDER.length] / 9;
      flyers.push({ d: d, el: el, img: img, fill: d.el.querySelector('.n3-fill'), ps: 0.4 + 0.16 * a, pl: 0.66 + 0.16 * a, on: false, caught: false, rx: 0, tf: '', src: '', tiles: {} });
    });
    if (!flyers.length) return;
    var layer = document.createElement('div');
    layer.className = 'n3-fall';
    layer.setAttribute('aria-hidden', 'true');
    flyers.forEach(function (f) { layer.appendChild(f.el); });
    root.insertBefore(layer, home.nextSibling);
  }
  /** The circle on the first page of a screen that a falling dot becomes (its own, whatever category is chosen). */
  function landingOf(f, screen) {
    var key = screen === scr ? 'l' : 'p';
    if (f.tiles[key] === undefined) {
      var t = null;
      shelfOf(screen).first.some(function (el) {
        if (el.getAttribute('data-k') !== f.d.k) return false;
        t = { el: el, tc: el.querySelector('.n3-tc') || el, img: el.querySelector('img'), away: false };
        return true;
      });
      f.tiles[key] = t;
    }
    return f.tiles[key];
  }
  /**
   * Where each dot waits in the row at the top: in the order of the name, each as close above its
   * place in the name as its neighbours allow, all inside the view. Sets f.rx.
   */
  function lineUp(W) {
    var list = flyers.slice().sort(function (a, b) { return a.d.hx - b.d.hx; });
    var n = list.length, x = [], r = [], i, k, need = 0;
    for (i = 0; i < n; i++) { x.push(list[i].d.hx); r.push(list[i].d.r || 10); need += 2 * r[i]; }
    var lo = ROW_EDGE, hi = W - ROW_EDGE;
    var gap = n > 1 ? clamp((hi - lo - need) / (n - 1), 0, ROW_GAP) : 0;
    var room = function (j) { return r[j - 1] + r[j] + gap; };
    // neighbours that would overlap push each other apart, half each, until they settle
    for (k = 0; k < 40; k++) {
      var moved = false;
      for (i = 1; i < n; i++) {
        var over = room(i) - (x[i] - x[i - 1]);
        if (over > 0.01) { x[i - 1] -= over / 2; x[i] += over / 2; moved = true; }
      }
      if (!moved) break;
    }
    // then exactly: nothing past the edges, no two overlapping
    if (n) x[0] = Math.max(x[0], lo + r[0]);
    for (i = 1; i < n; i++) x[i] = Math.max(x[i], x[i - 1] + room(i));
    if (n) x[n - 1] = Math.min(x[n - 1], hi - r[n - 1]);
    for (i = n - 2; i >= 0; i--) x[i] = Math.min(x[i], x[i + 1] - room(i + 1));
    for (i = 0; i < n; i++) list[i].rx = x[i];
  }
  /** The line the dots are caught on: the top of a caught dot, this far below the top edge. */
  function lineY() { return (root.offsetWidth || 0) < 700 ? 8 : 12; }
  /**
   * A dot reached with the Tab key while it waits at the top (unseen in the name): the name comes
   * back down far enough to show it in its place, so the focus is never on a dot nobody can see.
   */
  function bringBack(d) {
    if (!home || !isCaught(d)) return;
    home.scrollTop = Math.max(0, home.scrollTop - (lineY() - (d.hy - d.r)) - 2 * d.r - 12);
    applyScroll();
  }
  function catchDot(f, caught) {
    f.caught = caught;
    f.d.el.classList.toggle('is-caught', caught);
    // a preview showing on a dot that is caught closes: the dot it belongs to has left the name
    if (caught && S.hot === f.d.k) setHot(null);
  }
  function dropDots(p) {
    var screen = S.devScr || deviceScreen(), landed = true, shown = [], i, f, t, u;
    var W = root.offsetWidth || 0, line = lineY(), roll = Math.max(40, 0.06 * (root.offsetHeight || 0));
    // Scrolling back up, as the dots leave the screen for the name: All and the first page come
    // back first, before anything is measured, so each dot flies from its own circle in its place.
    if (S.cat || S.page !== 0) {
      for (i = 0; i < flyers.length; i++) {
        if (screen && landingOf(flyers[i], screen) && p < flyers[i].pl) {
          if (S.cat) applyCat(''); else setPage(0);
          break;
        }
      }
    }
    if (flyers.length) lineUp(W);
    for (i = 0; i < flyers.length; i++) {
      f = flyers[i]; t = screen ? landingOf(f, screen) : null;
      u = t ? clamp((p - f.ps) / (f.pl - f.ps), 0, 1) : 1;
      if (u < 1) landed = false;
      // the circle waits, hidden, until its dot arrives
      if (t && t.away !== (u < 1)) { t.away = u < 1; t.el.classList.toggle('is-away', t.away); }
      // caught once the top of the dot (where it rests in the name) reaches the line; `past` is
      // how far the name has scrolled on since. A dot held in the hand stays there; it is caught
      // once let go.
      var past = line - (f.d.hy - (f.d.r || 10));
      var caught = !!t && !(S.drag && S.drag.d === f.d) && (past >= 0 || u > 0);
      if (caught !== f.caught) catchDot(f, caught);
      var show = caught && u < 1;
      if (show !== f.on) { f.on = show; f.el.classList.toggle('is-on', show); }
      if (show) shown.push({ f: f, t: t, u: u, c: clamp(past / roll, 0, 1), b: null });
    }
    // Where each circle, or each dot not yet settled on the line, is drawn right now (the screen
    // is still turning and coming closer; the dot bobs): all read first, then all the flying dots
    // written, so the browser works out the page once.
    var rr = shown.length ? root.getBoundingClientRect() : null, s = rr ? rr.width / (root.offsetWidth || rr.width) || 1 : 1;
    var rolling = false;
    for (i = 0; i < shown.length; i++) {
      var it = shown[i];
      if (it.u > 0) it.b = it.t.tc.getBoundingClientRect();
      else if (it.c < 1 && it.f.fill) { it.b = it.f.fill.getBoundingClientRect(); rolling = true; }
    }
    // While a caught dot is still settling, it is drawn again on every frame, not only when the
    // page scrolls: it keeps up with its dot (which goes on bobbing, or being pushed), so it never
    // twitches when the scroll stops and starts again.
    S.rolling = rolling; S.rollP = p;
    for (i = 0; i < shown.length; i++) {
      f = shown[i].f; t = shown[i].t; u = shown[i].u;
      var b = shown[i].b, c = shown[i].c, e = c * c * (3 - 2 * c);
      var r0 = f.d.r || 10;
      // its place on the line: rolling from above its place in the name to its place in the row
      var lx = f.d.hx + (f.rx - f.d.hx) * e, ly = line + r0;
      var x = lx, y = ly, w = 2 * r0, h = 2 * r0;
      if (u > 0) {
        // from the row into its circle: sideways evenly, down faster and faster, like a fall. It
        // stays the size of a dot until it nears the screen, then takes the circle's size and
        // shape, and its picture shows only near the end.
        var ex = (b.left + b.width / 2 - rr.left) / s, ey = (b.top + b.height / 2 - rr.top) / s;
        var ew = b.width / s, eh = b.height / s, g = u * u;
        x = lx + (ex - lx) * u * u * (3 - 2 * u); y = ly + (ey - ly) * g;
        w = 2 * r0 + (ew - 2 * r0) * g; h = 2 * r0 + (eh - 2 * r0) * g;
      } else if (b) {
        // Just caught: it is exactly where its dot is drawn (mid-bob, pushed aside by a preview,
        // or pulled towards the pointer), and it settles onto the line as the scroll goes on,
        // keeping that share of its dot's offset that is not yet settled. So it takes over without
        // a jump on the way down, and hands back without one on the way up. A disc drawn far from
        // its own button is still dropping into the name at load; it is not followed.
        var bx = (b.left + b.width / 2 - rr.left) / s, by = (b.top + b.height / 2 - rr.top) / s;
        if (Math.abs(bx - (f.d.hx + f.d.ox)) < 2 * r0 + 24 && Math.abs(by - (f.d.hy + f.d.oy)) < 2 * r0 + 24) {
          var k = 1 - e;
          x += (bx - f.d.hx) * k; y += (by - f.d.hy) * k;
          w += (b.width / s - w) * k; h += (b.height / s - h) * k;
        }
      }
      // a 2D transform without a layer hint: the browser redraws it sharp at each size
      var tf = 'translate(' + (x - w / 2).toFixed(1) + 'px,' + (y - h / 2).toFixed(1) + 'px) scale(' + (w / FALL_BASE).toFixed(4) + ',' + (h / FALL_BASE).toFixed(4) + ')';
      if (tf !== f.tf) { f.tf = tf; f.el.style.transform = tf; }
      if (u > 0 && !f.src && t.img && t.img.complete && t.img.naturalWidth) { f.src = t.img.currentSrc || t.img.src; f.img.src = f.src; }
      if (f.src) f.img.style.opacity = clamp((u - 0.5) / 0.4, 0, 1).toFixed(3);
    }
    var anyOn = shown.length > 0;
    if (anyOn !== !!S.falling) { S.falling = anyOn; root.classList.toggle('n3-falling', anyOn); }
    S.landed = landed;
  }
  /** Keyboard focus that enters the screen before it has opened is taken to the open screen. */
  function toOpenScreen() {
    if (S.landed || !home || !track) return;
    home.scrollTop = track.offsetTop + openRun();
    applyScroll();
  }
  function toResume() {
    if (!home || !resume) return;
    try { home.scrollTo({ top: resume.offsetTop, behavior: reduced ? 'auto' : 'smooth' }); } catch (err) { home.scrollTop = resume.offsetTop; }
  }

  // ---------------------------------------------------------------- pages on the screen
  function setPage(p) {
    p = clamp(p, 0, pageCount - 1);
    S.page = p;
    [scr, scr2].forEach(function (s) {
      if (!s) return;
      s.classList.toggle('n3-mirror', p % 2 === 1); // alternate pages mirror the layout
      qa('.n3-tile', s).forEach(function (t) { t.hidden = parseInt(t.getAttribute('data-page'), 10) !== p; });
    });
    // the arrows and count on the laptop's screen and the ones beside the phone
    qa('[data-n3="pager"]').forEach(function (g) {
      var c = g.querySelector('[data-n3="pgcount"]');
      if (c) c.textContent = num(p + 1) + ' / ' + num(pageCount);
      var prev = g.querySelector('[data-pg="-1"]'), next = g.querySelector('[data-pg="1"]');
      if (prev) prev.disabled = p === 0;
      if (next) next.disabled = p === pageCount - 1;
    });
    if (S.tilesReady) {
      loadTiles(p);
      if (p + 1 < pageCount && !saveData) idle(function () { loadTiles(p + 1); });
    }
  }

  // ---------------------------------------------------------------- choosing a category
  // Each screen keeps its circles' own places: the slots of its first page, in order, and each
  // circle's own page. A category puts its projects into those slots in order, a page of them at a
  // time, so projects from later pages move up to fill the first; All puts every circle back where
  // it was. The choice is the same on the laptop and the phone. It goes back to All as the dots
  // leave the screen for the name (see dropDots), so the dots always fly to and from their own circles.
  var pageCount0 = pageCount;
  var catChips = q('[data-n3="cats"]'), catSel = q('[data-n3="catsel"]');
  var shelves = {};
  /** A screen's circles and the ones on its first page, each with its own page and place, as built. */
  function shelfOf(s) {
    var key = s === scr ? 'l' : 'p';
    if (!shelves[key]) {
      var tiles = qa('.n3-tile', s), first = [];
      tiles.forEach(function (t) {
        var tc = t.querySelector('.n3-tc');
        t.n3o = {
          page: t.getAttribute('data-page'),
          tx: t.style.getPropertyValue('--tx'), ty: t.style.getPropertyValue('--ty'), tw: t.style.getPropertyValue('--tw'),
          delay: tc ? tc.style.animationDelay : '', dur: tc ? tc.style.animationDuration : ''
        };
        if (t.n3o.page === '0') first.push(t);
      });
      shelves[key] = { tiles: tiles, first: first };
    }
    return shelves[key];
  }
  function putTile(t, page, o) {
    t.setAttribute('data-page', page);
    if (!o) return;
    t.style.setProperty('--tx', o.tx); t.style.setProperty('--ty', o.ty); t.style.setProperty('--tw', o.tw);
    var tc = t.querySelector('.n3-tc');
    if (tc) { tc.style.animationDelay = o.delay; tc.style.animationDuration = o.dur; } // each slot bobs in its own time
  }
  function applyCat(cat) {
    cat = cat || '';
    S.cat = cat;
    var n = 0, per = 1;
    [scr, scr2].forEach(function (s) {
      if (!s) return;
      var sh = shelfOf(s), j = 0;
      per = Math.max(1, sh.first.length);
      sh.tiles.forEach(function (t) {
        if (!cat) putTile(t, t.n3o.page, t.n3o);
        else if (t.getAttribute('data-cat') !== cat) putTile(t, '-1', null); // on no page: hidden
        else { putTile(t, String(Math.floor(j / per)), sh.first[j % per].n3o); j++; }
      });
      n = j;
    });
    pageCount = cat ? Math.max(1, Math.ceil(n / per)) : pageCount0;
    qa('[data-n3="pager"]').forEach(function (g) { g.hidden = pageCount < 2; });
    if (catChips) qa('.n3-cat', catChips).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-cat') === cat)); });
    if (catSel && catSel.value !== cat) catSel.value = cat;
    setPage(0);
  }

  // ---------------------------------------------------------------- frame loop: dots and background
  function stepHome(dt) {
    var bl = S.bl, p = S.ptr, i, d;
    var da = bl.t - bl.a;
    if (reduced) { if (da !== 0) { bl.a = bl.t; S.dirty = true; } }
    else if (Math.abs(da) > 0.002) { bl.a += da * Math.min(1, dt * 7); S.dirty = true; }
    else bl.a = bl.t;
    // The hot dot's preview pushes its neighbours aside. It is measured only while it can
    // still be moving (after a change of dot, a scroll or a resize); once settled, the last
    // measurement is reused instead of asking the browser for layout on every frame.
    var hb = null;
    if (S.hot && !S.open) {
      if (S.hbFor !== S.hot || performance.now() < S.hbUntil) {
        var hd = S.dotBy[S.hot];
        var bg = hd ? (hd.big || (hd.big = hd.el.querySelector('.n3-big'))) : null;
        var bm = bg ? metrics(bg) : null;
        S.hb = bm && bm.r > 3 ? bm : null;
        S.hbFor = S.hot;
      }
      hb = S.hb;
    }
    // A dot being dragged, or springing home after it, pushes the others away from where it is now.
    var cd = S.carry, cx = 0, cy = 0, cr = 0;
    if (cd) { cx = cd.hx + cd.ox; cy = cd.hy + cd.oy; cr = cd.r || 20; }
    for (i = 0; i < S.dots.length; i++) {
      d = S.dots[i];
      var tx = 0, ty = 0, pushed = false, held = S.drag && S.drag.d === d;
      if (held) {
        tx = S.drag.x - S.drag.gx - d.hx; ty = S.drag.y - S.drag.gy - d.hy;
      } else if (d.k === S.hot) {
        tx = d.restX || 0; ty = d.restY || 0;
      } else {
        if (hb) {
          var qx = d.hx - hb.x, qy = d.hy - hb.y, qd = Math.sqrt(qx * qx + qy * qy);
          var need = hb.r + (d.r || 20) + 8;
          if (qd < need) {
            if (qd < 0.5) { qx = 0; qy = -1; qd = 1; }
            tx = qx / qd * (need - qd); ty = qy / qd * (need - qd); pushed = true;
          }
        }
        if (cd && cd !== d) {
          var wx = d.hx + tx - cx, wy = d.hy + ty - cy, wd = Math.sqrt(wx * wx + wy * wy), wneed = cr + (d.r || 20) + 10;
          if (wd < wneed) {
            if (wd < 0.5) { wx = 0; wy = -1; wd = 1; }
            tx += wx / wd * (wneed - wd); ty += wy / wd * (wneed - wd); pushed = true;
          }
        }
        if (!pushed && p.on && p.mouse && !S.open && !reduced) {
          var dx = p.x - d.hx, dy = p.y - d.hy, dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 150) { var f = 1 - dist / 150; tx = dx * 0.3 * f; ty = dy * 0.3 * f; }
        }
      }
      var nx, ny;
      if (reduced) { nx = tx; ny = ty; d.vx = 0; d.vy = 0; }
      else if (held) {
        // held: eased towards the pointer each frame (no spring, so it cannot overshoot however
        // long a frame takes); its speed is kept so it swings when let go, within reason
        var ease = Math.min(1, dt * 30);
        nx = d.ox + (tx - d.ox) * ease; ny = d.oy + (ty - d.oy) * ease;
        d.vx = dt > 0 ? clamp((nx - d.ox) / dt, -2500, 2500) : 0;
        d.vy = dt > 0 ? clamp((ny - d.oy) / dt, -2500, 2500) : 0;
      } else {
        // let go (or never held): the usual bouncy spring brings it home
        var ax = (tx - d.ox) * 170 - d.vx * 13, ay = (ty - d.oy) * 170 - d.vy * 13;
        d.vx += ax * dt; d.vy += ay * dt;
        nx = d.ox + d.vx * dt; ny = d.oy + d.vy * dt;
        if (Math.abs(nx - tx) < 0.05 && Math.abs(ny - ty) < 0.05 && Math.abs(d.vx) < 1 && Math.abs(d.vy) < 1) { nx = tx; ny = ty; d.vx = 0; d.vy = 0; }
      }
      if (nx !== d.ox || ny !== d.oy) {
        d.ox = nx; d.oy = ny;
        d.el.style.translate = nx.toFixed(1) + 'px ' + ny.toFixed(1) + 'px';
        if (d.k === bl.k && bl.a > 0.01) S.dirty = true;
        if (d === cd) S.dirty = true;
      }
    }
    if (cd) {
      if (!S.drag && cd.vx === 0 && cd.vy === 0) {
        S.carry = null; // home and still: the ink and the background close up again
        pushInk(0, 0, 0, 0);
        S.dirty = true;
      } else {
        pushInk(cd.hx + cd.ox, cd.hy + cd.oy, cr * 2.4 + 18, cr + 4);
      }
    }
    if (S.dirty) { S.dirty = false; drawField(); }
  }

  function drawField() {
    var c = S.field;
    if (!c) return;
    var W = S.W, H = S.H, dpr = S.dpr, g = S.g;
    var xs = S.gx, ys = S.gy, n = xs.length, p = S.ptr, bl = S.bl;
    var px = p.on && !reduced ? p.x : -1e5, py = p.on && !reduced ? p.y : -1e5;
    var bx = 0, by = 0, br = 0, bd = bl.k ? S.dotBy[bl.k] : null;
    if (bd && bl.a > 0.01) { bx = bd.hx + bd.ox; by = bd.hy + bd.oy; br = bl.rad * bl.a; }
    // a dragged dot shoves the background dots outwards, into a ring around it
    var cd = S.carry, qx = 0, qy = 0, qr = 0;
    if (cd) { qx = cd.hx + cd.ox; qy = cd.hy + cd.oy; qr = (cd.r || 20) * 2.6 + 30; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    var col = [];
    c.fillStyle = '#c9c5ba';
    c.beginPath();
    for (var i = 0; i < n; i++) {
      var x = xs[i], y = ys[i], r = 1.15;
      if (qr) {
        var sx = x - qx, sy = y - qy, s2 = sx * sx + sy * sy;
        if (s2 < qr * qr) {
          var sd = Math.sqrt(s2) || 0.001, shove = (qr - sd) * 0.6;
          x += sx / sd * shove; y += sy / sd * shove;
        }
      }
      var dx = x - px, dy = y - py, d2 = dx * dx + dy * dy;
      if (d2 < 22500) { var f = 1 - Math.sqrt(d2) / 150; r += 2.6 * f * f; }
      if (br > 0) {
        var ex = x - bx, ey = y - by, e2 = ex * ex + ey * ey;
        if (e2 < br * br) {
          var f2 = 1 - Math.sqrt(e2) / br;
          col.push(x, y, r + g * 0.44 * Math.pow(f2, 1.25) * bl.a);
          continue;
        }
      }
      c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832);
    }
    c.fill();
    if (col.length) {
      c.fillStyle = bl.color;
      c.beginPath();
      for (var j = 0; j < col.length; j += 3) { c.moveTo(col[j] + col[j + 2], col[j + 1]); c.arc(col[j], col[j + 1], col[j + 2], 0, 6.2832); }
      c.fill();
    }
  }

  function drawRing(R, m, color) {
    var c = S.flood;
    if (!c) return;
    var W = S.W, H = S.H, dpr = S.dpr, g = S.g, band = 180;
    var xs = S.gx, ys = S.gy, n = xs.length;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (R < 0) return;
    c.fillStyle = color;
    c.beginPath();
    for (var i = 0; i < n; i++) {
      var dx = xs[i] - m.x, dy = ys[i] - m.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < R - g || d > R + band) continue;
      var f = 1 - (d - R) / band;
      if (f > 1) f = 1;
      var r = g * 0.74 * Math.pow(f, 1.3);
      if (r > 0.4) { c.moveTo(xs[i] + r, ys[i]); c.arc(xs[i], ys[i], r, 0, 6.2832); }
    }
    c.fill();
  }

  function stepTr(t) {
    var tr = S.tr;
    if (tr.t0 == null) tr.t0 = t;
    var p = Math.min(1, (t - tr.t0) / tr.dur);
    var e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    var R = tr.from + (tr.to - tr.from) * e;
    tr.w.style.clipPath = circle(R, tr.m);
    drawRing(R, tr.m, tr.color);
    if (tr.home) tr.home.style.transform = 'scale(' + (tr.mode === 'open' ? 1 + 0.22 * e : 1.22 - 0.22 * e).toFixed(4) + ')';
    if (p >= 1) {
      S.tr = null;
      drawRing(-1, tr.m, tr.color);
      tr.done();
    }
  }

  /** If a transition step ever throws, jump to its end state so the page is never left locked. */
  function finishBrokenTransition() {
    var tr = S.tr;
    S.tr = null;
    if (!tr) return;
    try { tr.w.style.clipPath = tr.mode === 'open' ? 'none' : ''; drawRing(-1, tr.m, tr.color); } catch (err) {}
    try { tr.done(); } catch (err) { S.busy = false; }
  }

  // ---------------------------------------------------------------- opening and closing a world
  // The address names the open project (#its-id). Opening one from the home page adds a step to the
  // browser's history, so the browser's Back button closes it and Forward opens it again; moving to
  // another project replaces that step, so Back always returns to the home page. Closing a project
  // by hand steps back over it, so no extra step is left behind.
  function langTo(k) { if (langLink) langLink.setAttribute('href', langBase + (k ? '#' + encodeURIComponent(k) : '')); }
  function ourStep() { try { return !!(window.history.state && window.history.state.n3); } catch (err) { return false; } }
  function setAddress(k, push) {
    var url = window.location.pathname + window.location.search + (k ? '#' + encodeURIComponent(k) : '');
    try {
      if (push) window.history.pushState({ n3: k }, '', url);
      else window.history.replaceState(k && ourStep() ? { n3: k } : null, '', url);
    } catch (err) {
      try { window.history.replaceState(null, '', url); } catch (err2) {}
    }
    langTo(k);
  }
  /** The project the address names, or null. */
  function projectInAddress() {
    var k = '';
    try { k = decodeURIComponent(window.location.hash.slice(1)); } catch (err) {}
    return k && Object.prototype.hasOwnProperty.call(worlds, k) ? k : null;
  }
  // Back, Forward or a changed #address: open or close to match, once any opening or closing is over.
  function followAddress() {
    if (S.addrT) { window.clearTimeout(S.addrT); S.addrT = 0; }
    var k = projectInAddress();
    if (k === S.goal) return;
    if (S.busy) { S.addrT = window.setTimeout(followAddress, 120); return; }
    if (S.pv) vClose();
    if (k) open(k, null, false, true);
    else close(true);
  }
  // ...and the moment it is over, before the visitor can choose anything else (a choice made in the
  // instant before the next retry would otherwise take the place of the step Back went to).
  function followWaiting() { if (S.addrT) followAddress(); }
  function updateDock(k) {
    var at = order.indexOf(k);
    var group = Math.floor(Math.max(0, at) / GROUP);
    order.forEach(function (id, i) {
      var m = minis[id];
      if (!m) return;
      var show = Math.floor(i / GROUP) === group;
      m.hidden = !show;
      m.classList.toggle('is-current', id === k);
      if (show) hydrate(m.querySelector('img'));
    });
  }

  // byAddress: the address already names k (Back, Forward, a reload), so it is left as it is.
  function open(k, origin, instant, byAddress) {
    k = String(k);
    if (S.busy || k === S.open) return;
    var w = Object.prototype.hasOwnProperty.call(worlds, k) ? worlds[k] : null;
    if (!w) return;
    var prev = S.open ? worlds[S.open] : null;
    var fromHome = !S.open;
    S.goal = k;
    if (S.idleT) { window.clearTimeout(S.idleT); S.idleT = 0; }
    if (S.coolT) { window.clearTimeout(S.coolT); S.coolT = 0; }
    S.hot = null; S.bl.t = 0;
    S.hotEls.forEach(function (el) { el.classList.remove('is-hot'); });
    S.hotEls = [];
    root.removeAttribute('data-hot'); root.removeAttribute('data-hold'); root.removeAttribute('data-tap');
    syncHint();
    if (fromHome) S.origin = (origin && origin.hasAttribute && origin.hasAttribute('data-tile')) ? origin : null;
    updateDock(k); // before measuring: the origin may be a dock button that was hidden
    S.z += 1;
    w.style.zIndex = String(20 + S.z);
    w.scrollTop = 0;
    filmStop(true);
    var playFilm = filmWanted(k);
    if (playFilm) w.setAttribute('data-filming', ''); // the page waits under the film
    skOpen(w);
    if (home) home.setAttribute('inert', ''); // out of reach of keyboard and screen readers while it is being covered
    var finish = function () {
      w.style.clipPath = 'none';
      if (prev && prev !== w) { prev.classList.remove('n3-open'); prev.style.clipPath = ''; }
      if (home) { home.style.visibility = 'hidden'; home.setAttribute('inert', ''); }
      S.open = k;
      S.busy = false;
      skGo(w);
      if (playFilm && S.goal === k) filmStart(w);
    };
    if (byAddress) langTo(k);
    else setAddress(k, fromHome);
    if (instant || reduced) {
      w.classList.add('n3-open');
      root.setAttribute('data-open', '1');
      finish();
      startSim(w);
      focusEl(closeBtn);
      return;
    }
    var m = metrics(origin);
    S.busy = true;
    w.style.clipPath = circle(m.r, m);
    w.classList.add('n3-open');
    startSim(w);
    if (fromHome && home) home.style.transformOrigin = m.x.toFixed(1) + 'px ' + m.y.toFixed(1) + 'px';
    root.setAttribute('data-open', '1');
    S.tr = {
      t0: null, dur: 950, from: m.r, to: cover(m) + 12, m: m, w: w, mode: 'open',
      color: w.getAttribute('data-bg') || INK, home: fromHome ? home : null,
      done: function () { finish(); focusEl(closeBtn); followWaiting(); }
    };
  }

  // byAddress: Back has already taken the address to the home page.
  function close(byAddress) {
    if (S.busy || !S.open) return;
    var k = S.open;
    S.goal = null;
    var w = worlds[k];
    filmStop(true);
    skStop();
    var dd = S.dotBy[k];
    // Go back to where the visitor came from if it is still on screen, else to the dot, else to the centre.
    var oel = null;
    if (S.origin && root.contains(S.origin) && !S.origin.hidden && deviceScreen() && deviceScreen().contains(S.origin)) oel = S.origin;
    else if (dd) oel = dd.el;
    var done = function () {
      if (w) { w.classList.remove('n3-open'); w.style.clipPath = ''; }
      if (home) home.style.transform = 'none';
      S.sim = null;
      S.dragB = null;
      S.open = null;
      S.busy = false;
      S.dirty = true;
      if (oel) focusEl(oel);
      setHot(null);
      followWaiting();
    };
    if (byAddress === true) langTo(null);
    // the step before is the home page (unless the tab's history was cut down to this one step)
    else if (ourStep() && window.history.length > 1) { langTo(null); try { window.history.back(); } catch (err) { setAddress(null); } }
    else setAddress(null);
    root.removeAttribute('data-open');
    if (home) { home.removeAttribute('inert'); home.style.visibility = 'visible'; home.style.transform = 'none'; }
    if (reduced || !w) { done(); return; }
    homes();
    var m = metrics(oel);
    if (home) home.style.transformOrigin = m.x.toFixed(1) + 'px ' + m.y.toFixed(1) + 'px';
    S.busy = true;
    S.dirty = true;
    S.tr = {
      t0: null, dur: 850, from: cover(m) + 12, to: m.r, m: m, w: w, mode: 'close',
      color: w.getAttribute('data-bg') || INK, home: home, done: done
    };
  }

  function stepW(dir) {
    if (!S.open || S.busy || order.length < 2) return;
    var i = order.indexOf(S.open);
    var next = order[(i + dir + order.length) % order.length];
    updateDock(next);
    open(next, minis[next], false);
  }

  // ---------------------------------------------------------------- how it was made: the sketchbook
  // A project with a drawing of how it was made (data-process; src/sketch.js draws it) plays it in
  // its sketchbook once the project has finished opening, from the start each time; its button plays
  // it again. The drawing is fetched only when its project opens. Visitors who asked for less motion
  // see the finished page and a button to watch it. ?sketch-speed=4 plays it faster (for the tests).
  var skSpeed = clamp(Number(new URLSearchParams(window.location.search).get('sketch-speed')) || 1, 0.25, 50);
  var skScenes = {}; // address -> the drawing, once fetched
  var SK = { w: null, fig: null, sk: null, gen: 0, t: 0, run: false, go: false };
  function skState(s) { if (SK.fig) SK.fig.setAttribute('data-state', s); }
  function skDraw() { try { SK.sk.render(SK.t); } catch (err) { SK.run = false; skState('error'); } }
  function skSize() {
    var box = SK.fig && SK.fig.querySelector('.n3-skbox');
    var side = box ? box.clientWidth : 0;
    if (SK.sk && side > 0) SK.sk.size(side, window.devicePixelRatio || 1);
  }
  function skStop() { if (SK.run) skState('stopped'); SK.gen += 1; SK.run = false; SK.go = false; SK.w = null; SK.fig = null; SK.sk = null; }
  function skPlay() { if (!SK.sk) return; SK.t = 0; SK.run = true; skState('playing'); skDraw(); }
  function skOpen(w) {
    skStop();
    var url = w.getAttribute('data-process');
    var fig = w.querySelector('[data-n3="sk"]');
    if (!url || !fig || typeof N3Sketch === 'undefined') return;
    var gen = SK.gen;
    SK.w = w; SK.fig = fig;
    var ready = function (scene) {
      if (gen !== SK.gen) return; // closed, or another project opened, before it came
      if (!w.n3sk) w.n3sk = N3Sketch.create(fig.querySelector('[data-n3="skc"]'), scene, { rtl: rtl });
      SK.sk = w.n3sk;
      skSize();
      if (reduced) {
        var b = fig.querySelector('[data-n3="skplay"]');
        if (b && b.getAttribute('data-watch')) { b.setAttribute('aria-label', b.getAttribute('data-watch')); b.setAttribute('title', b.getAttribute('data-watch')); }
        SK.t = SK.sk.duration; skDraw(); skState('done');
        return;
      }
      if (w.hasAttribute('data-filming') || (F.on && F.w === w)) { SK.t = SK.sk.duration; skDraw(); skState('done'); return; } // the film plays it; the box keeps the finished mark
      SK.t = 0; skDraw(); skState('ready');
      if (SK.go) skPlay();
    };
    if (skScenes[url]) { ready(skScenes[url]); return; }
    skState('loading');
    fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (scene) { skScenes[url] = scene; ready(scene); })
      .catch(function () { if (gen === SK.gen) skState('error'); });
  }
  // the project has finished opening
  function skGo(w) {
    if (SK.w !== w) return;
    SK.go = true;
    if (w.hasAttribute('data-filming')) return;
    if (SK.sk && !reduced && !SK.run) skPlay();
  }
  function skStep(dt) {
    if (!SK.sk || S.pv || document.hidden) return; // waits while a picture is open full size
    SK.t = Math.min(SK.sk.duration, SK.t + dt * skSpeed);
    skDraw();
    if (SK.t >= SK.sk.duration) { SK.run = false; skState('done'); }
  }
  qa('[data-n3="skplay"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var w = S.open ? worlds[S.open] : null;
      if (!w || !w.contains(b)) return;
      if (filmOn && filmHas(w)) { filmStart(w, true); return; }
      if (SK.fig && SK.fig.contains(b)) skPlay();
    });
  });
  window.addEventListener('resize', function () { if (SK.sk) { skSize(); skDraw(); } if (F.on) filmLayout(); });

  // ---------------------------------------------------------------- the film a project opens with
  // Like a reel: a logo's drawing plays full screen and ends on the finished mark; the sketches made on
  // the way (the drawing at its busiest moments, and any photographed process sheet) burst out from
  // behind it and cover the screen; then the finished pieces, and the mockups made from the logo, cut
  // in over them one by one. Then the film shrinks into the box at the top of the page, and the page
  // comes in. A project without a drawing starts at the pieces. It plays by itself the first time a
  // project is opened in a visit; the box's button plays it again. A tap on the right half goes on, on
  // the left half back (mirrored in Farsi), holding it pauses, Skip or Esc lands at once. Visitors who
  // asked for less motion step through it by hand. ?film=off turns it off (the box behaves as before),
  // ?film-speed=4 plays it faster (for the tests).
  var fParams = new URLSearchParams(window.location.search);
  var filmSpeed = clamp(Number(fParams.get('film-speed')) || 1, 0.25, 50);
  var filmOn = fParams.get('film') !== 'off';
  try { if (window.sessionStorage.getItem('n3-film') === 'off') filmOn = false; } catch (err) {}
  var filmEl = q('[data-n3="film"]');
  if (!filmEl) filmOn = false;
  if (!filmOn) root.setAttribute('data-nofilm', ''); // the boxes keep their drawings; a picture's box has nothing to play
  var fe = filmEl ? {
    pile: filmEl.querySelector('[data-n3="fpile"]'), stage: filmEl.querySelector('[data-n3="fstage"]'), cv: filmEl.querySelector('[data-n3="fcv"]'),
    card: filmEl.querySelector('[data-n3="fcard"]'), pic: filmEl.querySelector('[data-n3="fpic"]'), img: filmEl.querySelector('[data-n3="fimg"]'),
    chip: filmEl.querySelector('[data-n3="fchip"]'), bar: filmEl.querySelector('[data-n3="fbar"]'), live: filmEl.querySelector('[data-n3="flive"]'), skip: filmEl.querySelector('[data-n3="fskip"]')
  } : {};
  // the card a piece is shown on; each piece gets a copy of its own, and the pieces pile up
  var cardTpl = fe.card || null;
  if (cardTpl && cardTpl.parentNode) cardTpl.parentNode.removeChild(cardTpl);
  fe.card = fe.pic = fe.img = fe.chip = null;
  var PIECE = 0.9, BURST = 0.9; // seconds a piece stays; seconds the sketches take to come out
  var F = { on: false, w: null, scenes: [], i: 0, t: 0, held: false, manual: false, sk: null, gen: 0, sheets: [], landT: 0, down: null, holdT: 0, wait: 0, segs: [], cards: [] };
  function filmScenesOf(w) {
    var tpl = w.querySelector('template[data-n3="filmlist"]');
    var root2 = tpl ? (tpl.content || tpl) : null;
    return {
      pieces: root2 ? qa('img[data-fp]', root2) : [],
      photos: root2 ? qa('img[data-sheet]', root2) : []
    };
  }
  function filmHas(w) { return !!(w && (w.getAttribute('data-process') || filmScenesOf(w).pieces.length)); }
  function seenFilms() { try { return JSON.parse(window.sessionStorage.getItem('n3-film-seen') || '{}') || {}; } catch (err) { return {}; } }
  function markSeen(k) { try { var s = seenFilms(); s[k] = 1; window.sessionStorage.setItem('n3-film-seen', JSON.stringify(s)); } catch (err) {} }
  /** Whether opening project k plays its film by itself. */
  function filmWanted(k) { return filmOn && !reduced && filmHas(worlds[k]) && !seenFilms()[k]; }
  // fetches a drawing once, for the box and the film alike
  function sceneAt(url) {
    if (skScenes[url]) return Promise.resolve(skScenes[url]);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (scene) { skScenes[url] = scene; return scene; });
  }
  function fSide() { return Math.max(120, Math.min(filmEl.clientWidth * 0.9, filmEl.clientHeight * 0.82)); }
  function filmLayout() {
    var side = fSide();
    fe.stage.style.width = side + 'px'; fe.stage.style.height = side + 'px';
    if (F.sk) { F.sk.size(side, window.devicePixelRatio || 1); filmPaint(); }
    F.cards.forEach(layCard);
    placeSheets(F.scenes[F.i] && F.scenes[F.i].kind === 'burst' ? clamp(F.t / BURST, 0, 1) : (F.i > F.burstAt ? 1 : 0));
  }
  function filmStart(w, byHand) {
    if (!filmEl || !w) return;
    filmStop(true);
    var k = w.getAttribute('data-world');
    var list = filmScenesOf(w);
    var url = w.getAttribute('data-process');
    F.gen += 1;
    var gen = F.gen;
    F.on = true; F.w = w; F.i = 0; F.t = 0; F.held = false; F.manual = !!reduced; F.sk = null; F.sheets = []; F.landT = 0; F.wait = 0;
    F.scenes = [];
    if (url) { F.scenes.push({ kind: 'draw', d: 9.6 }); F.scenes.push({ kind: 'burst', d: BURST }); }
    F.burstAt = url ? 1 : -1;
    list.pieces.forEach(function (img) { F.scenes.push({ kind: 'piece', d: PIECE, src: img }); });
    markSeen(k);
    w.setAttribute('data-filming', '');
    root.setAttribute('data-film', '');
    filmEl.style.background = w.getAttribute('data-bg') || INK;
    filmEl.style.color = w.getAttribute('data-fg') || '#ffffff';
    filmEl.setAttribute('aria-label', w.getAttribute('data-film-aria') || '');
    filmEl.style.clipPath = '';
    filmEl.removeAttribute('data-landing');
    filmEl.toggleAttribute('data-manual', F.manual);
    filmEl.hidden = false;
    fe.pile.innerHTML = '';
    clearCards();
    fe.stage.hidden = !url;
    fe.stage.style.transform = '';
    // the progress: one stretch for the drawing and its sketches, one for each piece
    var nSegs = (url ? 1 : 0) + list.pieces.length;
    fe.bar.innerHTML = new Array(nSegs + 1).join('<i><b></b></i>');
    F.segs = qa('b', fe.bar);
    // the photographed process sheets join the sketches
    list.photos.forEach(function (ph) {
      var im = document.createElement('img');
      im.className = 'n3-fsheet'; im.alt = ''; im.decoding = 'async';
      im.setAttribute('sizes', '50vw');
      im.setAttribute('srcset', ph.getAttribute('data-srcset') || '');
      im.src = ph.getAttribute('data-src');
      F.sheets.push({ el: im, photo: true });
    });
    if (url) {
      sceneAt(url).then(function (scene) {
        if (gen !== F.gen) return;
        F.sk = N3Sketch.create(fe.cv, scene, { rtl: rtl });
        F.scenes[0].d = F.sk.duration;
        filmLayout();
        if (F.manual) { F.t = F.sk.duration; filmPaint(); }
        makeSheets(scene, gen);
      }).catch(function () {
        if (gen !== F.gen) return;
        // no drawing after all: straight to the pieces
        F.scenes = F.scenes.filter(function (s) { return s.kind === 'piece'; });
        F.burstAt = -1; fe.stage.hidden = true;
        if (F.segs.length > F.scenes.length) { fe.bar.removeChild(fe.bar.firstChild); F.segs = qa('b', fe.bar); }
        if (!F.scenes.length) filmLand(true); else filmGo(0);
      });
    }
    filmLayout();
    if (!F.scenes.length) { filmLand(true); return; }
    filmGo(0);
    focusEl(filmEl);
    void byHand;
  }
  // the sketches: the drawing at its busiest moments, drawn once into small canvases of their own
  function makeSheets(scene, gen) {
    var times = F.sk && F.sk.sheets ? F.sk.sheets() : [];
    var off = document.createElement('canvas');
    var sk2 = N3Sketch.create(off, scene, { rtl: rtl });
    var px = Math.min(720, Math.round(fSide() * Math.min(window.devicePixelRatio || 1, 2) * 0.6));
    sk2.size(px, 1);
    var made = times.slice(0, 6).map(function (t) {
      var c = document.createElement('canvas');
      c.width = px; c.height = px; c.className = 'n3-fsheet';
      return { el: c, t: t, sk: sk2 };
    });
    // draw them a few at a time while the drawing plays, so no frame takes all of it (flushSheets
    // draws whatever is left when they are needed)
    F.todo = made.slice();
    F.drawOne = function () {
      var m = F.todo.shift();
      if (!m) return false;
      try { sk2.render(m.t, true); m.el.getContext('2d').drawImage(off, 0, 0); } catch (err) {}
      return true;
    };
    var one = function () { if (gen === F.gen && F.drawOne && F.drawOne()) window.setTimeout(one, 60); };
    window.setTimeout(one, 200);
    F.sheets = made.map(function (m) { return { el: m.el }; }).concat(F.sheets);
  }
  function filmStop(quiet) {
    if (!F.on) return;
    F.gen += 1;
    F.on = false;
    if (F.holdT) { window.clearTimeout(F.holdT); F.holdT = 0; }
    if (F.w) F.w.removeAttribute('data-filming');
    root.removeAttribute('data-film');
    if (filmEl) { filmEl.hidden = true; filmEl.removeAttribute('data-landing'); filmEl.removeAttribute('data-held'); filmEl.style.clipPath = ''; filmEl.style.opacity = ''; }
    if (fe.pile) fe.pile.innerHTML = '';
    clearCards();
    F.sk = null; F.sheets = []; F.w = null; F.todo = []; F.drawOne = null; F.held = false; F.down = null;
    void quiet;
  }
  // the sketches' places when they cover the screen: a loose grid of tilted sheets, with the finished
  // page settling among them
  function sheetSpots(n) {
    var W = filmEl.clientWidth, H = filmEl.clientHeight;
    var sz = Math.max(W, H) * 0.46;
    var cols = Math.max(2, Math.ceil(W / (sz * 0.75))), rows = Math.max(2, Math.ceil(H / (sz * 0.75)));
    var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    var spots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        spots.push({
          x: (c + 0.5) * W / cols + (rnd() - 0.5) * sz * 0.24,
          y: (r + 0.5) * H / rows + (rnd() - 0.5) * sz * 0.24,
          a: (rnd() - 0.5) * 22, sz: sz * (0.92 + rnd() * 0.16), k: rnd()
        });
      }
    }
    void n;
    return spots;
  }
  function placeSheets(u) {
    if (!filmEl || !F.on) return;
    if (!F.sheets.length || u <= 0) { if (fe.pile) fe.pile.hidden = true; settleStage(0); return; }
    var spots = sheetSpots();
    if (!fe.pile.childNodes.length) {
      while (F.drawOne && F.drawOne()) {} // every sketch drawn before any is copied
      // fill every place, going round the sketches (never the same one twice in a row)
      spots.forEach(function (sp, j) {
        var src = F.sheets[j % F.sheets.length].el;
        var el = j < F.sheets.length ? src : src.cloneNode(true);
        if (el.tagName === 'CANVAS' && el !== src) el.getContext('2d').drawImage(src, 0, 0);
        el.classList.add('n3-fsheet');
        F.sheets[j % F.sheets.length].copies = (F.sheets[j % F.sheets.length].copies || []).concat([el]);
        fe.pile.appendChild(el);
      });
    }
    fe.pile.hidden = false;
    var W = filmEl.clientWidth, H = filmEl.clientHeight;
    var kids = fe.pile.childNodes;
    for (var j = 0; j < kids.length; j++) {
      var sp = spots[j % spots.length];
      var lag = Math.min(0.35, sp.k * 0.35); // each leaves a moment after the one before
      var v = reduced ? 1 : clamp((u - lag) / (1 - lag), 0, 1);
      var e2 = 1 - Math.pow(1 - v, 3);
      var x = W / 2 + (sp.x - W / 2) * e2, y = H / 2 + (sp.y - H / 2) * e2;
      var s = 0.55 + 0.45 * e2;
      kids[j].style.width = sp.sz + 'px';
      kids[j].style.transform = 'translate(' + (x - sp.sz / 2).toFixed(1) + 'px,' + (y - sp.sz / 2).toFixed(1) + 'px) rotate(' + (sp.a * e2).toFixed(2) + 'deg) scale(' + s.toFixed(3) + ')';
    }
    settleStage(u);
    filmEl.style.setProperty('--dim', (0.42 * clamp((u - 0.4) / 0.6, 0, 1)).toFixed(3));
  }
  function settleStage(u) {
    if (!fe.stage) return;
    var e2 = reduced ? (u > 0 ? 1 : 0) : 1 - Math.pow(1 - u, 3);
    fe.stage.style.transform = u > 0 ? 'rotate(' + (-3 * e2).toFixed(2) + 'deg) scale(' + (1 - 0.3 * e2).toFixed(3) + ')' : '';
    if (u <= 0) filmEl.style.setProperty('--dim', '0');
  }
  function filmPaint() {
    if (!F.sk) return;
    var s = F.scenes[F.i];
    try { F.sk.render(s && s.kind === 'draw' ? Math.min(F.t, F.sk.duration) : F.sk.duration); } catch (err) {}
  }
  // shows scene i from its start
  function filmGo(i) {
    if (!F.on) return;
    i = clamp(i, 0, F.scenes.length - 1);
    F.i = i; F.t = 0; F.wait = 0;
    var s = F.scenes[i];
    if (F.manual && s.kind === 'draw') F.t = F.sk ? F.sk.duration : 0;
    filmEl.setAttribute('data-scene', s.kind);
    filmEl.setAttribute('data-i', String(i));
    if (s.kind === 'draw') { placeSheets(0); filmPaint(); }
    else if (s.kind === 'burst') { filmPaint(); placeSheets(F.manual ? 1 : 0); }
    else { if (F.burstAt >= 0) { filmPaint(); placeSheets(1); } showPiece(s, i); }
    if (s.kind !== 'piece') { clearCards(); if (fe.live) fe.live.textContent = ''; }
    // preload the next piece
    var nx = F.scenes[i + 1];
    if (nx && nx.kind === 'piece') loadPiece(nx);
    if (s.kind !== 'piece' && F.scenes[i + 2] && F.scenes[i + 2].kind === 'piece') loadPiece(F.scenes[i + 2]);
    filmBar();
  }
  function loadPiece(s) {
    if (s.pre) return s.pre;
    var im = new Image();
    im.decoding = 'async';
    im.setAttribute('sizes', '(max-width: 700px) 72vw, 62vh');
    im.setAttribute('srcset', s.src.getAttribute('data-srcset') || '');
    im.src = s.src.getAttribute('data-src');
    s.pre = im;
    return im;
  }
  // The pieces pile up like prints dropped on the desk: each lands at a spot of its own, chosen away
  // from the one before, over the earlier ones, which stay in view. Only the top card carries the
  // names (data-n3) the page looks things up by; the cards under it keep theirs as data-n3r.
  function nameCard(el, on) {
    var from = on ? 'data-n3r' : 'data-n3', to = on ? 'data-n3' : 'data-n3r';
    [el].concat(Array.prototype.slice.call(el.querySelectorAll('[' + from + ']'))).forEach(function (x) {
      var v = x.getAttribute(from);
      if (v !== null) { x.setAttribute(to, v); x.removeAttribute(from); }
    });
    if (on) { fe.card = el; fe.pic = el.querySelector('[data-n3="fpic"]'); fe.img = el.querySelector('[data-n3="fimg"]'); fe.chip = el.querySelector('[data-n3="fchip"]'); }
  }
  /** Takes off the cards of scene `from` and later (all of them without it). */
  function clearCards(from) {
    F.cards = F.cards.filter(function (c) {
      if (from !== undefined && c.idx < from) return true;
      if (c.el.parentNode) c.el.parentNode.removeChild(c.el);
      return false;
    });
    var top = F.cards[F.cards.length - 1];
    if (top) nameCard(top.el, true); else fe.card = fe.pic = fe.img = fe.chip = null;
  }
  // where a card's centre may go: clear of the bar and buttons at the top and the dock at the bottom
  function cardRoom(c) {
    var W = filmEl.clientWidth, H = filmEl.clientHeight;
    var cw = c.el.offsetWidth, ch = c.el.offsetHeight;
    var rx = Math.max(0, (W - cw) / 2 - 14);
    var y0 = 70 + ch / 2 - H / 2, y1 = H / 2 - Math.min(104, H * 0.13) - ch / 2;
    if (y0 > y1) y0 = y1 = (y0 + y1) / 2;
    return { rx: rx, y0: y0, y1: y1 };
  }
  function cardAt(c, fx, fy) { var r = cardRoom(c); return [fx * r.rx, r.y0 + (fy + 1) / 2 * (r.y1 - r.y0)]; }
  // a card's size comes from its picture's own, so it is known before the picture arrives (the same
  // limits as .n3-fimg in styles.css)
  function sizeCard(c) {
    var W = filmEl.clientWidth, H = filmEl.clientHeight;
    var mw = Math.min(W * 0.72, 860), mh = c.tall ? Math.min(H * 0.64, 700) : Math.min(H * 0.6, 660);
    var k = Math.min(mw / c.w, mh / c.h);
    var img = c.el.querySelector('img');
    img.style.width = Math.round(c.w * k) + 'px'; img.style.height = Math.round(c.h * k) + 'px';
  }
  function layCard(c) {
    sizeCard(c);
    var p = cardAt(c, c.fx, c.fy);
    c.el.style.setProperty('--fx', p[0].toFixed(1) + 'px');
    c.el.style.setProperty('--fy', p[1].toFixed(1) + 'px');
    c.el.style.setProperty('--fa', c.a.toFixed(2) + 'deg');
  }
  function placeCard(c, prev) {
    var best = null, far = -1;
    for (var n = 0; n < (prev ? 10 : 1); n++) {
      var fx = Math.random() * 2 - 1, fy = Math.random() * 2 - 1;
      var p = cardAt(c, fx, fy), d = prev ? Math.hypot(p[0] - prev[0], p[1] - prev[1]) : 0;
      if (d > far) { far = d; best = [fx, fy]; }
    }
    c.fx = best[0]; c.fy = best[1];
    c.a = (Math.random() * 2 - 1) * 5;
    layCard(c);
  }
  function showPiece(s, idx) {
    var im = loadPiece(s);
    var src = s.src;
    clearCards(idx + 1); // going back takes the later ones off
    var top = F.cards[F.cards.length - 1];
    if (top && top.idx === idx) { nameCard(top.el, true); }
    else {
      if (!cardTpl) return;
      if (top) nameCard(top.el, false);
      var el = cardTpl.cloneNode(true);
      var c = { el: el, idx: idx, w: Number(src.getAttribute('data-w')) || 800, h: Number(src.getAttribute('data-h')) || 800, tall: src.hasAttribute('data-tall') };
      nameCard(el, true);
      fe.img.setAttribute('sizes', im.getAttribute('sizes'));
      fe.img.setAttribute('srcset', im.getAttribute('srcset'));
      fe.img.src = im.src;
      fe.img.width = Number(src.getAttribute('data-w')) || 800;
      fe.img.height = Number(src.getAttribute('data-h')) || 800;
      fe.pic.classList.toggle('is-tall', src.hasAttribute('data-tall'));
      fe.chip.hidden = !src.hasAttribute('data-mock');
      el.setAttribute('data-on', '');
      filmEl.insertBefore(el, fe.bar);
      F.cards.push(c);
      sizeCard(c);
      if (F.cards.length > 8) { var old = F.cards.shift(); if (old.el.parentNode) old.el.parentNode.removeChild(old.el); }
      placeCard(c, top ? cardAt(top, top.fx, top.fy) : null);
      void el.offsetWidth; // start its arrival
      el.setAttribute('data-cut', '');
    }
    if (fe.live) fe.live.textContent = src.getAttribute('data-alt') || ''; // a mockup's alt says it is one
  }  function filmBar() {
    var seg = F.burstAt >= 0 ? (F.i <= F.burstAt ? 0 : F.i - F.burstAt) : F.i;
    var s = F.scenes[F.i];
    var frac;
    if (!s) frac = 1;
    else if (F.burstAt >= 0 && F.i <= F.burstAt) {
      var total = F.scenes[0].d + F.scenes[1].d;
      frac = ((F.i === 1 ? F.scenes[0].d : 0) + F.t) / total;
    } else frac = F.t / s.d;
    for (var j = 0; j < F.segs.length; j++) F.segs[j].style.width = (j < seg ? 100 : j === seg ? clamp(frac, 0, 1) * 100 : 0).toFixed(1) + '%';
  }
  function filmNext(dir) {
    if (!F.on || F.landT) return;
    var i = F.i;
    // the drawing and its sketches count as one stretch
    if (dir > 0) { if (i === 0 && F.burstAt === 1) i = 1; i += 1; }
    else { i -= 1; if (i === F.burstAt) i = 0; }
    if (i >= F.scenes.length) { filmLand(); return; }
    filmGo(Math.max(0, i));
  }
  function filmStep(dt) {
    if (!F.on) return;
    if (F.landT) { stepLand(); return; }
    if (F.held || F.manual || document.hidden) return;
    var s = F.scenes[F.i];
    if (!s) return;
    if (s.kind === 'draw' && !F.sk) return; // waits for its drawing
    if (s.kind === 'piece' && s.pre && !s.pre.complete && F.wait < 1.5) { F.wait += dt; return; } // waits for its picture (a little)
    F.t += dt * filmSpeed;
    if (s.kind === 'draw') filmPaint();
    else if (s.kind === 'burst') placeSheets(clamp(F.t / s.d, 0, 1));
    if (F.t >= s.d) {
      if (F.i + 1 >= F.scenes.length) { filmLand(); return; }
      filmGo(F.i + 1);
      return;
    }
    filmBar();
  }
  // lands in the box at the top of the page; then the page comes in
  function filmLand(now) {
    if (!F.on || F.landT) return;
    var w = F.w;
    var box = w && w.querySelector('.n3-skbox');
    if (now || reduced || !box) { filmDone(); return; }
    w.removeAttribute('data-filming'); // the box (and the page) start coming in under it
    var r = box.getBoundingClientRect(), fr = filmEl.getBoundingClientRect();
    var top = r.top - fr.top, left = r.left - fr.left;
    F.landT = performance.now();
    F.land = { top: top, left: left, right: fr.width - (left + r.width), bottom: fr.height - (top + r.height) };
    filmEl.setAttribute('data-landing', '');
    stepLand();
  }
  function stepLand() {
    var u = clamp((performance.now() - F.landT) / (650 / Math.min(filmSpeed, 4)), 0, 1);
    var e2 = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    var L = F.land;
    filmEl.style.clipPath = 'inset(' + (L.top * e2).toFixed(1) + 'px ' + (L.right * e2).toFixed(1) + 'px ' + (L.bottom * e2).toFixed(1) + 'px ' + (L.left * e2).toFixed(1) + 'px round ' + (10 * e2).toFixed(1) + 'px)';
    filmEl.style.opacity = String(1 - Math.max(0, (u - 0.6) / 0.4));
    if (u >= 1) filmDone();
  }
  function filmDone() {
    var w = F.w;
    filmStop(true);
    if (filmEl) filmEl.style.opacity = '';
    if (w && S.open === w.getAttribute('data-world')) focusEl(closeBtn);
  }
  if (filmEl) {
    on(fe.skip, 'click', function (e) { e.stopPropagation(); filmLand(); });
    on(filmEl, 'pointerdown', function (e) {
      if (!F.on || F.landT || e.target === fe.skip || (e.button !== undefined && e.button > 0)) return;
      F.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
      try { filmEl.setPointerCapture(e.pointerId); } catch (err) {} // a hold let go outside the film still ends
      if (F.holdT) window.clearTimeout(F.holdT);
      F.holdT = window.setTimeout(function () { F.holdT = 0; if (F.down) { F.held = true; filmEl.setAttribute('data-held', ''); } }, 220);
    });
    var lift = function (e, cancel) {
      if (!F.down || (e && e.pointerId !== F.down.id)) return;
      var d = F.down;
      F.down = null;
      if (F.holdT) { window.clearTimeout(F.holdT); F.holdT = 0; }
      if (F.held) { F.held = false; filmEl.removeAttribute('data-held'); return; }
      if (cancel || !e || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) return;
      var fr = filmEl.getBoundingClientRect();
      var right = e.clientX - fr.left > fr.width / 2;
      filmNext(right !== rtl ? 1 : -1);
    };
    on(filmEl, 'pointerup', function (e) { lift(e, false); });
    on(filmEl, 'pointercancel', function (e) { lift(e, true); });
    on(filmEl, 'contextmenu', function (e) { if (F.on) e.preventDefault(); });
  }

  // ---------------------------------------------------------------- bubbles: the pictures inside a world
  function startSim(w) {
    S.sim = null;
    if (!w) return;
    var logo = w.querySelector('.n3-logo img');
    if (logo) hydrate(logo);
    var boxPic = w.querySelector('.n3-skimg');
    if (boxPic) hydrate(boxPic);
    var box = w.querySelector('[data-n3="bub"]');
    if (!box) return;
    var all = qa('[data-b]', box);
    var bw = box.clientWidth, bh = box.clientHeight;
    if (!all.length || !bw || !bh) return;
    // Too many circles would shrink below a comfortable size: show a first batch, the last one says how many more.
    var limit = S.W < 700 ? 8 : 12;
    var els = all;
    if (all.length > limit) {
      els = all.slice(0, limit);
      all.forEach(function (el, i) { el.hidden = i >= limit; el.removeAttribute('data-more'); });
      els[limit - 1].setAttribute('data-more', '+' + num(all.length - limit + 1));
    }
    var n = els.length;
    var fs = [1, 0.8, 0.9, 0.72, 0.86, 0.7, 0.78, 0.74], sum = 0, i;
    for (i = 0; i < n; i++) sum += fs[i % fs.length] * fs[i % fs.length];
    var R0 = Math.sqrt(0.36 * bw * bh / (Math.PI * sum));
    var capR = Math.min(bw, bh) * 0.36, bodies = [];
    for (i = 0; i < n; i++) {
      var r = Math.max(40, Math.min(capR, R0 * fs[i % fs.length]));
      var b = { el: els[i], r: r, x: bw / 2 + Math.cos(i * 2.4) * bw * 0.22, y: bh / 2 + Math.sin(i * 2.4) * bh * 0.22, vx: 0, vy: 0, ph: i * 1.7, drag: false, moved: 0 };
      els[i].style.width = (2 * r).toFixed(1) + 'px';
      els[i].style.height = (2 * r).toFixed(1) + 'px';
      var img = els[i].querySelector('img');
      if (img && !img.getAttribute('data-done')) { img.sizes = Math.round(2 * r) + 'px'; hydrate(img); }
      bodies.push(b);
    }
    S.sim = { box: box, bw: bw, bh: bh, bodies: bodies };
    for (i = 0; i < 40; i++) relax(S.sim);
    place(S.sim);
  }
  function relax(sim) {
    var bs = sim.bodies, n = bs.length, i, j;
    for (i = 0; i < n; i++) {
      for (j = i + 1; j < n; j++) {
        var a = bs[i], b = bs[j];
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        var over = a.r + b.r + 12 - d;
        if (over > 0) {
          var ux = dx / d, uy = dy / d, ha = a.drag ? 0 : (b.drag ? 1 : 0.5), hb = b.drag ? 0 : (a.drag ? 1 : 0.5);
          a.x -= ux * over * ha; a.y -= uy * over * ha;
          b.x += ux * over * hb; b.y += uy * over * hb;
          var rv = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rv < 0) { a.vx += ux * rv * 0.5; a.vy += uy * rv * 0.5; b.vx -= ux * rv * 0.5; b.vy -= uy * rv * 0.5; }
        }
      }
    }
    for (i = 0; i < n; i++) {
      var o = bs[i];
      if (o.drag) continue;
      if (o.x < o.r) { o.x = o.r; o.vx = Math.abs(o.vx) * 0.5; }
      if (o.x > sim.bw - o.r) { o.x = sim.bw - o.r; o.vx = -Math.abs(o.vx) * 0.5; }
      if (o.y < o.r) { o.y = o.r; o.vy = Math.abs(o.vy) * 0.5; }
      if (o.y > sim.bh - o.r) { o.y = sim.bh - o.r; o.vy = -Math.abs(o.vy) * 0.5; }
    }
  }
  function place(sim) {
    for (var i = 0; i < sim.bodies.length; i++) {
      var b = sim.bodies[i];
      b.el.style.transform = 'translate3d(' + (b.x - b.r).toFixed(1) + 'px,' + (b.y - b.r).toFixed(1) + 'px,0)';
    }
  }
  function boxPoint(sim, cx, cy) {
    var br = sim.box.getBoundingClientRect();
    var s = br.width / (sim.box.offsetWidth || br.width) || 1;
    return { x: (cx - br.left) / s, y: (cy - br.top) / s };
  }
  function stepSim(dt, t) {
    var sim = S.sim, bs = sim.bodies, n = bs.length, cx = sim.bw / 2, cy = sim.bh / 2;
    var drift = reduced ? 0 : 16;
    for (var i = 0; i < n; i++) {
      var b = bs[i];
      if (b.drag) continue;
      var ax = (cx - b.x) * 0.9 + Math.cos(t * 0.0006 + b.ph) * drift;
      var ay = (cy - b.y) * 0.9 + Math.sin(t * 0.0007 + b.ph * 1.7) * drift;
      b.vx += ax * dt; b.vy += ay * dt;
      var damp = Math.max(0, 1 - 1.8 * dt);
      b.vx *= damp; b.vy *= damp;
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    relax(sim);
    place(sim);
  }
  function bodyOf(el) {
    var sim = S.sim;
    if (!sim) return null;
    for (var i = 0; i < sim.bodies.length; i++) if (sim.bodies[i].el === el) return sim.bodies[i];
    return null;
  }
  function bDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var b = bodyOf(e.currentTarget);
    if (!b || S.busy) return;
    var p = boxPoint(S.sim, e.clientX, e.clientY);
    b.drag = true; b.moved = 0; b.gx = p.x - b.x; b.gy = p.y - b.y; b.vx = 0; b.vy = 0; b.lt = performance.now();
    S.dragB = b;
    e.currentTarget.style.cursor = 'grabbing';
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function bMove(e) {
    var b = S.dragB;
    if (!b || !b.drag || !S.sim) return;
    var p = boxPoint(S.sim, e.clientX, e.clientY);
    var nx = p.x - b.gx, ny = p.y - b.gy, now = performance.now();
    var dtt = Math.max(0.008, (now - b.lt) / 1000);
    b.vx = 0.6 * b.vx + 0.4 * ((nx - b.x) / dtt); b.vy = 0.6 * b.vy + 0.4 * ((ny - b.y) / dtt);
    b.moved += Math.abs(nx - b.x) + Math.abs(ny - b.y);
    b.x = nx; b.y = ny; b.lt = now;
  }
  function bUp(e) {
    var b = S.dragB;
    if (!b) return;
    b.drag = false;
    S.dragB = null;
    b.vx = clamp(b.vx, -1400, 1400); b.vy = clamp(b.vy, -1400, 1400);
    if (b.moved > 6) S.suppress = performance.now() + 350;
    e.currentTarget.style.cursor = '';
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
  }

  // ---------------------------------------------------------------- one piece, full size
  function setPiece(i) {
    var pv = S.pv, img = pv.list[i].querySelector('img');
    if (!img || !vimg) return;
    pv.idx = i;
    var logo = img.classList.contains('n3-lt');
    var set = img.getAttribute('data-fullset');
    if (set) vimg.srcset = set; else vimg.removeAttribute('srcset');
    var full = img.getAttribute('data-full') || img.getAttribute('data-src');
    if (full) vimg.src = full;
    vimg.alt = img.getAttribute('alt') || '';
    var w = img.getAttribute('data-w'), h = img.getAttribute('data-h');
    if (w && h) { vimg.width = +w; vimg.height = +h; }
    vimg.style.backgroundColor = logo ? '#ffffff' : 'transparent';
    vimg.style.padding = logo ? '28px' : '0px';
    if (vcap) vcap.textContent = img.getAttribute('alt') || '';
    if (vcount) vcount.textContent = num(i + 1) + ' / ' + num(pv.list.length);
  }
  function openPiece(el) {
    if (!S.open || S.busy || S.pv) return;
    var w = worlds[S.open];
    if (!w || !view) return;
    var list = qa('[data-b]', w);
    var seq = ++S.vSeq;
    S.pv = { list: list, idx: 0, world: w };
    w.setAttribute('inert', ''); // the project behind the picture is out of reach while it is open
    setPiece(parseInt(el.getAttribute('data-b'), 10) || 0);
    view.style.backgroundColor = w.getAttribute('data-bg') || INK;
    view.style.color = w.getAttribute('data-fg') || '#ffffff';
    root.setAttribute('data-view', '1');
    if (reduced) { view.style.clipPath = 'none'; view.classList.add('n3-open'); focusEl(vcloseBtn); return; }
    var m = metrics(el);
    view.style.transition = 'none';
    view.style.clipPath = circle(m.r, m);
    view.classList.add('n3-open');
    void view.offsetWidth;
    view.style.transition = 'clip-path .6s cubic-bezier(.7,0,.2,1)';
    view.style.clipPath = circle(cover(m), m);
    window.setTimeout(function () { if (S.pv && seq === S.vSeq) { view.style.transition = 'none'; view.style.clipPath = 'none'; focusEl(vcloseBtn); } }, 640);
  }
  function vStep(dir) {
    var pv = S.pv;
    if (!pv) return;
    var n = pv.list.length, i = (pv.idx + dir + n) % n;
    if (!vimg || reduced) { setPiece(i); return; }
    var seq = S.vSeq;
    vimg.style.opacity = '0';
    window.setTimeout(function () { if (S.pv && seq === S.vSeq) setPiece(i); vimg.style.opacity = '1'; }, 160);
  }
  function vClose() {
    var pv = S.pv;
    if (!pv || !view) return;
    var el = pv.list[pv.idx];
    if (el.hidden) el = pv.list[0]; // a piece beyond the shown bubbles: return to the first
    S.pv = null;
    var seq = ++S.vSeq;
    if (pv.world) pv.world.removeAttribute('inert');
    root.removeAttribute('data-view');
    // If another picture was opened while this one was closing, leave the viewer to it.
    var done = function () { if (seq !== S.vSeq) return; view.classList.remove('n3-open'); view.style.transition = 'none'; view.style.clipPath = ''; focusEl(el); };
    if (reduced) { done(); return; }
    var m = metrics(el);
    view.style.transition = 'none';
    view.style.clipPath = circle(cover(m), m);
    void view.offsetWidth;
    view.style.transition = 'clip-path .5s cubic-bezier(.7,0,.2,1)';
    view.style.clipPath = circle(m.r, m);
    window.setTimeout(done, 520);
  }

  // ---------------------------------------------------------------- wiring
  function on(el, type, fn, opts) { if (el) el.addEventListener(type, fn, opts || false); }

  S.tabAt = -1e9;
  on(document, 'keydown', function (e) { S.keyAt = performance.now(); if (e.key === 'Tab') S.tabAt = S.keyAt; }, true);
  on(document, 'pointerdown', onTapAway, { capture: true, passive: true });
  on(document, 'pointerup', onTapAway, { capture: true, passive: true });
  on(document, 'pointercancel', onTapAway, { capture: true, passive: true });
  qa('[data-dot]').forEach(function (el) {
    var d = { el: el, k: el.getAttribute('data-k'), color: el.getAttribute('data-c') || INK, hx: 0, hy: 0, ox: 0, oy: 0, vx: 0, vy: 0, r: 0 };
    S.dots.push(d); S.dotBy[d.k] = d;
    on(el, 'click', function () {
      if (performance.now() < S.pressUntil) return;
      // a finger's first tap expands the dot ("coming soon" dots keep their short peek)
      var finger = tappedHere(d);
      if (finger && d.k.indexOf('soon-') !== 0 && !(S.hot === d.k && !root.hasAttribute('data-hold'))) {
        autoStop();
        tapHot(d.k);
        return;
      }
      if (finger && S.hot === d.k && root.hasAttribute('data-tap')) S.hintOff = true; // the second tap found
      activate(d.k);
    });
    // Only a visitor moving through the page with the Tab key: focus the page hands back (closing
    // a project) or the window regains (switching back to this tab) leaves the page where it is.
    on(el, 'focus', function () { if (performance.now() - S.tabAt < 500) bringBack(d); });
    on(el, 'pointerenter', onEnter);
    // A finger "leaves" the dot as it lifts; only a mouse leaving ends the hover.
    on(el, 'pointerleave', function (e) { if (e.pointerType === 'mouse') cool(); });
    on(el, 'pointerdown', pressStart);
    on(el, 'pointermove', pressMove);
    on(el, 'pointerup', pressEnd);
    on(el, 'pointercancel', function (e) { d.tapAt = 0; pressEnd(e); });
    // once a finger has held a dot, moving it drags the dot instead of scrolling the page
    on(el, 'touchmove', function (e) { if (S.press && S.press.fired && e.cancelable) e.preventDefault(); }, { passive: false });
    on(el, 'dragstart', function (e) { e.preventDefault(); });
    // no copy/share menu or text selection while a finger is held on a dot
    on(el, 'contextmenu', function (e) { if (S.press || performance.now() < S.pressUntil) e.preventDefault(); });
    on(el, 'focus', onFocus);
    // only its own preview: a finger on another dot moves the focus there as it lifts, after that
    // dot has already expanded
    on(el, 'blur', function (e) { if (S.hot === d.k && !(hint && e.relatedTarget && hint.contains(e.relatedTarget))) cool(); });
  });
  qa('.n3-it').forEach(function (el) {
    on(el, 'click', function () { activate(el.getAttribute('data-k')); });
    on(el, 'pointerenter', onEnter);
    on(el, 'pointerleave', cool);
    on(el, 'focus', onFocus);
    on(el, 'blur', cool);
  });
  qa('.n3-tile').forEach(function (el) { on(el, 'click', function () { open(el.getAttribute('data-k'), el, false); }); });
  qa('[data-mini]').forEach(function (el) { on(el, 'click', function () { open(el.getAttribute('data-k'), el, false); }); });
  qa('[data-pg]').forEach(function (el) { on(el, 'click', function () { setPage(S.page + parseInt(el.getAttribute('data-pg'), 10)); }); });
  if (catChips) qa('.n3-cat', catChips).forEach(function (el) { on(el, 'click', function () { applyCat(el.getAttribute('data-cat')); }); });
  if (catSel) {
    catSel.value = ''; // a browser may bring back the last choice on reload; the page starts with All
    on(catSel, 'change', function () { applyCat(catSel.value); });
  }
  qa('[data-b]').forEach(function (el) {
    on(el, 'pointerdown', bDown);
    on(el, 'pointermove', bMove);
    on(el, 'pointerup', bUp);
    on(el, 'pointercancel', bUp);
    on(el, 'click', function () { if (performance.now() < S.suppress) return; openPiece(el); });
  });
  on(q('[data-n3="toresume"]'), 'click', toResume);
  on(q('[data-n3="prevw"]'), 'click', function () { stepW(-1); });
  on(q('[data-n3="nextw"]'), 'click', function () { stepW(1); });
  on(closeBtn, 'click', function () { close(); });
  on(vcloseBtn, 'click', vClose);
  on(q('[data-n3="vprev"]'), 'click', function () { vStep(-1); });
  on(q('[data-n3="vnext"]'), 'click', function () { vStep(1); });
  on(home, 'scroll', onScroll, { passive: true });
  // after the browser has scrolled the focused circle into view, if it did
  [scr, scr2].forEach(function (s) { on(s, 'focusin', function () { window.requestAnimationFrame(toOpenScreen); }); });
  on(root, 'pointermove', function (e) {
    var p = loc(e);
    S.ptr.x = p.x; S.ptr.y = p.y; S.ptr.on = true; S.ptr.mouse = e.pointerType === 'mouse';
    S.dirty = true;
  });
  on(root, 'pointerleave', function () { S.ptr.on = false; S.dirty = true; });
  on(document, 'keydown', function (e) {
    if (F.on) {
      if (e.key === 'Escape') { filmLand(); e.preventDefault(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { filmNext((e.key === 'ArrowRight') !== rtl ? 1 : -1); e.preventDefault(); return; }
      if (e.key === ' ' && document.activeElement === filmEl) { F.held = !F.held; filmEl.toggleAttribute('data-held', F.held); e.preventDefault(); return; }
    }
    if (e.key === 'Escape') { if (S.pv) vClose(); else if (S.open) close(); return; }
    if (S.pv && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      var forward = (e.key === 'ArrowRight') !== rtl;
      vStep(forward ? 1 : -1);
      e.preventDefault();
    }
  });

  // ---------------------------------------------------------------- start
  var first = S.dots.length && S.dots[0].k.indexOf('soon-') !== 0 ? S.dots[0] : null;
  S.firstKey = first ? first.k : null;
  if (first) {
    S.hot = first.k; S.hotEls = [first.el];
    if (indexBy[first.k]) S.hotEls.push(indexBy[first.k]);
    S.bl.k = first.k; S.bl.color = first.color; S.bl.rad = 190; S.bl.t = 1;
    S.hbUntil = performance.now() + 3600; // its preview pops in about two seconds after load
  }
  autoStart();
  buildFlyers();
  resize();
  try { new ResizeObserver(resize).observe(root); } catch (err) { on(window, 'resize', resize); }
  setPage(0);

  // Single images further down (the portrait) load when they come within half a screen of the
  // view. The laptop lid is not watched here: the laptop section touches the view from the start,
  // so it is loaded with the table and the screen once the visitor starts scrolling (tilesNear).
  var farImages = qa('img[data-lazy]').filter(function (img) { return !track || !track.contains(img); });
  if ('IntersectionObserver' in window) {
    var lazy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { hydrate(en.target); lazy.unobserve(en.target); } });
    }, { root: home, rootMargin: '50% 0px' });
    farImages.forEach(function (img) { lazy.observe(img); });
  } else {
    farImages.forEach(hydrate);
  }
  // The phone shows its back as soon as it comes into view, before the screen pictures are near:
  // fetch that one picture once the page is quiet.
  on(window, 'load', function () { window.setTimeout(function () { idle(dressPhone, 3000); }, 1200); });
  // On devices with a mouse and a normal connection, warm the hover previews once the page is quiet.
  if (canHover && !saveData) {
    on(window, 'load', function () {
      window.setTimeout(function () { idle(function () { S.dots.forEach(function (d) { hydrate(d.el.querySelector('.n3-pv')); }); }, 4000); }, 2600);
    });
  }

  var tick = function (t) {
    window.requestAnimationFrame(tick);
    var dt = S.last ? Math.min(0.05, (t - S.last) / 1000) : 0.016;
    S.last = t;
    try { if (S.tr) stepTr(t); } catch (err) { finishBrokenTransition(); }
    try {
      if (!S.open || S.tr) stepHome(dt);
      // a caught dot still settling onto the line keeps up with its dot (unless a scroll is about to draw it anyway)
      if (S.rolling && !S.sraf && !S.open) dropDots(S.rollP);
      if (S.sim) stepSim(dt, t);
      if (SK.run) skStep(dt);
      if (F.on) filmStep(dt);
      if (S.hintOn) placeHint(); // the dot floats and the page scrolls: the tip keeps beside it
    } catch (err) {}
  };
  window.requestAnimationFrame(tick);

  // A link can point straight at a project (#its-id) or, for testing, at a scroll position (?scroll=0.5).
  var params = new URLSearchParams(window.location.search);
  var sc = params.get('scroll');
  if (sc !== null && home && track) {
    var v = sc === 'resume' ? 2 : Number(sc);
    if (v > 0) {
      home.scrollTop = v > 1 ? home.scrollHeight : track.offsetTop + openRun() * v;
      applyScroll();
    }
  }
  // A link from elsewhere keeps its one step, so Back returns to where the visitor came from, as
  // with any link (browsers skip a step a page adds before the visitor has touched it, so a home
  // page put behind it would not hold). A reload of a project opened here keeps the home page behind it.
  var wanted = projectInAddress();
  if (wanted) open(wanted, null, true, true);
  else if (window.location.hash === '#resume') toResume();
  on(window, 'popstate', followAddress);
})();

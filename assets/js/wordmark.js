// Site-name wordmark. On the homepage (data-wordmark-play) it loads as
// "vcent.in", rearranges into "Vincent" (the dot hops onto the i), then the
// n and t drop away and it stays "Vince". Every other page shows "Vince".
// Markup: <span class="wordmark" data-wordmark [data-wordmark-play]>Vince</span>
(function () {
  var root = document.querySelector('[data-wordmark]');
  if (!root || !root.animate) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!window.Promise) return;
  var A = ['v', 'c', 'e', 'n', 't', '.', 'i', 'n'];
  var B = ['V', 'ı', 'n', 'c', 'e', 'n', 't'];          // dotless ı: the dot lands on it
  // a/b: index in "vcent.in" / "Vincent"; gb: shape in "Vincent" if it changes.
  var actors = [
    { a: 0, b: 0, ga: 'v', gb: 'V' }, { a: 1, b: 3, ga: 'c' }, { a: 2, b: 4, ga: 'e' },
    { a: 3, b: 2, ga: 'n' }, { a: 4, b: 6, ga: 't' }, { a: 7, b: 5, ga: 'n' },
    { a: 6, b: 1, ga: 'i', gb: 'ı' }, { a: 5, b: null, ga: '.', dot: true }
  ];
  actors.forEach(function (o) { o.tail = o.b === 5 || o.b === 6; });  // the "nt" of Vincent

  var play = root.hasAttribute('data-wordmark-play') && !reduce;
  root.textContent = '';
  var ghost = document.createElement('span');
  ghost.className = 'wordmark-ghost';
  ghost.textContent = play ? 'vcent.in' : 'Vince';
  root.appendChild(ghost);
  actors.forEach(function (o) {
    var el = document.createElement('span');
    el.className = 'wordmark-letter' + (o.dot ? ' wordmark-dot' : '');
    el.setAttribute('aria-hidden', 'true');
    if (o.gb) {
      el.innerHTML = '<span class="wordmark-layer la">' + o.ga + '</span><span class="wordmark-layer lb" style="opacity:0">' +
        o.gb + '</span><span style="visibility:hidden">' + o.ga + '</span>';
    } else {
      el.textContent = o.ga;
    }
    root.appendChild(el);
    o.el = el;
  });
  root.classList.add('is-ready');

  var pos = null, state = play ? 'a' : 'c', busy = false, want = state, widths = {};
  var tf = function (p, lift) { return 'translate(' + p.x + 'px,' + (p.y - (lift || 0)) + 'px)'; };

  function measure(chars) {
    var m = document.createElement('span');
    m.className = 'wordmark-measure';
    m.innerHTML = chars.map(function (c) { return '<span>' + c + '</span>'; }).join('');
    root.appendChild(m);
    var l = m.getBoundingClientRect().left;
    var boxes = Array.prototype.map.call(m.children, function (s) { var r = s.getBoundingClientRect(); return { x: r.left - l, w: r.width }; });
    var w = m.getBoundingClientRect().width;
    m.remove();
    return { boxes: boxes, w: w };
  }

  // Where the i's own dot sits: draw "i", keep the ink above the dotless ı.
  function tittleX(font, fs, stemTop) {
    var c = document.createElement('canvas'), W = Math.ceil(fs * 1.5), base = Math.ceil(fs * 1.1), ox = Math.ceil(fs * 0.3);
    c.width = W; c.height = W;
    var g = c.getContext('2d');
    g.font = font; g.fillStyle = '#000'; g.fillText('i', ox, base);
    var d = g.getImageData(0, 0, W, W).data, limit = base - stemTop - fs * 0.02, lo = W, hi = -1;
    for (var y = 0; y < limit; y++) for (var x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 100) { if (x < lo) lo = x; if (x > hi) hi = x; }
    return hi < 0 ? null : (lo + hi + 1) / 2 - ox;
  }

  function layout() {
    var wa = measure(A), wb = measure(B);
    widths = { a: wa.w, b: wb.w, c: wb.boxes[4].x + wb.boxes[4].w };
    var cs = getComputedStyle(root), fs = parseFloat(cs.fontSize);
    var ctx = document.createElement('canvas').getContext('2d');
    ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + fs + 'px ' + cs.fontFamily;
    var mi = ctx.measureText('i'), mp = ctx.measureText('.'), md = ctx.measureText('ı');
    var ink = function (m) { return (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2; };
    var rise = mi.actualBoundingBoxAscent - mp.actualBoundingBoxAscent;
    var tx = tittleX(ctx.font, fs, md.actualBoundingBoxAscent);
    if (tx == null) tx = ink(md);
    pos = actors.map(function (o) {
      var pb = o.dot ? { x: wb.boxes[1].x + tx - ink(mp), y: -rise } : { x: wb.boxes[o.b].x, y: 0 };
      return { pa: { x: wa.boxes[o.a].x, y: 0 }, pb: pb, pc: pb };
    });
    show(state);
  }

  function show(s) {
    // The box takes the width of whichever word is showing (the widest while moving).
    ghost.style.width = (busy ? Math.max(widths.a, widths.b) : widths[s]) + 'px';
    actors.forEach(function (o, i) {
      o.el.style.transform = tf(pos[i]['p' + s]);
      o.el.style.opacity = o.tail && s === 'c' ? 0 : 1;
      if (o.gb) {
        o.el.querySelector('.la').style.opacity = s === 'a' ? 1 : 0;
        o.el.querySelector('.lb').style.opacity = s === 'a' ? 0 : 1;
      }
    });
  }

  function settle(to) {
    actors.forEach(function (o) {
      o.el.getAnimations().forEach(function (x) { x.cancel(); });
      o.el.querySelectorAll('.wordmark-layer').forEach(function (l) { l.getAnimations().forEach(function (x) { x.cancel(); }); });
    });
    state = to;
    show(state);
  }

  // vcent.in <-> Vincent
  function morph(to, speed) {
    var fs = parseFloat(getComputedStyle(root).fontSize), MOVE = 1300 * speed;
    return Promise.all(actors.map(function (o, i) {
      var from = to === 'b' ? pos[i].pa : pos[i].pb, dest = to === 'b' ? pos[i].pb : pos[i].pa;
      var lift = o.dot ? fs * 0.55 : Math.min(fs * 0.35, fs * 0.08 + Math.abs(dest.x - from.x) * 0.25);
      var mid = { x: (from.x + dest.x) / 2, y: Math.min(from.y, dest.y) };
      var delay = (o.dot ? (to === 'b' ? 260 : 0) : i * 55) * speed;
      var an = o.el.animate([{ transform: tf(from) }, { transform: tf(mid, lift), offset: 0.5 }, { transform: tf(dest) }],
        { duration: o.dot ? MOVE + 200 * speed : MOVE, delay: delay, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'both' });
      if (o.gb) {
        var la = o.el.querySelector('.la'), lb = o.el.querySelector('.lb');
        // The i drops its own dot early, so the hopping period can replace it.
        var t = o.ga === 'i'
          ? { duration: 220 * speed, delay: to === 'b' ? delay : delay + MOVE - 120 * speed, fill: 'both' }
          : { duration: 500 * speed, delay: delay + MOVE * 0.3, fill: 'both' };
        la.animate([{ opacity: to === 'b' ? 1 : 0 }, { opacity: to === 'b' ? 0 : 1 }], t);
        lb.animate([{ opacity: to === 'b' ? 0 : 1 }, { opacity: to === 'b' ? 1 : 0 }], t);
      }
      return an.finished;
    })).then(function () { settle(to); });
  }

  // Vincent <-> Vince: the t and n drop out, or fall back in.
  function trim(to, speed) {
    var fs = parseFloat(getComputedStyle(root).fontSize), drop = fs * 0.35;
    return Promise.all(actors.filter(function (o) { return o.tail; }).map(function (o) {
      var i = actors.indexOf(o), up = pos[i].pb, down = { x: up.x, y: up.y + drop };
      var order = o.b === 6 ? 0 : 1;   // t goes first, then n
      var k = to === 'c'
        ? [{ transform: tf(up), opacity: 1 }, { transform: tf(down), opacity: 0 }]
        : [{ transform: tf(down), opacity: 0 }, { transform: tf(up), opacity: 1 }];
      return o.el.animate(k, {
        duration: 520 * speed, delay: (to === 'c' ? order : 1 - order) * 140 * speed,
        easing: to === 'c' ? 'cubic-bezier(.5,0,.9,.6)' : 'cubic-bezier(.2,.7,.3,1)', fill: 'both'
      }).finished;
    })).then(function () { settle(to); });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // Head for the wanted end state ('a' vcent.in, 'c' Vince); if the wish
  // changes on the way, follow it once this leg is done.
  function go(to) {
    want = to;
    if (busy || state === to || !pos) return;
    if (reduce) { settle(to); return; }
    busy = true;
    show(state);
    var speed = 1, run;
    if (to === 'c') {
      run = morph('b', speed).then(function () { return wait(500 * speed); })
        .then(function () { return want === 'c' ? trim('c', speed) : null; });
    } else {
      run = (state === 'c' ? trim('b', speed).then(function () { return wait(150 * speed); }) : Promise.resolve())
        .then(function () { return morph('a', speed); });
    }
    run.then(function () { busy = false; show(state); if (want !== state) go(want); });
  }

  var ready = document.fonts ? document.fonts.ready : Promise.resolve();
  ready.then(function () {
    layout();
    root.classList.add('is-laid');
    if (play) setTimeout(function () { go('c'); }, 700);
  });
})();

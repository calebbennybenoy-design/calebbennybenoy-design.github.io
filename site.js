/* Caleb Benny Benoy portfolio: interactions for the static site (no framework). */
(function () {
  'use strict';
  var dataEl = document.getElementById('page-data');
  var D = dataEl ? JSON.parse(dataEl.textContent) : {};
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var PHONE = '(max-width: 640px)';
  var REDUCE = '(prefers-reduced-motion: reduce)';

  /* ---------- phones: lay fixed-width visuals out at desktop width and zoom them to fit ---------- */
  // Live UI mocks (.mk) reflow badly when squeezed, so they keep desktop proportions instead.
  var fits = [].map.call(document.querySelectorAll('.mk'), function (el) { return { el: el, w: 600 }; })
    .concat([].map.call(document.querySelectorAll('.fit[data-fit-w]'), function (el) { return { el: el, w: +el.getAttribute('data-fit-w') }; }));
  function fitAll() {
    var on = mq(PHONE);
    fits.forEach(function (f) {
      var el = f.el;
      el.style.zoom = ''; el.style.width = '';
      el.classList.toggle('is-fit', on);
      if (!on) return;
      var p = el.parentElement, cs = getComputedStyle(p);
      var avail = p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      el.style.width = f.w + 'px';
      el.style.zoom = Math.min(1, avail / f.w).toFixed(4);
    });
  }
  if (fits.length) {
    var fitRaf = null, lastW = window.innerWidth;
    fitAll();
    window.addEventListener('resize', function () {
      if (window.innerWidth === lastW) return; // ignore mobile toolbar show/hide
      lastW = window.innerWidth;
      if (!fitRaf) fitRaf = requestAnimationFrame(function () { fitRaf = null; fitAll(); });
    });
  }

  /* ---------- section menu + reading progress ---------- */
  var ids = D.ids || [];
  var tocLinks = [].slice.call(document.querySelectorAll('[data-toc]'));
  var track = document.querySelector('[data-track]');
  var prog = document.querySelector('[data-progress]');
  var raf = null;
  function measure() {
    raf = null;
    var vh = window.innerHeight || 800, line = vh * 0.32, active = 0, frac = 0;
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (!el) continue;
      var r = el.getBoundingClientRect();
      if (r.top <= line) {
        active = i;
        var next = i + 1 < ids.length ? document.getElementById(ids[i + 1]) : null;
        var end = next ? next.getBoundingClientRect().top : r.bottom;
        frac = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, end - r.top)));
      }
    }
    tocLinks.forEach(function (a, i) {
      a.style.color = i === active ? '#0A0A0A' : (i < active ? '#4F586B' : '#646D82');
      a.style.fontWeight = i === active ? '600' : '400';
      if (i === active) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (track && ids.length) track.style.height = (((active + frac) / ids.length) * 100).toFixed(1) + '%';
    if (prog) {
      var doc = document.scrollingElement || document.documentElement;
      var max = doc.scrollHeight - vh;
      prog.style.width = (max > 0 ? Math.min(1, Math.max(0, doc.scrollTop / max)) * 100 : 0) + '%';
    }
  }
  function onScroll() { if (!raf) raf = requestAnimationFrame(measure); }
  if (ids.length) {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    measure();
  }

  /* ---------- tabs (screenshot viewers, live UI versions, hierarchy roles) ---------- */
  var SC = D.scopes || {};
  var ON = { opacity: '1', border: '1.5px solid #5B3FD6', boxShadow: '0 10px 30px rgba(91,63,214,0.18)', background: '#FFFFFF', filter: 'none' };
  var OFF = { opacity: '0.32', border: '1.5px dashed rgba(10,30,80,0.22)', boxShadow: 'none', background: 'rgba(255,255,255,0.5)', filter: 'grayscale(1)' };
  function setTab(tid, idx) {
    [].forEach.call(document.querySelectorAll('[data-tab="' + tid + '"]'), function (b) {
      var on = +b.getAttribute('data-i') === idx;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.style.background = on ? '#0A0A0A' : 'rgba(0,0,0,0)';
      b.style.color = on ? '#FFFFFF' : '#4F586B';
    });
    [].forEach.call(document.querySelectorAll('[data-pane^="' + tid + ':"]'), function (p) {
      p.style.opacity = +p.getAttribute('data-pane').split(':')[1] === idx ? '1' : '0';
    });
    [].forEach.call(document.querySelectorAll('[data-ifpane^="' + tid + ':"]'), function (p) {
      p.hidden = +p.getAttribute('data-ifpane').split(':')[1] !== idx;
    });
    if (SC[tid]) {
      [].forEach.call(document.querySelectorAll('[data-scope^="' + tid + ':"]'), function (n) {
        var key = n.getAttribute('data-scope').split(':')[1];
        var s = (SC[tid][key] || []).indexOf(idx) >= 0 ? ON : OFF;
        for (var k in s) n.style[k] = s[k];
      });
    }
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-tab]');
    if (b) setTab(b.getAttribute('data-tab'), +b.getAttribute('data-i'));
  });

  /* ---------- before / after sliders ---------- */
  [].forEach.call(document.querySelectorAll('input[data-cmp]'), function (inp) {
    var id = inp.getAttribute('data-cmp');
    var clip = document.querySelector('[data-cmp-clip="' + id + '"]');
    var pos = document.querySelector('[data-cmp-pos="' + id + '"]');
    function upd() {
      var v = +inp.value;
      if (clip) clip.style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)';
      if (pos) pos.style.left = v + '%';
    }
    inp.addEventListener('input', upd); upd();

    // Touch: the range input is invisible, so drag anywhere on the image (horizontal drags only,
    // vertical swipes still scroll the page) or tap to jump. mobile.css sets touch-action: pan-y.
    var box = inp.parentElement, sx = 0, sy = 0, drag = false, down = false, hinted = false, anim = null;
    box.classList.add('cmp');
    function setAt(x) {
      var r = box.getBoundingClientRect();
      inp.value = Math.round(Math.min(1, Math.max(0, (x - r.left) / r.width)) * 100); upd();
    }
    box.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      down = true; drag = false; sx = e.clientX; sy = e.clientY; hinted = true;
      if (anim) { cancelAnimationFrame(anim); anim = null; }
    });
    box.addEventListener('pointermove', function (e) {
      if (!down) return;
      if (!drag && Math.abs(e.clientX - sx) > 6 && Math.abs(e.clientX - sx) > Math.abs(e.clientY - sy)) {
        drag = true; try { box.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (drag) { setAt(e.clientX); e.preventDefault(); }
    });
    box.addEventListener('pointerup', function (e) { if (down && !drag) setAt(e.clientX); down = drag = false; });
    box.addEventListener('pointercancel', function () { down = drag = false; });

    // On touch screens, nudge the handle once when the slider comes into view so it reads as draggable.
    if (!mq('(hover: hover)') && !mq(REDUCE) && typeof IntersectionObserver !== 'undefined') {
      var io = new IntersectionObserver(function (es) {
        if (hinted || !es[0].isIntersecting) return;
        hinted = true; io.disconnect();
        var t0 = null, keys = [50, 28, 72, 50], seg = 520;
        (function step(t) {
          if (t0 === null) t0 = t;
          var k = (t - t0) / seg, i = Math.floor(k);
          if (i >= keys.length - 1) { inp.value = 50; upd(); anim = null; return; }
          var f = k - i, e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
          inp.value = keys[i] + (keys[i + 1] - keys[i]) * e; upd();
          anim = requestAnimationFrame(step);
        })(performance.now());
      }, { threshold: 0.6 });
      io.observe(box);
    }
  });

  /* ---------- audio summary ---------- */
  var audio = document.querySelector('audio[data-audio]');
  if (audio) {
    var btn = document.querySelector('[data-audio-toggle]');
    var timeEl = document.querySelector('[data-audio-time]');
    var seekEl = document.querySelector('[data-audio-seek]');
    var bars = [].slice.call(document.querySelectorAll('[data-bar]'));
    var icPlay = document.querySelector('[data-if="paused"]');
    var icPause = document.querySelector('[data-if="playing"]');
    var dur = D.dur || 60;
    var fmt = function (s) { if (!isFinite(s) || s < 0) s = 0; var m = Math.floor(s / 60), x = Math.floor(s % 60); return m + ':' + (x < 10 ? '0' : '') + x; };
    function paint() {
      var t = audio.currentTime || 0, d = isFinite(audio.duration) ? audio.duration : dur;
      if (timeEl) timeEl.textContent = (t ? fmt(t) + ' / ' : '') + fmt(d);
      var pr = d ? Math.min(1, t / d) : 0;
      bars.forEach(function (b, i) { b.style.backgroundColor = (i / bars.length) < pr ? '#0061FF' : 'rgba(10,30,80,0.22)'; });
      var playing = !audio.paused && !audio.ended;
      if (icPlay) icPlay.hidden = playing;
      if (icPause) icPause.hidden = !playing;
      if (btn) btn.setAttribute('aria-label', playing ? 'Pause audio summary' : 'Play audio summary');
    }
    btn && btn.addEventListener('click', function () {
      if (audio.paused) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } else audio.pause();
    });
    ['timeupdate', 'loadedmetadata', 'play', 'pause', 'ended'].forEach(function (ev) { audio.addEventListener(ev, paint); });
    audio.addEventListener('ended', function () { audio.currentTime = 0; paint(); });
    seekEl && seekEl.addEventListener('click', function (e) {
      var d = isFinite(audio.duration) ? audio.duration : 0;
      if (!d) { audio.addEventListener('loadedmetadata', function once() { audio.removeEventListener('loadedmetadata', once); seekEl.click(); }); audio.load(); return; }
      var r = seekEl.getBoundingClientRect();
      audio.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * d; paint();
    });
    paint();
  }

  /* ---------- phone menu: close after choosing a link, or on Escape / outside tap ---------- */
  [].forEach.call(document.querySelectorAll('details.mnav'), function (d) {
    d.addEventListener('click', function (e) { if (e.target.closest('a')) d.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') d.open = false; });
    document.addEventListener('click', function (e) { if (d.open && !d.contains(e.target)) d.open = false; });
  });

  /* ---------- home cards: play the reel on hover; on phones and touch screens it loops on its own ---------- */
  [].forEach.call(document.querySelectorAll('video[data-reel]'), function (v) {
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = true;
    var card = v.closest('.cs');
    if (!card || mq(REDUCE)) return;
    if ((mq(PHONE) || !mq('(hover: hover)')) && typeof IntersectionObserver !== 'undefined') {
      // Autoplay on loop while on screen; pause off screen but keep the frame (no fade back to the poster).
      v.setAttribute('autoplay', '');
      new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { v.classList.add('is-on'); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else v.pause();
        });
      }, { threshold: 0.2 }).observe(v);
      return;
    }
    var t = null;
    function on() {
      clearTimeout(t);
      v.classList.add('is-on');
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    }
    function off() {
      v.classList.remove('is-on');
      clearTimeout(t);
      t = setTimeout(function () { v.pause(); try { v.currentTime = 0; } catch (e) {} }, 380);
    }
    card.addEventListener('mouseenter', on); card.addEventListener('mouseleave', off);
    card.addEventListener('focus', on); card.addEventListener('blur', off);
  });

  /* ---------- Arkhê panic alarm walkthrough (same timeline as the canvas component) ---------- */
  var pfStage = document.querySelector('[data-pf-stage]');
  if (pfStage && D.pf) (function () {
    var PF = D.pf, st = {}, timer = null, at = 0, tok = 0, userPaused = false;
    var reduce = mq('(prefers-reduced-motion: reduce)');
    var bound = [].slice.call(document.querySelectorAll('[data-pfb]')).map(function (el) {
      return { el: el, binds: JSON.parse(el.getAttribute('data-pfb')) };
    });
    var goBtns = [].slice.call(document.querySelectorAll('[data-pf-go]'));
    var toggle = document.querySelector('[data-pf-toggle]');
    function vals() {
      var ph = PF.ph[st.pfPh || 0], stage = ph.s, playing = !!st.pfPlaying, reset = !!st.pfReset;
      var manual = !!st.pfManual || !st.pfStarted, frozen = st.pfFrozen != null ? st.pfFrozen : 0, o = { playing: playing };
      for (var i = 0; i < 3; i++) {
        var w = '0%', tr = 'none';
        if (reset) w = '0%';
        else if (playing && !manual) {
          if (ph.reset) { w = '0%'; tr = 'width .3s ease'; }
          else if (i < stage) w = '100%';
          else if (i === stage) { w = '100%'; tr = 'width ' + PF.dur[stage] + 'ms linear'; }
        } else {
          if (i < stage) w = '100%';
          else if (i === stage) w = (manual ? (st.pfStarted || st.pfManual ? 100 : 0) : Math.round(frozen * 1000) / 10) + '%';
        }
        o['w' + i] = w; o['t' + i] = tr;
        o['o' + i] = i === stage ? '1' : '0';
        o['s' + i] = i === stage ? 'scale(1)' : 'scale(1.015)';
        o['p' + i] = i === stage ? 'true' : 'false';
        o['fg' + i] = i === stage ? '#0A0A0A' : '#646D82';
        o['r' + i] = playing && !manual && !reset && ph.rip === i;
      }
      var pos = PF.pos[ph.c] || PF.pos.start;
      o.cx = pos[0]; o.cy = pos[1];
      o.co = (manual || !ph.cur || reset) ? '0' : '1';
      o.cs = ph.press ? 'scale(0.84)' : 'scale(1)';
      o.ct = ph.snap ? 'opacity .35s ease' : 'left 1s cubic-bezier(.65,0,.35,1), top 1s cubic-bezier(.65,0,.35,1), opacity .35s ease, transform .16s ease';
      return o;
    }
    function render() {
      var o = vals();
      bound.forEach(function (b) {
        b.binds.forEach(function (pr) { if (pr[0].indexOf('transition') === 0) b.el.style.setProperty(pr[0], o[pr[1]]); });
        b.binds.forEach(function (pr) { if (pr[0].indexOf('transition') !== 0) b.el.style.setProperty(pr[0], o[pr[1]]); });
      });
      goBtns.forEach(function (b) { b.setAttribute('aria-pressed', o['p' + b.getAttribute('data-pf-go')]); });
      [].forEach.call(document.querySelectorAll('[data-pf-rip]'), function (x) { x.hidden = !o['r' + x.getAttribute('data-pf-rip')]; });
      [].forEach.call(document.querySelectorAll('[data-pf-if]'), function (x) { x.hidden = (x.getAttribute('data-pf-if') === 'playing') !== o.playing; });
      if (toggle) toggle.setAttribute('aria-label', o.playing ? 'Pause the panic alarm walkthrough' : 'Play the panic alarm walkthrough');
    }
    function set(p) { for (var k in p) st[k] = p[k]; render(); }
    function run(i) {
      clearTimeout(timer);
      at = Date.now();
      set({ pfPh: i, pfPlaying: true, pfStarted: true, pfManual: false, pfReset: false });
      var nx = (i + 1) % PF.ph.length;
      timer = setTimeout(function () { run(nx); }, (nx === 0 ? PF.loop : PF.ph[nx].t) - PF.ph[i].t);
    }
    function start(i) {
      clearTimeout(timer); timer = null;
      var my = ++tok;
      set({ pfReset: true, pfPlaying: true });
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        if (my !== tok || !st.pfPlaying) return;
        run(i);
      }); });
    }
    function stop() {
      if (!st.pfPlaying) return;
      var ph = PF.ph[st.pfPh || 0], s = ph.s;
      var f = Math.min(1, Math.max(0, (ph.t + (Date.now() - (at || Date.now())) - PF.start[s]) / PF.dur[s]));
      tok++; clearTimeout(timer); timer = null;
      set({ pfPlaying: false, pfFrozen: ph.reset ? 0 : f });
    }
    function resumeAt() { return PF.first[PF.ph[st.pfPh || 0].s]; }
    if (toggle) toggle.addEventListener('click', function () {
      if (st.pfPlaying) { userPaused = true; stop(); } else { userPaused = false; start(resumeAt()); }
    });
    goBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-pf-go');
        if (st.pfPlaying) start(PF.first[i]); else set({ pfPh: PF.first[i] + 1, pfManual: true, pfFrozen: 1 });
      });
    });
    function onVis(v) {
      if (v && !userPaused && !reduce) { if (!st.pfPlaying) start(resumeAt()); }
      else if (!v) stop();
    }
    if (typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver(function (es) { es.forEach(function (e) { onVis(e.isIntersecting); }); }, { threshold: 0.35 }).observe(pfStage);
    } else setTimeout(function () { onVis(true); }, 300);
    render();
  })();

  /* ---------- copy email ---------- */
  [].forEach.call(document.querySelectorAll('[data-copy-email]'), function (b) {
    var email = b.getAttribute('data-copy-email');
    var label = b.querySelector('[data-copy-label]');
    var timer;
    b.addEventListener('click', function () {
      try { if (navigator.clipboard) navigator.clipboard.writeText(email); } catch (e) {}
      if (label) { label.textContent = 'Email copied'; clearTimeout(timer); timer = setTimeout(function () { label.textContent = email; }, 2200); }
    });
  });
})();

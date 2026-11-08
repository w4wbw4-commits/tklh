/*
 * TKLH bridge for imported invitation templates.
 * Reads the invitation from the page hash (#tk=…), applies the customer's
 * text edits before the template script runs, hands guest replies to the
 * TKLH page around it, and powers tap-to-edit inside the builder.
 * The template's own markup, styles and motion are never changed.
 */
(function () {
  var W = window, D = document, H = D.documentElement;
  var ORIGIN = location.origin;
  var AR = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

  function decode(s) {
    try {
      var bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes)) || {};
    } catch (e) { return {}; }
  }
  var m = location.hash.match(/tk=([^&]+)/);
  var data = m ? decode(m[1]) : {};
  var mode = data.mode || 'demo';            // demo | edit | guest
  var texts = data.texts || {};
  var replace = (data.replace || []).filter(function (r) { return r && r.from && r.to && r.from !== r.to; });
  var editing = false;

  W.INVITE_CONFIG = { slug: data.slug || 'tklh', rsvp: data.rsvp !== false, lang: 'ar' };
  W.INVITE_NAMED_OPENING = false;
  W.TK_INVITE_URL = data.inviteUrl || '';

  /* runtime-built media paths -> TKLH CDN */
  W.TKA = function (p) {
    var k = String(p).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    return (W.__TKA && W.__TKA[k]) || p;
  };

  function post(msg) { if (W.parent !== W) W.parent.postMessage(msg, ORIGIN); }

  /* Arabic glyphs inside the template's Latin fonts: same family name, Arabic-only range */
  var AR_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFF';
  var FONTS = (data.arabicFonts || {});
  var added = {};
  function addArabicFaces() {
    if (!D.fonts || !W.FontFace || !FONTS.serif) return;
    var fams = {};
    D.fonts.forEach(function (f) { fams[f.family.replace(/["']/g, '')] = 1; });
    Object.keys(fams).forEach(function (fam) {
      if (added[fam] || /Amiri|Plex/i.test(fam)) return; added[fam] = 1;
      var sans = /sans|grotesk|jost|archivo|nunito|fredoka|geist|albert|dm ?sans|poiret|tenor|hanken|familjen|instrument sans/i.test(fam);
      var list = sans ? FONTS.sans : FONTS.serif;
      list.forEach(function (f) {
        try { var face = new FontFace(fam, 'url(' + f.url + ')', { style: f.style, weight: f.weight, unicodeRange: AR_RANGE }); D.fonts.add(face); } catch (e) {}
      });
    });
  }

  /* text replace for names / venue (whole word, keeps ALL CAPS) */
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function applyReplace(str) {
    replace.forEach(function (r) {
      var re = new RegExp('(^|[^\\p{L}])(' + esc(r.from) + ')(?=$|[^\\p{L}])', 'giu');
      str = str.replace(re, function (_, pre, hit) {
        var up = hit === hit.toUpperCase() && hit !== hit.toLowerCase() && hit.length > 1;
        return pre + (up ? r.to.toUpperCase() : r.to);
      });
    });
    return str;
  }
  /* names the template draws on canvas (tickets, names on film) */
  ['fillText', 'strokeText'].forEach(function (fn) {
    var P = W.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (!P || !P[fn]) return; var orig = P[fn];
    P[fn] = function (t) { var a = [].slice.call(arguments); if (typeof t === 'string' && replace.length) a[0] = applyReplace(t); return orig.apply(this, a); };
  });

  var parts = {};       // key -> { node, orig, el }
  var phs = {};         // key -> { el, orig }
  var stale = false;
  function collect() {
    D.querySelectorAll('[data-tk]').forEach(function (el) {
      var id = el.getAttribute('data-tk'), k = 0;
      if (parts[id + '.0'] || el.__tk) return; el.__tk = 1;
      el.childNodes.forEach(function (n) {
        if (n.nodeType === 3 && /[^\s]/.test(n.nodeValue)) { parts[id + '.' + k] = { node: n, orig: n.nodeValue, el: el }; k++; }
      });
    });
    D.querySelectorAll('[data-tk-ph]').forEach(function (el) {
      var key = 'ph.' + el.getAttribute('data-tk-ph');
      if (!phs[key]) phs[key] = { el: el, orig: el.getAttribute('placeholder') || '' };
    });
  }
  function wrapWs(orig, v) {
    var lead = orig.match(/^\s*/)[0], trail = orig.match(/\s*$/)[0];
    return lead + v.trim() + trail;
  }
  function valueFor(key, orig) {
    if (Object.prototype.hasOwnProperty.call(texts, key)) return wrapWs(orig, String(texts[key]));
    return applyReplace(orig);
  }
  function mark(el, v) {
    if (AR.test(v)) { el.setAttribute('dir', 'auto'); el.style.letterSpacing = '0'; el.style.fontVariantLigatures = 'normal'; }
  }
  function applyAll() {
    collect();
    Object.keys(parts).forEach(function (key) {
      var p = parts[key], v = valueFor(key, p.orig);
      if (!p.node.isConnected) { if (v !== p.orig) stale = true; return; }
      if (p.node.nodeValue !== v) p.node.nodeValue = v;
      written.set(p.node, v);
      mark(p.el, v);
    });
    Object.keys(phs).forEach(function (key) {
      var p = phs[key], v = valueFor(key, p.orig);
      p.el.setAttribute('placeholder', v);
      if (p.el.getAttribute('aria-label') === p.orig) p.el.setAttribute('aria-label', v);
    });
  }
  function fieldList() {
    var out = [];
    Object.keys(parts).forEach(function (key) { out.push({ key: key, orig: parts[key].orig.trim(), tag: parts[key].el.tagName.toLowerCase() }); });
    Object.keys(phs).forEach(function (key) { out.push({ key: key, orig: phs[key].orig, tag: 'placeholder' }); });
    return out;
  }

  /* event data for countdown / calendar / map / music */
  var TKB = W.TKB = {
    apply: function () { try { applyAll(); } catch (e) {} },
    event: function (EVENT) {
      var e = data.event || {};
      ['start', 'end', 'title', 'place', 'map'].forEach(function (k) { if (e[k]) EVENT[k] = e[k]; });
      if (e.music === false) EVENT.music = '';
      else if (typeof e.music === 'string' && e.music) EVENT.music = e.music;
    }
  };

  /* RSVP: same contract as the original page, answers go to TKLH */
  var pending = {}, seq = 0;
  W.submitInviteRsvp = function (response) {
    if (!W.INVITE_CONFIG.rsvp) return Promise.reject(new Error('RSVP unavailable'));
    var form = D.getElementById('form');
    if (form) {
      var values = new FormData(form);
      ['kid', 'drink', 'parts', 'trip'].forEach(function (name) {
        if (form.querySelector('[name="' + name + '"]')) response[name] = values.getAll(name).filter(function (v) { return typeof v === 'string' && v.trim(); });
      });
    }
    var err = D.getElementById('rsvpNetworkError'); if (err) err.remove();
    function fail(text) {
      err = D.createElement('p'); err.id = 'rsvpNetworkError'; err.setAttribute('role', 'alert');
      err.setAttribute('dir', 'auto'); err.style.cssText = 'margin-top:12px;color:inherit;font-weight:600';
      err.textContent = text; if (form) form.appendChild(err);
    }
    if (mode !== 'guest') return Promise.resolve();   // gallery / builder: reply is only shown, never saved
    var id = 'r' + (++seq), button = D.querySelector('#form [type=submit]');
    if (button) button.disabled = true;
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { delete pending[id]; done(false, 'تعذّر حفظ ردك، حاول مرة أخرى.'); }, 10000);
      function done(ok, text) {
        clearTimeout(t); if (button) button.disabled = false;
        if (ok) resolve(); else { fail(text || 'تعذّر حفظ ردك، حاول مرة أخرى.'); reject(new Error('rsvp')); }
      }
      pending[id] = done;
      post({ type: 'tk-rsvp', id: id, response: response });
    });
  };

  W.addEventListener('message', function (e) {
    if (e.origin !== ORIGIN || e.source !== W.parent) return;
    var d = e.data || {};
    if (d.type === 'tk-rsvp-result' && pending[d.id]) { var f = pending[d.id]; delete pending[d.id]; f(!!d.ok, d.message); }
    if (d.type === 'tk-texts') {
      texts = d.texts || {};
      replace = (d.replace || []).filter(function (r) { return r && r.from && r.to && r.from !== r.to; });
      applyAll(); if (stale) { stale = false; post({ type: 'tk-stale' }); }
    }
    if (d.type === 'tk-edit') { editing = !!d.on; H.classList.toggle('tk-editing', editing); }
  });

  /* tap-to-edit (builder only) */
  function pick(e) {
    if (!editing) return;
    var el = e.target && e.target.closest && e.target.closest('[data-tk],[data-tk-ph]');
    // text sitting under a transparent layer (cover buttons, glass, veils)
    var pt = e.touches && e.touches[0] ? e.touches[0] : e;
    if (!el && D.elementsFromPoint && typeof pt.clientX === 'number') {
      var stack = D.elementsFromPoint(pt.clientX, pt.clientY);
      for (var i = 0; i < stack.length && !el; i++) el = stack[i].closest && stack[i].closest('[data-tk],[data-tk-ph]');
    }
    // text that ignores the pointer (pointer-events:none): smallest visible box under the finger
    if (!el && typeof pt.clientX === 'number') {
      var best = null, area = Infinity;
      D.querySelectorAll('[data-tk],[data-tk-ph]').forEach(function (c) {
        var r = c.getBoundingClientRect();
        if (!r.width || !r.height || pt.clientX < r.left || pt.clientX > r.right || pt.clientY < r.top || pt.clientY > r.bottom) return;
        var cs = getComputedStyle(c); if (cs.visibility === 'hidden' || +cs.opacity === 0) return;
        if (r.width * r.height < area) { area = r.width * r.height; best = c; }
      });
      el = best;
    }
    if (!el) return;
    // keep the template's own handlers away from the tapped text, but never block scrolling
    e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    e.preventDefault();
    var keys = [];
    if (el.hasAttribute('data-tk')) Object.keys(parts).forEach(function (k) { if (parts[k].el === el) keys.push(k); });
    else keys.push('ph.' + el.getAttribute('data-tk-ph'));
    post({ type: 'tk-pick', keys: keys });
  }
  ['click', 'pointerdown', 'mousedown', 'touchstart'].forEach(function (t) { W.addEventListener(t, pick, { capture: true, passive: false }); });

  /* names / venue inside text the design writes later (tickets, guest cards) */
  var written = new WeakMap();
  function fixNode(n) {
    if (n.nodeType !== 3 || !replace.length || written.get(n) === n.nodeValue) return;
    var v = applyReplace(n.nodeValue);
    if (v !== n.nodeValue) { n.nodeValue = v; if (n.parentNode) mark(n.parentNode, v); }
    written.set(n, n.nodeValue);
  }
  function watch() {
    if (!W.MutationObserver) return;
    new MutationObserver(function (list) {
      list.forEach(function (mu) {
        if (mu.type === 'characterData') fixNode(mu.target);
        else mu.addedNodes.forEach(function (n) {
          if (n.nodeType === 3) fixNode(n);
          else if (n.nodeType === 1 && !/^(SCRIPT|STYLE)$/.test(n.tagName)) {
            var tw = D.createTreeWalker(n, NodeFilter.SHOW_TEXT); var t; while ((t = tw.nextNode())) fixNode(t);
          }
        });
      });
    }).observe(D.body, { childList: true, subtree: true, characterData: true });
  }

  D.addEventListener('DOMContentLoaded', function () {
    applyAll(); addArabicFaces(); watch();
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(addArabicFaces);
    var st = D.createElement('style');
    st.textContent = 'html.tk-editing [data-tk],html.tk-editing [data-tk-ph]{outline:1.5px dashed rgba(160,133,83,.85);outline-offset:3px;cursor:text}' +
      'html.tk-editing [data-tk]:hover{background:rgba(160,133,83,.14)}' +
      (W.INVITE_CONFIG.rsvp ? '' : '[data-block="rsvp"],#dock,a[href="#rsvp"]{display:none!important}');
    D.head.appendChild(st);

    if (data.full && data.fullMessage) {
      var form = D.getElementById('form');
      if (form) {
        var p = D.createElement('p'); p.setAttribute('dir', 'auto'); p.className = 'sub';
        p.style.cssText = 'font-size:1.1em;margin:18px 0;text-align:center'; p.textContent = data.fullMessage;
        form.parentNode.insertBefore(p, form); form.hidden = true;
      }
    }

    /* original behaviour of the reply dock and "change my reply" */
    if (W.INVITE_CONFIG.rsvp) {
      var dock = D.getElementById('dock'), section = D.getElementById('rsvp');
      var updateDock = function () { if (!dock || !section) return; var b = section.getBoundingClientRect(); dock.hidden = b.top < innerHeight && b.bottom > 0; };
      addEventListener('scroll', function () { requestAnimationFrame(updateDock); }, { passive: true });
      addEventListener('resize', updateDock); updateDock();
      var box = D.getElementById('rsvpBox') || D.getElementById('dlg') || D.getElementById('rsvp'), done = D.getElementById('done') || D.getElementById('thanks');
      if (box && done) {
        var heading = box.querySelector('.t'), original = heading && heading.textContent;
        var again = D.getElementById('again');
        if (!again) { again = D.createElement('button'); again.type = 'button'; again.className = 'btn'; again.textContent = 'Change my reply'; done.appendChild(again); }
        again.addEventListener('click', function () { box.classList.remove('is-sent'); done.classList.remove('is-on'); var fb = D.getElementById('formBox'); if (fb) fb.classList.add('is-open'); if (heading) heading.textContent = original; });
      }
    }
    post({ type: 'tk-ready', fields: fieldList() });
  });
})();

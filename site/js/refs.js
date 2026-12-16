// A reference to another section opens beside what you are reading, so you keep your place (Ben, Dec 15 2026). On the contracts,
// the constitutions and the Operating Manual. Where it opens depends on the room: in the right margin when the browser is wide
// enough (it stays while you scroll), otherwise in a window over the page. The page's own text is never squeezed or moved.
// The words come from the section's own page, so there is one copy of them. Laws (Cornell, new tab) are left alone. Ctrl / middle
// click, or no JavaScript: the link opens the page as it always did.
(function () {
  var main = document.querySelector('.ct-main'), split = document.querySelector('.ct-split');
  if (!main || !split || !window.HTMLDialogElement || !window.DOMParser) return;
  var ROOM = 280, GAP = 24, EDGE = 16, WIDEST = 560;        // the margin's panel: narrowest useful width, space beside it, widest
  var pages = {}, stack = [], from = null, mode = '', dlg, rail, card;
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var btn = function (tag, act, title, d) { return '<' + tag + (tag === 'button' ? ' type="button"' : '') + ' class="btn icon sm" data-ref="' + act + '" title="' + title + '" aria-label="' + title + '"><span class="ico">' + SVG + d + '</svg></span></' + tag + '>'; };

  function make() {
    card = document.createElement('div'); card.className = 'ref-card';
    card.innerHTML = '<div class="ref-h"><div class="ref-n"><div class="kicker"></div><h2 id="ref-t"></h2><p></p></div><div class="ref-b">'
      + btn('button', 'back', 'Back', '<path d="M19 12H5M12 19l-7-7 7-7"/>') + btn('a', 'go', 'Go to This Section', '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>')
      + btn('button', 'close', 'Close', '<path d="M18 6 6 18M6 6l12 12"/>') + '</div></div><div class="ref-t ct-sec" tabindex="0" role="region" aria-labelledby="ref-t"></div>';
    dlg = document.createElement('dialog'); dlg.className = 'ref'; dlg.setAttribute('aria-labelledby', 'ref-t');
    rail = document.createElement('aside'); rail.className = 'ref-rail'; rail.hidden = true; rail.setAttribute('aria-label', 'Reference');
    document.body.append(dlg); split.append(rail);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });                 // a click outside the window
    dlg.addEventListener('close', function () { if (mode === 'window' && !dlg.open) close(); });    // Esc, or Back on an Android phone
    card.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ref]'); if (!b) return;
      var act = b.getAttribute('data-ref');
      if (act === 'close') close();
      else if (act === 'back') { stack.pop(); var s = stack[stack.length - 1]; draw(s); card.querySelector('.ref-t').scrollTop = s.y || 0; }
      else if (new URL(b.href).pathname === location.pathname) { from = null; close(); }             // same page: the jump itself is the browser's
    });
  }
  function page(path) {
    if (path === location.pathname) return Promise.resolve(document);
    return pages[path] || (pages[path] = fetch(path).then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (t) { return new DOMParser().parseFromString(t, 'text/html'); }).catch(function (e) { delete pages[path]; throw e; }));
  }
  // what a link points at: a part of one of these documents (or the whole document), else null
  var DOCS = /^\/(liuna-(international|district-council|local-union)-constitution|operating-manual)$/;
  function target(a) {
    if (a.target === '_blank' || a.closest('h3,h2') || a.hasAttribute('data-ref')) return null;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !(u.pathname === location.pathname || DOCS.test(u.pathname))) return null;
    if (u.hash ? !/^#([as][\w-]+|preamble|summary)$/.test(u.hash) : u.pathname === location.pathname) return null;
    // "Section 3(a)" / "Section 1, subsection (e)" / 12.4(2): the paragraph meant, inside the link's words or right after it
    var next = a.nextSibling && a.nextSibling.nodeType === 3 ? a.nextSibling.nodeValue : '';
    var m = a.textContent.match(/((?:\([a-zA-Z0-9-]{1,6}\))+)$/) || next.match(/^(?:, subsection )?((?:\([a-zA-Z0-9-]{1,6}\))+)/);
    return { path: u.pathname, id: u.hash.slice(1), sub: m ? m[1].slice(1, -1).split(')(') : [] };
  }
  var words = function (el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; };
  // a copy of the page's own text: no ids (they would clash), no search leftovers, and its links made whole
  function copy(el, path) {
    var c = document.importNode(el, true);
    [c].concat([].slice.call(c.querySelectorAll('*'))).forEach(function (x) {
      x.removeAttribute('id'); x.removeAttribute('hidden');
      var h = x.tagName === 'A' && x.getAttribute('href');
      if (h && h[0] === '#') x.setAttribute('href', path + h);
      if (x.tagName === 'A' && x.classList.contains('ref-on')) x.classList.remove('ref-on');
    });
    [].forEach.call(c.querySelectorAll('h3 a'), function (a) { var s = document.createElement('span'); s.className = 'ref-no'; s.textContent = a.textContent; a.replaceWith(s); });
    return c;
  }
  function mark(body, sub) {
    var ps = [].slice.call(body.querySelectorAll('p')), at = -1, lv = function (p) { var m = p.className.match(/\bl(\d)\b/); return m ? +m[1] : 0; };
    for (var i = 0; i < sub.length; i++) {
      var j = at + 1, deep = at < 0 ? 0 : lv(ps[at]), hit = -1;
      for (; j < ps.length; j++) {
        var k = ps[j].querySelector('.mk');
        if (at >= 0 && k && lv(ps[j]) <= deep) break;                       // past the paragraph we are inside
        if (k && k.textContent.replace(/[().\s]/g, '').toLowerCase() === sub[i].toLowerCase()) { hit = j; break; }
      }
      if (hit < 0) break;
      at = hit;
    }
    if (at < 0) return null;
    for (var n = at; n < ps.length && (n === at || (lv(ps[n]) > lv(ps[at]))); n++) ps[n].classList.add('ref-here');
    return ps[at];
  }
  function draw(s) {
    var doc = s.doc, here = s.path === location.pathname, el = s.id && doc.getElementById(s.id), body = card.querySelector('.ref-t');
    var what = words(doc.querySelector('.ct-find label')).replace(/^Search /, '');                  // "This Contract"
    var title, name = '', kick = here ? what : words(doc.querySelector('.ct-h1'));
    body.textContent = '';
    if (!el) {                                                                                     // the whole document: its contents, to choose from
      title = words(doc.querySelector('.ct-h1')); kick = 'LIUNA Union Documents';
      var ol = copy(doc.querySelector('.ct-toc ol'), s.path); ol.className = 'ref-toc' + (doc.querySelector('.ct-toc.rom') ? ' rom' : ''); body.append(ol);
    } else if (el.classList.contains('ct-sec')) {
      var h = copy(el.querySelector('h3'), s.path), no = h.querySelector('.ref-no'), num = no.textContent; no.remove(); name = words(h);
      var art = words(el.closest('.ct-art').querySelector('.ct-ah .kicker'));
      title = /^Section/.test(num) ? art + ', ' + num : (/-/.test(num) ? 'Paragraph ' : 'Section ') + num;
      [].forEach.call(el.children, function (c) { if (c.tagName !== 'H3') body.append(copy(c, s.path)); });
    } else {
      title = words(el.querySelector('.ct-ah .kicker')); name = words(el.querySelector('.ct-ah h2'));
      if (!title) { title = name; name = ''; }
      [].forEach.call(el.children, function (c) { if (!c.classList.contains('ct-ah')) body.append(copy(c, s.path)); });
    }
    if (!body.children.length) { var none = document.createElement('p'); none.textContent = 'This article has no sections in the agreement.'; body.append(none); }
    card.querySelector('.kicker').textContent = kick;
    var h2 = card.querySelector('h2'); h2.textContent = '';
    title.split(/(?<=,) /).forEach(function (t, i) { if (i) h2.append(' '); var sp = document.createElement('span'); sp.textContent = t; h2.append(sp); });   // breaks only after the comma
    var p = card.querySelector('.ref-n p'); p.textContent = name; p.hidden = !name;
    card.querySelector('[data-ref="back"]').hidden = stack.length < 2;
    var go = card.querySelector('[data-ref="go"]'); go.setAttribute('href', s.path + (s.id ? '#' + s.id : ''));
    go.title = here ? 'Go to This Section' : 'Open the Full Document'; go.setAttribute('aria-label', go.title);
    body.scrollTop = 0;
    if (el && s.sub.length) { var hit = mark(body, s.sub); if (hit) requestAnimationFrame(function () { body.scrollTop = Math.max(0, hit.offsetTop - body.offsetTop - 14); }); }
  }
  // the free space to the right of the text, in the browser window as it is now
  function room() { return document.documentElement.clientWidth - main.getBoundingClientRect().right - GAP - EDGE; }
  function place() {
    var bar = innerWidth > document.documentElement.clientWidth || document.documentElement.classList.contains('ref-bar');
    var w = room(), want = w >= ROOM ? 'margin' : 'window';
    if (want === 'margin') { rail.style.width = Math.min(w, WIDEST) + 'px'; rail.style.left = (main.getBoundingClientRect().right - split.getBoundingClientRect().left + GAP) + 'px'; }
    if (mode === want) return;
    var y = card.isConnected ? card.querySelector('.ref-t').scrollTop : 0;
    mode = want;
    if (want === 'margin') { rail.append(card); rail.hidden = false; if (dlg.open) dlg.close(); }
    else { rail.hidden = true; dlg.append(card); if (!dlg.open) dlg.showModal(); }
    document.documentElement.classList.toggle('ref-open', want === 'window');
    document.documentElement.classList.toggle('ref-bar', want === 'window' && bar);      // keep the scroll bar's space, where it takes any: the text behind must not re-wrap
    card.querySelector('.ref-t').scrollTop = y;
  }
  function close() {
    if (!mode) return;
    mode = ''; stack = []; rail.hidden = true; if (dlg.open) dlg.close();
    document.documentElement.classList.remove('ref-open', 'ref-bar');
    if (from) { from.classList.remove('ref-on'); from.focus({ preventScroll: true }); from = null; }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('.ct-main a[href], .ref-card a[href]');
    if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var t = target(a); if (!t) return;
    e.preventDefault();
    var inside = !!a.closest('.ref-card');
    page(t.path).then(function (doc) {
      if (t.id && !doc.getElementById(t.id)) throw 0;
      if (!card) make();
      t.doc = doc;
      if (inside) { if (stack.length) stack[stack.length - 1].y = card.querySelector('.ref-t').scrollTop; }
      else { if (from) from.classList.remove('ref-on'); from = a; a.classList.add('ref-on'); stack = []; }
      stack.push(t); draw(t); place();
      card.querySelector('.ref-t').focus({ preventScroll: true });
    }).catch(function () { location.href = a.href; });                                              // anything wrong: go there, as before
  });
  // pointing at a link to another document fetches it, so the click is instant
  main.addEventListener('pointerover', function (e) { var a = e.target.closest('a[href]'), t = a && target(a); if (t) page(t.path).catch(function () {}); });
  window.addEventListener('resize', function () { if (mode) place(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && mode === 'margin' && !e.defaultPrevented) close(); });
})();

// Small helpers shared by several files. Loaded before all other scripts, so they are plain globals.
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
// lsSet returns false if this browser refused to store it (storage full or blocked)
function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
function hhmm() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
// HTML escaping (note: esc(null) gives "null")
var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
// DOM helpers
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function btn(label, title, fn, cls) {
  var b = el('button', cls == null ? 'ghost' : cls, label); b.type = 'button';
  if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.onclick = fn; return b;
}
// Name -> file name part, used for all exports: "Goblin Boss" -> "goblin-boss", "Öger" -> "oeger",
// "Élan" -> "elan", other letters (e.g. Cyrillic, Japanese) are kept. The fallback is used when nothing is left.
function fileSlug(name, fallback) {
  var s = String(name || '').replace(/[ÄäÖöÜü]/g, function (ch) { return { Ä: 'Ae', ä: 'ae', Ö: 'Oe', ö: 'oe', Ü: 'Ue', ü: 'ue' }[ch]; })
    .replace(/ß|ẞ/g, 'ss');
  s = s.normalize('NFD').replace(/([A-Za-z])[\u0300-\u036f]+/g, '$1').normalize('NFC');   // strip accents of Latin letters
  s = s.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/-{2,}/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return s || fallback;
}

// ---- Safe text formatting (magic items and stat blocks) ----
// **bold**, ***bold italic***, *italic* or _italic_. The text is always escaped first (no HTML from the text).
function fmtInline(s) {
  return esc(s == null ? '' : s).replace(/\*\*\*([^*]+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*([^*]+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, '$1<i>$2</i>');
}
// The same rules for text that sits inside a line (a stat block entry): a line break stays a line break,
// an empty line starts a new paragraph, "- " at the start of a line is a bullet point.
function fmtLines(s) {
  return String(s == null ? '' : s).replace(/\r/g, '').split(/\n\s*\n/).map(function (p) {
    var out = '', prevBul = true;
    p.split('\n').forEach(function (l) {
      var m = l.match(/^\s*[-\u2022]\s+(.*)$/);
      if (m) { out += '<span class="fbul">' + fmtInline(m[1]) + '</span>'; prevBul = true; }
      else { out += (prevBul ? '' : '<br>') + fmtInline(l); prevBul = false; }
    });
    return out;
  }).join('<span class="fpar"></span>');
}

// ---- Small shared UI pieces ----
// A short message right next to a button (e.g. "Copied"), gone after a few seconds
function flashNote(b, text, bad) {
  var n = b.nextElementSibling && b.nextElementSibling.classList.contains('bnote') ? b.nextElementSibling : null;
  if (!n) { n = el('span', 'bnote'); b.insertAdjacentElement('afterend', n); }
  n.textContent = text; n.classList.toggle('bad', !!bad);
  clearTimeout(n._t); n._t = setTimeout(function () { n.remove(); }, 2500);
}
// "Copy as text" everywhere: copies and says so next to the button (also when it fails)
function copyToClipboard(text, b) {
  function ok() { if (b) flashNote(b, 'Copied'); }
  function fallback() {
    var a = document.createElement('textarea'), done = false;
    a.value = text; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
    try { done = document.execCommand('copy'); } catch (e) { done = false; }
    a.remove();
    if (done) ok(); else if (b) flashNote(b, 'Copying was blocked by the browser', true);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
}
// One delete rule everywhere: a ✕ button. It removes at once; remove() returns the undo function, and
// if the entry had content the Undo bar offers it back (empty entries simply go).
function removeBtn(what, hasContent, remove) {
  return btn('✕', 'Remove ' + what, function () {
    var full = hasContent(), u = remove();
    if (full && typeof u === 'function') ECUndo.offer(what, u);
  }, 'ghost rm');
}

// "Nothing here yet" with the next steps as buttons; each one clicks the button with that id
function emptyState(text, actions) {
  var d = el('div', 'vempty pemptystate'); d.appendChild(el('p', '', text));
  var row = el('div', 'emptyacts');
  (actions || []).forEach(function (a, i) { row.appendChild(btn(a[0], '', function () { var b = document.getElementById(a[1]); if (b) b.click(); }, i ? 'ghost' : '')); });
  d.appendChild(row); return d;
}

// ---- The frame of every bigger dialog (Session Prep popups, templates, versions, sharing …) ----
// ecPanel({ cls, label, title, build(dl), buttons, onClose(value), outside, single }) opens a <dialog>:
//   build(dl)  adds the content       buttons  [[label, value, cls], …] or ready buttons; they close it
//   onClose    gets the value of the button (or '' for Esc / outside)   outside  false = a click outside does not close
//   single     a class: an open dialog with it is replaced (e.g. one popup at a time)
// The dialog removes itself when closed.
function ecPanel(o) {
  if (o.single) { var old = document.querySelector('dialog.' + o.single); if (old) old.remove(); }
  var dl = el('dialog', 'cdialog' + (o.cls ? ' ' + o.cls : ''));
  if (o.label || o.title) dl.setAttribute('aria-label', o.label || o.title);
  if (o.title) dl.appendChild(el('h3', '', o.title));
  if (o.build) o.build(dl);
  var f = el('form'); f.method = 'dialog';
  (o.buttons || [['Close', 'close', '']]).forEach(function (b) {
    if (b.nodeType) { f.appendChild(b); return; }
    var x = el('button', b[2] || '', b[0]); x.value = b[1] || ''; f.appendChild(x);
  });
  dl.appendChild(f);
  if (o.outside !== false) dl.addEventListener('click', function (e) { if (e.target === dl) dl.close(''); });
  dl.addEventListener('close', function () { var v = dl.returnValue; dl.remove(); if (o.onClose) o.onClose(v); });
  document.body.appendChild(dl); dl.showModal();
  return dl;
}

// ---- Dialogs inside the page (instead of the browser's alert / confirm / prompt) ----
// ecAlert(text), ecConfirm(text, okLabel, cancelLabel) -> Promise<true|false>,
// ecPrompt(text, value) -> Promise<text|null>. Esc or the backdrop = cancel.
var ecDialog = (function () {
  var queue = Promise.resolve();
  function open(o) {
    return new Promise(function (resolve) {
      var d = el('dialog', 'cdialog ecdlg'); d.setAttribute('aria-label', o.label || 'Message');
      var t = el('p', 'ecdlgtext', o.text); d.appendChild(t);
      var inp = null;
      if (o.input) { inp = el('input'); inp.type = 'text'; inp.value = o.value || ''; d.appendChild(inp); }
      var row = el('div', 'ecdlgbtns'), done = false;
      function end(v) { if (done) return; done = true; try { d.close(); } catch (e) {} d.remove(); resolve(v); }
      if (o.cancel) row.appendChild(btn(o.cancel, '', function () { end(o.input ? null : false); }, 'ghost'));
      var ok = btn(o.ok || 'OK', '', function () { end(o.input ? inp.value : true); }, '');
      row.appendChild(ok); d.appendChild(row);
      d.addEventListener('cancel', function (e) { e.preventDefault(); end(o.input ? null : (o.cancel ? false : true)); });
      d.addEventListener('click', function (e) { if (e.target === d && o.cancel) end(o.input ? null : false); });
      if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); end(inp.value); } });
      document.body.appendChild(d);
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      (inp || ok).focus(); if (inp) inp.select();
    });
  }
  // one dialog at a time: the next one waits until the open one is answered
  return function (o) { var p = queue.then(function () { return open(o); }); queue = p.catch(function () {}); return p; };
})();
function ecAlert(text) { return ecDialog({ text: String(text) }); }
function ecConfirm(text, ok, cancel) { return ecDialog({ text: String(text), ok: ok || 'OK', cancel: cancel || 'Cancel', label: 'Question' }); }
function ecPrompt(text, value) { return ecDialog({ text: String(text), input: true, value: value, ok: 'OK', cancel: 'Cancel', label: 'Question' }); }

// ---- Undo bar: "… removed · Undo · OK" ----
// Stays until Undo or OK is clicked. A new removal makes the previous one final (so does leaving the
// page or another account logging in). offer(what, undo, final): undo() puts it back - it may return
// false if that is no longer possible; final() runs when it can no longer be undone (e.g. removes pictures).
var ECUndo = (function () {
  var cur = null, bar = null;
  function hide() { if (bar) bar.hidden = true; }
  function final() {
    var c = cur; cur = null; hide();
    if (c && c.final) try { c.final(); } catch (e) { console.warn('Undo: finishing failed', e); }
  }
  function build() {
    bar = el('div', 'undobar'); bar.setAttribute('role', 'status'); bar.hidden = true;
    bar.appendChild(el('span', 'undotext'));
    bar.appendChild(btn('Undo', 'Put it back', function () {
      var c = cur; cur = null; hide();
      if (c && c.undo() === false) ecAlert('This can no longer be undone – what it belonged to is not open any more.');
    }, ''));
    bar.appendChild(btn('OK', 'Keep it removed', final, 'ghost'));
    document.body.appendChild(bar);
  }
  function offer(what, undo, fin) {
    final();
    if (!bar) build();
    cur = { undo: undo, final: fin };
    bar.querySelector('.undotext').textContent = 'Removed: ' + what;
    bar.hidden = false;
  }
  window.addEventListener('pagehide', final);
  window.addEventListener('ec-user', final);
  return { offer: offer, final: final, open: function () { return !!cur; } };
})();
// Takes entry i out of a list and returns the undo function for it (back at the same place)
function takeOut(arr, i, after, alive) {
  var x = arr.splice(i, 1)[0]; after();
  return function () { if (alive && !alive()) return false; arr.splice(Math.min(i, arr.length), 0, x); after(); };
}
// Runs fn now - or, while a click (mouse / touch) is in progress, right after it. A field that
// redraws its editor when you leave it would otherwise swallow the click that made you leave it
// (e.g. "+ Location" or ✕ right after typing a name).
var afterClick = (function () {
  var down = false, todo = [];
  function flush() { down = false; var t = todo; todo = []; if (t.length) setTimeout(function () { t.forEach(function (f) { f(); }); }, 0); }
  document.addEventListener('pointerdown', function () { down = true; }, true);
  document.addEventListener('pointerup', flush, true);
  document.addEventListener('pointercancel', flush, true);
  return function (fn) { if (down) todo.push(fn); else fn(); };
})();

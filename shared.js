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
// One delete rule everywhere: a ✕ button; asks only if the entry has content, empty ones go directly
function removeBtn(what, hasContent, remove) {
  return btn('✕', 'Remove ' + what, function () {
    if (hasContent() && !confirm('Remove ' + what + '?')) return;
    remove();
  }, 'ghost rm');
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

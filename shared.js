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

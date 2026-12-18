// Dice: click "+5" (to hit, a modifier) or "2d6 + 3" in any stat block or magic item card to roll it.
// Shift = advantage, Alt = disadvantage (for d20 rolls). The results stay in a box until closed.
// Stat blocks are not changed: after they are drawn, the numbers in them are wrapped in <span class="dice">.
(function () {
  var DICE = /(\d{0,3})d(\d{1,3})(?:\s*([+\-−–])\s*(\d{1,3}))?/g;
  function minus(c) { return c === '-' || c === '−' || c === '–'; }
  function num(s) { return parseInt(String(s).replace(/[−–]/, '-'), 10); }

  // ---- Wrapping the numbers ----
  function span(text, roll, label) {
    var s = document.createElement('span'); s.className = 'dice'; s.textContent = text;
    s.dataset.roll = roll; if (label) s.dataset.label = label;
    s.title = 'Roll ' + roll.replace(/^d20/, 'd20') + (/^d20/.test(roll) ? ' (Shift: advantage, Alt: disadvantage)' : '');
    s.setAttribute('role', 'button'); s.tabIndex = 0;
    return s;
  }
  // The name of the entry a number belongs to ("Scimitar", "Fire Breath") - for the result box
  function labelOf(node) {
    var p = node.parentNode && node.parentNode.closest ? node.parentNode.closest('p, li, div') : null;
    var b = p && p.querySelector('b, strong');
    var t = b ? b.textContent.replace(/[.:]\s*$/, '').trim() : '';
    return t.length > 40 ? t.slice(0, 40) + '…' : t;
  }
  // Replaces parts of a text node: hits = [{ i, len, roll, label }]
  function wrapParts(node, hits) {
    if (!hits.length) return;
    var text = node.nodeValue, frag = document.createDocumentFragment(), at = 0;
    hits.sort(function (a, b) { return a.i - b.i; }).forEach(function (h) {
      if (h.i < at) return;
      if (h.i > at) frag.appendChild(document.createTextNode(text.slice(at, h.i)));
      frag.appendChild(span(text.slice(h.i, h.i + h.len), h.roll, h.label)); at = h.i + h.len;
    });
    if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
    node.parentNode.replaceChild(frag, node);
  }
  function modHit(i, len, m, label) { return { i: i, len: len, roll: 'd20' + (m >= 0 ? '+' : '') + m, label: label }; }
  function scanText(node) {
    var t = node.nodeValue, hits = [], m, label = null;
    function lab() { return label === null ? (label = labelOf(node)) : label; }
    DICE.lastIndex = 0;
    while ((m = DICE.exec(t))) {
      if (m[1] === '' && /\w$/.test(t.slice(0, m.index))) continue;   // part of a word ("Ad3"?)
      var n = m[1] ? +m[1] : 1, sides = +m[2]; if (!n || !sides || n > 100) continue;
      var add = m[4] ? (minus(m[3]) ? -m[4] : +m[4]) : 0;
      hits.push({ i: m.index, len: m[0].length, roll: n + 'd' + sides + (add ? (add > 0 ? '+' : '') + add : ''), label: lab() });
    }
    // "+5 to hit" (2014) and "Attack Roll: +5" (2024, the number follows the <i>…Attack Roll:</i>)
    var re = /([+\-−]\d{1,2})(?= to hit)|Attack(?: Roll)?:\s*([+\-−]\d{1,2})\b/g;
    while ((m = re.exec(t))) { var v = m[1] || m[2]; hits.push(modHit(m.index + m[0].length - v.length, v.length, num(v), lab())); }
    var prev = node.previousSibling;
    if (prev && /Attack(?: Roll)?:\s*$/.test(prev.textContent) && (m = /^\s*([+\-−]\d{1,2})\b/.exec(t)))
      hits.push(modHit(m.index + m[0].indexOf(m[1]), m[1].length, num(m[1]), lab()));
    // Saving throws / skills / initiative lines: "Stealth +6, Perception +2", "Initiative +2 (12)"
    var k = node.previousSibling;   // the bold name right before the text: <b class="k">Skills</b> Stealth +6
    if (k && k.nodeType === 1 && k.matches('b.k') && /^(Skills|Saving Throws|Initiative)$/.test(k.textContent.trim())) {
      var kre = /(?:([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*)\s+)?([+\-−]\d{1,2})\b/g;
      while ((m = kre.exec(t))) {
        var nm = m[1] || (k.textContent.trim() === 'Initiative' ? 'Initiative' : '');
        hits.push(modHit(m.index + m[0].length - m[2].length, m[2].length, num(m[2]), nm));
      }
    }
    // keep the first hit where two overlap
    var out = []; hits.sort(function (a, b) { return a.i - b.i; }).forEach(function (h) { var l = out[out.length - 1]; if (!l || h.i >= l.i + l.len) out.push(h); });
    wrapParts(node, out);
  }
  // Ability table: MOD / SAVE cells (2024) and "10 (+0)" (2014)
  function scanTables(sb) {
    [].forEach.call(sb.querySelectorAll('table td'), function (td) {
      if (td.querySelector('.dice') || td.children.length) return;
      var t = td.textContent.trim(), m, ab = '';
      var row = td.parentNode, th = null;
      for (var c = td.previousElementSibling; c; c = c.previousElementSibling) if (c.tagName === 'TH' && c.textContent.trim()) { th = c; break; }
      if (th) ab = th.textContent.trim();
      else { var idx = [].indexOf.call(row.children, td), hr = row.parentNode.rows[0]; if (hr && hr.cells[idx]) ab = hr.cells[idx].textContent.trim(); }
      ab = ab.charAt(0) + ab.slice(1).toLowerCase();
      if (/^[+\-−]\d{1,2}$/.test(t)) {
        var isSave = td.nextElementSibling === null || td.nextElementSibling.classList.contains('gap');
        td.textContent = ''; td.appendChild(span(t, 'd20' + (num(t) >= 0 ? '+' : '') + num(t), ab + (isSave ? ' save' : ' check')));
      } else if ((m = /^(\d+) \(([+\-−]\d{1,2})\)$/.exec(t))) {
        td.textContent = m[1] + ' ('; td.appendChild(span(m[2], 'd20' + (num(m[2]) >= 0 ? '+' : '') + num(m[2]), ab + ' check')); td.appendChild(document.createTextNode(')'));
      }
    });
  }
  function scan(sb) {
    var w = document.createTreeWalker(sb, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!/\d/.test(n.nodeValue) || !p || p.closest('.dice, button, input, textarea, select, a, table, h1, h2, h3, h4')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    }), list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(scanText);
    scanTables(sb);
  }
  // Stat blocks are drawn again and again (e.g. while typing in the builder): scan after each change
  var todo = [], queued = false;
  function queue(sb) { if (todo.indexOf(sb) < 0) todo.push(sb); if (!queued) { queued = true; requestAnimationFrame(run); } }
  function run() { queued = false; var l = todo; todo = []; l.forEach(function (sb) { if (sb.isConnected && !sb.closest('[contenteditable]')) scan(sb); }); }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      var t = m.target.nodeType === 1 ? m.target : m.target.parentNode; if (!t || !t.closest) return;
      var sb = t.closest('.sb'); if (sb) { queue(sb); return; }
      [].forEach.call(m.addedNodes, function (n) { if (n.nodeType !== 1) return; if (n.classList.contains('sb')) queue(n); else [].forEach.call(n.querySelectorAll('.sb'), queue); });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', function () { [].forEach.call(document.querySelectorAll('.sb'), queue); });

  // ---- Rolling ----
  function d(n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + (a[0] % n); }
  function roll(expr, how) {
    var m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); if (!m) return null;
    var n = +m[1], s = +m[2], add = m[3] ? +m[3] : 0, r = { expr: expr, add: add, how: '' };
    if (n === 1 && s === 20 && how) {
      var a = d(20), b = d(20), pick = how === 'adv' ? Math.max(a, b) : Math.min(a, b);
      r.rolls = [a, b]; r.kept = pick; r.total = pick + add; r.how = how; r.nat = pick;
    } else {
      r.rolls = []; for (var i = 0; i < n; i++) r.rolls.push(d(s));
      r.total = r.rolls.reduce(function (x, y) { return x + y; }, 0) + add;
      if (n === 1 && s === 20) r.nat = r.rolls[0];
    }
    return r;
  }
  var box = null;
  function show(r, label) {
    if (!box) {
      box = el('div', 'dicebox'); box.setAttribute('role', 'log'); box.setAttribute('aria-label', 'Dice rolls');
      var hd = el('div', 'dicehead'); hd.appendChild(el('b', '', '🎲 Rolls'));
      hd.appendChild(btn('Clear', 'Remove all rolls', function () { box.remove(); box = null; }, 'ghost'));
      box.appendChild(hd); box.appendChild(el('ul', 'dicelist'));
      document.body.appendChild(box);
    }
    var li = el('li', 'diceroll' + (r.nat === 20 ? ' nat20' : r.nat === 1 ? ' nat1' : ''));
    var top = el('div', 'dicetop');
    top.appendChild(el('span', 'dicelabel', (label ? label + ': ' : '') + r.expr.replace(/^1d20/, 'd20') + (r.how === 'adv' ? ' (advantage)' : r.how === 'dis' ? ' (disadvantage)' : '')));
    top.appendChild(btn('✕', 'Remove this roll', function () { li.remove(); if (!box.querySelector('.diceroll')) { box.remove(); box = null; } }, 'ghost dicex'));
    li.appendChild(top);
    var how = r.how ? '[' + r.rolls.join(', ') + '] → ' + r.kept : (r.rolls.length > 1 ? '[' + r.rolls.join(' + ') + ']' : String(r.rolls[0]));
    var line = el('div', 'diceres'); line.appendChild(el('span', 'dicehow', how + (r.add ? (r.add > 0 ? ' + ' : ' − ') + Math.abs(r.add) : '') + ' = '));
    line.appendChild(el('b', 'dicetotal', String(r.total)));
    if (r.nat === 20) line.appendChild(el('span', 'dicenat', ' natural 20!')); else if (r.nat === 1) line.appendChild(el('span', 'dicenat', ' natural 1'));
    li.appendChild(line);
    var ul = box.querySelector('.dicelist'); ul.insertBefore(li, ul.firstChild);
    while (ul.children.length > 8) ul.lastChild.remove();
  }
  function fire(s, e) {
    var expr = s.dataset.roll.replace(/^d20/, '1d20'), how = e.shiftKey ? 'adv' : e.altKey ? 'dis' : '';
    var r = roll(expr, /^1d20/.test(expr) ? how : ''); if (r) show(r, s.dataset.label || '');
  }
  document.addEventListener('click', function (e) {
    var s = e.target.closest && e.target.closest('.sb .dice'); if (!s) return;
    e.preventDefault(); e.stopPropagation(); fire(s, e);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var s = e.target.closest && e.target.closest('.sb .dice'); if (!s) return;
    e.preventDefault(); fire(s, e);
  });
  window.ECDice = { roll: roll, scan: scan };
})();

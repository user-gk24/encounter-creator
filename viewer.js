// Viewer: shows several stat blocks side by side.
// Sources: saved cloud monsters (stay up to date), JSON files, or a snapshot of the builder monster.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var KEY = 'ec-viewer', CKEY = 'ec-viewer-cols';
  var grid = $('vGrid'), empty = $('vEmpty'), search = $('vSearch'), pick = $('vPick');
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var items = [];
  try { items = JSON.parse(lsGet(KEY)) || []; } catch (e) { items = []; }
  items = items.filter(function (it) { return it && it.data && it.data.format === 'EncounterCreatorStatBlock'; });
  function persist() { lsSet(KEY, JSON.stringify(items)); }
  function newKey() { return Math.random().toString(36).slice(2, 10); }

  function add(it) {
    if (it.src === 'cloud') {
      var ex = items.filter(function (x) { return x.src === 'cloud' && x.id === it.id; })[0];
      if (ex) { flash(ex.key); return; }
    }
    it.key = newKey(); items.push(it); persist(); draw(); flash(it.key);
  }
  function flash(key) {
    var el = grid.querySelector('[data-key="' + key + '"]');
    if (!el) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  function move(i, d) { var j = i + d; if (j < 0 || j >= items.length) return; var t = items[i]; items[i] = items[j]; items[j] = t; persist(); draw(); }
  function remove(i) { items.splice(i, 1); persist(); draw(); }
  function edit(it) {
    var p = it.src === 'cloud' && window.ECCloud ? window.ECCloud.open(it.id) : null;
    Promise.resolve(p).then(function (r) {
      if (r === null || r === undefined) return importJSONData(it.data);   // not in the cloud list (e.g. logged out)
      return r;
    }).then(function (ok) { if (ok !== false && window.UI) window.UI.show('builder'); })
      .catch(function (e) { alert('Could not open: ' + e.message); });
  }

  function btn(label, title, fn, cls) {
    var b = document.createElement('button'); b.type = 'button'; b.className = cls || 'ghost'; b.textContent = label; b.title = title; b.setAttribute('aria-label', title);
    b.onclick = fn; return b;
  }
  function draw() {
    grid.innerHTML = '';
    empty.hidden = items.length > 0;
    items.forEach(function (it, i) {
      var card = document.createElement('div'); card.className = 'vcard'; card.dataset.key = it.key;
      var tools = document.createElement('div'); tools.className = 'vtools';
      var src = document.createElement('span'); src.className = 'vsrc'; src.textContent = it.src === 'cloud' ? 'saved' : (it.src === 'builder' ? 'snapshot' : 'file');
      src.title = it.src === 'cloud' ? 'Saved monster – updates when you save it' : 'Fixed copy';
      tools.appendChild(src);
      tools.appendChild(btn('◀', 'Move left', function () { move(i, -1); }));
      tools.appendChild(btn('▶', 'Move right', function () { move(i, 1); }));
      tools.appendChild(btn('Edit', 'Open in the builder', function () { edit(it); }));
      tools.appendChild(btn('✕', 'Remove from viewer', function () { remove(i); }));
      var sb = document.createElement('div'); sb.className = 'sb';
      try { sb.innerHTML = statblockParts(it.data).html; } catch (e) { sb.textContent = 'Could not show this stat block.'; }
      card.appendChild(tools); card.appendChild(sb); grid.appendChild(card);
    });
  }

  // ---- Picker: add saved monsters ----
  function cloudList() { return window.ECCloud ? window.ECCloud.list() : []; }
  function drawPick() {
    var f = search.value.trim().toLowerCase();
    pick.innerHTML = '';
    if (!window.ECCloud || !window.ECCloud.loggedIn()) {
      pick.innerHTML = '<li class="empty">Log in on the Builder tab to add your saved monsters – or use “Open JSON files”.</li>'; return;
    }
    var list = cloudList().filter(function (m) { return !f || (m.name || '').toLowerCase().indexOf(f) > -1; });
    if (!list.length) { pick.innerHTML = '<li class="empty">' + (cloudList().length ? 'No match.' : 'No saved monsters yet.') + '</li>'; return; }
    list.forEach(function (m) {
      var li = document.createElement('li');
      var inView = items.some(function (x) { return x.src === 'cloud' && x.id === m.id; });
      var b = document.createElement('button'); b.type = 'button';
      b.innerHTML = '<b></b> <span></span>';
      b.querySelector('b').textContent = m.name || 'Unnamed';
      b.querySelector('span').textContent = 'CR ' + (m.cr || '?') + (inView ? ' · shown' : '');
      b.onmousedown = function (e) { e.preventDefault(); };   // keep focus in the search box
      b.onclick = function () { add({ src: 'cloud', id: m.id, name: m.name, data: m.data }); drawPick(); };
      li.appendChild(b); pick.appendChild(li);
    });
  }
  search.addEventListener('focus', function () { drawPick(); pick.hidden = false; });
  search.addEventListener('input', drawPick);
  search.addEventListener('blur', function () { setTimeout(function () { pick.hidden = true; }, 150); });
  search.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { search.blur(); }
    if (e.key === 'Enter') { var first = pick.querySelector('button'); if (first) first.click(); }
  });

  // Saved monsters update live in the viewer
  function hookCloud() {
    window.ECCloud.onChange(function (list) {
      var changed = false;
      items.forEach(function (it) {
        if (it.src !== 'cloud') return;
        var m = list.filter(function (x) { return x.id === it.id; })[0];
        if (m && JSON.stringify(m.data) !== JSON.stringify(it.data)) { it.data = m.data; it.name = m.name; changed = true; }
      });
      if (changed) { persist(); draw(); }
      if (!pick.hidden) drawPick();
    });
  }
  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });

  // ---- Other sources ----
  $('vAddCurrent').onclick = function () {
    var data = collectJSON(), cid = window.__cloudCurrentId;
    var saved = cid && cloudList().some(function (m) { return m.id === cid; });
    var dirty = window.AutoSave ? window.AutoSave.isDirty(data) : true;
    if (saved && !dirty) add({ src: 'cloud', id: cid, name: data.basic.name, data: data });
    else add({ src: 'builder', name: data.basic.name, data: data });
  };
  $('vAddFiles').onclick = function () { $('vFiles').click(); };
  $('vFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    var bad = [];
    Promise.all(fs.map(function (f) {
      return f.text().then(function (t) {
        var d = JSON.parse(t.replace(/^﻿/, ''));
        if (!d || d.format !== 'EncounterCreatorStatBlock' || !d.basic) throw new Error('format');
        add({ src: 'file', name: d.basic.name, data: d });
      }).catch(function () { bad.push(f.name); });
    })).then(function () { if (bad.length) alert('Not a stat block file: ' + bad.join(', ')); });
  };
  $('vClear').onclick = function () { if (items.length && confirm('Remove all stat blocks from the viewer? (Your saved monsters and files are not deleted.)')) { items = []; persist(); draw(); } };
  $('vPrint').onclick = function () {
    document.body.classList.add('print-viewer');
    window.print();
    setTimeout(function () { document.body.classList.remove('print-viewer'); }, 500);
  };
  var cols = $('vCols');
  cols.value = lsGet(CKEY) || 'auto';
  function applyCols() { grid.dataset.cols = cols.value; lsSet(CKEY, cols.value); }
  cols.onchange = applyCols; applyCols();

  window.Viewer = { add: add, items: function () { return items; }, redraw: draw };
  draw();
})();

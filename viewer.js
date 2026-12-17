// Viewer: shows several stat blocks side by side.
// Sources: saved cloud monsters (stay up to date), JSON files, or a snapshot of the builder monster.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var KEY = 'ec-viewer', CKEY = 'ec-viewer-cols';
  var grid = $('vGrid'), empty = $('vEmpty'), search = $('vSearch');
  var items = [];
  try { items = JSON.parse(lsGet(KEY)) || []; } catch (e) { items = []; }
  function isItem(it) { return it.kind === 'item'; }
  items = items.filter(function (it) { return it && it.data && (it.data.format === 'EncounterCreatorStatBlock' || (isItem(it) && it.data.format === 'EncounterCreatorMagicItem')); });
  var warned = false;
  function persist() {
    if (lsSet(KEY, JSON.stringify(items))) { warned = false; return; }
    if (!warned) alert('The viewer list could not be saved in this browser (storage full or blocked). It stays until you close the page.');
    warned = true;
  }
  function newKey() { return Math.random().toString(36).slice(2, 10); }

  function add(it) {
    if (it.src === 'cloud' || (isItem(it) && it.id)) {
      var ex = items.filter(function (x) { return x.src === it.src && x.id === it.id && !!isItem(x) === !!isItem(it); })[0];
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
    if (isItem(it)) { if (window.MagicItems) window.MagicItems.open(it.id, it.data, 'viewer'); return; }
    var p = it.src === 'cloud' && window.ECCloud ? window.ECCloud.open(it.id) : null;
    Promise.resolve(p).then(function (r) {
      if (r === null || r === undefined) return importJSONData(it.data);   // not in the cloud list (e.g. logged out)
      return r;
    }).then(function (ok) { if (ok !== false && window.UI) window.UI.show('builder', 'viewer'); })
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
      if (isItem(it)) { src.textContent = it.src === 'file' ? 'item · file' : 'item'; src.title = it.src === 'file' ? 'Fixed copy' : 'Saved magic item – updates when you change it'; }
      tools.appendChild(src);
      tools.appendChild(btn('◀', 'Move left', function () { move(i, -1); }));
      tools.appendChild(btn('▶', 'Move right', function () { move(i, 1); }));
      tools.appendChild(btn('Edit', isItem(it) ? 'Open in Magic Items' : 'Open in the builder', function () { edit(it); }));
      tools.appendChild(btn('✕', 'Remove from viewer', function () { remove(i); }));
      var sb = document.createElement('div'); sb.className = isItem(it) ? 'sb mi' : 'sb';
      try { sb.innerHTML = isItem(it) ? (window.MagicItems ? MagicItems.html(it.data) : '') : statblockParts(it.data).html; } catch (e) { sb.textContent = 'Could not show this stat block.'; }
      card.appendChild(tools); card.appendChild(sb);
      // Size: drag the corner handle; double-click it to reset
      applySize(card, sb, it);
      var hd = document.createElement('div'); hd.className = 'vresize';
      hd.title = 'Drag to change width and height – double-click to reset';
      hd.setAttribute('aria-label', 'Resize stat block');
      hd.addEventListener('pointerdown', function (e) { startResize(e, hd, card, sb, it); });
      hd.addEventListener('dblclick', function () { delete it.w; delete it.h; persist(); applySize(card, sb, it); updReset(); });
      card.appendChild(hd);
      grid.appendChild(card);
    });
    if (typeof drawList === 'function' && list) drawList();
    updReset();
  }

  // ---- Card size (width / height) ----
  function applySize(card, sb, it) {
    card.style.width = it.w ? it.w + 'px' : '';
    sb.style.height = it.h ? it.h + 'px' : '';
    card.classList.toggle('sized', !!(it.w || it.h));
  }
  function startResize(e, hd, card, sb, it) {
    e.preventDefault(); hd.setPointerCapture(e.pointerId);
    var x0 = e.clientX, y0 = e.clientY, w0 = card.offsetWidth, h0 = sb.offsetHeight;
    var maxW = grid.clientWidth;
    document.body.classList.add('resizing');
    function mv(ev) {
      it.w = Math.round(Math.min(maxW, Math.max(240, w0 + ev.clientX - x0)));
      it.h = Math.round(Math.max(120, h0 + ev.clientY - y0));
      applySize(card, sb, it);
    }
    function up() {
      hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing'); persist(); updReset();
    }
    hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up);
  }
  function updReset() { $('vResetSizes').hidden = !items.some(function (x) { return x.w || x.h; }); }
  $('vResetSizes').onclick = function () { items.forEach(function (x) { delete x.w; delete x.h; }); persist(); draw(); };

  // ---- List of saved monsters (same style as in the builder) ----
  var list = $('vList'), lwrap = $('vListWrap'), ltog = $('vListToggle');
  var collapsed = lsGet('ec-vlist-collapsed') === '1';
  function cloudList() { return window.ECCloud ? window.ECCloud.list() : []; }
  function drawList() {
    var f = search.value.trim().toLowerCase(), all = cloudList();
    list.innerHTML = '';
    if (!window.ECCloud || !window.ECCloud.loggedIn()) {
      list.innerHTML = '<li class="empty">Log in on the Builder tab to see your saved monsters – or use “Open JSON files”.</li>';
    } else {
      var shown = all.filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (window.showSrd !== false || !m.source); });
      if (!shown.length) list.innerHTML = '<li class="empty">' + (all.length ? 'No match.' : 'No monsters saved yet.') + '</li>';
      shown.forEach(function (m) {
        var inView = items.some(function (x) { return x.src === 'cloud' && x.id === m.id; });
        var li = document.createElement('li'); if (inView) li.className = 'active';
        var open = document.createElement('button'); open.type = 'button'; open.className = 'open';
        open.innerHTML = '<b></b> <span></span>';
        open.querySelector('b').textContent = m.name || 'Unnamed';
        open.querySelector('span').textContent = 'CR ' + (m.cr || '?');
        if (m.source) { var bd = document.createElement('i'); bd.className = 'srdb'; bd.textContent = m.source; open.appendChild(bd); }
        open.title = inView ? 'Show it in the viewer' : 'Add to the viewer';
        open.onclick = function () {
          if (inView) { var ex = items.filter(function (x) { return x.src === 'cloud' && x.id === m.id; })[0]; flash(ex.key); }
          else add({ src: 'cloud', id: m.id, name: m.name, data: m.data });
        };
        var tg = document.createElement('button'); tg.type = 'button'; tg.className = 'ghost del';
        tg.textContent = inView ? 'Remove' : 'Add';
        tg.onclick = function () {
          if (inView) { items = items.filter(function (x) { return !(x.src === 'cloud' && x.id === m.id); }); persist(); draw(); }
          else add({ src: 'cloud', id: m.id, name: m.name, data: m.data });
        };
        li.appendChild(open); li.appendChild(tg); list.appendChild(li);
      });
    }
    var n = all.length;
    lwrap.hidden = collapsed;
    ltog.textContent = (collapsed ? 'Show list' : 'Hide list') + (n ? ' (' + n + ')' : '') + (collapsed ? ' ▾' : ' ▴');
    ltog.setAttribute('aria-expanded', String(!collapsed));
  }
  ltog.onclick = function () { collapsed = !collapsed; lsSet('ec-vlist-collapsed', collapsed ? '1' : '0'); drawList(); };
  search.addEventListener('input', drawList);
  search.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var first = list.querySelector('li:not(.active) .open') || list.querySelector('.open'); if (first) first.click(); }
    if (e.key === 'Escape') { search.value = ''; drawList(); }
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
      if (changed) { persist(); draw(); } else drawList();
    });
    drawList();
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
    if (fs.length) ECImport.handleFiles(fs, 'viewer').catch(function (err) { alert('Import failed: ' + err.message); });
  };
  window.addEventListener('ec-srd-filter', function () { drawList(); });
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

  // Saved magic items update live too
  window.addEventListener('ec-items', function (e) {
    var all = e.detail || [], changed = false;
    items.forEach(function (it) {
      if (!isItem(it) || it.src === 'file') return;
      var m = all.filter(function (x) { return x.p.id === it.id; })[0];
      if (m && JSON.stringify(m.p) !== JSON.stringify(it.data)) { it.data = JSON.parse(JSON.stringify(m.p)); it.name = m.p.name; changed = true; }
    });
    if (changed) { persist(); draw(); }
  });
  document.addEventListener('DOMContentLoaded', function () { if (items.some(isItem)) draw(); });
  function addMany(list) { list.forEach(function (it) { it.key = newKey(); items.push(it); }); persist(); draw(); }
  window.Viewer = { add: add, addMany: addMany, items: function () { return items; }, redraw: draw };
  draw();
})();

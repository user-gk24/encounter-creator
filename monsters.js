// My monsters: the list in the builder and saving of the monster in the form.
// Like magic items and session preps: in the cloud for friends, in this browser otherwise,
// saved shortly after every change (if Auto-save is on) with the same safety rules (store.js).
// An entry: { id, name, cr, source, shareId, data (the stat block), updated }
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function enabled() { return !window.AutoSave || window.AutoSave.enabled(); }
  function crLabel(d) { var i = Number(d && d.details && d.details.cr); return CR[i] ? CR[i][0] : '?'; }
  function updatedMs(u) { return typeof u === 'number' ? u : (u && u.toMillis ? u.toMillis() : (u && u.seconds ? u.seconds * 1000 : 0)); }
  function normalize(m) {
    m.id = m.id || newId();
    if (!m.data || m.data.format !== 'EncounterCreatorStatBlock') m.data = JSON.parse(JSON.stringify(EMPTY));
    m.name = m.data.basic.name || '';
    m.cr = crLabel(m.data); m.source = m.data.source || m.source || '';
    m.updated = updatedMs(m.updated);
    return m;
  }
  var EMPTY = collectJSON(), EMPTY_JSON = JSON.stringify(EMPTY);   // the empty form (scripts run before anything is loaded)
  function formEmpty(d) { return JSON.stringify(d) === EMPTY_JSON; }

  // ---- Storage + the monster in the form ----
  var cur = null, curWhere = null, loading = false;
  function msg(t) { $('cloudMsg').textContent = t || ''; }
  var S = ECStore.create({
    key: 'ec-monsters', draftKey: 'ec-monster-drafts', field: 'monster', titleKey: 'name', untitled: 'Unnamed monster', lastKey: 'ec-monster-last',
    cloud: function () { return window.ECCloud && window.ECCloud.monsters; },
    normalize: normalize, auto: enabled,
    setTitle: function (p, t) { p.name = t; p.data.basic.name = t; },
    getCur: function () { return cur; }, setCur: function (p) { cur = p; },
    getWhere: function () { return curWhere; }, setWhere: function (w) { curWhere = w; },
    onStatus: function (stat) { var e = $('mWhere'); if (e) { e.textContent = stat[0]; e.className = 'pwhere ' + (stat[1] || ''); } },
    onSaved: function () { drawList(); notify(); },
    onConflict: function (fresh, mine) {
      toForm(); drawList();
      alert('"' + (fresh.name || 'Unnamed monster') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.name + '".');
    },
    onReplaced: function () { toForm(); drawList(); },
    onAccount: function () { curWhere = null; toForm(); setStatus('New monster – saved as soon as you enter something', ''); drawList(); notify(); },
    onRestored: function (names) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); drawList(); },
    onChange: function () { if (!cur && formEmpty(collectJSON())) restoreLast(); drawList(); notify(); }
  });
  function all() { return S.all(); }
  var listeners = [];
  function notify() { listeners.forEach(function (f) { try { f(all()); } catch (e) { console.warn(e); } }); }
  function setStatus(t, cls) { var e = $('mWhere'); if (e) { e.textContent = t; e.className = 'pwhere ' + (cls || ''); } }

  // Form -> entry (every change). A new monster is only saved once something was entered.
  function fromForm() {
    if (loading) return;
    var d = collectJSON();
    if (!cur) {
      if (formEmpty(d)) return;
      cur = normalize({ id: newId(), data: d }); curWhere = S.cloudOK() ? 'cloud' : 'local';
      S.opened(); cur.updated = 0;
    }
    cur.data = d; cur.name = d.basic.name || ''; cur.cr = crLabel(d); cur.source = d.source || '';
    S.changed();
    if (!enabled()) setStatus('Unsaved changes – click “Save”', 'warn');
    drawListSoon();
  }
  $('f').addEventListener('input', fromForm);
  $('f').addEventListener('change', fromForm);
  function toForm() { loading = true; try { rawImport(cur ? cur.data : EMPTY); } finally { loading = false; } }

  // Before another monster is shown: save the current one (or ask, if Auto-save is off)
  function beforeSwitch() {
    if (!S.pending()) return true;
    if (enabled()) { S.persist(); return true; }
    return confirm('Discard the unsaved changes to "' + ((cur && cur.name) || 'Unnamed monster') + '"?');
  }
  function openEntry(x) {
    if (!beforeSwitch()) return false;
    cur = normalize(JSON.parse(JSON.stringify(x.p))); curWhere = x.where;
    S.opened(); toForm();
    lsSet('ec-monster-last', x.where + ':' + cur.id);
    drawList(); msg('');
    return true;
  }
  function newMonster() {
    if (!beforeSwitch()) return;
    S.closed(); cur = null; curWhere = null;
    loading = true; try { resetForm(); render(); } finally { loading = false; }
    setStatus('New monster – saved as soon as you enter something', '');
    drawList();
    $('name').focus();
  }
  function deleteEntry(x) {
    var m = x.p;
    if (!confirm('Delete "' + (m.name || 'Unnamed monster') + '"? This cannot be undone.')) return;
    if (x.where === 'cloud') window.ECCloud.monsters.remove(m.id).catch(function (e) { alert(e.message); });
    else if (!S.removeLocal(m.id)) alert('Could not save in this browser: its storage is full or blocked.');
    S.clearDraft(m.id);
    if (cur && cur.id === m.id) {   // the open monster: nothing may save it again
      S.closed(); cur = null;
      loading = true; try { resetForm(); render(); } finally { loading = false; }
      setStatus('Deleted', '');
    }
    msg('Deleted.'); drawList(); notify();
  }
  function moveToCloud(x) {
    S.moveToCloud(x.p).then(function () { msg('Moved to the cloud.'); drawList(); notify(); }, function (e) { alert('Could not move: ' + e.message); });
  }
  // Saves the monster in the form as a new entry now (import, Duplicate)
  function saveAsNew(data) {
    cur = normalize({ id: newId(), data: data }); curWhere = S.cloudOK() ? 'cloud' : 'local';
    S.startNew(); drawList();
  }
  function duplicate() {
    var d = JSON.parse(JSON.stringify(collectJSON()));
    d.basic.name = (d.basic.name || 'Unnamed monster') + ' (copy)'; delete d.source;
    if (!beforeSwitch()) return;
    loading = true; try { rawImport(d); } finally { loading = false; }
    saveAsNew(collectJSON()); msg('Copy created.');
  }

  // ---- Loading a monster from anywhere (file, viewer, share link …) ----
  // Every way of loading goes through importJSONData; it resolves false if the user cancels.
  var rawImport = window.importJSONData;
  window.importJSONData = function (obj) {
    if (!obj || obj.format !== 'EncounterCreatorStatBlock' || !obj.basic || !obj.abilities || !obj.details || !obj.sections)
      return Promise.reject(new Error('Unrecognized JSON stat block format.'));
    if (!beforeSwitch()) return Promise.resolve(false);
    loading = true; try { rawImport(obj); } finally { loading = false; }
    // not in the list yet: becomes a new entry with the first change (or via "Save to my monsters")
    cur = normalize({ id: newId(), data: collectJSON() }); curWhere = S.cloudOK() ? 'cloud' : 'local';
    S.opened(); cur.updated = 0;
    setStatus('Not in your list yet – saved with the first change', '');
    drawList();
    return Promise.resolve(true);
  };

  // ---- List ----
  var listT; function drawListSoon() { clearTimeout(listT); listT = setTimeout(drawList, 400); }
  function crIndex(m) { var i = Number(m.data && m.data.details && m.data.details.cr); return CR[i] ? i : -1; }
  var crF = $('mCrF'), tyF = $('mTypeF');
  crF.appendChild(new Option('All CR', ''));
  CR.forEach(function (c, i) { crF.appendChild(new Option('CR ' + c[0], String(i))); });
  tyF.appendChild(new Option('All types', ''));
  TYPES.forEach(function (t) { tyF.appendChild(new Option(t.charAt(0).toUpperCase() + t.slice(1), t)); });
  crF.value = lsGet('ec-mlist-cr') || ''; tyF.value = lsGet('ec-mlist-type') || '';
  crF.onchange = function () { lsSet('ec-mlist-cr', crF.value); drawList(); };
  tyF.onchange = function () { lsSet('ec-mlist-type', tyF.value); drawList(); };
  // also used by the viewer list
  function matches(m, f, cr, ty) {
    return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (window.showSrd !== false || !m.source)
      && (!cr || String(crIndex(m)) === cr) && (!ty || ((m.data.basic && m.data.basic.type) || '').toLowerCase() === ty);
  }
  function drawList() {
    var f = $('cloudSearch').value.trim().toLowerCase(), ul = $('cloudList');
    var list = all().filter(function (x) { return matches(x.p, f, crF.value, tyF.value); })
      .sort(function (a, b) { return (a.p.name || '').localeCompare(b.p.name || ''); });
    ul.innerHTML = '';
    if (!list.length) ul.innerHTML = '<li class="empty">' + (all().length ? 'No match.' : 'No monsters yet – fill in the form, it is saved automatically.') + '</li>';
    list.slice(0, 400).forEach(function (x) {
      var m = cur && x.p.id === cur.id ? cur : x.p, li = el('li');
      if (cur && x.p.id === cur.id) li.className = 'active';
      var open = btn('', 'Open', function () { openEntry(x); }, 'open');
      open.appendChild(el('b', '', m.name || 'Unnamed monster'));
      open.appendChild(el('span', '', ' CR ' + m.cr));
      if (m.source) open.appendChild(el('i', 'srdb', m.source));
      if (x.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) open.appendChild(el('i', 'srdb', 'this browser'));
      li.appendChild(open);
      if (x.where === 'local' && S.cloudOK()) li.appendChild(btn('To cloud', 'Move this monster to the cloud', function () { moveToCloud(x); }, 'ghost del'));
      if (x.where === 'cloud') li.appendChild(btn('Share', 'Copy a link anyone can open', function () { window.ECCloud.share(x.p).catch(function (e) { alert('Sharing failed: ' + e.message); }); }, 'ghost del'));
      li.appendChild(btn('Delete', 'Delete this monster', function () { deleteEntry(x); }, 'ghost del'));
      ul.appendChild(li);
    });
    if (list.length > 400) ul.appendChild(el('li', 'empty', (list.length - 400) + ' more – use the search.'));
  }
  $('cloudSearch').oninput = drawList;
  window.addEventListener('ec-srd-filter', drawList);

  // ---- Toolbar ----
  function bar() {
    var b = $('mBar'); b.innerHTML = '';
    b.appendChild(btn('Export JSON', 'Download this monster as a JSON file', function () { exportJSON(); }));
    var jp = btn('Download JPEG', 'Save the stat block as an image', function () { downloadJpeg(); }); jp.id = 'imgBtn'; b.appendChild(jp);
    var cp = btn('Copy as text', 'Copy the stat block as plain text', function () { copyText(cp); }); b.appendChild(cp);
    b.appendChild(btn('Print', 'Print the stat block', function () { UI.print('builder'); }));
    b.appendChild(btn('Add to viewer', 'Show this monster in the viewer', function () { toViewer(); }));
    b.appendChild(btn('Duplicate', 'Make a copy of this monster', duplicate));
    var sv = btn('Save', 'Save now (Auto-save is off)', function () { saveNow(); }, ''); sv.id = 'mSave'; sv.hidden = enabled(); b.appendChild(sv);
    var st = S.status(), wh = el('span', 'pwhere ' + st[1], cur ? st[0] : 'New monster – saved as soon as you enter something'); wh.id = 'mWhere'; b.appendChild(wh);
  }
  function saveNow() {
    if (!cur) { var d = collectJSON(); if (formEmpty(d)) return; saveAsNew(d); return; }
    S.changed(); S.persist();
  }
  window.addEventListener('ec-autosave', function () { var sv = $('mSave'); if (sv) sv.hidden = enabled(); if (enabled() && S.pending()) S.persist(); });
  // The monster in the form as a viewer card: the saved one (stays up to date) or a fixed copy
  function current() {
    var d = collectJSON(), saved = !!cur && !S.pending() && all().some(function (x) { return x.p.id === cur.id; });
    return { id: cur ? cur.id : null, saved: saved, data: d, name: d.basic.name };
  }
  function toViewer() {
    if (!window.Viewer) return;
    if (S.pending() && enabled()) S.persist();
    var c = current();
    window.Viewer.add(c.saved ? { src: 'cloud', id: c.id, name: c.name, data: c.data } : { src: 'builder', name: c.name, data: c.data });
    if (window.UI) UI.show('viewer', 'builder');
  }

  function restoreLast() {
    var last = (lsGet('ec-monster-last') || '').split(':'), hit = all().filter(function (x) { return x.where === last[0] && x.p.id === last[1]; })[0];
    if (hit) openEntry(hit);
  }
  $('mNew').onclick = newMonster;
  $('mImport').onclick = function () { $('mFiles').click(); };
  $('mFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'builder').catch(function (err) { alert('Import failed: ' + err.message); });
  };
  // Stop the list controls from counting as changes of the form
  $('cloud').addEventListener('input', function (e) { e.stopPropagation(); });
  $('cloud').addEventListener('change', function (e) { e.stopPropagation(); });

  S.start();
  window.Monsters = {
    list: function () { return all().map(function (x) { return x.p; }); },
    find: function (id) { var x = all().filter(function (y) { return y.p.id === id; })[0]; return x ? x.p : null; },
    open: function (id) { var x = all().filter(function (y) { return y.p.id === id; })[0]; return Promise.resolve(x ? openEntry(x) : null); },
    onChange: function (fn) { listeners.push(fn); },
    current: current, matches: matches, crIndex: crIndex,
    // the monster just loaded from a file: put it into the list now
    saveCurrent: function () { if (cur && !all().some(function (x) { return x.p.id === cur.id; })) saveAsNew(collectJSON()); },
    // import dialog: many monsters at once; mode = skip | replace | both (for the same name)
    saveMany: function (list, mode, onProgress) {
      var have = {}; all().forEach(function (x) { have[(x.p.name || '').toLowerCase()] = x; });
      var cloud = S.cloudOK(), saved = 0, replaced = 0, skipped = 0, todo = [];
      list.forEach(function (d) {
        var ex = have[(d.basic.name || '').toLowerCase()];
        if (ex && mode === 'skip') { skipped++; return; }
        var e = normalize({ id: ex && mode === 'replace' ? ex.p.id : newId(), shareId: ex && mode === 'replace' ? ex.p.shareId : undefined, data: d, updated: Date.now() });
        if (ex && mode === 'replace') replaced++; else saved++;
        todo.push(e);
      });
      var done = 0, step = function () {
        if (done >= todo.length) return Promise.resolve();
        var part = todo.slice(done, done + 10); done += part.length;
        return (cloud ? Promise.all(part.map(function (e) { return S.put(e, 'cloud'); })) : S.put(part[0], 'local').then(function () {
          return part.slice(1).reduce(function (p, e) { return p.then(function () { return S.put(e, 'local'); }); }, Promise.resolve());
        })).then(function () { if (onProgress) onProgress(done, todo.length); return step(); });
      };
      return step().then(function () { drawList(); notify(); return { saved: saved, replaced: replaced, skipped: skipped, where: cloud ? 'cloud' : 'local' }; });
    }
  };
  bar();
  if (!cur) restoreLast();
  drawList();
})();

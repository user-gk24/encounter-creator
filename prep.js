// Session Prep: plan a session as a list of building blocks (scenes).
// Block types: combat, riddle, story, combat + riddle, lore, other (own label).
// Combat: monsters from your list with count + XP. Riddle: solution + hints.
// Story: text parts and people (from the session's people list) in any order.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(label, title, fn, cls) { var b = el('button', cls == null ? 'ghost' : cls, label); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.onclick = fn; return b; }
  var TYPES = [['combat', 'Combat'], ['riddle', 'Riddle'], ['story', 'Story'], ['combat+riddle', 'Combat + Riddle'], ['lore', 'Lore'], ['other', 'Other']];
  var typeName = function (b) { return b.type === 'other' ? (b.customType || 'Other') : (TYPES.filter(function (t) { return t[0] === b.type; })[0] || [0, 'Other'])[1]; };
  var hasMon = function (t) { return t === 'combat' || t === 'combat+riddle'; };
  var hasRid = function (t) { return t === 'riddle' || t === 'combat+riddle'; };
  var hasStory = function (t) { return t === 'story'; };
  function xpOf(data) { var i = Number(data && data.details && data.details.cr) || 0; return (CR[i] || CR[0])[1]; }
  function crOf(data) { var i = Number(data && data.details && data.details.cr) || 0; return (CR[i] || CR[0])[0]; }

  // ---- People / locations helpers ----
  var KINDS = { npc: { list: 'npcs', label: 'People', one: 'person', cls: 'pnpcs', row: 'pnpc', ph: 'Who they are, look, motivation …' },
                loc: { list: 'locations', label: 'Locations', one: 'location', cls: 'plocs', row: 'ploc', ph: 'What it looks like, who is there …' } };
  function findIn(kind, id) { return cur ? cur[KINDS[kind].list].filter(function (x) { return x.id === id; })[0] : null; }
  function nameOf(kind, id, fallback) { var x = findIn(kind, id); return x ? (x.name || (kind === 'npc' ? 'Unnamed person' : 'Unnamed location')) : (fallback || (kind === 'npc' ? 'Removed person' : 'Removed location')); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function ql(kind, id, labelHtml) { return '<button type="button" class="ql ql-' + kind + '" data-k="' + kind + '" data-id="' + esc(id) + '" title="Show in the list">' + labelHtml + '</button>'; }
  // Text with line breaks and @mentions of people/locations as quicklinks
  function txtL(s) {
    var h = esc(s || '');
    if (cur && h.indexOf('@') > -1) {
      var names = [];
      ['npc', 'loc'].forEach(function (k) { cur[KINDS[k].list].forEach(function (x) { if (x.name.trim()) names.push({ k: k, id: x.id, name: esc(x.name.trim()) }); }); });
      names.sort(function (a, b) { return b.name.length - a.name.length; });
      if (names.length) {
        var re = new RegExp('@(' + names.map(function (n) { return escRe(n.name); }).join('|') + ')', 'gi');
        h = h.replace(re, function (m, g) { var n = names.filter(function (x) { return x.name.toLowerCase() === g.toLowerCase(); })[0]; return ql(n.k, n.id, g); });
      }
    }
    return h.replace(/\r?\n/g, '<br>');
  }

  // ---- Data ----
  function newPrep() { return { format: 'EncounterCreatorSessionPrep', version: 1, id: newId(), title: '', date: '', notes: '', npcs: [], locations: [], blocks: [], updated: Date.now() }; }
  function newBlock(type) { return { id: newId(), type: type || 'story', customType: '', title: '', location: '', locationId: '', locationName: '', locationNote: '', description: '', images: [], monsters: [], items: [], riddle: { solution: '', hints: [] }, story: [] }; }
  function normalize(p) {
    p.format = 'EncounterCreatorSessionPrep'; p.version = p.version || 1; p.id = p.id || newId();
    p.title = p.title || ''; p.date = p.date || ''; p.notes = p.notes || ''; p.npcs = p.npcs || []; p.blocks = p.blocks || [];
    p.locations = p.locations || [];
    p.npcs.concat(p.locations).forEach(function (n) { n.id = n.id || newId(); n.name = n.name || ''; n.description = n.description || ''; });
    p.blocks.forEach(function (b) {
      var d = newBlock(b.type); Object.keys(d).forEach(function (k) { if (b[k] == null) b[k] = d[k]; });
      b.riddle.hints = b.riddle.hints || []; b.riddle.solution = b.riddle.solution || '';
      b.images = (b.images || []).filter(function (x) { return x && x.id; }); b.images.forEach(function (x) { x.caption = x.caption || ''; x.size = ['s', 'm', 'l', 'full'].indexOf(x.size) > -1 ? x.size : 'm'; });
      b.monsters.forEach(function (m) { m.count = Math.max(1, Number(m.count) || 1); });
      b.items = (b.items || []).filter(function (x) { return x && x.data; });
      b.story.forEach(function (s) { s.kind = s.kind === 'npc' || s.kind === 'loc' ? s.kind : 'text'; s.text = s.text || ''; });
      // Old free-text locations become entries of the location list
      if (b.location && !b.locationId) {
        var nm = String(b.location).trim(), ex = p.locations.filter(function (l) { return l.name.toLowerCase() === nm.toLowerCase(); })[0];
        if (!ex) { ex = { id: newId(), name: nm, description: '' }; p.locations.push(ex); }
        b.locationId = ex.id; b.locationName = ex.name; b.location = '';
      }
    });
    return p;
  }

  // ---- Storage: cloud for friends, this browser otherwise ----
  var local = [];
  try { local = (JSON.parse(lsGet('ec-preps')) || []).map(normalize); } catch (e) { local = []; }
  function saveLocalAll() { lsSet('ec-preps', JSON.stringify(local)); }
  var cloudPreps = [];
  function cloudOK() { return !!(window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend() && window.ECCloud.preps); }
  function allPreps() {
    return cloudPreps.map(function (p) { return { where: 'cloud', p: p }; }).concat(local.map(function (p) { return { where: 'local', p: p }; }));
  }
  var cur = null, curWhere = null, mode = lsGet('ec-prep-mode') === 'read' ? 'read' : 'edit';
  var saveTimer = null, retryT = null;
  // Save bookkeeping: base = "updated" of the version this tab started from,
  // seq/savedSeq = edit counter (dirty while they differ)
  var base = 0, seq = 0, savedSeq = 0, saving = false, stat = ['', ''];
  function msg(t) { $('pMsg').textContent = t || ''; }
  function dirty() { return seq !== savedSeq; }
  function cloudSynced() { return !!(window.ECCloud && window.ECCloud.preps && (!window.ECCloud.preps.synced || window.ECCloud.preps.synced())); }
  function hhmm() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function setStatus(t, cls) { stat = [t, cls || '']; var e = $('pWhere'); if (e) { e.textContent = t; e.className = 'pwhere ' + (cls || ''); } }
  function idleStatus() { return curWhere === 'cloud' ? 'Saved in the cloud' : 'Saved in this browser'; }

  // ---- Drafts: every unsaved state is kept in this browser until it is safely stored ----
  function drafts() { try { return JSON.parse(lsGet('ec-prep-drafts')) || {}; } catch (e) { return {}; } }
  function setDraft(p, where, b) { var d = drafts(); d[p.id] = { where: where, base: b, prep: p, at: Date.now() }; lsSet('ec-prep-drafts', JSON.stringify(d)); }
  function clearDraft(id, upd) { var d = drafts(); if (d[id] && (upd == null || (d[id].prep.updated || 0) <= upd)) { delete d[id]; lsSet('ec-prep-drafts', JSON.stringify(d)); } }

  // ---- Version history (IndexedDB, this browser only) ----
  var HIST_MAX = 40, histAt = {};
  function histDB() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no IndexedDB'));
      var r = indexedDB.open('ec-prep-history', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('v', { keyPath: 'k', autoIncrement: true }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
  }
  function histAll(pid) {
    return histDB().then(function (db) { return new Promise(function (res) {
      var out = [], q = db.transaction('v').objectStore('v').openCursor();
      q.onsuccess = function () { var c = q.result; if (!c) return res(out); if (!pid || (c.value.prep && c.value.prep.id === pid)) out.push(c.value); c.continue(); };
      q.onerror = function () { res(out); };
    }); }).catch(function () { return []; });
  }
  function histAdd(p, why, force) {
    if (!p || !p.id) return Promise.resolve();
    var now = Date.now();
    if (!force && histAt[p.id] && now - histAt[p.id] < 3 * 60000) return Promise.resolve();   // at most every 3 minutes
    histAt[p.id] = now;
    var rec = { at: now, why: why || '', prep: JSON.parse(JSON.stringify(p)) };
    return histDB().then(function (db) { return new Promise(function (res) {
      var tx = db.transaction('v', 'readwrite'), st = tx.objectStore('v'); st.add(rec);
      var mine = [], q = st.openCursor();
      q.onsuccess = function () { var c = q.result; if (!c) { mine.sort(function (a, b) { return b.at - a.at; }); mine.slice(HIST_MAX).forEach(function (x) { st.delete(x.k); }); return; } if (c.value.prep && c.value.prep.id === p.id) mine.push(c.value); c.continue(); };
      tx.oncomplete = res; tx.onerror = res;
    }); }).catch(function () {});
  }

  function persistNow() {
    clearTimeout(saveTimer); saveTimer = null; clearTimeout(retryT); retryT = null;
    if (!cur || !dirty()) return Promise.resolve();
    cur.updated = Math.max(Date.now(), base + 1);
    var snap = JSON.parse(JSON.stringify(cur)), where = curWhere, mySeq = seq;
    setDraft(snap, where, base);   // crash / connection protection until saved
    if (where !== 'cloud') {
      var i = local.findIndex(function (p) { return p.id === snap.id; });
      if (i < 0) local.unshift(snap); else local[i] = snap;
      saveLocalAll(); base = snap.updated; savedSeq = mySeq; clearDraft(snap.id, snap.updated);
      lsSet('ec-prep-last', 'local:' + snap.id); histAdd(snap, 'saved');
      setStatus('Saved in this browser', 'ok');
      return Promise.resolve();
    }
    lsSet('ec-prep-last', 'cloud:' + snap.id);
    // Never switch to "this browser" silently: wait for the cloud and try again
    if (!cloudOK() || !cloudSynced()) { setStatus('Not in the cloud yet – waiting for login/connection (kept safe in this browser)', 'warn'); return Promise.resolve(); }
    if (saving) { saveTimer = setTimeout(persistNow, 700); return Promise.resolve(); }
    var fresh = cloudPreps.filter(function (p) { return p.id === snap.id; })[0];
    if (fresh && (fresh.updated || 0) > base) return conflictCopy(fresh);
    saving = true; base = snap.updated; setStatus('Saving …', '');
    return window.ECCloud.preps.save(snap).then(function () {
      saving = false; if (seq === mySeq) savedSeq = mySeq;
      clearDraft(snap.id, snap.updated); histAdd(snap, 'saved');
      if (dirty()) saveTimer = setTimeout(persistNow, 700); else setStatus('Saved in the cloud · ' + hhmm(), 'ok');
    }).catch(function (e) {
      saving = false;
      setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
      retryT = setTimeout(persistNow, 15000);
    });
  }
  // The cloud version was changed somewhere else (other device / other tab) while this one has
  // unsaved changes: keep both – the changes here become a separate copy.
  function conflictCopy(fresh) {
    var mine = JSON.parse(JSON.stringify(cur)), oldId = mine.id;
    histAdd(mine, 'conflict', true);
    mine.id = newId(); mine.title = (mine.title || 'Untitled session') + ' (my changes ' + hhmm() + ')'; mine.updated = Date.now();
    clearDraft(oldId);
    cur = mine; base = 0; setDraft(mine, 'cloud', 0);
    saving = true;
    return window.ECCloud.preps.save(mine).then(function () {
      saving = false; base = mine.updated; savedSeq = seq; clearDraft(mine.id, mine.updated);
      lsSet('ec-prep-last', 'cloud:' + mine.id); draw(); drawList();
      setStatus('Saved in the cloud · ' + hhmm(), 'ok');
      alert('"' + (fresh.title || 'Untitled session') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.title + '".');
    }).catch(function (e) {
      saving = false; setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
      retryT = setTimeout(persistNow, 15000);
    });
  }
  function schedule() { seq++; clearTimeout(saveTimer); saveTimer = setTimeout(persistNow, 900); }
  function pending() { return !!cur && dirty(); }
  window.addEventListener('pagehide', function () { if (pending()) persistNow(); });
  window.addEventListener('beforeunload', function (e) {
    if (!pending()) return;
    persistNow();
    e.preventDefault(); e.returnValue = '';   // the browser asks "Leave site?" – the changes are kept in this browser anyway
  });

  // ---- List of session preps ----
  var listCollapsed = lsGet('ec-plist-collapsed') === '1';
  function drawList() {
    var f = $('pSearch').value.trim().toLowerCase(), ul = $('pList'), all = allPreps();
    ul.innerHTML = '';
    var shown = all.filter(function (x) { return !f || (x.p.title || '').toLowerCase().indexOf(f) > -1; });
    if (!shown.length) ul.innerHTML = '<li class="empty">' + (all.length ? 'No match.' : 'No session preps yet – click “New session prep”.') + '</li>';
    shown.forEach(function (x) {
      var p = cur && x.p.id === cur.id ? cur : x.p;
      var li = el('li'); if (cur && x.p.id === cur.id) li.className = 'active';
      var open = btn('', 'Open', function () { openPrep(x.p, x.where); }, 'open');
      open.appendChild(el('b', '', p.title || 'Untitled session'));
      open.appendChild(el('span', '', ' ' + [p.date, p.blocks.length + ' block' + (p.blocks.length === 1 ? '' : 's')].filter(Boolean).join(' · ')));
      if (x.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) open.appendChild(el('i', 'srdb', 'this browser'));
      li.appendChild(open);
      if (x.where === 'local' && cloudOK()) li.appendChild(btn('To cloud', 'Move this session prep to the cloud', function () { moveToCloud(x.p); }, 'ghost del'));
      li.appendChild(btn('Delete', 'Delete this session prep', function () { deletePrep(x.p, x.where); }, 'ghost del'));
      ul.appendChild(li);
    });
    $('pListWrap').hidden = listCollapsed;
    $('pListToggle').textContent = (listCollapsed ? 'Show list' : 'Hide list') + (all.length ? ' (' + all.length + ')' : '') + (listCollapsed ? ' ▾' : ' ▴');
  }
  $('pListToggle').onclick = function () { listCollapsed = !listCollapsed; lsSet('ec-plist-collapsed', listCollapsed ? '1' : '0'); drawList(); };
  $('pSearch').oninput = drawList;
  function openPrep(p, where) {
    if (pending()) persistNow();
    if (!cur || cur.id !== p.id) { openB = {}; openE = {}; }
    cur = normalize(JSON.parse(JSON.stringify(p))); curWhere = where;
    base = cur.updated || 0; seq = savedSeq = 0; setStatus(idleStatus(), '');
    lsSet('ec-prep-last', where + ':' + cur.id);
    refreshMonsters();   // only for the display – saved with the next real change
    draw(); drawList(); msg('');
  }
  function deletePrep(p, where) {
    if (!confirm('Delete the session prep "' + (p.title || 'Untitled session') + '"? This cannot be undone.')) return;
    var pics = allImageIds(p);
    setTimeout(function () { pics.forEach(function (id) { if (!usedElsewhere(id, p.id)) ECImages.remove(id); }); }, 0);
    if (where === 'cloud') window.ECCloud.preps.remove(p.id).catch(function (e) { alert(e.message); });
    else { local = local.filter(function (x) { return x.id !== p.id; }); saveLocalAll(); }
    if (p.id) clearDraft(p.id);
    if (cur && cur.id === p.id) { clearTimeout(saveTimer); saveTimer = null; cur = null; seq = savedSeq = 0; draw(); }
    drawList();
  }
  function moveToCloud(p) {
    var src = cur && cur.id === p.id ? cur : p;
    Promise.all(allImageIds(src).map(function (id) { return ECImages.toCloud(id); })).then(function () { return window.ECCloud.preps.save(src); }).then(function () {
      local = local.filter(function (x) { return x.id !== p.id; }); saveLocalAll();
      if (cur && cur.id === p.id) { curWhere = 'cloud'; base = src.updated || 0; savedSeq = seq; setStatus(idleStatus(), 'ok'); }
      msg('Moved to the cloud.'); drawList(); draw();
    }).catch(function (e) { alert('Could not move: ' + e.message); });
  }
  $('pNew').onclick = function () {
    if (pending()) persistNow();
    cur = newPrep(); curWhere = cloudOK() ? 'cloud' : 'local'; base = 0; seq = 1; savedSeq = 0;
    cur.blocks.push(newBlock('story'));
    mode = 'edit'; lsSet('ec-prep-mode', 'edit');
    persistNow(); draw(); drawList();
    var t = $('pEditor').querySelector('.ptitle'); if (t) t.focus();
  };
  $('pImport').onclick = function () { $('pFiles').click(); };
  $('pFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'prep').catch(function (err) { alert('Import failed: ' + err.message); });
  };

  // ---- Monster helpers ----
  function cloudList() { return window.ECCloud ? window.ECCloud.list() : []; }
  // Keep monster copies up to date with your saved monsters
  function refreshMonsters() {
    if (!cur) return false;
    var list = cloudList(), changedAny = false;
    cur.blocks.forEach(function (b) {
      b.monsters.forEach(function (m) {
        if (!m.ref) return;
        var c = list.filter(function (x) { return x.id === m.ref; })[0];
        if (c && JSON.stringify(c.data) !== JSON.stringify(m.data)) { m.data = c.data; m.name = c.name; changedAny = true; }
      });
    });
    return changedAny;
  }
  function addMonster(b, entry) {
    var ex = b.monsters.filter(function (m) { return entry.ref ? m.ref === entry.ref : (!m.ref && m.name === entry.name); })[0];
    if (ex) ex.count++; else b.monsters.push({ ref: entry.ref || null, name: entry.name || 'Unnamed', count: 1, data: entry.data });
    changed(true);
  }
  function editMonster(m) {
    var p = m.ref && window.ECCloud ? window.ECCloud.open(m.ref) : null;
    Promise.resolve(p).then(function (r) { return r == null ? importJSONData(m.data) : r; })
      .then(function (ok) { if (ok !== false && window.UI) UI.show('builder', 'prep'); })
      .catch(function (e) { alert('Could not open: ' + e.message); });
  }
  function toViewer(b) {
    if (!window.Viewer) return;
    b.monsters.forEach(function (m) { Viewer.add(m.ref ? { src: 'cloud', id: m.ref, name: m.name, data: m.data } : { src: 'file', name: m.name, data: m.data }); });
    if (window.UI) UI.show('viewer', 'prep');
  }

  // ---- Change handling ----
  // structural=true -> redraw the editor; text edits only save
  function changed(structural) { schedule(); if (structural) draw(); else drawListSoon(); }
  var listTimer; function drawListSoon() { clearTimeout(listTimer); listTimer = setTimeout(drawList, 400); }
  function bindText(input, obj, key) {
    input.value = obj[key] || '';
    input.addEventListener('input', function () { obj[key] = input.value; changed(false); });
    return input;
  }
  function field(label, input) { var l = el('label', 'pf'); l.appendChild(document.createTextNode(label)); l.appendChild(input); return l; }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; changed(true); }

  // ---- Editor ----
  var collapsed = {};
  var openB = {}, openE = {};   // read mode: which blocks / side entries are expanded (default: all collapsed)
  function draw() {
    var root = $('pEditor'), sy = root.closest('.pane') ? root.closest('.pane').scrollTop : 0;
    root.innerHTML = '';
    if (!cur) { root.appendChild(el('p', 'vempty', 'Open a session prep from the list or create a new one.')); return; }
    // Toolbar
    var bar = el('div', 'pbar');
    var seg = el('div', 'pseg');
    ['edit', 'read'].forEach(function (m) { seg.appendChild(btn(m === 'edit' ? 'Edit' : 'Read', m === 'edit' ? 'Edit mode' : 'Read mode for the table', function () { mode = m; lsSet('ec-prep-mode', m); draw(); }, mode === m ? '' : 'ghost')); });
    bar.appendChild(seg);
    if (mode === 'read') {
      bar.appendChild(btn('Expand all', 'Open all blocks and entries', function () { setAll(true); }));
      bar.appendChild(btn('Collapse all', 'Close all blocks and entries', function () { setAll(false); }));
    }
    bar.appendChild(btn('Export JSON', 'Download this session prep as a JSON file', exportPrep));
    bar.appendChild(btn('Print', 'Print the read view', printPrep));
    bar.appendChild(btn('Versions', 'Earlier versions of this session prep (stored in this browser)', showVersions));
    var wh = el('span', 'pwhere ' + stat[1], stat[0] || idleStatus()); wh.id = 'pWhere'; bar.appendChild(wh);
    root.appendChild(bar);
    if (mode === 'read') { var rv = el('div', 'preadwrap'); rv.id = 'pRead'; root.appendChild(rv); drawRead(); return; }

    var gridE = el('div', 'pgrid'), main = el('div', 'pmain'), side = el('aside', 'pside');
    gridE.appendChild(main); gridE.appendChild(el('div', 'psplit')); gridE.appendChild(side); root.appendChild(gridE); wireSplit(gridE);
    // Session details
    var head = el('fieldset', 'phead'); head.appendChild(el('legend', '', 'Session'));
    var g = el('div', 'grid');
    var t = el('input', 'ptitle'); t.placeholder = 'e.g. Session 12 – The Sunken Temple'; var tl = field('Title', bindText(t, cur, 'title')); g.appendChild(tl);
    var dt = el('input'); dt.type = 'date'; g.appendChild(field('Date (optional)', bindText(dt, cur, 'date')));
    var nt = el('textarea'); nt.placeholder = 'Goals, reminders, loot …'; var nl = field('Notes (optional)', bindText(nt, cur, 'notes')); nl.classList.add('wide'); g.appendChild(nl);
    head.appendChild(g); head.appendChild(el('p', 'hint', 'Tip: write @ and a name (e.g. @Captain Rhea) in any text to link a person or location.'));
    main.appendChild(head);
    side.appendChild(drawListEditor('npc')); side.appendChild(drawListEditor('loc'));
    root = main;

    // Blocks
    cur.blocks.forEach(function (b, i) { root.appendChild(drawBlock(b, i)); });
    var add = el('div', 'padd'); add.appendChild(el('span', '', 'Add block:'));
    TYPES.forEach(function (t) {
      add.appendChild(btn('+ ' + t[1], 'Add a ' + t[1] + ' block', function () {
        var nb = newBlock(t[0]); cur.blocks.push(nb); changed(true);
        var c = $('pEditor').querySelector('[data-block="' + nb.id + '"] .pbtitle'); if (c) c.focus();
      }));
    });
    root.appendChild(add);
    if (root.closest('.pane')) root.closest('.pane').scrollTop = sy;
  }

  function drawListEditor(kind) {
    var K = KINDS[kind], arr = cur[K.list];
    var box = el('fieldset', K.cls); box.appendChild(el('legend', '', K.label + ' (' + arr.length + ')'));
    arr.forEach(function (n, i) {
      var row = el('div', K.row);
      var nm = el('input'); nm.placeholder = 'Name'; bindText(nm, n, 'name');
      nm.addEventListener('change', function () { draw(); });
      var ds = el('textarea'); ds.rows = 2; ds.placeholder = K.ph; bindText(ds, n, 'description');
      var top = el('div', 'top'); top.appendChild(nm);
      top.appendChild(btn('✕', 'Remove ' + K.one, function () {
        var used = cur.blocks.some(function (b) { return (kind === 'loc' && b.locationId === n.id) || b.story.some(function (s) { return s.kind === kind && (s.npcId === n.id || s.locId === n.id); }); });
        if (used && !confirm((n.name || 'This ' + K.one) + ' is used in blocks. Remove anyway? (The name stays where it is used.)')) return;
        cur.blocks.forEach(function (b) {
          if (kind === 'loc' && b.locationId === n.id) b.locationName = n.name;
          b.story.forEach(function (s) { if (s.npcId === n.id) s.npcName = n.name; if (s.locId === n.id) s.locName = n.name; });
        });
        arr.splice(i, 1); changed(true);
      }, 'ghost rmsub'));
      row.appendChild(top); row.appendChild(ds); box.appendChild(row);
    });
    box.appendChild(btn('+ ' + capW(K.one), 'Add a ' + K.one, function () {
      arr.push({ id: newId(), name: '', description: '' }); changed(true);
      var r = $('pEditor').querySelectorAll('.' + K.row + ' input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    return box;
  }
  function capW(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // Dropdown of people or locations, with "New …" at the end
  function pickSelect(kind, value, fallbackName, onPick, firstLabel) {
    var K = KINDS[kind], sel = el('select');
    if (firstLabel != null) { var o0 = el('option', '', firstLabel); o0.value = ''; sel.appendChild(o0); }
    cur[K.list].forEach(function (n) { var o = el('option', '', n.name || 'Unnamed ' + K.one); o.value = n.id; sel.appendChild(o); });
    if (value && !findIn(kind, value)) { var ox = el('option', '', (fallbackName || 'Removed ' + K.one) + ' (not in list)'); ox.value = value; sel.insertBefore(ox, firstLabel != null ? sel.children[1] || null : sel.firstChild); }
    var on = el('option', '', 'New ' + K.one + '…'); on.value = '__new'; sel.appendChild(on);
    sel.value = value || '';
    sel.onchange = function () {
      var v = sel.value;
      if (v === '__new') {
        var name = prompt('Name of the new ' + K.one + ':');
        if (!name || !name.trim()) { sel.value = value || ''; return; }
        var n = { id: newId(), name: name.trim(), description: '' }; cur[K.list].push(n); v = n.id;
        onPick(v); changed(true); return;
      }
      onPick(v);
    };
    return sel;
  }

  function drawBlock(b, i) {
    var box = el('fieldset', 'pblock'); box.dataset.block = b.id; box.dataset.type = b.type;
    var lg = el('legend', '', (i + 1) + '. ' + typeName(b) + (b.title ? ' – ' + b.title : '')); box.appendChild(lg);
    var top = el('div', 'ptop');
    var ts = el('select', 'ptype'); ts.setAttribute('aria-label', 'Block type');
    TYPES.forEach(function (t) { var o = el('option', '', t[1]); o.value = t[0]; ts.appendChild(o); }); ts.value = b.type;
    ts.onchange = function () { b.type = ts.value; changed(true); };
    top.appendChild(ts);
    if (b.type === 'other') { var ct = el('input', 'pctype'); ct.placeholder = 'Own type, e.g. Shopping'; bindText(ct, b, 'customType'); ct.addEventListener('input', function () { lg.textContent = (i + 1) + '. ' + typeName(b) + (b.title ? ' – ' + b.title : ''); }); top.appendChild(ct); }
    top.appendChild(btn('▲', 'Move up', function () { move(cur.blocks, i, -1); }));
    top.appendChild(btn('▼', 'Move down', function () { move(cur.blocks, i, 1); }));
    top.appendChild(btn('Duplicate', 'Duplicate block', function () { var c = JSON.parse(JSON.stringify(b)); c.id = newId(); cur.blocks.splice(i + 1, 0, c); changed(true); }));
    top.appendChild(btn(collapsed[b.id] ? 'Expand' : 'Collapse', 'Show or hide the details', function () { collapsed[b.id] = !collapsed[b.id]; draw(); }));
    top.appendChild(btn('Remove', 'Remove block', function () { if (confirm('Remove this block?')) { cur.blocks.splice(i, 1); changed(true); } }, 'ghost rm'));
    box.appendChild(top);
    if (collapsed[b.id]) return box;
    var g = el('div', 'grid');
    var ti = el('input', 'pbtitle'); ti.placeholder = 'e.g. Ambush at the bridge'; bindText(ti, b, 'title');
    ti.addEventListener('input', function () { lg.textContent = (i + 1) + '. ' + typeName(b) + (b.title ? ' – ' + b.title : ''); });
    g.appendChild(field('Title', ti));
    var ls = pickSelect('loc', b.locationId, b.locationName, function (v) { b.locationId = v; b.locationName = nameOf('loc', v, ''); schedule(); }, '— no location —');
    ls.classList.add('plocsel'); g.appendChild(field('Location', ls));
    var ln = el('input', 'plocnote'); ln.placeholder = 'Details at this place (optional), e.g. north gate, at night'; var lnl = field('Location details', bindText(ln, b, 'locationNote')); lnl.classList.add('wide'); g.appendChild(lnl);
    var de = el('textarea', 'pdesc'); de.placeholder = 'What happens here …'; var dl = field('Description', bindText(de, b, 'description')); dl.classList.add('wide'); g.appendChild(dl);
    box.appendChild(g);
    box.appendChild(drawImages(b));
    if (hasMon(b.type)) box.appendChild(drawMonsters(b));
    if (hasRid(b.type)) box.appendChild(drawRiddle(b));
    if (hasStory(b.type)) box.appendChild(drawStory(b));
    box.appendChild(drawLoot(b));
    return box;
  }

  // ---- Images ----
  function imgWhere() { return curWhere === 'cloud' && cloudOK() ? 'cloud' : 'local'; }
  function allImageIds(p) { var s = []; (p.blocks || []).forEach(function (b) { (b.images || []).forEach(function (x) { s.push(x.id); }); }); return s; }
  function usedElsewhere(id, exceptPrepId) {
    if (cur && cur.id !== exceptPrepId && allImageIds(cur).indexOf(id) > -1) return true;
    return allPreps().some(function (x) { return x.p.id !== exceptPrepId && (!cur || x.p.id !== cur.id) && allImageIds(x.p).indexOf(id) > -1; });
  }
  function addImages(b, files) {
    files = [].filter.call(files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    msg('Adding ' + files.length + ' image' + (files.length === 1 ? '' : 's') + '…');
    var where = imgWhere();
    files.reduce(function (pr, f) {
      return pr.then(function () {
        return ECImages.fromFile(f).then(function (rec) { return ECImages.put(rec, where).then(function (id) { b.images.push({ id: id, caption: f.name && !/^image\.\w+$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, '') : '', w: rec.w, h: rec.h, size: 'm' }); changed(true); }); });
      });
    }, Promise.resolve()).then(function () { msg('Image added.'); }).catch(function (e) { msg(''); alert('Could not add image: ' + e.message); });
  }
  function hydrate(root) {
    [].forEach.call(root.querySelectorAll('img[data-img]:not([src])'), function (im) {
      var blk = im.closest('details.rblock'); if (blk && !blk.open) return;   // load when the block is opened
      ECImages.get(im.dataset.img).then(function (r) { if (r) im.src = r.d; else im.alt = 'Image not found'; });
    });
  }
  function drawImages(b) {
    var sec = el('div', 'psec pimgsec'); sec.appendChild(el('div', 'pshead', 'Images'));
    var grid = el('div', 'pimgs');
    b.images.forEach(function (x, i) {
      var f = el('figure', 'pimg');
      var bt = el('button', 'pimgbtn'); bt.type = 'button'; bt.title = 'Open large';
      var im = el('img'); im.dataset.img = x.id; im.alt = x.caption || 'Image'; bt.appendChild(im);
      bt.onclick = function () { ECImages.open(x.id, x.caption); };
      f.appendChild(bt);
      var cap = el('input', 'pcap'); cap.placeholder = 'Caption (optional)'; bindText(cap, x, 'caption'); f.appendChild(cap);
      var tools = el('div', 'ptools');
      var sz = el('select', 'psize'); sz.setAttribute('aria-label', 'Size in read mode'); sz.title = 'Size in read mode';
      [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sz.appendChild(op); });
      sz.value = x.size || 'm'; sz.onchange = function () { x.size = sz.value; schedule(); };
      tools.appendChild(sz);
      tools.appendChild(btn('◀', 'Move left', function () { move(b.images, i, -1); }));
      tools.appendChild(btn('▶', 'Move right', function () { move(b.images, i, 1); }));
      tools.appendChild(btn('✕', 'Remove image', function () {
        if (!confirm('Remove this image?')) return;
        b.images.splice(i, 1); changed(true);
        if (!usedElsewhere(x.id)) ECImages.remove(x.id);
      }, 'ghost rmsub'));
      f.appendChild(tools); grid.appendChild(f);
    });
    sec.appendChild(grid);
    var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.hidden = true;
    fi.onchange = function () { var fs = [].slice.call(fi.files); fi.value = ''; addImages(b, fs); };
    var row = el('div', 'paddmon');
    row.appendChild(btn('+ Image', 'Add pictures (e.g. a map)', function () { fi.click(); }, 'ghost paddimg'));
    row.appendChild(el('span', 'hint', 'or drag & drop / paste (Ctrl+V) while editing this block'));
    row.appendChild(fi); sec.appendChild(row);
    // drag & drop onto the block
    sec.addEventListener('dragover', function (e) { if (e.dataTransfer && [].some.call(e.dataTransfer.types || [], function (t) { return t === 'Files'; })) { e.preventDefault(); sec.classList.add('drop'); } });
    sec.addEventListener('dragleave', function () { sec.classList.remove('drop'); });
    sec.addEventListener('drop', function (e) { e.preventDefault(); sec.classList.remove('drop'); addImages(b, e.dataTransfer.files); });
    setTimeout(function () { hydrate(sec); }, 0);
    return sec;
  }
  // Paste a picture into the block that is being edited
  document.addEventListener('paste', function (e) {
    if (!cur || mode !== 'edit' || !e.clipboardData) return;
    var blk = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pEditor .pblock');
    if (!blk) return;
    var files = [].filter.call(e.clipboardData.files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    e.preventDefault();
    var b = cur.blocks.filter(function (x) { return x.id === blk.dataset.block; })[0];
    if (b) addImages(b, files);
  });

  // ---- Magic items (loot) ----
  function itemNow(x) { var f = x.ref && window.MagicItems ? window.MagicItems.find(x.ref) : null; return f || x.data; }
  function itemCard(x) { var d = el('div', 'sb mi'); d.innerHTML = window.MagicItems ? MagicItems.html(itemNow(x)) : ''; return d; }
  function itemInfo(d) { var r = d.rarity === 'custom' ? (d.rarityText || '') : d.rarity; return [d.type, r].filter(Boolean).join(', '); }
  function drawLoot(b) {
    var sec = el('div', 'psec ploot'); sec.appendChild(el('div', 'pshead', 'Magic items (loot)'));
    if (b.items.length) {
      var ul = el('ul', 'pmons');
      b.items.forEach(function (x, i) {
        var li = el('li'), d = itemNow(x);
        var nb = btn('', 'Show or hide the item', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else li.appendChild(itemCard(x)); }, 'open');
        nb.appendChild(el('b', '', d.name || 'Unnamed item')); nb.appendChild(el('span', '', ' ' + itemInfo(d) + (x.ref ? '' : ' · copy')));
        li.appendChild(nb);
        li.appendChild(btn('Edit', 'Open in Magic Items', function () { if (window.MagicItems) MagicItems.open(x.ref, x.data, 'prep'); }, 'ghost del'));
        li.appendChild(btn('✕', 'Remove from this block', function () { b.items.splice(i, 1); changed(true); }, 'ghost del'));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
    }
    var addRow = el('div', 'paddmon');
    var wrap = el('div', 'vpick'), s = el('input', 'pisearch'); s.placeholder = '+ Add a magic item…'; s.setAttribute('aria-label', 'Add a magic item'); s.autocomplete = 'off';
    var pick = el('ul', 'vpicklist'); pick.hidden = true;
    function drawPick() {
      var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
      var list = (window.MagicItems ? MagicItems.list() : []).map(function (y) { return y.p; })
        .filter(function (p) { return (!f || (p.name || '').toLowerCase().indexOf(f) > -1) && (window.showSrd !== false || !p.source); })
        .sort(function (a, c) { return (a.name || '').localeCompare(c.name || ''); }).slice(0, 60);
      if (!list.length) { pick.innerHTML = '<li class="empty">' + (f ? 'No match.' : 'No magic items yet – create some in the Magic Items tab.') + '</li>'; return; }
      list.forEach(function (p) {
        var li = el('li'), bb = el('button'); bb.type = 'button';
        bb.appendChild(el('b', '', p.name || 'Unnamed item')); bb.appendChild(el('span', '', ' ' + itemInfo(p) + (p.source ? ' · ' + p.source : '')));
        bb.onmousedown = function (e) { e.preventDefault(); };
        bb.onclick = function () { b.items.push({ ref: p.id, name: p.name, data: JSON.parse(JSON.stringify(p)) }); s.value = ''; changed(true); };
        li.appendChild(bb); pick.appendChild(li);
      });
    }
    s.onfocus = function () { drawPick(); pick.hidden = false; };
    s.oninput = drawPick;
    s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
    s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
    wrap.appendChild(s); wrap.appendChild(pick); addRow.appendChild(wrap);
    sec.appendChild(addRow);
    return sec;
  }
  function drawMonsters(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Monsters'));
    var ul = el('ul', 'pmons');
    b.monsters.forEach(function (m, i) {
      var li = el('li');
      var c = el('input', 'pcount'); c.type = 'number'; c.min = '1'; c.value = m.count; c.setAttribute('aria-label', 'Number of ' + m.name);
      c.oninput = function () { m.count = Math.max(1, Number(c.value) || 1); schedule(); updTotal(); };
      li.appendChild(c); li.appendChild(el('span', 'x', '×'));
      var nb = btn('', 'Show or hide the stat block', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else { var d = el('div', 'sb'); d.innerHTML = statblockParts(m.data).html; li.appendChild(d); } }, 'open');
      nb.appendChild(el('b', '', m.name)); nb.appendChild(el('span', '', ' CR ' + crOf(m.data) + ' · ' + xpOf(m.data).toLocaleString('en-US') + ' XP' + (m.ref ? '' : ' · copy')));
      li.appendChild(nb);
      li.appendChild(btn('Edit', 'Open in the builder', function () { editMonster(m); }, 'ghost del'));
      li.appendChild(btn('✕', 'Remove from encounter', function () { b.monsters.splice(i, 1); changed(true); }, 'ghost del'));
      ul.appendChild(li);
    });
    if (!b.monsters.length) ul.appendChild(el('li', 'empty', 'No monsters yet – add some below.'));
    sec.appendChild(ul);
    var tot = el('div', 'ptotal');
    function updTotal() { var t = 0, n = 0; b.monsters.forEach(function (m) { t += xpOf(m.data) * m.count; n += m.count; }); tot.textContent = n ? n + ' monster' + (n === 1 ? '' : 's') + ' · ' + t.toLocaleString('en-US') + ' XP total' : ''; }
    updTotal(); sec.appendChild(tot);
    // Add monsters: search your list, or take the builder monster
    var addRow = el('div', 'paddmon');
    var wrap = el('div', 'vpick'); var s = el('input', 'pmsearch'); s.placeholder = '+ Add from my monsters…'; s.setAttribute('aria-label', 'Add a monster'); s.autocomplete = 'off';
    var pick = el('ul', 'vpicklist'); pick.hidden = true;
    function drawPick() {
      var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
      if (!window.ECCloud || !window.ECCloud.loggedIn()) { pick.innerHTML = '<li class="empty">Log in on the Builder tab to use your saved monsters – or add the builder monster.</li>'; return; }
      var list = cloudList().filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (window.showSrd !== false || !m.source); }).slice(0, 60);
      if (!list.length) { pick.innerHTML = '<li class="empty">No match.</li>'; return; }
      list.forEach(function (m) {
        var li = el('li'), bb = el('button'); bb.type = 'button';
        bb.appendChild(el('b', '', m.name || 'Unnamed')); bb.appendChild(el('span', '', ' CR ' + (m.cr || '?') + (m.source ? ' · ' + m.source : '')));
        bb.onmousedown = function (e) { e.preventDefault(); };
        bb.onclick = function () { addMonster(b, { ref: m.id, name: m.name, data: m.data }); };
        li.appendChild(bb); pick.appendChild(li);
      });
    }
    s.onfocus = function () { drawPick(); pick.hidden = false; };
    s.oninput = drawPick;
    s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
    s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
    wrap.appendChild(s); wrap.appendChild(pick); addRow.appendChild(wrap);
    addRow.appendChild(btn('+ Builder monster', 'Add the monster currently in the builder', function () {
      var data = collectJSON(), cid = window.__cloudCurrentId;
      var saved = cid && cloudList().some(function (m) { return m.id === cid; }) && !(window.AutoSave && window.AutoSave.isDirty(data));
      addMonster(b, { ref: saved ? cid : null, name: data.basic.name || 'Unnamed', data: data });
    }, 'ghost paddbuilder'));
    if (b.monsters.length) addRow.appendChild(btn('Show all in viewer', 'Add these monsters to the viewer', function () { toViewer(b); }));
    sec.appendChild(addRow);
    return sec;
  }

  function drawRiddle(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Riddle'));
    var so = el('textarea', 'psol'); so.rows = 2; so.placeholder = 'The answer (hidden in read mode until clicked)';
    sec.appendChild(field('Solution', bindText(so, b.riddle, 'solution')));
    sec.appendChild(el('div', 'pf', 'Hints'));
    b.riddle.hints.forEach(function (h, i) {
      var row = el('div', 'phint');
      var inp = el('input'); inp.placeholder = 'Hint ' + (i + 1); inp.value = h;
      inp.oninput = function () { b.riddle.hints[i] = inp.value; schedule(); };
      row.appendChild(inp);
      row.appendChild(btn('▲', 'Move up', function () { move(b.riddle.hints, i, -1); }));
      row.appendChild(btn('✕', 'Remove hint', function () { b.riddle.hints.splice(i, 1); changed(true); }, 'ghost rmsub'));
      sec.appendChild(row);
    });
    sec.appendChild(btn('+ Hint', 'Add a hint', function () {
      b.riddle.hints.push(''); changed(true);
      var r = $('pEditor').querySelectorAll('[data-block="' + b.id + '"] .phint input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    return sec;
  }

  function npcName(part) { return nameOf('npc', part.npcId, part.npcName); }
  function drawStory(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Story'));
    sec.appendChild(el('p', 'hint', 'Text, people and locations in the order they happen. People and locations come from the lists on the side.'));
    b.story.forEach(function (part, i) {
      var row = el('div', 'ppart ' + (part.kind === 'npc' ? 'isnpc' : part.kind === 'loc' ? 'isloc' : 'istext'));
      var top = el('div', 'top');
      if (part.kind === 'npc' || part.kind === 'loc') {
        var k = part.kind, idKey = k === 'npc' ? 'npcId' : 'locId', nmKey = k === 'npc' ? 'npcName' : 'locName';
        top.appendChild(el('span', 'ptag', k === 'npc' ? 'Person' : 'Location'));
        var sel = pickSelect(k, part[idKey], part[nmKey], function (v) { part[idKey] = v; part[nmKey] = nameOf(k, v, ''); schedule(); });
        sel.setAttribute('aria-label', k === 'npc' ? 'Person' : 'Location');
        top.appendChild(sel);
      } else top.appendChild(el('span', 'ptag', 'Text'));
      top.appendChild(btn('▲', 'Move up', function () { move(b.story, i, -1); }));
      top.appendChild(btn('▼', 'Move down', function () { move(b.story, i, 1); }));
      top.appendChild(btn('✕', 'Remove part', function () { b.story.splice(i, 1); changed(true); }, 'ghost rmsub'));
      row.appendChild(top);
      var ta = el('textarea'); ta.rows = 2; ta.placeholder = part.kind === 'npc' ? 'What this person does or says here …' : part.kind === 'loc' ? 'What happens at this place …' : 'What happens …';
      bindText(ta, part, 'text'); row.appendChild(ta);
      sec.appendChild(row);
    });
    var addRow = el('div', 'paddmon');
    addRow.appendChild(btn('+ Text', 'Add a text part', function () { b.story.push({ kind: 'text', text: '' }); changed(true); }, 'ghost paddtext'));
    ['npc', 'loc'].forEach(function (k) {
      var ps = pickSelect(k, '', '', function (v) {
        if (!v) return;
        var part = k === 'npc' ? { kind: 'npc', npcId: v, npcName: nameOf('npc', v, ''), text: '' } : { kind: 'loc', locId: v, locName: nameOf('loc', v, ''), text: '' };
        b.story.push(part); changed(true);
      }, k === 'npc' ? '+ Person…' : '+ Location…');
      ps.className = k === 'npc' ? 'paddnpc' : 'paddloc'; ps.setAttribute('aria-label', k === 'npc' ? 'Add a person' : 'Add a location');
      addRow.appendChild(ps);
    });
    sec.appendChild(addRow);
    return sec;
  }

  // ---- Read view ----
  function locHtml(b) {
    if (!b.locationId && !b.locationName && !b.locationNote) return '';
    var nm = b.locationId || b.locationName ? ql('loc', b.locationId || '', esc(nameOf('loc', b.locationId, b.locationName))) : '';
    return '<p class="rloc"><b class="k">Location</b> ' + nm + (b.locationNote ? (nm ? ' – ' : '') + txtL(b.locationNote) : '') + '</p>';
  }
  function readHtml(p) {
    var h = '<h2>' + esc(p.title || 'Untitled session') + '</h2>' + (p.date ? '<div class="sub">' + esc(p.date) + '</div>' : '');
    if (p.notes) h += '<p class="pnotes">' + txtL(p.notes) + '</p>';
    p.blocks.forEach(function (b, i) {
      h += '<details class="rblock" data-type="' + esc(b.type) + '" data-bid="' + esc(b.id) + '"' + (openB[b.id] ? ' open' : '') + '><summary><h3><span class="rtype">' + esc(typeName(b)) + '</span> ' + (i + 1) + '. ' + esc(b.title || 'Untitled') + '</h3></summary><div class="rbody">';
      h += locHtml(b);
      if (b.description) h += '<p>' + txtL(b.description) + '</p>';
      if (b.images.length) h += '<div class="rimgs">' + b.images.map(function (x) { return '<figure class="rimg sz-' + esc(x.size || 'm') + '"><button type="button" class="rimgbtn" data-img="' + esc(x.id) + '" data-cap="' + esc(x.caption) + '" title="Open large"><img data-img="' + esc(x.id) + '" alt="' + esc(x.caption || 'Image') + '"></button>' + (x.caption ? '<figcaption>' + esc(x.caption) + '</figcaption>' : '') + '</figure>'; }).join('') + '</div>';
      if (hasMon(b.type) && b.monsters.length) {
        var t = 0;
        h += '<ul class="rmons">' + b.monsters.map(function (m, j) { t += xpOf(m.data) * m.count; return '<li><button type="button" class="rmon" data-b="' + i + '" data-m="' + j + '" title="Show stat block">' + m.count + '× ' + esc(m.name) + '</button> <span>CR ' + crOf(m.data) + ', ' + xpOf(m.data).toLocaleString('en-US') + ' XP each</span></li>'; }).join('') + '</ul>';
        h += '<p class="rtot"><b class="k">Encounter</b> ' + t.toLocaleString('en-US') + ' XP total</p>';
      }
      if (b.items.length) {
        h += '<p class="rloot"><b class="k">Magic items</b></p><ul class="rmons">' + b.items.map(function (x, j) { var d = itemNow(x); return '<li><button type="button" class="rmon rit" data-b="' + i + '" data-i="' + j + '" title="Show item">' + esc(d.name || 'Unnamed item') + '</button> <span>' + esc(itemInfo(d)) + '</span></li>'; }).join('') + '</ul>';
      }
      if (hasRid(b.type)) {
        var hints = b.riddle.hints.filter(function (x) { return String(x).trim(); });
        if (hints.length) h += '<details class="rdet"><summary>Hints (' + hints.length + ')</summary><ol>' + hints.map(function (x) { return '<li>' + txtL(x) + '</li>'; }).join('') + '</ol></details>';
        if (b.riddle.solution) h += '<details class="rdet"><summary>Solution</summary><p>' + txtL(b.riddle.solution) + '</p></details>';
      }
      if (hasStory(b.type) && b.story.length) {
        h += '<div class="rstory">' + b.story.map(function (s) {
          if (s.kind === 'npc') return '<p class="rnpc">' + ql('npc', s.npcId || '', esc(nameOf('npc', s.npcId, s.npcName))) + ': ' + txtL(s.text) + '</p>';
          if (s.kind === 'loc') return '<p class="rlocp">' + ql('loc', s.locId || '', esc(nameOf('loc', s.locId, s.locName))) + ': ' + txtL(s.text) + '</p>';
          return '<p>' + txtL(s.text) + '</p>';
        }).join('') + '</div>';
      }
      h += '</div></details>';
    });
    return h;
  }
  function sideHtml(p) {
    var h = '';
    ['npc', 'loc'].forEach(function (k) {
      var K = KINDS[k], arr = p[K.list];
      h += '<details class="rside" open><summary>' + K.label + ' (' + arr.length + ')</summary>';
      h += arr.length ? '<ul>' + arr.map(function (n) { return '<li data-k="' + k + '" data-id="' + esc(n.id) + '"><details' + (openE[n.id] ? ' open' : '') + '><summary title="Show details and highlight where it appears"><b>' + esc(n.name || 'Unnamed ' + K.one) + '</b></summary>' + (n.description ? '<div>' + txtL(n.description) + '</div>' : '<div class="rempty">No description.</div>') + '</details></li>'; }).join('') + '</ul>'
        : '<p class="rempty">No ' + K.label.toLowerCase() + ' yet.</p>';
      h += '</details>';
    });
    return h;
  }
  function setAll(on) {
    var rv = $('pRead'); if (!rv) return;
    [].forEach.call(rv.querySelectorAll('details.rblock, .pside li > details, details.rside'), function (d) { d.open = on || d.classList.contains('rside'); });
    hydrate(rv);
  }
  // Drag the bar between main column and side list to change their widths
  function sideW() { var v = Number(lsGet('ec-pside-w')); return v >= 200 ? v : 320; }
  function wireSplit(grid) {
    if (!grid) return;
    var bar = grid.querySelector('.psplit'), side = grid.querySelector('.pside');
    grid.style.setProperty('--psw', sideW() + 'px');
    bar.title = 'Drag to resize – double-click to reset';
    bar.setAttribute('role', 'separator'); bar.setAttribute('aria-orientation', 'vertical'); bar.tabIndex = 0;
    function set(w) { var max = Math.max(260, grid.clientWidth - 320); w = Math.round(Math.min(max, Math.max(200, w))); grid.style.setProperty('--psw', w + 'px'); return w; }
    bar.addEventListener('pointerdown', function (e) {
      e.preventDefault(); bar.setPointerCapture(e.pointerId); document.body.classList.add('dragging');
      var x0 = e.clientX, w0 = side.offsetWidth, w = w0;
      function mv(ev) { w = set(w0 - (ev.clientX - x0)); }
      function up() { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); lsSet('ec-pside-w', String(w)); }
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    bar.addEventListener('dblclick', function () { set(320); lsSet('ec-pside-w', '320'); });
    bar.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0; if (!d) return;
      e.preventDefault(); lsSet('ec-pside-w', String(set(side.offsetWidth + d)));
    });
  }
  function clearMarks(rv) { [].forEach.call(rv.querySelectorAll('.hl,.hl-src'), function (x) { x.classList.remove('hl', 'hl-src'); }); }
  function drawRead() {
    var rv = $('pRead'); if (!rv || !cur) return;
    rv.innerHTML = '<div class="pgrid"><div class="pmain pread">' + readHtml(cur) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(cur) + '</aside></div>';
    wireSplit(rv.querySelector('.pgrid'));
    // remember what is expanded (toggle does not bubble -> capture)
    hydrate(rv);
    rv.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d.matches && d.matches('details.rblock')) { openB[d.dataset.bid] = d.open; if (d.open) hydrate(d); }
      else if (d.matches && d.matches('.pside li > details')) openE[d.parentNode.dataset.id] = d.open;
    }, true);
    rv.onclick = function (e) {
      var ib = e.target.closest('.rimgbtn');
      if (ib) { ECImages.open(ib.dataset.img, ib.dataset.cap); return; }
      var mon = e.target.closest('.rmon');
      if (mon) {
        var li = mon.parentNode, ex = li.querySelector('.sb');
        if (ex) { ex.remove(); return; }
        if (mon.classList.contains('rit')) { li.appendChild(itemCard(cur.blocks[Number(mon.dataset.b)].items[Number(mon.dataset.i)])); return; }
        var m = cur.blocks[Number(mon.dataset.b)].monsters[Number(mon.dataset.m)], d = el('div', 'sb');
        d.innerHTML = statblockParts(m.data).html; li.appendChild(d); return;
      }
      // Quicklink in the text -> mark the entry in the side list
      var q = e.target.closest('.ql');
      if (q) {
        clearMarks(rv); q.classList.add('hl');
        var it = rv.querySelector('.pside li[data-k="' + q.dataset.k + '"][data-id="' + q.dataset.id + '"]');
        if (it) { it.classList.add('hl'); it.closest('details.rside').open = true; it.querySelector('details').open = true; it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        return;
      }
      // Entry in the side list -> mark everywhere it appears (click again to clear)
      var s = e.target.closest('.pside li[data-id]');
      if (s && !e.target.closest('li > details > div')) {
        var det = s.querySelector('details'), onSum = !!e.target.closest('summary'), willOpen = !det.open;
        if (!onSum) det.open = willOpen;          // click on the row (not the name) also toggles
        clearMarks(rv);
        if (!willOpen) return;                    // closing = clear the highlight
        s.classList.add('hl', 'hl-src');
        var hits = rv.querySelectorAll('.pmain .ql[data-k="' + s.dataset.k + '"][data-id="' + s.dataset.id + '"]');
        [].forEach.call(hits, function (x) { x.classList.add('hl'); var bl = x.closest('details.rblock'); if (bl && !bl.open) bl.open = true; });
        if (hits.length) setTimeout(function () { hits[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
      }
    };
  }

  // ---- Export / print ----
  function exportPrep() {
    if (!cur) return;
    persistNow();
    var data = JSON.parse(JSON.stringify(cur)); delete data.updated;
    var name = ((cur.title || 'session-prep').trim().replace(/[^\w-]+/g, '-').toLowerCase() || 'session-prep') + '.json';
    var ids = allImageIds(data).filter(function (v, i, a) { return a.indexOf(v) === i; });
    // the pictures go into the file, so it works anywhere
    var dirP = getResultsDir();
    Promise.all(ids.map(function (id) { return ECImages.get(id).then(function (r) { return [id, r]; }); })).then(function (list) {
      if (list.length) { data.imageData = {}; list.forEach(function (x) { if (x[1]) data.imageData[x[0]] = { d: x[1].d, w: x[1].w, h: x[1].h }; }); }
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      return dirP.then(function (dir) { return saveBlob(dir, blob, name); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') alert('Export failed: ' + e.message); });
  }
  function printPrep() {
    if (mode !== 'read') { mode = 'read'; lsSet('ec-prep-mode', 'read'); draw(); }
    var rv = $('pRead'), was = rv ? [].map.call(rv.querySelectorAll('details'), function (d) { return d.open; }) : [];
    if (rv) [].forEach.call(rv.querySelectorAll('details'), function (d) { d.open = true; });
    document.body.classList.add('print-prep'); window.print();
    if (rv) [].forEach.call(rv.querySelectorAll('details'), function (d, i) { d.open = was[i]; });
    setTimeout(function () { document.body.classList.remove('print-prep'); }, 500);
  }

  // ---- Import (called from formats.js) ----
  function importPreps(list) {
    var target = cloudOK() ? 'cloud' : 'local';
    var done = list.map(function (p) {
      p = JSON.parse(JSON.stringify(p));
      var pics = p.imageData || {}; delete p.imageData;
      p = normalize(p);
      var saves = Object.keys(pics).map(function (id) { return ECImages.putWithId(id, pics[id], target).catch(function () {}); });
      if (allPreps().some(function (x) { return x.p.id === p.id; })) p.id = newId();
      p.updated = Date.now();
      return Promise.all(saves).then(function () {
        if (target === 'cloud') return window.ECCloud.preps.save(p).then(function () { return p; });
        local.unshift(p); return p;
      });
    });
    return Promise.all(done).then(function (ps) {
      saveLocalAll(); drawList();
      if (ps.length) openPrep(ps[0], target);
      if (window.UI && !UI.visible('prep')) UI.show('prep');
      msg('Imported ' + ps.length + ' session prep' + (ps.length === 1 ? '' : 's') + '.');
      return ps.length;
    });
  }

  // ---- Cloud hookup ----
  function restoreLast() {
    var last = (lsGet('ec-prep-last') || '').split(':'), where = last[0], id = last[1];
    var hit = allPreps().filter(function (x) { return x.where === where && x.p.id === id; })[0];
    if (hit) openPrep(hit.p, hit.where);
  }
  function hookCloud() {
    // monster copies are refreshed for the display only (no save without a real change)
    window.ECCloud.onChange(function () { if (refreshMonsters()) { if (mode === 'read') drawRead(); else draw(); } });
    if (window.ECCloud.preps) window.ECCloud.preps.onChange(function (list) {
      cloudPreps = list.map(normalize);
      var synced = cloudSynced() && cloudOK();
      if (cur && curWhere === 'cloud' && synced) {
        var fresh = cloudPreps.filter(function (p) { return p.id === cur.id; })[0];
        if (fresh && (fresh.updated || 0) > base) {
          if (!dirty() && !saving) {   // changed on another device, nothing pending here: show the new version
            histAdd(cur, 'replaced by a newer cloud version', true);
            cur = JSON.parse(JSON.stringify(fresh)); base = cur.updated || 0; setStatus(idleStatus(), '');
            if (mode === 'read') drawRead(); else draw();
          } else if (!saving) persistNow();   // -> keeps both versions
        } else if (dirty() && !saving && !saveTimer) persistNow();   // was waiting for the cloud
      }
      if (synced) restoreDrafts();
      if (!cur) restoreLast();
      drawList();
    });
    drawList();
  }

  // Unsaved changes from an earlier visit (crash, closed tab, no connection, logged out …)
  var restoring = false, restoreAgain = false;
  function restoreDrafts() {
    if (restoring) { restoreAgain = true; return; } restoring = true; restoreAgain = false;
    var d = drafts(), old = lsGet('ec-prep-draft');
    if (old) { try { var o = JSON.parse(old); if (o && o.prep && o.prep.id && !d[o.prep.id]) d[o.prep.id] = { where: o.where === 'cloud' ? 'cloud' : 'local', base: null, prep: o.prep, at: o.prep.updated || 0 }; } catch (e) {} lsSet('ec-prep-draft', ''); lsSet('ec-prep-drafts', JSON.stringify(d)); }
    var jobs = Object.keys(d).map(function (id) {
      var x = d[id], p = normalize(x.prep);
      if (cur && cur.id === id && dirty()) return null;            // being edited right now
      var isCloud = x.where === 'cloud';
      if (isCloud && !(cloudOK() && cloudSynced())) return null;    // later, when the cloud is there
      var have = (isCloud ? cloudPreps : local).filter(function (q) { return q.id === id; })[0];
      var hu = have ? (have.updated || 0) : 0, du = p.updated || 0;
      if (have && du <= hu) { histAdd(p, 'old draft', true); clearDraft(id); return null; }   // already saved
      var b = x.base == null ? hu : x.base;
      if (have && hu > b) {    // somebody saved in between: keep both
        histAdd(p, 'draft (conflict)', true);
        p.id = newId(); p.title = (p.title || 'Untitled session') + ' (unsaved changes ' + new Date(x.at || du).toLocaleString() + ')';
      }
      p.updated = Date.now();
      var done = isCloud ? window.ECCloud.preps.save(p) : Promise.resolve((function () { var i = local.findIndex(function (q) { return q.id === p.id; }); if (i < 0) local.unshift(p); else local[i] = p; saveLocalAll(); })());
      return done.then(function () {
        clearDraft(id);
        if (cur && cur.id === p.id && !dirty()) { cur = JSON.parse(JSON.stringify(p)); base = p.updated; draw(); }
        return p.title || 'Untitled session';
      }).catch(function () { return null; });
    }).filter(Boolean);
    Promise.all(jobs).then(function (names) {
      restoring = false; names = names.filter(Boolean);
      if (restoreAgain) restoreDrafts();
      if (names.length) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); drawList(); }
    });
  }
  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });
  restoreDrafts();   // local ones right away, cloud ones when the cloud list is there

  // ---- Versions dialog ----
  function showVersions() {
    if (!cur) return;
    var id = cur.id;
    histAll(id).then(function (list) {
      list.sort(function (a, b) { return b.at - a.at; });
      var dl = el('dialog', 'cdialog pver');
      dl.appendChild(el('h3', '', 'Earlier versions'));
      dl.appendChild(el('p', 'hint', 'Stored automatically in this browser (at most every 3 minutes, last ' + HIST_MAX + '). Restoring keeps the current state as a version too.'));
      var ul = el('ul', 'pverlist');
      if (!list.length) ul.appendChild(el('li', 'empty', 'No earlier versions yet.'));
      list.forEach(function (v) {
        var li = el('li'), p = v.prep;
        var n = (p.blocks || []).length, words = JSON.stringify(p).length;
        li.appendChild(el('b', '', new Date(v.at).toLocaleString()));
        li.appendChild(el('span', '', ' · ' + n + ' block' + (n === 1 ? '' : 's') + ' · ' + Math.round(words / 1000) + ' kB' + (v.why ? ' · ' + v.why : '')));
        li.appendChild(btn('Restore', 'Make this the current version', function () {
          if (!confirm('Restore the version from ' + new Date(v.at).toLocaleString() + '?')) return;
          histAdd(cur, 'before restore', true);
          var keep = cur.updated; cur = normalize(JSON.parse(JSON.stringify(p))); cur.id = id; cur.updated = keep;
          seq++; persistNow(); dl.close(); draw(); drawList(); msg('Version restored.');
        }));
        li.appendChild(btn('Download', 'Download this version as JSON', function () {
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
          a.download = (p.title || 'session') + ' ' + new Date(v.at).toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json'; a.click();
        }));
        ul.appendChild(li);
      });
      dl.appendChild(ul);
      var f = el('form'); f.method = 'dialog'; f.appendChild(el('button', '', 'Close')); dl.appendChild(f);
      dl.addEventListener('close', function () { dl.remove(); });
      document.body.appendChild(dl); dl.showModal();
    });
  }

  window.Prep = { importPreps: importPreps, current: function () { return cur; }, open: openPrep, redraw: draw, save: persistNow, readHtml: function () { return cur ? readHtml(cur) : ''; } };
  if (!cur) restoreLast();
  draw(); drawList();
})();

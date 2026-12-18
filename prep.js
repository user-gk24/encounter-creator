// Session Prep: plan a session as a list of building blocks (scenes).
// Block types: combat, riddle, story, combat + riddle, lore, other (own label).
// Combat: monsters from your list with count + XP. Riddle: solution + hints.
// Story: text parts and people (from the session's people list) in any order.
(function () {
  var $ = function (i) { return document.getElementById(i); };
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
  // Whose people/locations are used: a session (own + its campaign's) or a campaign
  var ctx = null, campId = null;
  // ---- Encounter difficulty (2024 rules: XP budget per character, Low / Moderate / High) ----
  var BUDGET = [null, [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700],
    [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200],
    [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
  function blockXp(b) { var t = 0; b.monsters.forEach(function (m) { t += xpOf(m.data) * m.count; }); return t; }
  // -> { label, cls, budgets: [low, moderate, high] } or null (no party entered / no monsters)
  function difficulty(xp, n, lvl) {
    n = Number(n) || 0; lvl = Number(lvl) || 0;
    if (!xp || n < 1 || lvl < 1 || lvl > 20) return null;
    var bu = BUDGET[lvl].map(function (v) { return v * n; });
    var r = xp <= bu[0] ? ['Low', 'dlow'] : xp <= bu[1] ? ['Moderate', 'dmod'] : xp <= bu[2] ? ['High', 'dhigh'] : ['Above High – could be deadly', 'ddead'];
    return { label: r[0], cls: r[1], budgets: bu };
  }
  // The party for the difficulty: entered once per session; the first time taken from the campaign's party list
  function partyOf(p) {
    if (p.partyN == null && p.partyLvl == null) {
      var c = campOfPrep(p), pcs = c && c.showParty ? c.party.filter(function (m) { return m.name.trim() || m.cls.trim(); }) : [];
      if (pcs.length) {
        var lv = pcs.map(function (m) { var x = /(\d{1,2})/.exec(m.cls); return x ? +x[1] : 0; }).filter(function (v) { return v >= 1 && v <= 20; });
        p.partyN = pcs.length; p.partyLvl = lv.length ? Math.round(lv.reduce(function (a, v) { return a + v; }, 0) / lv.length) : '';
      }
    }
    return { n: p.partyN || '', lvl: p.partyLvl || '' };
  }
  function campOfPrep(p) { if (!p || !p.campaignId || !window.ECCampaigns) return null; var x = ECCampaigns.find(p.campaignId); return x ? x.p : null; }
  // for Undo: is this session / campaign still the open one?
  function isOpen(o) { return function () { return !!o && (o === cur || o === curCamp()); }; }
  function curCamp() { var c = window.ECCampaigns ? ECCampaigns.current() : null; return c && c.id === campId ? c : null; }
  function owner() { return ctx || (campId ? curCamp() : cur); }
  function campEntries(kind, o) { o = o || owner(); var c = o && o.format !== 'EncounterCreatorCampaign' ? campOfPrep(o) : null; return c ? c[KINDS[kind].list] : []; }
  function pool(kind, o) { o = o || owner(); if (!o) return []; return (o[KINDS[kind].list] || []).concat(campEntries(kind, o)); }
  function findIn(kind, id) { return pool(kind).filter(function (x) { return x.id === id; })[0] || null; }
  function nameOf(kind, id, fallback) { var x = findIn(kind, id); return x ? (x.name || (kind === 'npc' ? 'Unnamed person' : 'Unnamed location')) : (fallback || (kind === 'npc' ? 'Removed person' : 'Removed location')); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function ql(kind, id, labelHtml) { return '<button type="button" class="ql ql-' + kind + '" data-k="' + kind + '" data-id="' + esc(id) + '" title="Show in the list">' + labelHtml + '</button>'; }
  // Text with line breaks and @mentions of people/locations as quicklinks
  function txtL(s) {
    var h = esc(s || '');
    if (owner() && h.indexOf('@') > -1) {
      var names = [];
      ['npc', 'loc'].forEach(function (k) { pool(k).forEach(function (x) { if (x.name.trim()) names.push({ k: k, id: x.id, name: esc(x.name.trim()) }); }); });
      names.sort(function (a, b) { return b.name.length - a.name.length; });
      if (names.length) {
        var re = new RegExp('@(' + names.map(function (n) { return escRe(n.name); }).join('|') + ')', 'gi');
        h = h.replace(re, function (m, g) { var n = names.filter(function (x) { return x.name.toLowerCase() === g.toLowerCase(); })[0]; return ql(n.k, n.id, g); });
      }
    }
    return h.replace(/\r?\n/g, '<br>');
  }

  // ---- Data ----
  function newPrep() { return { format: 'EncounterCreatorSessionPrep', version: 1, id: newId(), campaignId: '', title: '', date: '', notes: '', npcs: [], locations: [], blocks: [], updated: Date.now() }; }
  // ---- Loot: coins, plain items ("2 × Shield") and magic items ----
  var COINS = [['cp', 'CP', 'Copper'], ['sp', 'SP', 'Silver'], ['gp', 'GP', 'Gold'], ['pp', 'PP', 'Platinum']];
  function coinStr(cn) { return ['pp', 'gp', 'sp', 'cp'].filter(function (k) { return cn && cn[k] > 0; }).map(function (k) { return cn[k].toLocaleString('en-US') + ' ' + k; }).join(', '); }
  function coinSum(blocks) { var t = { cp: 0, sp: 0, gp: 0, pp: 0 }; (blocks || []).forEach(function (b) { COINS.forEach(function (k) { t[k[0]] += (b.coins && b.coins[k[0]]) || 0; }); }); return t; }
  function lootLine(x) { return (x.qty > 1 ? x.qty + ' × ' : '') + x.text.trim(); }
  function lootTexts(b) { return (b.loot || []).filter(function (x) { return x.text.trim(); }).map(lootLine); }
  function newBlock(type) { return { id: newId(), type: type || 'story', customType: '', title: '', location: '', locationId: '', locationName: '', locationNote: '', description: '', images: [], monsters: [], items: [], coins: { cp: 0, sp: 0, gp: 0, pp: 0 }, loot: [], riddle: { solution: '', hints: [] }, story: [] }; }
  function normalize(p) {
    p.format = 'EncounterCreatorSessionPrep'; p.version = p.version || 1; p.id = p.id || newId();
    p.title = p.title || ''; p.date = p.date || ''; p.notes = p.notes || ''; p.npcs = p.npcs || []; p.blocks = p.blocks || [];
    p.locations = p.locations || []; p.campaignId = p.campaignId || '';
    p.npcs.concat(p.locations).forEach(function (n) { n.id = n.id || newId(); n.name = n.name || ''; n.description = n.description || ''; });
    p.blocks.forEach(function (b) {
      var d = newBlock(b.type); Object.keys(d).forEach(function (k) { if (b[k] == null) b[k] = d[k]; });
      b.riddle.hints = b.riddle.hints || []; b.riddle.solution = b.riddle.solution || '';
      b.images = (b.images || []).filter(function (x) { return x && x.id; }); b.images.forEach(function (x) { x.caption = x.caption || ''; x.size = ['s', 'm', 'l', 'full'].indexOf(x.size) > -1 ? x.size : 'm'; });
      b.monsters.forEach(function (m) { m.count = Math.max(1, Number(m.count) || 1); });
      b.items = (b.items || []).filter(function (x) { return x && x.data; });
      b.coins = b.coins || {}; COINS.forEach(function (k) { b.coins[k[0]] = Math.max(0, Math.floor(Number(b.coins[k[0]]) || 0)); });
      b.loot = (b.loot || []).filter(Boolean).map(function (x) { return { text: String(x.text == null ? '' : x.text), qty: Math.max(1, Math.floor(Number(x.qty) || 1)) }; });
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

  // ---- Storage: cloud for friends, this browser otherwise (safe saving: store.js) ----
  var cur = null, curWhere = null, mode = lsGet('ec-prep-mode') === 'read' ? 'read' : 'edit';
  function msg(t) { $('pMsg').textContent = t || ''; }
  var S = ECStore.create({
    key: 'ec-preps', draftKey: 'ec-prep-drafts', field: 'prep', titleKey: 'title', untitled: 'Untitled session', lastKey: 'ec-prep-last',
    cloud: function () { return window.ECCloud && window.ECCloud.preps; },
    normalize: normalize,
    getCur: function () { return cur; }, setCur: function (p) { cur = p; },
    getWhere: function () { return curWhere; }, setWhere: function (w) { curWhere = w; },
    history: function (p, why, force) { histAdd(p, why, force); },
    // drafts of older versions were kept under one key
    legacyDrafts: function (d) {
      var old = lsGet('ec-prep-draft');
      if (old) {
        try { var o = JSON.parse(old); if (o && o.prep && o.prep.id && !d[o.prep.id]) d[o.prep.id] = { where: o.where === 'cloud' ? 'cloud' : 'local', base: null, prep: o.prep, at: o.prep.updated || 0 }; } catch (e) {}
        lsSet('ec-prep-draft', ''); lsSet('ec-prep-drafts', JSON.stringify(d));
      }
      return d;
    },
    beforeCloud: function (p) { return Promise.all(allImageIds(p).map(function (id) { return ECImages.toCloud(id); })); },
    onSaved: function () { drawListSoon(); },
    onStatus: function (stat) { var e = $('pWhere'); if (e) { e.textContent = stat[0]; e.className = 'pwhere ' + (stat[1] || ''); } },
    onConflict: function (fresh, mine) {
      draw(); drawList();
      ecAlert('"' + (fresh.title || 'Untitled session') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.title + '".');
    },
    onReplaced: function () { if (mode === 'read') drawRead(); else draw(); },
    onAccount: function () { cur = null; curWhere = null; draw(); drawList(); },
    onRestored: function (names) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); drawList(); },
    onChange: function () {
      if (!cur && !campId) restoreLast();
      if (campId) { var ae = document.activeElement; if (!(ae && $('pEditor').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { if (mode === 'read') drawRead(); else draw(); } }
      drawList();
    }
  });
  function cloudOK() { return S.cloudOK(); }
  function allPreps() { return S.all(); }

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

  function persistNow() { return S.persist(); }
  function schedule() { S.changed(); }
  function pending() { return S.pending(); }

  // ---- List of session preps ----
  var listCollapsed = lsGet('ec-plist-collapsed') === '1';
  var campOpen = {};
  try { campOpen = JSON.parse(lsGet('ec-pcamp-closed')) || {}; } catch (e) { campOpen = {}; }   // ids of collapsed groups
  function byDate(a, b) {
    var da = a.p.date || '', db = b.p.date || '';
    if (da && db && da !== db) return da < db ? -1 : 1;
    if (!!da !== !!db) return da ? -1 : 1;
    return (a.p.updated || 0) - (b.p.updated || 0);
  }
  function sessionsOf(cid) {
    if (!cid) return [];
    return allPreps().map(function (x) { return cur && x.p.id === cur.id ? { where: curWhere, p: cur } : x; })
      .filter(function (x) { return x.p.campaignId === cid; }).sort(byDate);
  }
  function prepRow(x, num) {
    var p = cur && x.p.id === cur.id ? cur : x.p;
    var li = el('li'); if (cur && !campId && x.p.id === cur.id) li.className = 'active';
    var open = btn('', 'Open', function () { openPrep(x.p, x.where); }, 'open');
    open.appendChild(el('b', '', (num ? num + '. ' : '') + (p.title || 'Untitled session')));
    open.appendChild(el('span', '', ' ' + [p.date, p.blocks.length + ' block' + (p.blocks.length === 1 ? '' : 's')].filter(Boolean).join(' · ')));
    if (p.notes.trim()) open.appendChild(el('span', 'pnote', p.notes.trim()));
    if (x.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) open.appendChild(el('i', 'srdb', 'this browser'));
    li.appendChild(open);
    if (x.where === 'local' && cloudOK()) li.appendChild(btn('To cloud', 'Move this session prep to the cloud', function () { moveToCloud(x.p); }, 'ghost del'));
    li.appendChild(btn('Delete', 'Delete this session prep', function () { deletePrep(x.p, x.where); }, 'ghost del'));
    return li;
  }
  function drawList() {
    var f = $('pSearch').value.trim().toLowerCase(), ul = $('pList'), all = allPreps();
    var camps = window.ECCampaigns ? ECCampaigns.list().slice().sort(function (a, b) { return (a.p.name || '').localeCompare(b.p.name || ''); }) : [];
    ul.innerHTML = '';
    var match = function (x) { return !f || (x.p.title || '').toLowerCase().indexOf(f) > -1; };
    if (!all.length && !camps.length) ul.innerHTML = '<li class="empty">No session preps yet – click “New session prep” or “New campaign”.</li>';
    var cids = {};
    camps.forEach(function (cx) {
      var c = cx.p, cc = curCamp() && curCamp().id === c.id ? curCamp() : c; cids[c.id] = 1;
      var ss = sessionsOf(c.id), shown = ss.filter(match);
      if (f && !shown.length && (cc.name || '').toLowerCase().indexOf(f) < 0) return;
      var closed = !!campOpen[c.id] && !f;
      var gh = el('li', 'pcamp' + (campId === c.id ? ' active' : ''));
      var tg = btn((closed ? '▸ ' : '▾ '), closed ? 'Show the sessions' : 'Hide the sessions', function () { if (campOpen[c.id]) delete campOpen[c.id]; else campOpen[c.id] = 1; lsSet('ec-pcamp-closed', JSON.stringify(campOpen)); drawList(); }, 'link pctog');
      gh.appendChild(tg);
      var ob = btn('', 'Open the campaign', function () { openCamp(c.id); }, 'open');
      ob.appendChild(el('b', '', cc.name || 'Untitled campaign')); ob.appendChild(el('span', '', ' Campaign · ' + ss.length + ' session' + (ss.length === 1 ? '' : 's')));
      if (cx.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) ob.appendChild(el('i', 'srdb', 'this browser'));
      gh.appendChild(ob);
      gh.appendChild(btn('+ Session', 'New session in this campaign', function () { newSession(c.id); }, 'ghost del'));
      if (cx.where === 'local' && cloudOK()) gh.appendChild(btn('To cloud', 'Move this campaign to the cloud', function () { ECCampaigns.moveToCloud(c.id).then(function () { msg('Campaign moved to the cloud.'); }, function (e) { ecAlert('Could not move: ' + e.message); }); }, 'ghost del'));
      gh.appendChild(btn('Delete', 'Delete this campaign and its sessions', function () { deleteCamp(c, sessionsOf(c.id)); }, 'ghost del'));
      ul.appendChild(gh);
      if (closed) return;
      var nums = {}; ss.forEach(function (x, i) { nums[x.p.id] = i + 1; });
      if (!shown.length) { var e0 = el('li', 'empty pcin', f ? 'No match.' : 'No sessions yet – click “+ Session”.'); ul.appendChild(e0); }
      shown.forEach(function (x) { var r = prepRow(x, nums[x.p.id]); r.classList.add('pcin'); ul.appendChild(r); });
    });
    var rest = all.filter(function (x) { return !x.p.campaignId || !cids[x.p.campaignId]; }).filter(match);
    if (camps.length && rest.length) ul.appendChild(el('li', 'pcamp pnocamp', 'No campaign'));
    rest.forEach(function (x) { var r = prepRow(x, 0); if (camps.length) r.classList.add('pcin'); ul.appendChild(r); });
    if (f && !ul.children.length) ul.innerHTML = '<li class="empty">No match.</li>';
    $('pListWrap').hidden = listCollapsed;
    var n = all.length + camps.length;
    $('pListToggle').textContent = (listCollapsed ? 'Show list' : 'Hide list') + (n ? ' (' + n + ')' : '') + (listCollapsed ? ' ▾' : ' ▴');
  }
  $('pListToggle').onclick = function () { listCollapsed = !listCollapsed; lsSet('ec-plist-collapsed', listCollapsed ? '1' : '0'); drawList(); };
  $('pSearch').oninput = drawList;
  function openPrep(p, where) {
    if (pending()) persistNow();
    if (!cur || cur.id !== p.id) { openB = {}; openE = {}; }
    if (campId && window.ECCampaigns && ECCampaigns.pending()) ECCampaigns.persist();
    campId = null;
    cur = normalize(JSON.parse(JSON.stringify(p))); curWhere = where;
    S.opened();
    lsSet('ec-prep-last', where + ':' + cur.id);
    refreshMonsters();   // only for the display – saved with the next real change
    draw(); drawList(); msg('');
  }
  function deletePrep(p, where) {
    var r = dropPreps([{ p: p, where: where }]);
    ECUndo.offer('the session "' + (p.title || 'Untitled session') + '"', function () {
      r.undo().then(function () { msg('"' + (p.title || 'Untitled session') + '" is back.'); }, function (e) { ecAlert('Could not undo: ' + e.message); });
    }, r.final);
  }
  // Deletes session preps. Returns { undo, final }: undo() puts them back, final() then removes their
  // share links and the pictures no other session uses (until then both stay, for the undo).
  function dropPreps(list) {
    var uidAt = window.ECCloud && window.ECCloud.uid ? window.ECCloud.uid() : null;
    var keep = list.map(function (x) { return { p: JSON.parse(JSON.stringify(x.p)), where: x.where }; });
    list.forEach(function (x) {
      var p = x.p;
      if (x.where === 'cloud') window.ECCloud.preps.remove(p.id).catch(function (e) { ecAlert(e.message); });
      else if (!S.removeLocal(p.id)) ecAlert('Could not save in this browser: its storage is full or blocked.');
      if (p.id) S.clearDraft(p.id);
      if (cur && cur.id === p.id) { S.closed(); cur = null; draw(); }
    });
    drawList();
    return {
      undo: function () {
        return keep.reduce(function (pr, x) { return pr.then(function () { return S.restore(x.p, x.where, uidAt); }); }, Promise.resolve())
          .then(function () { drawList(); draw(); });
      },
      final: function () {
        var ids = keep.map(function (x) { return x.p.id; }), pics = [];
        keep.forEach(function (x) {
          allImageIds(x.p).forEach(function (id) { if (pics.indexOf(id) < 0) pics.push(id); });
          if (x.p.shareId && window.ECCloud) window.ECCloud.unshare(x.p.shareId).catch(function () {});   // now the share link stops working
        });
        pics.forEach(function (id) { if (!usedElsewhere(id, ids)) ECImages.remove(id); });
      }
    };
  }
  function moveToCloud(p) {
    S.moveToCloud(p).then(function () {
      msg('Moved to the cloud.'); drawList(); draw();
    }).catch(function (e) { ecAlert('Could not move: ' + e.message); });
  }
  function newSession(cid) {
    if (pending()) persistNow();
    if (campId && window.ECCampaigns && ECCampaigns.pending()) ECCampaigns.persist();
    campId = null;
    cur = newPrep(); cur.campaignId = cid || ''; curWhere = cloudOK() ? 'cloud' : 'local';
    cur.blocks.push(newBlock('story'));
    mode = 'edit'; lsSet('ec-prep-mode', 'edit');
    S.startUnsaved(); draw(); drawList();   // saved once something is entered
    var t = $('pEditor').querySelector('.ptitle'); if (t) t.focus();
  }
  $('pNew').onclick = function () { newSession(''); };
  if ($('pTpl')) $('pTpl').onclick = function () { templateDialog(''); };

  // ---- Templates: a new session with a ready set of blocks ----
  // Own templates ("Save as template") are kept in this browser: blocks, people and places of a session
  // (no title, date, notes, campaign or pictures).
  var BUILTIN = [
    { name: 'Empty', about: 'One story block to start with.', blocks: [['story', '']] },
    { name: 'Social evening', about: 'Talking, rumours and a small mystery.', blocks: [['story', 'Arrival'], ['story', 'Meeting the locals'], ['lore', 'Rumours and leads'], ['riddle', 'A small mystery'], ['story', 'Hooks for next time']] },
    { name: 'Combat night', about: 'A skirmish, the main fight and the aftermath.', blocks: [['story', 'Setup'], ['combat', 'Skirmish'], ['combat', 'Main fight'], ['story', 'Aftermath and loot']] },
    { name: 'Dungeon crawl', about: 'Entrance, traps, guards, the boss and the treasure.', blocks: [['story', 'The entrance'], ['riddle', 'Trap or puzzle'], ['combat', 'Guards'], ['combat+riddle', 'Inner sanctum'], ['combat', 'The boss'], ['story', 'Treasure and the way out']] }
  ];
  function ownTemplates() { try { return JSON.parse(lsGet('ec-templates')) || []; } catch (e) { return []; } }
  function setOwnTemplates(l) { if (!lsSet('ec-templates', JSON.stringify(l))) ecAlert('Could not save in this browser: its storage is full or blocked.'); }
  // fresh ids for blocks, people and places (links between them follow)
  function freshIds(o) {
    var j = JSON.stringify(o);
    (o.npcs || []).concat(o.locations || []).concat(o.blocks || []).forEach(function (x) { if (x.id) j = j.split('"' + x.id + '"').join('"' + newId() + '"'); });
    return JSON.parse(j);
  }
  function saveTemplate() {
    if (!cur) return;
    ecPrompt('Name of the template (kept in this browser):', cur.title || 'My template').then(function (name) {
      if (!name || !name.trim()) return;
      var t = JSON.parse(JSON.stringify({ blocks: cur.blocks, npcs: cur.npcs, locations: cur.locations }));
      t.blocks.forEach(function (b) { b.images = []; });
      t.id = newId(); t.name = name.trim(); t.about = t.blocks.length + ' block' + (t.blocks.length === 1 ? '' : 's') + (t.npcs.length + t.locations.length ? ', ' + (t.npcs.length + t.locations.length) + ' people and places' : '');
      var l = ownTemplates(); l.unshift(t); setOwnTemplates(l); msg('Saved as the template "' + t.name + '".');
    });
  }
  function fromTemplate(t, cid) {
    newSession(cid);
    if (t.blocks.length && Array.isArray(t.blocks[0])) cur.blocks = t.blocks.map(function (x) { var b = newBlock(x[0]); b.title = x[1]; return b; });
    else { var o = freshIds({ blocks: t.blocks, npcs: t.npcs || [], locations: t.locations || [] }); cur.blocks = o.blocks; cur.npcs = o.npcs; cur.locations = o.locations; }
    cur = normalize(cur);
    if (t.name !== 'Empty' || !Array.isArray(t.blocks[0])) schedule();   // saved now (an empty one only once something is entered)
    draw(); drawList();
    var ti = $('pEditor').querySelector('.ptitle'); if (ti) ti.focus();
  }
  function templateDialog(cid) {
    var dl = el('dialog', 'cdialog ptpl'); dl.setAttribute('aria-label', 'New session from a template');
    dl.appendChild(el('h3', '', 'New session from a template'));
    var ul = el('ul', 'ptpllist');
    function row(t, own) {
      var li = el('li');
      var b = btn('', 'New session: ' + t.name, function () { dl.close(); fromTemplate(t, cid); }, 'ghost ptplbtn');
      b.appendChild(el('b', '', t.name)); b.appendChild(el('span', 'hint', t.about || '')); li.appendChild(b);
      if (own) li.appendChild(btn('✕', 'Delete the template "' + t.name + '"', function () {
        var l = ownTemplates(), i = l.findIndex(function (x) { return x.id === t.id; }); if (i < 0) return;
        var x = l.splice(i, 1)[0]; setOwnTemplates(l); li.remove();
        ECUndo.offer('the template "' + t.name + '"', function () { var m = ownTemplates(); m.splice(Math.min(i, m.length), 0, x); setOwnTemplates(m); });
      }, 'ghost rm'));
      ul.appendChild(li);
    }
    BUILTIN.forEach(function (t) { row(t, false); });
    var own = ownTemplates();
    if (own.length) { ul.appendChild(el('li', 'ptplhead', 'My templates (this browser)')); own.forEach(function (t) { row(t, true); }); }
    dl.appendChild(ul);
    dl.appendChild(el('p', 'hint', own.length ? '' : 'Tip: “Save as template” in an open session makes your own.'));
    var f = el('form'); f.method = 'dialog'; f.appendChild(el('button', 'ghost', 'Cancel')); dl.appendChild(f);
    dl.addEventListener('click', function (e) { if (e.target === dl) dl.close(); });
    dl.addEventListener('close', function () { dl.remove(); });
    document.body.appendChild(dl); dl.showModal();
  }

  // ---- "Copy to…": a block into another session, with the people and places it uses ----
  function copyDialog(b) {
    var dl = el('dialog', 'cdialog ptpl'); dl.setAttribute('aria-label', 'Copy the block to another session');
    dl.appendChild(el('h3', '', 'Copy “' + (b.title || typeName(b)) + '” to …'));
    var ul = el('ul', 'ptpllist'), camps = {}, list = allPreps().filter(function (x) { return !cur || x.p.id !== cur.id; });
    (window.ECCampaigns ? ECCampaigns.list() : []).forEach(function (x) { camps[x.p.id] = x.p.name || 'Untitled campaign'; });
    list.sort(function (a, c) { var ka = (camps[a.p.campaignId] || '~') + '|' + (a.p.date || '') + (a.p.title || ''), kc = (camps[c.p.campaignId] || '~') + '|' + (c.p.date || '') + (c.p.title || ''); return ka < kc ? -1 : ka > kc ? 1 : 0; });
    var last = null;
    list.forEach(function (x) {
      var g = camps[x.p.campaignId] || 'No campaign';
      if (g !== last) { ul.appendChild(el('li', 'ptplhead', g)); last = g; }
      var li = el('li'), bt = btn('', 'Copy to "' + (x.p.title || 'Untitled session') + '"', function () { dl.close(); copyBlockTo(b, x); }, 'ghost ptplbtn');
      bt.appendChild(el('b', '', x.p.title || 'Untitled session')); if (x.p.date) bt.appendChild(el('span', 'hint', x.p.date));
      li.appendChild(bt); ul.appendChild(li);
    });
    if (!list.length) ul.appendChild(el('li', 'empty', 'There is no other session yet.'));
    dl.appendChild(ul);
    var f = el('form'); f.method = 'dialog'; f.appendChild(el('button', 'ghost', 'Cancel')); dl.appendChild(f);
    dl.addEventListener('click', function (e) { if (e.target === dl) dl.close(); });
    dl.addEventListener('close', function () { dl.remove(); });
    document.body.appendChild(dl); dl.showModal();
  }
  function copyBlockTo(b, x) {
    var src = cur, t = normalize(JSON.parse(JSON.stringify(x.p))), nb = JSON.parse(JSON.stringify(b)); nb.id = newId();
    // what the block uses: its location, story parts and @mentions
    var used = {}, txt = JSON.stringify(nb).toLowerCase();
    if (nb.locationId) used[nb.locationId] = 'loc';
    nb.story.forEach(function (s) { if (s.npcId) used[s.npcId] = 'npc'; if (s.locId) used[s.locId] = 'loc'; });
    ['npc', 'loc'].forEach(function (k) { pool(k, src).forEach(function (n) { if (n.name.trim() && txt.indexOf('@' + n.name.trim().toLowerCase()) > -1) used[n.id] = k; }); });
    var added = [], j = null;
    Object.keys(used).forEach(function (id) {
      var k = used[id], n = pool(k, src).filter(function (y) { return y.id === id; })[0]; if (!n) return;
      var there = pool(k, t);
      if (there.some(function (y) { return y.id === id; })) return;   // already there (e.g. the same campaign)
      var same = there.filter(function (y) { return y.name.trim() && y.name.trim().toLowerCase() === n.name.trim().toLowerCase(); })[0];
      if (same) { j = JSON.stringify(nb).split('"' + id + '"').join('"' + same.id + '"'); nb = JSON.parse(j); return; }   // use theirs
      t[KINDS[k].list].push(JSON.parse(JSON.stringify(n))); added.push(n.name || KINDS[k].one);
    });
    t.blocks.push(nb); t.updated = Date.now();
    var pics = (nb.images || []).map(function (im) { return im.id; });
    Promise.resolve(x.where === 'cloud' ? Promise.all(pics.map(function (id) { return ECImages.toCloud(id); })) : null)
      .then(function () { return S.put(t, x.where); })
      .then(function () {
        drawList();
        msg('Copied to "' + (t.title || 'Untitled session') + '"' + (added.length ? ' with ' + added.join(', ') : '') + '.');
      }, function (e) { ecAlert('Could not copy: ' + e.message); });
  }
  // New campaign: an empty campaign page with the name field focused; saved once something is entered
  $('pNewCamp').onclick = function () {
    if (pending()) persistNow();
    var c = ECCampaigns.create(''); campId = c.id; cur = null; S.closed();
    mode = 'edit'; lsSet('ec-prep-mode', 'edit');
    draw(); drawList();
    var t = $('pEditor').querySelector('.pctitle'); if (t) t.focus();
  };
  $('pImport').onclick = function () { $('pFiles').click(); };
  $('pFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'prep').catch(function (err) { ecAlert('Import failed: ' + err.message); });
  };

  // ---- Monster helpers ----
  function cloudList() { return window.Monsters ? window.Monsters.list() : []; }   // saved monsters (cloud + this browser)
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
    var p = m.ref && window.Monsters ? window.Monsters.open(m.ref) : null;
    Promise.resolve(p).then(function (r) { return r == null ? importJSONData(m.data) : r; })
      .then(function (ok) { if (ok !== false && window.UI) UI.show('builder', 'prep'); })
      .catch(function (e) { ecAlert('Could not open: ' + e.message); });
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
  function bindText(input, obj, key, onCh) {
    input.value = obj[key] || '';
    input.addEventListener('input', function () { obj[key] = input.value; (onCh || changed)(false); });
    return input;
  }
  function field(label, input) { var l = el('label', 'pf'); l.appendChild(document.createTextNode(label)); l.appendChild(input); return l; }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; changed(true); }

  // ---- Editor ----
  var collapsed = {};
  var openB = {}, openE = {};   // read mode: which blocks / side entries are expanded (default: all collapsed)
  var drawN = 0;   // counts redraws (a redraw after a click is skipped if the click already redrew)
  // Redraw keeps the scroll position (page and side list) while the same session / campaign is shown
  var drawKey = '';
  function draw() {
    drawN++;
    var root = $('pEditor'), key = (campId || '') + '|' + (cur ? cur.id : '') + '|' + mode, same = key === drawKey;
    var wy = window.scrollY, os = root.querySelector('.pside'), ss = os ? os.scrollTop : 0;
    drawKey = key;
    drawNow();
    if (!same) return;
    if (Math.abs(window.scrollY - wy) > 1) window.scrollTo(window.scrollX, wy);
    var ns = root.querySelector('.pside'); if (ns && ss) ns.scrollTop = ss;
  }
  // Difficulty line of a combat block: party size + level (shared by all blocks of the session) and the result
  var diffEls = [];
  function updDiffs() {
    diffEls.forEach(function (x) {
      var pa = partyOf(cur), d = difficulty(blockXp(x.b), pa.n, pa.lvl), o = x.el.querySelector('.pdiffout');
      o.className = 'pdiffout' + (d ? ' ' + d.cls : '');
      o.textContent = !blockXp(x.b) ? '' : !d ? 'Enter the party to see how hard it is.'
        : d.label + ' (budget: Low ' + d.budgets[0].toLocaleString('en-US') + ' · Moderate ' + d.budgets[1].toLocaleString('en-US') + ' · High ' + d.budgets[2].toLocaleString('en-US') + ' XP)';
    });
  }
  function diffRow(b) {
    var row = el('div', 'pdiff'), pa = partyOf(cur);
    function num(v, min, max, label, key) {
      var i = el('input', 'pdiffn'); i.type = 'number'; i.min = min; i.max = max; i.value = v; i.setAttribute('aria-label', label); i.title = label;
      i.addEventListener('input', function () { var x = Math.round(Number(i.value)); cur[key] = i.value === '' ? '' : Math.max(min, Math.min(max, x || min)); schedule(); updDiffs(); });
      return i;
    }
    row.appendChild(el('span', 'k', 'Difficulty for'));
    row.appendChild(num(pa.n, 1, 12, 'Number of characters', 'partyN'));
    row.appendChild(document.createTextNode(' characters of level '));
    row.appendChild(num(pa.lvl, 1, 20, 'Character level', 'partyLvl'));
    row.appendChild(el('span', 'pdiffout'));
    diffEls.push({ b: b, el: row });
    return row;
  }
  function drawNow() {
    diffEls = [];   // filled again by the combat blocks drawn now
    var root = $('pEditor'), sy = root.closest('.pane') ? root.closest('.pane').scrollTop : 0;
    root.innerHTML = '';
    if (campId) return drawCamp(root, sy);
    if (!cur) { root.appendChild(emptyState('Nothing open. Pick a session from the list, or start one: a session prep holds the scenes, encounters, riddles, people and places of one game night – a campaign groups several sessions and shares people and places between them.', [['New session prep', 'pNew'], ['New campaign', 'pNewCamp'], ['Import JSON…', 'pImport']])); return; }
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
    bar.appendChild(btn('Save as template', 'Keep the blocks, people and places of this session as a template for new sessions', saveTemplate));
    bar.appendChild(btn('Print', 'Print the read view', printPrep));
    bar.appendChild(btn('Versions', 'Earlier versions of this session prep (stored in this browser)', showVersions));
    if (cloudOK()) { var shb = btn('Share', 'Copy a read-only link anyone can open', function () { sharePrep(shb); }); bar.appendChild(shb); }
    var st = S.status(), wh = el('span', 'pwhere ' + st[1], st[0]); wh.id = 'pWhere'; bar.appendChild(wh);
    root.appendChild(bar);
    if (mode === 'read') { var rv = el('div', 'preadwrap'); rv.id = 'pRead'; root.appendChild(rv); drawRead(); return; }

    var gridE = el('div', 'pgrid'), main = el('div', 'pmain'), side = el('aside', 'pside');
    gridE.appendChild(main); gridE.appendChild(el('div', 'psplit')); gridE.appendChild(side); root.appendChild(gridE); wireSplit(gridE);
    // Session details
    var head = el('fieldset', 'phead'); head.appendChild(el('legend', '', 'Session'));
    var g = el('div', 'grid');
    var t = el('input', 'ptitle'); t.placeholder = 'e.g. Session 12 – The Sunken Temple'; var tl = field('Title', bindText(t, cur, 'title')); g.appendChild(tl);
    var dt = el('input'); dt.type = 'date'; g.appendChild(field('Date (optional)', bindText(dt, cur, 'date')));
    dt.addEventListener('change', function () { drawList(); });
    var cs = el('select', 'pcampsel'), co = [['', '— no campaign —']].concat((window.ECCampaigns ? ECCampaigns.list() : []).map(function (x) { return [x.p.id, x.p.name || 'Untitled campaign']; }));
    co.forEach(function (o) { cs.appendChild(new Option(o[1], o[0])); });
    if (cur.campaignId && !co.some(function (o) { return o[0] === cur.campaignId; })) cs.appendChild(new Option('(campaign not found)', cur.campaignId));
    cs.value = cur.campaignId || ''; cs.onchange = function () { cur.campaignId = cs.value; changed(true); drawList(); };
    g.appendChild(field('Campaign', cs));
    var nt = el('textarea'); nt.placeholder = 'Goals, reminders, loot …'; var nl = field('Notes (optional)', bindText(nt, cur, 'notes')); nl.classList.add('wide'); g.appendChild(nl);
    head.appendChild(g); head.appendChild(el('p', 'hint', 'Tip: write @ and a name (e.g. @Captain Rhea) in any text to link a person or location.'));
    main.appendChild(head);
    side.appendChild(drawListEditor('npc')); side.appendChild(drawListEditor('loc'));
    var cmp = campOfPrep(cur);
    if (cmp) {
      var cf = el('fieldset', 'pcampside'); cf.appendChild(el('legend', '', 'From the campaign'));
      ['npc', 'loc'].forEach(function (k) {
        var arr = cmp[KINDS[k].list]; if (!arr.length) return;
        cf.appendChild(el('div', 'pcsh', KINDS[k].label + ' (' + arr.length + ')'));
        var ul = el('ul', 'pclist'); arr.forEach(function (n) { var li = el('li', '', n.name || 'Unnamed ' + KINDS[k].one); li.title = n.description || ''; ul.appendChild(li); }); cf.appendChild(ul);
      });
      if (!cmp.npcs.length && !cmp.locations.length) cf.appendChild(el('p', 'hint', 'No people or locations in the campaign yet.'));
      cf.appendChild(el('p', 'hint', 'Usable in every session of "' + (cmp.name || 'Untitled campaign') + '" (dropdowns and @mentions).'));
      cf.appendChild(btn('Edit in campaign', 'Open the campaign', function () { openCamp(cmp.id); }, 'ghost addsub'));
      side.appendChild(cf);
    }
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

  // Folded people / locations (only the name and type are shown), kept in this browser: { id: 1 }
  function foldMap() { try { return JSON.parse(lsGet('ec-fold')) || {}; } catch (e) { return {}; } }
  function isFolded(id) { return !!foldMap()[id]; }
  function setFolded(ids, on) {
    var m = foldMap(); ids.forEach(function (id) { if (on) m[id] = 1; else delete m[id]; });
    var k = Object.keys(m); if (k.length > 500) k.slice(0, k.length - 500).forEach(function (id) { delete m[id]; });
    lsSet('ec-fold', JSON.stringify(m));
  }
  function kindLine(kind, n) {   // the type shown next to a folded name
    if (!n.adv) return '';
    return kind === 'loc' ? ltypeOf(n) : [speciesOf(n), n.role].filter(Boolean).join(' · ');
  }
  function drawListEditor(kind, own, onCh) {
    own = own || cur; onCh = onCh || changed;
    var K = KINDS[kind], arr = own[K.list], blocks = own.blocks || [];
    var box = el('fieldset', K.cls); var lg = el('legend', '', K.label + ' (' + arr.length + ')'); box.appendChild(lg);
    if (arr.length > 1) {   // fold / unfold all
      var allF = arr.every(function (n) { return isFolded(n.id) && n.name.trim(); });
      lg.appendChild(btn(allF ? 'Unfold all' : 'Fold all', allF ? 'Show all details' : 'Show only names and types', function () {
        setFolded(arr.filter(function (n) { return n.name.trim(); }).map(function (n) { return n.id; }), !allF); draw();
      }, 'ghost pfoldall'));
    }
    if (!arr.length) box.appendChild(el('p', 'hint pemptyhint', kind === 'npc'
      ? 'Nobody yet – add the people the players may meet. In a block, “@Name” links to them.'
      : 'No places yet – add where the session happens. In a block, “@Name” links to them.'));
    arr.forEach(function (n, i) {
      var row = el('div', K.row); row.dataset.id = n.id;
      var folded = isFolded(n.id) && !!n.name.trim();   // an entry without a name is never folded
      var fb = btn(folded ? '▸' : '▾', folded ? 'Show the details of ' + n.name : 'Fold (show only the name)', function () { setFolded([n.id], !folded); draw(); }, 'ghost pfold');
      fb.setAttribute('aria-expanded', String(!folded));
      if (folded) {
        row.classList.add('pfolded');
        var top0 = el('div', 'top'); top0.appendChild(fb);
        var nb = btn('', 'Show the details of ' + n.name, function () { setFolded([n.id], false); draw(); }, 'ghost pfoldname');
        nb.appendChild(el('b', '', n.name)); var kl = kindLine(kind, n); if (kl) nb.appendChild(el('span', 'pfoldkind', kl));
        top0.appendChild(nb); row.appendChild(top0); box.appendChild(row); return;
      }
      var nm = el('input'); nm.placeholder = 'Name'; bindText(nm, n, 'name', onCh);
      nm.addEventListener('change', function () { var n = drawN; afterClick(function () { if (drawN === n) draw(); }); });
      var ds = el('textarea'); ds.rows = 2; ds.placeholder = K.ph; bindText(ds, n, 'description', onCh);
      var top = el('div', 'top'); if (n.name.trim()) top.appendChild(fb); top.appendChild(nm);
      var cmpT = own.format !== 'EncounterCreatorCampaign' ? campOfPrep(own) : null;
      if (cmpT) top.appendChild(btn('To campaign', 'Move this ' + K.one + ' to the campaign "' + (cmpT.name || 'Untitled campaign') + '" – then every session of it can use it', function () { toCampaign(kind, n); }, 'ghost pcampbtn'));
      top.appendChild(btn('✕', 'Remove ' + K.one, function () {
        var used = blocks.some(function (b) { return (kind === 'loc' && b.locationId === n.id) || b.story.some(function (s) { return s.kind === kind && (s.npcId === n.id || s.locId === n.id); }); });
        var filled = n.name.trim() || n.description.trim();   // empty entries simply go, others can be undone
        blocks.forEach(function (b) {   // where it is used, the name stays
          if (kind === 'loc' && b.locationId === n.id) b.locationName = n.name;
          b.story.forEach(function (s) { if (s.npcId === n.id) s.npcName = n.name; if (s.locId === n.id) s.locName = n.name; });
        });
        var u = takeOut(arr, i, function () { onCh(true); }, isOpen(own));
        if (filled || used) ECUndo.offer((n.name.trim() ? '"' + n.name.trim() + '"' : 'the ' + K.one) + (own.format === 'EncounterCreatorCampaign' ? ' from the campaign' : ''), u);
      }, 'ghost rm'));
      row.appendChild(top);
      row.appendChild(modeSwitch(n, onCh, kind));
      row.appendChild(ds);
      if (kind === 'npc' && n.adv) row.appendChild(personAdv(n, onCh, own));
      if (kind === 'loc' && n.adv) row.appendChild(locationAdv(n, own, onCh));
      box.appendChild(row);
    });
    box.appendChild(btn('+ ' + capW(K.one), 'Add a ' + K.one, function () {
      arr.push({ id: newId(), name: '', description: '' }); onCh(true);
      var r = $('pEditor').querySelectorAll('.' + K.row + ' input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    return box;
  }
  function capW(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  // ---- Basic / Advanced people and locations ----
  // Advanced only adds fields; switching back to Basic hides them but keeps them.
  var SPECIES = ['Aasimar', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Goliath', 'Halfling', 'Human', 'Orc', 'Tiefling', 'Half-Elf', 'Half-Orc'];
  var CTYPES = ['Humanoid', 'Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Monstrosity', 'Ooze', 'Plant', 'Undead'];
  var SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
  var ATTITUDES = [['friendly', 'Friendly'], ['neutral', 'Neutral'], ['hostile', 'Hostile']];
  var STATUSES = [['alive', 'Alive'], ['dead', 'Dead'], ['missing', 'Missing'], ['unknown', 'Unknown']];
  function labelOf(list, v) { var x = list.filter(function (y) { return y[0] === v; })[0]; return x ? x[1] : ''; }
  function speciesOf(n) { return n.species === 'custom' ? (n.speciesCustom || '').trim() : (n.species || ''); }
  function advDefaults(n) {
    n.ctype = n.ctype || ''; n.size = n.size || ''; n.species = n.species || ''; n.speciesCustom = n.speciesCustom || ''; n.role = n.role || ''; n.attitude = n.attitude || ''; n.status = n.status || '';
    n.coins = n.coins || { cp: 0, sp: 0, gp: 0, pp: 0 }; n.loot = n.loot || []; n.items = n.items || [];
    return n;
  }
  function modeSwitch(n, onCh, kind) {
    var w = el('div', 'pmode'); w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Basic or advanced');
    [['Basic', false], ['Advanced', true]].forEach(function (x) {
      var b = btn(x[0], x[1] ? (kind === 'loc' ? 'More fields: type, environment, where it lies, capital …' : 'More fields: species, role, stat block, inventory …') : 'Just name and description (advanced details are kept)', function () { if (!!n.adv === x[1]) return; n.adv = x[1]; if (x[1]) (kind === 'loc' ? locDefaults : advDefaults)(n); onCh(true); }, 'ghost');
      b.setAttribute('aria-pressed', String(!!n.adv === x[1])); w.appendChild(b);
    });
    return w;
  }
  function selectOf(opts, value, first, onPick) {
    var s = el('select'); s.appendChild(new Option(first, ''));
    opts.forEach(function (o) { s.appendChild(new Option(o[1], o[0])); });
    s.value = value || ''; s.onchange = function () { onPick(s.value); }; return s;
  }
  function monNow(m) { var f = m && m.ref && window.Monsters && Monsters.find ? Monsters.find(m.ref) : null; return f ? f.data : (m ? m.data : null); }
  function personAdv(n, onCh, own) {
    advDefaults(n);
    var w = el('div', 'padv'), g = el('div', 'grid');
    var sp = selectOf(SPECIES.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.species, '— species —', function (v) { n.species = v; onCh(true); });
    g.appendChild(field('Species', sp));
    if (n.species === 'custom') { var cs = el('input'); cs.placeholder = 'e.g. Kenku'; g.appendChild(field('Custom species', bindText(cs, n, 'speciesCustom', onCh))); }
    g.appendChild(field('Creature type', selectOf(CTYPES.map(function (x) { return [x, x]; }), n.ctype, '—', function (v) { n.ctype = v; onCh(); })));
    g.appendChild(field('Size', selectOf(SIZES.map(function (x) { return [x, x]; }), n.size, '—', function (v) { n.size = v; onCh(); })));
    var ro = el('input'); ro.placeholder = 'e.g. Innkeeper'; g.appendChild(field('Role', bindText(ro, n, 'role', onCh)));
    g.appendChild(field('Attitude', selectOf(ATTITUDES, n.attitude, '—', function (v) { n.attitude = v; onCh(); })));
    g.appendChild(field('Status', selectOf(STATUSES, n.status, '—', function (v) { n.status = v; onCh(); })));
    g.appendChild(field('Found at', selectOf(pool('loc', own).map(function (x) { return [x.id, x.name || 'Unnamed location']; }), n.foundAt, '— nowhere in particular —', function (v) { n.foundAt = v; onCh(); })));
    w.appendChild(g);
    var kSb = n.id + ':sb', kInv = n.id + ':inv', who = (n.name || 'this person').trim() || 'this person';
    var showSb = !!n.monster || openSec[kSb], showInv = hasLoot(n) || openSec[kInv];
    // Stat block: a monster from the Builder (a copy is kept for share links and deleted monsters)
    var sb = el('div', 'psec pnpcsb');
    sb.appendChild(secHead('Stat block', 'the stat block', function () { return !!n.monster; }, function () { var m = n.monster; n.monster = null; return function () { n.monster = m; }; }, kSb, function () { onCh(true); }, who));
    if (n.monster) {
      var li = el('div', 'pnpcmon'), d = monNow(n.monster) || {};
      var ob = btn('', 'Show or hide the stat block', function () { var x = li.querySelector('.sb'); if (x) x.remove(); else li.appendChild(card('monster', function () { return monNow(n.monster); })); }, 'open');
      ob.appendChild(el('b', '', (d.basic && d.basic.name) || n.monster.name || 'Unnamed monster'));
      ob.appendChild(el('span', '', n.monster.ref && window.Monsters && Monsters.find(n.monster.ref) ? '' : ' · copy'));
      var top = el('div', 'top'); top.appendChild(ob);
      li.appendChild(top); sb.appendChild(li);
    } else {
      var key = 'npc:' + n.id, row = el('div', 'paddmon'), wrap = el('div', 'vpick');
      var s = el('input', 'pnsearch'); s.placeholder = '+ Link a monster from your list…'; s.setAttribute('aria-label', 'Link a stat block'); s.autocomplete = 'off';
      var pick = el('ul', 'vpicklist'); pick.hidden = true;
      var drawPick = function () {
        var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
        var list = (window.Monsters ? Monsters.list() : []).filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (srdOn[key] !== false || !m.source); })
          .sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); }).slice(0, 60);
        if (!list.length) { pick.innerHTML = '<li class="empty">' + (f ? 'No match.' : 'No monsters yet – make one in the Builder.') + '</li>'; return; }
        list.forEach(function (m) {
          var li2 = el('li'), bb = el('button'); bb.type = 'button';
          bb.appendChild(el('b', '', m.name || 'Unnamed monster')); bb.appendChild(el('span', '', ' CR ' + (m.cr || '?') + (m.source ? ' · ' + m.source : '')));
          bb.onmousedown = function (e) { e.preventDefault(); };
          bb.onclick = function () { n.monster = { ref: m.id, name: m.name, data: JSON.parse(JSON.stringify(m.data)) }; onCh(true); };
          li2.appendChild(bb); pick.appendChild(li2);
        });
      };
      s.onfocus = function () { drawPick(); pick.hidden = false; };
      s.oninput = drawPick;
      s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
      s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
      wrap.appendChild(s); wrap.appendChild(pick); row.appendChild(wrap);
      row.appendChild(srdSwitch(key, function () { s.focus(); drawPick(); pick.hidden = false; }));
      sb.appendChild(row);
    }
    if (showSb) w.appendChild(sb);
    var inv = el('div', 'psec pinv');
    inv.appendChild(secHead('Inventory', 'the inventory', function () { return hasLoot(n); }, function () { return takeLoot(n); }, kInv, function () { onCh(true); }, who));
    lootFields(inv, n, 'inv:' + n.id, function () { onCh(); }, function () { onCh(true); });
    if (showInv) w.appendChild(inv);
    if (!showSb || !showInv) {
      var ab = el('div', 'paddsec');
      if (!showSb) ab.appendChild(btn('+ Stat block', 'Link a monster from your list as stat block', function () { openSec[kSb] = true; onCh(true); }, 'ghost'));
      if (!showInv) ab.appendChild(btn('+ Inventory', 'Coins, items and magic items this person carries', function () { openSec[kInv] = true; onCh(true); }, 'ghost'));
      w.appendChild(ab);
    }
    return w;
  }
  // ---- Advanced locations: type, environment, inside (layer above), capital ----
  var LTYPES = ['Plane', 'Continent', 'Region', 'Country / Kingdom', 'Province', 'City', 'Town', 'Village', 'Hamlet', 'District', 'Castle / Fortress', 'Temple', 'Tavern / Inn', 'Shop', 'Building', 'Ruin', 'Dungeon', 'Cave', 'Forest', 'Mountain', 'Lake / River', 'Island', 'Road'];
  var ENVS = ['Any', 'Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Planar', 'Swamp', 'Underdark', 'Underwater', 'Urban'];
  function locDefaults(n) {
    ['ltype', 'ltypeCustom', 'env', 'envCustom', 'parent', 'capitalOf'].forEach(function (k) { n[k] = n[k] || ''; });
    n.coins = n.coins || { cp: 0, sp: 0, gp: 0, pp: 0 }; n.loot = n.loot || []; n.items = n.items || [];
    return n;
  }
  function ltypeOf(n) { return !n.adv ? '' : n.ltype === 'custom' ? (n.ltypeCustom || '').trim() : (n.ltype || ''); }
  function envOf(n) { return !n.adv ? '' : n.env === 'custom' ? (n.envCustom || '').trim() : (n.env || ''); }
  function locById(list, id) { return id ? list.filter(function (x) { return x.id === id; })[0] || null : null; }
  // The places above n (nearest first), only advanced ones count; stops at loops
  function ancestors(n, list) {
    var out = [], seen = {}; seen[n.id] = 1;
    for (var x = n.adv ? locById(list, n.parent) : null; x && !seen[x.id]; x = x.adv ? locById(list, x.parent) : null) { out.push(x); seen[x.id] = 1; }
    return out;
  }
  function isCapital(n, list) { return !!(n.adv && n.capitalOf && ancestors(n, list).some(function (a) { return a.id === n.capitalOf; })); }
  function locationAdv(n, own, onCh) {
    locDefaults(n);
    var list = pool('loc', own), w = el('div', 'padv'), g = el('div', 'grid');
    g.appendChild(field('Type', selectOf(LTYPES.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.ltype, '—', function (v) { n.ltype = v; onCh(true); })));
    if (n.ltype === 'custom') { var ct = el('input'); ct.placeholder = 'e.g. Floating island'; g.appendChild(field('Custom type', bindText(ct, n, 'ltypeCustom', onCh))); }
    g.appendChild(field('Environment', selectOf(ENVS.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.env, '—', function (v) { n.env = v; onCh(true); })));
    if (n.env === 'custom') { var ce = el('input'); ce.placeholder = 'e.g. Volcanic'; g.appendChild(field('Custom environment', bindText(ce, n, 'envCustom', onCh))); }
    // Inside: any other location except itself and the places inside it (no loops)
    var below = {}; (function mark(id) { list.forEach(function (x) { if (x.parent === id && x.adv && !below[x.id] && x.id !== n.id) { below[x.id] = 1; mark(x.id); } }); })(n.id);
    var opts = list.filter(function (x) { return x.id !== n.id && !below[x.id]; }).map(function (x) { return [x.id, (x.name || 'Unnamed location') + (ltypeOf(x) ? ' (' + ltypeOf(x) + ')' : '')]; });
    g.appendChild(field('Inside', selectOf(opts, n.parent, '— nowhere —', function (v) { n.parent = v; if (!v) n.capitalOf = ''; onCh(true); })));
    var anc = ancestors(n, list);
    if (anc.length) g.appendChild(field('Capital of', selectOf(anc.map(function (a) { return [a.id, a.name || 'Unnamed location']; }), anc.some(function (a) { return a.id === n.capitalOf; }) ? n.capitalOf : '', '— not a capital —', function (v) { n.capitalOf = v; onCh(); })));
    w.appendChild(g);
    // Treasure: coins, items and magic items kept at this place (added with a button)
    var kT = n.id + ':tre', showT = hasLoot(n) || openSec[kT];
    var tr = el('div', 'psec pinv ptreas');
    tr.appendChild(secHead('Treasure', 'the treasure', function () { return hasLoot(n); }, function () { return takeLoot(n); }, kT, function () { onCh(true); }, (n.name || 'this location').trim() || 'this location'));
    lootFields(tr, n, 'tre:' + n.id, function () { onCh(); }, function () { onCh(true); });
    if (showT) w.appendChild(tr);
    else { var ab = el('div', 'paddsec'); ab.appendChild(btn('+ Treasure', 'Coins, items and magic items kept at this place', function () { openSec[kT] = true; onCh(true); }, 'ghost')); w.appendChild(ab); }
    return w;
  }
  // Read mode: path, environment, capital, places inside, people there and treasure (side list and popup)
  function locationRead(n, list, npcs) {
    var h = '', anc = ancestors(n, list).reverse();
    function lk(x) { return ql('loc', x.id, esc(x.name || 'Unnamed location')); }   // other places can be clicked
    if (anc.length) h += '<p class="rpath">' + anc.concat([n]).map(function (x) { return (x === n ? '<b>' + esc(x.name || 'Unnamed location') + '</b>' : lk(x)) + (isCapital(x, list) ? ' (capital)' : ''); }).join(' → ') + '</p>';
    var facts = [ltypeOf(n), envOf(n)].filter(Boolean);
    if (facts.length) h += '<p class="rfacts">' + esc(facts.join(' · ')) + '</p>';
    var caps = list.filter(function (x) { return x.capitalOf === n.id && isCapital(x, list); });
    if (caps.length) h += '<p><b class="k">Capital</b> ' + caps.map(lk).join(', ') + '</p>';
    var kids = list.filter(function (x) { return x.adv && x.parent === n.id && x.id !== n.id; });
    if (kids.length) h += '<p><b class="k">Places here</b> ' + kids.map(function (x) { return lk(x) + (ltypeOf(x) ? ' <span class="rspec">(' + esc(ltypeOf(x)) + ')</span>' : ''); }).join(', ') + '</p>';
    var who = (npcs || []).filter(function (x) { return x.adv && x.foundAt === n.id; });
    if (who.length) h += '<p><b class="k">People here</b> ' + who.map(function (x) { return ql('npc', x.id, esc(x.name || 'Unnamed person')); }).join(', ') + '</p>';
    if (n.adv) {
      var tre = [coinStr(n.coins)].concat(lootTexts(n)).concat((n.items || []).map(function (x) { return itemNow(x).name || 'Unnamed item'; })).filter(Boolean);
      if (tre.length) h += '<p class="rinv"><b class="k">Treasure</b> ' + esc(tre.join(' · ')) + '</p>';
    }
    return h;
  }
  // Read mode: the extra lines of an advanced person (side list and popup)
  function personRead(n, locs) {
    var kind = [n.size, n.ctype ? n.ctype.toLowerCase() : ''].filter(Boolean).join(' ');
    var h = '', facts = [kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : '', n.role, labelOf(ATTITUDES, n.attitude), labelOf(STATUSES, n.status)].filter(Boolean);
    if (facts.length) h += '<p class="rfacts">' + esc(facts.join(' · ')) + '</p>';
    var at = locById(locs || [], n.foundAt);
    if (at) h += '<p><b class="k">Found at</b> ' + ql('loc', at.id, esc(at.name || 'Unnamed location')) + '</p>';
    var inv = [coinStr(n.coins)].concat(lootTexts(n)).concat((n.items || []).map(function (x) { return itemNow(x).name || 'Unnamed item'; })).filter(Boolean);
    if (inv.length) h += '<p class="rinv"><b class="k">Inventory</b> ' + esc(inv.join(' · ')) + '</p>';
    if (n.monster) { var d = monNow(n.monster) || {}; h += '<p><button type="button" class="rnpcsb" data-id="' + esc(n.id) + '">Stat block: ' + esc((d.basic && d.basic.name) || n.monster.name || 'Monster') + '</button></p>'; sideMons[n.id] = n.monster; }
    return h;
  }
  var sideMons = {};
  // Opens / closes the stat block under a "Stat block: …" button in the read view or the popup
  function toggleNpcSb(b) {
    var nx = b.parentNode.nextElementSibling;
    if (nx && nx.classList.contains('sb')) { nx.remove(); return; }
    var m = sideMons[b.dataset.id]; if (!m) return;
    b.parentNode.parentNode.insertBefore(card('monster', function () { return monNow(m); }), b.parentNode.nextSibling);
  }
  // Dropdown of people or locations, with "New …" at the end
  // Moves a person / location of the open session into its campaign (same id: blocks, story parts
  // and @mentions keep working). Same name already in the campaign: use that one, or keep both.
  function toCampaign(kind, n) {
    var K = KINDS[kind], p = cur;
    if (!p || !p.campaignId) return;
    if (!n.name.trim()) { ecAlert('Give the ' + K.one + ' a name first.'); return; }
    var c = window.ECCampaigns && ECCampaigns.edit(p.campaignId); if (!c) { ecAlert('The campaign was not found.'); return; }
    var same = c[K.list].filter(function (x) { return x.name.trim().toLowerCase() === n.name.trim().toLowerCase(); })[0];
    // a location inside places that exist only in this session: they can come along
    var extra = [];
    if (kind === 'loc') {
      var up = ancestors(n, pool('loc', p)).filter(function (a) { return p.locations.indexOf(a) > -1; });
      if (up.length) return ecConfirm('"' + n.name + '" lies inside ' + up.map(function (a) { return '"' + (a.name || 'Unnamed location') + '"'; }).join(' → ') + ', which ' + (up.length === 1 ? 'is' : 'are') + ' only in this session. Move ' + (up.length === 1 ? 'it' : 'them') + ' to the campaign too?',
        up.length === 1 ? 'Yes, move it too' : 'Yes, move them too', 'No, only "' + n.name + '"').then(function (yes) { if (yes) extra = up; go(); });
    }
    return go();
    function finish(target) {
      if (target) {   // use the campaign's entry: add the text, point everything here to it
        var d = n.description.trim();
        if (d && target.description.indexOf(d) < 0) target.description = (target.description.trim() ? target.description.trim() + '\n\n' : '') + d;
        p.blocks.forEach(function (b) {
          if (kind === 'loc' && b.locationId === n.id) { b.locationId = target.id; b.locationName = target.name; }
          b.story.forEach(function (s) { if (s.npcId === n.id) { s.npcId = target.id; s.npcName = target.name; } if (s.locId === n.id) { s.locId = target.id; s.locName = target.name; } });
        });
        if (kind === 'loc') p.locations.concat(extra).forEach(function (x) { if (x.parent === n.id) x.parent = target.id; if (x.capitalOf === n.id) x.capitalOf = target.id; });
      } else c[K.list].push(JSON.parse(JSON.stringify(n)));
      extra.forEach(function (a) { c.locations.push(JSON.parse(JSON.stringify(a))); });
      ECCampaigns.changed();
      // the campaign is saved first, then the entry leaves the session (nothing gets lost in between)
      Promise.resolve(ECCampaigns.persist()).then(function () {
        [n].concat(extra).forEach(function (x) { var i = p[K.list].indexOf(x); if (i > -1) p[K.list].splice(i, 1); });
        if (cur === p) { changed(true); msg('"' + n.name + '" is now in the campaign "' + (c.name || 'Untitled campaign') + '".'); }
        else { S.changed(); S.persist(); }
      });
    }
    function go() {
    if (!same) return finish(null);
    var dl = el('dialog', 'cdialog');
    dl.appendChild(el('h3', '', '"' + same.name + '" is already in the campaign'));
    dl.appendChild(el('p', 'hint', 'Use the campaign\'s ' + K.one + ' (this session\'s description is added to it), or keep both?'));
    var f = el('form'); f.method = 'dialog';
    [['use', 'Use the campaign\'s', ''], ['both', 'Keep both', 'ghost'], ['cancel', 'Cancel', 'ghost']].forEach(function (x) { var b = el('button', x[2], x[1]); b.value = x[0]; f.appendChild(b); });
    dl.appendChild(f);
    dl.addEventListener('close', function () { var v = dl.returnValue; dl.remove(); if (v === 'use') finish(same); else if (v === 'both') finish(null); });
    document.body.appendChild(dl); dl.showModal();
    }
  }
  function pickSelect(kind, value, fallbackName, onPick, firstLabel) {
    var K = KINDS[kind], sel = el('select');
    if (firstLabel != null) { var o0 = el('option', '', firstLabel); o0.value = ''; sel.appendChild(o0); }
    cur[K.list].forEach(function (n) { var o = el('option', '', n.name || 'Unnamed ' + K.one); o.value = n.id; sel.appendChild(o); });
    var ce = campEntries(kind, cur);
    if (ce.length) { var og = el('optgroup'); og.label = 'From the campaign'; ce.forEach(function (n) { var o = el('option', '', n.name || 'Unnamed ' + K.one); o.value = n.id; og.appendChild(o); }); sel.appendChild(og); }
    if (value && !findIn(kind, value)) { var ox = el('option', '', (fallbackName || 'Removed ' + K.one) + ' (not in list)'); ox.value = value; sel.insertBefore(ox, firstLabel != null ? sel.children[1] || null : sel.firstChild); }
    var on = el('option', '', 'New ' + K.one + '…'); on.value = '__new'; sel.appendChild(on);
    sel.value = value || '';
    sel.onchange = function () {
      var v = sel.value;
      if (v === '__new') {
        var own = cur;
        ecPrompt('Name of the new ' + K.one + ':').then(function (name) {
          if (!name || !name.trim() || cur !== own) { sel.value = value || ''; return; }
          var n = { id: newId(), name: name.trim(), description: '' }; cur[K.list].push(n);
          onPick(n.id); changed(true);
        });
        return;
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
    top.appendChild(btn('Copy to…', 'Copy this block into another session', function () { copyDialog(b); }));
    top.appendChild(btn('Duplicate', 'Duplicate block', function () { var c = JSON.parse(JSON.stringify(b)); c.id = newId(); cur.blocks.splice(i + 1, 0, c); changed(true); }));
    top.appendChild(btn(collapsed[b.id] ? 'Expand' : 'Collapse', 'Show or hide the details', function () { collapsed[b.id] = !collapsed[b.id]; draw(); }));
    top.appendChild(removeBtn('block', function () {
      return !!(b.title.trim() || b.description.trim() || b.locationId || b.locationNote.trim() || b.images.length || b.monsters.length || b.items.length || lootTexts(b).length || !!coinStr(b.coins)
        || b.story.length || b.riddle.solution.trim() || b.riddle.hints.some(function (x) { return String(x).trim(); }));
    }, function () { return takeOut(cur.blocks, i, function () { changed(true); }, isOpen(cur)); }));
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
    // Images and Loot only when they have something or were added (empty ones are hidden again after a reload)
    var showImg = b.images.length || openSec[b.id + ':img'], showLoot = hasLoot(b) || openSec[b.id + ':loot'];
    if (showImg) box.appendChild(drawImages(b));
    if (hasMon(b.type)) box.appendChild(drawMonsters(b));
    if (hasRid(b.type)) box.appendChild(drawRiddle(b));
    if (hasStory(b.type)) box.appendChild(drawStory(b));
    if (showLoot) box.appendChild(drawLoot(b));
    if (!showImg || !showLoot) {
      var ab = el('div', 'paddsec');
      if (!showImg) ab.appendChild(btn('+ Images', 'Add pictures to this block (you can also drag & drop or paste them here)', function () { openSec[b.id + ':img'] = true; draw(); }, 'ghost'));
      if (!showLoot) ab.appendChild(btn('+ Loot', 'Add loot to this block: coins, items, magic items', function () { openSec[b.id + ':loot'] = true; draw(); }, 'ghost'));
      box.appendChild(ab);
    }
    // drag & drop pictures anywhere onto the block
    box.addEventListener('dragover', function (e) { if (e.dataTransfer && [].some.call(e.dataTransfer.types || [], function (t) { return t === 'Files'; })) { e.preventDefault(); box.classList.add('drop'); } });
    box.addEventListener('dragleave', function (e) { if (!box.contains(e.relatedTarget)) box.classList.remove('drop'); });
    box.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); box.classList.remove('drop'); addImages(b, e.dataTransfer.files); });
    return box;
  }
  var openSec = {};   // Images / Loot sections opened in this page view (block id + ':img' / ':loot')
  function hasLoot(b) { return b.items.length > 0 || lootTexts(b).length > 0 || !!coinStr(b.coins); }
  // Section heading with ✕: hides the section and removes its content. clear() returns the undo
  // function (or { undo, final }); with content the Undo bar offers it back.
  function secHead(title, what, has, clear, key, chg, where) {
    where = where || 'this block';
    var h = el('div', 'pshead psechead'); h.appendChild(el('span', '', title));
    h.appendChild(btn('✕', 'Remove ' + what + ' from ' + where, function () {
      var full = has(), on = isOpen(cur || curCamp());
      function redraw() { if (chg) chg(); else changed(true); }
      openSec[key] = false; var r = clear(); redraw();
      var u = typeof r === 'function' ? r : r && r.undo, fin = r && r.final;
      if (full && u) ECUndo.offer(what + ' from ' + where, function () { if (!on()) return false; u(); openSec[key] = true; redraw(); }, fin);
      else if (fin) fin();
    }, 'ghost rm'));
    return h;
  }
  // Coins, items and magic items of a block / person / location taken out (for the undo)
  function takeLoot(n) {
    var o = { coins: n.coins, loot: n.loot, items: n.items };
    n.coins = { cp: 0, sp: 0, gp: 0, pp: 0 }; n.loot = []; n.items = [];
    return function () { n.coins = o.coins; n.loot = o.loot; n.items = o.items; };
  }

  // ---- Images ----
  function imgWhere() { return curWhere === 'cloud' && cloudOK() ? 'cloud' : 'local'; }
  function allImageIds(p) { var s = []; (p.blocks || []).forEach(function (b) { (b.images || []).forEach(function (x) { s.push(x.id); }); }); return s; }
  // except: one session id or a list of them
  function usedElsewhere(id, except) {
    var ex = [].concat(except || []);
    if (cur && ex.indexOf(cur.id) < 0 && allImageIds(cur).indexOf(id) > -1) return true;
    return allPreps().some(function (x) { return ex.indexOf(x.p.id) < 0 && (!cur || x.p.id !== cur.id) && allImageIds(x.p).indexOf(id) > -1; });
  }
  // Deletes pictures that no session uses any more
  function dropPics(list) { setTimeout(function () { list.forEach(function (x) { if (!usedElsewhere(x.id)) ECImages.remove(x.id); }); }, 0); }
  function addImages(b, files) {
    files = [].filter.call(files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    msg('Adding ' + files.length + ' image' + (files.length === 1 ? '' : 's') + '…');
    var where = imgWhere();
    files.reduce(function (pr, f) {
      return pr.then(function () {
        return ECImages.fromFile(f).then(function (rec) { return ECImages.put(rec, where).then(function (id) { b.images.push({ id: id, caption: f.name && !/^image\.\w+$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, '') : '', w: rec.w, h: rec.h, size: 'm' }); changed(true); }); });
      });
    }, Promise.resolve()).then(function () { msg('Image added.'); }).catch(function (e) { msg(''); ecAlert('Could not add image: ' + e.message); });
  }
  function hydrate(root) {
    [].forEach.call(root.querySelectorAll('img[data-img]:not([src])'), function (im) {
      var blk = im.closest('details.rblock'); if (blk && !blk.open) return;   // load when the block is opened
      ECImages.get(im.dataset.img).then(function (r) { if (r) im.src = r.d; else im.alt = 'Image not found'; });
    });
  }
  function drawImages(b) {
    var sec = el('div', 'psec pimgsec');
    sec.appendChild(secHead('Images', b.images.length === 1 ? 'the picture' : 'the ' + b.images.length + ' pictures', function () { return b.images.length > 0; }, function () {
      var old = b.images; b.images = [];
      return { undo: function () { b.images = old.concat(b.images); }, final: function () { dropPics(old); } };
    }, b.id + ':img'));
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
      tools.appendChild(btn('✕', 'Remove image', function () {   // the picture itself is deleted when the removal is final
        ECUndo.offer(x.caption.trim() ? 'the image "' + x.caption.trim() + '"' : 'the image', takeOut(b.images, i, function () { changed(true); }, isOpen(cur)), function () { dropPics([x]); });
      }, 'ghost rm'));
      f.appendChild(tools); grid.appendChild(f);
    });
    sec.appendChild(grid);
    var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.hidden = true;
    fi.onchange = function () { var fs = [].slice.call(fi.files); fi.value = ''; addImages(b, fs); };
    var row = el('div', 'paddmon');
    row.appendChild(btn('+ Image', 'Add pictures (e.g. a map)', function () { fi.click(); }, 'ghost paddimg'));
    row.appendChild(el('span', 'hint', 'or drag & drop / paste (Ctrl+V) while editing this block'));
    row.appendChild(fi); sec.appendChild(row);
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
  // Stat block / item cards remember what they show, so they can be redrawn (2014/2024 style switch)
  function fillCard(d) { d.innerHTML = d._kind === 'item' ? (window.MagicItems ? MagicItems.html(d._get()) : '') : statblockParts(d._get()).html; }
  function card(kind, get) { var d = el('div', kind === 'item' ? 'sb mi' : 'sb'); d._kind = kind; d._get = get; fillCard(d); return d; }
  function itemCard(x) { return card('item', function () { return itemNow(x); }); }
  function monsterCard(m) { return card('monster', function () { return m.data; }); }
  window.addEventListener('ec-style', function () { [].forEach.call($('pEditor').querySelectorAll('.sb'), function (d) { if (d._get) fillCard(d); }); });
  // SRD switch next to each "add" field (monsters of a combat block, magic items of a block): on by default
  var srdOn = {};
  function srdSwitch(key, onChange) {
    var l = el('label', 'srdf'), i = el('input'); i.type = 'checkbox'; i.checked = srdOn[key] !== false;
    l.title = 'Show SRD entries in this list'; l.appendChild(i); l.appendChild(document.createTextNode(' SRD'));
    i.onchange = function () { srdOn[key] = i.checked; onChange(); };
    return l;
  }
  function itemInfo(d) { var r = d.rarity === 'custom' ? (d.rarityText || '') : d.rarity; return [d.type, r].filter(Boolean).join(', '); }
  // Coins, plain items and magic items of a block's loot or a person's inventory (o: { coins, loot, items })
  function lootFields(sec, o, key, sch, chg) {
    sec.dataset.lootkey = key;
    // Coins: type a number or use the field's arrows
    var cr = el('div', 'pcoins');
    COINS.forEach(function (k) {
      var box = el('div', 'pcoin'), lab = el('span', 'pcoinl', k[1]); lab.title = k[2];
      var inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.value = o.coins[k[0]]; inp.setAttribute('aria-label', k[2] + ' pieces');
      function set(v) { v = Math.max(0, Math.floor(Number(v) || 0)); o.coins[k[0]] = v; if (String(inp.value) !== String(v)) inp.value = v; sch(); }
      inp.oninput = function () { if (inp.value !== '') set(inp.value); };
      inp.onchange = function () { set(inp.value); };
      box.appendChild(lab); box.appendChild(inp); cr.appendChild(box);
    });
    sec.appendChild(cr);
    // Plain items: quantity + text
    o.loot.forEach(function (x, i) {
      var row = el('div', 'plootrow');
      var q = el('input', 'plootq'); q.type = 'number'; q.min = '1'; q.step = '1'; q.value = x.qty; q.setAttribute('aria-label', 'Quantity');
      q.oninput = function () { if (q.value !== '') { x.qty = Math.max(1, Math.floor(Number(q.value) || 1)); sch(); } };
      q.onchange = function () { x.qty = Math.max(1, Math.floor(Number(q.value) || 1)); q.value = x.qty; sch(); };
      row.appendChild(q); row.appendChild(el('span', 'x', '×'));
      var t = el('input', 'ploott'); t.placeholder = 'e.g. Shield'; t.setAttribute('aria-label', 'Item'); t.value = x.text;
      t.oninput = function () { x.text = t.value; sch(); };
      t.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); addLoot(); } };
      row.appendChild(t);
      row.appendChild(btn('▲', 'Move up', function () { move(o.loot, i, -1); }));
      row.appendChild(btn('▼', 'Move down', function () { move(o.loot, i, 1); }));
      row.appendChild(removeBtn('item', function () { return !!x.text.trim(); }, function () { return takeOut(o.loot, i, chg, isOpen(cur || curCamp())); }));
      sec.appendChild(row);
    });
    function addLoot() {
      o.loot.push({ text: '', qty: 1 }); chg();
      var r = $('pEditor').querySelectorAll('[data-lootkey="' + key + '"] .ploott'); if (r.length) r[r.length - 1].focus();
    }
    sec.appendChild(btn('+ Item', 'Add an item (plain text, e.g. Shield)', addLoot, 'ghost addsub'));
    sec.appendChild(el('div', 'pf', 'Magic items'));
    if (o.items.length) {
      var ul = el('ul', 'pmons');
      o.items.forEach(function (x, i) {
        var li = el('li'), d = itemNow(x);
        var nb = btn('', 'Show or hide the item', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else li.appendChild(itemCard(x)); }, 'open');
        nb.appendChild(el('b', '', d.name || 'Unnamed item')); nb.appendChild(el('span', '', ' ' + itemInfo(d) + (x.ref ? '' : ' · copy')));
        li.appendChild(nb);
        li.appendChild(btn('Edit', 'Open in Magic Items', function () { if (window.MagicItems) MagicItems.open(x.ref, x.data, 'prep'); }, 'ghost del'));
        li.appendChild(removeBtn('"' + (d.name || 'Unnamed item') + '"', function () { return true; }, function () { return takeOut(o.items, i, chg, isOpen(cur || curCamp())); }));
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
        .filter(function (p) { return (!f || (p.name || '').toLowerCase().indexOf(f) > -1) && (srdOn[key] !== false || !p.source); })
        .sort(function (a, c) { return (a.name || '').localeCompare(c.name || ''); }).slice(0, 60);
      if (!list.length) { pick.innerHTML = '<li class="empty">' + (f ? 'No match.' : 'No magic items yet – create some in the Magic Items tab.') + '</li>'; return; }
      list.forEach(function (p) {
        var li = el('li'), bb = el('button'); bb.type = 'button';
        bb.appendChild(el('b', '', p.name || 'Unnamed item')); bb.appendChild(el('span', '', ' ' + itemInfo(p) + (p.source ? ' · ' + p.source : '')));
        bb.onmousedown = function (e) { e.preventDefault(); };
        bb.onclick = function () { o.items.push({ ref: p.id, name: p.name, data: JSON.parse(JSON.stringify(p)) }); s.value = ''; chg(); };
        li.appendChild(bb); pick.appendChild(li);
      });
    }
    s.onfocus = function () { drawPick(); pick.hidden = false; };
    s.oninput = drawPick;
    s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
    s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
    wrap.appendChild(s); wrap.appendChild(pick); addRow.appendChild(wrap);
    addRow.appendChild(srdSwitch(key, function () { s.focus(); drawPick(); pick.hidden = false; }));
    sec.appendChild(addRow);
  }
  function drawLoot(b) {
    var sec = el('div', 'psec ploot');
    sec.appendChild(secHead('Loot', 'the loot (coins, items, magic items)', function () { return hasLoot(b); }, function () { return takeLoot(b); }, b.id + ':loot'));
    lootFields(sec, b, b.id + ':i', schedule, function () { changed(true); });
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
      var nb = btn('', 'Show or hide the stat block', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else li.appendChild(monsterCard(m)); }, 'open');
      nb.appendChild(el('b', '', m.name)); nb.appendChild(el('span', '', ' CR ' + crOf(m.data) + ' · ' + xpOf(m.data).toLocaleString('en-US') + ' XP' + (m.ref ? '' : ' · copy')));
      li.appendChild(nb);
      li.appendChild(btn('Edit', 'Open in the builder', function () { editMonster(m); }, 'ghost del'));
      li.appendChild(removeBtn('"' + m.name + '" from the encounter', function () { return true; }, function () { return takeOut(b.monsters, i, function () { changed(true); }, isOpen(cur)); }));
      ul.appendChild(li);
    });
    if (!b.monsters.length) ul.appendChild(el('li', 'empty', 'No monsters yet – add some below.'));
    sec.appendChild(ul);
    var tot = el('div', 'ptotal');
    function updTotal() { var t = 0, n = 0; b.monsters.forEach(function (m) { t += xpOf(m.data) * m.count; n += m.count; }); tot.textContent = n ? n + ' monster' + (n === 1 ? '' : 's') + ' · ' + t.toLocaleString('en-US') + ' XP total' : ''; updDiffs(); }
    sec.appendChild(tot); sec.appendChild(diffRow(b)); updTotal();
    // Add monsters: search your list, or take the builder monster
    var addRow = el('div', 'paddmon');
    var wrap = el('div', 'vpick'); var s = el('input', 'pmsearch'); s.placeholder = '+ Add from my monsters…'; s.setAttribute('aria-label', 'Add a monster'); s.autocomplete = 'off';
    var pick = el('ul', 'vpicklist'); pick.hidden = true;
    function drawPick() {
      var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
      var list = cloudList().filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (srdOn[b.id + ':m'] !== false || !m.source); }).slice(0, 60);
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
    addRow.appendChild(srdSwitch(b.id + ':m', function () { s.focus(); drawPick(); pick.hidden = false; }));
    addRow.appendChild(btn('+ Builder monster', 'Add the monster currently in the builder', function () {
      var cm = window.Monsters.current();
      addMonster(b, { ref: cm.saved ? cm.id : null, name: cm.name || 'Unnamed', data: cm.data });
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
      row.appendChild(btn('▼', 'Move down', function () { move(b.riddle.hints, i, 1); }));
      row.appendChild(removeBtn('hint', function () { return !!String(b.riddle.hints[i]).trim(); }, function () { return takeOut(b.riddle.hints, i, function () { changed(true); }, isOpen(cur)); }));
      sec.appendChild(row);
    });
    sec.appendChild(btn('+ Hint', 'Add a hint', function () {
      b.riddle.hints.push(''); changed(true);
      var r = $('pEditor').querySelectorAll('[data-block="' + b.id + '"] .phint input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    return sec;
  }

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
      top.appendChild(removeBtn('part', function () { return !!part.text.trim(); }, function () { return takeOut(b.story, i, function () { changed(true); }, isOpen(cur)); }));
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
  function readHtml(p, inCamp) {
    var prev = ctx; ctx = p;
    try { return readHtml0(p, inCamp); } finally { ctx = prev; }
  }
  function readHtml0(p, inCamp) {
    var cmp = inCamp ? null : campOfPrep(p);
    var h = inCamp ? '' : '<h2>' + esc(p.title || 'Untitled session') + '</h2>' + (p.date || cmp ? '<div class="sub">' + esc([cmp ? (cmp.name || 'Untitled campaign') : '', p.date].filter(Boolean).join(' · ')) + '</div>' : '');
    if (p.notes && !inCamp) h += '<p class="pnotes">' + txtL(p.notes) + '</p>';   // in the campaign view the notes are under the session title
    var tot = coinStr(coinSum(p.blocks));
    if (tot) h += '<p class="rlootsum"><b class="k">Session loot</b> ' + esc(tot) + '</p>';
    p.blocks.forEach(function (b, i) {
      h += '<details class="rblock" data-type="' + esc(b.type) + '" data-bid="' + esc(b.id) + '"' + (openB[b.id] ? ' open' : '') + '><summary><h3><span class="rtype">' + esc(typeName(b)) + '</span> ' + (i + 1) + '. ' + esc(b.title || 'Untitled') + '</h3></summary><div class="rbody">';
      h += locHtml(b);
      if (b.description) h += '<p>' + txtL(b.description) + '</p>';
      if (b.images.length) h += '<div class="rimgs">' + b.images.map(function (x) {
        return '<figure class="rimg sz-' + esc(x.size || 'm') + '">'
          + '<button type="button" class="rimgbtn" data-img="' + esc(x.id) + '" data-cap="' + esc(x.caption) + '" title="Open large">'
          + '<img data-img="' + esc(x.id) + '" alt="' + esc(x.caption || 'Image') + '"></button>'
          + (x.caption ? '<figcaption>' + esc(x.caption) + '</figcaption>' : '') + '</figure>';
      }).join('') + '</div>';
      if (hasMon(b.type) && b.monsters.length) {
        var t = 0;
        h += '<ul class="rmons">' + b.monsters.map(function (m, j) {
          t += xpOf(m.data) * m.count;
          return '<li><button type="button" class="rmon" data-b="' + i + '" data-m="' + j + '" title="Show stat block">' + m.count + '× ' + esc(m.name) + '</button>'
            + ' <span>CR ' + crOf(m.data) + ', ' + xpOf(m.data).toLocaleString('en-US') + ' XP each</span></li>';
        }).join('') + '</ul>';
        var pa = partyOf(p), df = difficulty(t, pa.n, pa.lvl);
        h += '<p class="rtot"><b class="k">Encounter</b> ' + t.toLocaleString('en-US') + ' XP total'
          + (df ? ' · <span class="rdiff ' + df.cls + '">' + esc(df.label) + '</span> for ' + pa.n + ' character' + (pa.n == 1 ? '' : 's') + ' of level ' + pa.lvl : '') + '</p>';
      }
      var lootP = [coinStr(b.coins)].concat(lootTexts(b)).filter(Boolean);
      if (lootP.length || b.items.length) h += '<p class="rloot"><b class="k">Loot</b> ' + esc(lootP.join(' · ')) + '</p>';
      if (b.items.length) {
        h += '<ul class="rmons">' + b.items.map(function (x, j) {
          var d = itemNow(x);
          return '<li><button type="button" class="rmon rit" data-b="' + i + '" data-i="' + j + '" title="Show item">' + esc(d.name || 'Unnamed item') + '</button>'
            + ' <span>' + esc(itemInfo(d)) + '</span></li>';
        }).join('') + '</ul>';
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
    var h = '', prev = ctx; ctx = p;
    ['npc', 'loc'].forEach(function (k) {
      var K = KINDS[k], arr = pool(k, p), cset = {};
      campEntries(k, p).forEach(function (n) { cset[n.id] = 1; });
      h += '<details class="rside" open><summary>' + K.label + ' (' + arr.length + ')</summary>';
      h += arr.length ? '<ul>' + arr.map(function (n) {
        return '<li data-k="' + k + '" data-id="' + esc(n.id) + '"><details' + (openE[n.id] ? ' open' : '') + '>'
          + '<summary title="Show details and highlight where it appears"><b>' + esc(n.name || 'Unnamed ' + K.one) + '</b>'
          + (k === 'npc' && n.adv && speciesOf(n) ? ' <span class="rspec">· ' + esc(speciesOf(n)) + '</span>' : '')
          + (k === 'npc' && n.adv && (n.status === 'dead' || n.status === 'missing') ? ' <span class="rspec">(' + esc(labelOf(STATUSES, n.status).toLowerCase()) + ')</span>' : '')
          + (k === 'loc' && ltypeOf(n) ? ' <span class="rspec">· ' + esc(ltypeOf(n)) + (isCapital(n, arr) ? ', capital' : '') + '</span>' : '')
          + (cset[n.id] ? ' <i class="ctag">campaign</i>' : '') + '</summary>'
          + (function () {
            var x = (k === 'npc' && n.adv ? personRead(n, pool('loc', p)) : '') + (k === 'loc' ? locationRead(n, arr, pool('npc', p)) : '') + (n.description ? txtL(n.description) : '');
            return x ? '<div>' + x + '</div>' : '<div class="rempty">No description.</div>';
          })() + '</details></li>';
      }).join('') + '</ul>'
        : '<p class="rempty">No ' + K.label.toLowerCase() + ' yet.</p>';
      h += '</details>';
    });
    ctx = prev;
    return h;
  }
  function setAll(on) {
    var rv = $('pRead'); if (!rv) return;
    [].forEach.call(rv.querySelectorAll('details.rblock, details.rsess, .pside li > details, details.rside'), function (d) { d.open = on || d.classList.contains('rside'); if (d.classList.contains('rsess')) openS[d.dataset.sid] = d.open; });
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
  function prepAt(node) { var s = node.closest('[data-sid]'); if (!s) return cur; return sessionsOf(campId).filter(function (x) { return x.p.id === s.dataset.sid; }).map(function (x) { return x.p; })[0] || cur; }
  function drawRead() {
    var rv = $('pRead'); if (!rv) return;
    if (campId) { var c = curCamp(); if (!c) return; rv.innerHTML = '<div class="pgrid"><div class="pmain pread">' + campReadHtml(c) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(c) + '</aside></div>'; }
    else { if (!cur) return; rv.innerHTML = '<div class="pgrid"><div class="pmain pread">' + readHtml(cur) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(cur) + '</aside></div>'; }
    wireSplit(rv.querySelector('.pgrid'));
    // remember what is expanded (toggle does not bubble -> capture)
    hydrate(rv);
    rv.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d.matches && d.matches('details.rblock')) { openB[d.dataset.bid] = d.open; if (d.open) hydrate(d); }
      else if (d.matches && d.matches('details.rsess')) { openS[d.dataset.sid] = d.open; if (d.open) hydrate(d); }
      else if (d.matches && d.matches('.pside li > details')) openE[d.parentNode.dataset.id] = d.open;
    }, true);
    rv.onclick = function (e) {
      var os = e.target.closest('.ropen');
      if (os) { var sx = sessionsOf(campId).filter(function (x) { return x.p.id === os.dataset.sid; })[0]; if (sx) openPrep(sx.p, sx.where); return; }
      var ib = e.target.closest('.rimgbtn');
      if (ib) { ECImages.open(ib.dataset.img, ib.dataset.cap); return; }
      var mon = e.target.closest('.rmon');
      if (mon) {
        var li = mon.parentNode, ex = li.querySelector('.sb');
        if (ex) { ex.remove(); return; }
        var pp = prepAt(mon);
        if (mon.classList.contains('rit')) { li.appendChild(itemCard(pp.blocks[Number(mon.dataset.b)].items[Number(mon.dataset.i)])); return; }
        li.appendChild(monsterCard(pp.blocks[Number(mon.dataset.b)].monsters[Number(mon.dataset.m)])); return;
      }
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
      // Quicklink in the text -> mark the entry in the side list
      var q = e.target.closest('.ql');
      if (q) {
        if (qlPopup(rv, q)) return;   // phone / narrow: a popup instead of scrolling to the list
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
        [].forEach.call(hits, function (x) { x.classList.add('hl'); var bl = x.closest('details.rblock'); if (bl && !bl.open) bl.open = true; var ss = x.closest('details.rsess'); if (ss && !ss.open) ss.open = true; });
        if (hits.length) setTimeout(function () { hits[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
      }
    };
  }

  // ---- Campaign page ----
  var openS = {};
  function campChanged(structural) { ECCampaigns.changed(); if (structural) draw(); else drawListSoon(); }
  function openCamp(id) {
    if (pending()) persistNow();
    var c = ECCampaigns.edit(id); if (!c) return;
    campId = id; cur = null; S.closed(); openE = {};
    lsSet('ec-prep-last', 'camp:' + id);
    if (window.UI && !UI.visible('prep')) UI.show('prep');
    draw(); drawList(); msg('');
  }
  function deleteCamp(c, ss) {
    // the campaign and its sessions go at once; Undo brings all of them back
    var ce = ECCampaigns.entry(c.id), r = ss.length ? dropPreps(ss) : null;
    ECCampaigns.remove(c.id).catch(function (e) { ecAlert(e.message); });
    if (campId === c.id) { campId = null; draw(); }
    drawList();
    var name = c.name || 'Untitled campaign';
    ECUndo.offer('the campaign "' + name + '"' + (ss.length ? ' and its ' + ss.length + ' session' + (ss.length === 1 ? '' : 's') : ''), function () {
      (ce ? ECCampaigns.restore(ce) : Promise.resolve()).then(function () { return r && r.undo(); })
        .then(function () { drawList(); msg('"' + name + '" is back.'); }, function (e) { drawList(); ecAlert('Could not undo: ' + e.message); });
    }, r && r.final);
  }
  function lootOf(c) {
    var out = [];
    sessionsOf(c.id).forEach(function (x, i) {
      var its = [], txt = [];
      x.p.blocks.forEach(function (b) { (b.items || []).forEach(function (it) { its.push(itemNow(it)); }); txt = txt.concat(lootTexts(b)); });
      var cs = coinSum(x.p.blocks), parts = [coinStr(cs)].concat(txt).concat(its.map(function (d) { return d.name || 'Unnamed item'; })).filter(Boolean);
      if (parts.length) out.push({ n: i + 1, p: x.p, items: its, coins: cs, text: parts.join(' · ') });
    });
    return out;
  }
  function lootTotal(lo) { var t = { cp: 0, sp: 0, gp: 0, pp: 0 }; lo.forEach(function (l) { COINS.forEach(function (k) { t[k[0]] += l.coins[k[0]]; }); }); return coinStr(t); }
  // World: the campaign's locations as a tree (by "Inside"); links in Read mode
  function worldHtml(c, links) {
    var list = c.locations || [], kids = {}, roots = [];
    list.forEach(function (x) { var up = x.adv ? locById(list, x.parent) : null; if (up && up !== x) (kids[up.id] = kids[up.id] || []).push(x); else roots.push(x); });
    if (!list.length) return '<p class="rempty">No locations in the campaign yet.</p>';
    var seen = {};
    function node(x) {
      if (seen[x.id]) return ''; seen[x.id] = 1;
      var nm = esc(x.name || 'Unnamed location'), lab = (links ? ql('loc', x.id, nm) : '<b>' + nm + '</b>')
        + (ltypeOf(x) ? ' <span class="rspec">' + esc(ltypeOf(x)) + '</span>' : '') + (isCapital(x, list) ? ' <i class="ctag">capital</i>' : '');
      var ch = (kids[x.id] || []).map(node).join('');
      return '<li>' + (ch ? '<details open><summary>' + lab + '</summary><ul>' + ch + '</ul></details>' : '<span class="rwleaf">' + lab + '</span>') + '</li>';
    }
    var out = roots.map(node).join('') + list.filter(function (x) { return !seen[x.id]; }).map(node).join('');   // loops: shown at the end
    return '<ul class="rworld">' + out + '</ul>';
  }
  function campReadHtml(c) {
    var ss = sessionsOf(c.id), h = '<h2>' + esc(c.name || 'Untitled campaign') + '</h2><div class="sub">Campaign · ' + ss.length + ' session' + (ss.length === 1 ? '' : 's') + '</div>';
    var prev = ctx; ctx = c;
    if (c.description) h += '<p>' + txtL(c.description) + '</p>';
    if (c.notes) h += '<p class="pnotes">' + txtL(c.notes) + '</p>';
    if (c.showParty && c.party.length) {
      h += '<h3 class="rch">Party</h3><table class="rparty"><thead><tr><th>Character</th><th>Player</th><th>Class &amp; level</th><th>Notes</th></tr></thead><tbody>'
        + c.party.map(function (m) { return '<tr><td><b>' + esc(m.name || '—') + '</b></td><td>' + esc(m.player) + '</td><td>' + esc(m.cls) + '</td><td>' + txtL(m.notes) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    if (c.showLoot) {
      var lo = lootOf(c);
      h += '<h3 class="rch">Loot</h3>' + (lo.length ? '<ul class="rloot2">' + lo.map(function (l) {
        return '<li><b>' + l.n + '. ' + esc(l.p.title || 'Untitled session') + ':</b> ' + esc(l.text) + '</li>';
      }).join('') + '</ul>' + (lootTotal(lo) ? '<p class="rlootsum"><b class="k">All coins</b> ' + esc(lootTotal(lo)) + '</p>' : '') : '<p class="rempty">No loot in the sessions yet.</p>');
    }
    if (c.locations.length) h += '<h3 class="rch">World</h3>' + worldHtml(c, true);
    ctx = prev;
    h += '<h3 class="rch">Sessions</h3>';
    if (!ss.length) h += '<p class="rempty">No sessions yet.</p>';
    ss.forEach(function (x, i) {
      var p = x.p;
      h += '<details class="rsess" data-sid="' + esc(p.id) + '"' + (openS[p.id] ? ' open' : '') + '><summary><h3><span class="rtype">Session ' + (i + 1) + '</span> ' + esc(p.title || 'Untitled session') + (p.date ? ' <small>' + esc(p.date) + '</small>' : '') + '</h3>' + (p.notes.trim() ? '<p class="pnotes rsnote">' + txtL(p.notes.trim()) + '</p>' : '') + '</summary><div class="rsbody">'
        + '<p class="rsopen"><button type="button" class="link ropen" data-sid="' + esc(p.id) + '">Open this session</button></p>'
        + readHtml(p, true) + '</div></details>';
    });
    return h;
  }
  function drawCamp(root, sy) {
    var c = curCamp();
    if (!c) { campId = null; root.appendChild(emptyState('Nothing open. Pick a session from the list, or start one: a session prep holds the scenes, encounters, riddles, people and places of one game night – a campaign groups several sessions and shares people and places between them.', [['New session prep', 'pNew'], ['New campaign', 'pNewCamp'], ['Import JSON…', 'pImport']])); return; }
    var bar = el('div', 'pbar');
    var seg = el('div', 'pseg');
    ['edit', 'read'].forEach(function (m) { seg.appendChild(btn(m === 'edit' ? 'Edit' : 'Read', m === 'edit' ? 'Edit mode' : 'Read mode for the table', function () { mode = m; lsSet('ec-prep-mode', m); draw(); }, mode === m ? '' : 'ghost')); });
    bar.appendChild(seg);
    if (mode === 'read') {
      bar.appendChild(btn('Expand all', 'Open all sessions and blocks', function () { setAll(true); }));
      bar.appendChild(btn('Collapse all', 'Close all sessions and blocks', function () { setAll(false); }));
    }
    bar.appendChild(btn('Export campaign', 'Download the campaign with all its sessions as one JSON file', function () { exportCamp(c); }));
    bar.appendChild(btn('Print', 'Print the read view', printPrep));
    bar.appendChild(btn('+ Session', 'New session in this campaign', function () { newSession(c.id); }));
    bar.appendChild(btn('From template…', 'New session in this campaign, from a template', function () { templateDialog(c.id); }));
    var cs = ECCampaigns.status(), wh = el('span', 'pwhere ' + cs[1], cs[0]); wh.id = 'cWhere'; bar.appendChild(wh);
    root.appendChild(bar);
    if (mode === 'read') { var rv = el('div', 'preadwrap'); rv.id = 'pRead'; root.appendChild(rv); drawRead(); if (root.closest('.pane')) root.closest('.pane').scrollTop = sy; return; }

    var gridE = el('div', 'pgrid'), main = el('div', 'pmain'), side = el('aside', 'pside');
    gridE.appendChild(main); gridE.appendChild(el('div', 'psplit')); gridE.appendChild(side); root.appendChild(gridE); wireSplit(gridE);
    var head = el('fieldset', 'phead'); head.appendChild(el('legend', '', 'Campaign'));
    var g = el('div', 'grid');
    var t = el('input', 'pctitle'); t.placeholder = 'e.g. Sands of Ahm'; g.appendChild(field('Name', bindText(t, c, 'name', campChanged)));
    var de = el('textarea'); de.placeholder = 'What the campaign is about …'; var dl = field('Description', bindText(de, c, 'description', campChanged)); dl.classList.add('wide'); g.appendChild(dl);
    var nt = el('textarea'); nt.placeholder = 'Open plot threads, goals, house rules …'; var nl = field('Notes (optional)', bindText(nt, c, 'notes', campChanged)); nl.classList.add('wide'); g.appendChild(nl);
    head.appendChild(g);
    head.appendChild(el('p', 'hint', 'People and locations on the right can be used in every session of this campaign (dropdowns and @mentions).'));
    main.appendChild(head);
    // Sessions
    var ss = sessionsOf(c.id), fs = el('fieldset', 'pcsess'); fs.appendChild(el('legend', '', 'Sessions (' + ss.length + ')'));
    var ul = el('ul', 'pmons');
    ss.forEach(function (x, i) {
      var p = x.p, xp = 0; p.blocks.forEach(function (b) { if (hasMon(b.type)) b.monsters.forEach(function (m) { xp += xpOf(m.data) * m.count; }); });
      var li = el('li'), ob = btn('', 'Open this session', function () { openPrep(x.p, x.where); }, 'open');
      ob.appendChild(el('b', '', (i + 1) + '. ' + (p.title || 'Untitled session')));
      ob.appendChild(el('span', '', ' ' + [p.date || 'no date', p.blocks.length + ' block' + (p.blocks.length === 1 ? '' : 's'), xp ? xp.toLocaleString('en-US') + ' XP' : ''].filter(Boolean).join(' · ')));
      if (p.notes.trim()) ob.appendChild(el('span', 'pnote', p.notes.trim()));
      li.appendChild(ob); ul.appendChild(li);
    });
    if (!ss.length) ul.appendChild(el('li', 'empty', 'No sessions yet.'));
    fs.appendChild(ul);
    fs.appendChild(el('p', 'hint', 'Sorted by date. Move an existing session here with the “Campaign” field in the session.'));
    fs.appendChild(btn('+ Session', 'New session in this campaign', function () { newSession(c.id); }, 'ghost addsub'));
    main.appendChild(fs);
    // Party (optional)
    var fp = el('fieldset', 'pparty'); fp.appendChild(el('legend', '', 'Party'));
    var pc = el('label', 'chk'), pcb = el('input'); pcb.type = 'checkbox'; pcb.checked = c.showParty; pcb.onchange = function () { c.showParty = pcb.checked; if (c.showParty && !c.party.length) c.party.push({ id: newId(), name: '', player: '', cls: '', notes: '' }); campChanged(true); };
    pc.appendChild(pcb); pc.appendChild(document.createTextNode(' Keep a party list (player characters)')); fp.appendChild(pc);
    if (c.showParty) {
      c.party.forEach(function (m, i) {
        var row = el('div', 'pprow');
        [['name', 'Character'], ['player', 'Player'], ['cls', 'Class & level, e.g. Wizard 5']].forEach(function (k) { var inp = el('input'); inp.placeholder = k[1]; inp.setAttribute('aria-label', k[1]); row.appendChild(bindText(inp, m, k[0], campChanged)); });
        row.appendChild(removeBtn('character', function () { return !!(m.name.trim() || m.player.trim() || m.cls.trim() || m.notes.trim()); }, function () { return takeOut(c.party, i, function () { campChanged(true); }, isOpen(c)); }));
        var nn = el('textarea'); nn.rows = 1; nn.placeholder = 'Notes (optional): goals, secrets, items …'; nn.setAttribute('aria-label', 'Notes'); row.appendChild(bindText(nn, m, 'notes', campChanged));
        fp.appendChild(row);
      });
      fp.appendChild(btn('+ Character', 'Add a character', function () { c.party.push({ id: newId(), name: '', player: '', cls: '', notes: '' }); campChanged(true); var r = $('pEditor').querySelectorAll('.pprow input'); if (r.length) r[r.length - 3].focus(); }, 'ghost addsub'));
    }
    main.appendChild(fp);
    // Loot overview (optional)
    var fl = el('fieldset', 'ploots'); fl.appendChild(el('legend', '', 'Loot overview'));
    var lc = el('label', 'chk'), lcb = el('input'); lcb.type = 'checkbox'; lcb.checked = c.showLoot; lcb.onchange = function () { c.showLoot = lcb.checked; campChanged(true); };
    lc.appendChild(lcb); lc.appendChild(document.createTextNode(' Show the loot of each session (coins, items, magic items) and all coins together')); fl.appendChild(lc);
    if (c.showLoot) {
      var lo = lootOf(c), lu = el('ul', 'pmons');
      lo.forEach(function (l) { var li = el('li'); li.appendChild(el('b', '', l.n + '. ' + (l.p.title || 'Untitled session') + ': ')); li.appendChild(el('span', '', l.text)); lu.appendChild(li); });
      if (!lo.length) lu.appendChild(el('li', 'empty', 'No loot in the sessions yet – add it in a block.'));
      fl.appendChild(lu);
      if (lootTotal(lo)) fl.appendChild(el('p', 'rlootsum', 'All coins: ' + lootTotal(lo)));
    }
    main.appendChild(fl);
    if (c.locations.length) {
      var fw = el('fieldset', 'pworld'); fw.appendChild(el('legend', '', 'World'));
      var wd = el('div'); wd.innerHTML = worldHtml(c, true); fw.appendChild(wd);
      wd.onclick = function (e) { var q = e.target.closest('.ql'); if (q) { e.preventDefault(); infoPopup(c, q.dataset.k, q.dataset.id); } };
      fw.appendChild(el('p', 'hint', 'Built from the locations: set “Advanced” and “Inside” to place one in another. Click a name to see it.'));
      main.appendChild(fw);
    }
    side.appendChild(drawListEditor('npc', c, campChanged)); side.appendChild(drawListEditor('loc', c, campChanged));
    if (root.closest('.pane')) root.closest('.pane').scrollTop = sy;
  }
  function exportCamp(c) {
    ECCampaigns.persist(); if (pending()) persistNow();
    var data = JSON.parse(JSON.stringify(c)); delete data.updated;
    data.sessions = sessionsOf(c.id).map(function (x) { var p = JSON.parse(JSON.stringify(x.p)); delete p.updated; return p; });
    var name = fileSlug(c.name, 'campaign') + '-campaign.json';
    var ids = []; data.sessions.forEach(function (p) { allImageIds(p).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
    var dirP = getResultsDir();
    Promise.all(ids.map(function (id) { return ECImages.get(id).then(function (r) { return [id, r]; }); })).then(function (list) {
      if (list.length) { data.imageData = {}; list.forEach(function (x) { if (x[1]) data.imageData[x[0]] = { d: x[1].d, w: x[1].w, h: x[1].h }; }); }
      return dirP.then(function (dir) { return saveBlob(dir, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), name); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') ecAlert('Export failed: ' + e.message); });
  }
  function importCampaigns(list) {
    return list.reduce(function (pr, c) {
      return pr.then(function (n) {
        c = JSON.parse(JSON.stringify(c));
        var sess = c.sessions || [], pics = c.imageData || {}; delete c.sessions; delete c.imageData;
        return ECCampaigns.importOne(c).then(function (r) {
          var ps = sess.map(function (p) { p.campaignId = r.p.id; return p; });
          if (ps.length) ps[0].imageData = pics;
          return (ps.length ? importPreps(ps, true) : Promise.resolve(0)).then(function () { openCamp(r.p.id); return n + 1; });
        });
      });
    }, Promise.resolve(0)).then(function (n) { if (window.UI && !UI.visible('prep')) UI.show('prep'); msg('Imported ' + n + ' campaign' + (n === 1 ? '' : 's') + '.'); return n; });
  }
  if (window.ECCampaigns) {
    ECCampaigns.onStatus(function (st) { var e = $('cWhere'); if (e) { e.textContent = st[0]; e.className = 'pwhere ' + st[1]; } });
    ECCampaigns.onChange(function () {
      if (!cur && !campId) restoreLast();
      var ae = document.activeElement, typing = ae && $('pEditor').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName);
      if (!typing && (campId || (cur && cur.campaignId))) { if (mode === 'read') drawRead(); else draw(); }
      drawListSoon();
    });
    window.addEventListener('ec-campaign-replaced', function () { if (campId) draw(); });
  }

  // ---- Export / print ----
  // ---- Share (read-only link) ----
  // Always included: title, date, blocks, locations, pictures, monsters, magic items, people and places.
  // Session notes and riddle solutions/hints only if ticked.
  function sharePrep(b) {
    if (!cur) return;
    var dl = el('dialog', 'cdialog pshare');
    dl.appendChild(el('h3', '', 'Share "' + (cur.title || 'Untitled session') + '"'));
    dl.appendChild(el('p', 'hint', 'Anyone with the link can read the session (not change it): blocks, locations, pictures, monsters, magic items, people and places.'));
    function cb(label) { var l = el('label', 'chk'), i = el('input'); i.type = 'checkbox'; l.appendChild(i); l.appendChild(document.createTextNode(' ' + label)); dl.appendChild(l); return i; }
    var cn = cb('Include the session notes'), cr = cb('Include riddle solutions and hints');
    var f = el('form'); f.method = 'dialog';
    var go = el('button', '', cur.shareId ? 'Update link' : 'Create link'); go.value = 'go'; f.appendChild(go);
    var no = el('button', 'ghost', 'Cancel'); no.value = 'cancel'; f.appendChild(no);
    dl.appendChild(f);
    dl.addEventListener('close', function () {
      var ok = dl.returnValue === 'go', notes = cn.checked, rid = cr.checked; dl.remove();
      if (!ok) return;
      if (pending()) persistNow();
      var p = JSON.parse(JSON.stringify(cur)), cmp = campOfPrep(cur);
      if (cmp) ['npcs', 'locations'].forEach(function (L) { cmp[L].forEach(function (n) { if (!p[L].some(function (m) { return m.id === n.id; })) p[L].push(JSON.parse(JSON.stringify(n))); }); });
      delete p.campaignId;
      if (!notes) p.notes = '';
      if (!rid) p.blocks.forEach(function (x) { x.riddle = { solution: '', hints: [] }; });
      var ids = allImageIds(p).filter(function (v, i, a) { return a.indexOf(v) === i; });
      flashNote(b, 'Sharing …');
      Promise.all(ids.map(function (id) { return ECImages.get(id).then(function (r) { return r ? { id: id, d: r.d, w: r.w, h: r.h } : null; }); }))
        .then(function (imgs) { return window.ECCloud.shareEntry('prep', p, imgs.filter(Boolean)); })
        .then(function (r) {
          if (cur && cur.id === p.id && cur.shareId !== r.shareId) { cur.shareId = r.shareId; schedule(); }
          copyToClipboard(r.url, b);
        }).catch(function (e) { flashNote(b, 'Sharing failed: ' + e.message, true); });
    });
    document.body.appendChild(dl); dl.showModal();
  }
  // Read-only view of a shared session (opened with ?share=…): no editing, pictures come with the link
  function sharedView(p, imgs) {
    p = normalize(p);
    var wrap = el('div', 'preadwrap'), prevE = openE; openE = {};
    var prev = ctx; ctx = p;
    wrap.innerHTML = '<div class="pgrid"><div class="pmain pread">' + readHtml(p) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(p) + '</aside></div>';
    ctx = prev; openE = prevE;
    [].forEach.call(wrap.querySelectorAll('img[data-img]'), function (im) { var r = imgs[im.dataset.img]; if (r) im.src = r.d; else im.alt = 'Picture not shared'; });
    wrap.onclick = function (e) {
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
      var q = e.target.closest('.ql');
      if (q) {
        if (qlPopup(wrap, q)) return;
        var it = wrap.querySelector('.pside li[data-k="' + q.dataset.k + '"][data-id="' + q.dataset.id + '"]');
        if (it) { it.closest('details.rside').open = true; it.querySelector('details').open = true; it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        return;
      }
      var ib = e.target.closest('.rimgbtn');
      if (ib) { var fg = ib.closest('figure'); if (fg) fg.classList.toggle('sz-full'); return; }   // click = larger / smaller
      var mon = e.target.closest('.rmon');
      if (mon) {
        var li = mon.parentNode, ex = li.querySelector('.sb'); if (ex) { ex.remove(); return; }
        var bl = p.blocks[Number(mon.dataset.b)];
        li.appendChild(mon.classList.contains('rit') ? card('item', function () { return bl.items[Number(mon.dataset.i)].data; }) : monsterCard(bl.monsters[Number(mon.dataset.m)]));
      }
    };
    return wrap;
  }
  // A person / location in the read view, shown as a popup when the side list is not beside the text
  // (phones, narrow windows). Returns false when the side list is beside it (then the list is used).
  function qlPopup(root, q) {
    var side = root.querySelector('.pside');
    if (!side || getComputedStyle(side).position === 'sticky') return false;
    var it = side.querySelector('li[data-k="' + q.dataset.k + '"][data-id="' + q.dataset.id + '"]');
    var old = document.querySelector('dialog.qlpop'); if (old) old.remove();
    var dl = el('dialog', 'cdialog qlpop'), head = el('div', 'qlhead');
    var h = el('h3'); h.innerHTML = it ? it.querySelector('summary').innerHTML : esc(q.textContent);
    head.appendChild(el('span', 'qlkind', q.dataset.k === 'npc' ? 'Person' : 'Location')); head.appendChild(h);
    dl.appendChild(head);
    var body = el('div', 'qlbody'), d = it && it.querySelector('li > details > div');
    body.innerHTML = d && d.textContent.trim() ? d.innerHTML : '<p class="hint">' + (it ? 'No description yet.' : 'Not in the list any more.') + '</p>';
    dl.appendChild(body);
    var f = el('form'); f.method = 'dialog'; f.appendChild(el('button', '', 'Close')); dl.appendChild(f);
    dl.addEventListener('click', function (e) {
      if (e.target === dl) { dl.close(); return; }          // tap outside the box
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
      var n = e.target.closest('.ql'); if (n) { e.preventDefault(); qlPopup(root, n); }   // a name inside the text
    });
    dl.addEventListener('close', function () { dl.remove(); });
    document.body.appendChild(dl); dl.showModal();
    return true;
  }
  // A person / place of a campaign (or session) in a popup, without a read view behind it (World on the
  // campaign page). Names inside it open theirs; "Edit" shows it in the list on the right.
  function infoPopup(o, k, id) {
    var list = pool('loc', o), npcs = pool('npc', o), n = (k === 'npc' ? npcs : list).filter(function (x) { return x.id === id; })[0];
    var old = document.querySelector('dialog.qlpop'); if (old) old.remove();
    if (!n) return;
    var dl = el('dialog', 'cdialog qlpop'), head = el('div', 'qlhead');
    var t = k === 'loc' ? ltypeOf(n) + (isCapital(n, list) ? (ltypeOf(n) ? ', ' : '') + 'capital' : '') : (n.adv ? speciesOf(n) : '');
    head.appendChild(el('span', 'qlkind', k === 'npc' ? 'Person' : 'Location'));
    var h = el('h3', '', n.name || (k === 'npc' ? 'Unnamed person' : 'Unnamed location')); if (t) h.appendChild(el('span', 'rspec', ' · ' + t));
    head.appendChild(h); dl.appendChild(head);
    var body = el('div', 'qlbody'), prev = ctx; ctx = o;
    try { body.innerHTML = (k === 'loc' ? locationRead(n, list, npcs) : n.adv ? personRead(n, list) : '') + (n.description ? txtL(n.description) : ''); } finally { ctx = prev; }
    if (!body.textContent.trim()) body.innerHTML = '<p class="hint">No description yet.</p>';
    dl.appendChild(body);
    var f = el('form'); f.method = 'dialog';
    f.appendChild(btn('Edit', 'Show it in the list to edit it', function () { dl.close(); reveal(id); }, 'ghost'));
    f.appendChild(el('button', '', 'Close')); dl.appendChild(f);
    dl.addEventListener('click', function (e) {
      if (e.target === dl) { dl.close(); return; }
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
      var q = e.target.closest('.ql'); if (q) { e.preventDefault(); infoPopup(o, q.dataset.k, q.dataset.id); }
    });
    dl.addEventListener('close', function () { dl.remove(); });
    document.body.appendChild(dl); dl.showModal();
  }
  function exportPrep() {
    if (!cur) return;
    persistNow();
    var data = JSON.parse(JSON.stringify(cur)); delete data.updated;
    var name = fileSlug(cur.title, 'session-prep') + '.json';
    var ids = allImageIds(data).filter(function (v, i, a) { return a.indexOf(v) === i; });
    // the pictures go into the file, so it works anywhere
    var dirP = getResultsDir();
    Promise.all(ids.map(function (id) { return ECImages.get(id).then(function (r) { return [id, r]; }); })).then(function (list) {
      if (list.length) { data.imageData = {}; list.forEach(function (x) { if (x[1]) data.imageData[x[0]] = { d: x[1].d, w: x[1].w, h: x[1].h }; }); }
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      return dirP.then(function (dir) { return saveBlob(dir, blob, name); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') ecAlert('Export failed: ' + e.message); });
  }
  function printPrep() { UI.print('prep'); }
  // Printing (button or Ctrl+P): the read view with everything expanded; afterwards back to how it was
  var printState = null;
  window.addEventListener('ec-print', function (e) {
    if (e.detail.indexOf('prep') < 0 || printState || (!cur && !campId)) return;
    printState = { mode: mode };
    if (mode !== 'read') { mode = 'read'; draw(); }
    var rv = $('pRead'); if (!rv) return;
    printState.open = [].map.call(rv.querySelectorAll('details'), function (d) { return d.open; });
    [].forEach.call(rv.querySelectorAll('details'), function (d) { d.open = true; });
    hydrate(rv);
  });
  window.addEventListener('ec-afterprint', function () {
    var st = printState; printState = null;
    if (!st) return;
    if (st.mode !== mode) { mode = st.mode; draw(); return; }
    var rv = $('pRead'); if (rv && st.open) [].forEach.call(rv.querySelectorAll('details'), function (d, i) { if (i < st.open.length) d.open = st.open[i]; });
  });

  // ---- Import (called from formats.js) ----
  function importPreps(list, keepCamp) {
    var target = cloudOK() ? 'cloud' : 'local';
    var done = list.map(function (p) {
      p = JSON.parse(JSON.stringify(p));
      var pics = p.imageData || {}; delete p.imageData;
      p = normalize(p); delete p.shareId;
      if (!keepCamp && p.campaignId && !(window.ECCampaigns && ECCampaigns.find(p.campaignId))) p.campaignId = '';
      var saves = Object.keys(pics).map(function (id) { return ECImages.putWithId(id, pics[id], target).catch(function () {}); });
      if (allPreps().some(function (x) { return x.p.id === p.id; })) p.id = newId();
      p.updated = Date.now();
      return Promise.all(saves).then(function () {
        if (target === 'cloud') return S.put(p, 'cloud').then(function () { return p; });
        if (!S.addLocal([p])) throw new Error('this browser\'s storage is full or blocked');
        return p;
      });
    });
    return Promise.all(done).then(function (ps) {
      drawList();
      if (ps.length && !keepCamp) openPrep(ps[0], target);
      if (window.UI && !UI.visible('prep')) UI.show('prep');
      msg('Imported ' + ps.length + ' session prep' + (ps.length === 1 ? '' : 's') + '.');
      return ps.length;
    });
  }

  // ---- Cloud hookup ----
  function restoreLast() {
    var last = (lsGet('ec-prep-last') || '').split(':'), where = last[0], id = last[1];
    if (where === 'camp') { if (window.ECCampaigns && ECCampaigns.find(id)) openCamp(id); return; }
    var hit = allPreps().filter(function (x) { return x.where === where && x.p.id === id; })[0];
    if (hit) openPrep(hit.p, hit.where);
  }
  function hookCloud() {
    drawList();
  }

  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });
  S.start();   // session preps: cloud list + unsaved drafts
  // monster copies are refreshed for the display only (no save without a real change)
  if (window.Monsters) window.Monsters.onChange(function () { if (refreshMonsters()) { if (mode === 'read') drawRead(); else draw(); } });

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
          ecConfirm('Restore the version from ' + new Date(v.at).toLocaleString() + '?', 'Restore').then(function (ok) {
            if (!ok || !cur || cur.id !== id) return;
            histAdd(cur, 'before restore', true);
            var keep = cur.updated; cur = normalize(JSON.parse(JSON.stringify(p))); cur.id = id; cur.updated = keep;
            S.changed(); persistNow(); dl.close(); draw(); drawList(); msg('Version restored.');
          });
        }));
        li.appendChild(btn('Download', 'Download this version as JSON', function () {
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
          a.download = fileSlug(p.title, 'session') + '-' + new Date(v.at).toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json'; a.click();
        }));
        ul.appendChild(li);
      });
      dl.appendChild(ul);
      var f = el('form'); f.method = 'dialog'; f.appendChild(el('button', '', 'Close')); dl.appendChild(f);
      dl.addEventListener('close', function () { dl.remove(); });
      document.body.appendChild(dl); dl.showModal();
    });
  }

  // Search (ui.js): open a session / campaign by id, show a person / location in the open one
  function openById(id) {
    var x = allPreps().filter(function (y) { return y.p.id === id; })[0]; if (!x) return false;
    openPrep(x.p, x.where); if (window.UI && !UI.visible('prep')) UI.show('prep'); return true;
  }
  function reveal(id) {
    var root;
    if (cur && mode === 'read') { openE[id] = true; drawRead(); root = $('pRead'); }
    else { setFolded([id], false); draw(); root = $('pEditor'); }
    var e = root && root.querySelector('[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]:not(.ql)');   // the entry, not a link to it
    if (!e) return;
    e.scrollIntoView({ block: 'center' }); e.classList.add('flash');
    setTimeout(function () { e.classList.remove('flash'); }, 1600);
  }
  window.Prep = { list: function () { return allPreps(); }, openById: openById, reveal: reveal, sharedView: sharedView, importPreps: importPreps, importCampaigns: importCampaigns, openCampaign: openCamp, campaign: function () { return curCamp(); }, current: function () { return cur; }, open: openPrep, redraw: draw, save: persistNow, readHtml: function () { return cur ? readHtml(cur) : ''; } };
  if (!cur && !campId) restoreLast();
  draw(); drawList();
})();

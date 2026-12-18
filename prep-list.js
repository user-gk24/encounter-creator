// Session Prep – the list of sessions and campaigns, new / open / delete, templates and "Copy to…".
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.copyDialog = copyDialog; P.drawList = drawList; P.drawListSoon = drawListSoon; P.dropPreps = dropPreps; P.newSession = newSession;
  P.openPrep = openPrep; P.saveTemplate = saveTemplate; P.sessionsOf = sessionsOf; P.templateDialog = templateDialog;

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
    return P.allPreps().map(function (x) { return P.cur && x.p.id === P.cur.id ? { where: P.curWhere, p: P.cur } : x; })
      .filter(function (x) { return x.p.campaignId === cid; }).sort(byDate);
  }
  function prepRow(x, num) {
    var p = P.cur && x.p.id === P.cur.id ? P.cur : x.p;
    var li = el('li'); if (P.cur && !P.campId && x.p.id === P.cur.id) li.className = 'active';
    var open = btn('', 'Open', function () { openPrep(x.p, x.where); }, 'open');
    open.appendChild(el('b', '', (num ? num + '. ' : '') + (p.title || 'Untitled session')));
    open.appendChild(el('span', '', ' ' + [p.date, p.blocks.length + ' block' + (p.blocks.length === 1 ? '' : 's')].filter(Boolean).join(' · ')));
    if (p.notes.trim()) open.appendChild(el('span', 'pnote', p.notes.trim()));
    if (x.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) open.appendChild(el('i', 'srdb', 'this browser'));
    li.appendChild(open);
    if (x.where === 'local' && P.cloudOK()) li.appendChild(btn('To cloud', 'Move this session prep to the cloud', function () { moveToCloud(x.p); }, 'ghost del'));
    li.appendChild(btn('Delete', 'Delete this session prep', function () { deletePrep(x.p, x.where); }, 'ghost del'));
    return li;
  }
  function drawList() {
    var f = $('pSearch').value.trim().toLowerCase(), ul = $('pList'), all = P.allPreps();
    var camps = window.ECCampaigns ? ECCampaigns.list().slice().sort(function (a, b) { return (a.p.name || '').localeCompare(b.p.name || ''); }) : [];
    ul.innerHTML = '';
    var match = function (x) { return !f || (x.p.title || '').toLowerCase().indexOf(f) > -1; };
    if (!all.length && !camps.length) ul.innerHTML = '<li class="empty">No session preps yet – click “New session prep” or “New campaign”.</li>';
    var cids = {};
    camps.forEach(function (cx) {
      var c = cx.p, cc = P.curCamp() && P.curCamp().id === c.id ? P.curCamp() : c; cids[c.id] = 1;
      var ss = sessionsOf(c.id), shown = ss.filter(match);
      if (f && !shown.length && (cc.name || '').toLowerCase().indexOf(f) < 0) return;
      var closed = !!campOpen[c.id] && !f;
      var gh = el('li', 'pcamp' + (P.campId === c.id ? ' active' : ''));
      var tg = btn((closed ? '▸ ' : '▾ '), closed ? 'Show the sessions' : 'Hide the sessions', function () { if (campOpen[c.id]) delete campOpen[c.id]; else campOpen[c.id] = 1; lsSet('ec-pcamp-closed', JSON.stringify(campOpen)); drawList(); }, 'link pctog');
      gh.appendChild(tg);
      var ob = btn('', 'Open the campaign', function () { P.openCamp(c.id); }, 'open');
      ob.appendChild(el('b', '', cc.name || 'Untitled campaign')); ob.appendChild(el('span', '', ' Campaign · ' + ss.length + ' session' + (ss.length === 1 ? '' : 's')));
      if (cx.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) ob.appendChild(el('i', 'srdb', 'this browser'));
      gh.appendChild(ob);
      gh.appendChild(btn('+ Session', 'New session in this campaign', function () { newSession(c.id); }, 'ghost del'));
      if (cx.where === 'local' && P.cloudOK()) gh.appendChild(btn('To cloud', 'Move this campaign to the cloud', function () { ECCampaigns.moveToCloud(c.id).then(function () { P.msg('Campaign moved to the cloud.'); }, function (e) { ecAlert('Could not move: ' + e.message); }); }, 'ghost del'));
      gh.appendChild(btn('Delete', 'Delete this campaign and its sessions', function () { P.deleteCamp(c, sessionsOf(c.id)); }, 'ghost del'));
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
    if (P.pending()) P.persistNow();
    if (!P.cur || P.cur.id !== p.id) { P.openB = {}; P.openE = {}; }
    if (P.campId && window.ECCampaigns && ECCampaigns.pending()) ECCampaigns.persist();
    P.campId = null;
    P.cur = P.normalize(JSON.parse(JSON.stringify(p))); P.curWhere = where;
    P.S.opened();
    lsSet('ec-prep-last', where + ':' + P.cur.id);
    P.refreshMonsters();   // only for the display – saved with the next real change
    P.draw(); drawList(); P.msg('');
  }
  function deletePrep(p, where) {
    var r = dropPreps([{ p: p, where: where }]);
    ECUndo.offer('the session "' + (p.title || 'Untitled session') + '"', function () {
      r.undo().then(function () { P.msg('"' + (p.title || 'Untitled session') + '" is back.'); }, function (e) { ecAlert('Could not undo: ' + e.message); });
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
      else if (!P.S.removeLocal(p.id)) ecAlert('Could not save in this browser: its storage is full or blocked.');
      if (p.id) P.S.clearDraft(p.id);
      if (P.cur && P.cur.id === p.id) { P.S.closed(); P.cur = null; P.draw(); }
    });
    drawList();
    return {
      undo: function () {
        return keep.reduce(function (pr, x) { return pr.then(function () { return P.S.restore(x.p, x.where, uidAt); }); }, Promise.resolve())
          .then(function () { drawList(); P.draw(); });
      },
      final: function () {
        var ids = keep.map(function (x) { return x.p.id; }), pics = [];
        keep.forEach(function (x) {
          P.allImageIds(x.p).forEach(function (id) { if (pics.indexOf(id) < 0) pics.push(id); });
          if (x.p.shareId && window.ECCloud) window.ECCloud.unshare(x.p.shareId).catch(function () {});   // now the share link stops working
        });
        pics.forEach(function (id) { if (!P.usedElsewhere(id, ids)) ECImages.remove(id); });
      }
    };
  }
  function moveToCloud(p) {
    P.S.moveToCloud(p).then(function () {
      P.msg('Moved to the cloud.'); drawList(); P.draw();
    }).catch(function (e) { ecAlert('Could not move: ' + e.message); });
  }
  function newSession(cid) {
    if (P.pending()) P.persistNow();
    if (P.campId && window.ECCampaigns && ECCampaigns.pending()) ECCampaigns.persist();
    P.campId = null;
    P.cur = P.newPrep(); P.cur.campaignId = cid || ''; P.curWhere = P.cloudOK() ? 'cloud' : 'local';
    P.cur.blocks.push(P.newBlock('story'));
    P.mode = 'edit'; lsSet('ec-prep-mode', 'edit');
    P.S.startUnsaved(); P.draw(); drawList();   // saved once something is entered
    var t = $('pEditor').querySelector('.ptitle'); if (t) t.focus();
  }
  $('pNew').onclick = function () { newSession(''); };
  if ($('pTpl')) $('pTpl').onclick = function () { templateDialog(''); };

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
    if (!P.cur) return;
    ecPrompt('Name of the template (kept in this browser):', P.cur.title || 'My template').then(function (name) {
      if (!name || !name.trim()) return;
      var t = JSON.parse(JSON.stringify({ blocks: P.cur.blocks, npcs: P.cur.npcs, locations: P.cur.locations }));
      t.blocks.forEach(function (b) { b.images = []; });
      t.id = newId(); t.name = name.trim(); t.about = t.blocks.length + ' block' + (t.blocks.length === 1 ? '' : 's') + (t.npcs.length + t.locations.length ? ', ' + (t.npcs.length + t.locations.length) + ' people and places' : '');
      var l = ownTemplates(); l.unshift(t); setOwnTemplates(l); P.msg('Saved as the template "' + t.name + '".');
    });
  }
  function fromTemplate(t, cid) {
    newSession(cid);
    if (t.blocks.length && Array.isArray(t.blocks[0])) P.cur.blocks = t.blocks.map(function (x) { var b = P.newBlock(x[0]); b.title = x[1]; return b; });
    else { var o = freshIds({ blocks: t.blocks, npcs: t.npcs || [], locations: t.locations || [] }); P.cur.blocks = o.blocks; P.cur.npcs = o.npcs; P.cur.locations = o.locations; }
    P.cur = P.normalize(P.cur);
    if (t.name !== 'Empty' || !Array.isArray(t.blocks[0])) P.schedule();   // saved now (an empty one only once something is entered)
    P.draw(); drawList();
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

  function copyDialog(b) {
    var dl = el('dialog', 'cdialog ptpl'); dl.setAttribute('aria-label', 'Copy the block to another session');
    dl.appendChild(el('h3', '', 'Copy “' + (b.title || P.typeName(b)) + '” to …'));
    var ul = el('ul', 'ptpllist'), camps = {}, list = P.allPreps().filter(function (x) { return !P.cur || x.p.id !== P.cur.id; });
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
    var src = P.cur, t = P.normalize(JSON.parse(JSON.stringify(x.p))), nb = JSON.parse(JSON.stringify(b)); nb.id = newId();
    // what the block uses: its location, story parts and @mentions
    var used = {}, txt = JSON.stringify(nb).toLowerCase();
    if (nb.locationId) used[nb.locationId] = 'loc';
    nb.story.forEach(function (s) { if (s.npcId) used[s.npcId] = 'npc'; if (s.locId) used[s.locId] = 'loc'; });
    ['npc', 'loc'].forEach(function (k) { P.pool(k, src).forEach(function (n) { if (n.name.trim() && txt.indexOf('@' + n.name.trim().toLowerCase()) > -1) used[n.id] = k; }); });
    var added = [], j = null;
    Object.keys(used).forEach(function (id) {
      var k = used[id], n = P.pool(k, src).filter(function (y) { return y.id === id; })[0]; if (!n) return;
      var there = P.pool(k, t);
      if (there.some(function (y) { return y.id === id; })) return;   // already there (e.g. the same campaign)
      var same = there.filter(function (y) { return y.name.trim() && y.name.trim().toLowerCase() === n.name.trim().toLowerCase(); })[0];
      if (same) { j = JSON.stringify(nb).split('"' + id + '"').join('"' + same.id + '"'); nb = JSON.parse(j); return; }   // use theirs
      t[P.KINDS[k].list].push(JSON.parse(JSON.stringify(n))); added.push(n.name || P.KINDS[k].one);
    });
    t.blocks.push(nb); t.updated = Date.now();
    var pics = (nb.images || []).map(function (im) { return im.id; });
    Promise.resolve(x.where === 'cloud' ? Promise.all(pics.map(function (id) { return ECImages.toCloud(id); })) : null)
      .then(function () { return P.S.put(t, x.where); })
      .then(function () {
        drawList();
        P.msg('Copied to "' + (t.title || 'Untitled session') + '"' + (added.length ? ' with ' + added.join(', ') : '') + '.');
      }, function (e) { ecAlert('Could not copy: ' + e.message); });
  }
  // New campaign: an empty campaign page with the name field focused; saved once something is entered
  $('pNewCamp').onclick = function () {
    if (P.pending()) P.persistNow();
    var c = ECCampaigns.create(''); P.campId = c.id; P.cur = null; P.S.closed();
    P.mode = 'edit'; lsSet('ec-prep-mode', 'edit');
    P.draw(); drawList();
    var t = $('pEditor').querySelector('.pctitle'); if (t) t.focus();
  };
  $('pImport').onclick = function () { $('pFiles').click(); };
  $('pFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'prep').catch(function (err) { ecAlert('Import failed: ' + err.message); });
  };
  var listTimer; function drawListSoon() { clearTimeout(listTimer); listTimer = setTimeout(drawList, 400); }
})(window.ECPrep);

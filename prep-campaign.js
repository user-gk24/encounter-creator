// Session Prep – the campaign page: sessions, party, loot, world.
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.campReadHtml = campReadHtml; P.deleteCamp = deleteCamp; P.drawCamp = drawCamp; P.importCampaigns = importCampaigns; P.openCamp = openCamp;

  var openS = {}; P.openS = openS;
  function campChanged(structural) { ECCampaigns.changed(); if (structural) P.draw(); else P.drawListSoon(); }
  function openCamp(id) {
    if (P.pending()) P.persistNow();
    var c = ECCampaigns.edit(id); if (!c) return;
    P.campId = id; P.cur = null; P.S.closed(); P.openE = {};
    lsSet('ec-prep-last', 'camp:' + id);
    if (window.UI && !UI.visible('prep')) UI.show('prep');
    P.draw(); P.drawList(); P.msg('');
  }
  function deleteCamp(c, ss) {
    // the campaign and its sessions go at once; Undo brings all of them back
    var ce = ECCampaigns.entry(c.id), r = ss.length ? P.dropPreps(ss) : null;
    ECCampaigns.remove(c.id).catch(function (e) { ecAlert(e.message); });
    if (P.campId === c.id) { P.campId = null; P.draw(); }
    P.drawList();
    var name = c.name || 'Untitled campaign';
    ECUndo.offer('the campaign "' + name + '"' + (ss.length ? ' and its ' + ss.length + ' session' + (ss.length === 1 ? '' : 's') : ''), function () {
      (ce ? ECCampaigns.restore(ce) : Promise.resolve()).then(function () { return r && r.undo(); })
        .then(function () { P.drawList(); P.msg('"' + name + '" is back.'); }, function (e) { P.drawList(); ecAlert('Could not undo: ' + e.message); });
    }, r && r.final);
  }
  function lootOf(c) {
    var out = [];
    P.sessionsOf(c.id).forEach(function (x, i) {
      var its = [], txt = [];
      x.p.blocks.forEach(function (b) { (b.items || []).forEach(function (it) { its.push(P.itemNow(it)); }); txt = txt.concat(P.lootTexts(b)); });
      var cs = P.coinSum(x.p.blocks), parts = [P.coinStr(cs)].concat(txt).concat(its.map(function (d) { return d.name || 'Unnamed item'; })).filter(Boolean);
      if (parts.length) out.push({ n: i + 1, p: x.p, items: its, coins: cs, text: parts.join(' · ') });
    });
    return out;
  }
  function lootTotal(lo) { var t = { cp: 0, sp: 0, gp: 0, pp: 0 }; lo.forEach(function (l) { P.COINS.forEach(function (k) { t[k[0]] += l.coins[k[0]]; }); }); return P.coinStr(t); }
  // World: the campaign's locations as a tree (by "Inside"); links in Read mode
  function worldHtml(c, links) {
    var list = c.locations || [], kids = {}, roots = [];
    list.forEach(function (x) { var up = x.adv ? P.locById(list, x.parent) : null; if (up && up !== x) (kids[up.id] = kids[up.id] || []).push(x); else roots.push(x); });
    if (!list.length) return '<p class="rempty">No locations in the campaign yet.</p>';
    var seen = {};
    function node(x) {
      if (seen[x.id]) return ''; seen[x.id] = 1;
      var nm = esc(x.name || 'Unnamed location'), lab = (links ? P.ql('loc', x.id, nm) : '<b>' + nm + '</b>')
        + (P.ltypeOf(x) ? ' <span class="rspec">' + esc(P.ltypeOf(x)) + '</span>' : '') + (P.isCapital(x, list) ? ' <i class="ctag">capital</i>' : '');
      var ch = (kids[x.id] || []).map(node).join('');
      return '<li>' + (ch ? '<details open><summary>' + lab + '</summary><ul>' + ch + '</ul></details>' : '<span class="rwleaf">' + lab + '</span>') + '</li>';
    }
    var out = roots.map(node).join('') + list.filter(function (x) { return !seen[x.id]; }).map(node).join('');   // loops: shown at the end
    return '<ul class="rworld">' + out + '</ul>';
  }
  function campReadHtml(c) {
    var ss = P.sessionsOf(c.id), h = '<h2>' + esc(c.name || 'Untitled campaign') + '</h2><div class="sub">Campaign · ' + ss.length + ' session' + (ss.length === 1 ? '' : 's') + '</div>';
    var prev = P.ctx; P.ctx = c;
    if (c.description) h += '<p>' + P.txtL(c.description) + '</p>';
    if (c.notes) h += '<p class="pnotes">' + P.txtL(c.notes) + '</p>';
    if (c.showParty && c.party.length) {
      h += '<h3 class="rch">Party</h3><table class="rparty"><thead><tr><th>Character</th><th>Player</th><th>Class &amp; level</th><th>Notes</th></tr></thead><tbody>'
        + c.party.map(function (m) { return '<tr><td><b>' + esc(m.name || '—') + '</b></td><td>' + esc(m.player) + '</td><td>' + esc(m.cls) + '</td><td>' + P.txtL(m.notes) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    if (c.showLoot) {
      var lo = lootOf(c);
      h += '<h3 class="rch">Loot</h3>' + (lo.length ? '<ul class="rloot2">' + lo.map(function (l) {
        return '<li><b>' + l.n + '. ' + esc(l.p.title || 'Untitled session') + ':</b> ' + esc(l.text) + '</li>';
      }).join('') + '</ul>' + (lootTotal(lo) ? '<p class="rlootsum"><b class="k">All coins</b> ' + esc(lootTotal(lo)) + '</p>' : '') : '<p class="rempty">No loot in the sessions yet.</p>');
    }
    if (c.locations.length) h += '<h3 class="rch">World</h3>' + worldHtml(c, true);
    P.ctx = prev;
    h += '<h3 class="rch">Sessions</h3>';
    if (!ss.length) h += '<p class="rempty">No sessions yet.</p>';
    ss.forEach(function (x, i) {
      var p = x.p;
      h += '<details class="rsess" data-sid="' + esc(p.id) + '"' + (openS[p.id] ? ' open' : '') + '><summary><h3><span class="rtype">Session ' + (i + 1) + '</span> ' + esc(p.title || 'Untitled session') + (p.date ? ' <small>' + esc(p.date) + '</small>' : '') + '</h3>' + (p.notes.trim() ? '<p class="pnotes rsnote">' + P.txtL(p.notes.trim()) + '</p>' : '') + '</summary><div class="rsbody">'
        + '<p class="rsopen"><button type="button" class="link ropen" data-sid="' + esc(p.id) + '">Open this session</button></p>'
        + P.readHtml(p, true) + '</div></details>';
    });
    return h;
  }
  function drawCamp(root, sy) {
    var c = P.curCamp();
    if (!c) { P.campId = null; root.appendChild(emptyState('Nothing open. Pick a session from the list, or start one: a session prep holds the scenes, encounters, riddles, people and places of one game night – a campaign groups several sessions and shares people and places between them.', [['New session prep', 'pNew'], ['New campaign', 'pNewCamp'], ['Import JSON…', 'pImport']])); return; }
    var bar = el('div', 'pbar');
    var seg = el('div', 'pseg');
    ['edit', 'read'].forEach(function (m) { seg.appendChild(btn(m === 'edit' ? 'Edit' : 'Read', m === 'edit' ? 'Edit mode' : 'Read mode for the table', function () { P.mode = m; lsSet('ec-prep-mode', m); P.draw(); }, P.mode === m ? '' : 'ghost')); });
    bar.appendChild(seg);
    if (P.mode === 'read') {
      bar.appendChild(btn('Expand all', 'Open all sessions and blocks', function () { P.setAll(true); }));
      bar.appendChild(btn('Collapse all', 'Close all sessions and blocks', function () { P.setAll(false); }));
    }
    bar.appendChild(btn('Export campaign', 'Download the campaign with all its sessions as one JSON file', function () { exportCamp(c); }));
    bar.appendChild(btn('Print', 'Print the read view', P.printPrep));
    bar.appendChild(btn('+ Session', 'New session in this campaign', function () { P.newSession(c.id); }));
    bar.appendChild(btn('From template…', 'New session in this campaign, from a template', function () { P.templateDialog(c.id); }));
    var cs = ECCampaigns.status(), wh = el('span', 'pwhere ' + cs[1], cs[0]); wh.id = 'cWhere'; bar.appendChild(wh);
    root.appendChild(bar);
    if (P.mode === 'read') { var rv = el('div', 'preadwrap'); rv.id = 'pRead'; root.appendChild(rv); P.drawRead(); if (root.closest('.pane')) root.closest('.pane').scrollTop = sy; return; }

    var gridE = el('div', 'pgrid'), main = el('div', 'pmain'), side = el('aside', 'pside');
    gridE.appendChild(main); gridE.appendChild(el('div', 'psplit')); gridE.appendChild(side); root.appendChild(gridE); P.wireSplit(gridE);
    var head = el('fieldset', 'phead'); head.appendChild(el('legend', '', 'Campaign'));
    var g = el('div', 'grid');
    var t = el('input', 'pctitle'); t.placeholder = 'e.g. Sands of Ahm'; g.appendChild(P.field('Name', P.bindText(t, c, 'name', campChanged)));
    var de = el('textarea'); de.placeholder = 'What the campaign is about …'; var dl = P.field('Description', P.bindText(de, c, 'description', campChanged)); dl.classList.add('wide'); g.appendChild(dl);
    var nt = el('textarea'); nt.placeholder = 'Open plot threads, goals, house rules …'; var nl = P.field('Notes (optional)', P.bindText(nt, c, 'notes', campChanged)); nl.classList.add('wide'); g.appendChild(nl);
    head.appendChild(g);
    head.appendChild(el('p', 'hint', 'People and locations on the right can be used in every session of this campaign (dropdowns and @mentions).'));
    main.appendChild(head);
    // Sessions
    var ss = P.sessionsOf(c.id), fs = el('fieldset', 'pcsess'); fs.appendChild(el('legend', '', 'Sessions (' + ss.length + ')'));
    var ul = el('ul', 'pmons');
    ss.forEach(function (x, i) {
      var p = x.p, xp = 0; p.blocks.forEach(function (b) { if (P.hasMon(b.type)) b.monsters.forEach(function (m) { xp += P.xpOf(m.data) * m.count; }); });
      var li = el('li'), ob = btn('', 'Open this session', function () { P.openPrep(x.p, x.where); }, 'open');
      ob.appendChild(el('b', '', (i + 1) + '. ' + (p.title || 'Untitled session')));
      ob.appendChild(el('span', '', ' ' + [p.date || 'no date', p.blocks.length + ' block' + (p.blocks.length === 1 ? '' : 's'), xp ? xp.toLocaleString('en-US') + ' XP' : ''].filter(Boolean).join(' · ')));
      if (p.notes.trim()) ob.appendChild(el('span', 'pnote', p.notes.trim()));
      li.appendChild(ob); ul.appendChild(li);
    });
    if (!ss.length) ul.appendChild(el('li', 'empty', 'No sessions yet.'));
    fs.appendChild(ul);
    fs.appendChild(el('p', 'hint', 'Sorted by date. Move an existing session here with the “Campaign” field in the session.'));
    fs.appendChild(btn('+ Session', 'New session in this campaign', function () { P.newSession(c.id); }, 'ghost addsub'));
    main.appendChild(fs);
    // Party (optional)
    var fp = el('fieldset', 'pparty'); fp.appendChild(el('legend', '', 'Party'));
    var pc = el('label', 'chk'), pcb = el('input'); pcb.type = 'checkbox'; pcb.checked = c.showParty; pcb.onchange = function () { c.showParty = pcb.checked; if (c.showParty && !c.party.length) c.party.push({ id: newId(), name: '', player: '', cls: '', notes: '' }); campChanged(true); };
    pc.appendChild(pcb); pc.appendChild(document.createTextNode(' Keep a party list (player characters)')); fp.appendChild(pc);
    if (c.showParty) {
      c.party.forEach(function (m, i) {
        var row = el('div', 'pprow');
        [['name', 'Character'], ['player', 'Player'], ['cls', 'Class & level, e.g. Wizard 5']].forEach(function (k) { var inp = el('input'); inp.placeholder = k[1]; inp.setAttribute('aria-label', k[1]); row.appendChild(P.bindText(inp, m, k[0], campChanged)); });
        row.appendChild(removeBtn('character', function () { return !!(m.name.trim() || m.player.trim() || m.cls.trim() || m.notes.trim()); }, function () { return takeOut(c.party, i, function () { campChanged(true); }, P.isOpen(c)); }));
        var nn = el('textarea'); nn.rows = 1; nn.placeholder = 'Notes (optional): goals, secrets, items …'; nn.setAttribute('aria-label', 'Notes'); row.appendChild(P.bindText(nn, m, 'notes', campChanged));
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
      wd.onclick = function (e) { var q = e.target.closest('.ql'); if (q) { e.preventDefault(); P.infoPopup(c, q.dataset.k, q.dataset.id); } };
      fw.appendChild(el('p', 'hint', 'Built from the locations: set “Advanced” and “Inside” to place one in another. Click a name to see it.'));
      main.appendChild(fw);
    }
    side.appendChild(P.drawListEditor('npc', c, campChanged)); side.appendChild(P.drawListEditor('loc', c, campChanged));
    if (root.closest('.pane')) root.closest('.pane').scrollTop = sy;
  }
  function exportCamp(c) {
    ECCampaigns.persist(); if (P.pending()) P.persistNow();
    var data = JSON.parse(JSON.stringify(c)); delete data.updated;
    data.sessions = P.sessionsOf(c.id).map(function (x) { var p = JSON.parse(JSON.stringify(x.p)); delete p.updated; return p; });
    var name = fileSlug(c.name, 'campaign') + '-campaign.json';
    var ids = []; data.sessions.forEach(function (p) { P.allImageIds(p).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); }); });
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
          return (ps.length ? P.importPreps(ps, true) : Promise.resolve(0)).then(function () { openCamp(r.p.id); return n + 1; });
        });
      });
    }, Promise.resolve(0)).then(function (n) { if (window.UI && !UI.visible('prep')) UI.show('prep'); P.msg('Imported ' + n + ' campaign' + (n === 1 ? '' : 's') + '.'); return n; });
  }
  if (window.ECCampaigns) {
    ECCampaigns.onStatus(function (st) { var e = $('cWhere'); if (e) { e.textContent = st[0]; e.className = 'pwhere ' + st[1]; } });
    ECCampaigns.onChange(function () {
      if (!P.cur && !P.campId) P.restoreLast();
      var ae = document.activeElement, typing = ae && $('pEditor').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName);
      if (!typing && (P.campId || (P.cur && P.cur.campaignId))) { if (P.mode === 'read') P.drawRead(); else P.draw(); }
      P.drawListSoon();
    });
    window.addEventListener('ec-campaign-replaced', function () { if (P.campId) P.draw(); });
  }
})(window.ECPrep);

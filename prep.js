// Session Prep: plan a session as a list of building blocks (scenes).
// Block types: combat, riddle, story, combat + riddle, lore, other (own label).
// Combat: monsters from your list with count + XP. Riddle: solution + hints.
// Story: text parts and people (from the session's people list) in any order.
// Session Prep – export, print, share, import, versions; starts everything (loaded last).
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.exportPrep = exportPrep; P.importPreps = importPreps; P.printPrep = printPrep; P.restoreLast = restoreLast; P.reveal = reveal;
  P.sharePrep = sharePrep; P.showVersions = showVersions;

  // Always included: title, date, blocks, locations, pictures, monsters, magic items, people and places.
  // Session notes and riddle solutions/hints only if ticked.
  function sharePrep(b) {
    if (!P.cur) return;
    var cn, cr;
    function cb(dl, label) { var l = el('label', 'chk'), i = el('input'); i.type = 'checkbox'; l.appendChild(i); l.appendChild(document.createTextNode(' ' + label)); dl.appendChild(l); return i; }
    ecPanel({ cls: 'pshare', title: 'Share "' + (P.cur.title || 'Untitled session') + '"', outside: false,
      build: function (dl) {
        dl.appendChild(el('p', 'hint', 'Anyone with the link can read the session (not change it): blocks, locations, pictures, monsters, magic items, people and places.'));
        cn = cb(dl, 'Include the session notes'); cr = cb(dl, 'Include riddle solutions and hints');
      },
      buttons: [[P.cur.shareId ? 'Update link' : 'Create link', 'go', ''], ['Cancel', 'cancel', 'ghost']],
      onClose: function (v) {
      var ok = v === 'go', notes = cn.checked, rid = cr.checked;
      if (!ok) return;
      if (P.pending()) P.persistNow();
      var p = JSON.parse(JSON.stringify(P.cur)), cmp = P.campOfPrep(P.cur);
      if (cmp) ['npcs', 'locations'].forEach(function (L) { cmp[L].forEach(function (n) { if (!p[L].some(function (m) { return m.id === n.id; })) p[L].push(JSON.parse(JSON.stringify(n))); }); });
      delete p.campaignId;
      if (!notes) p.notes = '';
      if (!rid) p.blocks.forEach(function (x) { x.riddle = { solution: '', hints: [] }; });
      var ids = P.allImageIds(p).filter(function (v, i, a) { return a.indexOf(v) === i; });
      flashNote(b, 'Sharing …');
      Promise.all(ids.map(function (id) { return ECImages.get(id).then(function (r) { return r ? { id: id, d: r.d, w: r.w, h: r.h } : null; }); }))
        .then(function (imgs) { return window.ECCloud.shareEntry('prep', p, imgs.filter(Boolean)); })
        .then(function (r) {
          if (P.cur && P.cur.id === p.id && P.cur.shareId !== r.shareId) { P.cur.shareId = r.shareId; P.schedule(); }
          copyToClipboard(r.url, b);
        }).catch(function (e) { flashNote(b, 'Sharing failed: ' + e.message, true); });
      } });
  }
  // Read-only view of a shared session (opened with ?share=…): no editing, pictures come with the link
  function sharedView(p, imgs) {
    p = P.normalize(p);
    var wrap = el('div', 'preadwrap'), prevE = P.openE; P.openE = {};
    var prev = P.ctx; P.ctx = p;
    wrap.innerHTML = '<div class="pgrid"><div class="pmain pread">' + P.readHtml(p) + '</div><div class="psplit"></div><aside class="pside">' + P.sideHtml(p) + '</aside></div>';
    P.ctx = prev; P.openE = prevE;
    [].forEach.call(wrap.querySelectorAll('img[data-img]'), function (im) { var r = imgs[im.dataset.img]; if (r) im.src = r.d; else im.alt = 'Picture not shared'; });
    wrap.onclick = function (e) {
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { P.toggleNpcSb(nsb); return; }
      var q = e.target.closest('.ql');
      if (q) {
        if (P.qlPopup(wrap, q)) return;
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
        li.appendChild(mon.classList.contains('rit') ? P.card('item', function () { return bl.items[Number(mon.dataset.i)].data; }) : P.monsterCard(bl.monsters[Number(mon.dataset.m)]));
      }
    };
    return wrap;
  }
  function exportPrep() {
    if (!P.cur) return;
    P.persistNow();
    var data = JSON.parse(JSON.stringify(P.cur)); delete data.updated;
    var name = fileSlug(P.cur.title, 'session-prep') + '.json';
    var ids = P.allImageIds(data).filter(function (v, i, a) { return a.indexOf(v) === i; });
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
    if (e.detail.indexOf('prep') < 0 || printState || (!P.cur && !P.campId)) return;
    // what is open in read mode is remembered (openB / openE / openS): printing must not change that
    printState = { mode: P.mode, memo: JSON.stringify({ B: P.openB, E: P.openE, S: P.openS || {} }) };
    if (P.mode !== 'read') { P.mode = 'read'; P.draw(); }
    var rv = $('pRead'); if (!rv) return;
    printState.open = [].map.call(rv.querySelectorAll('details'), function (d) { return d.open; });
    [].forEach.call(rv.querySelectorAll('details'), function (d) { d.open = true; });
    P.hydrate(rv);
    // every stat block and magic item card shown too (monsters of combat blocks, items, people's stat blocks)
    var had = [].slice.call(rv.querySelectorAll('.sb'));
    [].forEach.call(rv.querySelectorAll('.rmon'), function (b) { if (!b.parentNode.querySelector('.sb')) b.click(); });
    [].forEach.call(rv.querySelectorAll('.rnpcsb'), function (b) { var nx = b.parentNode.nextElementSibling; if (!(nx && nx.classList.contains('sb'))) P.toggleNpcSb(b); });
    [].forEach.call(rv.querySelectorAll('.sb'), function (x) { if (had.indexOf(x) < 0) x.classList.add('printonly'); });
  });
  window.addEventListener('ec-afterprint', function () {
    var st = printState; printState = null;
    if (!st) return;
    var memo = JSON.parse(st.memo);
    function put(o, v) { Object.keys(o).forEach(function (k) { delete o[k]; }); Object.keys(v).forEach(function (k) { o[k] = v[k]; }); }
    setTimeout(function () { put(P.openB, memo.B); put(P.openE, memo.E); if (P.openS) put(P.openS, memo.S); }, 0);   // after the toggle events of opening / closing
    if (st.mode !== P.mode) { P.mode = st.mode; P.draw(); return; }
    var rv = $('pRead'); if (!rv) return;
    [].forEach.call(rv.querySelectorAll('.sb.printonly'), function (x) { x.remove(); });
    if (st.open) [].forEach.call(rv.querySelectorAll('details'), function (d, i) { if (i < st.open.length) d.open = st.open[i]; });
  });

  function importPreps(list, keepCamp) {
    var target = P.cloudOK() ? 'cloud' : 'local';
    var done = list.map(function (p) {
      p = JSON.parse(JSON.stringify(p));
      var pics = p.imageData || {}; delete p.imageData;
      p = P.normalize(p); delete p.shareId;
      if (!keepCamp && p.campaignId && !(window.ECCampaigns && ECCampaigns.find(p.campaignId))) p.campaignId = '';
      var saves = Object.keys(pics).map(function (id) { return ECImages.putWithId(id, pics[id], target).catch(function () {}); });
      if (P.allPreps().some(function (x) { return x.p.id === p.id; })) p.id = newId();
      p.updated = Date.now();
      return Promise.all(saves).then(function () {
        if (target === 'cloud') return P.S.put(p, 'cloud').then(function () { return p; });
        if (!P.S.addLocal([p])) throw new Error('this browser\'s storage is full or blocked');
        return p;
      });
    });
    return Promise.all(done).then(function (ps) {
      P.drawList();
      if (ps.length && !keepCamp) P.openPrep(ps[0], target);
      if (window.UI && !UI.visible('prep')) UI.show('prep');
      P.msg('Imported ' + ps.length + ' session prep' + (ps.length === 1 ? '' : 's') + '.');
      return ps.length;
    });
  }

  function restoreLast() {
    var last = (lsGet('ec-prep-last') || '').split(':'), where = last[0], id = last[1];
    if (where === 'camp') { if (window.ECCampaigns && ECCampaigns.find(id)) P.openCamp(id); return; }
    var hit = P.allPreps().filter(function (x) { return x.where === where && x.p.id === id; })[0];
    if (hit) P.openPrep(hit.p, hit.where);
  }
  function hookCloud() {
    P.drawList();
  }

  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });
  P.S.start();   // session preps: cloud list + unsaved drafts
  // monster copies are refreshed for the display only (no save without a real change)
  if (window.Monsters) window.Monsters.onChange(function () { if (P.refreshMonsters()) { if (P.mode === 'read') P.drawRead(); else P.draw(); } });

  function showVersions() {
    if (!P.cur) return;
    var id = P.cur.id;
    P.histAll(id).then(function (list) {
      list.sort(function (a, b) { return b.at - a.at; });
      var dl, ul = el('ul', 'pverlist');
      if (!list.length) ul.appendChild(el('li', 'empty', 'No earlier versions yet.'));
      list.forEach(function (v) {
        var li = el('li'), p = v.prep;
        var n = (p.blocks || []).length, words = JSON.stringify(p).length;
        li.appendChild(el('b', '', new Date(v.at).toLocaleString()));
        li.appendChild(el('span', '', ' · ' + n + ' block' + (n === 1 ? '' : 's') + ' · ' + Math.round(words / 1000) + ' kB' + (v.why ? ' · ' + v.why : '')));
        li.appendChild(btn('Restore', 'Make this the current version', function () {
          ecConfirm('Restore the version from ' + new Date(v.at).toLocaleString() + '?', 'Restore').then(function (ok) {
            if (!ok || !P.cur || P.cur.id !== id) return;
            P.histAdd(P.cur, 'before restore', true);
            var keep = P.cur.updated; P.cur = P.normalize(JSON.parse(JSON.stringify(p))); P.cur.id = id; P.cur.updated = keep;
            P.S.changed(); P.persistNow(); dl.close(); P.draw(); P.drawList(); P.msg('Version restored.');
          });
        }));
        li.appendChild(btn('Download', 'Download this version as JSON', function () {
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
          a.download = fileSlug(p.title, 'session') + '-' + new Date(v.at).toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.json'; a.click();
        }));
        ul.appendChild(li);
      });
      dl = ecPanel({ cls: 'pver', title: 'Earlier versions', outside: false, build: function (d) {
        d.appendChild(el('p', 'hint', 'Stored automatically in this browser (at most every 3 minutes, last ' + P.HIST_MAX + '). Restoring keeps the current state as a version too.'));
        d.appendChild(ul);
      } });
    });
  }

  // Search (ui.js): open a session / campaign by id, show a person / location in the open one
  function openById(id) {
    var x = P.allPreps().filter(function (y) { return y.p.id === id; })[0]; if (!x) return false;
    P.openPrep(x.p, x.where); if (window.UI && !UI.visible('prep')) UI.show('prep'); return true;
  }
  function reveal(id) {
    var root;
    if (P.cur && P.mode === 'read') { P.openE[id] = true; P.drawRead(); root = $('pRead'); }
    else { P.setFolded([id], false); P.draw(); root = $('pEditor'); }
    var e = root && root.querySelector('[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]:not(.ql)');   // the entry, not a link to it
    if (!e) return;
    e.scrollIntoView({ block: 'center' }); e.classList.add('flash');
    setTimeout(function () { e.classList.remove('flash'); }, 1600);
  }
  window.Prep = { pcPopup: function (id) { P.pcPopup(id); }, list: function () { return P.allPreps(); }, openById: openById, reveal: reveal, sharedView: sharedView, importPreps: importPreps, importCampaigns: P.importCampaigns, openCampaign: P.openCamp, campaign: function () { return P.curCamp(); }, current: function () { return P.cur; }, open: P.openPrep, redraw: P.draw, save: P.persistNow, readHtml: function () { return P.cur ? P.readHtml(P.cur) : ''; } };
  if (!P.cur && !P.campId) restoreLast();
  P.draw(); P.drawList();
})(window.ECPrep);

// Session Prep – saving (store.js) and the version history in this browser.
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.allPreps = allPreps; P.cloudOK = cloudOK; P.histAdd = histAdd; P.histAll = histAll; P.msg = msg; P.pending = pending; P.persistNow = persistNow;
  P.schedule = schedule;

  function msg(t) { $('pMsg').textContent = t || ''; }
  var S = ECStore.create({
    key: 'ec-preps', draftKey: 'ec-prep-drafts', field: 'prep', titleKey: 'title', untitled: 'Untitled session', lastKey: 'ec-prep-last',
    cloud: function () { return window.ECCloud && window.ECCloud.preps; },
    normalize: P.normalize,
    getCur: function () { return P.cur; }, setCur: function (p) { P.cur = p; },
    getWhere: function () { return P.curWhere; }, setWhere: function (w) { P.curWhere = w; },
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
    beforeCloud: function (p) { return Promise.all(P.allImageIds(p).map(function (id) { return ECImages.toCloud(id); })); },
    onSaved: function () { P.drawListSoon(); },
    onStatus: function (stat) { var e = $('pWhere'); if (e) { e.textContent = stat[0]; e.className = 'pwhere ' + (stat[1] || ''); } },
    onConflict: function (fresh, mine) {
      P.draw(); P.drawList();
      ecAlert('"' + (fresh.title || 'Untitled session') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.title + '".');
    },
    onReplaced: function () { if (P.mode === 'read') P.drawRead(); else P.draw(); },
    onAccount: function () { P.cur = null; P.curWhere = null; P.draw(); P.drawList(); },
    onRestored: function (names) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); P.drawList(); },
    onChange: function () {
      if (!P.cur && !P.campId) P.restoreLast();
      if (P.campId) { var ae = document.activeElement; if (!(ae && $('pEditor').contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) { if (P.mode === 'read') P.drawRead(); else P.draw(); } }
      P.drawList();
    }
  }); P.S = S;
  function cloudOK() { return S.cloudOK(); }
  function allPreps() { return S.all(); }

  var HIST_MAX = 40, histAt = {}; P.HIST_MAX = HIST_MAX;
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
})(window.ECPrep);

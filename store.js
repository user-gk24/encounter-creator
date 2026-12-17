// Safe saving, shared by campaigns, magic items and session preps (and later monsters).
// A store keeps its entries in this browser (localStorage) or - for friends - in the cloud.
// Unsaved changes stay in this browser as drafts until they are stored, saving never switches
// to "this browser" by itself, and a newer version from another device or tab is never
// overwritten (the changes from here are saved as a copy instead).
//
// ECStore.create(o) - the owner keeps the open entry itself and gives access to it:
//   key, draftKey     localStorage keys of the list and of the drafts
//   field             name of the entry inside a draft ('camp', 'item', 'prep')
//   titleKey, untitled  name field of an entry and the text used when it is empty
//   lastKey           optional: remembers 'local:<id>' / 'cloud:<id>' of the last saved entry
//   cloud()           the cloud part of ECCloud (save, remove, onChange, synced, maybe saveMany)
//   normalize(p)      fills in missing fields
//   getCur(), setCur(p), getWhere(), setWhere(w)   the open entry and where it is stored
//   optional: history(p, why, force), legacyDrafts(drafts), beforeCloud(p),
//             onStatus(stat), onSaved(where), onConflict(fresh, mine), onReplaced(),
//             onRestored(names), onChange()
var ECStore = (function () {
  function create(o) {
    var local = [], cloud = [], saveTimer = null, retryT = null;
    var base = 0, seq = 0, savedSeq = 0, saving = false, stat = ['', ''];
    var T = o.titleKey;
    try { local = (JSON.parse(lsGet(o.key)) || []).map(o.normalize); } catch (e) { local = []; }
    function saveLocal() { lsSet(o.key, JSON.stringify(local)); }
    function api() { return o.cloud(); }
    function cloudOK() {
      return !!(window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend() && api());
    }
    function synced() { return !!(api() && (!api().synced || api().synced())); }
    function all() {
      return cloud.map(function (p) { return { where: 'cloud', p: p }; }).concat(local.map(function (p) { return { where: 'local', p: p }; }));
    }
    function cur() { return o.getCur(); }
    function where() { return o.getWhere(); }
    function dirty() { return seq !== savedSeq; }
    function pending() { return !!cur() && dirty(); }
    function idle() { return where() === 'cloud' ? 'Saved in the cloud' : 'Saved in this browser'; }
    function setStatus(t, cls) { stat = [t, cls || '']; if (o.onStatus) o.onStatus(stat); }
    function hist(p, why, force) { if (o.history) o.history(p, why, force); }

    // ---- Drafts: every unsaved state is kept in this browser until it is safely stored ----
    function drafts() { try { return JSON.parse(lsGet(o.draftKey)) || {}; } catch (e) { return {}; } }
    function setDraft(p, w, b) {
      var d = drafts(), x = { where: w, base: b }; x[o.field] = p; x.at = Date.now();
      d[p.id] = x; lsSet(o.draftKey, JSON.stringify(d));
    }
    function clearDraft(id, upd) {
      var d = drafts();
      if (d[id] && (upd == null || (d[id][o.field].updated || 0) <= upd)) { delete d[id]; lsSet(o.draftKey, JSON.stringify(d)); }
    }

    function persistNow() {
      clearTimeout(saveTimer); saveTimer = null; clearTimeout(retryT); retryT = null;
      var c = cur();
      if (!c || !dirty()) return Promise.resolve();
      c.updated = Math.max(Date.now(), base + 1);
      var snap = JSON.parse(JSON.stringify(c)), w = where(), mySeq = seq;
      setDraft(snap, w, base);   // crash / connection protection until saved
      if (w !== 'cloud') {
        var i = local.findIndex(function (p) { return p.id === snap.id; });
        if (i < 0) local.unshift(snap); else local[i] = snap;
        saveLocal(); base = snap.updated; savedSeq = mySeq; clearDraft(snap.id, snap.updated);
        if (o.lastKey) lsSet(o.lastKey, 'local:' + snap.id);
        hist(snap, 'saved');
        setStatus('Saved in this browser', 'ok');
        if (o.onSaved) o.onSaved('local');
        return Promise.resolve();
      }
      if (o.lastKey) lsSet(o.lastKey, 'cloud:' + snap.id);
      // Never switch to "this browser" silently: wait for the cloud and try again
      if (!cloudOK() || !synced()) { setStatus('Not in the cloud yet – waiting for login/connection (kept safe in this browser)', 'warn'); return Promise.resolve(); }
      if (saving) { saveTimer = setTimeout(persistNow, 700); return Promise.resolve(); }
      var fresh = cloud.filter(function (p) { return p.id === snap.id; })[0];
      if (fresh && (fresh.updated || 0) > base) return conflictCopy(fresh);
      saving = true; base = snap.updated; setStatus('Saving …', '');
      return api().save(snap).then(function () {
        saving = false; if (seq === mySeq) savedSeq = mySeq;
        clearDraft(snap.id, snap.updated); hist(snap, 'saved');
        if (dirty()) saveTimer = setTimeout(persistNow, 700); else setStatus('Saved in the cloud · ' + hhmm(), 'ok');
        if (o.onSaved) o.onSaved('cloud');
      }).catch(function (e) {
        saving = false;
        setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
        retryT = setTimeout(persistNow, 15000);
      });
    }
    // The cloud version was changed somewhere else (other device / other tab) while this one has
    // unsaved changes: keep both – the changes here become a separate copy.
    function conflictCopy(fresh) {
      var mine = JSON.parse(JSON.stringify(cur())), oldId = mine.id;
      hist(mine, 'conflict', true);
      mine.id = newId(); mine[T] = (mine[T] || o.untitled) + ' (my changes ' + hhmm() + ')'; mine.updated = Date.now();
      clearDraft(oldId);
      o.setCur(mine); base = 0; setDraft(mine, 'cloud', 0);
      saving = true;
      return api().save(mine).then(function () {
        saving = false; base = mine.updated; savedSeq = seq; clearDraft(mine.id, mine.updated);
        if (o.lastKey) lsSet(o.lastKey, 'cloud:' + mine.id);
        setStatus('Saved in the cloud · ' + hhmm(), 'ok');
        if (o.onConflict) o.onConflict(fresh, mine);
      }).catch(function (e) {
        saving = false; setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
        retryT = setTimeout(persistNow, 15000);
      });
    }
    function changed() { seq++; clearTimeout(saveTimer); saveTimer = setTimeout(persistNow, 900); }
    window.addEventListener('pagehide', function () { if (pending()) persistNow(); });
    window.addEventListener('beforeunload', function (e) {
      if (!pending()) return;
      persistNow();
      e.preventDefault(); e.returnValue = '';   // the browser asks "Leave site?" – the changes are kept in this browser anyway
    });

    // ---- Unsaved changes from an earlier visit (crash, closed tab, no connection, logged out …) ----
    var restoring = false, again = false;
    function restoreDrafts() {
      if (restoring) { again = true; return; } restoring = true; again = false;
      var d = drafts();
      if (o.legacyDrafts) d = o.legacyDrafts(d);
      var jobs = Object.keys(d).map(function (id) {
        var x = d[id], p = o.normalize(x[o.field]), c = cur();
        if (c && c.id === id && dirty()) return null;               // being edited right now
        var isCloud = x.where === 'cloud';
        if (isCloud && !(cloudOK() && synced())) return null;      // later, when the cloud is there
        var have = (isCloud ? cloud : local).filter(function (q) { return q.id === id; })[0];
        var hu = have ? (have.updated || 0) : 0, du = p.updated || 0;
        if (have && du <= hu) { hist(p, 'old draft', true); clearDraft(id); return null; }   // already saved
        var b = x.base == null ? hu : x.base;
        if (have && hu > b) {    // somebody saved in between: keep both
          hist(p, 'draft (conflict)', true);
          p.id = newId(); p[T] = (p[T] || o.untitled) + ' (unsaved changes ' + new Date(x.at || du).toLocaleString() + ')';
        }
        p.updated = Date.now();
        var done = isCloud ? api().save(p) : Promise.resolve(putLocal(p));
        return done.then(function () {
          clearDraft(id);
          var c2 = cur();
          if (c2 && c2.id === p.id && !dirty()) { o.setCur(JSON.parse(JSON.stringify(p))); base = p.updated; if (o.onReplaced) o.onReplaced(); }
          return p[T] || o.untitled;
        }).catch(function () { return null; });
      }).filter(Boolean);
      Promise.all(jobs).then(function (names) {
        restoring = false; names = names.filter(Boolean);
        if (again) restoreDrafts();
        if (names.length && o.onRestored) o.onRestored(names);
      });
    }

    // ---- Cloud list: newer versions, waiting saves, drafts ----
    function hook() {
      if (!api()) return;
      api().onChange(function (list) {
        cloud = list.map(o.normalize);
        var ok = synced() && cloudOK(), c = cur();
        if (c && where() === 'cloud' && ok) {
          var fresh = cloud.filter(function (p) { return p.id === c.id; })[0];
          if (fresh && (fresh.updated || 0) > base) {
            if (!dirty() && !saving) {   // changed on another device, nothing pending here: show the new version
              hist(c, 'replaced by a newer cloud version', true);
              o.setCur(JSON.parse(JSON.stringify(fresh))); base = cur().updated || 0; setStatus(idle(), '');
              if (o.onReplaced) o.onReplaced();
            } else if (!saving) persistNow();   // -> keeps both versions
          } else if (dirty() && !saving && !saveTimer) persistNow();   // was waiting for the cloud
        }
        if (ok) restoreDrafts();
        if (o.onChange) o.onChange();
      });
    }
    function start() {
      if (window.ECCloud) hook(); else window.addEventListener('ec-cloud-ready', hook, { once: true });
      restoreDrafts();   // local ones right away, cloud ones when the cloud list is there
    }

    // ---- Lists ----
    function putLocal(p) {
      var i = local.findIndex(function (q) { return q.id === p.id; });
      if (i < 0) local.unshift(p); else local[i] = p;
      saveLocal();
    }
    function put(p, w) { if (w === 'cloud') return api().save(p); putLocal(p); return Promise.resolve(); }
    function removeLocal(id) { local = local.filter(function (q) { return q.id !== id; }); saveLocal(); }
    function moveToCloud(p) {
      var c = cur(), src = c && c.id === p.id ? c : p;
      return Promise.resolve(o.beforeCloud ? o.beforeCloud(src) : null).then(function () { return api().save(src); }).then(function () {
        removeLocal(p.id);
        if (c && c.id === p.id) { o.setWhere('cloud'); base = src.updated || 0; savedSeq = seq; setStatus(idle(), 'ok'); }
      });
    }

    return {
      all: all, local: function () { return local; }, cloudList: function () { return cloud; },
      cloudOK: cloudOK, synced: synced, start: start,
      // the open entry
      opened: function () { var c = cur(); base = c ? (c.updated || 0) : 0; seq = savedSeq = 0; setStatus(idle(), ''); },
      startNew: function () { base = 0; seq = 1; savedSeq = 0; return persistNow(); },
      closed: function () { clearTimeout(saveTimer); saveTimer = null; seq = savedSeq = 0; },
      changed: changed, persist: persistNow, pending: pending, dirty: dirty, saving: function () { return saving; },
      status: function () { return stat[0] ? stat : [idle(), '']; }, idle: idle, setStatus: setStatus,
      // other entries
      put: put, addLocal: function (list) { list.forEach(function (p) { local.unshift(p); }); saveLocal(); },
      removeLocal: removeLocal, moveToCloud: moveToCloud, clearDraft: clearDraft
    };
  }
  return { create: create };
})();

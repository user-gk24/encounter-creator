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
//   optional: auto() - false = don't save by itself (only persist() saves), setTitle(p, title),
//             history(p, why, force), legacyDrafts(drafts), beforeCloud(p),
//             onStatus(stat), onSaved(where), onConflict(fresh, mine), onReplaced(),
//             onRestored(names), onChange(), onAccount() - the open entry was closed because
//             another account logged in
// A cloud entry belongs to the account it was opened with: it is never saved into another one.
var ECStore = (function () {
  var stores = [];   // every store, for "only in this browser" (moveAllToCloud)
  var NAMES = { camp: ['campaign', 'campaigns'], prep: ['session', 'sessions'], monster: ['monster', 'monsters'], item: ['magic item', 'magic items'] };
  function create(o) {
    var local = [], cloud = [], saveTimer = null, retryT = null;
    var base = 0, seq = 0, savedSeq = 0, saving = false, stat = ['', ''];
    var owner = null;   // the account (uid) the open cloud entry belongs to
    var TAB = newId();  // drafts of this tab; another open tab doesn't restore them while they are fresh
    var T = o.titleKey;
    function auto() { return !o.auto || o.auto(); }
    function setTitle(p, t) { if (o.setTitle) o.setTitle(p, t); else p[T] = t; }
    var FAIL = 'Not saved – this browser\'s storage is full or blocked. Use “Export JSON” to keep your work.';
    // What is stored right now (another tab may have changed it since)
    function readLocal() { try { return (JSON.parse(lsGet(o.key)) || []).map(o.normalize); } catch (e) { return local.slice(); } }
    local = readLocal();
    // Re-read, apply one change, write back: two open tabs don't overwrite each other's entries.
    // Returns false if this browser refused to store it (storage full or blocked).
    function writeLocal(change) { var list = readLocal(); change(list); local = list; return lsSet(o.key, JSON.stringify(list)); }
    function api() { return o.cloud(); }
    function cloudOK() {
      return !!(window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend() && api());
    }
    function uid() { return window.ECCloud && window.ECCloud.uid ? window.ECCloud.uid() : null; }
    function own() { owner = where() === 'cloud' ? uid() : null; }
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
      var d = drafts(), x = { where: w, base: b, tab: TAB }; x[o.field] = p; x.at = Date.now();
      if (w === 'cloud' && (owner || uid())) x.uid = owner || uid();   // saved later only into this account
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
        var stored = readLocal().filter(function (p) { return p.id === snap.id; })[0];
        if (base && !stored) {   // deleted in another tab: don't bring it back
          setStatus('Deleted in another tab – not saved. Use “Duplicate” or “Export JSON” to keep it.', 'bad');
          return Promise.resolve();
        }
        if (stored && (stored.updated || 0) > base) return conflictCopy(stored, 'local');   // changed in another tab
        if (!putLocal(snap)) { setStatus(FAIL, 'bad'); retryT = setTimeout(persistNow, 15000); return Promise.resolve(); }
        base = snap.updated; savedSeq = mySeq; clearDraft(snap.id, snap.updated);
        if (o.lastKey) lsSet(o.lastKey, 'local:' + snap.id);
        hist(snap, 'saved');
        setStatus('Saved in this browser', 'ok');
        if (o.onSaved) o.onSaved('local');
        return Promise.resolve();
      }
      if (o.lastKey) lsSet(o.lastKey, 'cloud:' + snap.id);
      if (!owner && uid()) owner = uid();
      if (owner && uid() && uid() !== owner) { setStatus('Belongs to another account – log in with that account to save it (kept safe in this browser)', 'warn'); return Promise.resolve(); }
      // Never switch to "this browser" silently: wait for the cloud and try again
      if (!cloudOK() || !synced()) {
        setStatus(navigator.onLine === false ? 'Offline – your changes are kept in this browser and saved to the cloud when you are back online'
          : 'Not in the cloud yet – waiting for login/connection (kept safe in this browser)', 'warn');
        return Promise.resolve();
      }
      if (saving) { saveTimer = setTimeout(persistNow, 700); return Promise.resolve(); }
      var fresh = cloud.filter(function (p) { return p.id === snap.id; })[0];
      if (fresh && (fresh.updated || 0) > base) return conflictCopy(fresh);
      var was = base;
      saving = true; base = snap.updated; setStatus('Saving …', '');
      return api().save(snap, was).then(function () {
        saving = false; if (seq === mySeq) savedSeq = mySeq;
        clearDraft(snap.id, snap.updated); hist(snap, 'saved');
        if (dirty()) saveTimer = setTimeout(persistNow, 700); else setStatus('Saved in the cloud · ' + hhmm(), 'ok');
        if (o.onSaved) o.onSaved('cloud');
      }).catch(function (e) {
        saving = false;
        if (e && e.conflict) { base = was; return conflictCopy(o.normalize(e.conflict)); }   // saved elsewhere at the same moment
        if (e && e.deleted) { base = was; setStatus('Deleted on another device or tab – not saved. Use “Duplicate” or “Export JSON” to keep it.', 'bad'); return; }
        retryLater(e);
      });
    }
    // Saving to the cloud failed: offline -> again as soon as the connection is back, else in 15 s
    function retryLater(e) {
      clearTimeout(retryT);
      if (navigator.onLine === false) {
        setStatus('Offline – your changes are kept in this browser and saved to the cloud when you are back online', 'bad');
        window.addEventListener('online', function () { clearTimeout(retryT); persistNow(); }, { once: true });
      } else {
        setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
        retryT = setTimeout(persistNow, 15000);
      }
    }
    // The cloud version was changed somewhere else (other device / other tab) while this one has
    // unsaved changes: keep both – the changes here become a separate copy.
    function conflictCopy(fresh, w) {
      var mine = JSON.parse(JSON.stringify(cur())), oldId = mine.id;
      hist(mine, 'conflict', true);
      mine.id = newId(); setTitle(mine, (mine[T] || o.untitled) + ' (my changes ' + hhmm() + ')'); mine.updated = Date.now();
      clearDraft(oldId);
      w = w || 'cloud';
      o.setCur(mine); base = 0; setDraft(mine, w, 0);
      saving = true;
      var done = w === 'cloud' ? api().save(mine)
        : (putLocal(mine) ? Promise.resolve() : Promise.reject(new Error('storage full or blocked')));
      return done.then(function () {
        saving = false; base = mine.updated; savedSeq = seq; clearDraft(mine.id, mine.updated);
        if (o.lastKey) lsSet(o.lastKey, w + ':' + mine.id);
        setStatus(w === 'cloud' ? 'Saved in the cloud · ' + hhmm() : 'Saved in this browser', 'ok');
        if (o.onConflict) o.onConflict(fresh, mine);
      }).catch(function (e) {
        saving = false; retryLater(e);
      });
    }
    function changed() { seq++; clearTimeout(saveTimer); if (auto()) saveTimer = setTimeout(persistNow, 900); }
    window.addEventListener('pagehide', function () {
      if (pending() && auto()) persistNow();
      // this tab is closing: its drafts may be restored by the next tab right away
      var d = drafts(), any = false;
      Object.keys(d).forEach(function (id) { if (d[id].tab === TAB) { delete d[id].tab; any = true; } });
      if (any) lsSet(o.draftKey, JSON.stringify(d));
    });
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
        if (isCloud && x.uid && x.uid !== uid()) return null;      // another account's: when it logs in
        if (x.tab && x.tab !== TAB && Date.now() - (x.at || 0) < 60000) return null;   // another tab is still saving it
        var have = (isCloud ? cloud : local).filter(function (q) { return q.id === id; })[0];
        var hu = have ? (have.updated || 0) : 0, du = p.updated || 0;
        if (!have && x.base > 0) { hist(p, 'draft of a deleted entry', true); clearDraft(id); return null; }   // deleted elsewhere: don't bring it back
        if (have && du <= hu) { hist(p, 'old draft', true); clearDraft(id); return null; }   // already saved
        var b = x.base == null ? hu : x.base;
        if (have && hu > b) {    // somebody saved in between: keep both
          hist(p, 'draft (conflict)', true);
          p.id = newId(); setTitle(p, (p[T] || o.untitled) + ' (unsaved changes ' + new Date(x.at || du).toLocaleString() + ')');
        }
        p.updated = Date.now();
        var done = isCloud ? api().save(p) : (putLocal(p) ? Promise.resolve() : Promise.reject(new Error('storage full')));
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
            } else if (!saving && auto()) persistNow();   // -> keeps both versions
          } else if (dirty() && !saving && !saveTimer && auto()) persistNow();   // was waiting for the cloud
        }
        if (ok) restoreDrafts();
        if (o.onChange) o.onChange();
      });
    }
    // Another account logged in: close its open cloud entry (unsaved changes stay in this browser
    // and are saved when that account logs in again). Logging out keeps it open: the next login
    // with the same account saves it.
    window.addEventListener('ec-user', function (e) {
      var u = e.detail, c = cur();
      if (!u || !c || where() !== 'cloud' || !owner || owner === u) return;
      clearTimeout(saveTimer); saveTimer = null; clearTimeout(retryT); retryT = null;
      if (dirty()) { var snap = JSON.parse(JSON.stringify(c)); snap.updated = Math.max(Date.now(), base + 1); setDraft(snap, 'cloud', base); }
      o.setCur(null); base = 0; seq = savedSeq = 0; owner = null; setStatus('', '');
      if (o.onAccount) o.onAccount();
    });
    function start() {
      if (window.ECCloud) hook(); else window.addEventListener('ec-cloud-ready', hook, { once: true });
      restoreDrafts();   // local ones right away, cloud ones when the cloud list is there
    }

    // ---- Lists ----
    function putLocal(p) {
      return writeLocal(function (list) {
        var i = list.findIndex(function (q) { return q.id === p.id; });
        if (i < 0) list.unshift(p); else list[i] = p;
      });
    }
    function put(p, w) {
      if (w === 'cloud') return api().save(p);
      return putLocal(p) ? Promise.resolve() : Promise.reject(new Error(FAIL));
    }
    // Undo of a deletion: the entry goes back where it was - into the cloud only of the same account
    function restore(p, w, uidAt) {
      if (w === 'cloud' && (!cloudOK() || uid() !== uidAt)) return Promise.reject(new Error('it was in the cloud of the account that was logged in then – log in with it again.'));
      return put(p, w);
    }
    function removeLocal(id) { return writeLocal(function (list) { for (var i = list.length - 1; i >= 0; i--) if (list[i].id === id) list.splice(i, 1); }); }
    function addLocal(ps) { return writeLocal(function (list) { ps.forEach(function (p) { list.unshift(p); }); }); }
    // Another tab changed the list: show it, and show a newer version of the open entry if nothing is pending here
    window.addEventListener('storage', function (e) {
      if (e.key !== o.key) return;
      local = readLocal();
      var c = cur();
      if (c && where() === 'local' && !dirty() && !saving) {
        var fresh = local.filter(function (p) { return p.id === c.id; })[0];
        if (fresh && (fresh.updated || 0) > base) { o.setCur(JSON.parse(JSON.stringify(fresh))); base = cur().updated || 0; if (o.onReplaced) o.onReplaced(); }
      }
      if (o.onChange) o.onChange();
    });
    function moveToCloud(p) {
      var c = cur(), src = c && c.id === p.id ? c : p;
      return Promise.resolve(o.beforeCloud ? o.beforeCloud(src) : null).then(function () { return api().save(src); }).then(function () {
        removeLocal(p.id);
        if (c && c.id === p.id) { o.setWhere('cloud'); own(); base = src.updated || 0; savedSeq = seq; setStatus(idle(), 'ok'); }
      });
    }

    var self = {
      all: all, local: function () { return local; }, cloudList: function () { return cloud; },
      cloudOK: cloudOK, synced: synced, start: start,
      // the open entry
      opened: function () { var c = cur(); base = c ? (c.updated || 0) : 0; seq = savedSeq = 0; own(); setStatus(idle(), ''); },
      startNew: function () { base = 0; seq = 1; savedSeq = 0; own(); return persistNow(); },
      // a new, still empty entry: saved with the first change (nothing is stored before)
      startUnsaved: function () { clearTimeout(saveTimer); saveTimer = null; base = 0; seq = savedSeq = 0; own(); setStatus('New – saved as soon as you enter something', ''); },
      closed: function () { clearTimeout(saveTimer); saveTimer = null; seq = savedSeq = 0; },
      changed: changed, persist: persistNow, pending: pending, dirty: dirty, saving: function () { return saving; },
      status: function () { return stat[0] ? stat : [idle(), '']; }, idle: idle, setStatus: setStatus,
      // other entries
      put: put, addLocal: addLocal, restore: restore,
      removeLocal: removeLocal, moveToCloud: moveToCloud, clearDraft: clearDraft
    };
    stores.push({ o: o, s: self, read: readLocal, notify: function () { if (o.onChange) o.onChange(); } });
    return self;
  }
  // What is saved only in this browser while a friend is logged in: [{ n, one, many }]
  // (empty while not logged in as a friend or before the cloud lists are there)
  function localOnly() {
    if (!stores.length || !stores.every(function (x) { return x.s.cloudOK() && x.s.synced(); })) return [];
    return stores.map(function (x) { var nm = NAMES[x.o.field] || [x.o.field, x.o.field + 's']; return { n: x.read().length, one: nm[0], many: nm[1] }; })
      .filter(function (x) { return x.n > 0; });
  }
  // Moves everything from this browser to the cloud, campaigns first. progress(done, total)
  function moveAllToCloud(progress) {
    var order = ['camp', 'prep', 'monster', 'item'], todo = [];
    stores.slice().sort(function (a, b) { return order.indexOf(a.o.field) - order.indexOf(b.o.field); }).forEach(function (x) {
      x.read().forEach(function (p) { todo.push({ x: x, p: p }); });
    });
    var done = 0;
    return todo.reduce(function (pr, t) {
      return pr.then(function () { return t.x.s.moveToCloud(t.p); }).then(function () { done++; if (progress) progress(done, todo.length); });
    }, Promise.resolve()).then(function () { stores.forEach(function (x) { x.notify(); }); return done; });
  }
  return { create: create, localOnly: localOnly, moveAllToCloud: moveAllToCloud };
})();

// Campaigns: a campaign groups several session preps and holds what they share
// (people, locations, party, notes). Storage + safe saving; the pages are drawn by prep.js.
(function () {
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function hhmm() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  function newCampaign(name) {
    return { format: 'EncounterCreatorCampaign', version: 1, id: newId(), name: name || '', description: '', notes: '', npcs: [], locations: [], party: [], showParty: false, showLoot: false, updated: Date.now() };
  }
  function normalize(c) {
    c.format = 'EncounterCreatorCampaign'; c.version = c.version || 1; c.id = c.id || newId();
    ['name', 'description', 'notes'].forEach(function (k) { c[k] = String(c[k] == null ? '' : c[k]); });
    c.npcs = c.npcs || []; c.locations = c.locations || [];
    c.npcs.concat(c.locations).forEach(function (n) { n.id = n.id || newId(); n.name = n.name || ''; n.description = n.description || ''; });
    c.party = (c.party || []).map(function (p) { return { id: p.id || newId(), name: String(p.name || ''), player: String(p.player || ''), cls: String(p.cls || ''), notes: String(p.notes || '') }; });
    c.showParty = !!c.showParty; c.showLoot = !!c.showLoot;
    return c;
  }

  // ---- Storage: cloud for friends, this browser otherwise ----
  var local = [];
  try { local = (JSON.parse(lsGet('ec-campaigns')) || []).map(normalize); } catch (e) { local = []; }
  function saveLocalAll() { lsSet('ec-campaigns', JSON.stringify(local)); }
  var cloud = [];
  function C() { return window.ECCloud && window.ECCloud.campaigns; }
  function cloudOK() { return !!(window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend() && C()); }
  function synced() { return !!(C() && (!C().synced || C().synced())); }
  function all() { return cloud.map(function (p) { return { where: 'cloud', p: p }; }).concat(local.map(function (p) { return { where: 'local', p: p }; })); }
  var listeners = [];
  function notify() { listeners.forEach(function (f) { try { f(); } catch (e) { console.warn(e); } }); }

  // ---- The campaign being edited ----
  var cur = null, curWhere = null, saveTimer = null, retryT = null;
  var base = 0, seq = 0, savedSeq = 0, saving = false, stat = ['', ''], statFns = [];
  function dirty() { return seq !== savedSeq; }
  function setStatus(t, cls) { stat = [t, cls || '']; statFns.forEach(function (f) { f(stat); }); }
  function idle() { return curWhere === 'cloud' ? 'Saved in the cloud' : 'Saved in this browser'; }
  function drafts() { try { return JSON.parse(lsGet('ec-camp-drafts')) || {}; } catch (e) { return {}; } }
  function setDraft(p, where, b) { var d = drafts(); d[p.id] = { where: where, base: b, camp: p, at: Date.now() }; lsSet('ec-camp-drafts', JSON.stringify(d)); }
  function clearDraft(id, upd) { var d = drafts(); if (d[id] && (upd == null || (d[id].camp.updated || 0) <= upd)) { delete d[id]; lsSet('ec-camp-drafts', JSON.stringify(d)); } }

  function persistNow() {
    clearTimeout(saveTimer); saveTimer = null; clearTimeout(retryT); retryT = null;
    if (!cur || !dirty()) return Promise.resolve();
    cur.updated = Math.max(Date.now(), base + 1);
    var snap = JSON.parse(JSON.stringify(cur)), where = curWhere, mySeq = seq;
    setDraft(snap, where, base);
    if (where !== 'cloud') {
      var i = local.findIndex(function (p) { return p.id === snap.id; });
      if (i < 0) local.unshift(snap); else local[i] = snap;
      saveLocalAll(); base = snap.updated; savedSeq = mySeq; clearDraft(snap.id, snap.updated);
      setStatus('Saved in this browser', 'ok'); notify();
      return Promise.resolve();
    }
    if (!cloudOK() || !synced()) { setStatus('Not in the cloud yet – waiting for login/connection (kept safe in this browser)', 'warn'); return Promise.resolve(); }
    if (saving) { saveTimer = setTimeout(persistNow, 700); return Promise.resolve(); }
    var fresh = cloud.filter(function (p) { return p.id === snap.id; })[0];
    if (fresh && (fresh.updated || 0) > base) {   // changed elsewhere: keep both
      var mine = snap; mine.id = newId(); mine.name = (mine.name || 'Untitled campaign') + ' (my changes ' + hhmm() + ')';
      clearDraft(cur.id); cur = JSON.parse(JSON.stringify(mine)); base = 0;
      alert('"' + (fresh.name || 'Untitled campaign') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes were saved as a separate campaign "' + mine.name + '". (Its sessions stay in the original campaign.)');
      snap = mine;
    }
    saving = true; base = snap.updated; setStatus('Saving …', '');
    return C().save(snap).then(function () {
      saving = false; if (seq === mySeq) savedSeq = mySeq;
      clearDraft(snap.id, snap.updated);
      if (dirty()) saveTimer = setTimeout(persistNow, 700); else setStatus('Saved in the cloud · ' + hhmm(), 'ok');
      notify();
    }).catch(function (e) {
      saving = false; setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
      retryT = setTimeout(persistNow, 15000);
    });
  }
  function schedule() { seq++; clearTimeout(saveTimer); saveTimer = setTimeout(persistNow, 900); }
  function pending() { return !!cur && dirty(); }
  window.addEventListener('pagehide', function () { if (pending()) persistNow(); });
  window.addEventListener('beforeunload', function (e) { if (!pending()) return; persistNow(); e.preventDefault(); e.returnValue = ''; });

  function edit(id) {
    if (pending()) persistNow();
    var x = all().filter(function (y) { return y.p.id === id; })[0];
    if (!x) { cur = null; return null; }
    cur = normalize(JSON.parse(JSON.stringify(x.p))); curWhere = x.where;
    base = cur.updated || 0; seq = savedSeq = 0; setStatus(idle(), '');
    return cur;
  }
  function create(name) {
    if (pending()) persistNow();
    cur = newCampaign(name); curWhere = cloudOK() ? 'cloud' : 'local'; base = 0; seq = 1; savedSeq = 0;
    persistNow(); notify();
    return cur;
  }
  function remove(id) {
    var x = all().filter(function (y) { return y.p.id === id; })[0]; if (!x) return Promise.resolve();
    clearDraft(id);
    if (cur && cur.id === id) { clearTimeout(saveTimer); saveTimer = null; cur = null; seq = savedSeq = 0; }
    if (x.where === 'cloud') return C().remove(id);
    local = local.filter(function (p) { return p.id !== id; }); saveLocalAll(); notify();
    return Promise.resolve();
  }
  function moveToCloud(id) {
    var x = local.filter(function (p) { return p.id === id; })[0]; if (!x) return Promise.resolve();
    var src = cur && cur.id === id ? cur : x;
    return C().save(src).then(function () {
      local = local.filter(function (p) { return p.id !== id; }); saveLocalAll();
      if (cur && cur.id === id) { curWhere = 'cloud'; base = src.updated || 0; savedSeq = seq; setStatus(idle(), 'ok'); }
      notify();
    });
  }
  // Import: always a new campaign (new id if it exists already)
  function importOne(c) {
    c = normalize(JSON.parse(JSON.stringify(c)));
    if (all().some(function (y) { return y.p.id === c.id; })) c.id = newId();
    c.updated = Date.now();
    if (cloudOK()) return C().save(c).then(function () { return { where: 'cloud', p: c }; });
    local.unshift(c); saveLocalAll(); notify();
    return Promise.resolve({ where: 'local', p: c });
  }

  // ---- Unsaved drafts from an earlier visit ----
  var restoring = false, again = false;
  function restoreDrafts() {
    if (restoring) { again = true; return; } restoring = true; again = false;
    var d = drafts();
    var jobs = Object.keys(d).map(function (id) {
      var x = d[id], p = normalize(x.camp);
      if (cur && cur.id === id && dirty()) return null;
      var isCloud = x.where === 'cloud';
      if (isCloud && !(cloudOK() && synced())) return null;
      var have = (isCloud ? cloud : local).filter(function (q) { return q.id === id; })[0], hu = have ? (have.updated || 0) : 0, du = p.updated || 0;
      if (have && du <= hu) { clearDraft(id); return null; }
      var b = x.base == null ? hu : x.base;
      if (have && hu > b) { p.id = newId(); p.name = (p.name || 'Untitled campaign') + ' (unsaved changes ' + new Date(x.at || du).toLocaleString() + ')'; }
      p.updated = Date.now();
      var done = isCloud ? C().save(p) : Promise.resolve((function () { var i = local.findIndex(function (q) { return q.id === p.id; }); if (i < 0) local.unshift(p); else local[i] = p; saveLocalAll(); })());
      return done.then(function () { clearDraft(id); if (cur && cur.id === p.id && !dirty()) { cur = JSON.parse(JSON.stringify(p)); base = p.updated; } return true; }).catch(function () { return null; });
    }).filter(Boolean);
    Promise.all(jobs).then(function (r) { restoring = false; if (r.some(Boolean)) notify(); if (again) restoreDrafts(); });
  }
  function hookCloud() {
    if (!C()) return;
    C().onChange(function (list) {
      cloud = list.map(normalize);
      var ok = synced() && cloudOK();
      if (cur && curWhere === 'cloud' && ok) {
        var fresh = cloud.filter(function (p) { return p.id === cur.id; })[0];
        if (fresh && (fresh.updated || 0) > base) {
          if (!dirty() && !saving) { cur = JSON.parse(JSON.stringify(fresh)); base = cur.updated || 0; setStatus(idle(), ''); window.dispatchEvent(new Event('ec-campaign-replaced')); }
          else if (!saving) persistNow();
        } else if (dirty() && !saving && !saveTimer) persistNow();
      }
      if (ok) restoreDrafts();
      notify();
    });
  }
  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });
  restoreDrafts();

  window.ECCampaigns = {
    list: all,
    find: function (id) { if (!id) return null; if (cur && cur.id === id) return { where: curWhere, p: cur }; return all().filter(function (y) { return y.p.id === id; })[0] || null; },
    onChange: function (fn) { listeners.push(fn); },
    onStatus: function (fn) { statFns.push(fn); },
    status: function () { return stat[0] ? stat : [idle(), '']; },
    edit: edit, create: create, remove: remove, moveToCloud: moveToCloud, importOne: importOne, normalize: normalize,
    current: function () { return cur; }, where: function () { return curWhere; },
    changed: schedule, persist: persistNow, pending: pending, cloudOK: cloudOK
  };
})();

// Campaigns: a campaign groups several session preps and holds what they share
// (people, locations, party, notes). Storage + safe saving; the pages are drawn by prep.js.
(function () {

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

  var listeners = [], statFns = [];
  function notify() { listeners.forEach(function (f) { try { f(); } catch (e) { console.warn(e); } }); }

  // ---- Storage (cloud for friends, this browser otherwise) + the campaign being edited ----
  var cur = null, curWhere = null;
  var S = ECStore.create({
    key: 'ec-campaigns', draftKey: 'ec-camp-drafts', field: 'camp', titleKey: 'name', untitled: 'Untitled campaign',
    cloud: function () { return window.ECCloud && window.ECCloud.campaigns; },
    normalize: normalize,
    getCur: function () { return cur; }, setCur: function (c) { cur = c; },
    getWhere: function () { return curWhere; }, setWhere: function (w) { curWhere = w; },
    onStatus: function (stat) { statFns.forEach(function (f) { f(stat); }); },
    onSaved: function () { notify(); },
    onConflict: function (fresh, mine) {
      notify();
      ecAlert('"' + (fresh.name || 'Untitled campaign') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes were saved as a separate campaign "' + mine.name + '". (Its sessions stay in the original campaign.)');
    },
    onReplaced: function () { window.dispatchEvent(new Event('ec-campaign-replaced')); },
    onRestored: function () { notify(); },
    onAccount: function () { curWhere = null; notify(); },
    onChange: function () { notify(); }
  });
  function all() { return S.all(); }

  function edit(id) {
    if (S.pending()) S.persist();
    var x = all().filter(function (y) { return y.p.id === id; })[0];
    if (!x) { cur = null; return null; }
    cur = normalize(JSON.parse(JSON.stringify(x.p))); curWhere = x.where;
    S.opened();
    return cur;
  }
  function create(name) {
    if (S.pending()) S.persist();
    cur = newCampaign(name); curWhere = S.cloudOK() ? 'cloud' : 'local';
    S.startUnsaved(); notify();   // saved with the first change
    return cur;
  }
  function remove(id) {
    var x = all().filter(function (y) { return y.p.id === id; })[0]; if (!x) return Promise.resolve();
    S.clearDraft(id);
    if (cur && cur.id === id) { S.closed(); cur = null; }
    if (x.where === 'cloud') return window.ECCloud.campaigns.remove(id);
    var ok = S.removeLocal(id); notify();
    if (!ok) return Promise.reject(new Error('Could not save in this browser: its storage is full or blocked.'));
    return Promise.resolve();
  }
  // Undo of a deletion: the campaign comes back where it was (see store.js restore)
  function restore(x) { return S.restore(x.p, x.where, x.uid).then(function () { notify(); }); }
  function entry(id) {   // a copy of a saved campaign with where it is stored (for the undo)
    var x = all().filter(function (y) { return y.p.id === id; })[0];
    return x ? { p: JSON.parse(JSON.stringify(x.p)), where: x.where, uid: window.ECCloud && window.ECCloud.uid ? window.ECCloud.uid() : null } : null;
  }
  function moveToCloud(id) {
    var x = S.local().filter(function (p) { return p.id === id; })[0]; if (!x) return Promise.resolve();
    return S.moveToCloud(x).then(function () { notify(); });
  }
  // Import: always a new campaign (new id if it exists already)
  function importOne(c) {
    c = normalize(JSON.parse(JSON.stringify(c)));
    if (all().some(function (y) { return y.p.id === c.id; })) c.id = newId();
    c.updated = Date.now();
    if (S.cloudOK()) return S.put(c, 'cloud').then(function () { return { where: 'cloud', p: c }; });
    if (!S.addLocal([c])) return Promise.reject(new Error('Could not save in this browser: its storage is full or blocked.'));
    notify();
    return Promise.resolve({ where: 'local', p: c });
  }
  S.start();

  window.ECCampaigns = {
    list: all,
    find: function (id) { if (!id) return null; if (cur && cur.id === id) return { where: curWhere, p: cur }; return all().filter(function (y) { return y.p.id === id; })[0] || null; },
    onChange: function (fn) { listeners.push(fn); },
    onStatus: function (fn) { statFns.push(fn); },
    status: S.status,
    edit: edit, create: create, remove: remove, restore: restore, entry: entry, moveToCloud: moveToCloud, importOne: importOne, normalize: normalize,
    current: function () { return cur; }, where: function () { return curWhere; },
    changed: S.changed, persist: S.persist, pending: S.pending, cloudOK: S.cloudOK
  };
})();

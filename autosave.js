// Drafts kept by older versions of the builder (key ec-draft): offer to restore them.
// Saving itself is always automatic (store.js): everything is saved shortly after every change.
(function () {
  var DKEY = 'ec-draft';
  window.AutoSave = { enabled: function () { return true; } };   // kept for older code paths

  // ---- A draft from an older version of the builder: offer to restore it ----
  var draft = null;
  try { draft = JSON.parse(lsGet(DKEY)); } catch (e) { draft = null; }
  if (draft && draft.data && draft.data.format === 'EncounterCreatorStatBlock') {
    var bar = document.createElement('div');
    bar.className = 'draftbar';
    bar.innerHTML = '<span>Unsaved monster <b></b> from ' + new Date(draft.time).toLocaleString() + ' found.</span> <button type="button" class="r">Restore</button><button type="button" class="ghost d">Discard</button>';
    bar.querySelector('b').textContent = '"' + (draft.data.basic.name || 'Unnamed') + '"';
    document.querySelector('.leftcol').prepend(bar);
    bar.querySelector('.r').onclick = function () {
      window.importJSONData(draft.data).then(function (ok) {
        if (ok === false) return;
        if (window.Monsters) window.Monsters.saveCurrent();   // now it is in the list
        lsSet(DKEY, ''); bar.remove();
      });
    };
    bar.querySelector('.d').onclick = function () { lsSet(DKEY, ''); bar.remove(); };
  }
})();

// Auto-save setting (menu) + drafts kept by older versions of the builder.
// Saving itself is done by monsters.js (store.js): with Auto-save on, the monster is saved shortly
// after every change; with Auto-save off only with the "Save" button.
(function () {
  var KEY = 'ec-autosave', DKEY = 'ec-draft';
  var enabled = lsGet(KEY) !== '0';
  window.AutoSave = { enabled: function () { return enabled; } };

  // ---- Switch in the menu ----
  var head = document.getElementById('settingsSlot') || document.querySelector('header');
  var sw = document.createElement('label');
  sw.className = 'autosw';
  sw.title = 'Saves the monster shortly after every change – to the cloud (friends) or in this browser. When off, use the "Save" button.';
  sw.innerHTML = '<input type="checkbox" id="autoSave"> Auto-save <span class="hint">saves the monster shortly after every change</span>';
  head.appendChild(sw);
  var cb = sw.querySelector('input');
  cb.checked = enabled;
  cb.addEventListener('change', function () {
    enabled = cb.checked; lsSet(KEY, enabled ? '1' : '0');
    window.dispatchEvent(new Event('ec-autosave'));
  });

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

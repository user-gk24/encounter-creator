// Auto-save: protects unsaved work.
// 1) While editing, a draft is kept in this browser (survives closing the tab, browser or PC crash).
// 2) When switching monsters (load / import / new), the current one is saved:
//    friends -> to the cloud (cloud.js), everyone else -> exported as a JSON file.
(function () {
  var KEY = 'ec-autosave', DKEY = 'ec-draft';
  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  var enabled = ls(KEY) !== '0';
  var holdDraft = false;   // true while the "restore last draft?" bar is shown: keep that draft until Restore or Discard
  var h = function (d) { return JSON.stringify(d); };
  var emptyHash = h(collectJSON()), cleanHash = emptyHash;

  function isDirty(d) { var x = h(d || collectJSON()); return x !== cleanHash && x !== emptyHash; }
  function named(d) { return !!(d.basic.name || '').trim(); }
  function dropDraft() { if (!holdDraft) ls(DKEY, null); }   // the held draft stays until Restore / Discard
  function markClean(d) { cleanHash = h(d || collectJSON()); dropDraft(); }

  function saveDraft() {
    if (!enabled || holdDraft) return;
    var d = collectJSON();
    if (!isDirty(d)) return;
    if (!lsSet(DKEY, JSON.stringify({ data: d, time: Date.now(), cloudId: window.__cloudCurrentId || null })) && typeof status === 'function')
      status('The draft could not be kept in this browser (storage full or blocked) – export the monster to be safe.');
  }
  var timer;
  function schedule() { clearTimeout(timer); timer = setTimeout(saveDraft, 800); }
  document.getElementById('f').addEventListener('input', schedule);
  document.getElementById('f').addEventListener('change', schedule);
  window.addEventListener('pagehide', saveDraft);
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveDraft(); });

  function autoExport(d) {
    var name = fileSlug(d.basic.name, 'monster') + '.json';
    var blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    var fallback = function () { return saveBlob(null, blob, name); };
    // Into the results folder if it is already allowed, otherwise a normal download
    if (window.FS_OK && typeof loadDirHandle === 'function') {
      loadDirHandle().then(function (dir) {
        if (!dir) return fallback();
        return dir.queryPermission({ mode: 'readwrite' }).then(function (p) { return p === 'granted' ? saveBlob(dir, blob, name) : fallback(); });
      }).catch(fallback);
    } else fallback();
    if (typeof status === 'function') status('Auto-exported ' + name);
  }

  // ---- Popup: unnamed monster -> ask for a name before switching ----
  var dlg = document.createElement('dialog');
  dlg.className = 'cdialog namedlg';
  dlg.innerHTML = '<form method="dialog"><p><b>This monster has no name yet.</b><br>Give it a name so it can be saved before you switch.</p>'
    + '<input class="nm" placeholder="Monster name" aria-label="Monster name" autocomplete="off">'
    + '<div class="btns"><button value="save" class="sv">Save &amp; continue</button><button value="discard" class="ghost">Discard changes</button><button value="cancel" class="ghost">Cancel</button></div></form>';
  document.body.appendChild(dlg);
  var nm = dlg.querySelector('.nm'), svb = dlg.querySelector('.sv');
  nm.addEventListener('input', function () { svb.disabled = !nm.value.trim(); });
  function askName() {
    return new Promise(function (res) {
      if (!dlg.showModal) {   // very old browsers
        var n = prompt('This monster has no name yet. Enter a name to save it (Cancel = keep editing):');
        return res(n && n.trim() ? { action: 'save', name: n.trim() } : { action: 'cancel' });
      }
      nm.value = ''; svb.disabled = true; dlg.returnValue = 'cancel';
      dlg.onclose = function () {
        var a = dlg.returnValue || 'cancel';
        if (a === 'save' && !nm.value.trim()) a = 'cancel';
        res({ action: a, name: nm.value.trim() });
      };
      dlg.showModal(); nm.focus();
    });
  }

  // Called right before the form is replaced by another monster.
  // Resolves to false if the user cancels (then nothing is switched).
  async function beforeSwitch() {
    if (!enabled) return true;
    var d = collectJSON();
    if (!isDirty(d)) return true;
    if (!named(d)) {
      var r = await askName();
      if (r.action === 'cancel') return false;
      if (r.action === 'discard') { dropDraft(); return true; }
      document.getElementById('name').value = r.name;
      render();
      d = collectJSON();
    }
    if (window.cloudAutoSave && window.cloudAutoSave(d)) { dropDraft(); return true; }
    autoExport(d);
    dropDraft();
    return true;
  }

  // Every way of loading a monster goes through importJSONData.
  // Returns a promise: true = loaded, false = cancelled by the user.
  var origImport = window.importJSONData;
  window.importJSONData = async function (obj) {
    if (!obj || obj.format !== 'EncounterCreatorStatBlock' || !obj.basic || !obj.abilities || !obj.details || !obj.sections)
      throw new Error('Unrecognized JSON stat block format.');
    if (!(await beforeSwitch())) return false;
    origImport(obj);
    markClean();
    return true;
  };

  window.AutoSave = {
    enabled: function () { return enabled; },
    isDirty: isDirty, markClean: markClean, beforeSwitch: beforeSwitch
  };

  // ---- Switch in the header ----
  var head = document.getElementById('settingsSlot') || document.querySelector('header');
  var sw = document.createElement('label');
  sw.className = 'autosw';
  sw.title = 'Keeps a draft in this browser (crash protection). When you switch monsters, the current one is saved to the cloud (friends) or exported as a JSON file.';
  sw.innerHTML = '<input type="checkbox" id="autoSave"> Auto-save <span class="hint">crash protection + save when switching monsters</span>';
  head.appendChild(sw);
  var cb = sw.querySelector('input');
  cb.checked = enabled;
  cb.addEventListener('change', function () {
    enabled = cb.checked; ls(KEY, enabled ? '1' : '0');
    if (!enabled) ls(DKEY, null); else saveDraft();
  });

  // ---- Offer to restore a draft from last time ----
  var raw = ls(DKEY), draft = null;
  try { draft = raw && JSON.parse(raw); } catch (e) { draft = null; }
  if (enabled && draft && draft.data && draft.data.format === 'EncounterCreatorStatBlock') {
    holdDraft = true;
    var bar = document.createElement('div');
    bar.className = 'draftbar';
    var when = new Date(draft.time).toLocaleString();
    bar.innerHTML = '<span>Unsaved monster <b></b> from ' + when + ' found.</span> <button type="button" class="r">Restore</button><button type="button" class="ghost d">Discard</button>';
    bar.querySelector('b').textContent = '"' + (draft.data.basic.name || 'Unnamed') + '"';
    document.querySelector('.leftcol').prepend(bar);
    bar.querySelector('.r').onclick = function () {
      // Something was typed meanwhile: ask before replacing it
      if (isDirty() && !confirm('Replace what you typed in the form with the unsaved monster "' + (draft.data.basic.name || 'Unnamed') + '"?')) return;
      holdDraft = false;
      origImport(draft.data);               // restore without auto-saving the empty form
      cleanHash = emptyHash;                 // restored work still counts as unsaved
      window.dispatchEvent(new CustomEvent('ec-draft-restored', { detail: { cloudId: draft.cloudId, name: draft.data.basic.name } }));
      bar.remove();
    };
    bar.querySelector('.d').onclick = function () { holdDraft = false; ls(DKEY, null); bar.remove(); saveDraft(); };
  }
})();

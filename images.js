// Images for session preps.
// Pictures are shrunk to max 2400 px and stored either in this browser (IndexedDB)
// or – for friends – in the cloud database, split into small pieces (Firestore docs are max 1 MB).
(function () {
  var MAXD = 2400, QUALITY = 0.85;
  var cache = new Map();   // id -> {d, w, h}
  function newId() { return 'img' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  // ---- This browser: IndexedDB (localStorage would be far too small) ----
  var dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (res, rej) {
      var r = indexedDB.open('ec-images', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('img'); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function idb(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('img', mode), r = fn(tx.objectStore('img'));
        tx.oncomplete = function () { res(r && r.result); };
        tx.onerror = function () { rej(tx.error); };
      });
    });
  }
  var local = {
    put: function (id, rec) { return idb('readwrite', function (st) { return st.put(rec, id); }); },
    get: function (id) { return idb('readonly', function (st) { return st.get(id); }); },
    remove: function (id) { return idb('readwrite', function (st) { return st.delete(id); }); }
  };
  function cloudRead() { return window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.images; }
  function cloudWrite() { return cloudRead() && window.ECCloud.isFriend && window.ECCloud.isFriend(); }

  // ---- Reading a file: shrink + compress ----
  function fromFile(file) {
    return new Promise(function (res, rej) {
      if (!file || !/^image\//.test(file.type)) return rej(new Error((file && file.name || 'File') + ' is not an image.'));
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = Math.min(1, MAXD / Math.max(im.naturalWidth, im.naturalHeight));
        var w = Math.max(1, Math.round(im.naturalWidth * s)), h = Math.max(1, Math.round(im.naturalHeight * s));
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        var d = c.toDataURL('image/webp', QUALITY);
        if (d.indexOf('data:image/webp') !== 0) d = c.toDataURL('image/jpeg', QUALITY);   // Safari has no WebP encoder
        res({ d: d, w: w, h: h });
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Could not read ' + file.name + '.')); };
      im.src = url;
    });
  }

  // where: 'cloud' (friends) or 'local'
  function putWithId(id, rec, where) {
    cache.set(id, rec);
    var r = { d: rec.d, w: rec.w, h: rec.h, created: Date.now() };
    if (where === 'cloud' && cloudWrite()) return window.ECCloud.images.put(id, r).then(function () { return id; });
    return local.put(id, r).then(function () { return id; });
  }
  function put(rec, where) { return putWithId(newId(), rec, where); }
  function get(id) {
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    return local.get(id).catch(function () { return null; }).then(function (r) {
      if (r) return r;
      return cloudRead() ? window.ECCloud.images.get(id).catch(function () { return null; }) : null;
    }).then(function (r) { if (r) cache.set(id, r); return r || null; });
  }
  function remove(id) {
    cache.delete(id);
    var a = local.remove(id).catch(function () {});
    var b = cloudWrite() ? window.ECCloud.images.remove(id).catch(function () {}) : null;
    return Promise.all([a, b]);
  }
  // Make sure an image is in the cloud (when a prep moves from this browser to the cloud)
  function toCloud(id) { return get(id).then(function (r) { if (r && cloudWrite()) return window.ECCloud.images.put(id, r); }); }

  window.ECImages = { fromFile: fromFile, put: put, putWithId: putWithId, get: get, remove: remove, toCloud: toCloud };

  // ---- Lightbox: big view with zoom (wheel / buttons / double-click) and drag to move ----
  var box = document.createElement('div'); box.className = 'lbox'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Image');
  box.innerHTML = '<div class="lstage"><img alt=""></div><div class="lbar"><span class="lcap"></span>'
    + '<button type="button" class="ghost lz" data-z="-1" aria-label="Zoom out">−</button><button type="button" class="ghost lfit">Fit</button>'
    + '<button type="button" class="ghost lz" data-z="1" aria-label="Zoom in">+</button><button type="button" class="ghost l1">100%</button>'
    + '<button type="button" class="lclose" aria-label="Close">✕</button></div>';
  document.body.appendChild(box);
  var stage = box.querySelector('.lstage'), img = box.querySelector('img'), z = 1, tx = 0, ty = 0, fitZ = 1;
  function apply() { img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')'; }
  function fit() {
    var sw = stage.clientWidth, sh = stage.clientHeight, iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
    fitZ = Math.min(sw / iw, sh / ih, 1); z = fitZ; tx = (sw - iw * z) / 2; ty = (sh - ih * z) / 2; apply();
  }
  function zoomAt(f, cx, cy) {
    var nz = Math.min(8, Math.max(fitZ * 0.5, z * f));
    tx = cx - (cx - tx) * (nz / z); ty = cy - (cy - ty) * (nz / z); z = nz; apply();
  }
  function open(id, caption) {
    box.hidden = false; document.body.classList.add('lbox-open');
    box.querySelector('.lcap').textContent = caption || '';
    img.removeAttribute('src');
    get(id).then(function (r) { if (!r) { box.querySelector('.lcap').textContent = 'Image not found.'; return; } img.onload = fit; img.src = r.d; });
    box.querySelector('.lclose').focus();
  }
  function close() { box.hidden = true; document.body.classList.remove('lbox-open'); }
  box.querySelector('.lclose').onclick = close;
  box.querySelector('.lfit').onclick = fit;
  box.querySelector('.l1').onclick = function () { zoomAt(1 / z, stage.clientWidth / 2, stage.clientHeight / 2); };
  [].forEach.call(box.querySelectorAll('.lz'), function (b) { b.onclick = function () { zoomAt(b.dataset.z === '1' ? 1.25 : 0.8, stage.clientWidth / 2, stage.clientHeight / 2); }; });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); var r = stage.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  stage.addEventListener('dblclick', function (e) { var r = stage.getBoundingClientRect(); if (z > fitZ * 1.05) fit(); else zoomAt(2.5, e.clientX - r.left, e.clientY - r.top); });
  stage.addEventListener('pointerdown', function (e) {
    e.preventDefault(); stage.setPointerCapture(e.pointerId); stage.classList.add('drag');
    var x0 = e.clientX, y0 = e.clientY, tx0 = tx, ty0 = ty;
    function mv(ev) { tx = tx0 + ev.clientX - x0; ty = ty0 + ev.clientY - y0; apply(); }
    function up() { stage.removeEventListener('pointermove', mv); stage.removeEventListener('pointerup', up); stage.classList.remove('drag'); }
    stage.addEventListener('pointermove', mv); stage.addEventListener('pointerup', up);
  });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === '+' || e.key === '=') zoomAt(1.25, stage.clientWidth / 2, stage.clientHeight / 2);
    if (e.key === '-') zoomAt(0.8, stage.clientWidth / 2, stage.clientHeight / 2);
  });
  window.addEventListener('resize', function () { if (!box.hidden) fit(); });
  window.ECImages.open = open;
})();

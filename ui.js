// Menu (hamburger), tabs, split screen and the collapsible monster list.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var TABS = ['builder', 'viewer', 'friends'];
  var HINTS = {
    builder: 'Fill in the form and the stat block updates as you type.',
    viewer: 'Show several stat blocks at once.',
    friends: 'Approve who may save monsters.'
  };
  var body = document.body, ws = $('ws');
  var panes = { builder: $('view-builder'), viewer: $('view-viewer'), friends: $('view-friends') };
  var split = lsGet('ec-split') === '1', swap = lsGet('ec-swap') === '1';
  var fromHash = location.hash.slice(1);
  var tab = TABS.indexOf(fromHash) > -1 ? fromHash : (TABS.indexOf(lsGet('ec-tab')) > -1 ? lsGet('ec-tab') : 'builder');
  var wide = window.matchMedia('(min-width: 900px)');

  function apply() {
    var sp = split && wide.matches && tab !== 'friends';
    body.classList.toggle('split', sp);
    ws.classList.toggle('swap', sp && swap);
    panes.builder.hidden = !(tab === 'builder' || sp);
    panes.viewer.hidden = !(tab === 'viewer' || sp);
    panes.friends.hidden = tab !== 'friends';
    $('divider').hidden = !sp;
    [].forEach.call(document.querySelectorAll('.navitem'), function (b) {
      var t = b.dataset.tab, on = t === tab || (sp && (t === 'builder' || t === 'viewer'));
      b.classList.toggle('active', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    });
    body.dataset.tab = sp ? 'split' : tab;
    $('tabHint').textContent = sp ? 'Build on one side, view other stat blocks on the other.' : HINTS[tab];
    $('splitToggle').checked = split;
    $('splitToggle').disabled = !wide.matches;
    $('splitNote').hidden = wide.matches;
    $('swapToggle').checked = swap;
    $('swapToggle').disabled = !split || !wide.matches;
  }
  function show(t) {
    if (TABS.indexOf(t) < 0) t = 'builder';
    tab = t; lsSet('ec-tab', t);
    if (location.hash !== '#' + t) history.replaceState(null, '', location.pathname + location.search + '#' + t);
    apply(); closeDrawer();
  }
  window.UI = { show: show, tab: function () { return tab; } };

  // ---- Drawer ----
  var drawer = $('drawer'), back = $('drawerBack'), menuBtn = $('menuBtn');
  function openDrawer() {
    drawer.classList.add('open'); back.hidden = false; body.classList.add('menu-open');
    drawer.setAttribute('aria-hidden', 'false'); menuBtn.setAttribute('aria-expanded', 'true');
    var a = drawer.querySelector('.navitem.active') || drawer.querySelector('.navitem'); if (a) a.focus();
  }
  function closeDrawer() {
    if (!drawer.classList.contains('open')) return;
    drawer.classList.remove('open'); back.hidden = true; body.classList.remove('menu-open');
    drawer.setAttribute('aria-hidden', 'true'); menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.onclick = function () { drawer.classList.contains('open') ? closeDrawer() : openDrawer(); };
  back.onclick = closeDrawer; $('drawerClose').onclick = closeDrawer;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
  [].forEach.call(document.querySelectorAll('.navitem'), function (b) { b.onclick = function () { show(b.dataset.tab); }; });
  window.addEventListener('hashchange', function () { var t = location.hash.slice(1); if (TABS.indexOf(t) > -1 && t !== tab) show(t); });

  // ---- Split screen ----
  $('splitToggle').onchange = function () { split = this.checked; lsSet('ec-split', split ? '1' : '0'); if (split && tab === 'friends') tab = 'builder'; apply(); };
  $('swapToggle').onchange = function () { swap = this.checked; lsSet('ec-swap', swap ? '1' : '0'); apply(); };
  if (wide.addEventListener) wide.addEventListener('change', apply);
  var pct = Number(lsGet('ec-split-pct')) || 55;
  function setPct(p) { pct = Math.min(80, Math.max(20, p)); ws.style.setProperty('--split', pct + '%'); }
  setPct(pct);
  var div = $('divider');
  div.addEventListener('pointerdown', function (e) {
    e.preventDefault(); div.setPointerCapture(e.pointerId); body.classList.add('dragging');
    function mv(ev) {
      var r = ws.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 100;
      setPct(ws.classList.contains('swap') ? 100 - x : x);
    }
    function up() { div.removeEventListener('pointermove', mv); div.removeEventListener('pointerup', up); body.classList.remove('dragging'); lsSet('ec-split-pct', String(Math.round(pct))); }
    div.addEventListener('pointermove', mv); div.addEventListener('pointerup', up);
  });
  div.addEventListener('dblclick', function () { setPct(55); lsSet('ec-split-pct', '55'); });
  div.addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0;
    if (!d) return; e.preventDefault(); setPct(pct + (ws.classList.contains('swap') ? -d : d)); lsSet('ec-split-pct', String(Math.round(pct)));
  });

  // ---- Collapsible monster list (builder) ----
  var wrap = $('cloudListWrap'), tg = $('listToggle'), collapsed = lsGet('ec-list-collapsed') === '1';
  function updList() {
    var n = $('cloudList').querySelectorAll('li:not(.empty)').length;
    wrap.hidden = collapsed;
    tg.textContent = (collapsed ? 'Show list' : 'Hide list') + (n ? ' (' + n + ')' : '') + (collapsed ? ' ▾' : ' ▴');
    tg.setAttribute('aria-expanded', String(!collapsed));
  }
  tg.onclick = function () { collapsed = !collapsed; lsSet('ec-list-collapsed', collapsed ? '1' : '0'); updList(); };
  new MutationObserver(updList).observe($('cloudList'), { childList: true });
  updList();

  // ---- Stat block style (2024 / 2014) ----
  var ss = $('styleSel');
  ss.value = window.sbStyle === '2014' ? '2014' : '2024';
  ss.onchange = function () {
    window.sbStyle = ss.value; lsSet('ec-style', ss.value);
    if (typeof render === 'function') render();
    if (window.Viewer) window.Viewer.redraw();
  };

  // ---- "SRD" filter shared by the builder list and the viewer list ----
  window.showSrd = lsGet('ec-show-srd') !== '0';
  [].forEach.call(document.querySelectorAll('.showSrd'), function (cb) {
    cb.checked = window.showSrd;
    cb.onchange = function () {
      window.showSrd = cb.checked; lsSet('ec-show-srd', cb.checked ? '1' : '0');
      [].forEach.call(document.querySelectorAll('.showSrd'), function (o) { o.checked = cb.checked; });
      window.dispatchEvent(new Event('ec-srd-filter'));
    };
  });

  apply();
})();

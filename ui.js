// Menu (hamburger), tabs, split screen and the collapsible monster list.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var TABS = ['builder', 'viewer', 'prep', 'items', 'friends'], SPLIT = ['builder', 'viewer', 'prep', 'items'];
  var NAMES = { builder: 'Builder', viewer: 'Viewer', prep: 'Session Prep', items: 'Magic Items', friends: 'Friends' };
  var HINTS = {
    builder: 'Build monsters – the stat block updates as you type. Everything saves by itself.',
    viewer: 'Show several monsters and magic items side by side.',
    prep: 'Plan sessions and campaigns: scenes, encounters, riddles, people, places and loot.',
    items: 'Create magic items in the 2024 style.',
    friends: 'Approve who may save in the cloud.'
  };
  var body = document.body, ws = $('ws');
  var panes = { builder: $('view-builder'), viewer: $('view-viewer'), prep: $('view-prep'), items: $('view-items'), friends: $('view-friends') };
  var split = lsGet('ec-split') === '1';
  // Which two views are shown side by side
  var L = SPLIT.indexOf(lsGet('ec-split-left')) > -1 ? lsGet('ec-split-left') : (lsGet('ec-swap') === '1' ? 'viewer' : 'builder');
  var R = SPLIT.indexOf(lsGet('ec-split-right')) > -1 ? lsGet('ec-split-right') : (L === 'viewer' ? 'builder' : 'viewer');
  if (L === R) R = SPLIT.filter(function (x) { return x !== L; })[0];
  var fromHash = location.hash.slice(1);
  var tab = TABS.indexOf(fromHash) > -1 ? fromHash : (TABS.indexOf(lsGet('ec-tab')) > -1 ? lsGet('ec-tab') : 'builder');
  var wide = window.matchMedia('(min-width: 900px)');
  function setSides(l, r) { L = l; R = r; lsSet('ec-split-left', L); lsSet('ec-split-right', R); }

  function apply() {
    var sp = split && wide.matches && tab !== 'friends';
    body.classList.toggle('split', sp);
    Object.keys(panes).forEach(function (k) {
      var p = panes[k], vis = sp ? (k === L || k === R) : k === tab;
      p.hidden = !vis;
      p.classList.toggle('pane-left', sp && k === L);
      p.classList.toggle('pane-right', sp && k === R);
      p.style.order = sp ? (k === L ? '0' : '2') : '';
    });
    $('divider').hidden = !sp;
    [].forEach.call(document.querySelectorAll('.navitem'), function (b) {
      var t = b.dataset.tab, on = sp ? (t === L || t === R) : t === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-current', on ? 'page' : 'false');
    });
    body.dataset.tab = sp ? 'split' : tab;
    $('tabHint').textContent = sp ? NAMES[L] + ' and ' + NAMES[R] + ' side by side.' : HINTS[tab];
    // current section in the header and in the browser tab
    var sec = sp ? NAMES[L] + ' + ' + NAMES[R] : NAMES[tab];
    $('secName').textContent = '· ' + sec; document.title = sec + ' – Encounter Creator';
    $('splitToggle').checked = split;
    $('splitToggle').disabled = !wide.matches;
    $('splitNote').hidden = wide.matches;
    $('splitLeft').value = L; $('splitRight').value = R;
    $('splitLeft').disabled = $('splitRight').disabled = !split || !wide.matches;
    window.dispatchEvent(new Event('ec-layout'));
  }
  // Show a view. In split screen it replaces the other side (not the one it was opened from).
  // fromHistory: called by the browser's Back / Forward (don't add a new history entry)
  function show(t, from, fromHistory) {
    if (TABS.indexOf(t) < 0) t = 'builder';
    if (split && wide.matches && t !== 'friends' && t !== L && t !== R) {
      if (from === R) setSides(t, R); else setSides(L, t);
    }
    tab = t; lsSet('ec-tab', t);
    if (location.hash !== '#' + t) history[fromHistory ? 'replaceState' : 'pushState'](null, '', location.pathname + location.search + '#' + t);
    apply(); closeDrawer();
  }
  function visible(t) { return !panes[t].hidden; }
  // ---- Printing (Ctrl+P and the Print buttons) ----
  // Prints the sections that are shown (both in split screen), or only the one whose Print button was used.
  var printing = null;
  function setPrint(list) { if (list) body.setAttribute('data-print', list.join(' ')); else body.removeAttribute('data-print'); }
  window.addEventListener('beforeprint', function () {
    if (!printing) printing = TABS.filter(function (t) { return t !== 'friends' && !panes[t].hidden; });
    setPrint(printing);
    window.dispatchEvent(new CustomEvent('ec-print', { detail: printing }));
  });
  function afterPrint() {
    if (!printing) return;
    var was = printing; printing = null; setPrint(null);
    window.dispatchEvent(new CustomEvent('ec-afterprint', { detail: was }));
  }
  window.addEventListener('afterprint', afterPrint);
  function print(t) {
    printing = [t]; setPrint(printing);
    window.print();
    if (!('onafterprint' in window)) setTimeout(afterPrint, 1000);
  }
  // ---- Read-only view of a shared magic item or session prep (link with ?share=…) ----
  window.ECShowShared = function (kind, entry, imgs) {
    var ov = document.createElement('section'); ov.className = 'shared'; ov.setAttribute('aria-label', 'Shared ' + (kind === 'item' ? 'magic item' : 'session prep'));
    var head = document.createElement('div'); head.className = 'shead';
    var t = document.createElement('b'); t.textContent = 'Shared ' + (kind === 'item' ? 'magic item' : 'session prep') + ' – read only'; head.appendChild(t);
    var x = document.createElement('button'); x.type = 'button'; x.className = 'ghost'; x.textContent = 'Close'; x.onclick = function () { ov.remove(); body.classList.remove('has-shared'); };
    head.appendChild(x); ov.appendChild(head);
    if (kind === 'item' && window.MagicItems) { var d = document.createElement('div'); d.className = 'sb mi'; d.innerHTML = MagicItems.html(entry); ov.appendChild(d); }
    else if (window.Prep) ov.appendChild(Prep.sharedView(entry, imgs || {}));
    document.body.appendChild(ov); body.classList.add('has-shared');
  };
  // ---- Phones: switch between the form and the preview (builder, magic items) ----
  document.addEventListener('click', function (e) {
    var b = e.target.closest('.fpswitch button'); if (!b) return;
    var pane = b.closest('.pane'); pane.dataset.fp = b.dataset.v;
    [].forEach.call(b.parentNode.querySelectorAll('button'), function (x) { x.className = x === b ? 'on' : 'ghost'; });
  });
  window.UI = { show: show, tab: function () { return tab; }, visible: visible, print: print };

  // ---- The header stays at the top: sticky parts below it start under it ----
  var hdr = document.querySelector('header.top');
  function setHH() { document.documentElement.style.setProperty('--hh', (body.classList.contains('split') ? 0 : hdr.offsetHeight) + 'px'); }
  window.addEventListener('ec-layout', setHH);
  if (window.ResizeObserver) new ResizeObserver(setHH).observe(hdr); else window.addEventListener('resize', setHH);
  setHH();

  // ---- Colours: like the computer (default), light or dark ----
  var ts = $('themeSel');
  if (ts) {
    ts.value = lsGet('ec-theme') === 'light' || lsGet('ec-theme') === 'dark' ? lsGet('ec-theme') : '';
    ts.onchange = function () {
      lsSet('ec-theme', ts.value);
      if (ts.value) document.documentElement.setAttribute('data-theme', ts.value); else document.documentElement.removeAttribute('data-theme');
    };
  }

  // ---- "Only in this browser" after logging in (friends) + offline ----
  var nudge = $('cloudNudge'), off = $('offlineChip');
  function nudgeKey() { return 'ec-nudge-later:' + (window.ECCloud && ECCloud.uid ? ECCloud.uid() : ''); }
  function checkNudge() {
    var l = window.ECStore ? ECStore.localOnly() : [], total = l.reduce(function (a, x) { return a + x.n; }, 0);
    if (!total || lsGet(nudgeKey()) === String(total)) { nudge.hidden = true; return; }   // "Later": again only when there is more
    nudge.innerHTML = '';
    var t = el('span', 'nudgetext'); nudge.appendChild(t);
    t.textContent = 'Only in this browser: ' + l.map(function (x) { return x.n + ' ' + (x.n === 1 ? x.one : x.many); }).join(', ')
      + '. Move ' + (total === 1 ? 'it' : 'them') + ' to the cloud to have ' + (total === 1 ? 'it' : 'them') + ' on every device.';
    var mv = btn('Move all to the cloud', 'Moves everything from this browser into your cloud', function () {
      mv.disabled = true; later.disabled = true;
      ECStore.moveAllToCloud(function (d, n) { t.textContent = 'Moving to the cloud … ' + d + ' / ' + n; })
        .then(function (n) { t.textContent = 'Done – ' + n + ' moved to the cloud.'; mv.remove(); later.textContent = 'OK'; later.disabled = false; later.onclick = function () { nudge.hidden = true; }; },
          function (e) { t.textContent = 'Moving failed: ' + e.message + ' – what was moved is in the cloud, the rest is still here.'; mv.disabled = false; later.disabled = false; });
    }, '');
    var later = btn('Later', 'Hide this until there is more', function () { lsSet(nudgeKey(), String(total)); nudge.hidden = true; }, 'ghost');
    nudge.appendChild(mv); nudge.appendChild(later); nudge.hidden = false;
  }
  var nudgeT = null;
  window.addEventListener('ec-user', function (e) {
    clearInterval(nudgeT); nudge.hidden = true;
    if (!e.detail) return;
    var tries = 0;   // wait until the cloud lists are there (and the friend check is done)
    nudgeT = setInterval(function () {
      tries++;
      if ((window.ECStore && ECStore.localOnly().length) || tries > 30) { clearInterval(nudgeT); checkNudge(); }
    }, 500);
  });
  function online() {
    var o = navigator.onLine !== false; off.hidden = o;
    document.body.classList.toggle('offline', !o);
  }
  window.addEventListener('online', online); window.addEventListener('offline', online); online();

  // ---- Search everything (🔍 in the header, Ctrl+K): grouped results, the chosen one opens ----
  var sdlg = null, sHits = [], sAct = 0;
  function fold(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function searchAll(q) {
    var f = fold(q).trim(), groups = [];
    if (!f) return groups;
    function hit(t) { return fold(t).indexOf(f) > -1; }
    function add(title, list) { if (list.length) groups.push({ title: title, list: list }); }
    var mons = window.Monsters ? Monsters.list() : [];
    add('Monsters', mons.filter(function (m) { return hit(m.name); }).map(function (m) {
      return { name: m.name || 'Unnamed monster', sub: m.cr != null && m.cr !== '' ? 'CR ' + m.cr : '', go: function () { Monsters.open(m.id); UI.show('builder'); } };
    }));
    var its = window.MagicItems ? MagicItems.list() : [];
    add('Magic items', its.filter(function (x) { return hit(x.p.name); }).map(function (x) {
      return { name: x.p.name || 'Unnamed item', sub: [x.p.type, x.p.rarity === 'custom' ? x.p.rarityText : x.p.rarity].filter(Boolean).join(', '), go: function () { MagicItems.open(x.p.id); } };
    }));
    var preps = window.Prep && Prep.list ? Prep.list() : [], camps = window.ECCampaigns ? ECCampaigns.list() : [];
    var cname = {}; camps.forEach(function (x) { cname[x.p.id] = x.p.name || 'Untitled campaign'; });
    add('Sessions', preps.filter(function (x) { return hit(x.p.title); }).map(function (x) {
      return { name: x.p.title || 'Untitled session', sub: [x.p.date, cname[x.p.campaignId]].filter(Boolean).join(' · '), go: function () { Prep.openById(x.p.id); } };
    }));
    add('Campaigns', camps.filter(function (x) { return hit(x.p.name); }).map(function (x) {
      return { name: x.p.name || 'Untitled campaign', sub: '', go: function () { Prep.openCampaign(x.p.id); } };
    }));
    [['npcs', 'People', 'Unnamed person'], ['locations', 'Places', 'Unnamed location']].forEach(function (k) {
      var out = [];
      camps.forEach(function (x) { (x.p[k[0]] || []).forEach(function (n) { if (hit(n.name)) out.push({ name: n.name || k[2], sub: 'campaign “' + cname[x.p.id] + '”', go: function () { Prep.openCampaign(x.p.id); setTimeout(function () { Prep.reveal(n.id); }, 50); } }); }); });
      preps.forEach(function (x) { (x.p[k[0]] || []).forEach(function (n) { if (hit(n.name)) out.push({ name: n.name || k[2], sub: 'session “' + (x.p.title || 'Untitled session') + '”', go: function () { Prep.openById(x.p.id); setTimeout(function () { Prep.reveal(n.id); }, 50); } }); }); });
      add(k[1], out);
    });
    var pcs = [];   // player characters of the campaigns' party lists (by character or player name)
    camps.forEach(function (x) { if (x.p.showParty) (x.p.party || []).forEach(function (m) { if (hit(m.name) || hit(m.player)) pcs.push({ name: m.name || m.player || 'Unnamed character', sub: [m.player && m.name ? 'played by ' + m.player : '', m.cls, 'campaign “' + cname[x.p.id] + '”'].filter(Boolean).join(' · '), go: function () { Prep.openCampaign(x.p.id); setTimeout(function () { Prep.pcPopup(m.id); }, 50); } }); }); });
    add('Players', pcs);
    return groups;
  }
  function drawHits() {
    var q = sdlg.querySelector('input').value, ul = sdlg.querySelector('.shits'), groups = searchAll(q);
    ul.innerHTML = ''; sHits = [];
    if (!q.trim()) { ul.appendChild(el('li', 'empty', 'Search monsters, magic items, sessions, campaigns, people, places and players by name.')); return; }
    if (!groups.length) { ul.appendChild(el('li', 'empty', 'Nothing found for “' + q.trim() + '”.')); return; }
    groups.forEach(function (g) {
      ul.appendChild(el('li', 'shead', g.title + ' (' + g.list.length + ')'));
      g.list.slice(0, 8).forEach(function (h) {
        var i = sHits.length, li = el('li', 'shit'); li.setAttribute('role', 'option'); li.id = 'shit' + i;
        li.appendChild(el('b', '', h.name)); if (h.sub) li.appendChild(el('span', 'ssub', h.sub));
        li.onmousemove = function () { if (sAct !== i) { sAct = i; mark(); } };
        li.onclick = function () { pick(i); };
        ul.appendChild(li); sHits.push(h);
      });
      if (g.list.length > 8) ul.appendChild(el('li', 'empty smore', (g.list.length - 8) + ' more – type more of the name.'));
    });
    sAct = 0; mark();
  }
  function mark() {
    [].forEach.call(sdlg.querySelectorAll('.shit'), function (li, i) { li.classList.toggle('on', i === sAct); li.setAttribute('aria-selected', String(i === sAct)); });
    var on = sdlg.querySelector('.shit.on'); if (on) { on.scrollIntoView({ block: 'nearest' }); sdlg.querySelector('input').setAttribute('aria-activedescendant', on.id); }
  }
  function pick(i) { var h = sHits[i]; if (!h) return; sdlg.close(); try { h.go(); } catch (e) { console.warn('Search: could not open', e); } }
  function openSearch() {
    if (!sdlg) {
      sdlg = el('dialog', 'cdialog searchdlg'); sdlg.setAttribute('aria-label', 'Search everything');
      var inp = el('input'); inp.type = 'text'; inp.placeholder = 'Search everything …'; inp.setAttribute('aria-label', 'Search everything');
      inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-controls', 'shits');
      var ul = el('ul', 'shits'); ul.id = 'shits'; ul.setAttribute('role', 'listbox');
      sdlg.appendChild(inp); sdlg.appendChild(ul);
      inp.addEventListener('input', drawHits);
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); if (sHits.length) { sAct = (sAct + 1) % sHits.length; mark(); } }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (sHits.length) { sAct = (sAct - 1 + sHits.length) % sHits.length; mark(); } }
        else if (e.key === 'Enter') { e.preventDefault(); pick(sAct); }
        else if (e.key === 'Escape') { e.preventDefault(); sdlg.close(); }
      });
      sdlg.addEventListener('click', function (e) { if (e.target === sdlg) sdlg.close(); });
      document.body.appendChild(sdlg);
    }
    if (!sdlg.open) sdlg.showModal();
    var i = sdlg.querySelector('input'); i.select(); i.focus(); drawHits();
  }
  if ($('searchBtn')) $('searchBtn').onclick = openSearch;
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openSearch(); }
  });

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
    menuBtn.focus();   // keyboard users continue where they were
  }
  menuBtn.onclick = function () { drawer.classList.contains('open') ? closeDrawer() : openDrawer(); };
  back.onclick = closeDrawer; $('drawerClose').onclick = closeDrawer;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });
  [].forEach.call(document.querySelectorAll('.navitem'), function (b) { b.onclick = function () { show(b.dataset.tab); }; });
  // Back / Forward move between sections
  window.addEventListener('hashchange', function () { var t = location.hash.slice(1); if (TABS.indexOf(t) > -1 && t !== tab) show(t, null, true); });

  // ---- Split screen ----
  $('splitToggle').onchange = function () { split = this.checked; lsSet('ec-split', split ? '1' : '0'); if (split && tab === 'friends') tab = L; apply(); };
  $('splitLeft').onchange = function () { var v = this.value; setSides(v, v === R ? L : R); apply(); };
  $('splitRight').onchange = function () { var v = this.value; setSides(v === L ? R : L, v); apply(); };
  if (wide.addEventListener) wide.addEventListener('change', apply);
  var pct = Number(lsGet('ec-split-pct')) || 55;
  function setPct(p) { pct = Math.min(80, Math.max(20, p)); ws.style.setProperty('--split', pct + '%'); }
  setPct(pct);
  var div = $('divider');
  div.addEventListener('pointerdown', function (e) {
    e.preventDefault(); div.setPointerCapture(e.pointerId); body.classList.add('dragging');
    function mv(ev) {
      var r = ws.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 100;
      setPct(x);
    }
    function up() { div.removeEventListener('pointermove', mv); div.removeEventListener('pointerup', up); body.classList.remove('dragging'); lsSet('ec-split-pct', String(Math.round(pct))); }
    div.addEventListener('pointermove', mv); div.addEventListener('pointerup', up);
  });
  div.addEventListener('dblclick', function () { setPct(55); lsSet('ec-split-pct', '55'); });
  div.addEventListener('keydown', function (e) {
    var d = e.key === 'ArrowLeft' ? -2 : e.key === 'ArrowRight' ? 2 : 0;
    if (!d) return; e.preventDefault(); setPct(pct + d); lsSet('ec-split-pct', String(Math.round(pct)));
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
    window.dispatchEvent(new Event('ec-style'));   // magic item preview, cards opened in Session Prep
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

  // ---- Version (taken from the ?v= of the scripts in index.html) ----
  var sc = document.querySelector('script[src*="ui.js"]'), vm = sc && sc.getAttribute('src').match(/[?&]v=(\d{4})(\d{2})(\d{2})([a-z]*)/);
  if (vm && $('appVersion')) $('appVersion').textContent = 'Version ' + vm[1] + '-' + vm[2] + '-' + vm[3] + (vm[4] ? ' (' + vm[4] + ')' : '');

  apply();
})();

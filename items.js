// Magic Items: create magic items in the D&D 2024 style.
// Name, type (+ detail), rarity, attunement, description, features (with optional tables),
// charges (+ "Regaining Charges"). Saved in the cloud for friends, in this browser otherwise.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function h(s) { return esc(s == null ? '' : s); }   // like esc, but null/undefined -> ''

  var TYPES = ['Armor', 'Potion', 'Ring', 'Rod', 'Scroll', 'Staff', 'Wand', 'Weapon', 'Wondrous Item'];
  var RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact', 'Rarity Varies'];
  var NOUN = { 'Armor': 'armor', 'Potion': 'potion', 'Ring': 'ring', 'Rod': 'rod', 'Scroll': 'scroll', 'Staff': 'staff', 'Wand': 'wand', 'Weapon': 'weapon', 'Wondrous Item': 'item' };
  var DETAILS = {
    'Armor': ['Any Light, Medium, or Heavy', 'Any Medium or Heavy', 'Any Medium or Heavy, Except Hide Armor', 'Shield', 'Plate Armor', 'Chain Mail', 'Leather Armor', 'Studded Leather Armor'],
    'Weapon': ['Any Simple or Martial', 'Any Melee Weapon', 'Any Ranged Weapon', 'Any Sword', 'Any Ammunition',
      'Longsword', 'Shortsword', 'Greatsword', 'Rapier', 'Scimitar', 'Dagger', 'Mace', 'Warhammer', 'Battleaxe', 'Greataxe',
      'Quarterstaff', 'Longbow', 'Shortbow', 'Light Crossbow', 'Heavy Crossbow', 'Trident', 'Javelin', 'Spear']
  };

  // ---- Data ----
  function newCharges() { return { on: false, count: '', showCount: true, regain: '', when: 'daily at dawn', last: false, lastText: '', noun: '', custom: '' }; }
  function newItem() {
    return {
      format: 'EncounterCreatorMagicItem', version: ECSchema.VERSION.item, id: newId(), name: '', type: 'Wondrous Item', subtype: '',
      rarity: 'Uncommon', rarityText: '', attune: false, attuneReq: '', description: '', features: [],
      charges: newCharges(), source: '', updated: Date.now()
    };
  }
  function normalize(it) {
    var d = newItem();
    it.format = 'EncounterCreatorMagicItem'; ECSchema.upgrade('item', it); it.id = it.id || newId();
    ['name', 'type', 'subtype', 'rarity', 'rarityText', 'attuneReq', 'description', 'source'].forEach(function (k) { if (it[k] == null) it[k] = d[k]; it[k] = String(it[k]); });
    if (TYPES.indexOf(it.type) < 0) { if (it.type) it.subtype = it.subtype || ''; it.type = TYPES.filter(function (t) { return t.toLowerCase() === String(it.type).toLowerCase(); })[0] || 'Wondrous Item'; }
    if (it.rarity !== 'custom' && RARITIES.indexOf(it.rarity) < 0) { var r = RARITIES.filter(function (x) { return x.toLowerCase() === it.rarity.toLowerCase(); })[0]; if (r) it.rarity = r; else { it.rarityText = it.rarity; it.rarity = 'custom'; } }
    it.attune = !!it.attune;
    it.features = (it.features || []).map(function (f) {
      f = f || {}; var t = f.table && Array.isArray(f.table.rows) ? f.table : null;
      if (t) {
        var cols = Math.max(1, t.rows.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 0));
        t.rows = t.rows.map(function (r) {
          r = (r || []).map(function (c) { return String(c == null ? '' : c); });
          while (r.length < cols) r.push('');
          return r;
        });
        if (!t.rows.length) t.rows = [['']];
        t.title = String(t.title || '');
      }
      return { name: String(f.name || ''), text: String(f.text || ''), table: t };
    });
    var c = it.charges || {}, dc = newCharges();
    Object.keys(dc).forEach(function (k) { if (c[k] == null) c[k] = dc[k]; });
    c.count = String(c.count); it.charges = c;
    return it;
  }

  // ---- Rendering ----
  // **bold**, ***bold italic***, *italic* / _italic_, blank line = new paragraph, "- " = list, single line break kept
  var inline = fmtInline;   // shared.js (also used for stat blocks)
  function paras(s, lead) {
    var ps = String(s || '').replace(/\r/g, '').split(/\n\s*\n/).filter(function (p) { return p.trim(); });
    if (!ps.length) return lead ? '<p>' + lead + '</p>' : '';
    var out = '', used = !lead;
    ps.forEach(function (p) {
      var txt = [], list = [];
      function flushT() { if (txt.length) { out += '<p>' + (used ? '' : lead) + txt.map(inline).join('<br>') + '</p>'; used = true; txt = []; } }
      function flushL() { if (list.length) { if (!used) { out += '<p>' + lead + '</p>'; used = true; } out += '<ul class="mil">' + list.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ul>'; list = []; } }
      p.split('\n').forEach(function (l) { var m = l.match(/^\s*[-\u2022]\s+(.*)$/); if (m) { flushT(); list.push(m[1]); } else { flushL(); txt.push(l); } });
      flushT(); flushL();
    });
    return out;
  }
  function noun(it) { return (it.charges.noun || NOUN[it.type] || 'item').trim(); }
  function rarityStr(it) { return it.rarity === 'custom' ? (it.rarityText || '') : it.rarity; }
  function headerLine(it, style) {
    var old = style === '2014', r = rarityStr(it), t = (old ? it.type.charAt(0) + it.type.slice(1).toLowerCase() : it.type) + (it.subtype ? ' (' + it.subtype + ')' : '');
    var s = t + (r ? ', ' + (old ? r.toLowerCase() : r) : '');
    if (it.attune) s += ' (' + (old ? 'requires attunement' : 'Requires Attunement') + (it.attuneReq.trim() ? ' ' + it.attuneReq.trim() : '') + ')';
    return s;
  }
  function chargesLine(it) { var c = it.charges; return c.on && c.showCount && String(c.count).trim() ? 'This ' + noun(it) + ' has ' + String(c.count).trim() + ' charge' + (String(c.count).trim() === '1' ? '' : 's') + '.' : ''; }
  function regainText(it) {
    var c = it.charges; if (!c.on) return '';
    if (c.custom.trim()) return c.custom.trim();
    if (!String(c.regain).trim()) return '';
    var n = noun(it), s = 'The ' + n + ' regains ' + String(c.regain).trim() + ' expended charge' + (String(c.regain).trim() === '1' ? '' : 's') + (c.when.trim() ? ' ' + c.when.trim() : '') + '.';
    if (c.last) s += ' If you expend the last charge, roll 1d20. On a 1, ' + (c.lastText.trim() || 'the ' + n + ' crumbles into ashes and is destroyed').replace(/\.$/, '') + '.';
    return s;
  }
  function tableHtml(t) {
    if (!t || !t.rows.length) return '';
    var head = t.rows[0], body = t.rows.slice(1);
    return (t.title ? '<div class="mitcap">' + inline(t.title) + '</div>' : '') + '<table class="mitbl"><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>'
      + body.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }
  function itemHtml(it, style) {
    it = normalize(JSON.parse(JSON.stringify(it)));
    style = style || window.sbStyle;
    var o = '<h2>' + h(it.name || 'Unnamed item') + '</h2><div class="sub">' + h(headerLine(it, style)) + '</div>';
    o += '<div class="mibody">';
    o += paras(it.description);
    var cl = chargesLine(it); if (cl) o += '<p>' + h(cl) + '</p>';
    it.features.forEach(function (f) {
      var lead = f.name.trim() ? '<b><i>' + h(f.name.trim()) + endDot(f.name) + '</i></b> ' : '';
      o += '<div class="mif">' + (f.text.trim() || lead ? paras(f.text, lead) : '') + tableHtml(f.table) + '</div>';
    });
    var rg = regainText(it); if (rg) o += '<div class="mif">' + paras(rg, '<b><i>Regaining Charges.</i></b> ') + '</div>';
    return o + '</div>';
  }
  function itemText(it) {
    it = normalize(JSON.parse(JSON.stringify(it)));
    var out = [it.name || 'Unnamed item', headerLine(it, window.sbStyle), ''];
    if (it.description) out.push(it.description, '');
    var cl = chargesLine(it); if (cl) out.push(cl, '');
    it.features.forEach(function (f) {
      if (f.name || f.text) out.push((f.name ? f.name.trim() + endDot(f.name) + ' ' : '') + f.text);
      if (f.table) { if (f.table.title) out.push(f.table.title); f.table.rows.forEach(function (r) { out.push(r.join(' | ')); }); }
      out.push('');
    });
    var rg = regainText(it); if (rg) out.push('Regaining Charges. ' + rg);
    return out.join('\n').replace(/\*\*\*|\*\*|\*/g, '').trim();
  }

  // ---- Storage (cloud for friends, this browser otherwise) + the item being edited ----
  var cur = null, curWhere = null;
  function msg(t) { $('iMsg').textContent = t || ''; }
  var S = ECStore.create({
    key: 'ec-items', draftKey: 'ec-item-drafts', field: 'item', titleKey: 'name', untitled: 'Unnamed item', lastKey: 'ec-item-last',
    cloud: function () { return window.ECCloud && window.ECCloud.items; },
    normalize: normalize,
    getCur: function () { return cur; }, setCur: function (p) { cur = p; },
    getWhere: function () { return curWhere; }, setWhere: function (w) { curWhere = w; },
    onStatus: function (stat) { var e = $('iWhere'); if (e) { e.textContent = stat[0]; e.className = 'pwhere ' + (stat[1] || ''); } },
    onSaved: function (where) { drawListSoon(); if (where === 'local') notify(); },
    onConflict: function (fresh, mine) {
      draw(); drawList();
      ecAlert('"' + (fresh.name || 'Unnamed item') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.name + '".');
    },
    onReplaced: function () { draw(); },
    onAccount: function () { cur = null; curWhere = null; draw(); drawList(); },
    onRestored: function (names) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); drawList(); },
    onChange: function () { if (!cur) restoreLast(); drawList(); notify(); }
  });
  function cloudOK() { return S.cloudOK(); }
  function allItems() { return S.all(); }
  function notify() { window.dispatchEvent(new CustomEvent('ec-items', { detail: allItems() })); }
  function persistNow() { return S.persist(); }
  function schedule() { S.changed(); }
  function pending() { return S.pending(); }

  // ---- List ----
  var listCollapsed = lsGet('ec-ilist-collapsed') === '1';
  function drawList() {
    var f = $('iSearch').value.trim().toLowerCase(), ft = $('iTypeF').value, ul = $('iList');
    var all = allItems().filter(function (x) { return window.showSrd !== false || !x.p.source; });
    ul.innerHTML = '';
    var shown = all.filter(function (x) { return (!f || (x.p.name || '').toLowerCase().indexOf(f) > -1) && (!ft || x.p.type === ft); })
      .sort(function (a, b) { return (byRarity() ? rarityRank(a.p) - rarityRank(b.p) : 0) || (a.p.name || '').localeCompare(b.p.name || ''); });
    if (!shown.length) ul.innerHTML = '<li class="empty">' + (all.length ? 'No match.' : 'No magic items yet – click “New magic item”.') + '</li>';
    shown.slice(0, 400).forEach(function (x) {
      var p = cur && x.p.id === cur.id ? cur : x.p;
      var li = el('li'); if (cur && x.p.id === cur.id) li.className = 'active';
      var open = btn('', 'Open', function () { openItem(x.p, x.where); }, 'open');
      open.appendChild(el('b', '', p.name || 'Unnamed item'));
      open.appendChild(el('span', '', ' ' + p.type + ' · ' + rarityStr(p) + (p.attune ? ' · attunement' : '')));
      if (p.source) open.appendChild(el('i', 'srdb', p.source));
      if (x.where === 'local' && window.ECCloud && window.ECCloud.loggedIn()) open.appendChild(el('i', 'srdb', 'this browser'));
      li.appendChild(open);
      if (x.where === 'local' && cloudOK()) li.appendChild(btn('To cloud', 'Move this item to the cloud', function () { moveToCloud(x.p); }, 'ghost del'));
      li.appendChild(btn('Delete', 'Delete this magic item', function () { deleteItem(x.p, x.where); }, 'ghost del'));
      ul.appendChild(li);
    });
    if (shown.length > 400) ul.appendChild(el('li', 'empty', (shown.length - 400) + ' more – use the search.'));
    $('iListWrap').hidden = listCollapsed;
    $('iListToggle').textContent = (listCollapsed ? 'Show list' : 'Hide list') + (all.length ? ' (' + all.length + ')' : '') + (listCollapsed ? ' ▾' : ' ▴');
  }
  $('iListToggle').onclick = function () { listCollapsed = !listCollapsed; lsSet('ec-ilist-collapsed', listCollapsed ? '1' : '0'); drawList(); };
  $('iSearch').oninput = drawList;
  // Sorting: by name, or by rarity (Common … Artifact, then by name)
  var sf = $('iSortF'); sf.appendChild(new Option('Sort: name', '')); sf.appendChild(new Option('Sort: rarity', 'rarity'));
  sf.value = lsGet('ec-ilist-sort') === 'rarity' ? 'rarity' : ''; sf.onchange = function () { lsSet('ec-ilist-sort', sf.value); drawList(); };
  function byRarity() { return sf.value === 'rarity'; }
  // own rarity text ("Uncommon (+1), Rare (+2) …"): its first known rarity counts; unknown ones come last
  function rarityRank(p) {
    if (p.rarity !== 'custom') { var i = RARITIES.indexOf(p.rarity); return i < 0 ? RARITIES.length : i; }
    var t = String(p.rarityText || '').toLowerCase(), best = -1, at = Infinity;
    RARITIES.forEach(function (r, i) { var k = t.indexOf(r.toLowerCase()); if (k > -1 && (k < at || (k === at && r.length > RARITIES[best].length))) { at = k; best = i; } });
    return best < 0 ? RARITIES.length : best;
  }
  var tf = $('iTypeF'); tf.appendChild(new Option('All types', '')); TYPES.forEach(function (t) { tf.appendChild(new Option(t, t)); });
  tf.value = lsGet('ec-ilist-type') || ''; tf.onchange = function () { lsSet('ec-ilist-type', tf.value); drawList(); };
  window.addEventListener('ec-srd-filter', drawList);
  window.addEventListener('ec-style', function () { preview(); });

  function openItem(p, where) {
    if (pending()) persistNow();
    cur = normalize(JSON.parse(JSON.stringify(p))); curWhere = where;
    S.opened();
    lsSet('ec-item-last', where + ':' + cur.id);
    draw(); drawList(); msg('');
  }
  // for Undo: is this item still the open one?
  function itemOpen(it) { return function () { return cur === it; }; }
  function deleteItem(p, where) {
    var keep = JSON.parse(JSON.stringify(p)), uidAt = window.ECCloud && window.ECCloud.uid ? window.ECCloud.uid() : null;
    if (where === 'cloud') window.ECCloud.items.remove(p.id).catch(function (e) { ecAlert(e.message); });
    else { if (!S.removeLocal(p.id)) ecAlert('Could not save in this browser: its storage is full or blocked.'); notify(); }
    S.clearDraft(p.id);
    if (cur && cur.id === p.id) { S.closed(); cur = null; draw(); }
    drawList();
    ECUndo.offer('the magic item "' + (p.name || 'Unnamed item') + '"', function () {
      S.restore(keep, where, uidAt).then(function () { msg('"' + (keep.name || 'Unnamed item') + '" is back.'); notify(); drawList(); },
        function (e) { ecAlert('Could not undo: ' + e.message); });
    }, function () { if (keep.shareId && window.ECCloud) window.ECCloud.unshare(keep.shareId).catch(function () {}); });   // now the share link stops working
  }
  function moveToCloud(p) {
    S.moveToCloud(p).then(function () {
      msg('Moved to the cloud.'); drawList(); draw(); notify();
    }).catch(function (e) { ecAlert('Could not move: ' + e.message); });
  }
  function startNew(it) {
    if (pending()) persistNow();
    cur = it; curWhere = cloudOK() ? 'cloud' : 'local';
    S.startNew(); draw(); drawList();
    var t = $('iEditor').querySelector('.miname'); if (t) t.focus();
  }
  // New item: an empty editor with the name field focused; saved once something is entered
  $('iNew').onclick = function () {
    if (pending()) persistNow();
    cur = newItem(); curWhere = cloudOK() ? 'cloud' : 'local';
    S.startUnsaved(); draw(); drawList();
    var t = $('iEditor').querySelector('.miname'); if (t) t.focus();
  };
  $('iImport').onclick = function () { $('iFiles').click(); };
  $('iFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'items').catch(function (err) { ecAlert('Import failed: ' + err.message); });
  };

  // ---- Editor ----
  function changed(structural) { schedule(); preview(); if (structural) draw(); else drawListSoon(); }
  var listT; function drawListSoon() { clearTimeout(listT); listT = setTimeout(drawList, 400); }
  function preview() { var sb = $('miSb'); if (sb) sb.innerHTML = cur ? itemHtml(cur) : ''; }
  function field(label, input, cls) { var l = el('label', cls || ''); l.appendChild(document.createTextNode(label)); l.appendChild(input); return l; }
  function bindText(input, obj, key, structural) {
    input.value = obj[key] == null ? '' : obj[key];
    input.addEventListener('input', function () { obj[key] = input.value; changed(false); });
    if (structural) input.addEventListener('change', function () { var n = drawN; afterClick(function () { if (drawN === n) draw(); }); });
    return input;
  }
  function select(opts, val, fn) { var s = el('select'); opts.forEach(function (o) { s.appendChild(new Option(o[1], o[0])); }); s.value = val; s.onchange = function () { fn(s.value); }; return s; }
  function check(label, val, fn, cls) {
    var l = el('label', 'chk' + (cls ? ' ' + cls : '')), c = el('input');
    c.type = 'checkbox'; c.checked = !!val; c.onchange = function () { fn(c.checked); };
    l.appendChild(c); l.appendChild(document.createTextNode(' ' + label));
    return l;
  }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; changed(true); }

  var drawN = 0;   // see afterClick (shared.js)
  function draw() {
    drawN++;
    var root = $('iEditor'), pane = root.closest('.pane'), sy = pane ? pane.scrollTop : 0;
    root.innerHTML = '';
    if (!cur) { root.appendChild(emptyState('Nothing open. Pick a magic item from the list, or make your own – it can be shown in the Viewer and added to loot in Session Prep.', [['New magic item', 'iNew'], ['Import JSON…', 'iImport']])); return; }
    var bar = el('div', 'pbar');
    bar.appendChild(btn('Export JSON', 'Download this item as a JSON file', exportItem));
    bar.appendChild(btn('Download JPEG', 'Save the item card as an image', jpegItem, 'ghost mijpg'));
    var cpb = btn('Copy as text', 'Copy the item as plain text', function () { copyItem(cpb); }); bar.appendChild(cpb);
    bar.appendChild(btn('Print', 'Print the item card', printItem));
    bar.appendChild(btn('Add to viewer', 'Show this item in the viewer', function () { toViewer(cur, curWhere); }));
    bar.appendChild(btn('Duplicate', 'Make a copy of this item', function () {
      var c = normalize(JSON.parse(JSON.stringify(cur)));
      c.id = newId(); c.name = (c.name || 'Unnamed item') + ' (copy)'; c.source = ''; delete c.shareId;
      startNew(c); msg('Copy created.');
    }));
    if (cloudOK()) { var shb = btn('Share', 'Copy a read-only link anyone can open', function () { shareItem(shb); }); bar.appendChild(shb); }
    var st = S.status(), wh = el('span', 'pwhere ' + st[1], st[0]); wh.id = 'iWhere'; bar.appendChild(wh);
    root.appendChild(bar);

    var fp = el('div', 'fpswitch'), pv = $('view-items').dataset.fp === 'preview';
    fp.setAttribute('role', 'group'); fp.setAttribute('aria-label', 'Show');
    var b1 = el('button', pv ? 'ghost' : 'on', 'Form'), b2 = el('button', pv ? 'on' : 'ghost', 'Preview');
    b1.type = b2.type = 'button'; b1.dataset.v = 'form'; b2.dataset.v = 'preview'; fp.appendChild(b1); fp.appendChild(b2); root.appendChild(fp);
    var main = el('main', 'mimain'), left = el('div', 'leftcol mileft'), aside = el('aside', 'miprev');
    var sb = el('div', 'sb mi'); sb.id = 'miSb'; aside.appendChild(sb);
    main.appendChild(left); main.appendChild(aside); root.appendChild(main);

    // Basics
    var fs = el('fieldset'); fs.appendChild(el('legend', '', 'Basics'));
    var g = el('div', 'grid');
    var nm = el('input', 'miname'); nm.placeholder = 'e.g. Staff of Embers'; var nl = field('Name', bindText(nm, cur, 'name'), 'wide'); g.appendChild(nl);
    g.appendChild(field('Type', select(TYPES.map(function (t) { return [t, t]; }), cur.type, function (v) { cur.type = v; changed(true); })));
    var st = el('input'); st.placeholder = cur.type === 'Weapon' ? 'e.g. Any Sword or Longsword' : cur.type === 'Armor' ? 'e.g. Plate Armor or Shield' : 'optional';
    if (DETAILS[cur.type]) { var dl = el('datalist'); dl.id = 'miDetails'; DETAILS[cur.type].forEach(function (x) { dl.appendChild(new Option(x)); }); st.setAttribute('list', 'miDetails'); g.appendChild(dl); }
    g.appendChild(field('Detail (optional)', bindText(st, cur, 'subtype')));
    var ro = RARITIES.map(function (r) { return [r, r]; }).concat([['custom', 'Other (own text)…']]);
    g.appendChild(field('Rarity', select(ro, cur.rarity, function (v) { cur.rarity = v; changed(true); })));
    if (cur.rarity === 'custom') { var rt = el('input'); rt.placeholder = 'e.g. Uncommon (+1), Rare (+2), or Very Rare (+3)'; g.appendChild(field('Rarity text', bindText(rt, cur, 'rarityText'), 'wide')); }
    var at = el('div', 'wide miatt');
    at.appendChild(check('Requires attunement', cur.attune, function (v) { cur.attune = v; changed(true); }));
    if (cur.attune) { var ar = el('input'); ar.placeholder = 'optional, e.g. by a Druid, Sorcerer, Warlock, or Wizard'; ar.setAttribute('aria-label', 'Attunement requirement'); at.appendChild(bindText(ar, cur, 'attuneReq')); }
    g.appendChild(at);
    fs.appendChild(g); left.appendChild(fs);

    // Description
    var fd = el('fieldset'); fd.appendChild(el('legend', '', 'Description'));
    var de = el('textarea', 'midesc'); de.placeholder = 'What the item looks like and what it does all the time …'; de.rows = 4;
    fd.appendChild(bindText(de, cur, 'description'));
    fd.appendChild(el('p', 'hint', 'Empty line = new paragraph · "- " at the start of a line = bullet point · **bold** · *italic*'));
    left.appendChild(fd);

    // Features
    var ff = el('fieldset'); ff.appendChild(el('legend', '', 'Features'));
    cur.features.forEach(function (f, i) { ff.appendChild(drawFeature(f, i)); });
    if (!cur.features.length) ff.appendChild(el('p', 'hint', 'Features are paragraphs with a bold name, e.g. "Spells." or "Fire Blast." – each can have a table.'));
    var fr = el('div', 'miadd');
    fr.appendChild(btn('+ Feature', 'Add a feature', function () { cur.features.push({ name: '', text: '', table: null }); changed(true); focusLast('.mifname'); }));
    fr.appendChild(btn('+ Feature with table', 'Add a feature with a table', function () { cur.features.push({ name: '', text: '', table: { title: '', rows: [['', ''], ['', '']] } }); changed(true); focusLast('.mifname'); }));
    ff.appendChild(fr); left.appendChild(ff);

    // Charges
    var fc = el('fieldset'); fc.appendChild(el('legend', '', 'Charges'));
    var c = cur.charges;
    fc.appendChild(check('Has charges', c.on, function (v) { c.on = v; changed(true); }));
    if (c.on) {
      var gc = el('div', 'grid');
      var cn = el('input'); cn.placeholder = 'e.g. 10 or 1d6 + 1'; gc.appendChild(field('Number of charges', bindText(cn, c, 'count')));
      var nn = el('input'); nn.placeholder = NOUN[cur.type] || 'item'; gc.appendChild(field('Item word in the text (optional)', bindText(nn, c, 'noun')));
      var sc = check('Write "This ' + noun(cur) + ' has … charges." under the description', c.showCount, function (v) { c.showCount = v; changed(false); }, 'wide'); gc.appendChild(sc);
      var rg = el('input'); rg.placeholder = 'e.g. 1d6 + 4'; gc.appendChild(field('Regains (charges)', bindText(rg, c, 'regain')));
      var wn = el('input'); wn.placeholder = 'e.g. daily at dawn'; gc.appendChild(field('Recharge condition', bindText(wn, c, 'when')));
      var lw = el('div', 'wide miatt');
      lw.appendChild(check('Last charge: roll 1d20, on a 1 …', c.last, function (v) { c.last = v; changed(true); }));
      if (c.last) { var lt = el('input'); lt.placeholder = 'the ' + noun(cur) + ' crumbles into ashes and is destroyed'; lt.setAttribute('aria-label', 'What happens on a 1'); lw.appendChild(bindText(lt, c, 'lastText')); }
      gc.appendChild(lw);
      var cu = el('textarea'); cu.rows = 3; cu.placeholder = 'Leave empty to use the generated text: ' + (function () { var t = JSON.parse(JSON.stringify(cur)); t.charges.custom = ''; return regainText(t) || '(fill in "Regains")'; })();
      gc.appendChild(field('"Regaining Charges." own text (optional)', bindText(cu, c, 'custom'), 'wide'));
      fc.appendChild(gc);
    }
    left.appendChild(fc);

    preview();
    if (pane) pane.scrollTop = sy;
  }
  function focusLast(sel) { var x = $('iEditor').querySelectorAll(sel); if (x.length) x[x.length - 1].focus(); }
  function drawFeature(f, i) {
    var box = el('div', 'mifeat');
    var top = el('div', 'mifhead');
    var n = el('input', 'mifname'); n.placeholder = 'Feature name, e.g. Spells'; n.setAttribute('aria-label', 'Feature name'); top.appendChild(bindText(n, f, 'name'));
    top.appendChild(btn('▲', 'Move up', function () { move(cur.features, i, -1); }));
    top.appendChild(btn('▼', 'Move down', function () { move(cur.features, i, 1); }));
    top.appendChild(removeBtn('feature', function () { return !!(f.text.trim() || f.name.trim() || f.table); }, function () { return takeOut(cur.features, i, function () { changed(true); }, itemOpen(cur)); }));
    box.appendChild(top);
    var t = el('textarea'); t.rows = 3; t.placeholder = 'Text of the feature (no name = a normal paragraph)'; t.setAttribute('aria-label', 'Feature text');
    box.appendChild(bindText(t, f, 'text'));
    if (f.table) box.appendChild(drawTable(f));
    else box.appendChild(btn('+ Table', 'Add a table to this feature', function () { f.table = { title: '', rows: [['', ''], ['', '']] }; changed(true); }, 'ghost mitadd'));
    return box;
  }
  function drawTable(f) {
    var t = f.table, wrap = el('div', 'mitedit');
    var tt = el('input', 'mittitle'); tt.placeholder = 'Table title (optional)'; tt.setAttribute('aria-label', 'Table title'); wrap.appendChild(bindText(tt, t, 'title'));
    var cols = t.rows[0].length, tb = el('table', 'mitgrid');
    // column remove buttons
    var cr = el('tr'); cr.appendChild(el('td'));
    for (var c = 0; c < cols; c++) (function (c) {
      var td = el('td');
      if (cols > 1) td.appendChild(removeBtn('column ' + (c + 1), function () { return t.rows.some(function (r) { return String(r[c]).trim(); }); }, function () {
        var col = t.rows.map(function (r) { return r.splice(c, 1)[0]; }), on = itemOpen(cur); changed(true);
        return function () { if (!on()) return false; t.rows.forEach(function (r, k) { r.splice(Math.min(c, r.length), 0, col[k] != null ? col[k] : ''); }); changed(true); };
      }));
      cr.appendChild(td);
    })(c);
    tb.appendChild(cr);
    t.rows.forEach(function (r, ri) {
      var tr = el('tr', ri === 0 ? 'mithead' : '');
      var lab = el('td', 'mitrl'); lab.textContent = ri === 0 ? 'Head' : ri; tr.appendChild(lab);
      r.forEach(function (v, ci) {
        var td = el('td'), inp = el('input'); inp.value = v; inp.setAttribute('aria-label', (ri === 0 ? 'Header ' : 'Row ' + ri + ' ') + 'column ' + (ci + 1));
        inp.placeholder = ri === 0 ? 'Header' : '';
        inp.oninput = function () { r[ci] = inp.value; changed(false); };
        inp.onkeydown = function (e) {
          if (e.key === 'Enter') { e.preventDefault(); if (ri === t.rows.length - 1) { t.rows.push(r.map(function () { return ''; })); changed(true); } focusCell(f, ri + 1, ci); }
        };
        td.appendChild(inp); tr.appendChild(td);
      });
      var x = el('td'); if (ri > 0 && t.rows.length > 2) x.appendChild(removeBtn('row ' + ri, function () { return r.some(function (v) { return String(v).trim(); }); }, function () { return takeOut(t.rows, ri, function () { changed(true); }, itemOpen(cur)); }));
      tr.appendChild(x); tb.appendChild(tr);
    });
    var sc = el('div', 'mitscroll'); sc.appendChild(tb); wrap.appendChild(sc);
    var br = el('div', 'miadd');
    br.appendChild(btn('+ Row', 'Add a row', function () { t.rows.push(t.rows[0].map(function () { return ''; })); changed(true); }));
    br.appendChild(btn('+ Column', 'Add a column', function () { t.rows.forEach(function (r) { r.push(''); }); changed(true); }));
    br.appendChild(btn('Remove table', 'Remove the table', function () {
      var full = t.title.trim() || t.rows.some(function (r) { return r.some(function (v) { return String(v).trim(); }); }), on = itemOpen(cur);
      f.table = null; changed(true);
      if (full) ECUndo.offer('the table' + (f.name.trim() ? ' of "' + f.name.trim() + '"' : ''), function () { if (!on()) return false; f.table = t; changed(true); });
    }, 'ghost rm'));
    wrap.appendChild(br);
    return wrap;
  }
  function focusCell(f, ri, ci) {
    var i = cur.features.indexOf(f), boxes = $('iEditor').querySelectorAll('.mifeat'), b = boxes[i]; if (!b) return;
    var row = b.querySelectorAll('.mitgrid tr')[ri + 1]; if (!row) return;
    var inp = row.querySelectorAll('input')[ci]; if (inp) inp.focus();
  }

  // ---- Export / image / print ----
  function fileName(it, ext) { return fileSlug(it.name, 'magic-item') + ext; }
  function exportItem() {
    if (!cur) return; persistNow();
    var data = JSON.parse(JSON.stringify(cur)); delete data.updated;
    getResultsDir().then(function (dir) { return saveBlob(dir, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), fileName(cur, '.json')); })
      .catch(function (e) { if (e && e.name !== 'AbortError') ecAlert('Export failed: ' + e.message); });
  }
  function jpegItem() {
    if (!cur) return;
    if (!window.html2canvas) { ecAlert('The image library did not load. Reload the page.'); return; }
    var name = fileName(cur, '-item.jpg');
    getResultsDir().then(function (dir) {
      return html2canvas($('miSb'), { scale: 3, backgroundColor: '#fdf1dc', onclone: function (d) { d.documentElement.classList.add('nodice'); } }).then(function (cv) { return new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.95); }); })
        .then(function (b) { return saveBlob(dir, b, name); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') ecAlert('Could not create the image: ' + e.message); });
  }
  // Read-only link (the same link is updated when you share again)
  function shareItem(b) {
    if (!cur) return;
    if (pending()) persistNow();
    var it = cur;
    window.ECCloud.shareEntry('item', JSON.parse(JSON.stringify(it)), []).then(function (r) {
      if (it.shareId !== r.shareId) { it.shareId = r.shareId; schedule(); }
      copyToClipboard(r.url, b);
    }).catch(function (e) { flashNote(b, 'Sharing failed: ' + e.message, true); });
  }
  function copyItem(b) { if (cur) copyToClipboard(itemText(cur), b); }
  function printItem() { UI.print('items'); }
  function toViewer(it, where) {
    if (!window.Viewer) return;
    if (pending()) persistNow();
    window.Viewer.add(where === 'cloud' || where === 'local' ? { kind: 'item', src: where, id: it.id, name: it.name, data: JSON.parse(JSON.stringify(it)) } : { kind: 'item', src: 'file', name: it.name, data: JSON.parse(JSON.stringify(it)) });
    if (window.UI) UI.show('viewer', 'items');
  }

  // ---- Import (called from formats.js) ----
  function importItems(list, ctx) {
    list = list.map(function (p) { p = normalize(JSON.parse(JSON.stringify(p))); delete p.shareId; return p; });
    var target = cloudOK() ? 'cloud' : 'local';
    if (ctx === 'viewer' && window.Viewer) {
      return (list.length > 40 ? ecConfirm('Add ' + list.length + ' magic items to the viewer?', 'Add') : Promise.resolve(true)).then(function (ok) {
        if (!ok) return 0;
        list.forEach(function (p) { window.Viewer.add({ kind: 'item', src: 'file', name: p.name, data: p }); });
        return list.length;
      });
    }
    var have = {}; allItems().forEach(function (x) { have[(x.p.name || '').toLowerCase()] = x; });
    var dup = list.filter(function (p) { return have[(p.name || '').toLowerCase()]; }).length;
    if (list.length < 2) return go('both');
    var q = 'Import ' + list.length + ' magic items ' + (target === 'cloud' ? 'into your cloud list' : 'into this browser') + '?';
    if (dup) q += '\n\n' + dup + ' of them already exist (same name) – they are skipped.';
    return ecConfirm(q, dup ? 'Import, skip those' : 'Import').then(function (ok) { return ok ? go('skip') : 0; });
    function go(mode) {
    var todo = [];
    list.forEach(function (p) {
      var ex = have[(p.name || '').toLowerCase()];
      if (ex && mode === 'skip') return;
      if (allItems().some(function (x) { return x.p.id === p.id; })) p.id = newId();
      p.updated = Date.now(); todo.push(p);
    });
    var done;
    if (target === 'cloud') {
      msg('Saving ' + todo.length + ' item(s) …');
      var C = window.ECCloud.items;
      done = (C.saveMany ? C.saveMany(todo, function (d, t) { msg('Saving ' + d + ' / ' + t + ' …'); }) : Promise.all(todo.map(function (p) { return C.save(p); })));
    } else { if (!S.addLocal(todo)) ecAlert('Could not save in this browser: its storage is full or blocked.'); notify(); done = Promise.resolve(); }
    return done.then(function () {
      drawList();
      if (todo.length === 1) openItem(todo[0], target);
      if (window.UI && !UI.visible('items')) UI.show('items');
      msg('Imported ' + todo.length + ' magic item' + (todo.length === 1 ? '' : 's') + (list.length - todo.length ? ', skipped ' + (list.length - todo.length) + ' that already existed' : '') + '.');
      return todo.length;
    });
    }
  }

  // ---- Cloud hookup + unsaved drafts ----
  function restoreLast() {
    var last = (lsGet('ec-item-last') || '').split(':'), hit = allItems().filter(function (x) { return x.where === last[0] && x.p.id === last[1]; })[0];
    if (hit) openItem(hit.p, hit.where);
  }
  S.start();

  window.MagicItems = {
    html: itemHtml, text: itemText, normalize: normalize, importItems: importItems,
    list: function () { return allItems(); },
    find: function (id) { var x = allItems().filter(function (y) { return y.p.id === id; })[0]; return x ? x.p : null; },
    open: function (id, data, from) {
      var x = id ? allItems().filter(function (y) { return y.p.id === id; })[0] : null;
      if (x) openItem(x.p, x.where); else if (data) { var c = normalize(JSON.parse(JSON.stringify(data))); if (allItems().some(function (y) { return y.p.id === c.id; })) c.id = newId(); startNew(c); }
      if (window.UI) UI.show('items', from);
    },
    current: function () { return cur; }, save: persistNow
  };
  if (!cur) restoreLast();
  draw(); drawList();
})();

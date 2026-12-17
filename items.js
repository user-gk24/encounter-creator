// Magic Items: create magic items in the D&D 2024 style.
// Name, type (+ detail), rarity, attunement, description, features (with optional tables),
// charges (+ "Regaining Charges"). Saved in the cloud for friends, in this browser otherwise.
(function () {
  var $ = function (i) { return document.getElementById(i); };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function newId() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(label, title, fn, cls) { var b = el('button', cls == null ? 'ghost' : cls, label); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.onclick = fn; return b; }
  function h(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function hhmm() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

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
      format: 'EncounterCreatorMagicItem', version: 1, id: newId(), name: '', type: 'Wondrous Item', subtype: '',
      rarity: 'Uncommon', rarityText: '', attune: false, attuneReq: '', description: '', features: [],
      charges: newCharges(), source: '', updated: Date.now()
    };
  }
  function normalize(it) {
    var d = newItem();
    it.format = 'EncounterCreatorMagicItem'; it.version = it.version || 1; it.id = it.id || newId();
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
  function inline(s) {
    return h(s).replace(/\*\*\*([^*]+?)\*\*\*/g, '<b><i>$1</i></b>').replace(/\*\*([^*]+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, '$1<i>$2</i>');
  }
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
      var lead = f.name.trim() ? '<b><i>' + h(f.name.trim().replace(/\.$/, '')) + '.</i></b> ' : '';
      o += '<div class="mif">' + (f.text.trim() || lead ? paras(f.text, lead) : '') + tableHtml(f.table) + '</div>';
    });
    var rg = regainText(it); if (rg) o += '<div class="mif">' + paras(rg, '<b><i>Regaining Charges.</i></b> ') + '</div>';
    return o + '</div>';
  }
  function itemText(it) {
    it = normalize(JSON.parse(JSON.stringify(it)));
    var out = [it.name || 'Unnamed item', headerLine(it, '2024'), ''];
    if (it.description) out.push(it.description, '');
    var cl = chargesLine(it); if (cl) out.push(cl, '');
    it.features.forEach(function (f) {
      if (f.name || f.text) out.push((f.name ? f.name.replace(/\.$/, '') + '. ' : '') + f.text);
      if (f.table) { if (f.table.title) out.push(f.table.title); f.table.rows.forEach(function (r) { out.push(r.join(' | ')); }); }
      out.push('');
    });
    var rg = regainText(it); if (rg) out.push('Regaining Charges. ' + rg);
    return out.join('\n').replace(/\*\*\*|\*\*|\*/g, '').trim();
  }

  // ---- Storage ----
  var local = [];
  try { local = (JSON.parse(lsGet('ec-items')) || []).map(normalize); } catch (e) { local = []; }
  function saveLocalAll() { lsSet('ec-items', JSON.stringify(local)); }
  var cloudItems = [];
  function C() { return window.ECCloud && window.ECCloud.items; }
  function cloudOK() { return !!(window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend() && C()); }
  function cloudSynced() { return !!(C() && (!C().synced || C().synced())); }
  function allItems() {
    return cloudItems.map(function (p) { return { where: 'cloud', p: p }; }).concat(local.map(function (p) { return { where: 'local', p: p }; }));
  }
  function notify() { window.dispatchEvent(new CustomEvent('ec-items', { detail: allItems() })); }

  var cur = null, curWhere = null, saveTimer = null, retryT = null;
  var base = 0, seq = 0, savedSeq = 0, saving = false, stat = ['', ''];
  function dirty() { return seq !== savedSeq; }
  function msg(t) { $('iMsg').textContent = t || ''; }
  function setStatus(t, cls) { stat = [t, cls || '']; var e = $('iWhere'); if (e) { e.textContent = t; e.className = 'pwhere ' + (cls || ''); } }
  function idleStatus() { return curWhere === 'cloud' ? 'Saved in the cloud' : 'Saved in this browser'; }
  function drafts() { try { return JSON.parse(lsGet('ec-item-drafts')) || {}; } catch (e) { return {}; } }
  function setDraft(p, where, b) { var d = drafts(); d[p.id] = { where: where, base: b, item: p, at: Date.now() }; lsSet('ec-item-drafts', JSON.stringify(d)); }
  function clearDraft(id, upd) { var d = drafts(); if (d[id] && (upd == null || (d[id].item.updated || 0) <= upd)) { delete d[id]; lsSet('ec-item-drafts', JSON.stringify(d)); } }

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
      lsSet('ec-item-last', 'local:' + snap.id); setStatus('Saved in this browser', 'ok'); notify();
      return Promise.resolve();
    }
    lsSet('ec-item-last', 'cloud:' + snap.id);
    if (!cloudOK() || !cloudSynced()) { setStatus('Not in the cloud yet – waiting for login/connection (kept safe in this browser)', 'warn'); return Promise.resolve(); }
    if (saving) { saveTimer = setTimeout(persistNow, 700); return Promise.resolve(); }
    var fresh = cloudItems.filter(function (p) { return p.id === snap.id; })[0];
    if (fresh && (fresh.updated || 0) > base) return conflictCopy(fresh);
    saving = true; base = snap.updated; setStatus('Saving …', '');
    return C().save(snap).then(function () {
      saving = false; if (seq === mySeq) savedSeq = mySeq;
      clearDraft(snap.id, snap.updated);
      if (dirty()) saveTimer = setTimeout(persistNow, 700); else setStatus('Saved in the cloud · ' + hhmm(), 'ok');
    }).catch(function (e) {
      saving = false; setStatus('Saving failed (' + e.message + ') – trying again …', 'bad');
      retryT = setTimeout(persistNow, 15000);
    });
  }
  function conflictCopy(fresh) {
    var mine = JSON.parse(JSON.stringify(cur)), oldId = mine.id;
    mine.id = newId(); mine.name = (mine.name || 'Unnamed item') + ' (my changes ' + hhmm() + ')'; mine.updated = Date.now();
    clearDraft(oldId); cur = mine; base = 0; setDraft(mine, 'cloud', 0); saving = true;
    return C().save(mine).then(function () {
      saving = false; base = mine.updated; savedSeq = seq; clearDraft(mine.id, mine.updated);
      lsSet('ec-item-last', 'cloud:' + mine.id); draw(); drawList(); setStatus('Saved in the cloud · ' + hhmm(), 'ok');
      alert('"' + (fresh.name || 'Unnamed item') + '" was changed on another device or tab in the meantime.\n\nNothing was overwritten: your changes from here were saved as a separate copy "' + mine.name + '".');
    }).catch(function (e) { saving = false; setStatus('Saving failed (' + e.message + ') – trying again …', 'bad'); retryT = setTimeout(persistNow, 15000); });
  }
  function schedule() { seq++; clearTimeout(saveTimer); saveTimer = setTimeout(persistNow, 900); }
  function pending() { return !!cur && dirty(); }
  window.addEventListener('pagehide', function () { if (pending()) persistNow(); });
  window.addEventListener('beforeunload', function (e) { if (!pending()) return; persistNow(); e.preventDefault(); e.returnValue = ''; });

  // ---- List ----
  var listCollapsed = lsGet('ec-ilist-collapsed') === '1';
  function drawList() {
    var f = $('iSearch').value.trim().toLowerCase(), ft = $('iTypeF').value, ul = $('iList');
    var all = allItems().filter(function (x) { return window.showSrd !== false || !x.p.source; });
    ul.innerHTML = '';
    var shown = all.filter(function (x) { return (!f || (x.p.name || '').toLowerCase().indexOf(f) > -1) && (!ft || x.p.type === ft); })
      .sort(function (a, b) { return (a.p.name || '').localeCompare(b.p.name || ''); });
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
  var tf = $('iTypeF'); tf.appendChild(new Option('All types', '')); TYPES.forEach(function (t) { tf.appendChild(new Option(t, t)); });
  tf.value = lsGet('ec-ilist-type') || ''; tf.onchange = function () { lsSet('ec-ilist-type', tf.value); drawList(); };
  window.addEventListener('ec-srd-filter', drawList);

  function openItem(p, where) {
    if (pending()) persistNow();
    cur = normalize(JSON.parse(JSON.stringify(p))); curWhere = where;
    base = cur.updated || 0; seq = savedSeq = 0; setStatus(idleStatus(), '');
    lsSet('ec-item-last', where + ':' + cur.id);
    draw(); drawList(); msg('');
  }
  function deleteItem(p, where) {
    if (!confirm('Delete the magic item "' + (p.name || 'Unnamed item') + '"? This cannot be undone.')) return;
    if (where === 'cloud') C().remove(p.id).catch(function (e) { alert(e.message); });
    else { local = local.filter(function (x) { return x.id !== p.id; }); saveLocalAll(); notify(); }
    clearDraft(p.id);
    if (cur && cur.id === p.id) { clearTimeout(saveTimer); saveTimer = null; cur = null; seq = savedSeq = 0; draw(); }
    drawList();
  }
  function moveToCloud(p) {
    var src = cur && cur.id === p.id ? cur : p;
    C().save(src).then(function () {
      local = local.filter(function (x) { return x.id !== p.id; }); saveLocalAll();
      if (cur && cur.id === p.id) { curWhere = 'cloud'; base = src.updated || 0; savedSeq = seq; setStatus(idleStatus(), 'ok'); }
      msg('Moved to the cloud.'); drawList(); draw(); notify();
    }).catch(function (e) { alert('Could not move: ' + e.message); });
  }
  function startNew(it) {
    if (pending()) persistNow();
    cur = it; curWhere = cloudOK() ? 'cloud' : 'local'; base = 0; seq = 1; savedSeq = 0;
    persistNow(); draw(); drawList();
    var t = $('iEditor').querySelector('.miname'); if (t) t.focus();
  }
  $('iNew').onclick = function () { startNew(newItem()); };
  $('iImport').onclick = function () { $('iFiles').click(); };
  $('iFiles').onchange = function (e) {
    var fs = [].slice.call(e.target.files); e.target.value = '';
    if (fs.length) ECImport.handleFiles(fs, 'items').catch(function (err) { alert('Import failed: ' + err.message); });
  };

  // ---- Editor ----
  function changed(structural) { schedule(); preview(); if (structural) draw(); else drawListSoon(); }
  var listT; function drawListSoon() { clearTimeout(listT); listT = setTimeout(drawList, 400); }
  function preview() { var sb = $('miSb'); if (sb) sb.innerHTML = cur ? itemHtml(cur) : ''; }
  function field(label, input, cls) { var l = el('label', cls || ''); l.appendChild(document.createTextNode(label)); l.appendChild(input); return l; }
  function bindText(input, obj, key, structural) {
    input.value = obj[key] == null ? '' : obj[key];
    input.addEventListener('input', function () { obj[key] = input.value; changed(false); });
    if (structural) input.addEventListener('change', function () { draw(); });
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

  function draw() {
    var root = $('iEditor'), pane = root.closest('.pane'), sy = pane ? pane.scrollTop : 0;
    root.innerHTML = '';
    if (!cur) { root.appendChild(el('p', 'vempty', 'Open a magic item from the list or create a new one.')); return; }
    var bar = el('div', 'pbar');
    bar.appendChild(btn('Export JSON', 'Download this item as a JSON file', exportItem));
    bar.appendChild(btn('Download JPEG', 'Save the item card as an image', jpegItem, 'ghost mijpg'));
    bar.appendChild(btn('Copy as text', 'Copy the item as plain text', copyItem));
    bar.appendChild(btn('Print', 'Print the item card', printItem));
    bar.appendChild(btn('Add to viewer', 'Show this item in the viewer', function () { toViewer(cur, curWhere); }));
    bar.appendChild(btn('Duplicate', 'Make a copy of this item', function () {
      var c = normalize(JSON.parse(JSON.stringify(cur)));
      c.id = newId(); c.name = (c.name || 'Unnamed item') + ' (copy)'; c.source = '';
      startNew(c); msg('Copy created.');
    }));
    var wh = el('span', 'pwhere ' + stat[1], stat[0] || idleStatus()); wh.id = 'iWhere'; bar.appendChild(wh);
    root.appendChild(bar);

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
    top.appendChild(btn('✕', 'Remove feature', function () { if ((!f.text && !f.name && !f.table) || confirm('Remove this feature?')) { cur.features.splice(i, 1); changed(true); } }, 'ghost rm'));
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
      if (cols > 1) td.appendChild(btn('✕', 'Remove column ' + (c + 1), function () { t.rows.forEach(function (r) { r.splice(c, 1); }); changed(true); }, 'ghost mitx'));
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
      var x = el('td'); if (ri > 0 && t.rows.length > 2) x.appendChild(btn('✕', 'Remove row ' + ri, function () { t.rows.splice(ri, 1); changed(true); }, 'ghost mitx'));
      tr.appendChild(x); tb.appendChild(tr);
    });
    var sc = el('div', 'mitscroll'); sc.appendChild(tb); wrap.appendChild(sc);
    var br = el('div', 'miadd');
    br.appendChild(btn('+ Row', 'Add a row', function () { t.rows.push(t.rows[0].map(function () { return ''; })); changed(true); }));
    br.appendChild(btn('+ Column', 'Add a column', function () { t.rows.forEach(function (r) { r.push(''); }); changed(true); }));
    br.appendChild(btn('Remove table', 'Remove the table', function () { if (confirm('Remove this table?')) { f.table = null; changed(true); } }, 'ghost rm'));
    wrap.appendChild(br);
    return wrap;
  }
  function focusCell(f, ri, ci) {
    var i = cur.features.indexOf(f), boxes = $('iEditor').querySelectorAll('.mifeat'), b = boxes[i]; if (!b) return;
    var row = b.querySelectorAll('.mitgrid tr')[ri + 1]; if (!row) return;
    var inp = row.querySelectorAll('input')[ci]; if (inp) inp.focus();
  }

  // ---- Export / image / print ----
  function fileName(it, ext) { return ((it.name || 'magic-item').trim().replace(/[^\w-]+/g, '-').toLowerCase() || 'magic-item') + ext; }
  function exportItem() {
    if (!cur) return; persistNow();
    var data = JSON.parse(JSON.stringify(cur)); delete data.updated;
    getResultsDir().then(function (dir) { return saveBlob(dir, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), fileName(cur, '.json')); })
      .catch(function (e) { if (e && e.name !== 'AbortError') alert('Export failed: ' + e.message); });
  }
  function jpegItem() {
    if (!cur) return;
    if (!window.html2canvas) { alert('The image library did not load. Reload the page.'); return; }
    var name = fileName(cur, '-item.jpg');
    getResultsDir().then(function (dir) {
      return html2canvas($('miSb'), { scale: 3, backgroundColor: '#fdf1dc' }).then(function (cv) { return new Promise(function (r) { cv.toBlob(r, 'image/jpeg', 0.95); }); })
        .then(function (b) { return saveBlob(dir, b, name); });
    }).catch(function (e) { if (e && e.name !== 'AbortError') alert('Could not create the image: ' + e.message); });
  }
  function copyItem() {
    if (!cur) return; var t = itemText(cur);
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { msg('Copied as text.'); }, function () { prompt('Copy the text:', t); });
  }
  function printItem() { document.body.classList.add('print-items'); window.print(); setTimeout(function () { document.body.classList.remove('print-items'); }, 500); }
  function toViewer(it, where) {
    if (!window.Viewer) return;
    if (pending()) persistNow();
    window.Viewer.add(where === 'cloud' || where === 'local' ? { kind: 'item', src: where, id: it.id, name: it.name, data: JSON.parse(JSON.stringify(it)) } : { kind: 'item', src: 'file', name: it.name, data: JSON.parse(JSON.stringify(it)) });
    if (window.UI) UI.show('viewer', 'items');
  }

  // ---- Import (called from formats.js) ----
  function importItems(list, ctx) {
    list = list.map(function (p) { p = normalize(JSON.parse(JSON.stringify(p))); return p; });
    var target = cloudOK() ? 'cloud' : 'local';
    if (ctx === 'viewer' && window.Viewer) {
      if (list.length > 40 && !confirm('Add ' + list.length + ' magic items to the viewer?')) return Promise.resolve(0);
      list.forEach(function (p) { window.Viewer.add({ kind: 'item', src: 'file', name: p.name, data: p }); });
      return Promise.resolve(list.length);
    }
    var have = {}; allItems().forEach(function (x) { have[(x.p.name || '').toLowerCase()] = x; });
    var dup = list.filter(function (p) { return have[(p.name || '').toLowerCase()]; }).length, mode = 'both';
    if (list.length > 1) {
      var q = 'Import ' + list.length + ' magic items ' + (target === 'cloud' ? 'into your cloud list' : 'into this browser') + '?';
      if (dup) q += '\n\n' + dup + ' of them already exist (same name).\nOK = skip those, Cancel = stop.';
      if (!confirm(q)) return Promise.resolve(0);
      mode = 'skip';
    }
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
      done = (C().saveMany ? C().saveMany(todo, function (d, t) { msg('Saving ' + d + ' / ' + t + ' …'); }) : Promise.all(todo.map(function (p) { return C().save(p); })));
    } else { todo.forEach(function (p) { local.unshift(p); }); saveLocalAll(); notify(); done = Promise.resolve(); }
    return done.then(function () {
      drawList();
      if (todo.length === 1) openItem(todo[0], target);
      if (window.UI && !UI.visible('items')) UI.show('items');
      msg('Imported ' + todo.length + ' magic item' + (todo.length === 1 ? '' : 's') + (list.length - todo.length ? ', skipped ' + (list.length - todo.length) + ' that already existed' : '') + '.');
      return todo.length;
    });
  }

  // ---- Cloud hookup + unsaved drafts ----
  function restoreLast() {
    var last = (lsGet('ec-item-last') || '').split(':'), hit = allItems().filter(function (x) { return x.where === last[0] && x.p.id === last[1]; })[0];
    if (hit) openItem(hit.p, hit.where);
  }
  var restoring = false, again = false;
  function restoreDrafts() {
    if (restoring) { again = true; return; } restoring = true; again = false;
    var d = drafts();
    var jobs = Object.keys(d).map(function (id) {
      var x = d[id], p = normalize(x.item);
      if (cur && cur.id === id && dirty()) return null;
      var isCloud = x.where === 'cloud';
      if (isCloud && !(cloudOK() && cloudSynced())) return null;
      var have = (isCloud ? cloudItems : local).filter(function (q) { return q.id === id; })[0], hu = have ? (have.updated || 0) : 0, du = p.updated || 0;
      if (have && du <= hu) { clearDraft(id); return null; }
      var b = x.base == null ? hu : x.base;
      if (have && hu > b) { p.id = newId(); p.name = (p.name || 'Unnamed item') + ' (unsaved changes ' + new Date(x.at || du).toLocaleString() + ')'; }
      p.updated = Date.now();
      var done = isCloud ? C().save(p) : Promise.resolve((function () { var i = local.findIndex(function (q) { return q.id === p.id; }); if (i < 0) local.unshift(p); else local[i] = p; saveLocalAll(); })());
      return done.then(function () { clearDraft(id); if (cur && cur.id === p.id && !dirty()) { cur = JSON.parse(JSON.stringify(p)); base = p.updated; draw(); } return p.name || 'Unnamed item'; }).catch(function () { return null; });
    }).filter(Boolean);
    Promise.all(jobs).then(function (names) { restoring = false; names = names.filter(Boolean); if (names.length) { msg('Restored unsaved changes: ' + names.join(', ') + '.'); drawList(); } if (again) restoreDrafts(); });
  }
  function hookCloud() {
    if (!C()) return;
    C().onChange(function (list) {
      cloudItems = list.map(normalize);
      var synced = cloudSynced() && cloudOK();
      if (cur && curWhere === 'cloud' && synced) {
        var fresh = cloudItems.filter(function (p) { return p.id === cur.id; })[0];
        if (fresh && (fresh.updated || 0) > base) {
          if (!dirty() && !saving) { cur = JSON.parse(JSON.stringify(fresh)); base = cur.updated || 0; setStatus(idleStatus(), ''); draw(); }
          else if (!saving) persistNow();
        } else if (dirty() && !saving && !saveTimer) persistNow();
      }
      if (synced) restoreDrafts();
      if (!cur) restoreLast();
      drawList(); notify();
    });
  }
  if (window.ECCloud) hookCloud(); else window.addEventListener('ec-cloud-ready', hookCloud, { once: true });
  restoreDrafts();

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

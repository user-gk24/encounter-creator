// Session Prep – the session editor: blocks, monsters, riddles, story parts, loot, images.
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.bindText = bindText; P.card = card; P.changed = changed; P.draw = draw; P.field = field; P.hydrate = hydrate; P.itemCard = itemCard;
  P.itemInfo = itemInfo; P.lootFields = lootFields; P.monsterCard = monsterCard; P.refreshMonsters = refreshMonsters; P.secHead = secHead;
  P.srdSwitch = srdSwitch; P.takeLoot = takeLoot; P.usedElsewhere = usedElsewhere;

  function cloudList() { return window.Monsters ? window.Monsters.list() : []; }   // saved monsters (cloud + this browser)
  // Keep monster copies up to date with your saved monsters
  function refreshMonsters() {
    if (!P.cur) return false;
    var list = cloudList(), changedAny = false;
    P.cur.blocks.forEach(function (b) {
      b.monsters.forEach(function (m) {
        if (!m.ref) return;
        var c = list.filter(function (x) { return x.id === m.ref; })[0];
        if (c && JSON.stringify(c.data) !== JSON.stringify(m.data)) { m.data = c.data; m.name = c.name; changedAny = true; }
      });
    });
    return changedAny;
  }
  function addMonster(b, entry) {
    var ex = b.monsters.filter(function (m) { return entry.ref ? m.ref === entry.ref : (!m.ref && m.name === entry.name); })[0];
    if (ex) ex.count++; else b.monsters.push({ ref: entry.ref || null, name: entry.name || 'Unnamed', count: 1, data: entry.data });
    changed(true);
  }
  function editMonster(m) {
    var p = m.ref && window.Monsters ? window.Monsters.open(m.ref) : null;
    Promise.resolve(p).then(function (r) { return r == null ? importJSONData(m.data) : r; })
      .then(function (ok) { if (ok !== false && window.UI) UI.show('builder', 'prep'); })
      .catch(function (e) { ecAlert('Could not open: ' + e.message); });
  }
  function toViewer(b) {
    if (!window.Viewer) return;
    b.monsters.forEach(function (m) { Viewer.add(m.ref ? { src: 'cloud', id: m.ref, name: m.name, data: m.data } : { src: 'file', name: m.name, data: m.data }); });
    if (window.UI) UI.show('viewer', 'prep');
  }

  // structural=true -> redraw the editor; text edits only save
  function changed(structural) { P.schedule(); if (structural) draw(); else P.drawListSoon(); }
  function bindText(input, obj, key, onCh) {
    input.value = obj[key] || '';
    input.addEventListener('input', function () { obj[key] = input.value; (onCh || changed)(false); });
    return input;
  }
  function field(label, input) { var l = el('label', 'pf'); l.appendChild(document.createTextNode(label)); l.appendChild(input); return l; }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; changed(true); }

  // Tab in a text field of Session Prep types a tab; Esc and then Tab (or Shift+Tab) leaves the field
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'TEXTAREA' || !t.closest('#pEditor')) return;
    if (e.key === 'Escape') { t.dataset.tabOut = '1'; return; }
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (t.dataset.tabOut) { delete t.dataset.tabOut; return; }
    e.preventDefault();
    t.setRangeText('\t', t.selectionStart, t.selectionEnd, 'end');
    t.dispatchEvent(new Event('input', { bubbles: true }));
  });
  document.addEventListener('focusout', function (e) { if (e.target && e.target.dataset) delete e.target.dataset.tabOut; });

  var collapsed = {};
  P.drawN = 0;   // counts redraws (a redraw after a click is skipped if the click already redrew)
  // Redraw keeps the scroll position (page and side list) while the same session / campaign is shown
  var drawKey = '';
  function draw() {
    P.drawN++;
    var root = $('pEditor'), key = (P.campId || '') + '|' + (P.cur ? P.cur.id : '') + '|' + P.mode, same = key === drawKey;
    var wy = window.scrollY, os = root.querySelector('.pside'), ss = os ? os.scrollTop : 0;
    drawKey = key;
    drawNow();
    if (!same) return;
    if (Math.abs(window.scrollY - wy) > 1) window.scrollTo(window.scrollX, wy);
    var ns = root.querySelector('.pside'); if (ns && ss) ns.scrollTop = ss;
  }
  // Difficulty line of a combat block: party size + level (shared by all blocks of the session) and the result
  var diffEls = [];
  function updDiffs() {
    diffEls.forEach(function (x) {
      var pa = P.partyOf(P.cur), d = P.difficulty(P.blockXp(x.b), pa.n, pa.lvl), o = x.el.querySelector('.pdiffout');
      o.className = 'pdiffout' + (d ? ' ' + d.cls : '');
      o.textContent = !P.blockXp(x.b) ? '' : !d ? 'Enter the party to see how hard it is.'
        : d.label + ' (budget: Low ' + d.budgets[0].toLocaleString('en-US') + ' · Moderate ' + d.budgets[1].toLocaleString('en-US') + ' · High ' + d.budgets[2].toLocaleString('en-US') + ' XP)';
    });
  }
  function diffRow(b) {
    var row = el('div', 'pdiff'), pa = P.partyOf(P.cur);
    function num(v, min, max, label, key) {
      var i = el('input', 'pdiffn'); i.type = 'number'; i.min = min; i.max = max; i.value = v; i.setAttribute('aria-label', label); i.title = label;
      i.addEventListener('input', function () { var x = Math.round(Number(i.value)); P.cur[key] = i.value === '' ? '' : Math.max(min, Math.min(max, x || min)); P.schedule(); updDiffs(); });
      return i;
    }
    row.appendChild(el('span', 'k', 'Difficulty for'));
    row.appendChild(num(pa.n, 1, 12, 'Number of characters', 'partyN'));
    row.appendChild(document.createTextNode(' characters of level '));
    row.appendChild(num(pa.lvl, 1, 20, 'Character level', 'partyLvl'));
    row.appendChild(el('span', 'pdiffout'));
    diffEls.push({ b: b, el: row });
    return row;
  }
  function drawNow() {
    diffEls = [];   // filled again by the combat blocks drawn now
    var root = $('pEditor'), sy = root.closest('.pane') ? root.closest('.pane').scrollTop : 0;
    root.innerHTML = '';
    if (P.campId) return P.drawCamp(root, sy);
    if (!P.cur) { root.appendChild(emptyState('Nothing open. Pick a session from the list, or start one: a session prep holds the scenes, encounters, riddles, people and places of one game night – a campaign groups several sessions and shares people and places between them.', [['New session prep', 'pNew'], ['New campaign', 'pNewCamp'], ['Import JSON…', 'pImport']])); return; }
    // Toolbar
    var bar = el('div', 'pbar');
    var seg = el('div', 'pseg');
    ['edit', 'read'].forEach(function (m) { seg.appendChild(btn(m === 'edit' ? 'Edit' : 'Read', m === 'edit' ? 'Edit mode' : 'Read mode for the table', function () { P.mode = m; lsSet('ec-prep-mode', m); draw(); }, P.mode === m ? '' : 'ghost')); });
    bar.appendChild(seg);
    if (P.mode === 'read') {
      bar.appendChild(btn('Expand all', 'Open all blocks and entries', function () { P.setAll(true); }));
      bar.appendChild(btn('Collapse all', 'Close all blocks and entries', function () { P.setAll(false); }));
    }
    bar.appendChild(btn('Export JSON', 'Download this session prep as a JSON file', P.exportPrep));
    bar.appendChild(btn('Save as template', 'Keep the blocks, people and places of this session as a template for new sessions', P.saveTemplate));
    bar.appendChild(btn('Print', 'Print the read view', P.printPrep));
    bar.appendChild(btn('Versions', 'Earlier versions of this session prep (stored in this browser)', P.showVersions));
    if (P.cloudOK()) { var shb = btn('Share', 'Copy a read-only link anyone can open', function () { P.sharePrep(shb); }); bar.appendChild(shb); }
    var st = P.S.status(), wh = el('span', 'pwhere ' + st[1], st[0]); wh.id = 'pWhere'; bar.appendChild(wh);
    root.appendChild(bar);
    if (P.mode === 'read') { var rv = el('div', 'preadwrap'); rv.id = 'pRead'; root.appendChild(rv); P.drawRead(); return; }

    var gridE = el('div', 'pgrid'), main = el('div', 'pmain'), side = el('aside', 'pside');
    gridE.appendChild(main); gridE.appendChild(el('div', 'psplit')); gridE.appendChild(side); root.appendChild(gridE); P.wireSplit(gridE);
    // Session details
    var head = el('fieldset', 'phead'); head.appendChild(el('legend', '', 'Session'));
    var g = el('div', 'grid');
    var t = el('input', 'ptitle'); t.placeholder = 'e.g. Session 12 – The Sunken Temple'; var tl = field('Title', bindText(t, P.cur, 'title')); g.appendChild(tl);
    var dt = el('input'); dt.type = 'date'; g.appendChild(field('Date (optional)', bindText(dt, P.cur, 'date')));
    dt.addEventListener('change', function () { P.drawList(); });
    var cs = el('select', 'pcampsel'), co = [['', '— no campaign —']].concat((window.ECCampaigns ? ECCampaigns.list() : []).map(function (x) { return [x.p.id, x.p.name || 'Untitled campaign']; }));
    co.forEach(function (o) { cs.appendChild(new Option(o[1], o[0])); });
    if (P.cur.campaignId && !co.some(function (o) { return o[0] === P.cur.campaignId; })) cs.appendChild(new Option('(campaign not found)', P.cur.campaignId));
    cs.value = P.cur.campaignId || ''; cs.onchange = function () { P.cur.campaignId = cs.value; changed(true); P.drawList(); };
    g.appendChild(field('Campaign', cs));
    var nt = el('textarea'); nt.placeholder = 'Goals, reminders, loot …'; var nl = field('Notes (optional)', bindText(nt, P.cur, 'notes')); nl.classList.add('wide'); g.appendChild(nl);
    head.appendChild(g); head.appendChild(el('p', 'hint', 'Tip: write @ and a name (e.g. @Captain Rhea) in any text to link a person or location.'));
    main.appendChild(head);
    side.appendChild(P.drawListEditor('npc')); side.appendChild(P.drawListEditor('loc'));
    var cmp = P.campOfPrep(P.cur);
    if (cmp) {
      var cf = el('fieldset', 'pcampside'); cf.appendChild(el('legend', '', 'From the campaign'));
      ['npc', 'loc'].forEach(function (k) {
        var arr = cmp[P.KINDS[k].list]; if (!arr.length) return;
        cf.appendChild(el('div', 'pcsh', P.KINDS[k].label + ' (' + arr.length + ')'));
        var ul = el('ul', 'pclist'); arr.forEach(function (n) { var li = el('li', '', n.name || 'Unnamed ' + P.KINDS[k].one); li.title = n.description || ''; ul.appendChild(li); }); cf.appendChild(ul);
      });
      if (!cmp.npcs.length && !cmp.locations.length) cf.appendChild(el('p', 'hint', 'No people or locations in the campaign yet.'));
      cf.appendChild(el('p', 'hint', 'Usable in every session of "' + (cmp.name || 'Untitled campaign') + '" (dropdowns and @mentions).'));
      cf.appendChild(btn('Edit in campaign', 'Open the campaign', function () { P.openCamp(cmp.id); }, 'ghost addsub'));
      side.appendChild(cf);
    }
    root = main;

    // Blocks
    P.cur.blocks.forEach(function (b, i) { root.appendChild(drawBlock(b, i)); });
    var add = el('div', 'padd'); add.appendChild(el('span', '', 'Add block:'));
    P.TYPES.forEach(function (t) {
      add.appendChild(btn('+ ' + t[1], 'Add a ' + t[1] + ' block', function () {
        var nb = P.newBlock(t[0]); P.cur.blocks.push(nb); changed(true);
        var c = $('pEditor').querySelector('[data-block="' + nb.id + '"] .pbtitle'); if (c) c.focus();
      }));
    });
    root.appendChild(add);
    if (root.closest('.pane')) root.closest('.pane').scrollTop = sy;
  }

  function drawBlock(b, i) {
    var box = el('fieldset', 'pblock'); box.dataset.block = b.id; box.dataset.type = b.type;
    var lg = el('legend', '', (i + 1) + '. ' + P.typeName(b) + (b.title ? ' – ' + b.title : '')); box.appendChild(lg);
    var top = el('div', 'ptop');
    var ts = el('select', 'ptype'); ts.setAttribute('aria-label', 'Block type');
    P.TYPES.forEach(function (t) { var o = el('option', '', t[1]); o.value = t[0]; ts.appendChild(o); }); ts.value = b.type;
    ts.onchange = function () { b.type = ts.value; changed(true); };
    top.appendChild(ts);
    if (b.type === 'other') { var ct = el('input', 'pctype'); ct.placeholder = 'Own type, e.g. Shopping'; bindText(ct, b, 'customType'); ct.addEventListener('input', function () { lg.textContent = (i + 1) + '. ' + P.typeName(b) + (b.title ? ' – ' + b.title : ''); }); top.appendChild(ct); }
    top.appendChild(btn('▲', 'Move up', function () { move(P.cur.blocks, i, -1); }));
    top.appendChild(btn('▼', 'Move down', function () { move(P.cur.blocks, i, 1); }));
    top.appendChild(btn('Copy to…', 'Copy this block into another session', function () { P.copyDialog(b); }));
    top.appendChild(btn('Duplicate', 'Duplicate block', function () { var c = JSON.parse(JSON.stringify(b)); c.id = newId(); P.cur.blocks.splice(i + 1, 0, c); changed(true); }));
    top.appendChild(btn(collapsed[b.id] ? 'Expand' : 'Collapse', 'Show or hide the details', function () { collapsed[b.id] = !collapsed[b.id]; draw(); }));
    top.appendChild(removeBtn('block', function () {
      return !!(b.title.trim() || b.description.trim() || b.locationId || b.locationNote.trim() || b.images.length || b.monsters.length || b.items.length || P.lootTexts(b).length || !!P.coinStr(b.coins)
        || b.story.length || b.riddle.solution.trim() || b.riddle.hints.some(function (x) { return String(x).trim(); }));
    }, function () { return takeOut(P.cur.blocks, i, function () { changed(true); }, P.isOpen(P.cur)); }));
    box.appendChild(top);
    if (collapsed[b.id]) return box;
    var g = el('div', 'grid');
    var ti = el('input', 'pbtitle'); ti.placeholder = 'e.g. Ambush at the bridge'; bindText(ti, b, 'title');
    ti.addEventListener('input', function () { lg.textContent = (i + 1) + '. ' + P.typeName(b) + (b.title ? ' – ' + b.title : ''); });
    g.appendChild(field('Title', ti));
    var ls = P.pickSelect('loc', b.locationId, b.locationName, function (v) { b.locationId = v; b.locationName = P.nameOf('loc', v, ''); P.schedule(); }, '— no location —');
    ls.classList.add('plocsel'); g.appendChild(field('Location', ls));
    var ln = el('input', 'plocnote'); ln.placeholder = 'Details at this place (optional), e.g. north gate, at night'; var lnl = field('Location details', bindText(ln, b, 'locationNote')); lnl.classList.add('wide'); g.appendChild(lnl);
    var de = el('textarea', 'pdesc'); de.placeholder = 'What happens here …'; var dl = field('Description', bindText(de, b, 'description')); dl.classList.add('wide'); g.appendChild(dl);
    box.appendChild(g);
    // Images and Loot only when they have something or were added (empty ones are hidden again after a reload)
    var showImg = b.images.length || openSec[b.id + ':img'], showLoot = P.hasLoot(b) || openSec[b.id + ':loot'];
    if (showImg) box.appendChild(drawImages(b));
    if (P.hasMon(b.type)) box.appendChild(drawMonsters(b));
    if (P.hasRid(b.type)) box.appendChild(drawRiddle(b));
    if (P.hasStory(b.type)) box.appendChild(drawStory(b));
    if (showLoot) box.appendChild(drawLoot(b));
    if (!showImg || !showLoot) {
      var ab = el('div', 'paddsec');
      if (!showImg) ab.appendChild(btn('+ Images', 'Add pictures to this block (you can also drag & drop or paste them here)', function () { openSec[b.id + ':img'] = true; draw(); }, 'ghost'));
      if (!showLoot) ab.appendChild(btn('+ Loot', 'Add loot to this block: coins, items, magic items', function () { openSec[b.id + ':loot'] = true; draw(); }, 'ghost'));
      box.appendChild(ab);
    }
    // drag & drop pictures anywhere onto the block
    box.addEventListener('dragover', function (e) { if (e.dataTransfer && [].some.call(e.dataTransfer.types || [], function (t) { return t === 'Files'; })) { e.preventDefault(); box.classList.add('drop'); } });
    box.addEventListener('dragleave', function (e) { if (!box.contains(e.relatedTarget)) box.classList.remove('drop'); });
    box.addEventListener('drop', function (e) { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); box.classList.remove('drop'); addImages(b, e.dataTransfer.files); });
    return box;
  }
  var openSec = {}; P.openSec = openSec;   // Images / Loot sections opened in this page view (block id + ':img' / ':loot')
  // Section heading with ✕: hides the section and removes its content. clear() returns the undo
  // function (or { undo, final }); with content the Undo bar offers it back.
  function secHead(title, what, has, clear, key, chg, where) {
    where = where || 'this block';
    var h = el('div', 'pshead psechead'); h.appendChild(el('span', '', title));
    h.appendChild(btn('✕', 'Remove ' + what + ' from ' + where, function () {
      var full = has(), on = P.isOpen(P.cur || P.curCamp());
      function redraw() { if (chg) chg(); else changed(true); }
      openSec[key] = false; var r = clear(); redraw();
      var u = typeof r === 'function' ? r : r && r.undo, fin = r && r.final;
      if (full && u) ECUndo.offer(what + ' from ' + where, function () { if (!on()) return false; u(); openSec[key] = true; redraw(); }, fin);
      else if (fin) fin();
    }, 'ghost rm'));
    return h;
  }
  // Coins, items and magic items of a block / person / location taken out (for the undo)
  function takeLoot(n) {
    var o = { coins: n.coins, loot: n.loot, items: n.items };
    n.coins = { cp: 0, sp: 0, gp: 0, pp: 0 }; n.loot = []; n.items = [];
    return function () { n.coins = o.coins; n.loot = o.loot; n.items = o.items; };
  }

  function imgWhere() { return P.curWhere === 'cloud' && P.cloudOK() ? 'cloud' : 'local'; }
  // except: one session id or a list of them
  function usedElsewhere(id, except) {
    var ex = [].concat(except || []);
    if (P.cur && ex.indexOf(P.cur.id) < 0 && P.allImageIds(P.cur).indexOf(id) > -1) return true;
    return P.allPreps().some(function (x) { return ex.indexOf(x.p.id) < 0 && (!P.cur || x.p.id !== P.cur.id) && P.allImageIds(x.p).indexOf(id) > -1; });
  }
  // Deletes pictures that no session uses any more
  function dropPics(list) { setTimeout(function () { list.forEach(function (x) { if (!usedElsewhere(x.id)) ECImages.remove(x.id); }); }, 0); }
  function addImages(b, files) {
    files = [].filter.call(files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    P.msg('Adding ' + files.length + ' image' + (files.length === 1 ? '' : 's') + '…');
    var where = imgWhere();
    files.reduce(function (pr, f) {
      return pr.then(function () {
        return ECImages.fromFile(f).then(function (rec) { return ECImages.put(rec, where).then(function (id) { b.images.push({ id: id, caption: f.name && !/^image\.\w+$/i.test(f.name) ? f.name.replace(/\.[^.]+$/, '') : '', w: rec.w, h: rec.h, size: 'm' }); changed(true); }); });
      });
    }, Promise.resolve()).then(function () { P.msg('Image added.'); }).catch(function (e) { P.msg(''); ecAlert('Could not add image: ' + e.message); });
  }
  function hydrate(root) {
    [].forEach.call(root.querySelectorAll('img[data-img]:not([src])'), function (im) {
      var blk = im.closest('details.rblock'); if (blk && !blk.open) return;   // load when the block is opened
      ECImages.get(im.dataset.img).then(function (r) { if (r) im.src = r.d; else im.alt = 'Image not found'; });
    });
  }
  function drawImages(b) {
    var sec = el('div', 'psec pimgsec');
    sec.appendChild(secHead('Images', b.images.length === 1 ? 'the picture' : 'the ' + b.images.length + ' pictures', function () { return b.images.length > 0; }, function () {
      var old = b.images; b.images = [];
      return { undo: function () { b.images = old.concat(b.images); }, final: function () { dropPics(old); } };
    }, b.id + ':img'));
    var grid = el('div', 'pimgs');
    b.images.forEach(function (x, i) {
      var f = el('figure', 'pimg');
      var bt = el('button', 'pimgbtn'); bt.type = 'button'; bt.title = 'Open large';
      var im = el('img'); im.dataset.img = x.id; im.alt = x.caption || 'Image'; bt.appendChild(im);
      bt.onclick = function () { ECImages.open(x.id, x.caption); };
      f.appendChild(bt);
      var cap = el('input', 'pcap'); cap.placeholder = 'Caption (optional)'; bindText(cap, x, 'caption'); f.appendChild(cap);
      var tools = el('div', 'ptools');
      var sz = el('select', 'psize'); sz.setAttribute('aria-label', 'Size in read mode'); sz.title = 'Size in read mode';
      [['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['full', 'Full width']].forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; sz.appendChild(op); });
      sz.value = x.size || 'm'; sz.onchange = function () { x.size = sz.value; P.schedule(); };
      tools.appendChild(sz);
      tools.appendChild(btn('◀', 'Move left', function () { move(b.images, i, -1); }));
      tools.appendChild(btn('▶', 'Move right', function () { move(b.images, i, 1); }));
      tools.appendChild(btn('✕', 'Remove image', function () {   // the picture itself is deleted when the removal is final
        ECUndo.offer(x.caption.trim() ? 'the image "' + x.caption.trim() + '"' : 'the image', takeOut(b.images, i, function () { changed(true); }, P.isOpen(P.cur)), function () { dropPics([x]); });
      }, 'ghost rm'));
      f.appendChild(tools); grid.appendChild(f);
    });
    sec.appendChild(grid);
    var fi = el('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.multiple = true; fi.hidden = true;
    fi.onchange = function () { var fs = [].slice.call(fi.files); fi.value = ''; addImages(b, fs); };
    var row = el('div', 'paddmon');
    row.appendChild(btn('+ Image', 'Add pictures (e.g. a map)', function () { fi.click(); }, 'ghost paddimg'));
    row.appendChild(el('span', 'hint', 'or drag & drop / paste (Ctrl+V) while editing this block'));
    row.appendChild(fi); sec.appendChild(row);
    setTimeout(function () { hydrate(sec); }, 0);
    return sec;
  }
  // Paste a picture into the block that is being edited
  document.addEventListener('paste', function (e) {
    if (!P.cur || P.mode !== 'edit' || !e.clipboardData) return;
    var blk = document.activeElement && document.activeElement.closest && document.activeElement.closest('#pEditor .pblock');
    if (!blk) return;
    var files = [].filter.call(e.clipboardData.files || [], function (f) { return /^image\//.test(f.type); });
    if (!files.length) return;
    e.preventDefault();
    var b = P.cur.blocks.filter(function (x) { return x.id === blk.dataset.block; })[0];
    if (b) addImages(b, files);
  });
  // Stat block / item cards remember what they show, so they can be redrawn (2014/2024 style switch)
  function fillCard(d) { d.innerHTML = d._kind === 'item' ? (window.MagicItems ? MagicItems.html(d._get()) : '') : statblockParts(d._get()).html; }
  function card(kind, get) { var d = el('div', kind === 'item' ? 'sb mi' : 'sb'); d._kind = kind; d._get = get; fillCard(d); return d; }
  function itemCard(x) { return card('item', function () { return P.itemNow(x); }); }
  function monsterCard(m) { return card('monster', function () { return m.data; }); }
  window.addEventListener('ec-style', function () { [].forEach.call($('pEditor').querySelectorAll('.sb'), function (d) { if (d._get) fillCard(d); }); });
  // SRD switch next to each "add" field (monsters of a combat block, magic items of a block): on by default
  var srdOn = {}; P.srdOn = srdOn;
  function srdSwitch(key, onChange) {
    var l = el('label', 'srdf'), i = el('input'); i.type = 'checkbox'; i.checked = srdOn[key] !== false;
    l.title = 'Show SRD entries in this list'; l.appendChild(i); l.appendChild(document.createTextNode(' SRD'));
    i.onchange = function () { srdOn[key] = i.checked; onChange(); };
    return l;
  }
  function itemInfo(d) { var r = d.rarity === 'custom' ? (d.rarityText || '') : d.rarity; return [d.type, r].filter(Boolean).join(', '); }
  // Coins, plain items and magic items of a block's loot or a person's inventory (o: { coins, loot, items })
  function lootFields(sec, o, key, sch, chg) {
    sec.dataset.lootkey = key;
    // Coins: type a number or use the field's arrows
    var cr = el('div', 'pcoins');
    P.COINS.forEach(function (k) {
      var box = el('div', 'pcoin'), lab = el('span', 'pcoinl', k[1]); lab.title = k[2];
      var inp = el('input'); inp.type = 'number'; inp.min = '0'; inp.step = '1'; inp.value = o.coins[k[0]]; inp.setAttribute('aria-label', k[2] + ' pieces');
      function set(v) { v = Math.max(0, Math.floor(Number(v) || 0)); o.coins[k[0]] = v; if (String(inp.value) !== String(v)) inp.value = v; sch(); }
      inp.oninput = function () { if (inp.value !== '') set(inp.value); };
      inp.onchange = function () { set(inp.value); };
      box.appendChild(lab); box.appendChild(inp); cr.appendChild(box);
    });
    sec.appendChild(cr);
    // Plain items: quantity + text
    o.loot.forEach(function (x, i) {
      var row = el('div', 'plootrow');
      var q = el('input', 'plootq'); q.type = 'number'; q.min = '1'; q.step = '1'; q.value = x.qty; q.setAttribute('aria-label', 'Quantity');
      q.oninput = function () { if (q.value !== '') { x.qty = Math.max(1, Math.floor(Number(q.value) || 1)); sch(); } };
      q.onchange = function () { x.qty = Math.max(1, Math.floor(Number(q.value) || 1)); q.value = x.qty; sch(); };
      row.appendChild(q); row.appendChild(el('span', 'x', '×'));
      var t = el('input', 'ploott'); t.placeholder = 'e.g. Shield'; t.setAttribute('aria-label', 'Item'); t.value = x.text;
      t.oninput = function () { x.text = t.value; sch(); };
      t.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); addLoot(); } };
      row.appendChild(t);
      row.appendChild(btn('▲', 'Move up', function () { move(o.loot, i, -1); }));
      row.appendChild(btn('▼', 'Move down', function () { move(o.loot, i, 1); }));
      row.appendChild(removeBtn('item', function () { return !!x.text.trim(); }, function () { return takeOut(o.loot, i, chg, P.isOpen(P.cur || P.curCamp())); }));
      sec.appendChild(row);
    });
    function addLoot() {
      o.loot.push({ text: '', qty: 1 }); chg();
      var r = $('pEditor').querySelectorAll('[data-lootkey="' + key + '"] .ploott'); if (r.length) r[r.length - 1].focus();
    }
    sec.appendChild(btn('+ Item', 'Add an item (plain text, e.g. Shield)', addLoot, 'ghost addsub'));
    sec.appendChild(el('div', 'pf', 'Magic items'));
    if (o.items.length) {
      var ul = el('ul', 'pmons');
      o.items.forEach(function (x, i) {
        var li = el('li'), d = P.itemNow(x);
        var nb = btn('', 'Show or hide the item', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else li.appendChild(itemCard(x)); }, 'open');
        nb.appendChild(el('b', '', d.name || 'Unnamed item')); nb.appendChild(el('span', '', ' ' + itemInfo(d) + (x.ref ? '' : ' · copy')));
        li.appendChild(nb);
        li.appendChild(btn('Edit', 'Open in Magic Items', function () { if (window.MagicItems) MagicItems.open(x.ref, x.data, 'prep'); }, 'ghost del'));
        li.appendChild(removeBtn('"' + (d.name || 'Unnamed item') + '"', function () { return true; }, function () { return takeOut(o.items, i, chg, P.isOpen(P.cur || P.curCamp())); }));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
    }
    var addRow = el('div', 'paddmon');
    var wrap = el('div', 'vpick'), s = el('input', 'pisearch'); s.placeholder = '+ Add a magic item…'; s.setAttribute('aria-label', 'Add a magic item'); s.autocomplete = 'off';
    var pick = el('ul', 'vpicklist'); pick.hidden = true;
    function drawPick() {
      var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
      var list = (window.MagicItems ? MagicItems.list() : []).map(function (y) { return y.p; })
        .filter(function (p) { return (!f || (p.name || '').toLowerCase().indexOf(f) > -1) && (srdOn[key] !== false || !p.source); })
        .sort(function (a, c) { return (a.name || '').localeCompare(c.name || ''); }).slice(0, 60);
      if (!list.length) { pick.innerHTML = '<li class="empty">' + (f ? 'No match.' : 'No magic items yet – create some in the Magic Items tab.') + '</li>'; return; }
      list.forEach(function (p) {
        var li = el('li'), bb = el('button'); bb.type = 'button';
        bb.appendChild(el('b', '', p.name || 'Unnamed item')); bb.appendChild(el('span', '', ' ' + itemInfo(p) + (p.source ? ' · ' + p.source : '')));
        bb.onmousedown = function (e) { e.preventDefault(); };
        bb.onclick = function () { o.items.push({ ref: p.id, name: p.name, data: JSON.parse(JSON.stringify(p)) }); s.value = ''; chg(); };
        li.appendChild(bb); pick.appendChild(li);
      });
    }
    s.onfocus = function () { drawPick(); pick.hidden = false; };
    s.oninput = drawPick;
    s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
    s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
    wrap.appendChild(s); wrap.appendChild(pick); addRow.appendChild(wrap);
    addRow.appendChild(srdSwitch(key, function () { s.focus(); drawPick(); pick.hidden = false; }));
    sec.appendChild(addRow);
  }
  function drawLoot(b) {
    var sec = el('div', 'psec ploot');
    sec.appendChild(secHead('Loot', 'the loot (coins, items, magic items)', function () { return P.hasLoot(b); }, function () { return takeLoot(b); }, b.id + ':loot'));
    lootFields(sec, b, b.id + ':i', P.schedule, function () { changed(true); });
    return sec;
  }
  function drawMonsters(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Monsters'));
    var ul = el('ul', 'pmons');
    b.monsters.forEach(function (m, i) {
      var li = el('li');
      var c = el('input', 'pcount'); c.type = 'number'; c.min = '1'; c.value = m.count; c.setAttribute('aria-label', 'Number of ' + m.name);
      c.oninput = function () { m.count = Math.max(1, Number(c.value) || 1); P.schedule(); updTotal(); };
      li.appendChild(c); li.appendChild(el('span', 'x', '×'));
      var nb = btn('', 'Show or hide the stat block', function () { var s = li.querySelector('.sb'); if (s) s.remove(); else li.appendChild(monsterCard(m)); }, 'open');
      nb.appendChild(el('b', '', m.name)); nb.appendChild(el('span', '', ' CR ' + P.crOf(m.data) + ' · ' + P.xpOf(m.data).toLocaleString('en-US') + ' XP' + (m.ref ? '' : ' · copy')));
      li.appendChild(nb);
      li.appendChild(btn('Edit', 'Open in the builder', function () { editMonster(m); }, 'ghost del'));
      li.appendChild(removeBtn('"' + m.name + '" from the encounter', function () { return true; }, function () { return takeOut(b.monsters, i, function () { changed(true); }, P.isOpen(P.cur)); }));
      ul.appendChild(li);
    });
    if (!b.monsters.length) ul.appendChild(el('li', 'empty', 'No monsters yet – add some below.'));
    sec.appendChild(ul);
    var tot = el('div', 'ptotal');
    function updTotal() { var t = 0, n = 0; b.monsters.forEach(function (m) { t += P.xpOf(m.data) * m.count; n += m.count; }); tot.textContent = n ? n + ' monster' + (n === 1 ? '' : 's') + ' · ' + t.toLocaleString('en-US') + ' XP total' : ''; updDiffs(); }
    sec.appendChild(tot); sec.appendChild(diffRow(b)); updTotal();
    // Add monsters: search your list, or take the builder monster
    var addRow = el('div', 'paddmon');
    var wrap = el('div', 'vpick'); var s = el('input', 'pmsearch'); s.placeholder = '+ Add from my monsters…'; s.setAttribute('aria-label', 'Add a monster'); s.autocomplete = 'off';
    var pick = el('ul', 'vpicklist'); pick.hidden = true;
    function drawPick() {
      var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
      var list = cloudList().filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (srdOn[b.id + ':m'] !== false || !m.source); }).slice(0, 60);
      if (!list.length) { pick.innerHTML = '<li class="empty">No match.</li>'; return; }
      list.forEach(function (m) {
        var li = el('li'), bb = el('button'); bb.type = 'button';
        bb.appendChild(el('b', '', m.name || 'Unnamed')); bb.appendChild(el('span', '', ' CR ' + (m.cr || '?') + (m.source ? ' · ' + m.source : '')));
        bb.onmousedown = function (e) { e.preventDefault(); };
        bb.onclick = function () { addMonster(b, { ref: m.id, name: m.name, data: m.data }); };
        li.appendChild(bb); pick.appendChild(li);
      });
    }
    s.onfocus = function () { drawPick(); pick.hidden = false; };
    s.oninput = drawPick;
    s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
    s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
    wrap.appendChild(s); wrap.appendChild(pick); addRow.appendChild(wrap);
    addRow.appendChild(srdSwitch(b.id + ':m', function () { s.focus(); drawPick(); pick.hidden = false; }));
    addRow.appendChild(btn('+ Builder monster', 'Add the monster currently in the builder', function () {
      var cm = window.Monsters.current();
      addMonster(b, { ref: cm.saved ? cm.id : null, name: cm.name || 'Unnamed', data: cm.data });
    }, 'ghost paddbuilder'));
    if (b.monsters.length) addRow.appendChild(btn('Show all in viewer', 'Add these monsters to the viewer', function () { toViewer(b); }));
    sec.appendChild(addRow);
    return sec;
  }

  function drawRiddle(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Riddle'));
    var so = el('textarea', 'psol'); so.rows = 2; so.placeholder = 'The answer (hidden in read mode until clicked)';
    sec.appendChild(field('Solution', bindText(so, b.riddle, 'solution')));
    sec.appendChild(el('div', 'pf', 'Hints'));
    b.riddle.hints.forEach(function (h, i) {
      var row = el('div', 'phint');
      var inp = el('input'); inp.placeholder = 'Hint ' + (i + 1); inp.value = h;
      inp.oninput = function () { b.riddle.hints[i] = inp.value; P.schedule(); };
      row.appendChild(inp);
      row.appendChild(btn('▲', 'Move up', function () { move(b.riddle.hints, i, -1); }));
      row.appendChild(btn('▼', 'Move down', function () { move(b.riddle.hints, i, 1); }));
      row.appendChild(removeBtn('hint', function () { return !!String(b.riddle.hints[i]).trim(); }, function () { return takeOut(b.riddle.hints, i, function () { changed(true); }, P.isOpen(P.cur)); }));
      sec.appendChild(row);
    });
    sec.appendChild(btn('+ Hint', 'Add a hint', function () {
      b.riddle.hints.push(''); changed(true);
      var r = $('pEditor').querySelectorAll('[data-block="' + b.id + '"] .phint input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    return sec;
  }

  function drawStory(b) {
    var sec = el('div', 'psec'); sec.appendChild(el('div', 'pshead', 'Story'));
    sec.appendChild(el('p', 'hint', 'Text, people and locations in the order they happen. People and locations come from the lists on the side.'));
    b.story.forEach(function (part, i) {
      var row = el('div', 'ppart ' + (part.kind === 'npc' ? 'isnpc' : part.kind === 'loc' ? 'isloc' : 'istext'));
      var top = el('div', 'top');
      if (part.kind === 'npc' || part.kind === 'loc') {
        var k = part.kind, idKey = k === 'npc' ? 'npcId' : 'locId', nmKey = k === 'npc' ? 'npcName' : 'locName';
        top.appendChild(el('span', 'ptag', k === 'npc' ? 'Person' : 'Location'));
        var sel = P.pickSelect(k, part[idKey], part[nmKey], function (v) { part[idKey] = v; part[nmKey] = P.nameOf(k, v, ''); P.schedule(); });
        sel.setAttribute('aria-label', k === 'npc' ? 'Person' : 'Location');
        top.appendChild(sel);
      } else top.appendChild(el('span', 'ptag', 'Text'));
      top.appendChild(btn('▲', 'Move up', function () { move(b.story, i, -1); }));
      top.appendChild(btn('▼', 'Move down', function () { move(b.story, i, 1); }));
      top.appendChild(removeBtn('part', function () { return !!part.text.trim(); }, function () { return takeOut(b.story, i, function () { changed(true); }, P.isOpen(P.cur)); }));
      row.appendChild(top);
      var ta = el('textarea'); ta.rows = 2; ta.placeholder = part.kind === 'npc' ? 'What this person does or says here …' : part.kind === 'loc' ? 'What happens at this place …' : 'What happens …';
      bindText(ta, part, 'text'); row.appendChild(ta);
      sec.appendChild(row);
    });
    var addRow = el('div', 'paddmon');
    addRow.appendChild(btn('+ Text', 'Add a text part', function () { b.story.push({ kind: 'text', text: '' }); changed(true); }, 'ghost paddtext'));
    ['npc', 'loc'].forEach(function (k) {
      var ps = P.pickSelect(k, '', '', function (v) {
        if (!v) return;
        var part = k === 'npc' ? { kind: 'npc', npcId: v, npcName: P.nameOf('npc', v, ''), text: '' } : { kind: 'loc', locId: v, locName: P.nameOf('loc', v, ''), text: '' };
        b.story.push(part); changed(true);
      }, k === 'npc' ? '+ Person…' : '+ Location…');
      ps.className = k === 'npc' ? 'paddnpc' : 'paddloc'; ps.setAttribute('aria-label', k === 'npc' ? 'Add a person' : 'Add a location');
      addRow.appendChild(ps);
    });
    sec.appendChild(addRow);
    return sec;
  }
})(window.ECPrep);

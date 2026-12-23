// Session Prep – people and places: the lists on the right, Basic / Advanced fields, "To campaign".
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.drawListEditor = drawListEditor; P.pickSelect = pickSelect; P.setFolded = setFolded;

  // Folded people / locations (only the name and type are shown), kept in this browser: { id: 1 }
  function foldMap() { try { return JSON.parse(lsGet('ec-fold')) || {}; } catch (e) { return {}; } }
  function isFolded(id) { return !!foldMap()[id]; }
  function setFolded(ids, on) {
    var m = foldMap(); ids.forEach(function (id) { if (on) m[id] = 1; else delete m[id]; });
    var k = Object.keys(m); if (k.length > 500) k.slice(0, k.length - 500).forEach(function (id) { delete m[id]; });
    lsSet('ec-fold', JSON.stringify(m));
  }
  function kindLine(kind, n) {   // the type shown next to a folded name
    if (!n.adv) return '';
    return kind === 'loc' ? P.ltypeOf(n) : [P.speciesOf(n), n.role].filter(Boolean).join(' · ');
  }
  function drawListEditor(kind, own, onCh) {
    own = own || P.cur; onCh = onCh || P.changed;
    var K = P.KINDS[kind], arr = own[K.list], blocks = own.blocks || [];
    var box = el('fieldset', K.cls); var lg = el('legend', '', K.label + ' (' + arr.length + ')'); box.appendChild(lg);
    if (arr.length > 1) {   // fold / unfold all
      var allF = arr.every(function (n) { return isFolded(n.id) && n.name.trim(); });
      lg.appendChild(btn(allF ? 'Unfold all' : 'Fold all', allF ? 'Show all details' : 'Show only names and types', function () {
        setFolded(arr.filter(function (n) { return n.name.trim(); }).map(function (n) { return n.id; }), !allF); P.draw();
      }, 'ghost pfoldall'));
    }
    if (!arr.length) box.appendChild(el('p', 'hint pemptyhint', kind === 'npc'
      ? 'Nobody yet – add the people the players may meet. In a block, “@Name” links to them.'
      : 'No places yet – add where the session happens. In a block, “@Name” links to them.'));
    // ▲ ▼: move a person / place up or down in the list
    function moveBtns(top, i) {
      if (arr.length < 2) return;
      var mv = el('span', 'pmv');
      var up = btn('▲', 'Move up', function () { var t = arr[i]; arr[i] = arr[i - 1]; arr[i - 1] = t; onCh(true); }, 'ghost'); up.disabled = i === 0;
      var dn = btn('▼', 'Move down', function () { var t = arr[i]; arr[i] = arr[i + 1]; arr[i + 1] = t; onCh(true); }, 'ghost'); dn.disabled = i === arr.length - 1;
      mv.appendChild(up); mv.appendChild(dn); top.appendChild(mv);
    }
    arr.forEach(function (n, i) {
      var row = el('div', K.row); row.dataset.id = n.id;
      var folded = isFolded(n.id) && !!n.name.trim();   // an entry without a name is never folded
      var fb = btn(folded ? '▸' : '▾', folded ? 'Show the details of ' + n.name : 'Fold (show only the name)', function () { setFolded([n.id], !folded); P.draw(); }, 'ghost pfold');
      fb.setAttribute('aria-expanded', String(!folded));
      if (folded) {
        row.classList.add('pfolded');
        var top0 = el('div', 'top'); top0.appendChild(fb);
        var nb = btn('', 'Show the details of ' + n.name, function () { setFolded([n.id], false); P.draw(); }, 'ghost pfoldname');
        nb.appendChild(el('b', '', n.name)); var kl = kindLine(kind, n); if (kl) nb.appendChild(el('span', 'pfoldkind', kl));
        top0.appendChild(nb); moveBtns(top0, i); row.appendChild(top0); box.appendChild(row); return;
      }
      var nm = el('input'); nm.placeholder = 'Name'; P.bindText(nm, n, 'name', onCh);
      nm.addEventListener('change', function () { var n = P.drawN; afterClick(function () { if (P.drawN === n) P.draw(); }); });
      var ds = el('textarea'); ds.rows = 2; ds.placeholder = K.ph; P.bindText(ds, n, 'description', onCh);
      var top = el('div', 'top'); if (n.name.trim()) top.appendChild(fb); top.appendChild(nm);
      var cmpT = own.format !== 'EncounterCreatorCampaign' ? P.campOfPrep(own) : null;
      moveBtns(top, i);
      if (cmpT) top.appendChild(btn('To campaign', 'Move this ' + K.one + ' to the campaign "' + (cmpT.name || 'Untitled campaign') + '" – then every session of it can use it', function () { toCampaign(kind, n); }, 'ghost pcampbtn'));
      top.appendChild(btn('✕', 'Remove ' + K.one, function () {
        var used = blocks.some(function (b) { return (kind === 'loc' && b.locationId === n.id) || b.story.some(function (s) { return s.kind === kind && (s.npcId === n.id || s.locId === n.id); }); });
        var filled = n.name.trim() || n.description.trim();   // empty entries simply go, others can be undone
        blocks.forEach(function (b) {   // where it is used, the name stays
          if (kind === 'loc' && b.locationId === n.id) b.locationName = n.name;
          b.story.forEach(function (s) { if (s.npcId === n.id) s.npcName = n.name; if (s.locId === n.id) s.locName = n.name; });
        });
        var u = takeOut(arr, i, function () { onCh(true); }, P.isOpen(own));
        if (filled || used) ECUndo.offer((n.name.trim() ? '"' + n.name.trim() + '"' : 'the ' + K.one) + (own.format === 'EncounterCreatorCampaign' ? ' from the campaign' : ''), u);
      }, 'ghost rm'));
      row.appendChild(top);
      row.appendChild(modeSwitch(n, onCh, kind));
      row.appendChild(ds);
      if (kind === 'npc' && n.adv) row.appendChild(personAdv(n, onCh, own));
      if (kind === 'loc' && n.adv) row.appendChild(locationAdv(n, own, onCh));
      box.appendChild(row);
    });
    var add = el('div', 'paddentry');   // set apart from the buttons of the last entry
    add.appendChild(btn('+ ' + capW(K.one), 'Add a ' + K.one, function () {
      arr.push({ id: newId(), name: '', description: '' }); onCh(true);
      var r = $('pEditor').querySelectorAll('.' + K.row + ' > .top input'); if (r.length) r[r.length - 1].focus();
    }, 'ghost addsub'));
    box.appendChild(add);
    return box;
  }
  function capW(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function modeSwitch(n, onCh, kind) {
    var w = el('div', 'pmode'); w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Basic or advanced');
    [['Basic', false], ['Advanced', true]].forEach(function (x) {
      var b = btn(x[0], x[1] ? (kind === 'loc' ? 'More fields: type, environment, where it lies, capital …' : 'More fields: species, role, stat block, inventory …') : 'Just name and description (advanced details are kept)', function () { if (!!n.adv === x[1]) return; n.adv = x[1]; if (x[1]) (kind === 'loc' ? P.locDefaults : P.advDefaults)(n); onCh(true); }, 'ghost');
      b.setAttribute('aria-pressed', String(!!n.adv === x[1])); w.appendChild(b);
    });
    return w;
  }
  function selectOf(opts, value, first, onPick) {
    var s = el('select'); s.appendChild(new Option(first, ''));
    opts.forEach(function (o) { s.appendChild(new Option(o[1], o[0])); });
    s.value = value || ''; s.onchange = function () { onPick(s.value); }; return s;
  }
  function personAdv(n, onCh, own) {
    P.advDefaults(n);
    var w = el('div', 'padv'), g = el('div', 'grid');
    var sp = selectOf(P.SPECIES.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.species, '— species —', function (v) { n.species = v; onCh(true); });
    g.appendChild(P.field('Species', sp));
    if (n.species === 'custom') { var cs = el('input'); cs.placeholder = 'e.g. Kenku'; g.appendChild(P.field('Custom species', P.bindText(cs, n, 'speciesCustom', onCh))); }
    g.appendChild(P.field('Creature type', selectOf(P.CTYPES.map(function (x) { return [x, x]; }), n.ctype, '—', function (v) { n.ctype = v; onCh(); })));
    g.appendChild(P.field('Size', selectOf(P.SIZES.map(function (x) { return [x, x]; }), n.size, '—', function (v) { n.size = v; onCh(); })));
    var ro = el('input'); ro.placeholder = 'e.g. Innkeeper'; g.appendChild(P.field('Role', P.bindText(ro, n, 'role', onCh)));
    g.appendChild(P.field('Attitude', selectOf(P.ATTITUDES, n.attitude, '—', function (v) { n.attitude = v; onCh(); })));
    g.appendChild(P.field('Status', selectOf(P.STATUSES, n.status, '—', function (v) { n.status = v; onCh(); })));
    g.appendChild(P.field('Found at', selectOf(P.pool('loc', own).map(function (x) { return [x.id, x.name || 'Unnamed location']; }), n.foundAt, '— nowhere in particular —', function (v) { n.foundAt = v; onCh(); })));
    w.appendChild(g);
    // Personality (traits, ideals, bonds, flaws – two by two where there is room) and History:
    // shown when they have text or after "+ Personality" / "+ History", like the stat block and inventory
    var who0 = (n.name || 'this person').trim() || 'this person';
    function textSec(key, title, keys) {
      var has = function () { return keys.some(function (k) { return (n[k] || '').trim(); }); };
      if (!has() && !P.openSec[key]) return false;
      var sec = el('div', 'psec ppersec');
      sec.appendChild(P.secHead(title, 'the ' + title.toLowerCase(), has, function () {
        var old = keys.map(function (k) { return n[k]; }); keys.forEach(function (k) { n[k] = ''; });
        return function () { keys.forEach(function (k, i) { n[k] = old[i]; }); };
      }, key, function () { onCh(true); }, who0));
      var pt = el('div', 'grid ppers');
      ECSchema.PERSONALITY.filter(function (x) { return keys.indexOf(x[0]) > -1; }).forEach(function (x) {
        var t = el('textarea'); t.rows = x[0] === 'history' ? 3 : 2; t.placeholder = x[2];
        var f = P.field(x[0] === 'history' ? '' : x[1], P.bindText(t, n, x[0], onCh)); if (x[0] === 'history') { f.classList.add('wide'); t.setAttribute('aria-label', 'History'); }
        pt.appendChild(f);
      });
      sec.appendChild(pt); w.appendChild(sec);
      return true;
    }
    var kPers = n.id + ':pers', kHist = n.id + ':hist';
    var showPers = textSec(kPers, 'Personality', ['traits', 'ideals', 'bonds', 'flaws']), showHist = textSec(kHist, 'History', ['history']);
    var kSb = n.id + ':sb', kInv = n.id + ':inv', who = (n.name || 'this person').trim() || 'this person';
    var showSb = !!n.monster || P.openSec[kSb], showInv = P.hasLoot(n) || P.openSec[kInv];
    // Stat block: a monster from the Builder (a copy is kept for share links and deleted monsters)
    var sb = el('div', 'psec pnpcsb');
    sb.appendChild(P.secHead('Stat block', 'the stat block', function () { return !!n.monster; }, function () { var m = n.monster; n.monster = null; return function () { n.monster = m; }; }, kSb, function () { onCh(true); }, who));
    if (n.monster) {
      var li = el('div', 'pnpcmon'), d = P.monNow(n.monster) || {};
      var ob = btn('', 'Show or hide the stat block', function () { var x = li.querySelector('.sb'); if (x) x.remove(); else li.appendChild(P.card('monster', function () { return P.monNow(n.monster); })); }, 'open');
      ob.appendChild(el('b', '', (d.basic && d.basic.name) || n.monster.name || 'Unnamed monster'));
      ob.appendChild(el('span', '', n.monster.ref && window.Monsters && Monsters.find(n.monster.ref) ? '' : ' · copy'));
      var top = el('div', 'top'); top.appendChild(ob);
      li.appendChild(top); sb.appendChild(li);
    } else {
      var key = 'npc:' + n.id, row = el('div', 'paddmon'), wrap = el('div', 'vpick');
      var s = el('input', 'pnsearch'); s.placeholder = '+ Link a monster from your list…'; s.setAttribute('aria-label', 'Link a stat block'); s.autocomplete = 'off';
      var pick = el('ul', 'vpicklist'); pick.hidden = true;
      var drawPick = function () {
        var f = s.value.trim().toLowerCase(); pick.innerHTML = '';
        var list = (window.Monsters ? Monsters.list() : []).filter(function (m) { return (!f || (m.name || '').toLowerCase().indexOf(f) > -1) && (P.srdOn[key] !== false || !m.source); })
          .sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); }).slice(0, 60);
        if (!list.length) { pick.innerHTML = '<li class="empty">' + (f ? 'No match.' : 'No monsters yet – make one in the Builder.') + '</li>'; return; }
        list.forEach(function (m) {
          var li2 = el('li'), bb = el('button'); bb.type = 'button';
          bb.appendChild(el('b', '', m.name || 'Unnamed monster')); bb.appendChild(el('span', '', ' CR ' + (m.cr || '?') + (m.source ? ' · ' + m.source : '')));
          bb.onmousedown = function (e) { e.preventDefault(); };
          bb.onclick = function () { n.monster = { ref: m.id, name: m.name, data: JSON.parse(JSON.stringify(m.data)) }; onCh(true); };
          li2.appendChild(bb); pick.appendChild(li2);
        });
      };
      s.onfocus = function () { drawPick(); pick.hidden = false; };
      s.oninput = drawPick;
      s.onblur = function () { setTimeout(function () { pick.hidden = true; }, 150); };
      s.onkeydown = function (e) { if (e.key === 'Enter') { var f = pick.querySelector('button'); if (f) f.click(); } if (e.key === 'Escape') s.blur(); };
      wrap.appendChild(s); wrap.appendChild(pick); row.appendChild(wrap);
      row.appendChild(P.srdSwitch(key, function () { s.focus(); drawPick(); pick.hidden = false; }));
      sb.appendChild(row);
    }
    if (showSb) w.appendChild(sb);
    var inv = el('div', 'psec pinv');
    inv.appendChild(P.secHead('Inventory', 'the inventory', function () { return P.hasLoot(n); }, function () { return P.takeLoot(n); }, kInv, function () { onCh(true); }, who));
    P.lootFields(inv, n, 'inv:' + n.id, function () { onCh(); }, function () { onCh(true); });
    if (showInv) w.appendChild(inv);
    if (!showSb || !showInv || !showPers || !showHist) {
      var ab = el('div', 'paddsec');
      if (!showPers) ab.appendChild(btn('+ Personality', 'Personality traits, ideals, bonds and flaws', function () { P.openSec[kPers] = true; onCh(true); }, 'ghost'));
      if (!showHist) ab.appendChild(btn('+ History', 'Where they come from, what happened to them', function () { P.openSec[kHist] = true; onCh(true); }, 'ghost'));
      if (!showSb) ab.appendChild(btn('+ Stat block', 'Link a monster from your list as stat block', function () { P.openSec[kSb] = true; onCh(true); }, 'ghost'));
      if (!showInv) ab.appendChild(btn('+ Inventory', 'Coins, items and magic items this person carries', function () { P.openSec[kInv] = true; onCh(true); }, 'ghost'));
      w.appendChild(ab);
    }
    return w;
  }
  function locationAdv(n, own, onCh) {
    P.locDefaults(n);
    var list = P.pool('loc', own), w = el('div', 'padv'), g = el('div', 'grid');
    g.appendChild(P.field('Type', selectOf(P.LTYPES.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.ltype, '—', function (v) { n.ltype = v; onCh(true); })));
    if (n.ltype === 'custom') { var ct = el('input'); ct.placeholder = 'e.g. Floating island'; g.appendChild(P.field('Custom type', P.bindText(ct, n, 'ltypeCustom', onCh))); }
    g.appendChild(P.field('Environment', selectOf(P.ENVS.map(function (x) { return [x, x]; }).concat([['custom', 'Custom…']]), n.env, '—', function (v) { n.env = v; onCh(true); })));
    if (n.env === 'custom') { var ce = el('input'); ce.placeholder = 'e.g. Volcanic'; g.appendChild(P.field('Custom environment', P.bindText(ce, n, 'envCustom', onCh))); }
    // Inside: any other location except itself and the places inside it (no loops)
    var below = {}; (function mark(id) { list.forEach(function (x) { if (x.parent === id && x.adv && !below[x.id] && x.id !== n.id) { below[x.id] = 1; mark(x.id); } }); })(n.id);
    var opts = list.filter(function (x) { return x.id !== n.id && !below[x.id]; }).map(function (x) { return [x.id, (x.name || 'Unnamed location') + (P.ltypeOf(x) ? ' (' + P.ltypeOf(x) + ')' : '')]; });
    g.appendChild(P.field('Inside', selectOf(opts, n.parent, '— nowhere —', function (v) { n.parent = v; if (!v) n.capitalOf = ''; onCh(true); })));
    var anc = P.ancestors(n, list);
    if (anc.length) g.appendChild(P.field('Capital of', selectOf(anc.map(function (a) { return [a.id, a.name || 'Unnamed location']; }), anc.some(function (a) { return a.id === n.capitalOf; }) ? n.capitalOf : '', '— not a capital —', function (v) { n.capitalOf = v; onCh(); })));
    w.appendChild(g);
    // Treasure: coins, items and magic items kept at this place (added with a button)
    var kT = n.id + ':tre', showT = P.hasLoot(n) || P.openSec[kT];
    var tr = el('div', 'psec pinv ptreas');
    tr.appendChild(P.secHead('Treasure', 'the treasure', function () { return P.hasLoot(n); }, function () { return P.takeLoot(n); }, kT, function () { onCh(true); }, (n.name || 'this location').trim() || 'this location'));
    P.lootFields(tr, n, 'tre:' + n.id, function () { onCh(); }, function () { onCh(true); });
    // History of the place (added with a button, like the treasure)
    var kH = n.id + ':hist', showH = !!(n.history || '').trim() || P.openSec[kH];
    if (showH) {
      var hs = el('div', 'psec ppersec');
      hs.appendChild(P.secHead('History', 'the history', function () { return !!(n.history || '').trim(); }, function () { var o = n.history; n.history = ''; return function () { n.history = o; }; }, kH, function () { onCh(true); }, (n.name || 'this location').trim() || 'this location'));
      var ht = el('textarea'); ht.rows = 3; ht.placeholder = 'How it came to be, what happened here …'; ht.setAttribute('aria-label', 'History');
      var hg = el('div', 'grid ppers'), hf = P.field('', P.bindText(ht, n, 'history', onCh)); hf.classList.add('wide'); hg.appendChild(hf); hs.appendChild(hg);
      w.appendChild(hs);
    }
    if (showT) w.appendChild(tr);
    if (!showT || !showH) {
      var ab = el('div', 'paddsec');
      if (!showH) ab.appendChild(btn('+ History', 'How it came to be, what happened here', function () { P.openSec[kH] = true; onCh(true); }, 'ghost'));
      if (!showT) ab.appendChild(btn('+ Treasure', 'Coins, items and magic items kept at this place', function () { P.openSec[kT] = true; onCh(true); }, 'ghost'));
      w.appendChild(ab);
    }
    return w;
  }
  // Dropdown of people or locations, with "New …" at the end
  // Moves a person / location of the open session into its campaign (same id: blocks, story parts
  // and @mentions keep working). Same name already in the campaign: use that one, or keep both.
  function toCampaign(kind, n) {
    var K = P.KINDS[kind], p = P.cur;
    if (!p || !p.campaignId) return;
    if (!n.name.trim()) { ecAlert('Give the ' + K.one + ' a name first.'); return; }
    var c = window.ECCampaigns && ECCampaigns.edit(p.campaignId); if (!c) { ecAlert('The campaign was not found.'); return; }
    var same = c[K.list].filter(function (x) { return x.name.trim().toLowerCase() === n.name.trim().toLowerCase(); })[0];
    // a location inside places that exist only in this session: they can come along
    var extra = [];
    if (kind === 'loc') {
      var up = P.ancestors(n, P.pool('loc', p)).filter(function (a) { return p.locations.indexOf(a) > -1; });
      if (up.length) return ecConfirm('"' + n.name + '" lies inside ' + up.map(function (a) { return '"' + (a.name || 'Unnamed location') + '"'; }).join(' → ') + ', which ' + (up.length === 1 ? 'is' : 'are') + ' only in this session. Move ' + (up.length === 1 ? 'it' : 'them') + ' to the campaign too?',
        up.length === 1 ? 'Yes, move it too' : 'Yes, move them too', 'No, only "' + n.name + '"').then(function (yes) { if (yes) extra = up; go(); });
    }
    return go();
    function finish(target) {
      if (target) {   // use the campaign's entry: add the text, point everything here to it
        var d = n.description.trim();
        if (d && target.description.indexOf(d) < 0) target.description = (target.description.trim() ? target.description.trim() + '\n\n' : '') + d;
        p.blocks.forEach(function (b) {
          if (kind === 'loc' && b.locationId === n.id) { b.locationId = target.id; b.locationName = target.name; }
          b.story.forEach(function (s) { if (s.npcId === n.id) { s.npcId = target.id; s.npcName = target.name; } if (s.locId === n.id) { s.locId = target.id; s.locName = target.name; } });
        });
        if (kind === 'loc') p.locations.concat(extra).forEach(function (x) { if (x.parent === n.id) x.parent = target.id; if (x.capitalOf === n.id) x.capitalOf = target.id; });
      } else c[K.list].push(JSON.parse(JSON.stringify(n)));
      extra.forEach(function (a) { c.locations.push(JSON.parse(JSON.stringify(a))); });
      ECCampaigns.changed();
      // the campaign is saved first, then the entry leaves the session (nothing gets lost in between)
      Promise.resolve(ECCampaigns.persist()).then(function () {
        [n].concat(extra).forEach(function (x) { var i = p[K.list].indexOf(x); if (i > -1) p[K.list].splice(i, 1); });
        if (P.cur === p) { P.changed(true); P.msg('"' + n.name + '" is now in the campaign "' + (c.name || 'Untitled campaign') + '".'); }
        else { P.S.changed(); P.S.persist(); }
      });
    }
    function go() {
    if (!same) return finish(null);
    ecPanel({
      title: '"' + same.name + '" is already in the campaign', outside: false,
      build: function (d) { d.appendChild(el('p', 'hint', 'Use the campaign\'s ' + K.one + ' (this session\'s description is added to it), or keep both?')); },
      buttons: [['Use the campaign\'s', 'use', ''], ['Keep both', 'both', 'ghost'], ['Cancel', 'cancel', 'ghost']],
      onClose: function (v) { if (v === 'use') finish(same); else if (v === 'both') finish(null); }
    });
    }
  }
  function pickSelect(kind, value, fallbackName, onPick, firstLabel) {
    var K = P.KINDS[kind], sel = el('select');
    if (firstLabel != null) { var o0 = el('option', '', firstLabel); o0.value = ''; sel.appendChild(o0); }
    P.cur[K.list].forEach(function (n) { var o = el('option', '', n.name || 'Unnamed ' + K.one); o.value = n.id; sel.appendChild(o); });
    var ce = P.campEntries(kind, P.cur);
    if (ce.length) { var og = el('optgroup'); og.label = 'From the campaign'; ce.forEach(function (n) { var o = el('option', '', n.name || 'Unnamed ' + K.one); o.value = n.id; og.appendChild(o); }); sel.appendChild(og); }
    if (value && !P.findIn(kind, value)) { var ox = el('option', '', (fallbackName || 'Removed ' + K.one) + ' (not in list)'); ox.value = value; sel.insertBefore(ox, firstLabel != null ? sel.children[1] || null : sel.firstChild); }
    var on = el('option', '', 'New ' + K.one + '…'); on.value = '__new'; sel.appendChild(on);
    sel.value = value || '';
    sel.onchange = function () {
      var v = sel.value;
      if (v === '__new') {
        var own = P.cur;
        ecPrompt('Name of the new ' + K.one + ':').then(function (name) {
          if (!name || !name.trim() || P.cur !== own) { sel.value = value || ''; return; }
          var n = { id: newId(), name: name.trim(), description: '' }; P.cur[K.list].push(n);
          onPick(n.id); P.changed(true);
        });
        return;
      }
      onPick(v);
    };
    return sel;
  }
})(window.ECPrep);

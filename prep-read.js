// Session Prep – read mode: the session ready to run, the side list, @mentions, popups.
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
(function (P) {
  var $ = function (i) { return document.getElementById(i); };
  // Functions used by the other Session Prep files
  P.drawRead = drawRead; P.infoPopup = infoPopup; P.ql = ql; P.qlPopup = qlPopup; P.readHtml = readHtml; P.setAll = setAll; P.sideHtml = sideHtml;
  P.toggleNpcSb = toggleNpcSb; P.pcPopup = pcPopup; P.txtL = txtL; P.wireSplit = wireSplit;

  function ql(kind, id, labelHtml) { return '<button type="button" class="ql ql-' + kind + '" data-k="' + kind + '" data-id="' + esc(id) + '" title="' + (kind === 'pc' ? 'Show the character' : 'Show in the list') + '">' + labelHtml + '</button>'; }
  // Text with line breaks and @mentions of people/locations as quicklinks
  function txtL(s) {
    var h = esc(s || '');
    if (P.owner() && h.indexOf('@') > -1) {
      var names = [];
      ['npc', 'loc'].forEach(function (k) { P.pool(k).forEach(function (x) { if (x.name.trim()) names.push({ k: k, id: x.id, name: esc(x.name.trim()) }); }); });
      // players: the character's or the player's name (a person or place with the same name comes first)
      var taken = {}; names.forEach(function (x) { taken[x.name.toLowerCase()] = 1; });
      P.players().forEach(function (m) {
        [m.name, m.player].forEach(function (nm) { nm = esc((nm || '').trim()); if (nm && !taken[nm.toLowerCase()]) { taken[nm.toLowerCase()] = 1; names.push({ k: 'pc', id: m.id, name: nm }); } });
      });
      names.sort(function (a, b) { return b.name.length - a.name.length; });
      if (names.length) {
        var re = new RegExp('@(' + names.map(function (n) { return P.escRe(n.name); }).join('|') + ')', 'gi');
        h = h.replace(re, function (m, g) { var n = names.filter(function (x) { return x.name.toLowerCase() === g.toLowerCase(); })[0]; return ql(n.k, n.id, g); });
      }
    }
    return h.replace(/\r?\n/g, '<br>').replace(/\t+/g, '<span class="tab">$&</span>');   // tabs keep their width
  }
  P.openB = {}; P.openE = {};   // read mode: which blocks / side entries are expanded (default: all collapsed)
  // Read mode: path, environment, capital, places inside, people there and treasure (side list and popup)
  function locationRead(n, list, npcs) {
    var h = '', anc = P.ancestors(n, list).reverse();
    function lk(x) { return ql('loc', x.id, esc(x.name || 'Unnamed location')); }   // other places can be clicked
    if (anc.length) h += '<p class="rpath">' + anc.concat([n]).map(function (x) { return (x === n ? '<b>' + esc(x.name || 'Unnamed location') + '</b>' : lk(x)) + (P.isCapital(x, list) ? ' (capital)' : ''); }).join(' → ') + '</p>';
    var facts = [P.ltypeOf(n), P.envOf(n)].filter(Boolean);
    if (facts.length) h += '<p class="rfacts">' + esc(facts.join(' · ')) + '</p>';
    var caps = list.filter(function (x) { return x.capitalOf === n.id && P.isCapital(x, list); });
    if (caps.length) h += '<p><b class="k">Capital</b> ' + caps.map(lk).join(', ') + '</p>';
    var kids = list.filter(function (x) { return x.adv && x.parent === n.id && x.id !== n.id; });
    if (kids.length) h += '<p><b class="k">Places here</b> ' + kids.map(function (x) { return lk(x) + (P.ltypeOf(x) ? ' <span class="rspec">(' + esc(P.ltypeOf(x)) + ')</span>' : ''); }).join(', ') + '</p>';
    var who = (npcs || []).filter(function (x) { return x.adv && x.foundAt === n.id; });
    if (who.length) h += '<p><b class="k">People here</b> ' + who.map(function (x) { return ql('npc', x.id, esc(x.name || 'Unnamed person')); }).join(', ') + '</p>';
    if (n.adv) {
      var tre = [P.coinStr(n.coins)].concat(P.lootTexts(n)).concat((n.items || []).map(function (x) { return P.itemNow(x).name || 'Unnamed item'; })).filter(Boolean);
      if (tre.length) h += '<p class="rinv"><b class="k">Treasure</b> ' + esc(tre.join(' · ')) + '</p>';
    }
    return h;
  }
  // Read mode: the extra lines of an advanced person (side list and popup)
  function personRead(n, locs) {
    var kind = [n.size, n.ctype ? n.ctype.toLowerCase() : ''].filter(Boolean).join(' ');
    var h = '', facts = [kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : '', n.role, P.labelOf(P.ATTITUDES, n.attitude), P.labelOf(P.STATUSES, n.status)].filter(Boolean);
    if (facts.length) h += '<p class="rfacts">' + esc(facts.join(' · ')) + '</p>';
    var at = P.locById(locs || [], n.foundAt);
    if (at) h += '<p><b class="k">Found at</b> ' + ql('loc', at.id, esc(at.name || 'Unnamed location')) + '</p>';
    var inv = [P.coinStr(n.coins)].concat(P.lootTexts(n)).concat((n.items || []).map(function (x) { return P.itemNow(x).name || 'Unnamed item'; })).filter(Boolean);
    if (inv.length) h += '<p class="rinv"><b class="k">Inventory</b> ' + esc(inv.join(' · ')) + '</p>';
    if (n.monster) { var d = P.monNow(n.monster) || {}; h += '<p><button type="button" class="rnpcsb" data-id="' + esc(n.id) + '">Stat block: ' + esc((d.basic && d.basic.name) || n.monster.name || 'Monster') + '</button></p>'; sideMons[n.id] = n.monster; }
    return h;
  }
  // After the description: personality traits, ideals, bonds, flaws and history of an advanced person,
  // the history of an advanced place
  function personMore(n, k) {
    if (!n.adv) return '';
    var keys = k === 'loc' ? [['history', 'History']] : ECSchema.PERSONALITY;
    return keys.map(function (x) { return (n[x[0]] || '').trim() ? '<p class="rpers"><b class="k">' + x[1] + '</b> ' + txtL(n[x[0]]) + '</p>' : ''; }).join('');
  }
  var sideMons = {};
  // Opens / closes the stat block under a "Stat block: …" button in the read view or the popup
  function toggleNpcSb(b) {
    var nx = b.parentNode.nextElementSibling;
    if (nx && nx.classList.contains('sb')) { nx.remove(); return; }
    var m = sideMons[b.dataset.id]; if (!m) return;
    b.parentNode.parentNode.insertBefore(P.card('monster', function () { return P.monNow(m); }), b.parentNode.nextSibling);
  }

  function locHtml(b) {
    if (!b.locationId && !b.locationName && !b.locationNote) return '';
    var nm = b.locationId || b.locationName ? ql('loc', b.locationId || '', esc(P.nameOf('loc', b.locationId, b.locationName))) : '';
    return '<p class="rloc"><b class="k">Location</b> ' + nm + (b.locationNote ? (nm ? ' – ' : '') + txtL(b.locationNote) : '') + '</p>';
  }
  function readHtml(p, inCamp) {
    var prev = P.ctx; P.ctx = p;
    try { return readHtml0(p, inCamp); } finally { P.ctx = prev; }
  }
  function readHtml0(p, inCamp) {
    var cmp = inCamp ? null : P.campOfPrep(p);
    var h = inCamp ? '' : '<h2>' + esc(p.title || 'Untitled session') + '</h2>' + (p.date || cmp ? '<div class="sub">' + esc([cmp ? (cmp.name || 'Untitled campaign') : '', p.date].filter(Boolean).join(' · ')) + '</div>' : '');
    if (p.notes && !inCamp) h += '<p class="pnotes">' + txtL(p.notes) + '</p>';   // in the campaign view the notes are under the session title
    var tot = P.coinStr(P.coinSum(p.blocks));
    if (tot) h += '<p class="rlootsum"><b class="k">Session loot</b> ' + esc(tot) + '</p>';
    p.blocks.forEach(function (b, i) {
      h += '<details class="rblock" data-type="' + esc(b.type) + '" data-bid="' + esc(b.id) + '"' + (P.openB[b.id] ? ' open' : '') + '><summary><h3><span class="rtype">' + esc(P.typeName(b)) + '</span> ' + (i + 1) + '. ' + esc(b.title || 'Untitled') + '</h3></summary><div class="rbody">';
      h += locHtml(b);
      if (b.description) h += '<p>' + txtL(b.description) + '</p>';
      if (b.images.length) h += '<div class="rimgs">' + b.images.map(function (x) {
        return '<figure class="rimg sz-' + esc(x.size || 'm') + '">'
          + '<button type="button" class="rimgbtn" data-img="' + esc(x.id) + '" data-cap="' + esc(x.caption) + '" title="Open large">'
          + '<img data-img="' + esc(x.id) + '" alt="' + esc(x.caption || 'Image') + '"></button>'
          + (x.caption ? '<figcaption>' + esc(x.caption) + '</figcaption>' : '') + '</figure>';
      }).join('') + '</div>';
      if (P.hasMon(b.type) && b.monsters.length) {
        var t = 0;
        h += '<ul class="rmons">' + b.monsters.map(function (m, j) {
          t += P.xpOf(m.data) * m.count;
          return '<li><button type="button" class="rmon" data-b="' + i + '" data-m="' + j + '" title="Show stat block">' + m.count + '× ' + esc(m.name) + '</button>'
            + ' <span>CR ' + P.crOf(m.data) + ', ' + P.xpOf(m.data).toLocaleString('en-US') + ' XP each</span></li>';
        }).join('') + '</ul>';
        var pa = P.partyOf(p), df = P.difficulty(t, pa.n, pa.lvl);
        h += '<p class="rtot"><b class="k">Encounter</b> ' + t.toLocaleString('en-US') + ' XP total'
          + (df ? ' · <span class="rdiff ' + df.cls + '">' + esc(df.label) + '</span> for ' + pa.n + ' character' + (pa.n == 1 ? '' : 's') + ' of level ' + pa.lvl : '') + '</p>';
      }
      var lootP = [P.coinStr(b.coins)].concat(P.lootTexts(b)).filter(Boolean);
      if (lootP.length || b.items.length) h += '<p class="rloot"><b class="k">Loot</b> ' + esc(lootP.join(' · ')) + '</p>';
      if (b.items.length) {
        h += '<ul class="rmons">' + b.items.map(function (x, j) {
          var d = P.itemNow(x);
          return '<li><button type="button" class="rmon rit" data-b="' + i + '" data-i="' + j + '" title="Show item">' + esc(d.name || 'Unnamed item') + '</button>'
            + ' <span>' + esc(P.itemInfo(d)) + '</span></li>';
        }).join('') + '</ul>';
      }
      if (P.hasRid(b.type)) {
        var hints = b.riddle.hints.filter(function (x) { return String(x).trim(); });
        if (hints.length) h += '<details class="rdet"><summary>Hints (' + hints.length + ')</summary><ol>' + hints.map(function (x) { return '<li>' + txtL(x) + '</li>'; }).join('') + '</ol></details>';
        if (b.riddle.solution) h += '<details class="rdet"><summary>Solution</summary><p>' + txtL(b.riddle.solution) + '</p></details>';
      }
      if (P.hasStory(b.type) && b.story.length) {
        h += '<div class="rstory">' + b.story.map(function (s) {
          if (s.kind === 'npc') return '<p class="rnpc">' + ql('npc', s.npcId || '', esc(P.nameOf('npc', s.npcId, s.npcName))) + ': ' + txtL(s.text) + '</p>';
          if (s.kind === 'loc') return '<p class="rlocp">' + ql('loc', s.locId || '', esc(P.nameOf('loc', s.locId, s.locName))) + ': ' + txtL(s.text) + '</p>';
          return '<p>' + txtL(s.text) + '</p>';
        }).join('') + '</div>';
      }
      h += '</div></details>';
    });
    return h;
  }
  function sideHtml(p) {
    var h = '', prev = P.ctx; P.ctx = p;
    ['npc', 'loc'].forEach(function (k) {
      var K = P.KINDS[k], arr = P.pool(k, p), cset = {};
      P.campEntries(k, p).forEach(function (n) { cset[n.id] = 1; });
      h += '<details class="rside" open><summary>' + K.label + ' (' + arr.length + ')</summary>';
      h += arr.length ? '<ul>' + arr.map(function (n) {
        return '<li data-k="' + k + '" data-id="' + esc(n.id) + '"><details' + (P.openE[n.id] ? ' open' : '') + '>'
          + '<summary title="Show details and highlight where it appears"><b>' + esc(n.name || 'Unnamed ' + K.one) + '</b>'
          + (k === 'npc' && n.adv && P.speciesOf(n) ? ' <span class="rspec">· ' + esc(P.speciesOf(n)) + '</span>' : '')
          + (k === 'npc' && n.adv && (n.status === 'dead' || n.status === 'missing') ? ' <span class="rspec">(' + esc(P.labelOf(P.STATUSES, n.status).toLowerCase()) + ')</span>' : '')
          + (k === 'loc' && P.ltypeOf(n) ? ' <span class="rspec">· ' + esc(P.ltypeOf(n)) + (P.isCapital(n, arr) ? ', capital' : '') + '</span>' : '')
          + (cset[n.id] ? ' <i class="ctag">campaign</i>' : '') + '</summary>'
          + (function () {
            var x = (k === 'npc' && n.adv ? personRead(n, P.pool('loc', p)) : '') + (k === 'loc' ? locationRead(n, arr, P.pool('npc', p)) : '') + (n.description ? txtL(n.description) : '') + personMore(n, k);
            return x ? '<div>' + x + '</div>' : '<div class="rempty">No description.</div>';
          })() + '</details></li>';
      }).join('') + '</ul>'
        : '<p class="rempty">No ' + K.label.toLowerCase() + ' yet.</p>';
      h += '</details>';
    });
    P.ctx = prev;
    return h;
  }
  function setAll(on) {
    var rv = $('pRead'); if (!rv) return;
    [].forEach.call(rv.querySelectorAll('details.rblock, details.rsess, .pside li > details, details.rside'), function (d) { d.open = on || d.classList.contains('rside'); if (d.classList.contains('rsess')) P.openS[d.dataset.sid] = d.open; });
    P.hydrate(rv);
  }
  // Drag the bar between main column and side list to change their widths
  function sideW() { var v = Number(lsGet('ec-pside-w')); return v >= 200 ? v : 320; }
  function wireSplit(grid) {
    if (!grid) return;
    var bar = grid.querySelector('.psplit'), side = grid.querySelector('.pside');
    grid.style.setProperty('--psw', sideW() + 'px');
    bar.title = 'Drag to resize – double-click to reset';
    bar.setAttribute('role', 'separator'); bar.setAttribute('aria-orientation', 'vertical'); bar.tabIndex = 0;
    function set(w) { var max = Math.max(260, grid.clientWidth - 320); w = Math.round(Math.min(max, Math.max(200, w))); grid.style.setProperty('--psw', w + 'px'); return w; }
    bar.addEventListener('pointerdown', function (e) {
      e.preventDefault(); bar.setPointerCapture(e.pointerId); document.body.classList.add('dragging');
      var x0 = e.clientX, w0 = side.offsetWidth, w = w0;
      function mv(ev) { w = set(w0 - (ev.clientX - x0)); }
      function up() { bar.removeEventListener('pointermove', mv); bar.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); lsSet('ec-pside-w', String(w)); }
      bar.addEventListener('pointermove', mv); bar.addEventListener('pointerup', up);
    });
    bar.addEventListener('dblclick', function () { set(320); lsSet('ec-pside-w', '320'); });
    bar.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0; if (!d) return;
      e.preventDefault(); lsSet('ec-pside-w', String(set(side.offsetWidth + d)));
    });
  }
  function clearMarks(rv) { [].forEach.call(rv.querySelectorAll('.hl,.hl-src'), function (x) { x.classList.remove('hl', 'hl-src'); }); }
  function prepAt(node) { var s = node.closest('[data-sid]'); if (!s) return P.cur; return P.sessionsOf(P.campId).filter(function (x) { return x.p.id === s.dataset.sid; }).map(function (x) { return x.p; })[0] || P.cur; }
  function drawRead() {
    var rv = $('pRead'); if (!rv) return;
    if (P.campId) { var c = P.curCamp(); if (!c) return; rv.innerHTML = '<div class="pgrid"><div class="pmain pread">' + P.campReadHtml(c) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(c) + '</aside></div>'; }
    else { if (!P.cur) return; rv.innerHTML = '<div class="pgrid"><div class="pmain pread">' + readHtml(P.cur) + '</div><div class="psplit"></div><aside class="pside">' + sideHtml(P.cur) + '</aside></div>'; }
    wireSplit(rv.querySelector('.pgrid'));
    // remember what is expanded (toggle does not bubble -> capture)
    P.hydrate(rv);
    rv.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d.matches && d.matches('details.rblock')) { P.openB[d.dataset.bid] = d.open; if (d.open) P.hydrate(d); }
      else if (d.matches && d.matches('details.rsess')) { P.openS[d.dataset.sid] = d.open; if (d.open) P.hydrate(d); }
      else if (d.matches && d.matches('.pside li > details')) P.openE[d.parentNode.dataset.id] = d.open;
    }, true);
    rv.onclick = function (e) {
      var os = e.target.closest('.ropen');
      if (os) { var sx = P.sessionsOf(P.campId).filter(function (x) { return x.p.id === os.dataset.sid; })[0]; if (sx) P.openPrep(sx.p, sx.where); return; }
      var ib = e.target.closest('.rimgbtn');
      if (ib) { ECImages.open(ib.dataset.img, ib.dataset.cap); return; }
      var mon = e.target.closest('.rmon');
      if (mon) {
        var li = mon.parentNode, ex = li.querySelector('.sb');
        if (ex) { ex.remove(); return; }
        var pp = prepAt(mon);
        if (mon.classList.contains('rit')) { li.appendChild(P.itemCard(pp.blocks[Number(mon.dataset.b)].items[Number(mon.dataset.i)])); return; }
        li.appendChild(P.monsterCard(pp.blocks[Number(mon.dataset.b)].monsters[Number(mon.dataset.m)])); return;
      }
      var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
      // Quicklink in the text -> mark the entry in the side list
      var q = e.target.closest('.ql');
      if (q) {
        if (q.dataset.k === 'pc') { pcPopup(q.dataset.id); return; }
        if (qlPopup(rv, q)) return;   // phone / narrow: a popup instead of scrolling to the list
        clearMarks(rv); q.classList.add('hl');
        var it = rv.querySelector('.pside li[data-k="' + q.dataset.k + '"][data-id="' + q.dataset.id + '"]');
        if (it) { it.classList.add('hl'); it.closest('details.rside').open = true; it.querySelector('details').open = true; it.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
        return;
      }
      // Entry in the side list -> mark everywhere it appears (click again to clear)
      var s = e.target.closest('.pside li[data-id]');
      if (s && !e.target.closest('li > details > div')) {
        var det = s.querySelector('details'), onSum = !!e.target.closest('summary'), willOpen = !det.open;
        if (!onSum) det.open = willOpen;          // click on the row (not the name) also toggles
        clearMarks(rv);
        if (!willOpen) return;                    // closing = clear the highlight
        s.classList.add('hl', 'hl-src');
        var hits = rv.querySelectorAll('.pmain .ql[data-k="' + s.dataset.k + '"][data-id="' + s.dataset.id + '"]');
        [].forEach.call(hits, function (x) { x.classList.add('hl'); var bl = x.closest('details.rblock'); if (bl && !bl.open) bl.open = true; var ss = x.closest('details.rsess'); if (ss && !ss.open) ss.open = true; });
        if (hits.length) setTimeout(function () { hits[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 30);
      }
    };
  }
  // A person / location in the read view, shown as a popup when the side list is not beside the text
  // (phones, narrow windows). Returns false when the side list is beside it (then the list is used).
  function qlPopup(root, q) {
    var side = root.querySelector('.pside');
    if (!side || getComputedStyle(side).position === 'sticky') return false;
    var it = side.querySelector('li[data-k="' + q.dataset.k + '"][data-id="' + q.dataset.id + '"]');
    var h = el('h3'); h.innerHTML = it ? it.querySelector('summary').innerHTML : esc(q.textContent);
    var body = el('div', 'qlbody'), d = it && it.querySelector('li > details > div');
    body.innerHTML = d && d.textContent.trim() ? d.innerHTML : '<p class="hint">' + (it ? 'No description yet.' : 'Not in the list any more.') + '</p>';
    ecPanel({ cls: 'qlpop', single: 'qlpop', label: q.textContent, build: function (dl) {
      dl.appendChild(popHead(q.dataset.k, h)); dl.appendChild(body);
      dl.addEventListener('click', function (e) {
        var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
        var n = e.target.closest('.ql'); if (n) { e.preventDefault(); if (n.dataset.k === 'pc') pcPopup(n.dataset.id); else qlPopup(root, n); }   // a name inside the text
      });
    } });
    return true;
  }
  // A person / place of a campaign (or session) in a popup, without a read view behind it (World on the
  // campaign page). Names inside it open theirs; "Edit" shows it in the list on the right.
  function infoPopup(o, k, id) {
    var list = P.pool('loc', o), npcs = P.pool('npc', o), n = (k === 'npc' ? npcs : list).filter(function (x) { return x.id === id; })[0];
    if (!n) { var old = document.querySelector('dialog.qlpop'); if (old) old.remove(); return; }
    var t = k === 'loc' ? P.ltypeOf(n) + (P.isCapital(n, list) ? (P.ltypeOf(n) ? ', ' : '') + 'capital' : '') : (n.adv ? P.speciesOf(n) : '');
    var h = el('h3', '', n.name || (k === 'npc' ? 'Unnamed person' : 'Unnamed location')); if (t) h.appendChild(el('span', 'rspec', ' · ' + t));
    var body = el('div', 'qlbody'), prev = P.ctx; P.ctx = o;
    try { body.innerHTML = (k === 'loc' ? locationRead(n, list, npcs) : n.adv ? personRead(n, list) : '') + (n.description ? txtL(n.description) : '') + personMore(n, k); } finally { P.ctx = prev; }
    if (!body.textContent.trim()) body.innerHTML = '<p class="hint">No description yet.</p>';
    var dl = ecPanel({ cls: 'qlpop', single: 'qlpop', label: n.name || '', build: function (d) {
      d.appendChild(popHead(k, h)); d.appendChild(body);
      d.addEventListener('click', function (e) {
        var nsb = e.target.closest('.rnpcsb'); if (nsb) { toggleNpcSb(nsb); return; }
        var q = e.target.closest('.ql'); if (q) { e.preventDefault(); if (q.dataset.k === 'pc') pcPopup(q.dataset.id); else infoPopup(o, q.dataset.k, q.dataset.id); }
      });
    }, buttons: [btn('Edit', 'Show it in the list to edit it', function () { dl.close(); P.reveal(id); }, 'ghost'), ['Close', 'close', '']] });
  }
  // Head of a person / place popup: "Person" / "Location" and the name
  function popHead(k, h) { var head = el('div', 'qlhead'); head.appendChild(el('span', 'qlkind', k === 'npc' ? 'Person' : k === 'pc' ? 'Player character' : 'Location')); head.appendChild(h); return head; }
  // A player character (@mention of the party): player, class & level, notes
  function pcPopup(id) {
    var c = (window.ECCampaigns ? ECCampaigns.list() : []).map(function (x) { return x.p; }).filter(function (x) { return (x.party || []).some(function (m) { return m.id === id; }); })[0];
    if (!c) return;
    var m = c.party.filter(function (x) { return x.id === id; })[0];
    var h = el('h3', '', m.name || m.player || 'Unnamed character'); if (m.cls) h.appendChild(el('span', 'rspec', ' · ' + m.cls));
    var body = el('div', 'qlbody'), prev = P.ctx; P.ctx = c;
    try {
      body.innerHTML = (m.player ? '<p><b class="k">Player</b> ' + esc(m.player) + '</p>' : '') + (m.cls ? '<p><b class="k">Class &amp; level</b> ' + esc(m.cls) + '</p>' : '')
        + (m.notes ? '<p class="rtab">' + txtL(m.notes) + '</p>' : '');
    } finally { P.ctx = prev; }
    if (!body.textContent.trim()) body.innerHTML = '<p class="hint">No details yet.</p>';
    var dl = ecPanel({ cls: 'qlpop', single: 'qlpop', label: m.name || m.player || '', build: function (d) {
      d.appendChild(popHead('pc', h)); d.appendChild(body);
      d.addEventListener('click', function (e) { var q = e.target.closest('.ql'); if (!q) return; e.preventDefault(); if (q.dataset.k === 'pc') pcPopup(q.dataset.id); else infoPopup(c, q.dataset.k, q.dataset.id); });
    }, buttons: [btn('Party list', 'Open the campaign with the party list', function () { dl.close(); P.openCamp(c.id); }, 'ghost'), ['Close', 'close', '']] });
  }
})(window.ECPrep);

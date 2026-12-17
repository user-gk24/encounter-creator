// Import of different JSON formats + import dialog.
// Understands: Encounter Creator stat blocks (single or list) and SRD 5.2 monsters (single or list).
(function () {
  var $ = function (i) { return document.getElementById(i); };
  var capW = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
  var sgn = function (n) { return (n >= 0 ? '+' : '') + n; };
  var abMod = function (v) { return Math.floor((v - 10) / 2); };
  var SKILL_AB = {}; SKILLS.forEach(function (k) { SKILL_AB[k[0]] = k[1]; });
  var SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'];

  function isEC(o) { return o && typeof o === 'object' && o.format === 'EncounterCreatorStatBlock'; }
  function isSRD(o) { return o && typeof o === 'object' && typeof o.name === 'string' && o.stats && ('creatureType' in o || 'challenge' in o) && (o.actions || o.traits); }
  function slugify(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function pbFor(cr) { var v = String(cr).indexOf('/') > -1 ? 0 : Number(cr); return v >= 1 ? 2 + Math.floor((v - 1) / 4) : 2; }
  function asObj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

  // "Spellcasting … : At Will: A, B 1/Day Each: C" -> intro text + sub-points
  function splitSpells(name, desc) {
    var subs = [];
    if (/spellcasting/i.test(name || '')) {
      var re = /(At Will|\d+\/Day(?: Each)?):\s*/g, hits = [], mt;
      while ((mt = re.exec(desc))) hits.push({ label: mt[1], start: mt.index, end: re.lastIndex });
      if (hits.length) {
        hits.forEach(function (hh, i) { subs.push({ name: hh.label, description: desc.slice(hh.end, i + 1 < hits.length ? hits[i + 1].start : desc.length).trim().replace(/[,;]$/, '') }); });
        desc = desc.slice(0, hits[0].start).trim();
      }
    }
    return { desc: desc, subs: subs };
  }
  // Creator files: split spell lists that are still one long text
  function tidyEC(o) {
    Object.keys(o.sections || {}).forEach(function (k) {
      ((o.sections[k] || {}).entries || []).forEach(function (x) {
        if (!x || (x.subs && x.subs.length)) return;
        var sp = splitSpells(x.name, String(x.description || ''));
        if (sp.subs.length) { x.description = sp.desc; x.subs = sp.subs; }
      });
    });
    return o;
  }

  // ---- SRD 5.2 -> Encounter Creator ----
  function entry(text, calc) {
    var mm = String(text).match(/^(.+?)\.\s+([\s\S]*)$/), name = mm ? mm[1] : '', desc = mm ? mm[2] : String(text), usage = '';
    if (calc) { var u = name.match(/^(.*\S)\s*\(([^()]+)\)$/); if (u) { name = u[1]; usage = u[2]; } }
    // Spell lists ("At Will: … 2/Day Each: …") become sub-points
    var sp = splitSpells(name, desc), subs = sp.subs; desc = sp.desc;
    if (!calc) return { name: name, kind: null, stat: null, attackType: null, range: null, damage: null, damageType: null, extraDamage: null, extraDamageType: null, description: desc, subs: subs };
    return { name: name, kind: '', stat: '', attackType: 'melee-weapon', range: '', damage: '', damageType: '', extraDamage: '', extraDamageType: '', bonus: '', usage: usage, save: null, custom: '', description: desc, subs: subs };
  }
  function fromSRD(m, notes) {
    var note = function (t) { notes.push({ name: m.name, msg: t }); };
    var stats = asObj(m.stats), saves = asObj(m.savingThrows), skills = asObj(m.skills);
    var pb = typeof m.proficiencyBonus === 'number' ? m.proficiencyBonus : pbFor(m.cr);
    // Size / type / swarm ("or small humanoid", "swarm of tiny beasts")
    var size = capW(String(m.size || 'medium').toLowerCase()), type = String(m.creatureType || '').toLowerCase().trim(), swarm = '';
    var orSize = type.match(/^or (tiny|small|medium|large|huge|gargantuan) (.+)$/);
    if (orSize) { var both = size + ' or ' + capW(orSize[1]); if (both === 'Medium or Small') size = both; else note('Size "' + both + '" shortened to ' + size + '.'); type = orSize[2]; }
    var sw = type.match(/^swarm of (tiny|small|medium|large|huge) (.+)$/);
    if (sw) { swarm = capW(sw[1]); type = sw[2] === 'undead' ? 'undead' : sw[2].replace(/ies$/, 'y').replace(/s$/, ''); }
    if (type && TYPES.indexOf(type) < 0) note('Creature type "' + type + '" is not in the type list.');
    // Ability scores
    var abilities = {}, missing = [];
    ABS.forEach(function (a) { if (typeof stats[a] === 'number') abilities[a] = String(stats[a]); else { abilities[a] = ''; missing.push(a.toUpperCase()); } });
    if (missing.length) note('Ability scores missing in the source: ' + missing.join(', ') + ' (marked as incomplete).');
    // Saves: proficient when total = mod + PB, other values become custom values
    var saveList = [], saveCustom = {};
    ABS.forEach(function (a) {
      if (typeof saves[a] !== 'number') return;
      var v = saves[a];
      if (typeof stats[a] !== 'number') { if (v !== 0) saveCustom[a] = String(v); return; }
      var md = abMod(stats[a]);
      if (v === md + pb) saveList.push(a); else if (v !== md) saveCustom[a] = String(v);
    });
    // Skills: proficient (mod+PB), expertise (mod+2PB) or custom value
    var skillList = [], expertise = [], skillCustom = {};
    Object.keys(skills).forEach(function (k) {
      var v = skills[k], ab = SKILL_AB[k];
      if (!ab) { note('Unknown skill "' + k + '" skipped.'); return; }
      if (typeof stats[ab] !== 'number') { skillCustom[k] = String(v); return; }
      var md = abMod(stats[ab]);
      if (v === md + pb) skillList.push(k);
      else if (v === md + 2 * pb) { skillList.push(k); expertise.push(k); }
      else skillCustom[k] = String(v);
    });
    // Damage & conditions (conditions sometimes sit in damageImmunities)
    var lowerKnown = function (v, list) { var l = String(v).toLowerCase(); return list.indexOf(l) > -1 ? l : String(v); };
    var isCond = function (v) { return CONDS.indexOf(String(v).toLowerCase().split(' (')[0].trim()) > -1; };
    var dmgList = DMG.concat(DMG_SPECIAL);
    var imm = [], cimm = [];
    (m.damageImmunities || []).forEach(function (v) { if (isCond(v)) cimm.push(lowerKnown(v, CONDS).replace(/^./, function (c) { return c.toLowerCase(); })); else imm.push(lowerKnown(v, dmgList)); });
    (m.conditionImmunities || []).forEach(function (v) { var x = lowerKnown(v, CONDS).replace(/^./, function (c) { return c.toLowerCase(); }); if (cimm.indexOf(x) < 0) cimm.push(x); });
    // Speed & senses as text
    var sp = asObj(m.speed), parts = [];
    parts.push((sp.walk || 0) + ' ft.');
    if (sp.burrow) parts.push('burrow ' + sp.burrow + ' ft.');
    if (sp.climb) parts.push('climb ' + sp.climb + ' ft.');
    if (sp.fly) parts.push('fly ' + sp.fly + ' ft.' + (sp.hover ? ' (hover)' : ''));
    if (sp.swim) parts.push('swim ' + sp.swim + ' ft.');
    var se = asObj(m.senses), sparts = [];
    ['blindsight', 'darkvision', 'tremorsense', 'truesight'].forEach(function (k) { if (se[k]) sparts.push(k + ' ' + se[k] + ' ft.'); });
    if (se.passivePerception != null) sparts.push('passive Perception ' + se.passivePerception);
    // CR
    var crIdx = CR.map(function (c) { return c[0]; }).indexOf(String(m.cr));
    if (crIdx < 0) { note('Challenge rating "' + m.cr + '" not found, set to 0.'); crIdx = 0; }
    // Entries
    var leg = (m.legendaryActions || []).slice(), legIntro = '';
    if (leg.length && /^Legendary Action Uses/i.test(leg[0])) legIntro = leg.shift();
    var actions = Array.isArray(m.actions) ? m.actions : asObj(m.actions).list || [];
    var init = typeof m.initiative === 'number' ? sgn(m.initiative) + ' (' + (10 + m.initiative) + ')' : String(m.initiative || '');
    return {
      format: 'EncounterCreatorStatBlock', version: 2, source: 'SRD 5.2',
      basic: {
        swarm: swarm, name: m.name, size: size, type: type, subtype: m.creatureSubtype || '', alignment: String(m.alignment || '').toLowerCase(),
        initiative: init, ac: String(m.ac) + (m.acNotes ? ' (' + m.acNotes + ')' : ''), speed: parts.join(', '),
        hitdie: '', hpcustom: m.hitDice ? String(m.hitDice).replace(/[−–]/g, '-').replace(/\s+/g, '') : String(m.hp || '')
      },
      abilities: abilities,
      details: {
        saves: saveList, skills: skillList, expertise: expertise, saveCustom: saveCustom, skillCustom: skillCustom,
        vulnerabilities: (m.damageVulnerabilities || []).map(function (v) { return lowerKnown(v, dmgList); }),
        resistances: (m.damageResistances || []).map(function (v) { return lowerKnown(v, dmgList); }),
        immunities: imm, conditionImmunities: cimm,
        senses: sparts.join(', '), languages: (m.languages || []).join(', '), cr: String(crIdx),
        gear: m.gear || '', xpLair: m.xpInLair ? String(m.xpInLair) : '', incomplete: missing.length > 0
      },
      sections: {
        traits: { intro: null, entries: (m.traits || []).map(function (t) { return entry(t, false); }) },
        actions: { intro: null, entries: actions.map(function (t) { return entry(t, true); }) },
        bonus: { intro: null, entries: (m.bonusActions || []).map(function (t) { return entry(t, true); }) },
        reactions: { intro: null, entries: (m.reactions || []).map(function (t) { return entry(t, true); }) },
        legendary: { intro: legIntro, entries: leg.map(function (t) { return entry(t, true); }) }
      }
    };
  }

  // Text of a file -> {monsters, notes}
  function parseText(text) {
    var clean = String(text).replace(/^﻿/, '').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl');
    var j = JSON.parse(clean), list = Array.isArray(j) ? j : [j], notes = [], out = [], srd = [], preps = [], items = [], camps = [], unknown = 0;
    list.forEach(function (o) { if (o && o.format === 'EncounterCreatorCampaign') camps.push(o); else if (o && o.format === 'EncounterCreatorSessionPrep') preps.push(o); else if (o && o.format === 'EncounterCreatorMagicItem') items.push(o); else if (isEC(o)) out.push(tidyEC(o)); else if (isSRD(o)) srd.push(o); else unknown++; });
    // SRD duplicates (old and new name for the same monster): keep the one whose slug fits the name
    var byName = {};
    srd.forEach(function (m) { (byName[m.name] = byName[m.name] || []).push(m); });
    Object.keys(byName).forEach(function (n) {
      var g = byName[n], keep = g.filter(function (m) { return m.slug === slugify(n); })[0] || g[0];
      if (g.length > 1) notes.push({ name: n, msg: 'Listed ' + g.length + '× in the file – kept "' + keep.slug + '".' });
      out.push(fromSRD(keep, notes));
    });
    if (unknown) notes.push({ name: '', msg: unknown + ' entr' + (unknown === 1 ? 'y is' : 'ies are') + ' not a stat block and were skipped.' });
    if (!out.length && !preps.length && !items.length && !camps.length) throw new Error('No stat blocks, magic items, campaigns or session preps found in this file.');
    return { monsters: out, notes: notes, preps: preps, items: items, camps: camps };
  }
  function readFiles(files) {
    var all = { monsters: [], notes: [], preps: [], items: [], camps: [] }, bad = [];
    return Promise.all([].map.call(files, function (f) {
      return f.text().then(function (t) { var r = parseText(t); all.monsters = all.monsters.concat(r.monsters); all.notes = all.notes.concat(r.notes); all.preps = all.preps.concat(r.preps || []); all.items = all.items.concat(r.items || []); all.camps = all.camps.concat(r.camps || []); })
        .catch(function (e) { bad.push(f.name + ' (' + e.message + ')'); });
    })).then(function () { if (bad.length) all.notes.push({ name: '', msg: 'Could not read: ' + bad.join(', ') }); return all; });
  }

  // ---- Actions ----
  function fname(m) { return ((m.basic.name || 'monster').trim().replace(/[^\w-]+/g, '-').toLowerCase()) + '.json'; }
  function cloudReady() { return window.ECCloud && window.ECCloud.loggedIn() && window.ECCloud.isFriend && window.ECCloud.isFriend(); }
  function openInBuilder(m) {
    return importJSONData(m).then(function (ok) { if (ok !== false) { if (window.UI) UI.show('builder'); if (typeof status === 'function') status('Stat block imported.'); } return ok; });
  }
  function addToViewer(list) {
    var items = list.map(function (m) { return { src: 'file', name: m.basic.name, data: m }; });
    if (window.Viewer.addMany) Viewer.addMany(items); else items.forEach(Viewer.add);
    if (window.UI) UI.show('viewer');
  }
  function exportFiles(list, prog) {
    return getResultsDir().then(function (dir) {
      if (!dir) throw new Error('Saving many files needs Chrome or Edge (folder access).');
      var i = 0;
      function next() {
        if (i >= list.length) return list.length;
        var m = list[i++]; prog('Exporting ' + i + ' / ' + list.length + '…');
        return saveBlob(dir, new Blob([JSON.stringify(m, null, 2)], { type: 'application/json' }), fname(m)).then(next);
      }
      return next();
    });
  }

  // ---- Dialog ----
  var dlg = document.createElement('dialog');
  dlg.className = 'cdialog impdlg';
  dlg.innerHTML = '<div class="ihead"><b class="ititle"></b><button type="button" class="link iclose" aria-label="Close">✕</button></div>'
    + '<div class="ireport"></div>'
    + '<div class="iact"><button type="button" data-a="builder" class="ghost">Open in builder</button><button type="button" data-a="viewer" class="ghost">Add to viewer</button>'
    + '<button type="button" data-a="cloud" class="ghost">Save to cloud</button><button type="button" data-a="files" class="ghost">Export as files</button></div>'
    + '<label class="iskip">If a monster with the same name is already in my list: <select><option value="skip">skip it</option><option value="replace">replace it</option><option value="both">keep both</option></select></label>'
    + '<div class="iprog"></div>'
    + '<div class="ictl"><input class="isearch" placeholder="Search…" aria-label="Search monsters"><label class="iall"><input type="checkbox" checked> Select all</label><span class="icount"></span></div>'
    + '<ul class="ilist"></ul>';
  document.body.appendChild(dlg);
  var q = function (s) { return dlg.querySelector(s); };
  var cur = [], sel = [];
  function prog(t) { q('.iprog').textContent = t; }
  function drawRows() {
    var f = q('.isearch').value.trim().toLowerCase(), ul = q('.ilist'); ul.innerHTML = '';
    cur.forEach(function (m, i) {
      if (f && (m.basic.name || '').toLowerCase().indexOf(f) < 0) return;
      var li = document.createElement('li');
      li.innerHTML = '<label><input type="checkbox"><b></b> <span class="cr"></span></label>';
      var cb = li.querySelector('input'); cb.checked = sel[i];
      cb.onchange = function () { sel[i] = cb.checked; updCount(); };
      li.querySelector('b').textContent = m.basic.name || 'Unnamed';
      li.querySelector('.cr').textContent = 'CR ' + (CR[Number(m.details.cr)] || CR[0])[0] + (m.source ? ' · ' + m.source : '') + (m.details.incomplete ? ' · incomplete' : '');
      ul.appendChild(li);
    });
    updCount();
  }
  function chosen() { return cur.filter(function (m, i) { return sel[i]; }); }
  function updCount() {
    var n = chosen().length;
    q('.icount').textContent = n + ' of ' + cur.length + ' selected';
    q('[data-a=builder]').disabled = n !== 1;
    q('[data-a=viewer]').disabled = !n;
    q('[data-a=cloud]').disabled = !n; q('[data-a=files]').disabled = !n;
    q('[data-a=viewer]').textContent = 'Add to viewer' + (n ? ' (' + n + ')' : '');
    q('[data-a=cloud]').textContent = 'Save to cloud' + (n ? ' (' + n + ')' : '');
    q('[data-a=files]').textContent = 'Export as files' + (n ? ' (' + n + ')' : '');
  }
  q('.isearch').oninput = drawRows;
  q('.iall input').onchange = function () {
    var f = q('.isearch').value.trim().toLowerCase(), on = this.checked;
    cur.forEach(function (m, i) { if (!f || (m.basic.name || '').toLowerCase().indexOf(f) > -1) sel[i] = on; });
    drawRows();
  };
  q('.iclose').onclick = function () { dlg.close(); };
  q('[data-a=builder]').onclick = function () { var m = chosen()[0]; dlg.close(); openInBuilder(m).catch(function (e) { alert('Import failed: ' + e.message); }); };
  q('[data-a=viewer]').onclick = function () {
    var l = chosen();
    if (l.length > 40 && !confirm('Add ' + l.length + ' stat blocks to the viewer? That is a lot – you can remove them again with "Clear all".')) return;
    dlg.close(); addToViewer(l);
  };
  q('[data-a=cloud]').onclick = function () {
    var l = chosen(), b = this; b.disabled = true; prog('Saving…');
    var mode = q('.iskip select').value;
    if (mode === 'replace' && !confirm('Monsters with the same name in your list will be overwritten (your own changes to them are lost). Continue?')) { b.disabled = false; prog(''); return; }
    window.ECCloud.saveMany(l, { mode: mode, onProgress: function (d, t) { prog('Saving ' + d + ' / ' + t + '…'); } })
      .then(function (r) { prog('Saved ' + r.saved + ' new' + (r.replaced ? ', replaced ' + r.replaced : '') + (r.skipped ? ', skipped ' + r.skipped + ' that already existed' : '') + '.'); })
      .catch(function (e) { prog('Saving failed: ' + e.message); }).then(function () { b.disabled = false; });
  };
  q('[data-a=files]').onclick = function () {
    var l = chosen(), b = this; b.disabled = true;
    exportFiles(l, prog).then(function (n) { prog('Exported ' + n + ' file(s) to your results folder.'); })
      .catch(function (e) { if (e && e.name !== 'AbortError') prog('Export failed: ' + e.message); }).then(function () { b.disabled = false; });
  };
  function showReport(notes) {
    var r = q('.ireport');
    if (!notes.length) { r.hidden = true; return; }
    r.hidden = false;
    r.innerHTML = '<details' + (notes.length <= 6 ? ' open' : '') + '><summary>' + notes.length + ' note(s) about this import</summary><ul></ul></details>';
    notes.forEach(function (n) { var li = document.createElement('li'); li.textContent = (n.name ? n.name + ': ' : '') + n.msg; r.querySelector('ul').appendChild(li); });
  }
  function openDialog(res, ctx) {
    cur = res.monsters; sel = cur.map(function () { return true; });
    q('.ititle').textContent = 'Import ' + cur.length + ' stat block' + (cur.length === 1 ? '' : 's');
    q('.isearch').value = ''; q('.iall input').checked = true; prog('');
    showReport(res.notes);
    var canCloud = cloudReady();
    q('[data-a=cloud]').hidden = !canCloud; q('.iskip').hidden = !canCloud;
    q('[data-a=files]').hidden = !window.FS_OK;
    [].forEach.call(dlg.querySelectorAll('.iact button'), function (b) { b.className = b.dataset.a === ctx ? '' : 'ghost'; });
    drawRows();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  // Entry point for all import buttons. ctx: 'builder' | 'viewer' | 'cloud'
  function handle(res, ctx) {
    // Session preps are opened in the Session Prep tab
    var pp = res.preps && res.preps.length && window.Prep ? window.Prep.importPreps(res.preps) : null;
    var cp = res.camps && res.camps.length && window.Prep && window.Prep.importCampaigns ? window.Prep.importCampaigns(res.camps) : null;
    if (cp) pp = cp;
    // Magic items go to the Magic Items tab (or the viewer)
    var ip = res.items && res.items.length && window.MagicItems ? window.MagicItems.importItems(res.items, ctx) : null;
    if (!res.monsters.length) return Promise.resolve(ip || pp);
    if (ctx === 'prep' || ctx === 'items') ctx = 'viewer';
    var single = res.monsters.length === 1 && !res.notes.some(function (n) { return !n.name; });
    if (single && ctx === 'builder') return openInBuilder(res.monsters[0]).then(function () {
      if (res.notes.length) alert('Imported with notes:\n• ' + res.notes.map(function (n) { return n.msg; }).join('\n• '));
    });
    if (single && ctx === 'viewer') { addToViewer(res.monsters); return Promise.resolve(); }
    if (single && ctx === 'cloud' && cloudReady()) return window.ECCloud.saveMany(res.monsters, { mode: 'both' }).then(function () {});
    openDialog(res, ctx);
    return Promise.resolve();
  }
  window.ECImport = {
    parseText: parseText,
    fromSRD: fromSRD,
    handleText: function (text, ctx) { return Promise.resolve().then(function () { return handle(parseText(text), ctx); }); },
    handleFiles: function (files, ctx) {
      return readFiles(files).then(function (res) {
        if (!res.monsters.length && !res.preps.length && !res.items.length && !(res.camps || []).length) throw new Error(res.notes.map(function (n) { return n.msg; }).join('\n') || 'No stat blocks found.');
        return handle(res, ctx);
      });
    }
  };
})();

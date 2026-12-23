// Data formats in one place: the defaults of every kind of entry, and the data version.
//
// Every saved entry and every exported file has a "version". When a format changes:
// raise VERSION for that kind, and add an upgrade from the old number to MIGRATE, so that
// older entries (in this browser, in the cloud, in files, behind share links) still open.
// An entry from a newer app keeps its higher number (this app never lowers it).
//
// Loaded right after shared.js. Used by prep-data.js (sessions), campaigns.js and items.js;
// the stat block format of monsters is written by app.js (collectJSON) with VERSION.monster.
var ECSchema = (function () {
  var VERSION = { session: 1, campaign: 1, item: 1, monster: 2 };
  // MIGRATE[kind][n](entry): changes an entry of version n into version n + 1 (none needed yet)
  var MIGRATE = { session: {}, campaign: {}, item: {}, monster: {} };
  function upgrade(kind, o) {
    var v = Number(o.version) || 1;
    while (v < VERSION[kind]) {
      if (MIGRATE[kind][v]) MIGRATE[kind][v](o);
      v++;
    }
    o.version = Math.max(v, Number(o.version) || 1);
    return o;
  }

  // ---- Loot (blocks, people, places) ----
  var COINS = [['cp', 'CP', 'Copper'], ['sp', 'SP', 'Silver'], ['gp', 'GP', 'Gold'], ['pp', 'PP', 'Platinum']];
  function noCoins() { return { cp: 0, sp: 0, gp: 0, pp: 0 }; }

  // ---- People and places (in sessions and campaigns) ----
  // Basic: id, name, description. "Advanced" adds the fields below when it is switched on.
  function entry(n) { n.id = n.id || newId(); n.name = n.name || ''; n.description = n.description || ''; return n; }
  // Texts of an advanced person, like on a character sheet: [key, label, placeholder]
  var PERSONALITY = [['traits', 'Personality traits', 'How they talk and act …'], ['ideals', 'Ideals', 'What they believe in …'],
    ['bonds', 'Bonds', 'People, places, promises …'], ['flaws', 'Flaws', 'Weaknesses, vices, fears …'], ['history', 'History', 'Where they come from, what happened to them …']];
  function personAdvanced(n) {
    n.ctype = n.ctype || ''; n.size = n.size || ''; n.species = n.species || ''; n.speciesCustom = n.speciesCustom || ''; n.role = n.role || ''; n.attitude = n.attitude || ''; n.status = n.status || '';
    PERSONALITY.forEach(function (x) { n[x[0]] = n[x[0]] || ''; });
    n.coins = n.coins || noCoins(); n.loot = n.loot || []; n.items = n.items || [];
    return n;
  }
  function placeAdvanced(n) {
    ['ltype', 'ltypeCustom', 'env', 'envCustom', 'parent', 'capitalOf', 'history'].forEach(function (k) { n[k] = n[k] || ''; });
    n.coins = n.coins || noCoins(); n.loot = n.loot || []; n.items = n.items || [];
    return n;
  }

  // ---- Session preps ----
  function newSession() { return { format: 'EncounterCreatorSessionPrep', version: VERSION.session, id: newId(), campaignId: '', title: '', date: '', notes: '', npcs: [], locations: [], blocks: [], updated: Date.now() }; }
  function newBlock(type) { return { id: newId(), type: type || 'story', customType: '', title: '', location: '', locationId: '', locationName: '', locationNote: '', description: '', images: [], monsters: [], items: [], coins: noCoins(), loot: [], riddle: { solution: '', hints: [] }, story: [] }; }
  function block(b, p) {
    var d = newBlock(b.type); Object.keys(d).forEach(function (k) { if (b[k] == null) b[k] = d[k]; });
    b.riddle.hints = b.riddle.hints || []; b.riddle.solution = b.riddle.solution || '';
    b.images = (b.images || []).filter(function (x) { return x && x.id; }); b.images.forEach(function (x) { x.caption = x.caption || ''; x.size = ['s', 'm', 'l', 'full'].indexOf(x.size) > -1 ? x.size : 'm'; });
    b.monsters.forEach(function (m) { m.count = Math.max(1, Number(m.count) || 1); });
    b.items = (b.items || []).filter(function (x) { return x && x.data; });
    b.coins = b.coins || {}; COINS.forEach(function (k) { b.coins[k[0]] = Math.max(0, Math.floor(Number(b.coins[k[0]]) || 0)); });
    b.loot = (b.loot || []).filter(Boolean).map(function (x) { return { text: String(x.text == null ? '' : x.text), qty: Math.max(1, Math.floor(Number(x.qty) || 1)) }; });
    b.story.forEach(function (s) { s.kind = s.kind === 'npc' || s.kind === 'loc' ? s.kind : 'text'; s.text = s.text || ''; });
    // Old free-text locations become entries of the location list
    if (b.location && !b.locationId) {
      var nm = String(b.location).trim(), ex = p.locations.filter(function (l) { return l.name.toLowerCase() === nm.toLowerCase(); })[0];
      if (!ex) { ex = { id: newId(), name: nm, description: '' }; p.locations.push(ex); }
      b.locationId = ex.id; b.locationName = ex.name; b.location = '';
    }
    return b;
  }
  function session(p) {
    p.format = 'EncounterCreatorSessionPrep'; upgrade('session', p); p.id = p.id || newId();
    p.title = p.title || ''; p.date = p.date || ''; p.notes = p.notes || ''; p.npcs = p.npcs || []; p.blocks = p.blocks || [];
    p.locations = p.locations || []; p.campaignId = p.campaignId || '';
    p.npcs.concat(p.locations).forEach(entry);
    p.blocks.forEach(function (b) { block(b, p); });
    return p;
  }

  // ---- Campaigns ----
  function newCampaign(name) {
    return { format: 'EncounterCreatorCampaign', version: VERSION.campaign, id: newId(), name: name || '', description: '', notes: '', npcs: [], locations: [], party: [], showParty: false, showLoot: false, updated: Date.now() };
  }
  function partyMember(m) { return { id: m.id || newId(), name: String(m.name || ''), player: String(m.player || ''), cls: String(m.cls || ''), notes: String(m.notes || '') }; }
  function campaign(c) {
    c.format = 'EncounterCreatorCampaign'; upgrade('campaign', c); c.id = c.id || newId();
    ['name', 'description', 'notes'].forEach(function (k) { c[k] = String(c[k] == null ? '' : c[k]); });
    c.npcs = c.npcs || []; c.locations = c.locations || [];
    c.npcs.concat(c.locations).forEach(entry);
    c.party = (c.party || []).map(partyMember);
    c.showParty = !!c.showParty; c.showLoot = !!c.showLoot;
    return c;
  }

  return {
    VERSION: VERSION, upgrade: upgrade, COINS: COINS,
    PERSONALITY: PERSONALITY, personAdvanced: personAdvanced, placeAdvanced: placeAdvanced,
    newSession: newSession, newBlock: newBlock, session: session,
    newCampaign: newCampaign, campaign: campaign
  };
})();

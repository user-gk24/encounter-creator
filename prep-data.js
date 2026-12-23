// Session Prep – data: block types, people / places helpers, loot, encounter difficulty, defaults (normalize).
// The Session Prep files share their parts through P (window.ECPrep). Loaded in this order:
// prep-data.js, prep-store.js, prep-list.js, prep-people.js, prep-editor.js, prep-read.js, prep-campaign.js, prep.js
window.ECPrep = {};
(function (P) {
  // Functions used by the other Session Prep files
  P.advDefaults = advDefaults; P.allImageIds = allImageIds; P.ancestors = ancestors; P.blockXp = blockXp; P.campEntries = campEntries;
  P.campOfPrep = campOfPrep; P.coinStr = coinStr; P.coinSum = coinSum; P.crOf = crOf; P.curCamp = curCamp; P.difficulty = difficulty; P.envOf = envOf;
  P.escRe = escRe; P.findIn = findIn; P.players = players; P.hasLoot = hasLoot; P.isCapital = isCapital; P.isOpen = isOpen; P.itemNow = itemNow; P.labelOf = labelOf;
  P.locById = locById; P.locDefaults = locDefaults; P.lootTexts = lootTexts; P.ltypeOf = ltypeOf; P.monNow = monNow; P.nameOf = nameOf;
  P.newBlock = newBlock; P.newPrep = newPrep; P.normalize = normalize; P.owner = owner; P.partyOf = partyOf; P.pool = pool; P.speciesOf = speciesOf;
  P.xpOf = xpOf;

  var TYPES = [['combat', 'Combat'], ['riddle', 'Riddle'], ['story', 'Story'], ['combat+riddle', 'Combat + Riddle'], ['lore', 'Lore'], ['other', 'Other']]; P.TYPES = TYPES;
  var typeName = function (b) { return b.type === 'other' ? (b.customType || 'Other') : (TYPES.filter(function (t) { return t[0] === b.type; })[0] || [0, 'Other'])[1]; }; P.typeName = typeName;
  var hasMon = function (t) { return t === 'combat' || t === 'combat+riddle'; }; P.hasMon = hasMon;
  var hasRid = function (t) { return t === 'riddle' || t === 'combat+riddle'; }; P.hasRid = hasRid;
  var hasStory = function (t) { return t === 'story'; }; P.hasStory = hasStory;
  function xpOf(data) { var i = Number(data && data.details && data.details.cr) || 0; return (CR[i] || CR[0])[1]; }
  function crOf(data) { var i = Number(data && data.details && data.details.cr) || 0; return (CR[i] || CR[0])[0]; }

  var KINDS = { npc: { list: 'npcs', label: 'People', one: 'person', cls: 'pnpcs', row: 'pnpc', ph: 'Who they are, look, motivation …' },
                loc: { list: 'locations', label: 'Locations', one: 'location', cls: 'plocs', row: 'ploc', ph: 'What it looks like, who is there …' } }; P.KINDS = KINDS;
  // Whose people/locations are used: a session (own + its campaign's) or a campaign
  P.ctx = null; P.campId = null;
  var BUDGET = [null, [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100], [600, 1000, 1400], [750, 1300, 1700],
    [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100], [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200],
    [3300, 5400, 7800], [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]];
  function blockXp(b) { var t = 0; b.monsters.forEach(function (m) { t += xpOf(m.data) * m.count; }); return t; }
  // -> { label, cls, budgets: [low, moderate, high] } or null (no party entered / no monsters)
  function difficulty(xp, n, lvl) {
    n = Number(n) || 0; lvl = Number(lvl) || 0;
    if (!xp || n < 1 || lvl < 1 || lvl > 20) return null;
    var bu = BUDGET[lvl].map(function (v) { return v * n; });
    var r = xp <= bu[0] ? ['Low', 'dlow'] : xp <= bu[1] ? ['Moderate', 'dmod'] : xp <= bu[2] ? ['High', 'dhigh'] : ['Above High – could be deadly', 'ddead'];
    return { label: r[0], cls: r[1], budgets: bu };
  }
  // The party for the difficulty: entered once per session; the first time taken from the campaign's party list
  function partyOf(p) {
    if (p.partyN == null && p.partyLvl == null) {
      var c = campOfPrep(p), pcs = c && c.showParty ? c.party.filter(function (m) { return m.name.trim() || m.cls.trim(); }) : [];
      if (pcs.length) {
        var lv = pcs.map(function (m) { var x = /(\d{1,2})/.exec(m.cls); return x ? +x[1] : 0; }).filter(function (v) { return v >= 1 && v <= 20; });
        p.partyN = pcs.length; p.partyLvl = lv.length ? Math.round(lv.reduce(function (a, v) { return a + v; }, 0) / lv.length) : '';
      }
    }
    return { n: p.partyN || '', lvl: p.partyLvl || '' };
  }
  function campOfPrep(p) { if (!p || !p.campaignId || !window.ECCampaigns) return null; var x = ECCampaigns.find(p.campaignId); return x ? x.p : null; }
  // for Undo: is this session / campaign still the open one?
  function isOpen(o) { return function () { return !!o && (o === P.cur || o === curCamp()); }; }
  function curCamp() { var c = window.ECCampaigns ? ECCampaigns.current() : null; return c && c.id === P.campId ? c : null; }
  function owner() { return P.ctx || (P.campId ? curCamp() : P.cur); }
  function campEntries(kind, o) { o = o || owner(); var c = o && o.format !== 'EncounterCreatorCampaign' ? campOfPrep(o) : null; return c ? c[KINDS[kind].list] : []; }
  function pool(kind, o) { o = o || owner(); if (!o) return []; return (o[KINDS[kind].list] || []).concat(campEntries(kind, o)); }
  // The player characters that can be @mentioned: the party list of the campaign (when it is kept)
  function players(o) {
    o = o || owner(); if (!o) return [];
    var c = o.format === 'EncounterCreatorCampaign' ? o : campOfPrep(o);
    return c && c.showParty ? c.party || [] : [];
  }
  function findIn(kind, id) { return pool(kind).filter(function (x) { return x.id === id; })[0] || null; }
  function nameOf(kind, id, fallback) { var x = findIn(kind, id); return x ? (x.name || (kind === 'npc' ? 'Unnamed person' : 'Unnamed location')) : (fallback || (kind === 'npc' ? 'Removed person' : 'Removed location')); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // Defaults and the format of sessions, blocks, people and places: schema.js
  function newPrep() { return ECSchema.newSession(); }
  function newBlock(type) { return ECSchema.newBlock(type); }
  function normalize(p) { return ECSchema.session(p); }
  var COINS = ECSchema.COINS; P.COINS = COINS;
  function coinStr(cn) { return ['pp', 'gp', 'sp', 'cp'].filter(function (k) { return cn && cn[k] > 0; }).map(function (k) { return cn[k].toLocaleString('en-US') + ' ' + k; }).join(', '); }
  function coinSum(blocks) { var t = { cp: 0, sp: 0, gp: 0, pp: 0 }; (blocks || []).forEach(function (b) { COINS.forEach(function (k) { t[k[0]] += (b.coins && b.coins[k[0]]) || 0; }); }); return t; }
  function lootLine(x) { return (x.qty > 1 ? x.qty + ' × ' : '') + x.text.trim(); }
  function lootTexts(b) { return (b.loot || []).filter(function (x) { return x.text.trim(); }).map(lootLine); }

  P.cur = null; P.curWhere = null; P.mode = lsGet('ec-prep-mode') === 'read' ? 'read' : 'edit';

  // Advanced only adds fields; switching back to Basic hides them but keeps them.
  var SPECIES = ['Aasimar', 'Dragonborn', 'Dwarf', 'Elf', 'Gnome', 'Goliath', 'Halfling', 'Human', 'Orc', 'Tiefling', 'Half-Elf', 'Half-Orc']; P.SPECIES = SPECIES;
  var CTYPES = ['Humanoid', 'Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Monstrosity', 'Ooze', 'Plant', 'Undead']; P.CTYPES = CTYPES;
  var SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']; P.SIZES = SIZES;
  var ATTITUDES = [['friendly', 'Friendly'], ['neutral', 'Neutral'], ['hostile', 'Hostile']]; P.ATTITUDES = ATTITUDES;
  var STATUSES = [['alive', 'Alive'], ['dead', 'Dead'], ['missing', 'Missing'], ['unknown', 'Unknown']]; P.STATUSES = STATUSES;
  function labelOf(list, v) { var x = list.filter(function (y) { return y[0] === v; })[0]; return x ? x[1] : ''; }
  function speciesOf(n) { return n.species === 'custom' ? (n.speciesCustom || '').trim() : (n.species || ''); }
  function advDefaults(n) { return ECSchema.personAdvanced(n); }
  function monNow(m) { var f = m && m.ref && window.Monsters && Monsters.find ? Monsters.find(m.ref) : null; return f ? f.data : (m ? m.data : null); }
  var LTYPES = ['Plane', 'Continent', 'Region', 'Country / Kingdom', 'Province', 'City', 'Town', 'Village', 'Hamlet', 'District', 'Castle / Fortress', 'Temple', 'Tavern / Inn', 'Shop', 'Building', 'Ruin', 'Dungeon', 'Cave', 'Forest', 'Mountain', 'Lake / River', 'Island', 'Road']; P.LTYPES = LTYPES;
  var ENVS = ['Any', 'Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Planar', 'Swamp', 'Underdark', 'Underwater', 'Urban']; P.ENVS = ENVS;
  function locDefaults(n) { return ECSchema.placeAdvanced(n); }
  function ltypeOf(n) { return !n.adv ? '' : n.ltype === 'custom' ? (n.ltypeCustom || '').trim() : (n.ltype || ''); }
  function envOf(n) { return !n.adv ? '' : n.env === 'custom' ? (n.envCustom || '').trim() : (n.env || ''); }
  function locById(list, id) { return id ? list.filter(function (x) { return x.id === id; })[0] || null : null; }
  // The places above n (nearest first), only advanced ones count; stops at loops
  function ancestors(n, list) {
    var out = [], seen = {}; seen[n.id] = 1;
    for (var x = n.adv ? locById(list, n.parent) : null; x && !seen[x.id]; x = x.adv ? locById(list, x.parent) : null) { out.push(x); seen[x.id] = 1; }
    return out;
  }
  function isCapital(n, list) { return !!(n.adv && n.capitalOf && ancestors(n, list).some(function (a) { return a.id === n.capitalOf; })); }
  function hasLoot(b) { return b.items.length > 0 || lootTexts(b).length > 0 || !!coinStr(b.coins); }
  function allImageIds(p) { var s = []; (p.blocks || []).forEach(function (b) { (b.images || []).forEach(function (x) { s.push(x.id); }); }); return s; }

  function itemNow(x) { var f = x.ref && window.MagicItems ? window.MagicItems.find(x.ref) : null; return f || x.data; }
})(window.ECPrep);

var $ = function (i) {
  return document.getElementById(i);
};

var TYPES = [
  'aberration',
  'beast',
  'celestial',
  'construct',
  'dragon',
  'elemental',
  'fey',
  'fiend',
  'giant',
  'humanoid',
  'monstrosity',
  'ooze',
  'plant',
  'undead'
];
var ALIGNS = [
  'lawful good',
  'neutral good',
  'chaotic good',
  'lawful neutral',
  'neutral',
  'chaotic neutral',
  'lawful evil',
  'neutral evil',
  'chaotic evil',
  'unaligned',
  'any alignment',
  'any non-good alignment',
  'any non-lawful alignment',
  'any non-evil alignment',
  'any chaotic alignment',
  'any evil alignment'
];
var DMG = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder'
];
var DMG_SPECIAL = [
  'bludgeoning, piercing, and slashing from nonmagical attacks',
  "bludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered",
  "bludgeoning, piercing, and slashing from nonmagical attacks that aren't adamantine"
];
var CONDS = [
  'blinded',
  'charmed',
  'deafened',
  'exhaustion',
  'frightened',
  'grappled',
  'incapacitated',
  'invisible',
  'paralyzed',
  'petrified',
  'poisoned',
  'prone',
  'restrained',
  'stunned',
  'unconscious'
];
var LEGENDARY_INTRO =
  "The monster can take 3 legendary actions, choosing from the options below. Only one legendary action can be used at a time and only at the end of another creature's turn. The monster regains spent legendary actions at the start of its turn.";

var SECS = [
  { id: 'traits', title: 'Traits', add: 'Add trait', ph: 'Trait name' },
  { id: 'actions', title: 'Actions', add: 'Add action', ph: 'Action name' },
  { id: 'bonus', title: 'Bonus Actions', add: 'Add bonus action', ph: 'Bonus action name' },
  { id: 'reactions', title: 'Reactions', add: 'Add reaction', ph: 'Reaction name' },
  { id: 'legendary', title: 'Legendary Actions', add: 'Add legendary action', ph: 'Legendary action name', intro: true }
];

var CR = [
  ['0', 10],
  ['1/8', 25],
  ['1/4', 50],
  ['1/2', 100],
  ['1', 200],
  ['2', 450],
  ['3', 700],
  ['4', 1100],
  ['5', 1800],
  ['6', 2300],
  ['7', 2900],
  ['8', 3900],
  ['9', 5000],
  ['10', 5900],
  ['11', 7200],
  ['12', 8400],
  ['13', 10000],
  ['14', 11500],
  ['15', 13000],
  ['16', 15000],
  ['17', 18000],
  ['18', 20000],
  ['19', 22000],
  ['20', 25000],
  ['21', 33000],
  ['22', 41000],
  ['23', 50000],
  ['24', 62000],
  ['25', 75000],
  ['26', 90000],
  ['27', 105000],
  ['28', 120000],
  ['29', 135000],
  ['30', 155000]
];
CR.forEach(function (c, i) {
  var o = document.createElement('option');
  o.value = i;
  o.textContent = c[0];
  $('cr').appendChild(o);
});

function fillSelect(id, list) {
  var s = $(id);
  s.innerHTML =
    '<option value="">Choose...</option>' +
    list
      .map(function (v) {
        return '<option>' + esc(v) + '</option>';
      })
      .join('');
}
fillSelect('type', TYPES);
fillSelect('align', ALIGNS);
fillSelect('hitdie', ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']);

// Multi-select dropdowns with checkboxes
function buildMulti(id, opts) {
  var box = $(id);
  box.innerHTML =
    '<details><summary class="empty">None</summary><div class="panel">' +
    opts
      .map(function (o) {
        return '<label><input type="checkbox" value="' + esc(o) + '"><span>' + esc(o) + '</span></label>';
      })
      .join('') +
    '<div class="addc"><input placeholder="Add custom…" aria-label="Add a custom entry"><button type="button" class="ghost">Add</button></div></div></details>';
  var sum = box.querySelector('summary');
  var ai = box.querySelector('.addc input'),
    ab = box.querySelector('.addc button');
  var addIt = function () {
    var v = ai.value.trim();
    if (!v) return;
    addCustomOption(id, v, true);
    ai.value = '';
    box.dispatchEvent(new Event('change', { bubbles: true }));
  };
  ab.onclick = addIt;
  ai.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addIt();
    }
  });
  box.addEventListener('change', function () {
    var v = multiValue(id);
    sum.textContent = v.length ? v.join(', ') : 'None';
    sum.className = v.length ? '' : 'empty';
  });
}
// Custom (free text) entries in a multi-select, e.g. "Charmed (except from its vampire master)"
function addCustomOption(id, v, checked) {
  var panel = $(id).querySelector('.panel'),
    ex = [].filter.call(panel.querySelectorAll('input[type=checkbox]'), function (i) {
      return i.value === v;
    })[0];
  if (ex) {
    ex.checked = ex.checked || !!checked;
    return;
  }
  var l = document.createElement('label');
  l.className = 'custom';
  l.innerHTML = '<input type="checkbox"><span></span>';
  l.querySelector('input').value = v;
  l.querySelector('input').checked = !!checked;
  l.querySelector('span').textContent = v;
  panel.insertBefore(l, panel.querySelector('.addc'));
}
function multiValue(id) {
  return [].slice.call($(id).querySelectorAll('input[type=checkbox]:checked')).map(function (i) {
    return i.value;
  });
}
buildMulti('vuln', DMG);
buildMulti('res', DMG.concat(DMG_SPECIAL));
buildMulti('imm', DMG.concat(DMG_SPECIAL));
buildMulti('cimm', CONDS);
document.addEventListener('click', function (e) {
  [].slice.call(document.querySelectorAll('.ms details[open]')).forEach(function (d) {
    if (!d.contains(e.target)) d.removeAttribute('open');
  });
});
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape')
    [].slice.call(document.querySelectorAll('.ms details[open]')).forEach(function (d) {
      d.removeAttribute('open');
    });
});

var ABS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
var SKILLS = [
  ['Acrobatics', 'dex'],
  ['Animal Handling', 'wis'],
  ['Arcana', 'int'],
  ['Athletics', 'str'],
  ['Deception', 'cha'],
  ['History', 'int'],
  ['Insight', 'wis'],
  ['Intimidation', 'cha'],
  ['Investigation', 'int'],
  ['Medicine', 'wis'],
  ['Nature', 'int'],
  ['Perception', 'wis'],
  ['Performance', 'cha'],
  ['Persuasion', 'cha'],
  ['Religion', 'int'],
  ['Sleight of Hand', 'dex'],
  ['Stealth', 'dex'],
  ['Survival', 'wis']
];
function buildChips(id, items) {
  $(id).innerHTML = items
    .map(function (it) {
      return '<label><input type="checkbox" value="' + esc(it[0]) + '" data-ab="' + it[1] + '"><span>' + esc(it[2]) + '</span></label>';
    })
    .join('');
}
buildChips(
  'saves',
  ABS.map(function (a) {
    return [a, a, a.toUpperCase()];
  })
);
buildChips(
  'skills',
  SKILLS.map(function (s) {
    return [s[0], s[1], s[0] + ' (' + s[1].charAt(0).toUpperCase() + s[1].slice(1) + ')'];
  })
);
// Skills: click once = proficient, again = expertise (x2), again = off
$('skills').addEventListener('click', function (e) {
  var i = e.target;
  if (i.tagName !== 'INPUT') return;
  if (!i.checked && i.dataset.exp !== '1') {
    i.checked = true;
    i.dataset.exp = '1';
  } else if (!i.checked) {
    i.dataset.exp = '';
  }
  i.parentNode.classList.toggle('exp', i.dataset.exp === '1');
  i.dispatchEvent(new Event('change', { bubbles: true }));
});
function setExpertise(list) {
  [].forEach.call($('skills').querySelectorAll('input'), function (i) {
    var on = i.checked && list.indexOf(i.value) > -1;
    i.dataset.exp = on ? '1' : '';
    i.parentNode.classList.toggle('exp', on);
  });
}
// Ability scores: an empty field counts as 10, so the arrows (keys or the small arrows in the
// field) start there: the first ↑ gives 11, ↓ gives 9 (the browser alone would jump to 1).
ABS.forEach(function (id) {
  var i = $(id),
    dir = 0;
  i.addEventListener('keydown', function (e) {
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && i.value === '') i.value = '10';
  });
  i.addEventListener('pointerdown', function (e) {
    var r = i.getBoundingClientRect();
    dir = i.value === '' && e.clientX > r.right - 28 ? (e.clientY < r.top + r.height / 2 ? 1 : -1) : 0; // on the small arrows of an empty field
  });
  i.addEventListener('input', function (e) {
    if (dir && !e.inputType && i.value === '1') i.value = String(10 + dir); // the browser stepped from empty to 1
    dir = 0;
  });
  i.addEventListener('pointerup', function () {
    setTimeout(function () {
      dir = 0;
    }, 0);
  });
});
$('customSaves').innerHTML = ABS.map(function (a) {
  return '<label>' + a.toUpperCase() + ' save<input type="number" step="1" id="cs-' + a + '"></label>';
}).join('');
$('customSkills').innerHTML = SKILLS.map(function (k) {
  return '<label>' + esc(k[0]) + '<input type="number" step="1" data-skill="' + esc(k[0]) + '"></label>';
}).join('');
function joinList(a) {
  return a.join(
    a.some(function (x) {
      return x.indexOf(',') > -1;
    })
      ? '; '
      : ', '
  );
}

function addEntry(sec, n, t) {
  var box = $('list-' + sec.id),
    e = document.createElement('div');
  e.className = 'entry';
  var calc = sec.id !== 'traits';
  e.innerHTML =
    '<div class="top"><input class="en" placeholder="' +
    sec.ph +
    '" value="' +
    esc(n || '') +
    '" aria-label="' +
    sec.ph +
    '">' +
    (calc
      ? '<input class="eu" list="usageList" placeholder="Usage, e.g. Recharge 5–6" aria-label="Usage (recharge, per day)"' +
        ' title="Shown after the name, e.g. Lightning Breath (Recharge 5–6)">'
      : '') +
    '<button type="button" class="ghost mv" data-d="-1" title="Move up" aria-label="Move up">▲</button>' +
    '<button type="button" class="ghost mv" data-d="1" title="Move down" aria-label="Move down">▼</button>' +
    '<button type="button" class="ghost rm" title="Remove" aria-label="Remove">✕</button></div>' +
    (calc
      ? '<div class="row"><select class="ek" aria-label="Kind"><option value="">Kind...</option>' +
        '<option value="ability">Ability</option><option value="attack">Attack</option><option value="save">Save</option></select>' +
        '<select class="es" aria-label="Stat used"><option value="">Stat...</option>' +
        ABS.map(function (a) {
          return '<option value="' + a + '">' + a.toUpperCase() + '</option>';
        }).join('') +
        '</select><span class="calc"></span></div>' +
        '<div class="row adj"><input class="eb" type="number" step="1" placeholder="Bonus, e.g. 1 (item, aura)"' +
        ' aria-label="Extra bonus added to the DC or attack bonus" title="Added to the calculated value (magic items, auras ...)">' +
        '<input class="eo" placeholder="Custom value (replaces calc)" aria-label="Custom DC or attack bonus"' +
        ' title="Fixed DC or attack bonus, e.g. 17 or +8. Leave blank to calculate."></div>' +
        '<div class="row atk" hidden><select class="ea" aria-label="Attack type">' +
        '<option value="melee-weapon">Melee weapon</option><option value="ranged-weapon">Ranged weapon</option>' +
        '<option value="melee-spell">Melee spell (magical)</option><option value="ranged-spell">Ranged spell (magical)</option></select>' +
        '<input class="er" placeholder="Range, e.g. 5 ft. or 80/320 ft." aria-label="Range"></div>' +
        '<div class="row atk" hidden><input class="ed" placeholder="Damage dice, e.g. 1d10" aria-label="Damage dice">' +
        '<select class="edt" aria-label="Damage type"><option value="">Damage type...</option>' +
        DMG.map(function (d) {
          return '<option>' + d + '</option>';
        }).join('') +
        '</select></div>' +
        '<div class="row atk" hidden><input class="ed2" placeholder="Extra damage dice (optional), e.g. 4d6" aria-label="Extra damage dice">' +
        '<select class="edt2" aria-label="Extra damage type"><option value="">Extra damage type...</option>' +
        DMG.map(function (d) {
          return '<option>' + d + '</option>';
        }).join('') +
        '</select></div>' +
        SAVE_ROWS_HTML +
        '<div class="pv" hidden></div>'
      : '') +
    '<textarea class="et" placeholder="Description' +
    (calc ? ' (type [] to insert the DC or attack bonus)' : '') +
    '" aria-label="Description">' +
    esc(t || '') +
    '</textarea>';
  e.insertAdjacentHTML('beforeend', '<div class="subs-ed"></div><button type="button" class="ghost addsub">+ Sub-point</button>');
  e.querySelector('.addsub').onclick = function () {
    var r = addSub(e);
    r.querySelector('.sn').focus();
    changed(e);
  };
  wireRow(e, '.top', 'entry');
  box.appendChild(e);
}
// ---- Save builder ----
var SAVE_ABS = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'];
var SHAPES = ['Cone', 'Cube', 'Cylinder', 'Emanation', 'Line', 'Sphere'];
var USAGES = [
  'Recharge 5–6',
  'Recharge 6',
  'Recharge 4–6',
  '1/Day',
  '2/Day',
  '3/Day',
  '1/Day Each',
  'Recharges after a Short or Long Rest',
  'Costs 2 Actions',
  'Costs 3 Actions'
];
(function () {
  var dl = document.createElement('datalist');
  dl.id = 'usageList';
  dl.innerHTML = USAGES.map(function (u) {
    return '<option value="' + esc(u) + '">';
  }).join('');
  document.body.appendChild(dl);
})();
var cap = function (x) {
  return x ? x.charAt(0).toUpperCase() + x.slice(1) : x;
};
var NUMW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
var SAVE_ROWS_HTML =
  '<div class="row sv" hidden><select class="sa" aria-label="Saving throw"><option value="">Saving throw...</option>' +
  SAVE_ABS.map(function (a) {
    return '<option>' + a + '</option>';
  }).join('') +
  '</select>' +
  '<select class="stg" aria-label="Target"><option value="area">Area</option><option value="one">One creature</option><option value="multi">Several creatures</option></select></div>' +
  '<div class="row sv sv-area" hidden><select class="ssh" aria-label="Area shape">' +
  SHAPES.map(function (x) {
    return '<option>' + x + '</option>';
  }).join('') +
  '</select>' +
  '<input class="ss1" type="number" min="0" placeholder="Size (ft)" aria-label="Area size in feet"><input class="ss2" type="number" min="0" placeholder="Width (ft)" aria-label="Second area size in feet"></div>' +
  '<div class="row sv sv-area sv-origin" hidden><input class="sor" type="number" min="0" placeholder="Centered on a point within ... ft (optional)" aria-label="Point within feet"></div>' +
  '<div class="row sv sv-single" hidden><input class="sct" type="number" min="2" placeholder="How many, e.g. 2" aria-label="Number of creatures"><input class="srg" type="number" min="0" placeholder="Within ... ft (optional)" aria-label="Range in feet"></div>' +
  '<div class="row sv" hidden><input class="sfd" placeholder="Failure damage dice, e.g. 10d10" aria-label="Failure damage dice"><select class="sft" aria-label="Failure damage type"><option value="">Damage type...</option>' +
  DMG.map(function (d) {
    return '<option>' + d + '</option>';
  }).join('') +
  '</select></div>' +
  '<div class="row sv" hidden><input class="sfx" placeholder="Failure effect (optional), e.g. and the target has the Poisoned condition" aria-label="Failure effect"></div>' +
  '<div class="row sv" hidden><select class="ssu" aria-label="On success"><option value="">Success: automatic</option><option value="half">Success: Half damage</option><option value="custom">Success: custom text</option><option value="none">No Success line</option></select>' +
  '<input class="ssx" placeholder="Success text, e.g. The target is pushed 10 feet" aria-label="Success text"></div>';
// Full stop after an entry name, unless it already ends with punctuation ("Bite." not "Bite..")
function endDot(n) {
  n = String(n || '');
  return n && !/[.!?:]$/.test(n.trim()) ? '.' : '';
}
function sentence(x) {
  x = x.trim();
  return x && !/[.!?]$/.test(x) ? x + '.' : x;
}
// Sub-points of an entry, e.g. "At Will: Detect Magic, Mage Hand" under Spellcasting
function changed(el) {
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
// ▲ ▼ ✕ of an entry or sub-point. Removing asks only if something was entered (same rule everywhere).
function wireRow(row, top, what) {
  var bar = row.querySelector(top),
    box = row.parentNode;
  [].forEach.call(bar.querySelectorAll('.mv'), function (b) {
    b.onclick = function () {
      var sib = b.dataset.d === '-1' ? row.previousElementSibling : row.nextElementSibling;
      if (!sib) return;
      if (b.dataset.d === '-1') row.parentNode.insertBefore(row, sib);
      else row.parentNode.insertBefore(sib, row);
      changed(row.parentNode);
    };
  });
  bar.querySelector('.rm').onclick = function () {
    var filled =
      [].some.call(row.querySelectorAll('input:not([type=checkbox]),textarea'), function (i) {
        return i.value.trim();
      }) ||
      [].some.call(row.querySelectorAll('select'), function (s) {
        return s.value && s.selectedIndex > 0;
      });
    var p = row.parentNode,
      next = row.nextSibling,
      gen = formGen;
    row.remove();
    changed(p);
    var nm = row.querySelector('.en,.sn');
    nm = nm && nm.value.trim();
    if (filled)
      ECUndo.offer(nm ? '"' + nm + '"' : 'the ' + what, function () {
        // back at the same place, if the same monster is still in the form
        if (gen !== formGen || !p.isConnected) return false;
        p.insertBefore(row, next && next.parentNode === p ? next : null);
        changed(p);
      });
  };
}
function addSub(e, n, t) {
  var r = document.createElement('div');
  r.className = 'sub';
  r.innerHTML =
    '<div class="top"><input class="sn" placeholder="Sub-point name, e.g. At Will or 1/Day Each" aria-label="Sub-point name">' +
    '<button type="button" class="ghost mv" data-d="-1" title="Move up" aria-label="Move up">▲</button><button type="button" class="ghost mv" data-d="1" title="Move down" aria-label="Move down">▼</button>' +
    '<button type="button" class="ghost rm rmsub" title="Remove sub-point" aria-label="Remove sub-point">✕</button></div>' +
    '<textarea class="sd" rows="2" placeholder="Text, e.g. Detect Magic, Mage Hand" aria-label="Sub-point text"></textarea>';
  r.querySelector('.sn').value = n || '';
  r.querySelector('.sd').value = t || '';
  wireRow(r, '.top', 'sub-point');
  e.querySelector('.subs-ed').appendChild(r);
  return r;
}
// Formats dice as "average (NdM + mod)", e.g. 21 (2d10 + 10)
function dmgPart(dice, mod) {
  var d = dice.match(/^(\d+)\s*d\s*(\d+)\s*(?:([+-])\s*(\d+))?$/i);
  if (!d) return esc(dice);
  var n = Number(d[1]),
    s = Number(d[2]),
    tot = mod + (d[3] ? (d[3] === '-' ? -1 : 1) * Number(d[4]) : 0);
  var avg = Math.max(0, Math.floor((n * (s + 1)) / 2 + tot));
  return avg + ' (' + n + 'd' + s + (tot ? ' ' + (tot > 0 ? '+' : '-') + ' ' + Math.abs(tot) : '') + ')';
}
SECS.forEach(function (s) {
  var fs = document.createElement('fieldset');
  fs.innerHTML =
    '<legend>' +
    s.title +
    '</legend>' +
    (s.intro
      ? '<label style="margin-bottom:8px">Intro text<textarea id="intro-' +
        s.id +
        '" placeholder="Leave blank to use the standard legendary action text"></textarea></label>'
      : '') +
    '<div id="list-' +
    s.id +
    '"></div><button type="button" class="ghost">+ ' +
    s.add +
    '</button>';
  $('sections').appendChild(fs);
  fs.querySelector(':scope > button').onclick = function () {
    addEntry(s);
    render();
    $('list-' + s.id)
      .lastChild.querySelector('.en')
      .focus();
  };
});

function abil(a) {
  var v = $(a).value;
  return v === '' ? 10 : Number(v);
}
function mod(v) {
  var m = Math.floor((v - 10) / 2);
  return (m >= 0 ? '+' : '') + m;
}
function line(k, v) {
  return v && v.trim() ? '<p><b class="k">' + k + '</b> ' + esc(v) + '</p>' : '';
}

// ---- Pure stat block renderer: builds the stat block HTML from JSON data ----
// Style: '2024' (default, like the 2024 Monster Manual / SRD 5.2) or '2014'
var LEGENDARY_INTRO_2024 =
  "Legendary Action Uses: 3. Immediately after another creature's turn, the monster can expend a use to take one of the following actions. The monster regains all expended uses at the start of each of its turns.";
window.sbStyle = (function () {
  try {
    return localStorage.getItem('ec-style') || '2024';
  } catch (e) {
    return '2024';
  }
})();
function sbTitleCase(t) {
  return String(t).replace(/(^|[\s(-])([a-z])/g, function (m, a, b) {
    return a + b.toUpperCase();
  });
}
// Used by the builder preview and by the viewer (several stat blocks at once).
function sbVal(v) {
  return v == null ? '' : String(v);
}
// Text in the stat block: **bold**, *italic*, line breaks, "- " bullets, empty line = new paragraph (shared.js)
function sbText(v) {
  return fmtLines(v);
}
function sbAbil(data, a) {
  var v = sbVal(data.abilities && data.abilities[a]);
  return v === '' ? 10 : Number(v);
}
function sbCR(data) {
  var i = Number(sbVal(data.details && data.details.cr) || 0);
  return CR[i] ? i : 0;
}
function sbPB(data) {
  var txt = CR[sbCR(data)][0],
    cr = txt.indexOf('/') > -1 ? 0 : Number(txt);
  return cr >= 1 ? 2 + Math.floor((cr - 1) / 4) : 2;
}
// Returns {value, invalid} for the Hit Points line
function sbHP(data) {
  var b = data.basic || {},
    txt = CR[sbCR(data)][0];
  var crv = txt.indexOf('/') > -1 ? Number(txt.split('/')[0]) / Number(txt.split('/')[1]) : Number(txt);
  var die = Number(sbVal(b.hitdie).replace('d', '')),
    custom = sbVal(b.hpcustom).trim(),
    hpv = '';
  var n = parseInt(sbVal(b.hitdice), 10),
    con = Math.floor((sbAbil(data, 'con') - 10) / 2),
    legacy = !!b.hplegacy || b.hitdice == null;
  if (custom) {
    if (/^\d+$/.test(custom)) hpv = String(Math.max(1, Number(custom)));
    else if (/^\d+\s*d\s*\d+\s*(?:[+-]\s*\d+)?$/i.test(custom)) hpv = dmgPart(custom, 0);
    return { value: hpv, custom: true, invalid: !hpv };
  }
  // Average of the dice plus the CON modifier per die, e.g. 10d8 with CON +1 -> 55 (10d8 + 10)
  if (die && n > 0) {
    var tot = n * con;
    hpv =
      Math.max(1, Math.floor((n * (die + 1)) / 2 + tot)) +
      ' (' +
      n +
      'd' +
      die +
      (tot ? ' ' + (tot > 0 ? '+' : '-') + ' ' + Math.abs(tot) : '') +
      ')';
  }
  // Monsters saved before "number of hit dice" existed keep their old value until the hit dice are edited
  else if (die && legacy) hpv = String(Math.max(1, Math.floor(crv * die + con * crv)));
  return { value: hpv, custom: false, invalid: false, needDice: !!die && !(n > 0) && !legacy };
}
// Initiative (2024): DEX modifier, + PB if proficient, + 2×PB with expertise, e.g. "+2 (12)". A typed value wins.
function sbInit(data, pb) {
  var b = data.basic || {},
    v = sbVal(b.initiative).trim();
  if (v) return v;
  var p = sbVal(b.initProf),
    m = Math.floor((sbAbil(data, 'dex') - 10) / 2) + (p === 'exp' ? 2 * pb : p === 'prof' ? pb : 0);
  return (m >= 0 ? '+' : '') + m + ' (' + (10 + m) + ')';
}
// Senses: "passive Perception N" is added unless the senses already mention it (10 + Perception bonus incl. expertise)
function sbSenses(data, pb) {
  var d = data.details || {},
    s = sbVal(d.senses).trim();
  if (/passive\s+perception/i.test(s)) return s;
  var kc = d.skillCustom || {},
    m;
  if (sbVal(kc.Perception) !== '' && !isNaN(Number(kc.Perception))) m = Number(kc.Perception);
  else
    m =
      Math.floor((sbAbil(data, 'wis') - 10) / 2) +
      ((d.skills || []).indexOf('Perception') > -1 ? ((d.expertise || []).indexOf('Perception') > -1 ? 2 * pb : pb) : 0);
  return (s ? s + ', ' : '') + 'passive Perception ' + (10 + m);
}
function sbOrdered(vals, opts) {
  vals = vals || [];
  return opts
    .filter(function (o) {
      return vals.indexOf(o) > -1;
    })
    .concat(
      vals.filter(function (v) {
        return opts.indexOf(v) < 0;
      })
    );
}
function sbPlural(t) {
  return t === 'undead' ? 'undead' : /y$/.test(t) ? t.slice(0, -1) + 'ies' : t + 's';
}
function sbSigned(v) {
  v = sbVal(v).trim();
  return /^[+-]?\d+$/.test(v) ? (Number(v) >= 0 ? '+' : '') + Number(v) : v;
}
function sbEntryCalc(x, pb, data) {
  var k = sbVal(x.kind);
  if (!k) return null;
  var atk = k === 'attack',
    label = atk ? 'Attack bonus' : 'DC';
  var fmt = function (n) {
    return atk ? (n >= 0 ? '+' : '') + n : String(n);
  };
  var ov = sbVal(x.custom).trim();
  if (ov) {
    var num = ov.replace(/^DC\s*/i, '');
    if (/^[+-]?\d+$/.test(num)) ov = fmt(Number(num));
    return { label: label, value: ov, note: 'custom' };
  }
  var st = sbVal(x.stat);
  if (!st) return null;
  var m = Math.floor((sbAbil(data, st) - 10) / 2);
  var bs = sbVal(x.bonus),
    bonus = bs !== '' ? Math.trunc(Number(bs)) || 0 : 0;
  var base = atk ? m + pb : 8 + pb + m;
  return { label: label, value: fmt(base + bonus), note: bonus ? 'calc ' + fmt(base) + ', bonus ' + (bonus > 0 ? '+' : '') + bonus : '' };
}
// Builds "Dexterity Saving Throw: DC 19, each creature in a ... Line. Failure: ... Success: ..."
function sbSaveHtml(sv, r, extra) {
  var q = function (k) {
      return sbVal(sv[k]).trim();
    },
    num = function (k) {
      return Number(q(k)) || 0;
    };
  var who = sv.target == null ? 'area' : q('target'),
    tgt = '';
  if (who === 'area') {
    var sh = sv.shape == null ? 'Cone' : q('shape'),
      a = num('size'),
      b = num('size2'),
      o = num('origin');
    var f = function (n) {
      return n ? n + '-foot' : '?-foot';
    };
    tgt =
      'each creature in a ' +
      ({
        Line: f(a) + '-long, ' + f(b) + '-wide Line',
        Cylinder: f(a) + '-radius, ' + f(b) + '-high Cylinder',
        Sphere: f(a) + '-radius Sphere',
        Emanation: f(a) + ' Emanation originating from itself'
      }[sh] || f(a) + ' ' + sh);
    if (o && sh !== 'Emanation' && sh !== 'Line' && sh !== 'Cone') tgt += ' centered on a point within ' + o + ' feet';
  } else {
    var n = who === 'multi' ? Math.max(2, num('count') || 2) : 1,
      rg = num('range');
    tgt = (n === 1 ? 'one creature' : 'up to ' + (NUMW[n] || n) + ' creatures') + (rg ? ' within ' + rg + ' feet' : '');
  }
  var h = '<i>' + esc(q('ability')) + ' Saving Throw:</i> DC ' + (r ? esc(r.value) : '—') + ', ' + esc(tgt) + '.';
  var fd = q('failDamage'),
    ft = q('failDamageType'),
    fx = q('failText'),
    fail = '';
  if (fd) fail = dmgPart(fd, 0) + (ft ? ' ' + cap(ft) : '') + ' damage';
  if (fx) fail = fail ? fail + (/^[a-z]/.test(fx) ? ' ' : '. ') + esc(fx) : esc(cap(fx));
  if (fail) h += ' <i>Failure:</i> ' + sentence(fail);
  var su = q('success'),
    sx = q('successText');
  if (su === 'custom' && sx) h += ' <i>Success:</i> ' + esc(sentence(cap(sx)));
  else if (su === 'half' || (su === '' && fd)) h += ' <i>Success:</i> Half damage.';
  if (extra.trim()) h += ' ' + sbText(extra.trim());
  return h;
}
// 2024 layout (Monster Manual 2024 / SRD 5.2)
function statblockParts2024(data) {
  var b = data.basic || {},
    d = data.details || {},
    secs = data.sections || {};
  var pb = sbPB(data),
    c = CR[sbCR(data)],
    hp = sbHP(data),
    sgn = function (m) {
      return (m >= 0 ? '+' : '') + m;
    };
  var sub = sbVal(b.size);
  if (sbVal(b.swarm)) sub += ' Swarm of ' + b.swarm + ' ' + sbTitleCase(sbVal(b.type) ? sbPlural(b.type) : 'creatures');
  else if (sbVal(b.type)) sub += ' ' + sbTitleCase(b.type);
  if ((sbVal(b.swarm) || sbVal(b.type)) && sbVal(b.subtype).trim()) sub += ' (' + sbTitleCase(sbVal(b.subtype).trim()) + ')';
  if (sbVal(b.alignment)) sub += ', ' + sbTitleCase(b.alignment);
  var h = '<h2>' + esc(sbVal(b.name) || 'Unnamed monster') + '</h2><div class="sub">' + esc(sub) + '</div><hr>';
  var ac = sbVal(b.ac).trim(),
    ini = sbInit(data, pb);
  if (ac || ini)
    h +=
      '<p>' +
      (ac ? '<b class="k">AC</b> ' + esc(ac) : '') +
      (ac && ini ? ' &nbsp; ' : '') +
      (ini ? '<b class="k">Initiative</b> ' + esc(ini) : '') +
      '</p>';
  h += line('HP', hp.value) + line('Speed', sbVal(b.speed)) + '<hr>';
  // Ability table: score, modifier and save for every ability
  var sc = d.saveCustom || {},
    kc = d.skillCustom || {},
    ex = d.expertise || [];
  var cell = function (a) {
    var s = sbAbil(data, a),
      m = Math.floor((s - 10) / 2),
      sv = sbVal(sc[a]) !== '' ? sbSigned(sc[a]) : sgn(m + ((d.saves || []).indexOf(a) > -1 ? pb : 0));
    return '<th class="ab">' + a.toUpperCase() + '</th><td class="sc">' + s + '</td><td>' + sgn(m) + '</td><td>' + esc(sv) + '</td>';
  };
  h +=
    '<table class="ab24"><tr><th></th><th></th><th class="mh">MOD</th><th class="mh">SAVE</th><th class="gap"></th><th></th><th></th><th class="mh">MOD</th><th class="mh">SAVE</th></tr>';
  for (var i = 0; i < 3; i++) h += '<tr>' + cell(ABS[i]) + '<td class="gap"></td>' + cell(ABS[i + 3]) + '</tr>';
  h += '</table>' + (d.incomplete ? '<p class="warn">Ability scores incomplete</p>' : '') + '<hr>';
  var skills = SKILLS.filter(function (k) {
    return sbVal(kc[k[0]]) !== '' || (d.skills || []).indexOf(k[0]) > -1;
  })
    .map(function (k) {
      var m = Math.floor((sbAbil(data, k[1]) - 10) / 2);
      return k[0] + ' ' + (sbVal(kc[k[0]]) !== '' ? sbSigned(kc[k[0]]) : sgn(m + (ex.indexOf(k[0]) > -1 ? 2 * pb : pb)));
    })
    .join(', ');
  var capList = function (l) {
    return l.map(cap);
  };
  var imm = joinList(capList(sbOrdered(d.immunities, DMG.concat(DMG_SPECIAL)))),
    cim = joinList(capList(sbOrdered(d.conditionImmunities, CONDS)));
  h +=
    line('Skills', skills) +
    line('Vulnerabilities', joinList(capList(sbOrdered(d.vulnerabilities, DMG)))) +
    line('Resistances', joinList(capList(sbOrdered(d.resistances, DMG.concat(DMG_SPECIAL))))) +
    line('Immunities', imm && cim ? imm + '; ' + cim : imm || cim) +
    line('Gear', sbVal(d.gear)) +
    line('Senses', sbSenses(data, pb)) +
    line('Languages', sbVal(d.languages));
  var xl = Number(sbVal(d.xpLair)) || 0;
  h +=
    '<p><b class="k">CR</b> ' +
    c[0] +
    ' (XP ' +
    c[1].toLocaleString('en-US') +
    (xl ? ', or ' + xl.toLocaleString('en-US') + ' in lair' : '') +
    '; PB +' +
    pb +
    ')</p><hr>';
  var entries = {};
  SECS.forEach(function (s) {
    var sec = secs[s.id] || {},
      list = (sec.entries || []).map(function (x) {
        return sbEntry(x || {}, s.id, pb, data);
      });
    entries[s.id] = list;
    var es = list.filter(function (x) {
      return x.name || x.html || x.subsHtml;
    });
    if (!es.length) return;
    h += '<h3>' + s.title + '</h3>';
    if (s.intro) {
      var it = sbVal(sec.intro).trim() || LEGENDARY_INTRO_2024;
      h += '<p class="intro">' + sbText(it) + '</p>';
    }
    h += es
      .map(function (x) {
        return '<p class="ent"><b>' + esc(x.name) + endDot(x.name) + '</b> ' + x.html + '</p>' + x.subsHtml;
      })
      .join('');
  });
  return { html: h, pb: pb, hp: hp, entries: entries };
}
// One entry -> {name, html, r, isAtk, built}
function sbEntry(x, secId, pb, data) {
  var y24 = window.sbStyle !== '2014';
  var calc = secId !== 'traits',
    r = calc ? sbEntryCalc(x, pb, data) : null,
    t = sbVal(x.description);
  if (r) t = t.split('[]').join(r.value);
  var kind = sbVal(x.kind),
    isAtk = calc && kind === 'attack',
    isSave = calc && kind === 'save',
    built = false;
  var html = sbText(t);
  if (isAtk && r) {
    var ty = sbVal(x.attackType) || 'melee-weapon',
      rg = sbVal(x.range).trim();
    var word = ty.indexOf('melee') === 0 ? 'reach' : 'range';
    var lbl = {
      'melee-weapon': 'Melee Weapon Attack',
      'ranged-weapon': 'Ranged Weapon Attack',
      'melee-spell': 'Melee Spell Attack',
      'ranged-spell': 'Ranged Spell Attack'
    }[ty];
    var head = y24
      ? '<i>' + (ty.indexOf('melee') === 0 ? 'Melee' : 'Ranged') + ' Attack Roll:</i> ' + r.value + (rg ? ', ' + word + ' ' + esc(rg) : '') + '. '
      : '<i>' + lbl + ':</i> ' + r.value + ' to hit, ' + (rg ? word + ' ' + esc(rg) + ', ' : '') + 'one target. ';
    var dice = sbVal(x.damage).trim(),
      dt = sbVal(x.damageType),
      tx = t.trim(),
      hit = '';
    if (y24) {
      dt = cap(dt);
    }
    var stv = sbVal(x.stat),
      sm = stv ? Math.floor((sbAbil(data, stv) - 10) / 2) : 0;
    if (dice) {
      hit = dmgPart(dice, sm) + (dt ? ' ' + dt : '') + ' damage';
      var d2 = sbVal(x.extraDamage).trim(),
        dt2 = sbVal(x.extraDamageType);
      if (y24) dt2 = cap(dt2);
      if (d2) hit += ' plus ' + dmgPart(d2, 0) + (dt2 ? ' ' + dt2 : '') + ' damage';
      hit += tx ? (/^[a-z]/.test(tx) ? ' ' + sbText(tx) : '. ' + sbText(tx)) : '.';
      html = head + '<i>Hit:</i> ' + hit;
    } else {
      html = head + (tx ? (/^hit:/i.test(tx) ? '' : '<i>Hit:</i> ') + sbText(tx) : '');
    }
  }
  if (isSave && x.save && sbVal(x.save.ability)) {
    html = sbSaveHtml(x.save, r, t);
    built = true;
  }
  var nm = sbVal(x.name),
    uv = calc ? sbVal(x.usage).trim() : '';
  if (uv) nm = (nm || 'Unnamed') + ' (' + uv + ')';
  var subs = (x.subs || []).filter(function (u) {
    return sbVal(u.name).trim() || sbVal(u.description).trim();
  });
  var subsHtml = subs.length
    ? '<ul class="subs">' +
      subs
        .map(function (u) {
          var n = sbVal(u.name).trim();
          return '<li>' + (n ? '<b>' + esc(n) + (/[.:!?]$/.test(n) ? '' : ':') + '</b> ' : '') + sbText(sbVal(u.description).trim()) + '</li>';
        })
        .join('') +
      '</ul>'
    : '';
  return { name: nm, html: html, r: r, isAtk: isAtk, built: built, subsHtml: subsHtml };
}
// Whole stat block -> {html, pb, hp, entries:{sectionId:[entry info in order]}}
function statblockParts(data) {
  if (window.sbStyle !== '2014') return statblockParts2024(data);
  var b = data.basic || {},
    d = data.details || {},
    secs = data.sections || {};
  var pb = sbPB(data),
    c = CR[sbCR(data)],
    hp = sbHP(data);
  var sub = sbVal(b.size);
  if (sbVal(b.swarm)) {
    sub += ' swarm of ' + b.swarm + ' ' + (sbVal(b.type) ? sbPlural(b.type) : 'creatures');
    if (sbVal(b.subtype).trim()) sub += ' (' + sbVal(b.subtype).trim() + ')';
  } else if (sbVal(b.type)) {
    sub += ' ' + b.type;
    if (sbVal(b.subtype).trim()) sub += ' (' + sbVal(b.subtype).trim() + ')';
  }
  if (sbVal(b.alignment)) sub += ', ' + b.alignment;
  var h = '<h2>' + esc(sbVal(b.name) || 'Unnamed monster') + '</h2><div class="sub">' + esc(sub) + '</div><hr>';
  h +=
    line('Initiative', sbVal(b.initiative)) +
    line('Armor Class', sbVal(b.ac)) +
    line('Hit Points', hp.value) +
    line('Speed', sbVal(b.speed)) +
    '<hr><table><tr>';
  h +=
    ABS.map(function (a) {
      return '<th>' + a.toUpperCase() + '</th>';
    }).join('') +
    '</tr><tr>' +
    ABS.map(function (a) {
      return '<td>' + sbAbil(data, a) + ' (' + mod(sbAbil(data, a)) + ')</td>';
    }).join('') +
    '</tr></table>' +
    (d.incomplete ? '<p class="warn">Ability scores incomplete</p>' : '') +
    '<hr>';
  var sgn = function (m) {
    return (m >= 0 ? '+' : '') + m;
  };
  var sc = d.saveCustom || {},
    kc = d.skillCustom || {},
    ex = d.expertise || [];
  var saves = ABS.filter(function (a) {
    return sbVal(sc[a]) !== '' || (d.saves || []).indexOf(a) > -1;
  })
    .map(function (a) {
      return (
        a.charAt(0).toUpperCase() + a.slice(1) + ' ' + (sbVal(sc[a]) !== '' ? sbSigned(sc[a]) : sgn(Math.floor((sbAbil(data, a) - 10) / 2) + pb))
      );
    })
    .join(', ');
  var skills = SKILLS.filter(function (k) {
    return sbVal(kc[k[0]]) !== '' || (d.skills || []).indexOf(k[0]) > -1;
  })
    .map(function (k) {
      var m = Math.floor((sbAbil(data, k[1]) - 10) / 2);
      return k[0] + ' ' + (sbVal(kc[k[0]]) !== '' ? sbSigned(kc[k[0]]) : sgn(m + (ex.indexOf(k[0]) > -1 ? 2 * pb : pb)));
    })
    .join(', ');
  h +=
    line('Saving Throws', saves) +
    line('Skills', skills) +
    line('Damage Vulnerabilities', joinList(sbOrdered(d.vulnerabilities, DMG))) +
    line('Damage Resistances', joinList(sbOrdered(d.resistances, DMG.concat(DMG_SPECIAL)))) +
    line('Damage Immunities', joinList(sbOrdered(d.immunities, DMG.concat(DMG_SPECIAL)))) +
    line('Condition Immunities', joinList(sbOrdered(d.conditionImmunities, CONDS))) +
    line('Gear', sbVal(d.gear)) +
    line('Senses', sbSenses(data, pb)) +
    line('Languages', sbVal(d.languages));
  var xl = Number(sbVal(d.xpLair)) || 0;
  h +=
    '<p><b class="k">Challenge</b> ' +
    c[0] +
    ' (' +
    c[1].toLocaleString('en-US') +
    ' XP' +
    (xl ? ', or ' + xl.toLocaleString('en-US') + ' XP in lair' : '') +
    ') &nbsp; <b class="k">Proficiency Bonus</b> +' +
    pb +
    '</p><hr>';
  var entries = {};
  SECS.forEach(function (s) {
    var sec = secs[s.id] || {},
      list = (sec.entries || []).map(function (x) {
        return sbEntry(x || {}, s.id, pb, data);
      });
    entries[s.id] = list;
    var es = list.filter(function (x) {
      return x.name || x.html || x.subsHtml;
    });
    if (!es.length) return;
    h += s.id === 'traits' ? '' : '<h3>' + s.title + '</h3>';
    if (s.intro) {
      var it = sbVal(sec.intro).trim() || LEGENDARY_INTRO;
      h += '<p class="intro">' + sbText(it) + '</p>';
    }
    h += es
      .map(function (x) {
        return '<p class="ent"><b>' + esc(x.name) + endDot(x.name) + '</b> ' + x.html + '</p>' + x.subsHtml;
      })
      .join('');
  });
  return { html: h, pb: pb, hp: hp, entries: entries };
}

function render() {
  var data = collectJSON(),
    P = statblockParts(data);
  $('pb').value = '+' + P.pb;
  if (P.hp.custom) {
    $('hpcustom').setAttribute('aria-invalid', P.hp.invalid ? 'true' : 'false');
    $('hp').placeholder = P.hp.value ? '' : 'e.g. 52 or 2d6+3';
  } else {
    $('hpcustom').removeAttribute('aria-invalid');
    $('hp').placeholder = P.hp.needDice ? 'set number of dice' : 'from the dice';
  }
  $('hp').value = P.hp.value;
  // automatic values as placeholders; ability scores outside 1–30 are marked (the value is not changed)
  var ini0 = JSON.parse(JSON.stringify(data));
  ini0.basic.initiative = '';
  $('initiative').placeholder = 'auto: ' + sbInit(ini0, P.pb);
  var bad = ABS.filter(function (a) {
    var v = $(a).value.trim();
    if (v === '') return false;
    var n = Number(v);
    $(a).setAttribute('aria-invalid', n < 1 || n > 30 ? 'true' : 'false');
    return n < 1 || n > 30;
  });
  ABS.forEach(function (a) {
    if ($(a).value.trim() === '') $(a).removeAttribute('aria-invalid');
  });
  $('abHint').hidden = !bad.length;
  var sg = function (m) {
    return (m >= 0 ? '+' : '') + m;
  };
  ABS.forEach(function (a) {
    var m = Math.floor((sbAbil(data, a) - 10) / 2) + ((data.details.saves || []).indexOf(a) > -1 ? P.pb : 0);
    $('cs-' + a).placeholder = sg(m);
  });
  [].forEach.call($('customSkills').querySelectorAll('input'), function (i) {
    var k = SKILLS.filter(function (x) {
        return x[0] === i.dataset.skill;
      })[0],
      m = Math.floor((sbAbil(data, k[1]) - 10) / 2),
      sk = data.details.skills || [];
    m += sk.indexOf(k[0]) < 0 ? 0 : (data.details.expertise || []).indexOf(k[0]) > -1 ? 2 * P.pb : P.pb;
    i.placeholder = sg(m);
  });
  // Form side effects per entry: calculated value, visible rows, placeholders, preview
  SECS.forEach(function (s) {
    [].slice.call($('list-' + s.id).children).forEach(function (e, i) {
      var info = P.entries[s.id][i] || {},
        r = info.r,
        span = e.querySelector('.calc');
      if (span) span.textContent = r ? r.label + ': ' + r.value + (r.note ? ' (' + r.note + ')' : '') : '';
      var atks = e.querySelectorAll('.atk'),
        isAtk = atks.length > 0 && e.querySelector('.ek').value === 'attack';
      [].forEach.call(atks, function (x) {
        x.hidden = !isAtk;
      });
      var ta = e.querySelector('.et');
      if (atks.length)
        ta.placeholder = isAtk
          ? 'Extra effects, e.g. plus 3 (1d6) fire damage. (type [] for the attack bonus)'
          : 'Description (type [] to insert the DC or attack bonus)';
      var isSave = atks.length > 0 && e.querySelector('.ek').value === 'save';
      [].forEach.call(e.querySelectorAll('.sv'), function (x) {
        x.hidden = !isSave;
      });
      if (isSave) {
        var who = e.querySelector('.stg').value,
          shp = e.querySelector('.ssh').value;
        [].forEach.call(e.querySelectorAll('.sv-area'), function (x) {
          x.hidden = who !== 'area';
        });
        e.querySelector('.sv-origin').hidden = who !== 'area' || ['Sphere', 'Cube', 'Cylinder'].indexOf(shp) < 0;
        e.querySelector('.sv-single').hidden = who === 'area';
        e.querySelector('.sct').hidden = who !== 'multi';
        var s1 = e.querySelector('.ss1'),
          s2 = e.querySelector('.ss2');
        s1.placeholder = { Line: 'Length (ft)', Cylinder: 'Radius (ft)', Sphere: 'Radius (ft)' }[shp] || 'Size (ft)';
        s2.hidden = shp !== 'Line' && shp !== 'Cylinder';
        s2.placeholder = shp === 'Cylinder' ? 'Height (ft)' : 'Width (ft)';
        e.querySelector('.ssx').hidden = e.querySelector('.ssu').value !== 'custom';
        ta.placeholder = 'Extra text (optional), added after the save text. Type [] for the DC.';
      }
      var pv = e.querySelector('.pv'),
        showPv = info.isAtk || info.built;
      if (pv) {
        pv.hidden = !showPv;
        pv.innerHTML = showPv
          ? r
            ? '<b>' + esc(info.name || 'Action') + endDot(info.name || 'Action') + '</b> ' + info.html + (info.subsHtml || '')
            : 'Choose a stat or enter a custom value.'
          : '';
      }
    });
  });
  $('sb').innerHTML = P.html;
  if (window.onBuilderRender) window.onBuilderRender(data);
}
function copyText(b) {
  copyToClipboard($('sb').innerText || $('sb').textContent, b);
}
function downloadJpeg() {
  var btn = $('imgBtn'),
    label = btn.textContent;
  if (!window.html2canvas) {
    ecAlert('The image library (vendor/html2canvas.min.js) did not load. Reload the page.');
    return;
  }
  var name = fileBase() + '-stat-block.jpg';
  // Ask for the results folder first, while the click still counts as a user action
  getResultsDir()
    .then(function (dir) {
      btn.disabled = true;
      btn.textContent = 'Creating image...';
      return html2canvas($('sb'), {
        scale: 3,
        backgroundColor: '#fdf1dc',
        onclone: function (d) {
          d.documentElement.classList.add('nodice');
        }
      })
        .then(function (canvas) {
          return new Promise(function (res) {
            canvas.toBlob(res, 'image/jpeg', 0.95);
          });
        })
        .then(function (blob) {
          return saveBlob(dir, blob, name);
        });
    })
    .catch(function (e) {
      if (e && e.name !== 'AbortError') ecAlert('Could not create the image: ' + e.message);
    })
    .then(function () {
      btn.disabled = false;
      btn.textContent = label;
    });
}

// ---- Saving exports into the "results" folder next to "src" ----
// Uses the File System Access API (Chrome / Edge). The folder is picked once and remembered.
// Other browsers fall back to a normal download.
var FS_OK = !!window.showDirectoryPicker;
function fileBase() {
  return fileSlug($('name').value, 'monster');
}
function idb(mode, fn) {
  return new Promise(function (res, rej) {
    var rq = indexedDB.open('encounter-creator', 1);
    rq.onupgradeneeded = function () {
      rq.result.createObjectStore('kv');
    };
    rq.onerror = function () {
      rej(rq.error);
    };
    rq.onsuccess = function () {
      var tx = rq.result.transaction('kv', mode),
        r = fn(tx.objectStore('kv'));
      tx.oncomplete = function () {
        res(r && r.result);
      };
      tx.onerror = function () {
        rej(tx.error);
      };
    };
  });
}
function loadDirHandle() {
  return idb('readonly', function (st) {
    return st.get('resultsDir');
  }).catch(function () {
    return null;
  });
}
function storeDirHandle(h) {
  return idb('readwrite', function (st) {
    st.put(h, 'resultsDir');
  }).catch(function () {});
}
function pickResultsDir() {
  return showDirectoryPicker({ id: 'encounter-results', mode: 'readwrite', startIn: 'documents' })
    .then(function (h) {
      // Picking the creator's main folder also works: we use/create its "results" subfolder
      if (h.name.toLowerCase() === 'results') return h;
      return h.getDirectoryHandle('results', { create: true });
    })
    .then(function (h) {
      return storeDirHandle(h).then(function () {
        showDir(h);
        return h;
      });
    });
}
// Resolves to a folder handle, or null when the browser can only download
function getResultsDir() {
  if (!FS_OK) return Promise.resolve(null);
  return loadDirHandle().then(function (h) {
    if (!h) return pickResultsDir();
    return h
      .queryPermission({ mode: 'readwrite' })
      .then(function (p) {
        return p === 'granted' ? p : h.requestPermission({ mode: 'readwrite' });
      })
      .then(function (p) {
        return p === 'granted' ? h : pickResultsDir();
      });
  });
}
function saveBlob(dir, blob, name) {
  if (!dir) {
    var url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    return Promise.resolve();
  }
  return dir
    .getFileHandle(name, { create: true })
    .then(function (fh) {
      return fh.createWritable();
    })
    .then(function (w) {
      return w.write(blob).then(function () {
        return w.close();
      });
    })
    .then(function () {
      status('Saved ' + name + ' to ' + dir.name + '/');
    });
}
var stTimer;
// A short message under the form ("Saved … to results/"), gone after 4 s
function status(t) {
  var el = $('saveStatus');
  if (!el) return;
  el.textContent = t;
  clearTimeout(stTimer);
  stTimer = setTimeout(function () {
    el.textContent = '';
    showDir();
  }, 4000);
}
// The folder for exports, shown in the menu (Settings) with "Change folder"
function showDir(h) {
  var el = $('dirInfo');
  if (!el) return;
  if (!FS_OK) {
    el.textContent = 'Exports go to your Downloads folder (in Chrome or Edge you can pick a folder).';
    if ($('dirBtn')) $('dirBtn').hidden = true;
    return;
  }
  (h ? Promise.resolve(h) : loadDirHandle()).then(function (d) {
    el.textContent = d ? 'Saving to: ' + d.name + '/' : 'Not chosen yet – you will be asked at the first export.';
  });
}
function changeResultsDir() {
  if (FS_OK) pickResultsDir().catch(function () {});
}
function importClick() {
  if (!window.showOpenFilePicker) {
    $('jsonFile').click();
    return;
  }
  loadDirHandle()
    .then(function (d) {
      var o = { types: [{ description: 'Stat block JSON', accept: { 'application/json': ['.json'] } }] };
      if (d) o.startIn = d;
      return showOpenFilePicker(o);
    })
    .then(function (hs) {
      return hs[0].getFile();
    })
    .then(function (f) {
      return f.text();
    })
    .then(function (t) {
      return ECImport.handleText(t, 'builder');
    })
    .catch(function (e) {
      if (e && e.name !== 'AbortError') ecAlert('Import failed: ' + e.message);
    });
}

var SAVE_FIELDS = {
  ability: '.sa',
  target: '.stg',
  shape: '.ssh',
  size: '.ss1',
  size2: '.ss2',
  origin: '.sor',
  count: '.sct',
  range: '.srg',
  failDamage: '.sfd',
  failDamageType: '.sft',
  failText: '.sfx',
  success: '.ssu',
  successText: '.ssx'
};
function saveData(e) {
  var o = {};
  for (var k in SAVE_FIELDS) o[k] = e.querySelector(SAVE_FIELDS[k]).value;
  return o;
}
function loadSave(e, o) {
  if (!o) return;
  for (var k in SAVE_FIELDS) if (o[k] != null) e.querySelector(SAVE_FIELDS[k]).value = o[k];
}
function collectJSON() {
  var obj = {
    format: 'EncounterCreatorStatBlock',
    version: ECSchema.VERSION.monster,
    basic: {
      swarm: $('swarm').value,
      name: $('name').value,
      size: $('size').value,
      type: $('type').value,
      subtype: $('subtype').value,
      alignment: $('align').value,
      initiative: $('initiative').value,
      initProf: $('initprof').value,
      ac: $('ac').value,
      speed: $('speed').value,
      hitdie: $('hitdie').value,
      hitdice: $('hitdice').value,
      hpcustom: $('hpcustom').value
    },
    abilities: {},
    details: {
      saves: [],
      skills: [],
      vulnerabilities: multiValue('vuln'),
      resistances: multiValue('res'),
      immunities: multiValue('imm'),
      conditionImmunities: multiValue('cimm'),
      senses: $('senses').value,
      languages: $('langs').value,
      cr: $('cr').value
    },
    sections: {}
  };
  ABS.forEach(function (a) {
    obj.abilities[a] = $(a).value;
  });
  obj.details.saves = [].slice.call($('saves').querySelectorAll('input:checked')).map(function (x) {
    return x.value;
  });
  obj.details.skills = [].slice.call($('skills').querySelectorAll('input:checked')).map(function (x) {
    return x.value;
  });
  obj.details.expertise = [].slice
    .call($('skills').querySelectorAll('input:checked'))
    .filter(function (x) {
      return x.dataset.exp === '1';
    })
    .map(function (x) {
      return x.value;
    });
  obj.details.saveCustom = {};
  ABS.forEach(function (a) {
    var v = $('cs-' + a).value;
    if (v !== '') obj.details.saveCustom[a] = v;
  });
  obj.details.skillCustom = {};
  [].forEach.call($('customSkills').querySelectorAll('input'), function (i) {
    if (i.value !== '') obj.details.skillCustom[i.dataset.skill] = i.value;
  });
  if ($('hitdice').dataset.legacy === '1') obj.basic.hplegacy = true;
  obj.details.gear = $('gear').value;
  obj.details.xpLair = $('xplair').value;
  obj.details.incomplete = $('incomplete').checked;
  if (window.__ecSource) obj.source = window.__ecSource;
  SECS.forEach(function (s) {
    obj.sections[s.id] = {
      intro: s.intro ? $('intro-' + s.id).value : null,
      entries: [].slice.call($('list-' + s.id).children).map(function (e) {
        return {
          name: e.querySelector('.en').value,
          kind: e.querySelector('.ek') ? e.querySelector('.ek').value : null,
          stat: e.querySelector('.es') ? e.querySelector('.es').value : null,
          attackType: e.querySelector('.ea') ? e.querySelector('.ea').value : null,
          range: e.querySelector('.er') ? e.querySelector('.er').value : null,
          damage: e.querySelector('.ed') ? e.querySelector('.ed').value : null,
          damageType: e.querySelector('.edt') ? e.querySelector('.edt').value : null,
          extraDamage: e.querySelector('.ed2') ? e.querySelector('.ed2').value : null,
          extraDamageType: e.querySelector('.edt2') ? e.querySelector('.edt2').value : null,
          bonus: e.querySelector('.eb') ? e.querySelector('.eb').value : null,
          usage: e.querySelector('.eu') ? e.querySelector('.eu').value : null,
          save: e.querySelector('.sa') ? saveData(e) : null,
          custom: e.querySelector('.eo') ? e.querySelector('.eo').value : null,
          description: e.querySelector('.et').value,
          subs: [].map.call(e.querySelectorAll('.sub'), function (u) {
            return { name: u.querySelector('.sn').value, description: u.querySelector('.sd').value };
          })
        };
      })
    };
  });
  return obj;
}
function exportJSON() {
  var blob = new Blob([JSON.stringify(collectJSON(), null, 2)], { type: 'application/json' }),
    name = fileBase() + '.json';
  getResultsDir()
    .then(function (dir) {
      return saveBlob(dir, blob, name);
    })
    .catch(function (e) {
      if (e && e.name !== 'AbortError') ecAlert('Export failed: ' + e.message);
    });
}
function setChecks(id, values) {
  $(id)
    .querySelectorAll('input[type=checkbox]')
    .forEach(function (i) {
      i.checked = values.indexOf(i.value) >= 0;
    });
}
function setMultiChecks(id, values) {
  [].forEach.call($(id).querySelectorAll('label.custom'), function (l) {
    l.remove();
  });
  var known = [].map.call($(id).querySelectorAll('input[type=checkbox]'), function (i) {
    return i.value;
  });
  values.forEach(function (v) {
    if (known.indexOf(v) < 0) addCustomOption(id, v, true);
  });
  setChecks(id, values);
  var sum = $(id).querySelector('summary');
  sum.textContent = values.length ? values.join(', ') : 'None';
  sum.className = values.length ? '' : 'empty';
}
function setVal(id, v) {
  var el = $(id);
  if (!el || v == null) return;
  v = String(v);
  if (el.tagName === 'SELECT') {
    var o = [].filter.call(el.options, function (o) {
      return (o.value || o.textContent).toLowerCase() === v.toLowerCase();
    })[0];
    el.value = o ? o.value || o.textContent : '';
  } else el.value = v;
}
// Empties the whole form: every field back to its default, no entries, no custom options, no expertise marks
var formGen = 0; // counts form resets: an undo of a removed entry only puts it back into the same monster
function resetForm() {
  formGen++;
  $('f').reset();
  SECS.forEach(function (s) {
    $('list-' + s.id).innerHTML = '';
  });
  ['vuln', 'res', 'imm', 'cimm'].forEach(function (id) {
    setMultiChecks(id, []);
  });
  setExpertise([]);
  $('hitdice').dataset.legacy = '';
  $('customFold').open = false;
  window.__ecSource = '';
}
function importJSONData(obj) {
  if (!obj || obj.format !== 'EncounterCreatorStatBlock' || !obj.basic || !obj.abilities || !obj.details || !obj.sections)
    throw new Error('Unrecognized JSON stat block format.');
  resetForm(); // nothing of the previous monster may stay (fields missing in the file stay empty)
  var b = obj.basic;
  ['name', 'size', 'type', 'subtype', 'initiative', 'ac', 'speed', 'hitdie', 'hitdice', 'hpcustom'].forEach(function (k) {
    setVal(k, b[k]);
  });
  setVal('initprof', b.initProf || '');
  // saved before "number of hit dice" existed: keep the old HP until the hit dice are edited
  $('hitdice').dataset.legacy = b.hplegacy || (b.hitdice == null && b.hitdie) ? '1' : '';
  setVal('align', b.alignment);
  ABS.forEach(function (a) {
    if (obj.abilities[a] != null) $(a).value = obj.abilities[a];
  });
  if (obj.details.cr != null && CR[obj.details.cr]) $('cr').value = obj.details.cr;
  setChecks('saves', obj.details.saves || []);
  setChecks('skills', obj.details.skills || []);
  setExpertise(obj.details.expertise || []);
  var sc = obj.details.saveCustom || {},
    kc = obj.details.skillCustom || {};
  ABS.forEach(function (a) {
    $('cs-' + a).value = sc[a] != null ? sc[a] : '';
  });
  [].forEach.call($('customSkills').querySelectorAll('input'), function (i) {
    i.value = kc[i.dataset.skill] != null ? kc[i.dataset.skill] : '';
  });
  $('customFold').open = Object.keys(sc).length > 0 || Object.keys(kc).length > 0;
  setVal('swarm', b.swarm || '');
  $('gear').value = obj.details.gear || '';
  $('xplair').value = obj.details.xpLair || '';
  $('incomplete').checked = !!obj.details.incomplete;
  window.__ecSource = obj.source || '';
  setMultiChecks('vuln', obj.details.vulnerabilities || []);
  setMultiChecks('res', obj.details.resistances || []);
  setMultiChecks('imm', obj.details.immunities || []);
  setMultiChecks('cimm', obj.details.conditionImmunities || []);
  if (obj.details.senses != null) $('senses').value = obj.details.senses;
  if (obj.details.languages != null) $('langs').value = obj.details.languages;
  SECS.forEach(function (s) {
    var data = obj.sections[s.id] || { entries: [] };
    $('list-' + s.id).innerHTML = '';
    if (s.intro && data.intro != null) $('intro-' + s.id).value = data.intro;
    (data.entries || []).forEach(function (x) {
      addEntry(s, x.name, x.description);
      var e = $('list-' + s.id).lastChild;
      if (e.querySelector('.ek')) {
        e.querySelector('.ek').value = x.kind || '';
        e.querySelector('.es').value = x.stat || '';
        e.querySelector('.ea').value = x.attackType || 'melee-weapon';
        e.querySelector('.er').value = x.range || '';
        e.querySelector('.ed').value = x.damage || '';
        e.querySelector('.edt').value = x.damageType || '';
        e.querySelector('.ed2').value = x.extraDamage || '';
        e.querySelector('.edt2').value = x.extraDamageType || '';
        e.querySelector('.eb').value = x.bonus == null ? '' : x.bonus;
        e.querySelector('.eo').value = x.custom || '';
        e.querySelector('.eu').value = x.usage || '';
        loadSave(e, x.save);
      }
      (x.subs || []).forEach(function (u) {
        addSub(e, u.name, u.description);
      });
    });
  });
  render();
}
$('jsonFile').addEventListener('change', function (ev) {
  var f = ev.target.files[0];
  if (!f) return;
  var r = new FileReader();
  r.onload = function () {
    ECImport.handleText(String(r.result), 'builder').catch(function (e) {
      ecAlert('Import failed: ' + e.message);
    });
  };
  r.readAsText(f);
  ev.target.value = '';
});

['hitdie', 'hitdice'].forEach(function (id) {
  $(id).addEventListener('input', function () {
    $('hitdice').dataset.legacy = '';
  });
  $(id).addEventListener('change', function () {
    $('hitdice').dataset.legacy = '';
  });
});
$('f').addEventListener('input', render);
$('f').addEventListener('change', render);
render();
showDir();

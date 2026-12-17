// Cloud library: Google login + monsters stored in Firestore under users/{uid}/monsters
import { firebaseConfig, adminUid, ntfyTopic } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, writeBatch, collection, doc, addDoc, setDoc, getDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, where, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = id => document.getElementById(id);
const box = $('cloud');
const msg = t => { $('cloudMsg').textContent = t; };

if (!firebaseConfig.apiKey || firebaseConfig.apiKey === 'PASTE_HERE') {
  msg('Cloud library not set up yet (firebase-config.js is empty).');
  box.classList.add('off'); document.body.classList.add('cloud-off');
  throw new Error('firebase not configured');
}
if (location.protocol === 'file:') {
  msg('Cloud library works on the online version (not when opened as a local file).');
  box.classList.add('off'); document.body.classList.add('cloud-off');
  throw new Error('file protocol');
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Local cache: the list still opens when you have no internet at the table
const db = initializeFirestore(app, { localCache: persistentLocalCache() });

let user = null, unsub = null, currentId = null, monsters = [], friend = false, extraUnsubs = [];
const isAdmin = () => !!user && user.uid === adminUid;

// ---- Friends-only access ----
function popup(text) {
  const d = $('cloudDialog');
  $('cloudDialogText').textContent = text;
  if (d.showModal) d.showModal(); else alert(text);
}
function setFriend(v) {
  friend = v;
  box.classList.toggle('friend', v);
}
async function requestAccess(u) {
  const ref = doc(db, 'requests', u.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const st = snap.data().status;
    msg(st === 'rejected' ? 'Sorry, only friends can store encounters.' : 'Your request is waiting for approval. You can still use the generator and export files.');
    return;
  }
  const name = u.displayName || '', email = u.email || '';
  await setDoc(ref, { name, email, status: 'pending', created: serverTimestamp() });
  msg('Your request is waiting for approval.');
  popup('Sorry, only friends can store encounters. A request has been sent to the owner – once approved, you can save your monsters here.');
  if (ntfyTopic) {
    fetch('https://ntfy.sh/' + encodeURIComponent(ntfyTopic), { method: 'POST', body: 'New request: ' + (name || 'Unknown') + ' (' + email + ')' }).catch(() => {});
  }
}
function li(text, buttons) {
  const el = document.createElement('li');
  const span = document.createElement('span'); span.className = 'who'; span.textContent = text; el.appendChild(span);
  for (const [label, fn, cls] of buttons) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'ghost del'; b.textContent = label;
    b.onclick = () => fn().catch(e => alert(e.message)); el.appendChild(b);
  }
  return el;
}
function startAdmin() {
  $('adminBox').hidden = false;
  document.body.classList.add('is-admin');
  extraUnsubs.push(onSnapshot(query(collection(db, 'requests'), where('status', '==', 'pending')), snap => {
    const ul = $('reqList'); ul.innerHTML = '';
    $('reqCount').textContent = snap.size ? '(' + snap.size + ')' : '';
    if ($('navReq')) $('navReq').textContent = snap.size ? String(snap.size) : '';
    document.body.classList.toggle('has-req', snap.size > 0);
    box.classList.toggle('has-req', snap.size > 0);
    if (!snap.size) ul.innerHTML = '<li class="empty">No open requests.</li>';
    snap.forEach(d => {
      const r = d.data();
      ul.appendChild(li((r.name || 'Unknown') + ' – ' + (r.email || ''), [
        ['Approve', async () => { await setDoc(doc(db, 'allowed', d.id), { name: r.name || '', email: r.email || '', approved: serverTimestamp() }); await updateDoc(d.ref, { status: 'approved' }); }, 'ok'],
        ['Reject', async () => { await updateDoc(d.ref, { status: 'rejected' }); }]
      ]));
    });
  }, e => msg('Could not load requests: ' + e.message)));
  extraUnsubs.push(onSnapshot(collection(db, 'allowed'), snap => {
    const ul = $('friendList'); ul.innerHTML = '';
    if (!snap.size) ul.innerHTML = '<li class="empty">No friends approved yet.</li>';
    snap.forEach(d => {
      const f = d.data();
      ul.appendChild(li((f.name || 'Unknown') + ' – ' + (f.email || ''), [
        ['Remove', async () => {
          if (!confirm('Remove ' + (f.name || f.email) + '? They can no longer save (their saved monsters stay readable for them).')) return;
          await deleteDoc(d.ref); await setDoc(doc(db, 'requests', d.id), { name: f.name || '', email: f.email || '', status: 'rejected', created: serverTimestamp() });
        }]
      ]));
    });
  }));
}

function setCurrent(id, name) {
  currentId = id;
  window.__cloudCurrentId = id || null;
  $('cloudCurrent').textContent = id ? 'Editing: ' + (name || 'Unnamed') : 'New monster (not saved yet)';
}

function renderList() {
  const filter = $('cloudSearch').value.trim().toLowerCase();
  const list = $('cloudList');
  const items = monsters.filter(m => (!filter || (m.name || '').toLowerCase().includes(filter)) && (window.showSrd !== false || !m.source));
  list.innerHTML = '';
  if (!items.length) { list.innerHTML = '<li class="empty">' + (monsters.length ? 'No match.' : 'No monsters saved yet.') + '</li>'; return; }
  for (const m of items) {
    const li = document.createElement('li');
    if (m.id === currentId) li.className = 'active';
    const open = document.createElement('button');
    open.type = 'button'; open.className = 'open';
    open.innerHTML = '<b></b> <span></span>';
    open.querySelector('b').textContent = m.name || 'Unnamed';
    open.querySelector('span').textContent = 'CR ' + (m.cr || '?');
    if (m.source) { const bd = document.createElement('i'); bd.className = 'srdb'; bd.textContent = m.source; open.appendChild(bd); }
    open.onclick = () => openMonster(m);
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'ghost del'; del.textContent = 'Delete';
    del.onclick = async () => {
      if (!confirm('Delete "' + (m.name || 'Unnamed') + '" from the cloud? This cannot be undone.')) return;
      await deleteDoc(doc(db, 'users', user.uid, 'monsters', m.id));
      if (m.shareId) await deleteDoc(doc(db, 'shared', m.shareId)).catch(() => {});
      if (currentId === m.id) setCurrent(null);
      msg('Deleted.');
    };
    const sh = document.createElement('button');
    sh.type = 'button'; sh.className = 'ghost del'; sh.textContent = 'Share';
    sh.onclick = () => share(m).catch(e => alert('Sharing failed: ' + e.message));
    li.append(open, sh, del);
    list.appendChild(li);
  }
}

// Loads a saved monster into the builder (auto-save runs first). Resolves true if loaded.
async function openMonster(m) {
  try {
    if (await importJSONData(m.data) === false) return false;
    setCurrent(m.id, m.name); renderList(); msg('Loaded ' + (m.name || 'monster') + '.');
    return true;
  } catch (e) { alert('Could not load: ' + e.message); return false; }
}

// ---- Bridge for the viewer and the menu (classic scripts) ----
const cloudListeners = [], prepListeners = [];
let prepList = [], prepSynced = false;
const itemListeners = [], campListeners = [];
let campList = [], campSynced = false;
function notifyCamps() { campListeners.forEach(f => { try { f(campList); } catch (e) {} }); }
let itemList = [], itemSynced = false;
// Firestore can't store lists inside lists (item tables), so the item is stored as JSON text
function itemDoc(it) { return { name: it.name || '', updated: it.updated || Date.now(), json: JSON.stringify(it) }; }
function notifyItems() { itemListeners.forEach(f => { try { f(itemList); } catch (e) {} }); }
function notifyPreps() { prepListeners.forEach(f => { try { f(prepList); } catch (e) {} }); }
function notifyCloud() { cloudListeners.forEach(f => { try { f(monsters); } catch (e) {} }); }
window.ECCloud = {
  list: () => monsters,
  loggedIn: () => !!user,
  currentId: () => currentId,
  onChange: fn => { cloudListeners.push(fn); },
  open: id => { const m = monsters.find(x => x.id === id); return m ? openMonster(m) : Promise.resolve(null); },
  isFriend: () => !!user && friend,
  // Pictures for session preps: users/{uid}/images/{id} (info) + {id}~0, {id}~1 … (pieces, a doc may be max 1 MB)
  images: {
    put: async (id, rec) => {
      if (!user || !friend) throw new Error('Only friends can store pictures in the cloud.');
      const d = rec.d, size = 700000, n = Math.max(1, Math.ceil(d.length / size));
      const col = collection(db, 'users', user.uid, 'images');
      for (let i = 0; i < n; i++) await setDoc(doc(col, id + '~' + i), { d: d.slice(i * size, (i + 1) * size) });
      await setDoc(doc(col, id), { n, w: rec.w || 0, h: rec.h || 0, created: Date.now() });
    },
    get: async id => {
      if (!user) return null;
      const col = collection(db, 'users', user.uid, 'images'), m = await getDoc(doc(col, id));
      if (!m.exists()) return null;
      const { n, w, h } = m.data();
      const parts = await Promise.all(Array.from({ length: n }, (_, i) => getDoc(doc(col, id + '~' + i))));
      return { d: parts.map(p => (p.exists() ? p.data().d : '')).join(''), w, h };
    },
    remove: async id => {
      if (!user) return;
      const col = collection(db, 'users', user.uid, 'images'), m = await getDoc(doc(col, id));
      const n = m.exists() ? m.data().n : 0;
      await Promise.all(Array.from({ length: n }, (_, i) => deleteDoc(doc(col, id + '~' + i))));
      await deleteDoc(doc(col, id));
    }
  },
  // Session preps: users/{uid}/preps/{prepId}
  preps: {
    onChange: fn => { prepListeners.push(fn); fn(prepList); },
    synced: () => prepSynced,   // true once the list came from the server (not only from the local cache)
    save: async p => {
      if (!user || !friend) throw new Error('Only friends can store session preps in the cloud.');
      const data = JSON.parse(JSON.stringify(p));
      await setDoc(doc(db, 'users', user.uid, 'preps', p.id), { title: p.title || '', date: p.date || '', updated: p.updated || Date.now(), data });
    },
    remove: async id => { if (user) await deleteDoc(doc(db, 'users', user.uid, 'preps', id)); }
  },
  // Campaigns: users/{uid}/campaigns/{campaignId}
  campaigns: {
    onChange: fn => { campListeners.push(fn); fn(campList); },
    synced: () => campSynced,
    save: async c => {
      if (!user || !friend) throw new Error('Only friends can store campaigns in the cloud.');
      await setDoc(doc(db, 'users', user.uid, 'campaigns', c.id), { name: c.name || '', updated: c.updated || Date.now(), data: JSON.parse(JSON.stringify(c)) });
    },
    remove: async id => { if (user) await deleteDoc(doc(db, 'users', user.uid, 'campaigns', id)); }
  },
  // Magic items: users/{uid}/items/{itemId}
  items: {
    onChange: fn => { itemListeners.push(fn); fn(itemList); },
    synced: () => itemSynced,
    save: async it => {
      if (!user || !friend) throw new Error('Only friends can store magic items in the cloud.');
      await setDoc(doc(db, 'users', user.uid, 'items', it.id), itemDoc(it));
    },
    saveMany: async (list, onProgress) => {
      if (!user || !friend) throw new Error('Only friends can store magic items in the cloud.');
      for (let i = 0; i < list.length; i += 400) {
        const b = writeBatch(db);
        list.slice(i, i + 400).forEach(it => b.set(doc(db, 'users', user.uid, 'items', it.id), itemDoc(it)));
        await b.commit();
        if (onProgress) onProgress(Math.min(list.length, i + 400), list.length);
      }
    },
    remove: async id => { if (user) await deleteDoc(doc(db, 'users', user.uid, 'items', id)); }
  },
  // Save many stat blocks (used by the import dialog)
  saveMany: async (list, opts = {}) => {
    if (!user || !friend) throw new Error('Only friends can store encounters.');
    // mode: 'skip' (default) | 'replace' | 'both' – what to do when a monster with the same name exists
    const mode = opts.mode || (opts.skipExisting ? 'skip' : 'both');
    const have = new Map(monsters.map(m => [(m.name || '').toLowerCase(), m.id]));
    let saved = 0, skipped = 0, replaced = 0, done = 0;
    for (let i = 0; i < list.length; i += 10) {
      await Promise.all(list.slice(i, i + 10).map(async data => {
        const nm = (data.basic.name || 'Unnamed').toLowerCase(), id = have.get(nm);
        if (id && mode === 'skip') skipped++;
        else if (id && mode === 'replace') { await writeMonster(data, id); replaced++; }
        else { const nid = await writeMonster(data, null); have.set(nm, nid); saved++; }
        done++; opts.onProgress?.(done, list.length);
      }));
    }
    msg('Saved ' + saved + ' new monster(s)' + (replaced ? ', replaced ' + replaced : '') + (skipped ? ', skipped ' + skipped : '') + '.');
    return { saved, skipped, replaced };
  }
};
window.dispatchEvent(new Event('ec-cloud-ready'));

function crLabel(data) { const i = Number(data?.details?.cr); return (window.CR && CR[i]) ? CR[i][0] : '?'; }

// Writes a monster to the cloud (new if id is empty) and returns its id
async function writeMonster(data, id) {
  const rec = { name: data.basic.name || 'Unnamed', cr: crLabel(data), source: data.source || '', data, updated: serverTimestamp() };
  const col = collection(db, 'users', user.uid, 'monsters');
  const existing = monsters.find(m => m.id === id);
  if (id) {
    if (existing?.shareId) {
      rec.shareId = existing.shareId;
      await setDoc(doc(db, 'shared', existing.shareId), { owner: user.uid, name: rec.name, cr: rec.cr, data, updated: serverTimestamp() });
    }
    await setDoc(doc(col, id), rec);
    return id;
  }
  const r = await addDoc(col, rec);
  return r.id;
}

async function save(asNew) {
  if (!user) return;
  if (!friend) { popup('Sorry, only friends can store encounters.'); return; }
  const data = collectJSON();
  const id = await writeMonster(data, asNew ? null : currentId);
  sharedName = null;
  setCurrent(id, data.basic.name || 'Unnamed'); renderList();
  window.AutoSave?.markClean(data);
  msg('Saved ' + (data.basic.name || 'Unnamed') + ' to the cloud.');
}

// ---- Auto-save for friends ----
// Called by autosave.js right before another monster is loaded
window.cloudAutoSave = data => {
  if (!user || !friend) return false;
  const id = currentId, name = data.basic.name || 'Unnamed';
  writeMonster(data, id).then(() => msg('Auto-saved ' + name + '.')).catch(e => msg('Auto-save failed: ' + e.message));
  return true;
};
// While editing: save a few seconds after the last change
let autoTimer = null;
function scheduleAuto() {
  if (!window.AutoSave?.enabled() || !user || !friend) return;
  clearTimeout(autoTimer);
  autoTimer = setTimeout(autoSaveNow, 4000);
}
async function autoSaveNow() {
  if (!window.AutoSave?.enabled() || !user || !friend) return;
  const data = collectJSON();
  if (!(data.basic.name || '').trim() || !window.AutoSave.isDirty(data)) return;
  try {
    const id = await writeMonster(data, currentId);
    if (!currentId) setCurrent(id, data.basic.name);
    window.AutoSave.markClean(data); renderList();
    msg('Auto-saved ' + data.basic.name + ' at ' + new Date().toLocaleTimeString().slice(0, 5) + '.');
  } catch (e) { msg('Auto-save failed: ' + e.message); }
}
$('f').addEventListener('input', scheduleAuto);
$('f').addEventListener('change', scheduleAuto);
// Closing the tab: best effort (Firestore keeps the write queued and sends it next time)
window.addEventListener('pagehide', () => { clearTimeout(autoTimer); autoSaveNow(); });
// A restored draft continues the cloud monster it came from
window.addEventListener('ec-draft-restored', e => { if (e.detail.cloudId) setCurrent(e.detail.cloudId, e.detail.name); });

function clearForm() {
  $('f').reset();
  SECS.forEach(s => { $('list-' + s.id).innerHTML = ''; });
  ['vuln', 'res', 'imm', 'cimm'].forEach(id => setMultiChecks(id, []));
  window.__ecSource = '';
  render(); setCurrent(null); renderList();
  window.AutoSave?.markClean();
}

// Upload many exported JSON files at once (e.g. everything in results/)
async function bulkImport(files) {
  if (!friend) { popup('Sorry, only friends can store encounters.'); return; }
  let ok = 0, bad = [];
  for (const f of files) {
    try {
      const data = JSON.parse((await f.text()).replace(/^﻿/, ''));
      if (data?.format !== 'EncounterCreatorStatBlock') throw new Error('wrong format');
      await addDoc(collection(db, 'users', user.uid, 'monsters'),
        { name: data.basic?.name || f.name.replace(/\.json$/i, ''), cr: crLabel(data), data, updated: serverTimestamp() });
      ok++;
    } catch (e) { bad.push(f.name); }
  }
  msg('Uploaded ' + ok + ' monster(s).' + (bad.length ? ' Skipped: ' + bad.join(', ') : ''));
}

// ---- Share links ----
// A shared copy lives in shared/{shareId}; anyone with the link can read it (IDs are random, not listable).
// Saving the monster again updates the shared copy, so the link always shows the latest version.
function shareUrl(id) { return location.origin + location.pathname + '?share=' + id; }
async function share(m) {
  if (!friend) { popup('Sorry, only friends can store encounters.'); return; }
  const shareId = m.shareId || doc(collection(db, 'shared')).id;
  await setDoc(doc(db, 'shared', shareId), { owner: user.uid, name: m.name || 'Unnamed', cr: m.cr || '?', data: m.data, updated: serverTimestamp() });
  if (!m.shareId) await setDoc(doc(db, 'users', user.uid, 'monsters', m.id), { shareId }, { merge: true });
  const url = shareUrl(shareId);
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: m.name || 'Monster', text: 'Stat block: ' + (m.name || 'Monster'), url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); msg('Link copied: ' + url); }
  catch (e) { prompt('Copy this link:', url); }
}
async function openShared(id) {
  try {
    const snap = await getDoc(doc(db, 'shared', id));
    if (!snap.exists()) { msg('This shared monster no longer exists.'); return; }
    const m = snap.data();
    if (await importJSONData(m.data) === false) { msg('Shared monster not opened.'); history.replaceState(null, '', location.pathname); return; }
    setCurrent(null);
    sharedName = m.name || 'monster';
    msg('Shared monster loaded: ' + sharedName + '. Log in and click "Save to cloud" to keep it in your list.');
  } catch (e) { msg('Could not open shared monster: ' + e.message); }
  history.replaceState(null, '', location.pathname);
}
let sharedName = null;
const shareParam = new URLSearchParams(location.search).get('share');
if (shareParam) openShared(shareParam);

$('cloudLogin').onclick = async () => {
  const p = new GoogleAuthProvider();
  try { await signInWithPopup(auth, p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, p);
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') alert('Login failed: ' + e.message);
  }
};
$('cloudLogout').onclick = () => signOut(auth);
$('cloudSave').onclick = () => save(false).catch(e => alert('Save failed: ' + e.message));
$('cloudSaveNew').onclick = () => save(true).catch(e => alert('Save failed: ' + e.message));
$('cloudNew').onclick = () => {
  if (window.AutoSave?.enabled()) { window.AutoSave.beforeSwitch().then(ok => { if (ok) clearForm(); }); }
  else if (confirm('Start a new monster? Unsaved changes in the form are lost.')) clearForm();
};
$('cloudSearch').oninput = renderList;
$('cloudBulk').onclick = () => $('cloudBulkFile').click();
$('cloudBulkFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) { if (!friend) { popup('Sorry, only friends can store encounters.'); return; } ECImport.handleFiles(fs, 'cloud').catch(err => alert('Import failed: ' + err.message)); } };
window.addEventListener('ec-srd-filter', () => renderList());
// Stop these controls from triggering the form's re-render listeners
box.addEventListener('input', e => e.stopPropagation());
box.addEventListener('change', e => e.stopPropagation());

// ---- Daily re-login: sign out 24 h after the last Google sign-in ----
const SESSION_MS = 24 * 60 * 60 * 1000;
let expiredNotice = false;
function sessionExpired(u) {
  const t = Date.parse(u?.metadata?.lastSignInTime || '');
  return !!t && Date.now() - t > SESSION_MS;
}
function checkSession() {
  if (user && sessionExpired(user)) { expiredNotice = true; signOut(auth); }
}
setInterval(checkSession, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkSession(); });

onAuthStateChanged(auth, u => {
  if (u && sessionExpired(u)) { expiredNotice = true; signOut(auth); return; }
  user = u;
  box.classList.toggle('in', !!u);
  document.body.classList.toggle('cloud-in', !!u);   // login area in the header (every page)
  if (unsub) { unsub(); unsub = null; }
  extraUnsubs.forEach(f => f()); extraUnsubs = [];
  $('adminBox').hidden = true; setFriend(false);
  document.body.classList.remove('is-admin', 'has-req');
  if ($('navReq')) $('navReq').textContent = '';
  monsters = []; notifyCloud();
  prepList = []; prepSynced = false; notifyPreps();
  itemList = []; itemSynced = false; notifyItems();
  campList = []; campSynced = false; notifyCamps();
  if (!u) { msg(expiredNotice ? 'Your daily login has expired – please log in again.' : 'Log in to see your monsters on every device.'); renderList(); return; }
  expiredNotice = false;
  $('cloudUser').textContent = u.displayName || u.email;
  msg(sharedName && !currentId ? 'Shared monster "' + sharedName + '" is open. Click "Save to cloud" to keep it.' : '');
  setCurrent(currentId);
  if (isAdmin()) { setFriend(true); startAdmin(); }
  else {
    // Live: as soon as the owner approves, saving unlocks
    let checked = false;
    extraUnsubs.push(onSnapshot(doc(db, 'allowed', u.uid), { includeMetadataChanges: true }, snap => {
      // The first answer can come from this browser's cache before the server has answered:
      // "not approved" only counts when it comes from the server.
      if (!snap.exists() && snap.metadata.fromCache) return;
      if (snap.exists() === friend && checked) return;
      setFriend(snap.exists());
      if (snap.exists()) { if (checked) msg('You have been approved – you can now save monsters.'); }
      else if (!checked) requestAccess(u).catch(e => msg('Could not send request: ' + e.message));
      else msg('Sorry, only friends can store encounters.');
      checked = true;
    }, e => msg('Could not check access: ' + e.message)));
  }
  extraUnsubs.push(onSnapshot(collection(db, 'users', u.uid, 'preps'), { includeMetadataChanges: true }, snap => {
    prepSynced = !snap.metadata.fromCache;
    prepList = snap.docs.map(d => d.data().data).filter(Boolean).sort((a, b) => (b.updated || 0) - (a.updated || 0));
    notifyPreps();
  }, e => console.warn('Session preps:', e.message)));
  extraUnsubs.push(onSnapshot(collection(db, 'users', u.uid, 'items'), { includeMetadataChanges: true }, snap => {
    itemSynced = !snap.metadata.fromCache;
    itemList = snap.docs.map(d => { const x = d.data(); try { return x.json ? JSON.parse(x.json) : x.data; } catch (e) { return null; } }).filter(Boolean);
    notifyItems();
  }, e => console.warn('Magic items:', e.message)));
  extraUnsubs.push(onSnapshot(collection(db, 'users', u.uid, 'campaigns'), { includeMetadataChanges: true }, snap => {
    campSynced = !snap.metadata.fromCache;
    campList = snap.docs.map(d => d.data().data).filter(Boolean);
    notifyCamps();
  }, e => console.warn('Campaigns:', e.message)));
  unsub = onSnapshot(query(collection(db, 'users', u.uid, 'monsters'), orderBy('name')), snap => {
    monsters = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderList(); notifyCloud();
  }, e => msg('Could not load list: ' + e.message));
});

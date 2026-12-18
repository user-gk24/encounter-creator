// Cloud library: Google login + monsters stored in Firestore under users/{uid}/monsters
import { firebaseConfig, adminUid, ntfyTopic } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, writeBatch, collection, doc, addDoc, setDoc, getDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, where, serverTimestamp, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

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

let user = null, unsub = null, monsters = [], monSynced = false, friend = false, extraUnsubs = [];
const isAdmin = () => !!user && user.uid === adminUid;

// ---- Friends-only access ----
function popup(text) {
  const d = $('cloudDialog');
  $('cloudDialogText').textContent = text;
  if (d.showModal) d.showModal(); else ecAlert(text);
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
  popup('Only friends can save in the cloud. A request has been sent to the owner – once approved, your monsters, sessions, campaigns and magic items are saved in the cloud and on every device.');
  if (ntfyTopic) {
    fetch('https://ntfy.sh/' + encodeURIComponent(ntfyTopic), { method: 'POST', body: 'New request: ' + (name || 'Unknown') + ' (' + email + ')' }).catch(() => {});
  }
}
function li(text, buttons) {
  const el = document.createElement('li');
  const span = document.createElement('span'); span.className = 'who'; span.textContent = text; el.appendChild(span);
  for (const [label, fn, cls] of buttons) {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls || 'ghost del'; b.textContent = label;
    b.onclick = () => fn().catch(e => ecAlert(e.message)); el.appendChild(b);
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
  // Removed or rejected: blocked until unblocked here (then they are back under Requests)
  extraUnsubs.push(onSnapshot(query(collection(db, 'requests'), where('status', '==', 'rejected')), snap => {
    const ul = $('blockList'); ul.innerHTML = '';
    if (!snap.size) ul.innerHTML = '<li class="empty">Nobody is blocked.</li>';
    snap.forEach(d => {
      const r = d.data();
      ul.appendChild(li((r.name || 'Unknown') + ' – ' + (r.email || ''), [
        ['Unblock', async () => { await updateDoc(d.ref, { status: 'pending' }); }, 'ok']
      ]));
    });
  }, e => msg('Could not load blocked people: ' + e.message)));
  extraUnsubs.push(onSnapshot(collection(db, 'allowed'), snap => {
    const ul = $('friendList'); ul.innerHTML = '';
    if (!snap.size) ul.innerHTML = '<li class="empty">No friends approved yet.</li>';
    snap.forEach(d => {
      const f = d.data();
      ul.appendChild(li((f.name || 'Unknown') + ' – ' + (f.email || ''), [
        ['Remove', async () => {
          if (!await ecConfirm('Remove ' + (f.name || f.email) + '? They can no longer save (what they saved stays readable for them) and can\'t ask again until you unblock them under “Blocked”.', 'Remove')) return;
          await deleteDoc(d.ref); await setDoc(doc(db, 'requests', d.id), { name: f.name || '', email: f.email || '', status: 'rejected', created: serverTimestamp() });
        }]
      ]));
    });
  }));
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
// Saving after an edit (store.js passes base = the version that was edited): the cloud is checked
// right before writing. If it has a newer version (saved on another device in the same moment),
// nothing is written and the error carries that version (.conflict) - store.js then keeps both.
// If it was deleted on another device or tab, nothing is written either (.deleted): it doesn't come back.
function msOf(u) { return typeof u === 'number' ? u : (u && u.toMillis ? u.toMillis() : (u && u.seconds ? u.seconds * 1000 : 0)); }
async function guardedSet(ref, rec, base, entryOf) {
  if (typeof base !== 'number') return setDoc(ref, rec);
  await runTransaction(db, async t => {
    const s = await t.get(ref);
    if (!s.exists() && base > 0) { const e = new Error('deleted on another device'); e.deleted = true; throw e; }
    if (s.exists() && msOf(s.data().updated) > base) {
      const e = new Error('changed on another device'); e.conflict = entryOf(s) || {}; throw e;
    }
    t.set(ref, rec);
  });
}
const prepOf = s => s.data().data, campOf = s => s.data().data;
const itemOf = s => { const x = s.data(); try { return x.json ? JSON.parse(x.json) : x.data; } catch (e) { return null; } };
window.ECCloud = {
  list: () => monsters,
  loggedIn: () => !!user,
  uid: () => user ? user.uid : null,
  isFriend: () => !!user && friend,
  // Monsters: users/{uid}/monsters/{id} – the list and saving are in monsters.js (store.js)
  monsters: {
    onChange: fn => { cloudListeners.push(fn); fn(monsters); },
    synced: () => monSynced,
    save: async (e, base) => {
      if (!user || !friend) throw new Error('Only friends can store monsters in the cloud.');
      await writeMonster(e.data, e.id, e.updated, base, e.shareId);
    },
    // keepShare: the share link is removed later (Undo bar: when the deletion becomes final)
    remove: async (id, keepShare) => {
      if (!user) return;
      const m = monsters.find(x => x.id === id);
      await deleteDoc(doc(db, 'users', user.uid, 'monsters', id));
      if (m?.shareId && !keepShare) await deleteDoc(doc(db, 'shared', m.shareId)).catch(() => {});
    }
  },
  share: m => share(m),
  // Read-only share links for magic items and session preps (same shared/ collection as monsters)
  shareEntry: (kind, entry, images) => shareEntry(kind, entry, images),
  unshare: id => unshare(id),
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
    save: async (p, base) => {
      if (!user || !friend) throw new Error('Only friends can store session preps in the cloud.');
      const data = JSON.parse(JSON.stringify(p));
      await guardedSet(doc(db, 'users', user.uid, 'preps', p.id), { title: p.title || '', date: p.date || '', updated: p.updated || Date.now(), data }, base, prepOf);
    },
    remove: async id => { if (user) await deleteDoc(doc(db, 'users', user.uid, 'preps', id)); }
  },
  // Campaigns: users/{uid}/campaigns/{campaignId}
  campaigns: {
    onChange: fn => { campListeners.push(fn); fn(campList); },
    synced: () => campSynced,
    save: async (c, base) => {
      if (!user || !friend) throw new Error('Only friends can store campaigns in the cloud.');
      await guardedSet(doc(db, 'users', user.uid, 'campaigns', c.id), { name: c.name || '', updated: c.updated || Date.now(), data: JSON.parse(JSON.stringify(c)) }, base, campOf);
    },
    remove: async id => { if (user) await deleteDoc(doc(db, 'users', user.uid, 'campaigns', id)); }
  },
  // Magic items: users/{uid}/items/{itemId}
  items: {
    onChange: fn => { itemListeners.push(fn); fn(itemList); },
    synced: () => itemSynced,
    save: async (it, base) => {
      if (!user || !friend) throw new Error('Only friends can store magic items in the cloud.');
      await guardedSet(doc(db, 'users', user.uid, 'items', it.id), itemDoc(it), base, itemOf);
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
};
window.dispatchEvent(new Event('ec-cloud-ready'));

function crLabel(data) { const i = Number(data?.details?.cr); return (window.CR && CR[i]) ? CR[i][0] : '?'; }

// Writes a monster to the cloud (a new id if id is empty) and returns its id
async function writeMonster(data, id, updated, base, shareId) {
  const rec = { name: data.basic.name || 'Unnamed', cr: crLabel(data), source: data.source || '', data, updated: updated || Date.now() };
  const col = collection(db, 'users', user.uid, 'monsters');
  id = id || doc(col).id;
  const existing = monsters.find(m => m.id === id);
  if (existing?.shareId || shareId) rec.shareId = existing?.shareId || shareId;   // (shareId: a deleted monster put back)
  await guardedSet(doc(col, id), rec, base, s => ({ id: s.id, ...s.data() }));
  if (rec.shareId) {   // the share link always shows the latest version
    await setDoc(doc(db, 'shared', rec.shareId), { owner: user.uid, name: rec.name, cr: rec.cr, data, updated: serverTimestamp() });
  }
  return id;
}

// ---- Share links ----
// A shared copy lives in shared/{shareId}; anyone with the link can read it (IDs are random, not listable).
// Saving the monster again updates the shared copy, so the link always shows the latest version.
function shareUrl(id) { return location.origin + location.pathname + '?share=' + id; }
async function share(m) {
  if (!friend) { popup('Only friends can share and save in the cloud.'); return; }
  const shareId = m.shareId || doc(collection(db, 'shared')).id;
  await setDoc(doc(db, 'shared', shareId), { owner: user.uid, name: m.name || 'Unnamed', cr: m.cr || '?', data: m.data, updated: serverTimestamp() });
  if (!m.shareId) await setDoc(doc(db, 'users', user.uid, 'monsters', m.id), { shareId }, { merge: true });
  const url = shareUrl(shareId);
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title: m.name || 'Monster', text: 'Stat block: ' + (m.name || 'Monster'), url }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); msg('Link copied: ' + url); }
  catch (e) { ecPrompt('Copy this link:', url); }
}
// A magic item or session prep: one doc with the entry as JSON text (Firestore can't store lists in lists),
// pictures in pieces next to it: shared/{shareId}~{imageId}~0, ~1 … (each doc max 1 MB)
async function shareEntry(kind, entry, images) {
  if (!user || !friend) throw new Error('Only friends can share.');
  const shareId = entry.shareId || doc(collection(db, 'shared')).id, size = 700000, imgs = {};
  const old = entry.shareId ? await getDoc(doc(db, 'shared', shareId)) : null;
  for (const im of images || []) {
    const n = Math.max(1, Math.ceil(im.d.length / size));
    for (let i = 0; i < n; i++) await setDoc(doc(db, 'shared', shareId + '~' + im.id + '~' + i), { owner: user.uid, d: im.d.slice(i * size, (i + 1) * size) });
    imgs[im.id] = { n, w: im.w || 0, h: im.h || 0 };
  }
  // pictures that are no longer in it
  const before = old && old.exists() ? (old.data().images || {}) : {};
  for (const [iid, x] of Object.entries(before)) {
    if (imgs[iid]) continue;
    for (let i = 0; i < (x.n || 0); i++) await deleteDoc(doc(db, 'shared', shareId + '~' + iid + '~' + i)).catch(() => {});
  }
  await setDoc(doc(db, 'shared', shareId), { owner: user.uid, kind, name: entry.name || entry.title || '', json: JSON.stringify(entry), images: imgs, updated: serverTimestamp() });
  return { shareId, url: shareUrl(shareId) };
}
async function unshare(shareId) {
  if (!user || !shareId) return;
  const old = await getDoc(doc(db, 'shared', shareId));
  if (!old.exists()) return;
  for (const [iid, x] of Object.entries(old.data().images || {})) {
    for (let i = 0; i < (x.n || 0); i++) await deleteDoc(doc(db, 'shared', shareId + '~' + iid + '~' + i)).catch(() => {});
  }
  await deleteDoc(doc(db, 'shared', shareId));
}
async function sharedImages(shareId, imgs) {
  const out = {};
  await Promise.all(Object.entries(imgs || {}).map(async ([iid, x]) => {
    const parts = await Promise.all(Array.from({ length: x.n || 0 }, (_, i) => getDoc(doc(db, 'shared', shareId + '~' + iid + '~' + i))));
    out[iid] = { d: parts.map(p => (p.exists() ? p.data().d : '')).join(''), w: x.w, h: x.h };
  }));
  return out;
}
async function openShared(id) {
  try {
    const snap = await getDoc(doc(db, 'shared', id));
    if (!snap.exists()) { msg('This shared link no longer exists.'); ecAlert('This shared link no longer exists.'); history.replaceState(null, '', location.pathname); return; }
    const m = snap.data();
    if (m.kind === 'item' || m.kind === 'prep') {   // read-only view
      const entry = JSON.parse(m.json || '{}');
      const imgs = m.kind === 'prep' ? await sharedImages(id, m.images) : {};
      window.ECShowShared(m.kind, entry, imgs);
      history.replaceState(null, '', location.pathname);
      return;
    }
    if (await importJSONData(m.data) === false) { msg('Shared monster not opened.'); history.replaceState(null, '', location.pathname); return; }
    sharedName = m.name || 'monster';
    msg('Shared monster loaded: ' + sharedName + '. Change anything (or use “Duplicate”) to keep it in your list.');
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
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') ecAlert('Login failed: ' + e.message);
  }
};
$('cloudLogout').onclick = () => signOut(auth);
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
  window.dispatchEvent(new CustomEvent('ec-user', { detail: u ? u.uid : null }));   // store.js closes entries of another account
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
  monSynced = false;
  if (!u) { msg(expiredNotice ? 'Your daily login has expired – please log in again.' : 'Log in (top right) to keep your monsters, sessions, campaigns and magic items in the cloud on every device. Until then everything is saved in this browser.'); return; }
  expiredNotice = false;
  $('cloudUser').textContent = u.displayName || u.email;
  $('cloudLogout').title = 'Logged in as ' + (u.displayName || u.email);
  msg('');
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
      if (snap.exists()) { if (checked) msg('You have been approved – everything you make is now saved in the cloud.'); }
      else if (!checked) requestAccess(u).catch(e => msg('Could not send request: ' + e.message));
      else msg('Only friends can save in the cloud – until you are approved, everything is saved in this browser.');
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
  unsub = onSnapshot(query(collection(db, 'users', u.uid, 'monsters'), orderBy('name')), { includeMetadataChanges: true }, snap => {
    monSynced = !snap.metadata.fromCache;
    monsters = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    notifyCloud();
  }, e => msg('Could not load list: ' + e.message));
});

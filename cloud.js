// Cloud library: Google login + monsters stored in Firestore under users/{uid}/monsters
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, collection, doc, addDoc, setDoc, getDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = id => document.getElementById(id);
const box = $('cloud');
const msg = t => { $('cloudMsg').textContent = t; };

if (!firebaseConfig.apiKey || firebaseConfig.apiKey === 'PASTE_HERE') {
  msg('Cloud library not set up yet (firebase-config.js is empty).');
  box.classList.add('off');
  throw new Error('firebase not configured');
}
if (location.protocol === 'file:') {
  msg('Cloud library works on the online version (not when opened as a local file).');
  box.classList.add('off');
  throw new Error('file protocol');
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Local cache: the list still opens when you have no internet at the table
const db = initializeFirestore(app, { localCache: persistentLocalCache() });

let user = null, unsub = null, currentId = null, monsters = [];

function setCurrent(id, name) {
  currentId = id;
  $('cloudCurrent').textContent = id ? 'Editing: ' + (name || 'Unnamed') : 'New monster (not saved yet)';
}

function renderList() {
  const filter = $('cloudSearch').value.trim().toLowerCase();
  const list = $('cloudList');
  const items = monsters.filter(m => !filter || (m.name || '').toLowerCase().includes(filter));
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
    open.onclick = () => {
      try { importJSONData(m.data); setCurrent(m.id, m.name); renderList(); msg('Loaded ' + (m.name || 'monster') + '.'); }
      catch (e) { alert('Could not load: ' + e.message); }
    };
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

function crLabel(data) { const i = Number(data?.details?.cr); return (window.CR && CR[i]) ? CR[i][0] : '?'; }

async function save(asNew) {
  if (!user) return;
  const data = collectJSON();
  const rec = { name: data.basic.name || 'Unnamed', cr: crLabel(data), data, updated: serverTimestamp() };
  const col = collection(db, 'users', user.uid, 'monsters');
  const existing = monsters.find(m => m.id === currentId);
  if (currentId && !asNew) {
    if (existing?.shareId) {
      rec.shareId = existing.shareId;
      await setDoc(doc(db, 'shared', existing.shareId), { owner: user.uid, name: rec.name, cr: rec.cr, data, updated: serverTimestamp() });
    }
    await setDoc(doc(col, currentId), rec);
  }
  else { const r = await addDoc(col, rec); currentId = r.id; }
  sharedName = null;
  setCurrent(currentId, rec.name); renderList();
  msg('Saved ' + rec.name + ' to the cloud.');
}

function clearForm() {
  $('f').reset();
  SECS.forEach(s => { $('list-' + s.id).innerHTML = ''; });
  ['vuln', 'res', 'imm', 'cimm'].forEach(id => setMultiChecks(id, []));
  render(); setCurrent(null); renderList();
}

// Upload many exported JSON files at once (e.g. everything in results/)
async function bulkImport(files) {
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
    importJSONData(m.data);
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
$('cloudNew').onclick = () => { if (confirm('Start a new monster? Unsaved changes in the form are lost.')) clearForm(); };
$('cloudSearch').oninput = renderList;
$('cloudBulk').onclick = () => $('cloudBulkFile').click();
$('cloudBulkFile').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) bulkImport(fs); };
// Stop these controls from triggering the form's re-render listeners
box.addEventListener('input', e => e.stopPropagation());
box.addEventListener('change', e => e.stopPropagation());

onAuthStateChanged(auth, u => {
  user = u;
  box.classList.toggle('in', !!u);
  if (unsub) { unsub(); unsub = null; }
  monsters = [];
  if (!u) { msg('Log in to see your monsters on every device.'); renderList(); return; }
  $('cloudUser').textContent = u.displayName || u.email;
  msg(sharedName && !currentId ? 'Shared monster "' + sharedName + '" is open. Click "Save to cloud" to keep it.' : '');
  setCurrent(currentId);
  unsub = onSnapshot(query(collection(db, 'users', u.uid, 'monsters'), orderBy('name')), snap => {
    monsters = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    renderList();
  }, e => msg('Could not load list: ' + e.message));
});

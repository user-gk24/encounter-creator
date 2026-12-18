# Test harness: the app against the local Firebase emulators (test browser only).
import asyncio, json, re, os, tempfile, urllib.request
HERE=os.path.dirname(os.path.abspath(__file__))
APP=os.path.abspath(os.path.join(HERE,'..','..'))+'/'                     # the app = the repository
SDK=os.environ.get('EC_FIREBASE_SDK') or os.path.join(HERE,'..','.sdk','node_modules','firebase')+'/'   # see tests/README.md
FIX=os.path.join(HERE,'..','fixtures')+'/'
TMP=os.path.join(tempfile.gettempdir(),'ec-tests'); os.makedirs(TMP, exist_ok=True)
CHROME=os.environ.get('CHROME') or None             # None = the Chromium that comes with Playwright
SRD_ITEMS=os.environ.get('EC_SRD_ITEMS') or FIX+'srd52_magic_items.json'   # optional, not in the repository
ADMIN='J311miXTpKOKgi61fAwGVS0RItj2'
def emu(path, body=None, method='POST'):
    req=urllib.request.Request('http://127.0.0.1:9099'+path, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'Content-Type':'application/json','Authorization':'Bearer owner'})
    return json.loads(urllib.request.urlopen(req).read() or b'{}')
def reset():
    for u in ['http://127.0.0.1:8080/emulator/v1/projects/demo-ec/databases/(default)/documents','http://127.0.0.1:9099/emulator/v1/projects/demo-ec/accounts']:
        urllib.request.urlopen(urllib.request.Request(u, method='DELETE'))
    emu('/identitytoolkit.googleapis.com/v1/projects/demo-ec/accounts:batchCreate', {'users':[
        {'localId':ADMIN,'email':'gregor@test.dev','displayName':'Gregor','providerUserInfo':[{'providerId':'google.com','rawId':'g-admin','email':'gregor@test.dev','displayName':'Gregor'}]},
        {'localId':'friend1','email':'friend@test.dev','displayName':'Friend','providerUserInfo':[{'providerId':'google.com','rawId':'g-friend','email':'friend@test.dev','displayName':'Friend'}]},
        {'localId':'alt1','email':'alt@test.dev','displayName':'Alt','providerUserInfo':[{'providerId':'google.com','rawId':'g-alt','email':'alt@test.dev','displayName':'Alt'}]},
    ]})
def admin_write(path, fields):
    # owner bypasses rules
    body={'fields':{k:{'stringValue':v} for k,v in fields.items()}}
    req=urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/'+path, data=json.dumps(body).encode(), method='PATCH', headers={'Content-Type':'application/json','Authorization':'Bearer owner'})
    return json.loads(urllib.request.urlopen(req).read())
def admin_get(path):
    req=urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/'+path, headers={'Authorization':'Bearer owner'})
    try: return json.loads(urllib.request.urlopen(req).read())
    except Exception as e: return {'error':str(e)}
CONFIG="export const firebaseConfig={apiKey:'demo-key',authDomain:'demo-ec.firebaseapp.com',projectId:'demo-ec',appId:'1:1:web:1'};export const adminUid='%s';export const ntfyTopic='';"%ADMIN
def patched_cloud():
    s=open(APP+'cloud.js',encoding='utf-8').read()
    s=s.replace("signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';","signOut, connectAuthEmulator, signInWithCredential } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';",1)
    s=s.replace(" } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';",", connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';",1)
    s=s.replace("const auth = getAuth(app);","const auth = getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});\nwindow.__login=(sub,email,name)=>signInWithCredential(auth,GoogleAuthProvider.credential(JSON.stringify({sub,email,name,email_verified:true})));window.__logout=()=>signOut(auth);",1)
    s=re.sub(r"(const db = initializeFirestore\(app, \{[^;]*\);)", r"\1 connectFirestoreEmulator(db,'127.0.0.1',8080);", s, count=1)
    assert 'connectFirestoreEmulator(db' in s and 'window.__login' in s
    return s
async def setup(ctx):
    async def gst(r):
        name=r.request.url.rsplit('/',1)[1].split('?')[0]
        if not os.path.exists(SDK+name): await r.abort(); return   # no SDK here: the app works without the cloud (logged-out tests)
        await r.fulfill(path=SDK+name, content_type='text/javascript')
    await ctx.route('**/www.gstatic.com/firebasejs/**', gst)
    await ctx.route('**/firebase-config.js*', lambda r: r.fulfill(body=CONFIG, content_type='text/javascript'))
    cl=patched_cloud()
    await ctx.route('**/cloud.js*', lambda r: r.fulfill(body=cl, content_type='text/javascript'))
    await ctx.route('**/ntfy.sh/**', lambda r: r.abort())

# Documents of a user collection in the emulator (names; session preps: (title, [notes]))
def coll(uid, c):
    docs=[]; tok=''
    while True:
        r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/users/%s/%s?pageSize=300%s'%(uid,c,'&pageToken='+tok if tok else ''),headers={'Authorization':'Bearer owner'})).read())
        docs+=r.get('documents',[]); tok=r.get('nextPageToken')
        if not tok: break
    out=[]
    for d in docs:
        f=d['fields']
        if c=='preps':
            x=f['data']['mapValue']['fields']; out.append((x.get('title',{}).get('stringValue'), [b['mapValue']['fields'].get('title',{}).get('stringValue') for b in x.get('blocks',{}).get('arrayValue',{}).get('values',[])]))
        elif c=='monsters': out.append(f['data']['mapValue']['fields']['basic']['mapValue']['fields']['name'].get('stringValue'))
        elif c=='items': out.append(json.loads(f['json']['stringValue']).get('name'))
        elif c=='campaigns': out.append(f['name'].get('stringValue'))
    return sorted(out, key=str)

import os
import asyncio, sys, json, shutil, urllib.request; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from fbh import *
from th import EC_AUTO
from playwright.async_api import async_playwright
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
ok=True
def check(label, cond):
    global ok; ok = ok and cond; print(('PASS ' if cond else 'FAIL ')+label)
async def main():
    reset(); admin_write('allowed/friend1', {'name':'Friend','email':'friend@test.dev'})
    shutil.rmtree(TMP+'/prof', ignore_errors=True)
    async with async_playwright() as p:
        ctx=await p.chromium.launch_persistent_context(TMP+'/prof', executable_path=CHROME, viewport={'width':1300,'height':850})
        await setup(ctx); await ctx.add_init_script(EC_AUTO); await ctx.route('**/accounts.google.com/**', lambda r: r.abort())
        pg=ctx.pages[0]; errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        A="window.__login('g-admin','gregor@test.dev','Gregor')"; B="window.__login('g-friend','friend@test.dev','Friend')"
        await pg.goto('http://localhost:8000/index.html'); await pg.wait_for_timeout(1200)
        await pg.evaluate(A); await pg.wait_for_timeout(2000)
        # (a) unsaved change at the moment of switching
        await pg.evaluate("UI.show('prep')"); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle', 'A-Session'); await pg.wait_for_timeout(2500)
        await pg.fill('#pEditor .ptitle', 'A-Session pending'); await pg.wait_for_timeout(100)
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(300); await pg.evaluate(B); await pg.wait_for_timeout(3000)
        check('a: B got nothing', coll('friend1','preps')==[])
        check('a: editor closed after switch', await pg.locator('#pEditor .ptitle').count()==0)
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(300); await pg.evaluate(A); await pg.wait_for_timeout(3500)
        check('a: back in A the pending change is saved: %s'%coll(ADMIN,'preps'), coll(ADMIN,'preps')==[('A-Session pending',[''])])
        # (b) log out and in with the same account keeps it open and saves
        await pg.click('#pList >> text=A-Session pending'); await pg.wait_for_timeout(800)
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(800)
        await pg.fill('#pEditor .ptitle', 'A typed while logged out'); await pg.wait_for_timeout(1500)
        st=await pg.evaluate("document.getElementById('pWhere').textContent"); print('   status logged out:', st)
        await pg.evaluate(A); await pg.wait_for_timeout(3500)
        check('b: same account again saves: %s'%coll(ADMIN,'preps'), coll(ADMIN,'preps')==[('A typed while logged out',[''])])
        check('b: still open', (await pg.locator('#pEditor .ptitle').input_value())=='A typed while logged out')
        # (b2) logged out with a change, then the OTHER account logs in: not saved there, saved later in A
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(800)
        await pg.fill('#pEditor .ptitle', 'A offline 2'); await pg.wait_for_timeout(1500)
        await pg.evaluate(B); await pg.wait_for_timeout(3000)
        check('b2: B got nothing', coll('friend1','preps')==[])
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(300); await pg.evaluate(A); await pg.wait_for_timeout(3500)
        check('b2: saved in A later: %s'%coll(ADMIN,'preps'), coll(ADMIN,'preps')==[('A offline 2',[''])])
        # (c) monsters
        await pg.evaluate("UI.show('builder')"); await pg.wait_for_timeout(300)
        await pg.click('#mNew'); await pg.fill('#name','A-Goblin'); await pg.wait_for_timeout(2500)
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(300); await pg.evaluate(B); await pg.wait_for_timeout(3000)
        check('c: form empty in B', await pg.input_value('#name')=='')
        await pg.fill('#name','B-Orc'); await pg.wait_for_timeout(2500)
        check('c: monsters A=%s B=%s'%(coll(ADMIN,'monsters'),coll('friend1','monsters')), coll(ADMIN,'monsters')==['A-Goblin'] and coll('friend1','monsters')==['B-Orc'])
        # (d) items
        await pg.evaluate("UI.show('items')"); await pg.wait_for_timeout(300)
        await pg.click('#iNew'); await pg.fill('#iEditor .miname','B-Ring'); await pg.wait_for_timeout(2500)
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(300); await pg.evaluate(A); await pg.wait_for_timeout(3000)
        check('d: item editor closed in A', await pg.locator('#iEditor .miname').count()==0)
        check('d: items A=%s B=%s'%(coll(ADMIN,'items'),coll('friend1','items')), coll(ADMIN,'items')==[] and coll('friend1','items')==['B-Ring'])
        check('no page errors %s'%errs[:3], not errs)
        await ctx.close()
    print('ALL PASS' if ok else 'SOME FAILED')
if __name__ == '__main__': asyncio.run(main())

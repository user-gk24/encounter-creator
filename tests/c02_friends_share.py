import os
import asyncio, sys, json, shutil, urllib.request; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from fbh import *
from th import EC_AUTO

from playwright.async_api import async_playwright
BASE='http://localhost:8000/index.html'
A="window.__login('g-admin','gregor@test.dev','Gregor')"; F="window.__login('g-friend','friend@test.dev','Friend')"; ALT="window.__login('g-alt','alt@test.dev','Alt')"
def shared():
    r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/shared?pageSize=300',headers={'Authorization':'Bearer owner'})).read())
    return {d['name'].split('/')[-1]: d['fields'] for d in r.get('documents',[])}
res=[]
def check(label, cond): res.append(cond); print(('PASS ' if cond else 'FAIL ')+label)
async def newctx(p, name):
    shutil.rmtree(TMP+'/prof-'+name, ignore_errors=True)
    ctx=await p.chromium.launch_persistent_context(TMP+'/prof-'+name, executable_path=CHROME, viewport={'width':1300,'height':850}, permissions=['clipboard-read','clipboard-write'])
    await setup(ctx); await ctx.add_init_script(EC_AUTO); await ctx.route('**/accounts.google.com/**', lambda r: r.abort())
    pg=ctx.pages[0]; pg.errs=[]; pg.dialogs=[]
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    async def dlg(d): pg.dialogs.append(d.message); await d.accept()
    pg.on('dialog', lambda d: asyncio.ensure_future(dlg(d)))
    await pg.goto(BASE); await pg.wait_for_timeout(1200)
    return ctx, pg
async def cmsg(pg): return await pg.evaluate("document.getElementById('cloudMsg').textContent")
async def main():
    reset(); admin_write('allowed/friend1', {'name':'Friend','email':'friend@test.dev'})
    async with async_playwright() as p:
        X, xp = await newctx(p,'x'); await xp.evaluate(A); await xp.wait_for_timeout(2500)
        # 1 friend request + approval
        Y, yp = await newctx(p,'y'); await yp.evaluate(ALT); await yp.wait_for_timeout(3000)
        rq=admin_get('requests/alt1').get('fields',{})
        check('1 request sent: status=%s'%rq.get('status',{}).get('stringValue'), rq.get('status',{}).get('stringValue')=='pending')
        print('   alt sees:', await cmsg(yp), '| open popup:', await yp.evaluate("[...document.querySelectorAll('dialog[open]')].map(d=>d.innerText.slice(0,80))"))
        await yp.keyboard.press('Escape'); await yp.wait_for_timeout(300)
        await xp.wait_for_timeout(500)
        req=await xp.evaluate("document.getElementById('reqList').textContent")
        check('1 admin sees request: %r'%req[:40], 'Alt' in req)
        await xp.evaluate("[...document.querySelectorAll('#reqList button')].find(b=>b.textContent=='Approve').click()"); await xp.wait_for_timeout(2500)
        print('   alt sees after approve:', await cmsg(yp))
        await yp.evaluate("UI.show('items')"); await yp.click('#iNew'); await yp.fill('#iEditor .miname','Alt-Ring'); await yp.wait_for_timeout(2500)
        check('1 approved alt saves to cloud: %s'%coll('alt1','items'), coll('alt1','items')==['Alt-Ring'])
        # 2 reload: no "waiting for approval"
        await yp.reload(); await yp.wait_for_timeout(3500); m=await cmsg(yp)
        check('2 after reload no waiting message: %r'%m, 'waiting' not in m.lower() and 'only friends' not in m.lower())
        check('2 cloud buttons there (To cloud/Share possible)', await yp.evaluate("ECCloud.isFriend()"))
        # 3 admin Remove (current behaviour: blocks)
        await xp.evaluate("[...document.querySelectorAll('#friendList button')].find(b=>b.closest('li').textContent.includes('Alt')).click()"); await xp.wait_for_timeout(2500)
        print('   after Remove: request status =', admin_get('requests/alt1').get('fields',{}).get('status',{}).get('stringValue'), '| allowed exists:', 'error' not in admin_get('allowed/alt1'))
        await yp.reload(); await yp.wait_for_timeout(3000); print('   removed alt sees:', await cmsg(yp))
        await Y.close()
        # 4 To cloud
        Z, zp = await newctx(p,'z'); await zp.evaluate("UI.show('items')"); await zp.click('#iNew'); await zp.fill('#iEditor .miname','Local-Ring'); await zp.wait_for_timeout(2000)
        await zp.evaluate(F); await zp.wait_for_timeout(3000)
        n=await zp.locator('#iList button', has_text='To cloud').count(); check('4 To cloud button shown (%d)'%n, n>=1)
        await zp.locator('#iList button', has_text='To cloud').first.click(); await zp.wait_for_timeout(2500)
        check('4 moved: cloud=%s local=%s'%(coll('friend1','items'), await zp.evaluate("JSON.parse(localStorage.getItem('ec-items')||'[]').length")), coll('friend1','items')==['Local-Ring'] and await zp.evaluate("JSON.parse(localStorage.getItem('ec-items')||'[]').length")==0)
        await Z.close()
        # 5 conflict between two devices (same account)
        await xp.evaluate("UI.show('items')"); await xp.click('#iNew'); await xp.fill('#iEditor .miname','Shared-Ring'); await xp.wait_for_timeout(2500)
        W, wp = await newctx(p,'w'); await wp.evaluate(A); await wp.wait_for_timeout(3000); await wp.evaluate("UI.show('items')")
        await wp.locator('#iList li', has_text='Shared-Ring').first.locator('.pname, a, span').first.click(); await wp.wait_for_timeout(800)
        print('   device 2 opened:', await wp.input_value('#iEditor .miname'))
        await asyncio.gather(xp.fill('#iEditor .miname','Ring X'), wp.fill('#iEditor .miname','Ring W')); await xp.wait_for_timeout(4000)
        names=coll(ADMIN,'items'); print('   admin items:', names, '| alerts:', [d[:60] for d in xp.dialogs+wp.dialogs])
        check('5 both versions kept', len(names)==2 and any('my changes' in n for n in names))
        await W.close()
        # 6 share an item
        await xp.locator('#iList li', has_text='Ring W').first.locator('.pname, a, span').first.click(); await xp.wait_for_timeout(500)
        await xp.locator('#iBar button, .mibar button, button', has_text='Share').first.click(); await xp.wait_for_timeout(2500)
        sh={k:v for k,v in shared().items() if '~' not in k and v.get('kind',{}).get('stringValue')=='item'}
        check('6 item share doc created', len(sh)==1); sid=list(sh)[0] if sh else ''
        V, vp = await newctx(p,'v'); await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3000)
        txt=await vp.evaluate("(document.querySelector('.shared')||{}).innerText||''")
        check('6 logged-out link shows read-only item: %r'%txt[:50], 'Ring W' in txt and 'read only' in txt)
        await xp.locator('#iEditor button, button', has_text='Delete').first.click(); await xp.wait_for_timeout(2500)
        await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3000)
        t1=await vp.evaluate("(document.querySelector('.shared')||{}).innerText||''")
        check('6 deleted item, Undo still possible: link still works', 'Ring W' in t1)
        await xp.locator('.undobar button', has_text='OK').click(); await xp.wait_for_timeout(2500)
        await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3000)
        t2='|'.join(await vp.evaluate("window.__ecd"))
        check('6 deletion final (OK): link gone (%s)'%t2, 'no longer exists' in t2)
        # 7 share a session prep (notes only when ticked)
        await xp.evaluate("UI.show('prep')"); await xp.click('#pNew'); await xp.fill('#pEditor .ptitle','Shared Session'); await xp.fill("#pEditor textarea[placeholder^='Goals']",'SECRET NOTE'); await xp.wait_for_timeout(2500)
        await xp.locator('#pEditor button', has_text='Share').first.click(); await xp.wait_for_timeout(400)
        await xp.locator('dialog.pshare button', has_text='Create link').click(); await xp.wait_for_timeout(3000)
        sh={k:v for k,v in shared().items() if v.get('kind',{}).get('stringValue')=='prep'}; sid=list(sh)[0] if sh else ''
        j=json.loads(sh[sid]['json']['stringValue']) if sid else {}
        check('7 prep shared without notes', sid and j.get('title')=='Shared Session' and not j.get('notes'))
        await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3000)
        txt=await vp.evaluate("(document.querySelector('.shared')||{}).innerText||''")
        check('7 link shows session, no notes', 'Shared Session' in txt and 'SECRET' not in txt)
        await xp.locator('#pEditor button', has_text='Share').first.click(); await xp.wait_for_timeout(400)
        await xp.locator('dialog.pshare input[type=checkbox]').first.check(); await xp.locator('dialog.pshare button', has_text='Update link').click(); await xp.wait_for_timeout(3000)
        j=json.loads(shared()[sid]['json']['stringValue']); check('7 same link, notes when ticked', j.get('notes')=='SECRET NOTE')
        await V.close()
        # 8 SRD items import into the cloud
        await xp.evaluate("UI.show('items')"); await xp.set_input_files('#iFiles',SRD_ITEMS); await xp.wait_for_timeout(15000)
        n=len(coll(ADMIN,'items')); print('   admin items after import:', n, '| msg:', await xp.evaluate("document.getElementById('iMsg') ? document.getElementById('iMsg').textContent : ''"))
        check('8 SRD items imported into the cloud (%d)'%n, n>200)
        check('no page errors %s'%(xp.errs[:3]), not xp.errs)
        await X.close()
    print('ALL PASS' if all(res) else 'SOME FAILED')
asyncio.run(main())

import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
# runs: logged in only (needs the emulator)
from th import *
import urllib.request

def shared():
    r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/shared?pageSize=300',headers={'Authorization':'Bearer owner'})).read())
    return {d['name'].split('/')[-1]: d['fields'] for d in r.get('documents',[])}
async def main():
    fresh_cloud()
    async with async_playwright() as p:
        # 7.1 login button on every section (logged out), name + Log out after login
        ctx, pg = await newctx(p,'s7a', login=False)
        vis=[]
        for t in ['builder','viewer','prep','items']:
            await show(pg,t); vis.append(await pg.is_visible('#cloudLogin'))
        await pg.evaluate("window.__login('g-friend','friend@test.dev','Friend')"); await pg.wait_for_timeout(2500); await pg.keyboard.press('Escape')
        acct=await pg.evaluate("document.getElementById('acct').innerText")
        check('7.1 "Log in with Google" top right on every section; after login name + "Log out"', all(vis) and 'Friend' in acct and 'Log out' in acct and not await pg.is_visible('#cloudLogin'), (vis, acct))
        # 7.6 monsters saved in this browser before login: "this browser" + To cloud
        await pg.evaluate("window.__logout()"); await pg.wait_for_timeout(800); await show(pg,'builder')
        await pg.click('#mNew'); await pg.fill('#name','Local Lich'); await pg.wait_for_timeout(1500)
        await pg.evaluate("window.__login('g-friend','friend@test.dev','Friend')"); await pg.wait_for_timeout(3000); await pg.keyboard.press('Escape')
        li=pg.locator('#cloudList li', has_text='Local Lich'); tag=await li.inner_text(); hasbtn=await li.locator('button', has_text='To cloud').count()
        await li.locator('button', has_text='To cloud').click(); await pg.wait_for_timeout(2500)
        check('7.6 monster from this browser shows "this browser" + To cloud; it moves', 'this browser' in tag and hasbtn==1 and 'Local Lich' in coll('friend1','monsters') and await pg.evaluate("JSON.parse(localStorage.getItem('ec-monsters')||'[]').length")==0, (tag, coll('friend1','monsters')))
        # 7.5 status Saving … then Saved in the cloud · HH:MM
        await pg.click('#mNew'); await pg.fill('#name','Cloud Kraken'); seen=set()
        for i in range(30):
            seen.add(await pg.evaluate("document.getElementById('mWhere').textContent")); await pg.wait_for_timeout(60)
        import re
        fin=[x for x in seen if re.match(r'^Saved in the cloud · \d\d:\d\d$', x)]
        check('7.5 change a monster: "Saving …", then "Saved in the cloud · HH:MM"', 'Saving …' in seen and fin, seen)
        # 7.8 delete the open monster right after a change
        await pg.fill('#ac','19'); await pg.locator('#cloudList li.active button', has_text='Delete').click(); await pg.wait_for_timeout(4000)
        check('7.8 delete the open monster right after a change: it does not reappear', 'Cloud Kraken' not in coll('friend1','monsters') and 'Cloud Kraken' not in await pg.evaluate("Monsters.list().map(m=>m.name).join()"))
        # 7.9 share a monster
        await pg.locator('#cloudList li', has_text='Local Lich').locator('button', has_text='Share').click(); await pg.wait_for_timeout(2500)
        sm=[k for k,v in shared().items() if v.get('name',{}).get('stringValue')=='Local Lich']
        v=await p.chromium.launch(executable_path=CHROME); vc=await v.new_context(); await setup(vc); vp=await vc.new_page(); await prep_page(vp)
        await vp.goto(BASE+'?share='+(sm[0] if sm else 'x')); await vp.wait_for_timeout(3000)
        check('7.9 Share on a monster gives a working link (opens logged out)', sm and await vp.input_value('#name')=='Local Lich', sm)
        # 7.7 same monster on two devices
        ctx2, p2 = await newctx(p,'s7b'); await p2.locator('#cloudList li .open', has_text='Local Lich').click(); await p2.wait_for_timeout(500)
        await pg.locator('#cloudList li .open', has_text='Local Lich').click(); await pg.wait_for_timeout(500)
        await asyncio.gather(pg.fill('#speed','40 ft.'), p2.fill('#speed','50 ft.')); await pg.wait_for_timeout(4000)
        ms=coll('friend1','monsters')
        check('7.7 same monster changed on two devices: both kept, one "(my changes …)"', any('my changes' in m for m in ms) and ms.count('Local Lich')==1, ms)
        # 7.10 campaign on a second device
        await show(pg,'prep'); await pg.click('#pNewCamp'); await pg.keyboard.type('Cloud Campaign'); await pg.wait_for_timeout(2500)
        await show(p2,'prep'); await p2.wait_for_timeout(1500)
        check('7.10 campaign saved to the cloud shows on a second device', 'Cloud Campaign' in coll('friend1','campaigns') and 'Cloud Campaign' in await p2.evaluate("document.getElementById('pList').innerText"))
        await ctx2.close()
        # 7.11-7.15 session share link
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Shared Loot Ring'); await pg.wait_for_timeout(1500)
        await show(pg,'prep'); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Share Me'); await pg.fill("#pEditor textarea[placeholder^='Goals']",'SECRET NOTE')
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Old Hermit'); await pg.keyboard.press('Tab')
        await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc input').last.fill('Misty Cave'); await pg.keyboard.press('Tab')
        await pg.get_by_role('button', name='Add a Combat + Riddle block').click(); await pg.wait_for_timeout(300)
        blk=pg.locator('#pEditor fieldset.pblock').last
        await open_secs(pg); await blk.locator('.pbtitle').fill('Bridge Troll'); await blk.locator('.psol').fill('ANSWER-ECHO'); await blk.locator('button', has_text='+ Hint').click(); await blk.locator('.phint input').fill('HINT-ONE')
        await blk.locator('.pmsearch').click(); await blk.locator('.pmsearch').fill('Lich'); await pg.wait_for_timeout(300); await pg.locator('#pEditor .vpicklist:visible button', has_text='Local Lich').first.click(); await pg.wait_for_timeout(300)
        blk=pg.locator('#pEditor fieldset.pblock').last
        await blk.locator('.pisearch').click(); await blk.locator('.pisearch').fill('Loot'); await pg.wait_for_timeout(300); await pg.locator('#pEditor .vpicklist:visible button', has_text='Shared Loot Ring').first.click(); await pg.wait_for_timeout(300)
        blk=pg.locator('#pEditor fieldset.pblock').last
        await blk.locator('input[type=file]').set_input_files(FIX+'map.png'); await pg.wait_for_timeout(2500)
        await pg.locator('#pEditor .pbar button', has_text='Share').first.click(); await pg.wait_for_timeout(300)
        boxes=await pg.locator('dialog.pshare input[type=checkbox]').evaluate_all("a=>a.map(x=>x.checked)"); dtext=await pg.evaluate("document.querySelector('dialog.pshare').innerText")
        await pg.locator('dialog.pshare button', has_text='Create link').click(); await pg.wait_for_timeout(5000)
        check('7.12 session Share asks about notes and riddle solutions, both off by default', boxes==[False,False] and 'notes' in dtext and 'riddle' in dtext.lower(), (boxes, dtext))
        sid=[k for k,v in shared().items() if v.get('kind',{}).get('stringValue')=='prep'][0]
        await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(4000)
        await vp.evaluate("document.querySelectorAll('.shared details').forEach(d=>d.open=true)"); await vp.wait_for_timeout(1500)
        txt=await vp.evaluate("document.querySelector('.shared').innerText"); imgs=await vp.evaluate("[...document.querySelectorAll('.shared img')].filter(i=>i.naturalWidth>0).length")
        edit=await vp.evaluate("[...document.querySelectorAll('.shared input, .shared textarea, .shared select, .shared [contenteditable]')].length")
        ok=all(w in txt for w in ['Share Me','Bridge Troll','Local Lich','Shared Loot Ring','Old Hermit','Misty Cave']) and imgs>=1 and 'SECRET' not in txt and 'ANSWER-ECHO' not in txt and 'HINT-ONE' not in txt and edit==0
        check('7.13 logged-out link: title, block, picture, monster, item, people, places; no notes/riddle answers; nothing editable', ok, (imgs, edit, txt[:400]))
        await pg.locator('#pEditor .pbar button', has_text='Share').first.click(); await pg.wait_for_timeout(300)
        await pg.locator('dialog.pshare input[type=checkbox]').nth(0).check(); await pg.locator('dialog.pshare input[type=checkbox]').nth(1).check()
        await pg.locator('dialog.pshare button', has_text='Update link').click(); await pg.wait_for_timeout(5000)
        await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(4000); await vp.evaluate("document.querySelectorAll('.shared details').forEach(d=>d.open=true)")
        txt=await vp.evaluate("document.querySelector('.shared').innerText")
        check('7.14 share again with both ticked: same link shows notes and answers', 'SECRET NOTE' in txt and 'ANSWER-ECHO' in txt and 'HINT-ONE' in txt, txt[:300])
        await pg.locator('#pList li', has_text='Share Me').locator('button', has_text='Delete').click(); await pg.wait_for_timeout(1000)
        await uok(pg); await pg.wait_for_timeout(3000)   # the deletion is final: now the link and pictures go
        vp.dialogs.clear(); await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3000); vp.dialogs+=await vp.evaluate("[...document.querySelectorAll('dialog.ecdlg .ecdlgtext')].map(d=>d.textContent)")
        left=[k for k in shared() if k.startswith(sid)]
        check('7.15 delete the session: link says it no longer exists (pictures removed too)', any('no longer exists' in d for d in vp.dialogs) and not left, (vp.dialogs, left))
        check('7.x no page errors', not pg.errs and not vp.errs, (pg.errs[:3], vp.errs[:3]))
        await v.close(); await ctx.close()
    summary()
asyncio.run(main())

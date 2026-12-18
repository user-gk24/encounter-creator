import os
import asyncio, sys, json, shutil, urllib.request; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from fbh import *
from th import EC_AUTO, uok
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'c02_friends_share.py')).read().split('async def main')[0].split('from playwright')[1].split('\n',1)[1])

from playwright.async_api import async_playwright
async def main():
    reset()
    async with async_playwright() as p:
        X, xp = await newctx(p,'x'); await xp.evaluate(A); await xp.wait_for_timeout(2500)
        Y, yp = await newctx(p,'y'); await yp.evaluate(F); await yp.wait_for_timeout(2500); await yp.keyboard.press('Escape')
        await xp.evaluate("[...document.querySelectorAll('#reqList button')].find(b=>b.textContent=='Approve').click()"); await xp.wait_for_timeout(2500)
        check('B1 approved friend', await yp.evaluate("ECCloud.isFriend()"))
        print('   blocked list before:', await xp.evaluate("document.getElementById('blockList').textContent"))
        await xp.evaluate("[...document.querySelectorAll('#friendList button')].find(b=>b.closest('li').textContent.includes('Friend')).click()"); await xp.wait_for_timeout(2500)
        bl=await xp.evaluate("document.getElementById('blockList').textContent"); check('B2 removed friend is under Blocked: %r'%bl, 'Friend' in bl and 'Unblock' in bl)
        check('B2 friend can no longer save', not await yp.evaluate("ECCloud.isFriend()"))
        await xp.evaluate("[...document.querySelectorAll('#blockList button')].find(b=>b.textContent=='Unblock').click()"); await xp.wait_for_timeout(2500)
        rq=await xp.evaluate("document.getElementById('reqList').textContent"); check('B3 after Unblock back under Requests: %r'%rq, 'Friend' in rq)
        await xp.evaluate("[...document.querySelectorAll('#reqList button')].find(b=>b.textContent=='Approve').click()"); await xp.wait_for_timeout(2500)
        check('B4 approved again, friend can save without reload', await yp.evaluate("ECCloud.isFriend()"))
        check('B4 blocked list empty', 'Nobody' in await xp.evaluate("document.getElementById('blockList').textContent"))
        # campaign with two sessions, one shared; delete campaign
        await xp.evaluate("UI.show('prep')"); await xp.click('#pNewCamp'); await xp.wait_for_timeout(300)
        await xp.locator('#pEditor input').first.fill('Camp One'); await xp.wait_for_timeout(2000)
        for t in ['S1','S2']:
            await xp.locator('button:visible', has_text='+ Session').first.click(); await xp.wait_for_timeout(300)
            await xp.fill('#pEditor .ptitle', t); await xp.wait_for_timeout(2000)
        await xp.locator('button:visible', has_text='Share').first.click(); await xp.wait_for_timeout(300)
        await xp.locator('dialog.pshare button', has_text='Create link').click(); await xp.wait_for_timeout(3000)
        await xp.click('#pNew'); await xp.fill('#pEditor .ptitle','Other'); await xp.wait_for_timeout(2000)
        print('   before:', coll(ADMIN,'preps'), coll(ADMIN,'campaigns'), '| shared:', len(shared()))
        xp.dialogs.clear()
        await xp.locator('#pList button[title="Delete this campaign and its sessions"]').first.click(); await xp.wait_for_timeout(3000)
        print('   confirm text:', xp.dialogs[:1])
        pr=coll(ADMIN,'preps'); check('C1 campaign + its 2 sessions deleted, other kept: %s %s'%(pr, coll(ADMIN,'campaigns')), [x[0] for x in pr]==['Other'] and coll(ADMIN,'campaigns')==[])
        c2a=len(shared())>0; await uok(xp); await xp.wait_for_timeout(2500)
        check('C2 share link of the deleted session stays while Undo is possible, removed after OK', c2a and len(shared())==0)
        lst=await xp.evaluate("document.getElementById('pList').textContent"); check('C3 list no longer shows them', 'S1' not in lst and 'Camp One' not in lst)
        check('no page errors %s'%xp.errs[:3], not xp.errs)
        await X.close(); await Y.close()
    print('ALL PASS' if all(res) else 'SOME FAILED')
asyncio.run(main())

import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# In-app dialogs + Undo bar
async def bar(pg): return await pg.evaluate("(()=>{const b=document.querySelector('.undobar');return b&&!b.hidden?b.querySelector('.undotext').textContent:''})()")
async def undo(pg): await pg.locator('.undobar button', has_text='Undo').click(); await pg.wait_for_timeout(1500)
async def ok(pg): await pg.locator('.undobar button', has_text='OK').click(); await pg.wait_for_timeout(800)
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s21', w=1400, init='window.__ecManual=true')
        # --- monsters
        await pg.fill('#name','Undo Goblin'); await pg.wait_for_timeout(2500)
        ls=lambda: pg.evaluate("[...document.querySelectorAll('#cloudList li')].map(l=>l.innerText).join('|')")
        await pg.locator('#cloudList li', has_text='Undo Goblin').locator('button', has_text='Delete').click(); await pg.wait_for_timeout(1500)
        t=await bar(pg); gone='Undo Goblin' not in await ls()
        await undo(pg); back='Undo Goblin' in await ls()
        check('21.1 Delete monster: no browser dialog, gone at once, Undo bar "Removed: …", Undo brings it back', not pg.dialogs and gone and 'Undo Goblin' in t and back, (pg.dialogs,t,gone,back))
        await pg.reload(); await pg.wait_for_timeout(2500)
        check('21.2 the monster put back is still there after a reload', 'Undo Goblin' in await ls(), await ls())
        # --- magic items: a new deletion makes the previous final
        await show(pg,'items')
        for nm in ['Ring A','Ring B']:
            await pg.click('#iNew'); await pg.fill('#iEditor .miname', nm); await pg.wait_for_timeout(2000)
        il=lambda: pg.evaluate("[...document.querySelectorAll('#iList li')].map(l=>l.innerText).join('|')")
        await pg.locator('#iList li', has_text='Ring A').locator('button', has_text='Delete').click(); await pg.wait_for_timeout(1200)
        await pg.locator('#iList li', has_text='Ring B').locator('button', has_text='Delete').click(); await pg.wait_for_timeout(1200)
        t=await bar(pg); await undo(pg); l=await il()
        check('21.3 two deletions: the bar shows only the last one; Undo brings back B, A stays deleted', 'Ring B' in t and 'Ring B' in l and 'Ring A' not in l, (t,l))
        await pg.locator('#iList li', has_text='Ring B').locator('button', has_text='Delete').click(); await pg.wait_for_timeout(1200)
        await ok(pg); h=await bar(pg)
        await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'items')
        check('21.4 OK hides the bar; deleted stays deleted after a reload', h=='' and 'Ring B' not in await il(), (h, await il()))
        # --- session prep: person, block, section, campaign with sessions
        await show(pg,'prep')
        await pg.click('#pNewCamp'); await pg.keyboard.type('Undo Camp'); await pg.wait_for_timeout(600)
        await pg.locator('#pEditor .pbar button', has_text='+ Session').click(); await pg.fill('#pEditor .ptitle','Undo Session')
        for nm in ['Anna','Bert','Cora']:
            await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill(nm); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(1500)
        names=lambda: pg.evaluate("[...document.querySelectorAll('#pEditor .pnpc > .top input')].map(i=>i.value)")
        await pg.locator('#pEditor .pnpc').nth(1).locator('button[title="Remove person"]').click(); await pg.wait_for_timeout(600)
        mid=await names(); t=await bar(pg); await undo(pg); after=await names()
        check('21.5 remove a person: gone at once, Undo puts it back at the same place', mid==['Anna','Cora'] and '"Bert"' in t and after==['Anna','Bert','Cora'], (mid,t,after))
        blk=pg.locator('#pEditor fieldset.pblock').first
        await blk.locator('textarea').first.fill('Important text'); await pg.wait_for_timeout(1200)
        nb=await pg.locator('#pEditor fieldset.pblock').count()
        await blk.locator('button[title="Remove block"]').click(); await pg.wait_for_timeout(600)
        mid=await pg.locator('#pEditor fieldset.pblock').count(); await undo(pg)
        txt=await pg.locator('#pEditor fieldset.pblock').first.locator('textarea').first.input_value()
        check('21.6 remove a block with text: Undo brings it back with its text', mid==nb-1 and txt=='Important text', (nb,mid,txt))
        # loot section with coins -> remove -> undo
        await pg.locator('#pEditor fieldset.pblock').first.locator('.paddsec button', has_text='Loot').click(); await pg.wait_for_timeout(300)
        await pg.locator('#pEditor .ploot input[type=number]').first.fill('25'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(800)
        await pg.locator('#pEditor .ploot .psechead .rm').click(); await pg.wait_for_timeout(600)
        mid=await pg.locator('#pEditor .ploot').count(); await undo(pg)
        v=await pg.locator('#pEditor .ploot input[type=number]').first.input_value() if await pg.locator('#pEditor .ploot').count() else None
        check('21.7 remove the Loot section: gone, Undo shows it again with the coins', mid==0 and v=='25', (mid,v))
        # "New person…" in a dropdown uses the in-page dialog
        await pg.wait_for_timeout(1200)
        sel=pg.locator('#pEditor fieldset.pblock').first.locator('select').filter(has_text='New location').first
        await sel.select_option('__new'); await pg.wait_for_timeout(300)
        dl=await pg.locator('dialog.ecdlg[open]').count()
        await pg.locator('dialog.ecdlg[open] input').fill('Dark Cave'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        locs=await pg.evaluate("[...document.querySelectorAll('#pEditor .ploc > .top input')].map(i=>i.value)")
        check('21.8 "New location…" asks in a dialog inside the page, Enter creates it', dl==1 and 'Dark Cave' in locs and not pg.dialogs, (dl,locs,pg.dialogs))
        await pg.wait_for_timeout(1500)
        # delete the campaign with its session -> both gone -> undo -> both back
        pl=lambda: pg.evaluate("document.getElementById('pList').innerText")
        await pg.locator('#pList button[title="Delete this campaign and its sessions"]').click(); await pg.wait_for_timeout(1500)
        l1=await pl(); t=await bar(pg); await undo(pg); await pg.wait_for_timeout(1500); l2=await pl()
        await pg.reload(); await pg.wait_for_timeout(3000); await show(pg,'prep'); l3=await pl()
        check('21.9 delete campaign: it and its session go at once, Undo brings both back (also after a reload)', 'Undo Camp' not in l1 and 'Undo Session' not in l1 and '1 session' in t and 'Undo Camp' in l2 and 'Undo Session' in l2 and 'Undo Camp' in l3 and 'Undo Session' in l3, (l1[:80],t,l2[:120],l3[:120]))
        # --- viewer Clear all
        await show(pg,'viewer')
        await pg.evaluate("Viewer.add({kind:'item',src:'file',name:'X',data:MagicItems.normalize({name:'Test Wand'})})"); await pg.wait_for_timeout(300)
        n0=await pg.evaluate("document.querySelectorAll('#vGrid > *').length")
        await pg.click('#vClear'); await pg.wait_for_timeout(300); n1=await pg.evaluate("document.querySelectorAll('#vGrid > *').length")
        await undo(pg); n2=await pg.evaluate("document.querySelectorAll('#vGrid > *').length")
        check('21.10 viewer "Clear all": no question, Undo brings them back', n0>=1 and n1==0 and n2==n0 and not pg.dialogs, (n0,n1,n2))
        # --- dialog: Escape = cancel ; restore version confirm
        r=await pg.evaluate("(async()=>{const p=ecConfirm('Sure?','Yes');await new Promise(r=>setTimeout(r,50));document.querySelector('dialog.ecdlg').dispatchEvent(new Event('cancel',{cancelable:true}));return await p})()")
        check('21.11 ecConfirm: Esc = No', r is False, r)
        check('21.12 no page errors, no browser dialogs', not pg.errs and not pg.dialogs, (pg.errs, pg.dialogs))
        await ctx.close()
    summary()
asyncio.run(main())

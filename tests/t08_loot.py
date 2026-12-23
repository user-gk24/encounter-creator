import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
NOPICK="delete window.showDirectoryPicker;"
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s8', init=PRINT_INIT+NOPICK)
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Gem Ring'); await pg.wait_for_timeout(1500)
        await show(pg,'prep'); await pg.click('#pNewCamp'); await pg.keyboard.type('Loot Camp'); await pg.wait_for_timeout(2000)
        await pg.locator('#pEditor .pbar button', has_text='+ Session').click(); await pg.fill('#pEditor .ptitle','Loot Session'); await pg.wait_for_timeout(300); await open_secs(pg)
        L=pg.locator('#pEditor fieldset.pblock').first.locator('.ploot')
        head=(await L.locator('.pshead').inner_text()).strip().split('\n')[0].replace('✕','').strip()
        # coins: + / − / typing
        gp=L.locator('.pcoin', has_text='GP'); sp=L.locator('.pcoin', has_text='SP'); pp=L.locator('.pcoin', has_text='PP'); cp=L.locator('.pcoin', has_text='CP')
        await gp.locator('input').focus()
        for i in range(3): await pg.keyboard.press('ArrowUp')
        await pg.keyboard.press('ArrowDown')
        await sp.locator('input').fill('30'); await pp.locator('input').fill('1')
        await cp.locator('input').focus(); await pg.keyboard.press('ArrowDown')
        nb=await L.locator('.pcoin button').count()
        v=[await x.locator('input').input_value() for x in (cp,sp,gp,pp)]
        check('8.1 section is called "Loot"; CP/SP/GP/PP fields (no − + buttons), arrows and typing; no negatives', head=='Loot' and v==['0','30','2','1'] and nb==0, (head, v, nb))
        # text items with quantity, several
        await L.locator('button', has_text='+ Item').click(); await pg.keyboard.type('Shield')
        await pg.keyboard.press('Enter'); await pg.keyboard.type('Longsword')
        R=L.locator('.plootrow'); await R.nth(1).locator('.plootq').fill('2')
        await L.locator('button', has_text='+ Item').click(); n=await R.count(); nd=len(pg.dialogs)
        await R.last.locator('.rm').click(); await pg.wait_for_timeout(200); e1=await R.count()==n-1 and len(pg.dialogs)==nd
        await R.first.locator('.rm').click(); await pg.wait_for_timeout(200); e2=await R.count()==n-2 and await ubar(pg)!=''; await uundo(pg); e2=e2 and await R.count()==n-1
        await R.nth(1).locator('button', has_text='▲').click(); await pg.wait_for_timeout(200)
        order=[await R.nth(i).locator('.ploott').input_value() for i in range(await R.count())]
        check('8.2 several plain items with quantity; Enter adds the next; ▲▼; empty removed at once, filled asks', order==['Longsword','Shield'] and e1 and e2 and await R.nth(0).locator('.plootq').input_value()=='2', (order, e1, e2))
        await L.locator('.pisearch').click(); await L.locator('.pisearch').fill('Gem'); await pg.wait_for_timeout(300); await pg.locator('#pEditor .vpicklist:visible button', has_text='Gem Ring').first.click(); await pg.wait_for_timeout(300)
        # second block with gold
        await pg.get_by_role('button', name='Add a Lore block').click(); await pg.wait_for_timeout(300); await open_secs(pg)
        L2=pg.locator('#pEditor fieldset.pblock').last.locator('.ploot'); await L2.locator('.pcoin', has_text='GP').locator('input').fill('120'); await pg.wait_for_timeout(1500)
        await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'prep')
        if await pg.locator('#pEditor .ptitle').count()==0: await pg.locator('#pList li .open', has_text='Loot Session').click(); await pg.wait_for_timeout(300)
        L=pg.locator('#pEditor fieldset.pblock').first.locator('.ploot')
        v=[await L.locator('.pcoin', has_text=k).locator('input').input_value() for k in ('CP','SP','GP','PP')]
        t=[await L.locator('.plootrow').nth(i).locator('.ploott').input_value() for i in range(await L.locator('.plootrow').count())]
        check('8.3 loot survives reload', v==['0','30','2','1'] and t==['Longsword','Shield'], (v,t))
        # read mode
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#pRead details').forEach(d=>d.open=true)")
        rd=await pg.evaluate("document.getElementById('pRead').innerText")
        check('8.4 Read mode: "Session loot" total and per block "Loot" line with coins and items, magic item clickable', 'Session loot 1 pp, 122 gp, 30 sp' in rd and '1 pp, 2 gp, 30 sp · 2 × Longsword · Shield' in rd and 'Loot 120 gp' in rd and 'Gem Ring' in rd, rd[:600])
        await pg.locator('#pRead .rit', has_text='Gem Ring').click(); await pg.wait_for_timeout(300)
        check('8.5 magic item card still opens in Read mode', 'Gem Ring' in await pg.evaluate("(document.querySelector('#pRead .rmons .sb.mi')||{}).innerText||''"))
        t,dp=await do_print(pg)
        check('8.6 printed read view contains the loot', 'Session loot' in t and 'Longsword' in t and '122 gp' in t, t[:300])
        await pg.locator('#pEditor .pseg button', has_text='Edit').click()
        # campaign overview
        await pg.locator('#pList li .open', has_text='Loot Camp').click(); await pg.wait_for_timeout(300)
        await pg.locator('#pEditor .ploots input[type=checkbox]').check(); await pg.wait_for_timeout(500)
        ov=await pg.evaluate("document.querySelector('#pEditor .ploots').innerText")
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300); rv=await pg.evaluate("document.getElementById('pEditor').innerText")
        await pg.locator('#pEditor .pseg button', has_text='Edit').click()
        check('8.7 campaign loot overview: per session coins, items, magic items + all coins', 'Loot Session' in ov and '2 × Longsword' in ov and 'Gem Ring' in ov and 'All coins: 1 pp, 122 gp, 30 sp' in ov and 'All coins 1 pp, 122 gp, 30 sp' in rv, (ov, rv[-300:]))
        # block with only loot asks before removing
        await pg.locator('#pList li .open', has_text='Loot Session').click(); await pg.wait_for_timeout(300)
        nb=await pg.locator('#pEditor fieldset.pblock').count(); await pg.locator('#pEditor fieldset.pblock').last.locator('.rm[title="Remove block"]').click(); await pg.wait_for_timeout(200)
        u=await ubar(pg); await uundo(pg)
        check('8.8 a block that only has coins counts as content: Undo bar, Undo brings it back', 'block' in u and await pg.locator('#pEditor fieldset.pblock').count()==nb, u)
        # export / import keeps it
        pg.downloads.clear(); await pg.locator('#pEditor .pbar button', has_text='Export JSON').click(); await pg.wait_for_timeout(1000)
        await pg.downloads[0].save_as(TMP+'/loot.json'); d=json.load(open(TMP+'/loot.json'))
        check('8.9 export contains coins and items', d['blocks'][0]['coins']['gp']==2 and d['blocks'][0]['loot'][0]=={'text':'Longsword','qty':2}, d['blocks'][0].get('coins'))
        # old session without loot fields
        old=json.loads(json.dumps(d)); old['id']='oldsess1'; old['title']='Old Session'
        for b in old['blocks']: b.pop('coins',None); b.pop('loot',None)
        json.dump(old, open(TMP+'/oldsess.json','w')); await pg.set_input_files('#pFiles',TMP+'/oldsess.json'); await pg.wait_for_timeout(1500)
        await pg.locator('#pList li .open', has_text='Old Session').first.click(); await pg.wait_for_timeout(300)
        ov=[await pg.locator('#pEditor fieldset.pblock').first.locator('.pcoin input').nth(i).input_value() for i in range(4)]
        check('8.10 old session without loot fields opens: coins 0, no items', ov==['0','0','0','0'] and await pg.locator('#pEditor fieldset.pblock').first.locator('.plootrow').count()==0, ov)
        if LOGIN:
            await pg.locator('#pList li .open', has_text='Loot Session').click(); await pg.wait_for_timeout(300)
            await pg.locator('#pEditor .pbar button', has_text='Share').first.click(); await pg.locator('dialog.pshare button', has_text='Create link').click(); await pg.wait_for_timeout(4000)
            import urllib.request
            r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/shared?pageSize=50',headers={'Authorization':'Bearer owner'})).read())
            sid=[x['name'].split('/')[-1] for x in r.get('documents',[]) if x['fields'].get('kind',{}).get('stringValue')=='prep'][0]
            v=await p.chromium.launch(executable_path=CHROME); vc=await v.new_context(); await setup(vc); vp=await vc.new_page()
            await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3500); await vp.evaluate("document.querySelectorAll('.shared details').forEach(d=>d.open=true)")
            st=await vp.evaluate("document.querySelector('.shared').innerText")
            check('8.11 share link shows the loot', 'Session loot' in st and '2 × Longsword' in st, st[:300]); await v.close()
        check('8.x no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

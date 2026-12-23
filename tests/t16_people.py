import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
import urllib.request
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s16', w=1400)
        await pg.evaluate("""(()=>{const a=collectJSON();a.basic.name='Pirate Captain';a.details.cr='5';return Monsters.saveMany([a],'both')})()"""); await pg.wait_for_timeout(500)
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Captain Hat'); await pg.wait_for_timeout(1500)
        await show(pg,'prep'); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Adv test')
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Captain Vex'); await pg.keyboard.press('Tab')
        await pg.locator('#pEditor .pnpc textarea').last.fill('Grumpy pirate'); await pg.wait_for_timeout(300)
        R=pg.locator('#pEditor .pnpc').first
        basic=await R.locator('.padv').count()==0 and await R.locator('.pmode button[aria-pressed=true]').inner_text()=='Basic'
        check('16.1 a person starts in Basic: name + description, switch shows Basic', basic)
        await R.locator('.pmode button', has_text='Advanced').click(); await pg.wait_for_timeout(300); R=pg.locator('#pEditor .pnpc').first
        adv=await R.locator('.padv').count()==1 and await R.locator('textarea').first.input_value()=='Grumpy pirate'
        check('16.2 Advanced keeps name and description and adds the fields', adv)
        heads=await R.evaluate("r=>[...r.querySelectorAll('.psechead span')].map(s=>s.textContent)"); bt=await R.evaluate("r=>[...r.querySelectorAll('.paddsec button')].map(s=>s.textContent)")
        check('16.2b Stat block and Inventory are added with buttons (hidden at first)', heads==[] and bt==['+ Personality','+ History','+ Stat block','+ Inventory'], (heads, bt))
        await R.locator('.paddsec button', has_text='+ Stat block').click(); await pg.wait_for_timeout(200); R=pg.locator('#pEditor .pnpc').first
        await R.locator('.paddsec button', has_text='+ Inventory').click(); await pg.wait_for_timeout(200); R=pg.locator('#pEditor .pnpc').first
        heads=await R.evaluate("r=>[...r.querySelectorAll('.psechead span')].map(s=>s.textContent)")
        check('16.2c the buttons open "Stat block" and "Inventory"', heads==['Stat block','Inventory'] and await R.evaluate("r=>[...r.querySelectorAll('.paddsec button')].map(s=>s.textContent).join()")=='+ Personality,+ History', heads)
        ct=await R.locator('.padv select').nth(1).evaluate("s=>[...s.options].map(o=>o.textContent)"); sz=await R.locator('.padv select').nth(2).evaluate("s=>[...s.options].map(o=>o.textContent)")
        check('16.2d creature type (Humanoid … Undead) and size (Tiny … Gargantuan) dropdowns', ct[1:]==['Humanoid','Aberration','Beast','Celestial','Construct','Dragon','Elemental','Fey','Fiend','Giant','Monstrosity','Ooze','Plant','Undead'] and sz[1:]==['Tiny','Small','Medium','Large','Huge','Gargantuan'], (ct, sz))
        await R.locator('.padv select').nth(1).select_option('Humanoid'); await R.locator('.padv select').nth(2).select_option('Medium')
        await R.locator('.padv select').nth(0).select_option('custom'); await pg.wait_for_timeout(200); R=pg.locator('#pEditor .pnpc').first
        await R.locator('.padv input[placeholder="e.g. Kenku"]').fill('Tabaxi')
        await R.locator('.padv input[placeholder="e.g. Innkeeper"]').fill('Ship captain')
        await R.locator('.padv select').nth(3).select_option('hostile'); await R.locator('.padv select').nth(4).select_option('missing')
        await R.locator('.pnsearch').click(); await R.locator('.pnsearch').fill('Pirate'); await pg.wait_for_timeout(300)
        await R.locator('.vpicklist:visible button', has_text='Pirate Captain').first.click(); await pg.wait_for_timeout(300); R=pg.locator('#pEditor .pnpc').first
        linked=await R.locator('.pnpcmon .open').inner_text()
        await R.locator('.pnpcmon .open').click(); await pg.wait_for_timeout(200); card=await R.locator('.pnpcmon .sb').count()
        inv=R.locator('.pinv'); await inv.locator('.pcoin', has_text='GP').locator('input').fill('25')
        await inv.locator('button', has_text='+ Item').click(); await pg.keyboard.type('Cutlass')
        await inv.locator('.pisearch').click(); await inv.locator('.pisearch').fill('Hat'); await pg.wait_for_timeout(300); await pg.locator('#pEditor .vpicklist:visible button', has_text='Captain Hat').first.click(); await pg.wait_for_timeout(300)
        check('16.3 species with custom, role, attitude, status, linked stat block (opens), inventory', 'Pirate Captain' in linked and card==1, (linked, card))
        await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'prep')
        if await pg.locator('#pEditor .ptitle').count()==0: await pg.locator('#pList li .open', has_text='Adv test').click(); await pg.wait_for_timeout(300)
        n=await pg.evaluate("(()=>{const ps=[...document.querySelectorAll('#pEditor .pnpc')];return null})()")
        R=pg.locator('#pEditor .pnpc').first
        v=(await R.locator('.padv select').nth(0).input_value(), await R.locator('.padv input[placeholder="e.g. Kenku"]').input_value(), await R.locator('.padv input[placeholder="e.g. Innkeeper"]').input_value(), await R.locator('.padv select').nth(3).input_value(), await R.locator('.padv select').nth(4).input_value(), await R.locator('.pinv .pcoin', has_text='GP').locator('input').input_value(), await R.locator('.pinv .ploott').first.input_value(), await R.locator('.pnpcmon .open').inner_text())
        check('16.4b after a reload, Stat block and Inventory with content stay', await R.evaluate("r=>[...r.querySelectorAll('.psechead span')].map(s=>s.textContent)")==['Stat block','Inventory'])
        check('16.4 everything survives a reload', v[:7]==('custom','Tabaxi','Ship captain','hostile','missing','25','Cutlass') and 'Pirate Captain' in v[7], v)
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#pRead .pside details').forEach(d=>d.open=true)")
        sd=await pg.evaluate("document.querySelector('#pRead .pside').innerText")
        check('16.5 Read side list: "Captain Vex · Tabaxi (missing)", role/attitude/status, inventory, stat block button', 'Tabaxi' in sd and '(missing)' in sd and 'Medium humanoid · Ship captain · Hostile · Missing' in sd and '25 gp · Cutlass · Captain Hat' in sd and 'Stat block: Pirate Captain' in sd, sd)
        await pg.locator('#pRead .rnpcsb').click(); await pg.wait_for_timeout(300)
        check('16.6 the stat block opens in the read view', await pg.locator('#pRead .pside .sb').count()==1)
        await pg.locator('#pEditor .pseg button', has_text='Edit').click(); await pg.wait_for_timeout(300)
        R=pg.locator('#pEditor .pnpc').first
        await R.locator('.pmode button', has_text='Basic').click(); await pg.wait_for_timeout(300); R=pg.locator('#pEditor .pnpc').first
        b1=await R.locator('.padv').count()==0
        await R.locator('.pmode button', has_text='Advanced').click(); await pg.wait_for_timeout(300); R=pg.locator('#pEditor .pnpc').first
        b2=await R.locator('.padv input[placeholder="e.g. Innkeeper"]').input_value()=='Ship captain'
        await R.locator('.pmode button', has_text='Basic').click(); await pg.wait_for_timeout(1200)
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#pRead .pside details').forEach(d=>d.open=true)")
        sd2=await pg.evaluate("document.querySelector('#pRead .pside').innerText")
        check('16.7 back to Basic hides the fields (kept when switching again); Read shows only the description', b1 and b2 and 'Tabaxi' not in sd2 and 'Grumpy pirate' in sd2, (b1, b2, sd2))
        await pg.locator('#pEditor .pseg button', has_text='Edit').click(); await pg.locator('#pEditor .pnpc').first.locator('.pmode button', has_text='Advanced').click(); await pg.wait_for_timeout(1500)
        if LOGIN:
            await pg.locator('#pEditor .pbar button', has_text='Share').first.click(); await pg.locator('dialog.pshare button', has_text='Create link').click(); await pg.wait_for_timeout(4000)
            r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8080/v1/projects/demo-ec/databases/(default)/documents/shared?pageSize=50',headers={'Authorization':'Bearer owner'})).read())
            sid=[x['name'].split('/')[-1] for x in r.get('documents',[]) if x['fields'].get('kind',{}).get('stringValue')=='prep'][0]
            b=await p.chromium.launch(executable_path=CHROME); vc=await b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True); await setup(vc); vp=await vc.new_page()
            await vp.goto(BASE+'?share='+sid); await vp.wait_for_timeout(3500)
            await vp.evaluate("document.querySelectorAll('.shared .pside details').forEach(d=>d.open=true)")
            st=await vp.evaluate("document.querySelector('.shared .pside').innerText")
            await vp.locator('.shared .rnpcsb').click(); await vp.wait_for_timeout(300); sbn=await vp.locator('.shared .pside .sb').count()
            check('16.8 share link (other person, phone): advanced info and the stat block copy', 'Tabaxi' in st and 'Cutlass' in st and sbn==1, (st[:200], sbn)); await b.close()
        await pg.locator('#pEditor .pseg button', has_text='Edit').click() if await pg.locator('#pEditor .pnpc').count()==0 else None
        R=pg.locator('#pEditor .pnpc').first; nd=len(pg.dialogs)
        await R.locator('.pnpcsb .psechead .rm').click(); await pg.wait_for_timeout(300); R=pg.locator('#pEditor .pnpc').first
        check('16.9 ✕ on Stat block unlinks and hides it ("+ Stat block" again), Undo bar offers it back', 'stat block' in await ubar(pg) and len(pg.dialogs)==nd and await R.locator('.pnpcsb').count()==0 and await R.locator('.paddsec button', has_text='+ Stat block').count()==1)
        check('16.x no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

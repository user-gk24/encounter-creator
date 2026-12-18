import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s14', w=1400)
        await show(pg,'prep')
        # a session without campaign: no button
        await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Lonely'); await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Nobody'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(1200)
        check('14.1 session without a campaign: no "To campaign" button', await pg.locator('#pEditor .pcampbtn').count()==0)
        # campaign with "Red Harbor" already in it
        await pg.click('#pNewCamp'); await pg.keyboard.type('Pirate Camp'); await pg.wait_for_timeout(300)
        await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc input').last.fill('Red Harbor'); await pg.keyboard.press('Tab')
        await pg.locator('#pEditor .ploc textarea').last.fill('Old port'); await pg.wait_for_timeout(1800)
        await pg.locator('#pEditor .pbar button', has_text='+ Session').click(); await pg.fill('#pEditor .ptitle','Session A')
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Captain Vex'); await pg.keyboard.press('Tab')
        await pg.locator('#pEditor .pnpc textarea').last.fill('Grumpy pirate')
        await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc input').last.fill('Red Harbor'); await pg.keyboard.press('Tab')
        await pg.locator('#pEditor .ploc textarea').last.fill('Smells of fish')
        await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc input').last.fill('Red Harbor'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(300)
        # use them in the block: location + story part + @mention
        blk=pg.locator('#pEditor fieldset.pblock').first
        ids=await pg.evaluate("(()=>{})()")
        await blk.locator('textarea').first.fill('Meet @Captain Vex at @Red Harbor.')
        await pg.wait_for_timeout(1500)
        own_ids=await pg.evaluate("""(()=>{const s=[...document.querySelectorAll('#pEditor .pnpc, #pEditor .ploc')].length;return s})()""")
        n=await pg.locator('#pEditor .pcampbtn').count()
        check('14.2 session in a campaign: each own person/location has "To campaign"', n==3, n)
        # set block location to own Red Harbor (first) via select
        sel=blk.locator('select').filter(has_text='Red Harbor').first
        opts=await sel.evaluate("s=>[...s.options].map(o=>[o.value,o.textContent])")
        own_rh=[o for o in opts if o[1]=='Red Harbor'][0][0]; await sel.select_option(own_rh); await pg.wait_for_timeout(1200)
        # move Captain Vex
        await pg.locator('#pEditor .pnpc .pcampbtn').first.click()
        await pg.wait_for_timeout(1500)
        own_people=await pg.evaluate("[...document.querySelectorAll('#pEditor .pnpc input')].map(i=>i.value)")
        side=await pg.evaluate("(document.querySelector('#pEditor .pcampside')||{}).innerText||''")
        check('14.3 "To campaign" moves Captain Vex: gone from the session list, shown under "From the campaign"', 'Captain Vex' not in own_people and 'Captain Vex' in side, (own_people, side))
        # clash: Red Harbor (first own one, used as block location) -> use the campaign's
        pg.answer=True
        await pg.locator('#pEditor .ploc .pcampbtn').first.click(); await pg.wait_for_timeout(300)
        dtext=await pg.evaluate("(document.querySelector('dialog[open]')||{}).innerText||''")
        await pg.locator('dialog[open] button', has_text="Use the campaign's").click(); await pg.wait_for_timeout(1500)
        await pg.locator('#pEditor .ploc .pcampbtn').first.click(); await pg.wait_for_timeout(300)
        await pg.locator('dialog[open] button', has_text='Keep both').click(); await pg.wait_for_timeout(1500)
        camp=await pg.evaluate("ECCampaigns.list().find(x=>x.p.name=='Pirate Camp').p")
        locs=[(l['name'],l['description']) for l in camp['locations']]; ppl=[x['name'] for x in camp['npcs']]
        check('14.4 same name: asks; "Use the campaign\'s" adds the text to it, "Keep both" adds a second one', 'already in the campaign' in dtext and ('Red Harbor','Old port\n\nSmells of fish') in locs and len([l for l in locs if l[0]=='Red Harbor'])==2 and ppl==['Captain Vex'], (dtext, locs, ppl))
        sess=await pg.evaluate("(()=>{const x=[...document.querySelectorAll('#pEditor .ptitle')][0];return null})()")
        await pg.wait_for_timeout(1500)
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#pRead details').forEach(d=>d.open=true)")
        rd=await pg.evaluate("document.getElementById('pRead').innerHTML"); rt=await pg.evaluate("document.getElementById('pRead').innerText")
        check('14.5 block location and @mentions still work (now from the campaign)', 'ql-npc' in rd and 'ql-loc' in rd and 'Red Harbor' in rt and 'Old port' in rt, rt[:300])
        await pg.locator('#pEditor .pseg button', has_text='Edit').click()
        await pg.reload(); await pg.wait_for_timeout(3000); await show(pg,'prep')
        camp=await pg.evaluate("ECCampaigns.list().find(x=>x.p.name=='Pirate Camp').p")
        await pg.locator('#pList li .open', has_text='Session A').click(); await pg.wait_for_timeout(400)
        own=await pg.evaluate("[...document.querySelectorAll('#pEditor .pnpc input, #pEditor .ploc input')].map(i=>i.value)")
        check('14.6 after a reload: campaign has them, session no longer', [x['name'] for x in camp['npcs']]==['Captain Vex'] and len(camp['locations'])==2 and own==[], (camp['npcs'], camp['locations'], own))
        await pg.locator('#pList button', has_text='+ Session').first.click(); await pg.fill('#pEditor .ptitle','Session B'); await pg.wait_for_timeout(500)
        opt=await pg.evaluate("[...document.querySelectorAll('#pEditor optgroup')].map(g=>[...g.children].map(o=>o.textContent).join(','))")
        check('14.7 another session of the campaign can use them', any('Captain Vex' in o for o in opt), opt)
        check('14.x no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

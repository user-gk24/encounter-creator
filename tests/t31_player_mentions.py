import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# @mentions of the party's player characters
SETUP="""(()=>{const c=ECCampaigns.current();c.showParty=true;c.party=[{id:'pcA',name:'Ann',player:'Bob',cls:'Rogue 3',notes:'Owes @Mira money'},{id:'pcB',name:'Mira',player:'Eve',cls:'Wizard 3',notes:''}];
c.npcs=[{id:'nM',name:'Mira',description:'The innkeeper'}];ECCampaigns.changed();Prep.redraw();})()"""
async def pop(pg): return await pg.evaluate("(document.querySelector('dialog.qlpop[open]')||{}).textContent||''")
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'t31', w=1400)
        await show(pg,'prep'); await pg.click('#pNewCamp'); await pg.keyboard.type('Party Camp'); await pg.wait_for_timeout(700)
        await pg.evaluate(SETUP); await pg.wait_for_timeout(1500)
        await pg.locator('#pEditor .pbar button', has_text='+ Session').click(); await pg.fill('#pEditor .ptitle','Party Night')
        await pg.locator('#pEditor fieldset.pblock').first.locator('textarea').first.fill('@Ann sneaks in, @Bob rolls. @Mira serves beer. @Eve waits.'); await pg.wait_for_timeout(1200)
        await pg.locator('#pEditor .pseg button', has_text='Read').click(); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelectorAll('#pRead details').forEach(d=>d.open=true)")
        links=await pg.evaluate("[...document.querySelectorAll('#pRead .pmain .ql')].map(b=>b.dataset.k+':'+b.textContent)")
        check('31.1 @character and @player name link to the player; a person with the same name comes first; the other name still works', links==['pc:Ann','pc:Bob','npc:Mira','pc:Eve'], links)
        await pg.locator('#pRead .pmain .ql-pc', has_text='Bob').click(); await pg.wait_for_timeout(300)
        t=await pop(pg)
        check('31.2 click: popup "Player character" with name, class, player and notes (with links)', 'Player character' in t and 'Ann' in t and 'Rogue 3' in t and 'Bob' in t and 'Owes Mira money' in t, t)
        await pg.locator('dialog.qlpop[open] .qlbody .ql', has_text='Mira').click(); await pg.wait_for_timeout(300)
        t=await pop(pg)
        check('31.3 a name inside the popup opens that one (the person Mira)', 'Person' in t and 'innkeeper' in t, t)
        await pg.keyboard.press('Escape')
        # party hidden -> no links
        await pg.locator('#pEditor .pseg button', has_text='Edit').click()
        # search
        await pg.click('#searchBtn'); await pg.keyboard.type('bob'); await pg.wait_for_timeout(200)
        h=await pg.evaluate("[...document.querySelectorAll('.searchdlg .shits li')].map(l=>l.innerText.replace(/\\n/g,' '))")
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(600)
        t=await pop(pg)
        check('31.4 search finds the player (by player name) and Enter opens the campaign with the popup', any(x.lower().startswith('players') for x in h) and any('Ann' in x and 'played by Bob' in x for x in h) and 'Player character' in t, (h, t[:80]))
        await pg.keyboard.press('Escape')
        check('31.5 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

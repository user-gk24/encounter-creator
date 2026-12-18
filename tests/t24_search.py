import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# Search everything
async def hits(pg): return await pg.evaluate("[...document.querySelectorAll('.searchdlg .shits li')].map(l=>l.className+':'+l.innerText.replace(/\\n/g,' '))")
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s24', w=1400)
        await pg.fill('#name','Harbor Kraken'); await pg.wait_for_timeout(1500)
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Harbor Compass'); await pg.wait_for_timeout(1500)
        await show(pg,'prep'); await pg.click('#pNewCamp'); await pg.keyboard.type('Harbor Saga'); await pg.wait_for_timeout(800)
        await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc input').last.fill('Red Harbor'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(1500)
        await pg.locator('#pEditor .pbar button', has_text='+ Session').click(); await pg.fill('#pEditor .ptitle','Harbor Night')
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Harbor Master Ilse'); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(300)
        for nm in ['A1','A2','A3']:
            await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill(nm); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(200)
        await pg.locator('#pEditor .pnpc').first.locator('.pfold').click(); await pg.wait_for_timeout(1500)   # fold Ilse
        await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Other evening'); await pg.wait_for_timeout(1500)
        await show(pg,'builder'); await pg.click('#mNew'); await pg.wait_for_timeout(300)
        # Ctrl+K
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(300)
        op=await pg.locator('dialog.searchdlg[open]').count(); emp=await hits(pg)
        await pg.keyboard.type('harbor'); await pg.wait_for_timeout(300); h=await hits(pg)
        heads=[x.split(':')[1].lower() for x in h if x.startswith('shead')]
        check('24.1 Ctrl+K opens the search; "harbor" lists monster, item, session, campaign, person, place in groups', op==1 and 'empty' in emp[0] and heads==['monsters (1)','magic items (1)','sessions (1)','campaigns (1)','people (1)','places (1)'], (op, emp, h))
        # choose the person with arrow keys: 4 down
        for i in range(4): await pg.keyboard.press('ArrowDown')
        on=await pg.evaluate("document.querySelector('.shit.on').innerText")
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1000)
        t=await pg.input_value('#pEditor .ptitle') if await pg.locator('#pEditor .ptitle').count() else ''
        fl=await pg.evaluate("[...document.querySelectorAll('#pEditor .pnpc.flash input')].map(i=>i.value)")
        check('24.2 arrow keys + Enter on the person: opens its session in Session Prep, unfolds and highlights it', 'Harbor Master Ilse' in on and t=='Harbor Night' and fl and fl[0]=='Harbor Master Ilse' and await pg.locator('dialog.searchdlg[open]').count()==0, (on, t, fl))
        # 🔍 button, click a magic item
        await pg.click('#searchBtn'); await pg.wait_for_timeout(200)
        await pg.keyboard.type('compass'); await pg.wait_for_timeout(200)
        await pg.locator('.shit', has_text='Harbor Compass').click(); await pg.wait_for_timeout(600)
        check('24.3 🔍 in the header; clicking a magic item opens it', await pg.evaluate("UI.visible('items')") and await pg.input_value('#iEditor .miname')=='Harbor Compass')
        await pg.click('#searchBtn'); await pg.keyboard.type('kraken'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        check('24.4 monster opens in the Builder', await pg.evaluate("UI.visible('builder')") and await pg.input_value('#name')=='Harbor Kraken')
        await pg.click('#searchBtn'); await pg.keyboard.type('red harb'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1000)
        fl=await pg.evaluate("[...document.querySelectorAll('#pEditor .ploc.flash input')].map(i=>i.value)")
        check('24.5 place of the campaign opens the campaign page and highlights it', fl==['Red Harbor'], fl)
        await pg.click('#searchBtn'); await pg.keyboard.type('zzzz'); await pg.wait_for_timeout(200); h=await hits(pg)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        check('24.6 nothing found says so; Esc closes', 'Nothing found' in h[0] and await pg.locator('dialog.searchdlg[open]').count()==0, h)
        # accents
        await pg.click('#searchBtn'); await pg.keyboard.type('HÀRBOR SAGA'); await pg.wait_for_timeout(200); h=await hits(pg); await pg.keyboard.press('Escape')
        check('24.7 search ignores case and accents', any('Harbor Saga' in x for x in h), h)
        check('24.8 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

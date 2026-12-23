import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# People and places can be moved up and down; "+ Person" / "+ Location" set apart
async def names(pg, k): return await pg.evaluate("(k)=>[...document.querySelectorAll('#pEditor .'+k)].map(r=>{const i=r.querySelector(':scope > .top input');return i?i.value:r.querySelector('.pfoldname b').textContent})", k)
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'t35', w=1400)
        await show(pg,'prep'); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Order Night')
        for nm in ['Anna','Bert','Cora']:
            await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc > .top input').last.fill(nm); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(250)
        dis=await pg.evaluate("[...document.querySelectorAll('#pEditor .pnpc .pmv')].map(m=>[...m.querySelectorAll('button')].map(b=>b.disabled?0:1).join(''))")
        check('35.1 ▲▼ on every person; ▲ off on the first, ▼ off on the last', dis==['01','11','10'], dis)
        await pg.locator('#pEditor .pnpc').nth(0).locator('.pmv button[title="Move down"]').click(); await pg.wait_for_timeout(250)
        await pg.locator('#pEditor .pnpc').nth(2).locator('.pmv button[title="Move up"]').click(); await pg.wait_for_timeout(250)
        n1=await names(pg,'pnpc')
        check('35.2 ▼ on Anna, ▲ on Cora: Bert, Cora, Anna', n1==['Bert','Cora','Anna'], n1)
        await pg.locator('#pEditor .pnpc').nth(0).locator('.pfold').click(); await pg.wait_for_timeout(250)
        await pg.locator('#pEditor .pnpc').nth(0).locator('.pmv button[title="Move down"]').click(); await pg.wait_for_timeout(250)
        n2=await names(pg,'pnpc')
        check('35.3 a folded person can be moved too', n2==['Cora','Bert','Anna'], n2)
        for nm in ['Harbor','Tower']:
            await pg.locator('#pEditor button', has_text='+ Location').first.click(); await pg.locator('#pEditor .ploc > .top input').last.fill(nm); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(250)
        await pg.locator('#pEditor .ploc').nth(1).locator('.pmv button[title="Move up"]').click(); await pg.wait_for_timeout(1500)
        await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'prep')
        if await pg.locator('#pEditor .ptitle').count()==0: await pg.locator('#pList li .open', has_text='Order Night').click(); await pg.wait_for_timeout(300)
        n3=(await names(pg,'pnpc'), await names(pg,'ploc'))
        check('35.4 places too; the order is saved', n3==(['Cora','Bert','Anna'],['Tower','Harbor']), n3)
        sep=await pg.evaluate("[...document.querySelectorAll('#pEditor .paddentry')].map(d=>getComputedStyle(d).borderTopStyle+':'+d.textContent)")
        check('35.5 "+ Person" and "+ Location" sit apart (line above them)', sep==['solid:+ Person','solid:+ Location'], sep)
        check('35.6 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

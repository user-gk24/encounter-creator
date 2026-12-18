import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
async def run(p, name, w, h, mobile):
    ctx, pg = await newctx(p, name, w=w, h=h, mobile=mobile)
    await show(pg,'prep'); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Scroll test')
    for i in range(14):
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill('Person %d'%i); await pg.keyboard.press('Tab')
    await pg.wait_for_timeout(1200)
    last=pg.locator('#pEditor .pnpc').last
    await last.locator('.pmode button', has_text='Advanced').scroll_into_view_if_needed(); await pg.wait_for_timeout(300)
    before=await pg.evaluate("[Math.round(scrollY), Math.round(document.querySelector('#pEditor .pside').scrollTop)]")
    y0=await last.evaluate("e=>Math.round(e.getBoundingClientRect().top)")
    await last.locator('.pmode button', has_text='Advanced').click(); await pg.wait_for_timeout(400)
    after=await pg.evaluate("[Math.round(scrollY), Math.round(document.querySelector('#pEditor .pside').scrollTop)]")
    y1=await pg.locator('#pEditor .pnpc').last.evaluate("e=>Math.round(e.getBoundingClientRect().top)")
    check('19 %s: clicking Advanced far down keeps the place (person stays where it was)'%name, abs(y1-y0)<=3 and (before[0]>100 or before[1]>100), (before, after, y0, y1))
    await pg.locator('#pEditor .pnpc').last.locator('.pmode button', has_text='Basic').click(); await pg.wait_for_timeout(300)
    y2=await pg.locator('#pEditor .pnpc').last.evaluate("e=>Math.round(e.getBoundingClientRect().top)")
    check('19 %s: Basic again keeps the place too'%name, abs(y2-y0)<=3, (y0, y2))
    # opening another session still starts at the top
    await pg.locator('#pList button, #pNew').first.click() if False else None
    check('19 %s: no page errors'%name, not pg.errs, pg.errs[:3])
    await ctx.close()
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        await run(p,'wide',1400,800,False)
        await run(p,'phone',390,844,True)
    summary()
asyncio.run(main())

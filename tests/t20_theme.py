import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
async def bg(pg): return await pg.evaluate("getComputedStyle(document.body).backgroundColor")
async def main():
    async with async_playwright() as p:
        for scheme in ['light','dark']:
            ctx, pg = await newctx(p,'s20'+scheme, login=False)
            await pg.emulate_media(color_scheme=scheme); await pg.wait_for_timeout(200)
            sysbg=await bg(pg)
            await pg.click('#menuBtn'); await pg.wait_for_timeout(300)
            await pg.select_option('#themeSel','dark'); await pg.wait_for_timeout(100); d=await bg(pg)
            await pg.reload(); await pg.wait_for_timeout(800); d2=await bg(pg); v=await pg.input_value('#themeSel'); await pg.click('#menuBtn'); await pg.wait_for_timeout(300)
            await pg.select_option('#themeSel','light'); await pg.wait_for_timeout(100); l=await bg(pg)
            await pg.select_option('#themeSel',''); await pg.wait_for_timeout(100); s2=await bg(pg)
            DARK='rgb(26, 25, 24)'; LIGHT='rgb(241, 240, 238)'
            check('20 computer %s: default follows it; Dark / Light override; stays after reload; back to "Like the computer"'%scheme,
                  sysbg==(DARK if scheme=='dark' else LIGHT) and d==DARK and d2==DARK and v=='dark' and l==LIGHT and s2==sysbg, (sysbg,d,d2,v,l,s2))
            await ctx.close()
    summary()
asyncio.run(main())

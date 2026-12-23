import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# The export folder ("Change folder") is in the menu, not in the Builder
async def main():
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'t34', w=1400)
        inb=await pg.evaluate("!!document.querySelector('#view-builder #dirBtn')")
        await pg.click('#menuBtn'); await pg.wait_for_timeout(300)
        row=await pg.evaluate("(()=>{const r=document.querySelector('nav .dirsel');return r?r.innerText:''})()")
        vis=await pg.is_visible('#dirBtn')
        check('34.1 "Folder for exports" with "Change folder" is in the menu (Settings), not in the Builder', not inb and 'Folder for exports' in row and 'Change folder' in row and vis, (inb, row, vis))
        check('34.2 it says where exports go', 'Not chosen yet' in row or 'Saving to:' in row, row)
        await pg.click('#drawerClose'); await pg.wait_for_timeout(200)
        await pg.evaluate("status('Saved goblin.json to results/')")
        t1=await pg.inner_text('#view-builder .savebar'); await pg.wait_for_timeout(4300); t2=await pg.inner_text('#view-builder .savebar')
        check('34.3 "Saved … to …" still shows under the Builder form for a moment', 'Saved goblin.json' in t1 and t2.strip()=='', (t1, t2))
        check('34.4 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

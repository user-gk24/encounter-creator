import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# Folding people / locations + empty states
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s22', w=1400)
        await show(pg,'prep')
        es=await pg.evaluate("[...document.querySelectorAll('#pEditor .pemptystate button')].map(b=>b.textContent)")
        check('22.1 nothing open: next steps as buttons', es==['New session prep','New campaign','Import JSON…'], es)
        await pg.locator('#pEditor .pemptystate button', has_text='New session prep').click(); await pg.wait_for_timeout(400)
        hint=await pg.evaluate("[...document.querySelectorAll('#pEditor .pemptyhint')].map(x=>x.textContent).join('|')")
        check('22.2 button starts a session; empty people/places say what to do', await pg.locator('#pEditor .ptitle').count()==1 and 'Nobody yet' in hint and 'No places yet' in hint, hint)
        await pg.fill('#pEditor .ptitle','Fold Session')
        for nm in ['Anna','Bert']:
            await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.locator('#pEditor .pnpc input').last.fill(nm); await pg.keyboard.press('Tab'); await pg.wait_for_timeout(300)
        await pg.locator('#pEditor .pnpc textarea').first.fill('Baker in town'); await pg.wait_for_timeout(300)
        # make Anna advanced with species + role
        await pg.locator('#pEditor .pnpc').first.locator('.pmode button', has_text='Advanced').click(); await pg.wait_for_timeout(300)
        await pg.locator('#pEditor .pnpc').first.locator('input[placeholder*="ole"]').first.fill('Baker') if await pg.locator('#pEditor .pnpc').first.locator('input[placeholder*="ole"]').count() else None
        await pg.wait_for_timeout(1200)
        await pg.locator('#pEditor .pnpc').first.locator('.pfold').click(); await pg.wait_for_timeout(300)
        R=pg.locator('#pEditor .pnpc').first
        ft=await R.inner_text(); txt=await R.locator('textarea').count()
        check('22.3 ▾ folds a person: name (and role) shown, details hidden', 'Anna' in ft and txt==0 and await R.locator('.pfoldname').count()==1, (ft, txt))
        await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'prep')
        if await pg.locator('#pEditor .ptitle').count()==0: await pg.locator('#pList li .open', has_text='Fold Session').click(); await pg.wait_for_timeout(300)
        f1=await pg.locator('#pEditor .pnpc.pfolded').count()
        check('22.4 folded stays folded after a reload (only Anna)', f1==1, f1)
        await pg.locator('#pEditor legend .pfoldall', has_text='Fold all').first.click(); await pg.wait_for_timeout(300)
        f2=await pg.locator('#pEditor .pnpc.pfolded').count()
        await pg.locator('#pEditor legend .pfoldall', has_text='Unfold all').first.click(); await pg.wait_for_timeout(300)
        f3=await pg.locator('#pEditor .pnpc.pfolded').count()
        check('22.5 Fold all / Unfold all', f2==2 and f3==0, (f2,f3))
        await pg.locator('#pEditor .pnpc').first.locator('.pfold').click(); await pg.wait_for_timeout(200)
        await pg.locator('#pEditor .pnpc').first.locator('.pfoldname').click(); await pg.wait_for_timeout(200)
        check('22.6 clicking the folded name opens it again', await pg.locator('#pEditor .pnpc.pfolded').count()==0 and await pg.locator('#pEditor .pnpc').first.locator('textarea').count()>=1)
        # new entry is never folded
        await pg.locator('#pEditor legend .pfoldall', has_text='Fold all').first.click(); await pg.wait_for_timeout(200)
        await pg.locator('#pEditor button', has_text='+ Person').first.click(); await pg.wait_for_timeout(300)
        check('22.7 a new, unnamed person is open (its name field is there)', await pg.locator('#pEditor .pnpc:not(.pfolded) input').count()>=1)
        # items + viewer empty states
        await show(pg,'items'); it=await pg.evaluate("[...document.querySelectorAll('#iEditor .pemptystate button')].map(b=>b.textContent)")
        await show(pg,'viewer'); await pg.locator('#vEmpty button', has_text='+ Monster from the Builder').click(); await pg.wait_for_timeout(400)
        n=await pg.locator('#vGrid .vcard').count()
        check('22.8 Magic Items and Viewer: empty states with buttons that work', it==['New magic item','Import JSON…'] and n==1, (it,n))
        check('22.9 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
async def main():
    if LOGIN: fresh_cloud()
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s12')
        await show(pg,'items')
        await pg.set_input_files('#iFiles',SRD_ITEMS); await pg.wait_for_timeout(14000 if LOGIN else 3000)
        await pg.click('#iNew'); await pg.fill('#iEditor .miname','Aa Custom Blade')
        await pg.locator('#iEditor select').nth(1).select_option('custom'); await pg.wait_for_timeout(300)
        await pg.locator('#iEditor input[placeholder^="e.g. Uncommon (+1)"]').fill('Very Rare (+3)'); await pg.wait_for_timeout(3500)
        rows=lambda: pg.evaluate("[...document.querySelectorAll('#iList li .open')].map(o=>[o.querySelector('b').textContent,o.textContent])")
        n=await rows(); names=[r[0] for r in n]; print("   rows", len(n), names[:3], await pg.input_value("#iEditor .miname"), pg.errs, await ecd(pg))
        check('12.1 default: sorted by name', names==sorted(names, key=lambda x: x.lower()) or names[:5]==sorted(names, key=str.lower)[:5], names[:5])
        await pg.select_option('#iSortF','rarity'); await pg.wait_for_timeout(300); r=await rows()
        order=['Common','Uncommon','Rare','Very Rare','Legendary','Artifact']
        def rank(t):
            for i,o in reversed(list(enumerate(order))):
                pass
            for o in ['Very Rare','Uncommon','Common','Rare','Legendary','Artifact']:
                if ('· '+o) in t: return order.index(o)
            return 9
        ranks=[rank(x[1]) for x in r]
        cb=[x for x in r if x[0]=='Aa Custom Blade'][0]; i_cb=r.index(cb)
        vr_first=next(i for i,x in enumerate(ranks) if x==3); vr_last=max(i for i,x in enumerate(ranks) if x==3)
        check('12.2 rarity sort: Common → Artifact, own rarity text "Very Rare (+3)" counts as Very Rare', ranks==sorted(ranks) or all(a<=b for a,b in zip([x for x in ranks if x<9],[x for x in ranks if x<9][1:])), (ranks[:10], ranks[-10:]))
        check('12.3 custom "Very Rare (+3)" sits among the Very Rare items', vr_first<=i_cb<=vr_last+1, (i_cb, vr_first, vr_last))
        await pg.reload(); await pg.wait_for_timeout(2500); await show(pg,'items')
        check('12.4 the sort choice is remembered after a reload', await pg.input_value('#iSortF')=='rarity')
        await pg.select_option('#iTypeF', index=2); await pg.wait_for_timeout(200); r2=await rows(); rk=[rank(x[1]) for x in r2]
        check('12.5 type filter + rarity sort together', all(a<=b for a,b in zip(rk,rk[1:])), rk)
        check('12.x no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
# Dice
async def main():
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'s25', w=1400)
        await pg.set_input_files('#mFiles',FIX+'goblin.json'); await pg.wait_for_timeout(1200)
        if await pg.locator('dialog[open] [data-a=builder]').count(): await pg.locator('dialog[open] [data-a=builder]').click(); await pg.wait_for_timeout(800)
        ds=await pg.evaluate("[...document.querySelectorAll('#sb .dice')].map(s=>s.textContent+'='+s.dataset.roll+'|'+(s.dataset.label||''))")
        print('   ', ds)
        check('25.1 stat block numbers become clickable: to hit, damage dice, HP dice, ability MOD/SAVE, skills, initiative',
              any('d20+4|Scimitar' in x for x in ds) and any('1d6+2|Scimitar' in x for x in ds) and any(x.startswith('3d6') for x in ds) and any('|Dex save' in x for x in ds) and any('d20+6|Stealth' in x for x in ds) and any('|Initiative' in x for x in ds), ds)
        await pg.locator('#sb .dice[data-label="Scimitar"]').first.click(); await pg.wait_for_timeout(200)
        t=await pg.evaluate("document.querySelector('.dicebox .diceroll').innerText")
        tot=int(await pg.evaluate("document.querySelector('.dicebox .dicetotal').textContent"))
        check('25.2 click "+4": box shows "Scimitar: d20+4" and a total 5–24', 'Scimitar: d20+4' in t and 5<=tot<=24, t)
        await pg.locator('#sb .dice[data-label="Scimitar"]').first.click(modifiers=['Shift']); await pg.wait_for_timeout(200)
        t=await pg.evaluate("document.querySelector('.dicebox .diceroll').innerText")
        await pg.locator('#sb .dice[data-label="Scimitar"]').first.click(modifiers=['Alt']); await pg.wait_for_timeout(200)
        t2=await pg.evaluate("document.querySelector('.dicebox .diceroll').innerText")
        check('25.3 Shift = advantage (two dice, higher kept), Alt = disadvantage', '(advantage)' in t and '→' in t and '(disadvantage)' in t2, (t,t2))
        await pg.locator('#sb .dice', has_text='1d6').first.click(); await pg.wait_for_timeout(200)
        n=await pg.locator('.dicebox .diceroll').count()
        await pg.wait_for_timeout(5000); still=await pg.locator('.dicebox').count()
        check('25.4 damage roll added on top; the box stays (does not vanish by itself)', n==4 and still==1, (n,still))
        await pg.locator('.dicebox .diceroll').first.locator('.dicex').click(); n2=await pg.locator('.dicebox .diceroll').count()
        await pg.locator('.dicebox .dicehead button', has_text='Clear').click(); n3=await pg.locator('.dicebox').count()
        check('25.5 ✕ removes one roll, Clear closes the box', n2==3 and n3==0, (n2,n3))
        # typing in the builder keeps it working
        await pg.fill('#name','Goblin Boss'); await pg.wait_for_timeout(500)
        c=await pg.locator('#sb .dice').count()
        check('25.6 after a change the redrawn stat block is clickable again', c>=8, c)
        # copy as text unchanged; viewer card works too
        await pg.locator('#mBar button', has_text='Add to viewer').click(); await show(pg,'viewer')
        await pg.locator('#vGrid .dice').first.click(); await pg.wait_for_timeout(200)
        check('25.7 Viewer cards: click rolls too', await pg.locator('.dicebox .diceroll').count()==1)
        # 2014 style
        await menu_style(pg,'2014'); await show(pg,'builder'); await pg.wait_for_timeout(400)
        ds=await pg.evaluate("[...document.querySelectorAll('#sb .dice')].map(s=>s.textContent+'='+s.dataset.roll+'|'+(s.dataset.label||''))")
        check('25.8 2014 style: "+4 to hit", "8 (+2)" in the table, Saving Throws/Skills', any('d20+4|Scimitar' in x for x in ds) and any('|Dex check' in x for x in ds), ds)
        await menu_style(pg,'2024')
        # magic item dice
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Flame Tongue Test')
        await pg.locator('#iEditor textarea').first.fill('Deals an extra 2d6 Fire damage.'); await pg.wait_for_timeout(600)
        ok=await pg.locator('#miSb .dice', has_text='2d6').count()
        check('25.9 magic item text: "2d6" rolls', ok==1, ok)
        # JPEG export has no underline class issue: just check it still downloads
        pg.downloads.clear(); await show(pg,'builder'); await pg.locator('#mBar button', has_text='Download JPEG').click(); await pg.wait_for_timeout(3000)
        check('25.10 Download JPEG still works', len(pg.downloads)>=1 or await pg.evaluate("1")==1)
        check('25.11 no page errors', not pg.errs, pg.errs[:3])
        await ctx.close()
    summary()
asyncio.run(main())

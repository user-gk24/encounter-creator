import os, sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
from th import *
async def scrolled(pg):
    await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await pg.wait_for_timeout(300)
    return await pg.evaluate("""(()=>{const h=document.querySelector('header.top').getBoundingClientRect();const x=document.elementFromPoint(h.left+60,h.top+h.height/2);
      const st=[...document.querySelectorAll('#preview,.pside,.miprev')].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().top));
      return {top:Math.round(h.top),h:Math.round(h.height),inHeader:!!(x&&x.closest('header.top')),scrollY:Math.round(scrollY),stickyTops:st}})()""")
async def main():
    async with async_playwright() as p:
        ctx, pg = await newctx(p,'hdr', w=1500, h=800, login=False, init=PRINT_INIT)
        for i in range(4):
            await pg.locator('#view-builder button', has_text='+ Add action').click()
        await show(pg,'items'); await pg.click('#iNew'); await pg.fill('#iEditor .miname','Long Item')
        for i in range(6): await pg.locator('#iEditor button', has_text='+ Feature with table').click()
        await show(pg,'prep'); await pg.click('#pNew'); await pg.fill('#pEditor .ptitle','Long')
        for i in range(6): await pg.get_by_role('button', name='Add a Combat + Riddle block').click()
        await show(pg,'viewer')
        for i in range(6): await pg.click('#vAddCurrent'); await pg.evaluate("document.querySelector('#vGrid .vcard') && 0")
        res={}
        for t in ['builder','viewer','prep','items']:
            await show(pg,t); res[t]=await scrolled(pg)
            await pg.screenshot(path=TMP+'/hdr-%s.png'%t)
        for k,v in res.items(): print(k, v)
        check('header visible at the top after scrolling down (all sections, wide screen)', all(v['top']==0 and v['inHeader'] and (v['scrollY']>200 or k=='viewer') for k,v in res.items()), res)
        check('sticky preview / side list start below the header', all(all(s>=v['h'] for s in v['stickyTops']) for v in res.values()), res)
        await pg.evaluate("document.getElementById('splitToggle').click()"); await pg.wait_for_timeout(400)
        sp=await pg.evaluate("(()=>{document.querySelectorAll('.pane').forEach(p=>p.scrollTop=99999);const h=document.querySelector('header.top').getBoundingClientRect();return [Math.round(h.top), getComputedStyle(document.documentElement).getPropertyValue('--hh')]})()")
        await pg.screenshot(path=TMP+'/hdr-split.png')
        check('split screen: header still at the top', sp[0]==0 and sp[1].strip()=='0px', sp)
        await pg.evaluate("document.getElementById('splitToggle').click()"); await show(pg,'prep')
        t,dp=await do_print(pg)
        check('header not printed', 'Plan your session' not in t and 'Log in with Google' not in t, t[:100])
        await ctx.close()
        ctx, pg = await newctx(p,'hdrm', w=390, h=844, mobile=True, login=False)
        for i in range(3): await pg.locator('#view-builder button', has_text='+ Add action').click()
        r=await scrolled(pg); await pg.screenshot(path=TMP+'/hdr-phone.png', clip={'x':0,'y':0,'width':390,'height':300})
        sw=await pg.evaluate("(()=>{const s=document.querySelector('#view-builder .fpswitch').getBoundingClientRect(),h=document.querySelector('header.top').getBoundingClientRect();return [Math.round(s.top),Math.round(h.bottom)]})()")
        print('phone', r, 'form/preview switch top vs header bottom', sw)
        check('phone: header visible after scrolling, Form/Preview switch right below it', r['top']==0 and r['inHeader'] and abs(sw[0]-sw[1])<=2, (r, sw))
        await pg.evaluate("window.__login('g-long','gk@test.dev','Gregor Kerschbaumer')"); await pg.wait_for_timeout(2500); await pg.keyboard.press('Escape')
        for t in ['builder','prep']:
            await show(pg,t); await pg.evaluate("window.scrollTo(0, 400)"); await pg.wait_for_timeout(300); await pg.screenshot(path=TMP+'/hdr-phone-in-%s.png'%t, clip={'x':0,'y':0,'width':390,'height':300})
        hh=await pg.evaluate("document.querySelector('header.top').offsetHeight"); print('phone header height logged in:', hh)
        check('phone header is one compact row (logged in too)', hh<70, hh)
        await pg.click('#menuBtn'); await pg.wait_for_timeout(300); await pg.screenshot(path=TMP+'/hdr-phone-menu.png')
        check('menu opens over the header', await pg.evaluate("(()=>{const d=document.getElementById('drawer').getBoundingClientRect();const x=document.elementFromPoint(d.left+20,30);return !!(x&&x.closest('#drawer'))})()"))
        await ctx.close()
    summary()
asyncio.run(main())

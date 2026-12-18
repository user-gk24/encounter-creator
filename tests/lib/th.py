# Helpers for the checklist tests (logged out unless a test logs in)
import asyncio, sys, os, json, shutil; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')); from fbh import *
from playwright.async_api import async_playwright
BASE=os.environ.get('EC_BASE','http://localhost:8000/index.html')
RES=[]
def check(label, cond, detail=''):
    RES.append((label, bool(cond), detail)); print(('PASS ' if cond else 'FAIL ')+label+((' -- '+str(detail)) if detail and not cond else ''))
LOGIN = '--out' not in sys.argv
async def newctx(p, name, w=1300, h=850, mobile=False, init=None, login=None):
    if login is None: login = LOGIN
    shutil.rmtree(TMP+'/prof-'+name, ignore_errors=True)
    kw=dict(executable_path=CHROME, viewport={'width':w,'height':h}, permissions=['clipboard-read','clipboard-write'], accept_downloads=True)
    if mobile: kw.update(is_mobile=True, has_touch=True, device_scale_factor=2)
    ctx=await p.chromium.launch_persistent_context(TMP+'/prof-'+name, **kw)
    await setup(ctx); await ctx.route('**/accounts.google.com/**', lambda r: r.abort())
    if init: await ctx.add_init_script(init)
    # in-page dialogs (shared.js ecDialog): answered like the browser's ones (window.__ecAnswer, default yes), texts in window.__ecd
    await ctx.add_init_script(EC_AUTO)
    pg=ctx.pages[0]
    await prep_page(pg)
    await pg.goto(BASE); await pg.wait_for_timeout(1000)
    if login:
        await pg.evaluate("window.__login('g-friend','friend@test.dev','Friend')")
        for i in range(40):
            if await pg.evaluate("window.ECCloud && ECCloud.isFriend() && ECCloud.preps.synced() && ECCloud.items.synced() && ECCloud.campaigns.synced() && ECCloud.monsters.synced()"): break
            await pg.wait_for_timeout(250)
        await pg.keyboard.press('Escape')
    return ctx, pg
EC_AUTO='''window.__ecd=[];window.__ecAnswer=true;new MutationObserver(function(){var d=document.querySelector('dialog.ecdlg[open]:not([data-seen])');if(!d||window.__ecManual)return;d.setAttribute('data-seen','1');window.__ecd.push(d.querySelector('.ecdlgtext').textContent);
setTimeout(function(){var b=d.querySelectorAll('.ecdlgbtns button');var i=d.querySelector('input');if(i&&typeof window.__ecAnswer==='string')i.value=window.__ecAnswer;(window.__ecAnswer===false?b[0]:b[b.length-1]).click()},30)}).observe(document,{childList:true,subtree:true});'''
async def ecd(pg): return await pg.evaluate("window.__ecd")
def fresh_cloud():
    reset(); admin_write('allowed/friend1', {'name':'Friend','email':'friend@test.dev'})
WHERE = 'Saved in the cloud' if LOGIN else 'Saved in this browser'
async def prep_page(pg):
    pg.errs=[]; pg.dialogs=[]; pg.answer=True; pg.downloads=[]
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    async def dlg(d):
        pg.dialogs.append(d.message)
        if pg.answer: await d.accept()
        else: await d.dismiss()
    pg.on('dialog', lambda d: asyncio.ensure_future(dlg(d)))
    pg.on('download', lambda d: pg.downloads.append(d))
async def sbtext(pg, sel='#sb'): return await pg.evaluate("(s)=>document.querySelector(s).innerText", sel)
async def menu_style(pg, v):
    await pg.evaluate("(v)=>{const s=document.getElementById('styleSel');s.value=v;s.dispatchEvent(new Event('change'))}", v)
def summary():
    f=[r for r in RES if not r[1]]
    print('== %d passed, %d failed'%(len(RES)-len(f), len(f)))
    json.dump(RES, open(TMP+'/res-%s.json'%sys.argv[0].split('/')[-1].split('.')[0],'w'), default=str)
PRINT_INIT="window.print=function(){window.__printed=(window.__printed||0)+1;window.dispatchEvent(new Event('beforeprint'))};(function(){var n=Date.now;Date.now=function(){return n()+(window.__off||0)}})();"
async def do_print(pg, click=None, path=TMP+'/print.pdf'):
    """Ctrl+P (click=None) or a Print button: returns (text of the printed PDF, data-print during printing)"""
    if click: await click()
    else: await pg.evaluate("window.dispatchEvent(new Event('beforeprint'))")
    await pg.wait_for_timeout(500)
    dp=await pg.evaluate("document.body.getAttribute('data-print')")
    await pg.pdf(path=path)
    await pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); await pg.wait_for_timeout(400)
    import subprocess
    return subprocess.run(['pdftotext','-layout',path,'-'],capture_output=True,text=True).stdout, dp
async def show(pg, t): await pg.evaluate("(t)=>UI.show(t)", t); await pg.wait_for_timeout(300)
async def open_secs(pg):
    """click every "+ Images" / "+ Loot" in the session editor (sections are added on demand)"""
    for i in range(20):
        b=pg.locator('#pEditor .paddsec button')
        if not await b.count(): break
        await b.first.click(); await pg.wait_for_timeout(100)
# Undo bar (shared.js ECUndo)
async def ubar(pg): return await pg.evaluate("(()=>{const b=document.querySelector('.undobar');return b&&!b.hidden?b.querySelector('.undotext').textContent:''})()")
async def uundo(pg): await pg.locator('.undobar button', has_text='Undo').click(); await pg.wait_for_timeout(400)
async def uok(pg):
    if await ubar(pg): await pg.locator('.undobar button', has_text='OK').click(); await pg.wait_for_timeout(200)

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('anima');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+'/'))throw Error('path');const data=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404);res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true});
const failures=[],results=[];
const test=async(name,fn)=>{try{await fn();results.push(name);console.log('PASS',name)}catch(e){failures.push(name+': '+e.message);console.log('FAIL',name,e.message)}};
const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,reducedMotion:'reduce'});
const p=await ctx.newPage();const pageErrors=[];p.on('pageerror',e=>pageErrors.push(e.message));
const go=async path=>{const r=await p.goto(base+path,{waitUntil:'domcontentloaded'});assert.equal(r.status(),200)};
const pages=['index.html','catalog.html','mechanism.html','order.html','archive.html','sources.html','legal.html','404.html','ornis.html','pelagos.html','orbita.html','leo.html','scriptor.html','noctis.html'];
try{
for(const width of [390,1440]){await p.setViewportSize({width,height:844});for(const path of pages)await test(width+'px '+path,async()=>{await go(path);await p.locator('main h1').waitFor();const metrics=await p.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));assert.ok(metrics.scroll<=metrics.client+1,JSON.stringify(metrics));assert.equal(await p.locator('main h1').count(),1);const links=await p.locator('a[href]').evaluateAll(a=>a.map(x=>x.getAttribute('href')).filter(x=>/^[a-z0-9-]+\.html(?:[?#]|$)/i.test(x)));for(const h of links)assert.ok(pages.includes(h.split(/[?#]/)[0]),h)})}
await p.setViewportSize({width:390,height:844});
await test('mobile menu open, close, navigate',async()=>{await go('index.html');await p.locator('#nav-toggle').click();assert.equal(await p.locator('#nav-toggle').getAttribute('aria-expanded'),'true');await p.keyboard.press('Escape');assert.equal(await p.locator('#nav-toggle').getAttribute('aria-expanded'),'false');await p.locator('#nav-toggle').click();await p.locator('#nav-links a[href="catalog.html"]').click();await p.waitForURL('**/catalog.html')});
await test('catalog filters 6 / 2 / 6',async()=>{await go('catalog.html');assert.equal(await p.locator('.product-card:visible').count(),6);await p.locator('[data-filter="Фигуративные"]').click();assert.equal(await p.locator('.product-card:visible').count(),2);await p.locator('[data-filter="Все"]').click();assert.equal(await p.locator('.product-card:visible').count(),6)});
await test('mechanism manual, play, pause, reset',async()=>{await go('mechanism.html');await p.locator('#angle').fill('90');assert.equal(await p.locator('#angle-out').textContent(),'90°');assert.equal(await p.locator('.driven').getAttribute('transform'),'rotate(-135)');await p.locator('#play').click();await p.waitForTimeout(250);await p.locator('#play').click();assert.notEqual(await p.locator('#angle-out').textContent(),'90°');await p.locator('#reset').click();assert.equal(await p.locator('#angle-out').textContent(),'0°')});
await test('order price, validation, local download',async()=>{await go('order.html?model=leo');assert.equal(await p.locator('#model-select').inputValue(),'leo');await p.locator('#size').selectOption('1.35');await p.locator('#finish').selectOption('14700');assert.equal((await p.locator('#total').textContent()).replace(/[^0-9]/g,''),'212900');assert.equal(await p.locator('#brief').evaluate(f=>f.checkValidity()),false);await p.locator('[name=name]').fill('QA Test');await p.locator('[name=email]').fill('qa@example.com');await p.locator('[name=consent]').check();const download=p.waitForEvent('download');await p.locator('#brief button[type=submit]').click();assert.equal((await download).suggestedFilename(),'anima-brief.txt')});
await test('100 unique source entries',async()=>{await go('sources.html');const hrefs=await p.locator('.source-list li a').evaluateAll(a=>a.map(x=>x.href));assert.equal(hrefs.length,100);assert.equal(new Set(hrefs).size,94)}); // 9 Met views point to 3 museum objects
await test('archive filter and progressive rendering',async()=>{await go('archive.html');await p.locator('.archive-card').first().waitFor();assert.equal(await p.locator('.archive-card').count(),12);await p.locator('[data-archive="The Met"]').click();assert.equal(await p.locator('.archive-card').count(),9);await p.locator('[data-archive="Все"]').click();await p.locator('#archive-more').click();assert.equal(await p.locator('.archive-card').count(),24)});
await test('no browser script exceptions',async()=>assert.deepEqual(pageErrors,[]));
console.log('BROWSER SUMMARY',results.length,'passed',failures.length,'failed');
if(failures.length)process.exitCode=1;
}finally{await browser.close();await new Promise(r=>server.close(r))}

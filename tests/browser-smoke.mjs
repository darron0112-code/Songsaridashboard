// Browser smoke uses test-only upstream responses; never part of the deployment output.
// Run with Playwright installed, optionally setting CHROMIUM to an executable path.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,headless:true});
const html=await readFile(new URL('../index.html',import.meta.url),'utf-8');
const history=[{date:'2025-02-26',value:12.2},{date:'2025-02-27',value:13.4}];
const source='https://example.test/fixture';
let marketCalls=0;
try{
 for(const width of [390,768]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e));
  await page.route('https://songsari.test/**',route=>{
   const {pathname,search}=new URL(route.request().url());
   const json=(data,status=200)=>route.fulfill({status,json:data});
   if(pathname==='/')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
   if(pathname==='/data/market.json')return json({},503);
   if(pathname==='/api/macro')return json({
    series:{DGS10:{unit:'%',source,history}},checkedAt:'2025-02-27T20:00:00Z',received:1,requested:1,updateMode:'runtime_observations'
   });
   if(pathname==='/api/private-quotes'&&search==='?group=market'){
    marketCalls++;return json({
     group:'market',series:{VIX_FMP:{symbol:'^VIX',unit:'pt',source,history}},errors:{KOSPI:'plan_restricted'},checkedAt:'2025-02-27T20:00:00Z'
    });
   }
   if(pathname==='/api/private-quotes'&&search==='?group=sector')return json({},401);
   return json({},404);
  });
  await page.goto('https://songsari.test/');
  await page.waitForFunction(()=>document.getElementById('marketApiStatus').textContent.includes('1/12'));
  const cards=await page.locator('#marketCards').textContent();
  assert.match(cards,/FMP 일봉 종가/);
  assert.match(cards,/무료 플랜 미지원/);
  assert.match(cards,/2025-02-27/);
  assert.doesNotMatch(cards,/KST/);
  await page.getByRole('button',{name:'섹터',exact:true}).click();
  await page.waitForFunction(()=>document.getElementById('sectorApiStatus').textContent.includes('API 연결 오류'));
  assert.match(await page.locator('#coverage').textContent(),/^0\/11/);
  await page.getByRole('button',{name:'거시·신용'}).click();
  await page.waitForFunction(()=>document.getElementById('macroApiStatus').textContent.includes('FRED 1/1'));
  assert.match(await page.locator('#macroCards').textContent(),/FRED 관측치/);
  assert.match(await page.locator('#macroCards').textContent(),/2025-02-27/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('#file').setInputFiles({name:'test-fixture.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify({series:{DGS10:{unit:'%',source,history:[{date:'2024-10-01',value:99}]}}}))});
  await page.waitForFunction(()=>document.getElementById('macroCards').textContent.includes('사용자 JSON'));
  assert.match(await page.locator('#macroCards').textContent(),/2024-10-01/);
  assert.doesNotMatch(await page.locator('#marketCards').textContent(),/FMP 일봉 종가/);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Chromium smoke passed at viewport '+width+' px');
 }
 assert.equal(marketCalls,2);
}finally{await browser.close();}

import test from 'node:test';
import assert from 'node:assert/strict';

const request=(path,headers)=>new Request('https://example.com'+path,{headers});
test('quote endpoint refuses unentitled FMP and does not contact a provider',async t=>{
 t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected external call'));
 const {GET}=await import('../api/private-quotes.mjs?protection');
 process.env.VERCEL_ENV='preview';
 assert.equal((await GET(request('/api/private-quotes'))).status,403);
 process.env.VERCEL_ENV='production';
 delete process.env.FMP_DISPLAY_ALLOWED;
 assert.equal((await GET(request('/api/private-quotes',{'sec-fetch-site':'cross-site'}))).status,403);
 assert.equal((await GET(request('/api/private-quotes?group=invalid'))).status,400);
 assert.equal((await GET(request('/api/private-quotes'))).status,503);
});
test('quote endpoint deduplicates calls and distinguishes missing and confirmed date/source',async t=>{
 const {GET}=await import('../api/private-quotes.mjs?cache');
 process.env.VERCEL_ENV='production';
 process.env.FMP_DISPLAY_ALLOWED='true';
 process.env.FMP_API_KEY='test-only';
 const mock=t.mock.method(globalThis,'fetch',async url=>{
  const symbol=url.searchParams.get('symbol');
  if(symbol==='^KS11')return Response.json({'Error Message':'Premium subscription required'});
  return Response.json([
   {symbol,date:'2999-03-03',close:100},
   {symbol,date:'2025-03-01',close:99},
   {symbol:'not-requested',date:'2025-03-02',close:11},
   {symbol,date:'2025-02-28',close:95}
  ]);
 });
 const req=()=>request('/api/private-quotes?group=market');
 const [one,two]=await Promise.all([GET(req()),GET(req())]);
 assert.equal(mock.mock.callCount(),12);
 assert.equal(one.headers.get('Cache-Control'),'private, no-store');
 const oneBody=await one.json();
 assert.equal(oneBody.errors.KOSPI,'plan_restricted');
 assert.equal(oneBody.series.VIX_FMP.symbol,'^VIX');
 assert.equal(oneBody.series.VIXCLS,undefined);
 assert.deepEqual(oneBody.series.BTC.history.map(x=>x.value),[95,99]);
 assert.doesNotMatch(JSON.stringify(oneBody),/test-only/);
 assert.deepEqual((await two.json()).series,oneBody.series);
 await GET(req());
 assert.equal(mock.mock.callCount(),12);
});
test('429 prevents subsequent FMP batches during backoff',async t=>{
 const {GET}=await import('../api/private-quotes.mjs?quota');
 process.env.VERCEL_ENV='production';
 process.env.FMP_DISPLAY_ALLOWED='true';
 process.env.FMP_API_KEY='test-only';
 const mock=t.mock.method(globalThis,'fetch',async()=>new Response('{}',{status:429}));
 const result=await (await GET(request('/api/private-quotes?group=sector'))).json();
 assert.equal(mock.mock.callCount(),7);
 assert.equal(Object.keys(result.errors).length,11);
 assert.ok(Object.values(result.errors).every(e=>e==='rate_limit'));
 await GET(request('/api/private-quotes?group=market'));
 assert.equal(mock.mock.callCount(),7);
});
test('FRED runtime dedupes requests, uses configured name, joins dates, and excludes malformed/unsupported data',async t=>{
 const {GET}=await import('../api/macro.mjs');
 process.env.VERCEL_ENV='production';
 process.env.FRED_API='test-only';
 delete process.env.FRED_API_KEY;
 const mock=t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url.searchParams.get('api_key'),'test-only');
  const id=url.searchParams.get('series_id');
  if(id==='DGS30')return new Response('{}',{status:503});
  return Response.json({observations:[null,{date:'2999-01-01',value:'5'},{date:'2025-03-02',value:'.'},
   {date:'2025-03-01',value:id==='DGS10'?'4.25':'3.50'},{date:'2025-02-27',value:'3.00'}]});
 });
 const req=()=>request('/api/macro');
 assert.equal((await GET(request('/api/macro',{'sec-fetch-site':'cross-site'}))).status,403);
 const [a,b]=await Promise.all([GET(req()),GET(req())]);
 assert.equal(a.status,200);
 assert.equal(a.headers.get('Cache-Control'),'private, no-store');
 const data=await a.json();
 assert.equal(data.requested,13);
 assert.equal(data.received,12);
 assert.equal(data.refreshSeconds,900);
 assert.equal(data.series.T10Y2Y.history.at(-1).value,0.75);
 assert.equal(data.series.BAMLH0A0HYM2,undefined);
 assert.equal(data.series.DGS30,undefined);
 assert.equal((await b.json()).received,12);
 assert.doesNotMatch(JSON.stringify(data),/test-only/);
 await GET(req());
 assert.equal(mock.mock.callCount(),13);
});

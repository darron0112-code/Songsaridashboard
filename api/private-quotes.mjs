// Personal research only. Requires Vercel Authentication: All Deployments.
// Keep production protected. No market data in public GitHub or static build.
const market={SP500:'^GSPC',NASDAQCOM:'^IXIC',SOX:'^SOX',DJIA:'^DJI',KOSPI:'^KS11',KOSDAQ:'^KQ11',NIKKEI:'^N225',SHANGHAI:'000001.SS',VIXCLS:'^VIX',BTC:'BTCUSD',DRAM:'DRAM',EWY:'EWY'};
const sectors=Object.fromEntries('XLK XLC XLY XLP XLV XLF XLI XLE XLB XLU XLRE'.split(' ').map(s=>[s,s]));
const companies=Object.fromEntries('NVDA MU AVGO MSFT ORCL CRWV ETN VRT ANET AMD TSM META AMZN GOOGL'.split(' ').map(s=>[s,s]));
const groups={market,sector:sectors,company:companies};
const cache=new Map(),pending=new Map(),ttl=4*3600000;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const doc='https://site.financialmodelingprep.com/developer/docs/stable/historical-price-eod-full';
async function one(id,symbol,key){
 try{
  const url=new URL('https://financialmodelingprep.com/stable/historical-price-eod/full');
  const from=new Date(Date.now()-550*86400000).toISOString().slice(0,10);
  url.search=new URLSearchParams({symbol,from,apikey:key}).toString();
  const res=await fetch(url,{signal:AbortSignal.timeout(9000),redirect:'error',cache:'no-store'});
  if(!res.ok)return {id,error:res.status===402||res.status===403?'plan_restricted':res.status===429?'rate_limit':'http_'+res.status};
  const payload=await res.json();
  if(!Array.isArray(payload))return {id,error:'unavailable'};
  const h=new Map(),today=new Date().toISOString().slice(0,10);
  for(const x of payload){
   if(x.symbol!==symbol||typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||x.date>today||typeof x.close!=='number'||!Number.isFinite(x.close)||x.close<=0)continue;
   h.set(x.date,x.close);
  }
  const history=[...h].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({date,value}));
  if(!history.length)return {id,error:'unavailable'};
  return {id,item:{symbol,unit:symbol.startsWith('^')||id==='SHANGHAI'?'pt':'USD',source:doc,history}};
 }catch(e){return {id,error:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'provider_error'};}
}
async function collect(group,key){
 const entries=Object.entries(groups[group]),series={},errors={};
 for(let i=0;i<entries.length;i+=7){
  const results=await Promise.all(entries.slice(i,i+7).map(([id,s])=>one(id,s,key)));
  for(const r of results){if(r.item)series[r.id]=r.item;else errors[r.id]=r.error;}
 }
 return {group,series,errors,checkedAt:new Date().toISOString(),mode:'end_of_day',source:'Financial Modeling Prep',refreshSeconds:14400};
}
export async function GET(request){
 // Access is enforced by Vercel's platform-level deployment protection.
 // Prevent cross-site requests and preview access; never expose an API key.
 if(process.env.VERCEL_ENV!=='production')return response({error:'production_only'},403);
 if(request.headers.get('sec-fetch-site')==='cross-site')return response({error:'cross_site'},403);
 const group=new URL(request.url).searchParams.get('group')||'market';
 if(!Object.hasOwn(groups,group))return response({error:'unknown_group'},400);
 const key=(process.env.FMP_API_KEY||'').trim();
 if(!key)return response({error:'provider_not_configured'},503);
 const old=cache.get(group);
 if(old&&Date.now()-old.at<ttl)return response(old.data);
 if(!pending.has(group)){
  pending.set(group,collect(group,key).then(data=>{
   cache.set(group,{at:Date.now(),data});return data;
  }).finally(()=>pending.delete(group)));
 }
 try{return response(await pending.get(group));}catch{return response({error:'collection_failed'},502);}
}

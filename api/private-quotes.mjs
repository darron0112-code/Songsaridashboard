// Personal research only. Requires Vercel Authentication: All Deployments.
// Keep production protected. No market data in public GitHub or static build.
const market={SP500:'^GSPC',NASDAQCOM:'^IXIC',SOX:'^SOX',DJIA:'^DJI',KOSPI:'^KS11',KOSDAQ:'^KQ11',NIKKEI:'^N225',SHANGHAI:'000001.SS',VIX_FMP:'^VIX',BTC:'BTCUSD',DRAM:'DRAM',EWY:'EWY'};
const sectors=Object.fromEntries('XLK XLC XLY XLP XLV XLF XLI XLE XLB XLU XLRE'.split(' ').map(s=>[s,s]));
const companies=Object.fromEntries('NVDA MU AVGO MSFT ORCL CRWV ETN VRT ANET AMD TSM META AMZN GOOGL'.split(' ').map(s=>[s,s]));
const groups={market,sector:sectors,company:companies};
const cache=new Map(),pending=new Map(),successTtl=4*3600000;
const negativeTtl={plan_restricted:successTtl,unavailable:3600000,rate_limit:900000};
let quotaBlockedUntil=0;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const doc='https://site.financialmodelingprep.com/developer/docs/stable/historical-price-eod-full';
const exchangeZones={KOSPI:'Asia/Seoul',KOSDAQ:'Asia/Seoul',NIKKEI:'Asia/Tokyo',SHANGHAI:'Asia/Shanghai'};
function lastEligibleDate(id,now=new Date()){
 if(id==='BTC')return new Date(now.getTime()-86400000).toISOString().slice(0,10);
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
  timeZone:exchangeZones[id]??'America/New_York',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'
 }).formatToParts(now).map(({type,value})=>[type,value]));
 const date=parts.year+'-'+parts.month+'-'+parts.day;
 // Exclude an in-progress session even if the provider publishes a provisional daily row.
 if(Number(parts.hour)>=17)return date;
 return new Date(Date.parse(date+'T00:00:00Z')-86400000).toISOString().slice(0,10);
}
async function one(id,symbol,key){
 try{
  const url=new URL('https://financialmodelingprep.com/stable/historical-price-eod/full');
  const from=new Date(Date.now()-550*86400000).toISOString().slice(0,10);
  url.search=new URLSearchParams({symbol,from,apikey:key}).toString();
  const res=await fetch(url,{signal:AbortSignal.timeout(9000),redirect:'error',cache:'no-store'});
  if(!res.ok)return {id,error:res.status===402||res.status===403?'plan_restricted':res.status===429?'rate_limit':'http_'+res.status};
  const payload=await res.json();
  if(!Array.isArray(payload)){
   const code=Number(payload?.code??payload?.status);
   const message=String(payload?.['Error Message']??payload?.message??'');
   return {id,error:code===429||/rate limit|limit reach/i.test(message)?'rate_limit':code===402||code===403||/restricted|subscription|upgrade|premium/i.test(message)?'plan_restricted':'provider_error'};
  }
  const h=new Map(),lastDate=lastEligibleDate(id);
  for(const x of payload){
   if(x.symbol!==symbol||typeof x.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||x.date>lastDate||typeof x.close!=='number'||!Number.isFinite(x.close)||x.close<=0)continue;
   h.set(x.date,x.close);
  }
  const history=[...h].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({date,value}));
  if(!history.length)return {id,error:'unavailable'};
  return {id,item:{symbol,unit:symbol.startsWith('^')||id==='SHANGHAI'?'pt':'USD',source:doc,history}};
 }catch(e){return {id,error:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'provider_error'};}
}
async function collect(group,key){
 const entries=Object.entries(groups[group]),series={},errors={};
 let refreshMs=successTtl;
 for(let i=0;i<entries.length;i+=7){
  const results=await Promise.all(entries.slice(i,i+7).map(async ([id,symbol])=>{
   const old=cache.get(id);
   if(old&&Date.now()<old.expiresAt)return old.value;
   if(Date.now()<quotaBlockedUntil)return {id,error:'rate_limit'};
   if(!pending.has(id))pending.set(id,one(id,symbol,key).then(value=>{
    const ttl=value.item?successTtl:(negativeTtl[value.error]??900000);
    cache.set(id,{value,expiresAt:Date.now()+ttl});
    if(value.error==='rate_limit')quotaBlockedUntil=Date.now()+negativeTtl.rate_limit;
    return value;
   }).finally(()=>pending.delete(id)));
   return pending.get(id);
  }));
  for(const r of results){
   if(r.item)series[r.id]=r.item;
   else errors[r.id]=r.error;
   refreshMs=Math.min(refreshMs,(cache.get(r.id)?.expiresAt??quotaBlockedUntil)-Date.now());
  }
 }
 return {group,series,errors,checkedAt:new Date().toISOString(),mode:'end_of_day',source:'Financial Modeling Prep',refreshSeconds:Math.ceil(Math.max(60e3,refreshMs)/1000)};
}
export async function GET(request){
 // Access is enforced by Vercel's platform-level deployment protection.
 // Prevent cross-site requests and preview access; never expose an API key.
 if(process.env.VERCEL_ENV!=='production')return response({error:'production_only'},403);
 if(request.headers.get('sec-fetch-site')==='cross-site')return response({error:'cross_site'},403);
 const group=new URL(request.url).searchParams.get('group')||'market';
 if(!Object.hasOwn(groups,group))return response({error:'unknown_group'},400);
 if(process.env.FMP_DISPLAY_ALLOWED!=='true')return response({error:'display_not_authorized'},503);
 const key=(process.env.FMP_API_KEY||'').trim();
 if(!key)return response({error:'provider_not_configured'},503);
 try{return response(await collect(group,key));}catch{return response({error:'collection_failed'},502);}
}

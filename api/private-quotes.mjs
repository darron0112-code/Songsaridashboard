import { createHash, timingSafeEqual } from 'node:crypto';

// Personal-use only. No provider payloads or keys in static output, logs, or CDN caches.
const symbols=Object.freeze({
 SP500:'^GSPC',NASDAQCOM:'^IXIC',SOX:'^SOX',DJIA:'^DJI',
 KOSPI:'^KS11',KOSDAQ:'^KQ11',NIKKEI:'^N225',SHANGHAI:'000001.SS',
 VIXCLS:'^VIX',BTC:'BTCUSD',DRAM:'DRAM',EWY:'EWY'
});
const headers={'Cache-Control':'private, no-store, max-age=0','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Authorization'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
const digest=s=>createHash('sha256').update(s).digest();
const number=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
let last=null,pending=null;
async function fetchQuote(id,symbol,key){
 try{
  const url=new URL('https://financialmodelingprep.com/stable/quote');
  url.search=new URLSearchParams({symbol,apikey:key});
  const res=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
  if(!res.ok)return {id,error:res.status===402||res.status===403?'plan_restricted':res.status===429?'rate_limit':'http_'+res.status};
  const payload=await res.json();
  const q=Array.isArray(payload)?payload.find(x=>x.symbol===symbol):null;
  if(!q||number(q.price)===null||q.price<=0)return {id,error:'no_verified_quote'};
  if(['KOSPI','KOSDAQ','NIKKEI','SHANGHAI','SP500','NASDAQCOM','SOX','DJIA','VIXCLS'].includes(id)&&q.exchange!=='INDEX')return {id,error:'index_identity_unverified'};
  const ts=number(q.timestamp);
  if(ts===null||ts<946684800||ts>Math.floor(Date.now()/1000)+300)return {id,error:'timestamp_unverified'};
  return {id,symbol,price:q.price,changePct:number(q.changePercentage),timestamp:new Date(ts*1000).toISOString(),unit:['BTC','DRAM','EWY'].includes(id)?'USD':'pt',source:'https://site.financialmodelingprep.com/developer/docs/stable/quote'};
 }catch(e){return {id,error:e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'provider_error'};}
}
async function collect(key){
 const entries=Object.entries(symbols), quotes={},errors={};
 for(let i=0;i<entries.length;i+=4){
  const results=await Promise.all(entries.slice(i,i+4).map(([id,symbol])=>fetchQuote(id,symbol,key)));
  for(const {id,...q} of results){if(q.error)errors[id]=q.error;else quotes[id]=q;}
 }
 return {checkedAt:new Date().toISOString(),quotes,errors,source:'Financial Modeling Prep',mode:'personal_quote_snapshot'};
}
export async function POST(request){
  const secret=(process.env.DASHBOARD_ACCESS_TOKEN||'').trim();
  if(secret.length<24)return reply({error:'private_access_not_configured'},503);
  const auth=request.headers.get('authorization')||'';
  if(auth.length>1024||!auth.startsWith('Bearer ')||!timingSafeEqual(digest(auth.slice(7)),digest(secret)))return reply({error:'unauthorized'},401);
  const key=(process.env.FMP_API_KEY||'').trim();
  if(!key)return reply({error:'provider_not_configured'},503);
  // Cache only in a warm server process, never in shared HTTP caches. Manual refresh only.
  if(last&&Date.now()-last.at<15*60000)return reply(last.data);
  if(!pending)pending=collect(key).then(data=>{last={at:Date.now(),data};return data;}).finally(()=>{pending=null;});
  try{return reply(await pending);}catch{return reply({error:'collection_failed'},502);}
}
export function GET(){return reply({status:'private_endpoint',message:'Authenticated POST required'},405);}

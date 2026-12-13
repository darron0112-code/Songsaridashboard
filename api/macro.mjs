import fred from '../lib/fred.cjs';

const refreshMs=6*60*60_000, retryMs=15*60_000;
let snapshot, checkedUntil=0, pending;
const response=(body,status=200)=>Response.json(body,{status,headers:{
 'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store',
 'Vercel-CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}});

export async function GET(request){
 if(process.env.VERCEL_ENV!=='production')return response({error:'production_only'},403);
 if(request.headers.get('sec-fetch-site')==='cross-site')return response({error:'cross_site'},403);
 const key=(process.env.FRED_API_KEY||process.env.FRED_API||'').trim();
 if(!key)return response({error:'provider_not_configured'},503);
 if(Date.now()<checkedUntil)return snapshot?response(snapshot):response({error:'collection_failed'},502);
 if(!pending)pending=fred.collectFred(key).then(result=>{
  const interval=result.received===result.requested?refreshMs:retryMs;
  checkedUntil=Date.now()+interval;
  if(result.received) snapshot={...result,series:{...snapshot?.series,...result.series},refreshSeconds:interval/1000,updateMode:'runtime_observations'};
  else if(snapshot) snapshot={...snapshot,checkedAt:result.checkedAt,received:0,errors:result.errors,refreshSeconds:interval/1000,updateMode:'cached_observations'};
 }).catch(()=>{
  checkedUntil=Date.now()+retryMs;
 }).finally(()=>{pending=undefined;});
 await pending;
 return snapshot?response(snapshot):response({error:'collection_failed'},502);
}

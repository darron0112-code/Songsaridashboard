const series={
 DGS2:'%',DGS10:'%',DGS30:'%',DFII10:'%',DEXKOUS:'KRW/USD',DEXJPUS:'JPY/USD',
 WALCL:'백만 USD',WRESBAL:'백만 USD',WTREGEN:'백만 USD',DGS3MO:'%',RRPONTSYD:'십억 USD',DCOILWTICO:'USD/bbl',DCOILBRENTEU:'USD/bbl'
};
const sourceName='Board of Governors of the Federal Reserve System (US), via FRED, Federal Reserve Bank of St. Louis';
async function getSeries(id,unit,key){
 const url=new URL('https://api.stlouisfed.org/fred/series/observations');
 const start=new Date(Date.now()-850*86400000).toISOString().slice(0,10);
 url.search=new URLSearchParams({series_id:id,api_key:key,file_type:'json',observation_start:start,sort_order:'asc'}).toString();
 const response=await fetch(url,{signal:AbortSignal.timeout(7000),redirect:'error'});
 if(!response.ok)throw new Error('HTTP '+response.status);
 const payload=await response.json();
 if(!Array.isArray(payload.observations))throw new Error('invalid response');
 const h=new Map(),today=new Date().toISOString().slice(0,10);
 for(const x of payload.observations){
  if(x&&x.date<=today&&typeof x.value==='string'&&x.value.trim()!==''&&x.value!=='.'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(Number(x.value)))h.set(x.date,Number(x.value));
 }
 const history=[...h].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({date,value}));
 if(!history.length)throw new Error('no observations');
 return {unit,source:'https://fred.stlouisfed.org/series/'+id,sourceName:id==='RRPONTSYD'?'Federal Reserve Bank of New York via FRED':id.startsWith('DCOIL')?'U.S. Energy Information Administration via FRED':sourceName,history};
}
async function collectFred(key){
 const checkedAt=new Date().toISOString(), observed={}, errors=[];
 const entries=Object.entries(series);
 for(let i=0;i<entries.length;i+=5){
  await Promise.all(entries.slice(i,i+5).map(async ([id,unit])=>{
   try{observed[id]=await getSeries(id,unit,key);}
   catch(e){const reason=e.name==='TimeoutError'||e.name==='AbortError'?'timeout':/^HTTP \d{3}$/.test(e.message)?e.message:'network_or_response_error';errors.push(id+': '+reason);}
  }));
 }
 const requested=entries.length, received=Object.keys(observed).length;
 for(const [id,shortId] of [['T10Y2Y','DGS2'],['T10Y3M','DGS3MO']]){
  if(!observed.DGS10||!observed[shortId])continue;
  const short=new Map(observed[shortId].history.map(x=>[x.date,x.value]));
  const history=observed.DGS10.history.filter(x=>short.has(x.date)).map(x=>({date:x.date,value:Number((x.value-short.get(x.date)).toFixed(4))}));
  if(history.length)observed[id]={unit:'%',source:'https://fred.stlouisfed.org/series/'+id,sourceName:'Calculated from DGS10 and '+shortId+' via FRED',history};
 }
 return {checkedAt,generatedAt:checkedAt,requested,received,series:observed,errors};
}
module.exports={collectFred};

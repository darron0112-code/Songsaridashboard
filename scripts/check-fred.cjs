// Collect a small subset of official public-domain macro series during deployment.
// Never expose API keys, provider error bodies or credential-bearing URLs.
const fs=require('node:fs');
const path=require('node:path');
const series={
 DGS2:'%',DGS10:'%',DGS30:'%',DFII10:'%',DEXKOUS:'KRW/USD',DEXJPUS:'JPY/USD',
 WALCL:'백만 USD',WRESBAL:'백만 USD',WTREGEN:'백만 USD',DGS3MO:'%',RRPONTSYD:'십억 USD',DCOILWTICO:'USD/bbl',DCOILBRENTEU:'USD/bbl'
};
const sourceName='Board of Governors of the Federal Reserve System (US), via FRED, Federal Reserve Bank of St. Louis';
async function getSeries(id,unit,key){
 const url=new URL('https://api.stlouisfed.org/fred/series/observations');
 const start=new Date(Date.now()-850*86400000).toISOString().slice(0,10);
 url.search=new URLSearchParams({series_id:id,api_key:key,file_type:'json',observation_start:start,sort_order:'asc'}).toString();
 const response=await fetch(url,{signal:AbortSignal.timeout(18000),redirect:'error'});
 if(!response.ok)throw new Error('HTTP '+response.status);
 const payload=await response.json();
 if(!Array.isArray(payload.observations))throw new Error('invalid response');
 const h=new Map();
 for(const x of payload.observations){
  if(typeof x.value==='string'&&x.value.trim()!==''&&x.value!=='.'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&Number.isFinite(Number(x.value)))h.set(x.date,Number(x.value));
 }
 const history=[...h].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,value])=>({date,value}));
 if(!history.length)throw new Error('no observations');
 return {unit,source:'https://fred.stlouisfed.org/series/'+id,sourceName:id==='RRPONTSYD'?'Federal Reserve Bank of New York via FRED':id.startsWith('DCOIL')?'U.S. Energy Information Administration via FRED':sourceName,history};
}
async function probe(provider,key){
 if(!key)return 'not_configured';
 try{
  const url=provider==='twelveData'?new URL('https://api.twelvedata.com/time_series'):new URL('https://financialmodelingprep.com/stable/quote');
  url.search=new URLSearchParams(provider==='twelveData'?{symbol:'AAPL',interval:'1day',outputsize:'2',apikey:key}:{symbol:'AAPL',apikey:key}).toString();
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!response.ok)return 'http_'+response.status;
  const data=await response.json();
  if(provider==='twelveData'){
   if(Array.isArray(data.values)&&data.values.some(x=>x.close!=null&&x.close!==''&&Number.isFinite(Number(x.close))))return 'connected';
   return Number.isInteger(data.code)?'provider_'+data.code:'unexpected_response';
  }
  return Array.isArray(data)&&data.some(x=>x.symbol==='AAPL'&&x.price!=null&&Number.isFinite(Number(x.price)))?'connected':'unexpected_response';
 }catch(e){return e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'network_or_response_error';}
}
async function main(){
 const root=path.resolve(__dirname,'..'),out=path.join(root,'dist');
 fs.mkdirSync(out,{recursive:true});
 fs.cpSync(path.join(root,'data'),path.join(out,'data'),{recursive:true});
 const db=JSON.parse(fs.readFileSync(path.join(out,'data','market.json'),'utf8'));
 const result={checkedAt:new Date().toISOString(),fred:'not_configured',requested:Object.keys(series).length,received:0,series:{},errors:[]};
 const key=(process.env.FRED_API_KEY||process.env.FRED_API||'').trim();
 if(key){
  const entries=Object.entries(series);
  for(let i=0;i<entries.length;i+=3){
   await Promise.all(entries.slice(i,i+3).map(async ([id,unit])=>{
    try{
     const item=await getSeries(id,unit,key);
     db.series[id]=item;result.received++;
     result.series[id]={observations:item.history.length,lastDate:item.history.at(-1).date};
    }catch(e){
     const reason=e.name==='TimeoutError'||e.name==='AbortError'?'timeout':/^HTTP \d{3}$/.test(e.message)?e.message:'network_or_response_error';
     result.errors.push(id+': '+reason);
    }
   }));
  }
  result.fred=result.received===result.requested?'connected':result.received?'partial':'failed';
  if(result.received)db.generatedAt=result.checkedAt;
  // Only compare yields observed on the same date; no forward filling.
  if(result.series.DGS10&&result.series.DGS2){
   const other=new Map(db.series.DGS2.history.map(x=>[x.date,x.value]));
   db.series.T10Y2Y={unit:'%',source:'https://fred.stlouisfed.org/series/T10Y2Y',sourceName:'Calculated from Board of Governors DGS10 and DGS2 via FRED',history:db.series.DGS10.history.filter(x=>other.has(x.date)).map(x=>({date:x.date,value:Number((x.value-other.get(x.date)).toFixed(4))}))};
  }
 }else result.errors.push('FRED: missing environment variable');
 if(result.series.DGS10&&result.series.DGS3MO){
  const short=new Map(db.series.DGS3MO.history.map(x=>[x.date,x.value]));
  db.series.T10Y3M={unit:'%',source:'https://fred.stlouisfed.org/series/T10Y3M',sourceName:'Calculated from DGS10 and DGS3MO via FRED',history:db.series.DGS10.history.filter(x=>short.has(x.date)).map(x=>({date:x.date,value:Number((x.value-short.get(x.date)).toFixed(4))}))};
 }
 [result.twelveData,result.fmp]=await Promise.all([
  probe('twelveData',(process.env.TWELVE_DATA_API_KEY||process.env.TWELVE_DATA||'').trim()),
  probe('fmp',(process.env.FMP_API_KEY||'').trim())
 ]);
 // Tests only. No licensed quote payload is published.
 db.errors=[...result.errors];
 db.updateMode='deployment_snapshot';
 fs.writeFileSync(path.join(out,'data','market.json'),JSON.stringify(db,null,2));
 fs.writeFileSync(path.join(out,'connection-status.json'),JSON.stringify(result,null,2));
 let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const note='<p class="note" style="font-size:12px;margin-top:10px">거시 데이터: 미국 연준 이사회, 뉴욕 연은, 미국 에너지정보청(EIA) via FRED, St. Louis Fed. 지표별 원문 링크를 참고하세요. 배포 시점의 공식 관측치이며 실시간 시세가 아닙니다. This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. <a href="https://fred.stlouisfed.org/docs/api/terms_of_use.html" target="_blank" rel="noopener">FRED API 이용약관</a></p>';
 html=html.replace('</header>','</header>'+note);
 fs.writeFileSync(path.join(out,'index.html'),html);
 console.log('FRED collection:',result.fred,result.received+'/'+result.requested);
}
main().catch(()=>{console.error('Static build failed');process.exitCode=1;});

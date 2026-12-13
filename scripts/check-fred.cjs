// Collect a small subset of official public-domain macro series during deployment.
// Never expose API keys, provider error bodies or credential-bearing URLs.
const fs=require('node:fs');
const path=require('node:path');
const {collectFred}=require('../lib/fred.cjs');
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
 const production=process.env.VERCEL_ENV==='production';
 const key=production?(process.env.FRED_API_KEY||process.env.FRED_API||'').trim():'';
 const source=key?await collectFred(key):{checkedAt:new Date().toISOString(),requested:13,received:0,series:{},errors:['FRED: missing environment variable']};
 const {checkedAt,requested,received,errors}=source;
 const result={checkedAt,requested,received,errors,fred:!key?'not_configured':received===requested?'connected':received?'partial':'failed',
  series:Object.fromEntries(Object.entries(source.series).map(([id,item])=>[id,{observations:item.history.length,lastDate:item.history.at(-1).date}]))};
 db.series={...db.series,...source.series};
 if(received)db.generatedAt=checkedAt;
 [result.twelveData,result.fmp]=await Promise.all([
  probe('twelveData',production?(process.env.TWELVE_DATA_API_KEY||process.env.TWELVE_DATA||'').trim():''),
  probe('fmp',production&&process.env.FMP_DISPLAY_ALLOWED==='true'?(process.env.FMP_API_KEY||'').trim():'')
 ]);
 // Tests only. No licensed quote payload is published.
 db.errors=[...result.errors];
 db.updateMode='deployment_snapshot';
 fs.writeFileSync(path.join(out,'data','market.json'),JSON.stringify(db,null,2));
 fs.writeFileSync(path.join(out,'connection-status.json'),JSON.stringify(result,null,2));
 let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const note='<p class="note" style="font-size:12px;margin-top:10px">거시 데이터: 미국 연준 이사회, 뉴욕 연은, 미국 에너지정보청(EIA) via FRED, St. Louis Fed. 지표별 원문 링크를 참고하세요. 공식 관측치이며 실시간 시세가 아닙니다. This product uses the FRED® API but is not endorsed or certified by the Federal Reserve Bank of St. Louis. <a href="https://fred.stlouisfed.org/docs/api/terms_of_use.html" target="_blank" rel="noopener">FRED API 이용약관</a></p>';
 html=html.replace('</header>','</header>'+note);
 fs.writeFileSync(path.join(out,'index.html'),html);
 console.log('FRED collection:',result.fred,result.received+'/'+result.requested);
}
main().catch(()=>{console.error('Static build failed');process.exitCode=1;});

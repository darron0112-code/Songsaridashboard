// Build-time diagnostic. No secrets, provider responses or request URLs are published.
const fs=require('node:fs');
const path=require('node:path');
async function main(){
  const root=path.resolve(__dirname,'..');
  const out=path.join(root,'dist');
  fs.mkdirSync(out,{recursive:true});
  fs.copyFileSync(path.join(root,'index.html'),path.join(out,'index.html'));
  fs.cpSync(path.join(root,'data'),path.join(out,'data'),{recursive:true});
  const result={checkedAt:new Date().toISOString(),fred:'not_configured'};
  const key=(process.env.FRED_API_KEY || process.env.FRED_API || '').trim();
  if(key){
    try{
      const u=new URL('https://api.stlouisfed.org/fred/series/observations');
      u.search=new URLSearchParams({series_id:'DGS10',api_key:key,file_type:'json',sort_order:'desc',limit:'5'}).toString();
      const response=await fetch(u,{signal:AbortSignal.timeout(15000),redirect:'error'});
      if(!response.ok){result.fred='http_'+response.status;}
      else{
        const data=await response.json();
        result.fred=Array.isArray(data.observations)&&data.observations.some(x=>x.value!=='.'&&Number.isFinite(Number(x.value)))?'connected':'unexpected_response';
      }
    }catch(e){result.fred=e.name==='TimeoutError'||e.name==='AbortError'?'timeout':'network_or_response_error';}
  }
  fs.writeFileSync(path.join(out,'connection-status.json'),JSON.stringify(result,null,2));
  console.log('FRED connection test:',result.fred);
}
main().catch(()=>{console.error('Static build failed');process.exitCode=1;});

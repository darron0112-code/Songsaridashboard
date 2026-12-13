"""Collect public-sector FRED observations; no credentials or private data."""
import csv, io, json, math, sys, urllib.request, urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
OUT = Path(__file__).resolve().parents[1] / 'data' / 'market.json'
SERIES = {'DGS2':'%','DGS10':'%','DGS30':'%','T10Y2Y':'%','T10Y3M':'%','DFII10':'%','DEXKOUS':'KRW/USD','DEXJPUS':'JPY/USD','WALCL':'백만 USD','WRESBAL':'백만 USD','RRPONTSYD':'십억 USD','WTREGEN':'백만 USD','NFCI':'index','DCOILWTICO':'USD/bbl','DCOILBRENTEU':'USD/bbl'}
def fetch(key, unit):
    since=(datetime.now(timezone.utc)-timedelta(days=850)).date().isoformat()
    url='https://fred.stlouisfed.org/graph/fredgraph.csv?'+urllib.parse.urlencode({'id':key,'cosd':since})
    req=urllib.request.Request(url,headers={'User-Agent':'SongsariTerminal/0.1 research'})
    with urllib.request.urlopen(req,timeout=25) as response:
        raw=response.read().decode('utf-8-sig')
    history={}
    for row in csv.DictReader(io.StringIO(raw)):
        try:
            date=row.get('observation_date') or row['DATE']
            value=float(row[key])
            if math.isfinite(value): history[date]=value
        except (ValueError, TypeError, KeyError): continue
    if not history: raise ValueError('empty series')
    return {'unit':unit,'source':'https://fred.stlouisfed.org/series/'+key,'history':[{'date':d,'value':v} for d,v in sorted(history.items())]}
def main():
    old=json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    series=old.get('series',{}); errors=[]; successes=0
    for key,unit in SERIES.items():
        try:
            series[key]=fetch(key,unit); successes+=1
        except Exception as e:
            errors.append(key+': '+str(e))
            print(errors[-1],file=sys.stderr)
    if not successes: raise SystemExit('No successful updates; prior data retained')
    old.update(series=series,generatedAt=datetime.now(timezone.utc).isoformat(timespec='seconds'),errors=errors)
    for k,v in [('consensus',{}),('earnings',[]),('events',[])]: old.setdefault(k,v)
    OUT.parent.mkdir(exist_ok=True)
    tmp=OUT.with_suffix('.tmp')
    tmp.write_text(json.dumps(old,ensure_ascii=False,allow_nan=False),encoding='utf-8')
    tmp.replace(OUT)
if __name__=='__main__': main()

"""Daily pull. Only n8n-validated data replaces the last good local feed."""
import subprocess as sp, tempfile, fcntl, os, json, sys, re, hashlib
from pathlib import Path
from datetime import datetime, timezone
from build import build
urls={'metr.yaml':'https://metr.org/assets/benchmark_results_1_1.yaml',
      'epoch.csv':'https://epoch.ai/data/notable_ai_models.csv',
      'euro.json':'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_e_aits?geo=DE&geo=EU27_2020&sizeclas=GE10&lang=en'}
for name in ['National','Sector','Employment%20Size%20Class']:
    urls[name+'.xlsx']='https://www.census.gov/hfp/btos/downloads/'+name+'.xlsx'
def run(*cmd,data=None):
    return sp.run(cmd,input=data,stdout=sp.PIPE,check=True,timeout=160).stdout
def sec(path):
    sdk=['docker','run','--rm','-v',os.environ['CLOUD_VOLUME']+':/root/.config/gcloud',
         'gcr.io/google.com/cloudsdktool/google-cloud-cli:stable','gcloud','storage']
    root='gs://'+os.environ['SEC_BUCKET']+'/sec/pilot/'
    entries=run(*sdk,'ls','-l',root).decode().splitlines()
    dated=[r.split() for r in entries if root in r]
    url=max(dated,key=lambda r:r[1])[-1]
    if not url.startswith(root) or not re.fullmatch('[a-f0-9]{64}.json',url[len(root):]):raise ValueError('SEC path')
    raw=run(*sdk,'cat',url)
    if not url.endswith(hashlib.sha256(raw).hexdigest()+'.json'):raise ValueError('SEC checksum')
    path.write_bytes(raw)
def approved(payload):
    host=os.environ['N8N_CONTAINER']
    path='/home/node/.n8n-files/insights-markets.json'
    try:
        run('docker','exec','-i',host,'sh','-c','umask 077; cat > '+path,data=json.dumps(payload).encode())
        raw=run('docker','exec','-e','N8N_RUNNERS_MODE=internal','-e','N8N_RUNNERS_BROKER_PORT=5716',
                '-e','N8N_PORT=5717',host,'n8n','execute','--id=InsightsMarket18','--rawOutput')
        result=json.loads(raw[raw.index(b'{'):raw.rindex(b'}')+1])['data']['resultData']
        accepted=result['runData']['Messwerte und Einheiten prüfen'][0]['data']['main'][0][0]['json']['published']
        if accepted!=payload:raise ValueError('Unexpected workflow output')
        return accepted
    finally:
        run('docker','exec',host,'sh','-c',': > '+path)
def main(dest):
    lock=open(dest.with_suffix('.lock'),'w')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    with tempfile.TemporaryDirectory() as tmp:
        folder=Path(tmp)
        for name,url in urls.items():
            run('curl','-fsSL','--proto','=https','--max-time','45','--retry','2','--max-filesize','50000000',url,'-o',str(folder/name))
        sec(folder/'sec.json')
        feed=approved(build(folder))
    result=dict(checked=datetime.now(timezone.utc).isoformat(),groups=feed)
    pending=dest.with_suffix('.tmp')
    pending.write_text(json.dumps(result,ensure_ascii=False,allow_nan=False))
    pending.replace(dest)
    print(result['checked'],'OK',sum(map(len,feed.values())),flush=True)
if __name__=='__main__':main(Path(sys.argv[1]))

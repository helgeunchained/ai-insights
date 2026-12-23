from pathlib import Path
import json,re,hashlib
from fastapi import FastAPI,HTTPException
from fastapi.responses import FileResponse, Response
from chat import Question,answer,classify,LIMIT

app=FastAPI(docs_url=None,redoc_url=None,openapi_url=None)

def release():
    live=Path('/news/dashboard.json')
    if live.is_file():return json.loads(live.read_bytes())
    root=Path('/releases')
    if not (root/'current.json').exists():
        return json.loads(Path('example.json').read_bytes())
    ptr=json.loads((root/'current.json').read_bytes())
    raw=(root/ptr['id']/'dashboard.json').read_bytes()
    if hashlib.sha256(raw).hexdigest()!=ptr['sha256']:
        raise HTTPException(503)
    return json.loads(raw)

@app.middleware('http')
async def guard(req,call):
    if req.method=='POST' and (not req.headers.get('content-length','').isdigit() or int(req.headers['content-length'])>4096):
        return Response(status_code=413)
    r=await call(req)
    r.headers['Cache-Control']='no-store'
    r.headers['Content-Security-Policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    return r

@app.get('/research')
def research():
    path=Path('/news/research.json')
    return json.loads(path.read_bytes()) if path.is_file() else {}

@app.get('/botnews')
def news():
    path=Path('/news/botnews.json')
    if not path.is_file():
        return []
    return json.loads(path.read_bytes())

@app.get('/data')
def data():
    return release()

@app.post('/ask')
def ask(q:Question):
    data=release()
    for c in data['studio']:
        if c['chat'] and c['title'].casefold() in q.question.casefold():
            return dict(title=c['title'],text=c['description'],unit=c['unit'],head=c['head'],rows=c['rows'][:50],source=c['source'])
    if not LIMIT.acquire(False): raise HTTPException(429)
    try:
        try: metric=classify(q)
        except (OSError,ValueError,KeyError):
            metric=next((k for pattern,k in [('kmu|smb|mittelstand','sme'),('unternehmen','companies'),('beruf','work'),('modelle|ranking','ranking'),('token','tokens')] if re.search(pattern,q.question,re.I)), 'unavailable')
        return answer(metric,q.question,data)
    finally: LIMIT.release()

@app.get('/{name:path}')
def asset(name:str):
    if name not in ('','inter.ttf','inter-OFL.txt','BOOTSTRAP-ICONS-LICENSE','app.js','style.css','charts.js','research.js','vendor/echarts.min.js','vendor/LICENSE.txt','vendor/NOTICE.txt'):
        raise HTTPException(404)
    return FileResponse(Path('assets')/(name or 'index.html'))

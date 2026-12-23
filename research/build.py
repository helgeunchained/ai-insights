"""Turn five public sources into aggregate ECharts series without publishing raw files."""
import csv, json, statistics, sys, re, math
from datetime import date
from pathlib import Path
import openpyxl, yaml

def series(title,unit,kind,head,rows,note):
    return dict(title=title,unit=unit,kind=kind,head=head,rows=rows,note=note)

def horizon(path):
    results=yaml.safe_load(path.read_text())['results']
    rows=[]
    for key,v in results.items():
        if v['benchmark_name']!='METR-Horizon-v1.1':continue
        name=key.removesuffix('_inspect').replace('_',' ').replace('claude','Claude').replace('gpt','GPT').replace('gemini','Gemini')
        name=re.sub(r'(?<=\d) (?=\d\b)', '.', name).replace('GPT ','GPT-')
        name=name.replace('opus','Opus').replace('mythos preview early','Mythos Preview (Early)').replace('codex max','Codex Max').replace('codex','Codex').replace(' pro',' Pro').replace(' 2025 08 07',' (08/25)')
        m=v['metrics']
        lo,hi=[m['p%d_horizon_length'%p] for p in (50,80)]
        rows.append([str(v['release_date']),name,lo['estimate'],hi['estimate'],lo['ci_low'],lo['ci_high']])
    rows.sort()
    latest=sorted(rows[-10:],key=lambda r:-r[2])
    return [
        series('Wie lang sind die Aufgaben, die Agenten lösen?', 'Minuten','bar',['Modell','50 % Erfolg','80 % Erfolg'],
               [[r[1],round(r[2],2),round(r[3],2)] for r in latest],
               'Zehn zuletzt veröffentlichte Modelle im METR-Test v1.1. Die Minuten messen den Zeitbedarf menschlicher Fachleute für dieselben Aufgaben.'),
        series('Wie genau ist der Zeithorizont geschätzt?', 'Stunden','interval',['Modell','Schätzung','Untergrenze','Obergrenze'],
               [[r[1],*[round(v/60,3) for v in (r[2],r[4],r[5])]] for r in latest],
               'Der Punkt markiert die Schätzung. Die Spanne zeigt das von METR veröffentlichte Unsicherheitsintervall bei 50 % Erfolg. Lange Aufgaben sind im Test seltener vertreten.'),
        series('Wie hat sich der Bestwert entwickelt?', 'Stunden','line',['Veröffentlichung','Bester 50-%-Wert'],
               [[day,round(max(x[2] for x in rows if x[0]<=day)/60,3)] for day in sorted({x[0] for x in rows})],
               'Je Veröffentlichungsdatum der höchste bis dahin getestete 50-%-Zeithorizont in METR v1.1. Die Auswahl der Modelle beeinflusst den Verlauf.')]
def training(path):
    with path.open(encoding='utf-8-sig') as f:raw=list(csv.DictReader(f))
    years=range(date.today().year-7,date.today().year+1)
    groups={str(y):[r for r in raw if r['Publication date'][:4]==str(y)] for y in years}
    note='Auswahl bemerkenswerter Modelle von Epoch AI. Das laufende Jahr ist unvollständig.'
    counts=[]; compute=[]; access=[];cost=[]
    for year,items in groups.items():
        if not items:continue
        counts.append([year,len(items)])
        data=[float(r['Training compute (FLOP)']) for r in items if r['Training compute (FLOP)']]
        if data:compute.append([year,statistics.median(data)])
        known=[r['Model accessibility'] for r in items if r['Model accessibility']]
        if known:access.append([year,round(100*sum(v.startswith('Open weights') for v in known)/len(known),1)])
        for r in items:
            value=r['Training compute cost (2023 USD)']
            if value:cost.append([r['Model'],round(float(value)/1e6,2)])
    return [
        series('Welche Modelljahrgänge sind vertreten?', 'Modelle','bar',['Jahr','Erfasste Modelle'],counts,note),
        series('Wie viel Rechenarbeit steckt im Training?', 'FLOP','log',['Jahr','Median'],compute,'Logarithmische Skala. Median der Modelle mit Schätzung. '+note),
        series('Welche Trainingsläufe waren besonders teuer?', 'Mio. USD','bar',['Modell','Geschätzte Kosten'],sorted(cost,key=lambda r:-r[1])[:8],
               'Höchste geschätzte Rechenkosten ab '+str(years.start)+' in US-Dollar von 2023. Personal und Entwicklung sind nicht enthalten.'),
        series('Wie oft sind Modellgewichte verfügbar?', '%','line',['Jahr','Offene Gewichte'],access,
               'Anteil unter Modellen mit bekannter Zugangsform, einschließlich eingeschränkter Lizenzen. Offene Gewichte allein bedeuten keine Open-Source-Lizenz. '+note)]

def financial(path):
    raw=json.loads(path.read_text())['companies']
    byname={c['company']:{r['end'][:4]:r for r in c['history']} for c in raw}
    ms,nv=byname['microsoft'],byname['nvidia']
    years=sorted(ms.keys()&nv.keys())[-5:]
    note='Konzernweit, einschließlich Geschäften außerhalb der KI. Geschäftsjahresende bei Microsoft im Juni, bei NVIDIA im Januar.'
    def metric(key,title,extra=''):
        def value(r):
            if key=='margin':return round(100*r['operating_income']/r['revenue'],2)
            return round(r[key]/1e9,3) if r.get(key) is not None else None
        rows=[[year,value(ms[year]),value(nv[year])] for year in years]
        return series(title,'%' if key=='margin' else 'Mrd. USD','bar' if key=='investment' else 'line',
                      ['Geschäftsjahr','Microsoft','NVIDIA'],[r for r in rows if None not in r],extra+note)
    return [metric('revenue','Umsatz im Geschäftsjahr'),metric('margin','Operative Marge','Betriebsergebnis geteilt durch Umsatz. '),
            metric('research','Forschung und Entwicklung'),metric('investment','Investitionsauszahlungen',
            'Microsoft erfasst Sachanlagen, NVIDIA zusätzlich immaterielle Vermögenswerte. ')]

def census(folder):
    def read(name):
        book=openpyxl.load_workbook(folder/(name+'.xlsx'),read_only=True,data_only=True)
        dates={str(r[3]):str(r[7])[:10] for r in book['Collection and Reference Dates'].values if r[3] and r[7]}
        rows=iter(book['Response Estimates'].values)
        first=next(rows)
        offset=first.index('Question ID')
        periods=[dates[str(x)] for x in first[offset+4:] if x is not None]
        out={}
        for r in rows:
            q,question,answer,text=r[offset:offset+4]
            if q not in (7,8,28) or answer!=1:continue
            if text!='Yes' or 'intelligence' not in question.lower():raise ValueError('BTOS question changed')
            out[(r[0] if offset else '',q)]={d:float(v[:-1]) if isinstance(v,str) and v.endswith('%') else None for d,v in zip(periods,r[offset+4:])}
        book.close()
        return out
    national=read('National')
    industries=read('Sector')
    sizes=read('Employment%20Size%20Class')
    used,planned,staff=[national['',q] for q in (7,28,8)]
    periods=sorted(d for d,v in staff.items() if v!=None and used.get(d)!=None and planned.get(d)!=None)
    last=periods[-1]
    note='BTOS, USA. Seit dem geänderten Fragebogen mit der Bezeichnung „Super Intelligence“ (zuvor „Artificial Intelligence“). '
    snapshot='Zwei Wochen bis '+last+'. Ausgewiesen ist der Anteil der Unternehmen mit KI-Nutzung.'
    names={11:'Landwirtschaft',21:'Bergbau',22:'Versorgung',23:'Bau',31:'Industrie',42:'Großhandel',44:'Einzelhandel',48:'Verkehr und Lagerung',51:'Information',52:'Finanzen',53:'Immobilien',54:'Fachdienste',55:'Konzernleitung',56:'Verwaltung und Entsorgung',61:'Bildung',62:'Gesundheit und Soziales',71:'Kultur und Freizeit',72:'Gastgewerbe',81:'Sonstige Dienste'}
    sector=[[v,industries[k,7][last]] for k,v in names.items() if (k,7) in industries and industries[k,7].get(last)!=None]
    labels=['1–4','5–9','10–19','20–49','50–99','100–249','Ab 250']
    return [
        series('Einsatz heute und in sechs Monaten','%','line',['Ende des Bezugszeitraums','Aktuell','Geplant'],[[d,used[d],planned[d]] for d in periods],note+'Nutzung in den letzten zwei Wochen und Erwartung derselben Befragungswelle.'),
        series('Generative KI bei der Arbeit','%','line',['Ende des Bezugszeitraums','Unternehmen'],[[d,staff[d]] for d in periods],note+'Betriebe, deren Beschäftigte generative KI für berufliche Aufgaben verwendet haben.'),
        series('Welche Branchen nutzen KI am häufigsten?','%','bar',['Branche','Unternehmen'],sorted(sector,key=lambda r:-r[1])[:8],snapshot+' Acht höchste veröffentlichte Branchenschätzungen.'),
        series('KI nach Zahl der Beschäftigten','%','bar',['Beschäftigte','Unternehmen'],[[label,sizes[k,7][last]] for k,label in zip('ABCDEFG',labels)],snapshot)]
def euro(path):
    d=json.loads(path.read_text())
    def index(k):return d['dimension'][k]['category']['index']
    def fetch(tech,geo,year):
        coord=dict(ai_tech=tech,geo=geo,time=year,unit='PC_ENT',sizeclas='GE10',freq='A',nace_r2_1='C10-T951_X_L')
        i=0
        for key,n in zip(d['id'],d['size']):i=i*n+index(key)[coord[key]]
        return d['value'].get(str(i))
    def both(k,y):return [fetch(k,g,y) for g in ('DE','EU27_2020')]
    years=sorted(y for y in index('time') if None not in both('ANY',y))
    last=years[-1]
    labels={'TM':'Textanalyse','ASR':'Spracherkennung','NLG':'Text und Sprache erzeugen','PVSG':'Bild, Video und Ton erzeugen','IR':'Bilderkennung','ML':'Datenanalyse mit ML','RPA':'Prozessautomatisierung','AR':'Autonome Bewegung'}
    base='Unternehmen ab zehn Beschäftigten in den erfassten Branchen. '
    head=['Technologie','Deutschland','EU-27']
    return [
        series('Welche KI-Technologien setzen Unternehmen ein?', '%','bar',head,[[v,*both(k,last)] for k,v in labels.items()],last+'. '+base+'Mehrfachnennungen sind möglich.'),
        series('Wie viele KI-Technologien kommen zum Einsatz?', '%','bar',['Anzahl',*head[1:]],[[v,*both(k,last)] for k,v in [('ANY','Mindestens eine'),('GE2','Mindestens zwei'),('GE3','Mindestens drei')]],last+'. '+base+'Die Gruppen überschneiden sich.'),
        series('Automatisierung von Arbeitsabläufen', '%','line',['Jahr',*head[1:]],[[str(y),*both('RPA',str(y))] if str(y) in years else [str(y),None,None] for y in range(int(years[0]),int(last)+1)],base+'Einschließlich KI zur Entscheidungsunterstützung. Lücken stehen für fehlende Erhebungen.')]
def build(folder):
    return {'agenten':horizon(folder/'metr.yaml'),'training':training(folder/'epoch.csv'),
            'konzerne':financial(folder/'sec.json'),'usa':census(folder),'europa':euro(folder/'euro.json')}
if __name__=='__main__':
    print(json.dumps(build(Path(sys.argv[1])),ensure_ascii=False,allow_nan=False))

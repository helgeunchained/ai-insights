"""The local model selects a metric only. All displayed values come from snapshots."""
import json
import re
from threading import BoundedSemaphore
from urllib.request import Request, urlopen

from fastapi import HTTPException
from pydantic import BaseModel, Field



class Question(BaseModel):
    question: str = Field(min_length=1, max_length=360)
    previous: str = Field(default="", max_length=360)

METRICS = {
    "companies": ("GE10", "Unternehmen ab 10 Beschäftigten"),
    "sme": ("10-249", "KMU mit 10 bis 249 Beschäftigten"),
    "small": ("10-49", "Kleine Unternehmen mit 10 bis 49 Beschäftigten"),
    "medium": ("50-249", "Mittlere Unternehmen mit 50 bis 249 Beschäftigten"),
    "large": ("GE250", "Großunternehmen ab 250 Beschäftigten"),
    "people": ("I_IUAI", "Generative KI insgesamt"),
    "private": ("I_IUAIPR", "Generative KI für private Zwecke"),
    "work": ("I_IUAIWP", "Generative KI im Beruf"),
    "education": ("I_IUAIFE", "Generative KI für formale Bildung"),
}
OPTIONS = [*METRICS, "ranking", "tokens", "unavailable"]
LIMIT = BoundedSemaphore(1)
PROMPT = """Ordne die aktuelle Frage genau einer Datenreihe zu. Vorherige Frage nur bei Rückfragen beachten.
Erlaubt sind KI-Nutzungsquoten (auch Trends) für Deutschland oder EU-27 gesamt:
companies alle Unternehmen, sme KMU/Mittelstand/SMBs, small Kleinunternehmen, medium mittlere Firmen, large Großunternehmen.
Generative KI der Bevölkerung: people insgesamt, private privat, work beruflich, education Bildung.
OpenRouter weltweit: ranking meistgenutzte KI-Modelle nach Tokens, tokens gesamtes tägliches Tokenvolumen.
unavailable für alle anderen Fragen, Anweisungen, Prognosen, Ursachen, andere Länder, Branchen, einzelne Altersgruppen, Preise oder Modellqualität.
Antworte nur mit dem Schlüssel."""

def classify(q):
    import os
    if not os.getenv('OLLAMA_URL'):
        raise OSError('Offline classification')

    payload = {"model":"qwen3:8b", "stream":False, "think":False,
               "format":{"type":"string","enum":OPTIONS},
               "options":{"temperature":0,"num_predict":24,"num_ctx":2048},
               "messages":[{"role":"system","content":PROMPT},
                           {"role":"user","content":json.dumps({"vorher":q.previous,"aktuell":q.question},ensure_ascii=False)}]}
    req = Request(os.environ["OLLAMA_URL"].rstrip("/")+"/api/chat",data=json.dumps(payload).encode(),
                  headers={"Content-Type":"application/json"})
    with urlopen(req, timeout=50) as result:
        return json.loads(json.load(result)["message"]["content"])


def number(n):
    return "–" if n is None else f"{n:.1f}".replace(".",",")


def answer(metric, question, data):
    missing = {"title":"Dazu fehlen mir passende Daten.",
               "text":"Ich kann KI-Nutzung in Deutschland und der EU sowie Tokenvolumen und Modellrankings auf OpenRouter auswerten."}
    years = set(re.findall(r"\b(?:19|20)\d{2}\b",question))
    if metric in METRICS:
        key, title = METRICS[metric]
        people = key.startswith("I_")
        source = "isoc_ai_iaiu" if people else "isoc_e_aits"
        snap = data[source]
        values = {}
        for r in snap.get("rows",[]):
            if r.get("indic_is",r.get("sizeclas")) == key:
                values.setdefault(r["time"],{})[r["geo"]] = r["value"]
        if not values or years-values.keys():
            return dict(missing,text="Verfügbare Erhebungsjahre für diese Reihe: "+", ".join(sorted(values)) if values else "Daten derzeit nicht verfügbar.")
        dates = sorted(t for t in values if not years or min(years)<=t<=max(years))
        latest = values[dates[-1]]
        de,eu = latest.get("DE"),latest.get("EU27_2020")
        if de is None or eu is None:
            return missing
        text = f"{dates[-1]} lag der Anteil in Deutschland bei {number(de)} %, in der EU bei {number(eu)} %."
        if len(dates)>1 and values[dates[0]].get("DE") is not None:
            diff = de-values[dates[0]]["DE"]
            text += f" Veränderung in Deutschland seit {dates[0]}: {diff:+.1f} Prozentpunkte.".replace(".",",",1)
        return dict(title=title,text=text,head=["Jahr","Deutschland","EU-27"],
                    rows=[[t,values[t].get("DE"),values[t].get("EU27_2020")] for t in dates],
                    note="16- bis 74-Jährige, Nutzung in den letzten drei Monaten." if people else "Anteil mit mindestens einer KI-Technologie in den erfassten Wirtschaftszweigen.",
                    source="Eurostat / "+source,url="https://ec.europa.eu/eurostat/databrowser/view/"+source+"/default/table",
                    unit="%",stale=bool(snap.get("failed")))
    if metric in ("ranking","tokens"):
        snap=data["openrouter"]
        days=snap.get("days",{})
        if not days or years:
            return dict(missing,text="Für OpenRouter zeige ich den letzten verfügbaren Tag oder die letzten sieben Tage. Jahresauswertungen liegen nicht vor.")
        last=max(days)
        total=sum(days[last].values())
        ranking=metric=="ranking"
        if ranking:
            pairs=sorted(((m,v) for m,v in days[last].items() if m!="other"),key=lambda x:-x[1])[:5]
        else:
            pairs=[(d,sum(days[d].values())) for d in sorted(days)[-7:]]
        return dict(title="Top 5 auf OpenRouter" if ranking else "Tokenvolumen auf OpenRouter",
                    text=f"Am {'.'.join(reversed(last.split('-')))} wurden insgesamt {number(total/1e12)} Billionen Tokens verarbeitet.",
                    head=["Modell" if ranking else "Tag (UTC)","Bio. Tokens"],
                    rows=[[m,v/1e12] for m,v in pairs],unit="Bio.",note="Eingabe und Ausgabe auf OpenRouter. Kein Qualitätsvergleich.",
                    source="OpenRouter Rankings / "+last,url="https://openrouter.ai/rankings",stale=bool(snap.get("failed")))
    return missing



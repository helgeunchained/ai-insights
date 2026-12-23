# Marktdaten für AI Market Insights

Die optionale Datei `/news/research.json` ergänzt die Basisansicht um 18 Grafiken. Ohne diese Datei bleibt die Basisansicht nutzbar. Die Anwendung liefert ausschließlich die geprüften Aggregate unter `/research`. Externe Anbieter werden vom Browser erst beim Öffnen eines Quellenlinks aufgerufen.

## Daten und Grenzen

| Quelle | Auswertung | Besonderheit |
|---|---|---|
| [METR](https://metr.org/time-horizons/) | 50- und 80-Prozent-Zeithorizonte, Unsicherheit und bisheriger Bestwert | Nur Version 1.1. Zeitbedarf menschlicher Fachleute auf Testaufgaben. Keine Aussage über die Laufzeit autonomer Agenten in einem Betrieb. |
| [Epoch AI](https://epoch.ai/data/ai-models?view=table) | Anzahl erfasster Modelle, Rechenarbeit, geschätzte Trainingskosten und Zugang zu Gewichten | Notable AI Models, acht Kalenderjahre. Je Messgröße nur dokumentierte Werte. Die Auswahl ist keine Vollerhebung. |
| [SEC EDGAR](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) | Umsatz, operative Marge, Forschung und Investitionen | Microsoft und NVIDIA, originale 10-K-Berichte über 350 bis 380 Tage. Gruppierung nach Ende des Geschäftsjahrs. Nur gemeinsame Berichtsjahre mit vorliegenden Werten. NVIDIA schließt bei Investitionen immaterielle Vermögenswerte ein. |
| [US Census Bureau](https://www.census.gov/hfp/btos/data_downloads) | Aktuelle und geplante Nutzung, generative KI bei der Arbeit, Branche und Größenklasse | BTOS, Response Estimates, Fragen 7, 8 und 28. Gemeinsame Zeitachse ab Verfügbarkeit der neuen Beschäftigtenfrage. Unterdrückte Werte zählen nicht als Null. |
| [Eurostat](https://ec.europa.eu/eurostat/databrowser/view/isoc_e_aits/default/table) | Technologien, Mehrfachnutzung und Automatisierung | isoc_e_aits, Unternehmen ab zehn Beschäftigten, PC_ENT. Deutschland und EU-27. Die EU-27 schließen Deutschland ein. |

Die Auswertungen sind eigene Berechnungen. METR und Epoch AI werden als Urheber der jeweiligen Daten genannt, siehe [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Die Apache-Lizenz dieses Repositories gilt für den eigenen Code. Für Daten gelten die Bedingungen der jeweiligen Quelle. Eurostat trägt keine Verantwortung für diese Aufbereitung.

## Betrieb

1. Python 3.12 mit `python -m pip install -r research/requirements.txt` vorbereiten. Der Rechner benötigt curl, Docker und eine laufende n8n-Instanz mit Dateizugriff auf /home/node/.n8n-files.
2. `research/workflow.json` als eigenen Workflow importieren. Der CLI-Aufruf nutzt die ID InsightsMarket18 und benötigt einen eingerichteten n8n-Container. Der Workflow ist manuell aufrufbar. Die Zeitsteuerung erfolgt außerhalb von n8n.
3. `research/sec.py --latest` mit Python wöchentlich ausführen. SEC_USER_AGENT enthält Organisation und gültige Kontaktadresse. In Cloud Run schreibt SEC_ARCHIVE_BUCKET den Export über die Job-Identität in einen privaten Bucket. Benötigt wird dort das Recht zum Erstellen von Objekten. Der Objektname enthält die SHA-256-Prüfsumme. Ohne Bucket erfolgt die Ausgabe auf stdout.
4. Für den täglichen Abruf SEC_BUCKET auf den Bucketnamen, CLOUD_VOLUME auf das lokale Docker-Volume der angemeldeten Google Cloud CLI und N8N_CONTAINER auf den n8n-Containernamen setzen. Der lokale Leser benötigt Lese- und Listenzugriff auf das Archiv. Zugangsdaten gehören weder in den Workflow noch ins Repository.
5. `python research/refresh.py /pfad/zur/ausgabe/research.json` täglich nach dem SEC-Termin starten. Der Zielordner muss existieren. Nur research.json über einen schreibgeschützten Mount oder durch die eigene Veröffentlichung nach /news übernehmen.

Der Abruf überprüft die Prüfsumme des jüngsten SEC-Exports und berechnet die Reihen. n8n prüft die fünf Gruppen, Serienlängen, Einheiten, Wertebereiche und Intervallgrenzen. Nur bei erfolgreicher Prüfung aller 18 Grafiken ersetzt ein atomarer Dateitausch den bisherigen Stand. Der angegebene Abrufzeitpunkt ist der Zeitpunkt der Verarbeitung. Die Referenzzeiträume der Quellen können deutlich davor liegen.

Für einen unabhängigen Test mit lokalen Rohdateien erwartet `python research/build.py VERZEICHNIS` die Dateinamen aus refresh.py und sec.json. Die Validierungstests laufen per `node --test tests/*.test.cjs`. Änderungen an gate.js müssen auch im Code-Knoten von workflow.json übernommen werden.

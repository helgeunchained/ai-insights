# AI Market Insights

[Änderungsverlauf und neue Grafiken](CHANGELOG.md)

Interaktives deutschsprachiges Dashboard mit Apache ECharts, Datenchat, Tabellen, CSV-Export und Botnews. Es bildet ausgewählte Quellen ab. Die beiliegenden Zahlen sind synthetische Testwerte.

## Lokal starten

    docker build -t ai-insights .
    docker run --rm -p 127.0.0.1:8083:8080 ai-insights

Öffne http://127.0.0.1:8083. Der Chat erkennt einfache Fragen regelbasiert. Optional lässt sich OLLAMA_URL auf die Basisadresse eines eigenen Ollama-Dienstes mit qwen3:8b setzen. Dieser erhält die aktuelle und vorherige Frage.

## Eigene Daten

Ein vertrauenswürdiges Verzeichnis schreibgeschützt als /releases einbinden. current.json enthält id (Unterordner) und sha256 (hexadezimaler SHA-256 der dashboard.json in diesem Ordner). Beispiel für das Datenformat ist example.json. Den Schlüssel example bei realen Daten entfernen. Ohne current.json startet die Demo. Nur zur Veröffentlichung freigegebene Aggregate einspielen.

Optional /news mit botnews.json schreibgeschützt einbinden. Die Datei enthält ein Array aus date (ISO-Datum), title, text und sources (Liste von HTTPS-Links). Ohne Feed bleibt die Liste leer. Der private Redaktionsprozess und der Datenabruf sind getrennt vom öffentlichen Lesedienst.

## Erweiterte Marktdaten

[18 weitere Grafiken, Datenquellen und n8n-Workflow](research/README.md)

## Lizenz

Eigener Code der Bollmann PM GmbH unter Apache-2.0. Die Lizenz umfasst keine Rechte an fremden Daten, Logos oder Marken. Siehe NOTICE. Vor eigenem Betrieb Anbieterangaben, Datenschutzlinks, Datenquellen und Branding anpassen.

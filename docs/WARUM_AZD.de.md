# Warum ich Advanced Zigbee Diagnostics (AZD) entwickelt habe

[English](WARUM_AZD.md) | **Deutsch**

Die Idee zu AZD entstand aus meinen eigenen Erfahrungen mit einem größeren Zigbee-Netzwerk.

Zigbee funktioniert grundsätzlich gut. Solange alle Geräte zuverlässig reagieren, beschäftigt man sich kaum mit dem Netzwerk dahinter. Sobald aber Geräte verzögert reagieren, zeitweise nicht erreichbar sind oder das gesamte Netzwerk Probleme macht, wird die Fehlersuche schnell schwierig.

**Das eigentliche Problem ist für mich die fehlende Transparenz darüber, was im Zigbee-Netzwerk tatsächlich passiert.**

Zigbee2MQTT bietet bereits viele Informationen und auch eine Netzwerkvisualisierung. Allerdings sind diese Daten häufig nur Momentaufnahmen. Ein Netzwerkgraph zeigt zwar mögliche Verbindungen, beantwortet aber nicht unbedingt die entscheidenden Fragen:

- Über welche Router kommuniziert ein Gerät tatsächlich?
- Wie verändert sich dieser Weg im Laufe der Zeit?
- Welche Router sind besonders stark belastet oder für viele Geräte wichtig?
- Gibt es Geräte, die auffällig häufig ihre Route wechseln?
- Wo entstehen Verzögerungen, Kommunikationsprobleme oder mögliche Engpässe?
- Was hat sich im Netzwerk verändert, bevor ein Problem aufgetreten ist?

Gerade der letzte Punkt ist entscheidend.

Wenn ein Gerät gestern Abend Probleme gemacht hat, hilft mir eine Netzwerkkarte von heute Morgen nur bedingt weiter. Ich möchte nachvollziehen können, **wie das Netzwerk zum Zeitpunkt des Problems ausgesehen und sich verhalten hat.**

## Was AZD anders machen soll

AZD soll deshalb nicht einfach eine weitere Oberfläche zur Verwaltung von Zigbee-Geräten werden.

**Es soll ein Diagnosewerkzeug sein, das Netzwerkverhalten über längere Zeiträume beobachtet, Zusammenhänge sichtbar macht und bei der Ursachenfindung hilft.**

Dazu gehören insbesondere die tatsächlichen beziehungsweise aus verfügbaren Diagnosedaten rekonstruierten Kommunikationswege, deren Veränderungen, die Qualität einzelner Verbindungen, Antwortzeiten und mögliche Abhängigkeiten zwischen Geräten und Routern.

Wichtig ist mir dabei, dass die Anwendung zwischen gemessenen, rekonstruierten und unbekannten Informationen unterscheidet. Zigbee liefert nicht für alles vollständige Daten. AZD soll deshalb keine Genauigkeit vortäuschen, die technisch nicht vorhanden ist.

## Warum mir das wichtig ist

Ich möchte bei einem Problem nicht mehr auf Verdacht zusätzliche Router installieren, Geräte neu anlernen oder den Coordinator neu starten müssen.

Stattdessen möchte ich möglichst nachvollziehbar erkennen können, **wo ein Problem entsteht und welche Veränderung tatsächlich etwas verbessert.**

Auch nach Änderungen am Netzwerk soll sich überprüfen lassen, ob sie langfristig einen positiven Effekt haben.

Dabei soll AZD im normalen Betrieb möglichst ressourcenschonend und überwiegend passiv arbeiten. Die Diagnose soll das Netzwerk nicht selbst unnötig belasten.

## Das langfristige Ziel

Im Idealfall muss man sich nicht erst dann mit der Diagnose beschäftigen, wenn bereits etwas ausgefallen ist.

AZD soll über längere Zeit Daten sammeln und Veränderungen sichtbar machen, sodass man auch schleichende Probleme erkennen kann.

**Kurz gesagt: Ich möchte aus einem Zigbee-Netzwerk, das man bisher hauptsächlich beobachten und bei Problemen auf Verdacht verändern konnte, ein Netzwerk machen, dessen Verhalten man nachvollziehen und gezielt analysieren kann.**

Nicht noch mehr Daten um ihrer selbst willen, sondern Informationen, mit denen man tatsächlich etwas anfangen kann.

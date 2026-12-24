# ZeroStack-Fehlerkatalog

**Was:** Versionierter Datenkatalog mit Statuscodes, Fehlerbildern, Firmware-Ständen und Diagnosemustern aus `smlight-tech/zerostack` für die Coordinator-Diagnose von AZD. **Warum:** Die Coordinator-Diagnose soll diese Angaben als Nachschlagetabelle nutzen können.

**Quelle:** Commit `971a42381604240e07a7ca8123b6615f521d9df8` vom 2026-12-18.

## Dateien

| Datei | Inhalt |
| :--- | :--- |
| `zerostack-katalog.json` | Der Katalog |
| `zerostack-katalog.schema.json` | JSON-Schema (Draft 2020-12) |
| `source-manifest.json` | Quelldateien des Commits mit SHA-256 und Größe; jeder Quellenbeleg muss hierauf zeigen |
| `LICENSE`, `NOTICE` | Unverändert aus der Quelle (Apache-2.0) |
| `LIESMICH.md` | Diese Beschreibung |

Prüfung: `tests/data/test_zerostack_katalog.py`.

## Format

- `format_version` (SemVer) und `source` (Repo, Commit, Commit-Datum, Lizenz).
- `status_namespaces` und `status_codes`: Statuscodes je Namensraum. ID-Schema: `status.<namensraum>.0xNN`.
  - `zstack_general`, `zstack_aps`, `zstack_nwk`, `zstack_mac`: rohe Z-Stack-Werte aus ZNP. Sie teilen einen Wertebereich (`value_space: zstack`); ein Zahlenwert hat dort genau eine Bedeutung. AF- und ZDO-Antworten tragen Werte aus diesem Wertebereich; der Namensraum gibt die meldende Schicht an.
  - `zigbee_aps`: APS-Status nach Zigbee-Spezifikation (`value_space: zigbee_spec`), wie zigpy und zigbee-herdsman sie in Logtexte von ZHA und Zigbee2MQTT schreiben. **0xA7 aus solchen Logtexten ist APS_NO_ACK der Spezifikation und darf nicht als Z-Stack-Wert gezählt werden;** der Z-Stack-Wert für dasselbe Ereignis ist 0xB7. Die Zuordnung zur Spezifikation ist nicht aus der ZeroStack-Quelle belegt, sondern über `external_references` (zigpy, zigpy-znp, zigbee-herdsman; nur referenziert, nichts übernommen).
  - `ember`: EmberZNet, eigener Wertebereich.
  - `counting_note` und `value_space_notes` erklären Bezüge zwischen den Wertebereichen.
- `firmware`: Firmware-Familien, Versionen (`fw.zerostack.v1.0.x`, dazu die Bezeichnung „Release Zero“ ohne Versionszuordnung) und Änderungen je Version (`changes`, gültig ab `applies_from`). Benchmark-Vergleiche sind als solche bezeichnet.
- `fault_patterns`: Fehlerbilder aus `diagnosticsCatalog.json` mit Log-Mustern, Bezug zu Statuscodes und Heuristiken sowie `applicability` (Firmware und Beziehung: `affected_reported`, `resolved_reported`, `fix_announced`, `stack_scope`). Alle Anwendbarkeitsangaben sind Aussagen der Quelle (`basis: upstream_claim`), nicht geprüft.
- `heuristics`: Diagnosemuster des Log-Analyzers, alle mit `classification: heuristic`. Herkunft in `origin` (Datei, Marker wie `ruleId:"…"`, `id:"…"`, `kind:"…"`). Die Analyzer-Datei ist minimiert, Funktionsnamen sind daher nicht stabil. `integration_scope`: `planned_passive` (Kandidat für eine passive Auswertung, keine Zusage), `reference_only` oder `excluded_by_decision` (mit Begründung).
- Jeder Eintrag hat `title` und `explanation` auf Deutsch und Englisch sowie `sources`. Ein Quellenbeleg nennt `path`, `line` und `anchor`. Es gibt drei Arten von Ankern:
  - JSON-Pointer (beginnen mit `/`) in `diagnosticsCatalog.json`; `line` zeigt auf die Signatur bzw. das Feld darin.
  - Textanker: wörtlicher Ausschnitt, der in der genannten Zeile steht.
  - Bei der minimierten Analyzer-Datei zusätzlich `offset` (0-basierte Zeichenposition des Ankers).
- `azd_refs` enthält interne Bezugskennungen des Projekts (`Z-nnn`); für die Nutzung des Katalogs ohne Bedeutung.

## Umfang

- Nicht enthalten: Ursachen- und Leistungsangaben der Quelle (`siliconRootCause`, `zeroStackFix`, Benchmarks), die 69 Errata-Datensätze im Analyzer und die NV-Item-Tabellen. Sniffer-Regeln enthält die Quelle nicht.
- OTA-, Green-Power- und NVRAM-Restore-Regeln sowie der Datumsteil der Firmware-Erkennung sind nur als `excluded_by_decision` enthalten. `majorrel` 0 und der Typtext „zerostack“ sind als mögliche Hinweise für „ZeroStack vermutet“ erfasst.

## Aktualisierung bei neuem Quell-Commit

1. Commit festlegen, Dateien wie in `source-manifest.json` nach `tmp/zerostack/<commit>/sources/` laden und Hashes neu erfassen.
2. Unterschiede zu den bisherigen Quelldateien prüfen; Einträge, Zeilen, Anker und Offsets anpassen, neue Einträge mit eigenen DE/EN-Texten ergänzen.
3. `source` im Katalog und `source-manifest.json` ersetzen; `LICENSE` und `NOTICE` unverändert neu kopieren.
4. `format_version` erhöhen: Patch bei Inhaltsänderungen, Minor bei neuen optionalen Feldern, Major bei inkompatiblen Formatänderungen.
5. Test ausführen. Er prüft Schema, eindeutige IDs, Namensräume, DE/EN-Texte, Quellenbelege gegen das Manifest, Verweise, die ausgeschlossenen Einträge und die Lizenzdateien. Liegt der Quellstand lokal unter `tmp/`, prüft er auch Zeilen, Text- und Offset-Anker und löst JSON-Pointer auf.

## Lizenz

Die übernommenen Daten stammen aus `smlight-tech/zerostack` und stehen unter der Apache License 2.0 (`LICENSE`, `NOTICE`, Copyright (c) 2026 SMLIGHT). Hinweis nach Apache-2.0 § 4(b): Parameter und Log-Muster sind aus der Quelle abgeleitet und verändert (umstrukturiert, ausgewählt, umbenannt); die Erklärungstexte sind eigene Formulierungen. Wird der Katalog in ein Paket aufgenommen, ist `NOTICE` mitzuliefern. Die ZeroStack-Firmware selbst ist proprietär (`FIRMWARE_LICENSE.md` der Quelle); der Katalog enthält keine Firmware-Inhalte.

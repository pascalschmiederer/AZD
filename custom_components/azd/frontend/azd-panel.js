var D9=Object.create;var t7=Object.defineProperty;var F9=Object.getOwnPropertyDescriptor;var I9=Object.getOwnPropertyNames;var N9=Object.getPrototypeOf,Q9=Object.prototype.hasOwnProperty;var r7=H=>i=>{var e=H[i];if(e)return e();throw new Error("Module not found in bundle: "+i)};var C7=(H,i)=>()=>{try{return i||H((i={exports:{}}).exports,i),i.exports}catch(e){throw i=0,e}};var q9=(H,i,e,t)=>{if(i&&typeof i=="object"||typeof i=="function")for(let r of I9(i))!Q9.call(H,r)&&r!==e&&t7(H,r,{get:()=>i[r],enumerable:!(t=F9(i,r))||t.enumerable});return H};var i7=(H,i,e)=>(e=H!=null?D9(N9(H)):{},q9(i||!H||!H.__esModule?t7(e,"default",{value:H,enumerable:!0}):e,H));var b7=C7((qe,h6)=>{h6.exports={"action.back":"Zurück","action.cancel":"Abbrechen","action.close":"Schließen","action.dismiss":"Hinweis schließen","action.less":"weniger","action.menu":"Menü","action.more":"mehr","action.refresh":"Aktualisieren","action.reset":"Verwerfen","action.save":"Speichern","action.state.confirmed":"Bestätigt: Zigbee2MQTT hat die Aktion ausgeführt.","action.state.no_text":"ohne Begründung","action.state.pending":"Ausstehend: Das Batteriegerät hat nicht geantwortet, vermutlich schläft es. Die Änderung wirkt erst, wenn das Gerät sie bei seiner nächsten Aktivität annimmt; sonst das Gerät aufwecken (z. B. Taste drücken) und die Aktion wiederholen. Das ist kein Fehler.","action.state.rejected":"Abgelehnt von Zigbee2MQTT: {text}","action.state.running":"Läuft …","band.add_instance":"Lege unter Einstellungen → Instanzen eine Zigbee2MQTT-Instanz an.","band.collector.bad":"Sammler-Daten fehlerhaft","band.collector.ok":"Sammler liefert Daten","band.collector.unknown":"noch keine Sammler-Daten","band.collector.warn":"Sammler-Daten bleiben aus","band.devices":"Geräte","band.headline.bad":"Verbindungsproblem","band.headline.ok":"Erfassung läuft","band.headline.unknown":"Zustand noch nicht bekannt","band.headline.warn":"Erfassung eingeschränkt","band.instances_connected":"Instanzen verbunden","band.mqtt.bad":"MQTT getrennt","band.mqtt.ok":"MQTT verbunden","band.mqtt.unknown":"MQTT-Zustand unbekannt","band.mqtt.warn":"MQTT eingeschränkt","band.no_instances":"Keine Instanz eingerichtet","band.offline":"offline","band.rating.critical":"Kritisch","band.rating.warning":"Warnung","band.rating.watch":"Beobachten","band.routers":"Router","band.sentence":"{mqtt} · {z2m} · {collector}","band.z2m.bad":"Zigbee2MQTT offline","band.z2m.ok":"Zigbee2MQTT online","band.z2m.unknown":"Zigbee2MQTT-Zustand unbekannt","band.z2m.warn":"Zigbee2MQTT eingeschränkt","banner.collector.link":"Anleitung zur Installation","banner.collector.settings":"Zum Sammler in den Einstellungen","banner.collector.text":"erweiterte Messwerte fehlen, Geräteverwaltung funktioniert.","banner.collector.title":"Sammler nicht installiert","banner.collector_update.text":"installiert {installed}, mitgeliefert {bundle}. Die Aktualisierung sendet nichts an Geräte.","banner.collector_update.title":"Sammler-Aktualisierung verfügbar","banner.replay":"Replay – keine Live-Daten, Aktionen gesperrt.","bindings.col.cluster":"Cluster","bindings.col.source":"Quelle","bindings.col.target":"Ziel","bindings.endpoint":"Endpunkt {endpoint}","bindings.explain":"Aus dem Inventar von Zigbee2MQTT, ohne Funkabfrage. Ein Binding auf den Coordinator heißt: Das Gerät meldet an Zigbee2MQTT.","bindings.group":"Gruppe {name}","bindings.none":"Keine Bindings vorhanden.","bindings.orphaned":"verwaist","bindings.to_z2m":"Zigbee2MQTT (Coordinator)","bridge.availability":"Verfügbarkeitsprüfung","bridge.channel":"Funkkanal","bridge.coordinator":"Coordinator","bridge.coordinator_value":"{type}, Revision {revision}","bridge.log_level":"Log-Level von Zigbee2MQTT","bridge.log_level.debug":"Debug","bridge.log_level.error":"Fehler","bridge.log_level.info":"Info","bridge.log_level.warning":"Warnung","bridge.log_level_apply":"Übernehmen","bridge.log_level_help":"Angezeigt wird der von Zigbee2MQTT bestätigte Wert.","bridge.nav":"Geräteverwaltung","bridge.nav.devices":"{count} Geräte","bridge.nav.devices_offline":"{count} Geräte, {offline} offline","bridge.nav.groups":"{count} Gruppen","bridge.no_data":"Noch keine Daten von Zigbee2MQTT empfangen.","bridge.permit_join":"Anlernen","bridge.permit_join.closed":"geschlossen","bridge.permit_join.open":"offen","bridge.restart":"Zigbee2MQTT neu starten","bridge.restart_required":"Zigbee2MQTT meldet: Neustart erforderlich.","bridge.restart_text":"Zigbee2MQTT „{name}“ startet neu. Bis es wieder läuft, werden keine Zigbee-Nachrichten verarbeitet; Geräte sind kurz nicht steuerbar.","bridge.restart_title":"Zigbee2MQTT neu starten?","bridge.title":"Zigbee2MQTT","bridge.version":"Version","capability.ash_errors":"ASH-Fehler","capability.confirm_time":"Bestätigungszeit","capability.coordinator_reset":"Coordinator-Neustart","capability.frames":"Empfangene Funkrahmen","capability.hops":"Letzter Hop und Radius","capability.join_parent":"Parent beim Beitritt","capability.management":"Verwaltung von Zigbee2MQTT","capability.ncp_errors":"NCP-Fehler","capability.network_status":"Netzwerkzustand","capability.reason.adapter":"Adapter {adapter}","capability.reason.adapter_no_stream":"Adapter {adapter} bietet keinen Z-Stack-Bytestrom","capability.reason.addon_found":"Zigbee2MQTT-Add-on {slug} ({state}) erkannt; der Energiescan nutzt es, sobald es in AZD gewählt ist","capability.reason.attribute_output":"advanced.output ist „attribute“: keine Zustandsmeldung, deren Zeit messbar wäre","capability.reason.ember_ash":"Fehlerzähler der ASH-Schicht des Hosts","capability.reason.ember_confirm":"von ezspSendUnicast bis zu seinem messageSent","capability.reason.ember_frames":"EmberZNet-Rückmeldung eingehender Nachrichten (LQI und RSSI)","capability.reason.ember_join":"EmberZNet-Rückmeldung des Trust Centers beim Beitritt","capability.reason.ember_ncp":"schwere ASH-Fehler und EZSP-Neustartanforderungen","capability.reason.ember_network":"EmberZNet-Rückmeldung des Netzwerkzustands","capability.reason.ember_no_hops":"EmberZNet meldet keinen Last Hop und keinen Radius je Funkrahmen","capability.reason.ember_no_reset":"EmberZNet meldet keinen Neustart; Fehler der seriellen Verbindung zählen als ncp_errors","capability.reason.ember_no_unpi":"UNPI gibt es nur bei Z-Stack; EmberZNet meldet ash_errors","capability.reason.ember_only":"nur der EmberZNet-Adapter meldet das","capability.reason.ember_route":"EmberZNet-Rückmeldung der Route Records","capability.reason.ember_rssi":"EmberZNet lastHopRssi jedes Funkrahmens","capability.reason.ember_sent":"EmberZNet messageSent (SLStatus)","capability.reason.ember_stack":"EmberZNet-Rückmeldung des Stack-Zustands","capability.reason.ezsp_missing":"Ezsp von zigbee-herdsman hat kein {name}","capability.reason.firmware_hops":"die Firmware hängt Last Hop und Radius an","capability.reason.firmware_no_hops":"die Firmware hängt weder Last Hop noch Radius an","capability.reason.no_ash_counters":"die ASH-Schicht von zigbee-herdsman hat keine lesbaren Zähler","capability.reason.no_attempts":"nur der Z-Stack-Adapter meldet Sendeversuche","capability.reason.no_confirm":"nur der Z-Stack-Adapter meldet AF_DATA_CONFIRM (dataRequest nicht gefunden)","capability.reason.no_ezsp":"der EmberAdapter von zigbee-herdsman hat keine EZSP-Schicht","capability.reason.no_frame_source":"keine Quelle für empfangene Funkrahmen","capability.reason.no_frame_yet":"noch kein Funkrahmen empfangen","capability.reason.no_ncp_events":"EZSP- und ASH-Schicht von zigbee-herdsman senden keine Ereignisse","capability.reason.no_publish":"Zigbee2MQTT bietet kein Veröffentlichungsereignis und keine Gerätezuordnung","capability.reason.no_rssi":"der Coordinator meldet keinen RSSI je Funkrahmen","capability.reason.no_send_method":"die Sendemethode des Adapters wurde nicht gefunden","capability.reason.no_stream":"kein lesbarer Z-Stack-Bytestrom","capability.reason.no_supervisor":"kein Home Assistant Supervisor","capability.reason.no_z2m_addon":"kein Zigbee2MQTT-Add-on installiert","capability.reason.not_installed":"nicht eingerichtet","capability.reason.old_herdsman":"zigbee-herdsman bietet kein adapter.transport (vor 11.0.0)","capability.reason.report_to_state":"vom gemeldeten Funkrahmen bis zum veröffentlichten Gerätezustand","capability.reason.several_addons":"mehrere Zigbee2MQTT-Add-ons ({slugs}); die Zuordnung zu Instanzen folgt später","capability.reason.some_hops":"nur manche Funkrahmen tragen Last Hop und Radius","capability.reason.supervisor_not_ready":"Supervisor-Daten noch nicht bereit","capability.reason.unpi_dropped":"verworfene UNPI-Rahmen","capability.reason.z2m_messages":"Gerätemeldungen von Zigbee2MQTT (nur LQI)","capability.reason.zcl_sequence":"ZCL-Transaktionsnummern empfangener Funkrahmen","capability.reason.zs_needs_zstack":"nur ein Z-Stack-Coordinator kann gefragt werden","capability.reason.zs_no":"der Coordinator meldet kein MT_CAP_ZS","capability.reason.zs_table_rssi":"nur der letzte Funkrahmen je Gerät, aus der Gerätetabelle des Coordinators (ZeroStack, regelmäßig gelesen)","capability.reason.zs_unchecked":"noch nicht geprüft; die Prüfung startest du unter Einstellungen → System","capability.reason.zs_yes":"der Coordinator meldet MT_CAP_ZS","capability.reason.zstack_attempts":"Z-Stack-Sendeversuche","capability.reason.zstack_confirm":"Z-Stack AF_DATA_CONFIRM","capability.reason.zstack_join":"Z-Stack ZDO_TC_DEV_IND","capability.reason.zstack_reset":"Z-Stack SYS_RESET_IND","capability.reason.zstack_route":"Z-Stack-Meldungen der Quellrouten","capability.reason.zstack_stream":"Z-Stack-Bytestrom","capability.retries":"Wiederholungen","capability.round_trips":"Antwortzeiten","capability.route_records":"Route Records","capability.rssi":"Signalstärke (RSSI)","capability.send_status":"Sendestatus","capability.sequence":"Transaktionsnummern","capability.stack_status":"Stack-Zustand","capability.transport_errors":"Übertragungsfehler","capability.z2m_processing":"Verarbeitung in Zigbee2MQTT","capability.zerostack":"ZeroStack-Erweiterungen","caps.group.available":"Verfügbar","caps.group.missing":"Nicht verfügbar","caps.group.other_adapter":"Nur mit einem anderen Adapter (z. B. EmberZNet)","caps.group.partial":"Eingeschränkt oder noch unbekannt","caps.none":"Noch keine Fähigkeiten gemeldet.","caps.state.available":"verfügbar","caps.state.limited":"eingeschränkt","caps.state.other_adapter":"anderer Adapter","caps.state.unknown":"unbekannt","caps.state.unsupported":"nicht unterstützt","caps.title":"Fähigkeiten","chart.answers":"{n} Antworten","chart.col.answers":"Antworten","chart.col.state":"Zustand","chart.col.time":"Zeitabschnitt","chart.col.unanswered":"Unbeantwortet","chart.describe.keys":"Pfeiltasten zeigen die Werte je Zeitabschnitt","chart.describe.marks":"{outages} Abschnitte mit Ausfall, {gaps} nicht aufgezeichnet","chart.legend.few":"weniger als {min} Werte","chart.legend.gap":"Lücke in der Linie: keine Werte","chart.legend.not_recorded":"nicht aufgezeichnet","chart.legend.outage":"Ausfall (keine Antwort)","chart.median":"Median","chart.note":"Gemessen vom Sammler; je Punkt {width}. Median und p95 aus Dauerklassen (Genauigkeit: eine Klassenbreite).","chart.p95":"p95","chart.state.insufficient_data":"Zu wenig Werte ({n} von mindestens {min})","chart.state.no_data":"Keine Anfrage","chart.state.no_rtt":"Keine Antwortzeit gemessen","chart.state.not_recorded":"Nicht aufgezeichnet","chart.state.ok":"Werte vorhanden","chart.state.outage":"Ausfall: keine von {count} Anfragen beantwortet","chart.table":"Werte als Tabelle","chart.title":"Antwortzeiten","chart.unanswered":"{count} von {attempts} Anfragen unbeantwortet","chart.zoom_hint":"Zum Vergrößern einen Bereich mit der Maus markieren; Doppelklick setzt zurück.","chart.zoom_reset":"Zoom zurücksetzen","chart.zoomed":"Ausschnitt {from} – {to}","collector.batches_accepted":"Angenommene Pakete","collector.batches_bad_time":"Pakete mit unplausibler Zeit","collector.batches_late":"Verspätete Pakete","collector.batches_lost":"Verlorene Pakete","collector.batches_rejected":"Abgelehnte Pakete","collector.collector_dropped_events":"Vom Sammler verworfene Ereignisse","collector.events_accepted":"Angenommene Ereignisse","collector.events_bad_time":"Ereignisse mit unplausibler Zeit","collector.events_invalid":"Ungültige Ereignisse","collector.events_unknown_type":"Ereignisse unbekannter Art","collector.events_unresolved_device":"Ereignisse ohne zuordenbares Gerät","collector.internal_errors":"Interne Fehler bei der Verarbeitung","collector.last_rejection":"Letzter Ablehnungsgrund","collector.no_problems":"Keine verworfenen oder zweifelhaften Daten.","collector.observations_created":"Erzeugte Messwerte","collector.title":"Datenerfassung","collector_install.blocked.bundle_missing":"Diese AZD-Installation enthält keinen Sammler.","collector_install.blocked.external_js_disabled":"Zigbee2MQTT lässt keine externen Erweiterungen zu (advanced.enable_external_js: false). Einstellung in Zigbee2MQTT ändern und neu starten oder den Sammler von Hand installieren.","collector_install.blocked.no_connection":"Keine MQTT-Verbindung; Installation erst wieder möglich, wenn sie steht.","collector_install.blocked.other":"Installation aus AZD ist gerade nicht möglich.","collector_install.blocked.z2m_offline":"Zigbee2MQTT ist offline; Installation erst wieder möglich, wenn es online ist.","collector_install.blocked.z2m_too_old":"Zigbee2MQTT {version} ist zu alt; der Sammler braucht Zigbee2MQTT 2.x.","collector_install.blocked.z2m_unknown":"Zigbee2MQTT hat sich noch nicht gemeldet; Installation erst danach möglich.","collector_install.checksum":"Prüfsumme","collector_install.checksum_differs":"weicht vom mitgelieferten Sammler ab","collector_install.checksum_equal":"gleich dem mitgelieferten Sammler","collector_install.dialog.code":"Übertragen wird nur der mit AZD ausgelieferte Code (SHA-256 {sha}…), kein anderer.","collector_install.dialog.downgrade":"Ich will die installierte neuere Version {from} durch die ältere {version} ersetzen.","collector_install.dialog.downgrade_needed":"Zum Herunterstufen bitte ausdrücklich bestätigen.","collector_install.dialog.effect":"Wirkung: ändert nur Zigbee2MQTT, sendet nichts an Geräte. Der Sammler hört danach nur mit und meldet seine Beobachtungen an AZD.","collector_install.dialog.install_text":"AZD speichert den mitgelieferten Sammler {version} als Erweiterung azd_collector.cjs in Zigbee2MQTT „{name}“. Zigbee2MQTT lädt ihn sofort, ohne Neustart.","collector_install.dialog.install_title":"Sammler installieren?","collector_install.dialog.modified_lost":"Der installierte Sammler wurde von Hand geändert; diese Änderungen gehen verloren.","collector_install.dialog.other_copies":"Eine weitere Kopie ({names}) bleibt installiert und kann statt des neuen Sammlers laufen; vorher in Zigbee2MQTT entfernen.","collector_install.dialog.remove_text":"AZD entfernt azd_collector.cjs aus Zigbee2MQTT „{name}“. Danach fehlen erweiterte Messwerte; die Geräteverwaltung funktioniert weiter.","collector_install.dialog.remove_title":"Sammler entfernen?","collector_install.dialog.replace_needed":"Zum Ersetzen bitte ausdrücklich bestätigen.","collector_install.dialog.replace_unknown":"Ich will die installierte Version {from}, deren Reihenfolge AZD nicht bestimmen kann (sie kann neuer sein), durch {version} ersetzen.","collector_install.dialog.undo":"Entfernen jederzeit hier oder in der Zigbee2MQTT-Oberfläche unter „Erweiterungen“.","collector_install.dialog.update_text":"AZD ersetzt in Zigbee2MQTT „{name}“ den Sammler {from} durch den mitgelieferten Sammler {version}. Zigbee2MQTT stoppt die alte Kopie und lädt die neue ohne Neustart.","collector_install.dialog.update_title":"Sammler aktualisieren?","collector_install.downgrade":"Ältere Version {version} installieren","collector_install.failed.code_mismatch":"Fehlgeschlagen: Der in Zigbee2MQTT gespeicherte Code weicht vom mitgelieferten Sammler ab.","collector_install.failed.not_sent":"Fehlgeschlagen: nicht gesendet ({text}).","collector_install.failed.other":"Fehlgeschlagen.","collector_install.failed.z2m_rejected":"Fehlgeschlagen: Zigbee2MQTT meldet „{text}“.","collector_install.install":"Sammler installieren","collector_install.installed":"Installierte Version","collector_install.manual":"Installation von Hand","collector_install.no_bundle":"nicht enthalten","collector_install.no_report":"noch keine Meldung","collector_install.not_installed":"nicht installiert","collector_install.other_copies":"Weitere Kopie unter anderem Namen gefunden: {names}. Zigbee2MQTT lädt davon nur eine, womöglich die alte Kopie statt des AZD-Sammlers. AZD ändert sie nicht; bitte in der Zigbee2MQTT-Oberfläche unter „Erweiterungen“ entfernen.","collector_install.phase.confirmed":"Bestätigt: Sammler {version} ist installiert, bytegleich mit dem mitgelieferten und hat sich mit seinen Fähigkeiten gemeldet.","collector_install.phase.removed":"Bestätigt: Sammler aus Zigbee2MQTT entfernt.","collector_install.phase.sending":"Läuft: Zigbee2MQTT speichert und lädt den Sammler …","collector_install.phase.verifying":"Läuft: Zigbee2MQTT hat zugestimmt; warte auf die erste Meldung des Sammlers {version} …","collector_install.phase.verifying_remove":"Läuft: Zigbee2MQTT hat zugestimmt; warte auf die aktualisierte Liste der Erweiterungen …","collector_install.reinstall":"{version} neu installieren","collector_install.remove":"Sammler entfernen","collector_install.running":"Gemeldete Version","collector_install.sha":"SHA-256 {sha}…","collector_install.shipped":"Mitgelieferte Version","collector_install.state":"Zustand","collector_install.state.bundle_missing":"kein Sammler mitgeliefert","collector_install.state.current":"aktuell","collector_install.state.modified":"weicht vom mitgelieferten Sammler ab","collector_install.state.newer_installed":"neuere Version installiert","collector_install.state.not_installed":"nicht installiert","collector_install.state.unknown":"unbekannt","collector_install.state.unknown_version":"Version nicht erkennbar","collector_install.state.update_available":"Aktualisierung verfügbar","collector_install.timeout.collector_silent":"Zeitüberschreitung: Zigbee2MQTT hat den Sammler gespeichert, er hat sich aber nicht mit Version {version} gemeldet. Das Log von Zigbee2MQTT nennt den Grund.","collector_install.timeout.no_extension_list":"Zeitüberschreitung: Zigbee2MQTT hat die Liste der Erweiterungen nicht veröffentlicht; ob die Änderung angekommen ist, ist offen.","collector_install.timeout.not_listed":"Zeitüberschreitung: Zigbee2MQTT hat zugestimmt, führt den Sammler aber nicht in seiner Liste der Erweiterungen. Das Log von Zigbee2MQTT nennt den Grund.","collector_install.timeout.other":"Zeitüberschreitung.","collector_install.timeout.still_listed":"Zeitüberschreitung: Zigbee2MQTT hat zugestimmt, führt den Sammler aber weiter in seiner Liste der Erweiterungen.","collector_install.timeout.z2m_no_answer":"Zeitüberschreitung: Zigbee2MQTT hat nicht geantwortet. Häufige Ursache: externe Erweiterungen sind abgeschaltet (advanced.enable_external_js).","collector_install.title":"Sammler in Zigbee2MQTT","collector_install.unknown":"unbekannt (Zigbee2MQTT meldet keine Erweiterungen)","collector_install.update":"Auf {version} aktualisieren","collector_install.update_short":"Aktualisieren","collector_install.version_unknown":"nicht erkennbar","coord.channel":"Kanal","coord.check.at":"Geprüft {time}","coord.check.confirm.text":"Zigbee2MQTT fragt den Coordinator nach seiner Routertabelle. Das dauert etwa 45 s und belegt in der Zeit den Funk; es wird nichts verändert.","coord.check.confirm.title":"Fehlende Router prüfen?","coord.check.healthy":"Alle Router sind in der Tabelle des Coordinators.","coord.check.help":"Zigbee2MQTT vergleicht die bekannten Router mit den Tabellen des Coordinators. Ein fehlender Router kann über Nachbarn trotzdem erreichbar sein. Die Prüfung dauert etwa 45 s.","coord.check.missing":"Fehlende Router in der Tabelle des Coordinators: {count}","coord.check.never":"Noch nicht geprüft.","coord.check.progress":"Läuft: {done} von etwa {total} s","coord.check.read_failed":"Konnte nicht gelesen werden.","coord.check.start":"Erneut prüfen","coord.check.timeout":"Zeitüberschreitung: Der Coordinator hat nicht rechtzeitig geantwortet.","coord.check.title":"Fehlende Router laut Coordinator","coord.check.unavailable":"Abgebrochen: Zigbee2MQTT war während der Prüfung nicht mehr erreichbar.","coord.check.waiting":"Wartet auf den Funk …","coord.check_now":"Jetzt prüfen","coord.checking":"Wird geprüft …","coord.connection.serial":"seriell","coord.connection.tcp":"TCP","coord.extended_pan_id":"Extended PAN ID","coord.firmware":"Firmware","coord.flags":"Hinweise zum ganzen Netz","coord.flags.none":"Keine Hinweise zum ganzen Netz.","coord.flags.values":"Verarbeitung in Zigbee2MQTT p95 {z2m} · Verzögerung der Ereignisschleife p99 {lag} (geschätzt) · MQTT-Laufzeit p95 {mqtt} (geschätzt)","coord.health.help":"Nur mit Schreibrecht sichtbar. „Veraltet“: Zigbee2MQTT hat den Zustand länger nicht erneuert.","coord.health.load":"Last","coord.health.memory":"Speicher","coord.health.mqtt":"MQTT","coord.health.none":"Zigbee2MQTT hat noch keinen Zustand (bridge/health) gesendet.","coord.health.queued":"{count} in der Warteschlange","coord.health.received":"Empfangen","coord.health.stale":"veraltet","coord.health.title":"Zustand von Zigbee2MQTT","coord.health.uptime":"Laufzeit","coord.health_check":"Erreichbarkeit von Zigbee2MQTT","coord.health_check.help":"„Jetzt prüfen“ fragt Zigbee2MQTT, ob es antwortet. Kommt in der Frist keine Antwort, gilt es als nicht erreichbar. Es wird nichts verändert.","coord.health_check.reachable":"Antwortet ({ms})","coord.health_check.unreachable":"Keine Antwort innerhalb von {seconds} s: nicht erreichbar","coord.host.binary.connectivity.off":"getrennt","coord.host.binary.connectivity.on":"verbunden","coord.host.binary.off":"aus","coord.host.binary.on":"an","coord.host.help":"Diagnosewerte aus den zugeordneten Home-Assistant-Entitäten, nur lesend. Schalter werden nie angeboten.","coord.host.no_value":"nicht verfügbar","coord.host.not_configured":"Kein Coordinator-Gerät zugeordnet. In Home Assistant unter Einstellungen → Geräte & Dienste → Advanced Zigbee Diagnostics → Konfigurieren das Gerät des Coordinator-Boards wählen; AZD schlägt dann dessen Diagnose-Entitäten vor.","coord.host.origin":"aus {name}","coord.host.role.board_temperature":"Board-Temperatur","coord.host.role.connection_mode":"Verbindungsmodus","coord.host.role.firmware":"Firmware","coord.host.role.firmware_update":"Firmware-Update","coord.host.role.uptime":"Laufzeit","coord.host.title":"Coordinator-Board (Home Assistant)","coord.host.unavailable":"Die zugeordneten Entitäten konnten nicht gelesen werden.","coord.host.up_to_date":"aktuell ({installed})","coord.host.update_available":"Update verfügbar: {installed} → {latest}","coord.ieee":"IEEE-Adresse","coord.incident.devices":"{count} Gerät(e) betroffen","coord.incident.since":"seit {time}","coord.incidents":"Aktuelle Störung","coord.incidents.help":"Während einer Störung der Infrastruktur werden Geräte nicht schlechter bewertet; es entsteht ein Ereignis statt vieler Geräteereignisse.","coord.mode":"Betriebsmodus","coord.no_info":"bridge/info noch nicht empfangen","coord.pan_id":"PAN ID","coord.path.help":"Typische und schlechteste Dauer je Abschnitt der letzten {minutes} min (p50 und p95).","coord.path.title":"Weg von Funk bis Home Assistant","coord.provenance.estimated":"geschätzt","coord.provenance.measured":"gemessen","coord.provenance.not_measured":"nicht gemessen","coord.reason.capture_disturbed":"Erfassung gestört","coord.reason.coordinator_unresponsive":"Sendungen schlagen fehl","coord.reason.no_frames":"noch kein Funkverkehr beobachtet","coord.reason.z2m_offline":"Zigbee2MQTT offline","coord.received":"bridge/info empfangen {time}","coord.segment.azd":"AZD","coord.segment.coordinator_queue":"Warteschlange Coordinator","coord.segment.ha":"Home Assistant","coord.segment.mqtt":"MQTT","coord.segment.radio":"Funk","coord.segment.reason.mqtt_disconnected":"MQTT getrennt","coord.segment.reason.z2m_offline":"Zigbee2MQTT offline","coord.segment.state.disturbed":"gestört","coord.segment.state.no_data":"keine Messwerte","coord.segment.state.not_measured":"wird nicht gemessen","coord.segment.state.ok":"in Ordnung","coord.segment.values":"{p50} typisch · {p95} schlechteste","coord.segment.z2m":"Zigbee2MQTT","coord.state.ok":"Funkverkehr aktiv","coord.state.unknown":"Unbekannt","coord.state.unresponsive":"Reagiert nicht","coord.stop.flags":"{count} Hinweis(e) zum ganzen Netz","coord.stop.ok":"Alles in Ordnung","coord.stop.unknown":"Noch keine Eigendiagnose","coord.title":"Coordinator und Netz","coord.type":"Typ","coord.unknown":"unbekannt","coord.versions":"Versionen","coord.versions.value":"Zigbee2MQTT {z2m} · herdsman {herdsman}","coord.zerostack":"ZeroStack","coord.zerostack.confirmed":"bestätigt","coord.zerostack.none":"nicht erkannt","coord.zerostack.not_zerostack":"kein ZeroStack (geprüft)","coord.zerostack.suspected":"vermutet","device.addresses.none":"Keine Adresswechsel vom Sammler beobachtet.","device.addresses.open":"seit {from}","device.addresses.range":"{from} bis {to}","device.addresses.title":"Netzwerkadressen","device.availability.offline":"Offline","device.availability.online":"Online","device.availability.unknown":"Unbekannt","device.back_to_list":"Zur Geräteliste","device.bindings.controlled_by":"Gesteuert von","device.bindings.controls":"Steuert","device.bindings.explain":"Nur Anzeige; Bindings ändern folgt später.","device.bindings.none":"Keine.","device.bindings.reports_to_z2m":"Meldet an Zigbee2MQTT","device.bindings.title":"Bindings, Reporting und Endpunkte","device.chip.area":"Bereich: {value}","device.chip.battery_low":"Batterie schwach","device.chip.disabled":"In Zigbee2MQTT deaktiviert","device.chip.not_in_inventory":"Nicht im Zigbee2MQTT-Inventar","device.chip.power":"Strom: {value}","device.chip.unsupported":"Nicht unterstützt","device.coordinator_hint":"Der Coordinator wird nicht wie ein Gerät bewertet. Seinen Zustand, die Verbindung zu Home Assistant und die Antwortzeiten zeigt die Diagnose „Coordinator bis HA“.","device.coordinator_link":"Zur Diagnose „Coordinator bis HA“","device.details.title":"Gerätedetails","device.endpoints.input":"Eingang","device.endpoints.output":"Ausgang","device.endpoints.title":"Endpunkte und Cluster","device.field.area":"Bereich","device.field.description":"Beschreibung","device.field.disabled":"Deaktiviert","device.field.firmware":"Firmware","device.field.ieee":"IEEE-Adresse","device.field.interview_state":"Interview","device.field.manufacturer":"Hersteller (Gerät)","device.field.model":"Modell","device.field.model_id":"Modellkennung","device.field.name":"Name","device.field.nwk":"Netzwerkadresse","device.field.power_source":"Stromquelle","device.field.supported":"Unterstützt","device.field.type":"Gerätetyp","device.field.vendor":"Hersteller","device.groups.none":"In keiner Gruppe.","device.groups.title":"Gruppen","device.interview.FAILED":"fehlgeschlagen","device.interview.IN_PROGRESS":"läuft","device.interview.PENDING":"ausstehend","device.interview.SUCCESSFUL":"erfolgreich","device.last_seen_title":"{time} · Quelle: {source}","device.last_seen_title_unknown":"{time} · Quelle unbekannt","device.not_found":"Dieses Gerät ist nicht bekannt.","device.nwk_value":"{hex} ({dec})","device.offline_notice":"Zigbee2MQTT meldet dieses Gerät als offline.","device.power.battery":"Batterie","device.power.dc":"Gleichstrom","device.power.emergency":"Netzstrom mit Notstrom","device.power.mains":"Netzstrom","device.power.mains3":"Netzstrom (3 Phasen)","device.power.unknown":"unbekannt","device.reportings.attribute":"Attribut","device.reportings.change":"Änderung","device.reportings.max":"Höchstens alle","device.reportings.min":"Frühestens nach","device.reportings.raw":"{value} (Rohwert)","device.reportings.title":"Reporting-Konfiguration","device.since":"seit {time}","device.tab.diagnosis":"Diagnose","device.tab.manage":"Verwaltung","device.tabs":"Bereiche des Geräts","device.type.Coordinator":"Coordinator","device.type.EndDevice":"Endgerät","device.type.Router":"Router","device.unnamed":"Ohne Namen ({ieee})","devices.col.area":"Bereich","devices.col.availability":"Verfügbarkeit","devices.col.diagnosis":"Diagnose","devices.col.instance":"Instanz","devices.col.last_seen":"Zuletzt gesehen","devices.col.linkquality":"Signal (LQI)","devices.col.name":"Name","devices.col.type":"Typ","devices.columns":"Spalten","devices.columns_legend":"Zusätzliche Spalten der Geräteliste","devices.count":"{shown} von {total} Geräten","devices.filter.area":"Bereich filtern","devices.filter.area_all":"Alle Bereiche","devices.filter.area_none":"Ohne Bereich","devices.filter.availability":"Verfügbarkeit filtern","devices.filter.availability_all":"Alle Zustände","devices.filter.diagnosis":"Diagnose filtern","devices.filter.diagnosis_all":"Jede Bewertung","devices.filter.sort":"Sortierung","devices.filter.type":"Typ filtern","devices.filter.type_all":"Alle Typen","devices.no_instances":"Keine Instanz eingerichtet.","devices.no_match":"Kein Gerät passt zu Suche und Filtern.","devices.none":"Noch keine Geräte bekannt.","devices.reset_filters":"Suche und Filter zurücksetzen","devices.search":"Suche nach Name, Modell, Hersteller","devices.search_clear":"Suche leeren","devices.sort_asc":"Aufsteigend sortiert, umkehren","devices.sort_asc_short":"Aufsteigend ↑","devices.sort_by":"Sortieren: {field}","devices.sort_desc":"Absteigend sortiert, umkehren","devices.sort_desc_short":"Absteigend ↓","devices.tab.bindings":"Bindings","devices.tab.groups":"Gruppen","devices.tab.list":"Geräte","devices.tabs":"Geräteansichten","diag.aspect.answers":"Antworten","diag.aspect.held_back":"Verzögerung in Zigbee2MQTT","diag.aspect.losing_reports":"Verlorene Meldungen","diag.aspect.missing_reports":"Ausbleibende Meldungen","diag.aspect.signal":"Signal","diag.assign.category_buttons":"es Tasten hat","diag.assign.category_climate":"es Temperatur oder Feuchte misst","diag.assign.category_heating":"es heizt (Thermostat)","diag.assign.category_lighting":"es eine Lampe ist","diag.assign.category_motion":"es Bewegung meldet","diag.assign.category_open_close":"es Öffnen und Schließen meldet","diag.assign.category_switched_metering":"es schaltet und Strom misst","diag.assign.coordinator":"es der Coordinator ist","diag.assign.dedicated_router":"es ein reiner Router ist","diag.assign.end_device_battery":"es ein Batterie-Endgerät ist","diag.assign.end_device_mains":"es ein Endgerät mit Netzstrom ist","diag.assign.mains_type_unknown":"es Netzstrom hat, der Typ aber unbekannt ist","diag.assign.no_inventory":"Zigbee2MQTT das Gerät nicht kennt","diag.assign.power_source_unknown":"die Stromquelle unbekannt ist","diag.assign.router_unclassified":"es ein Router ohne eindeutige Kategorie ist","diag.category.critical":"Kritisch","diag.category.insufficient":"Zu wenig Daten","diag.category.ok":"Unauffällig","diag.category.warning":"Warnung","diag.category.watch":"Beobachten","diag.code.address_changes":"Adresse gewechselt","diag.code.behind_weak_relay":"Hinter schwachem Relais","diag.code.dup_repeats":"Doppelte Meldungen","diag.code.failing":"Antwortet nicht","diag.code.far":"Weiter Weg","diag.code.held_back":"Zigbee2MQTT verzögert","diag.code.insufficient_data":"Zu wenig Messwerte","diag.code.losing_reports":"Verliert Meldungen","diag.code.low_availability":"Selten erreichbar","diag.code.missing_reports":"Meldet sich nicht","diag.code.offline":"Offline","diag.code.pairing_failed":"Kopplung gescheitert","diag.code.path_varies":"Wechselnder Weg","diag.code.rejoins":"Neu beigetreten","diag.code.route_flapping":"Route pendelt","diag.code.route_search":"Routensuche","diag.code.route_unstable":"Route wechselt häufig","diag.code.settling":"Zu wenig Daten seit Neustart","diag.code.silent_router":"Router ohne Nachrichten","diag.code.slow":"Antwortet langsam","diag.code.slow_route":"Langsames Relais auf dem Weg","diag.code.unreliable":"Unzuverlässig","diag.code.watch":"Gelegentlich verzögert","diag.code.weak_signal":"Schwaches Signal","diag.count":"{shown} von {total} Geräten","diag.coupled":"Folgt der Grenze „{field}“.","diag.device_more":"Diagnose und Einstellungen","diag.device_title":"Diagnose","diag.editor.assign":"Zuweisen","diag.editor.assign_device":"Gerät diesem Profil zuweisen","diag.editor.assign_failed":"Zuweisung fehlgeschlagen","diag.editor.devices":"Geräte: {count}","diag.editor.global":"Globale Werte","diag.editor.global_help":"Gelten für alle Instanzen, sofern Instanz, Profil oder Gerät nichts anderes setzen.","diag.editor.instance":"Werte dieser Instanz","diag.editor.instance_help":"Gelten für alle Geräte dieser Instanz, sofern Profil oder Gerät nichts anderes setzen.","diag.editor.level":"Bearbeiten","diag.editor.more_devices":"und {count} weitere","diag.error_class.busy":"Coordinator ausgelastet","diag.error_class.coordinator_timeout":"Zeitüberschreitung im Coordinator","diag.error_class.expired":"abgelaufen (schlafendes Gerät)","diag.error_class.no_ack":"keine Bestätigung","diag.error_class.no_route":"keine Route","diag.error_class.other":"sonstiger Fehler","diag.error_help":"Häufigste Fehlerart: {classes}.","diag.excluded":"Ausgeschlossen (Messwerte bleiben sichtbar): {codes}","diag.exclusions.inherit":"Liste der übergeordneten Ebene verwenden","diag.exclusions.inherited":"Geerbt: {list} ({source}).","diag.exclusions.note":"Ein Ausschluss entfernt nur die Warnung; die Messwerte bleiben sichtbar.","diag.exclusions.own":"Eigene Auswahl (auch eine leere Auswahl ist eigene Auswahl).","diag.fgroup.availability":"Verfügbarkeit","diag.fgroup.checks":"Prüfungen","diag.fgroup.exclusions":"Ausgeschlossene Warnungen","diag.fgroup.hops":"Hops","diag.fgroup.loss":"Unbeantwortet und verloren","diag.fgroup.rejoins":"Netzbeitritte","diag.fgroup.report_interval":"Meldeintervall","diag.fgroup.response_time":"Antwortzeit","diag.fgroup.retries":"Wiederholungen","diag.fgroup.routing":"Routing","diag.fgroup.samples":"Mindestmenge","diag.fgroup.signal":"Signal","diag.field.availability_check":"Verfügbarkeit von Zigbee2MQTT auswerten","diag.field.background":"Hintergrundprüfungen","diag.field.failed_pct":"Unzuverlässig ab unbeantwortet","diag.field.failing_pct":"Antwortet nicht ab unbeantwortet","diag.field.link_retry_pct":"Coordinator-Wiederholungen ab","diag.field.lost_pct":"Verlorene Meldungen ab","diag.field.max_hops":"Weiter Weg ab Hops","diag.field.min_availability_pct":"Mindestanteil mit Lebenszeichen","diag.field.min_lqi":"Schwaches Signal unter LQI","diag.field.min_rssi":"Schwaches Signal bis RSSI","diag.field.min_samples":"Mindestzahl Messwerte","diag.field.rejoins":"Netzbeitritte ab","diag.field.report_interval_min":"Erwartetes Meldeintervall","diag.field.response_ms":"Antwortgrenze Median","diag.field.response_p95_ms":"Antwortgrenze p95","diag.field.retry_pct":"Wiederholungen ab","diag.field.route_changes":"Routenwechsel ab","diag.field.watch_ms":"Beobachten ab Median","diag.field.watch_p95_ms":"Beobachten ab p95","diag.filter_clear":"Alle Geräte zeigen","diag.filtered":"Gefiltert: {category}.","diag.findings":"{count} gescheiterte Kopplung(en)","diag.group.attention":"Handlungsbedarf","diag.group.insufficient":"Zu wenig Daten","diag.group.ok":"Unauffällig","diag.group.watch":"Beobachten","diag.inherit_option":"Erben","diag.inherits":"Leer: erbt {value} ({source}).","diag.inherits_unknown":"Leer: erbt den Wert der übergeordneten Ebene.","diag.key.failing":"{failed} von {attempts} unbeantwortet","diag.key.far":"{typical}","diag.key.insufficient_data":"{n} von {min} Messwerten","diag.key.losing_reports":"{missed} Meldungen fehlen","diag.key.missing_reports":"Lebenszeichen {last}","diag.key.offline":"Lebenszeichen {since}","diag.key.route_unstable":"{per_hour} Wechsel/h","diag.key.settling":"noch {remaining}","diag.key.slow":"Median {p50}","diag.key.slow_route":"{relay}","diag.key.unreliable":"{failed} von {attempts} unbeantwortet, Wiederholungen {retry}","diag.key.watch":"Median {p50}","diag.key.weak_signal":"LQI {lqi}","diag.load_failed":"Die Bewertung konnte nicht geladen werden.","diag.more":"{count} weitere anzeigen","diag.no_devices":"Keine Geräte bewertet.","diag.no_match":"Kein Gerät passt zur Suche.","diag.not_measured":"nicht gemessen","diag.not_rated":"Für dieses Gerät liegt keine Bewertung vor.","diag.ok_row":"Keine Auffälligkeiten","diag.ok_sentence":"Keine Auffälligkeiten: {n} Messwerte im Zeitraum, alle innerhalb der Grenzen des Profils.","diag.ok_show":"{count} unauffällige Geräte anzeigen","diag.open_device":"Gerät öffnen","diag.own_value":"Eigener Wert; ohne ihn gilt {parent}.","diag.period":"Zeitraum: {period}","diag.persistent":"Anhaltend seit {duration}.","diag.profile.climate_sensor":"Temperatursensor","diag.profile.create":"Neues Profil","diag.profile.create_confirm":"Anlegen","diag.profile.create_failed":"Profil nicht angelegt","diag.profile.create_text":"Ein neues Profil erbt alle Werte, bis eigene gesetzt sind.","diag.profile.delete":"Profil löschen","diag.profile.delete_text":"„{name}“ wird gelöscht. Seine Geräte ({count}) nutzen danach die globalen und Instanzwerte; ihre eigenen Werte bleiben.","diag.profile.delete_title":"Profil löschen?","diag.profile.deleted":"Profil gelöscht.","diag.profile.deleted_note":"Profil gelöscht; seine Geräte ({count}) nutzen jetzt die globalen und Instanzwerte.","diag.profile.door_window":"Fensterkontakt","diag.profile.fallback_battery":"Rückfall: Batterie-Endgerät","diag.profile.fallback_mains":"Rückfall: Netzstrom-Endgerät","diag.profile.fallback_router":"Rückfall: Router","diag.profile.kind.fallback":"Rückfallprofil","diag.profile.kind.own":"eigenes Profil","diag.profile.kind.standard":"Standardprofil","diag.profile.kind_help.fallback":"Rückfallprofil für Geräte ohne passendes Merkmal; eigene Werte sind möglich, löschen lässt es sich nicht.","diag.profile.kind_help.own":"Eigenes Profil. Nach dem Löschen nutzen seine Geräte die globalen und Instanzwerte; ihre eigenen Werte bleiben.","diag.profile.kind_help.standard":"Eingebautes Standardprofil: eigene Werte überschreiben seine eingebauten Werte; „Zurücksetzen“ entfernt sie wieder, löschen lässt es sich nicht.","diag.profile.light":"Lampe","diag.profile.motion":"Bewegungsmelder","diag.profile.name":"Name","diag.profile.name_builtin":"Eigener Name (leer: Standardname)","diag.profile.name_required":"Bitte einen Namen eingeben.","diag.profile.none":"kein Profil","diag.profile.plug":"Steckdose","diag.profile.remote":"Fernbedienung","diag.profile.router":"Router","diag.profile.thermostat":"Heizkörperthermostat","diag.rated_by.auto":"Bewertet nach Profil „{profile}“ (automatisch zugeordnet).","diag.rated_by.manual":"Bewertet nach Profil „{profile}“ (von Hand zugeordnet).","diag.rated_by.none":"Bewertet ohne Profil (globale und Instanzwerte).","diag.reason.address_changes":"Laut Zigbee2MQTT {count}-mal die Netzwerkadresse gewechselt.","diag.reason.behind_weak_relay":"Hinter schwachem Relais: {relay} empfängt schwach (LQI im Mittel {lqi}).","diag.reason.dup_repeats":"{count} doppelte Meldungsnummern; Grenze {limit}.","diag.reason.failing":"Antwortet nicht: {failed} von {attempts} Anfragen unbeantwortet ({pct}); Grenze {limit} ab {min} Anfragen.","diag.reason.far":"Weiter Weg: typisch {typical} (Mittel {mean}) bei {n} Werten; Grenze {limit}.","diag.reason.held_back":"Zigbee2MQTT hält Meldungen zurück: Verarbeitungszeit Median {p50} bei {n} Meldungen; Grenze {limit}. Ursache auf Seite von Zigbee2MQTT.","diag.reason.insufficient_data":"Zu wenig Messwerte für eine Bewertung: {n} von mindestens {min}.","diag.reason.losing_reports":"Verliert Meldungen: {missed} Meldungen fehlen ({pct}); Grenze {limit}.","diag.reason.low_availability":"Selten erreichbar: Lebenszeichen in {share} der Intervalle ({with} von {recorded}); Grenze {limit}.","diag.reason.missing_reports":"Meldet sich nicht: letztes Lebenszeichen {last}, erwartet spätestens alle {interval}.","diag.reason.offline":"Zigbee2MQTT meldet das Gerät als offline, letztes Lebenszeichen {since}.","diag.reason.offline_unknown":"Zigbee2MQTT meldet das Gerät als offline; seit wann, ist unbekannt.","diag.reason.other":"Befund {code}.","diag.reason.pairing_failed":"Kopplung vermutlich gescheitert (Schlüsselaustausch): Austritt {after} nach dem Beitritt.","diag.reason.path_varies":"Weg wechselt: kein letzter Hop trägt die meisten Rahmen (höchster Anteil {share} von {frames} Rahmen über {hops} letzte Hops).","diag.reason.rejoins":"Laut Zigbee2MQTT bis zu {count}-mal in einer gleitenden Stunde neu beigetreten ({total} im Zeitraum); Grenze {limit} je Stunde.","diag.reason.route_flapping":"Route pendelt: {changes} Wechsel innerhalb von {window} (Hinweis ab {limit}).","diag.reason.route_search":"{count} lange Bestätigungen durch Routensuche (ab {limit}); sie zählen nicht als langsame Antwort.","diag.reason.route_unstable":"Route wechselt häufig: bis zu {per_hour} Wechsel in einer gleitenden Stunde ({changes} im Zeitraum); Grenze {limit} je Stunde.","diag.reason.settling":"Zu wenig Daten seit dem Neustart: noch {remaining}, {n} von {min} Messwerten.","diag.reason.silent_router":"Router ohne Nachrichten laut der letzten Zustandsmeldung von Zigbee2MQTT.","diag.reason.slow":"Antwortet langsam: Median {p50}, p95 {p95} bei {n} Antworten; Grenze {limit} bzw. {limit95}.","diag.reason.slow_route":"Langsames Relais auf dem Weg: {relay} ist auffällig ({flags}).","diag.reason.unreliable":"Unzuverlässig: {failed} von {attempts} Anfragen unbeantwortet ({pct}), Wiederholungen {retry}; Grenzen {limit} bzw. {limit_retry}.","diag.reason.watch":"Antwortet gelegentlich verzögert: Median {p50}, p95 {p95} bei {n} Antworten; Grenze zum Beobachten {limit} bzw. {limit95}.","diag.reason.weak_signal":"Schwaches Signal: LQI im Mittel {lqi}, RSSI {rssi}; Grenze LQI {limit} bzw. RSSI {limit_rssi}.","diag.reason.weak_signal_reliable":"Schwaches Signal (LQI im Mittel {lqi}, RSSI {rssi}), überträgt aber zuverlässig; nur ein Hinweis.","diag.recommendation.interference_or_distance":"Gutes Signal, aber viele Wiederholungen: vermutlich Störungen oder Entfernung. Abstand zu WLAN-Routern und Metall prüfen oder einen Router näher platzieren.","diag.restart":"Neustart {time} ({cause})","diag.restart.collector_restarted":"Sammler","diag.restart.coordinator_reset":"Coordinator","diag.restart.z2m_online":"Zigbee2MQTT","diag.search":"Gerät suchen","diag.settings.assign_reason":"Automatische Zuordnung: {profile}, weil {reason}.","diag.settings.not_found":"Diese Einstellungen gibt es nicht (mehr).","diag.settings.profile":"Profil","diag.settings.profile_auto":"Automatisch ({profile})","diag.settings.profile_none":"Kein Profil (globale und Instanzwerte)","diag.settings.read_only":"Nur lesend: Ändern dürfen Administratoren bzw. Konten mit Schreibrecht.","diag.settings.reset":"Zurücksetzen","diag.settings.reset_done":"Zurückgesetzt.","diag.settings.reset_text":"Alle eigenen Werte dieser Ebene werden entfernt; danach gilt wieder, was sie erbt.","diag.settings.reset_title":"Eigene Werte zurücksetzen?","diag.settings.save":"Speichern","diag.settings.saved":"Gespeichert; die Bewertung gilt sofort.","diag.settings.title":"Diagnoseeinstellungen","diag.short":"Bisher nur kurz ({duration}).","diag.source.default":"Standard","diag.source.device":"Gerät","diag.source.global":"global","diag.source.instance":"Instanz","diag.source.profile":"Profil","diag.source.standard_profile":"Standardprofil","diag.stop.coordinator":"Coordinator bis HA","diag.stop.devices":"Geräte","diag.stop.devices.line":"{attention} mit Handlungsbedarf · {watch} beobachten","diag.stop.routers":"Relais/Router","diag.stop.routers.line":"{routers} mit Verkehr · {bottlenecks} Engpässe","diag.stops":"Stopps der Diagnose","diag.suggest.applied":"Vorschlag übernommen.","diag.suggest.apply":"Vorschlag übernehmen","diag.suggest.basis":"Grundlage: {n} Antworten von {from} bis {to}, beobachtet Median {p50}, p95 {p95}.","diag.suggest.state.insufficient_data":"Noch kein Vorschlag: dafür sind mindestens 100 beantwortete Anfragen nötig.","diag.suggest.state.insufficient_history":"Noch kein Vorschlag: dafür sind mindestens 7 Tage Verlauf nötig.","diag.suggest.state.none":"Für diese Ebene gibt es keinen Vorschlag.","diag.suggest.state.out_of_range":"Kein Vorschlag: die beobachteten Werte liegen außerhalb des Messbereichs.","diag.suggest.state.suggested":"AZD schlägt Antwortgrenzen vor, die dem beobachteten Verhalten entsprechen.","diag.suggest.state.unreliable":"Kein Vorschlag: zu viele Anfragen blieben unbeantwortet.","diag.suggest.state.within_limits":"Kein Vorschlag nötig: das Verhalten liegt innerhalb der Grenzen.","diag.suggest.title":"Vorschlag aus dem Verlauf","diag.suggest.values":"Vorschlag: Antwortgrenze Median {p50}, p95 {p95}.","diag.suspected":"(Vermutung)","diag.unit.count":"Anzahl","diag.unit.per_hour":"je Stunde","diag.unknown_time":"unbekannt","diag.unrated.debounced":"nicht bewertet (Gerät mit debounce)","diag.unrated.no_sign_of_life":"kein Lebenszeichen bekannt","diag.unrated.not_measured":"nicht gemessen","diag.unrated.not_supported":"nicht unterstützt","diag.unrated.only_not_device_failures":"nur Fehler außerhalb des Geräts","diag.unrated.signal_unrated":"nicht bewertet (keine Signalwerte)","diag.unrated_item":"{aspect}: {reason}","diag.value.none":"keine","diag.value.off":"aus","diag.value.on":"an","diag.value.unset":"nicht gesetzt (wird nicht bewertet)","diag.verdict.attention":"Handlungsbedarf","diag.verdict.line":"{critical} kritisch · {warning} Warnung · {watch} beobachten · {ok} unauffällig · {insufficient} mit zu wenig Daten","diag.verdict.none":"Noch keine Werte","diag.verdict.none_line":"Noch kein Gerät hat genug Messwerte für eine Bewertung.","diag.verdict.ok":"Alles in Ordnung","diag.verdict.watch":"Nichts dringend, einiges zu beobachten","diag.warning.address_changes":"Adresswechsel","diag.warning.behind_weak_relay":"hinter schwachem Relais","diag.warning.dup_repeats":"doppelte Meldungen","diag.warning.failing":"antwortet nicht","diag.warning.far":"weiter Weg","diag.warning.held_back":"Zigbee2MQTT verzögert","diag.warning.link_retries":"Wiederholungen auf der Verbindung","diag.warning.losing_reports":"verliert Meldungen","diag.warning.not_answering":"fehlende Antworten","diag.warning.offline":"offline (Verfügbarkeit)","diag.warning.path_varies":"Weg schwankt","diag.warning.rejoins":"Netzbeitritte","diag.warning.route_unstable":"Route wechselt häufig","diag.warning.silent":"meldet sich nicht","diag.warning.slow":"langsam","diag.warning.slow_route":"langsamer Weg","diag.warning.unreliable":"unzuverlässig","diag.warning.watch":"gelegentlich verzögert","diag.warning.weak_signal":"schwaches Signal","duration.days":"{days} d","duration.days_hours":"{days} d {hours} h","duration.hours":"{hours} h","duration.hours_minutes":"{hours} h {minutes} min","duration.minutes":"{minutes} min","error.code.disconnected":"Keine Verbindung zur Oberfläche","error.code.forbidden":"Dafür fehlt die Berechtigung","error.code.internal":"Interner Fehler, siehe Protokoll","error.code.invalid_request":"Ungültige Eingabe","error.code.not_found":"Nicht gefunden","error.code.timeout":"Zeitüberschreitung","error.code.unavailable":"Gerade nicht verfügbar","error.code.unknown_command":"Vom Server nicht unterstützt","error.code.unsupported_version":"Nicht passende API-Version","error.component":"Dieser Bereich konnte nicht angezeigt werden. Der Rest der Seite bleibt bedienbar.","error.load_failed":"Daten konnten nicht geladen werden.","event.certainty.observed":"beobachtet","event.certainty.suspected":"vermutet","event.level.critical":"kritisch","event.level.normal":"unauffällig","event.level.warning":"Warnung","event.reset_reason.external":"externer Reset","event.reset_reason.power_up":"Einschalten","event.reset_reason.unknown":"unbekannt","event.reset_reason.watchdog":"Watchdog","event.stack_status.channel_changed":"Kanal gewechselt","event.stack_status.network_closed":"Beitritt geschlossen","event.stack_status.network_down":"Netz ausgefallen","event.stack_status.network_opened":"Beitritt geöffnet","event.stack_status.network_up":"Netz läuft","event.stack_status.not_joined":"nicht im Netz","event.stack_status.unknown":"unbekannter Zustand","event.summary.address_changed":"Das Gerät hat seine Netzwerkadresse gewechselt: {from} → {to}.","event.summary.capability_changed":"{capability} ist jetzt {state}.","event.summary.collector_restarted":"Der Sammler in Zigbee2MQTT hat einen neuen Lauf begonnen.","event.summary.coordinator_reset":"Der Coordinator ist neu gestartet (Grund: {reason}).","event.summary.data_gap.azd_stopped":"AZD lief {duration} nicht; in dieser Zeit wurde nichts aufgezeichnet.","event.summary.data_gap.collector_dropped":"Der Sammler hat {count} Ereignis(se) verworfen, bevor sie gesendet wurden.","event.summary.data_gap.collector_restart":"Der Sammler wurde neu gestartet; zwischen dem letzten und dem neuen Lauf ({duration}) fehlen Daten.","event.summary.data_gap.mqtt_disconnected":"Die Verbindung zum MQTT-Broker war {duration} getrennt; in dieser Zeit fehlen Daten.","event.summary.data_gap.transport_queue":"{count} Nachricht(en) wurden vor der Verarbeitung verworfen (Warteschlange voll).","event.summary.data_gap_batches":"{count} Sammler-Paket(e) sind nicht angekommen; die Daten sind lückenhaft.","event.summary.data_gap_storage":"Der Speicher hat {observations} Messung(en) und {events} Ereignis(se) verworfen; der Verlauf ist lückenhaft.","event.summary.incident_end":"Vorbei nach {duration}: {text}.","event.summary.incident_start":"Beginn: {text}.","event.summary.mass_outage":"{count} Geräte gleichzeitig offline","event.summary.pairing_failed":"Anlernen fehlgeschlagen: Das Gerät hat das Netz nach {seconds} s wieder verlassen (vermutlich beim Schlüsselaustausch).","event.summary.pairing_failed_unknown":"Anlernen fehlgeschlagen: Das Gerät hat das Netz wieder verlassen (vermutlich beim Schlüsselaustausch).","event.summary.planned_interruption":"Zigbee2MQTT war für einen Energy Scan {duration} gestoppt und läuft wieder.","event.summary.planned_interruption_failed":"Zigbee2MQTT wurde für einen Energy Scan gestoppt und ist nicht wieder gestartet. Bitte von Hand starten.","event.summary.rating_changed":"Bewertung geändert: {from} → {to}.","event.summary.rating_removed":"Keine Bewertung mehr: Das Gerät wurde entfernt.","event.summary.recovery_action":"AZD hat Zigbee2MQTT nach dem Energy Scan wieder gestartet; es läuft wieder.","event.summary.recovery_action_failed":"AZD hat Zigbee2MQTT nach dem Energy Scan gestartet, es meldet sich aber nicht zurück.","event.summary.stabilized":"Das Netz ist wieder stabil: {minutes} min ohne neue Störung.","event.summary.stabilized_unknown":"Das Netz ist wieder stabil.","event.summary.stack_status":"Der Zigbee-Stack des Coordinators meldet: {status}.","event.summary.test_failed":"{test} ist fehlgeschlagen ({reason}).","event.summary.transport_failure":"Die serielle Verbindung zum Coordinator ist ausgefallen ({layer}, Status {status}).","event.summary.z2m_restarted":"Zigbee2MQTT ist nach einer Unterbrechung wieder online.","event.test.coordinator_check":"Prüfung auf fehlende Router","event.test.e2e_test":"Ende-zu-Ende-Test","event.test.health_check":"Erreichbarkeitsprüfung","event.test_reason.no_answer":"keine Antwort","event.test_reason.not_in_inventory":"nicht im Inventar","event.test_reason.not_sent":"nicht gesendet","event.test_reason.other":"anderer Fehler","event.test_reason.read_failed":"konnte nicht gelesen werden","event.test_reason.timeout":"Zeitüberschreitung","event.test_reason.unavailable":"Zigbee2MQTT war nicht mehr erreichbar","event.transport_layer.ash":"ASH-Schicht","event.transport_layer.ezsp":"EZSP-Schicht","event.type.address_changed":"Adresswechsel","event.type.capability_changed":"Fähigkeit geändert","event.type.capture_disturbed":"Erfassung gestört","event.type.collector_restarted":"Sammler neu gestartet","event.type.communication_interrupted":"Kommunikationsunterbrechung","event.type.coordinator_reset":"Coordinator neu gestartet","event.type.data_gap":"Datenlücke","event.type.infrastructure_problem":"Infrastrukturproblem","event.type.mass_outage":"Gehäufte Ausfälle","event.type.pairing_failed":"Kopplung fehlgeschlagen","event.type.planned_interruption":"Geplante Unterbrechung","event.type.rating_changed":"Bewertung geändert","event.type.recording_stopped":"Aufzeichnung beendet","event.type.recovery_action":"Wiederherstellungsmaßnahme","event.type.stabilized":"Stabilisiert","event.type.stack_status":"Zustand des Zigbee-Stacks","event.type.test_failed":"Prüfung fehlgeschlagen","event.type.transport_failure":"Verbindung zum Coordinator gestört","event.type.z2m_restarted":"Zigbee2MQTT neu gestartet","events.explain":"Der Verlauf bleibt über Neustarts von AZD, Home Assistant und Zigbee2MQTT erhalten. Zusammenhängende Ereignisse stehen als Gruppe beisammen; „beobachtet“ ist eine Tatsache, „vermutet“ eine vermutete Ursache.","events.filter.all":"Alle Ereignisarten","events.filter.all_devices":"Alle Geräte","events.filter.all_instances":"Alle Instanzen","events.filter.device":"Gerät","events.filter.instance":"Instanz","events.filter.period":"Zeitraum","events.filter.type":"Ereignisart","events.group":"Zusammenhängend: {count} Ereignisse von {from} bis {to}","events.more":"Ältere laden","events.more_devices":"und {count} weitere","events.none":"Keine Ereignisse.","events.period.0":"Alles Gespeicherte","events.period.168":"Letzte 7 Tage","events.period.24":"Letzte 24 Stunden","events.period.720":"Letzte 30 Tage","export.coordinator_hint":"Der Coordinator ist immer enthalten.","export.data":"Datenarten","export.data.availability":"Verfügbarkeit","export.data.devices":"Geräteinventar","export.data.events":"Ereignisse","export.data.groups":"Gruppen","export.data.messages":"Z2M- und Sammler-Nachrichten (Replay)","export.data.network":"Netz (Bridge, Coordinator, Kanal)","export.data.observations":"Rohbeobachtungen","export.data.state":"Gerätezustand (Signal, Batterie schwach)","export.data.statistics":"Statistik","export.data_none":"Mindestens eine Datenart wählen.","export.devices":"Geräte","export.devices.all":"Alle Geräte","export.devices.recorded":"Alle aufgezeichneten Geräte","export.devices.selected":"Ausgewählte Geräte","export.devices_none":"Mindestens ein Gerät wählen.","export.download":"Herunterladen","export.downloaded":"Heruntergeladen.","export.fact.messages":"{count} Nachrichten","export.fact.omitted":"Weggelassen","export.fact.omitted_count":"{count} Einträge (Gründe im Feld „omitted“)","export.fact.origin":"Quelle","export.fact.period":"Zeitraum","export.fact.period_relative":"{duration}, Zeiten relativ zum Beginn","export.fact.presence.included":"Bewegung und Anwesenheit enthalten","export.fact.presence.removed":"Bewegung und Anwesenheit entfernt","export.fact.removed":"{count} ohne Zeitreihen (Bewegung, Anwesenheit)","export.fact.series":"{series} Reihen mit {points} Werten","export.fact.series_only":"{series} Reihen","export.fact.size":"Größe unkomprimiert","export.fact.summarized":"{count} nur als Zusammenfassung (Schalten)","export.fact.switching.included":"Schaltzeiten enthalten","export.fact.switching.summary_only":"Schaltzeiten nur zusammengefasst","export.generating":"Export wird erzeugt …","export.instance":"Instanz","export.intro":"Pseudonymisierte Diagnosedaten einer Instanz als Datei, z. B. für eine Fehlermeldung oder als Testdatensatz. Namen, IEEE-Adressen, Bereiche und Zugangsdaten werden ersetzt oder weggelassen. Erst die Vorschau erzeugen und durchsehen, dann genau diese Datei herunterladen.","export.json":"Erzeugte Exportdatei (JSON)","export.notice":"Pseudonymisierung garantiert keine vollständige Anonymität: Gerätemodelle, Netzaufbau und zeitliche Muster können Rückschlüsse erlauben. Die Datei vor der Weitergabe durchsehen.","export.origin":"Quelle","export.origin.live":"Gespeicherte Daten","export.origin.recording":"Vollaufzeichnung","export.period":"Zeitraum","export.period.14d":"Letzte 14 Tage","export.period.1h":"Letzte Stunde","export.period.24h":"Letzte 24 Stunden","export.period.7d":"Letzte 7 Tage","export.presence":"Bewegungs- und Anwesenheitsdaten einbeziehen","export.presence_hint":"Bewegungs-, Präsenz-, Tür- und Fenstersensoren, Fernbedienungen, Taster und Schlösser zeigen, wann jemand da war. Standard: ohne ihre Zeitreihen.","export.preview":"Vorschau erzeugen","export.preview_cut":"Angezeigt sind die ersten {shown} Zeichen; der Download enthält die ganze Datei.","export.preview_title":"Vorschau","export.privacy":"Datenschutz","export.read_only":"Vorschau und Download sind Administratoren vorbehalten.","export.recording_range":"Zeitraum der Aufzeichnung: {from} – {to}","export.recording_release_hint":"Die Aufzeichnung bleibt geschützt. Wenn alles exportiert ist, oben „Schutz aufheben“ wählen.","export.resolution":"Statistik-Auflösung","export.resolution.1h":"1 Stunde","export.resolution.5m":"5 Minuten","export.resolution.auto":"Automatisch","export.split_hint":"Ist eine Aufzeichnung zu groß für eine Datei, sie in mehreren Exporten nach Geräten aufteilen.","export.switching":"Schaltzeiten einbeziehen","export.switching_hint":"Lampen, Steckdosen, netzbetriebene Schalter und Rollläden melden jedes Schalten. Standard: nur eine Zusammenfassung ohne Zeitpunkte.","export.time":"Zeitangaben","export.time.absolute":"Echte Uhrzeit","export.time.relative":"Relativ zum Beginn (empfohlen)","export.title":"Anonymisierter Export","export.truncated":"Durch Grenzen gekürzt: {sections}. Auswahl verkleinern.","form.choose":"Bitte wählen","form.whole_number":"Bitte eine ganze Zahl angeben.","format.value_unit":"{value} {unit}","groups.meta":"Gruppe {id} · {members} Mitglieder","groups.none":"Keine Gruppen in Zigbee2MQTT.","groups.unnamed":"Gruppe {id}","header.all_instances":"Alle Instanzen","header.instance":"Instanz","header.tasks_chip":"Laufende Aufgabe: {text}. Zu den Aufgaben","impact.active":"aktiv","impact.active.help":"Sendet Zigbee-Nachrichten an Geräte (zusätzlicher Funkverkehr).","impact.disruptive":"unterbrechend","impact.disruptive.help":"Kann Geräte oder das Netz vorübergehend oder dauerhaft beeinträchtigen.","impact.none":"ohne Funkverkehr","impact.none.help":"Ändert nur Zigbee2MQTT selbst, sendet nichts an Geräte.","impact.passive":"passiv","impact.passive.help":"Erzeugt keinen Zigbee-Funkverkehr.","info.api":"API-Version","info.azd":"AZD und Plattform","info.collector_bundle":"Sammler: mitgeliefert","info.collector_installed":"Sammler: installiert","info.collector_running":"Sammler: läuft","info.config_schema":"Konfigurationsschema","info.connection.serial":"seriell (USB)","info.connection.tcp":"Netzwerk (TCP)","info.contract":"Sammler-Schnittstelle","info.coordinator_adapter":"Coordinator: Adapter","info.coordinator_connection":"Coordinator: Anbindung","info.coordinator_ezsp":"Coordinator: EZSP-Version","info.coordinator_firmware":"Coordinator: Firmware","info.coordinator_ieee":"Coordinator: IEEE-Adresse","info.coordinator_product":"Coordinator: Produktkennung","info.coordinator_release":"Coordinator: Release","info.coordinator_transport":"Coordinator: Transport-Revision","info.coordinator_type":"Coordinator: Typ","info.ha":"Home Assistant","info.herdsman":"zigbee-herdsman","info.hint":"Alle Versionen, die AZD ermitteln kann. Die Firmware der einzelnen Geräte steht auf deren Geräteseite.","info.python":"Python","info.schema":"Datenbankschema","info.sqlite":"SQLite","info.version":"AZD","info.z2m":"Zigbee2MQTT","info.zerostack":"ZeroStack","infra.collector":"Datenerfassung","infra.collector.active":"Aktiv","infra.collector.last":"letztes Paket {time}","infra.collector.none":"Unbekannt – noch keine Sammler-Daten","infra.collector.quiet":"Keine neuen Daten","infra.collector.unjudged":"Unbekannt","infra.flag.bridge_busy":"Zigbee2MQTT ist zeitweise ausgelastet","infra.flag.bridge_late":"Zigbee2MQTT verarbeitet langsam","infra.flag.help.bridge_busy":"Lastspitzen halten Zigbee2MQTT auf; einzelne Antworten kommen dadurch später.","infra.flag.help.bridge_late":"Nachrichten brauchen in Zigbee2MQTT lange; das betrifft alle Geräte, nicht ein einzelnes.","infra.flag.help.mqtt_slow":"Der Weg über den MQTT-Broker dauert ungewöhnlich lange.","infra.flag.mqtt_slow":"MQTT ist langsam","infra.kind.capture_disturbed":"Erfassung gestört","infra.kind.coordinator_unresponsive":"Coordinator reagiert nicht","infra.kind.help.capture_disturbed":"AZD bekommt keine Daten vom Sammler oder vom Broker. Das ist kein Geräteausfall; die Geräte sind in dieser Zeit nicht bewertbar.","infra.kind.help.coordinator_unresponsive":"Sendungen schlagen fehl und kaum noch Funkverkehr kommt an, obwohl der Coordinator verbunden ist. Vermutete Ursache; AZD sendet nichts von sich aus.","infra.kind.help.host_transport":"Gehäufte Ablehnungen von Parametern oder doppelte Sendungen deuten auf den Host oder die Integration, nicht auf die Geräte.","infra.kind.help.mass_outage":"Viele Geräte sind kurz nacheinander offline gegangen. Ein gemeinsamer Grund ist wahrscheinlicher als viele Einzelausfälle.","infra.kind.help.z2m_offline":"Zigbee2MQTT meldet sich als offline. Die Geräte sind in dieser Zeit nicht bewertbar.","infra.kind.host_transport":"Problem bei Host oder Integration","infra.kind.mass_outage":"Viele Geräte gleichzeitig offline","infra.kind.z2m_offline":"Zigbee2MQTT nicht erreichbar","infra.last_message":"Letzte Gerätenachricht","infra.last_message.none":"Seit dem Start keine beobachtet","infra.mqtt":"MQTT","infra.mqtt.connected":"Verbunden","infra.mqtt.down":"Getrennt","infra.mqtt.none":"Unbekannt","infra.mqtt.problem.auth_failed":"Anmeldung abgelehnt","infra.mqtt.problem.error":"Getrennt (Fehler)","infra.mqtt.problem.refused":"Verbindung abgewiesen","infra.mqtt.problem.timeout":"Zeitüberschreitung","infra.mqtt.problem.tls_failed":"TLS fehlgeschlagen","infra.mqtt.problem.unreachable":"Broker nicht erreichbar","infra.mqtt.replay":"Replay, kein MQTT","infra.since":"seit {time}","infra.storage":"Datenbank","infra.storage.failed":"Nicht nutzbar","infra.storage.memory":"Nur Live-Daten (keine Datenbank)","infra.storage.ok":"Bereit","infra.storage.opening":"Wird geöffnet","infra.storage.paused":"Pausiert (Sicherung)","infra.storage.unknown":"Unbekannt","infra.storage.write_errors":"Schreibfehler, neuer Versuch folgt","infra.title":"Infrastruktur","infra.z2m":"Zigbee2MQTT","infra.z2m.connecting":"Wird verbunden","infra.z2m.no_mqtt":"Unbekannt – MQTT getrennt","infra.z2m.no_state":"Unbekannt – kein Bridge-Zustand","infra.z2m.offline":"Offline","infra.z2m.online":"Online","infra.z2m.reported":"gemeldet {time}","infra.z2m.unknown":"Unbekannt","infra.z2m.version":"Version {version}","infra.z2m.waiting":"Unbekannt – noch keine Daten","instances.base_topic":"Basis-Topic","instances.empty":"Noch keine Instanz eingerichtet.","instances.ha_hint":"Instanzen werden in Home Assistant über die Integration verwaltet.","instances.ha_link":"Zu Geräte & Dienste","link.down.text":"Die Verbindung zur Oberfläche ist unterbrochen. Angezeigt wird der letzte bekannte Stand; er ist veraltet.","link.down.title":"Verbindung unterbrochen","log.following":"Folgt den neuesten Zeilen","log.gap":"Zwischendurch kamen mehr Zeilen, als AZD aufhebt; ältere fehlen.","log.hint":"Letzte Zeilen des Zigbee2MQTT-Logs; Z2M-Level: {level}. Die Filter ändern nur diese Anzeige, nicht Zigbee2MQTT.","log.latest":"Zum neuesten","log.level.debug":"DEBUG","log.level.error":"FEHLER","log.level.info":"INFO","log.level.warn":"WARNUNG","log.level.warning":"WARNUNG","log.lines":"Logzeilen","log.min.debug":"Alles","log.min.error":"nur Fehler","log.min.info":"ab Info","log.min.warning":"ab Warnung","log.min_level":"Mindestlevel (nur Anzeige)","log.paused":"Pausiert – {count} neue Zeilen","log.search":"Text filtern (nur Anzeige)","log.values_hidden":"(Gerätewerte ausgeblendet)","log.write_only":"Das Zigbee2MQTT-Log ist nur für Benutzer mit Schreibrecht sichtbar, weil es MQTT-Nutzdaten enthält.","manage.actions":"Aktionen","manage.replay_locked":"Replay – Aktionen sind gesperrt, AZD sendet nichts.","map.availability.offline":"offline","map.availability.online":"online","map.availability.unknown":"unbekannt","map.canvas_label":"Netzwerkkarte mit {nodes} Geräten und {edges} Verbindungen","map.card.open":"Karte in AZD öffnen","map.card.title":"Zigbee-Netzwerkkarte","map.detail.area":"Bereich","map.detail.availability":"Erreichbarkeit","map.detail.diagnosis":"Diagnose","map.detail.last_seen":"zuletzt gesehen {ago}","map.detail.model":"Modell","map.detail.neighbors":"Nachbartabelle","map.detail.note":"Hinweis","map.detail.parent":"Parent","map.detail.parent_contradictory":"widersprüchlich – mehrere Router melden das Gerät","map.detail.parent_unknown":"nicht bekannt","map.detail.path":"Letzter Weg","map.detail.role":"Rolle","map.detail.table":"Tabelle","map.edge.lqi_by":"LQI laut {name}: {lqi}","map.edge.rssi":"RSSI laut Coordinator: {value} (ZeroStack)","map.filter.area":"Bereich","map.filter.area_all":"Alle Bereiche","map.filter.category":"Diagnose","map.filter.category_all":"Alle Kategorien","map.filter.role":"Rolle","map.filter.role_all":"Alle Rollen","map.filter.router":"Router","map.filter.router_all":"Alle Router","map.filter.signal":"Signal","map.filter.signal_all":"Alle Verbindungen","map.filter.signal_unmeasured":"Nicht gemessen","map.filter.signal_weak":"Nur schwache","map.fit":"Einpassen","map.kind.historical":"Frühere Route (24 h)","map.kind.observed":"Beobachteter Weg","map.kind.possible":"Mögliche Verbindung (Nachbartabelle)","map.kind.unknown":"Weg mit unbekannten Zwischenstationen","map.legend":"Legende","map.load_failed":"Die Karte konnte nicht geladen werden.","map.neighbor_state.no_scan":"noch nicht abgefragt","map.neighbor_state.not_reported":"von keinem Router gemeldet","map.neighbor_state.reported":"in Nachbartabellen gemeldet","map.neighbors":"Nachbarn je Router","map.neighbors_all":"Alle Nachbarn","map.neighbors_n":"{n} stärkste Nachbarn","map.no_hits":"keine Treffer","map.no_tables":"keine Nachbartabellen","map.offline_zone":"Offline-Router ohne Position","map.open_device":"Geräteseite","map.open_diagnosis":"Diagnose öffnen","map.open_ha":"In Home Assistant öffnen","map.path.estimated":"vermutet","map.path.gap":"{hops} Sprünge, Zwischenstationen unbekannt","map.path.last_hop":"letzter Sprung","map.path.none":"noch kein Weg beobachtet","map.path.route_record":"Route Record","map.rearrange":"Neu anordnen","map.replay":"Replay – Scan nicht möglich","map.role.coordinator":"Coordinator","map.role.end_device":"Endgerät","map.role.router":"Router","map.role.unknown":"Unbekannt","map.routes.failed":"Routing-Tabelle nicht beantwortet","map.routes.not_asked":"Routing-Tabelle nicht abgefragt","map.routes.not_supported":"Routing-Tabelle wird nicht unterstützt","map.routes.offline_skipped":"Routing-Tabelle ausgelassen (offline)","map.routes.ok":"{n} aktive Routen","map.routes.remembered":"Wird beim nächsten Scan übersprungen (Routing-Tabelle nicht unterstützt).","map.rtg_unsupported":"Ohne Routing-Tabelle","map.scan.cancel":"Abbrechen","map.scan.failed":"Der Kartenscan konnte nicht gestartet werden.","map.scan.hint":"Fragt die Nachbartabellen aller Router nacheinander ab, mit Pause zwischen den Routern. Dauer etwa 2 Minuten bei 50 Routern.","map.scan.joined":"Ein Kartenscan läuft bereits; der Fortschritt wird angezeigt.","map.scan.last_answer":"Zuletzt geantwortet: {name}, {ago}","map.scan.locked":"Nächster Scan in {min} min möglich.","map.scan.never":"Noch kein Kartenscan.","map.scan.not_streamed":"nicht gestreamt","map.scan.not_streamed_hint":"Ohne Sammler-Kanal fragt Zigbee2MQTT selbst ab; die Karte erscheint erst am Ende.","map.scan.progress":"Router {done} von {total}","map.scan.query.lqi":"Frage Nachbartabelle von {name} (Versuch {attempt})","map.scan.query.rtg":"Frage Routing-Tabelle von {name} (Versuch {attempt})","map.scan.query.z2m_networkmap":"Zigbee2MQTT fragt alle Router ab","map.scan.read_only":"Nur Administratoren können die Karte aktualisieren.","map.scan.replay":"Im Replay wird nicht gescannt.","map.scan.routes":"Routen mit auslesen","map.scan.routes_hint":"Mit Routen etwa 6 statt 2 Minuten bei 50 Routern; mehr Funkverkehr.","map.scan.skip_offline":"Offline-Router auslassen","map.scan.skip_offline_z2m":"Nur mit Sammler-Kanal möglich","map.scan.start":"Aktualisieren","map.scan.state.cancelled":"abgebrochen","map.scan.state.failed":"fehlgeschlagen","map.scan.state.interrupted":"unterbrochen","map.scan.state.timed_out":"Zeitlimit überschritten","map.scan.tables_only":"Nachbartabellen aus Zigbee2MQTT vorhanden, noch kein eigener Scan.","map.scan.wait":"wartet {s} von {max} s","map.scan.waiting_radio":"Wartet auf freien Funk (andere Aufgabe läuft).","map.scan.z2m":"Zigbee2MQTT","map.search":"Gerät suchen","map.select_hint":"Gerät antippen für Details, Weg und Verbindungen. Esc hebt die Auswahl auf.","map.show_on_map":"Auf Karte zeigen","map.source.azd_scan":"AZD-Scan","map.source.join":"Beitritt","map.source.last_hop":"letzter Sprung","map.source.neighbor_table":"Nachbartabelle","map.source.route_record":"Route Record","map.source.routing_table":"Routing-Tabelle","map.source.unknown":"unbekannt","map.source.z2m_observed":"Zigbee2MQTT-Karte","map.source.z2m_request":"Scan über Zigbee2MQTT","map.style.unmeasured":"Nicht gemessen","map.style.weak":"Schwach","map.summary":"Übersicht","map.table.data_from":"Stand des vorigen Scans","map.table.entries":"{n} Nachbarn","map.table.failed":"nicht beantwortet","map.table.not_asked":"nicht abgefragt","map.table.not_supported":"nicht unterstützt","map.table.offline_skipped":"ausgelassen (offline)","map.table.ok":"beantwortet","map.tables":"Nachbartabellen","map.tables_age":"{count} Router, neueste {ago}","map.unattached.no_connection":"Keine Verbindung bekannt","map.unattached.no_parent":"Parent nicht bekannt","map.x_of_y":"{x} von {y}","map.zoom_in":"Vergrößern","map.zoom_out":"Verkleinern","metric.as_of":"Stand {time}","metric.availability":"Verfügbarkeit","metric.availability.detail":"Lebenszeichen in {with} von {recorded} aufgezeichneten Intervallen","metric.incomplete":"Zeitraum unvollständig aufgezeichnet","metric.reason.few_everywhere":"In keinem Zeitabschnitt genug Werte.","metric.reason.gap_open":"Unbekannt: eine Aufzeichnungslücke hat kein bekanntes Ende.","metric.reason.needs_diagnosis":"Braucht die Gerätebewertung der Diagnose, die noch nicht verfügbar ist.","metric.reason.no_answer":"Im Zeitraum wurde keine Anfrage beantwortet.","metric.reason.no_observation":"Im Zeitraum kam nichts von diesem Gerät.","metric.reason.no_request":"Im Zeitraum wurde keine Anfrage beobachtet.","metric.reason.no_retries":"Keine Wiederholungszahl beobachtet.","metric.reason.no_rtt":"Im Zeitraum wurde keine Antwortzeit gemessen.","metric.reason.not_recorded":"Im Zeitraum wurde nichts aufgezeichnet.","metric.reason.not_supported":"Sammler oder Coordinator liefern diese Angabe nicht.","metric.reason.short_history":"Noch weniger als {minutes} min Verlauf.","metric.reason.stable_whole_only":"Nur für das ganze Netz und Zeiträume bis jetzt.","metric.reason.state.insufficient_data":"Zu wenige Werte für eine Aussage.","metric.reason.state.no_data":"Im Zeitraum keine Werte.","metric.reason.state.not_countable":"Die Nummerierung lässt keine Zählung zu.","metric.reason.state.not_supported":"Sammler oder Coordinator liefern diese Angabe nicht.","metric.reason.state.unavailable":"Diese Angabe ist noch nicht verfügbar.","metric.reason.too_few":"{n} von mindestens {min} Werten","metric.response_time":"Antwortzeit","metric.response_time.detail":"Median · p95 {p95} · {n} Antworten","metric.retries":"Wiederholungen","metric.retries.detail":"{total} Wiederholungen bei {requests} Anfragen","metric.retries.value":"{rate} je Anfrage","metric.stable.at_least":"mindestens seit {time}","metric.stable.disturbed":"Derzeit gestört","metric.stable.disturbed_detail":"Eine Störung ist noch offen.","metric.stable.exact":"seit {time}","metric.stable_since":"Netzwerk stabil seit","metric.state.insufficient_data":"Zu wenig Daten","metric.state.no_data":"Keine Daten","metric.state.not_countable":"Nicht zählbar","metric.state.not_supported":"Nicht unterstützt","metric.state.ok":"Werte vorhanden","metric.state.unavailable":"Nicht verfügbar","metric.unanswered.detail":"{count} von {attempts} Anfragen","metric.unanswered.timeouts":"davon {count} Zeitüberschreitungen","metric.unanswered_requests":"Unbeantwortete Anfragen","metrics.device_title":"Kennzahlen und Antwortzeit","metrics.load_failed":"Kennzahlen konnten nicht geladen werden.","metrics.period":"Zeitraum","metrics.period.14d":"Letzte 14 Tage","metrics.period.1h":"Letzte Stunde","metrics.period.24h":"Letzte 24 Stunden","metrics.period.7d":"Letzte 7 Tage","metrics.period.button.14d":"14 d","metrics.period.button.1h":"1 h","metrics.period.button.24h":"24 h","metrics.period.button.7d":"7 d","metrics.period.short.14d":"letzte 14 Tage","metrics.period.short.1h":"letzte 1 h","metrics.period.short.24h":"letzte 24 h","metrics.period.short.7d":"letzte 7 Tage","metrics.replay":"Replay","metrics.title":"Kennzahlen","nav.devices":"Geräte","nav.devices_short":"Geräte","nav.diagnosis":"Diagnose","nav.diagnosis_short":"Diagnose","nav.events":"Ereignisse","nav.label":"AZD-Navigation","nav.log":"Z2M-Log","nav.map":"Netzwerkkarte","nav.map_short":"Karte","nav.more":"Mehr","nav.more_label":"Weitere Ansichten","nav.overview":"Übersicht","nav.overview_short":"Übersicht","nav.radio":"Funkanalyse","nav.routers":"Router","nav.settings":"Einstellungen","nav.tasks":"Aufgaben","nav.tasks_active":"{count} laufend oder wartend","nav.tests":"Tests","picker.all":"Alle wählen","picker.count":"{selected} von {total} gewählt","picker.empty":"Keine passenden Geräte.","picker.none":"Keine wählen","picker.search":"Geräte suchen","provenance.coordinator":"vom Coordinator","provenance.derived":"berechnet","provenance.estimated":"geschätzt","provenance.measured":"gemessen","radio.attention.restart_failed":"Zigbee2MQTT ({target}) läuft nach dem Energy Scan nicht wieder.","radio.attention.steps":"Bitte Zigbee2MQTT von Hand starten (Add-on bzw. Container) und danach den Zustand in den Aufgaben prüfen.","radio.attention.waiting_for_access":"Zigbee2MQTT ({target}) wurde für einen Energy Scan gestoppt; AZD wartet auf die Management-Schnittstelle, um es wieder zu starten.","radio.card.open":"Funkanalyse öffnen","radio.card.title":"Funkkanäle","radio.channel":"Kanal","radio.channel_n":"Kanal {n}","radio.chart.label":"Energie je Kanal: {name}","radio.chart.own":"Betriebskanal {channel} (enthält eigenen Zigbee-Verkehr)","radio.chart.own_short":"in Betrieb","radio.chart.table":"Werte als Tabelle","radio.chart.wifi":"WLAN-Kanal überlappt (Frequenzlage, nicht gemessen)","radio.chart.wifi_channel":"Kanal {n}","radio.chart.wifi_short":"WLAN","radio.compare":"Vergleich","radio.compare_chart":"Vergleich der Energie je Kanal: {a} und {b}","radio.compare_line":"{a} ({at}) gegenüber {b} ({bt})","radio.confirm.go":"Zigbee2MQTT stoppen und messen","radio.confirm.name":"Name der Messung","radio.confirm.name_help":"Vorschlag: Zeitpunkt des Scans. Nur ein eigener Name schützt die Messung vor dem automatischen Entfernen.","radio.confirm.no_control":"Keine Zigbee-Steuerung und keine Gerätemeldungen in dieser Zeit; Automationen reagieren nicht.","radio.confirm.planned":"AZD wertet die Unterbrechung als geplant und meldet keine Geräteausfälle; danach gilt eine Einschwingzeit.","radio.confirm.radio_busy":"Eine andere Funkaufgabe läuft; der Scan wartet, bis sie fertig ist.","radio.confirm.radio_free":"Funk frei: keine andere Aufgabe läuft.","radio.confirm.restart":"AZD startet Zigbee2MQTT auch bei Fehler, Zeitüberschreitung oder Abbruch wieder.","radio.confirm.text":"Zigbee2MQTT wird für den Scan gestoppt, erwartet etwa 30 s.","radio.confirm.text_last":"Zigbee2MQTT wird für den Scan gestoppt, zuletzt {duration} ohne Zigbee2MQTT.","radio.confirm.title":"Energy Scan starten?","radio.delete":"{name} löschen","radio.delete_confirm":"Löschen","radio.delete_text":"Die Messung „{name}“ vom {time} wird gelöscht.","radio.delete_title":"Messung löschen?","radio.diff":"Differenz ({unit})","radio.diff_help":"Differenz in Prozentpunkten (erste minus zweite Messung). Kanäle ohne Wert in einer der Messungen fehlen.","radio.diff_title":"Größte Unterschiede","radio.error.bad_answer":"Unerwartete Antwort des Coordinators","radio.error.connect_failed":"Keine Verbindung zum Coordinator","radio.error.connection_lost":"Verbindung zum Coordinator abgerissen","radio.error.formation_failure":"Coordinator meldet FormationFailure","radio.error.no_answer":"Coordinator antwortet nicht","radio.error.scan_failed":"Coordinator meldet einen Fehlerstatus","radio.error.scan_refused":"Coordinator lehnt den Scan ab","radio.error.scan_timeout":"Scan-Ergebnis kam nicht rechtzeitig","radio.error.start_failed":"Coordinator-Netz ließ sich nicht starten","radio.error.start_timeout":"Coordinator-Netz startete nicht rechtzeitig","radio.error.start_z2m_manually":"Zigbee2MQTT von Hand starten","radio.failed_not_saved":"Fehlgeschlagene oder abgebrochene Scans werden nicht gespeichert; sie stehen nur im Aufgabenverlauf.","radio.foreign":"Eine andere AZD-Installation führt gerade einen Eingriff an diesem Netz aus (spätestens bis {time}).","radio.head.channel":"Betriebskanal {channel}","radio.head.coordinator":"Coordinator {type}","radio.head.scan":"Energy Scan aller 16 Zigbee-Kanäle","radio.instance":"Instanz","radio.meaning":"Was der Wert bedeutet","radio.meaning.after":"Nachher","radio.meaning.after.text":"Die Unterbrechung gilt als geplant; nach dem Neustart wartet AZD eine Einschwingzeit ab, bevor es Geräte als auffällig bewertet.","radio.meaning.limits":"Grenzen","radio.meaning.limits.text":"Sekunden-Momentaufnahme; WLAN, Bluetooth und Mikrowellen schwanken über den Tag.","radio.meaning.own":"Betriebskanal","radio.meaning.own.text":"Der Wert enthält den eigenen Zigbee-Verkehr und ist deshalb höher.","radio.meaning.quantity":"Messgröße","radio.meaning.quantity.text":"Empfangsenergie je Kanal, vom Coordinator kurz gemessen, auf 0–100 % skaliert.","radio.name_too_long":"Der Name darf höchstens 80 Zeichen lang sein.","radio.never_automatic":"Ein Kanalwechsel erfolgt nie automatisch.","radio.none":"Noch keine Messung gespeichert.","radio.not_measured":"nicht gemessen","radio.occupancy":"Kanalbelegung","radio.offline":"Z2M {duration} gestoppt","radio.over_limit":"Alle {max} gespeicherten Messungen sind benannt. Bitte eine Messung löschen oder ihren Namen entfernen, sonst startet kein weiterer Scan.","radio.pick":"{name} zum Vergleich auswählen","radio.quietest":"Ruhigste Kanäle dieser Messung: {channels}.","radio.reason.coordinator_address_unknown":"Die Adresse des Coordinators ist unbekannt. Bitte bei der Einrichtung angeben.","radio.reason.coordinator_not_accessible":"AZD kann das Gerät des Coordinators nicht öffnen (z. B. gehört der USB-Stick dem Zigbee2MQTT-Add-on).","radio.reason.coordinator_not_zstack":"Der Energy Scan unterstützt nur Z-Stack-Coordinators.","radio.reason.intervention_open":"Zigbee2MQTT ist nach einem früheren Energy Scan noch nicht zurück.","radio.reason.no_bridge_info":"Noch keine Bridge-Information von Zigbee2MQTT.","radio.reason.not_set_up":"Keine Management-Schnittstelle eingerichtet. Ein Admin kann sie unter „Einrichten“ wählen.","radio.reason.replay":"Im Replay ist kein Eingriff möglich.","radio.reason.way_not_offered":"Der eingerichtete Weg wird in dieser Betriebsart nicht angeboten.","radio.recommend.available":"Kanäle mit dem niedrigsten Höchstwert über {scans} Messungen: {channels}.","radio.recommend.missing":"Für eine Kanalempfehlung braucht AZD Messungen zu mehreren Tageszeiten: {scans} von {required} Messungen, {windows} von {required_windows} Tageszeitfenstern vorhanden.","radio.rename":"{name} umbenennen","radio.rename_text":"Leer lassen entfernt den Namen.","radio.rename_title":"Messung umbenennen","radio.running":"Energy Scan läuft: {stage}.","radio.running_label":"Fortschritt des Energy Scans","radio.saved":"Gespeicherte Messungen","radio.saved_help":"Zwei auswählen zum Vergleichen; den Namen antippen zum Anzeigen.","radio.scan_line":"Messung: „{name}“ · {time} · Energie je Kanal, relativ 0–100 %","radio.setup.addon":"Zigbee2MQTT-Add-on","radio.setup.coordinator":"Adresse des Coordinators (optional)","radio.setup.coordinator_help":"z. B. tcp://192.0.2.10:6638 oder /dev/ttyUSB0. Leer: aus der Konfiguration von Zigbee2MQTT.","radio.setup.max_scans":"Höchstens gespeicherte Messungen","radio.setup.min_scans":"Messungen für eine Empfehlung","radio.setup.min_windows":"Tageszeitfenster für eine Empfehlung","radio.setup.open":"Einrichten","radio.setup.text":"Der Energy Scan stoppt Zigbee2MQTT über diese Schnittstelle und startet es danach wieder. Ohne Einrichtung ist er nicht verfügbar.","radio.setup.title":"Management-Schnittstelle","radio.setup.way":"Weg","radio.setup.way.ha_supervisor":"Home Assistant Supervisor (Add-on)","radio.setup.way.none":"Keine (Energy Scan aus)","radio.setup.way_help":"Wie AZD Zigbee2MQTT stoppt und startet.","radio.snapshot":"Eine Messung ist eine Momentaufnahme.","radio.stage.checking":"Zustand prüfen","radio.stage.restarting":"Zigbee2MQTT starten","radio.stage.saving":"Messung speichern","radio.stage.scanning":"Kanäle messen ({sweep} von {sweeps})","radio.stage.stopping":"Zigbee2MQTT stoppen","radio.start":"Energy Scan starten","radio.state.unavailable":"Energy Scan nicht verfügbar: {reason}","radio.state.unsupported":"Energy Scan nicht unterstützt: {reason}","radio.tag.compare":"Vergleich","radio.tag.shown":"angezeigt","radio.to_tasks":"In den Aufgaben ansehen","radio.unit.pp":"Prozentpunkte","radio.warn":"Für den Scan wird Zigbee2MQTT gestoppt. Danach startet AZD Zigbee2MQTT in jedem Fall wieder, auch bei Fehler, Zeitüberschreitung oder Abbruch.","radio.warn_last":"Für den Scan wird Zigbee2MQTT gestoppt. Letzte Messung: {duration} ohne Zigbee2MQTT. Danach startet AZD Zigbee2MQTT in jedem Fall wieder, auch bei Fehler, Zeitüberschreitung oder Abbruch.","read.answered_after":"Erste Antwort nach {value} (gemessen in AZD ab dem Senden)","read.button":"Vom Gerät abrufen","read.cancel":"Abbrechen","read.counts":"{answered} von {total} Werten beantwortet, {failed} fehlgeschlagen","read.failed_names":"Fehlgeschlagen: {names}","read.not_answered":"Keine Antwort erhalten","read.progress":"{sent} von {total} Werten angefragt","read.reason":"Grund: {reason}","read.reason.aps_no_ack":"Gerät hat den Empfang nicht bestätigt","read.reason.channel_access_failure":"Funkkanal belegt (Störung)","read.reason.delivery_failed":"Zustellung fehlgeschlagen","read.reason.internal":"Interner Fehler, siehe Protokoll","read.reason.mac_no_ack":"Nächster Funkpartner hat nicht bestätigt","read.reason.no_answer":"Das Gerät hat in der Wartezeit nicht geantwortet","read.reason.no_route":"Coordinator kennt keinen Weg zum Gerät","read.reason.not_awake":"Das Gerät hat sich in der Wartezeit nicht gemeldet","read.reason.not_in_inventory":"Gerät ist nicht mehr im Inventar","read.reason.not_readable":"Zigbee2MQTT kennt für dieses Gerät keine abrufbaren Werte","read.reason.not_sent":"Konnte nicht gesendet werden","read.reason.other":"Anderer Fehler","read.reason.timeout":"Zeitüberschreitung","read.reason.transaction_expired":"Nachricht verfiel beim Elternknoten (Gerät schläft?)","read.reason.unsupported_attribute":"Gerät unterstützt den Wert nicht","read.state.answered":"Gerät hat geantwortet","read.state.cancelled":"Abgebrochen","read.state.expired":"Gerät ist nicht aufgewacht","read.state.failed":"Abfrage fehlgeschlagen","read.state.no_answer":"Keine Antwort","read.state.not_readable":"Nichts abrufbar","read.state.running":"Gerät wird gefragt …","read.state.waiting":"Wird beim nächsten Aufwachen gefragt","read.unanswered_names":"Ohne Antwort: {names}","read.values_hint":"Die Werte selbst zeigt AZD nicht; aktualisiert werden nur die Diagnosewerte (Signal, zuletzt gehört).","read.waiting_until":"Batteriegerät: AZD wartet bis {time}, dass sich das Gerät meldet, und fragt dann sofort.","recording.chosen":"Insgesamt {count} Geräte gewählt.","recording.duration":"Dauer","recording.duration_hint":"Ganze Stunden von 1 bis {max}, Standard {default}.","recording.export":"Aufzeichnung exportieren","recording.export_instance":"Aufzeichnung von {name} exportieren","recording.exported_none":"noch keine Instanz","recording.fact.ends":"Endet spätestens","recording.fact.exported":"Vollständig exportiert","recording.fact.keep_until":"Geschützt bis","recording.fact.last":"Letzte Aufzeichnung","recording.fact.limit":"Größengrenze","recording.fact.max_duration":"Höchstdauer","recording.fact.observations":"Rohbeobachtungen","recording.fact.runtime":"Laufzeit","recording.fact.scope":"Umfang","recording.fact.space":"Platzbedarf (geschätzt)","recording.fact.started":"Gestartet","recording.fact.state":"Zustand","recording.fact.stopped":"Beendet","recording.intro":"Schützt die Rohdaten eines Zeitraums vor Aufbewahrung und Größenbereinigung, etwa um einen Fehler später als Testdatensatz zu exportieren. Standard {default} Stunden, höchstens {max} Tage; Größengrenze ist die Hälfte des Speicherlimits. An einer Grenze stoppt die Aufzeichnung, ohne etwas zu löschen. Danach bleiben die Daten bis zum Export oder Freigeben geschützt, höchstens {keep} Tage.","recording.keeps_running":"Läuft weiter, auch wenn diese Seite geschlossen wird.","recording.limit_hint":"Größengrenze {limit}. Die Aufzeichnung läuft auf dem Server und weiter, wenn diese Seite geschlossen wird.","recording.load_error":"Der gespeicherte Aufzeichnungszustand war nicht lesbar; ein früherer Schutz ist aufgehoben.","recording.not_persistent":"Ohne Datenbank gilt die Aufzeichnung nur bis zum nächsten Neustart.","recording.outcome.discarded":"freigegeben","recording.outcome.expired":"Schutzzeit abgelaufen","recording.outcome.exported":"exportiert und freigegeben","recording.read_only":"Starten, Beenden und Exportieren sind Administratoren vorbehalten.","recording.reason.duration":"Höchstdauer erreicht","recording.reason.manual":"von Hand beendet","recording.reason.size":"Größengrenze erreicht","recording.release":"Schutz aufheben","recording.release_note":"Ohne dein Zutun endet der Schutz am {time}.","recording.release_text":"Die aufgezeichneten Rohdaten folgen dann wieder der normalen Aufbewahrung und werden mit ihr gelöscht. Exportiere vorher alles, was du brauchst.","recording.release_title":"Schutz der Aufzeichnung aufheben?","recording.released":"Schutz aufgehoben; es gilt wieder die normale Aufbewahrung.","recording.replay":"Im Replay ist die Vollaufzeichnung gesperrt; der Export der Testdaten bleibt möglich.","recording.scope":"Umfang","recording.scope_all":"Alle Geräte aller Instanzen","recording.scope_choose":"Ausgewählte Geräte","recording.scope_selected":"{count} ausgewählte Geräte","recording.space":"{used} von {max} ({percent} %)","recording.start":"Vollaufzeichnung starten","recording.started":"Vollaufzeichnung gestartet.","recording.state.idle":"Keine Aufzeichnung","recording.state.recording":"Läuft","recording.state.stopped":"Beendet, Daten geschützt","recording.stop":"Aufzeichnung beenden","recording.stop_text":"Danach wird nichts mehr aufgezeichnet. Das Aufgezeichnete bleibt bis zum Export oder Freigeben geschützt, höchstens {days} Tage.","recording.stop_title":"Vollaufzeichnung beenden?","recording.stopped":"Vollaufzeichnung beendet.","recording.title":"Vollaufzeichnung","refresh.failed":"Nicht aktualisiert: {sources}. Die übrigen Bereiche sind aktuell.","route.auto_period":"Route wechselt oft: {changes} Wechsel in 2 h. Die Ansicht zeigt deshalb 2 h. Häufige Wechsel deuten auf mehrere gleich gute oder schwache Wege hin.","route.before_first":"vor dem ersten Route Record","route.chain.direct":"direkt","route.chain_line":"{hops} Hops · {share} · {records}× · {time}","route.changes":"Letzte Wechsel","route.changes.all":"Alle {count} Wechsel anzeigen","route.changes.from":"Bisher","route.changes.held":"Dauer bisher","route.changes.less":"Weniger Wechsel anzeigen","route.changes.time":"Zeit","route.changes.to":"Neu","route.claim":"{source}: {value} ({time})","route.current":"aktuell","route.deviates_banner":"Route möglicherweise zeitweise veraltet: In {minutes} Minuten ({pct} %) kam die Nachricht über ein anderes letztes Relais, als die gespeicherte Route erwarten lässt. Route Records kommen nur bei Änderungen.","route.direct":"direkt (ohne Relais)","route.estimated_hops":"geschätzte Hop-Zahl","route.fact.differs":"weicht ab – Route möglicherweise veraltet","route.fact.differs_now":"weicht ab","route.fact.direction":"Richtung Gerät → Coordinator; der Rückweg ist höchstens vermutlich die Umkehrung","route.fact.fits":"passt zur Route","route.fact.hops":"Hops","route.fact.last_hop":"Last Hop","route.fact.older":"älter als der Route Record, der neuere Route Record gilt","route.fact.parent":"Parent","route.fact.parent_na":"entfällt (Router leiten selbst weiter)","route.fact.parent_none":"keine Quelle nennt ihn","route.fact.path":"Pfad","route.fact.path_last_hop":"unvollständig: kein Route Record, nur der letzte Hop","route.fact.path_route":"Route Record {time} · {ago}","route.fact.path_unknown":"unbekannt: keine Pfaddaten","route.fact.searches":"Routensuchen","route.fact.searches_value":"{count} Bestätigungen „keine Route“ im Zeitraum","route.fact.signal":"Signal je Hop","route.fact.signal_measured":"{count} von {total} Abschnitten gemessen","route.fact.superseded":"Die letzte Route ({chain}) gilt nur noch als zuletzt bekannt: Die meisten späteren Nachrichten kamen über ein anderes letztes Relais.","route.history":"Verlauf der Route","route.history_empty":"Keine Pfaddaten im Zeitraum.","route.history_incomplete":"Rohdaten reichen nur bis {from} zurück. Davor zeigt der Verlauf nur die damals gültige Route, einzelne Wechsel stehen in „Letzte Wechsel“.","route.history_range":"{from} – {to}","route.hop_label":"Hop {n}","route.hop_label_unnumbered":"Hop","route.hops.no_data":"keine Daten im Zeitraum","route.hops.not_supported":"nicht unterstützt (Sammler liefert keinen letzten Hop)","route.hops.source.direct":"gemessen","route.hops.source.estimated":"geschätzt","route.hops.source.route":"geschätzt, durch Route Records bestätigt","route.hops.value":"{hops} ({relays} Relais)","route.hops_label":"Hop {from}–{to}","route.last_hop_line":"{count}× gehört · zuletzt {time}","route.legend.current":"aktuelle Kette","route.legend.deviates":"Last Hop weicht ab","route.legend.former":"frühere Kette","route.legend.last_hop_minute":"Nachricht kam über dieses letzte Relais (je Minute)","route.legend.match":"Last Hop passt","route.legend.no_chain":"Ohne Route Record ist keine Relaiskette bekannt.","route.legend.no_route":"Last Hop, Route unbekannt","route.legend.record":"Route Record bestätigt Kette","route.legend.unknown":"Route unbekannt","route.link.coordinator_origin":"vom Coordinator gemessen, Mittel aus {count} Nachrichten im Zeitraum","route.link.hears":"{owner} meldet {other} mit LQI {value}","route.link.not_reported":"{owner} meldet {other} nicht","route.link.table_origin":"Nachbartabelle · {ago}","route.link.weaker":"schwächere Richtung","route.load_failed":"Der Weg zum Coordinator konnte nicht geladen werden.","route.lqi.good":"gut","route.lqi.medium":"mittel","route.lqi.strong":"stark","route.lqi.weak":"schwach","route.lqi_value":"LQI {value}","route.node.coordinator":"Coordinator","route.node.device_line":"Gerät · {role}","route.node.last_hop":"Last Hop","route.node.relay":"Relais {n}","route.node.relay_unnumbered":"Relais","route.node.target":"Ziel","route.node.unknown":"unbekannt","route.node.unresolved":"unbekanntes Gerät (Adresse {address})","route.not_supported":"Hops und letzter Hop: nicht unterstützt. Der Sammler dieses Coordinators liefert sie nicht; der Weg bleibt unbekannt, die übrige Diagnose läuft weiter.","route.parent":"Parent","route.parent_hint":"Hinweis: Kein Parent bekannt. Weder Route Record noch Beitrittsmeldung nennen ihn, und ohne Kartenscan liegen keine Nachbartabellen vor. Bei schlafenden Akkugeräten ist das häufig und allein kein Fehler. Zuletzt gehört {heard}.","route.parent_hint_tables":"Hinweis: Kein Parent bekannt. Weder Route Record noch Beitrittsmeldung nennen ihn, und keine Nachbartabelle des letzten Kartenscans führt das Gerät als Kind. Bei schlafenden Akkugeräten ist das häufig und allein kein Fehler. Zuletzt gehört {heard}.","route.parent_presumed":"Parent (vermutet)","route.path_label":"Weg vom Gerät zum Coordinator","route.period":"Zeitraum des Wegs","route.period.14d":"14 d","route.period.1h":"1 h","route.period.24h":"24 h","route.period.2h":"2 h","route.period.7d":"7 d","route.period.custom":"im gewählten Zeitraum","route.rare":"Seltene Wege ({count})","route.receiver_hears":"{receiver} hört {sender}","route.reliability.confirmed":"gemessen","route.reliability.contradictory":"widersprüchlich","route.reliability.possibly_stale":"möglicherweise veraltet","route.reliability.suspected":"vermutet","route.reliability.unknown":"unbekannt","route.reverse_unknown":"Gegenrichtung unbekannt","route.role.coordinator":"Coordinator","route.role.end_device":"Endgerät","route.role.router":"Router","route.role.unknown":"Rolle unbekannt","route.section_unknown":"unbekannt – {why}","route.select_chain":"Diese Route im Weg zeigen","route.selected":"ausgewählt","route.selected_banner":"Frühere Route ausgewählt: gültig {from} bis {to}, laut Route Record.","route.show_current":"Aktuelle Route zeigen","route.signal_unknown":"Signal unbekannt","route.source.join":"Beitrittsmeldung","route.source.last_hop":"Last Hop am Coordinator","route.source.neighbor_table":"Nachbartabelle","route.source.none":"ohne Quelle","route.source.route_record":"Route Record","route.source.routing_table":"Routingtabelle","route.sources_note":"Quellen: Route Record (vom Gerät zum Coordinator, nur bei Änderung), Last Hop am Coordinator, Beitrittsmeldung. Nachbartabellen fragt AZD erst mit dem Kartenscan ab. Keine Sensormesswerte.","route.stripe":"Last Hop am Coordinator (je Minute)","route.stripe_line":"{minutes} Minuten mit Empfang · {deviating}× abweichend","route.subtitle":"Gerät → Parent → Relais → Coordinator","route.suspected.last_hop_estimated_two_hops":"nur vermutet: Der letzte Hop kam nach geschätzter Hop-Zahl über genau ein Relais; kein Route Record bestätigt es","route.tile.chains":"Ketten","route.tile.chains_sub":"verschiedene Relaisketten","route.tile.changes":"Wechsel","route.tile.changes_many":"mindestens {count}","route.tile.changes_sub":"in {period}","route.tile.hops":"Hops","route.tile.hops_sub":"kürzeste bis längste Route","route.tile.phase":"Längste Phase","route.tile.phase_sub":"ohne Wechsel","route.title":"Weg zum Coordinator","route.unknown_hops":"unbekannt ({count} Hops)","route.unknown_hops_none":"unbekannt (Hop-Zahl unbekannt)","route.via_last_hop":"über {name} (Last Hop)","route.why.insufficient_data":"zu wenig Daten","route.why.needs_neighbor_or_routing_table":"Nachbartabellen fragt AZD erst mit dem Kartenscan ab","route.why.no_data":"keine Daten im Zeitraum","route.why.no_frame_with_last_hop":"keine Nachricht mit letztem Hop","route.why.no_link_quality":"keine Linkqualität gemessen","route.why.no_path_data":"keine Pfaddaten im Zeitraum","route.why.no_route_record":"ohne Route Record sind die Zwischenstationen nicht bekannt","route.why.not_heard_directly_only":"der Sender kam nicht nur direkt beim Coordinator an","route.why.not_measured":"Nachbartabelle ohne LQI-Wert","route.why.not_reported":"keine der beiden Seiten meldet die andere in ihrer Nachbartabelle","route.why.not_supported":"nicht unterstützt","route.why.unavailable":"nicht verfügbar","route.why.unknown":"Grund unbekannt","routers.basis":"Zeitraum {period} · Bezugsgröße: {devices} Geräte mit Pfaddaten, {frames} Nachrichten, davon {direct} direkt","routers.basis_period":"Zeitraum {period}","routers.bottleneck":"Engpass","routers.bottleneck_banner":"Engpass: {uses} von {devices} Geräten mit Pfaddaten hängen von {name} ab (mehr als {pct} %).","routers.card.bar":"{share} der Geräte mit Pfaddaten","routers.card.basis":"Zeitraum {period} · Bezugsgröße: {devices} Geräte mit Pfaddaten","routers.card.open":"Alle Router","routers.card.title":"Aktive Router","routers.col.link":"Verbindung","routers.col.rtt":"Antwortzeit","routers.col.usage":"Nutzung","routers.critical":"Kritische Abhängigkeit (Netzgeräte: {count}): Sie hängen von genau einem Router ab, ein anderer Weg wurde im Zeitraum nicht beobachtet.","routers.critical_chip":"{count} kritisch abhängig","routers.critical_hints":"Hinweis: Endgeräte mit nur einem Router: {count}. Bei Endgeräten mit einem Parent ist das der Normalfall.","routers.critical_on":"hängt nur an {router}","routers.dependency.dependent":"abhängig","routers.dependency.occasional":"gelegentlich","routers.dev.count":"Nachrichten","routers.dev.count_value":"{count} von {total}","routers.dev.critical":"kritisch: kein anderer Weg","routers.dev.dependency":"Abhängigkeit","routers.dev.last":"zuletzt","routers.dev.name":"Gerät","routers.dev.share":"Anteil","routers.load_failed":"Die Router-Nutzung konnte nicht geladen werden.","routers.no_devices":"Keine Geräte im Zeitraum.","routers.none_with_traffic":"Kein Router war im Zeitraum letzter Hop.","routers.note":"Nutzung = Nachrichten, die über den Router als letzten Hop beim Coordinator ankamen (Sicht des Coordinators). Route Records zählen nicht als Verkehr. Abhängig: mindestens {share} % Anteil, {messages} Nachrichten und Nutzung in den letzten {hours} h (einstellbar).","routers.note.no_forwarded_traffic_observed":"kein weitergeleiteter Verkehr beobachtet","routers.note.seen_only_in_route_records":"nur als Zwischenrelais in Route Records gesehen","routers.open_router":"{name} öffnen","routers.rtt_value":"Median {p50} · p95 {p95}","routers.state.no_data":"Zu wenig Daten: Im Zeitraum kam keine Nachricht mit letztem Hop. Das heißt nicht, dass die Router nichts weiterleiten.","routers.state.not_supported":"Router-Nutzung nicht unterstützt: Der Sammler dieses Coordinators liefert keinen letzten Hop (z. B. EmberZNet). Verbindungsqualität und Antwortzeit stehen trotzdem da.","routers.title":"Router","routers.unresolved":"Unbekannte letzte Relais","routers.unresolved_line":"{count} Nachrichten","routers.usage":"{observed} von {devices} Geräten · {uses} abhängig","routers.without":"Ohne beobachteten Verkehr","rssi.source":"RSSI beim Coordinator, letzter Funkrahmen (Gerätetabelle, ZeroStack, gelesen {ago})","rssi.value":" · RSSI {value}","scenes.title":"Szenen","scenes.unnamed":"Szene {id}","settings.collector":"Sammler","settings.collector.help":"Der Sammler ist eine Erweiterung in Zigbee2MQTT. Installieren, Aktualisieren und Entfernen schickt die Erweiterung an Zigbee2MQTT; Funkverkehr entsteht dabei nicht.","settings.export":"Export und Aufzeichnung","settings.info":"Info","settings.instances":"Instanzen","settings.profiles":"Diagnoseprofile","settings.storage":"Speicher","settings.system":"System","settings.z2m":"Zigbee2MQTT","settings.z2m.help":"Log-Level und Neustart von Zigbee2MQTT. Angezeigt wird der von Zigbee2MQTT bestätigte Wert.","source.device_get":"Gerätedetails","source.device_list":"Geräteliste","source.event_list":"Ereignisse","source.instances":"Instanzen","source.other":"weitere Daten","source.status":"Systemzustand","source.storage":"Speicher-Einstellungen","source_of.azd":"in AZD gespeichert","source_of.collector":"vom Sammler beobachtet","source_of.ha":"aus Home Assistant","source_of.inventory":"aus dem Zigbee2MQTT-Inventar","source_of.none":"keine Quelle","source_of.z2m":"von Zigbee2MQTT gemeldet","state.as_of":"Stand: {time}","state.loading":"Wird geladen …","state.read_only":"Nur lesend: Änderungen sind Administratoren vorbehalten.","state.stale":"veraltet","storage.buffered":"Noch nicht geschrieben","storage.dropped":"Verworfen (Puffer voll)","storage.effective":"Tatsächlich erreicht: {value} {unit} – die Größengrenze hat gekürzt.","storage.failure":"Grund","storage.intro":"Wie lange AZD Messwerte und Ereignisse aufbewahrt und wie groß die Datenbank werden darf. Änderungen wirken ohne Neustart.","storage.invalid":"Bitte ganze Zahlen eingeben.","storage.last_flush":"Zuletzt geschrieben","storage.oldest_events":"Ältestes Ereignis","storage.oldest_raw":"Älteste Rohmessung","storage.range":"erlaubt {min} bis {max} {unit}","storage.saved":"Gespeichert.","storage.set_aside":"Beiseitegelegte beschädigte Datei","storage.setting.buffer_limit":"Puffergrenze","storage.setting.event_retention_days":"Ereignisse aufbewahren","storage.setting.flush_interval_s":"Schreibintervall","storage.setting.max_size_mb":"Größengrenze der Datenbank","storage.setting.raw_retention_hours":"Rohdaten aufbewahren","storage.setting.rollup_1h_retention_days":"Stundenwerte aufbewahren","storage.setting.rollup_5m_retention_days":"5-Minuten-Werte aufbewahren","storage.shorter_text":"Eine kürzere Aufbewahrung löscht ältere Daten beim nächsten Aufräumen endgültig.","storage.shorter_title":"Aufbewahrung verkürzen?","storage.title":"Speicher","storage.used":"Belegter Speicher","storage.used_of":"{used} von {max} belegt","sys.active_tasks":"Aktive Aufgaben","sys.background":"Hintergrundprüfungen","sys.background.help":"Fragt alle Geräte mit Netzstrom (Router und Endgeräte) regelmäßig mit einer kleinen Abfrage ab, um ein Gerät zu bemerken, das nicht mehr antwortet. Erzeugt etwas Funkverkehr; batteriebetriebene Geräte werden nie geweckt. Ein Profil kann Geräte ausnehmen.","sys.background.hour":"1 Stunde","sys.background.hours":"{count} Stunden","sys.background.interval":"Jedes Gerät höchstens alle","sys.background.switch":"Hintergrundprüfungen aktiv","sys.capabilities":"Fähigkeiten","sys.capabilities.value":"{available} verfügbar · {limited} eingeschränkt · {unsupported} nicht unterstützt","sys.cause.bridge_state_offline":"Zigbee2MQTT meldet sich offline","sys.cause.bridge_state_online":"Zigbee2MQTT meldet sich wieder online","sys.cause.broker_disconnected":"Broker getrennt","sys.cause.no_batch_since_install":"seit der Installation kein Paket","sys.cause.no_collector_batch":"kein Paket vom Sammler","sys.cause.z2m_offline":"Zigbee2MQTT offline","sys.collector.installed_no_data":"Installiert, aber keine Daten","sys.collector.quiet":"Keine Daten mehr","sys.collector.receiving":"Daten kommen an","sys.collector.setting_up":"Wird eingerichtet","sys.collector.unknown":"Unbekannt","sys.coordinator":"Coordinator","sys.core":"AZD","sys.database":"Datenbank","sys.diag_settings":"Diagnose-Einstellungen","sys.disk_life":"Verschleiß des Datenträgers laut Supervisor","sys.dropped":"{count} Nachricht(en) verworfen","sys.errors":"Interne Fehler","sys.errors.core":"{failures} in der Eigendiagnose","sys.errors.value":"Verarbeitung {ingest} · Eigendiagnose {infra} · Bewertung {diagnosis}","sys.gaps":"Erkannte Lücken","sys.gaps.last":"letzte {time}","sys.gaps.value":"{batches} Pakete verloren · {events} Ereignisse im Sammler verworfen · {transport} Nachrichten im Transport verworfen","sys.interface.diagnostics":"Diagnose-Schnittstelle (Sammler)","sys.interface.management":"Management-Schnittstelle","sys.last_telemetry":"Letzte Telemetrie","sys.management.available":"verfügbar","sys.management.not_set_up":"nicht eingerichtet","sys.management.unavailable":"nicht verfügbar","sys.management.unsupported":"nicht unterstützt","sys.medium":"Speichermedium","sys.medium.emmc":"eMMC","sys.medium.hdd":"Festplatte","sys.medium.hint":"Hinweis: Auf diesem Speichermedium schont eine kürzere Aufbewahrung der Rohdaten (jetzt {hours} h) den Speicher. Geändert wird nichts automatisch.","sys.medium.hint_link":"Zur Aufbewahrung","sys.medium.nvme":"NVMe","sys.medium.sd_card":"SD-Karte","sys.medium.ssd":"SATA-SSD","sys.medium.uncertain":"Erkennung unsicher","sys.medium.unknown":"Unbekannt","sys.medium.usb":"USB (nicht sicher unterscheidbar)","sys.medium.virtual":"Virtuelles Laufwerk","sys.messages":"Nachrichten pro Minute","sys.messages.too_little":"zu wenig Daten: erst {covered} von {window} vollen Minuten erfasst","sys.messages.value":"MQTT {mqtt} · Sammler-Beobachtungen {collector}","sys.mode.production":"Betrieb","sys.mode.replay":"Wiedergabe","sys.mode.test":"Test","sys.no_data":"Keine Eigendiagnose verfügbar.","sys.origin.decision":"Nutzerentscheidung","sys.origin.former":"aus dem Altprojekt","sys.origin.new":"Annahme","sys.processing":"Verarbeitung in AZD","sys.processing.value":"{p50} ms typisch · {p95} ms schlechteste","sys.queue":"Warteschlange","sys.queue.none":"nicht verfügbar (keine eigene Warteschlange oder nicht verbunden)","sys.queue.value":"{queued} von höchstens {limit} Nachrichten warten","sys.threshold.azd_gap_min_s":"AZD-Stillstand als Lücke ab","sys.threshold.bridge_busy_p99_ms":"Zigbee2MQTT ausgelastet ab (p99)","sys.threshold.bridge_late_min_samples":"Zigbee2MQTT langsam: Mindestwerte","sys.threshold.bridge_late_p95_ms":"Zigbee2MQTT langsam ab (p95)","sys.threshold.capture_silence_s":"Erfassung gestört nach Stille von","sys.threshold.changed":"geändert","sys.threshold.collector_setup_s":"Sammler: Einrichtungszeit","sys.threshold.coordinator_check_timeout_s":"Frist der Routerprüfung","sys.threshold.default":"Standard {value}","sys.threshold.flags_window_min":"Netzhinweise: Fenster","sys.threshold.hang_baseline_min":"Hänger: Vergleichszeitraum","sys.threshold.hang_baseline_min_frames":"Hänger: Mindestverkehr im Vergleich","sys.threshold.hang_failed_pct":"Hänger: Anteil fehlgeschlagener Sendungen","sys.threshold.hang_frame_rate_pct":"Hänger: Funkverkehr unter","sys.threshold.hang_min_sends":"Hänger: Mindestzahl Sendungen","sys.threshold.hang_srsp_timeouts":"Hänger: SRSP-Zeitüberschreitungen","sys.threshold.hang_window_min":"Hänger: Fenster","sys.threshold.health_check_timeout_s":"Frist der Erreichbarkeitsprüfung","sys.threshold.health_stale_min":"bridge/health veraltet nach","sys.threshold.host_duplicates_min":"Host: doppelte Sendungen","sys.threshold.host_rejections_min":"Host: Parameter-Ablehnungen","sys.threshold.host_window_min":"Host: Fenster","sys.threshold.mass_outage_min_devices":"Massenausfall: Mindestzahl Geräte","sys.threshold.mass_outage_pct":"Massenausfall: Anteil der Geräte","sys.threshold.mass_outage_window_s":"Massenausfall: Zeitfenster","sys.threshold.mqtt_slow_min_samples":"MQTT langsam: Mindestwerte","sys.threshold.mqtt_slow_p95_ms":"MQTT langsam ab (p95)","sys.threshold.stabilization_min":"Stabil nach","sys.thresholds":"Schwellen der Infrastrukturregeln","sys.thresholds.help":"Ab wann AZD ein Problem der Infrastruktur statt einzelner Geräte annimmt. Jeder Wert nennt seine Herkunft.","sys.thresholds.invalid":"{name}: bitte eine ganze Zahl eingeben.","sys.thresholds.kept":"Die bisherigen Werte gelten weiter.","sys.thresholds.reset":"Alle auf Standard","sys.thresholds.saved":"Gespeichert.","sys.version":"Version","sys.versions":"Versionen","sys.versions.value":"Sammler {collector} · Zigbee2MQTT {z2m} · herdsman {herdsman} · Coordinator-Firmware {firmware}","sys.warning.collector_copy":"Weitere Kopie des Sammlers unter anderem Namen ({names}); Zigbee2MQTT lädt womöglich die alte","sys.warnings":"Warnungen","sys.warnings.none":"keine","sys.writes":"Schreibmenge","sys.writes.reason.not_readable":"nicht lesbar","sys.writes.reason.too_little_data":"noch zu wenig Daten","sys.writes.value":"{amount} pro Tag (ganzes Laufwerk)","sys.zerostack":"ZeroStack-Telemetrie","sys.zerostack.check":"Auf ZeroStack prüfen","sys.zerostack.check_failed":"letzte Prüfung ohne Antwort des Coordinators","sys.zerostack.checked":"geprüft {time}","sys.zerostack.dup_off":"Duplikatzähler nach drei Fehlern abgeschaltet","sys.zerostack.help":"Zusätzliche Messwerte direkt aus einer ZeroStack-Firmware. „Auf ZeroStack prüfen“ fragt den Coordinator einmal (wie beim Start von Zigbee2MQTT, kein Funkverkehr).","sys.zerostack.help_on":"ZeroStack ist bestätigt. Eingeschaltet meldet der Coordinator Wiederholungen und Signal beim ersten Funksprung, seine Gerätetabelle und verworfene Duplikate. Kein zusätzlicher Funkverkehr; standardmäßig aus.","sys.zerostack.no_answer":"Der Sammler hat nicht rechtzeitig geantwortet. Der Zustand wird nachgetragen, sobald er sich meldet.","sys.zerostack.nodes":"{n} Geräte beim Coordinator","sys.zerostack.overflow":"Duplikatzähler übergelaufen: {n} nicht erfasst (24 h)","sys.zerostack.reason.collector_outdated":"Sammler zu alt, bitte aktualisieren","sys.zerostack.reason.no_collector":"kein Sammler","sys.zerostack.reason.not_zerostack":"Coordinator ohne ZeroStack","sys.zerostack.reason.not_zstack":"nur mit Z-Stack-Coordinator","sys.zerostack.reason.waiting":"warte auf den Sammler","sys.zerostack.state.error":"Fehler","sys.zerostack.state.not_checked":"nicht geprüft","sys.zerostack.state.off":"aus","sys.zerostack.state.on":"an","sys.zerostack.state.refused":"abgelehnt (bis Neustart aus)","sys.zerostack.state.starting":"wird eingeschaltet","sys.zerostack.state.unavailable":"nicht verfügbar","sys.zerostack.state.unsupported":"vom Coordinator nicht unterstützt","sys.zerostack.switch":"Telemetrie einschalten","sys.zerostack.topo":"Gerätetabelle gelesen {time}","sys.zerostack.topo_off":"Gerätetabelle nach drei Fehlern abgeschaltet","task.type.background_check":"Hintergrundprüfung","task.type.device_read":"Vom Gerät abrufen","task.type.device_test":"Gerätetest","task.type.e2e_test":"Ende-zu-Ende-Test","task.type.energy_scan":"Energy Scan","task.type.network_map":"Netzwerkkarte","task.type.network_test":"Routertest","task.type.wake_test":"Wake-up-Test","tasks.all_history":"Ganzer Verlauf","tasks.cancel":"Abbrechen","tasks.cancel_label":"{task} abbrechen","tasks.cancelled.instance_stopped":"abgebrochen (Instanz neu geladen oder entfernt)","tasks.cancelled.restart":"abgebrochen (Neustart)","tasks.cancelled.user":"abgebrochen (von Hand)","tasks.col.duration":"Dauer","tasks.col.result":"Ergebnis","tasks.col.scope":"Umfang","tasks.col.time":"Zeit","tasks.col.type":"Art","tasks.details":"Details","tasks.details_label":"Details zu {task}","tasks.duration.min_s":"{min} min {s} s","tasks.duration.observed":"–","tasks.duration.unknown":"–","tasks.explain":"Nur eine funkintensive Aufgabe je Zigbee-Netz läuft gleichzeitig; wartende starten danach automatisch in der angezeigten Reihenfolge. Das Warten auf freien Funk zählt nicht zur Antwortzeit des Geräts.","tasks.filter.all":"Alle","tasks.filter.errors":"nur mit Fehlern","tasks.filter.label":"Verlauf filtern","tasks.filter.observed":"auch Z2M-Oberfläche","tasks.history.explain":"Abgebrochene und fehlgeschlagene Aufgaben bleiben im Verlauf. Anfragen der Z2M-Oberfläche sieht AZD nur an ihrer Antwort; ihre Dauer ist unbekannt. Der Verlauf ist von den Ereignissen getrennt und übersteht Neustarts.","tasks.history.none":"Im gewählten Zeitraum ist keine Aufgabe abgeschlossen.","tasks.intro.history":"Alle abgeschlossenen Abfragen, Scans und Tests an einer Stelle.","tasks.intro.running":"Abfragen, Scans und Tests laufen im Hintergrund weiter, auch wenn die Seite geschlossen wird.","tasks.journal_error":"Das Aufgabenjournal war unlesbar und wurde beiseitegelegt (Dateiendung .broken). Der bisherige Verlauf fehlt deshalb.","tasks.more":"Weitere laden","tasks.none_recent":"Noch keine Aufgabe beendet.","tasks.none_running":"Gerade läuft keine Aufgabe. Eine Aufgabe startet zum Beispiel mit „Vom Gerät abrufen“ im Gerätedetail.","tasks.not_persistent":"Diese Laufzeit hat keinen Speicherort für das Journal: Aufgaben und Verlauf gelten nur bis zum nächsten Neustart.","tasks.open_device":"Gerät ansehen","tasks.origin.azd":"AZD","tasks.origin.observed":"Z2M-Oberfläche · nur beobachtet · Zeit = Ende","tasks.period.24h":"24 h","tasks.period.30d":"30 d","tasks.period.7d":"7 d","tasks.progress":"{done} von {total}","tasks.progress_label":"Fortschritt von {task}","tasks.queue_position":"Platz {n} in der Warteschlange","tasks.radio.busy":"Funk belegt durch „{task}“ (gestartet {since})","tasks.radio.explain":"Nur eine funkintensive Aufgabe gleichzeitig. Wartende Aufgaben starten danach automatisch in dieser Reihenfolge.","tasks.reason.coordinator_failed":"Coordinator-Fehler beim Scan","tasks.reason.internal":"Interner Fehler, siehe Protokoll","tasks.reason.service_failed":"Zigbee2MQTT ließ sich nicht steuern","tasks.reason.service_state_unknown":"Zustand von Zigbee2MQTT unbekannt","tasks.reason.timeout":"Höchstdauer der Aufgabe erreicht","tasks.reason.z2m_not_back":"Zigbee2MQTT kam nicht zurück","tasks.recent":"Zuletzt beendet","tasks.recovered":"{count} Aufgaben wurden durch einen Neustart von AZD abgebrochen. Nichts wurde automatisch neu gestartet.","tasks.recovered_one":"1 Aufgabe wurde durch einen Neustart von AZD abgebrochen. Nichts wurde automatisch neu gestartet.","tasks.result.energy_saved":"Messung gespeichert","tasks.result.map":"{nodes} Geräte · {links} Verbindungen","tasks.result.read":"{answered}/{total} beantwortet","tasks.result.read_failed":"{count} fehlgeschlagen","tasks.result.test":"{answered}/{total} beantwortet","tasks.running":"Läuft","tasks.scope.network":"ganzes Netz","tasks.scope.network_no_routes":"ganzes Netz, ohne Routen","tasks.scope.network_routes":"ganzes Netz, mit Routen","tasks.started":"gestartet {time}","tasks.state.cancelled":"abgebrochen","tasks.state.failed":"fehlgeschlagen","tasks.state.running":"läuft","tasks.state.succeeded":"fertig","tasks.state.timed_out":"Zeitüberschreitung","tasks.state.waiting":"wartet","tasks.tab.history":"Verlauf","tasks.tab.running":"Laufend und wartend","tasks.tab.running_count":"Laufend und wartend ({count})","tasks.tabs":"Bereiche der Aufgaben","tasks.times.queue":"Warten auf Funk {value}","tasks.times.radio":"davon Adapter und Funk {value} (Sammler)","tasks.times.radio_missing":"Zeit in Adapter und Funk nicht gemessen (kein Sammler-Wert)","tasks.times.response":"Antwort {value} (gemessen in AZD)","tasks.times.wake":"Warten auf Aufwachen {value}","tasks.times.z2m":"Zigbee2MQTT und MQTT {value} (berechnet)","tasks.wait.device_asleep":"wartet auf Aufwachen des Geräts · belegt keinen Funk · höchstens bis {until}","tasks.wait.radio_busy":"wartet auf freien Funk · Grund: „{task}“ läuft","tasks.wait.starting":"startet …","tasks.waiting":"Wartet","tests.again":"Erneut testen","tests.all_history":"Alle im Verlauf","tests.background.checking":"prüft","tests.background.explain":"Fragt einzelne Geräte mit Netzstrom in großem Abstand ab, nie während eines Tests oder einer anderen Aufgabe. Ein Profil kann Geräte ausnehmen. Abstand und Schalter auch unter Einstellungen → System.","tests.background.kept":"Ergebnisse und letzte Prüfungen bleiben über Neustarts erhalten.","tests.background.last":"Zuletzt: {device} um {time} · {result}","tests.background.memory":"Ergebnisse bleiben nur bis zum Neustart.","tests.background.paused.after_task":"pausiert: kurz nach einer Aufgabe","tests.background.paused.no_candidates":"kein geeignetes Gerät (Netzstrom, interviewt, abrufbarer Wert, vom Profil nicht ausgenommen)","tests.background.paused.off":"ausgeschaltet","tests.background.paused.radio_busy":"pausiert: Funk belegt","tests.background.paused.settling":"pausiert: Netz kommt nach dem Start zur Ruhe","tests.background.paused.task_active":"pausiert: andere Aufgabe läuft","tests.background.paused.unavailable":"pausiert: Zigbee2MQTT nicht erreichbar","tests.background.paused.wake_test":"pausiert: Wake-up-Test läuft","tests.background.state":"Abstand {interval} je Gerät · {candidates} Geräte geeignet · {checks} Prüfungen","tests.background.switch":"Geräte im Hintergrund prüfen","tests.background.title":"Hintergrundprüfungen","tests.code.busy":"Coordinator ausgelastet, nicht das Gerät","tests.code.coordinator_timeout":"Coordinator hat die Anfrage nicht angenommen, nicht das Gerät","tests.code.needs_collector":"nur mit Sammler testbar","tests.code.not_readable":"kein abrufbarer Wert","tests.code.other":"Fehler von Zigbee2MQTT, den AZD nicht einordnen kann","tests.code.other_status":"Status des Coordinators, den AZD nicht kennt (Code in Klammern)","tests.code.timeout":"keine Antwort in der Wartezeit","tests.col.median":"Median","tests.col.queries":"{count} Abfragen","tests.col.result":"Ergebnis","tests.col.router":"Router","tests.details":"Details","tests.device.button":"Gerät testen","tests.device.details":"Testergebnis","tests.device.last":"Letzter Test {time}:","tests.device.running":"Test läuft …","tests.device.wake_button":"Wake-up-Test","tests.device.wake_cancel":"Wake-up-Test abbrechen","tests.device.wake_running":"Wake-up-Test wartet auf das Gerät …","tests.e2e.azd":"AZD","tests.e2e.button":"Ende-zu-Ende testen","tests.e2e.help":"Fragt {device} (Router nahe am Coordinator) einmal ab und teilt die Zeit auf.","tests.e2e.mqtt_note":"MQTT lässt sich ohne Zeitstempel des Brokers nicht von Zigbee2MQTT trennen.","tests.e2e.no_target":"Kein erreichbarer Router mit abrufbarem Wert bekannt.","tests.e2e.ok":"Antwort erhalten","tests.e2e.radio":"Funk (Sammler)","tests.e2e.radio_missing":"nur mit Sammler","tests.e2e.title":"Ende-zu-Ende-Test","tests.e2e.total":"Gesamt","tests.e2e.z2m_mqtt":"Zigbee2MQTT und MQTT","tests.error.battery_device":"Batteriegerät: bitte den Wake-up-Test verwenden, das Gerät schläft meist.","tests.error.mains_device":"Gerät mit Netzstrom: bitte „Gerät testen“ verwenden.","tests.error.needs_collector":"Das Gerät hat keinen Wert, den man abfragen kann. Testen lässt es sich nur mit installiertem Sammler.","tests.error.no_routers":"Kein Router gefunden, der sich testen lässt.","tests.error.not_readable":"Zigbee2MQTT kennt für dieses Gerät keinen abrufbaren Wert; ein Test ist nicht möglich.","tests.explain":"Abfrageweg: {channel} (Zigbee2MQTT liest einen Wert des Geräts). Die Antwortzeit enthält MQTT und Zigbee2MQTT; die reine Funkzeit steht nur mit Sammler bereit. Meldet ein Gerät während der Abfrage von sich aus, zählt das als Antwort; Zeiten unter wenigen Millisekunden sind deshalb mit Vorsicht zu lesen.","tests.failures.explain":"Gezählt aus Tests und Hintergrundprüfungen je Gerät.","tests.failures.none":"Keine Fehlercodes ({tasks} Tests ausgewertet).","tests.failures.title":"Fehlercodes der letzten 7 Tage","tests.flag.failing":"antwortet nicht","tests.flag.slow":"langsam","tests.flag.unreliable":"unzuverlässig","tests.flag.watch":"beobachten","tests.hint.first_slow":"erste Antwort deutlich langsamer (Weg wurde vermutlich neu gesucht)","tests.instance":"Gezeigt wird die Instanz „{name}“; eine andere oben wählen.","tests.intro":"Gezielte Abfragen an Geräte: Antwortzeit, Fehlercode und Bewertung nach dem Profil des Geräts. Jeder Test startet nur auf Knopfdruck und erzeugt Funkverkehr.","tests.kind.device":"Gerät testen","tests.kind.device_help":"{queries} Abfragen an ein Gerät mit Netzstrom","tests.kind.network":"Router testen","tests.kind.network_help":"{routers} Router, davon {offline} offline","tests.kind.wake":"Wake-up-Test","tests.kind.wake_help":"Batteriegerät: wartet auf {samples}× Aufwachen","tests.kpi.answers":"Antworten","tests.kpi.median":"Median","tests.kpi.slowest":"Langsamste","tests.kpi.unanswered":"Ohne Antwort","tests.more.title":"Weitere Prüfungen","tests.network.all":"{count} Router mit {queries}/{queries} anzeigen","tests.network.confirm_text":"Jeder Router wird nacheinander mehrfach abgefragt. Der Funk ist in dieser Zeit für andere Aufgaben belegt.","tests.network.confirm_title":"Alle Router testen?","tests.network.fewer":"Nur auffällige Router zeigen","tests.offline_suspected":"vermutlich offline (auch passiv nicht gehört)","tests.open_device":"Gerät öffnen","tests.phase.answer":"Gerät ist wach: Abfrage läuft · wartet seit {waited} (Zeitlimit {timeout}) · Test endet spätestens {until}","tests.phase.query":"Abfrage {query}/{queries} an {device} · wartet seit {waited} auf Antwort (Zeitlimit {timeout})","tests.phase.query_late":"Abfrage {query}/{queries} an {device} · keine Antwort im Zeitlimit {timeout} · wartet seit {waited}, noch höchstens {left} auf eine späte Meldung von Zigbee2MQTT","tests.phase.wake":"Probe {sample}/{samples}: wartet auf Aufwachen · belegt keinen Funk · höchstens bis {until}","tests.query.basic_read":"Abgefragt: Grundabfrage (zclVersion), weil das Gerät keinen anderen Wert hat. Die Antwortzeit misst der Sammler.","tests.query.basic_read_short":"Grundabfrage","tests.radio.busy":"Funk belegt: „{task}“ seit {since}; der Test wartet in der Reihe","tests.radio.free":"Funk frei","tests.read_only":"Nur Lesen: Tests starten dürfen nur Nutzer mit Schreibrecht.","tests.recent":"Zuletzt fertig","tests.recent_none":"Noch kein Test gelaufen.","tests.refused.already_running":"Läuft schon: „{task}“","tests.refused.other":"Nicht gestartet: {reason}","tests.refused.too_many_tasks":"Zu viele Aufgaben in der Reihe; bitte später erneut versuchen","tests.refused.too_soon":"Nächster Routertest ab {time} möglich","tests.refused.wake_limit":"Zu viele Geräte warten schon auf das Aufwachen; bitte einen Test beenden","tests.replay":"Wiedergabe: Tests sind gesperrt, es werden nur aufgezeichnete Ergebnisse gezeigt.","tests.result.answered":"Ergebnis {answered}/{total}","tests.result.finished":"fertig {time}","tests.result.hint":"Auffällig: {text}","tests.result.median":"Median {value}","tests.result.none":"Noch keine Ergebnisse.","tests.result.partial":"Zwischenstand","tests.result.title":"Ergebnis","tests.routes.button":"Routing-Tabellen abfragen","tests.routes.confirm_text":"Zigbee2MQTT fragt jeden Router nach seinen Tabellen. Das erzeugt viel Funkverkehr und kann einige Minuten dauern.","tests.routes.confirm_title":"Routing-Tabellen abfragen?","tests.routes.help":"Fragt bei allen Routern Nachbar- und Routing-Tabellen ab und aktualisiert die Netzwerkkarte. Ohne Abfragekanal des Sammlers übernimmt das Zigbee2MQTT in einem Stück: ohne Reihenfolge nach Erreichbarkeit und ohne Merken von Routern ohne Routing-Tabelle.","tests.routes.started":"Abfrage gestartet; die Ergebnisse erscheinen in der Netzwerkkarte","tests.routes.title":"Routing-Tabellen abfragen","tests.running":"Laufende Tests","tests.scope.routers":"alle Router","tests.scope.selection":"{count} Router","tests.show":"anzeigen","tests.start.button":"Test starten","tests.start.device":"Gerät","tests.start.kind":"Art des Tests","tests.start.network_note":"Router ohne Lebenszeichen kommen zuletzt; zwischen zwei Routertests liegt ein Mindestabstand.","tests.start.pick_hint":"Ohne Auswahl werden alle Router getestet.","tests.start.pick_routers":"Einzelne Router auswählen","tests.start.routers":"{count} Router werden nacheinander abgefragt.","tests.start.routers_chosen":"{count} ausgewählte Router werden nacheinander abgefragt.","tests.start.title":"Test starten","tests.started":"Test gestartet","tests.task_state":"Test {state}","tests.verdict.failed":"auffällig","tests.verdict.insufficient":"zu wenige Antworten für eine Bewertung","tests.verdict.passed":"unauffällig","tests.wake.note":"Bei schlafenden Geräten zählt eine lange Wartezeit nicht als langsam; bewertet wird nur die Antwort nach dem Aufwachen.","tests.wake.open":"offen","tests.wake.sample":"Probe {n}","tests.wake.sample_times":"Wartezeit aufs Aufwachen {wake} · auf Funk {radio}","tests.wake.samples":"Proben","tests.wake.slots":"Wartende Geräte: {used} von höchstens {limit} (Tests und Abrufe zusammen)","tests.wake.title":"Wake-up-Tests","title.device":"Gerät","title.devices":"Geräte","title.diagnosis":"Diagnose","title.events":"Ereignisse","title.log":"Zigbee2MQTT-Log","title.map":"Netzwerkkarte","title.overview":"Übersicht","title.profiles":"Diagnoseprofile","title.radio":"Funkanalyse","title.routers":"Router","title.settings":"Einstellungen","title.tasks":"Aufgaben","title.tests":"Tests","unit.batches":"Pakete","unit.count":"Mal","unit.days":"Tage","unit.dbm":"dBm","unit.events":"Ereignisse","unit.gib":"GiB","unit.hops":"Hops","unit.hours":"Stunden","unit.lqi":"LQI","unit.mb":"MB","unit.mib":"MiB","unit.minutes":"min","unit.ms":"ms","unit.percent":"%","unit.raw":"Rohwert","unit.s":"s","unit.seconds":"Sekunden","unit.values":"Messwerte","value.missing":"nicht verfügbar","value.no":"nein","value.off":"aus","value.on":"ein","value.yes":"ja","zs.ack_signal":"Signal der Bestätigung Ø {mean} (min. {min}, {n} Werte)","zs.ack_signal_none":"kein Signal der Bestätigung","zs.coordinator_view":"Sicht des Coordinators ({time}): letzter Sprung {last_hop}, {hops} Sprünge, RSSI {rssi}, LQI {lqi}, Alter {age}","zs.direct":"direkt","zs.duplicates":"Verworfene Duplikate: {aps} APS, {nwk} NWK","zs.first_hop":"Erster Funksprung: {retried} von {sent} Sendungen wiederholt ({pct}), {noack} ohne Bestätigung, {aps} APS-Wiederholungen","zs.note.dup_repeats":"Wiederholte Nachrichten","zs.note.link_retries":"Coordinator-Wiederholungen","zs.note.weak_signal":"Schwaches Signal","zs.source":"Coordinator (ZeroStack)","zs.view_note":"Aus der Gerätetabelle des Coordinators zum Lesezeitpunkt; nicht mit den gemessenen Sprüngen oben vermischt."}});var Z7=C7((We,g6)=>{g6.exports={"action.back":"Back","action.cancel":"Cancel","action.close":"Close","action.dismiss":"Dismiss notice","action.less":"less","action.menu":"Menu","action.more":"more","action.refresh":"Refresh","action.reset":"Discard","action.save":"Save","action.state.confirmed":"Confirmed: Zigbee2MQTT carried out the action.","action.state.no_text":"no reason given","action.state.pending":"Pending: the battery device did not answer, it is probably asleep. The change takes effect only once the device accepts it at its next activity; otherwise wake the device (e.g. press its button) and repeat the action. This is not an error.","action.state.rejected":"Rejected by Zigbee2MQTT: {text}","action.state.running":"Running …","band.add_instance":"Add a Zigbee2MQTT instance under Settings → Instances.","band.collector.bad":"collector data faulty","band.collector.ok":"collector delivers data","band.collector.unknown":"no collector data yet","band.collector.warn":"collector data stopped","band.devices":"Devices","band.headline.bad":"Connection problem","band.headline.ok":"Collection running","band.headline.unknown":"State not known yet","band.headline.warn":"Collection limited","band.instances_connected":"Instances connected","band.mqtt.bad":"MQTT disconnected","band.mqtt.ok":"MQTT connected","band.mqtt.unknown":"MQTT state unknown","band.mqtt.warn":"MQTT limited","band.no_instances":"No instance set up","band.offline":"offline","band.rating.critical":"Critical","band.rating.warning":"Warning","band.rating.watch":"Worth a look","band.routers":"Routers","band.sentence":"{mqtt} · {z2m} · {collector}","band.z2m.bad":"Zigbee2MQTT offline","band.z2m.ok":"Zigbee2MQTT online","band.z2m.unknown":"Zigbee2MQTT state unknown","band.z2m.warn":"Zigbee2MQTT limited","banner.collector.link":"Installation guide","banner.collector.settings":"To the collector in the settings","banner.collector.text":"extended measurements are missing, device management works.","banner.collector.title":"Collector not installed","banner.collector_update.text":"installed {installed}, shipped {bundle}. The update sends nothing to devices.","banner.collector_update.title":"Collector update available","banner.replay":"Replay – no live data, actions locked.","bindings.col.cluster":"Cluster","bindings.col.source":"Source","bindings.col.target":"Target","bindings.endpoint":"endpoint {endpoint}","bindings.explain":"From the Zigbee2MQTT inventory, without radio queries. A binding to the coordinator means: the device reports to Zigbee2MQTT.","bindings.group":"Group {name}","bindings.none":"No bindings.","bindings.orphaned":"orphaned","bindings.to_z2m":"Zigbee2MQTT (coordinator)","bridge.availability":"Availability check","bridge.channel":"Radio channel","bridge.coordinator":"Coordinator","bridge.coordinator_value":"{type}, revision {revision}","bridge.log_level":"Zigbee2MQTT log level","bridge.log_level.debug":"Debug","bridge.log_level.error":"Error","bridge.log_level.info":"Info","bridge.log_level.warning":"Warning","bridge.log_level_apply":"Apply","bridge.log_level_help":"Shown is the value Zigbee2MQTT confirmed.","bridge.nav":"Device management","bridge.nav.devices":"{count} devices","bridge.nav.devices_offline":"{count} devices, {offline} offline","bridge.nav.groups":"{count} groups","bridge.no_data":"No data received from Zigbee2MQTT yet.","bridge.permit_join":"Pairing","bridge.permit_join.closed":"closed","bridge.permit_join.open":"open","bridge.restart":"Restart Zigbee2MQTT","bridge.restart_required":"Zigbee2MQTT reports: restart required.","bridge.restart_text":"Zigbee2MQTT “{name}” restarts. Until it runs again no Zigbee messages are processed; devices cannot be controlled for a short time.","bridge.restart_title":"Restart Zigbee2MQTT?","bridge.title":"Zigbee2MQTT","bridge.version":"Version","capability.ash_errors":"ASH errors","capability.confirm_time":"Confirmation time","capability.coordinator_reset":"Coordinator restart","capability.frames":"Received radio frames","capability.hops":"Last hop and radius","capability.join_parent":"Parent at join","capability.management":"Management of Zigbee2MQTT","capability.ncp_errors":"NCP errors","capability.network_status":"Network status","capability.reason.adapter":"adapter {adapter}","capability.reason.adapter_no_stream":"adapter {adapter} offers no Z-Stack byte stream","capability.reason.addon_found":"Zigbee2MQTT add-on {slug} ({state}) detected; the energy scan uses it once it is chosen in AZD","capability.reason.attribute_output":"advanced.output is attribute: no device state message to time","capability.reason.ember_ash":"error counters of the host's ASH layer","capability.reason.ember_confirm":"from ezspSendUnicast to its messageSent","capability.reason.ember_frames":"EmberZNet incoming message callback (LQI and RSSI)","capability.reason.ember_join":"EmberZNet trust center join callback","capability.reason.ember_ncp":"ASH fatal errors and EZSP reset requests","capability.reason.ember_network":"EmberZNet network status callback","capability.reason.ember_no_hops":"EmberZNet reports no last hop or radius per frame","capability.reason.ember_no_reset":"EmberZNet sends no reset indication; serial link failures are ncp_errors","capability.reason.ember_no_unpi":"UNPI framing is Z-Stack only; EmberZNet reports ash_errors","capability.reason.ember_only":"only the EmberZNet adapter reports this","capability.reason.ember_route":"EmberZNet route record callback","capability.reason.ember_rssi":"EmberZNet lastHopRssi of every frame","capability.reason.ember_sent":"EmberZNet messageSent (SLStatus)","capability.reason.ember_stack":"EmberZNet stack status callback","capability.reason.ezsp_missing":"zigbee-herdsman's Ezsp has no {name}","capability.reason.firmware_hops":"the firmware appends last hop and radius","capability.reason.firmware_no_hops":"the firmware appends no last hop and radius","capability.reason.no_ash_counters":"zigbee-herdsman's ASH layer has no readable counters","capability.reason.no_attempts":"only the Z-Stack adapter reports send attempts","capability.reason.no_confirm":"only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)","capability.reason.no_ezsp":"zigbee-herdsman's EmberAdapter has no ezsp layer","capability.reason.no_frame_source":"no source for received frames","capability.reason.no_frame_yet":"no frame received yet","capability.reason.no_ncp_events":"zigbee-herdsman's EZSP and ASH layers emit no events","capability.reason.no_publish":"Zigbee2MQTT offers no publish event or entity lookup","capability.reason.no_rssi":"the coordinator reports no RSSI per frame","capability.reason.no_send_method":"the adapter's send method was not found","capability.reason.no_stream":"no readable Z-Stack byte stream","capability.reason.no_supervisor":"no Home Assistant Supervisor","capability.reason.no_z2m_addon":"no Zigbee2MQTT add-on installed","capability.reason.not_installed":"not installed","capability.reason.old_herdsman":"zigbee-herdsman offers no adapter.transport (before 11.0.0)","capability.reason.report_to_state":"report frame to published device state","capability.reason.several_addons":"several Zigbee2MQTT add-ons ({slugs}); assignment to instances follows later","capability.reason.some_hops":"only some frames carry last hop and radius","capability.reason.supervisor_not_ready":"Supervisor data not ready yet","capability.reason.unpi_dropped":"dropped UNPI frames","capability.reason.z2m_messages":"Zigbee2MQTT device messages (LQI only)","capability.reason.zcl_sequence":"ZCL transaction numbers of received frames","capability.reason.zs_needs_zstack":"only a Z-Stack coordinator can be asked","capability.reason.zs_no":"the coordinator does not report MT_CAP_ZS","capability.reason.zs_table_rssi":"only the last frame per device, from the coordinator's device table (ZeroStack, read regularly)","capability.reason.zs_unchecked":"not checked yet; start the check under Settings → System","capability.reason.zs_yes":"the coordinator reports MT_CAP_ZS","capability.reason.zstack_attempts":"Z-Stack send attempts","capability.reason.zstack_confirm":"Z-Stack AF_DATA_CONFIRM","capability.reason.zstack_join":"Z-Stack ZDO_TC_DEV_IND","capability.reason.zstack_reset":"Z-Stack SYS_RESET_IND","capability.reason.zstack_route":"Z-Stack source route indications","capability.reason.zstack_stream":"Z-Stack byte stream","capability.retries":"Retries","capability.round_trips":"Response times","capability.route_records":"Route records","capability.rssi":"Signal strength (RSSI)","capability.send_status":"Send status","capability.sequence":"Transaction numbers","capability.stack_status":"Stack status","capability.transport_errors":"Transport errors","capability.z2m_processing":"Processing in Zigbee2MQTT","capability.zerostack":"ZeroStack extensions","caps.group.available":"Available","caps.group.missing":"Not available","caps.group.other_adapter":"Only with another adapter (e.g. EmberZNet)","caps.group.partial":"Limited or not yet known","caps.none":"No capabilities reported yet.","caps.state.available":"available","caps.state.limited":"limited","caps.state.other_adapter":"other adapter","caps.state.unknown":"unknown","caps.state.unsupported":"not supported","caps.title":"Capabilities","chart.answers":"{n} answers","chart.col.answers":"Answers","chart.col.state":"State","chart.col.time":"Time slice","chart.col.unanswered":"Unanswered","chart.describe.keys":"Arrow keys show the values per time slice","chart.describe.marks":"{outages} slices with an outage, {gaps} not recorded","chart.legend.few":"fewer than {min} values","chart.legend.gap":"Break in the line: no values","chart.legend.not_recorded":"not recorded","chart.legend.outage":"Outage (no answer)","chart.median":"Median","chart.note":"Measured by the collector; {width} per point. Median and p95 from duration classes (accuracy: one class width).","chart.p95":"p95","chart.state.insufficient_data":"Too few values ({n} of at least {min})","chart.state.no_data":"No request","chart.state.no_rtt":"No response time measured","chart.state.not_recorded":"Not recorded","chart.state.ok":"Values available","chart.state.outage":"Outage: none of {count} requests answered","chart.table":"Values as a table","chart.title":"Response times","chart.unanswered":"{count} of {attempts} requests unanswered","chart.zoom_hint":"Drag over a range to zoom in; double-click resets.","chart.zoom_reset":"Reset zoom","chart.zoomed":"Range {from} – {to}","collector.batches_accepted":"Accepted batches","collector.batches_bad_time":"Batches with implausible time","collector.batches_late":"Late batches","collector.batches_lost":"Lost batches","collector.batches_rejected":"Rejected batches","collector.collector_dropped_events":"Events dropped by the collector","collector.events_accepted":"Accepted events","collector.events_bad_time":"Events with implausible time","collector.events_invalid":"Invalid events","collector.events_unknown_type":"Events of unknown type","collector.events_unresolved_device":"Events without a known device","collector.internal_errors":"Internal processing errors","collector.last_rejection":"Last rejection reason","collector.no_problems":"No discarded or doubtful data.","collector.observations_created":"Measurements created","collector.title":"Data collection","collector_install.blocked.bundle_missing":"This AZD installation contains no collector.","collector_install.blocked.external_js_disabled":"Zigbee2MQTT does not allow external extensions (advanced.enable_external_js: false). Change the setting in Zigbee2MQTT and restart it, or install the collector by hand.","collector_install.blocked.no_connection":"No MQTT connection; installing is possible again once it is up.","collector_install.blocked.other":"Installing from AZD is not possible right now.","collector_install.blocked.z2m_offline":"Zigbee2MQTT is offline; installing is possible again once it is online.","collector_install.blocked.z2m_too_old":"Zigbee2MQTT {version} is too old; the collector needs Zigbee2MQTT 2.x.","collector_install.blocked.z2m_unknown":"Zigbee2MQTT has not reported yet; installing is possible afterwards.","collector_install.checksum":"Checksum","collector_install.checksum_differs":"differs from the shipped collector","collector_install.checksum_equal":"equal to the shipped collector","collector_install.dialog.code":"Only the code shipped with AZD is transferred (SHA-256 {sha}…), nothing else.","collector_install.dialog.downgrade":"I want to replace the installed newer version {from} with the older {version}.","collector_install.dialog.downgrade_needed":"Please confirm explicitly to downgrade.","collector_install.dialog.effect":"Effect: changes Zigbee2MQTT only and sends nothing to devices. Afterwards the collector only listens and reports its observations to AZD.","collector_install.dialog.install_text":"AZD saves the shipped collector {version} as the extension azd_collector.cjs in Zigbee2MQTT “{name}”. Zigbee2MQTT loads it at once, without a restart.","collector_install.dialog.install_title":"Install the collector?","collector_install.dialog.modified_lost":"The installed collector was changed by hand; these changes will be lost.","collector_install.dialog.other_copies":"Another copy ({names}) stays installed and may run instead of the new collector; remove it in Zigbee2MQTT first.","collector_install.dialog.remove_text":"AZD removes azd_collector.cjs from Zigbee2MQTT “{name}”. Extended readings are then missing; device management keeps working.","collector_install.dialog.remove_title":"Remove the collector?","collector_install.dialog.replace_needed":"Please confirm explicitly to replace it.","collector_install.dialog.replace_unknown":"I want to replace the installed version {from}, which AZD cannot order (it may be newer), with {version}.","collector_install.dialog.undo":"Remove it any time here or in the Zigbee2MQTT interface under “Extensions”.","collector_install.dialog.update_text":"AZD replaces collector {from} in Zigbee2MQTT “{name}” with the shipped collector {version}. Zigbee2MQTT stops the old copy and loads the new one without a restart.","collector_install.dialog.update_title":"Update the collector?","collector_install.downgrade":"Install older version {version}","collector_install.failed.code_mismatch":"Failed: the code stored in Zigbee2MQTT differs from the shipped collector.","collector_install.failed.not_sent":"Failed: not sent ({text}).","collector_install.failed.other":"Failed.","collector_install.failed.z2m_rejected":"Failed: Zigbee2MQTT reports “{text}”.","collector_install.install":"Install collector","collector_install.installed":"Installed version","collector_install.manual":"Manual installation","collector_install.no_bundle":"not included","collector_install.no_report":"no report yet","collector_install.not_installed":"not installed","collector_install.other_copies":"Another copy found under a different name: {names}. Zigbee2MQTT loads only one of them, possibly the old copy instead of the AZD collector. AZD leaves it alone; please remove it in the Zigbee2MQTT interface under “Extensions”.","collector_install.phase.confirmed":"Confirmed: collector {version} is installed, byte-identical to the shipped one, and has reported its capabilities.","collector_install.phase.removed":"Confirmed: collector removed from Zigbee2MQTT.","collector_install.phase.sending":"Running: Zigbee2MQTT saves and loads the collector …","collector_install.phase.verifying":"Running: Zigbee2MQTT agreed; waiting for the first report of collector {version} …","collector_install.phase.verifying_remove":"Running: Zigbee2MQTT agreed; waiting for the updated list of extensions …","collector_install.reinstall":"Reinstall {version}","collector_install.remove":"Remove collector","collector_install.running":"Reported version","collector_install.sha":"SHA-256 {sha}…","collector_install.shipped":"Shipped version","collector_install.state":"State","collector_install.state.bundle_missing":"no collector shipped","collector_install.state.current":"up to date","collector_install.state.modified":"differs from the shipped collector","collector_install.state.newer_installed":"newer version installed","collector_install.state.not_installed":"not installed","collector_install.state.unknown":"unknown","collector_install.state.unknown_version":"version not recognisable","collector_install.state.update_available":"Update available","collector_install.timeout.collector_silent":"Timed out: Zigbee2MQTT saved the collector, but it did not report itself with version {version}. The Zigbee2MQTT log names the reason.","collector_install.timeout.no_extension_list":"Timed out: Zigbee2MQTT did not publish the list of extensions; whether the change arrived is open.","collector_install.timeout.not_listed":"Timed out: Zigbee2MQTT agreed but does not list the collector among its extensions. The Zigbee2MQTT log names the reason.","collector_install.timeout.other":"Timed out.","collector_install.timeout.still_listed":"Timed out: Zigbee2MQTT agreed but still lists the collector among its extensions.","collector_install.timeout.z2m_no_answer":"Timed out: Zigbee2MQTT did not answer. A common cause: external extensions are switched off (advanced.enable_external_js).","collector_install.title":"Collector in Zigbee2MQTT","collector_install.unknown":"unknown (Zigbee2MQTT reports no extensions)","collector_install.update":"Update to {version}","collector_install.update_short":"Update","collector_install.version_unknown":"not recognisable","coord.channel":"Channel","coord.check.at":"Checked {time}","coord.check.confirm.text":"Zigbee2MQTT asks the coordinator for its router table. This takes about 45 s and uses the radio meanwhile; nothing is changed.","coord.check.confirm.title":"Check for missing routers?","coord.check.healthy":"Every router is in the coordinator’s table.","coord.check.help":"Zigbee2MQTT compares the known routers with the coordinator's tables. A missing router may still be reachable through neighbours. The check takes about 45 s.","coord.check.missing":"Routers missing from the coordinator’s table: {count}","coord.check.never":"Not checked yet.","coord.check.progress":"Running: {done} of about {total} s","coord.check.read_failed":"Could not be read.","coord.check.start":"Check again","coord.check.timeout":"Timeout: the coordinator did not answer in time.","coord.check.title":"Routers missing at the coordinator","coord.check.unavailable":"Stopped: Zigbee2MQTT was no longer reachable during the check.","coord.check.waiting":"Waiting for the radio …","coord.check_now":"Check now","coord.checking":"Checking …","coord.connection.serial":"serial","coord.connection.tcp":"TCP","coord.extended_pan_id":"Extended PAN ID","coord.firmware":"Firmware","coord.flags":"Notes on the whole network","coord.flags.none":"No notes on the whole network.","coord.flags.values":"Processing in Zigbee2MQTT p95 {z2m} · event loop delay p99 {lag} (estimated) · MQTT transit p95 {mqtt} (estimated)","coord.health.help":"Visible with write access only. “Outdated”: Zigbee2MQTT has not renewed it for a while.","coord.health.load":"Load","coord.health.memory":"Memory","coord.health.mqtt":"MQTT","coord.health.none":"Zigbee2MQTT has not sent its health (bridge/health) yet.","coord.health.queued":"{count} queued","coord.health.received":"Received","coord.health.stale":"outdated","coord.health.title":"Zigbee2MQTT health","coord.health.uptime":"Uptime","coord.health_check":"Zigbee2MQTT reachability","coord.health_check.help":"“Check now” asks Zigbee2MQTT whether it answers. Without an answer in time it counts as not reachable. Nothing is changed.","coord.health_check.reachable":"Answers ({ms})","coord.health_check.unreachable":"No answer within {seconds} s: not reachable","coord.host.binary.connectivity.off":"disconnected","coord.host.binary.connectivity.on":"connected","coord.host.binary.off":"off","coord.host.binary.on":"on","coord.host.help":"Diagnostic values from the assigned Home Assistant entities, read only. Switches are never offered.","coord.host.no_value":"not available","coord.host.not_configured":"No coordinator device assigned. In Home Assistant, go to Settings → Devices & services → Advanced Zigbee Diagnostics → Configure and choose the device of the coordinator board; AZD then proposes its diagnostic entities.","coord.host.origin":"from {name}","coord.host.role.board_temperature":"Board temperature","coord.host.role.connection_mode":"Connection mode","coord.host.role.firmware":"Firmware","coord.host.role.firmware_update":"Firmware update","coord.host.role.uptime":"Uptime","coord.host.title":"Coordinator board (Home Assistant)","coord.host.unavailable":"The assigned entities could not be read.","coord.host.up_to_date":"up to date ({installed})","coord.host.update_available":"Update available: {installed} → {latest}","coord.ieee":"IEEE address","coord.incident.devices":"{count} device(s) affected","coord.incident.since":"since {time}","coord.incidents":"Current disturbance","coord.incidents.help":"During an infrastructure problem devices are not rated worse; one event is created instead of many device events.","coord.mode":"Operating mode","coord.no_info":"bridge/info not received yet","coord.pan_id":"PAN ID","coord.path.help":"Typical and worst duration per segment over the last {minutes} min (p50 and p95).","coord.path.title":"Path from radio to Home Assistant","coord.provenance.estimated":"estimated","coord.provenance.measured":"measured","coord.provenance.not_measured":"not measured","coord.reason.capture_disturbed":"capture disturbed","coord.reason.coordinator_unresponsive":"sends fail","coord.reason.no_frames":"no radio traffic observed yet","coord.reason.z2m_offline":"Zigbee2MQTT offline","coord.received":"bridge/info received {time}","coord.segment.azd":"AZD","coord.segment.coordinator_queue":"Coordinator queue","coord.segment.ha":"Home Assistant","coord.segment.mqtt":"MQTT","coord.segment.radio":"Radio","coord.segment.reason.mqtt_disconnected":"MQTT disconnected","coord.segment.reason.z2m_offline":"Zigbee2MQTT offline","coord.segment.state.disturbed":"disturbed","coord.segment.state.no_data":"no measurements","coord.segment.state.not_measured":"not measured","coord.segment.state.ok":"fine","coord.segment.values":"{p50} typical · {p95} worst","coord.segment.z2m":"Zigbee2MQTT","coord.state.ok":"Radio traffic active","coord.state.unknown":"Unknown","coord.state.unresponsive":"Not responding","coord.stop.flags":"{count} note(s) on the whole network","coord.stop.ok":"All fine","coord.stop.unknown":"No self-diagnosis yet","coord.title":"Coordinator and network","coord.type":"Type","coord.unknown":"unknown","coord.versions":"Versions","coord.versions.value":"Zigbee2MQTT {z2m} · herdsman {herdsman}","coord.zerostack":"ZeroStack","coord.zerostack.confirmed":"confirmed","coord.zerostack.none":"not detected","coord.zerostack.not_zerostack":"no ZeroStack (checked)","coord.zerostack.suspected":"suspected","device.addresses.none":"No address changes observed by the collector.","device.addresses.open":"since {from}","device.addresses.range":"{from} to {to}","device.addresses.title":"Network addresses","device.availability.offline":"Offline","device.availability.online":"Online","device.availability.unknown":"Unknown","device.back_to_list":"Back to the device list","device.bindings.controlled_by":"Controlled by","device.bindings.controls":"Controls","device.bindings.explain":"Display only; changing bindings follows later.","device.bindings.none":"None.","device.bindings.reports_to_z2m":"Reports to Zigbee2MQTT","device.bindings.title":"Bindings, reporting and endpoints","device.chip.area":"Area: {value}","device.chip.battery_low":"Battery low","device.chip.disabled":"Disabled in Zigbee2MQTT","device.chip.not_in_inventory":"Not in the Zigbee2MQTT inventory","device.chip.power":"Power: {value}","device.chip.unsupported":"Not supported","device.coordinator_hint":"The coordinator is not rated like a device. Its state, the link to Home Assistant and the response times are in the diagnosis “Coordinator to HA”.","device.coordinator_link":"Open the diagnosis “Coordinator to HA”","device.details.title":"Device details","device.endpoints.input":"Input","device.endpoints.output":"Output","device.endpoints.title":"Endpoints and clusters","device.field.area":"Area","device.field.description":"Description","device.field.disabled":"Disabled","device.field.firmware":"Firmware","device.field.ieee":"IEEE address","device.field.interview_state":"Interview","device.field.manufacturer":"Manufacturer (device)","device.field.model":"Model","device.field.model_id":"Model ID","device.field.name":"Name","device.field.nwk":"Network address","device.field.power_source":"Power source","device.field.supported":"Supported","device.field.type":"Device type","device.field.vendor":"Vendor","device.groups.none":"Not in any group.","device.groups.title":"Groups","device.interview.FAILED":"failed","device.interview.IN_PROGRESS":"in progress","device.interview.PENDING":"pending","device.interview.SUCCESSFUL":"successful","device.last_seen_title":"{time} · source: {source}","device.last_seen_title_unknown":"{time} · source unknown","device.not_found":"This device is not known.","device.nwk_value":"{hex} ({dec})","device.offline_notice":"Zigbee2MQTT reports this device as offline.","device.power.battery":"Battery","device.power.dc":"DC source","device.power.emergency":"Mains with emergency supply","device.power.mains":"Mains","device.power.mains3":"Mains (3 phase)","device.power.unknown":"unknown","device.reportings.attribute":"Attribute","device.reportings.change":"Change","device.reportings.max":"At most every","device.reportings.min":"At least after","device.reportings.raw":"{value} (raw value)","device.reportings.title":"Reporting configuration","device.since":"since {time}","device.tab.diagnosis":"Diagnosis","device.tab.manage":"Management","device.tabs":"Device sections","device.type.Coordinator":"Coordinator","device.type.EndDevice":"End device","device.type.Router":"Router","device.unnamed":"Unnamed ({ieee})","devices.col.area":"Area","devices.col.availability":"Availability","devices.col.diagnosis":"Diagnosis","devices.col.instance":"Instance","devices.col.last_seen":"Last seen","devices.col.linkquality":"Signal (LQI)","devices.col.name":"Name","devices.col.type":"Type","devices.columns":"Columns","devices.columns_legend":"Additional columns of the device list","devices.count":"{shown} of {total} devices","devices.filter.area":"Filter by area","devices.filter.area_all":"All areas","devices.filter.area_none":"Without area","devices.filter.availability":"Filter by availability","devices.filter.availability_all":"All states","devices.filter.diagnosis":"Filter by diagnosis","devices.filter.diagnosis_all":"Any rating","devices.filter.sort":"Sort order","devices.filter.type":"Filter by type","devices.filter.type_all":"All types","devices.no_instances":"No instance set up.","devices.no_match":"No device matches the search and filters.","devices.none":"No devices known yet.","devices.reset_filters":"Reset search and filters","devices.search":"Search by name, model, vendor","devices.search_clear":"Clear search","devices.sort_asc":"Sorted ascending, reverse","devices.sort_asc_short":"Ascending ↑","devices.sort_by":"Sort: {field}","devices.sort_desc":"Sorted descending, reverse","devices.sort_desc_short":"Descending ↓","devices.tab.bindings":"Bindings","devices.tab.groups":"Groups","devices.tab.list":"Devices","devices.tabs":"Device views","diag.aspect.answers":"Answers","diag.aspect.held_back":"Delay in Zigbee2MQTT","diag.aspect.losing_reports":"Lost reports","diag.aspect.missing_reports":"Missing reports","diag.aspect.signal":"Signal","diag.assign.category_buttons":"it has buttons","diag.assign.category_climate":"it measures temperature or humidity","diag.assign.category_heating":"it heats (thermostat)","diag.assign.category_lighting":"it is a light","diag.assign.category_motion":"it reports motion","diag.assign.category_open_close":"it reports opening and closing","diag.assign.category_switched_metering":"it switches and meters power","diag.assign.coordinator":"it is the coordinator","diag.assign.dedicated_router":"it is a dedicated router","diag.assign.end_device_battery":"it is a battery end device","diag.assign.end_device_mains":"it is a mains powered end device","diag.assign.mains_type_unknown":"it is mains powered but its type is unknown","diag.assign.no_inventory":"Zigbee2MQTT does not know the device","diag.assign.power_source_unknown":"its power source is unknown","diag.assign.router_unclassified":"it is a router without a clear category","diag.category.critical":"Critical","diag.category.insufficient":"Too little data","diag.category.ok":"Fine","diag.category.warning":"Warning","diag.category.watch":"Worth a look","diag.code.address_changes":"Address changed","diag.code.behind_weak_relay":"Behind a weak relay","diag.code.dup_repeats":"Duplicate reports","diag.code.failing":"Not answering","diag.code.far":"Long path","diag.code.held_back":"Zigbee2MQTT delays","diag.code.insufficient_data":"Too few measurements","diag.code.losing_reports":"Losing reports","diag.code.low_availability":"Rarely reachable","diag.code.missing_reports":"Not reporting","diag.code.offline":"Offline","diag.code.pairing_failed":"Pairing failed","diag.code.path_varies":"Varying path","diag.code.rejoins":"Rejoined","diag.code.route_flapping":"Route flaps","diag.code.route_search":"Route search","diag.code.route_unstable":"Route changes often","diag.code.settling":"Too little data since restart","diag.code.silent_router":"Router without messages","diag.code.slow":"Answers slowly","diag.code.slow_route":"Slow relay on the path","diag.code.unreliable":"Unreliable","diag.code.watch":"Occasionally delayed","diag.code.weak_signal":"Weak signal","diag.count":"{shown} of {total} devices","diag.coupled":"Follows the limit “{field}”.","diag.device_more":"Diagnosis and settings","diag.device_title":"Diagnosis","diag.editor.assign":"Assign","diag.editor.assign_device":"Assign a device to this profile","diag.editor.assign_failed":"Assignment failed","diag.editor.devices":"Devices: {count}","diag.editor.global":"Global values","diag.editor.global_help":"Apply to every instance unless the instance, a profile or a device sets something else.","diag.editor.instance":"Values of this instance","diag.editor.instance_help":"Apply to every device of this instance unless a profile or the device sets something else.","diag.editor.level":"Edit","diag.editor.more_devices":"and {count} more","diag.error_class.busy":"coordinator busy","diag.error_class.coordinator_timeout":"timeout in the coordinator","diag.error_class.expired":"expired (sleeping device)","diag.error_class.no_ack":"no acknowledgement","diag.error_class.no_route":"no route","diag.error_class.other":"other error","diag.error_help":"Most common error: {classes}.","diag.excluded":"Excluded (measurements stay visible): {codes}","diag.exclusions.inherit":"Use the list of the level above","diag.exclusions.inherited":"Inherited: {list} ({source}).","diag.exclusions.note":"An exclusion only removes the warning; the measurements stay visible.","diag.exclusions.own":"Own selection (an empty selection is an own selection too).","diag.fgroup.availability":"Availability","diag.fgroup.checks":"Checks","diag.fgroup.exclusions":"Excluded warnings","diag.fgroup.hops":"Hops","diag.fgroup.loss":"Unanswered and lost","diag.fgroup.rejoins":"Rejoins","diag.fgroup.report_interval":"Report interval","diag.fgroup.response_time":"Response time","diag.fgroup.retries":"Retries","diag.fgroup.routing":"Routing","diag.fgroup.samples":"Minimum amount","diag.fgroup.signal":"Signal","diag.field.availability_check":"Evaluate the Zigbee2MQTT availability","diag.field.background":"Background checks","diag.field.failed_pct":"Unreliable from unanswered","diag.field.failing_pct":"Not answering from unanswered","diag.field.link_retry_pct":"Coordinator retries from","diag.field.lost_pct":"Lost reports from","diag.field.max_hops":"Long path from hops","diag.field.min_availability_pct":"Minimum share with signs of life","diag.field.min_lqi":"Weak signal below LQI","diag.field.min_rssi":"Weak signal up to RSSI","diag.field.min_samples":"Minimum number of measurements","diag.field.rejoins":"Rejoins from","diag.field.report_interval_min":"Expected report interval","diag.field.response_ms":"Response limit median","diag.field.response_p95_ms":"Response limit p95","diag.field.retry_pct":"Retries from","diag.field.route_changes":"Route changes from","diag.field.watch_ms":"Worth a look from median","diag.field.watch_p95_ms":"Worth a look from p95","diag.filter_clear":"Show all devices","diag.filtered":"Filtered: {category}.","diag.findings":"{count} failed pairing(s)","diag.group.attention":"Needs attention","diag.group.insufficient":"Too little data","diag.group.ok":"Fine","diag.group.watch":"Worth a look","diag.inherit_option":"Inherit","diag.inherits":"Empty: inherits {value} ({source}).","diag.inherits_unknown":"Empty: inherits the value of the level above.","diag.key.failing":"{failed} of {attempts} unanswered","diag.key.far":"{typical}","diag.key.insufficient_data":"{n} of {min} measurements","diag.key.losing_reports":"{missed} reports missing","diag.key.missing_reports":"sign of life {last}","diag.key.offline":"sign of life {since}","diag.key.route_unstable":"{per_hour} changes/h","diag.key.settling":"{remaining} to go","diag.key.slow":"median {p50}","diag.key.slow_route":"{relay}","diag.key.unreliable":"{failed} of {attempts} unanswered, retries {retry}","diag.key.watch":"median {p50}","diag.key.weak_signal":"LQI {lqi}","diag.load_failed":"The rating could not be loaded.","diag.more":"Show {count} more","diag.no_devices":"No devices rated.","diag.no_match":"No device matches the search.","diag.not_measured":"not measured","diag.not_rated":"There is no rating for this device.","diag.ok_row":"Nothing found","diag.ok_sentence":"Nothing found: {n} measurements in the period, all within the limits of the profile.","diag.ok_show":"Show {count} fine devices","diag.open_device":"Open device","diag.own_value":"Own value; without it {parent} applies.","diag.period":"Period: {period}","diag.persistent":"Lasting for {duration}.","diag.profile.climate_sensor":"Temperature sensor","diag.profile.create":"New profile","diag.profile.create_confirm":"Create","diag.profile.create_failed":"Profile not created","diag.profile.create_text":"A new profile inherits every value until own ones are set.","diag.profile.delete":"Delete profile","diag.profile.delete_text":"“{name}” will be deleted. Its devices ({count}) then use the global and instance values; their own values stay.","diag.profile.delete_title":"Delete profile?","diag.profile.deleted":"Profile deleted.","diag.profile.deleted_note":"Profile deleted; its devices ({count}) now use the global and instance values.","diag.profile.door_window":"Door/window contact","diag.profile.fallback_battery":"Fallback: battery end device","diag.profile.fallback_mains":"Fallback: mains end device","diag.profile.fallback_router":"Fallback: router","diag.profile.kind.fallback":"fallback profile","diag.profile.kind.own":"own profile","diag.profile.kind.standard":"standard profile","diag.profile.kind_help.fallback":"Fallback profile for devices without a matching feature; own values are possible, it cannot be deleted.","diag.profile.kind_help.own":"Own profile. After deleting it, its devices use the global and instance values; their own values stay.","diag.profile.kind_help.standard":"Built-in standard profile: own values override its built-in values; “Reset” removes them again, it cannot be deleted.","diag.profile.light":"Light","diag.profile.motion":"Motion sensor","diag.profile.name":"Name","diag.profile.name_builtin":"Own name (empty: standard name)","diag.profile.name_required":"Please enter a name.","diag.profile.none":"no profile","diag.profile.plug":"Plug","diag.profile.remote":"Remote","diag.profile.router":"Router","diag.profile.thermostat":"Radiator thermostat","diag.rated_by.auto":"Rated by the profile “{profile}” (assigned automatically).","diag.rated_by.manual":"Rated by the profile “{profile}” (assigned by hand).","diag.rated_by.none":"Rated without a profile (global and instance values).","diag.reason.address_changes":"Changed its network address {count} times according to Zigbee2MQTT.","diag.reason.behind_weak_relay":"Behind a weak relay: {relay} receives weakly (mean LQI {lqi}).","diag.reason.dup_repeats":"{count} repeated report numbers; limit {limit}.","diag.reason.failing":"Not answering: {failed} of {attempts} requests unanswered ({pct}); limit {limit} from {min} requests.","diag.reason.far":"Long path: typically {typical} (mean {mean}) over {n} values; limit {limit}.","diag.reason.held_back":"Zigbee2MQTT holds reports back: processing time median {p50} over {n} reports; limit {limit}. Cause on the Zigbee2MQTT side.","diag.reason.insufficient_data":"Too few measurements for a rating: {n} of at least {min}.","diag.reason.losing_reports":"Losing reports: {missed} reports missing ({pct}); limit {limit}.","diag.reason.low_availability":"Rarely reachable: signs of life in {share} of the intervals ({with} of {recorded}); limit {limit}.","diag.reason.missing_reports":"Not reporting: last sign of life {last}, expected at least every {interval}.","diag.reason.offline":"Zigbee2MQTT reports the device offline, last sign of life {since}.","diag.reason.offline_unknown":"Zigbee2MQTT reports the device offline; since when is unknown.","diag.reason.other":"Finding {code}.","diag.reason.pairing_failed":"Pairing probably failed (key exchange): left {after} after joining.","diag.reason.path_varies":"Path varies: no last hop carries most frames (largest share {share} of {frames} frames over {hops} last hops).","diag.reason.rejoins":"Rejoined up to {count} times in a sliding hour according to Zigbee2MQTT ({total} in the period); limit {limit} per hour.","diag.reason.route_flapping":"Route flaps: {changes} changes within {window} (hint from {limit}).","diag.reason.route_search":"{count} long confirmations caused by route searches (from {limit}); they do not count as slow answers.","diag.reason.route_unstable":"Route changes often: up to {per_hour} changes in a sliding hour ({changes} in the period); limit {limit} per hour.","diag.reason.settling":"Too little data since the restart: {remaining} to go, {n} of {min} measurements.","diag.reason.silent_router":"Router without messages according to the latest health report of Zigbee2MQTT.","diag.reason.slow":"Answers slowly: median {p50}, p95 {p95} over {n} answers; limit {limit} and {limit95}.","diag.reason.slow_route":"Slow relay on the path: {relay} is conspicuous ({flags}).","diag.reason.unreliable":"Unreliable: {failed} of {attempts} requests unanswered ({pct}), retries {retry}; limits {limit} and {limit_retry}.","diag.reason.watch":"Occasionally delayed: median {p50}, p95 {p95} over {n} answers; watch limit {limit} and {limit95}.","diag.reason.weak_signal":"Weak signal: mean LQI {lqi}, RSSI {rssi}; limit LQI {limit} and RSSI {limit_rssi}.","diag.reason.weak_signal_reliable":"Weak signal (mean LQI {lqi}, RSSI {rssi}), but transmits reliably; only a hint.","diag.recommendation.interference_or_distance":"Good signal but many retries: probably interference or distance. Check the distance to Wi-Fi routers and metal, or place a router closer.","diag.restart":"restart {time} ({cause})","diag.restart.collector_restarted":"collector","diag.restart.coordinator_reset":"coordinator","diag.restart.z2m_online":"Zigbee2MQTT","diag.search":"Search device","diag.settings.assign_reason":"Automatic assignment: {profile}, because {reason}.","diag.settings.not_found":"These settings do not exist (any more).","diag.settings.profile":"Profile","diag.settings.profile_auto":"Automatic ({profile})","diag.settings.profile_none":"No profile (global and instance values)","diag.settings.read_only":"Read only: administrators or accounts with write permission can change this.","diag.settings.reset":"Reset","diag.settings.reset_done":"Reset.","diag.settings.reset_text":"All own values of this level are removed; afterwards it inherits again.","diag.settings.reset_title":"Reset own values?","diag.settings.save":"Save","diag.settings.saved":"Saved; the rating applies at once.","diag.settings.title":"Diagnostic settings","diag.short":"Only briefly so far ({duration}).","diag.source.default":"default","diag.source.device":"device","diag.source.global":"global","diag.source.instance":"instance","diag.source.profile":"profile","diag.source.standard_profile":"standard profile","diag.stop.coordinator":"Coordinator to HA","diag.stop.devices":"Devices","diag.stop.devices.line":"{attention} need attention · {watch} worth a look","diag.stop.routers":"Relays/routers","diag.stop.routers.line":"{routers} with traffic · {bottlenecks} bottlenecks","diag.stops":"Stops of the diagnosis","diag.suggest.applied":"Proposal taken over.","diag.suggest.apply":"Take over the proposal","diag.suggest.basis":"Basis: {n} answers from {from} to {to}, observed median {p50}, p95 {p95}.","diag.suggest.state.insufficient_data":"No proposal yet: at least 100 answered requests are needed.","diag.suggest.state.insufficient_history":"No proposal yet: at least 7 days of history are needed.","diag.suggest.state.none":"There is no proposal for this level.","diag.suggest.state.out_of_range":"No proposal: the observed values are beyond the measuring range.","diag.suggest.state.suggested":"AZD proposes response limits that match the observed behaviour.","diag.suggest.state.unreliable":"No proposal: too many requests stayed unanswered.","diag.suggest.state.within_limits":"No proposal needed: the behaviour is within the limits.","diag.suggest.title":"Proposal from the history","diag.suggest.values":"Proposal: response limit median {p50}, p95 {p95}.","diag.suspected":"(suspicion)","diag.unit.count":"count","diag.unit.per_hour":"per hour","diag.unknown_time":"unknown","diag.unrated.debounced":"not rated (device with debounce)","diag.unrated.no_sign_of_life":"no sign of life known","diag.unrated.not_measured":"not measured","diag.unrated.not_supported":"not supported","diag.unrated.only_not_device_failures":"only failures outside the device","diag.unrated.signal_unrated":"not rated (no signal values)","diag.unrated_item":"{aspect}: {reason}","diag.value.none":"none","diag.value.off":"off","diag.value.on":"on","diag.value.unset":"not set (not rated)","diag.verdict.attention":"Needs attention","diag.verdict.line":"{critical} critical · {warning} warning · {watch} worth a look · {ok} fine · {insufficient} with too little data","diag.verdict.none":"No values yet","diag.verdict.none_line":"No device has enough measurements for a rating yet.","diag.verdict.ok":"Everything is fine","diag.verdict.watch":"Nothing urgent, some worth a look","diag.warning.address_changes":"address changes","diag.warning.behind_weak_relay":"behind a weak relay","diag.warning.dup_repeats":"duplicate reports","diag.warning.failing":"not answering","diag.warning.far":"long path","diag.warning.held_back":"Zigbee2MQTT delays","diag.warning.link_retries":"retries on the link","diag.warning.losing_reports":"losing reports","diag.warning.not_answering":"missing answers","diag.warning.offline":"offline (availability)","diag.warning.path_varies":"path varies","diag.warning.rejoins":"rejoins","diag.warning.route_unstable":"route changes often","diag.warning.silent":"not reporting","diag.warning.slow":"slow","diag.warning.slow_route":"slow route","diag.warning.unreliable":"unreliable","diag.warning.watch":"occasionally delayed","diag.warning.weak_signal":"weak signal","duration.days":"{days} d","duration.days_hours":"{days} d {hours} h","duration.hours":"{hours} h","duration.hours_minutes":"{hours} h {minutes} min","duration.minutes":"{minutes} min","error.code.disconnected":"No connection to the interface","error.code.forbidden":"Permission missing","error.code.internal":"Internal error, see the log","error.code.invalid_request":"Invalid input","error.code.not_found":"Not found","error.code.timeout":"Timed out","error.code.unavailable":"Currently unavailable","error.code.unknown_command":"Not supported by the server","error.code.unsupported_version":"API version does not match","error.component":"This area could not be shown. The rest of the page stays usable.","error.load_failed":"Data could not be loaded.","event.certainty.observed":"observed","event.certainty.suspected":"suspected","event.level.critical":"critical","event.level.normal":"unremarkable","event.level.warning":"warning","event.reset_reason.external":"external reset","event.reset_reason.power_up":"power on","event.reset_reason.unknown":"unknown","event.reset_reason.watchdog":"watchdog","event.stack_status.channel_changed":"channel changed","event.stack_status.network_closed":"joining closed","event.stack_status.network_down":"network down","event.stack_status.network_opened":"joining opened","event.stack_status.network_up":"network up","event.stack_status.not_joined":"not joined","event.stack_status.unknown":"unknown status","event.summary.address_changed":"The device changed its network address: {from} → {to}.","event.summary.capability_changed":"{capability} is now {state}.","event.summary.collector_restarted":"The collector in Zigbee2MQTT started a new run.","event.summary.coordinator_reset":"The coordinator restarted (reason: {reason}).","event.summary.data_gap.azd_stopped":"AZD was not running for {duration}; nothing was recorded in this time.","event.summary.data_gap.collector_dropped":"The collector dropped {count} event(s) before sending them.","event.summary.data_gap.collector_restart":"The collector was restarted; data is missing between the last and the new run ({duration}).","event.summary.data_gap.mqtt_disconnected":"The connection to the MQTT broker was down for {duration}; data is missing for this time.","event.summary.data_gap.transport_queue":"{count} message(s) were dropped before processing (queue full).","event.summary.data_gap_batches":"{count} collector batch(es) did not arrive; data is incomplete.","event.summary.data_gap_storage":"The storage dropped {observations} observation(s) and {events} event(s); history is incomplete.","event.summary.incident_end":"Over after {duration}: {text}.","event.summary.incident_start":"Start: {text}.","event.summary.mass_outage":"{count} devices offline together","event.summary.pairing_failed":"Pairing failed: the device left the network again after {seconds} s (probably during the key exchange).","event.summary.pairing_failed_unknown":"Pairing failed: the device left the network again (probably during the key exchange).","event.summary.planned_interruption":"Zigbee2MQTT was stopped for an energy scan for {duration} and is running again.","event.summary.planned_interruption_failed":"Zigbee2MQTT was stopped for an energy scan and did not start again. Please start it by hand.","event.summary.rating_changed":"Rating changed: {from} → {to}.","event.summary.rating_removed":"No longer rated: the device was removed.","event.summary.recovery_action":"AZD started Zigbee2MQTT again after the energy scan; it is running again.","event.summary.recovery_action_failed":"AZD started Zigbee2MQTT after the energy scan, but it does not report back.","event.summary.stabilized":"The network is stable again: {minutes} min without a new disturbance.","event.summary.stabilized_unknown":"The network is stable again.","event.summary.stack_status":"The coordinator's Zigbee stack reports: {status}.","event.summary.test_failed":"{test} failed ({reason}).","event.summary.transport_failure":"The serial link to the coordinator failed ({layer}, status {status}).","event.summary.z2m_restarted":"Zigbee2MQTT is online again after an interruption.","event.test.coordinator_check":"Check for missing routers","event.test.e2e_test":"End-to-end test","event.test.health_check":"Reachability check","event.test_reason.no_answer":"no answer","event.test_reason.not_in_inventory":"not in the inventory","event.test_reason.not_sent":"not sent","event.test_reason.other":"other error","event.test_reason.read_failed":"could not be read","event.test_reason.timeout":"timeout","event.test_reason.unavailable":"Zigbee2MQTT was no longer reachable","event.transport_layer.ash":"ASH layer","event.transport_layer.ezsp":"EZSP layer","event.type.address_changed":"Address change","event.type.capability_changed":"Capability changed","event.type.capture_disturbed":"Capture disturbed","event.type.collector_restarted":"Collector restarted","event.type.communication_interrupted":"Communication interrupted","event.type.coordinator_reset":"Coordinator restarted","event.type.data_gap":"Data gap","event.type.infrastructure_problem":"Infrastructure problem","event.type.mass_outage":"Mass outage","event.type.pairing_failed":"Pairing failed","event.type.planned_interruption":"Planned interruption","event.type.rating_changed":"Rating changed","event.type.recording_stopped":"Recording stopped","event.type.recovery_action":"Recovery action","event.type.stabilized":"Stabilized","event.type.stack_status":"Zigbee stack status","event.type.test_failed":"Check failed","event.type.transport_failure":"Coordinator link failure","event.type.z2m_restarted":"Zigbee2MQTT restarted","events.explain":"The history survives restarts of AZD, Home Assistant and Zigbee2MQTT. Related events are shown as a group; “observed” is a fact, “suspected” a suspected cause.","events.filter.all":"All event types","events.filter.all_devices":"All devices","events.filter.all_instances":"All instances","events.filter.device":"Device","events.filter.instance":"Instance","events.filter.period":"Period","events.filter.type":"Event type","events.group":"Related: {count} events from {from} to {to}","events.more":"Load older","events.more_devices":"and {count} more","events.none":"No events.","events.period.0":"Everything stored","events.period.168":"Last 7 days","events.period.24":"Last 24 hours","events.period.720":"Last 30 days","export.coordinator_hint":"The coordinator is always included.","export.data":"Data","export.data.availability":"Availability","export.data.devices":"Device inventory","export.data.events":"Events","export.data.groups":"Groups","export.data.messages":"Z2M and collector messages (replay)","export.data.network":"Network (bridge, coordinator, channel)","export.data.observations":"Raw observations","export.data.state":"Device state (signal, battery low)","export.data.statistics":"Statistics","export.data_none":"Select at least one kind of data.","export.devices":"Devices","export.devices.all":"All devices","export.devices.recorded":"All recorded devices","export.devices.selected":"Selected devices","export.devices_none":"Select at least one device.","export.download":"Download","export.downloaded":"Downloaded.","export.fact.messages":"{count} messages","export.fact.omitted":"Left out","export.fact.omitted_count":"{count} entries (reasons in the field “omitted”)","export.fact.origin":"Source","export.fact.period":"Period","export.fact.period_relative":"{duration}, times relative to the start","export.fact.presence.included":"movement and presence included","export.fact.presence.removed":"movement and presence removed","export.fact.removed":"{count} without time series (movement, presence)","export.fact.series":"{series} series with {points} values","export.fact.series_only":"{series} series","export.fact.size":"Size uncompressed","export.fact.summarized":"{count} as summary only (switching)","export.fact.switching.included":"switching times included","export.fact.switching.summary_only":"switching times summarized only","export.generating":"Generating the export …","export.instance":"Instance","export.intro":"Pseudonymized diagnostic data of one instance as a file, e.g. for a bug report or as a test data set. Names, IEEE addresses, areas and credentials are replaced or left out. Generate and review the preview first, then download exactly this file.","export.json":"Generated export file (JSON)","export.notice":"Pseudonymization does not guarantee complete anonymity: device models, network layout and timing patterns may allow conclusions. Review the file before sharing it.","export.origin":"Source","export.origin.live":"Stored data","export.origin.recording":"Full recording","export.period":"Period","export.period.14d":"Last 14 days","export.period.1h":"Last hour","export.period.24h":"Last 24 hours","export.period.7d":"Last 7 days","export.presence":"Include movement and presence data","export.presence_hint":"Motion, presence, door and window sensors, remotes, buttons and locks show when someone was there. Default: without their time series.","export.preview":"Generate preview","export.preview_cut":"Showing the first {shown} characters; the download contains the whole file.","export.preview_title":"Preview","export.privacy":"Privacy","export.read_only":"Preview and download are reserved for administrators.","export.recording_range":"Period of the recording: {from} – {to}","export.recording_release_hint":"The recording stays protected. Once everything is exported, choose “End protection” above.","export.resolution":"Statistics resolution","export.resolution.1h":"1 hour","export.resolution.5m":"5 minutes","export.resolution.auto":"Automatic","export.split_hint":"If a recording is too large for one file, split it into several exports by devices.","export.switching":"Include switching times","export.switching_hint":"Lamps, sockets, mains-powered switches and blinds report every switch. Default: only a summary without times.","export.time":"Times","export.time.absolute":"Real time","export.time.relative":"Relative to the start (recommended)","export.title":"Anonymized export","export.truncated":"Cut by limits: {sections}. Narrow the selection.","form.choose":"Please choose","form.whole_number":"Please give a whole number.","format.value_unit":"{value} {unit}","groups.meta":"Group {id} · {members} members","groups.none":"No groups in Zigbee2MQTT.","groups.unnamed":"Group {id}","header.all_instances":"All instances","header.instance":"Instance","header.tasks_chip":"Running task: {text}. Go to tasks","impact.active":"active","impact.active.help":"Sends Zigbee messages to devices (additional radio traffic).","impact.disruptive":"disruptive","impact.disruptive.help":"May affect devices or the network for a while or permanently.","impact.none":"no radio traffic","impact.none.help":"Changes only Zigbee2MQTT itself, sends nothing to devices.","impact.passive":"passive","impact.passive.help":"Creates no Zigbee radio traffic.","info.api":"API version","info.azd":"AZD and platform","info.collector_bundle":"Collector: shipped","info.collector_installed":"Collector: installed","info.collector_running":"Collector: running","info.config_schema":"Configuration schema","info.connection.serial":"serial (USB)","info.connection.tcp":"network (TCP)","info.contract":"Collector interface","info.coordinator_adapter":"Coordinator: adapter","info.coordinator_connection":"Coordinator: connection","info.coordinator_ezsp":"Coordinator: EZSP version","info.coordinator_firmware":"Coordinator: firmware","info.coordinator_ieee":"Coordinator: IEEE address","info.coordinator_product":"Coordinator: product id","info.coordinator_release":"Coordinator: release","info.coordinator_transport":"Coordinator: transport revision","info.coordinator_type":"Coordinator: type","info.ha":"Home Assistant","info.herdsman":"zigbee-herdsman","info.hint":"Every version AZD can determine. The firmware of single devices is on their device page.","info.python":"Python","info.schema":"Database schema","info.sqlite":"SQLite","info.version":"AZD","info.z2m":"Zigbee2MQTT","info.zerostack":"ZeroStack","infra.collector":"Data collection","infra.collector.active":"Active","infra.collector.last":"last batch {time}","infra.collector.none":"Unknown – no collector data yet","infra.collector.quiet":"No new data","infra.collector.unjudged":"Unknown","infra.flag.bridge_busy":"Zigbee2MQTT is busy at times","infra.flag.bridge_late":"Zigbee2MQTT processes slowly","infra.flag.help.bridge_busy":"Load peaks hold Zigbee2MQTT up; single answers arrive later.","infra.flag.help.bridge_late":"Messages take long inside Zigbee2MQTT; this concerns all devices, not a single one.","infra.flag.help.mqtt_slow":"The way through the MQTT broker takes unusually long.","infra.flag.mqtt_slow":"MQTT is slow","infra.kind.capture_disturbed":"Capture disturbed","infra.kind.coordinator_unresponsive":"Coordinator not responding","infra.kind.help.capture_disturbed":"AZD gets no data from the collector or the broker. This is no device outage; the devices cannot be rated meanwhile.","infra.kind.help.coordinator_unresponsive":"Sends fail and hardly any radio traffic arrives although the coordinator is connected. Suspected cause; AZD sends nothing by itself.","infra.kind.help.host_transport":"Piled-up parameter rejections or duplicate sends point to the host or the integration, not to the devices.","infra.kind.help.mass_outage":"Many devices went offline within a short time. A common cause is more likely than many single failures.","infra.kind.help.z2m_offline":"Zigbee2MQTT reports offline. The devices cannot be rated meanwhile.","infra.kind.host_transport":"Host or integration problem","infra.kind.mass_outage":"Many devices offline together","infra.kind.z2m_offline":"Zigbee2MQTT not reachable","infra.last_message":"Last device message","infra.last_message.none":"None observed since start","infra.mqtt":"MQTT","infra.mqtt.connected":"Connected","infra.mqtt.down":"Disconnected","infra.mqtt.none":"Unknown","infra.mqtt.problem.auth_failed":"Login refused","infra.mqtt.problem.error":"Disconnected (error)","infra.mqtt.problem.refused":"Connection refused","infra.mqtt.problem.timeout":"Timed out","infra.mqtt.problem.tls_failed":"TLS failed","infra.mqtt.problem.unreachable":"Broker unreachable","infra.mqtt.replay":"Replay, no MQTT","infra.since":"since {time}","infra.storage":"Database","infra.storage.failed":"Not usable","infra.storage.memory":"Live data only (no database)","infra.storage.ok":"Ready","infra.storage.opening":"Opening","infra.storage.paused":"Paused (backup)","infra.storage.unknown":"Unknown","infra.storage.write_errors":"Write errors, retrying","infra.title":"Infrastructure","infra.z2m":"Zigbee2MQTT","infra.z2m.connecting":"Connecting","infra.z2m.no_mqtt":"Unknown – MQTT disconnected","infra.z2m.no_state":"Unknown – no bridge state","infra.z2m.offline":"Offline","infra.z2m.online":"Online","infra.z2m.reported":"reported {time}","infra.z2m.unknown":"Unknown","infra.z2m.version":"Version {version}","infra.z2m.waiting":"Unknown – no data yet","instances.base_topic":"Base topic","instances.empty":"No instance set up yet.","instances.ha_hint":"In Home Assistant, instances are managed through the integration.","instances.ha_link":"Go to Devices & services","link.down.text":"The connection to the interface is interrupted. The last known state is shown; it is outdated.","link.down.title":"Connection interrupted","log.following":"Following the newest lines","log.gap":"More lines arrived than AZD keeps; older ones are missing.","log.hint":"Last lines of the Zigbee2MQTT log; Z2M level: {level}. The filters change only this view, not Zigbee2MQTT.","log.latest":"Jump to latest","log.level.debug":"DEBUG","log.level.error":"ERROR","log.level.info":"INFO","log.level.warn":"WARNING","log.level.warning":"WARNING","log.lines":"Log lines","log.min.debug":"Everything","log.min.error":"errors only","log.min.info":"info and above","log.min.warning":"warning and above","log.min_level":"Minimum level (display only)","log.paused":"Paused – {count} new lines","log.search":"Filter text (display only)","log.values_hidden":"(device values hidden)","log.write_only":"The Zigbee2MQTT log is visible only to users with write permission because it contains MQTT payloads.","manage.actions":"Actions","manage.replay_locked":"Replay – actions are locked, AZD sends nothing.","map.availability.offline":"offline","map.availability.online":"online","map.availability.unknown":"unknown","map.canvas_label":"Network map with {nodes} devices and {edges} connections","map.card.open":"Open map in AZD","map.card.title":"Zigbee network map","map.detail.area":"Area","map.detail.availability":"Availability","map.detail.diagnosis":"Diagnosis","map.detail.last_seen":"last seen {ago}","map.detail.model":"Model","map.detail.neighbors":"Neighbour table","map.detail.note":"Note","map.detail.parent":"Parent","map.detail.parent_contradictory":"contradictory – several routers report the device","map.detail.parent_unknown":"not known","map.detail.path":"Last path","map.detail.role":"Role","map.detail.table":"Table","map.edge.lqi_by":"LQI according to {name}: {lqi}","map.edge.rssi":"RSSI according to the coordinator: {value} (ZeroStack)","map.filter.area":"Area","map.filter.area_all":"All areas","map.filter.category":"Diagnosis","map.filter.category_all":"All categories","map.filter.role":"Role","map.filter.role_all":"All roles","map.filter.router":"Router","map.filter.router_all":"All routers","map.filter.signal":"Signal","map.filter.signal_all":"All connections","map.filter.signal_unmeasured":"Not measured","map.filter.signal_weak":"Weak only","map.fit":"Fit to view","map.kind.historical":"Earlier route (24 h)","map.kind.observed":"Observed path","map.kind.possible":"Possible link (neighbour table)","map.kind.unknown":"Path with unknown hops","map.legend":"Legend","map.load_failed":"The map could not be loaded.","map.neighbor_state.no_scan":"not queried yet","map.neighbor_state.not_reported":"reported by no router","map.neighbor_state.reported":"reported in neighbour tables","map.neighbors":"Neighbours per router","map.neighbors_all":"All neighbours","map.neighbors_n":"{n} strongest neighbours","map.no_hits":"no matches","map.no_tables":"no neighbour tables","map.offline_zone":"Offline routers without position","map.open_device":"Device page","map.open_diagnosis":"Open diagnosis","map.open_ha":"Open in Home Assistant","map.path.estimated":"presumed","map.path.gap":"{hops} hops, intermediate stations unknown","map.path.last_hop":"last hop","map.path.none":"no path observed yet","map.path.route_record":"route record","map.rearrange":"Rearrange","map.replay":"Replay – no scan possible","map.role.coordinator":"Coordinator","map.role.end_device":"End device","map.role.router":"Router","map.role.unknown":"Unknown","map.routes.failed":"Routing table not answered","map.routes.not_asked":"Routing table not queried","map.routes.not_supported":"Routing table not supported","map.routes.offline_skipped":"Routing table skipped (offline)","map.routes.ok":"{n} active routes","map.routes.remembered":"Skipped in the next scan (routing table not supported).","map.rtg_unsupported":"Without routing table","map.scan.cancel":"Cancel","map.scan.failed":"The map scan could not be started.","map.scan.hint":"Queries the neighbour tables of all routers one after another, with a pause between routers. Takes about 2 minutes for 50 routers.","map.scan.joined":"A map scan is already running; its progress is shown.","map.scan.last_answer":"Last answer: {name}, {ago}","map.scan.locked":"Next scan possible in {min} min.","map.scan.never":"No map scan yet.","map.scan.not_streamed":"not streamed","map.scan.not_streamed_hint":"Without a collector channel Zigbee2MQTT queries by itself; the map appears only at the end.","map.scan.progress":"Router {done} of {total}","map.scan.query.lqi":"Asking {name} for its neighbour table (attempt {attempt})","map.scan.query.rtg":"Asking {name} for its routing table (attempt {attempt})","map.scan.query.z2m_networkmap":"Zigbee2MQTT queries all routers","map.scan.read_only":"Only administrators can refresh the map.","map.scan.replay":"No scans in replay.","map.scan.routes":"Read routes as well","map.scan.routes_hint":"With routes about 6 instead of 2 minutes for 50 routers; more radio traffic.","map.scan.skip_offline":"Skip offline routers","map.scan.skip_offline_z2m":"Only with a collector channel","map.scan.start":"Refresh","map.scan.state.cancelled":"cancelled","map.scan.state.failed":"failed","map.scan.state.interrupted":"interrupted","map.scan.state.timed_out":"timed out","map.scan.tables_only":"Neighbour tables from Zigbee2MQTT available, no own scan yet.","map.scan.wait":"waiting {s} of {max} s","map.scan.waiting_radio":"Waiting for the radio (another task is running).","map.scan.z2m":"Zigbee2MQTT","map.search":"Search device","map.select_hint":"Tap a device for details, path and connections. Esc clears the selection.","map.show_on_map":"Show on map","map.source.azd_scan":"AZD scan","map.source.join":"join","map.source.last_hop":"last hop","map.source.neighbor_table":"neighbour table","map.source.route_record":"route record","map.source.routing_table":"routing table","map.source.unknown":"unknown","map.source.z2m_observed":"Zigbee2MQTT map","map.source.z2m_request":"scan via Zigbee2MQTT","map.style.unmeasured":"Not measured","map.style.weak":"Weak","map.summary":"Summary","map.table.data_from":"data of the previous scan","map.table.entries":"{n} neighbours","map.table.failed":"not answered","map.table.not_asked":"not queried","map.table.not_supported":"not supported","map.table.offline_skipped":"skipped (offline)","map.table.ok":"answered","map.tables":"Neighbour tables","map.tables_age":"{count} routers, newest {ago}","map.unattached.no_connection":"No connection known","map.unattached.no_parent":"Parent not known","map.x_of_y":"{x} of {y}","map.zoom_in":"Zoom in","map.zoom_out":"Zoom out","metric.as_of":"as of {time}","metric.availability":"Availability","metric.availability.detail":"Sign of life in {with} of {recorded} recorded intervals","metric.incomplete":"period not completely recorded","metric.reason.few_everywhere":"Not enough values in any time slice.","metric.reason.gap_open":"Unknown: a recording gap has no known end.","metric.reason.needs_diagnosis":"Needs the device ratings of the diagnosis, which are not available yet.","metric.reason.no_answer":"No request was answered in the period.","metric.reason.no_observation":"Nothing was heard from this device in the period.","metric.reason.no_request":"No request was observed in the period.","metric.reason.no_retries":"No retry count observed.","metric.reason.no_rtt":"No response time was measured in the period.","metric.reason.not_recorded":"Nothing was recorded in the period.","metric.reason.not_supported":"The collector or coordinator does not provide this value.","metric.reason.short_history":"Less than {minutes} min of history so far.","metric.reason.stable_whole_only":"Only for the whole network and periods up to now.","metric.reason.state.insufficient_data":"Too few values for a statement.","metric.reason.state.no_data":"No values in the period.","metric.reason.state.not_countable":"The numbering does not allow counting.","metric.reason.state.not_supported":"The collector or coordinator does not provide this value.","metric.reason.state.unavailable":"This value is not available yet.","metric.reason.too_few":"{n} of at least {min} values","metric.response_time":"Response time","metric.response_time.detail":"Median · p95 {p95} · {n} answers","metric.retries":"Retries","metric.retries.detail":"{total} retries in {requests} requests","metric.retries.value":"{rate} per request","metric.stable.at_least":"at least since {time}","metric.stable.disturbed":"Currently disturbed","metric.stable.disturbed_detail":"A disturbance is still open.","metric.stable.exact":"since {time}","metric.stable_since":"Network stable since","metric.state.insufficient_data":"Not enough data","metric.state.no_data":"No data","metric.state.not_countable":"Not countable","metric.state.not_supported":"Not supported","metric.state.ok":"Values available","metric.state.unavailable":"Not available","metric.unanswered.detail":"{count} of {attempts} requests","metric.unanswered.timeouts":"{count} of them timed out","metric.unanswered_requests":"Unanswered requests","metrics.device_title":"Key metrics and response time","metrics.load_failed":"Key metrics could not be loaded.","metrics.period":"Period","metrics.period.14d":"Last 14 days","metrics.period.1h":"Last hour","metrics.period.24h":"Last 24 hours","metrics.period.7d":"Last 7 days","metrics.period.button.14d":"14 d","metrics.period.button.1h":"1 h","metrics.period.button.24h":"24 h","metrics.period.button.7d":"7 d","metrics.period.short.14d":"last 14 days","metrics.period.short.1h":"last 1 h","metrics.period.short.24h":"last 24 h","metrics.period.short.7d":"last 7 days","metrics.replay":"Replay","metrics.title":"Key metrics","nav.devices":"Devices","nav.devices_short":"Devices","nav.diagnosis":"Diagnosis","nav.diagnosis_short":"Diagnosis","nav.events":"Events","nav.label":"AZD navigation","nav.log":"Z2M log","nav.map":"Network map","nav.map_short":"Map","nav.more":"More","nav.more_label":"More views","nav.overview":"Overview","nav.overview_short":"Overview","nav.radio":"Radio analysis","nav.routers":"Routers","nav.settings":"Settings","nav.tasks":"Tasks","nav.tasks_active":"{count} running or waiting","nav.tests":"Tests","picker.all":"Select all","picker.count":"{selected} of {total} selected","picker.empty":"No matching devices.","picker.none":"Select none","picker.search":"Search devices","provenance.coordinator":"from the coordinator","provenance.derived":"derived","provenance.estimated":"estimated","provenance.measured":"measured","radio.attention.restart_failed":"Zigbee2MQTT ({target}) is not running again after the energy scan.","radio.attention.steps":"Please start Zigbee2MQTT by hand (add-on or container) and then check the state under Tasks.","radio.attention.waiting_for_access":"Zigbee2MQTT ({target}) was stopped for an energy scan; AZD is waiting for the management access to start it again.","radio.card.open":"Open radio analysis","radio.card.title":"Radio channels","radio.channel":"Channel","radio.channel_n":"Channel {n}","radio.chart.label":"Energy per channel: {name}","radio.chart.own":"Operating channel {channel} (contains own Zigbee traffic)","radio.chart.own_short":"in use","radio.chart.table":"Values as table","radio.chart.wifi":"Wi-Fi channel overlaps (frequency position, not measured)","radio.chart.wifi_channel":"Channel {n}","radio.chart.wifi_short":"Wi-Fi","radio.compare":"Comparison","radio.compare_chart":"Comparison of the energy per channel: {a} and {b}","radio.compare_line":"{a} ({at}) versus {b} ({bt})","radio.confirm.go":"Stop Zigbee2MQTT and measure","radio.confirm.name":"Name of the scan","radio.confirm.name_help":"Suggested: time of the scan. Only a name of your own keeps the measurement from automatic removal.","radio.confirm.no_control":"No Zigbee control and no device messages during this time; automations do not react.","radio.confirm.planned":"AZD treats the interruption as planned and reports no device outages; a settling time applies afterwards.","radio.confirm.radio_busy":"Another radio task is running; the scan waits until it is done.","radio.confirm.radio_free":"Radio free: no other task is running.","radio.confirm.restart":"AZD starts Zigbee2MQTT again even after an error, a timeout or a cancellation.","radio.confirm.text":"Zigbee2MQTT is stopped for the scan, about 30 s expected.","radio.confirm.text_last":"Zigbee2MQTT is stopped for the scan, last time {duration} without Zigbee2MQTT.","radio.confirm.title":"Start energy scan?","radio.delete":"Delete {name}","radio.delete_confirm":"Delete","radio.delete_text":"The scan “{name}” of {time} will be deleted.","radio.delete_title":"Delete scan?","radio.diff":"Difference ({unit})","radio.diff_help":"Difference in percentage points (first minus second scan). Channels without a value in one of the scans are left out.","radio.diff_title":"Largest differences","radio.error.bad_answer":"Unexpected answer of the coordinator","radio.error.connect_failed":"No connection to the coordinator","radio.error.connection_lost":"Connection to the coordinator lost","radio.error.formation_failure":"Coordinator reports FormationFailure","radio.error.no_answer":"Coordinator does not answer","radio.error.scan_failed":"Coordinator reports an error status","radio.error.scan_refused":"Coordinator refuses the scan","radio.error.scan_timeout":"Scan result did not arrive in time","radio.error.start_failed":"Coordinator network could not be started","radio.error.start_timeout":"Coordinator network did not start in time","radio.error.start_z2m_manually":"Start Zigbee2MQTT by hand","radio.failed_not_saved":"Failed or cancelled scans are not saved; they appear only in the task history.","radio.foreign":"Another AZD installation is intervening on this network right now (until {time} at the latest).","radio.head.channel":"Operating channel {channel}","radio.head.coordinator":"Coordinator {type}","radio.head.scan":"Energy scan of all 16 Zigbee channels","radio.instance":"Instance","radio.meaning":"What the value means","radio.meaning.after":"Afterwards","radio.meaning.after.text":"The interruption counts as planned; after the restart AZD waits for a settling time before it rates devices as conspicuous.","radio.meaning.limits":"Limits","radio.meaning.limits.text":"Snapshot of seconds; Wi-Fi, Bluetooth and microwaves vary over the day.","radio.meaning.own":"Operating channel","radio.meaning.own.text":"The value contains the own Zigbee traffic and is therefore higher.","radio.meaning.quantity":"Quantity","radio.meaning.quantity.text":"Received energy per channel, measured briefly by the coordinator, scaled to 0–100 %.","radio.name_too_long":"The name may have at most 80 characters.","radio.never_automatic":"The channel is never changed automatically.","radio.none":"No scan saved yet.","radio.not_measured":"not measured","radio.occupancy":"Channel occupancy","radio.offline":"Z2M stopped for {duration}","radio.over_limit":"All {max} saved scans are named. Please delete a scan or remove its name, otherwise no further scan starts.","radio.pick":"Select {name} for the comparison","radio.quietest":"Quietest channels of this scan: {channels}.","radio.reason.coordinator_address_unknown":"The address of the coordinator is unknown. Please enter it in the setup.","radio.reason.coordinator_not_accessible":"AZD cannot open the coordinator device (e.g. the USB stick belongs to the Zigbee2MQTT add-on).","radio.reason.coordinator_not_zstack":"The energy scan supports Z-Stack coordinators only.","radio.reason.intervention_open":"Zigbee2MQTT is not back yet after an earlier energy scan.","radio.reason.no_bridge_info":"No bridge information from Zigbee2MQTT yet.","radio.reason.not_set_up":"No management access set up. An admin can choose one under “Set up”.","radio.reason.replay":"No intervention is possible in replay.","radio.reason.way_not_offered":"The way set up is not offered in this mode of operation.","radio.recommend.available":"Channels with the lowest maximum over {scans} scans: {channels}.","radio.recommend.missing":"For a channel recommendation AZD needs scans at several times of day: {scans} of {required} scans, {windows} of {required_windows} time windows present.","radio.rename":"Rename {name}","radio.rename_text":"Leaving it empty removes the name.","radio.rename_title":"Rename scan","radio.running":"Energy scan running: {stage}.","radio.running_label":"Progress of the energy scan","radio.saved":"Saved scans","radio.saved_help":"Select two to compare; tap the name to show it.","radio.scan_line":"Measurement: “{name}” · {time} · energy per channel, relative 0–100 %","radio.setup.addon":"Zigbee2MQTT add-on","radio.setup.coordinator":"Address of the coordinator (optional)","radio.setup.coordinator_help":"e.g. tcp://192.0.2.10:6638 or /dev/ttyUSB0. Empty: from the Zigbee2MQTT configuration.","radio.setup.max_scans":"Saved scans at most","radio.setup.min_scans":"Scans for a recommendation","radio.setup.min_windows":"Time windows for a recommendation","radio.setup.open":"Set up","radio.setup.text":"The energy scan stops Zigbee2MQTT through this access and starts it again afterwards. Without a setup it is not available.","radio.setup.title":"Management access","radio.setup.way":"Way","radio.setup.way.ha_supervisor":"Home Assistant Supervisor (add-on)","radio.setup.way.none":"None (energy scan off)","radio.setup.way_help":"How AZD stops and starts Zigbee2MQTT.","radio.snapshot":"A scan is a snapshot.","radio.stage.checking":"Checking state","radio.stage.restarting":"Starting Zigbee2MQTT","radio.stage.saving":"Saving the scan","radio.stage.scanning":"Measuring channels ({sweep} of {sweeps})","radio.stage.stopping":"Stopping Zigbee2MQTT","radio.start":"Start energy scan","radio.state.unavailable":"Energy scan not available: {reason}","radio.state.unsupported":"Energy scan not supported: {reason}","radio.tag.compare":"comparison","radio.tag.shown":"shown","radio.to_tasks":"View in Tasks","radio.unit.pp":"percentage points","radio.warn":"Zigbee2MQTT is stopped for the scan. Afterwards AZD starts Zigbee2MQTT again in any case, also after an error, a timeout or a cancellation.","radio.warn_last":"Zigbee2MQTT is stopped for the scan. Last scan: {duration} without Zigbee2MQTT. Afterwards AZD starts Zigbee2MQTT again in any case, also after an error, a timeout or a cancellation.","read.answered_after":"First answer after {value} (measured in AZD from sending)","read.button":"Ask the device","read.cancel":"Cancel","read.counts":"{answered} of {total} values answered, {failed} failed","read.failed_names":"Failed: {names}","read.not_answered":"No answer received","read.progress":"{sent} of {total} values requested","read.reason":"Reason: {reason}","read.reason.aps_no_ack":"The device did not acknowledge receipt","read.reason.channel_access_failure":"Radio channel busy (interference)","read.reason.delivery_failed":"Delivery failed","read.reason.internal":"Internal error, see the log","read.reason.mac_no_ack":"The next radio hop did not acknowledge","read.reason.no_answer":"The device did not answer within the waiting time","read.reason.no_route":"The coordinator knows no route to the device","read.reason.not_awake":"The device did not report within the waiting time","read.reason.not_in_inventory":"The device is no longer in the inventory","read.reason.not_readable":"Zigbee2MQTT knows no values of this device that can be asked for","read.reason.not_sent":"Could not be sent","read.reason.other":"Other error","read.reason.timeout":"Timed out","read.reason.transaction_expired":"The message expired at the parent (device asleep?)","read.reason.unsupported_attribute":"The device does not support the value","read.state.answered":"The device answered","read.state.cancelled":"Cancelled","read.state.expired":"The device did not wake up","read.state.failed":"Request failed","read.state.no_answer":"No answer","read.state.not_readable":"Nothing to ask","read.state.running":"Asking the device …","read.state.waiting":"Will be asked when it next wakes up","read.unanswered_names":"Without answer: {names}","read.values_hint":"AZD does not show the values themselves; only the diagnostic values (signal, last heard) are updated.","read.waiting_until":"Battery device: AZD waits until {time} for the device to report and asks right then.","recording.chosen":"{count} devices selected in total.","recording.duration":"Duration","recording.duration_hint":"Whole hours from 1 to {max}, default {default}.","recording.export":"Export recording","recording.export_instance":"Export recording of {name}","recording.exported_none":"no instance yet","recording.fact.ends":"Ends at the latest","recording.fact.exported":"Fully exported","recording.fact.keep_until":"Protected until","recording.fact.last":"Last recording","recording.fact.limit":"Size limit","recording.fact.max_duration":"Maximum duration","recording.fact.observations":"Raw observations","recording.fact.runtime":"Running for","recording.fact.scope":"Scope","recording.fact.space":"Space used (estimate)","recording.fact.started":"Started","recording.fact.state":"State","recording.fact.stopped":"Stopped","recording.intro":"Protects the raw data of a period from retention and size cleanup, e.g. to export a problem later as a test data set. Default {default} hours, at most {max} days; the size limit is half of the storage limit. At a limit the recording stops without deleting anything. Afterwards the data stay protected until they are exported or released, at most {keep} days.","recording.keeps_running":"Keeps running when this page is closed.","recording.limit_hint":"Size limit {limit}. The recording runs on the server and continues when this page is closed.","recording.load_error":"The stored recording state could not be read; an earlier protection has ended.","recording.not_persistent":"Without a database the recording only lasts until the next restart.","recording.outcome.discarded":"released","recording.outcome.expired":"protection expired","recording.outcome.exported":"exported and released","recording.read_only":"Starting, stopping and exporting are reserved for administrators.","recording.reason.duration":"maximum duration reached","recording.reason.manual":"stopped by hand","recording.reason.size":"size limit reached","recording.release":"End protection","recording.release_note":"Without action the protection ends on {time}.","recording.release_text":"The recorded raw data then follow the normal retention again and are deleted with it. Export everything you need first.","recording.release_title":"End the protection of the recording?","recording.released":"Protection ended; the normal retention applies again.","recording.replay":"The full recording is locked in replay; exporting the test data remains possible.","recording.scope":"Scope","recording.scope_all":"All devices of all instances","recording.scope_choose":"Selected devices","recording.scope_selected":"{count} selected devices","recording.space":"{used} of {max} ({percent} %)","recording.start":"Start full recording","recording.started":"Full recording started.","recording.state.idle":"No recording","recording.state.recording":"Running","recording.state.stopped":"Stopped, data protected","recording.stop":"Stop recording","recording.stop_text":"Nothing more is recorded afterwards. The recorded data stay protected until they are exported or released, at most {days} days.","recording.stop_title":"Stop the full recording?","recording.stopped":"Full recording stopped.","recording.title":"Full recording","refresh.failed":"Not refreshed: {sources}. The other areas are up to date.","route.auto_period":"The route changes often: {changes} changes in 2 h. The view therefore shows 2 h. Frequent changes point to several equally good or weak paths.","route.before_first":"before the first route record","route.chain.direct":"direct","route.chain_line":"{hops} hops · {share} · {records}× · {time}","route.changes":"Last changes","route.changes.all":"Show all {count} changes","route.changes.from":"Before","route.changes.held":"Held for","route.changes.less":"Show fewer changes","route.changes.time":"Time","route.changes.to":"New","route.claim":"{source}: {value} ({time})","route.current":"current","route.deviates_banner":"Route possibly out of date at times: in {minutes} minutes ({pct} %) the message came over another last relay than the stored route suggests. Route records only come with changes.","route.direct":"direct (no relay)","route.estimated_hops":"estimated hop count","route.fact.differs":"differs – route possibly out of date","route.fact.differs_now":"differs","route.fact.direction":"Direction device → coordinator; the way back is at most presumably the reverse","route.fact.fits":"matches the route","route.fact.hops":"Hops","route.fact.last_hop":"Last hop","route.fact.older":"older than the route record, the newer route record applies","route.fact.parent":"Parent","route.fact.parent_na":"not applicable (routers forward themselves)","route.fact.parent_none":"no source names it","route.fact.path":"Path","route.fact.path_last_hop":"incomplete: no route record, only the last hop","route.fact.path_route":"Route record {time} · {ago}","route.fact.path_unknown":"unknown: no path data","route.fact.searches":"Route searches","route.fact.searches_value":'{count} "no route" confirmations in the period',"route.fact.signal":"Signal per hop","route.fact.signal_measured":"{count} of {total} sections measured","route.fact.superseded":"The last route ({chain}) is only the last known one: most later messages came over another last relay.","route.history":"Route history","route.history_empty":"No path data in the period.","route.history_incomplete":"Raw values only go back to {from}. Before that the history only shows the route valid then; single changes are listed under “Latest changes”.","route.history_range":"{from} – {to}","route.hop_label":"Hop {n}","route.hop_label_unnumbered":"Hop","route.hops.no_data":"no data in the period","route.hops.not_supported":"not supported (collector delivers no last hop)","route.hops.source.direct":"measured","route.hops.source.estimated":"estimated","route.hops.source.route":"estimated, confirmed by route records","route.hops.value":"{hops} ({relays} relays)","route.hops_label":"Hop {from}–{to}","route.last_hop_line":"heard {count}× · last {time}","route.legend.current":"current chain","route.legend.deviates":"last hop differs","route.legend.former":"former chain","route.legend.last_hop_minute":"message came over this last relay (per minute)","route.legend.match":"last hop matches","route.legend.no_chain":"Without a route record no relay chain is known.","route.legend.no_route":"last hop, route unknown","route.legend.record":"route record confirms chain","route.legend.unknown":"route unknown","route.link.coordinator_origin":"measured by the coordinator, mean of {count} messages in the period","route.link.hears":"{owner} reports {other} with LQI {value}","route.link.not_reported":"{owner} does not report {other}","route.link.table_origin":"neighbour table · {ago}","route.link.weaker":"weaker direction","route.load_failed":"The path to the coordinator could not be loaded.","route.lqi.good":"good","route.lqi.medium":"medium","route.lqi.strong":"strong","route.lqi.weak":"weak","route.lqi_value":"LQI {value}","route.node.coordinator":"Coordinator","route.node.device_line":"Device · {role}","route.node.last_hop":"Last hop","route.node.relay":"Relay {n}","route.node.relay_unnumbered":"Relay","route.node.target":"Destination","route.node.unknown":"unknown","route.node.unresolved":"unknown device (address {address})","route.not_supported":"Hops and last hop: not supported. The collector of this coordinator does not deliver them; the path stays unknown, the rest of the diagnosis goes on.","route.parent":"Parent","route.parent_hint":"Note: no parent known. Neither a route record nor the join message names it, and without a map scan there are no neighbour tables. This is common for sleeping battery devices and not an error by itself. Last heard {heard}.","route.parent_hint_tables":"Note: no parent known. Neither a route record nor the join message names it, and no neighbour table of the last map scan lists the device as a child. This is common for sleeping battery devices and not an error by itself. Last heard {heard}.","route.parent_presumed":"Parent (presumed)","route.path_label":"Path from the device to the coordinator","route.period":"Period of the path","route.period.14d":"14 d","route.period.1h":"1 h","route.period.24h":"24 h","route.period.2h":"2 h","route.period.7d":"7 d","route.period.custom":"in the chosen period","route.rare":"Rare paths ({count})","route.receiver_hears":"{receiver} hears {sender}","route.reliability.confirmed":"measured","route.reliability.contradictory":"contradictory","route.reliability.possibly_stale":"possibly out of date","route.reliability.suspected":"presumed","route.reliability.unknown":"unknown","route.reverse_unknown":"reverse direction unknown","route.role.coordinator":"Coordinator","route.role.end_device":"End device","route.role.router":"Router","route.role.unknown":"Role unknown","route.section_unknown":"unknown – {why}","route.select_chain":"Show this route in the path","route.selected":"selected","route.selected_banner":"Former route selected: valid {from} to {to}, according to the route record.","route.show_current":"Show current route","route.signal_unknown":"Signal unknown","route.source.join":"Join message","route.source.last_hop":"Last hop at the coordinator","route.source.neighbor_table":"Neighbour table","route.source.none":"no source","route.source.route_record":"Route record","route.source.routing_table":"Routing table","route.sources_note":"Sources: route record (device to coordinator, only on change), last hop at the coordinator, join message. AZD reads neighbour tables only with the map scan. No sensor values.","route.stripe":"Last hop at the coordinator (per minute)","route.stripe_line":"{minutes} minutes with reception · {deviating}× differing","route.subtitle":"Device → parent → relays → coordinator","route.suspected.last_hop_estimated_two_hops":"only presumed: by its estimated hop count the last hop came over exactly one relay; no route record confirms it","route.tile.chains":"Chains","route.tile.chains_sub":"different relay chains","route.tile.changes":"Changes","route.tile.changes_many":"at least {count}","route.tile.changes_sub":"in {period}","route.tile.hops":"Hops","route.tile.hops_sub":"shortest to longest route","route.tile.phase":"Longest phase","route.tile.phase_sub":"without a change","route.title":"Path to the coordinator","route.unknown_hops":"unknown ({count} hops)","route.unknown_hops_none":"unknown (hop count unknown)","route.via_last_hop":"via {name} (last hop)","route.why.insufficient_data":"too little data","route.why.needs_neighbor_or_routing_table":"AZD reads neighbour tables only with the map scan","route.why.no_data":"no data in the period","route.why.no_frame_with_last_hop":"no message with a last hop","route.why.no_link_quality":"no link quality measured","route.why.no_path_data":"no path data in the period","route.why.no_route_record":"without a route record the stations in between are not known","route.why.not_heard_directly_only":"the sender did not only reach the coordinator directly","route.why.not_measured":"neighbour table without an LQI value","route.why.not_reported":"neither side lists the other in its neighbour table","route.why.not_supported":"not supported","route.why.unavailable":"not available","route.why.unknown":"reason unknown","routers.basis":"Period {period} · basis: {devices} devices with path data, {frames} messages, {direct} of them direct","routers.basis_period":"Period {period}","routers.bottleneck":"Bottleneck","routers.bottleneck_banner":"Bottleneck: {uses} of {devices} devices with path data depend on {name} (more than {pct} %).","routers.card.bar":"{share} of the devices with path data","routers.card.basis":"Period {period} · basis: {devices} devices with path data","routers.card.open":"All routers","routers.card.title":"Active routers","routers.col.link":"Link","routers.col.rtt":"Response time","routers.col.usage":"Usage","routers.critical":"Critical dependency (mains devices: {count}): they depend on exactly one router, no other path was observed in the period.","routers.critical_chip":"{count} critically dependent","routers.critical_hints":"Note: end devices with only one router: {count}. For end devices with one parent this is normal.","routers.critical_on":"depends only on {router}","routers.dependency.dependent":"dependent","routers.dependency.occasional":"occasional","routers.dev.count":"Messages","routers.dev.count_value":"{count} of {total}","routers.dev.critical":"critical: no other path","routers.dev.dependency":"Dependency","routers.dev.last":"last","routers.dev.name":"Device","routers.dev.share":"Share","routers.load_failed":"The router usage could not be loaded.","routers.no_devices":"No devices in the period.","routers.none_with_traffic":"No router was a last hop in the period.","routers.note":"Usage = messages that reached the coordinator with the router as last hop (coordinator's view). Route records do not count as traffic. Dependent: at least {share} % share, {messages} messages and use within the last {hours} h (configurable).","routers.note.no_forwarded_traffic_observed":"no forwarded traffic observed","routers.note.seen_only_in_route_records":"only seen as an intermediate relay in route records","routers.open_router":"Open {name}","routers.rtt_value":"Median {p50} · p95 {p95}","routers.state.no_data":"Too little data: no message with a last hop in the period. This does not mean that the routers forward nothing.","routers.state.not_supported":"Router usage not supported: the collector of this coordinator delivers no last hop (e.g. EmberZNet). Link quality and response time are still shown.","routers.title":"Routers","routers.unresolved":"Unknown last relays","routers.unresolved_line":"{count} messages","routers.usage":"{observed} of {devices} devices · {uses} dependent","routers.without":"Without observed traffic","rssi.source":"RSSI at the coordinator, last frame (device table, ZeroStack, read {ago})","rssi.value":" · RSSI {value}","scenes.title":"Scenes","scenes.unnamed":"Scene {id}","settings.collector":"Collector","settings.collector.help":"The collector is an extension in Zigbee2MQTT. Install, update and remove send the extension to Zigbee2MQTT; no radio traffic is caused.","settings.export":"Export and recording","settings.info":"About","settings.instances":"Instances","settings.profiles":"Diagnosis profiles","settings.storage":"Storage","settings.system":"System","settings.z2m":"Zigbee2MQTT","settings.z2m.help":"Log level and restart of Zigbee2MQTT. Shown is the value Zigbee2MQTT confirmed.","source.device_get":"Device details","source.device_list":"Device list","source.event_list":"Events","source.instances":"Instances","source.other":"other data","source.status":"System state","source.storage":"Storage settings","source_of.azd":"stored in AZD","source_of.collector":"observed by the collector","source_of.ha":"from Home Assistant","source_of.inventory":"from the Zigbee2MQTT inventory","source_of.none":"no source","source_of.z2m":"reported by Zigbee2MQTT","state.as_of":"As of {time}","state.loading":"Loading …","state.read_only":"Read only: changes are reserved for administrators.","state.stale":"outdated","storage.buffered":"Not written yet","storage.dropped":"Dropped (buffer full)","storage.effective":"Actually reached: {value} {unit} – shortened by the size limit.","storage.failure":"Reason","storage.intro":"How long AZD keeps measurements and events and how large the database may grow. Changes apply without a restart.","storage.invalid":"Please enter whole numbers.","storage.last_flush":"Last written","storage.oldest_events":"Oldest event","storage.oldest_raw":"Oldest raw measurement","storage.range":"allowed {min} to {max} {unit}","storage.saved":"Saved.","storage.set_aside":"Damaged file set aside","storage.setting.buffer_limit":"Buffer limit","storage.setting.event_retention_days":"Keep events","storage.setting.flush_interval_s":"Write interval","storage.setting.max_size_mb":"Database size limit","storage.setting.raw_retention_hours":"Keep raw data","storage.setting.rollup_1h_retention_days":"Keep hourly values","storage.setting.rollup_5m_retention_days":"Keep 5-minute values","storage.shorter_text":"A shorter retention permanently deletes older data at the next cleanup.","storage.shorter_title":"Shorten retention?","storage.title":"Storage","storage.used":"Used storage","storage.used_of":"{used} of {max} used","sys.active_tasks":"Active tasks","sys.background":"Background checks","sys.background.help":"Asks every mains powered device (routers and end devices) regularly with one small query, to notice a device that stopped answering. Causes a little radio traffic; battery devices are never woken. A profile can exclude devices.","sys.background.hour":"1 hour","sys.background.hours":"{count} hours","sys.background.interval":"Each device at most every","sys.background.switch":"Background checks on","sys.capabilities":"Capabilities","sys.capabilities.value":"{available} available · {limited} limited · {unsupported} not supported","sys.cause.bridge_state_offline":"Zigbee2MQTT reports offline","sys.cause.bridge_state_online":"Zigbee2MQTT reports online again","sys.cause.broker_disconnected":"broker disconnected","sys.cause.no_batch_since_install":"no batch since the installation","sys.cause.no_collector_batch":"no batch from the collector","sys.cause.z2m_offline":"Zigbee2MQTT offline","sys.collector.installed_no_data":"Installed, but no data","sys.collector.quiet":"No data any more","sys.collector.receiving":"Data arriving","sys.collector.setting_up":"Setting up","sys.collector.unknown":"Unknown","sys.coordinator":"Coordinator","sys.core":"AZD","sys.database":"Database","sys.diag_settings":"Diagnosis settings","sys.disk_life":"Disk wear according to the Supervisor","sys.dropped":"{count} message(s) dropped","sys.errors":"Internal errors","sys.errors.core":"{failures} in the self-diagnosis","sys.errors.value":"Processing {ingest} · self-diagnosis {infra} · rating {diagnosis}","sys.gaps":"Detected gaps","sys.gaps.last":"last {time}","sys.gaps.value":"{batches} batches lost · {events} events dropped in the collector · {transport} messages dropped in transport","sys.interface.diagnostics":"Diagnostics interface (collector)","sys.interface.management":"Management interface","sys.last_telemetry":"Last telemetry","sys.management.available":"available","sys.management.not_set_up":"not set up","sys.management.unavailable":"not available","sys.management.unsupported":"not supported","sys.medium":"Storage medium","sys.medium.emmc":"eMMC","sys.medium.hdd":"Hard disk","sys.medium.hint":"Note: on this storage medium a shorter raw data retention (now {hours} h) spares the storage. Nothing is changed automatically.","sys.medium.hint_link":"To the retention","sys.medium.nvme":"NVMe","sys.medium.sd_card":"SD card","sys.medium.ssd":"SATA SSD","sys.medium.uncertain":"detection uncertain","sys.medium.unknown":"Unknown","sys.medium.usb":"USB (cannot be told apart)","sys.medium.virtual":"Virtual disk","sys.messages":"Messages per minute","sys.messages.too_little":"too little data: only {covered} of {window} full minutes counted","sys.messages.value":"MQTT {mqtt} · collector observations {collector}","sys.mode.production":"production","sys.mode.replay":"replay","sys.mode.test":"test","sys.no_data":"No self-diagnosis available.","sys.origin.decision":"user decision","sys.origin.former":"from the former project","sys.origin.new":"assumption","sys.processing":"Processing in AZD","sys.processing.value":"{p50} ms typical · {p95} ms worst","sys.queue":"Queue","sys.queue.none":"not available (no own queue or not connected)","sys.queue.value":"{queued} of at most {limit} messages waiting","sys.threshold.azd_gap_min_s":"AZD stop counts as gap from","sys.threshold.bridge_busy_p99_ms":"Zigbee2MQTT busy from (p99)","sys.threshold.bridge_late_min_samples":"Zigbee2MQTT slow: minimum samples","sys.threshold.bridge_late_p95_ms":"Zigbee2MQTT slow from (p95)","sys.threshold.capture_silence_s":"Capture disturbed after silence of","sys.threshold.changed":"changed","sys.threshold.collector_setup_s":"Collector: setup time","sys.threshold.coordinator_check_timeout_s":"Router check timeout","sys.threshold.default":"default {value}","sys.threshold.flags_window_min":"Network notes: window","sys.threshold.hang_baseline_min":"Hang: comparison period","sys.threshold.hang_baseline_min_frames":"Hang: minimum traffic for comparison","sys.threshold.hang_failed_pct":"Hang: share of failed sends","sys.threshold.hang_frame_rate_pct":"Hang: radio traffic below","sys.threshold.hang_min_sends":"Hang: minimum sends","sys.threshold.hang_srsp_timeouts":"Hang: SRSP timeouts","sys.threshold.hang_window_min":"Hang: window","sys.threshold.health_check_timeout_s":"Reachability check timeout","sys.threshold.health_stale_min":"bridge/health outdated after","sys.threshold.host_duplicates_min":"Host: duplicate sends","sys.threshold.host_rejections_min":"Host: parameter rejections","sys.threshold.host_window_min":"Host: window","sys.threshold.mass_outage_min_devices":"Mass outage: minimum devices","sys.threshold.mass_outage_pct":"Mass outage: share of devices","sys.threshold.mass_outage_window_s":"Mass outage: window","sys.threshold.mqtt_slow_min_samples":"MQTT slow: minimum samples","sys.threshold.mqtt_slow_p95_ms":"MQTT slow from (p95)","sys.threshold.stabilization_min":"Stable after","sys.thresholds":"Thresholds of the infrastructure rules","sys.thresholds.help":"When AZD assumes an infrastructure problem instead of single devices. Every value names its origin.","sys.thresholds.invalid":"{name}: please enter a whole number.","sys.thresholds.kept":"The previous values still apply.","sys.thresholds.reset":"All to default","sys.thresholds.saved":"Saved.","sys.version":"Version","sys.versions":"Versions","sys.versions.value":"Collector {collector} · Zigbee2MQTT {z2m} · herdsman {herdsman} · coordinator firmware {firmware}","sys.warning.collector_copy":"Another copy of the collector under a different name ({names}); Zigbee2MQTT may load the old one","sys.warnings":"Warnings","sys.warnings.none":"none","sys.writes":"Writes","sys.writes.reason.not_readable":"not readable","sys.writes.reason.too_little_data":"too little data yet","sys.writes.value":"{amount} per day (whole disk)","sys.zerostack":"ZeroStack telemetry","sys.zerostack.check":"Check for ZeroStack","sys.zerostack.check_failed":"last check without an answer from the coordinator","sys.zerostack.checked":"checked {time}","sys.zerostack.dup_off":"duplicate counters switched off after three failures","sys.zerostack.help":"Additional values straight from a ZeroStack firmware. “Check for ZeroStack” asks the coordinator once (as at the start of Zigbee2MQTT, no radio traffic).","sys.zerostack.help_on":"ZeroStack is confirmed. Switched on, the coordinator reports retries and signal of the first hop, its device table and dropped duplicates. No extra radio traffic; off by default.","sys.zerostack.no_answer":"The collector did not answer in time. The state follows as soon as it reports.","sys.zerostack.nodes":"{n} devices at the coordinator","sys.zerostack.overflow":"duplicate counters overflowed: {n} not counted (24 h)","sys.zerostack.reason.collector_outdated":"collector too old, please update","sys.zerostack.reason.no_collector":"no collector","sys.zerostack.reason.not_zerostack":"coordinator without ZeroStack","sys.zerostack.reason.not_zstack":"Z-Stack coordinators only","sys.zerostack.reason.waiting":"waiting for the collector","sys.zerostack.state.error":"error","sys.zerostack.state.not_checked":"not checked","sys.zerostack.state.off":"off","sys.zerostack.state.on":"on","sys.zerostack.state.refused":"refused (off until restart)","sys.zerostack.state.starting":"switching on","sys.zerostack.state.unavailable":"not available","sys.zerostack.state.unsupported":"not supported by the coordinator","sys.zerostack.switch":"Switch telemetry on","sys.zerostack.topo":"device table read {time}","sys.zerostack.topo_off":"device table switched off after three failures","task.type.background_check":"Background check","task.type.device_read":"Read from device","task.type.device_test":"Device test","task.type.e2e_test":"End-to-end test","task.type.energy_scan":"Energy scan","task.type.network_map":"Network map","task.type.network_test":"Router test","task.type.wake_test":"Wake-up test","tasks.all_history":"Full history","tasks.cancel":"Cancel","tasks.cancel_label":"Cancel {task}","tasks.cancelled.instance_stopped":"cancelled (instance reloaded or removed)","tasks.cancelled.restart":"cancelled (restart)","tasks.cancelled.user":"cancelled (by hand)","tasks.col.duration":"Duration","tasks.col.result":"Result","tasks.col.scope":"Scope","tasks.col.time":"Time","tasks.col.type":"Kind","tasks.details":"Details","tasks.details_label":"Details of {task}","tasks.duration.min_s":"{min} min {s} s","tasks.duration.observed":"–","tasks.duration.unknown":"–","tasks.explain":"Only one radio-intensive task runs per Zigbee network at a time; waiting tasks start afterwards automatically in the order shown. Waiting for the radio does not count as response time of the device.","tasks.filter.all":"All","tasks.filter.errors":"only with errors","tasks.filter.label":"Filter the history","tasks.filter.observed":"include Z2M frontend","tasks.history.explain":"Cancelled and failed tasks stay in the history. AZD sees requests of the Z2M frontend only by their answer; their duration is unknown. The history is separate from the events and survives restarts.","tasks.history.none":"No task finished in the chosen period.","tasks.intro.history":"All finished queries, scans and tests in one place.","tasks.intro.running":"Queries, scans and tests keep running in the background, also when the page is closed.","tasks.journal_error":"The task journal was unreadable and was set aside (file ending .broken). The earlier history is therefore missing.","tasks.more":"Load more","tasks.none_recent":"No task has finished yet.","tasks.none_running":"No task is running. A task starts, for example, with “Read from device” in the device details.","tasks.not_persistent":"This runtime has no place for the journal: tasks and history last only until the next restart.","tasks.open_device":"Open device","tasks.origin.azd":"AZD","tasks.origin.observed":"Z2M frontend · only observed · time = end","tasks.period.24h":"24 h","tasks.period.30d":"30 d","tasks.period.7d":"7 d","tasks.progress":"{done} of {total}","tasks.progress_label":"Progress of {task}","tasks.queue_position":"position {n} in the queue","tasks.radio.busy":"Radio in use by “{task}” (started {since})","tasks.radio.explain":"Only one radio-intensive task at a time. Waiting tasks start afterwards automatically in this order.","tasks.reason.coordinator_failed":"Coordinator error during the scan","tasks.reason.internal":"Internal error, see the log","tasks.reason.service_failed":"Zigbee2MQTT could not be controlled","tasks.reason.service_state_unknown":"State of Zigbee2MQTT unknown","tasks.reason.timeout":"Maximum duration of the task reached","tasks.reason.z2m_not_back":"Zigbee2MQTT did not come back","tasks.recent":"Recently finished","tasks.recovered":"{count} tasks were cancelled by a restart of AZD. Nothing was restarted automatically.","tasks.recovered_one":"1 task was cancelled by a restart of AZD. Nothing was restarted automatically.","tasks.result.energy_saved":"Scan saved","tasks.result.map":"{nodes} devices · {links} links","tasks.result.read":"{answered}/{total} answered","tasks.result.read_failed":"{count} failed","tasks.result.test":"{answered}/{total} answered","tasks.running":"Running","tasks.scope.network":"whole network","tasks.scope.network_no_routes":"whole network, without routes","tasks.scope.network_routes":"whole network, with routes","tasks.started":"started {time}","tasks.state.cancelled":"cancelled","tasks.state.failed":"failed","tasks.state.running":"running","tasks.state.succeeded":"done","tasks.state.timed_out":"timed out","tasks.state.waiting":"waiting","tasks.tab.history":"History","tasks.tab.running":"Running and waiting","tasks.tab.running_count":"Running and waiting ({count})","tasks.tabs":"Task sections","tasks.times.queue":"waiting for the radio {value}","tasks.times.radio":"of which adapter and radio {value} (collector)","tasks.times.radio_missing":"time in adapter and radio not measured (no collector value)","tasks.times.response":"answer {value} (measured in AZD)","tasks.times.wake":"waiting for wake-up {value}","tasks.times.z2m":"Zigbee2MQTT and MQTT {value} (calculated)","tasks.wait.device_asleep":"waiting for the device to wake up · uses no radio · at most until {until}","tasks.wait.radio_busy":"waiting for the radio · reason: “{task}” is running","tasks.wait.starting":"starting …","tasks.waiting":"Waiting","tests.again":"Test again","tests.all_history":"All in the history","tests.background.checking":"checking","tests.background.explain":"Queries single mains powered devices at long intervals, never during a test or another task. A profile can exclude devices. Interval and switch also under Settings → System.","tests.background.kept":"Results and last checks are kept across restarts.","tests.background.last":"Last: {device} at {time} · {result}","tests.background.memory":"Results are kept until the next restart only.","tests.background.paused.after_task":"paused: shortly after a task","tests.background.paused.no_candidates":"no suitable device (mains powered, interviewed, readable value, not excluded by its profile)","tests.background.paused.off":"switched off","tests.background.paused.radio_busy":"paused: radio busy","tests.background.paused.settling":"paused: network settles after the start","tests.background.paused.task_active":"paused: another task is running","tests.background.paused.unavailable":"paused: Zigbee2MQTT not reachable","tests.background.paused.wake_test":"paused: wake-up test running","tests.background.state":"Interval {interval} per device · {candidates} devices suitable · {checks} checks","tests.background.switch":"Check devices in the background","tests.background.title":"Background checks","tests.code.busy":"coordinator busy, not the device","tests.code.coordinator_timeout":"coordinator did not take the request, not the device","tests.code.needs_collector":"testable only with the collector","tests.code.not_readable":"no readable value","tests.code.other":"failure of Zigbee2MQTT that AZD cannot classify","tests.code.other_status":"coordinator status AZD does not know (code in brackets)","tests.code.timeout":"no answer within the wait","tests.col.median":"Median","tests.col.queries":"{count} queries","tests.col.result":"Result","tests.col.router":"Router","tests.details":"Details","tests.device.button":"Test device","tests.device.details":"Test result","tests.device.last":"Last test {time}:","tests.device.running":"Test running …","tests.device.wake_button":"Wake-up test","tests.device.wake_cancel":"Cancel wake-up test","tests.device.wake_running":"Wake-up test waits for the device …","tests.e2e.azd":"AZD","tests.e2e.button":"Test end to end","tests.e2e.help":"Queries {device} (router close to the coordinator) once and splits the time.","tests.e2e.mqtt_note":"Without broker timestamps MQTT cannot be separated from Zigbee2MQTT.","tests.e2e.no_target":"No reachable router with a readable value known.","tests.e2e.ok":"Answer received","tests.e2e.radio":"Radio (collector)","tests.e2e.radio_missing":"only with collector","tests.e2e.title":"End-to-end test","tests.e2e.total":"Total","tests.e2e.z2m_mqtt":"Zigbee2MQTT and MQTT","tests.error.battery_device":"Battery device: please use the wake-up test, the device is mostly asleep.","tests.error.mains_device":"Mains powered device: please use “Test device”.","tests.error.needs_collector":"This device has no value to query. It can only be tested with the collector installed.","tests.error.no_routers":"No router found that can be tested.","tests.error.not_readable":"Zigbee2MQTT knows no readable value for this device; a test is not possible.","tests.explain":"Query channel: {channel} (Zigbee2MQTT reads one value of the device). The response time includes MQTT and Zigbee2MQTT; the pure radio time is only available with the collector. A report the device sends by itself during the query counts as answer; read times of a few milliseconds with care.","tests.failures.explain":"Counted per device from tests and background checks.","tests.failures.none":"No failure codes ({tasks} tests evaluated).","tests.failures.title":"Failure codes of the last 7 days","tests.flag.failing":"not answering","tests.flag.slow":"slow","tests.flag.unreliable":"unreliable","tests.flag.watch":"watch","tests.hint.first_slow":"first answer much slower (route was probably searched again)","tests.instance":"Showing the instance “{name}”; choose another one above.","tests.intro":"Targeted queries to devices: response time, failure code and rating by the device's profile. Every test starts only on a click and causes radio traffic.","tests.kind.device":"Test device","tests.kind.device_help":"{queries} queries to a mains powered device","tests.kind.network":"Test routers","tests.kind.network_help":"{routers} routers, {offline} of them offline","tests.kind.wake":"Wake-up test","tests.kind.wake_help":"Battery device: waits for {samples} wake-ups","tests.kpi.answers":"Answers","tests.kpi.median":"Median","tests.kpi.slowest":"Slowest","tests.kpi.unanswered":"Without answer","tests.more.title":"More checks","tests.network.all":"Show {count} routers with {queries}/{queries}","tests.network.confirm_text":"Every router is queried several times, one after another. The radio is busy for other tasks meanwhile.","tests.network.confirm_title":"Test all routers?","tests.network.fewer":"Show only conspicuous routers","tests.offline_suspected":"probably offline (not heard passively either)","tests.open_device":"Open device","tests.phase.answer":"Device is awake: query running · waiting for {waited} (time limit {timeout}) · test ends by {until}","tests.phase.query":"Query {query}/{queries} to {device} · waiting for {waited} for an answer (time limit {timeout})","tests.phase.query_late":"Query {query}/{queries} to {device} · no answer within the time limit {timeout} · waiting for {waited}, at most {left} more for a late message of Zigbee2MQTT","tests.phase.wake":"Sample {sample}/{samples}: waiting for the wake-up · uses no radio · until {until} at most","tests.query.basic_read":"Queried: basic read (zclVersion), because the device has no other value. The collector measures the answer time.","tests.query.basic_read_short":"basic read","tests.radio.busy":"Radio busy: “{task}” since {since}; the test waits in line","tests.radio.free":"Radio free","tests.read_only":"Read only: only users with write permission can start tests.","tests.recent":"Recently finished","tests.recent_none":"No test has run yet.","tests.refused.already_running":"Already running: “{task}”","tests.refused.other":"Not started: {reason}","tests.refused.too_many_tasks":"Too many tasks in line; please try again later","tests.refused.too_soon":"Next router test possible from {time}","tests.refused.wake_limit":"Too many devices are already waiting for a wake-up; please end a test","tests.replay":"Replay: tests are locked, only recorded results are shown.","tests.result.answered":"Result {answered}/{total}","tests.result.finished":"finished {time}","tests.result.hint":"Notable: {text}","tests.result.median":"Median {value}","tests.result.none":"No results yet.","tests.result.partial":"Interim result","tests.result.title":"Result","tests.routes.button":"Query routing tables","tests.routes.confirm_text":"Zigbee2MQTT asks every router for its tables. This causes much radio traffic and can take a few minutes.","tests.routes.confirm_title":"Query routing tables?","tests.routes.help":"Asks all routers for their neighbour and routing tables and updates the network map. Without the collector's query channel Zigbee2MQTT does this in one go: no order by reachability and no memory of routers without a routing table.","tests.routes.started":"Query started; the results appear in the network map","tests.routes.title":"Query routing tables","tests.running":"Running tests","tests.scope.routers":"all routers","tests.scope.selection":"{count} routers","tests.show":"show","tests.start.button":"Start test","tests.start.device":"Device","tests.start.kind":"Kind of test","tests.start.network_note":"Routers without sign of life come last; two router tests keep a minimum interval.","tests.start.pick_hint":"Without a choice all routers are tested.","tests.start.pick_routers":"Choose single routers","tests.start.routers":"{count} routers are queried one after another.","tests.start.routers_chosen":"{count} chosen routers are queried one after another.","tests.start.title":"Start test","tests.started":"Test started","tests.task_state":"Test {state}","tests.verdict.failed":"conspicuous","tests.verdict.insufficient":"too few answers for a rating","tests.verdict.passed":"inconspicuous","tests.wake.note":"For sleeping devices a long wait does not count as slow; only the answer after the wake-up is rated.","tests.wake.open":"open","tests.wake.sample":"Sample {n}","tests.wake.sample_times":"Wait for wake-up {wake} · for radio {radio}","tests.wake.samples":"Samples","tests.wake.slots":"Waiting devices: {used} of at most {limit} (tests and reads together)","tests.wake.title":"Wake-up tests","title.device":"Device","title.devices":"Devices","title.diagnosis":"Diagnosis","title.events":"Events","title.log":"Zigbee2MQTT log","title.map":"Network map","title.overview":"Overview","title.profiles":"Diagnostic profiles","title.radio":"Radio analysis","title.routers":"Routers","title.settings":"Settings","title.tasks":"Tasks","title.tests":"Tests","unit.batches":"batches","unit.count":"times","unit.days":"days","unit.dbm":"dBm","unit.events":"events","unit.gib":"GiB","unit.hops":"hops","unit.hours":"hours","unit.lqi":"LQI","unit.mb":"MB","unit.mib":"MiB","unit.minutes":"min","unit.ms":"ms","unit.percent":"%","unit.raw":"raw value","unit.s":"s","unit.seconds":"seconds","unit.values":"measurements","value.missing":"not available","value.no":"no","value.off":"off","value.on":"on","value.yes":"yes","zs.ack_signal":"acknowledgement signal avg {mean} (min {min}, {n} values)","zs.ack_signal_none":"no acknowledgement signal","zs.coordinator_view":"Coordinator's view ({time}): last hop {last_hop}, {hops} hops, RSSI {rssi}, LQI {lqi}, age {age}","zs.direct":"direct","zs.duplicates":"Dropped duplicates: {aps} APS, {nwk} NWK","zs.first_hop":"First hop: {retried} of {sent} sends retried ({pct}), {noack} without acknowledgement, {aps} APS retries","zs.note.dup_repeats":"Repeated messages","zs.note.link_retries":"Coordinator retries","zs.note.weak_signal":"Weak signal","zs.source":"Coordinator (ZeroStack)","zs.view_note":"From the coordinator's device table at reading time; not mixed with the measured hops above."}});var F5=globalThis,I5=F5.ShadowRoot&&(F5.ShadyCSS===void 0||F5.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,S3=Symbol(),a7=new WeakMap,e5=class{constructor(i,e,t){if(this._$cssResult$=!0,t!==S3)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=i,this.t=e}get styleSheet(){let i=this.o,e=this.t;if(I5&&i===void 0){let t=e!==void 0&&e.length===1;t&&(i=a7.get(e)),i===void 0&&((this.o=i=new CSSStyleSheet).replaceSync(this.cssText),t&&a7.set(e,i))}return i}toString(){return this.cssText}},N5=H=>new e5(typeof H=="string"?H:H+"",void 0,S3),v=(H,...i)=>{let e=H.length===1?H[0]:i.reduce((t,r,C)=>t+(a=>{if(a._$cssResult$===!0)return a.cssText;if(typeof a=="number")return a;throw Error("Value passed to 'css' function must be a 'css' function result: "+a+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(r)+H[C+1],H[0]);return new e5(e,H,S3)},H7=(H,i)=>{if(I5)H.adoptedStyleSheets=i.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let e of i){let t=document.createElement("style"),r=F5.litNonce;r!==void 0&&t.setAttribute("nonce",r),t.textContent=e.cssText,H.appendChild(t)}},y3=I5?H=>H:H=>H instanceof CSSStyleSheet?(i=>{let e="";for(let t of i.cssRules)e+=t.cssText;return N5(e)})(H):H;var{is:W9,defineProperty:G9,getOwnPropertyDescriptor:U9,getOwnPropertyNames:K9,getOwnPropertySymbols:j9,getPrototypeOf:Y9}=Object,Q5=globalThis,V7=Q5.trustedTypes,X9=V7?V7.emptyScript:"",J9=Q5.reactiveElementPolyfillSupport,t5=(H,i)=>H,w3={toAttribute(H,i){switch(i){case Boolean:H=H?X9:null;break;case Object:case Array:H=H==null?H:JSON.stringify(H)}return H},fromAttribute(H,i){let e=H;switch(i){case Boolean:e=H!==null;break;case Number:e=H===null?null:Number(H);break;case Object:case Array:try{e=JSON.parse(H)}catch{e=null}}return e}},n7=(H,i)=>!W9(H,i),o7={attribute:!0,type:String,converter:w3,reflect:!1,useDefault:!1,hasChanged:n7};Symbol.metadata??=Symbol("metadata"),Q5.litPropertyMetadata??=new WeakMap;var A1=class extends HTMLElement{static addInitializer(i){this._$Ei(),(this.l??=[]).push(i)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(i,e=o7){if(e.state&&(e.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(i)&&((e=Object.create(e)).wrapped=!0),this.elementProperties.set(i,e),!e.noAccessor){let t=Symbol(),r=this.getPropertyDescriptor(i,t,e);r!==void 0&&G9(this.prototype,i,r)}}static getPropertyDescriptor(i,e,t){let{get:r,set:C}=U9(this.prototype,i)??{get(){return this[e]},set(a){this[e]=a}};return{get:r,set(a){let V=r?.call(this);C?.call(this,a),this.requestUpdate(i,V,t)},configurable:!0,enumerable:!0}}static getPropertyOptions(i){return this.elementProperties.get(i)??o7}static _$Ei(){if(this.hasOwnProperty(t5("elementProperties")))return;let i=Y9(this);i.finalize(),i.l!==void 0&&(this.l=[...i.l]),this.elementProperties=new Map(i.elementProperties)}static finalize(){if(this.hasOwnProperty(t5("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(t5("properties"))){let e=this.properties,t=[...K9(e),...j9(e)];for(let r of t)this.createProperty(r,e[r])}let i=this[Symbol.metadata];if(i!==null){let e=litPropertyMetadata.get(i);if(e!==void 0)for(let[t,r]of e)this.elementProperties.set(t,r)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let r=this._$Eu(e,t);r!==void 0&&this._$Eh.set(r,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(i){let e=[];if(Array.isArray(i)){let t=new Set(i.flat(1/0).reverse());for(let r of t)e.unshift(y3(r))}else i!==void 0&&e.push(y3(i));return e}static _$Eu(i,e){let t=e.attribute;return t===!1?void 0:typeof t=="string"?t:typeof i=="string"?i.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(i=>this.enableUpdating=i),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(i=>i(this))}addController(i){(this._$EO??=new Set).add(i),this.renderRoot!==void 0&&this.isConnected&&i.hostConnected?.()}removeController(i){this._$EO?.delete(i)}_$E_(){let i=new Map,e=this.constructor.elementProperties;for(let t of e.keys())this.hasOwnProperty(t)&&(i.set(t,this[t]),delete this[t]);i.size>0&&(this._$Ep=i)}createRenderRoot(){let i=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return H7(i,this.constructor.elementStyles),i}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(i=>i.hostConnected?.())}enableUpdating(i){}disconnectedCallback(){this._$EO?.forEach(i=>i.hostDisconnected?.())}attributeChangedCallback(i,e,t){this._$AK(i,t)}_$ET(i,e){let t=this.constructor.elementProperties.get(i),r=this.constructor._$Eu(i,t);if(r!==void 0&&t.reflect===!0){let C=(t.converter?.toAttribute!==void 0?t.converter:w3).toAttribute(e,t.type);this._$Em=i,C==null?this.removeAttribute(r):this.setAttribute(r,C),this._$Em=null}}_$AK(i,e){let t=this.constructor,r=t._$Eh.get(i);if(r!==void 0&&this._$Em!==r){let C=t.getPropertyOptions(r),a=typeof C.converter=="function"?{fromAttribute:C.converter}:C.converter?.fromAttribute!==void 0?C.converter:w3;this._$Em=r;let V=a.fromAttribute(e,C.type);this[r]=V??this._$Ej?.get(r)??V,this._$Em=null}}requestUpdate(i,e,t,r=!1,C){if(i!==void 0){let a=this.constructor;if(r===!1&&(C=this[i]),t??=a.getPropertyOptions(i),!((t.hasChanged??n7)(C,e)||t.useDefault&&t.reflect&&C===this._$Ej?.get(i)&&!this.hasAttribute(a._$Eu(i,t))))return;this.C(i,e,t)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(i,e,{useDefault:t,reflect:r,wrapped:C},a){t&&!(this._$Ej??=new Map).has(i)&&(this._$Ej.set(i,a??e??this[i]),C!==!0||a!==void 0)||(this._$AL.has(i)||(this.hasUpdated||t||(e=void 0),this._$AL.set(i,e)),r===!0&&this._$Em!==i&&(this._$Eq??=new Set).add(i))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let i=this.scheduleUpdate();return i!=null&&await i,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[r,C]of this._$Ep)this[r]=C;this._$Ep=void 0}let t=this.constructor.elementProperties;if(t.size>0)for(let[r,C]of t){let{wrapped:a}=C,V=this[r];a!==!0||this._$AL.has(r)||V===void 0||this.C(r,void 0,C,V)}}let i=!1,e=this._$AL;try{i=this.shouldUpdate(e),i?(this.willUpdate(e),this._$EO?.forEach(t=>t.hostUpdate?.()),this.update(e)):this._$EM()}catch(t){throw i=!1,this._$EM(),t}i&&this._$AE(e)}willUpdate(i){}_$AE(i){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(i)),this.updated(i)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(i){return!0}update(i){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(i){}firstUpdated(i){}};A1.elementStyles=[],A1.shadowRootOptions={mode:"open"},A1[t5("elementProperties")]=new Map,A1[t5("finalized")]=new Map,J9?.({ReactiveElement:A1}),(Q5.reactiveElementVersions??=[]).push("2.1.2");var _3=globalThis,L7=H=>H,q5=_3.trustedTypes,s7=q5?q5.createPolicy("lit-html",{createHTML:H=>H}):void 0,O3="$lit$",v1=`lit$${Math.random().toFixed(9).slice(2)}$`,T3="?"+v1,e6=`<${T3}>`,W1=document,C5=()=>W1.createComment(""),i5=H=>H===null||typeof H!="object"&&typeof H!="function",$3=Array.isArray,m7=H=>$3(H)||typeof H?.[Symbol.iterator]=="function",k3=`[ 	
\f\r]`,r5=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,M7=/-->/g,d7=/>/g,Q1=RegExp(`>|${k3}(?:([^\\s"'>=/]+)(${k3}*=${k3}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),l7=/'/g,c7=/"/g,u7=/^(?:script|style|textarea|title)$/i,R3=H=>(i,...e)=>({_$litType$:H,strings:i,values:e}),o=R3(1),S=R3(2),xe=R3(3),j=Symbol.for("lit-noChange"),M=Symbol.for("lit-nothing"),p7=new WeakMap,q1=W1.createTreeWalker(W1,129);function A7(H,i){if(!$3(H)||!H.hasOwnProperty("raw"))throw Error("invalid template strings array");return s7!==void 0?s7.createHTML(i):i}var v7=(H,i)=>{let e=H.length-1,t=[],r,C=i===2?"<svg>":i===3?"<math>":"",a=r5;for(let V=0;V<e;V++){let n=H[V],L,s,d=-1,p=0;for(;p<n.length&&(a.lastIndex=p,s=a.exec(n),s!==null);)p=a.lastIndex,a===r5?s[1]==="!--"?a=M7:s[1]!==void 0?a=d7:s[2]!==void 0?(u7.test(s[2])&&(r=RegExp("</"+s[2],"g")),a=Q1):s[3]!==void 0&&(a=Q1):a===Q1?s[0]===">"?(a=r??r5,d=-1):s[1]===void 0?d=-2:(d=a.lastIndex-s[2].length,L=s[1],a=s[3]===void 0?Q1:s[3]==='"'?c7:l7):a===c7||a===l7?a=Q1:a===M7||a===d7?a=r5:(a=Q1,r=void 0);let l=a===Q1&&H[V+1].startsWith("/>")?" ":"";C+=a===r5?n+e6:d>=0?(t.push(L),n.slice(0,d)+O3+n.slice(d)+v1+l):n+v1+(d===-2?V:l)}return[A7(H,C+(H[e]||"<?>")+(i===2?"</svg>":i===3?"</math>":"")),t]},a5=class H{constructor({strings:i,_$litType$:e},t){let r;this.parts=[];let C=0,a=0,V=i.length-1,n=this.parts,[L,s]=v7(i,e);if(this.el=H.createElement(L,t),q1.currentNode=this.el.content,e===2||e===3){let d=this.el.content.firstChild;d.replaceWith(...d.childNodes)}for(;(r=q1.nextNode())!==null&&n.length<V;){if(r.nodeType===1){if(r.hasAttributes())for(let d of r.getAttributeNames())if(d.endsWith(O3)){let p=s[a++],l=r.getAttribute(d).split(v1),c=/([.?@])?(.*)/.exec(p);n.push({type:1,index:C,name:c[2],strings:l,ctor:c[1]==="."?G5:c[1]==="?"?U5:c[1]==="@"?K5:U1}),r.removeAttribute(d)}else d.startsWith(v1)&&(n.push({type:6,index:C}),r.removeAttribute(d));if(u7.test(r.tagName)){let d=r.textContent.split(v1),p=d.length-1;if(p>0){r.textContent=q5?q5.emptyScript:"";for(let l=0;l<p;l++)r.append(d[l],C5()),q1.nextNode(),n.push({type:2,index:++C});r.append(d[p],C5())}}}else if(r.nodeType===8)if(r.data===T3)n.push({type:2,index:C});else{let d=-1;for(;(d=r.data.indexOf(v1,d+1))!==-1;)n.push({type:7,index:C}),d+=v1.length-1}C++}}static createElement(i,e){let t=W1.createElement("template");return t.innerHTML=i,t}};function G1(H,i,e=H,t){if(i===j)return i;let r=t!==void 0?e._$Co?.[t]:e._$Cl,C=i5(i)?void 0:i._$litDirective$;return r?.constructor!==C&&(r?._$AO?.(!1),C===void 0?r=void 0:(r=new C(H),r._$AT(H,e,t)),t!==void 0?(e._$Co??=[])[t]=r:e._$Cl=r),r!==void 0&&(i=G1(H,r._$AS(H,i.values),r,t)),i}var W5=class{constructor(i,e){this._$AV=[],this._$AN=void 0,this._$AD=i,this._$AM=e}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(i){let{el:{content:e},parts:t}=this._$AD,r=(i?.creationScope??W1).importNode(e,!0);q1.currentNode=r;let C=q1.nextNode(),a=0,V=0,n=t[0];for(;n!==void 0;){if(a===n.index){let L;n.type===2?L=new V2(C,C.nextSibling,this,i):n.type===1?L=new n.ctor(C,n.name,n.strings,this,i):n.type===6&&(L=new j5(C,this,i)),this._$AV.push(L),n=t[++V]}a!==n?.index&&(C=q1.nextNode(),a++)}return q1.currentNode=W1,r}p(i){let e=0;for(let t of this._$AV)t!==void 0&&(t.strings!==void 0?(t._$AI(i,t,e),e+=t.strings.length-2):t._$AI(i[e])),e++}},V2=class H{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(i,e,t,r){this.type=2,this._$AH=M,this._$AN=void 0,this._$AA=i,this._$AB=e,this._$AM=t,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let i=this._$AA.parentNode,e=this._$AM;return e!==void 0&&i?.nodeType===11&&(i=e.parentNode),i}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(i,e=this){i=G1(this,i,e),i5(i)?i===M||i==null||i===""?(this._$AH!==M&&this._$AR(),this._$AH=M):i!==this._$AH&&i!==j&&this._(i):i._$litType$!==void 0?this.$(i):i.nodeType!==void 0?this.T(i):m7(i)?this.k(i):this._(i)}O(i){return this._$AA.parentNode.insertBefore(i,this._$AB)}T(i){this._$AH!==i&&(this._$AR(),this._$AH=this.O(i))}_(i){this._$AH!==M&&i5(this._$AH)?this._$AA.nextSibling.data=i:this.T(W1.createTextNode(i)),this._$AH=i}$(i){let{values:e,_$litType$:t}=i,r=typeof t=="number"?this._$AC(i):(t.el===void 0&&(t.el=a5.createElement(A7(t.h,t.h[0]),this.options)),t);if(this._$AH?._$AD===r)this._$AH.p(e);else{let C=new W5(r,this),a=C.u(this.options);C.p(e),this.T(a),this._$AH=C}}_$AC(i){let e=p7.get(i.strings);return e===void 0&&p7.set(i.strings,e=new a5(i)),e}k(i){$3(this._$AH)||(this._$AH=[],this._$AR());let e=this._$AH,t,r=0;for(let C of i)r===e.length?e.push(t=new H(this.O(C5()),this.O(C5()),this,this.options)):t=e[r],t._$AI(C),r++;r<e.length&&(this._$AR(t&&t._$AB.nextSibling,r),e.length=r)}_$AR(i=this._$AA.nextSibling,e){for(this._$AP?.(!1,!0,e);i!==this._$AB;){let t=L7(i).nextSibling;L7(i).remove(),i=t}}setConnected(i){this._$AM===void 0&&(this._$Cv=i,this._$AP?.(i))}},U1=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(i,e,t,r,C){this.type=1,this._$AH=M,this._$AN=void 0,this.element=i,this.name=e,this._$AM=r,this.options=C,t.length>2||t[0]!==""||t[1]!==""?(this._$AH=Array(t.length-1).fill(new String),this.strings=t):this._$AH=M}_$AI(i,e=this,t,r){let C=this.strings,a=!1;if(C===void 0)i=G1(this,i,e,0),a=!i5(i)||i!==this._$AH&&i!==j,a&&(this._$AH=i);else{let V=i,n,L;for(i=C[0],n=0;n<C.length-1;n++)L=G1(this,V[t+n],e,n),L===j&&(L=this._$AH[n]),a||=!i5(L)||L!==this._$AH[n],L===M?i=M:i!==M&&(i+=(L??"")+C[n+1]),this._$AH[n]=L}a&&!r&&this.j(i)}j(i){i===M?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,i??"")}},G5=class extends U1{constructor(){super(...arguments),this.type=3}j(i){this.element[this.name]=i===M?void 0:i}},U5=class extends U1{constructor(){super(...arguments),this.type=4}j(i){this.element.toggleAttribute(this.name,!!i&&i!==M)}},K5=class extends U1{constructor(i,e,t,r,C){super(i,e,t,r,C),this.type=5}_$AI(i,e=this){if((i=G1(this,i,e,0)??M)===j)return;let t=this._$AH,r=i===M&&t!==M||i.capture!==t.capture||i.once!==t.once||i.passive!==t.passive,C=i!==M&&(t===M||r);r&&this.element.removeEventListener(this.name,this,t),C&&this.element.addEventListener(this.name,this,i),this._$AH=i}handleEvent(i){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,i):this._$AH.handleEvent(i)}},j5=class{constructor(i,e,t){this.element=i,this.type=6,this._$AN=void 0,this._$AM=e,this.options=t}get _$AU(){return this._$AM._$AU}_$AI(i){G1(this,i)}},h7={M:O3,P:v1,A:T3,C:1,L:v7,R:W5,D:m7,V:G1,I:V2,H:U1,N:U5,U:K5,B:G5,F:j5},t6=_3.litHtmlPolyfillSupport;t6?.(a5,V2),(_3.litHtmlVersions??=[]).push("3.3.3");var g7=(H,i,e)=>{let t=e?.renderBefore??i,r=t._$litPart$;if(r===void 0){let C=e?.renderBefore??null;t._$litPart$=r=new V2(i.insertBefore(C5(),C),C,void 0,e??{})}return r._$AI(H),r};var z3=globalThis,E=class extends A1{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let i=super.createRenderRoot();return this.renderOptions.renderBefore??=i.firstChild,i}update(i){let e=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(i),this._$Do=g7(e,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return j}};E._$litElement$=!0,E.finalized=!0,z3.litElementHydrateSupport?.({LitElement:E});var r6=z3.litElementPolyfillSupport;r6?.({LitElement:E});(z3.litElementVersions??=[]).push("4.2.2");var K1=class{constructor(){this.items=new Set}add(i){return this.items.add(i),()=>{this.items.delete(i)}}emit(i){for(let e of[...this.items])try{e(i)}catch(t){console.error("azd: listener failed",t)}}get size(){return this.items.size}clear(){this.items.clear()}};var J=class extends Error{constructor(i,e){super(e),this.code=i,this.name="ApiCallError"}};var C6=new Set(["invalid_request","unsupported_version","unknown_command","forbidden","not_found","unavailable","timeout","internal"]);function x7(H){let i=typeof H?.code=="string"&&C6.has(H.code)?H.code:"unavailable",e=typeof H?.message=="string"?H.message:"";return new J(i,e)}var Y5=class{constructor(i){this.links=new K1;this.events=new K1;this.unsubscribeServer=null;this.closed=!1;this.active=!1;this.retryTimer=null;this.onReady=()=>{this.setLink("connected"),!this.unsubscribeServer&&this.events.size>0&&this.ensureServerSubscription()};this.onDisconnected=()=>this.setLink("disconnected");this.connection=i,this.state=i.connected===!1?"disconnected":"connected",i.addEventListener("ready",this.onReady),i.addEventListener("disconnected",this.onDisconnected)}get link(){return this.state}get serverSubscriptions(){return this.active?1:0}onLink(i){return this.links.add(i)}async call(i,e={}){if(this.state==="disconnected")throw new J("disconnected","");let t;try{t=await this.connection.sendMessagePromise({type:"azd/command",command:i,params:e})}catch(r){let C=r;throw C?.code===3||this.link==="disconnected"?new J("disconnected",""):x7({code:"unavailable",message:C?.message})}if(!t.ok)throw x7(t.error);return t.result}subscribe(i){let e=this.events.add(i);return this.ensureServerSubscription(),()=>{e(),this.events.size===0&&this.dropServerSubscription()}}ensureServerSubscription(){if(this.unsubscribeServer||this.closed)return;let i=this.connection.subscribeMessage(e=>this.events.emit(e),{type:"azd/subscribe_events"}).then(e=>(this.unsubscribeServer===i&&(this.active=!0),e)).catch(()=>(this.unsubscribeServer===i&&(this.unsubscribeServer=null,this.active=!1,this.scheduleRetry()),null));this.unsubscribeServer=i}scheduleRetry(){this.closed||this.retryTimer||this.events.size===0||(this.retryTimer=setTimeout(()=>{this.retryTimer=null,this.ensureServerSubscription()},5e3))}close(){this.closed=!0,this.retryTimer&&clearTimeout(this.retryTimer),this.retryTimer=null,this.connection.removeEventListener("ready",this.onReady),this.connection.removeEventListener("disconnected",this.onDisconnected),this.events.clear(),this.links.clear(),this.dropServerSubscription()}dropServerSubscription(){let i=this.unsubscribeServer;this.unsubscribeServer=null,this.active=!1,i?.then(e=>e?.()).catch(()=>{})}setLink(i){this.state!==i&&(this.state=i,this.links.emit(i))}};var j1=class{constructor(i,e,t=Date.now){this.value={data:void 0,error:void 0,loading:!1,fetchedAt:void 0,stale:!1};this.inflight=null;this.followUp=null;this.listeners=new Set;this.generation=0;this.name=i,this.load=e,this.now=t}get state(){return this.value}onChange(i){return this.listeners.add(i),()=>{this.listeners.delete(i)}}refresh(i=!1){if(this.inflight){if(!i)return this.inflight;if(!this.followUp){let t=this.generation;this.followUp=this.inflight.then(()=>{if(this.followUp=null,t===this.generation)return this.refresh()})}return this.followUp}let e=this.generation;return this.update({loading:!0}),this.inflight=this.load().then(t=>{e===this.generation&&this.update({data:t,error:void 0,loading:!1,fetchedAt:this.now(),stale:!1})}).catch(t=>{e===this.generation&&this.update({error:t,loading:!1,stale:this.value.data!==void 0})}).finally(()=>{this.inflight=null}),this.inflight}get watched(){return this.listeners.size>0}patch(i){this.value.data!==void 0&&this.update({data:i(this.value.data),fetchedAt:this.now()})}restore(i,e){this.value.data===void 0&&this.update({data:i,fetchedAt:e,stale:!0})}markStale(){this.value.data!==void 0&&!this.value.stale&&this.update({stale:!0})}reset(){this.generation+=1,this.inflight=null,this.followUp=null,this.listeners.clear()}update(i){this.value={...this.value,...i};for(let e of[...this.listeners])e()}};var P3=1,i6=256*1024,a6=40,H6=500,V6=new Set(["device/list","device/get","device/bindings","binding/list","scene/list","group/list"]),o6=new Set(["group/list","scene/list","device/get","binding/list","device/bindings"]),n6=new Set,L6=new Set(["device/list"]),s6=new Set(["device/get"]),M6=new Set(["device/read/result"]),f7=new Set(["event/list"]),d6=new Set(["network_map/get"]),l6=new Set(["task/list"]),c6=new Set(["energy_scan/status","energy_scan/list","energy_scan/compare"]),p6=new Set(["infrastructure/path","coordinator/info","bridge/health","zerostack/status"]),m6=new Set(["diagnostics/evaluate","stats/summary","routing/routers","routing/device","network_map/get","zerostack/devices"]),u6=new Set(["diagnostics/config","diagnostics/effective","diagnostics/suggestions","diagnostics/evaluate","network_map/get"]),A6=15e3,v6=5e3,X5=class{constructor(i,e,t){this.stops=[];this.timer=null;this.running=!1;this.queries=new Map;this.pushed=new K1;this.dirty=new Set;this.dirtyTimer=null;this.availability=new Map;this.lastWake=0;this.onVisible=()=>{if(typeof document<"u"&&document.visibilityState!=="visible")return;let i=Date.now();i-this.lastWake<v6||(this.lastWake=i,this.refreshAll())};this.pushHandlers=new Map([["bridge_changed",(i,e)=>this.onBridgeChanged(i,e)],["device_changed",(i,e)=>this.onDeviceChanged(i,e)],["device_read_changed",(i,e)=>this.onDeviceReadChanged(i,e)],["task_changed",i=>this.onTaskChanged(i)],["energy_scan_changed",()=>this.markDirty(this.queriesFor(c6))],["infrastructure_updated",(i,e)=>this.markDirty([this.status,...this.queriesOf(e,p6),...this.queriesFor(f7)])],["diagnosis_updated",(i,e)=>this.markDirty(this.queriesOf(e,m6))],["network_map_changed",(i,e)=>this.markDirty(this.queriesOf(e,d6))],["diagnostics_changed",(i,e)=>this.onDiagnosticsChanged(e)]]);this.client=i,this.cacheKey=e,this.kv=t,this.status=new j1("status",()=>i.call("system/status")),this.instances=new j1("instances",()=>i.call("instance/list")),this.storage=new j1("storage",()=>i.call("storage/settings"))}get sources(){return[...[this.status,this.instances,this.storage],...[...this.queries.values()].filter(e=>e.watched)]}query(i,e={}){let t=`${i} ${JSON.stringify(e)}`,r=this.queries.get(t);return r?(this.queries.delete(t),this.queries.set(t,r)):(r=new j1(i.replace(/\//g,"_"),()=>this.client.call(i,e)),r.command=i,r.params=e,this.queries.set(t,r),this.trimQueries(),this.running&&r.refresh()),r}onEvent(i){return this.pushed.add(i)}trimQueries(){for(let[i,e]of this.queries){if(this.queries.size<=a6)break;e.watched||(e.reset(),this.queries.delete(i))}}queriesOf(i,e){return[...this.queries.values()].filter(t=>{let r=t;return e.has(r.command)&&r.params.instance_id===i})}markDirty(i){for(let e of i)this.dirty.add(e);this.dirtyTimer||this.dirty.size===0||(this.dirtyTimer=setTimeout(()=>{this.dirtyTimer=null;let e=[...this.dirty];this.dirty.clear();for(let t of e)(t===this.status||t.watched)&&t.refresh(!0)},H6))}queriesFor(i){return[...this.queries.values()].filter(e=>i.has(e.command))}onPush(i){let e=i.data,t=typeof e.instance_id=="string"?e.instance_id:"",r=this.pushHandlers.get(i.type);r?r(e,t):this.markDirty([this.status,...this.queriesFor(f7)]),this.pushed.emit(i)}onBridgeChanged(i,e){let t=i.part,r=t==="groups"?o6:t==="devices"?V6:n6;this.markDirty([this.status,...this.queriesOf(e,r)])}onDeviceChanged(i,e){let t=i.device,r=typeof i.ieee=="string"?i.ieee:t?.ieee;t&&r&&this.applyDevice(t,r,e);let C=this.queriesOf(e,s6).filter(a=>{let V=a.params;return V.ieee===void 0||V.ieee===r});this.markDirty(C)}applyDevice(i,e,t){for(let a of this.queriesOf(t,L6))a.patch(V=>{let n=V.findIndex(s=>s.ieee===e);if(n<0)return[...V,i];let L=V.slice();return L[n]=i,L});let r=`${t} ${e}`,C=this.availability.get(r);this.availability.set(r,i.availability),C!==void 0&&C!==i.availability&&this.markDirty([this.status]),this.availability.size>2e4&&this.availability.clear()}onDeviceReadChanged(i,e){let t=i.read;for(let r of this.queriesOf(e,M6)){let C=r.params;t&&C.ieee===i.ieee&&r.patch(()=>t)}}onTaskChanged(i){let e=i.task,t=e?["succeeded","failed","cancelled","timed_out"].includes(e.state):!0,r=new Set(["task/list","task/history","test/status",...t?["test/failures"]:[]]),C=this.queriesFor(r);for(let a of this.queries.values()){let V=a;e&&V.command==="task/get"&&V.params.id===e.id&&a.patch(()=>e)}this.markDirty(C)}onDiagnosticsChanged(i){let e=[...this.queries.values()].filter(t=>{let r=t;return u6.has(r.command)&&(!i||r.params.instance_id===i)});this.markDirty(e)}start(){this.running||(this.running=!0,this.restoreCache(),this.stops.push(this.client.onLink(i=>this.onLink(i))),this.stops.push(this.client.subscribe(i=>this.onPush(i))),this.stops.push(this.status.onChange(()=>this.saveCache())),this.stops.push(this.instances.onChange(()=>this.saveCache())),this.timer=setInterval(()=>{if(!(typeof document<"u"&&document.visibilityState!=="visible")){this.status.refresh();for(let i of this.queriesFor(l6)){let e=i.state.data?.tasks;i.watched&&e?.length&&i.refresh(!0)}}},A6),typeof document<"u"&&document.addEventListener("visibilitychange",this.onVisible),typeof window<"u"&&window.addEventListener("focus",this.onVisible),this.refreshAll())}stop(){if(this.running){this.running=!1;for(let i of this.stops.splice(0))i();this.timer&&clearInterval(this.timer),this.dirtyTimer&&clearTimeout(this.dirtyTimer),this.timer=null,this.dirtyTimer=null,this.dirty.clear(),this.pushed.clear(),typeof document<"u"&&document.removeEventListener("visibilitychange",this.onVisible),typeof window<"u"&&window.removeEventListener("focus",this.onVisible);for(let i of this.sources)i.reset();for(let i of this.queries.values())i.reset();this.queries.clear()}}async refreshAll(){await Promise.all(this.sources.map(i=>i.refresh(!0)))}onLink(i){if(i==="connected")this.refreshAll();else if(i==="disconnected")for(let e of this.sources)e.markStale()}restoreCache(){if(this.kv)try{let i=this.kv.getItem(this.cacheKey);if(!i)return;let e=JSON.parse(i);if(e.version!==P3){this.kv.removeItem(this.cacheKey);return}e.status&&this.status.restore(e.status.data,e.status.at),e.instances&&this.instances.restore(e.instances.data,e.instances.at)}catch{this.kv.removeItem(this.cacheKey)}}saveCache(){if(!this.kv)return;let i=this.status.state,e=this.instances.state,t=i.data&&i.fetchedAt&&!i.stale,r=e.data&&e.fetchedAt&&!e.stale;if(!t&&!r)return;let C={version:P3};try{let a=JSON.parse(this.kv.getItem(this.cacheKey)??"null");a?.version===P3&&(C=a)}catch{}t&&i.data&&i.fetchedAt&&(C.status={data:i.data,at:i.fetchedAt}),r&&e.data&&e.fetchedAt&&(C.instances={data:e.data,at:e.fetchedAt});try{let a=JSON.stringify(C);if(a.length>i6){this.kv.removeItem(this.cacheKey);return}this.kv.setItem(this.cacheKey,a)}catch{}}};var x6=r7({"./locales/de.json":()=>Promise.resolve().then(()=>i7(b7())),"./locales/en.json":()=>Promise.resolve().then(()=>i7(Z7()))});async function y7(H){let i=(H||"en").toLowerCase().split(/[-_]/)[0]??"en",e=await S7("en");if(i==="en")return{language:i,messages:e??{}};let t=await S7(i);return t?{language:i,messages:{...e,...t}}:{language:"en",messages:e??{}}}async function S7(H){if(!/^[a-z]{2,3}$/.test(H))return null;try{return(await x6(`./locales/${H}.json`)).default}catch{return null}}var J5=class{constructor(i,e){this.language=i,this.messages=e,this.numbers=new Intl.NumberFormat(i,{maximumFractionDigits:1}),this.dates=new Intl.DateTimeFormat(i,{dateStyle:"short",timeStyle:"medium"}),this.relative=new Intl.RelativeTimeFormat(i,{numeric:"auto"})}t(i,e={}){let t=this.messages[i];return t===void 0?i:t.replace(/\{(\w+)\}/g,(r,C)=>C in e?String(e[C]):r)}has(i){return i in this.messages}textOr(i,e,t={}){return this.has(i)?this.t(i,t):e}number(i){return this.numbers.format(i)}withUnit(i,e){return this.t("format.value_unit",{value:this.number(i),unit:this.t(e)})}bytes(i){let e=i/1048576;return e>=1024?this.withUnit(e/1024,"unit.gib"):this.withUnit(e,"unit.mib")}dateTime(i){return this.dates.format(new Date(i))}ago(i,e=Date.now()){let t=Math.round((i-e)/1e3),r=Math.abs(t);return r<60?this.relative.format(t,"second"):r<3600?this.relative.format(Math.round(t/60),"minute"):r<86400?this.relative.format(Math.round(t/3600),"hour"):this.relative.format(Math.round(t/86400),"day")}};var Y1="M4.93,4.93C3.12,6.74 2,9.24 2,12C2,14.76 3.12,17.26 4.93,19.07L6.34,17.66C4.89,16.22 4,14.22 4,12C4,9.79 4.89,7.78 6.34,6.34L4.93,4.93M19.07,4.93L17.66,6.34C19.11,7.78 20,9.79 20,12C20,14.22 19.11,16.22 17.66,17.66L19.07,19.07C20.88,17.26 22,14.76 22,12C22,9.24 20.88,6.74 19.07,4.93M7.76,7.76C6.67,8.85 6,10.35 6,12C6,13.65 6.67,15.15 7.76,16.24L9.17,14.83C8.45,14.11 8,13.11 8,12C8,10.89 8.45,9.89 9.17,9.17L7.76,7.76M16.24,7.76L14.83,9.17C15.55,9.89 16,10.89 16,12C16,13.11 15.55,14.11 14.83,14.83L16.24,16.24C17.33,15.15 18,13.65 18,12C18,10.35 17.33,8.85 16.24,7.76M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10Z";var q="M13 14H11V9H13M13 18H11V16H13M1 21H23L12 2L1 21Z";var h1="M13,13H11V7H13M13,17H11V15H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z";var E3="M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z";var B3="M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z";var D3="M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z";var F3="M13 14H11V8H13M13 18H11V16H13M16.7 4H15V2H9V4H7.3C6.6 4 6 4.6 6 5.3V20.6C6 21.4 6.6 22 7.3 22H16.6C17.3 22 17.9 21.4 17.9 20.7V5.3C18 4.6 17.4 4 16.7 4Z";var I3="M19 3H18V1H16V3H8V1H6V3H5C3.9 3 3 3.9 3 5V19C3 20.11 3.9 21 5 21H19C20.11 21 21 20.11 21 19V5C21 3.9 20.11 3 19 3M19 19H5V9H19V19M5 7V5H19V7H5M10.56 17.46L16.5 11.53L15.43 10.47L10.56 15.34L8.45 13.23L7.39 14.29L10.56 17.46Z";var d1="M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z";var N3="M15,20A1,1 0 0,0 14,19H13V17H17A2,2 0 0,0 19,15V5A2,2 0 0,0 17,3H7A2,2 0 0,0 5,5V15A2,2 0 0,0 7,17H11V19H10A1,1 0 0,0 9,20H2V22H9A1,1 0 0,0 10,23H14A1,1 0 0,0 15,22H22V20H15M7,15V5H17V15H7M8,10.37L9.24,9.13L10.93,10.83L14.76,7L16,8.5L10.93,13.57L8,10.37Z";var Q3="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z";var H5="M6,4H18V5H21V7H18V9H21V11H18V13H21V15H18V17H21V19H18V20H6V19H3V17H6V15H3V13H6V11H3V9H6V7H3V5H6V4M11,15V18H12V15H11M13,15V18H14V15H13M15,15V18H16V15H15Z";var X1="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z";var q3="M19.8 22.6L17.15 20H6.5Q4.2 20 2.6 18.4T1 14.5Q1 12.58 2.19 11.08 3.38 9.57 5.25 9.15 5.33 8.95 5.4 8.76 5.5 8.57 5.55 8.35L1.4 4.2L2.8 2.8L21.2 21.2M6.5 18H15.15L7.1 9.95Q7.05 10.23 7.03 10.5 7 10.73 7 11H6.5Q5.05 11 4.03 12.03 3 13.05 3 14.5 3 15.95 4.03 17 5.05 18 6.5 18M11.13 14M21.6 18.75L20.15 17.35Q20.58 17 20.79 16.54 21 16.08 21 15.5 21 14.45 20.27 13.73 19.55 13 18.5 13H17V11Q17 8.93 15.54 7.46 14.08 6 12 6 11.33 6 10.7 6.16 10.07 6.33 9.5 6.68L8.05 5.23Q8.93 4.63 9.91 4.31 10.9 4 12 4 14.93 4 16.96 6.04 19 8.07 19 11 20.73 11.2 21.86 12.5 23 13.78 23 15.5 23 16.5 22.63 17.31 22.25 18.15 21.6 18.75M14.83 12.03Z";var g1="M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10M10,22C9.75,22 9.54,21.82 9.5,21.58L9.13,18.93C8.5,18.68 7.96,18.34 7.44,17.94L4.95,18.95C4.73,19.03 4.46,18.95 4.34,18.73L2.34,15.27C2.21,15.05 2.27,14.78 2.46,14.63L4.57,12.97L4.5,12L4.57,11L2.46,9.37C2.27,9.22 2.21,8.95 2.34,8.73L4.34,5.27C4.46,5.05 4.73,4.96 4.95,5.05L7.44,6.05C7.96,5.66 8.5,5.32 9.13,5.07L9.5,2.42C9.54,2.18 9.75,2 10,2H14C14.25,2 14.46,2.18 14.5,2.42L14.87,5.07C15.5,5.32 16.04,5.66 16.56,6.05L19.05,5.05C19.27,4.96 19.54,5.05 19.66,5.27L21.66,8.73C21.79,8.95 21.73,9.22 21.54,9.37L19.43,11L19.5,12L19.43,13L21.54,14.63C21.73,14.78 21.79,15.05 21.66,15.27L19.66,18.73C19.54,18.95 19.27,19.04 19.05,18.95L16.56,17.95C16.04,18.34 15.5,18.68 14.87,18.93L14.5,21.58C14.46,21.82 14.25,22 14,22H10M11.25,4L10.88,6.61C9.68,6.86 8.62,7.5 7.85,8.39L5.44,7.35L4.69,8.65L6.8,10.2C6.4,11.37 6.4,12.64 6.8,13.8L4.68,15.36L5.43,16.66L7.86,15.62C8.63,16.5 9.68,17.14 10.87,17.38L11.24,20H12.76L13.13,17.39C14.32,17.14 15.37,16.5 16.14,15.62L18.57,16.66L19.32,15.36L17.2,13.81C17.6,12.64 17.6,11.37 17.2,10.2L19.31,8.65L18.56,7.35L16.15,8.39C15.38,7.5 14.32,6.86 13.12,6.62L12.75,4H11.25Z";var W3="M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M3.05,13H1V11H3.05C3.5,6.83 6.83,3.5 11,3.05V1H13V3.05C17.17,3.5 20.5,6.83 20.95,11H23V13H20.95C20.5,17.17 17.17,20.5 13,20.95V23H11V20.95C6.83,20.5 3.5,17.17 3.05,13M12,5A7,7 0 0,0 5,12A7,7 0 0,0 12,19A7,7 0 0,0 19,12A7,7 0 0,0 12,5Z";var G3="M17.86 18L18.9 19C17.5 20.2 14.94 21 12 21C7.59 21 4 19.21 4 17V7C4 4.79 7.58 3 12 3C14.95 3 17.5 3.8 18.9 5L17.86 6L17.5 6.4C16.65 5.77 14.78 5 12 5C8.13 5 6 6.5 6 7S8.13 9 12 9C13.37 9 14.5 8.81 15.42 8.54L16.38 9.5H13.5V10.92C13 10.97 12.5 11 12 11C9.61 11 7.47 10.47 6 9.64V12.45C7.3 13.4 9.58 14 12 14C12.5 14 13 13.97 13.5 13.92V14.5H16.38L15.38 15.5L15.5 15.61C14.41 15.86 13.24 16 12 16C9.72 16 7.61 15.55 6 14.77V17C6 17.5 8.13 19 12 19C14.78 19 16.65 18.23 17.5 17.61L17.86 18M18.92 7.08L17.5 8.5L20 11H15V13H20L17.5 15.5L18.92 16.92L23.84 12L18.92 7.08Z";var V5="M12 3C7.58 3 4 4.79 4 7V17C4 19.21 7.59 21 12 21S20 19.21 20 17V7C20 4.79 16.42 3 12 3M18 17C18 17.5 15.87 19 12 19S6 17.5 6 17V14.77C7.61 15.55 9.72 16 12 16S16.39 15.55 18 14.77V17M18 12.45C16.7 13.4 14.42 14 12 14C9.58 14 7.3 13.4 6 12.45V9.64C7.47 10.47 9.61 11 12 11C14.39 11 16.53 10.47 18 9.64V12.45M12 9C8.13 9 6 7.5 6 7S8.13 5 12 5C15.87 5 18 6.5 18 7S15.87 9 12 9Z";var o5="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z";var x1="M3 6H21V4H3C1.9 4 1 4.9 1 6V18C1 19.1 1.9 20 3 20H7V18H3V6M13 12H9V13.78C8.39 14.33 8 15.11 8 16C8 16.89 8.39 17.67 9 18.22V20H13V18.22C13.61 17.67 14 16.88 14 16S13.61 14.33 13 13.78V12M11 17.5C10.17 17.5 9.5 16.83 9.5 16S10.17 14.5 11 14.5 12.5 15.17 12.5 16 11.83 17.5 11 17.5M22 8H16C15.5 8 15 8.5 15 9V19C15 19.5 15.5 20 16 20H22C22.5 20 23 19.5 23 19V9C23 8.5 22.5 8 22 8M21 18H17V10H21V18Z";var U3="M16,12A2,2 0 0,1 18,10A2,2 0 0,1 20,12A2,2 0 0,1 18,14A2,2 0 0,1 16,12M10,12A2,2 0 0,1 12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12M4,12A2,2 0 0,1 6,10A2,2 0 0,1 8,12A2,2 0 0,1 6,14A2,2 0 0,1 4,12Z";var K3="M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z";var f1="M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z";var n5="M3,5H9V11H3V5M5,7V9H7V7H5M11,7H21V9H11V7M11,15H21V17H11V15M5,20L1.5,16.5L2.91,15.09L5,17.17L9.59,12.59L11,14L5,20Z";var j3="M19.5 17C19.36 17 19.24 17 19.11 17.04L17.5 13.8C17.95 13.35 18.25 12.71 18.25 12C18.25 10.62 17.13 9.5 15.75 9.5C15.61 9.5 15.5 9.5 15.35 9.54L13.74 6.3C14.21 5.84 14.5 5.21 14.5 4.5C14.5 3.12 13.38 2 12 2S9.5 3.12 9.5 4.5C9.5 5.2 9.79 5.84 10.26 6.29L8.65 9.54C8.5 9.5 8.39 9.5 8.25 9.5C6.87 9.5 5.75 10.62 5.75 12C5.75 12.71 6.04 13.34 6.5 13.79L4.89 17.04C4.76 17 4.64 17 4.5 17C3.12 17 2 18.12 2 19.5C2 20.88 3.12 22 4.5 22S7 20.88 7 19.5C7 18.8 6.71 18.16 6.24 17.71L7.86 14.46C8 14.5 8.12 14.5 8.25 14.5C8.38 14.5 8.5 14.5 8.63 14.46L10.26 17.71C9.79 18.16 9.5 18.8 9.5 19.5C9.5 20.88 10.62 22 12 22S14.5 20.88 14.5 19.5C14.5 18.12 13.38 17 12 17C11.87 17 11.74 17 11.61 17.04L10 13.8C10.45 13.35 10.75 12.71 10.75 12C10.75 11.3 10.46 10.67 10 10.21L11.61 6.96C11.74 7 11.87 7 12 7C12.13 7 12.26 7 12.39 6.96L14 10.21C13.54 10.66 13.25 11.3 13.25 12C13.25 13.38 14.37 14.5 15.75 14.5C15.88 14.5 16 14.5 16.13 14.46L17.76 17.71C17.29 18.16 17 18.8 17 19.5C17 20.88 18.12 22 19.5 22S22 20.88 22 19.5C22 18.12 20.88 17 19.5 17M4.5 20.5C3.95 20.5 3.5 20.05 3.5 19.5S3.95 18.5 4.5 18.5 5.5 18.95 5.5 19.5 5.05 20.5 4.5 20.5M13 19.5C13 20.05 12.55 20.5 12 20.5S11 20.05 11 19.5 11.45 18.5 12 18.5 13 18.95 13 19.5M7.25 12C7.25 11.45 7.7 11 8.25 11S9.25 11.45 9.25 12 8.8 13 8.25 13 7.25 12.55 7.25 12M11 4.5C11 3.95 11.45 3.5 12 3.5S13 3.95 13 4.5 12.55 5.5 12 5.5 11 5.05 11 4.5M14.75 12C14.75 11.45 15.2 11 15.75 11S16.75 11.45 16.75 12 16.3 13 15.75 13 14.75 12.55 14.75 12M19.5 20.5C18.95 20.5 18.5 20.05 18.5 19.5S18.95 18.5 19.5 18.5 20.5 18.95 20.5 19.5 20.05 20.5 19.5 20.5Z";var L5="M1,1V5H2V19H1V23H5V22H19V23H23V19H22V5H23V1H19V2H5V1M5,4H19V5H20V19H19V20H5V19H4V5H5M6,6V14H9V18H18V9H14V6M8,8H12V12H8M14,11H16V16H11V14H14";var l1="M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z";var Y3="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3";var N="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z";var X3="M12,18.54L19.37,12.8L21,14.07L12,21.07L3,14.07L4.62,12.81L12,18.54M12,16L3,9L12,2L21,9L12,16M12,4.53L6.26,9L12,13.47L17.74,9L12,4.53Z";var s5="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z";var M5="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z";var J3="M15.5,14H14.71L14.43,13.73C15.41,12.59 16,11.11 16,9.5A6.5,6.5 0 0,0 9.5,3A6.5,6.5 0 0,0 3,9.5A6.5,6.5 0 0,0 9.5,16C11.11,16 12.59,15.41 13.73,14.43L14,14.71V15.5L19,20.5L20.5,19L15.5,14M9.5,14C7,14 5,12 5,9.5C5,7 7,5 9.5,5C12,5 14,7 14,9.5C14,12 12,14 9.5,14M7,9H12V10H7V9Z";var e0="M15.5,14L20.5,19L19,20.5L14,15.5V14.71L13.73,14.43C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.43,13.73L14.71,14H15.5M9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14M12,10H10V12H9V10H7V9H9V7H10V9H12V10Z";var t0="M18,15A3,3 0 0,1 21,18A3,3 0 0,1 18,21C16.69,21 15.58,20.17 15.17,19H14V17H15.17C15.58,15.83 16.69,15 18,15M18,17A1,1 0 0,0 17,18A1,1 0 0,0 18,19A1,1 0 0,0 19,18A1,1 0 0,0 18,17M18,8A1.43,1.43 0 0,0 19.43,6.57C19.43,5.78 18.79,5.14 18,5.14C17.21,5.14 16.57,5.78 16.57,6.57A1.43,1.43 0 0,0 18,8M18,2.57A4,4 0 0,1 22,6.57C22,9.56 18,14 18,14C18,14 14,9.56 14,6.57A4,4 0 0,1 18,2.57M8.83,17H10V19H8.83C8.42,20.17 7.31,21 6,21A3,3 0 0,1 3,18C3,16.69 3.83,15.58 5,15.17V14H7V15.17C7.85,15.47 8.53,16.15 8.83,17M6,17A1,1 0 0,0 5,18A1,1 0 0,0 6,19A1,1 0 0,0 7,18A1,1 0 0,0 6,17M6,3A3,3 0 0,1 9,6C9,7.31 8.17,8.42 7,8.83V10H5V8.83C3.83,8.42 3,7.31 3,6A3,3 0 0,1 6,3M6,5A1,1 0 0,0 5,6A1,1 0 0,0 6,7A1,1 0 0,0 7,6A1,1 0 0,0 6,5M11,19V17H13V19H11M7,13H5V11H7V13Z";var r0="M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z";var C0="M13,10H11V6H13V10M13,12H11V14H13V12M22,4V16A2,2 0 0,1 20,18H6L2,22V4A2,2 0 0,1 4,2H20A2,2 0 0,1 22,4M20,4H4V17.2L5.2,16H20V4Z";var i0="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2M20 16H5.2L4 17.2V4H20V16Z";var a0="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z";var d5="M8,5.14V19.14L19,12.14L8,5.14Z";var H0="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z";var V0="M16,7V3H14V7H10V3H8V7H8C7,7 6,8 6,9V14.5L9.5,18V21H14.5V18L18,14.5V9C18,8 17,7 16,7Z";var o0="M22,13.5C22,15.26 20.7,16.72 19,16.96V20A2,2 0 0,1 17,22H13.2V21.7A2.7,2.7 0 0,0 10.5,19C9,19 7.8,20.21 7.8,21.7V22H4A2,2 0 0,1 2,20V16.2H2.3C3.79,16.2 5,15 5,13.5C5,12 3.79,10.8 2.3,10.8H2V7A2,2 0 0,1 4,5H7.04C7.28,3.3 8.74,2 10.5,2C12.26,2 13.72,3.3 13.96,5H17A2,2 0 0,1 19,7V10.04C20.7,10.28 22,11.74 22,13.5M17,15H18.5A1.5,1.5 0 0,0 20,13.5A1.5,1.5 0 0,0 18.5,12H17V7H12V5.5A1.5,1.5 0 0,0 10.5,4A1.5,1.5 0 0,0 9,5.5V7H4V9.12C5.76,9.8 7,11.5 7,13.5C7,15.5 5.75,17.2 4,17.88V20H6.12C6.8,18.25 8.5,17 10.5,17C12.5,17 14.2,18.25 14.88,20H17V15Z";var n0="M12.5,5A7.5,7.5 0 0,0 5,12.5A7.5,7.5 0 0,0 12.5,20A7.5,7.5 0 0,0 20,12.5A7.5,7.5 0 0,0 12.5,5M7,10H9A1,1 0 0,1 10,11V12C10,12.5 9.62,12.9 9.14,12.97L10.31,15H9.15L8,13V15H7M12,10H14V11H12V12H14V13H12V14H14V15H12A1,1 0 0,1 11,14V11A1,1 0 0,1 12,10M16,10H18V11H16V14H18V15H16A1,1 0 0,1 15,14V11A1,1 0 0,1 16,10M8,11V12H9V11";var r1="M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z";var J1="M20.2,5.9L21,5.1C19.6,3.7 17.8,3 16,3C14.2,3 12.4,3.7 11,5.1L11.8,5.9C13,4.8 14.5,4.2 16,4.2C17.5,4.2 19,4.8 20.2,5.9M19.3,6.7C18.4,5.8 17.2,5.3 16,5.3C14.8,5.3 13.6,5.8 12.7,6.7L13.5,7.5C14.2,6.8 15.1,6.5 16,6.5C16.9,6.5 17.8,6.8 18.5,7.5L19.3,6.7M19,13H17V9H15V13H5A2,2 0 0,0 3,15V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V15A2,2 0 0,0 19,13M8,18H6V16H8V18M11.5,18H9.5V16H11.5V18M15,18H13V16H15V18Z";var l5="M13,19H14A1,1 0 0,1 15,20H22V22H15A1,1 0 0,1 14,23H10A1,1 0 0,1 9,22H2V20H9A1,1 0 0,1 10,19H11V17H4A1,1 0 0,1 3,16V12A1,1 0 0,1 4,11H20A1,1 0 0,1 21,12V16A1,1 0 0,1 20,17H13V19M4,3H20A1,1 0 0,1 21,4V8A1,1 0 0,1 20,9H4A1,1 0 0,1 3,8V4A1,1 0 0,1 4,3M9,7H10V5H9V7M9,15H10V13H9V15M5,5V7H7V5H5M5,13V15H7V13H5Z";var c5="M21,11C21,16.55 17.16,21.74 12,23C6.84,21.74 3,16.55 3,11V5L12,1L21,5V11M12,21C15.75,20 19,15.54 19,11.22V6.3L12,3.18L5,6.3V11.22C5,15.54 8.25,20 12,21M11,7H13V13H11V7M11,15H13V17H11V15Z";var L0="M16.5,21C13.5,21 12.31,16.76 11.05,12.28C10.14,9.04 9,5 7.5,5C4.11,5 4,11.93 4,12H2C2,11.63 2.06,3 7.5,3C10.5,3 11.71,7.25 12.97,11.74C13.83,14.8 15,19 16.5,19C19.94,19 20.03,12.07 20.03,12H22.03C22.03,12.37 21.97,21 16.5,21Z";var e3="M23,12H17V10L20.39,6H17V4H23V6L19.62,10H23V12M15,16H9V14L12.39,10H9V8H15V10L11.62,14H15V16M7,20H1V18L4.39,14H1V12H7V14L3.62,18H7V20Z";var p5="M12,16A3,3 0 0,1 9,13C9,11.88 9.61,10.9 10.5,10.39L20.21,4.77L14.68,14.35C14.18,15.33 13.17,16 12,16M12,3C13.81,3 15.5,3.5 16.97,4.32L14.87,5.53C14,5.19 13,5 12,5A8,8 0 0,0 4,13C4,15.21 4.89,17.21 6.34,18.65H6.35C6.74,19.04 6.74,19.67 6.35,20.06C5.96,20.45 5.32,20.45 4.93,20.07V20.07C3.12,18.26 2,15.76 2,13A10,10 0 0,1 12,3M22,13C22,15.76 20.88,18.26 19.07,20.07V20.07C18.68,20.45 18.05,20.45 17.66,20.06C17.27,19.67 17.27,19.04 17.66,18.65V18.65C19.11,17.2 20,15.21 20,13C20,12 19.81,11 19.46,10.1L20.67,8C21.5,9.5 22,11.18 22,13Z";var e2="M19,8C19.56,8 20,8.43 20,9A1,1 0 0,1 19,10C18.43,10 18,9.55 18,9C18,8.43 18.43,8 19,8M2,2V11C2,13.96 4.19,16.5 7.14,16.91C7.76,19.92 10.42,22 13.5,22A6.5,6.5 0 0,0 20,15.5V11.81C21.16,11.39 22,10.29 22,9A3,3 0 0,0 19,6A3,3 0 0,0 16,9C16,10.29 16.84,11.4 18,11.81V15.41C18,17.91 16,19.91 13.5,19.91C11.5,19.91 9.82,18.7 9.22,16.9C12,16.3 14,13.8 14,11V2H10V5H12V11A4,4 0 0,1 8,15A4,4 0 0,1 4,11V5H6V2H2Z";var s0="M18,18H6V6H18V18Z";var M0="M12,18A6,6 0 0,1 6,12C6,11 6.25,10.03 6.7,9.2L5.24,7.74C4.46,8.97 4,10.43 4,12A8,8 0 0,0 12,20V23L16,19L12,15M12,4V1L8,5L12,9V6A6,6 0 0,1 18,12C18,13 17.75,13.97 17.3,14.8L18.76,16.26C19.54,15.03 20,13.57 20,12A8,8 0 0,0 12,4Z";var d0="M5,3C3.89,3 3,3.89 3,5V19C3,20.11 3.89,21 5,21H19C20.11,21 21,20.11 21,19V5C21,3.89 20.11,3 19,3H5M5,5H19V19H5V5M7,7V9H17V7H7M7,11V13H17V11H7M7,15V17H14V15H7Z";var l0="M5 12C5 13.11 4.11 14 3 14C1.9 14 1 13.11 1 12C1 10.9 1.9 10 3 10C4.11 10 5 10.9 5 12M4 2V8H2V2H4M2 22V16H4V22H2M24 6V18C24 19.11 23.11 20 22 20H10C8.9 20 8 19.11 8 18V14L6 12L8 10V6C8 4.89 8.9 4 10 4H22C23.11 4 24 4.89 24 6M22 6H10V10.83L8.83 12L10 13.17V18H22V6M12 9H20V11H12V9M12 13H18V15H12V13Z";var t3="M12,20A7,7 0 0,1 5,13A7,7 0 0,1 12,6A7,7 0 0,1 19,13A7,7 0 0,1 12,20M19.03,7.39L20.45,5.97C20,5.46 19.55,5 19.04,4.56L17.62,6C16.07,4.74 14.12,4 12,4A9,9 0 0,0 3,13A9,9 0 0,0 12,22C17,22 21,17.97 21,13C21,10.88 20.26,8.93 19.03,7.39M11,14H13V8H11M15,1H9V3H15V1Z";var c0="M19,5V7H15V5H19M9,5V11H5V5H9M19,13V19H15V13H19M9,17V19H5V17H9M21,3H13V9H21V3M11,3H3V13H11V3M21,11H13V21H21V11M11,15H3V21H11V15Z";var m5="M4.06,6.15C3.97,6.17 3.88,6.22 3.8,6.28C2.66,7.9 2,9.87 2,12A10,10 0 0,0 12,22C15,22 17.68,20.68 19.5,18.6L17,18.85C14.25,19.15 11.45,19.19 8.66,18.96C7.95,18.94 7.24,18.76 6.59,18.45C5.73,18.06 5.15,17.23 5.07,16.29C5.06,16.13 5.12,16 5.23,15.87L7.42,13.6L15.03,5.7V5.6H10.84C8.57,5.64 6.31,5.82 4.06,6.15M20.17,17.5C20.26,17.47 20.35,17.44 20.43,17.39C21.42,15.83 22,14 22,12A10,10 0 0,0 12,2C9.22,2 6.7,3.13 4.89,4.97H5.17C8.28,4.57 11.43,4.47 14.56,4.65C15.5,4.64 16.45,4.82 17.33,5.17C18.25,5.53 18.89,6.38 19,7.37C19,7.53 18.93,7.7 18.82,7.82L9.71,17.19L9,17.95V18.06H13.14C15.5,18 17.84,17.81 20.17,17.5Z";var w7="azd.cache.";function k7(){try{return window.localStorage}catch{return null}}var c1=["critical","warning","watch","insufficient","ok"];var f6=["instances","storage","export","system","profiles","z2m","collector","info"],b6=["groups","bindings"],C3=/^[A-Za-z0-9_-]{1,64}$/,u0=/^0x[0-9a-fA-F]{16}$/,p0=H=>i=>i.length===1?{view:H}:null;function Z6(H){if(H.length>3)return null;if(H.length===1)return{view:"map"};let[,i,e]=H;if(!i||!C3.test(i)||e!==void 0&&!u0.test(e))return null;let t={view:"map",instanceId:i};return e&&(t.ieee=e.toLowerCase()),t}function S6(H){return H.length===1?{view:"tests"}:H.length===2&&C3.test(H[1]??"")?{view:"tests",taskId:H[1]}:null}function y6(H){return H.length===1?{view:"tasks",tasksTab:"running"}:H.length===2&&H[1]==="history"?{view:"tasks",tasksTab:"history"}:null}function w6(H){if(H.length===1)return{view:"devices",tab:"list"};let i=H[1];if(H.length===2&&b6.includes(i))return{view:"devices",tab:i};let[,e="",t="",r]=H,C=H.length===4&&r==="manage";if(H.length!==3&&!C||!C3.test(e)||!u0.test(t))return null;let a={view:"device",instanceId:e,ieee:t.toLowerCase()};return C&&(a.deviceTab="manage"),a}var k6=new Map([["devices",()=>({view:"diagnosis",stop:"devices"})],["profiles",()=>({view:"settings",section:"profiles"})],["routers",()=>({view:"diagnosis",stop:"routers"})],["coordinator",()=>({view:"diagnosis",stop:"coordinator"})]]);function _6(H){if(H.length===1)return{view:"diagnosis",stop:"devices"};if(H.length===2)return k6.get(H[1]??"")?.()??null;let i=H[2]?.toLowerCase();return H.length===3&&H[1]==="devices"&&c1.includes(i)?{view:"diagnosis",stop:"devices",filter:i}:O6(H)}function O6(H){let[,i,...e]=H,t=e.length===3?e.shift()?.toLowerCase():void 0,[r="",C=""]=e,a=t===void 0||c1.includes(t);if(e.length!==2||i!=="devices"||!a||!C3.test(r)||!u0.test(C))return null;let V={view:"diagnosis",stop:"devices",instanceId:r,ieee:C.toLowerCase()};return t&&(V.filter=t),V}function T6(H){if(H.length===1)return{view:"settings"};let i=H[1];return H.length===2&&f6.includes(i)?{view:"settings",section:i}:null}var $6=new Map([["events",p0("events")],["log",p0("log")],["radio",p0("radio")],["map",Z6],["tests",S6],["tasks",y6],["devices",w6],["diagnosis",_6],["settings",T6]]);function O7(H,i){let e=H.startsWith(i)?H.slice(i.length):"";e=e.replace(/^\/+|\/+$/g,"");let t=e===""?[]:e.split("/");if(t.length===0)return{route:{view:"overview"},known:!0};let r=$6.get(t[0]??"")?.(t)??null;return r?{route:r,known:!0}:{route:{view:"overview"},known:!1}}var _7={overview:(H,i)=>`${i}/`,events:(H,i)=>`${i}/events`,log:(H,i)=>`${i}/log`,radio:(H,i)=>`${i}/radio`,map:(H,i)=>H.instanceId?`${i}/map/${H.instanceId}${H.ieee?`/${H.ieee}`:""}`:`${i}/map`,tests:(H,i)=>H.taskId?`${i}/tests/${H.taskId}`:`${i}/tests`,tasks:(H,i)=>H.tasksTab==="history"?`${i}/tasks/history`:`${i}/tasks`,devices:(H,i)=>H.tab&&H.tab!=="list"?`${i}/devices/${H.tab}`:`${i}/devices`,device:(H,i)=>{let e=H.deviceTab==="manage"?"/manage":"";return`${i}/devices/${H.instanceId??""}/${H.ieee??""}${e}`},profiles:(H,i)=>`${i}/diagnosis/profiles`,diagnosis:(H,i)=>{let e=`${i}/diagnosis/${H.stop??"devices"}${H.filter?`/${H.filter}`:""}`;return H.instanceId&&H.ieee?`${e}/${H.instanceId}/${H.ieee}`:e},settings:(H,i)=>H.section?`${i}/settings/${H.section}`:`${i}/settings`};function B(H,i){return(_7[H.view]??_7.settings)(H,i)}function u5(H){return H.view==="settings"&&H.section?{view:"settings"}:H.view==="device"?{view:"devices",tab:"list"}:H.view==="diagnosis"&&H.ieee?{view:"diagnosis",stop:H.stop??"devices",...H.filter?{filter:H.filter}:{}}:H.view==="profiles"?{view:"diagnosis",stop:"devices"}:H.view==="diagnosis"&&(H.stop==="routers"||H.stop==="coordinator")?{view:"diagnosis",stop:"devices"}:null}function m0(H){return H&&typeof H=="object"&&H.azd===!0?H:null}var r3=class{constructor(i,e,t){this.history=i,this.currentPath=e,this.announce=t}go(i){if(i===this.currentPath())return;let t={azd:!0,depth:(m0(this.history.state)?.depth??0)+1,previous:this.currentPath()};this.history.pushState(t,"",i),this.announce(!1)}replace(i){let e=m0(this.history.state)??{azd:!0,depth:0,previous:null};this.history.replaceState(e,"",i),this.announce(!0)}up(i){let e=m0(this.history.state);if(e&&e.depth>0&&e.previous===i){this.history.back();return}this.replace(i)}};var g=v`
    /* The period control of a page (periodPicker): segmented buttons everywhere. */
    .periods {
        display: inline-flex;
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 20px;
        padding: 3px;
        gap: 2px;
        flex-wrap: wrap;
    }
    .periods button {
        font: inherit;
        font-size: 0.875rem;
        min-height: 36px;
        min-width: 44px;
        padding: 4px 12px;
        border: none;
        border-radius: 16px;
        background: none;
        color: var(--secondary-text-color, #616161);
        cursor: pointer;
    }
    .periods button[aria-pressed="true"] {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
        color: var(--primary-text-color, #212121);
    }
    .periods button:focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: 1px;
    }
    :host {
        display: block;
        color: var(--primary-text-color, #212121);
        font-family: var(--ha-font-family-body, Roboto, "Noto Sans", system-ui, sans-serif);
        -webkit-font-smoothing: antialiased;
    }
    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }
    .muted {
        color: var(--secondary-text-color, #616161);
    }
    .small {
        font-size: 0.875rem;
    }
    button.btn,
    a.btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        padding: 0 16px;
        border-radius: 20px;
        border: 1px solid transparent;
        font: inherit;
        font-weight: 500;
        font-size: 0.9rem;
        cursor: pointer;
        text-decoration: none;
        background: var(--primary-color, #03a9f4);
        color: var(--text-primary-color, #fff);
        --azd-icon-size: 18px;
    }
    button.btn.secondary,
    a.btn.secondary {
        background: transparent;
        color: var(--primary-color, #03a9f4);
        border-color: var(--divider-color, #e0e0e0);
    }
    button.btn.danger {
        background: var(--error-color, #db4437);
        color: #fff;
    }
    button.btn:disabled {
        opacity: 0.5;
        cursor: default;
    }
    button.icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        border-radius: 50%;
        border: none;
        background: transparent;
        color: inherit;
        cursor: pointer;
        padding: 0;
    }
    button.icon-btn:hover,
    button.btn.secondary:hover {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    }
    :focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: 2px;
    }
    .badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 0.85rem;
        line-height: 1.3;
    }
    .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex: none;
        background: var(--disabled-text-color, #bdbdbd);
    }
    .dot.ok {
        background: var(--success-color, #43a047);
    }
    .dot.warn {
        background: var(--warning-color, #ffa600);
    }
    .dot.bad {
        background: var(--error-color, #db4437);
    }
    .dot.unknown {
        background: transparent;
        border: 2px solid var(--disabled-text-color, #9e9e9e);
    }
    .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 28px;
        padding: 2px 10px;
        border-radius: 14px;
        font-size: 0.85rem;
        line-height: 1.2;
        border: 1px solid var(--divider-color, #e0e0e0);
        background: var(--card-background-color, #fff);
        white-space: nowrap;
        --azd-icon-size: 16px;
    }
    .chip.ok {
        border-color: color-mix(in srgb, var(--success-color, #43a047) 45%, transparent);
    }
    .chip.warn {
        border-color: color-mix(in srgb, var(--warning-color, #ffa600) 60%, transparent);
        background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, var(--card-background-color, #fff));
    }
    .chip.bad {
        border-color: color-mix(in srgb, var(--error-color, #db4437) 50%, transparent);
        background: color-mix(in srgb, var(--error-color, #db4437) 10%, var(--card-background-color, #fff));
    }
    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
    }
    a.link,
    button.link {
        color: var(--primary-color, #03a9f4);
        background: none;
        border: none;
        padding: 0;
        font: inherit;
        cursor: pointer;
        text-decoration: underline;
        text-underline-offset: 2px;
    }
    a.link:hover,
    button.link:hover {
        text-decoration: underline;
    }
    .table-scroll {
        overflow-x: auto;
        max-width: 100%;
    }
    table.data {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.925rem;
    }
    table.data th {
        text-align: left;
        font-weight: 500;
        color: var(--secondary-text-color, #616161);
        padding: 8px 10px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        white-space: nowrap;
    }
    table.data td {
        padding: 10px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        vertical-align: middle;
    }
    table.data tbody tr:hover {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 5%, transparent);
    }
    table.data td.num,
    table.data th.num {
        text-align: right;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
    }
    /* Tables of class "stack" become a list on narrow screens; cells name their column. */
    @media (max-width: 600px) {
        table.stack thead {
            display: none;
        }
        table.stack tr {
            display: block;
            border-bottom: 1px solid var(--divider-color, #e0e0e0);
            padding: 6px 0;
        }
        table.stack td {
            display: block;
            border: none;
            padding: 2px 0;
            text-align: left;
        }
        table.stack td::before {
            content: attr(data-label) ": ";
            color: var(--secondary-text-color, #616161);
        }
    }
    .toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 12px;
        align-items: center;
        margin-bottom: 12px;
    }
    .toolbar select.plain,
    .toolbar input.search {
        min-height: 40px;
    }
    .toolbar select.plain {
        width: auto;
        flex: 0 1 auto;
        max-width: 100%;
    }
    @media (max-width: 600px) {
        .toolbar select.plain {
            flex: 1 1 140px;
        }
    }
    input.search {
        font: inherit;
        font-size: 1rem;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #bdbdbd);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #212121);
        min-width: 0;
        flex: 1 1 220px;
    }
    .banner {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px 16px;
        border-radius: var(--ha-card-border-radius, 12px);
        border: 1px solid transparent;
        line-height: 1.4;
    }
    .banner.info {
        background: color-mix(in srgb, var(--info-color, #039be5) 12%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--info-color, #039be5) 35%, transparent);
    }
    .banner.warn {
        background: color-mix(in srgb, var(--warning-color, #ffa600) 14%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--warning-color, #ffa600) 40%, transparent);
    }
    .banner.error {
        background: color-mix(in srgb, var(--error-color, #db4437) 12%, var(--card-background-color, #fff));
        border-color: color-mix(in srgb, var(--error-color, #db4437) 40%, transparent);
    }
    .banner .grow {
        flex: 1;
        min-width: 0;
    }
    .banner a {
        color: var(--primary-color, #03a9f4);
    }
    dl.facts {
        display: grid;
        grid-template-columns: minmax(0, auto) minmax(0, 1fr);
        gap: 6px 16px;
        margin: 0;
    }
    dl.facts dt {
        color: var(--secondary-text-color, #616161);
    }
    dl.facts dd {
        margin: 0;
        overflow-wrap: anywhere;
    }
    label.field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.875rem;
        color: var(--secondary-text-color, #616161);
    }
    label.field input,
    label.field select,
    select.plain {
        font: inherit;
        font-size: 1rem;
        min-height: 44px;
        padding: 8px 12px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #bdbdbd);
        background: var(--card-background-color, #fff);
        color: var(--primary-text-color, #212121);
        width: 100%;
    }
    label.check {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
    }
    .hint {
        font-size: 0.8rem;
        color: var(--secondary-text-color, #616161);
    }
    .component-error {
        padding: 16px;
        color: var(--error-color, #db4437);
    }
    .stale {
        opacity: 0.7;
    }
    .error-box {
        color: var(--error-color, #db4437);
    }
    /* Actions to Zigbee2MQTT: impact label and outcome of an action. */
    .impact {
        display: inline-block;
        font-size: 0.75rem;
        line-height: 1.4;
        padding: 0 8px;
        border-radius: 10px;
        border: 1px solid var(--divider-color, #bdbdbd);
        color: var(--secondary-text-color, #616161);
        white-space: nowrap;
        font-weight: 400;
    }
    /* On a filled button the label takes the button's text colour (contrast). */
    .btn .impact {
        color: inherit;
    }
    .impact-active {
        border-color: var(--warning-color, #ffa600);
    }
    .impact-disruptive {
        border-width: 2px;
        border-color: var(--error-color, #db4437);
    }
    .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
    }
    .action-row .btn {
        flex-wrap: wrap;
    }
    .action-status {
        margin: 8px 0 0;
        padding: 6px 10px;
        border-left: 4px solid var(--divider-color, #bdbdbd);
        font-size: 0.875rem;
        overflow-wrap: anywhere;
    }
    .action-status.confirmed {
        border-left-color: var(--success-color, #43a047);
    }
    .action-status.pending {
        border-left-color: var(--warning-color, #ffa600);
    }
    .action-status.rejected,
    .action-status.error {
        border-left-color: var(--error-color, #db4437);
    }
    /* Tabs below a page (devices, device page, tasks): links with their own paths. */
    nav.subtabs {
        display: flex;
        gap: 4px;
        border-bottom: 1px solid var(--divider-color, #e0e0e0);
        margin-bottom: 16px;
        overflow-x: auto;
    }
    nav.subtabs a {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 10px 16px;
        color: var(--secondary-text-color, #616161);
        text-decoration: none;
        border-bottom: 2px solid transparent;
        white-space: nowrap;
        --azd-icon-size: 18px;
    }
    nav.subtabs a[aria-current="page"] {
        color: var(--primary-color, #03a9f4);
        border-bottom-color: var(--primary-color, #03a9f4);
        font-weight: 500;
    }
    .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip: rect(0 0 0 0);
        white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
        *,
        *::before,
        *::after {
            animation: none !important;
            transition: none !important;
        }
    }
`;var i3=["1h","24h","7d","14d"];var A5=null;function v5(H){return A5?A5.watchSource(H):H.state}var h=class extends E{constructor(){super(...arguments);this.rev=0;this.failed=!1;this.watching=new Map;this.used=new Set;this.busy=!1}watchSource(e){return this.watch(e)}watch(e){let t=e;return this.used.add(t),this.watching.has(t)||this.watching.set(t,e.onChange(()=>this.requestUpdate())),e.state}async whileBusy(e,t=!0){if(!this.busy){this.busy=t,this.requestUpdate();try{return await e()}finally{this.busy=!1,this.requestUpdate()}}}deviceNames(e){let t=this.watch(this.ctx.store.query("device/list",{instance_id:e})).data;return new Map((t??[]).filter(r=>r.name).map(r=>[r.ieee,r.name]))}disconnectedCallback(){super.disconnectedCallback();for(let e of this.watching.values())e();this.watching.clear()}dropUnused(){for(let[e,t]of this.watching)this.used.has(e)||(t(),this.watching.delete(e))}render(){if(!this.ctx)return o``;if(this.failed)return this.failed=!1,this.renderError();this.used=new Set;let e=A5;A5=this;try{let t=this.renderSafe();return this.dropUnused(),t}catch(t){return console.error("azd: view failed to render",this.localName,t),this.renderError()}finally{A5=e}}update(e){try{super.update(e)}catch(t){console.error("azd: view failed to update",this.localName,t),this.failed=!0,this.requestUpdate()}}renderError(){return o`<div role="alert" class="component-error">
            ${this.ctx.i18n.t("error.component")}
        </div>`}};h.properties={ctx:{attribute:!1},rev:{type:Number}};var R6=15e4;function D(H){return H.platform.canWrite?H.store.status.state.data?.mode==="replay"?"replay":"write":"read_only"}function z6(H,i){return v5(H.store.query("system/info")).data?.commands.find(t=>t.name===i)?.impact??null}function V1(H,i){let e=z6(H,i);if(!e)return M;let{i18n:t}=H;return o`<span class="impact impact-${e}" title=${t.t(`impact.${e}.help`)}
        >${t.t(`impact.${e}`)}</span
    >`}function A0(H,i,e="unavailable"){return H.textOr(`error.code.${i}`,e===null?"":H.t(`error.code.${e}`))}function f(H,i,{failed:e="error.load_failed",prefix:t="",unknown:r="unavailable",reason:C="code"}={}){let{i18n:a}=H;if(!i)return o`<p class="muted" aria-busy="true">${t}${a.t("state.loading")}</p>`;let V=C==="none"?"":C==="call"?T(H,i):A0(a,i.code,r),n=[e?a.t(e):"",V].filter(Boolean).join(" ");return o`<p class="error-box" role="alert">${t}${n}</p>`}function W(H,i){return H.dialog.ask({cancel:H.i18n.t("action.cancel"),...i})}function T1(H,i){return H.dialog.form({cancel:H.i18n.t("action.cancel"),...i})}async function v0(H,i,e){await W(H,{title:i,text:T(H,e),confirm:H.i18n.t("action.close")})}function o2(H,i){if(!(i instanceof J))return H.t("error.code.internal");let e=A0(H,i.code,"internal");return i.code==="invalid_request"&&i.message?`${e}: ${i.message}`:e}function T(H,i){let{i18n:e}=H,t=i instanceof J?i.code:"internal",r=A0(e,t);return i instanceof J&&t==="invalid_request"&&i.message?`${r} (${i.message})`:r}function P6(H,i){let{i18n:e}=H;return i.status==="confirmed"?{phase:"confirmed",text:e.t("action.state.confirmed")}:i.status==="pending"?{phase:"pending",text:e.t("action.state.pending")}:{phase:"rejected",text:e.t("action.state.rejected",{text:i.error||e.t("action.state.no_text")})}}async function T7(H,i,e,t){t({phase:"running",text:H.i18n.t("action.state.running")});try{let r=await H.platform.client.call(i,e,{timeoutMs:R6});return t(P6(H,r)),r}catch(r){return t({phase:"error",text:T(H,r)}),null}}function n2(H){return H?o`<p class="action-status ${H.phase}" role="status" aria-live="polite">${H.text}</p>`:M}function b1(H,i,e,t,{icon:r="",cls:C="btn secondary",disabled:a=!1}={}){return o`<button class=${C} ?disabled=${a} @click=${t}>
        ${r?o`<azd-icon .path=${r}></azd-icon>`:M}${e} ${V1(H,i)}
    </button>`}var E6={"no request observed":"no_request","no answered request in the period":"no_answer","no recorded interval in the period":"not_recorded","no observation in the period":"no_observation","no retry count observed":"no_retries","needs device ratings of the diagnosis engine (T-007c)":"needs_diagnosis","recording gap without known end: unknown":"gap_open","too few values in every time slice":"few_everywhere","no request answered in the period":"no_answer","no response time measured in the period":"no_rtt","only for the whole instance and periods ending now":"stable_whole_only"};function h0(H,i){if(i.state==="insufficient_data"){let r=i.n??i.attempts??i.requests??i.counted,C=i.min_samples??i.min_counted;if(typeof r=="number"&&typeof C=="number")return H.t("metric.reason.too_few",{n:H.number(r),min:H.number(C)})}if(i.state==="not_supported")return H.t("metric.reason.not_supported");let e=i.reason?E6[i.reason]:void 0;if(e)return H.t(`metric.reason.${e}`);if(i.reason?.startsWith("capability "))return H.t("metric.reason.not_supported");let t=/^less than (\d+) min of history$/.exec(i.reason??"");return t?H.t("metric.reason.short_history",{minutes:H.number(Number(t[1]))}):H.t(`metric.reason.state.${i.state}`)}function $7(H,i){return H.withUnit(i,"unit.percent")}function R7(H,i){return H.withUnit(i,"unit.ms")}function z7(H,i,e,t){if(!e)return{value:H.t("metric.state.unavailable"),detail:H.t("metric.reason.state.unavailable"),ok:!1};if(e.state!=="ok"||i==="stable_since"&&e.stable===null)return{value:H.t(`metric.state.${e.state}`),detail:h0(H,e),ok:!1};let r=C=>H.number(C);switch(i){case"response_time":return{value:R7(H,e.p50),detail:H.t("metric.response_time.detail",{p95:R7(H,e.p95),n:r(e.n)}),ok:!0};case"unanswered_requests":{let C=t?.state==="ok"?t.count:null,a=H.t("metric.unanswered.detail",{count:r(e.count),attempts:r(e.attempts)});return{value:$7(H,e.share),detail:C!==null?`${a} · ${H.t("metric.unanswered.timeouts",{count:r(C)})}`:a,ok:!0}}case"retries":return{value:H.t("metric.retries.value",{rate:r(e.rate)}),detail:H.t("metric.retries.detail",{total:r(e.total),requests:r(e.requests)}),ok:!0};case"availability":return{value:$7(H,e.share),detail:H.t("metric.availability.detail",{with:r(e.intervals_with_data),recorded:r(e.intervals_recorded)}),ok:!0};case"stable_since":return e.stable===!1?{value:H.t("metric.stable.disturbed"),detail:H.t("metric.stable.disturbed_detail"),ok:!0}:{value:H.ago(e.since),detail:H.t(e.qualifier==="at_least"?"metric.stable.at_least":"metric.stable.exact",{time:H.dateTime(e.since)}),ok:!0};default:return{value:H.t("metric.state.unavailable"),detail:"",ok:!1}}}function P7(H,i,e,t){if(!i)return"";let C=[i.provenance.map(a=>H.textOr(`provenance.${a}`,a)).join(", "),H.t(`metrics.period.short.${e}`)];return t&&C.push(H.t("metric.as_of",{time:H.dateTime(t)})),i.complete===!1&&C.push(H.t("metric.incomplete")),C.filter(Boolean).join(" · ")}var E7="azd.metrics.period.v1",Y="azd-period-changed";function B7(H,i,e){try{H?.setItem(E7,i)}catch{}e.dispatchEvent(new CustomEvent(Y,{detail:i,bubbles:!0,composed:!0}))}var B6={"1h":6e4,"24h":3e5,"7d":9e5,"14d":9e5};function D7(H,i,e){return o`<div class="periods" role="group" aria-label=${H.t("metrics.period")}>
        ${i3.map(t=>o`<button
                type="button"
                data-period=${t}
                title=${H.t(`metrics.period.${t}`)}
                aria-pressed=${t===i?"true":"false"}
                @click=${()=>e(t)}
            >
                ${H.t(`metrics.period.button.${t}`)}
            </button>`)}
    </div>`}function F7(H,i,e){return o`<select
        class="plain period-select"
        aria-label=${H.t("metrics.period")}
        @change=${t=>e(t.target.value)}
    >
        ${i3.map(t=>o`<option value=${t} ?selected=${t===i}>${H.t(`metrics.period.button.${t}`)}</option>`)}
    </select>`}function o1(H){try{let i=H?.getItem(E7);return i3.includes(i)?i:"24h"}catch{return"24h"}}var D6={response_time:t3,unanswered_requests:C0,retries:M0,availability:N3,stable_since:I3},I7=v`
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px 16px;
        flex-wrap: wrap;
        margin-bottom: 12px;
    }
    .head h2,
    .head h3 {
        margin: 0;
        font-size: 1.1rem;
        font-weight: 500;
    }
    .cards {
        display: grid;
        gap: 16px;
        grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    @media (max-width: 1100px) {
        .cards {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }
    @media (max-width: 480px) {
        .cards {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .tile {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr);
        gap: 2px 12px;
        align-items: start;
        min-width: 0;
    }
    .tile azd-icon {
        grid-row: span 4;
        color: var(--secondary-text-color, #616161);
        --azd-icon-size: 24px;
        margin-top: 2px;
    }
    .tile .label {
        font-weight: 500;
    }
    .tile .value {
        font-size: 1.5rem;
        font-weight: 600;
        line-height: 1.2;
        overflow-wrap: anywhere;
    }
    .tile .value.none {
        font-size: 1.05rem;
        font-weight: 500;
        color: var(--secondary-text-color, #616161);
    }
    .tile .origin {
        font-size: 0.78rem;
    }
    .pair {
        display: grid;
        gap: 16px;
        grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
        margin-top: 16px;
        align-items: stretch;
    }
    @media (max-width: 1100px) {
        .pair {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .chart-note {
        margin: 8px 0 0;
    }
    .chart-zoom {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin: 0 0 8px;
    }
    .busy {
        opacity: 0.6;
    }
    .replay {
        margin-left: 8px;
    }
    .device-tiles {
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 170px), 1fr));
        margin-bottom: 16px;
    }
    .device-tiles .tile {
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--secondary-background-color, #f5f5f5);
    }
`,g0=30*6e4,t2=class extends h{constructor(){super(...arguments);this.period="24h";this.zoom=null;this.timer=null;this.lastRefresh=Date.now();this.onPeriod=e=>{let t=e.detail;t!==this.period&&(this.zoom=null,this.period=t)}}connectedCallback(){super.connectedCallback(),this.period=o1(this.ctx?.platform.storage??void 0),window.addEventListener(Y,this.onPeriod),this.timer=setInterval(()=>{if(!(typeof document<"u"&&document.visibilityState!=="visible")&&!(Date.now()-this.lastRefresh<B6[this.period])){this.lastRefresh=Date.now();for(let e of this.sources())e.refresh()}},3e4)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod),this.timer&&clearInterval(this.timer),this.timer=null}chartRange(){return this.zoom?{from:this.zoom.from,to:this.zoom.to}:{period:this.period}}onZoom(e){if(e&&e.to-e.from<g0){let t=(e.from+e.to)/2;e={from:Math.round(t-g0/2),to:Math.round(t+g0/2)}}this.zoom=e}stateOf(e){return e.data!==void 0?null:f(this.ctx,e.error,{failed:"metrics.load_failed"})}tile(e,t,r,C){let{i18n:a}=this.ctx,V=z7(a,e,r,C);return o`<div class="tile" data-metric=${e}>
            <azd-icon .path=${D6[e]??t3}></azd-icon>
            <span class="label">${t}</span>
            <span class="value ${V.ok?"":"none"}">${V.value}</span>
            <span class="muted small">${V.detail}</span>
            <span class="muted origin">${P7(a,r,this.period,this.asOf)}</span>
        </div>`}renderChart(e,t){let{i18n:r}=this.ctx,C=this.stateOf(e);if(C)return C;let a=e.data,V=a.points.some(n=>n.state!=="no_data");return o`<div class=${e.loading||e.stale?"busy":""} aria-busy=${e.loading?"true":"false"}>
            ${this.zoom?o`<p class="chart-zoom">
                          <span class="muted small">${r.t("chart.zoomed",{from:r.dateTime(this.zoom.from),to:r.dateTime(this.zoom.to)})}</span>
                          <button class="btn" @click=${()=>this.onZoom(null)}>${r.t("chart.zoom_reset")}</button>
                      </p>`:M}
            ${V?o`<azd-rtt-chart
                          .series=${a}
                          .i18n=${r}
                          label=${t}
                          @chart-zoom=${n=>this.onZoom(n.detail)}
                      ></azd-rtt-chart>`:M}
            ${V&&!this.zoom?o`<p class="muted small chart-note">${r.t("chart.zoom_hint")}</p>`:M}
            ${a.state!=="ok"?o`<p class="muted chart-note">
                          <strong>${r.t(`metric.state.${a.state}`)}</strong> –
                          ${h0(r,a)}
                      </p>`:M}
            <p class="muted small chart-note">
                ${r.t("chart.note",{width:this.sliceText(a.point_ms)})}
                ${a.complete?M:o` · <strong>${r.t("metric.incomplete")}</strong>`}
                ${e.stale?o` · <strong>${r.t("state.stale")}</strong>`:M}
            </p>
        </div>`}sliceText(e){let{i18n:t}=this.ctx,r=Math.round(e/6e4);return r<60?t.withUnit(r,"unit.minutes"):t.withUnit(r/60,"unit.hours")}replayChip(){let{i18n:e,store:t}=this.ctx;return t.status.state.data?.mode==="replay"?o`<span class="chip replay">${e.t("metrics.replay")}</span>`:M}};t2.properties={...h.properties,period:{state:!0},zoom:{state:!0}};var L2=class extends t2{constructor(){super(...arguments);this.multiple=!1}summary(){return this.ctx.store.query("stats/summary",{instance_id:this.instance.id,period:this.period,include_devices:!1})}series(){return this.ctx.store.query("stats/series",{instance_id:this.instance.id,...this.chartRange()})}sources(){return this.instance?[this.summary(),this.series()]:[]}renderSafe(){let{i18n:e}=this.ctx;if(!this.instance)return o``;let t=this.watch(this.summary()),r=this.watch(this.series()),C=this.multiple?`${this.instance.name}: `:"",a=t.data?.network;this.asOf=t.data?.requested_end;let V=this.stateOf(t),n=`${e.t("chart.title")}, ${e.t(`metrics.period.${this.period}`)}`;return o`
            <div class="head">
                <h2>${C}${e.t("metrics.title")}${this.replayChip()}</h2>
            </div>
            ${V?o`<azd-card>${V}</azd-card>`:o`<div class="cards ${t.loading||t.stale?"busy":""}" aria-busy=${t.loading?"true":"false"}>
                          <azd-card>${this.tile("response_time",e.t("metric.response_time"),a?.response_time)}</azd-card>
                          <azd-card
                              >${this.tile("unanswered_requests",e.t("metric.unanswered_requests"),a?.unanswered_requests,a?.timeouts)}</azd-card
                          >
                          <azd-card>${this.tile("retries",e.t("metric.retries"),a?.retries)}</azd-card>
                          <azd-card>${this.tile("stable_since",e.t("metric.stable_since"),a?.stable_since)}</azd-card>
                      </div>`}
            <div class="pair">
                <azd-card .heading=${`${C}${e.t("chart.title")}`}>${this.renderChart(r,n)}</azd-card>
                <slot name="side"></slot>
            </div>
        `}};L2.properties={...t2.properties,instance:{attribute:!1},multiple:{type:Boolean}},L2.styles=[g,I7];var s2=class extends t2{constructor(){super(...arguments);this.instanceId="";this.ieee=""}summary(){return this.ctx.store.query("stats/summary",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})}series(){return this.ctx.store.query("stats/series",{instance_id:this.instanceId,ieee:this.ieee,...this.chartRange()})}sources(){return this.ieee?[this.summary(),this.series()]:[]}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.summary()),r=this.watch(this.series()),C=t.data?.devices?.[0]?.metrics;this.asOf=t.data?.requested_end;let a=this.stateOf(t),V=`${e.t("chart.title")}, ${e.t(`metrics.period.${this.period}`)}`;return o`<azd-card .heading=${e.t("metrics.device_title")}>
            <div class="head">
                <span>${this.replayChip()}</span>
            </div>
            ${a??o`<div class="device-tiles ${t.loading||t.stale?"busy":""}" aria-busy=${t.loading?"true":"false"}>
                    ${this.tile("response_time",e.t("metric.response_time"),C?.response_time)}
                    ${this.tile("unanswered_requests",e.t("metric.unanswered_requests"),C?.unanswered_requests,C?.timeouts)}
                    ${this.tile("retries",e.t("metric.retries"),C?.retries)}
                    ${this.tile("availability",e.t("metric.availability"),C?.availability)}
                </div>`}
            <h3>${e.t("chart.title")}</h3>
            ${this.renderChart(r,V)}
        </azd-card>`}};s2.properties={...t2.properties,instanceId:{type:String},ieee:{type:String}},s2.styles=[g,I7];var F6=["device_test","network_test","wake_test","e2e_test"],N7={no_route:"NWK_NO_ROUTE",mac_no_ack:"MAC_NO_ACK",aps_no_ack:"APS_NO_ACK",transaction_expired:"MAC_TRANSACTION_EXPIRED",channel_access_failure:"MAC_CHANNEL_ACCESS_FAILURE",unsupported_attribute:"UNSUPPORTED_ATTRIBUTE"};function M2(H){return F6.includes(H)}function h5(H){let i=H?.result;return i&&typeof i=="object"&&"kind"in i?i:null}function Z1(H,i){H.metaKey||H.ctrlKey||H.shiftKey||H.button!==0||(H.preventDefault(),i())}function C1(H,i,e){Z1(i,()=>H.navigate(e))}function _(H,i,e,t="link"){return o`<a class=${t} href=${B(i,H.platform.basePath)} @click=${r=>C1(H,r,i)}
        >${e}</a
    >`}function i1(H,i,e,t){return _(H,{view:"device",instanceId:i,ieee:e},t)}function d2(H,i,e){return o`<nav class="subtabs" aria-label=${i}>
        ${e.map(t=>o`<a
                href=${B(t.route,H.platform.basePath)}
                aria-current=${t.current?"page":"false"}
                @click=${r=>C1(H,r,t.route)}
                ><azd-icon .path=${t.icon}></azd-icon>${t.label}</a
            >`)}
    </nav>`}var l2=class{constructor(i,e,t){this.older=[];this.cursor=void 0;this.loading=!1;this.error="";this.key="";this.params={};this.host=i,this.command=e,this.items=t}use(i){let e=JSON.stringify(i);this.params=i,e!==this.key&&(this.key=e,this.older=[],this.cursor=void 0,this.error="")}renderMore(i,e){let t=this.cursor===void 0?i?.next_cursor:this.cursor;return t?o`<div class="more">
            <button class="btn secondary" ?disabled=${this.loading} @click=${()=>this.more(t)}>${e}</button>
            ${this.error?o`<p class="error-box" role="alert">${this.error}</p>`:M}
        </div>`:M}async more(i){if(this.loading)return;this.loading=!0,this.host.requestUpdate();let e=this.key;try{let t=await this.host.ctx.store.client.call(this.command,{...this.params,cursor:i});if(e!==this.key)return;this.older=[...this.older,...this.items(t)],this.cursor=t.next_cursor,this.error=""}catch(t){let r=t instanceof J?t.code:"internal";this.error=this.host.ctx.i18n.t(`error.code.${r}`)}finally{this.loading=!1,this.host.requestUpdate()}}};var s1={ATTRIBUTE:1,CHILD:2,PROPERTY:3,BOOLEAN_ATTRIBUTE:4,EVENT:5,ELEMENT:6},c2=H=>(...i)=>({_$litDirective$:H,values:i}),$1=class{constructor(i){}get _$AU(){return this._$AM._$AU}_$AT(i,e,t){this._$Ct=i,this._$AM=e,this._$Ci=t}_$AS(i,e){return this.update(i,e)}update(i,e){return this.render(...e)}};var{I:I6}=h7,Q7=H=>H;var W7=H=>H.strings===void 0,q7=()=>document.createComment(""),p2=(H,i,e)=>{let t=H._$AA.parentNode,r=i===void 0?H._$AB:i._$AA;if(e===void 0){let C=t.insertBefore(q7(),r),a=t.insertBefore(q7(),r);e=new I6(C,a,H,H.options)}else{let C=e._$AB.nextSibling,a=e._$AM,V=a!==H;if(V){let n;e._$AQ?.(H),e._$AM=H,e._$AP!==void 0&&(n=H._$AU)!==a._$AU&&e._$AP(n)}if(C!==r||V){let n=e._$AA;for(;n!==C;){let L=Q7(n).nextSibling;Q7(t).insertBefore(n,r),n=L}}}return e},R1=(H,i,e=H)=>(H._$AI(i,e),H),N6={},a3=(H,i=N6)=>H._$AH=i,G7=H=>H._$AH,H3=H=>{H._$AR(),H._$AA.remove()};var U7=(H,i,e)=>{let t=new Map;for(let r=i;r<=e;r++)t.set(H[r],r);return t},m2=c2(class extends $1{constructor(H){if(super(H),H.type!==s1.CHILD)throw Error("repeat() can only be used in text expressions")}dt(H,i,e){let t;e===void 0?e=i:i!==void 0&&(t=i);let r=[],C=[],a=0;for(let V of H)r[a]=t?t(V,a):a,C[a]=e(V,a),a++;return{values:C,keys:r}}render(H,i,e){return this.dt(H,i,e).values}update(H,[i,e,t]){let r=G7(H),{values:C,keys:a}=this.dt(i,e,t);if(!Array.isArray(r))return this.ut=a,C;let V=this.ut??=[],n=[],L,s,d=0,p=r.length-1,l=0,c=C.length-1;for(;d<=p&&l<=c;)if(r[d]===null)d++;else if(r[p]===null)p--;else if(V[d]===a[l])n[l]=R1(r[d],C[l]),d++,l++;else if(V[p]===a[c])n[c]=R1(r[p],C[c]),p--,c--;else if(V[d]===a[c])n[c]=R1(r[d],C[c]),p2(H,n[c+1],r[d]),d++,c--;else if(V[p]===a[l])n[l]=R1(r[p],C[l]),p2(H,r[d],r[p]),p--,l++;else if(L===void 0&&(L=U7(a,l,c),s=U7(V,d,p)),L.has(V[d]))if(L.has(V[p])){let m=s.get(a[l]),u=m!==void 0?r[m]:null;if(u===null){let A=p2(H,r[d]);R1(A,C[l]),n[l]=A}else n[l]=R1(u,C[l]),p2(H,r[d],u),r[m]=null;l++}else H3(r[p]),p--;else H3(r[d]),d++;for(;l<=c;){let m=p2(H,n[c+1]);R1(m,C[l]),n[l++]=m}for(;d<=p;){let m=r[d++];m!==null&&H3(m)}return this.ut=a,a3(H,n),j}});function O(H,i,e,{end:t=M,role:r="status",cls:C=""}={}){return o`<div class="banner ${H} ${C}" role=${r}>
        <azd-icon .path=${i}></azd-icon>
        <div class="grow">${e}</div>
        ${t}
    </div>`}function I(H,i="facts"){return o`<dl class=${i}>
        ${H.map(e=>e&&e[1]!==null&&e[1]!==void 0&&e[1]!==!1?o`<dt>${e[0]}</dt>
                      <dd data-field=${e[2]??M}>${e[1]}</dd>`:M)}
    </dl>`}function U(H,i){return H.map(([e,t])=>o`<option value=${e} ?selected=${e===i}>${t}</option>`)}function R(H){return H.target.value}function n1(H){return H.target.checked}function r2(H,i,e,{row:t=(C,a)=>o`<tr>${a}</tr>`,key:r}={}){let C=i.filter(V=>!!V&&V.label!==!1),a=V=>t(V,o`${C.map(n=>o`<td class=${n.cls??M} data-label=${n.named?n.label:M}>${n.cell(V)}</td>`)}`);return o`<table class="data ${H}">
        <thead>
            <tr>
                ${C.map(V=>o`<th scope="col" class=${V.cls??M}>${V.label}</th>`)}
            </tr>
        </thead>
        <tbody>
            ${r?m2(e,r,a):e.map(a)}
        </tbody>
    </table>`}function z1(H,i,e,t,r="plain"){return o`<select class=${r} aria-label=${H} @change=${C=>t(R(C))}>
        ${U(e,i)}
    </select>`}var K7=28;function S1(H){return o`<span class="dot ${H}"></span>`}function V3(H){return H==="online"?"ok":H==="offline"?"bad":"unknown"}function o3(H,i){return H.t(`device.availability.${i==="online"||i==="offline"?i:"unknown"}`)}function g5(H,i){return i==="Router"||i==="EndDevice"||i==="Coordinator"?H.t(`device.type.${i}`):H.t("value.missing")}var Q6={Battery:"battery","Mains (single phase)":"mains","Mains (3 phase)":"mains3","DC Source":"dc","Emergency mains constantly powered":"emergency","Emergency mains and transfer switch":"emergency",Unknown:"unknown"};function x0(H,i){let e=Q6[i];return e?H.t(`device.power.${e}`):i}var q6=new Set(["PENDING","IN_PROGRESS","SUCCESSFUL","FAILED"]);function j7(H,i){return q6.has(i)?H.t(`device.interview.${i}`):i}function y1(H){return o`<span class="muted" title=${H.t("value.missing")}>–<span class="visually-hidden"
            >${H.t("value.missing")}</span
        ></span>`}function $(H,i,e){return i??H.t("device.unnamed",{ieee:e})}function n3(H,i){return i?H.textOr(`source_of.${i}`,i):H.t("source_of.none")}function W6(H,i,e=Date.now(),t){if(!i)return y1(H);let r=H.dateTime(i);return o`<time datetime=${new Date(i).toISOString()} title=${t?t(r):r}>${H.ago(i,e)}</time>`}function Y7(H,i,e){return W6(H,i,Date.now(),t=>e?H.t("device.last_seen_title",{time:t,source:n3(H,e)}):H.t("device.last_seen_title_unknown",{time:t}))}function p1(H,i,e){return o`<span class="chip ${H}"
        >${e?o`<azd-icon .path=${e}></azd-icon>`:S1(H==="info"?"unknown":H)}${i}</span
    >`}var G6=50,L3=864e5,X7=[{key:"24h",ms:L3},{key:"7d",ms:7*L3},{key:"30d",ms:30*L3}],X={type:"",onlyErrors:!1,observed:!1,period:"7d"},f0=v`
    progress.bar {
        display: block;
        width: 100%;
        height: 8px;
        margin-top: 8px;
        border: none;
        border-radius: 4px;
        overflow: hidden;
        appearance: none;
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
        color: var(--primary-color, #03a9f4);
    }
    progress.bar::-webkit-progress-bar {
        background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
    }
    progress.bar::-webkit-progress-value {
        background: var(--primary-color, #03a9f4);
    }
    progress.bar::-moz-progress-bar {
        background: var(--primary-color, #03a9f4);
    }
    button.btn.cancel {
        /* Red, readable on light and dark themes (axe colour contrast). */
        color: color-mix(in srgb, var(--error-color, #db4437) 70%, var(--primary-text-color, #212121));
        border-color: color-mix(in srgb, var(--error-color, #db4437) 50%, transparent);
    }
`;function L1(H,i){return H.textOr(`task.type.${i}`,i)}function J7(H){return H.progress&&H.progress.total>0?`${H.progress.done}/${H.progress.total}`:""}var u2=class extends h{constructor(){super(...arguments);this.tab="running";this.cancelling=new Set;this.cancelError=new Map;this.pager=new l2(this,"task/history",e=>e.tasks);this.since=0;this.sinceKey=""}renderSafe(){let{i18n:e}=this.ctx,t=this.ctx.instanceId?{instance_id:this.ctx.instanceId}:{},r=this.watch(this.ctx.store.query("task/list",t)).data,C=r?r.tasks.length:null,a=(V,n,L)=>({route:{view:"tasks",tasksTab:V},label:n,icon:L,current:V===this.tab});return o`<p class="muted">${e.t(this.tab==="history"?"tasks.intro.history":"tasks.intro.running")}</p>
            ${d2(this.ctx,e.t("tasks.tabs"),[a("running",C?e.t("tasks.tab.running_count",{count:C}):e.t("tasks.tab.running"),n5),a("history",e.t("tasks.tab.history"),Y3)])}
            ${this.tab==="history"?this.renderHistory():this.renderRunning()}`}instanceName(e){let t=this.ctx.store.status.state.data?.instances??[];return t.length<2?null:t.find(r=>r.id===e)?.name??null}scope(e){let{i18n:t}=this.ctx,r=e.target.ieee;if(typeof r=="string")return $(t,this.deviceNames(e.instance_id).get(r)??null,r);if(e.type==="network_map"){let C=e.result?.routes;return t.t(C===!0?"tasks.scope.network_routes":C===!1?"tasks.scope.network_no_routes":"tasks.scope.network")}return t.t("tasks.scope.network")}resultRoute(e){if(M2(e.type))return{view:"tests",taskId:e.id};let t=e.target.ieee;return typeof t=="string"?{view:"device",instanceId:e.instance_id,ieee:t}:e.type==="energy_scan"?{view:"radio"}:null}label(e){return L1(this.ctx.i18n,e.type)}duration(e){let{i18n:t}=this.ctx;if(e==null)return t.t("tasks.duration.unknown");if(e<1e3)return t.withUnit(Math.round(e),"unit.ms");if(e<6e4)return t.withUnit(Math.round(e/100)/10,"unit.s");let r=Math.floor(e/6e4),C=Math.round(e%6e4/1e3);return t.t("tasks.duration.min_s",{min:r,s:C})}stateText(e){let{i18n:t}=this.ctx,r=e.reason?.code;return e.state==="cancelled"&&r&&t.has(`tasks.cancelled.${r}`)?t.t(`tasks.cancelled.${r}`):t.t(`tasks.state.${e.state}`)}resultText(e){return[...this.outcomeParts(e),...this.reasonParts(e)].join(" · ")}outcomeParts(e){let{i18n:t}=this.ctx,r=e.result??{},C=V=>typeof V=="number"&&Number.isFinite(V)?V:null,a=[];if(e.type==="device_read"&&C(r.total)!==null){a.push(t.t("tasks.result.read",{answered:C(r.answered)??0,total:C(r.total)??0}));let V=C(r.failed)??0;V>0&&a.push(t.t("tasks.result.read_failed",{count:V}))}else if(e.type==="network_map"&&C(r.nodes)!==null)a.push(t.t("tasks.result.map",{nodes:C(r.nodes)??0,links:C(r.links)??0}));else if(M2(e.type)&&C(r.answered)!==null){let V=C(r.total)??C(r.samples)??0;a.push(t.t("tasks.result.test",{answered:C(r.answered)??0,total:V}))}else if(e.type==="energy_scan"){r.scan_id&&a.push(t.t("tasks.result.energy_saved"));let V=C(r.offline_ms);V!==null&&a.push(t.t("radio.offline",{duration:this.duration(V)}))}return a}reasonParts(e){let{i18n:t}=this.ctx,r=e.reason?.code;if(!r||e.state==="cancelled")return[];let C=t.has(`tasks.reason.${r}`)?`tasks.reason.${r}`:`read.reason.${r}`,a=[t.textOr(C,r)],V=e.reason?.status;return V&&a.push(t.textOr(`radio.error.${V}`,V)),a}dot(e){if(e.state==="succeeded"){let t=e.result?.failed;return typeof t=="number"&&t>0?"warn":"ok"}return e.state==="cancelled"?"unknown":"bad"}times(e){let{i18n:t}=this.ctx,r=e.times,C=[];return r.queue_ms&&C.push(t.t("tasks.times.queue",{value:this.duration(r.queue_ms)})),r.wake_ms&&C.push(t.t("tasks.times.wake",{value:this.duration(r.wake_ms)})),r.response_ms!==void 0&&r.response_ms!==null&&C.push(t.t("tasks.times.response",{value:this.duration(r.response_ms)})),r.radio_ms!==void 0&&r.radio_ms!==null?C.push(t.t("tasks.times.radio",{value:this.duration(r.radio_ms)})):r.radio_reason&&C.push(t.t("tasks.times.radio_missing")),r.z2m_ms!==void 0&&r.z2m_ms!==null&&C.push(t.t("tasks.times.z2m",{value:this.duration(r.z2m_ms)})),C.join(" · ")}loadError(e){return f(this.ctx,e,{unknown:null})}renderRunning(){let{i18n:e,store:t}=this.ctx,r=this.ctx.instanceId?{instance_id:this.ctx.instanceId}:{},C=this.watch(t.query("task/list",r)),a=C.data;if(!a)return this.loadError(C.error);let V=a.tasks.filter(L=>L.state==="running"),n=a.tasks.filter(L=>L.state==="waiting");return o`<div class="stack ${C.stale?"stale":""}">
            ${this.renderNotices(a)}
            ${Object.entries(a.radio).map(([L,s])=>{let d=a.tasks.find(l=>l.id===s.task_id),p=d?this.label(d):L1(e,s.type??"");return O("info",Y1,o`<strong
                            >${e.t("tasks.radio.busy",{task:p,since:s.since?e.ago(s.since):"–"})}${this.instanceName(L)?` · ${this.instanceName(L)}`:""}</strong
                        >
                        <div class="small">${e.t("tasks.radio.explain")}</div>`)})}
            <azd-card>
                <h2>${e.t("tasks.running")}</h2>
                ${V.length?o`<ul class="tasks">
                              ${V.map(L=>this.renderActive(L,a))}
                          </ul>`:o`<p class="muted empty">${e.t("tasks.none_running")}</p>`}
            </azd-card>
            ${n.length?o`<azd-card>
                          <h2>${e.t("tasks.waiting")}</h2>
                          <ul class="tasks">
                              ${n.map(L=>this.renderActive(L,a))}
                          </ul>
                      </azd-card>`:M}
            <azd-card>
                <h2>${e.t("tasks.recent")}</h2>
                ${a.recent.length?o`<ul class="recent">
                              ${a.recent.map(L=>o`<li>
                                      <span class="dot ${this.dot(L)}" aria-hidden="true"></span>
                                      <span class="grow"
                                          >${this.label(L)} · ${this.scope(L)} · ${this.stateText(L)}${this.resultText(L)?` · ${this.resultText(L)}`:""}</span
                                      >
                                      <time class="muted small" datetime=${new Date(L.finished_at??L.created_at).toISOString()}
                                          >${e.dateTime(L.finished_at??L.created_at)}</time
                                      >
                                  </li>`)}
                          </ul>`:o`<p class="muted empty">${e.t("tasks.none_recent")}</p>`}
                <p>
                    ${_(this.ctx,{view:"tasks",tasksTab:"history"},e.t("tasks.all_history"))}
                </p>
            </azd-card>
            <p class="muted small">${e.t("tasks.explain")}</p>
        </div>`}renderNotices(e){let{i18n:t,store:r}=this.ctx,C=[];return r.status.state.data?.mode==="replay"&&C.push(O("info",N,t.t("banner.replay"))),e.recovered.length&&C.push(O("warn",q,o`${e.recovered.length===1?t.t("tasks.recovered_one"):t.t("tasks.recovered",{count:e.recovered.length})}
                    <div class="small">
                        ${e.recovered.map(a=>`${this.label(a)} · ${this.scope(a)}`).join("; ")}
                    </div>`)),e.journal_error&&C.push(O("warn",q,t.t("tasks.journal_error"))),e.persistent||C.push(O("info",N,t.t("tasks.not_persistent"))),C}waitText(e,t){let{i18n:r}=this.ctx,C=e.wait;if(!C)return"";if(C.code==="radio_busy"){let a=t.tasks.find(L=>L.id===C.task_id),V=a?this.label(a):L1(r,C.type??""),n=r.t("tasks.wait.radio_busy",{task:V});return e.queue_position?`${n} · ${r.t("tasks.queue_position",{n:e.queue_position})}`:n}if(C.code==="device_asleep"){let a=typeof C.expires_at=="number"?r.dateTime(C.expires_at):"–";return r.t("tasks.wait.device_asleep",{until:a})}return r.textOr(`tasks.wait.${C.code}`,C.code)}renderActive(e,t){let{i18n:r}=this.ctx,C=e.progress,a=C&&C.total>0?Math.min(100,100*C.done/C.total):null,V=this.resultRoute(e),n=this.instanceName(e.instance_id),L=[C?r.t("tasks.progress",{done:C.done,total:C.total}):"",this.waitText(e,t),r.t("tasks.started",{time:r.dateTime(e.started_at??e.created_at)}),n??""].filter(Boolean);return o`<li>
            <div>
                <div class="title">
                    ${this.label(e)} · ${this.scope(e)}
                    <span class="impact impact-${e.impact}" title=${r.t(`impact.${e.impact}.help`)}
                        >${r.t(`impact.${e.impact}`)}</span
                    >
                </div>
                <div class="line">${L.join(" · ")}</div>
                ${a!==null?o`<progress
                              class="bar"
                              aria-label=${r.t("tasks.progress_label",{task:this.label(e)})}
                              max=${C?.total??0}
                              .value=${C?.done??0}
                          ></progress>`:M}
            </div>
            <div class="buttons">
                ${V?_(this.ctx,V,r.t(M2(e.type)?"tests.details":"tasks.open_device"),"btn secondary"):M}
                ${this.renderCancel(e)}
            </div>
        </li>`}renderCancel(e){let{i18n:t}=this.ctx;if(D(this.ctx)!=="write")return M;let r=this.cancelError.get(e.id);return o`<button
                class="btn secondary cancel"
                ?disabled=${this.cancelling.has(e.id)}
                aria-label=${t.t("tasks.cancel_label",{task:`${this.label(e)} · ${this.scope(e)}`})}
                @click=${C=>{C.detail<=1&&this.cancel(e)}}
            >
                ${t.t("tasks.cancel")}
            </button>
            ${r?o`<p class="error-box" role="alert">${r}</p>`:M}`}async cancel(e){if(!this.cancelling.has(e.id)){this.cancelling.add(e.id),this.cancelError.delete(e.id),this.requestUpdate();try{await this.ctx.platform.client.call("task/cancel",{id:e.id})}catch(t){this.cancelError.set(e.id,T(this.ctx,t))}finally{this.cancelling.delete(e.id),this.requestUpdate()}}}historyParams(){let e=X7.find(C=>C.key===X.period),t=`${X.period}|${X.type}|${X.onlyErrors}|${X.observed}|${this.ctx.instanceId??""}`;t!==this.sinceKey&&(this.sinceKey=t,this.since=Date.now()-(e?.ms??7*L3));let r={limit:G6,since:this.since};return this.ctx.instanceId&&(r.instance_id=this.ctx.instanceId),X.type&&(r.types=[X.type]),X.onlyErrors&&(r.only_errors=!0),X.observed&&(r.include_observed=!0),r}renderHistory(){let{i18n:e,store:t}=this.ctx,C=(this.watch(t.query("task/list")).data?.types??[]).map(l=>l.name),a=this.historyParams();this.pager.use(a);let V=this.watch(t.query("task/history",a)),n=V.data,L=new Set((n?.tasks??[]).map(l=>l.id)),s=[...n?.tasks??[],...this.pager.older.filter(l=>!L.has(l.id))],d=l=>{Object.assign(X,l),this.sinceKey="",this.requestUpdate()},p=(l,c,m)=>o`<button class="chip" aria-pressed=${c?"true":"false"} @click=${()=>d(m)}>${l}</button>`;return o`<div class="stack">
            ${t.status.state.data?.mode==="replay"?O("info",N,e.t("banner.replay")):M}
            <azd-card>
                <div class="filters" role="group" aria-label=${e.t("tasks.filter.label")}>
                    ${p(e.t("tasks.filter.all"),!X.type,{type:""})}
                    ${C.map(l=>p(L1(e,l),X.type===l,{type:l}))}
                    <span class="sep"></span>
                    <button
                        class="chip"
                        aria-pressed=${X.onlyErrors?"true":"false"}
                        @click=${()=>d({onlyErrors:!X.onlyErrors})}
                    >
                        ${e.t("tasks.filter.errors")}
                    </button>
                    <button
                        class="chip"
                        aria-pressed=${X.observed?"true":"false"}
                        @click=${()=>d({observed:!X.observed})}
                    >
                        ${e.t("tasks.filter.observed")}
                    </button>
                    ${X7.map(l=>p(e.t(`tasks.period.${l.key}`),X.period===l.key,{period:l.key}))}
                </div>
            </azd-card>
            <azd-card class=${V.stale?"stale":""}>
                ${n?s.length===0?o`<p class="muted empty">${e.t("tasks.history.none")}</p>`:o`<ul class="history">
                                <li class="head" aria-hidden="true">
                                    <span>${e.t("tasks.col.time")}</span><span>${e.t("tasks.col.type")}</span
                                    ><span>${e.t("tasks.col.scope")}</span><span class="num">${e.t("tasks.col.duration")}</span
                                    ><span>${e.t("tasks.col.result")}</span><span></span>
                                </li>
                                ${s.map(l=>this.renderHistoryRow(l))}
                            </ul>`:this.loadError(V.error)}
                ${this.pager.renderMore(n,e.t("tasks.more"))}
                <p class="muted small">${e.t("tasks.history.explain")}</p>
                ${n&&!n.persistent?o`<p class="muted small">${e.t("tasks.not_persistent")}</p>`:M}
            </azd-card>
        </div>`}renderHistoryRow(e){let{i18n:t}=this.ctx,r=e.finished_at??e.created_at,C=this.resultRoute(e),a=e.origin==="observed",V=a?t.t("tasks.origin.observed"):t.t("tasks.origin.azd"),n=this.instanceName(e.instance_id),L=this.resultText(e),s=this.times(e);return o`<li>
            <span><time datetime=${new Date(r).toISOString()}>${t.dateTime(r)}</time></span>
            <span><strong>${this.label(e)}</strong></span>
            <span class="wide"
                >${this.scope(e)}
                <div class="muted small">${V}${n?` · ${n}`:""}</div></span
            >
            <span class="num">${a?t.t("tasks.duration.observed"):this.duration(e.times.total_ms)}</span>
            <span class="wide"
                ><span class="result"
                    ><span class="dot ${this.dot(e)}" aria-hidden="true"></span>${this.stateText(e)}${L?` · ${L}`:""}</span
                >${s?o`<div class="muted small">${s}</div>`:M}</span
            >
            <span
                >${C?o`<a
                              class="link"
                              href=${B(C,this.ctx.platform.basePath)}
                              aria-label=${t.t("tasks.details_label",{task:`${this.label(e)} · ${this.scope(e)}`})}
                              @click=${d=>C1(this.ctx,d,C)}
                              >${t.t("tasks.details")}</a
                          >`:M}</span
            >
        </li>`}};u2.properties={...h.properties,tab:{type:String}},u2.styles=[g,f0,v`
            .stack {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            h2 {
                margin: 0 0 8px;
                font-size: 1.2rem;
                font-weight: 500;
            }
            ul.tasks {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.tasks > li {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 8px 16px;
                padding: 14px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.tasks > li:last-child {
                border-bottom: none;
            }
            .title {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            .line {
                color: var(--secondary-text-color, #616161);
                font-size: 0.9rem;
                overflow-wrap: anywhere;
            }
            .buttons {
                display: flex;
                gap: 8px;
                align-items: flex-start;
                flex-wrap: wrap;
            }
            @media (max-width: 600px) {
                ul.tasks > li {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            ul.recent {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.recent li {
                display: flex;
                gap: 10px;
                align-items: center;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.recent li:last-child {
                border-bottom: none;
            }
            ul.recent .grow {
                flex: 1;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .filters {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
            }
            .filters .sep {
                flex: 1;
            }
            button.chip {
                cursor: pointer;
                font: inherit;
                font-size: 0.85rem;
                color: var(--primary-text-color, #212121);
                min-height: 36px;
            }
            button.chip[aria-pressed="true"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                border-color: transparent;
                font-weight: 500;
            }
            ul.history {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.history li {
                display: grid;
                grid-template-columns: 150px 170px minmax(0, 1.4fr) 90px minmax(0, 1.4fr) auto;
                gap: 4px 16px;
                align-items: baseline;
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.history li.head {
                color: var(--secondary-text-color, #616161);
                font-weight: 500;
                font-size: 0.9rem;
                padding-top: 0;
            }
            ul.history .num {
                text-align: right;
                font-variant-numeric: tabular-nums;
            }
            @media (max-width: 1100px) {
                ul.history li {
                    grid-template-columns: minmax(0, 1fr) auto;
                }
                ul.history li.head {
                    display: none;
                }
                ul.history .num {
                    text-align: left;
                }
                ul.history .wide {
                    grid-column: 1 / -1;
                }
            }
            .result {
                display: inline-flex;
                gap: 8px;
                align-items: baseline;
            }
            .more {
                margin-top: 12px;
                text-align: center;
            }
            .empty {
                padding: 16px 0;
            }
        `];var e4=["nav.overview","nav.devices","nav.diagnosis","nav.map"],t4=["overview","diagnosis","device"],A2=class extends E{constructor(){super(...arguments);this.narrow=!1;this.route={view:"overview"};this.rev=0;this.i18n=null;this.link="connecting";this.instanceId=void 0;this.refreshing=!1;this.period="24h";this.store=null;this.attachedTo=null;this.navigator=null;this.scrollPositions=new Map;this.unlisten=[];this.loadingLanguage="";this.onLocation=()=>this.readLocation();this.onPeriod=e=>{this.period=e.detail};this.moreTarget=null;this.moreOpen=!1;this.onMorePop=()=>{window.removeEventListener("popstate",this.onMorePop),this.moreOpen=!1;let e=this.moreDialog();e?.open&&e.close();let t=this.moreTarget;this.moreTarget=null,t?this.navigate(t):this.renderRoot.querySelector(".bottom-nav [data-more]")?.focus()}}connectedCallback(){super.connectedCallback(),window.addEventListener(Y,this.onPeriod),this.platform&&this.attach()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod),this.detach()}willUpdate(e){e.has("platform")&&this.platform&&this.isConnected&&(this.store&&this.attachedTo!==this.platform&&this.detach(),this.store||this.attach()),this.platform&&this.platform.language!==this.loadingLanguage&&this.loadLanguage(this.platform.language)}moreDialog(){return this.renderRoot.querySelector("dialog.more")}openMore(){let e=this.moreDialog();!e||e.open||(e.showModal(),this.moreOpen=!0,history.pushState({...history.state??{},azdDialog:!0},""),window.addEventListener("popstate",this.onMorePop))}closeMore(e=null){this.moreOpen&&(this.moreTarget=e,history.state?.azdDialog?history.back():this.onMorePop())}attach(){if(this.store)return;let e=this.platform;this.attachedTo=e,this.period=o1(e.storage??void 0),this.navigator=new r3(history,()=>location.pathname,C=>e.announceLocation(C));let t=new X5(e.client,`${w7}ha.${e.userKey??""}`,e.storage);this.store=t,this.link=e.client.link;let r=()=>{this.rev+=1};this.unlisten=[...t.sources.map(C=>C.onChange(r)),e.client.onLink(C=>{this.link=C})],window.addEventListener("popstate",this.onLocation),window.addEventListener("location-changed",this.onLocation),this.unlisten.push(()=>{window.removeEventListener("popstate",this.onLocation),window.removeEventListener("location-changed",this.onLocation)}),this.readLocation(),this.unlisten.push(t.query("task/list").onChange(r)),t.start()}detach(){for(let e of this.unlisten.splice(0))e();this.store?.stop(),this.store=null,this.attachedTo=null}async loadLanguage(e){this.loadingLanguage=e;let{language:t,messages:r}=await y7(e);this.loadingLanguage===e&&(this.i18n=new J5(t,r))}readLocation(){let{route:e,known:t}=O7(location.pathname,this.platform.basePath);t||this.navigator?.replace(B(e,this.platform.basePath));let r=B(this.route,this.platform.basePath),C=this.renderRoot?.querySelector(".content");C&&this.scrollPositions.set(r,C.scrollTop),this.route=e;let a=B(e,this.platform.basePath);this.restoreScroll(a)}async restoreScroll(e){await this.updateComplete;let t=this.renderRoot.querySelector(".content");if(!t)return;let r=t.querySelector("[data-view]");r?.updateComplete&&await r.updateComplete,t.scrollTop=this.scrollPositions.get(e)??0}navigate(e){this.navigator?.go(B(e,this.platform.basePath)),this.readLocation()}up(){let e=u5(this.route);e&&this.leave(e)}leave(e){this.navigator?.up(B(e,this.platform.basePath)),this.readLocation()}async refresh(){if(!(this.refreshing||!this.store)){this.refreshing=!0;try{await this.store.refreshAll()}finally{this.refreshing=!1}}}context(){let e=this.store,t=this.i18n;if(!e||!t)return null;let r=this.renderRoot;return{platform:this.platform,store:e,i18n:t,get dialog(){return r.querySelector("azd-confirm-dialog")},instanceId:this.instanceId,navigate:C=>this.navigate(C),leave:C=>this.leave(C)}}choosePeriod_(e){this.period=e,B7(this.platform.storage,e,this)}link_(e,t){Z1(e,()=>this.navigate(t))}render(){let e=this.i18n;if(!e||!this.store)return o`<div class="loading" aria-busy="true"><azd-icon class="spin" .path=${r1}></azd-icon></div>
                <azd-confirm-dialog></azd-confirm-dialog>`;let t=this.context(),r=this.platform.basePath,C=[{route:{view:"overview"},key:"nav.overview",icon:c0},{route:{view:"devices",tab:"list"},key:"nav.devices",icon:x1},{route:{view:"diagnosis",stop:"devices"},key:"nav.diagnosis",icon:e2},{route:{view:"diagnosis",stop:"routers"},key:"nav.routers",icon:J1},{route:{view:"map"},key:"nav.map",icon:t0},{route:{view:"radio"},key:"nav.radio",icon:L0},{route:{view:"tests"},key:"nav.tests",icon:p5},{route:{view:"tasks",tasksTab:"running"},key:"nav.tasks",icon:n5},{route:{view:"events"},key:"nav.events",icon:l0}];this.platform.canWrite&&C.push({route:{view:"log"},key:"nav.log",icon:d0});let a={route:{view:"settings"},key:"nav.settings",icon:g1},V=c=>c.view==="device"?"devices":c.view==="profiles"?"diagnosis":c.view==="diagnosis"&&c.stop==="routers"?"routers":c.view,n=c=>V(c)===V(this.route)?"page":"false",L=this.store.query("task/list").state.data?.tasks.length??0,s=c=>o`<a
                href=${B(c.route,r)}
                aria-current=${n(c.route)}
                @click=${m=>this.link_(m,c.route)}
                ><azd-icon .path=${c.icon}></azd-icon>${e.t(c.key)}${c.route.view==="tasks"&&L>0?o`<span class="count" aria-label=${e.t("nav.tasks_active",{count:L})}
                              >${L}</span
                          >`:M}</a
            >`,d=u5(this.route),p=e.t(this.route.view==="diagnosis"&&this.route.stop==="routers"?"title.routers":`title.${this.route.view}`),l=this.store.status.state.data?.instances??[];return o`<div class="shell">
            <aside aria-label=${e.t("nav.label")}>
                <div class="brand"><azd-icon .path=${j3}></azd-icon>AZD</div>
                ${C.map(s)}
                <div class="spacer"></div>
                ${s(a)}
            </aside>
            <div class="main">
                <header>
                    ${this.platform.toggleHostMenu&&this.narrow?o`<button class="icon-btn" aria-label=${e.t("action.menu")} @click=${()=>this.platform.toggleHostMenu?.()}>
                                  <azd-icon .path=${r0}></azd-icon>
                              </button>`:M}
                    ${d?o`<button class="icon-btn" aria-label=${e.t("action.back")} @click=${()=>this.up()}>
                                  <azd-icon .path=${B3}></azd-icon>
                              </button>`:M}
                    <h1>${p}</h1>
                    ${this.renderTaskChip(e)}
                    ${t4.includes(this.route.view)?F7(e,this.period,c=>this.choosePeriod_(c)):M}
                    <div class="tools">
                        ${l.length>1&&["overview","devices","diagnosis","profiles","radio","map","events","tasks","tests","log"].includes(this.route.view)?o`<select
                                      class="plain"
                                      aria-label=${e.t("header.instance")}
                                      @change=${c=>{this.instanceId=c.target.value||void 0}}
                                  >
                                      <option value="" ?selected=${!this.instanceId}>${e.t("header.all_instances")}</option>
                                      ${l.map(c=>o`<option value=${c.id} ?selected=${this.instanceId===c.id}>${c.name}</option>`)}
                                  </select>`:M}
                        ${t4.includes(this.route.view)?D7(e,this.period,c=>this.choosePeriod_(c)):M}
                    </div>
                    <button
                        class="btn secondary refresh"
                        aria-label=${e.t("action.refresh")}
                        title=${e.t("action.refresh")}
                        ?disabled=${this.refreshing}
                        aria-busy=${this.refreshing?"true":"false"}
                        @click=${c=>{c.detail<=1&&this.refresh()}}
                    >
                        <azd-icon class=${this.refreshing?"spin":""} .path=${r1}></azd-icon
                        ><span class="refresh-label">${e.t("action.refresh")}</span>
                    </button>
                </header>
                <div class="content">
                    <div class="notices">${this.renderNotices(e)}</div>
                    ${t?this.renderView(t):M}
                </div>
                ${this.renderBottomNav(e,[...C,a],n,L)}
            </div>
        </div>
        <azd-confirm-dialog></azd-confirm-dialog>`}renderBottomNav(e,t,r,C){let a=this.platform.basePath,V=t.filter(d=>e4.includes(d.key)),n=t.filter(d=>!e4.includes(d.key)),L=n.some(d=>r(d.route)==="page"),s=d=>d.route.view==="tasks"&&C>0?o`<span class="count" aria-label=${e.t("nav.tasks_active",{count:C})}>${C}</span>`:M;return o`<nav class="bottom-nav" aria-label=${e.t("nav.label")}>
                ${V.map(d=>o`<a
                        href=${B(d.route,a)}
                        aria-current=${r(d.route)}
                        @click=${p=>this.link_(p,d.route)}
                        ><span class="pill"><azd-icon .path=${d.icon}></azd-icon></span
                        ><span class="label">${e.t(`${d.key}_short`)}</span></a
                    >`)}
                <button
                    type="button"
                    data-more
                    aria-haspopup="dialog"
                    aria-current=${L?"page":"false"}
                    @click=${()=>this.openMore()}
                >
                    <span class="pill"><azd-icon .path=${U3}></azd-icon></span
                    ><span class="label">${e.t("nav.more")}</span>${C>0&&n.some(d=>d.route.view==="tasks")?o`<span class="count" aria-hidden="true">${C}</span>`:M}
                </button>
            </nav>
            <dialog
                class="more"
                aria-label=${e.t("nav.more_label")}
                @cancel=${d=>{d.preventDefault(),this.closeMore()}}
                @click=${d=>{d.target===d.currentTarget&&this.closeMore()}}
            >
                <span class="grip" aria-hidden="true"></span>
                ${n.map(d=>o`<a
                        href=${B(d.route,a)}
                        aria-current=${r(d.route)}
                        @click=${p=>Z1(p,()=>this.closeMore(d.route))}
                        ><azd-icon .path=${d.icon}></azd-icon>${e.t(d.key)}${s(d)}</a
                    >`)}
            </dialog>`}renderTaskChip(e){let t=this.store?.query("task/list").state.data?.tasks??[];if(t.length===0)return M;let r=t.find(L=>L.state==="running")??t[0];if(!r)return M;let C=J7(r),a=t.length>1?` +${t.length-1}`:"",V=`${L1(e,r.type)}${C?` ${C}`:""}${a}`,n={view:"tasks",tasksTab:"running"};return o`<a
            class="task-chip"
            href=${B(n,this.platform.basePath)}
            aria-label=${e.t("header.tasks_chip",{text:V})}
            @click=${L=>this.link_(L,n)}
            ><azd-icon class=${r.state==="running"?"spin":""} .path=${r1}></azd-icon>${V}</a
        >`}renderNotices(e){let t=[];if(this.link==="disconnected"){let r=this.store?.status.state.fetchedAt;t.push(O("error",q3,o`<strong>${e.t("link.down.title")}</strong> – ${e.t("link.down.text")}
                    ${r?o`<span class="muted"> ${e.t("state.as_of",{time:e.dateTime(r)})}</span>`:M}`,{role:"alert"}))}else if(this.link==="connected"){let r=(this.store?.sources??[]).filter(C=>C.state.error&&C.state.error.code!=="disconnected");r.length&&t.push(o`<div class="banner warn" role="status">
                    <div class="grow">
                        ${e.t("refresh.failed",{sources:[...new Set(r.map(C=>e.textOr(`source.${C.name}`,e.t("source.other"))))].join(", ")})}
                    </div>
                </div>`)}return t}renderView(e){let t=this.route;return t.view==="settings"?o`<azd-settings data-view .ctx=${e} .rev=${this.rev} .section=${t.section}></azd-settings>`:t.view==="devices"?o`<azd-devices data-view .ctx=${e} .rev=${this.rev} .tab=${t.tab??"list"}></azd-devices>`:t.view==="device"?o`<azd-device
                data-view
                .ctx=${e}
                .rev=${this.rev}
                .instanceId=${t.instanceId}
                .ieee=${t.ieee}
                .tab=${t.deviceTab??"diagnosis"}
            ></azd-device>`:t.view==="diagnosis"?o`<azd-diagnosis
                data-view
                .ctx=${e}
                .rev=${this.rev}
                .route=${t}
            ></azd-diagnosis>`:t.view==="profiles"?o`<azd-profile-editor data-view .ctx=${e} .rev=${this.rev}></azd-profile-editor>`:t.view==="map"?o`<azd-network-map data-view .ctx=${e} .rev=${this.rev} .route=${t}></azd-network-map>`:t.view==="radio"?o`<azd-radio data-view .ctx=${e} .rev=${this.rev}></azd-radio>`:t.view==="tests"?o`<azd-tests data-view .ctx=${e} .rev=${this.rev} .taskId=${t.taskId??""}></azd-tests>`:t.view==="tasks"?o`<azd-tasks data-view .ctx=${e} .rev=${this.rev} .tab=${t.tasksTab??"running"}></azd-tasks>`:t.view==="events"?o`<azd-events data-view .ctx=${e} .rev=${this.rev}></azd-events>`:t.view==="log"?o`<azd-log-view data-view .ctx=${e} .rev=${this.rev}></azd-log-view>`:o`<azd-overview data-view .ctx=${e} .rev=${this.rev}></azd-overview>`}};A2.properties={platform:{attribute:!1},narrow:{type:Boolean,reflect:!0},route:{state:!0},rev:{state:!0},i18n:{state:!0},link:{state:!0},instanceId:{state:!0},refreshing:{state:!0},period:{state:!0}},A2.styles=[g,v`
            :host {
                height: 100%;
                min-height: 100%;
                background: var(--primary-background-color, #f5f7fa);
                /* Safe area: applied exactly once. HA names the insets in
                   --safe-area-inset-*; elsewhere env() holds them. */
                --azd-inset-top: var(--safe-area-inset-top, env(safe-area-inset-top, 0px));
                --azd-inset-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px));
            }
            :host([embedded]:not([inset])) {
                /* HA's panel container is padded already (azd-panel checks that). */
                --azd-inset-top: 0px;
                --azd-inset-bottom: 0px;
            }
            .shell {
                display: flex;
                height: 100%;
                min-height: 100vh;
                min-height: 100dvh;
            }
            :host([embedded]) .shell {
                /* ha-panel-custom has no height of its own, so 100% would collapse to the
                   content; the panel always fills the viewport below nothing (own header). */
                min-height: 0;
                height: calc(100vh - var(--azd-host-inset, 0px));
                height: calc(100dvh - var(--azd-host-inset, 0px));
            }
            aside {
                width: 232px;
                flex: none;
                display: flex;
                flex-direction: column;
                gap: 4px;
                padding: 16px 12px calc(16px + var(--azd-inset-bottom));
                background: var(--sidebar-background-color, var(--card-background-color, #fff));
                border-right: 1px solid var(--divider-color, #e0e0e0);
            }
            .brand {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 4px 8px 20px;
                font-size: 1.5rem;
                font-weight: 700;
                color: var(--primary-text-color, #212121);
                --azd-icon-size: 36px;
            }
            .brand azd-icon {
                color: var(--primary-color, #03a9f4);
            }
            aside a {
                display: flex;
                align-items: center;
                gap: 14px;
                min-height: 44px;
                padding: 0 12px;
                border-radius: 10px;
                color: var(--sidebar-text-color, var(--primary-text-color, #212121));
                text-decoration: none;
                font-size: 1rem;
            }
            aside a azd-icon {
                color: var(--sidebar-icon-color, var(--secondary-text-color, #616161));
            }
            aside a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
            }
            aside a[aria-current="page"] azd-icon {
                color: var(--primary-color, #03a9f4);
            }
            aside a .count {
                margin-left: auto;
                min-width: 22px;
                padding: 0 7px;
                border-radius: 11px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.8rem;
                line-height: 22px;
                text-align: center;
            }
            a.task-chip {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                min-height: 32px;
                padding: 2px 12px;
                border-radius: 16px;
                border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, var(--card-background-color, #fff));
                color: var(--primary-color, #03a9f4);
                text-decoration: none;
                font-size: 0.9rem;
                white-space: nowrap;
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
                --azd-icon-size: 16px;
            }
            aside .spacer {
                flex: 1;
            }
            .main {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                height: 100vh;
                height: 100dvh;
            }
            :host([embedded]) .main {
                height: 100%;
            }
            header {
                display: flex;
                align-items: center;
                gap: 8px;
                min-height: 64px;
                padding: calc(8px + var(--azd-inset-top)) 24px 8px;
                flex-wrap: wrap;
            }
            header h1 {
                margin: 0;
                font-size: 1.75rem;
                font-weight: 700;
                line-height: 1.2;
                flex: 1 1 auto;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            header .tools {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            select.plain {
                min-height: 40px;
                width: auto;
                max-width: 220px;
            }
            /* Period on phones: one compact select in the title line instead of the buttons. */
            select.period-select {
                display: none;
                flex: none;
                min-height: 40px;
                padding: 6px 8px 6px 12px;
                border-radius: 20px;
                color: var(--primary-color, #03a9f4);
            }
            /* Phones: bottom bar with the main views and "Mehr" (sheet with the rest). */
            .bottom-nav {
                display: none;
                flex: none;
                border-top: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, var(--primary-background-color, #fff));
                padding-bottom: var(--azd-inset-bottom);
            }
            .bottom-nav a,
            .bottom-nav button {
                flex: 1 1 0;
                min-width: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 2px;
                padding: 6px 2px 8px;
                border: 0;
                background: none;
                font: inherit;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
                text-decoration: none;
                cursor: pointer;
                position: relative;
            }
            .bottom-nav .pill {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 56px;
                height: 30px;
                border-radius: 15px;
                --azd-icon-size: 22px;
            }
            .bottom-nav .label {
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .bottom-nav [aria-current="page"] {
                color: var(--primary-color, #03a9f4);
            }
            .bottom-nav [aria-current="page"] .pill {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
            }
            .bottom-nav .count {
                position: absolute;
                top: 2px;
                left: calc(50% + 10px);
                min-width: 16px;
                padding: 0 4px;
                border-radius: 8px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.7rem;
                line-height: 16px;
            }
            dialog.more {
                position: fixed;
                inset: auto 0 calc(64px + var(--azd-inset-bottom)) 0;
                margin: 0;
                width: 100%;
                max-width: 100%;
                box-sizing: border-box;
                border: 0;
                border-radius: 20px 20px 0 0;
                padding: 10px 8px 8px;
                background: var(--card-background-color, var(--primary-background-color, #fff));
                color: var(--primary-text-color, #212121);
            }
            dialog.more::backdrop {
                background: rgba(0, 0, 0, 0.5);
            }
            dialog.more .grip {
                display: block;
                width: 36px;
                height: 4px;
                margin: 0 auto 6px;
                border-radius: 2px;
                background: var(--divider-color, #9e9e9e);
            }
            dialog.more a {
                display: flex;
                align-items: center;
                gap: 14px;
                min-height: 48px;
                padding: 0 14px;
                border-radius: 12px;
                color: var(--primary-text-color, #212121);
                text-decoration: none;
                --azd-icon-size: 22px;
            }
            dialog.more a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
            }
            dialog.more a .count {
                margin-left: auto;
                min-width: 22px;
                padding: 0 7px;
                border-radius: 11px;
                background: var(--primary-color, #03a9f4);
                color: var(--text-primary-color, #fff);
                font-size: 0.8rem;
                line-height: 22px;
                text-align: center;
            }
            .content {
                /* containing block for absolutely positioned helpers (visually-hidden), so they scroll with the content */
                position: relative;
                flex: 1;
                overflow-y: auto;
                overscroll-behavior: contain;
                padding: 0 24px calc(24px + var(--azd-inset-bottom));
            }
            .notices {
                display: flex;
                flex-direction: column;
                gap: 12px;
                margin-bottom: 16px;
            }
            .notices:empty {
                display: none;
            }
            .spin {
                animation: spin 1s linear infinite;
            }
            @keyframes spin {
                to {
                    transform: rotate(360deg);
                }
            }
            .loading {
                padding: 48px;
                text-align: center;
            }
            @media (max-width: 870px) {
                aside {
                    display: none;
                }
                .bottom-nav {
                    display: flex;
                }
                header {
                    padding-left: 8px;
                    padding-right: 8px;
                }
                /* One line: menu, back, title, period, refresh; the instance below. */
                header .refresh,
                header select.period-select {
                    order: 1;
                }
                header select.period-select {
                    display: block;
                }
                header .tools .periods {
                    display: none;
                }
                header .tools {
                    order: 2;
                    flex-basis: 100%;
                }
                header .tools:not(:has(select)) {
                    display: none;
                }
                header h1 {
                    font-size: 1.35rem;
                }
                .content {
                    padding-left: 12px;
                    padding-right: 12px;
                    padding-bottom: 24px;
                }
                a.task-chip {
                    display: none;
                }
            }
            @media (max-width: 600px) {
                .refresh {
                    padding: 6px;
                    min-width: 0;
                }
                .refresh-label {
                    display: none;
                }
            }
        `];var v2=class extends E{constructor(){super(...arguments);this.options=null;this.values={};this.problem=null;this.resolve=null;this.onPop=()=>this.finish(null,!1)}async ask(e){return await this.form(e)!==null}form(e){return this.finish(null,!0),this.options=e,this.values={...e.initial??{}},this.problem=null,new Promise(t=>{this.resolve=t,this.updateComplete.then(()=>{let r=this.renderRoot.querySelector("dialog");r&&(r.showModal(),history.pushState({...history.state??{},azdDialog:!0},""),window.addEventListener("popstate",this.onPop))})})}disconnectedCallback(){super.disconnectedCallback(),this.finish(null,!0)}finish(e,t){let r=this.resolve;if(!r)return;this.resolve=null,window.removeEventListener("popstate",this.onPop);let C=this.renderRoot?.querySelector("dialog");C?.open&&C.close(),t&&history.state?.azdDialog&&history.back(),this.options=null,r(e)}fields(){let e=this.options?.fields;return e?typeof e=="function"?e(this.values):e:[]}set(e,t){this.values={...this.values,[e]:t},this.problem=null}submit(){let e=this.options;if(!e)return;let t=new Set(this.fields().map(a=>a.key)),r=Object.fromEntries(Object.entries(this.values).filter(([a])=>t.has(a))),C=e.validate?.(r)??null;if(C){this.problem=C;return}this.finish(r,!0)}renderField(e){let t=this.values[e.key],r=e.help?o`<span class="hint">${e.help}</span>`:M;if(e.kind==="checkbox")return o`<div>
                <label class="check"
                    ><input
                        type="checkbox"
                        name=${e.key}
                        .checked=${t===!0}
                        @change=${C=>this.set(e.key,C.target.checked)}
                    />${e.label}</label
                >${r}
            </div>`;if(e.kind==="checks"){let C=Array.isArray(t)?t:[];return o`<fieldset class="checks-box">
                <legend class="small">${e.label}</legend>
                <div class="checks">
                    ${(e.options??[]).map(([a,V])=>o`<label class="check"
                            ><input
                                type="checkbox"
                                name=${e.key}
                                value=${a}
                                .checked=${C.includes(a)}
                                @change=${n=>{let L=n.target.checked;this.set(e.key,L?[...C,a]:C.filter(s=>s!==a))}}
                            />${V}</label
                        >`)}
                </div>
                ${r}
            </fieldset>`}return e.kind==="select"?o`<label class="field"
                >${e.label}
                <select
                    name=${e.key}
                    @change=${C=>this.set(e.key,C.target.value)}
                >
                    ${(e.options??[]).map(([C,a])=>o`<option value=${C} ?selected=${t===C}>${a}</option>`)}
                </select>
                ${r}</label
            >`:o`<label class="field"
            >${e.label}
            <input
                name=${e.key}
                type=${e.kind==="number"?"number":"text"}
                inputmode=${e.kind==="number"?"numeric":"text"}
                min=${e.min??M}
                max=${e.max??M}
                ?required=${e.required===!0}
                .value=${typeof t=="string"?t:""}
                @input=${C=>this.set(e.key,C.target.value)}
            />
            ${r}</label
        >`}render(){let e=this.options;return o`<dialog
            aria-labelledby="t"
            @cancel=${t=>{t.preventDefault(),this.finish(null,!0)}}
        >
            ${e?o`<form
                          method="dialog"
                          @submit=${t=>{t.preventDefault(),this.submit()}}
                      >
                          <h2 id="t">${e.title}</h2>
                          <p>${e.text}</p>
                          ${e.notes?.length?o`<ul class="notes">${e.notes.map(t=>o`<li>${t}</li>`)}</ul>`:M}
                          ${e.fields?o`<div class="fields">${this.fields().map(t=>this.renderField(t))}</div>`:M}
                          ${this.problem?o`<p class="problem error-box" role="alert">${this.problem}</p>`:M}
                          <div class="actions">
                              <button type="button" class="btn secondary" @click=${()=>this.finish(null,!0)}>${e.cancel}</button>
                              <button type="submit" class="btn ${e.danger?"danger":""}">${e.confirm}</button>
                          </div>
                      </form>`:M}
        </dialog>`}};v2.properties={options:{attribute:!1},values:{attribute:!1},problem:{attribute:!1}},v2.styles=[g,v`
            dialog {
                border: none;
                border-radius: 16px;
                padding: 24px;
                max-width: min(480px, calc(100vw - 32px));
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
            }
            dialog::backdrop {
                background: rgba(0, 0, 0, 0.4);
            }
            h2 {
                margin: 0 0 12px;
                font-size: 1.25rem;
            }
            p {
                margin: 0 0 24px;
                line-height: 1.5;
            }
            .notes {
                margin: -12px 0 16px;
                padding-left: 20px;
                line-height: 1.5;
            }
            .fields {
                display: grid;
                gap: 12px;
                margin-bottom: 20px;
            }
            fieldset.checks-box {
                border: none;
                padding: 0;
                margin: 0;
                min-width: 0;
            }
            .checks {
                display: grid;
                gap: 2px;
                max-height: 220px;
                overflow: auto;
            }
            .problem {
                margin: -8px 0 16px;
            }
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                flex-wrap: wrap;
            }
        `];var h2=class extends E{constructor(){super(...arguments);this.devices=void 0;this.selected=new Set;this.disabled=!1;this.search=""}visible(){let e=this.search.trim().toLowerCase();return(this.devices??[]).filter(t=>t.type!=="Coordinator").filter(t=>!e||[t.name,t.ieee,t.model,t.vendor,t.description].some(r=>r?.toLowerCase().includes(e))).sort((t,r)=>(t.name??t.ieee).localeCompare(r.name??r.ieee))}emit(e){this.dispatchEvent(new CustomEvent("selection-changed",{detail:e,bubbles:!0,composed:!0}))}toggle(e,t){let r=new Set(this.selected);t?r.add(e):r.delete(e),this.emit(r)}setAll(e,t){let r=new Set(this.selected);for(let C of e)t?r.add(C.ieee):r.delete(C.ieee);this.emit(r)}render(){let e=this.i18n;if(!e)return o``;if(this.devices===void 0)return o`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;let t=this.visible(),r=this.devices.filter(C=>C.type!=="Coordinator").length;return o`<div class="toolbar">
                <input
                    class="search"
                    type="search"
                    aria-label=${e.t("picker.search")}
                    placeholder=${e.t("picker.search")}
                    .value=${this.search}
                    @input=${C=>{this.search=C.target.value}}
                />
                <button class="btn secondary" type="button" ?disabled=${this.disabled||t.length===0} @click=${()=>this.setAll(t,!0)}>
                    ${e.t("picker.all")}
                </button>
                <button class="btn secondary" type="button" ?disabled=${this.disabled||t.length===0} @click=${()=>this.setAll(t,!1)}>
                    ${e.t("picker.none")}
                </button>
                <span class="muted small" role="status">${e.t("picker.count",{selected:e.number(this.selected.size),total:e.number(r)})}</span>
            </div>
            ${t.length===0?o`<p class="muted">${e.t("picker.empty")}</p>`:M}
            ${t.length?o`<ul>
                          ${t.map(C=>o`<li>
                                  <label class="check"
                                      ><input
                                          type="checkbox"
                                          .checked=${this.selected.has(C.ieee)}
                                          ?disabled=${this.disabled}
                                          @change=${a=>this.toggle(C.ieee,a.target.checked)}
                                      /><span
                                          >${C.name??C.ieee} <span class="muted small"
                                              >${[C.model,C.type?e.t(`device.type.${C.type}`):null].filter(Boolean).join(" · ")}</span
                                          ></span
                                      ></label
                                  >
                              </li>`)}
                      </ul>`:M}`}};h2.properties={i18n:{attribute:!1},devices:{attribute:!1},selected:{attribute:!1},disabled:{type:Boolean},search:{state:!0}},h2.styles=[g,v`
            .toolbar {
                margin-bottom: 8px;
            }
            ul {
                list-style: none;
                margin: 0;
                padding: 0 4px;
                max-height: 320px;
                overflow-y: auto;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
            }
            li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            label.check {
                align-items: center;
                padding: 2px 4px;
                min-width: 0;
            }
            label.check span {
                display: flex;
                flex-direction: column;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            input[type="checkbox"] {
                width: 20px;
                height: 20px;
                flex: none;
            }
        `];var s3=Array.from({length:16},(H,i)=>11+i),t1={top:34,right:8,bottom:52,left:44},U6=0,g2=class extends E{constructor(){super(...arguments);this.series=[];this.channel=null;this.wifi=[];this.label="";this.height=260;this.compact=!1;this.width=0;this.observer=null;this.uid=`azd-energy-${U6++}`}connectedCallback(){super.connectedCallback(),typeof ResizeObserver<"u"?(this.observer=new ResizeObserver(e=>{let t=Math.round(e[0]?.contentRect.width??0);t>0&&Math.abs(t-this.width)>1&&requestAnimationFrame(()=>this.width=t)}),this.observer.observe(this)):this.width=600}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null}shouldUpdate(e){return!!this.i18n&&super.shouldUpdate(e)}render(){let{i18n:e}=this;if(this.width===0)return o`<div class="pending"></div>`;let t=Math.max(240,this.width),r=this.height,C=t-t1.left-t1.right,a=r-t1.top-t1.bottom,V=C/s3.length,n=Math.max(1,this.series.length),L=Math.max(2,V*.72/n),s=A=>t1.top+a-Math.min(100,Math.max(0,A))/100*a,d=A=>t1.left+(A-11)*V,p=!this.compact&&L>=14,l=[];for(let A of s3){let y=A===this.channel;this.series.forEach((k,Z)=>{let Q=k.values[String(A)],b=d(A)+(V-L*n)/2+Z*L;if(Q==null){Z===0&&l.push(S`<text x=${d(A)+V/2} y=${t1.top+a-4} text-anchor="middle"
                            >–</text>`);return}let F=s(Q);l.push(S`<rect class="s${Z} ${y&&Z===0?"own":""}" x=${b} y=${F}
                    width=${L-1} height=${t1.top+a-F} rx="2"></rect>`),y&&Z===0&&l.push(S`<rect class="frame" x=${b-1} y=${F-1} width=${L+1}
                        height=${t1.top+a-F+1} rx="2"></rect>`),p&&l.push(S`<text class="value" x=${b+L/2} y=${F-3} text-anchor="middle"
                        >${Math.round(Q)}</text>`)}),y&&l.push(S`<text class="own" x=${d(A)+V/2} y=${t1.top-20} text-anchor="middle"
                    >${e.t("radio.chart.own_short")}</text>`)}let c=[0,25,50,75,100],m=t1.top+a,u=m+26;return o`<svg
                width=${t}
                height=${r}
                role="img"
                aria-label=${this.label}
            >
                <defs>
                    <pattern id=${`${this.uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <line class="hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                    </pattern>
                </defs>
                <g class="grid">
                    ${c.map(A=>S`<line x1=${t1.left} x2=${t-t1.right} y1=${s(A)} y2=${s(A)}></line>
                            <text x=${t1.left-6} y=${s(A)+4} text-anchor="end">${A} %</text>`)}
                </g>
                ${l}
                ${s3.map(A=>S`<text class=${A===this.channel?"own":""} x=${d(A)+V/2} y=${m+16}
                        text-anchor="middle">${V>=16||A%5===0||A===this.channel?A:""}</text>`)}
                ${this.wifi.length?S`<g class="wifi">
                              <text x=${t1.left-6} y=${u+12} text-anchor="end">${e.t("radio.chart.wifi_short")}</text>
                              ${this.wifi.map(A=>{let y=Math.min(...A.channels),k=Math.max(...A.channels),Z=d(y)+2,Q=d(k)+V-2-Z;return S`<rect x=${Z} y=${u} width=${Q} height="16" rx="3" fill=${`url(#${this.uid}-hatch)`}></rect>
                                      <text x=${Z+Q/2} y=${u+12} text-anchor="middle"
                                          >${e.t("radio.chart.wifi_channel",{n:A.wifi})}</text>`})}
                          </g>`:M}
            </svg>
            <div class="legend">
                ${this.channel!==null?o`<span><i class="swatch own"></i>${e.t("radio.chart.own",{channel:this.channel})}</span>`:M}
                ${this.series.map((A,y)=>o`<span><i class="swatch s${y}"></i>${A.label}</span>`)}
                ${this.wifi.length?o`<span><i class="swatch wifi"></i>${e.t("radio.chart.wifi")}</span>`:M}
            </div>
            ${this.compact?M:this.renderTable()}`}renderTable(){let{i18n:e}=this,t=r=>r==null?e.t("radio.not_measured"):e.withUnit(r,"unit.percent");return o`<details>
            <summary>${e.t("radio.chart.table")}</summary>
            <table>
                <thead>
                    <tr>
                        <th scope="col">${e.t("radio.channel")}</th>
                        ${this.series.map(r=>o`<th scope="col">${r.label}</th>`)}
                    </tr>
                </thead>
                <tbody>
                    ${s3.map(r=>o`<tr>
                            <th scope="row">${r}${r===this.channel?` (${e.t("radio.chart.own_short")})`:""}</th>
                            ${this.series.map(C=>o`<td>${t(C.values[String(r)])}</td>`)}
                        </tr>`)}
                </tbody>
            </table>
        </details>`}};g2.properties={series:{attribute:!1},channel:{attribute:!1},wifi:{attribute:!1},i18n:{attribute:!1},label:{type:String},height:{type:Number},compact:{type:Boolean},width:{state:!0}},g2.styles=v`
        :host {
            display: block;
            contain: inline-size;
            min-width: 0;
            --azd-energy: #4a90c2;
            --azd-energy-own: #0b5f97;
            --azd-energy-compare: #9e9e9e;
            color: var(--primary-text-color, #212121);
        }
        svg {
            display: block;
            overflow: visible;
        }
        .grid line {
            stroke: var(--divider-color, #e0e0e0);
        }
        text {
            fill: var(--secondary-text-color, #616161);
            font-size: 11px;
        }
        text.value {
            fill: var(--primary-text-color, #212121);
            font-size: 10px;
        }
        text.own {
            fill: var(--primary-text-color, #212121);
            font-weight: 600;
        }
        .s0 {
            fill: var(--azd-energy);
        }
        .s0.own {
            fill: var(--azd-energy-own);
        }
        .s1 {
            fill: var(--azd-energy-compare);
        }
        .frame {
            fill: none;
            stroke: var(--primary-text-color, #212121);
            stroke-width: 2;
        }
        .wifi rect {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 0.5;
        }
        .hatch-line {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
            opacity: 0.5;
        }
        .legend {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 16px;
            margin-top: 6px;
            font-size: 0.85rem;
            color: var(--secondary-text-color, #616161);
        }
        .legend span {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .swatch {
            display: inline-block;
            width: 14px;
            height: 10px;
            border-radius: 2px;
        }
        .swatch.own {
            background: var(--azd-energy-own);
            outline: 2px solid var(--primary-text-color, #212121);
            outline-offset: -1px;
        }
        .swatch.s0 {
            background: var(--azd-energy);
        }
        .swatch.s1 {
            background: var(--azd-energy-compare);
        }
        .swatch.wifi {
            background: repeating-linear-gradient(
                45deg,
                transparent 0 3px,
                var(--secondary-text-color, #616161) 3px 4px
            );
            opacity: 0.6;
        }
        details {
            margin-top: 8px;
            font-size: 0.85rem;
        }
        summary {
            cursor: pointer;
            color: var(--primary-color, #03a9f4);
        }
        table {
            border-collapse: collapse;
            margin-top: 6px;
        }
        th,
        td {
            padding: 2px 10px 2px 0;
            text-align: right;
            font-variant-numeric: tabular-nums;
        }
        th:first-child,
        td:first-child {
            text-align: left;
        }
        .pending {
            min-height: 160px;
        }
    `;var r4={coordinator:-700,router:-600,end_device:0,unknown:0},K6=-30,b0=150,C4={coordinator:16,router:14,end_device:9,unknown:9},i4=115,j6=.7,Y6=.04,X6=.09,J6=150,e8=34,t8=.05,r8=90,C8=.02,x5=class{constructor(i,e,t){this.index=new Map;this.alpha=0;this.alphaTarget=0;this.ticks=0;this.unfold=!1;let r=[...i].sort((s,d)=>s.id<d.id?-1:s.id>d.id?1:0),C=r.length;this.decay=1-.001**(1/(C>600?130:240)),this.ids=r.map(s=>s.id),this.x=new Float64Array(C),this.y=new Float64Array(C),this.vx=new Float64Array(C),this.vy=new Float64Array(C),this.fixed=new Uint8Array(C),this.charge=new Float64Array(C),this.radius=new Float64Array(C),this.gravity=new Float64Array(C),this.hub=new Uint8Array(C),r.forEach((s,d)=>{this.index.set(s.id,d),this.x[d]=s.x,this.y[d]=s.y,this.fixed[d]=s.fixed?1:0,this.charge[d]=r4[s.role]??r4.unknown,this.radius[d]=C4[s.role]??C4.unknown,this.hub[d]=S0(s.role)?0:1});let{kept:a,count:V,hubCount:n}=i8(e,this.index,r);this.links=a.map(({a:s,b:d,distance:p,strength:l,hub:c})=>{let m=V[s]??1,u=V[d]??1,A=c?Math.sqrt(Math.min(n[s]??1,n[d]??1)):1;return{a:s,b:d,distance:p,strength:l/A,bias:m/(m+u)}});for(let s=0;s<C;s++)this.gravity[s]=(V[s]??0)>0?Y6:X6;let L=t??a8(this.x,this.y);this.cx=L.x,this.cy=L.y}get size(){return this.ids.length}get running(){return this.alphaTarget>0||this.alpha>=.001}has(i){return this.index.has(i)}position(i){let e=this.index.get(i);return e===void 0?void 0:{x:this.x[e]??0,y:this.y[e]??0}}isFixed(i){let e=this.index.get(i);return e!==void 0&&this.fixed[e]===1}setFixed(i,e){let t=this.index.get(i);t!==void 0&&(this.fixed[t]=e?1:0,this.vx[t]=0,this.vy[t]=0)}place(i,e,t){let r=this.index.get(i);r!==void 0&&(this.x[r]=e,this.y[r]=t,this.vx[r]=0,this.vy[r]=0)}start(i=1){this.alpha=Math.max(this.alpha,i),this.ticks=0,this.unfold=i>=.9}continueFrom(i){this.alpha=i.alpha,this.ticks=i.ticks,this.unfold=i.unfold}stop(){this.alpha=0,this.alphaTarget=0,this.vx.fill(0),this.vy.fill(0)}settle(i=960){let e=0;for(;this.running&&e<i;)this.tick(),e+=1;return e}tick(){if(!this.running)return;this.alpha+=(this.alphaTarget-this.alpha)*this.decay,this.ticks+=1;let i=this.alpha,e=this.unfold?Math.min(1,t8+this.ticks/r8):1;this.applyLinks(i),this.applyCharge(i*e),this.applyGravity(i),e>=1&&this.applyCollisions();let t=0,r=this.size;for(let C=0;C<r;C++){if(this.fixed[C]){this.vx[C]=0,this.vy[C]=0;continue}let a=(this.vx[C]??0)*.62,V=(this.vy[C]??0)*.62;this.vx[C]=a,this.vy[C]=V,this.x[C]=(this.x[C]??0)+a,this.y[C]=(this.y[C]??0)+V,t=Math.max(t,Math.abs(a),Math.abs(V))}this.alphaTarget===0&&(this.alpha<.001||this.alpha<.05&&t<C8)&&this.stop()}applyLinks(i){let{x:e,y:t,vx:r,vy:C}=this;for(let a of this.links){let{a:V,b:n}=a,L=(e[n]??0)+(r[n]??0)-(e[V]??0)-(r[V]??0),s=(t[n]??0)+(C[n]??0)-(t[V]??0)-(C[V]??0);L===0&&s===0&&(L=P1(V,n),s=P1(n,V));let d=Math.sqrt(L*L+s*s),p=(d-a.distance)/d*i*a.strength;L*=p,s*=p;let l=this.fixed[V]?1:this.fixed[n]?0:a.bias;r[n]=(r[n]??0)-L*l,C[n]=(C[n]??0)-s*l,r[V]=(r[V]??0)+L*(1-l),C[V]=(C[V]??0)+s*(1-l)}}applyGravity(i){let e=this.size;for(let t=0;t<e;t++){if(this.fixed[t])continue;let r=(this.gravity[t]??0)*i;this.vx[t]=(this.vx[t]??0)+(this.cx-(this.x[t]??0))*r,this.vy[t]=(this.vy[t]??0)+(this.cy-(this.y[t]??0))*r}}applyCharge(i){let e=this.size,t=[];for(let C=0;C<e;C++)this.hub[C]&&t.push(C);let r=this.buildTree(t,this.charge);for(let C of t){if(this.fixed[C])continue;let[a,V]=this.pushOn(C,r,this.charge,49e4);this.vx[C]=(this.vx[C]??0)+a*i,this.vy[C]=(this.vy[C]??0)+V*i}this.applyNearCharge(i)}applyNearCharge(i){let e=b0*b0,t=K6*i,r=b0,C=a4(this.x,this.y,r);for(let a=0;a<this.size;a++){let V=Math.floor((this.x[a]??0)/r),n=Math.floor((this.y[a]??0)/r);for(let L=-1;L<=1;L++)for(let s=-1;s<=1;s++){let d=C.get(y0(V+L,n+s));if(d)for(let p of d)p>a&&this.nearChargePair(a,p,t,e)}}}nearChargePair(i,e,t,r){if(this.fixed[i]&&this.fixed[e])return;let C=this.x[i]??0,a=this.y[i]??0,V=(this.x[e]??0)-C,n=(this.y[e]??0)-a;V===0&&n===0&&(V=P1(i,e),n=P1(e,i));let L=V*V+n*n;if(L>=r)return;L<1&&(L=Math.sqrt(1*L));let s=V*t/L,d=n*t/L;this.fixed[i]||(this.vx[i]=(this.vx[i]??0)+s,this.vy[i]=(this.vy[i]??0)+d),this.fixed[e]||(this.vx[e]=(this.vx[e]??0)-s,this.vy[e]=(this.vy[e]??0)-d)}pushOn(i,e,t,r){if(!e)return[0,0];let C=this.x[i]??0,a=this.y[i]??0,V=0,n=0,L=[e];for(;L.length;){let s=L.pop();if(s.charge===0)continue;let d=Math.max(s.x0-C,0,C-s.x0-s.size),p=Math.max(s.y0-a,0,a-s.y0-s.size);if(d*d+p*p>=r)continue;let l=s.cx-C,c=s.cy-a,m=l*l+c*c;if(s.children){if(s.size*s.size/.81<m){m<r&&(m<1&&(m=Math.sqrt(1*m)),V+=l*s.charge/m,n+=c*s.charge/m);continue}for(let u of s.children)u&&L.push(u);continue}for(let u of s.points){if(u===i||(l=(this.x[u]??0)-C,c=(this.y[u]??0)-a,l===0&&c===0&&(l=P1(i,u),c=P1(u,i)),m=l*l+c*c,m>=r))continue;m<1&&(m=Math.sqrt(1*m));let A=t[u]??0;V+=l*A/m,n+=c*A/m}}return[V,n]}buildTree(i,e){if(i.length===0)return null;let t=Number.POSITIVE_INFINITY,r=Number.POSITIVE_INFINITY,C=Number.NEGATIVE_INFINITY,a=Number.NEGATIVE_INFINITY;for(let L of i){let s=this.x[L]??0,d=this.y[L]??0;s<t&&(t=s),d<r&&(r=d),s>C&&(C=s),d>a&&(a=d)}let V=Math.max(C-t,a-r,1)*1.0001,n=Z0(t,r,V);for(let L of i)this.insert(n,L,0);return this.accumulate(n,e),n}insert(i,e,t){let r=i,C=t;for(;;){if(!r.children){if(r.points.length===0||C>=32){r.points.push(e);return}let p=r.points[0];if(this.x[p]===this.x[e]&&this.y[p]===this.y[e]){r.points.push(e);return}let l=r.points;r.points=[],r.children=[null,null,null,null];for(let c of l)this.insertChild(r,c,C)}let a=r.size/2,V=(this.x[e]??0)>=r.x0+a?1:0,n=(this.y[e]??0)>=r.y0+a?1:0,L=V+2*n,s=r.children,d=s[L]??null;d||(d=Z0(r.x0+V*a,r.y0+n*a,a),s[L]=d),r=d,C+=1}}insertChild(i,e,t){let r=i.size/2,C=(this.x[e]??0)>=i.x0+r?1:0,a=(this.y[e]??0)>=i.y0+r?1:0,V=C+2*a,n=i.children,L=n[V]??null;L||(L=Z0(i.x0+C*r,i.y0+a*r,r),n[V]=L),this.insert(L,e,t+1)}accumulate(i,e){let t=0,r=0,C=0,a=0;if(i.children)for(let V of i.children){if(!V)continue;this.accumulate(V,e);let n=Math.abs(V.charge);t+=V.charge,r+=n,C+=V.cx*n,a+=V.cy*n}else for(let V of i.points){let n=e[V]??0,L=Math.abs(n);t+=n,r+=L,C+=(this.x[V]??0)*L,a+=(this.y[V]??0)*L}i.charge=t,i.cx=r?C/r:i.x0+i.size/2,i.cy=r?a/r:i.y0+i.size/2}applyCollisions(){let i=this.size,e=new Float64Array(i),t=new Float64Array(i);for(let a=0;a<i;a++)e[a]=(this.x[a]??0)+(this.vx[a]??0),t[a]=(this.y[a]??0)+(this.vy[a]??0);let r=i4,C=a4(e,t,r);for(let a=0;a<i;a++){let V=Math.floor((e[a]??0)/r),n=Math.floor((t[a]??0)/r);for(let L=-1;L<=1;L++)for(let s=-1;s<=1;s++){let d=C.get(y0(V+L,n+s));if(d)for(let p of d)p>a&&this.collidePair(a,p,e,t)}}}collidePair(i,e,t,r){if(this.fixed[i]&&this.fixed[e])return;let C=this.hub[i]&&this.hub[e]?i4:(this.radius[i]??0)+(this.radius[e]??0),a=(t[i]??0)-(t[e]??0),V=(r[i]??0)-(r[e]??0),n=a*a+V*V;if(n>=C*C)return;n===0&&(a=P1(i,e),V=P1(e,i),n=a*a+V*V);let L=Math.sqrt(n),s=(C-L)/L*j6;a*=s,V*=s;let d=this.radius[i]??1,p=this.radius[e]??1,l=this.fixed[i]?0:this.fixed[e]?1:p*p/(d*d+p*p);this.vx[i]=(this.vx[i]??0)+a*l,this.vy[i]=(this.vy[i]??0)+V*l,this.vx[e]=(this.vx[e]??0)-a*(1-l),this.vy[e]=(this.vy[e]??0)-V*(1-l)}};function a4(H,i,e){let t=new Map;for(let r=0;r<H.length;r++){let C=y0(Math.floor((H[r]??0)/e),Math.floor((i[r]??0)/e)),a=t.get(C);a?a.push(r):t.set(C,[r])}return t}function i8(H,i,e){let t=new Float64Array(e.length),r=new Float64Array(e.length),C=new Set,a=[];for(let V of H){let n=i.get(V.a),L=i.get(V.b);if(n===void 0||L===void 0||n===L)continue;let s=n<L?`${n}|${L}`:`${L}|${n}`;if(C.has(s))continue;C.add(s);let d=!S0(e[n]?.role)&&!S0(e[L]?.role);a.push({a:n,b:L,distance:V.distance,strength:V.strength,hub:d}),t[n]=(t[n]??0)+1,t[L]=(t[L]??0)+1,d&&(r[n]=(r[n]??0)+1,r[L]=(r[L]??0)+1)}return a.sort((V,n)=>V.a-n.a||V.b-n.b),{kept:a,count:t,hubCount:r}}function a8(H,i){let e=H.length,t=0,r=0;for(let C=0;C<e;C++)t+=H[C]??0,r+=i[C]??0;return{x:e?t/e:0,y:e?r/e:0}}function S0(H){return H==="end_device"||H==="unknown"}function Z0(H,i,e){return{x0:H,y0:i,size:e,children:null,points:[],charge:0,cx:0,cy:0}}function y0(H,i){return(H+1048576)*2097152+(i+1048576)}function P1(H,i){return((H*7919+i*104729)%1e3/1e3-.5)*1e-6||1e-7}function H4(H,i){let e=new Map(H.map(a=>[a.ieee,a.role])),t=H.find(a=>a.role==="coordinator")?.ieee,r=new Map,C=(a,V,n)=>{if(a===V||!e.has(a)||!e.has(V)||n<=0)return;let L=a<V?`${a}|${V}`:`${V}|${a}`,d=e.get(a)==="end_device"||e.get(V)==="end_device"?e8:J6,p=r.get(L);(!p||p.strength<n)&&r.set(L,{a,b:V,distance:d,strength:n})};for(let a of i)C(a.a,a.b,H8(a));for(let a of H){if(a.role!=="end_device")continue;let V=a.parent?.value,n=V==="coordinator"?t:V;n&&C(a.ieee,n,.9)}return[...r.values()]}function H8(H){return H.kind==="observed"?1:H.kind==="possible"?H.measured?H.weak?.5:.7:.4:H.kind==="historical"?.04:.02}function V4(H,i,e){let t=new Map,r=(V,n)=>{let L=t.get(V);L?L.push(n):t.set(V,[n])};for(let V of H)r(V.a,V.b),r(V.b,V.a);let C=new Set([i]),a=[i];for(let V=0;V<e;V++){let n=[];for(let L of a)for(let s of t.get(L)??[])C.has(s)||(C.add(s),n.push(s));a=n}return C}var w0={role:"",category:"",router:"",signal:"",area:""},V8=.08,o8=6,n8=1.6,L8=6.6,s8=15;function o4(H){return Math.min(o8,Math.max(V8,H))}function M8(H,i){let e=i.trim().toLowerCase();return e?[H.name,H.manufacturer,H.model,H.ieee].some(t=>t?.toLowerCase().includes(e)):!1}function k0(H,i){let e={coordinator:0,router:1,end_device:2,unknown:3};return H.filter(t=>M8(t,i)).sort((t,r)=>e[t.role]-e[r.role]||(t.name??t.ieee).localeCompare(r.name??r.ieee))}function n4(H,i,e,t){if(i.role&&H.role!==i.role||i.category&&e.get(H.ieee)!==i.category||i.area&&H.area!==i.area||i.router&&!(H.ieee===i.router||H.parent?.value===i.router)&&!H.path?.nodes.includes(i.router))return!1;if(i.signal){let r=t.get(H.ieee)??[];if(i.signal==="weak"&&!r.some(C=>C.weak)||i.signal==="unmeasured"&&!r.some(C=>!C.measured))return!1}return!0}function L4(H){let i=new Map;for(let e of H)for(let t of[e.a,e.b]){let r=i.get(t);r?r.push(e):i.set(t,[e])}return i}function s4(H){let i=new Map;for(let t of H)i.set(t.kind,(i.get(t.kind)??0)+1);return["observed","possible","historical","unknown"].filter(t=>(i.get(t)??0)>0).map(t=>({kind:t,count:i.get(t)??0}))}function M4(H){let i=0,e=0;for(let t of H)t.weak&&(i+=1),!t.measured&&t.kind==="possible"&&(e+=1);return{weak:i,unmeasured:e}}function d4(H){let i=new Set,e=H?.path;if(!e)return i;for(let t=0;t+1<e.nodes.length;t++){let r=e.nodes[t],C=e.nodes[t+1];e.gap&&e.gap.after===r&&e.gap.before===C||i.add(r<C?`${r}|${C}`:`${C}|${r}`)}return i}function l4(H,i,e,t=40,r=t){if(H.length===0||i<=0||e<=0)return{k:1,x:i/2,y:e/2};let C=Number.POSITIVE_INFINITY,a=Number.POSITIVE_INFINITY,V=Number.NEGATIVE_INFINITY,n=Number.NEGATIVE_INFINITY;for(let p of H)C=Math.min(C,p.x),a=Math.min(a,p.y),V=Math.max(V,p.x),n=Math.max(n,p.y);let L=Math.max(1,V-C),s=Math.max(1,n-a),d=o4(Math.min((i-2*r)/L,(e-2*t)/s,2));return{k:d,x:i/2-(C+V)/2*d,y:e/2-(a+n)/2*d}}function _0(H,i,e,t=1.2){return{k:t,x:i/2-H.x*t,y:e/2-H.y*t}}function M3(H,i,e,t){let r=o4(H.k*i),C=r/H.k;return{k:r,x:e-(e-H.x)*C,y:t-(t-H.y)*C}}function c4(H,i,e,t){let r=s=>s.ieee===e?0:t.has(s.ieee)?1:s.role==="coordinator"?2:s.role==="router"?3:4,C=H.filter(s=>s.role!=="end_device"||s.ieee===e||t.has(s.ieee)||i.k>=n8).sort((s,d)=>r(s)-r(d)||s.ieee.localeCompare(d.ieee)),a=[],V=64,n=new Map,L=new Set;for(let s of C){let p=O0(s).length*L8,l=s.x*i.k+i.x-p/2,c=s.y*i.k+i.y+12,m=[l,c,l+p,c+s8],u=[];for(let y=Math.floor(m[0]/V);y<=Math.floor(m[2]/V);y++)for(let k=Math.floor(m[1]/V);k<=Math.floor(m[3]/V);k++)u.push(`${y},${k}`);if(!(u.some(y=>(n.get(y)??[]).some(k=>{let Z=a[k];return m[0]<Z[2]&&m[2]>Z[0]&&m[1]<Z[3]&&m[3]>Z[1]}))&&r(s)>1)){a.push(m);for(let y of u){let k=n.get(y);k?k.push(a.length-1):n.set(y,[a.length-1])}L.add(s.ieee)}}return L}function O0(H){let i=H.name??H.ieee;return i.length>28?`${i.slice(0,27)}…`:i}function T0(H,i){let e=H?.next_scan_at;return e?Math.max(0,e-i):0}function p4(H){return[...new Set(H.map(i=>i.area).filter(i=>!!i))].sort((i,e)=>i.localeCompare(e))}var l8=600,c8=4,p8=14,m8=40,u8=1e3/60,A8=2,d3=.3,v8=.5,x2=class extends E{constructor(){super(...arguments);this.nodes=[];this.edges=[];this.selected=null;this.highlight=new Set;this.dimmed=null;this.excluded=null;this.hits=new Set;this.badges=new Map;this.movable=!1;this.label="";this.describeNode=e=>e.name??e.ieee;this.describeEdge=null;this.focusId=null;this.transform={k:1,x:0,y:0};this.width=0;this.height=0;this.fitted=!1;this.observer=null;this.pointers=new Map;this.drag=null;this.pinch=null;this.heldFrom=new Map;this.main=null;this.view=null;this.links=[];this.consumed=new Map;this.restless=new Set;this.held=null;this.dropped=new Set;this.frame=null;this.timer=null;this.painted=null;this.heldWasFixed=!1;this.viewLinks=[];this.excludedKey="";this.lastStep=0;this.autoFit=!1}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>this.measure()),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null,this.pointers.clear(),this.drag=null,this.held&&this.release(!0),this.stopLoop()}measure(){let e=this.getBoundingClientRect();this.width=e.width,this.height=e.height,!this.fitted&&this.width>0&&this.height>0&&this.nodes.length>0&&this.autoFitNow()}willUpdate(e){(e.has("nodes")||e.has("edges"))&&this.syncMain();let t=this.excluded?.size?[...this.excluded].sort().join(","):"",r=t!==this.excludedKey;this.excludedKey=t,(r||e.has("nodes")||e.has("edges"))&&this.syncView(r)}updated(e){e.has("nodes")&&!this.fitted&&this.width>0&&this.height>0&&this.nodes.length>0&&this.autoFitNow(),(e.has("excluded")||e.has("nodes")||e.has("edges"))&&this.paint(null),(this.main?.running||this.view?.running)&&this.startLoop()}get settling(){return!!(this.main?.running||this.view?.running)}syncMain(){let e=this.main;this.links=H4(this.nodes,this.edges);let t=new Set(this.nodes.map(n=>n.ieee));for(let n of[...this.consumed.keys()])t.has(n)||this.consumed.delete(n);let r=[],C=!1,a=!1;for(let n of this.nodes){let L=`${n.x},${n.y},${n.pinned},${n.settled},${n.zone}`,s=this.consumed.get(n.ieee)===L&&!!e?.has(n.ieee);this.consumed.set(n.ieee,L);let d=s&&e?.position(n.ieee)||{x:n.x,y:n.y};n.pinned&&this.dropped.delete(n.ieee);let p;n.ieee===this.held||this.dropped.has(n.ieee)||n.pinned||n.zone!=="map"?p=!0:s?p=!(e?.running&&!e.isFixed(n.ieee)):p=n.settled,p||(C=!0,a||=!s,this.restless.add(n.ieee)),r.push({id:n.ieee,role:n.role,x:d.x,y:d.y,fixed:p})}let V=new x5(r,this.links,this.centre());C&&(a||!e?.running?V.start(1):V.continueFrom(e),this.held&&(V.alphaTarget=d3)),this.main=V}syncView(e){let t=this.excluded;if(!t||t.size===0){this.view=null;return}let r=this.main;if(!r)return;let C=this.view,a=this.nodes.filter(s=>!t.has(s.ieee)),V=s=>s.ieee===this.held||this.dropped.has(s.ieee)||s.pinned||s.zone!=="map";if(!e&&C&&C.size===a.length&&a.every(s=>C.has(s.ieee))){for(let s of a)V(s)&&!C.isFixed(s.ieee)&&C.setFixed(s.ieee,!0);return}let n=a.map(s=>{let d=!e&&C?.position(s.ieee)||r.position(s.ieee)||{x:s.x,y:s.y};return{id:s.ieee,role:s.role,x:d.x,y:d.y,fixed:V(s)}}),L=new Set(a.map(s=>s.ieee));this.viewLinks=this.links.filter(s=>L.has(s.a)&&L.has(s.b)),this.view=new x5(n,this.viewLinks,this.centre()),e||!C?.running?this.view.start(v8):this.view.continueFrom(C)}centre(){let e=this.nodes.find(t=>t.role==="coordinator");return e?this.main?.position(e.ieee)??{x:e.x,y:e.y}:void 0}reducedMotion(){return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1}startLoop(){this.frame!==null||this.timer!==null||!this.isConnected||(this.toggleAttribute("data-settling",!0),this.frame=requestAnimationFrame(()=>this.step()))}stopLoop(){this.frame!==null&&cancelAnimationFrame(this.frame),this.timer!==null&&clearTimeout(this.timer),this.frame=null,this.timer=null,this.toggleAttribute("data-settling",!1)}step(){this.frame=null,this.timer=null;let e=performance.now(),t=this.lastStep?Math.min(6,Math.max(1,(e-this.lastStep)/u8)):1;this.lastStep=e;let r=this.runLayouts(t);this.main&&!this.main.running&&this.restless.size&&this.rest();let C=!!(this.main?.running||this.view?.running),a=this.autoFit?this.fitTarget(!1)??this.transform:this.transform;if(C&&r||this.paint(a),C){r?this.timer=setTimeout(()=>this.step(),0):this.frame=requestAnimationFrame(()=>this.step());return}this.settled(a)}runLayouts(e){let t=this.reducedMotion(),r=!1;for(let C of[this.main,this.view]){if(!C?.running||t&&C.alphaTarget>0)continue;let a=(t||C.size>600)&&C.alphaTarget===0;r||=a;let V=performance.now(),n=a?m8:Math.min(50,p8*e),L=a?Number.POSITIVE_INFINITY:Math.ceil(c8*e),s=0;do C.tick(),s+=1;while(C.running&&s<L&&performance.now()-V<n)}return r}settled(e){e!==this.transform&&(this.transform=e),this.painted=null,this.autoFit=!1,this.lastStep=0,this.requestUpdate(),this.toggleAttribute("data-settling",!1)}paint(e){let t=this.renderRoot,r=t.querySelector("g.viewport");if(!r)return;e&&(r.setAttribute("transform",`translate(${e.x} ${e.y}) scale(${e.k})`),this.painted=e===this.transform?null:e);let C=n=>n?this.active()?.position(n)??null:null,a=(n,L,s)=>{n.getAttribute(L)!==s&&n.setAttribute(L,s)};for(let n of t.querySelectorAll("g.node")){let L=C(n.dataset.ieee??null);L&&a(n,"transform",`translate(${L.x} ${L.y})`)}for(let n of t.querySelectorAll("line[data-a]")){let L=C(n.getAttribute("data-a")),s=C(n.getAttribute("data-b"));!L||!s||(a(n,"x1",String(L.x)),a(n,"y1",String(L.y)),a(n,"x2",String(s.x)),a(n,"y2",String(s.y)))}let V=e??this.painted??this.transform;for(let n of t.querySelectorAll("g.labels text")){let L=C(n.getAttribute("data-ieee"));L&&(a(n,"x",String(L.x*V.k+V.x)),a(n,"y",String(L.y*V.k+V.y+24)))}}rest(){let e=this.main;if(!e)return;let t=[];for(let r of[...this.restless].sort()){let C=e.position(r);if(!C||e.isFixed(r))continue;let a=Math.round(C.x*10)/10,V=Math.round(C.y*10)/10;e.place(r,a,V),e.setFixed(r,!0),t.push({ieee:r,x:a,y:V})}this.restless.clear(),t.length&&this.emit("layout-settle",{positions:t})}active(){return this.view??this.main}shown(){let e=this.excluded;return e?.size?this.nodes.filter(t=>!e.has(t.ieee)):this.nodes}autoFitNow(){this.fitNow(!1),this.autoFit=!0}follow(){this.autoFitNow()}takeOver(){this.painted&&(this.transform=this.painted),this.painted=null,this.autoFit=!1}fit(e=!1){this.takeOver(),this.fitNow(e)}fitNow(e){let t=this.fitTarget(e);t&&(this.fitted=!0,this.transform=t)}fitTarget(e){if(this.width<=0||this.height<=0)return null;let t=this.shown();if(!e&&this.width<l8){let r=t.find(C=>C.ieee===this.selected)??t.find(C=>C.role==="coordinator");if(r)return _0(this.pos(r),this.width,this.height)}return l4(t.map(r=>this.pos(r)),this.width,this.height,40,Math.min(90,this.width/6))}reveal(e){let t=this.nodes.find(V=>V.ieee===e);if(!t||this.width<=0)return;this.takeOver();let r=this.pos(t),C=r.x*this.transform.k+this.transform.x,a=r.y*this.transform.k+this.transform.y;C>40&&C<this.width-40&&a>40&&a<this.height-40||(this.transform=_0(r,this.width,this.height,this.transform.k))}zoom(e){this.takeOver(),this.transform=M3(this.transform,e,this.width/2,this.height/2)}pos(e){return this.active()?.position(e.ieee)??this.main?.position(e.ieee)??{x:e.x,y:e.y}}local(e){let t=this.getBoundingClientRect();return{x:e.clientX-t.left,y:e.clientY-t.top}}onPointerDown(e){if(typeof e.pointerId!="number"||!Number.isFinite(e.pointerId)||e.button!==void 0&&e.button>0)return;let t=this.local(e);this.pointers.set(e.pointerId,t),this.takeOver();try{e.currentTarget?.setPointerCapture?.(e.pointerId)}catch{}if(this.pointers.size===2){let[n,L]=[...this.pointers.values()];this.pinch={distance:Math.hypot(n.x-L.x,n.y-L.y)||1,k:this.transform.k},this.held&&this.release(!0),this.drag=null;return}let C=e.target?.closest?.("g.node")?.dataset.ieee??null,a=C?this.nodes.find(n=>n.ieee===C):void 0,V=a?this.pos(a):{x:0,y:0};this.drag={pointer:e.pointerId,ieee:C,startX:t.x,startY:t.y,panX:this.transform.x,panY:this.transform.y,nodeX:V.x,nodeY:V.y,moved:!1}}onPointerMove(e){if(!this.pointers.has(e.pointerId))return;let t=this.local(e);if(this.pointers.set(e.pointerId,t),this.pinch&&this.pointers.size>=2){let[V,n]=[...this.pointers.values()],L=Math.hypot(V.x-n.x,V.y-n.y)||1,s=this.pinch.k*(L/this.pinch.distance)/this.transform.k;this.transform=M3(this.transform,s,(V.x+n.x)/2,(V.y+n.y)/2);return}let r=this.drag;if(!r||r.pointer!==e.pointerId)return;let C=t.x-r.startX,a=t.y-r.startY;if(!(!r.moved&&Math.hypot(C,a)<4))if(!r.moved&&r.ieee&&this.movable&&this.hold(r.ieee),r.moved=!0,r.ieee&&this.movable){let V=Math.round((r.nodeX+C/this.transform.k)*10)/10,n=Math.round((r.nodeY+a/this.transform.k)*10)/10;this.main?.place(r.ieee,V,n),this.view?.place(r.ieee,V,n),this.frame===null&&this.requestUpdate()}else r.ieee=null,this.transform={...this.transform,x:r.panX+C,y:r.panY+a}}hold(e){this.held=e,this.heldFrom.clear();for(let C of[this.main,this.view]){let a=C?.has(e)?C.position(e):void 0;C&&a&&this.heldFrom.set(C,{x:a.x,y:a.y})}this.heldWasFixed=this.active()?.isFixed(e)??!0,this.main?.setFixed(e,!0),this.view?.setFixed(e,!0);let t=this.view??this.main;if(!t)return;let r=new Set(this.nodes.filter(C=>C.pinned||C.zone!=="map").map(C=>C.ieee));for(let C of this.dropped)r.add(C);for(let C of V4(this.view?this.viewLinks:this.links,e,A8))C===e||r.has(C)||!t.has(C)||(t.setFixed(C,!1),t===this.main&&this.restless.add(C));t.alphaTarget=d3,t.start(d3),this.startLoop()}release(e){let t=this.held;this.held=null;for(let r of[this.main,this.view])if(r&&(r.alphaTarget=0,e&&t&&r.has(t))){let C=this.nodes.find(V=>V.ieee===t),a=this.heldFrom.get(r)??C;a&&r.place(t,a.x,a.y),!this.heldWasFixed&&!this.dropped.has(t)&&r.setFixed(t,!1)}this.heldFrom.clear(),(this.main?.running||this.view?.running)&&this.startLoop()}onPointerUp(e){if(!this.pointers.delete(e.pointerId))return;this.pointers.size<2&&(this.pinch=null);let t=this.drag;if(!(!t||t.pointer!==e.pointerId)){if(this.drag=null,!t.moved){this.emit("node-select",{ieee:t.ieee});return}if(t.ieee&&this.held===t.ieee){let r=this.main?.position(t.ieee);this.release(!1),this.dropped.add(t.ieee),r&&this.emit("node-move",{ieee:t.ieee,x:r.x,y:r.y})}else this.held&&this.release(!0)}}onPointerCancel(e){this.pointers.delete(e.pointerId),this.pointers.size<2&&(this.pinch=null);let t=this.drag;!t||t.pointer!==e.pointerId||(this.drag=null,t.ieee&&this.held===t.ieee&&this.release(!0))}revert(e){this.dropped.delete(e);let t=this.nodes.find(r=>r.ieee===e);if(t){for(let r of[this.main,this.view])r?.has(e)&&(r.place(e,t.x,t.y),!t.pinned&&!t.settled&&r.setFixed(e,!1),r.start(d3));this.requestUpdate(),this.startLoop()}}onKeyDown(e){let r=e.target?.closest?.("g.node")?.getAttribute("data-ieee");if(!r)return;if(e.key==="Enter"||e.key===" "){e.preventDefault(),this.emit("node-select",{ieee:r});return}let C={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key],a=this.shown();if(!C||a.length===0)return;e.preventDefault();let V=a.findIndex(L=>L.ieee===r),n=a[(V+C+a.length)%a.length];n&&(this.focusId=n.ieee,this.reveal(n.ieee),this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelector(`g.node[data-ieee="${n.ieee}"]`)?.focus()}))}onWheel(e){e.preventDefault(),this.takeOver();let t=this.local(e),r=Math.exp(-e.deltaY*(e.deltaMode===1?.05:.0015));this.transform=M3(this.transform,r,t.x,t.y)}emit(e,t){this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0}))}shape(e){return e.role==="coordinator"?S`<rect class="shape" x="-12" y="-12" width="24" height="24" rx="4"></rect>`:e.role==="router"?S`<circle class="shape" r="9.5"></circle>`:e.role==="end_device"?S`<rect class="shape" x="-5.5" y="-5.5" width="11" height="11" transform="rotate(45)"></rect>`:S`<polygon class="shape" points="0,-8 7,6 -7,6"></polygon>`}edgeClass(e){let t=["edge",e.kind];return(e.kind==="possible"||e.kind==="observed")&&(!e.measured&&e.kind==="possible"?t.push("unmeasured"):e.weak?t.push("weak"):e.level&&t.push(e.level)),e.faded&&t.push("faded"),this.highlight.has(e.id)?t.push("hl"):this.dimmed&&(this.dimmed.has(e.a)||this.dimmed.has(e.b))&&t.push("dim"),t.join(" ")}renderEdge(e,t){let r=t.get(e.a),C=t.get(e.b);if(!r||!C)return M;let a=this.describeEdge?.(e);return S`<line class=${this.edgeClass(e)} data-id=${e.id} data-a=${e.a} data-b=${e.b} data-kind=${e.kind} x1=${r.x} y1=${r.y} x2=${C.x} y2=${C.y}>${a?S`<title>${a}</title>`:M}</line>`}nodeClass(e){return["node",e.role,e.availability==="offline"?"offline":"",e.unattached?"unattached":"",e.faded?"faded":"",e.ieee===this.selected?"selected":"",this.hits.has(e.ieee)?"hit":"",this.dimmed?.has(e.ieee)&&e.ieee!==this.selected?"dim":""].filter(Boolean).join(" ")}badge(e){let t=this.badges.get(e);return t==="critical"?S`<circle class="badge critical" cx="9" cy="-9" r="5"></circle>`:t==="warning"?S`<polygon class="badge warning" points="9,-15 15,-4 3,-4"></polygon>`:M}renderNode(e,t,r){let C=this.describeNode(e);return S`<g class=${this.nodeClass(e)} data-ieee=${e.ieee} data-role=${e.role} transform=${`translate(${t.x} ${t.y})`}
            role="button" aria-label=${C} aria-pressed=${e.ieee===this.selected?"true":"false"}
            tabindex=${e.ieee===r?"0":"-1"}>
            <title>${C}</title>
            ${this.hits.has(e.ieee)?S`<circle class="ring" r="16"></circle>`:M}
            ${this.shape(e)}
            ${this.badge(e.ieee)}
            ${e.pinned?S`<circle class="pin" cx="-9" cy="-9" r="2.5"></circle>`:M}
        </g>`}render(){let e=this.painted??this.transform,t=this.shown(),r=new Map(t.map(n=>[n.ieee,this.pos(n)])),C=t===this.nodes?this.edges:this.edges.filter(n=>r.has(n.a)&&r.has(n.b)),a=c4(t.map(n=>({...n,...r.get(n.ieee)})),e,this.selected,this.hits),V=t.find(n=>n.ieee===(this.focusId??this.selected))?.ieee??t.find(n=>n.role==="coordinator")?.ieee??t[0]?.ieee;return o`<svg
            role="group"
            aria-label=${this.label}
            class=${this.drag?.moved&&!this.drag.ieee?"panning":""}
            @pointerdown=${this.onPointerDown}
            @pointermove=${this.onPointerMove}
            @pointerup=${this.onPointerUp}
            @pointercancel=${this.onPointerCancel}
            @keydown=${this.onKeyDown}
            @wheel=${this.onWheel}
        >
            <g class="viewport" transform=${`translate(${e.x} ${e.y}) scale(${e.k})`}>
                <g class="edges">
                    ${m2(C,n=>n.id,n=>this.renderEdge(n,r))}
                </g>
                <g class="nodes">
                    ${m2(t,n=>n.ieee,n=>this.renderNode(n,r.get(n.ieee),V))}
                </g>
            </g>
            <g class="labels">
                ${m2(t.filter(n=>a.has(n.ieee)),n=>n.ieee,n=>{let L=r.get(n.ieee),s=this.dimmed?.has(n.ieee)&&n.ieee!==this.selected;return S`<text class=${s?"dim":""} data-ieee=${n.ieee} text-anchor="middle" x=${L.x*e.k+e.x} y=${L.y*e.k+e.y+24}>${O0(n)}</text>`})}
            </g>
        </svg>`}};x2.properties={nodes:{attribute:!1},edges:{attribute:!1},selected:{attribute:!1},highlight:{attribute:!1},dimmed:{attribute:!1},excluded:{attribute:!1},hits:{attribute:!1},badges:{attribute:!1},movable:{type:Boolean},label:{type:String},describeNode:{attribute:!1},describeEdge:{attribute:!1},transform:{state:!0}},x2.styles=v`
        :host {
            display: block;
            position: relative;
            width: 100%;
            height: 100%;
            touch-action: none;
            user-select: none;
            -webkit-user-select: none;
        }
        svg {
            display: block;
            width: 100%;
            height: 100%;
            cursor: grab;
        }
        svg.panning {
            cursor: grabbing;
        }
        line {
            stroke-linecap: round;
            vector-effect: non-scaling-stroke;
        }
        line.possible {
            stroke: var(--secondary-text-color, #727272);
            stroke-width: 1.4;
            opacity: 0.75;
        }
        line.possible.strong,
        line.possible.good {
            stroke: var(--success-color, #43a047);
        }
        line.possible.medium {
            stroke: color-mix(in srgb, var(--success-color, #43a047) 55%, var(--warning-color, #ffa600));
        }
        line.weak {
            stroke: var(--warning-color, #ffa600);
            stroke-dasharray: 7 5;
            opacity: 1;
        }
        line.unmeasured {
            stroke: var(--disabled-text-color, #9e9e9e);
            stroke-dasharray: 1 5;
            stroke-width: 2;
        }
        line.observed {
            stroke: var(--primary-color, #03a9f4);
            stroke-width: 2.6;
            opacity: 0.9;
        }
        line.historical {
            stroke: var(--secondary-text-color, #727272);
            stroke-dasharray: 2 3;
            stroke-width: 1.2;
            opacity: 0.6;
        }
        line.unknown {
            stroke: var(--disabled-text-color, #9e9e9e);
            stroke-dasharray: 10 4 2 4;
            stroke-width: 1.4;
        }
        line.faded,
        g.node.faded {
            opacity: 0.28;
        }
        line.hl {
            stroke: var(--primary-color, #03a9f4);
            stroke-width: 4.5;
            opacity: 1;
            stroke-dasharray: none;
        }
        .dim {
            opacity: 0.15;
        }
        g.node {
            cursor: pointer;
        }
        g.node .shape {
            fill: var(--card-background-color, #fff);
            stroke: var(--primary-text-color, #212121);
            stroke-width: 1.6;
            vector-effect: non-scaling-stroke;
        }
        g.node.coordinator .shape {
            fill: var(--primary-color, #03a9f4);
            stroke: var(--primary-color, #03a9f4);
        }
        g.node.router .shape {
            fill: color-mix(in srgb, var(--primary-color, #03a9f4) 22%, var(--card-background-color, #fff));
        }
        g.node.offline .shape {
            fill: var(--card-background-color, #fff);
            stroke: var(--disabled-text-color, #9e9e9e);
            stroke-dasharray: 3 2;
        }
        g.node.unattached .shape {
            /* Without parent or connection: dotted, not failed; offline is dashed. */
            stroke: var(--secondary-text-color, #727272);
            stroke-dasharray: 0.5 3;
            stroke-linecap: round;
            stroke-width: 2.2;
        }
        g.node.offline .shape {
            stroke-dasharray: 5 3;
            opacity: 0.75;
        }
        g.node:focus-visible {
            outline: none;
        }
        g.node:focus-visible .shape {
            stroke: var(--primary-color, #03a9f4);
            stroke-width: 4;
        }
        g.node.selected .shape {
            stroke: var(--primary-color, #03a9f4);
            stroke-width: 3.5;
        }
        g.node.hit .ring {
            fill: none;
            stroke: var(--accent-color, #ff9800);
            stroke-width: 2.5;
            vector-effect: non-scaling-stroke;
        }
        .badge.warning {
            fill: var(--warning-color, #ffa600);
        }
        .badge.critical {
            fill: var(--error-color, #db4437);
        }
        .pin {
            fill: var(--secondary-text-color, #727272);
        }
        text {
            font: 12px var(--paper-font-body1_-_font-family, Roboto, sans-serif);
            fill: var(--primary-text-color, #212121);
            paint-order: stroke;
            stroke: var(--card-background-color, #fff);
            stroke-width: 3px;
            stroke-linejoin: round;
            pointer-events: none;
        }
    `;function m4(H){let i=Math.max(H,10)/4,e=10**Math.floor(Math.log10(i)),t=([1,2,2.5,5,10].find(r=>r*e>=i)??10)*e;return{top:Math.ceil(Math.max(H,10)/t)*t,step:t}}function u4(H,i){let e=[],t=[];for(let r of H)r[i]===null?(t.length&&e.push(t),t=[]):t.push(r);return t.length&&e.push(t),e}var $0=class extends $1{constructor(e){super(e);this.previous=new Set;if(e.type!==s1.ATTRIBUTE||e.name!=="style")throw new Error("cssProps can only be used in the style attribute")}render(e){return j}update(e,[t]){let{style:r}=e.element;for(let C of this.previous)C in t||r.removeProperty(C);for(let[C,a]of Object.entries(t))r.setProperty(C,a);return this.previous=new Set(Object.keys(t)),j}},w1=c2($0);var l3=220,e1={top:12,right:12,bottom:28,left:60},R0=[5,10,15,30,60,120,180,360,720,1440,2880,10080].map(H=>H*6e4),z0=864e5,h8=8,g8=0,f2=class extends E{constructor(){super(...arguments);this.label="";this.width=640;this.active=null;this.tableOpen=!1;this.brush=null;this.brushPlot=null;this.observer=null;this.uid=`azd-rtt-${g8++}`}connectedCallback(){super.connectedCallback(),typeof ResizeObserver<"u"&&(this.observer=new ResizeObserver(e=>{let t=Math.round(e[0]?.contentRect.width??0);t>0&&Math.abs(t-this.width)>1&&(this.width=t)}),this.observer.observe(this))}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null}willUpdate(e){e.has("series")&&this.active!==null&&this.active>=(this.series?.points.length??0)&&(this.active=null)}none(){return o`<span aria-hidden="true">–</span><span class="vh">${this.i18n.t("value.missing")}</span>`}fmtMs(e){return this.i18n.withUnit(e,"unit.ms")}requestedSpan(e){return e.requested_end-e.requested_start}timeFormat(e){return e<=z0?new Intl.DateTimeFormat(this.i18n.language,{hour:"2-digit",minute:"2-digit"}):new Intl.DateTimeFormat(this.i18n.language,{day:"2-digit",month:"2-digit"})}render(){let e=this.series;return!e||!this.i18n?o``:e.points.some(r=>r.state!=="no_data")?o`${this.renderPlot(e)}${this.renderLegend(e)}${this.renderTable(e)}`:o``}renderPlot(e){let{i18n:t}=this,r=Math.max(this.width,240),C=r-e1.left-e1.right,a=l3-e1.top-e1.bottom,V=e.end-e.start,n=x=>e1.left+(x-e.start)/V*C,L=x=>n((x.start+x.end)/2),s=Math.max(0,...e.points.map(x=>x.p95??0)),d=m4(s),p=x=>e1.top+a-x/d.top*a,l=e1.top+a,c=[];for(let x=0;x<=d.top+1e-9;x+=d.step)c.push(x);let m=Math.max(2,Math.floor(C/80)),u=R0.find(x=>V/x<=m)??R0[R0.length-1]??z0,A=new Date(e.start).getTimezoneOffset()*6e4,y=[];for(let x=Math.ceil((e.start-A)/u)*u+A;x<=e.end;x+=u)y.push(x);let k=this.timeFormat(this.requestedSpan(e)),Z=(x,O1)=>x.map((N1,H2)=>`${H2?"L":"M"}${L(N1).toFixed(1)},${p(N1[O1]).toFixed(1)}`).join(""),Q=[];for(let x of["p95","p50"])for(let O1 of u4(e.points,x))if(O1.length===1){let N1=O1[0];Q.push(S`<circle class=${x==="p95"?"dot95":"dot50"} cx=${L(N1)} cy=${p(N1[x])} r="3"></circle>`)}else Q.push(S`<path class=${x} d=${Z(O1,x)}></path>`);let b=[];for(let x of e.points){let O1=n(x.start),N1=Math.max(1,n(x.end)-O1);if(x.state==="not_recorded")b.push(S`<rect x=${O1} y=${e1.top} width=${N1} height=${a} fill=${`url(#${this.uid}-hatch)`}></rect>`);else if(x.state==="outage"){let H2=L(x),D5=l-8;b.push(S`<line class="outage" x1=${H2-5} y1=${D5-5} x2=${H2+5} y2=${D5+5}></line><line class="outage" x1=${H2-5} y1=${D5+5} x2=${H2+5} y2=${D5-5}></line>`)}else x.state==="insufficient_data"&&b.push(S`<circle class="few" cx=${L(x)} cy=${l-8} r="3.5"></circle>`)}let F=this.active!==null?e.points[this.active]:void 0,B5=F?Math.min(Math.max(L(F)+12,0),r-250):0;return o`<div
            class="plot"
            tabindex="0"
            role="img"
            aria-label=${this.describe(e)}
            @keydown=${x=>this.onKey(x,e)}
            @blur=${()=>this.active=null}
            @pointerleave=${()=>this.active=null}
            @pointermove=${x=>this.onPointer(x,e,C)}
            @pointerdown=${x=>this.onBrushStart(x,e,C)}
            @pointerup=${x=>this.onBrushEnd(x)}
            @pointercancel=${()=>this.brush=null}
            @dblclick=${()=>this.zoomTo(null)}
        >
            <svg width=${r} height=${l3} viewBox=${`0 0 ${r} ${l3}`} aria-hidden="true">
                <defs>
                    <pattern id=${`${this.uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <line class="hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                    </pattern>
                </defs>
                <g class="grid">
                    ${c.map(x=>S`<line x1=${e1.left} x2=${e1.left+C} y1=${p(x)} y2=${p(x)}></line>`)}
                </g>
                ${b}
                ${Q}
                <g class="axis">
                    ${c.map(x=>S`<text x=${e1.left-6} y=${p(x)+4} text-anchor="end">${this.fmtMs(x)}</text>`)}
                    ${y.map(x=>S`<text x=${n(x)} y=${l3-8} text-anchor="middle">${k.format(new Date(x))}</text>`)}
                </g>
                ${F?S`<line class="cross" x1=${L(F)} x2=${L(F)} y1=${e1.top} y2=${l}></line>`:M}
                ${this.brush?S`<rect class="brush" x=${e1.left+Math.min(this.brush.from,this.brush.to)} y=${e1.top} width=${Math.abs(this.brush.to-this.brush.from)} height=${a}></rect>`:M}
            </svg>
            ${F?o`<div class="tip" style=${w1({left:`${B5}px`})} aria-hidden="true">${this.tipText(F,t)}</div>`:M}
        </div>
        <div class="vh" aria-live="polite">${F?this.tipText(F,t):""}</div>`}plotX(e,t){let r=e.currentTarget.getBoundingClientRect();return Math.min(Math.max(e.clientX-r.left-e1.left,0),t)}onBrushStart(e,t,r){if(e.button!==0||e.pointerType==="touch")return;let C=this.plotX(e,r);this.brushPlot={width:r,start:t.start,end:t.end},this.brush={from:C,to:C},e.currentTarget.setPointerCapture?.(e.pointerId)}onBrushEnd(e){let t=this.brush,r=this.brushPlot;if(this.brush=null,this.brushPlot=null,!t||!r)return;let C=this.plotX(e,r.width),a=Math.min(t.from,C),V=Math.max(t.from,C);if(V-a<h8)return;let n=L=>Math.round(r.start+L/r.width*(r.end-r.start));this.zoomTo({from:n(a),to:n(V)})}zoomTo(e){this.dispatchEvent(new CustomEvent("chart-zoom",{detail:e,bubbles:!0,composed:!0}))}onPointer(e,t,r){this.brush&&(this.brush={...this.brush,to:this.plotX(e,r)});let C=e.currentTarget.getBoundingClientRect(),a=(e.clientX-C.left-e1.left)/r;if(a<0||a>1){this.active=null;return}let V=t.start+a*(t.end-t.start),n=t.points.findIndex(L=>L.start<=V&&V<L.end);this.active=n<0?t.points.length-1:n}onKey(e,t){let r=t.points.length-1,C=this.active??r+1,a=null;if(e.key==="ArrowLeft")a=Math.max(0,C-1);else if(e.key==="ArrowRight")a=Math.min(r,this.active===null?r:C+1);else if(e.key==="Home")a=0;else if(e.key==="End")a=r;else if(e.key==="Escape"){this.active=null;return}else return;e.preventDefault(),this.active=a}stateText(e,t){return e.state==="insufficient_data"?t.t("chart.state.insufficient_data",{n:t.number(e.n),min:t.number(this.series?.min_samples??0)}):e.state==="outage"?t.t("chart.state.outage",{count:t.number(e.attempts)}):e.state==="no_data"&&e.attempts>0?t.t("chart.state.no_rtt"):t.t(`chart.state.${e.state}`)}range(e){let t=this.series?this.requestedSpan(this.series):0,r=new Intl.DateTimeFormat(this.i18n.language,{hour:"2-digit",minute:"2-digit"}),C=new Intl.DateTimeFormat(this.i18n.language,{day:"2-digit",month:"2-digit"});return`${t>z0?`${C.format(new Date(e.start))} ${r.format(new Date(e.start))}`:r.format(new Date(e.start))} – ${r.format(new Date(e.end))}`}tipText(e,t){return o`<div>${this.range(e)}</div>
            ${e.state==="ok"?o`<div><strong>${this.fmtMs(e.p95)}</strong> ${t.t("chart.p95")}</div>
                          <div><strong>${this.fmtMs(e.p50)}</strong> ${t.t("chart.median")}</div>
                          <div>${t.t("chart.answers",{n:t.number(e.n)})}</div>`:o`<div><strong>${this.stateText(e,t)}</strong></div>`}
            ${e.unanswered>0&&e.state!=="outage"?o`<div>${t.t("chart.unanswered",{count:t.number(e.unanswered),attempts:t.number(e.attempts)})}</div>`:M}`}describe(e){let{i18n:t}=this,r=e.points.filter(V=>V.state==="outage").length,C=e.points.filter(V=>V.state==="not_recorded").length,a=[this.label];return a.push(t.t("chart.describe.marks",{outages:t.number(r),gaps:t.number(C)})),a.push(t.t("chart.describe.keys")),a.join(". ")}renderLegend(e){let{i18n:t}=this,r=C=>e.points.some(a=>a.state===C);return o`<div class="legend">
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${S`<line class="p95" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${t.t("chart.p95")}</span
            >
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${S`<line class="p50" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${t.t("chart.median")}</span
            >
            ${r("outage")?o`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${S`<line class="outage" x1="7" y1="1" x2="15" y2="9"></line><line class="outage" x1="7" y1="9" x2="15" y2="1"></line>`}</svg
                          >${t.t("chart.legend.outage")}</span
                      >`:M}
            ${r("insufficient_data")?o`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${S`<circle class="few" cx="11" cy="5" r="3.5"></circle>`}</svg
                          >${t.t("chart.legend.few",{min:t.number(e.min_samples)})}</span
                      >`:M}
            ${r("not_recorded")?o`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">
                              <defs>
                                  <pattern id=${`${this.uid}-key`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                                      ${S`<line class="hatch-line" x1="0" y1="0" x2="0" y2="4"></line>`}
                                  </pattern>
                              </defs>
                              ${S`<rect x="0" y="0" width="22" height="10" fill=${`url(#${this.uid}-key)`}></rect>`}</svg
                          >${t.t("chart.legend.not_recorded")}</span
                      >`:M}
            <span>${t.t("chart.legend.gap")}</span>
        </div>`}renderTable(e){let{i18n:t}=this,r=e.points.filter(C=>C.state!=="no_data");return o`<details @toggle=${C=>this.tableOpen=C.target.open}>
            <summary>${t.t("chart.table")}</summary>
            ${this.tableOpen?o`<div class="table-scroll" tabindex="0" role="region" aria-label=${t.t("chart.table")}>
                          <table>
                              <thead>
                                  <tr>
                                      <th scope="col">${t.t("chart.col.time")}</th>
                                      <th scope="col" class="num">${t.t("chart.median")}</th>
                                      <th scope="col" class="num">${t.t("chart.p95")}</th>
                                      <th scope="col" class="num">${t.t("chart.col.answers")}</th>
                                      <th scope="col" class="num">${t.t("chart.col.unanswered")}</th>
                                      <th scope="col">${t.t("chart.col.state")}</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  ${r.map(C=>o`<tr>
                                          <td>${this.range(C)}</td>
                                          <td class="num">${C.p50===null?this.none():this.fmtMs(C.p50)}</td>
                                          <td class="num">${C.p95===null?this.none():this.fmtMs(C.p95)}</td>
                                          <td class="num">${C.state==="not_recorded"?this.none():t.number(C.n)}</td>
                                          <td class="num">${C.state==="not_recorded"?this.none():t.number(C.unanswered)}</td>
                                          <td>${this.stateText(C,t)}</td>
                                      </tr>`)}
                              </tbody>
                          </table>
                      </div>`:M}
        </details>`}};f2.properties={series:{attribute:!1},i18n:{attribute:!1},label:{type:String},width:{state:!0},active:{state:!0},tableOpen:{state:!0},brush:{state:!0}},f2.styles=v`
        :host {
            display: block;
            /* The drawn width never widens the card: only the card decides (WebKit). */
            contain: inline-size;
            min-width: 0;
            --azd-chart-p95: #2b85e6;
            --azd-chart-p50: #00a888;
            color: var(--primary-text-color, #212121);
        }
        .brush {
            fill: var(--primary-color, #03a9f4);
            fill-opacity: 0.18;
            stroke: var(--primary-color, #03a9f4);
            stroke-opacity: 0.6;
        }
        .plot {
            position: relative;
            cursor: crosshair;
            user-select: none;
            touch-action: pan-y;
            /* Until the first measurement the drawing may be wider than the card. */
            overflow: hidden;
            outline: none;
            border-radius: 6px;
        }
        .plot:focus-visible {
            box-shadow: 0 0 0 2px var(--primary-color, #03a9f4);
        }
        svg {
            display: block;
        }
        .grid line {
            stroke: var(--divider-color, #e0e0e0);
            stroke-width: 1;
        }
        .axis text {
            fill: var(--secondary-text-color, #616161);
            font-size: 11px;
        }
        .p95 {
            fill: none;
            stroke: var(--azd-chart-p95);
            stroke-width: 2;
            stroke-linejoin: round;
        }
        .p50 {
            fill: none;
            stroke: var(--azd-chart-p50);
            stroke-width: 2;
            stroke-dasharray: 6 4;
            stroke-linejoin: round;
        }
        .dot95 {
            fill: var(--azd-chart-p95);
        }
        .dot50 {
            fill: var(--azd-chart-p50);
        }
        .outage {
            stroke: var(--error-color, #db4437);
            stroke-width: 2;
            stroke-linecap: round;
        }
        .few {
            fill: none;
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1.5;
        }
        .hatch-line {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
            opacity: 0.45;
        }
        .cross {
            stroke: var(--secondary-text-color, #616161);
            stroke-width: 1;
        }
        .tip {
            position: absolute;
            top: 4px;
            pointer-events: none;
            background: var(--card-background-color, #fff);
            color: var(--primary-text-color, #212121);
            border: 1px solid var(--divider-color, #e0e0e0);
            border-radius: 8px;
            padding: 6px 10px;
            font-size: 0.8rem;
            line-height: 1.4;
            box-shadow: 0 2px 6px rgb(0 0 0 / 15%);
            max-width: 240px;
            z-index: 1;
        }
        .tip strong {
            font-weight: 600;
        }
        .legend {
            display: flex;
            flex-wrap: wrap;
            gap: 4px 16px;
            margin-top: 8px;
            font-size: 0.85rem;
            color: var(--secondary-text-color, #616161);
        }
        .legend span {
            display: inline-flex;
            align-items: center;
            gap: 6px;
        }
        .key {
            display: inline-block;
            width: 22px;
            height: 10px;
        }
        .vh {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip: rect(0 0 0 0);
            white-space: nowrap;
        }
        details {
            margin-top: 8px;
            font-size: 0.85rem;
        }
        summary {
            cursor: pointer;
            color: var(--primary-color, #03a9f4);
            min-height: 32px;
            display: flex;
            align-items: center;
        }
        .table-scroll {
            overflow-x: auto;
            max-height: 320px;
            overflow-y: auto;
        }
        table {
            border-collapse: collapse;
            width: 100%;
        }
        th,
        td {
            text-align: left;
            padding: 4px 8px;
            border-bottom: 1px solid var(--divider-color, #e0e0e0);
            white-space: nowrap;
        }
        td.num,
        th.num {
            text-align: right;
        }
        th {
            font-weight: 500;
            color: var(--secondary-text-color, #616161);
            position: sticky;
            top: 0;
            background: var(--card-background-color, #fff);
        }
    `;var b2=class extends E{constructor(){super(...arguments);this.text="";this.limit=28;this.moreLabel="";this.lessLabel="";this.open=!1}render(){if(this.text.length<=this.limit)return o`${this.text}`;let e=this.open?this.text:`${this.text.slice(0,this.limit)}…`;return o`<span title=${this.text}>${e}</span
            ><button class="link" aria-expanded=${this.open?"true":"false"} @click=${()=>{this.open=!this.open}}>
                ${this.open?this.lessLabel:this.moreLabel}
            </button>${M}`}};b2.properties={text:{type:String},limit:{type:Number},moreLabel:{type:String},lessLabel:{type:String},open:{state:!0}},b2.styles=[g,v`
            :host {
                display: inline;
                overflow-wrap: anywhere;
            }
            button.link {
                margin-left: 4px;
                font-size: 0.85rem;
            }
        `];var A4={enabled:!1};function v4(H){A4.enabled=H}function h4(H,i){return!A4.enabled||typeof customElements>"u"?!1:customElements.get(H)?!0:(customElements.whenDefined(H).then(i),!1)}var f5=class extends E{constructor(){super(...arguments);this.heading="";this.host=!1}connectedCallback(){super.connectedCallback(),this.host=h4("ha-card",()=>{this.host=!0,this.requestUpdate()})}render(){let e=o`<div class="inner" part="inner">
            ${this.heading?o`<h2>${this.heading}</h2>`:M}<slot></slot>
        </div>`;return this.host?o`<ha-card>${e}</ha-card>`:o`<div class="own">${e}</div>`}};f5.properties={heading:{type:String}},f5.styles=v`
        :host {
            display: block;
        }
        .own,
        ha-card {
            display: block;
            height: 100%;
            box-sizing: border-box;
        }
        .own {
            background: var(--ha-card-background, var(--card-background-color, #fff));
            border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0));
            border-radius: var(--ha-card-border-radius, 12px);
            box-shadow: var(--ha-card-box-shadow, none);
            color: var(--primary-text-color, #212121);
        }
        .inner {
            padding: 16px;
        }
        h2 {
            margin: 0 0 12px;
            font-size: var(--ha-font-size-l, 1.15rem);
            font-weight: var(--ha-font-weight-medium, 500);
            line-height: 1.3;
        }
    `;var b5=class extends E{constructor(){super(...arguments);this.path="";this.host=!1}connectedCallback(){super.connectedCallback(),this.host=h4("ha-svg-icon",()=>{this.host=!0,this.requestUpdate()})}willUpdate(e){this.hasAttribute("aria-hidden")||this.setAttribute("aria-hidden","true"),super.willUpdate(e)}render(){return this.host?o`<ha-svg-icon .path=${this.path}></ha-svg-icon>`:o`<svg viewBox="0 0 24 24" focusable="false">${S`<path d=${this.path}></path>`}</svg>`}};b5.properties={path:{type:String}},b5.styles=v`
        :host {
            display: inline-flex;
            width: var(--azd-icon-size, 24px);
            height: var(--azd-icon-size, 24px);
            flex: none;
            color: inherit;
        }
        svg,
        ha-svg-icon {
            width: 100%;
            height: 100%;
            --mdc-icon-size: var(--azd-icon-size, 24px);
        }
        svg {
            fill: currentColor;
        }
    `;function g4(){w("azd-card",f5),w("azd-icon",b5)}function w(H,i){customElements.get(H)||customElements.define(H,i)}var E1=c2(class extends $1{constructor(H){if(super(H),H.type!==s1.PROPERTY&&H.type!==s1.ATTRIBUTE&&H.type!==s1.BOOLEAN_ATTRIBUTE)throw Error("The `live` directive is not allowed on child or event bindings");if(!W7(H))throw Error("`live` bindings can only contain a single expression")}render(H){return H}update(H,[i]){if(i===j||i===M)return i;let e=H.element,t=H.name;if(H.type===s1.PROPERTY){if(i===e[t])return j}else if(H.type===s1.BOOLEAN_ATTRIBUTE){if(!!i===e.hasAttribute(t))return j}else if(H.type===s1.ATTRIBUTE&&e.getAttribute(t)===i+"")return j;return a3(H),i}});var x4=["error","warning","info","debug"],Z2=class extends h{constructor(){super(...arguments);this.instance=null;this.status=null;this.chosen=null}renderSafe(){let e=this.instance,{i18n:t}=this.ctx;if(!e||D(this.ctx)!=="write"||!e.bridge?.received)return o``;let r=e.bridge.log_level??"";return o`<div class="action-row">
                <label class="field"
                    >${t.t("bridge.log_level")} ${V1(this.ctx,"bridge/log_level")}
                    <select
                        ?disabled=${this.busy}
                        .value=${E1(this.chosen??r)}
                        @change=${C=>this.chosen=R(C)}
                    >
                        ${r?M:o`<option value="">${t.t("value.missing")}</option>`}
                        ${x4.map(C=>o`<option value=${C}>${t.t(`bridge.log_level.${C}`)}</option>`)}
                    </select>
                    <span class="hint">${t.t("bridge.log_level_help")}</span></label
                >
                <button
                    class="btn secondary"
                    ?disabled=${this.busy||!this.chosen||this.chosen===r}
                    @click=${()=>this.setLevel()}
                >
                    ${t.t("bridge.log_level_apply")}
                </button>
                ${b1(this.ctx,"bridge/restart",t.t("bridge.restart"),()=>this.restart(),{disabled:!!this.busy})}
            </div>
            ${n2(this.status)}`}async setLevel(){let e=this.chosen;this.chosen=null,!(!this.instance||!e||!x4.includes(e))&&await this.act("bridge/log_level",{instance_id:this.instance.id,level:e})}async restart(){let e=this.instance;if(!e)return;let{i18n:t}=this.ctx;await W(this.ctx,{title:t.t("bridge.restart_title"),text:t.t("bridge.restart_text",{name:e.name}),confirm:t.t("bridge.restart"),danger:!0})&&await this.act("bridge/restart",{instance_id:e.id})}async act(e,t){await this.whileBusy(()=>T7(this.ctx,e,t,r=>this.status=r))}};Z2.properties={...h.properties,instance:{attribute:!1},status:{attribute:!1},chosen:{attribute:!1}},Z2.styles=[g,v`
            :host {
                display: block;
            }
            label.field {
                max-width: 260px;
            }
        `];function m1(H){let i=H.store.status.state.data?.instances??[];return H.instanceId?i.filter(e=>e.id===H.instanceId):i}var Z5="https://github.com/pascalschmiederer/AZD/blob/main/docs/SAMMLER_INSTALLATION.md";var x8=12e4,f8=new Set(["not_installed","unknown","update_available","modified","unknown_version"]),f4=new Set(["sending","verifying"]),S2=class extends h{constructor(){super(...arguments);this.instance=null;this.compact=!1;this.local=null}renderSafe(){let e=this.instance?.collector_install;return!this.instance||!e?o``:(this.watch(this.ctx.store.query("system/info")),this.compact?this.renderCompact(e):this.renderFull(e))}canAct(e){return D(this.ctx)==="write"&&e.blocked===null&&!this.running(e)}running(e){return!!this.busy||e.operation!==null&&f4.has(e.operation.phase)}renderCompact(e){let{i18n:t}=this.ctx,r=this.canAct(e)&&(e.state==="not_installed"||e.state==="unknown"),C=this.local?this.shown(e):null;return o`${r?b1(this.ctx,"collector/install",t.t("collector_install.install"),()=>this.install(e),{cls:"btn"}):M}
        ${C?this.renderShown(C):M}`}renderFull(e){let{i18n:t}=this.ctx,r=e.installed,C=r?r.version??t.t("collector_install.version_unknown"):e.extensions_known?t.t("collector_install.not_installed"):t.t("collector_install.unknown");return o`<div class="section">
            <h3>${t.t("collector_install.title")}</h3>
            ${I([[t.t("collector_install.state"),o`<span class="badge">${t.t(`collector_install.state.${e.state}`)}</span>`],[t.t("collector_install.shipped"),e.bundle?e.bundle.version:t.t("collector_install.no_bundle")],[t.t("collector_install.installed"),C],[t.t("collector_install.running"),e.running_version??t.t("collector_install.no_report")],r&&[t.t("collector_install.checksum"),o`${t.t(r.matches_bundle?"collector_install.checksum_equal":"collector_install.checksum_differs")}
                        <span class="hint"><code>${t.t("collector_install.sha",{sha:r.sha256.slice(0,16)})}</code></span>`]])}
            ${e.other_copies.length?o`<p class="hint">
                          ${t.t("collector_install.other_copies",{names:e.other_copies.join(", ")})}
                      </p>`:M}
            ${this.renderBlocked(e)} ${this.renderButtons(e)} ${this.renderOutcome(e)}
        </div>`}renderBlocked(e){let{i18n:t}=this.ctx,r=e.blocked;if(!r||r==="replay"||D(this.ctx)!=="write")return M;let C=`collector_install.blocked.${r}`;return o`<p class="hint" role="note">
            ${t.t(t.has(C)?C:"collector_install.blocked.other",{version:this.instance?.bridge?.version??""})}
            <a href=${Z5} target="_blank" rel="noreferrer">${t.t("collector_install.manual")}</a>
        </p>`}renderButtons(e){let{i18n:t}=this.ctx;if(D(this.ctx)!=="write"||e.blocked!==null)return M;let r=this.running(e),C=e.bundle?.version??"",a=M;if(f8.has(e.state)){let L=e.state==="update_available"?t.t("collector_install.update",{version:C}):e.state==="not_installed"||e.state==="unknown"?t.t("collector_install.install"):t.t("collector_install.reinstall",{version:C});a=b1(this.ctx,"collector/install",L,()=>this.install(e),{cls:"btn",disabled:r})}else if(e.state==="newer_installed"){let L=t.t("collector_install.downgrade",{version:C});a=b1(this.ctx,"collector/install",L,()=>this.install(e),{disabled:r})}let n=e.installed!==null||!e.extensions_known&&e.running_version!==null?b1(this.ctx,"collector/remove",t.t("collector_install.remove"),()=>this.uninstall(),{disabled:r}):M;return a===M&&n===M?M:o`<div class="action-row">${a} ${n}</div>`}shown(e){let t=e.operation;if(t&&f4.has(t.phase))return{phase:"running",text:this.phaseText(t),manual:!1};let r=this.local;return r&&(!t||(r.startedAt==null?r.seen===t.started_at:r.startedAt===t.started_at))?r:t?{phase:t.phase==="confirmed"?"confirmed":"error",text:this.phaseText(t),manual:t.phase!=="confirmed"}:null}renderOutcome(e){let t=this.shown(e);return t?this.renderShown(t):M}renderShown(e){return o`<p class="action-status ${e.phase}" role="status" aria-live="polite">
            ${e.text}
            ${e.manual?o`<a href=${Z5} target="_blank" rel="noreferrer"
                          >${this.ctx.i18n.t("collector_install.manual")}</a
                      >`:M}
        </p>`}phaseText(e){let{i18n:t}=this.ctx,r={version:e.version??"",text:e.error||t.t("action.state.no_text")};if(e.phase==="sending")return t.t("collector_install.phase.sending");if(e.phase==="verifying")return t.t(e.action==="remove"?"collector_install.phase.verifying_remove":"collector_install.phase.verifying",r);if(e.phase==="confirmed")return t.t(e.action==="remove"?"collector_install.phase.removed":"collector_install.phase.confirmed",r);let C=`collector_install.${e.phase}.${e.reason??"other"}`;return t.textOr(C,t.t(`collector_install.${e.phase}.other`,r),r)}async install(e){let t=this.instance,r=e.bundle;if(!t||!r)return;let{i18n:C}=this.ctx,a=e.state==="newer_installed"||e.state==="unknown_version",V=e.state==="unknown_version",n=e.installed?.version??e.running_version,L=[C.t("collector_install.dialog.effect"),C.t("collector_install.dialog.code",{sha:r.sha256.slice(0,16)})];e.state==="modified"&&L.push(C.t("collector_install.dialog.modified_lost")),e.other_copies.length&&L.push(C.t("collector_install.dialog.other_copies",{names:e.other_copies.join(", ")})),L.push(C.t("collector_install.dialog.undo"));let s=e.state!=="not_installed"&&e.state!=="unknown"&&n!==null,d=s?C.t("collector_install.dialog.update_text",{name:t.name,version:r.version,from:n??""}):C.t("collector_install.dialog.install_text",{name:t.name,version:r.version});await T1(this.ctx,{title:C.t(s?"collector_install.dialog.update_title":"collector_install.dialog.install_title"),text:d,notes:L,fields:a?[{key:"downgrade",kind:"checkbox",label:C.t(V?"collector_install.dialog.replace_unknown":"collector_install.dialog.downgrade",{version:r.version,from:n??""})}]:void 0,validate:l=>a&&l.downgrade!==!0?C.t(V?"collector_install.dialog.replace_needed":"collector_install.dialog.downgrade_needed"):null,confirm:s?C.t("collector_install.update_short"):C.t("collector_install.install"),danger:a})&&await this.act("collector/install",{instance_id:t.id,version:r.version,...a?{allow_downgrade:!0}:{}})}async uninstall(){let e=this.instance;if(!e)return;let{i18n:t}=this.ctx;await W(this.ctx,{title:t.t("collector_install.dialog.remove_title"),text:t.t("collector_install.dialog.remove_text",{name:e.name}),notes:[t.t("collector_install.dialog.effect")],confirm:t.t("collector_install.remove"),danger:!0})&&await this.act("collector/remove",{instance_id:e.id})}async act(e,t){if(this.busy)return;let r=this.instance?.collector_install?.operation?.started_at??null;await this.whileBusy(async()=>{this.local={phase:"running",text:this.ctx.i18n.t("collector_install.phase.sending"),manual:!1};try{let C=await this.ctx.platform.client.call(e,t,{timeoutMs:x8}),a=C.phase==="confirmed",V=this.phaseText(C);this.local={phase:a?"confirmed":"error",text:V,manual:!a,startedAt:C.started_at}}catch(C){let a=C instanceof J&&C.code==="unavailable";this.local={phase:"error",text:T(this.ctx,C),manual:a,seen:r}}}),this.ctx.store.status.refresh()}};S2.properties={...h.properties,instance:{attribute:!1},compact:{type:Boolean},local:{attribute:!1}},S2.styles=[g,v`
            :host([compact]) {
                display: inline-block;
            }
            .section {
                margin-top: 16px;
                padding-top: 12px;
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            h3 {
                margin: 0 0 8px;
                font-size: 1rem;
                font-weight: 600;
            }
            code {
                overflow-wrap: anywhere;
            }
            .action-row {
                margin-top: 8px;
            }
        `];function S5(H){return H.self_diagnosis}function z(H,i,e){let t=`${i}.${e}`;return H.i18n.textOr(t,e)}function Z4(H,i,e){let{i18n:t}=H,r={view:"diagnosis",stop:"coordinator"},C=i.map(S5).filter(L=>L!==void 0),a=C.flatMap(L=>L.incidents),V=C.flatMap(L=>L.flags),n=C.length===0?t.t("coord.stop.unknown"):a.length>0?z(H,"infra.kind",a[0]?.kind??""):V.length>0?t.t("coord.stop.flags",{count:t.number(V.length)}):t.t("coord.stop.ok");return o`<a href=${B(r,H.platform.basePath)} aria-current=${e?"page":"false"} @click=${L=>C1(H,L,r)}>
        <azd-icon .path=${H5}></azd-icon>
        <span>
            <strong>${t.t("diag.stop.coordinator")}</strong>
            <span class="line">${n}</span>
        </span>
    </a>`}var b4=["radio","coordinator_queue","z2m","mqtt","azd","ha"],y2=class extends h{constructor(){super(...arguments);this.problem=""}renderSafe(){let{i18n:e}=this.ctx,t=m1(this.ctx);if(t.length===0)return o`<p class="muted empty">${e.t("devices.no_instances")}</p>`;let r=t.length>1;return o`${t.map(C=>this.renderInstance(C,r))}
            ${this.problem?o`<p class="error-box" role="alert">${this.problem}</p>`:M}`}renderInstance(e,t){let{i18n:r,store:C}=this.ctx,a={instance_id:e.id},V=this.watch(C.query("infrastructure/path",a)),n=this.watch(C.query("coordinator/info",a));return o`
            ${t?o`<h2>${e.name}</h2>`:M}
            ${V.data?.incidents.length?this.renderIncidents(V.data.incidents,e):M}
            <div class="grid">
                <azd-card .heading=${r.t("coord.path.title")} class=${V.stale?"stale":""}>
                    ${V.data?this.renderPath(V.data):this.waiting(V.error?.code)}
                </azd-card>
                <azd-card .heading=${r.t("coord.title")} class=${n.stale?"stale":""}>
                    ${n.data?this.renderInfo(n.data,e):this.waiting(n.error?.code)}
                </azd-card>
                ${n.data?.host_card?this.renderHostCard(n.data.host_card):M}
                ${this.ctx.platform.canWrite?this.renderHealth(e):M}
                <azd-card .heading=${r.t("coord.check.title")}>
                    ${this.renderCheck(e,n.data?.coordinator_check??null)}
                </azd-card>
            </div>
        `}waiting(e){return f(this.ctx,e?{code:e}:null,{unknown:null})}ms(e){return e===null?"–":this.ctx.i18n.withUnit(Math.round(e),"unit.ms")}renderIncidents(e,t){let{i18n:r}=this.ctx;return o`<azd-card .heading=${r.t("coord.incidents")}>
            ${e.map(C=>o`<div class="incident" role="status">
                    <strong>${z(this.ctx,"infra.kind",C.kind)}</strong>
                    <div class="muted small">
                        ${r.t("coord.incident.since",{time:r.dateTime(C.since)})} ·
                        ${r.t(`event.certainty.${C.certainty==="suspected"?"suspected":"observed"}`)}
                        ${C.devices.length?o` · ${r.t("coord.incident.devices",{count:r.number(C.devices.length)})}`:M}
                    </div>
                    <div class="small">${z(this.ctx,"infra.kind.help",C.kind)}</div>
                    ${C.devices.length&&C.devices.length<=12?this.renderDevices(t,C.devices):M}
                </div>`)}
            <p class="muted small">${r.t("coord.incidents.help")}</p>
        </azd-card>`}renderDevices(e,t){let r=this.deviceNames(e.id);return o`<div class="small">${t.map((C,a)=>o`${a?", ":""}${$(this.ctx.i18n,r.get(C)??null,C)}`)}</div>`}renderPath(e){let{i18n:t}=this.ctx,r=[...e.segments].sort((C,a)=>b4.indexOf(C.segment)-b4.indexOf(a.segment));return o`
            <p class="muted small">${t.t("coord.path.help",{minutes:t.number(Math.round(e.window_ms/6e4))})}</p>
            <ol class="path">
                ${r.map(C=>this.renderSegment(C))}
            </ol>
            ${e.flags.length?o`<h3>${t.t("coord.flags")}</h3>
                          <ul class="plain">
                              ${e.flags.map(C=>o`<li><strong>${z(this.ctx,"infra.flag",C)}</strong> – ${z(this.ctx,"infra.flag.help",C)}</li>`)}
                          </ul>`:o`<p class="small"><azd-icon class="ok" .path=${d1}></azd-icon> ${t.t("coord.flags.none")}</p>`}
            <p class="muted small">
                ${t.t("coord.flags.values",{z2m:this.ms(e.flag_values.z2m_processing.p95),lag:this.ms(e.flag_values.loop_lag.p99),mqtt:this.ms(e.flag_values.mqtt_transit.p95)})}
            </p>
        `}renderSegment(e){let{i18n:t}=this.ctx,r=e.state==="ok"?o`<azd-icon class="ok" .path=${d1}></azd-icon>`:e.state==="disturbed"?o`<azd-icon class="bad" .path=${h1}></azd-icon>`:o`<azd-icon class="none" .path=${l1}></azd-icon>`,C=e.state==="ok"?t.t("coord.segment.values",{p50:this.ms(e.p50),p95:this.ms(e.p95)}):e.state==="disturbed"?z(this.ctx,"coord.segment.reason",e.reason??""):t.t(`coord.segment.state.${e.state}`);return o`<li data-segment=${e.segment}>
            ${r}
            <span>
                <strong>${t.t(`coord.segment.${e.segment}`)}</strong>
                <span class="small">${C}</span>
                <span class="muted small"> · ${t.t(`coord.provenance.${e.provenance}`)}</span>
            </span>
        </li>`}unknown(e){return e==null||e===""?this.ctx.i18n.t("coord.unknown"):String(e)}renderInfo(e,t){let{i18n:r}=this.ctx,C=e.coordinator,a=e.network,V=p=>p===null?null:`0x${p.toString(16).padStart(4,"0").toUpperCase()}`,n=[C.firmware_release,C.firmware_revision].filter(Boolean).join(" · "),L=e.mode.connection?`${e.mode.adapter??r.t("coord.unknown")} · ${r.t(`coord.connection.${e.mode.connection}`)}`:null,s=e.state.state;return o`
            <p>
                <span class="badge"><span class="dot ${s==="ok"?"ok":s==="unresponsive"?"bad":"unknown"}"></span>${r.t(`coord.state.${s}`)}</span>
                ${e.state.reason&&s!=="ok"?o`<span class="muted small"> · ${z(this.ctx,"coord.reason",e.state.reason)}</span>`:M}
            </p>
            ${I([...[["type",C.type],["firmware",n],["mode",L],["channel",a.channel],["pan_id",V(a.pan_id)],["extended_pan_id",a.extended_pan_id],["ieee",C.ieee]].map(([p,l])=>[r.t(`coord.${p}`),this.unknown(l)]),[r.t("coord.versions"),r.t("coord.versions.value",{z2m:this.unknown(e.z2m_version),herdsman:this.unknown(e.herdsman_version)})],[r.t("coord.zerostack"),e.zerostack?r.t(`coord.zerostack.${e.zerostack}`):r.t("coord.zerostack.none")]])}
            <p class="muted small">
                ${e.received_at?r.t("coord.received",{time:r.dateTime(e.received_at)}):r.t("coord.no_info")}
            </p>
            ${this.ctx.platform.canWrite?this.renderHealthCheck(t,e.health_check):M}
        `}renderHostCard(e){let{i18n:t,platform:r}=this.ctx;return e.state==="unsupported"?M:e.state==="not_configured"&&!r.canWrite?M:o`<azd-card .heading=${t.t("coord.host.title")} data-card="host">
            ${e.state==="not_configured"?o`<p class="muted">${t.t("coord.host.not_configured")}</p>`:e.state==="unavailable"?o`<p class="error-box" role="status">${t.t("coord.host.unavailable")}</p>`:o`<dl class="facts">
                            ${e.values.map(C=>o`<dt>${t.t(`coord.host.role.${C.role}`)}</dt>
                                    <dd data-role=${C.role}>
                                        ${this.hostValue(C)}
                                        <span class="muted small">
                                            · ${t.t("coord.host.origin",{name:C.name??"–"})}${C.observed_at?o` · ${t.dateTime(C.observed_at)}`:M}
                                        </span>
                                    </dd>`)}
                        </dl>`}
            <p class="muted small">${t.t("coord.host.help")}</p>
        </azd-card>`}hostValue(e){let{i18n:t}=this.ctx;if(e.value===null)return t.t("coord.host.no_value");if(typeof e.value=="boolean"){let r=e.value?"on":"off",C=`coord.host.binary.${e.device_class??""}.${r}`;return t.has(C)?t.t(C):t.t(`coord.host.binary.${r}`)}if(typeof e.value=="object"){let r=e.value.installed??t.t("coord.unknown");return e.value.available?t.t("coord.host.update_available",{installed:r,latest:e.value.latest??t.t("coord.unknown")}):t.t("coord.host.up_to_date",{installed:r})}if(e.kind==="duration"&&typeof e.value=="number"){let r=e.value;return r>=86400?t.withUnit(Math.floor(r/86400),"unit.days"):r>=3600?t.withUnit(Math.floor(r/3600),"unit.hours"):t.withUnit(Math.floor(r/60),"unit.minutes")}return typeof e.value=="number"?`${t.number(e.value)} ${e.unit??""}`.trim():e.value}renderHealthCheck(e,t){let{i18n:r}=this.ctx,C=`health:${e.id}`;return o`<div class="head">
                <strong>${r.t("coord.health_check")}</strong>
                <span class="impact impact-passive" data-impact="passive">${r.t("impact.passive")}</span>
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>this.healthCheck(e)}>
                    <azd-icon .path=${r1}></azd-icon>${this.busy===C?r.t("coord.checking"):r.t("coord.check_now")}
                </button>
            </div>
            <p class="muted small">${r.t("coord.health_check.help")}</p>
            ${t?o`<p class="small" role="status">
                          ${t.reachable?r.t("coord.health_check.reachable",{ms:this.ms(t.elapsed_ms??null)}):r.t("coord.health_check.unreachable",{seconds:r.number(t.timeout_s)})}
                          · ${r.dateTime(t.checked_at)}
                      </p>`:M}`}renderHealth(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("bridge/health",{instance_id:e.id})),C=r.data,a=C?.health;return o`<azd-card .heading=${t.t("coord.health.title")}>
            ${C?a?o`${I([[t.t("coord.health.received"),o`${C.received_at?t.dateTime(C.received_at):"–"}
                                ${C.stale?o`<span class="badge"><span class="dot warn"></span>${t.t("coord.health.stale")}</span>`:M}`],[t.t("coord.health.uptime"),a.process.uptime_s===null?"–":t.withUnit(Math.round(a.process.uptime_s/3600),"unit.hours")],[t.t("coord.health.memory"),a.process.memory_percent===null?"–":t.withUnit(Math.round(a.process.memory_percent*10)/10,"unit.percent")],[t.t("coord.health.load"),a.os.load_average?a.os.load_average.map(V=>t.number(V)).join(" · "):"–"],[t.t("coord.health.mqtt"),o`${a.mqtt.connected===null?"–":a.mqtt.connected?t.t("infra.mqtt.connected"):t.t("infra.mqtt.down")}
                                ${a.mqtt.queued!==null?o` · ${t.t("coord.health.queued",{count:t.number(a.mqtt.queued)})}`:M}`]])}
                            <p class="muted small">${t.t("coord.health.help")}</p>`:o`<p class="muted">${t.t("coord.health.none")}</p>`:this.waiting(r.error?.code)}
        </azd-card>`}renderCheck(e,t){let{i18n:r,platform:C}=this.ctx,V=(this.watch(this.ctx.store.query("task/list")).data?.tasks??[]).find(L=>L.type==="coordinator_check"&&L.instance_id===e.id&&(L.state==="running"||L.state==="waiting")),n=this.deviceNames(e.id);return o`
            ${C.canWrite?o`<div class="head">
                          <span class="impact impact-active">${r.t("impact.active")}</span>
                          <button class="btn secondary" ?disabled=${!!this.busy||V!==void 0} @click=${()=>this.coordinatorCheck(e)}>
                              <azd-icon .path=${r1}></azd-icon>${r.t("coord.check.start")}
                          </button>
                      </div>`:M}
            ${V?o`<p role="status" aria-live="polite">
                          ${V.progress?r.t("coord.check.progress",{done:r.number(V.progress.done),total:r.number(V.progress.total)}):r.t("coord.check.waiting")}
                      </p>`:M}
            ${t?t.state==="healthy"?o`<p class="banner" role="status"><azd-icon class="ok" .path=${d1}></azd-icon> ${r.t("coord.check.healthy")}</p>`:t.state==="missing_routers"?o`<p role="status"><azd-icon class="bad" .path=${h1}></azd-icon> ${r.t("coord.check.missing",{count:r.number(t.missing_routers?.length??0)})}</p>
                              <ul class="plain">
                                  ${(t.missing_routers??[]).map(L=>o`<li>${$(r,n.get(L.ieee)??L.name,L.ieee)}</li>`)}
                              </ul>`:o`<p class="error-box" role="status">${r.t(`coord.check.${t.state}`)}</p>`:o`<p class="muted">${r.t("coord.check.never")}</p>`}
            ${t?o`<p class="muted small">${r.t("coord.check.at",{time:r.dateTime(t.checked_at)})}</p>`:M}
            <p class="muted small">${r.t("coord.check.help")}</p>
        `}async healthCheck(e){await this.check(`health:${e.id}`,"bridge/health_check",e),this.ctx.store.query("coordinator/info",{instance_id:e.id}).refresh()}async coordinatorCheck(e){let{i18n:t}=this.ctx,r=t.t("coord.check.confirm.title");await W(this.ctx,{title:r,text:t.t("coord.check.confirm.text"),confirm:t.t("coord.check.start")})&&(await this.check(`check:${e.id}`,"coordinator/check",e),this.ctx.store.query("task/list").refresh())}async check(e,t,r){this.problem="",await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(t,{instance_id:r.id})}catch(C){this.problem=T(this.ctx,C)}},e)}};y2.properties={...h.properties,problem:{state:!0}},y2.styles=[g,v`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            .grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
                gap: 16px;
                align-items: start;
            }
            ol.path {
                list-style: none;
                margin: 0;
                padding: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            ol.path li {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 12px;
                align-items: center;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ol.path li > span strong {
                display: block;
            }
            ol.path li:last-child {
                border-bottom: none;
            }
            .ok {
                color: var(--success-color, #43a047);
            }
            .bad {
                color: var(--error-color, #db4437);
            }
            .none {
                color: var(--disabled-text-color, #9e9e9e);
            }
            .num {
                text-align: right;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            dl.facts {
                display: grid;
                grid-template-columns: minmax(120px, max-content) minmax(0, 1fr);
                gap: 6px 16px;
                margin: 0;
            }
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
            }
            dl.facts dd {
                margin: 0;
                overflow-wrap: anywhere;
            }
            .head {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
            }
            ul.plain {
                margin: 8px 0 0;
                padding-left: 20px;
            }
            .incident {
                border-left: 4px solid var(--warning-color, #ffa600);
                padding: 4px 12px;
                margin-bottom: 8px;
            }
        `];var b8=["name","ieee","nwk","manufacturer","vendor","model","model_id","description","firmware","type","power_source","interview_state","supported","disabled","area"],w2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.tab="diagnosis"}renderSafe(){let{i18n:e,store:t}=this.ctx,r={instance_id:this.instanceId,ieee:this.ieee},C=this.watch(t.query("device/get",r)),a=t.status.state.data?.instances.find(L=>L.id===this.instanceId);if(!C.data)return C.error?.code==="not_found"?o`<azd-card
                    ><p>${e.t("device.not_found")}</p>
                    ${_(this.ctx,{view:"devices",tab:"list"},e.t("device.back_to_list"))}</azd-card
                >`:this.loadingOr(C);let V=C.data,n=(L,s,d)=>({route:{view:"device",instanceId:this.instanceId,ieee:this.ieee,deviceTab:L},label:e.t(s),icon:d,current:L===this.tab});return o`
            ${this.renderHead(V,a,C.stale)}
            ${d2(this.ctx,e.t("device.tabs"),[n("diagnosis","device.tab.diagnosis",e2),n("manage","device.tab.manage",g1)])}
            ${this.tab==="manage"?this.renderManage(V):this.renderDiagnosis(V)}
        `}renderDiagnosis(e){if(this.value(e,"type")==="Coordinator"){let{i18n:t}=this.ctx;return o`<azd-card .heading=${t.t("device.tab.diagnosis")}
                ><p>${t.t("device.coordinator_hint")}</p>
                ${_(this.ctx,{view:"diagnosis",stop:"coordinator"},t.t("device.coordinator_link"))}</azd-card
            >`}return o`<div class="stack">
            <azd-diagnosis-summary .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-diagnosis-summary>
            <azd-metric-device .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-metric-device>
            <azd-device-route .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-device-route>
        </div>`}renderManage(e){let{i18n:t}=this.ctx,r=[],C=this.value(e,"area");C&&r.push(p1("info",t.t("device.chip.area",{value:C}))),this.value(e,"supported")===!1&&r.push(p1("warn",t.t("device.chip.unsupported"))),this.value(e,"disabled")===!0&&r.push(p1("warn",t.t("device.chip.disabled"))),e.in_inventory||r.push(p1("warn",t.t("device.chip.not_in_inventory")));let a=this.value(e,"type");return o`${r.length?o`<div class="chips manage-chips">${r}</div>`:M}
            <azd-device-actions
                .ctx=${this.ctx}
                .rev=${this.rev}
                .instanceId=${this.instanceId}
                .ieee=${this.ieee}
                .device=${{name:this.value(e,"name"),type:a,battery:this.value(e,"power_source")==="Battery"}}
            ></azd-device-actions>
            <div class="grid">
                <div class="col-7">
                    <azd-card .heading=${t.t("device.bindings.title")}>${this.renderBindings()}</azd-card>
                </div>
                <div class="col-5">
                    <azd-card .heading=${t.t("device.details.title")}>${this.renderFields(e)}</azd-card>
                    <azd-card .heading=${t.t("device.addresses.title")}>${this.renderAddresses(e)}</azd-card>
                    <azd-card .heading=${t.t("device.groups.title")}>${this.renderGroups(e)}</azd-card>
                </div>
            </div>`}loadingOr(e){return f(this.ctx,e.error)}value(e,t){return e.fields[t]?.value??null}renderHead(e,t,r){let{i18n:C}=this.ctx,a=$(C,this.value(e,"name"),e.ieee),V=e.availability.value,n=this.value(e,"type"),L=this.value(e,"power_source"),s=[this.value(e,"vendor")??this.value(e,"manufacturer"),this.value(e,"model")].filter(Boolean).join(" · "),d=[p1(V3(V),o3(C,V)),p1("info",g5(C,n))];if(L){let p=L==="Battery"?D3:V0;d.push(p1("info",C.t("device.chip.power",{value:x0(C,L)}),p))}return e.battery_low===!0&&d.push(p1("warn",C.t("device.chip.battery_low"),F3)),!e.in_inventory&&this.tab!=="manage"&&d.push(p1("warn",C.t("device.chip.not_in_inventory"))),o`<div class="head ${r?"stale":""}">
            <div>
                <h2>${a}</h2>
                <p class="sub muted small">${s?`${s} · `:""}${e.ieee}${t?` · ${t.name}`:""}</p>
                ${e.in_inventory?o`<p class="sub small">
                              ${_(this.ctx,{view:"map",instanceId:this.instanceId,ieee:e.ieee},C.t("map.show_on_map"))}
                          </p>`:M}
            </div>
            <div class="chips">${d}</div>
            ${V==="offline"?O("warn",q,o`${C.t("device.offline_notice")}
                              ${e.availability.at?o`<span class="muted">${C.t("device.since",{time:C.ago(e.availability.at)})}</span>`:M}`):M}
        </div>`}renderFields(e){let{i18n:t}=this.ctx,r=(C,a)=>a==null||a===""?y1(t):C==="type"?g5(t,a):C==="power_source"?x0(t,String(a)):C==="interview_state"?j7(t,String(a)):C==="nwk"&&typeof a=="number"?t.t("device.nwk_value",{hex:`0x${a.toString(16).padStart(4,"0").toUpperCase()}`,dec:a}):typeof a=="boolean"?t.t(a?"value.yes":"value.no"):o`<azd-trunc
                .text=${String(a)}
                .limit=${K7}
                .moreLabel=${t.t("action.more")}
                .lessLabel=${t.t("action.less")}
            ></azd-trunc>`;return o`<dl class="facts">
            ${b8.map(C=>{let a=C==="ieee"?{value:e.ieee,source:"inventory"}:C==="firmware"?this.firmwareField(e):e.fields[C],V=a?.value??null;return o`<dt>${t.t(`device.field.${C}`)}</dt>
                    <dd>${r(C,V)}<span class="src">${n3(t,V===null?null:a?.source)}</span></dd>`})}
        </dl>`}firmwareField(e){let t=e.fields.software_build_id,r=this.value(e,"date_code");return t?.value?{value:r?`${String(t.value)} (${r})`:String(t.value),source:t.source}:{value:null,source:null}}renderAddresses(e){let{i18n:t}=this.ctx;if(e.addresses.length===0)return o`<p class="muted">${t.t("device.addresses.none")}</p>`;let r=C=>`0x${C.toString(16).padStart(4,"0").toUpperCase()}`;return o`<ul class="plain">
                ${[...e.addresses].reverse().map(C=>o`<li>
                        <code>${r(C.nwk)}</code>
                        <span class="muted small">
                            ${t.t(C.to?"device.addresses.range":"device.addresses.open",{from:t.dateTime(C.from),to:C.to?t.dateTime(C.to):""})}
                        </span>
                    </li>`)}
            </ul>
            <p class="muted small">${n3(t,"collector")}</p>`}renderGroups(e){let{i18n:t}=this.ctx;return e.groups.length===0?o`<p class="muted">${t.t("device.groups.none")}</p>`:o`<ul class="plain">
            ${e.groups.map(r=>o`<li>
                    ${r.name??t.t("groups.unnamed",{id:r.id})}
                    ${r.endpoint!==null?o`<span class="muted small">${t.t("bindings.endpoint",{endpoint:r.endpoint})}</span>`:M}
                </li>`)}
        </ul>`}target(e){let{i18n:t}=this.ctx;if(e.type==="group")return o`${t.t("bindings.group",{name:e.name??String(e.id)})}${e.name===null?o` <span class="badge">${S1("warn")}${t.t("bindings.orphaned")}</span>`:M}`;let r=e.name??e.ieee??t.t("value.missing"),C={view:"device",instanceId:this.instanceId,ieee:e.ieee??"",deviceTab:"manage"},a=e.name&&e.ieee?_(this.ctx,C,r):o`${r}`;return o`${a}${e.endpoint!==null?o` <span class="muted small">${t.t("bindings.endpoint",{endpoint:e.endpoint})}</span>`:M}${e.name===null?o` <span class="badge">${S1("warn")}${t.t("bindings.orphaned")}</span>`:M}`}renderBindings(){let{i18n:e,store:t}=this.ctx,r=this.watch(t.query("device/bindings",{instance_id:this.instanceId,ieee:this.ieee}));if(!r.data)return this.loadingOr(r);let{endpoints:C,bound_by:a}=r.data,V=C.flatMap(l=>l.bindings.filter(c=>!(c.target.type==="endpoint"&&c.target.is_coordinator)).map(c=>({ep:l,b:c}))),n=C.flatMap(l=>l.bindings.filter(c=>c.target.type==="endpoint"&&c.target.is_coordinator).map(c=>({ep:l,b:c}))),L=C.flatMap(l=>l.reportings.map(c=>({ep:l,r:c}))),s=C.flatMap(l=>l.scenes.map(c=>({ep:l,s:c}))),d=l=>l===null?"":e.t("bindings.endpoint",{endpoint:l}),p=l=>l===null?y1(e):e.withUnit(l,"unit.seconds");return o`
            <h3>${e.t("device.bindings.controls")}</h3>
            ${V.length?o`<ul class="plain">
                          ${V.map(({ep:l,b:c})=>o`<li>
                                  <code>${c.cluster}</code> <span class="muted small">${d(l.endpoint)}</span> → ${this.target(c.target)}
                              </li>`)}
                      </ul>`:o`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            <h3>${e.t("device.bindings.controlled_by")}</h3>
            ${a.length?o`<ul class="plain">
                          ${a.map(l=>o`<li>
                                  ${this.target({type:"endpoint",ieee:l.ieee,endpoint:l.endpoint,name:l.name,is_coordinator:!1})}
                                  → <code>${l.cluster}</code> <span class="muted small">${d(l.target_endpoint)}</span>
                              </li>`)}
                      </ul>`:o`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            <h3>${e.t("device.bindings.reports_to_z2m")}</h3>
            ${n.length?o`<p class="small">
                          ${n.map(({ep:l,b:c})=>o`<span class="nowrap"
                                      ><code>${c.cluster}</code> <span class="muted small">${d(l.endpoint)}</span></span
                                  > `)}
                      </p>`:o`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            ${L.length?o`<h3>${e.t("device.reportings.title")}</h3>
                          <div class="table-scroll" tabindex="0" role="region" aria-label=${e.t("device.reportings.title")}><table class="data">
                              <thead>
                                  <tr>
                                      <th scope="col">${e.t("device.reportings.attribute")}</th>
                                      <th scope="col" class="num">${e.t("device.reportings.min")}</th>
                                      <th scope="col" class="num">${e.t("device.reportings.max")}</th>
                                      <th scope="col" class="num">${e.t("device.reportings.change")}</th>
                                  </tr>
                              </thead>
                              <tbody>
                                  ${L.map(({ep:l,r:c})=>o`<tr>
                                          <td><code>${c.cluster}.${c.attribute}</code> <span class="muted small">${d(l.endpoint)}</span></td>
                                          <td class="num">${p(c.min_interval_s)}</td>
                                          <td class="num">${p(c.max_interval_s)}</td>
                                          <td class="num">
                                              ${c.reportable_change===null||c.reportable_change===void 0?y1(e):e.t("device.reportings.raw",{value:JSON.stringify(c.reportable_change)})}
                                          </td>
                                      </tr>`)}
                              </tbody>
                          </table></div>`:M}
            ${s.length?o`<h3>${e.t("scenes.title")}</h3>
                          <p class="small">
                              ${s.map(({ep:l,s:c})=>o`<span class="chip">${c.name||e.t("scenes.unnamed",{id:c.id})} · ${d(l.endpoint)}</span> `)}
                          </p>`:M}
            ${C.length?o`<h3>${e.t("device.endpoints.title")}</h3>
                          ${C.map(l=>o`<div class="ep">
                                  <strong>${d(l.endpoint)}</strong>
                                  <div class="clusters muted">
                                      ${e.t("device.endpoints.input")}: ${l.clusters.input.join(", ")||"–"}
                                  </div>
                                  <div class="clusters muted">
                                      ${e.t("device.endpoints.output")}: ${l.clusters.output.join(", ")||"–"}
                                  </div>
                              </div>`)}`:M}
            <p class="muted small">${e.t("device.bindings.explain")}</p>
        `}};w2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},tab:{type:String}},w2.styles=[g,v`
            .head {
                display: flex;
                flex-direction: column;
                gap: 10px;
                margin-bottom: 16px;
            }
            .head h2 {
                margin: 0;
                font-size: 1.5rem;
                font-weight: 600;
                overflow-wrap: anywhere;
            }
            .head .sub {
                margin: 0;
            }
            .grid {
                display: grid;
                gap: 16px;
                grid-template-columns: repeat(12, minmax(0, 1fr));
                align-items: start;
            }
            .col-7 {
                grid-column: span 7;
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            .col-5 {
                grid-column: span 5;
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            @media (max-width: 1100px) {
                .col-7,
                .col-5 {
                    grid-column: span 12;
                }
            }
            .manage-chips,
            azd-device-actions {
                margin-bottom: 16px;
            }
            .stack {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
            }
            .src {
                display: block;
                font-size: 0.78rem;
                color: var(--secondary-text-color, #616161);
            }
            ul.plain {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.plain li {
                padding: 6px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.plain li:last-child {
                border-bottom: none;
            }
            h3 {
                margin: 12px 0 6px;
                font-size: 0.95rem;
                font-weight: 500;
            }
            .ep {
                margin-bottom: 12px;
            }
            code {
                font-size: 0.85rem;
            }
            .nowrap {
                white-space: nowrap;
            }
            /* Keeps visually hidden header text inside the scroll box (narrow screens). */
            .table-scroll {
                position: relative;
            }
            .clusters {
                font-size: 0.85rem;
                overflow-wrap: anywhere;
            }
        `];var Z8=new Map([["answered","confirmed"],["waiting","pending"],["running","pending"],["cancelled","running"]]),k2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.device={name:null,type:null,battery:!1};this.status=null}renderSafe(){let{i18n:e}=this.ctx,t=D(this.ctx);if(t==="read_only"||this.device.type==="Coordinator")return o``;if(t==="replay")return o`<p class="muted small">${e.t("manage.replay_locked")}</p>`;this.watch(this.ctx.store.query("system/info"));let r=this.watch(this.ctx.store.query("device/read/result",{instance_id:this.instanceId,ieee:this.ieee})).data,C=r?.state==="running"||r?.state==="waiting";return o`<div class="action-row" role="group" aria-label=${e.t("manage.actions")}>
                ${b1(this.ctx,"device/read",e.t("read.button"),()=>this.read(),{icon:r1,cls:"btn",disabled:!!this.busy||C})}
            </div>
            ${this.renderRead(r??null)} ${n2(this.status)}
            <azd-device-test
                .ctx=${this.ctx}
                .rev=${this.rev}
                .instanceId=${this.instanceId}
                .ieee=${this.ieee}
                .battery=${this.device.battery}
            ></azd-device-test>`}params(e={}){return{instance_id:this.instanceId,ieee:this.ieee,...e}}async read(){this.status=null,await this.whileBusy(async()=>{try{let e=await this.ctx.platform.client.call("device/read",this.params());this.ctx.store.query("device/read/result",{instance_id:this.instanceId,ieee:this.ieee}).patch(()=>e)}catch(e){this.status={phase:"error",text:T(this.ctx,e)}}})}async cancelRead(){try{await this.ctx.platform.client.call("device/read/cancel",this.params())}catch(e){this.status={phase:"error",text:T(this.ctx,e)}}}renderRead(e){if(!e)return M;let{i18n:t}=this.ctx,r=Z8.get(e.state)??"error",C=this.readLines(e);return o`<div class="read action-status ${r}" role="status" aria-live="polite">
            <strong>${t.t(`read.state.${e.state}`)}</strong>
            ${C.length?o`<ul>${C.map(a=>o`<li>${a}</li>`)}</ul>`:M}
            ${e.state==="waiting"||e.state==="running"?o`<button class="btn secondary" @click=${()=>this.cancelRead()}>${t.t("read.cancel")}</button>`:M}
        </div>`}readLines(e){let{i18n:t}=this.ctx,r=e.attributes,C=[];e.state==="waiting"&&e.expires_at&&C.push(t.t("read.waiting_until",{time:t.dateTime(e.expires_at)})),e.state==="running"&&C.push(t.t("read.progress",{sent:r.sent,total:r.total})),(e.state==="answered"||e.state==="failed"||e.state==="no_answer")&&(C.push(e.response_ms!==null?t.t("read.answered_after",{value:t.withUnit(e.response_ms,"unit.ms")}):t.t("read.not_answered")),C.push(t.t("read.counts",{answered:r.answered,failed:r.failed,total:r.total})),r.failed_names.length&&C.push(o`<span class="names">${t.t("read.failed_names",{names:r.failed_names.join(", ")})}</span>`),r.unanswered_names.length&&C.push(o`<span class="names">${t.t("read.unanswered_names",{names:r.unanswered_names.join(", ")})}</span>`),C.push(t.t("read.values_hint")));let a=e.reason?`${t.textOr(`read.reason.${e.reason.code}`,e.reason.code)}${e.reason.status?` (${e.reason.status})`:""}`:null;return a&&C.push(t.t("read.reason",{reason:a})),C}};k2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},device:{attribute:!1},status:{attribute:!1}},k2.styles=[g,v`
            .read {
                margin-top: 8px;
                font-size: 0.875rem;
            }
            .read ul {
                margin: 4px 0 0;
                padding-left: 20px;
            }
            .names {
                overflow-wrap: anywhere;
            }
        `];function w4(H){return!H||H.critical+H.warning+H.watch+H.ok===0?"none":H.critical+H.warning>0?"attention":H.watch>0?"watch":"ok"}function c3(H){if(H.length===0||H.some(e=>!e))return null;let i={critical:0,warning:0,watch:0,insufficient:0,ok:0};for(let e of H)for(let t of Object.keys(i))i[t]+=e[t];return i}function k4(H){return{critical:"bad",warning:"warn",watch:"watch",insufficient:"unknown",ok:"ok"}[H]}function _4(H){return H==="critical"||H==="warning"?"attention":H}function P0(H,i,e){return typeof i!="number"||!Number.isFinite(i)?H.t("diag.not_measured"):e?H.withUnit(i,e):H.number(i)}function k1(H,i){let e=i/6e4;return e<90?H.withUnit(Math.max(1,Math.round(e)),"unit.minutes"):e<2880?H.withUnit(Math.round(e/6)/10,"unit.hours"):H.withUnit(Math.round(e/144)/10,"unit.days")}function S4(H,i,e){return typeof i=="number"?H.ago(i,e):H.t("diag.unknown_time")}function y4(H,i){let e=Array.isArray(i.relay_flags)?i.relay_flags:[];return{relay:typeof i.relay_name=="string"&&i.relay_name?i.relay_name:String(i.relay??"?"),flags:e.map(t=>p3(H.i18n,String(t))).join(", "),lqi:H.num(i.lqi_mean)}}var S8=new Map([["slow",(H,i,e)=>({p50:H.ms(i.p50),p95:H.ms(i.p95),n:H.num(i.n),limit:H.ms(e.response_ms),limit95:H.ms(e.response_p95_ms)})],["watch",(H,i,e)=>({p50:H.ms(i.p50),p95:H.ms(i.p95),n:H.num(i.n),limit:H.ms(e.watch_ms),limit95:H.ms(e.watch_p95_ms)})],["failing",(H,i,e)=>({failed:H.num(i.failed),attempts:H.num(i.attempts),pct:H.pct(i.failed_pct),limit:H.pct(e.failing_pct),min:H.num(e.min_attempts)})],["unreliable",(H,i,e)=>({failed:H.num(i.failed),attempts:H.num(i.attempts),pct:H.pct(i.failed_pct),retry:H.pct(i.retry_pct),limit:H.pct(e.failed_pct),limit_retry:H.pct(e.retry_pct)})],["losing_reports",(H,i,e)=>({missed:H.num(i.missed),pct:H.pct(i.missed_pct),limit:H.pct(e.lost_pct)})],["held_back",(H,i,e)=>({p50:H.ms(i.p50),n:H.num(i.n),limit:H.ms(e.held_back_ms)})],["weak_signal",(H,i,e)=>({lqi:H.num(i.lqi_mean),rssi:H.num(i.rssi_mean,"unit.dbm"),limit:H.num(e.min_lqi),limit_rssi:H.num(e.min_rssi,"unit.dbm")})],["far",(H,i,e)=>({typical:H.num(i.typical,"unit.hops"),mean:H.num(i.mean,"unit.hops"),n:H.num(i.n),limit:H.num(e.max_hops,"unit.hops")})],["route_unstable",(H,i,e)=>({changes:H.num(i.changes),per_hour:H.num(i.max_per_hour),limit:H.num(e.route_changes)})],["route_flapping",(H,i,e)=>({changes:H.num(i.changes),window:H.minutes(e.flapping_window_min),limit:H.num(e.flapping_changes)})],["path_varies",(H,i)=>({share:H.pct(i.top_share_pct),frames:H.num(i.frames),hops:H.num(i.last_hops)})],["slow_route",y4],["behind_weak_relay",y4],["route_search",(H,i,e)=>({count:H.num(i.confirms),limit:H.ms(e.route_search_ms)})],["dup_repeats",(H,i,e)=>({count:H.num(i.repeats),limit:H.num(e.min_repeats)})],["offline",(H,i)=>({since:S4(H.i18n,i.since??i.last_seen,H.now)})],["missing_reports",(H,i,e)=>({last:S4(H.i18n,i.last_seen,H.now),interval:H.minutes(e.report_interval_min)})],["low_availability",(H,i,e)=>({share:H.pct(i.share),with:H.num(i.intervals_with_data),recorded:H.num(i.intervals_recorded),limit:H.pct(e.min_availability_pct)})],["rejoins",(H,i,e)=>({count:H.num(i.count),total:H.num(i.total??i.count),limit:H.num(e.rejoins)})],["address_changes",(H,i)=>({count:H.num(i.count)})],["pairing_failed",(H,i)=>({after:H.num(i.left_after_s,"unit.s")})],["insufficient_data",(H,i)=>({n:H.num(i.n),min:H.num(i.min_samples)})],["settling",(H,i)=>({remaining:typeof i.remaining_ms=="number"?k1(H.i18n,i.remaining_ms):H.i18n.t("diag.unknown_time"),n:H.num(i.samples_since),min:H.num(i.min_samples)})]]);function O4(H,i,e){let t=S8.get(i.code);return t?t({i18n:H,now:e,num:(C,a)=>P0(H,C,a),ms:C=>P0(H,C,"unit.ms"),pct:C=>P0(H,C,"unit.percent"),minutes:C=>typeof C=="number"?k1(H,C*6e4):H.t("diag.not_measured")},i.values,i.reference):{}}function p3(H,i){return H.textOr(`diag.code.${i}`,i)}function m3(H,i,e,t=Date.now()){let r=O4(H,i,t),C=`diag.reason.${i.code}`;i.code==="weak_signal"&&i.values.transmits_reliably===!0&&(C="diag.reason.weak_signal_reliable"),i.code==="offline"&&i.values.since==null&&i.values.last_seen==null&&(C="diag.reason.offline_unknown");let a=[H.textOr(C,H.t("diag.reason.other",{code:i.code}),r)],V=i.values.error_classes;if(Array.isArray(V)&&V.length>0&&(i.code==="failing"||i.code==="unreliable")){let n=V.map(L=>H.textOr(`diag.error_class.${L}`,String(L)));a.push(H.t("diag.error_help",{classes:n.join(", ")}))}return i.persistent&&typeof i.duration_ms=="number"?a.push(H.t("diag.persistent",{duration:k1(H,i.duration_ms)})):i.persistent===!1&&typeof i.duration_ms=="number"&&a.push(H.t("diag.short",{duration:k1(H,i.duration_ms)})),i.certainty==="suspected"&&a.push(H.t("diag.suspected")),e&&a.push(e),a.join(" ")}function T4(H,i,e=Date.now()){if(!i)return"";let t=O4(H,i,e),r=`diag.key.${i.code}`;return H.textOr(r,"",t)}function E0(H){return H.reasons[0]}function $4(H,i){return i.unrated.map(e=>{let t=H.textOr(`diag.aspect.${e.aspect}`,e.aspect),r=H.textOr(`diag.unrated.${e.reason}`,e.reason);return H.t("diag.unrated_item",{aspect:t,reason:r})}).join(" · ")}function _1(H,i,e){if(!i)return H.t("diag.profile.none");let t=e?.find(r=>r.id===i)?.name;return t||H.textOr(`diag.profile.${i}`,i)}function R4(H,i){return i?H.textOr(`diag.assign.${i}`,i):""}function z4(H){return H?H==="weak"?"warn":"ok":"unknown"}function P4(H){return H?{weak:1,medium:2,good:3,strong:4}[H]:0}function B1(H,i){return i?i.kind==="coordinator"?H.t("route.node.coordinator"):i.kind==="unresolved"?H.t("route.node.unresolved",{address:i.id.replace(/^nwk:/,"")}):$(H,i.name,i.ieee??i.id):H.t("route.node.unknown")}function y5(H,i){return i.length===0?H.t("route.chain.direct"):i.map(e=>B1(H,e)).join(" → ")}function u3(H,i){return H.t(`route.reliability.${i}`)}function E4(H){switch(H){case"confirmed":return"ok";case"possibly_stale":case"suspected":return"info";case"contradictory":return"warn";default:return"unknown"}}function w5(H,i){return i?H.textOr(`route.source.${i}`,i):H.t("route.source.none")}function _2(H,i){return i&&H.has(`route.why.${i}`)?H.t(`route.why.${i}`):H.t("route.why.unknown")}function B4(H,i,e){if(i.unknown)return i.unknown_hops===null?H.t("route.unknown_hops_none"):H.t("route.unknown_hops",{count:H.number(i.unknown_hops)});let t=[u3(H,i.reliability)];return i.source&&t.push(w5(H,i.source)),i.estimated&&t.push(H.t("route.estimated_hops")),i.observed_at!==null&&t.push(H.ago(i.observed_at,e)),t.join(" · ")}function D4(H,i){let e=i.hops;if(e.state==="not_supported")return H.t("route.hops.not_supported");if(e.value===null)return H.t("route.hops.no_data");let t=Math.max(0,e.value-1);return`${H.t("route.hops.value",{hops:H.number(e.value),relays:H.number(t)})} · ${H.t(`route.hops.source.${e.source??"estimated"}`)}`}function F4(H){let i=[...H.history.chains.map(e=>e.hops),...(H.hops.distribution??[]).map(e=>e.hops)];return i.length===0?null:[Math.min(...i),Math.max(...i)]}function I4(H){let i=H.flatMap(e=>e.spans??[]);return i.length===0?null:Math.max(...i.map(e=>e.end-e.start))}function N4(H){return{common:H.filter(i=>!i.rare),rare:H.filter(i=>i.rare)}}function O2(H,i){if(i==null)return H.t("value.missing");let e=i*100;if(e>0&&e<.05)return`< ${H.withUnit(.1,"unit.percent")}`;let t=e>0&&e<10?Math.round(e*10)/10:Math.round(e);return H.withUnit(t,"unit.percent")}function B0(H,i,e){return e<=i?0:Math.min(100,Math.max(0,(H-i)/(e-i)*100))}function Q4(H,i,e=4){if(i<=H)return[];let t=(i-H)/e;return Array.from({length:e+1},(r,C)=>Math.round(H+C*t))}function q4(H,i=5){return H.state!=="ok"?[]:H.routers.filter(e=>(e.observed??0)>0).slice(0,i)}function D0(H,i){return i===null||H.devices_with_path_data<=0?null:i/H.devices_with_path_data}var k5=v`
    .lqi {
        display: inline-flex;
        align-items: flex-end;
        gap: 2px;
        height: 12px;
        vertical-align: baseline;
    }
    .lqi i {
        display: block;
        width: 3px;
        background: var(--divider-color, #d0d0d0);
        border-radius: 1px;
    }
    .lqi i:nth-child(1) {
        height: 4px;
    }
    .lqi i:nth-child(2) {
        height: 7px;
    }
    .lqi i:nth-child(3) {
        height: 10px;
    }
    .lqi i:nth-child(4) {
        height: 12px;
    }
    .lqi i.on {
        background: var(--primary-text-color, #212121);
    }
    .lqi.warn i.on {
        background: var(--warning-color, #ffa600);
    }
`;function _5(H,i){let e=P4(i);return o`<span class="lqi ${z4(i)}" aria-hidden="true"
            >${[1,2,3,4].map(t=>o`<i class=${t<=e?"on":""}></i>`)}</span
        ><span class="visually-hidden">${i?H.t(`route.lqi.${i}`):""}</span>`}function y8(H,i,e){return v5(H.store.query("zerostack/devices",{instance_id:i})).data?.devices?.[e]??null}function D1(H,i,e,t){let r=v5(H.store.query("zerostack/devices",{instance_id:i}));if(r.data?.state!=="on"||r.data.topo_fresh!==!0)return null;let C=r.data.devices?.[e]?.topo;if(!C||C.age_s===null||typeof C.rssi!="number")return null;let a=C.last_hop==="self"?e:C.last_hop;return a===null||a!==(t===void 0?e:t)?null:{rssi:C.rssi,at:C.at}}function T2(H,i,e=Date.now()){if(!i)return M;let{i18n:t}=H;return o`<span class="rssi" data-rssi title=${t.t("rssi.source",{ago:t.ago(i.at,e)})}
        >${t.t("rssi.value",{value:t.withUnit(i.rssi,"unit.dbm")})}</span
    >`}function I0(H,i){return i==null?null:H.i18n.withUnit(i,"unit.dbm")}function w8(H,i,e){return i==="self"?H.i18n.t("zs.direct"):i===null?"–":e.get(i)??i}function k8(H,i){return i.notes.length?o`<div class="chips" data-zs-notes>
        ${i.notes.map(e=>o`<span class="chip warn">${z(H,"zs.note",e)}</span>`)}
    </div>`:M}function W4(H,i){let{i18n:e}=H,t=i.link;if(!t)return M;let r=t.rssi?e.t("zs.ack_signal",{mean:I0(H,t.rssi.mean)??"–",min:I0(H,t.rssi.min)??"–",n:e.number(t.rssi.n)}):e.t("zs.ack_signal_none");return o`<li data-zs-link>
        ${e.t("zs.first_hop",{retried:e.number(t.retried),sent:e.number(t.sent),pct:t.retried_pct===null?"–":e.withUnit(t.retried_pct,"unit.percent"),noack:e.number(t.noack),aps:e.number(t.aps)})}
        · ${r}
    </li>`}function F0(H,i,e){let{i18n:t}=H,r=i.topo;return r?o`<li data-zs-topo>
        ${t.t("zs.coordinator_view",{time:t.dateTime(r.at),last_hop:w8(H,r.last_hop,e),hops:r.hops===null?"–":t.number(r.hops),rssi:I0(H,r.rssi)??"–",lqi:t.number(r.lqi),age:r.age_s===null?"–":t.withUnit(r.age_s,"unit.s")})}
    </li>`:M}function _8(H,i){return i.dup?o`<li data-zs-dup>
        ${H.i18n.t("zs.duplicates",{aps:H.i18n.number(i.dup.aps),nwk:H.i18n.number(i.dup.nwk)})}
    </li>`:M}function $2(H,i,e,t,r=new Map){let C=y8(H,i,e);if(!C)return M;let a=t==="route"?[F0(H,C,r)]:t==="router"?[W4(H,C),F0(H,C,r)]:[W4(H,C),F0(H,C,r),_8(H,C)];return a.every(V=>V===M)?M:o`<div data-zerostack>
        <p class="small"><strong>${H.i18n.t("zs.source")}</strong></p>
        <ul class="small">
            ${a}
        </ul>
        ${t==="route"?o`<p class="muted small">${H.i18n.t("zs.view_note")}</p>`:k8(H,C)}
    </div>`}function O8(H,i){let{i18n:e}=H,t=[];return i.state==="unavailable"&&i.reason&&t.push(z(H,"sys.zerostack.reason",i.reason)),i.checked_at&&t.push(e.t("sys.zerostack.checked",{time:e.dateTime(i.checked_at)})),i.check_error&&t.push(e.t("sys.zerostack.check_failed")),i.state==="on"&&(i.nodes!==null&&i.nodes!==void 0&&t.push(e.t("sys.zerostack.nodes",{n:e.number(i.nodes)})),i.topo_at&&t.push(e.t("sys.zerostack.topo",{time:e.dateTime(i.topo_at)}))),i.topo_off&&t.push(e.t("sys.zerostack.topo_off")),i.dup_off&&t.push(e.t("sys.zerostack.dup_off")),i.dup_overflow&&t.push(e.t("sys.zerostack.overflow",{n:e.number(i.dup_overflow)})),t}function G4(H,i,e,t){let{i18n:r}=H,C=i??{state:"unavailable",reason:null},a=C.detected==="yes",V=C.can_check===!0,n=C.state==="on"?"ok":["error","refused"].includes(C.state)?"warn":"unknown",L=O8(H,C),s=M;return t.canWrite?a?s=o`<label class="switch">
            <input
                type="checkbox"
                data-zs-switch
                .checked=${E1(C.wanted===!0)}
                ?disabled=${t.busy}
                @change=${d=>t.toggle(d.target.checked)}
            />
            ${r.t("sys.zerostack.switch")}
        </label>`:V&&!a&&(s=o`<button class="btn secondary" data-zs-check ?disabled=${t.busy} @click=${()=>t.check()}>
            ${r.t("sys.zerostack.check")}
        </button>`):s=o`<span class="muted small">${r.t("state.read_only")}</span>`,o`<div class="row" data-zerostack-row>
        <span>
            <strong>${r.t("sys.zerostack")}${e}</strong>
            <div class="muted small">${r.t(a?"sys.zerostack.help_on":"sys.zerostack.help")}</div>
            ${L.length?o`<div class="small" data-zs-details>${L.join(" · ")}</div>`:M}
            ${t.error?o`<div class="error-box" role="alert">${t.error}</div>`:M}
        </span>
        <span class="bg-controls">
            <span class="badge" data-zs-state
                ><span class="dot ${n}"></span>${z(H,"sys.zerostack.state",C.state)}</span
            >
            ${s}
        </span>
    </div>`}var U4=5;function R2(H,i,e,t){let r=B0(H,e,t);return w1(i===null?{left:`${r}%`}:{left:`${r}%`,width:`${B0(i,e,t)-r}%`})}function T8(H,i){if(!i?.exact||i.segment.unknown&&i.segment.unknown_hops===null)return H.t("route.node.relay_unnumbered");let e=i.segment.unknown?i.segment.unknown_hops??1:1;return H.t("route.node.relay",{n:H.number(i.hop+e-1)})}var z2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.period="24h";this.selected=null;this.allChanges=!1;this.onPeriod=e=>{this.period=e.detail,this.selected=null}}connectedCallback(){super.connectedCallback(),this.period=o1(this.ctx?.platform.storage??void 0),window.addEventListener(Y,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod)}willUpdate(e){(e.has("ieee")&&e.get("ieee")!==void 0||e.has("instanceId")&&e.get("instanceId")!==void 0)&&(this.selected=null,this.allChanges=!1),super.willUpdate(e)}source(){let e={instance_id:this.instanceId,ieee:this.ieee};return this.period!=="24h"&&(e.period=this.period),this.watch(this.ctx.store.query("routing/device",e))}renderSafe(){let{i18n:e}=this.ctx,t=this.source(),r=t.data;return o`<azd-card>
            <div class="top">
                <div>
                    <h2>${e.t("route.title")}</h2>
                    <p class="muted small">
                        ${e.t("route.subtitle")}${r?` · ${e.t("state.as_of",{time:e.dateTime(r.generated_at)})}`:""}
                    </p>
                </div>
            </div>
            ${r?this.renderData(r,t.stale):this.renderWaiting(t)}
        </azd-card>`}renderWaiting(e){return f(this.ctx,e.error,{failed:"route.load_failed"})}renderData(e,t){let{i18n:r}=this.ctx,C=this.selected===null?void 0:e.history.chains[this.selected];return o`<div class=${t?"stale":""}>
            ${this.renderBanners(e,C)}
            <div class="layout">
                <div>${C?this.renderChainPath(e,C):this.renderPath(e)}</div>
                <div>${this.renderFacts(e)} ${this.renderTiles(e)}</div>
            </div>
            ${$2(this.ctx,this.instanceId,this.ieee,"route",this.deviceNames(this.instanceId))}
            ${this.renderHistory(e)} ${this.renderChanges(e.history.changes)}
            <p class="muted small note">${r.t("route.sources_note")}</p>
        </div>`}renderBanners(e,t){let{i18n:r}=this.ctx,C=[];t&&C.push(O("info",N,o`${r.t("route.selected_banner",{from:r.dateTime(t.spans?.[t.spans.length-1]?.start??t.first),to:r.dateTime(t.spans?.[t.spans.length-1]?.end??t.last)})}
                    <div><button class="btn secondary" type="button" @click=${()=>this.selected=null}>${r.t("route.show_current")}</button></div>`)),e.auto_period&&C.push(O("warn",q,r.t("route.auto_period",{changes:r.number(e.auto_period.changes)}))),e.history.banner&&e.history.deviating_pct!==null&&C.push(O("info",N,r.t("route.deviates_banner",{minutes:r.number(e.history.minutes_deviating),pct:r.number(e.history.deviating_pct)})));let a=e.parent.hint;return e.parent.applicable&&a?.code==="parent_unknown"&&C.push(O("info",N,r.t(e.parent.child_entries?.state==="not_reported"?"route.parent_hint_tables":"route.parent_hint",{heard:a.last_heard?r.ago(a.last_heard,e.generated_at):r.t("diag.unknown_time")}))),!e.history.complete&&e.history.raw_from&&e.history.raw_from>e.start&&C.push(O("info",N,r.t("route.history_incomplete",{from:r.dateTime(e.history.raw_from)}))),e.hops.state==="not_supported"&&C.push(O("info",N,r.t("route.not_supported"))),o`${C}`}nodeRole(e,t,r,C,a){let{i18n:V}=this.ctx;if(r===0){let d=e.role?V.t(`route.role.${e.role}`):V.t("route.role.unknown");return o`${V.t("route.node.device_line",{role:d})}`}if(C&&t.kind==="coordinator")return o`${V.t("route.node.target")}`;let n=e.parent,L=r===1&&n.applicable&&n.value!==null&&n.value===t.id,s=C?M:e.last_hop.latest?.value===t.id?o`<span>${V.t("route.node.last_hop")}</span>`:M;return o`${L?o`<span class="tag ${n.reliability==="suspected"?"info":""}"
                      >${n.reliability==="suspected"?V.t("route.parent_presumed"):V.t("route.parent")}</span
                  >`:M}<span>${T8(V,a)}</span>${s}`}renderNodes(e,t,r){let{i18n:C}=this.ctx;return o`<ol class="path" aria-label=${C.t("route.path_label")}>
            ${t.map((a,V)=>{let n=V===t.length-1,L=V===1&&e.parent.applicable&&e.parent.value===a.id,s=V===0?"device":a.kind==="coordinator"?"coordinator":L?"parent":"";return o`<li class="node">
                        <span class="dot-node ${s}" aria-hidden="true"></span>
                        <div>
                            <div class="node-name">${B1(C,a)}</div>
                            <div class="node-role">${this.nodeRole(e,a,V,n,r[V-1])}</div>
                        </div>
                    </li>
                    ${n?M:this.renderSection(e,r[V])}`})}
        </ol>`}renderPath(e){let t=e.path,r=1,C=!0,a=t.segments.map(V=>{let n={segment:V,hop:r,exact:C};return V.unknown&&V.unknown_hops===null&&(C=!1),r+=V.unknown?V.unknown_hops??1:1,n});return this.renderNodes(e,t.nodes,a)}renderChainPath(e,t){let r=e.path.nodes[0]??{id:e.ieee,ieee:e.ieee,name:e.name,kind:"device"},C=e.path.nodes[e.path.nodes.length-1]??{id:"coordinator",ieee:null,name:null,kind:"coordinator"},a=[r,...t.nodes,C],V=t.record_times?.[t.record_times.length-1]??t.last,n=a.slice(0,-1).map((L,s)=>({hop:s+1,exact:!0,segment:{from:L.id,to:a[s+1]?.id??"",from_node:L,to_node:a[s+1],source:"route_record",observed_at:V,age_ms:null,reliability:"confirmed",claims:[],conflicts:[],unknown:!1,unknown_hops:null,link:{state:"unknown",reason:"needs_neighbor_or_routing_table"}}}));return this.renderNodes(e,a,n)}renderSection(e,t){if(!t)return M;let{i18n:r}=this.ctx,C=t.segment,a=C.unknown&&C.unknown_hops&&C.unknown_hops>1,V=t.exact?a?r.t("route.hops_label",{from:r.number(t.hop),to:r.number(t.hop+(C.unknown_hops??1)-1)}):r.t("route.hop_label",{n:r.number(t.hop)}):r.t("route.hop_label_unnumbered"),n=E4(C.reliability);return o`<li class="section" aria-label=${V}>
            <span class="line ${C.unknown?"unknown":""}" aria-hidden="true"></span>
            <div class="body">
                <div class="hop">${V}</div>
                ${C.unknown?o`<div>${r.t("route.section_unknown",{why:r.t(`route.why.${e.path.kind==="unknown"?"no_path_data":"no_route_record"}`)})}</div>`:this.renderLink(C.link,C,e.generated_at)}
                <span class="origin ${n}">${B4(r,C,e.generated_at)}</span>
                ${C.reliability==="contradictory"&&C.claims.length?o`<ul class="claims">
                              ${C.claims.map(L=>o`<li>
                                      ${r.t("route.claim",{source:w5(r,L.source),value:this.valueName(e,L.value),time:r.ago(L.observed_at,e.generated_at)})}
                                  </li>`)}
                          </ul>`:M}
            </div>
        </li>`}valueName(e,t){let{i18n:r}=this.ctx;return t==="self"?r.t("route.direct"):B1(r,this.nodeOf(e,t))}nodeOf(e,t){return[...e.path.nodes,...e.route?.relays??[],...e.history.chains.flatMap(C=>C.nodes)].find(C=>C.id===t)??(t==="coordinator"?{id:t,ieee:null,name:null,kind:"coordinator"}:{id:t,ieee:t.startsWith("0x")?t:null,name:null,kind:t.startsWith("nwk:")?"unresolved":"relay"})}renderLink(e,t,r){let{i18n:C}=this.ctx;if(e.state==="ok"&&typeof e.lqi=="number"){let a=B1(C,t.to_node),V=B1(C,t.from_node),n=t.to_node.kind==="coordinator"?D1(this.ctx,this.instanceId,this.ieee,t.from_node.ieee):null,L=o`${_5(C,e.level)}
                <strong>${C.t("route.lqi_value",{value:C.number(e.lqi)})}</strong>
                ${e.level?C.t(`route.lqi.${e.level}`):M}${T2(this.ctx,n,r)}`;if(e.source==="neighbor_table"){let s=e.by??{},d=(p,l,c)=>{let m=s[p.ieee??p.id];return typeof m=="number"?C.t("route.link.hears",{owner:c,other:l,value:C.number(m)}):C.t("route.link.not_reported",{owner:c,other:l})};return o`<div>
                    ${L} · ${C.t("route.link.weaker")}
                    <div class="small">${d(t.to_node,V,a)} · ${d(t.from_node,a,V)}</div>
                    <div class="small muted">
                        ${C.t("route.link.table_origin",{ago:e.observed_at?C.ago(e.observed_at,r):C.t("diag.unknown_time")})}
                    </div>
                </div>`}return o`<div>
                ${L} · ${C.t("route.receiver_hears",{receiver:a,sender:V})}
                <span class="reverse">· ${C.t("route.reverse_unknown")}</span>
                <div class="small muted">
                    ${C.t("route.link.coordinator_origin",{count:C.number(e.n??0)})}
                </div>
            </div>`}return o`<div>
            ${_5(C,null)} ${C.t("route.signal_unknown")}
            <span class="muted">(${_2(C,e.reason)})</span>
        </div>`}renderFacts(e){let{i18n:t}=this.ctx,r=e.route,C=e.path;return o`<dl class="facts">
            <dt>${t.t("route.fact.path")}</dt>
            <dd>
                ${this.pathText(e)}
                <span class="sub">${t.t("route.fact.direction")}</span>
                ${C.route_superseded&&r?o`<span class="sub">${t.t("route.fact.superseded",{chain:y5(t,r.relays)})}</span>`:M}
            </dd>
            <dt>${t.t("route.fact.hops")}</dt>
            <dd>${D4(t,e)}</dd>
            <dt>${t.t("route.fact.parent")}</dt>
            <dd>${this.renderParent(e)}</dd>
            <dt>${t.t("route.fact.last_hop")}</dt>
            <dd>${this.renderLastHop(e)}</dd>
            <dt>${t.t("route.fact.signal")}</dt>
            <dd>${this.signalFact(e)}</dd>
            ${e.route_searches.count>0?o`<dt>${t.t("route.fact.searches")}</dt>
                          <dd>${t.t("route.fact.searches_value",{count:t.number(e.route_searches.count)})}</dd>`:M}
        </dl>`}pathText(e){let{i18n:t}=this.ctx,r=e.route;return e.path.kind==="route_record"&&r?t.t("route.fact.path_route",{time:t.dateTime(r.observed_at),ago:t.ago(r.observed_at,e.generated_at)}):e.path.kind==="last_hop"?t.t("route.fact.path_last_hop"):t.t("route.fact.path_unknown")}fitsKey(e){let t=e.last_hop.latest,r=e.route;if(!t||!r)return null;if(r.stale_reason)return"route.fact.differs";let C=r.relays[r.relays.length-1]?.id;return t.value===C||t.value==="self"&&!C?"route.fact.fits":t.observed_at<=r.observed_at?"route.fact.older":"route.fact.differs_now"}renderParent(e){let{i18n:t}=this.ctx,r=e.generated_at,C=e.parent;return C.applicable?C.value!==null?o`${B1(t,C.node)}
                <span class="sub"
                    >${u3(t,C.reliability)} · ${w5(t,C.source)}${C.observed_at?` · ${t.ago(C.observed_at,r)}`:""}</span
                >
                ${C.suspected_reason?o`<span class="sub">${t.t(`route.suspected.${C.suspected_reason}`)}</span>`:M}`:o`${u3(t,C.reliability)}
            <span class="sub"
                >${C.reliability==="contradictory"?(C.claims??[]).map(a=>t.t("route.claim",{source:w5(t,a.source),value:this.valueName(e,a.value),time:t.ago(a.observed_at,r)})).join(" · "):t.t("route.fact.parent_none")}</span
            >`:t.t("route.fact.parent_na")}renderLastHop(e){let{i18n:t}=this.ctx,r=e.last_hop.latest;if(e.last_hop.state==="not_supported")return t.t("route.hops.not_supported");if(!r)return t.t("route.hops.no_data");let C=this.fitsKey(e);return o`${this.valueName(e,r.value)} ·
            ${t.ago(r.observed_at,e.generated_at)}
            ${C===null?M:o`<span class="sub">${t.t(C)}</span>`}`}signalFact(e){let{i18n:t}=this.ctx,r=e.path.segments,C=r.filter(V=>V.link.state==="ok").length;if(r.length&&C>0)return o`${t.t("route.fact.signal_measured",{count:t.number(C),total:t.number(r.length)})}`;let a=r.find(V=>!V.unknown)?.link.reason??"needs_neighbor_or_routing_table";return o`${t.t("route.signal_unknown")}<span class="sub">${_2(t,a)}</span>`}renderTiles(e){let{i18n:t}=this.ctx,r=F4(e),C=I4(e.history.chains),a=e.history.changes.length,V=(L,s,d)=>o`<div class="tile"><div class="label">${L}</div><div class="value">${s}</div><div class="sub">${d}</div></div>`,n=t.t("value.missing");return o`<div class="tiles">
            ${V(t.t("route.tile.chains"),t.number(e.history.chains.length),t.t("route.tile.chains_sub"))}
            ${V(t.t("route.tile.changes"),a>=50?t.t("route.tile.changes_many",{count:t.number(a)}):t.number(a),t.t("route.tile.changes_sub",{period:this.periodName(e)}))}
            ${V(t.t("route.tile.hops"),r?r[0]===r[1]?t.number(r[0]):`${t.number(r[0])}–${t.number(r[1])}`:n,t.t("route.tile.hops_sub"))}
            ${V(t.t("route.tile.phase"),C===null?n:k1(t,C),t.t("route.tile.phase_sub"))}
        </div>`}periodName(e){let{i18n:t}=this.ctx;return e.period?t.t(`route.period.${e.period}`):t.t("route.period.custom")}renderHistory(e){let{i18n:t}=this.ctx,r=e.history,{start:C,end:a}=e,{common:V,rare:n}=N4(r.chains),L=Q4(C,a),s=r.chains.length===0?r.last_hops??[]:[];return o`<h3>
                ${t.t("route.history")}
                <span class="muted small">${t.t("route.history_range",{from:t.dateTime(C),to:t.dateTime(a)})}</span>
            </h3>
            <div class="rows">
                ${r.unknown_before&&r.chains.length?this.trackRow(o`${t.t("route.before_first")}<span class="sub">${k1(t,r.unknown_before)}</span>`,o`<span class="span unknown" style=${R2(C,C+r.unknown_before,C,a)}></span>`,t.t("route.before_first")):M}
                ${V.map(d=>this.chainRow(e,d))}
                ${n.length?o`<details class="rare">
                              <summary>${t.t("route.rare",{count:t.number(n.length)})}</summary>
                              <div class="rows">${n.map(d=>this.chainRow(e,d))}</div>
                          </details>`:M}
                ${s.map(d=>this.lastHopRow(e,d))}
                ${r.chains.length===0&&s.length===0?o`<p class="muted">${t.t("route.history_empty")}</p>`:M}
                ${r.minutes_with_frames>0&&r.chains.length?this.stripeRow(e):M}
                ${this.trackRow(o``,o``,"",o`<div class="axis" aria-hidden="true">
                        ${L.map(d=>o`<span style=${R2(d,null,C,a)}>${this.time(d,a-C)}</span>`)}
                    </div>`)}
            </div>
            ${this.renderLegend(e,s.length>0)}`}time(e,t){let r=new Date(e),C=t>2*864e5?{day:"2-digit",month:"2-digit"}:{hour:"2-digit",minute:"2-digit"};return r.toLocaleString(this.ctx.i18n.language,C)}trackRow(e,t,r,C){return o`<div class="track-row">
            <div class="track-label">${e}</div>
            ${C??o`<div class="track" role="img" aria-label=${r}>${t}</div>`}
        </div>`}chainRow(e,t){let{i18n:r}=this.ctx,C=e.history.chains.indexOf(t),a=y5(r,t.nodes),V=r.t("route.chain_line",{hops:r.number(t.hops),share:O2(r,t.share),records:r.number(t.records),time:k1(r,t.duration_ms)}),n=this.selected===C,{start:L,end:s}=e,d=o`${(t.spans??[]).map(l=>o`<span
                    class="span ${t.current?"current":""}"
                    style=${R2(l.start,l.end,L,s)}
                ></span>`)}${(t.record_times??[]).map(l=>o`<span class="record" style=${R2(l,null,L,s)}></span>`)}`,p=o`${t.current?o`<span>${a}</span>`:o`<button type="button" aria-pressed=${n?"true":"false"} title=${r.t("route.select_chain")} @click=${()=>this.selected=n?null:C}>
                      ${a}
                  </button>`}
            ${t.current?o`<span class="tag">${r.t("route.current")}</span>`:M}
            ${n?o`<span class="tag info">${r.t("route.selected")}</span>`:M}
            <span class="sub">${V}</span>`;return o`<div class="track-row">
            <div class="track-label">${p}</div>
            <div class="track ${n?"selected":""}" role="img" aria-label=${`${a}: ${V}`}>${d}</div>
        </div>`}lastHopRow(e,t){let{i18n:r}=this.ctx,{start:C,end:a}=e,V=t.value==="self"?r.t("route.direct"):r.t("route.via_last_hop",{name:B1(r,t.node)}),n=r.t("route.last_hop_line",{count:r.number(t.count),time:r.dateTime(t.last)});return this.trackRow(o`${V}<span class="sub">${n}</span>`,o`${t.minutes.map(L=>o`<span class="span" style=${R2(L,L+6e4,C,a)}></span>`)}`,`${V}: ${n}`)}stripeRow(e){let{i18n:t}=this.ctx,r=e.history,{start:C,end:a}=e,V=t.t("route.stripe_line",{minutes:t.number(r.minutes_with_frames),deviating:t.number(r.minutes_deviating)});return this.trackRow(o`${t.t("route.stripe")}<span class="sub">${V}</span>`,o`${r.stripe.filter(n=>n.state!=="no_data").map(n=>o`<span
                            class="run ${n.state}"
                            style=${R2(n.start,n.end,C,a)}
                        ></span>`)}`,`${t.t("route.stripe")}: ${V}`)}renderLegend(e,t){let{i18n:r}=this.ctx;return t?o`<div class="legend"><span><i class="former"></i>${r.t("route.legend.last_hop_minute")}</span><span>${r.t("route.legend.no_chain")}</span></div>`:e.history.chains.length===0?o``:o`<div class="legend">
            <span><i class="current"></i>${r.t("route.legend.current")}</span>
            <span><i class="former"></i>${r.t("route.legend.former")}</span>
            <span>○ ${r.t("route.legend.record")}</span>
            <span><i class="unknown"></i>${r.t("route.legend.unknown")}</span>
            <span><i class="match"></i>${r.t("route.legend.match")}</span>
            <span><i class="deviates"></i>${r.t("route.legend.deviates")}</span>
            <span><i class="no_route"></i>${r.t("route.legend.no_route")}</span>
        </div>`}renderChanges(e){let{i18n:t}=this.ctx;if(e.length===0)return M;let C=(this.allChanges?e:e.slice(0,U4)).map((V,n)=>({c:V,before:e[n+1]})),a=(V,n,L)=>({label:t.t(`route.changes.${V}`),cell:n,cls:L,named:!0});return o`<h3>${t.t("route.changes")}</h3>
            <div class="table-scroll">
                ${r2("changes stack",[a("time",({c:V})=>t.dateTime(V.at)),a("from",({c:V})=>y5(t,V.from)),a("to",({c:V})=>y5(t,V.to)),a("held",({c:V,before:n})=>n?k1(t,V.at-n.at):t.t("value.missing"),"num")],C)}
            </div>
            ${e.length>U4?o`<button class="link" type="button" aria-expanded=${this.allChanges?"true":"false"} @click=${()=>this.allChanges=!this.allChanges}>
                          ${this.allChanges?t.t("route.changes.less"):t.t("route.changes.all",{count:t.number(e.length)})}
                      </button>`:M}`}};z2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},period:{state:!0},selected:{state:!0},allChanges:{state:!0}},z2.styles=[g,k5,v`
            .top {
                display: flex;
                flex-wrap: wrap;
                justify-content: space-between;
                align-items: flex-start;
                gap: 8px 16px;
                margin-bottom: 12px;
            }
            h2,
            h3 {
                margin: 0;
                font-weight: 500;
            }
            h2 {
                font-size: 1.15rem;
            }
            h3 {
                font-size: 1rem;
                margin: 20px 0 8px;
            }
            .track-label button:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 1px;
            }
            .banner {
                margin-bottom: 12px;
            }
            .layout {
                display: grid;
                grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
                gap: 16px 32px;
            }
            @media (max-width: 900px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            ol.path {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ol.path li.node {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 10px;
            }
            .dot-node {
                width: 16px;
                height: 16px;
                border-radius: 50%;
                border: 2px solid var(--secondary-text-color, #616161);
                margin: 2px 0 0 2px;
                box-sizing: border-box;
                background: var(--card-background-color, #fff);
            }
            .dot-node.device {
                background: var(--primary-text-color, #212121);
                border-color: var(--primary-text-color, #212121);
            }
            .dot-node.parent {
                border-color: var(--primary-color, #03a9f4);
            }
            .dot-node.coordinator {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 30%, transparent);
                border-color: var(--primary-color, #03a9f4);
            }
            .dot-node.unknown {
                border-style: dashed;
            }
            .node-name {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            .node-name.unknown {
                font-style: italic;
            }
            .node-role {
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                display: flex;
                flex-wrap: wrap;
                gap: 4px 8px;
                align-items: center;
            }
            .tag {
                display: inline-block;
                padding: 0 8px;
                border-radius: 10px;
                font-size: 0.75rem;
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
                color: var(--primary-text-color, #212121);
            }
            .tag.info {
                background: color-mix(in srgb, var(--info-color, #039be5) 14%, transparent);
            }
            .tag.warn {
                background: color-mix(in srgb, var(--warning-color, #ffa600) 22%, transparent);
            }
            .section {
                display: grid;
                grid-template-columns: 24px minmax(0, 1fr);
                gap: 0 10px;
                margin: 4px 0 6px;
            }
            .section .line {
                justify-self: center;
                width: 2px;
                background: var(--divider-color, #d0d0d0);
                min-height: 100%;
            }
            .section .line.unknown {
                background: repeating-linear-gradient(
                    to bottom,
                    var(--divider-color, #c0c0c0) 0 4px,
                    transparent 4px 8px
                );
            }
            .section .body {
                padding: 6px 0;
                font-size: 0.875rem;
                overflow-wrap: anywhere;
            }
            .hop {
                font-size: 0.7rem;
                letter-spacing: 0.04em;
                color: var(--secondary-text-color, #616161);
                text-transform: uppercase;
            }
            .origin {
                display: inline-block;
                margin-top: 2px;
                padding: 0 6px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 6px;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
            }
            .origin.warn {
                border-color: color-mix(in srgb, var(--warning-color, #ffa600) 60%, transparent);
            }
            .origin.info {
                border-style: dashed;
            }
            .claims {
                margin: 4px 0 0;
                padding-left: 18px;
                font-size: 0.8rem;
            }
            .reverse {
                color: var(--secondary-text-color, #616161);
                font-size: 0.8rem;
            }
            dl.facts {
                margin: 0;
            }
            .sub {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .tiles {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 8px;
                margin-top: 12px;
            }
            .tile {
                border-radius: 10px;
                padding: 10px 12px;
                background: var(--secondary-background-color, #f2f4f7);
            }
            .tile .label {
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .tile .value {
                font-size: 1.4rem;
                line-height: 1.3;
            }
            .tile .sub {
                font-size: 0.75rem;
            }
            .rows {
                display: grid;
                gap: 6px;
            }
            .track-row {
                display: grid;
                grid-template-columns: minmax(160px, 0.8fr) minmax(0, 2fr);
                gap: 2px 16px;
                align-items: center;
            }
            @media (max-width: 700px) {
                .track-row {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .track-label {
                font-size: 0.875rem;
                overflow-wrap: anywhere;
                min-width: 0;
            }
            .track-label button {
                font: inherit;
                text-align: left;
                padding: 0;
                border: none;
                background: none;
                color: inherit;
                cursor: pointer;
                overflow-wrap: anywhere;
            }
            .track-label button:hover {
                text-decoration: underline;
            }
            .track {
                position: relative;
                height: 18px;
                border-radius: 4px;
                background: var(--secondary-background-color, #f2f4f7);
                overflow: hidden;
            }
            .track.selected {
                outline: 2px solid var(--primary-color, #03a9f4);
            }
            .track .span {
                position: absolute;
                top: 3px;
                bottom: 3px;
                min-width: 3px;
                border-radius: 3px;
                background: var(--disabled-text-color, #9e9e9e);
            }
            .track .span.current {
                background: var(--primary-color, #03a9f4);
            }
            .track .span.unknown {
                background: repeating-linear-gradient(
                    135deg,
                    var(--disabled-text-color, #9e9e9e) 0 2px,
                    transparent 2px 6px
                );
            }
            .track .record {
                position: absolute;
                top: 50%;
                width: 6px;
                height: 6px;
                margin: -4px 0 0 -4px;
                border-radius: 50%;
                border: 1px solid var(--primary-text-color, #212121);
                background: var(--card-background-color, #fff);
            }
            .track .run {
                position: absolute;
                top: 3px;
                bottom: 3px;
                min-width: 2px;
            }
            .track .run.match,
            .legend .match {
                background: color-mix(in srgb, var(--success-color, #43a047) 60%, transparent);
            }
            .track .run.deviates,
            .legend .deviates {
                background: repeating-linear-gradient(
                    135deg,
                    var(--warning-color, #ffa600) 0 3px,
                    color-mix(in srgb, var(--warning-color, #ffa600) 55%, transparent) 3px 5px
                );
            }
            .track .run.no_route,
            .legend .no_route {
                background: var(--disabled-text-color, #bdbdbd);
            }
            .axis {
                position: relative;
                height: 18px;
                font-size: 0.75rem;
                color: var(--secondary-text-color, #616161);
            }
            .axis span {
                position: absolute;
                transform: translateX(-50%);
                white-space: nowrap;
            }
            .axis span:first-child {
                transform: none;
            }
            .axis span:last-child {
                transform: translateX(-100%);
            }
            .legend {
                display: flex;
                flex-wrap: wrap;
                gap: 6px 16px;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                margin-top: 8px;
            }
            .legend i {
                display: inline-block;
                width: 16px;
                height: 8px;
                border-radius: 2px;
                margin-right: 6px;
                vertical-align: middle;
            }
            .legend .current {
                background: var(--primary-color, #03a9f4);
            }
            .legend .former {
                background: var(--disabled-text-color, #9e9e9e);
            }
            .legend .unknown {
                background: repeating-linear-gradient(
                    135deg,
                    var(--disabled-text-color, #9e9e9e) 0 2px,
                    transparent 2px 6px
                );
            }
            details.rare summary {
                cursor: pointer;
                font-size: 0.875rem;
                padding: 4px 0;
            }
            table.changes td,
            table.changes th {
                overflow-wrap: anywhere;
            }
            .note {
                margin-top: 12px;
            }
        `];var $8=5,R8=["attention","watch","insufficient","ok"],z8={critical:h1,warning:q,watch:f1,insufficient:l1,ok:d1};function O5(H,i){return o`<span class="chip cat ${k4(i)}" data-category=${i}
        ><svg viewBox="0 0 24 24" aria-hidden="true"><path d=${z8[i]}></path></svg>${H.i18n.t(`diag.category.${i}`)}</span
    >`}var T5=v`
    .chip.cat {
        white-space: nowrap;
    }
    .chip.cat svg {
        width: 16px;
        height: 16px;
        flex: none;
        fill: currentColor;
    }
    .chip.cat.bad svg {
        color: var(--error-color, #db4437);
    }
    .chip.cat.warn svg {
        color: var(--warning-color, #ffa600);
    }
    .chip.cat.watch {
        border-style: dashed;
    }
    .chip.cat.ok svg {
        color: var(--success-color, #43a047);
    }
    .chip.cat.unknown svg {
        color: var(--secondary-text-color, #616161);
    }
`;function C2(H,i,e,t=!0){return H.store.query("diagnostics/evaluate",{instance_id:i,period:e,include_devices:t})}var G={search:"",shown:{},okOpen:!1,focusKey:"",opened:null};function N0(H,i,e,t){let r=`${i}/${e}`;G.opened={key:r,from:t},G.focusKey=t.view==="diagnosis"?r:"";let C=t.view==="diagnosis"?t.filter:void 0;H.navigate({view:"diagnosis",stop:"devices",instanceId:i,ieee:e,...C?{filter:C}:{}})}var P2=class extends h{constructor(){super(...arguments);this.route={view:"diagnosis",stop:"devices"};this.period="24h";this.onPeriod=e=>{let t=e.detail;t!==this.period&&(this.period=t)}}connectedCallback(){super.connectedCallback(),this.period=o1(this.ctx?.platform.storage??void 0),window.addEventListener(Y,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod),G.focusKey=""}updated(e){super.updated(e),!this.route.ieee&&G.focusKey&&((this.renderRoot.querySelector(`a.row[data-key="${CSS.escape(G.focusKey)}"]`)??this.renderRoot.querySelector("input.search"))?.focus(),G.focusKey="")}periodText(){return this.ctx.i18n.t("diag.period",{period:this.ctx.i18n.t(`metrics.period.short.${this.period}`)})}renderSafe(){let{i18n:e,store:t}=this.ctx,r=t.status.state;if(!r.data)return this.waiting(r);let C=m1(this.ctx);if(C.length===0)return o`<p class="muted empty">${e.t("devices.no_instances")}</p>`;let a=C.map(p=>({instance:p,state:this.watch(C2(this.ctx,p.id,this.period))})),V=c3(a.map(p=>p.state.data?.counts)),n=a.flatMap(({instance:p,state:l})=>(l.data?.devices??[]).map(c=>({instance:p,device:c}))).sort((p,l)=>c1.indexOf(p.device.category)-c1.indexOf(l.device.category)),L=a.some(p=>p.state.loading),s=a.filter(p=>p.state.data===void 0),d=this.route.ieee?n.find(p=>p.instance.id===this.route.instanceId&&p.device.ieee===this.route.ieee):void 0;return o`
            <azd-card>${this.renderHead(a.map(p=>p.state),V,L)}</azd-card>
            ${this.renderStops(V,a.some(p=>p.state.data===void 0&&p.state.error&&!p.state.loading),C)}
            ${this.route.stop==="routers"?o`<azd-routers .ctx=${this.ctx} .rev=${this.rev} .period=${this.period}></azd-routers>`:this.route.stop==="coordinator"?o`<azd-coordinator .ctx=${this.ctx} .rev=${this.rev}></azd-coordinator>`:o`${s.map(({instance:p,state:l})=>o`<azd-card>${this.waiting(l,C.length>1?p.name:"")}</azd-card>`)}
                      ${s.length===a.length?M:o`<azd-card class=${L?"busy":""} aria-busy=${L?"true":"false"}>${this.renderList(n,C.length>1)}</azd-card>`}`}
            ${this.route.ieee?o`<azd-diagnosis-sheet
                          .ctx=${this.ctx}
                          .rev=${this.rev}
                          .row=${d??null}
                          .loading=${s.length>0}
                          .periodText=${this.periodText()}
                          .instanceId=${this.route.instanceId??""}
                          .ieee=${this.route.ieee}
                          @sheet-close=${()=>this.closePanel()}
                      ></azd-diagnosis-sheet>`:M}
        `}waiting(e,t=""){return f(this.ctx,e.error,{failed:"diag.load_failed",prefix:t?`${t}: `:""})}renderHead(e,t,r){let{i18n:C}=this.ctx,a=e.every(m=>m.data!==void 0),V=!a&&e.some(m=>m.data===void 0&&m.error&&!m.loading),n=w4(t),L={attention:h1,watch:f1,ok:d1,none:l1}[n],s=Math.max(0,...e.map(m=>m.data?.generated_at??0)),d=e.map(m=>m.data?.restart).find(Boolean),p=e.reduce((m,u)=>m+(u.data?.findings.length??0),0),l=V?C.t("diag.load_failed"):C.t("state.loading"),c=a?n==="none"?C.t("diag.verdict.none_line"):C.t("diag.verdict.line",{critical:C.number(t?.critical??0),warning:C.number(t?.warning??0),watch:C.number(t?.watch??0),ok:C.number(t?.ok??0),insufficient:C.number(t?.insufficient??0)}):l;return o`<div class="head">
            <div class="verdict" aria-busy=${r?"true":"false"}>
                <azd-icon class=${a?n:"none"} .path=${L}></azd-icon>
                <div>
                    <h2>${a?C.t(`diag.verdict.${n}`):l}</h2>
                    <p class="muted small">${c}</p>
                    <p class="muted small">
                        ${this.periodText()}${s?` · ${C.t("state.as_of",{time:C.dateTime(s)})}`:""}
                        ${d?o` · ${C.t("diag.restart",{time:C.dateTime(d.at),cause:C.t(`diag.restart.${d.cause}`)})}`:M}
                        ${p>0?o` · ${C.t("diag.findings",{count:C.number(p)})}`:M}
                    </p>
                </div>
            </div>
        </div>`}renderStops(e,t,r){let{i18n:C}=this.ctx,a={view:"diagnosis",stop:"devices"},V={view:"diagnosis",stop:"routers"},n=r.map(l=>this.watch(this.ctx.store.query("routing/routers",{instance_id:l.id,period:this.period}))),L=n.map(l=>l.data),s=L.filter(l=>l?.state==="ok"),d=n.some(l=>l.error&&!l.data)?C.t("routers.load_failed"):L.every(l=>l!==void 0)?s.length===0?C.t(`routers.state.${L[0]?.state??"no_data"}`):C.t("diag.stop.routers.line",{routers:C.number(s.reduce((l,c)=>l+(c?.routers.filter(m=>(m.observed??0)>0).length??0),0)),bottlenecks:C.number(s.reduce((l,c)=>l+(c?.bottlenecks.length??0),0))}):C.t("state.loading"),p=e?C.t("diag.stop.devices.line",{attention:C.number(e.critical+e.warning),watch:C.number(e.watch)}):C.t(t?"diag.load_failed":"state.loading");return o`<nav class="stops" aria-label=${C.t("diag.stops")}>
            <a
                href=${B(a,this.ctx.platform.basePath)}
                aria-current=${this.route.stop==="devices"?"page":"false"}
                @click=${l=>C1(this.ctx,l,a)}
            >
                <azd-icon .path=${x1}></azd-icon>
                <span>
                    <strong>${C.t("diag.stop.devices")}</strong>
                    <span class="line">${p}</span>
                </span>
            </a>
            <a
                href=${B(V,this.ctx.platform.basePath)}
                aria-current=${this.route.stop==="routers"?"page":"false"}
                @click=${l=>C1(this.ctx,l,V)}
            >
                <azd-icon .path=${J1}></azd-icon>
                <span>
                    <strong>${C.t("diag.stop.routers")}</strong>
                    <span class="line">${d}</span>
                </span>
            </a>
            ${Z4(this.ctx,r,this.route.stop==="coordinator")}
        </nav>`}renderList(e,t){let{i18n:r}=this.ctx,C=this.route.filter,a=G.search.trim().toLowerCase(),V=e.filter(L=>C&&L.device.category!==C?!1:a?[L.device.name,L.device.ieee,t?L.instance.name:""].join(" ").toLowerCase().includes(a):!0),n=R8.map(L=>({group:L,rows:V.filter(s=>_4(s.device.category)===L)})).filter(L=>L.rows.length>0);return o`
            ${C?o`<p class="filter-note">
                          ${r.t("diag.filtered",{category:r.t(`diag.category.${C}`)})}
                          ${_(this.ctx,{view:"diagnosis",stop:"devices"},r.t("diag.filter_clear"))}
                      </p>`:M}
            <div class="search-wrap">
                <azd-icon .path=${M5}></azd-icon>
                <input
                    class="search"
                    type="search"
                    .value=${G.search}
                    placeholder=${r.t("diag.search")}
                    aria-label=${r.t("diag.search")}
                    @input=${L=>{G.search=L.target.value,this.requestUpdate()}}
                    @keydown=${L=>{L.key==="Escape"&&G.search&&(L.preventDefault(),G.search="",L.target.value="",this.requestUpdate())}}
                />
            </div>
            <p class="muted small" aria-live="polite">
                ${r.t("diag.count",{shown:r.number(V.length),total:r.number(e.length)})}
            </p>
            ${e.length===0?o`<p class="muted empty">${r.t("diag.no_devices")}</p>`:V.length===0?o`<p class="muted empty">
                            ${r.t("diag.no_match")}
                            <button class="link" @click=${()=>this.clearSearch()}>${r.t("devices.reset_filters")}</button>
                        </p>`:n.map(L=>this.renderGroup(L.group,L.rows,t,!!a||!!C))}
        `}clearSearch(){G.search="",this.requestUpdate(),this.updateComplete.then(()=>this.renderRoot.querySelector("input.search")?.focus())}renderGroup(e,t,r,C){let{i18n:a}=this.ctx,V=o`<h3 id="g-${e}">${a.t(`diag.group.${e}`)} <span class="muted">(${a.number(t.length)})</span></h3>`;if(e==="ok"&&!C&&!G.okOpen)return o`<section class="group" aria-labelledby="g-${e}">
                ${V}
                <button class="link" aria-expanded="false" @click=${()=>this.openOk()}>
                    ${a.t("diag.ok_show",{count:a.number(t.length)})}
                </button>
            </section>`;let n=C||e==="ok"?t.length:G.shown[e]??$8,L=t.slice(0,n),s=t.length-L.length;return o`<section class="group" aria-labelledby="g-${e}">
            ${V}
            <ul class="rows">
                ${L.map(d=>o`<li>${this.renderRow(d,r)}</li>`)}
            </ul>
            ${s>0?o`<button class="link more" @click=${()=>this.showMore(e,n)}>
                          ${a.t("diag.more",{count:a.number(s)})}
                      </button>`:M}
        </section>`}showMore(e,t){G.shown[e]=Number.MAX_SAFE_INTEGER,this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelectorAll(`section[aria-labelledby="g-${e}"] a.row`)[t]?.focus()})}openOk(){G.okOpen=!0,this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelector('section[aria-labelledby="g-ok"] a.row')?.focus()})}renderRow(e,t){let{i18n:r}=this.ctx,C=e.device,a=E0(C),V=this.route.filter,n={view:"diagnosis",stop:"devices",instanceId:e.instance.id,ieee:C.ieee,...V?{filter:V}:{}},L=`${e.instance.id}/${C.ieee}`,s=C.category==="ok"?r.t("diag.ok_row"):a?p3(r,a.code):r.t(`diag.category.${C.category}`),d=C.category==="ok"?"":T4(r,a);return o`<a
            class="row"
            data-key=${L}
            href=${B(n,this.ctx.platform.basePath)}
            @click=${p=>Z1(p,()=>N0(this.ctx,e.instance.id,C.ieee,{view:"diagnosis",stop:this.route.stop??"devices",...V?{filter:V}:{}}))}
        >
            <span class="name">${$(r,C.name,C.ieee)}${t?o` <span class="muted small">· ${e.instance.name}</span>`:M}</span>
            ${O5(this.ctx,C.category)}
            <span class="why">${s}${d?` · ${d}`:""}</span>
        </a>`}closePanel(){let e=`${this.route.instanceId??""}/${this.route.ieee??""}`,t=G.opened?.key===e?G.opened.from:u5(this.route)??this.route;G.opened=null,G.focusKey=t.view==="diagnosis"?e:"",this.ctx.leave(t)}};P2.properties={...h.properties,route:{attribute:!1},period:{state:!0}},P2.styles=[g,T5,v`
            .head {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 12px 20px;
            }
            .verdict {
                display: flex;
                align-items: center;
                gap: 14px;
                flex: 1 1 320px;
                min-width: 0;
                --azd-icon-size: 40px;
            }
            .verdict h2 {
                margin: 0;
                font-size: 1.3rem;
                font-weight: 600;
            }
            .verdict p {
                margin: 2px 0 0;
            }
            .verdict azd-icon.attention {
                color: var(--error-color, #db4437);
            }
            .verdict azd-icon.watch {
                color: var(--warning-color, #ffa600);
            }
            .verdict azd-icon.ok {
                color: var(--success-color, #43a047);
            }
            .verdict azd-icon.none {
                color: var(--secondary-text-color, #616161);
            }
            .tools {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
            }
            /* Wraps instead of scrolling, so no stop is cut off on narrow screens. */
            nav.stops {
                display: flex;
                flex-wrap: wrap;
                gap: 12px;
                margin: 16px 0;
            }
            nav.stops a {
                flex: 1 1 200px;
                min-width: 0;
                display: flex;
                align-items: center;
                gap: 10px;
                min-height: 48px;
                padding: 6px 14px;
                border-radius: 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                color: var(--primary-text-color, #212121);
                text-decoration: none;
                background: var(--card-background-color, #fff);
            }
            nav.stops a[aria-current="page"] {
                border-color: var(--primary-color, #03a9f4);
                box-shadow: inset 0 0 0 1px var(--primary-color, #03a9f4);
            }
            nav.stops .line {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
            }
            .filter-note {
                display: flex;
                align-items: center;
                gap: 8px;
                flex-wrap: wrap;
                margin: 0 0 12px;
            }
            .search-wrap {
                position: relative;
                display: flex;
                flex: 1 1 260px;
                min-width: 0;
                margin-bottom: 12px;
            }
            .search-wrap azd-icon {
                position: absolute;
                left: 10px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--secondary-text-color, #616161);
                --azd-icon-size: 20px;
            }
            .search-wrap input.search {
                padding-left: 38px;
                width: 100%;
            }
            section.group {
                margin-bottom: 16px;
            }
            section.group h3 {
                margin: 0 0 8px;
                font-size: 1rem;
                font-weight: 500;
            }
            ul.rows {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.rows li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            a.row {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 2px 12px;
                padding: 10px 8px;
                color: inherit;
                text-decoration: none;
                border-radius: 8px;
            }
            a.row:hover {
                background: var(--secondary-background-color, #f5f5f5);
            }
            a.row:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: -2px;
            }
            a.row .name {
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            a.row .why {
                grid-column: 1 / -1;
                font-size: 0.875rem;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
            }
            .more {
                margin-top: 6px;
            }
            .busy {
                opacity: 0.6;
            }
            .empty {
                padding: 16px 0;
            }
        `];var E2=class extends h{constructor(){super(...arguments);this.row=null;this.loading=!1;this.settingsOpen=!1;this.periodText="";this.instanceId="";this.ieee="";this.level=null}firstUpdated(){let e=this.renderRoot.querySelector("dialog");e&&!e.open&&e.showModal()}deviceLevel(e){return this.level?.ieee!==e&&(this.level={kind:"device",ieee:e}),this.level}close(){this.dispatchEvent(new CustomEvent("sheet-close"))}renderSafe(){let{i18n:e}=this.ctx,t=this.row?.device,r=t?$(e,t.name,t.ieee):this.ieee;return o`<dialog
            aria-labelledby="sheet-title"
            @cancel=${C=>{C.preventDefault(),this.close()}}
        >
            <div class="inner">
                <div class="top">
                    <h2 id="sheet-title">${r}</h2>
                    <button class="icon-btn" aria-label=${e.t("action.close")} @click=${()=>this.close()}>
                        <azd-icon .path=${X1}></azd-icon>
                    </button>
                </div>
                ${t?this.renderBody(t):this.loading?o`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`:o`<p class="muted">${e.t("diag.not_rated")}</p>`}
            </div>
        </dialog>`}renderBody(e){let{i18n:t}=this.ctx,r=Date.now(),[C,...a]=e.reasons,V=e.category==="ok"?e.reasons:a,n=this.row?.instance.id??this.instanceId,L=this.ctx.store.query("diagnostics/config",{instance_id:n}),s=this.watch(L).data?.profiles,d=e.category==="ok"?t.t("diag.ok_sentence",{n:t.number(e.evidence.n)}):C?m3(t,C,this.periodText,r):t.t(`diag.category.${e.category}`),p=$4(t,e),l={view:"device",instanceId:n,ieee:e.ieee},c=e.profile.mode;return o`
            <div class="chips">${O5(this.ctx,e.category)}</div>
            <p class="cause" data-cause>${d}</p>
            ${V.length?o`<ul class="more">
                          ${V.map(m=>o`<li>${m3(t,m,"",r)}</li>`)}
                      </ul>`:M}
            ${e.recommendations.map(m=>o`<p class="banner info">${t.t(`diag.recommendation.${m.code}`)}</p>`)}
            ${e.excluded.length?o`<p class="muted small">
                          ${t.t("diag.excluded",{codes:e.excluded.map(m=>p3(t,m.code)).join(", ")})}
                      </p>`:M}
            ${p?o`<p class="muted small">${p}</p>`:M}
            <p class="muted small">
                ${t.t(`diag.rated_by.${c}`,{profile:_1(t,e.profile.id,s)})}
            </p>
            ${$2(this.ctx,n,e.ieee,"diagnosis",this.deviceNames(n))}
            <div class="links">
                ${_(this.ctx,l,t.t("diag.open_device"),"btn secondary")}
                ${_(this.ctx,{view:"map",instanceId:n,ieee:e.ieee},t.t("map.show_on_map"),"btn secondary")}
            </div>
            <details
                class="settings"
                ?open=${this.settingsOpen}
                @toggle=${m=>{this.isConnected&&(this.settingsOpen=m.target.open,this.requestUpdate())}}
            >
                <summary>${t.t("diag.settings.title")}</summary>
                ${this.settingsOpen?o`<azd-diag-settings
                              .ctx=${this.ctx}
                              .rev=${this.rev}
                              .instanceId=${n}
                              .level=${this.deviceLevel(e.ieee)}
                          ></azd-diag-settings>`:M}
            </details>
        `}};E2.properties={...h.properties,row:{attribute:!1},loading:{type:Boolean},periodText:{type:String},instanceId:{type:String},ieee:{type:String}},E2.styles=[g,T5,v`
            dialog {
                position: fixed;
                inset: 0 0 0 auto;
                margin: 0;
                width: min(460px, 100vw);
                max-width: 100vw;
                height: 100%;
                max-height: 100%;
                border: none;
                border-left: 1px solid var(--divider-color, #e0e0e0);
                padding: 0;
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                box-shadow: -4px 0 24px rgba(0, 0, 0, 0.18);
            }
            dialog::backdrop {
                background: rgba(0, 0, 0, 0.32);
            }
            .inner {
                display: flex;
                flex-direction: column;
                gap: 12px;
                padding: 16px 20px calc(20px + env(safe-area-inset-bottom, 0px));
            }
            .top {
                display: flex;
                align-items: flex-start;
                gap: 8px;
            }
            .top h2 {
                flex: 1;
                margin: 6px 0 0;
                font-size: 1.25rem;
                font-weight: 600;
                overflow-wrap: anywhere;
            }
            p {
                margin: 0;
            }
            p.cause {
                font-size: 1.02rem;
                line-height: 1.45;
            }
            ul.more {
                margin: 0;
                padding-left: 18px;
            }
            ul.more li {
                margin: 4px 0;
            }
            details.settings > summary {
                cursor: pointer;
                font-weight: 500;
                min-height: 40px;
                display: flex;
                align-items: center;
            }
            details.settings > summary::before {
                content: "";
                width: 7px;
                height: 7px;
                margin: 0 12px 0 2px;
                border-right: 2px solid currentColor;
                border-bottom: 2px solid currentColor;
                transform: rotate(-45deg);
                transition: transform 0.15s;
                flex: none;
            }
            details.settings[open] > summary::before {
                transform: rotate(45deg);
            }
            .links {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            @media (max-width: 870px) {
                dialog {
                    inset: auto 0 0 0;
                    width: 100vw;
                    height: auto;
                    max-height: 88vh;
                    border-left: none;
                    border-top: 1px solid var(--divider-color, #e0e0e0);
                    border-radius: 16px 16px 0 0;
                    box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.18);
                }
            }
        `];var B2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.period="24h";this.sheetOpen=!1;this.onPeriod=e=>{this.period=e.detail}}connectedCallback(){super.connectedCallback(),this.period=o1(this.ctx?.platform.storage??void 0),window.addEventListener(Y,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod)}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.query("diagnostics/evaluate",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})),r={view:"diagnosis",stop:"devices",instanceId:this.instanceId,ieee:this.ieee},C=t.data?.devices?.[0],a;if(!t.data)a=t.error?o`<p class="error-box" role="alert">${e.t("diag.load_failed")}</p>`:o`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;else if(!C)a=o`<p class="muted">${e.t("diag.not_rated")}</p>`;else{let V=E0(C),n=e.t("diag.period",{period:e.t(`metrics.period.short.${this.period}`)});a=o`<div class="chips">${O5(this.ctx,C.category)}</div>
                <p data-cause>
                    ${C.category==="ok"?e.t("diag.ok_sentence",{n:e.number(C.evidence.n)}):V?m3(e,V,n):M}
                </p>`}return o`<azd-card .heading=${e.t("diag.device_title")}>
            ${a}
            <p>
                <a
                    class="link"
                    href=${B(r,this.ctx.platform.basePath)}
                    @click=${V=>Z1(V,()=>this.sheetOpen=!0)}
                    >${e.t("diag.device_more")}</a
                >
            </p>
        </azd-card>
        ${this.sheetOpen?this.renderSheet(C??null,!t.data):M}`}renderSheet(e,t){let r=this.ctx.store.status.state.data?.instances.find(V=>V.id===this.instanceId),C=e&&r?{instance:r,device:e}:null,a=this.ctx.i18n.t("diag.period",{period:this.ctx.i18n.t(`metrics.period.short.${this.period}`)});return o`<azd-diagnosis-sheet
            .ctx=${this.ctx}
            .rev=${this.rev}
            .row=${C}
            .loading=${t}
            .periodText=${a}
            .instanceId=${this.instanceId}
            .ieee=${this.ieee}
            @sheet-close=${()=>this.sheetOpen=!1}
        ></azd-diagnosis-sheet>`}};B2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},period:{state:!0},sheetOpen:{state:!0}},B2.styles=[g,T5,v`
            p {
                margin: 8px 0 0;
            }
        `];var j4=["linkquality","last_seen"],Y4="azd.devices.columns.v1";function K4(H){return H?c1.indexOf(H):c1.length}function P8(H){try{let i=JSON.parse(H?.getItem(Y4)??"[]");return new Set(j4.filter(e=>Array.isArray(i)&&i.includes(e)))}catch{return new Set}}var i2={search:"",availability:"",type:"",area:"",diagnosis:"",sort:"diagnosis",descending:!1},E8=["name","area","availability","diagnosis","type","last_seen","linkquality"],D2=class extends h{constructor(){super(...arguments);this.tab="list";this.columns=new Set}connectedCallback(){super.connectedCallback(),this.columns=P8(this.ctx?.platform.storage)}update(e){let t=this.renderRoot,r=t?.activeElement?.closest("tbody tr")?t.activeElement:null;super.update(e),r?.isConnected&&!t?.activeElement&&r.focus({preventScroll:!0})}renderSafe(){let{i18n:e}=this.ctx,t=(r,C,a)=>({route:{view:"devices",tab:r},label:e.t(C),icon:a,current:r===this.tab});return o`${d2(this.ctx,e.t("devices.tabs"),[t("list","devices.tab.list",x1),t("groups","devices.tab.groups",L5),t("bindings","devices.tab.bindings",s5)])}
            ${this.renderTab()}`}renderTab(){let e=m1(this.ctx),t=this.ctx.store.status.state;return t.data?e.length===0?o`<p class="muted empty">${this.ctx.i18n.t("devices.no_instances")}</p>`:this.tab==="groups"?this.renderGroups(e):this.tab==="bindings"?this.renderBindings(e):this.renderList(e):f(this.ctx,t.error)}renderList(e){let{i18n:t,store:r}=this.ctx,C=e.map(A=>({instance:A,state:this.watch(r.query("device/list",{instance_id:A.id}))}));if(this.columns.has("linkquality"))for(let A of e)this.watch(r.query("zerostack/devices",{instance_id:A.id}));let a=o1(this.ctx.platform.storage??void 0),V=new Map,n=!1,L=!1;for(let A of e){let y=this.watch(C2(this.ctx,A.id,a));y.data?.devices&&(n=!0),!y.data&&!y.error&&(L=!0);for(let k of y.data?.devices??[])V.set(`${A.id} ${k.ieee}`,k.category)}let s=C.flatMap(({instance:A,state:y})=>(y.data??[]).filter(k=>k.type!=="Coordinator").map(k=>({...k,instance:A,category:V.get(`${A.id} ${k.ieee}`)}))),d=C.filter(A=>A.state.data===void 0),p=[...new Set(s.map(A=>A.area).filter(A=>!!A))].sort((A,y)=>A.localeCompare(y,t.language)),l=p.length>0,c=this.filterAndSort(s,n,A=>this.sortable(A,l)),m=e.length>1,u=i2;return o`
            <div class="toolbar">
                <div class="search-wrap">
                    <azd-icon .path=${M5}></azd-icon>
                    <input
                        class="search"
                        type="search"
                        .value=${u.search}
                        placeholder=${t.t("devices.search")}
                        aria-label=${t.t("devices.search")}
                        @input=${A=>{u.search=R(A),this.requestUpdate()}}
                    />
                    ${u.search?o`<button
                                  class="icon-btn"
                                  aria-label=${t.t("devices.search_clear")}
                                  @click=${()=>this.clearSearch()}
                              >
                                  <azd-icon .path=${X1}></azd-icon>
                              </button>`:M}
                </div>
                ${this.select("availability",u.availability,[["",t.t("devices.filter.availability_all")],["online",t.t("device.availability.online")],["offline",t.t("device.availability.offline")],["unknown",t.t("device.availability.unknown")]])}
                ${this.select("type",u.type,[["",t.t("devices.filter.type_all")],["Router",t.t("device.type.Router")],["EndDevice",t.t("device.type.EndDevice")]])}
                ${this.select("diagnosis",u.diagnosis,[["",t.t("devices.filter.diagnosis_all")],...c1.map(A=>[A,t.t(`diag.category.${A}`)])])}
                ${l?this.select("area",u.area,[["",t.t("devices.filter.area_all")],["\0",t.t("devices.filter.area_none")],...p.map(A=>[A,A])]):M}
                ${this.select("sort",this.sortable(u.sort,l)?u.sort:"diagnosis",E8.filter(A=>this.sortable(A,l)).map(A=>[A,t.t("devices.sort_by",{field:t.t(`devices.col.${A}`)})]))}
                <button
                    class="btn secondary"
                    title=${t.t(u.descending?"devices.sort_desc":"devices.sort_asc")}
                    @click=${()=>{u.descending=!u.descending,this.requestUpdate()}}
                >
                    ${t.t(u.descending?"devices.sort_desc_short":"devices.sort_asc_short")}
                </button>
                ${this.renderColumnChoice()}
            </div>
            ${d.map(({instance:A,state:y})=>f(this.ctx,y.error,{prefix:`${A.name}: `,reason:"none"}))}
            <p class="count muted small" aria-live="polite">
                ${t.t("devices.count",{shown:t.number(c.length),total:t.number(s.length)})}
            </p>
            <azd-card>
                ${c.length===0&&s.length>0?o`<div class="empty muted">
                              ${t.t("devices.no_match")}
                              <button class="link" @click=${()=>this.clearFilters()}>${t.t("devices.reset_filters")}</button>
                          </div>`:c.length===0?o`<p class="empty muted">${d.length?t.t("state.loading"):t.t("devices.none")}</p>`:r2("responsive",this.listColumns(m,l,L),c,{key:A=>`${A.instance.id}/${A.ieee}`})}
            </azd-card>
        `}listColumns(e,t,r){let{i18n:C}=this.ctx,a=(V,n,L)=>({label:C.t(`devices.col.${V}`),cell:n,cls:L,named:!0});return[{label:C.t("devices.col.name"),cls:"name-cell",cell:V=>{let n=[V.vendor??V.manufacturer,V.model??V.model_id].filter(Boolean).join(" · ");return o`${i1(this.ctx,V.instance.id,V.ieee,$(C,V.name,V.ieee))}
                        <span class="sub">${n||V.ieee}</span>`}},e&&a("instance",V=>V.instance.name),t&&a("area",V=>V.area??y1(C)),a("type",V=>g5(C,V.type)),a("availability",V=>o`<span class="badge">${S1(V3(V.availability))}${o3(C,V.availability)}</span>`),a("diagnosis",V=>V.category?O5(this.ctx,V.category):r?o`<span class="muted small" aria-busy="true">${C.t("state.loading")}</span>`:y1(C)),this.columns.has("linkquality")&&a("linkquality",V=>V.linkquality===null?y1(C):o`${C.withUnit(V.linkquality,"unit.lqi")}${T2(this.ctx,D1(this.ctx,V.instance.id,V.ieee))}`,"num"),this.columns.has("last_seen")&&a("last_seen",V=>Y7(C,V.last_seen,V.last_seen_source))]}sortable(e,t){return e==="area"?t:e==="linkquality"||e==="last_seen"?this.columns.has(e):!0}renderColumnChoice(){let{i18n:e}=this.ctx;return o`<details class="columns">
            <summary>${e.t("devices.columns")}</summary>
            <fieldset>
                <legend class="visually-hidden">${e.t("devices.columns_legend")}</legend>
                ${j4.map(t=>o`<label
                        ><input type="checkbox" .checked=${this.columns.has(t)} @change=${r=>this.chooseColumn(t,n1(r))} />${e.t(`devices.col.${t}`)}</label
                    >`)}
            </fieldset>
        </details>`}chooseColumn(e,t){let r=new Set(this.columns);t?r.add(e):r.delete(e),this.columns=r,!t&&i2.sort===e&&Object.assign(i2,{sort:"diagnosis",descending:!1});try{this.ctx.platform.storage?.setItem(Y4,JSON.stringify([...r]))}catch{}}select(e,t,r){let{i18n:C}=this.ctx;return o`<select
            class="plain"
            aria-label=${C.t(`devices.filter.${e}`)}
            @change=${a=>{i2[e]=R(a),this.requestUpdate()}}
        >
            ${U(r,t)}
        </select>`}clearSearch(){i2.search="",this.requestUpdate(),this.updateComplete.then(()=>{let e=this.renderRoot.querySelector("input.search");e&&(e.value="",e.focus())})}clearFilters(){Object.assign(i2,{availability:"",type:"",area:"",diagnosis:""}),this.clearSearch()}filterAndSort(e,t,r){let C=i2,a=C.search.trim().toLowerCase(),V=e.filter(m=>!(a&&![m.name,m.model,m.model_id,m.vendor,m.manufacturer,m.ieee,m.description].filter(Boolean).join(" ").toLowerCase().includes(a)||C.availability&&(m.availability??"unknown")!==C.availability||C.type&&m.type!==C.type||t&&C.diagnosis&&m.category!==C.diagnosis||C.area==="\0"&&m.area||C.area&&C.area!=="\0"&&m.area!==C.area)),n=this.ctx.i18n.language,L=m=>m??"",s=m=>m===null?Number.NEGATIVE_INFINITY:m,d=m=>m==="offline"?0:m===null?1:2,p={name:(m,u)=>L(m.name).localeCompare(L(u.name),n),area:(m,u)=>L(m.area).localeCompare(L(u.area),n),availability:(m,u)=>d(m.availability)-d(u.availability),diagnosis:(m,u)=>K4(m.category)-K4(u.category),type:(m,u)=>L(m.type).localeCompare(L(u.type)),last_seen:(m,u)=>s(m.last_seen)-s(u.last_seen),linkquality:(m,u)=>s(m.linkquality)-s(u.linkquality)},l=r(C.sort)?p[C.sort]:p.diagnosis,c=C.descending?-1:1;return V.sort((m,u)=>c*l(m,u)||L(m.name).localeCompare(L(u.name),n))}renderGroups(e){let{i18n:t,store:r}=this.ctx;return o`${e.map(C=>{let a=this.watch(r.query("group/list",{instance_id:C.id}));return a.data?o`${e.length>1?o`<h3>${C.name}</h3>`:M}
                ${a.data.length===0?o`<p class="muted empty">${t.t("groups.none")}</p>`:o`<div class="groups">
                              ${a.data.map(V=>o`<azd-card .heading=${V.name??t.t("groups.unnamed",{id:V.id})}>
                                      <p class="muted small">
                                          ${t.t("groups.meta",{id:V.id,members:t.number(V.members.length)})}
                                      </p>
                                      <ul class="plain">
                                          ${V.members.map(n=>o`<li>
                                                  ${n.name?i1(this.ctx,C.id,n.ieee,n.name):o`<span>${n.ieee}</span>
                                                                <span class="badge">${S1("warn")}${t.t("bindings.orphaned")}</span>`}
                                                  ${this.endpoint(n.endpoint)}
                                              </li>`)}
                                      </ul>
                                      ${V.scenes.length?o`<p class="small">
                                                    <span class="muted">${t.t("scenes.title")}:</span>
                                                    ${V.scenes.map(n=>n.name||t.t("scenes.unnamed",{id:n.id})).join(", ")}
                                                </p>`:M}
                                  </azd-card>`)}
                          </div>`}`:f(this.ctx,a.error)})}`}endpoint(e){return e===null?M:o`<span class="muted small">${this.ctx.i18n.t("bindings.endpoint",{endpoint:e})}</span>`}targetText(e,t){let{i18n:r}=this.ctx;if(t.type==="group")return o`${r.t("bindings.group",{name:t.name??String(t.id)})}
                ${t.name===null?o`<span class="badge">${S1("warn")}${r.t("bindings.orphaned")}</span>`:M}`;if(t.is_coordinator)return o`${r.t("bindings.to_z2m")}`;let C=t.name??t.ieee??r.t("value.missing");return o`${t.name&&t.ieee?i1(this.ctx,e,t.ieee,C):C}
            ${this.endpoint(t.endpoint)}
            ${t.name===null?o`<span class="badge">${S1("warn")}${r.t("bindings.orphaned")}</span>`:M}`}renderBindings(e){let{i18n:t,store:r}=this.ctx;return o`${e.map(C=>{let a=this.watch(r.query("binding/list",{instance_id:C.id}));if(!a.data)return f(this.ctx,a.error);let V=a.data;return o`${e.length>1?o`<h3>${C.name}</h3>`:M}
                <p class="muted small">${t.t("bindings.explain")}</p>
                <azd-card>
                    ${V.length===0?o`<p class="muted empty">${t.t("bindings.none")}</p>`:r2("responsive",[{label:t.t("bindings.col.source"),cell:n=>o`${i1(this.ctx,C.id,n.source.ieee,$(t,n.source.name,n.source.ieee))}
                                      ${this.endpoint(n.source.endpoint)}`},{label:t.t("bindings.col.cluster"),named:!0,cell:n=>o`<code>${n.cluster}</code>`},{label:t.t("bindings.col.target"),named:!0,cell:n=>this.targetText(C.id,n.target)}],V)}
                </azd-card>`})}`}};D2.properties={...h.properties,tab:{type:String},columns:{attribute:!1}},D2.styles=[g,T5,v`
            /* The opened column choice grows downwards without moving its neighbours. */
            .toolbar {
                align-items: flex-start;
            }
            details.columns {
                max-width: 100%;
            }
            details.columns > summary {
                display: inline-flex;
                align-items: center;
                min-height: 40px;
                padding: 0 16px;
                border-radius: 20px;
                border: 1px solid var(--divider-color, #e0e0e0);
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
                font-size: 0.9rem;
                cursor: pointer;
                list-style: none;
            }
            details.columns > summary::-webkit-details-marker {
                display: none;
            }
            details.columns > summary::after {
                content: "▾" / "";
                margin-left: 6px;
            }
            details.columns[open] > summary::after {
                content: "▴" / "";
            }
            /* Opens in the flow below its button: never covers the list, never leaves the screen. */
            details.columns fieldset {
                display: flex;
                flex-wrap: wrap;
                gap: 0 16px;
                margin: 4px 0 0;
                padding: 0 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
            }
            details.columns label {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                min-height: 40px;
            }
            .search-wrap {
                position: relative;
                display: flex;
                flex: 1 1 260px;
                min-width: 0;
            }
            .search-wrap azd-icon {
                position: absolute;
                left: 10px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--secondary-text-color, #616161);
                --azd-icon-size: 20px;
            }
            .search-wrap input.search {
                padding-left: 38px;
                padding-right: 40px;
                width: 100%;
            }
            .search-wrap button.icon-btn {
                position: absolute;
                right: 0;
                top: 50%;
                transform: translateY(-50%);
            }
            .count {
                margin: 0 0 8px;
            }
            .name-cell a {
                font-weight: 500;
            }
            .name-cell .sub {
                display: block;
                font-size: 0.8rem;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
            }
            td .badge {
                white-space: nowrap;
            }
            .groups {
                display: grid;
                gap: 16px;
                grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
            }
            ul.plain {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.plain li {
                padding: 4px 0;
            }
            h3 {
                margin: 8px 0 12px;
                font-size: 1.05rem;
                font-weight: 500;
            }
            .empty {
                padding: 24px 0;
                text-align: center;
            }
            @media (max-width: 900px) {
                table.data.responsive thead {
                    display: none;
                }
                table.data.responsive,
                table.data.responsive tbody,
                table.data.responsive tr,
                table.data.responsive td {
                    display: block;
                    width: 100%;
                }
                table.data.responsive tr {
                    padding: 10px 0;
                    border-bottom: 1px solid var(--divider-color, #e0e0e0);
                }
                table.data.responsive td {
                    border: none;
                    padding: 2px 0;
                    text-align: left;
                }
                table.data.responsive td[data-label]::before {
                    content: attr(data-label) ": ";
                    color: var(--secondary-text-color, #616161);
                    font-size: 0.85rem;
                }
                table.data.responsive td.num {
                    text-align: left;
                }
            }
        `];var B8=["communication_interrupted","test_failed","mass_outage","infrastructure_problem","capture_disturbed","z2m_restarted","collector_restarted","coordinator_reset","planned_interruption","recovery_action","stabilized","data_gap","rating_changed","pairing_failed","address_changed","capability_changed","transport_failure","stack_status","recording_stopped"],D8=[24,168,720,0],M1=H=>typeof H=="number"&&Number.isFinite(H)?H:null;function Q0(H,i){let e=M1(H);return e===null?"?":`0x${e.toString(16).padStart(i,"0").toUpperCase()}`}function q0(H,i){let e=typeof i=="number"&&Number.isFinite(i)?i:0;return e<12e4?H.withUnit(Math.round(e/1e3),"unit.s"):H.withUnit(Math.round(e/6e4),"unit.minutes")}function F8({i18n:H,d:i}){let e=String(i.capability??""),t=String(i.state??"");return!e||!H.has(`caps.state.${t}`)?null:H.t("event.summary.capability_changed",{capability:H.textOr(`capability.${e}`,e),state:H.t(`caps.state.${t}`)})}function I8({i18n:H,d:i}){let e=M1(i.missing_batches);if(e!==null)return H.t("event.summary.data_gap_batches",{count:e});if(i.source==="storage_buffer")return H.t("event.summary.data_gap_storage",{observations:M1(i.dropped_observations)??0,events:M1(i.dropped_events)??0});let t=String(i.source??"");return H.has(`event.summary.data_gap.${t}`)?H.t(`event.summary.data_gap.${t}`,{duration:q0(H,(M1(i.to)??0)-(M1(i.from)??0)),count:M1(i.dropped_messages)??M1(i.dropped_events)??0}):null}function A3({ctx:H,i18n:i,d:e,e:t}){let r=String(e.kind??"");if(!i.has(`infra.kind.${r}`))return null;let C=z(H,"infra.kind",r),a=e.cause?` (${z(H,"sys.cause",String(e.cause))})`:"",V=M1(e.offline_together)??t.devices.length,n=r==="mass_outage"?i.t("event.summary.mass_outage",{count:V}):`${C}${a}`;return e.phase==="end"?i.t("event.summary.incident_end",{text:n,duration:q0(i,e.duration_ms)}):i.t("event.summary.incident_start",{text:n})}function N8({ctx:H,i18n:i,d:e}){if(e.category==="removed")return i.t("event.summary.rating_removed");let t=r=>z(H,"event.level",String(r??""));return i.t("event.summary.rating_changed",{from:t(e.from_level),to:t(e.to_level)})}function Q8({i18n:H,d:i}){let e=M1(i.left_after_s);return e===null?H.t("event.summary.pairing_failed_unknown"):H.t("event.summary.pairing_failed",{seconds:H.number(e)})}function q8({i18n:H,d:i}){let e=M1(i.stabilization_min);return e===null?H.t("event.summary.stabilized_unknown"):H.t("event.summary.stabilized",{minutes:e})}function W8({ctx:H,i18n:i,d:e}){let t=z(H,"event.test",String(e.test??""));return i.t("event.summary.test_failed",{test:t,reason:z(H,i.has(`event.test_reason.${String(e.reason??"")}`)?"event.test_reason":"read.reason",String(e.reason??""))})}var G8=new Map([["capability_changed",F8],["collector_restarted",({i18n:H})=>H.t("event.summary.collector_restarted")],["address_changed",({i18n:H,d:i})=>H.t("event.summary.address_changed",{from:Q0(i.from_nwk,4),to:Q0(i.to_nwk,4)})],["data_gap",I8],["infrastructure_problem",A3],["mass_outage",A3],["capture_disturbed",A3],["communication_interrupted",A3],["z2m_restarted",({i18n:H})=>H.t("event.summary.z2m_restarted")],["coordinator_reset",({ctx:H,i18n:i,d:e})=>i.t("event.summary.coordinator_reset",{reason:z(H,"event.reset_reason",String(e.reason_name??"unknown"))})],["transport_failure",({ctx:H,i18n:i,d:e})=>i.t("event.summary.transport_failure",{layer:z(H,"event.transport_layer",String(e.source??"")),status:Q0(e.status,2)})],["stack_status",({ctx:H,i18n:i,d:e})=>i.t("event.summary.stack_status",{status:z(H,"event.stack_status",String(e.status_name??"unknown"))})],["rating_changed",N8],["pairing_failed",Q8],["planned_interruption",({i18n:H,d:i})=>H.t(i.restored===!1?"event.summary.planned_interruption_failed":"event.summary.planned_interruption",{duration:q0(H,i.duration_ms)})],["recovery_action",({i18n:H,d:i})=>H.t(i.restored===!1?"event.summary.recovery_action_failed":"event.summary.recovery_action")],["stabilized",q8],["test_failed",W8]]),U8=50,a1={type:"",period:168,instance:"",device:""};function K8(H){let i=[],e=new Map;for(let t of H){let r=t.correlation_id,C=r?e.get(r):void 0;if(C){C.push(t);continue}let a=[t];i.push(a),r&&e.set(r,a)}return i}var $5=class extends h{constructor(){super(...arguments);this.pager=new l2(this,"event/list",e=>e.events);this.since=0;this.sinceKey=""}params(){let e={limit:U8},t=this.ctx.instanceId??a1.instance;if(t&&(e.instance_id=t),a1.type&&(e.type=a1.type),a1.device&&t&&(e.ieee=a1.device),a1.period>0){let r=this.watch(this.ctx.store.status).data,C=r?.mode==="replay"&&r.generated_at!==void 0,a=`${a1.period}:${C?"replay":r?"live":"?"}`;if(a!==this.sinceKey){this.sinceKey=a;let V=C?r.generated_at:Date.now();this.since=Math.floor((V-a1.period*36e5)/6e4)*6e4}e.from=this.since}else this.sinceKey="";return e}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.params();this.pager.use(r);let C=this.watch(t.query("event/list",r)),a=C.data,V=[...a?.events??[],...this.pager.older];return o`
            ${this.renderFilters()}
            <azd-card class=${C.stale?"stale":""}>
                ${a?V.length===0?o`<p class="muted">${e.t("events.none")}</p>`:o`<ul class="events">
                                ${K8(V).map(n=>this.renderGroup(n))}
                            </ul>`:f(this.ctx,C.error,{unknown:null})}
                ${this.pager.renderMore(a,e.t("events.more"))}
            </azd-card>
            <p class="muted small">${e.t("events.explain")}</p>
        `}set(e){Object.assign(a1,e),this.requestUpdate()}renderFilters(){let{i18n:e,store:t}=this.ctx,r=t.status.state.data?.instances??[],C=this.ctx.instanceId??a1.instance,a=C?this.watch(t.query("device/list",{instance_id:C})).data??[]:[];return o`<div class="toolbar">
            ${z1(e.t("events.filter.period"),String(a1.period),D8.map(V=>[String(V),e.t(`events.period.${V}`)]),V=>this.set({period:Number(V)}))}
            ${z1(e.t("events.filter.type"),a1.type||"",[["",e.t("events.filter.all")],...B8.map(V=>[V,z(this.ctx,"event.type",V)])],V=>this.set({type:V}))}
            ${!this.ctx.instanceId&&r.length>1?z1(e.t("events.filter.instance"),a1.instance||"",[["",e.t("events.filter.all_instances")],...r.map(V=>[V.id,V.name])],V=>this.set({instance:V,device:""})):M}
            ${C?z1(e.t("events.filter.device"),a1.device||"",[["",e.t("events.filter.all_devices")],...a.map(V=>[V.ieee,$(e,V.name,V.ieee)]).sort((V,n)=>V[1].localeCompare(n[1]))],V=>this.set({device:V})):M}
        </div>`}summary(e){return G8.get(e.type)?.({ctx:this.ctx,i18n:this.ctx.i18n,d:e.details??{},e})??e.summary}renderGroup(e){let{i18n:t}=this.ctx;if(e.length===1)return o`<li>${this.renderEvent(e[0])}</li>`;let r=e[e.length-1],C=e[0];return o`<li class="group" data-correlation=${C.correlation_id??""}>
            <div class="group-head">
                ${t.t("events.group",{count:t.number(e.length),from:t.dateTime(r.at),to:t.dateTime(C.at)})}
            </div>
            ${e.map(a=>this.renderEvent(a))}
        </li>`}renderEvent(e){let{i18n:t}=this.ctx,r=this.ctx.store.status.state.data?.instances??[],C=r.find(s=>s.id===e.instance_id),a=e.devices.length?this.deviceNames(e.instance_id):new Map,V=z(this.ctx,"event.type",e.type),n=e.certainty==="suspected",L=e.devices.slice(0,20);return o`<div class="event" data-type=${e.type}>
            <div>
                <div><time datetime=${new Date(e.at).toISOString()}>${t.dateTime(e.at)}</time></div>
                <div class="muted small">${t.ago(e.at)}</div>
            </div>
            <div>
                <div><strong>${V}</strong>${r.length>1&&C?o` <span class="muted small">· ${C.name}</span>`:M}</div>
                <div class=${n?"suspected":""}>${this.summary(e)}</div>
                <div class="muted small">${t.t(`event.certainty.${n?"suspected":"observed"}`)}</div>
                ${L.length?o`<div class="devices">
                              ${L.map(s=>i1(this.ctx,e.instance_id,s,$(t,a.get(s)??null,s)))}
                              ${e.devices.length>L.length?o`<span class="muted">${t.t("events.more_devices",{count:t.number(e.devices.length-L.length)})}</span>`:M}
                          </div>`:M}
            </div>
        </div>`}};$5.styles=[g,v`
            .toolbar {
                flex-wrap: wrap;
            }
            ul.events {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.events > li {
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.events > li:last-child {
                border-bottom: none;
            }
            .event {
                display: grid;
                grid-template-columns: minmax(140px, auto) minmax(0, 1fr);
                gap: 4px 16px;
            }
            ul.events > li.group {
                border-left: 4px solid var(--primary-color, #03a9f4);
                padding-left: 12px;
            }
            .group .event + .event {
                margin-top: 10px;
            }
            .group-head {
                font-size: 0.85rem;
                color: var(--secondary-text-color, #727272);
                margin-bottom: 6px;
            }
            @media (max-width: 600px) {
                .event {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .devices {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                font-size: 0.875rem;
            }
            .suspected {
                font-style: italic;
            }
            .more {
                margin-top: 12px;
                text-align: center;
            }
        `];var v3=["network","devices","groups","availability","state","observations","statistics","events","messages"],X4=["1h","24h","7d","14d"];var h3=1e5,j8=18e4,Y8=3e4,J4="azd-export.json";async function X8(H){if(typeof CompressionStream>"u")return{blob:new Blob([H],{type:"application/json"}),name:J4};let i=new Blob([H]).stream().pipeThrough(new CompressionStream("gzip")),e=await new Response(i).blob();return{blob:new Blob([e],{type:"application/gzip"}),name:`${J4}.gz`}}function e9(H,i){return H.devices===null?[...i]:i.filter(e=>H.devices?.some(([t])=>t===e))}var F2=class extends h{constructor(){super(...arguments);this.form=null;this.recForm=null;this.preview=null;this.message=null;this.recMessage=null;this.downloaded=!1;this.now=Date.now();this.timer=null;this.stopEvents=null;this.selectionRun=0}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{if(typeof document<"u"&&document.visibilityState!=="visible")return;this.now=Date.now(),this.recordingSource()?.refresh()},Y8)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null,this.stopEvents?.(),this.stopEvents=null}recordingSource(){return this.ctx?this.ctx.store.query("recording/status"):null}listen(){this.stopEvents||!this.ctx||(this.stopEvents=this.ctx.store.onEvent(e=>{e.type==="diagnostic_event"&&e.data.type==="recording_stopped"&&this.recordingSource()?.refresh()}))}renderSafe(){this.listen();let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.instances).data??[],r=this.watch(this.ctx.store.query("recording/status"));return o`${this.renderRecording(r.data,r.error!==null&&!r.data,t)}
            ${this.renderExport(t,r.data)}
            <p class="muted small">${e.t("export.split_hint")}</p>`}duration(e){let{i18n:t}=this.ctx,r=Math.max(0,Math.floor(e/6e4)),C=Math.floor(r/1440),a=Math.floor(r%1440/60);if(r>=2880)return a===0?t.t("duration.days",{days:t.number(C)}):t.t("duration.days_hours",{days:t.number(C),hours:t.number(a)});let V=Math.floor(r/60);return V===0?t.t("duration.minutes",{minutes:t.number(r)}):r%60===0?t.t("duration.hours",{hours:t.number(V)}):t.t("duration.hours_minutes",{hours:t.number(V),minutes:t.number(r%60)})}instanceName(e,t){return e.find(r=>r.id===t)?.name??t}devicesOf(e){return e?this.watch(this.ctx.store.query("device/list",{instance_id:e})).data:[]}renderRecording(e,t,r){let{i18n:C,platform:a}=this.ctx,V=C.t("recording.title");if(!e)return o`<azd-card .heading=${V}>${f(this.ctx,t?{code:""}:null,{reason:"none"})}</azd-card>`;let n=e.limits;return o`<azd-card .heading=${V}>
            <div class="stack">
                <p class="muted">
                    ${C.t("recording.intro",{default:C.number(n.default_duration_h),max:C.number(n.max_duration_h/24),keep:C.number(n.keep_days)})}
                </p>
                ${e.persistent?M:o`<div class="banner warn" role="status">${C.t("recording.not_persistent")}</div>`}
                ${e.load_error?o`<div class="banner error" role="alert">${C.t("recording.load_error")}</div>`:M}
                ${this.renderRecordingFacts(e,r)}
                ${a.canWrite?this.ctx.store.status.state.data?.mode==="replay"?o`<p class="muted">${C.t("recording.replay")}</p>`:this.renderRecordingActions(e,r):o`<p class="muted">${C.t("recording.read_only")}</p>`}
                ${this.recMessage?o`<p class=${this.recMessage.kind==="error"?"error-box":""} role=${this.recMessage.kind==="error"?"alert":"status"}>${this.recMessage.text}</p>`:M}
            </div>
        </azd-card>`}renderRecordingFacts(e,t){let{i18n:r}=this.ctx,C=o`<span class="muted">${r.t("value.missing")}</span>`,a=u=>u===null?C:r.dateTime(u),V=e.devices===null?r.t("recording.scope_all"):r.t("recording.scope_selected",{count:r.number(e.devices.length)}),n=this.renderSpace(e),L=o`<span class="badge"
            ><span class="dot ${e.state==="recording"?"ok":e.state==="stopped"?"warn":"unknown"}"></span
            >${r.t(`recording.state.${e.state}`)}</span
        >`,s=(u,A)=>[r.t(`recording.fact.${u}`),A],d=s("max_duration",r.withUnit(e.limits.max_duration_h,"unit.hours"));if(e.state==="idle"){let u=e.last;return I([s("state",L),d,s("limit",e.max_bytes===null?C:r.bytes(e.max_bytes)),u&&s("last",`${r.t(`recording.outcome.${u.outcome}`)}${u.released_at!==null?` (${r.dateTime(u.released_at)})`:""}`)])}let p=Math.max(this.now,Date.now()),l=e.state==="recording"?p:e.stopped_at??p,c=e.started_at===null?C:this.duration(l-e.started_at),m=e.state==="stopped";return I([s("state",o`${L}${e.stop_reason?o` – ${r.t(`recording.reason.${e.stop_reason}`)}`:M}`),s("started",a(e.started_at)),s("runtime",c),e.state==="recording"?s("ends",a(e.ends_at)):s("stopped",a(e.stopped_at)),d,s("scope",V),s("space",n),s("observations",e.observations===null?C:r.withUnit(e.observations,"unit.values")),m&&s("keep_until",a(e.keep_until)),m&&s("exported",e.exported.length?e.exported.map(u=>this.instanceName(t,u)).join(", "):r.t("recording.exported_none"))])}renderSpace(e){let{i18n:t}=this.ctx;if(e.used_bytes===null||e.max_bytes===null||e.max_bytes<=0)return o`<span class="muted">${t.t("value.missing")}</span>`;let r=Math.min(100,Math.round(e.used_bytes/e.max_bytes*100)),C=t.t("recording.space",{used:t.bytes(e.used_bytes),max:t.bytes(e.max_bytes),percent:t.number(r)});return o`${C}
            <progress
                class=${r>=90?"full":""}
                max="100"
                .value=${r}
                aria-label=${t.t("recording.fact.space")}
            ></progress>`}recDefaults(e,t){return{duration:String(e.limits.default_duration_h),scope:"all",instanceId:this.ctx.instanceId??t[0]?.id??"",devices:new Map}}renderRecordingActions(e,t){let{i18n:r}=this.ctx;if(e.state==="recording")return o`<div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${()=>this.stopRecording(e)}>
                    <azd-icon .path=${s0}></azd-icon>${r.t("recording.stop")}
                </button>
                <span class="muted small">${r.t("recording.keeps_running")}</span>
            </div>`;if(e.state==="stopped"){let n=e9(e,t.map(L=>L.id));return o`<div class="actions">
                ${n.map(L=>o`<button class="btn" ?disabled=${!!this.busy} @click=${()=>this.exportRecording(L)}>
                        <azd-icon .path=${f1}></azd-icon>${n.length>1?r.t("recording.export_instance",{name:this.instanceName(t,L)}):r.t("recording.export")}
                    </button>`)}
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>this.releaseRecording(e)}>
                    <azd-icon .path=${c5}></azd-icon>${r.t("recording.release")}
                </button>
            </div>`}let C=this.recForm??this.recDefaults(e,t),a=e.limits.max_duration_h,V=[...C.devices.values()].reduce((n,L)=>n+L.size,0);return o`<form @submit=${n=>this.startRecording(n,e,C)}>
            <label class="field"
                >${r.t("recording.duration")} (${r.t("unit.hours")})<input
                    type="number"
                    name="duration_h"
                    min="1"
                    max=${a}
                    step="1"
                    required
                    .value=${C.duration}
                    @input=${n=>{this.recForm={...C,duration:R(n)}}}
                /><span class="hint"
                    >${r.t("recording.duration_hint",{max:r.number(a),default:r.number(e.limits.default_duration_h)})}</span
                ></label
            >
            <label class="field"
                >${r.t("recording.scope")}
                <select @change=${n=>this.recForm={...C,scope:R(n)}}>
                    ${U([["all",r.t("recording.scope_all")],["selected",r.t("recording.scope_choose")]],C.scope)}
                </select></label
            >
            ${C.scope==="selected"?this.renderRecordingPicker(C,t,V):M}
            <p class="full muted small">
                ${r.t("recording.limit_hint",{limit:e.max_bytes===null?r.t("value.missing"):r.bytes(e.max_bytes)})}
            </p>
            <div class="full actions">
                <button class="btn" type="submit" ?disabled=${!!this.busy||C.scope==="selected"&&V===0}>
                    <azd-icon .path=${n0}></azd-icon>${r.t("recording.start")}
                </button>
            </div>
        </form>`}renderRecordingPicker(e,t,r){let{i18n:C}=this.ctx;return o`<div class="full stack">
            ${t.length>1?o`<label class="field"
                          >${C.t("export.instance")}
                          <select @change=${a=>this.recForm={...e,instanceId:R(a)}}>
                              ${U(t.map(a=>[a.id,a.name]),e.instanceId)}
                          </select></label
                      >`:M}
            <azd-device-picker
                .i18n=${C}
                .devices=${this.devicesOf(e.instanceId)}
                .selected=${e.devices.get(e.instanceId)??new Set}
                @selection-changed=${a=>{let V=new Map(e.devices);V.set(e.instanceId,a.detail),this.recForm={...e,devices:V}}}
            ></azd-device-picker>
            <p class="muted small">${C.t("recording.chosen",{count:C.number(r)})}</p>
        </div>`}async recordingAction(e,t,r,C){this.busy||(this.recMessage=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(t,r),this.recMessage={kind:"ok",text:C},this.recForm=null}catch(a){this.recMessage={kind:"error",text:o2(this.ctx.i18n,a)}}},e),await this.recordingSource()?.refresh())}async startRecording(e,t,r){e.preventDefault();let{i18n:C}=this.ctx,a=Number(r.duration);if(!Number.isInteger(a)||a<1||a>t.limits.max_duration_h){this.recMessage={kind:"error",text:C.t("recording.duration_hint",{max:C.number(t.limits.max_duration_h),default:C.number(t.limits.default_duration_h)})};return}let V={duration_h:a};r.scope==="selected"&&(V.devices=[...r.devices].flatMap(([n,L])=>[...L].map(s=>({instance_id:n,ieee:s})))),await this.recordingAction("start","recording/start",V,C.t("recording.started"))}async stopRecording(e){let{i18n:t}=this.ctx;await W(this.ctx,{title:t.t("recording.stop_title"),text:t.t("recording.stop_text",{days:t.number(e.limits.keep_days)}),confirm:t.t("recording.stop")})&&await this.recordingAction("stop","recording/stop",{},t.t("recording.stopped"))}async releaseRecording(e){let{i18n:t}=this.ctx;await W(this.ctx,{title:t.t("recording.release_title"),text:t.t("recording.release_text"),notes:e.keep_until!==null?[t.t("recording.release_note",{time:t.dateTime(e.keep_until)})]:void 0,confirm:t.t("recording.release"),danger:!0})&&(await this.recordingAction("discard","recording/discard",{},t.t("recording.released")),this.form?.origin==="recording"&&this.patch({origin:"live"}))}exportRecording(e){this.patch({instanceId:e,origin:"recording",scope:"all",devices:new Set}),this.updateComplete.then(()=>{this.renderRoot.querySelector("#export")?.scrollIntoView({block:"start"})})}formDefaults(e){return{instanceId:this.ctx.instanceId??e[0]?.id??"",origin:"live",period:"24h",scope:"all",devices:new Set,data:new Set(v3),presence:!1,switching:!1,time:"relative",resolution:"auto"}}currentForm(){return this.form??this.formDefaults(this.ctx.store.instances.state.data??[])}patch(e){this.form={...this.currentForm(),...e},this.selectionRun+=1,this.preview=null,this.downloaded=!1,this.message=null}renderExport(e,t){let{i18n:r,platform:C}=this.ctx,a=r.t("export.title"),V=O("warn",c5,r.t("export.notice"),{role:"note"});if(!C.canWrite)return o`<azd-card id="export" .heading=${a}>
                <div class="stack"><p class="muted">${r.t("export.intro")}</p><p class="muted">${r.t("export.read_only")}</p></div>
            </azd-card>`;let n=this.currentForm(),L=t?.state==="stopped"?e9(t,e.map(c=>c.id)):[],s=n.origin==="recording"&&L.includes(n.instanceId),d=s&&t?.devices?this.recordedDevices(t,n.instanceId):null,p=this.devicesOf(n.instanceId)?.filter(c=>!d||d.has(c.ieee)),l=n.scope==="selected"&&n.devices.size===0;return o`<azd-card id="export" .heading=${a}>
            <div class="stack">
                <p class="muted">${r.t("export.intro")}</p>
                ${V}
                <form @submit=${c=>this.createPreview(c,s)}>
                    ${this.renderInstanceField(e,n)}
                    <label class="field"
                        >${r.t("export.origin")}
                        <select @change=${c=>this.patch({origin:R(c),devices:new Set})}>
                            <option value="live" ?selected=${!s}>${r.t("export.origin.live")}</option>
                            ${L.includes(n.instanceId)?o`<option value="recording" ?selected=${s}>${r.t("export.origin.recording")}</option>`:M}
                        </select></label
                    >
                    ${s?this.renderRecordingRange(t):this.renderPeriodField(n)}
                    <label class="field"
                        >${r.t("export.devices")}
                        <select @change=${c=>this.patch({scope:R(c)})}>
                            ${U([["all",r.t(s?"export.devices.recorded":"export.devices.all")],["selected",r.t("export.devices.selected")]],n.scope)}
                        </select><span class="hint">${r.t("export.coordinator_hint")}</span></label
                    >
                    ${n.scope==="selected"?o`<div class="full">
                                  <azd-device-picker
                                      .i18n=${r}
                                      .devices=${p}
                                      .selected=${n.devices}
                                      @selection-changed=${c=>this.patch({devices:c.detail})}
                                  ></azd-device-picker>
                              </div>`:M}
                    <fieldset class="full">
                        <legend>${r.t("export.data")}</legend>
                        <div class="kinds">
                            ${v3.map(c=>o`<label class="check"
                                    ><input
                                        type="checkbox"
                                        .checked=${n.data.has(c)}
                                        @change=${m=>{let u=new Set(n.data);n1(m)?u.add(c):u.delete(c),this.patch({data:u})}}
                                    /><span>${r.t(`export.data.${c}`)}</span></label
                                >`)}
                        </div>
                    </fieldset>
                    <fieldset class="full">
                        <legend>${r.t("export.privacy")}</legend>
                        ${["presence","switching"].map(c=>o`<label class="check"
                                ><input
                                    type="checkbox"
                                    name="include_${c}"
                                    .checked=${n[c]}
                                    @change=${m=>this.patch({[c]:n1(m)})}
                                /><span>${r.t(`export.${c}`)}<span class="hint">${r.t(`export.${c}_hint`)}</span></span></label
                            >`)}
                    </fieldset>
                    <label class="field"
                        >${r.t("export.time")}
                        <select @change=${c=>this.patch({time:R(c)})}>
                            ${U(["relative","absolute"].map(c=>[c,r.t(`export.time.${c}`)]),n.time)}
                        </select></label
                    >
                    <label class="field"
                        >${r.t("export.resolution")}
                        <select @change=${c=>this.patch({resolution:R(c)})}>
                            ${U(["auto","5m","1h"].map(c=>[c,r.t(`export.resolution.${c}`)]),n.resolution)}
                        </select></label
                    >
                    ${this.renderActions(n,l)}
                </form>
                ${this.busy==="preview"?o`<p class="muted" aria-busy="true" role="status">${r.t("export.generating")}</p>`:M}
                ${this.message?o`<p class=${this.message.kind==="error"?"error-box":""} role=${this.message.kind==="error"?"alert":"status"}>${this.message.text}</p>`:M}
                ${this.preview?this.renderPreview(this.preview,t):M}
            </div>
        </azd-card>`}renderInstanceField(e,t){return e.length<=1?M:o`<label class="field"
            >${this.ctx.i18n.t("export.instance")}
            <select @change=${r=>this.patch({instanceId:R(r),devices:new Set})}>
                ${U(e.map(r=>[r.id,r.name]),t.instanceId)}
            </select></label
        >`}renderRecordingRange(e){let{i18n:t}=this.ctx;return o`<p class="muted small full">
            ${t.t("export.recording_range",{from:e?.started_at?t.dateTime(e.started_at):t.t("value.missing"),to:e?.stopped_at?t.dateTime(e.stopped_at):t.t("value.missing")})}
        </p>`}renderPeriodField(e){let{i18n:t}=this.ctx;return o`<label class="field"
            >${t.t("export.period")}
            <select @change=${r=>this.patch({period:R(r)})}>
                ${U(X4.map(r=>[r,t.t(`export.period.${r}`)]),e.period)}
            </select></label
        >`}renderActions(e,t){let{i18n:r}=this.ctx;return o`<div class="full actions">
            <button
                class="btn"
                type="submit"
                ?disabled=${!!this.busy||e.data.size===0||t||!e.instanceId}
                aria-busy=${this.busy==="preview"?"true":"false"}
            >
                <azd-icon .path=${f1}></azd-icon>${r.t("export.preview")}
            </button>
            ${e.data.size===0?o`<span class="muted small">${r.t("export.data_none")}</span>`:M}
            ${t?o`<span class="muted small">${r.t("export.devices_none")}</span>`:M}
        </div>`}recordedDevices(e,t){return new Set((e.devices??[]).filter(([r])=>r===t).map(([,r])=>r))}params(e,t){let r={instance_id:e.instanceId,data:v3.filter(C=>e.data.has(C)),include_presence:e.presence,include_switching:e.switching,time:e.time,statistics_resolution:e.resolution,format:"json"};return e.scope==="selected"&&(r.devices=[...e.devices]),t?r.release=!1:r.period=e.period,r}async createPreview(e,t){if(e.preventDefault(),this.busy)return;let r=this.currentForm(),C=this.selectionRun;this.preview=null,this.downloaded=!1,this.message=null,await this.whileBusy(async()=>{try{let a=await this.ctx.platform.client.call(t?"recording/export":"export/create",this.params(r,t),{timeoutMs:j8});if(C!==this.selectionRun)return;let V=JSON.stringify(a),n=JSON.stringify(a,null,2);this.preview={shown:n.length>h3?n.slice(0,h3):n,cut:n.length>h3,doc:a,json:V,bytes:new Blob([V]).size,origin:t?"recording":"live",instanceId:r.instanceId}}catch(a){C===this.selectionRun&&(this.message={kind:"error",text:o2(this.ctx.i18n,a)})}},"preview")}dataFacts(e){let{i18n:t}=this.ctx,r=d=>t.number(d),C=e.devices??[],a=C.filter(d=>d.time_series==="removed").length,V=C.filter(d=>d.time_series==="summary_only").length,n=(e.observations??[]).reduce((d,p)=>d+p.points.length,0),L=e.selection.data,s=d=>L.includes(d);return[["devices",o`${r(C.length)}${a?o`; ${t.t("export.fact.removed",{count:r(a)})}`:M}${V?o`; ${t.t("export.fact.summarized",{count:r(V)})}`:M}`],["groups",r(e.groups?.length??0)],["observations",t.t("export.fact.series",{series:r(e.observations?.length??0),points:r(n)})],["statistics",t.t("export.fact.series_only",{series:r(e.statistics?.series.length??0)})],["events",t.withUnit(e.events?.length??0,"unit.events")],["messages",t.t("export.fact.messages",{count:r(e.messages?.items.length??0)})]].map(([d,p])=>s(d)&&[t.t(`export.data.${d}`),p])}renderPreview(e,t){let{i18n:r}=this.ctx,C=e.doc,a=L=>r.number(L),V=Object.values(C.omitted??{}).reduce((L,s)=>L+s,0),n=C.time.end-C.time.start;return o`<section class="stack" aria-label=${r.t("export.preview_title")}>
            <h3>${r.t("export.preview_title")}</h3>
            ${I([[r.t("export.fact.period"),C.time.mode==="relative"?r.t("export.fact.period_relative",{duration:this.duration(n)}):`${r.dateTime(C.time.start)} – ${r.dateTime(C.time.end)}`],[r.t("export.fact.origin"),r.t(`export.origin.${e.origin}`)],...this.dataFacts(C),[r.t("export.privacy"),`${r.t(`export.fact.presence.${C.selection.presence_sensitive==="included"?"included":"removed"}`)}; ${r.t(`export.fact.switching.${C.selection.switching==="included"?"included":"summary_only"}`)}`],[r.t("export.fact.omitted"),r.t("export.fact.omitted_count",{count:a(V)})],[r.t("export.fact.size"),r.bytes(e.bytes)]])}
            ${C.truncated?.length?o`<div class="banner warn" role="status">${r.t("export.truncated",{sections:C.truncated.join(", ")})}</div>`:M}
            ${O("warn",c5,r.t("export.notice"),{role:"note"})}
            <pre tabindex="0" aria-label=${r.t("export.json")} data-preview>${e.shown}</pre>
            ${e.cut?o`<p class="muted small">${r.t("export.preview_cut",{shown:a(h3)})}</p>`:M}
            <div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${()=>this.download(e)}>
                    <azd-icon .path=${K3}></azd-icon>${r.t("export.download")}
                </button>
                ${this.downloaded?o`<span role="status">${r.t("export.downloaded")}</span>`:M}
            </div>
            ${this.downloaded&&e.origin==="recording"&&t?.state==="stopped"?o`<p class="muted">${r.t("export.recording_release_hint")}</p>`:M}
        </section>`}async download(e){await this.whileBusy(async()=>{try{let{blob:t,name:r}=await X8(e.json),C=URL.createObjectURL(t),a=document.createElement("a");a.href=C,a.download=r,a.style.display="none",document.body.append(a),a.click(),a.remove(),setTimeout(()=>URL.revokeObjectURL(C),6e4),this.downloaded=!0}catch(t){this.message={kind:"error",text:o2(this.ctx.i18n,t)}}},"download")}};F2.properties={...h.properties,form:{state:!0},recForm:{state:!0},preview:{state:!0},message:{state:!0},recMessage:{state:!0},downloaded:{state:!0},now:{state:!0}},F2.styles=[g,v`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            form,
            .grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px 16px;
            }
            .full {
                grid-column: 1 / -1;
            }
            @media (max-width: 600px) {
                form,
                .grid {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            fieldset {
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 8px;
                margin: 0;
                padding: 8px 12px 12px;
                min-width: 0;
            }
            legend {
                padding: 0 4px;
                font-size: 0.875rem;
                color: var(--secondary-text-color, #616161);
            }
            .kinds {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                gap: 0 16px;
            }
            label.check {
                align-items: flex-start;
                padding: 8px 0;
                line-height: 1.35;
            }
            label.check input {
                width: 20px;
                height: 20px;
                margin: 0;
                flex: none;
            }
            label.check span {
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
            }
            .actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
            }
            progress {
                display: block;
                width: 100%;
                max-width: 320px;
                height: 8px;
                margin-top: 4px;
                accent-color: var(--primary-color, #03a9f4);
            }
            progress.full {
                accent-color: var(--warning-color, #ffa600);
            }
            pre {
                margin: 0;
                max-height: 420px;
                overflow: auto;
                padding: 12px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--secondary-background-color, #f5f5f5);
                font-size: 0.8rem;
                line-height: 1.4;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }
            .stack {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            h3 {
                margin: 8px 0 0;
                font-size: 1rem;
                font-weight: 500;
            }
            p {
                margin: 0;
                line-height: 1.45;
            }
            @media (max-width: 600px) {
                dl.facts {
                    grid-template-columns: minmax(0, 1fr);
                    gap: 2px;
                }
                dl.facts dd {
                    margin-bottom: 8px;
                }
            }
        `];var t9={"Z-Stack byte stream":"zstack_stream","Zigbee2MQTT device messages (LQI only)":"z2m_messages","no source for received frames":"no_frame_source","no readable Z-Stack byte stream":"no_stream","no frame received yet":"no_frame_yet","the firmware appends last hop and radius":"firmware_hops","the firmware appends no last hop and radius":"firmware_no_hops","only some frames carry last hop and radius":"some_hops","Z-Stack source route indications":"zstack_route","Z-Stack SYS_RESET_IND":"zstack_reset","Z-Stack ZDO_TC_DEV_IND":"zstack_join","ZCL transaction numbers of received frames":"zcl_sequence","dropped UNPI frames":"unpi_dropped","Zigbee2MQTT offers no publish event or entity lookup":"no_publish","advanced.output is attribute: no device state message to time":"attribute_output","report frame to published device state":"report_to_state","Z-Stack AF_DATA_CONFIRM":"zstack_confirm","only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)":"no_confirm","the adapter's send method was not found":"no_send_method","Z-Stack send attempts":"zstack_attempts","only the Z-Stack adapter reports send attempts":"no_attempts","the coordinator reports no RSSI per frame":"no_rssi","only the EmberZNet adapter reports this":"ember_only","the coordinator reports MT_CAP_ZS":"zs_yes","only the last frame per device, from the coordinator's device table (ZeroStack)":"zs_table_rssi","the coordinator does not report MT_CAP_ZS":"zs_no","only a Z-Stack coordinator with herdsman's request queue can be asked":"zs_needs_zstack","not checked yet; the check is started by the user":"zs_unchecked","EmberZNet incoming message callback (LQI and RSSI)":"ember_frames","EmberZNet lastHopRssi of every frame":"ember_rssi","EmberZNet reports no last hop or radius per frame":"ember_no_hops","EmberZNet route record callback":"ember_route","EmberZNet sends no reset indication; serial link failures are ncp_errors":"ember_no_reset","EmberZNet trust center join callback":"ember_join","UNPI framing is Z-Stack only; EmberZNet reports ash_errors":"ember_no_unpi","EmberZNet messageSent (SLStatus)":"ember_sent","from ezspSendUnicast to its messageSent":"ember_confirm","error counters of the host's ASH layer":"ember_ash","ASH fatal errors and EZSP reset requests":"ember_ncp","EmberZNet stack status callback":"ember_stack","EmberZNet network status callback":"ember_network","zigbee-herdsman's EmberAdapter has no ezsp layer":"no_ezsp","zigbee-herdsman's ASH layer has no readable counters":"no_ash_counters","zigbee-herdsman's EZSP and ASH layers emit no events":"no_ncp_events","not installed":"not_installed","zigbee-herdsman offers no adapter.transport (before 11.0.0)":"old_herdsman","no Home Assistant Supervisor":"no_supervisor","Supervisor data not ready yet":"supervisor_not_ready","no Zigbee2MQTT add-on installed":"no_z2m_addon"},r9=[[/^adapter (.+) offers no Z-Stack byte stream$/,"adapter_no_stream",["adapter"]],[/^zigbee-herdsman's Ezsp has no (.+)$/,"ezsp_missing",["name"]],[/^several Zigbee2MQTT add-ons \((.+)\); assignment to instances follows later$/,"several_addons",["slugs"]],[/^Zigbee2MQTT add-on (\S+) \((.+)\) detected; the energy scan uses it once it is chosen in AZD$/,"addon_found",["slug","state"]],[/^adapter (\S+)$/,"adapter",["adapter"]]];function C9(H,i){let e=t9[i];if(e)return H.t(`capability.reason.${e}`);for(let[t,r,C]of r9){let a=t.exec(i);if(a)return H.t(`capability.reason.${r}`,Object.fromEntries(C.map((V,n)=>[V,a[n+1]??""])))}return i}var J8=new Set(["ember_only","no_attempts","no_confirm","adapter_no_stream","ember_no_hops","ember_no_reset","ember_no_unpi","no_ezsp","zs_needs_zstack"]);function i9(H){if(!H)return!1;let i=t9[H]??r9.find(([e])=>e.test(H))?.[1];return i!==void 0&&J8.has(i)}var R5=class extends h{renderSafe(){let i=this.ctx.store.status.state.data;return i?o`${this.renderAzd(i)} ${i.instances.map(e=>this.renderInstance(e))}`:f(this.ctx,this.ctx.store.status.state.error)}num(i){return i==null?null:String(i)}renderAzd(i){let{i18n:e,platform:t}=this.ctx;return o`<azd-card .heading=${e.t("info.azd")}>
            <p class="muted small">${e.t("info.hint")}</p>
            ${I([[e.t("info.version"),`${i.version} · ${e.t(`sys.mode.${i.mode}`)}`,"azd"],[e.t("info.api"),this.num(i.api_version)],[e.t("info.schema"),this.num(i.schema_version)],[e.t("info.config_schema"),this.num(i.config_schema_version)],[e.t("info.contract"),this.num(i.collector_contract_version)],[e.t("info.ha"),t.hostVersion??null,"ha"],[e.t("info.python"),i.platform?.python??null],[e.t("info.sqlite"),i.platform?.sqlite??null]])}
        </azd-card>`}renderInstance(i){let{i18n:e}=this.ctx,t=S5(i)?.versions,r=i.bridge,C=t?.coordinator??{},a=i.collector_install,V=C.connection?e.t(`info.connection.${C.connection}`):null;return o`<azd-card .heading=${i.name}>
            ${I([[e.t("info.z2m"),t?.z2m??r?.version??null,"z2m"],[e.t("info.herdsman"),t?.herdsman??null],[e.t("info.coordinator_type"),C.type??r?.coordinator?.type??null,"coordinator"],[e.t("info.coordinator_firmware"),C.firmware_revision??t?.coordinator_firmware??r?.coordinator?.revision??null],[e.t("info.coordinator_release"),C.firmware_release??null],[e.t("info.coordinator_product"),this.num(C.product)],[e.t("info.coordinator_transport"),this.num(C.transport_rev)],[e.t("info.coordinator_ezsp"),this.num(C.ezsp_version)],[e.t("info.coordinator_adapter"),C.adapter??null],[e.t("info.coordinator_connection"),V],[e.t("info.zerostack"),C.zerostack?e.textOr(`coord.zerostack.${C.zerostack}`,C.zerostack):null],[e.t("info.coordinator_ieee"),C.ieee??r?.coordinator?.ieee??null],[e.t("info.collector_running"),t?.collector??a?.running_version??null,"collector"],[e.t("info.collector_installed"),a?.installed?.version??null],[e.t("info.collector_bundle"),a?.bundle?.version??null]])}
            ${this.renderCapabilities(i)}
        </azd-card>`}renderCapabilities(i){let{i18n:e}=this.ctx,t={available:"ok",limited:"warn",unsupported:"bad",unknown:"unknown"},r=V=>V.state==="available"?"available":V.state==="unsupported"?i9(V.reason)?"other_adapter":"missing":"partial",C=(V,n)=>e.textOr(`capability.${V.name}`,V.name).localeCompare(e.textOr(`capability.${n.name}`,n.name)),a=(V,n)=>o`<div class="cap">
            <span>${e.textOr(`capability.${V.name}`,V.name)}</span>
            <span class="badge"
                ><span class="dot ${n==="other_adapter"?"unknown":t[V.state]??"unknown"}"></span>${n==="other_adapter"?e.t("caps.state.other_adapter"):e.t(`caps.state.${V.state}`)}</span
            >
            ${V.reason?o`<span class="reason muted small">${C9(e,V.reason)}</span>`:M}
        </div>`;return o`<h3>${e.t("caps.title")}</h3>
            ${i.capabilities.length===0?o`<p class="muted">${e.t("caps.none")}</p>`:o`<div class="caps" data-caps>
                          ${ee.map(V=>{let n=i.capabilities.filter(L=>r(L)===V).sort(C);return n.length===0?M:o`<section class="cap-group" data-cap-group=${V}>
                                        <h4>${e.t(`caps.group.${V}`)}</h4>
                                        ${n.map(L=>a(L,V))}
                                    </section>`})}
                      </div>`}`}};R5.styles=[g,v`
            :host {
                display: grid;
                gap: 16px;
            }
            h3 {
                font-size: 1rem;
                margin: 20px 0 8px;
            }
            .caps {
                display: flex;
                flex-direction: column;
                gap: 8px;
            }
            .cap-group {
                display: grid;
                gap: 10px;
            }
            .cap {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto;
                gap: 2px 12px;
            }
            .cap-group h4 {
                margin: 12px 0 2px;
                font-size: 0.85rem;
                font-weight: 500;
                color: var(--secondary-text-color, #6b7280);
            }
            .cap-group:first-child h4 {
                margin-top: 0;
            }
            .cap .reason {
                grid-column: 1 / -1;
            }
        `];var ee=["available","partial","missing","other_adapter"];var g3=class{constructor(i,e,t){this.follow=!0;this.unread=0;this.box=null;this.onScroll=()=>this.scrolled();this.render=i,this.changed=e,this.max=t}attach(i){i!==this.box&&(this.box?.removeEventListener("scroll",this.onScroll),this.box=i,i?.addEventListener("scroll",this.onScroll,{passive:!0}))}detach(){this.attach(null)}replace(i){let e=this.box;e&&(e.replaceChildren(),this.unread=0,this.add(i.slice(-this.max)),this.toBottom(),this.report())}append(i){i.length===0||!this.box||(this.add(i),this.follow?(this.trim(this.max),this.toBottom()):(this.unread+=i.length,this.trim(this.max*5)),this.report())}latest(){this.follow=!0,this.unread=0,this.trim(this.max),this.toBottom(),this.report()}add(i){let e=this.box;if(!e)return;let t=document.createDocumentFragment();for(let r of i)t.append(this.render(r));e.append(t)}trim(i){let e=this.box;if(!e)return;let t=e.childElementCount-i;if(t<=0)return;let r=e.scrollHeight;for(let C=0;C<t;C++)e.firstElementChild?.remove();this.follow||(e.scrollTop-=r-e.scrollHeight)}toBottom(){let i=this.box;i&&(i.scrollTop=i.scrollHeight)}scrolled(){let i=this.box;if(!i)return;let e=i.scrollHeight-i.scrollTop-i.clientHeight<24;this.follow&&!e?(this.follow=!1,this.report()):!this.follow&&e&&(this.follow=!0,this.unread=0,this.report())}report(){this.changed({follow:this.follow,unread:this.unread})}},a9="<values hidden>";function H9(H,i,e,t=a9){let r=document.createElement("div");r.className=`line lvl-${H.level}`;let C=document.createElement("span");C.className="at",C.textContent=i;let a=document.createElement("span");a.className="lvl",a.textContent=e;let V=document.createElement("span");return V.className="msg",V.textContent=H.message.replaceAll(a9,t),r.append(C," ",a," ",V),r}var V9=`
    .logbox {
        overflow: auto;
        overscroll-behavior: contain;
        font-family: var(--code-font-family, ui-monospace, "Roboto Mono", monospace);
        font-size: 0.8rem;
        line-height: 1.45;
        padding: 8px;
        border-radius: 8px;
        border: 1px solid var(--divider-color, #e0e0e0);
        background: var(--secondary-background-color, #f5f5f5);
        color: var(--primary-text-color, #212121);
    }
    /* Colour only as a border: coloured text on the grey box would be too faint. */
    .logbox .line {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        padding: 1px 0 1px 6px;
        border-left: 3px solid transparent;
    }
    .logbox .at {
        color: var(--secondary-text-color, #616161);
    }
    .logbox .lvl {
        font-weight: 600;
    }
    .logbox .lvl-error {
        border-left-color: var(--error-color, #db4437);
    }
    .logbox .lvl-warning,
    .logbox .lvl-warn {
        border-left-color: var(--warning-color, #ffa600);
    }
`;var te=1e3,o9=2e3,re=1e3,L9=["debug","info","warning","error"];function n9(H,i,e){let t=r=>{let C=L9.indexOf(r==="warn"?"warning":r);return C<0?1:C};return t(H.level)<t(i)?!1:e===""||H.message.toLowerCase().includes(e.toLowerCase())}var I2=class extends h{constructor(){super(...arguments);this.minLevel="debug";this.text="";this.follow=!0;this.unread=0;this.loaded=!1;this.problem=null;this.gap=!1;this.chosen="";this.lines=[];this.cursor=0;this.timer=null;this.reading=!1;this.instanceOf="";this.box=new g3(e=>H9(e,new Date(e.at).toLocaleTimeString(this.ctx.i18n.language),this.ctx.i18n.textOr(`log.level.${e.level}`,e.level),this.ctx.i18n.t("log.values_hidden")),e=>{this.follow=e.follow,this.unread=e.unread},re)}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{this.read()},te)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null,this.box.detach()}instances(){return this.ctx.store.status.state.data?.instances??[]}instanceId(){let e=this.instances(),t=this.ctx.instanceId??this.chosen;return e.some(r=>r.id===t)?t:e[0]?.id??""}updated(e){super.updated(e),this.box.attach(this.renderRoot.querySelector(".logbox"));let t=this.instanceId();t&&t!==this.instanceOf&&(this.instanceOf=t,this.lines=[],this.cursor=0,this.loaded=!1,this.box.replace([]),this.read())}async read(){let e=this.instanceOf;if(!(!e||this.reading||!this.ctx||!this.ctx.platform.canWrite)){this.reading=!0;try{let t=await this.ctx.platform.client.call("log/list",{instance_id:e,after:this.cursor});if(e!==this.instanceOf)return;this.problem=null,this.cursor=t.next,t.gap&&this.loaded&&(this.gap=!0),this.lines.push(...t.lines),this.lines.length>o9&&this.lines.splice(0,this.lines.length-o9);let r=t.lines.filter(C=>n9(C,this.minLevel,this.text));this.loaded?this.box.append(r):this.box.replace(r),this.loaded=!0}catch(t){this.problem=T(this.ctx,t)}finally{this.reading=!1}}}refilter(){this.box.replace(this.lines.filter(e=>n9(e,this.minLevel,this.text)))}renderSafe(){let{i18n:e}=this.ctx;if(!this.ctx.platform.canWrite)return o`<p class="banner info" role="status">${e.t("log.write_only")}</p>`;let t=this.instances();if(!this.ctx.store.status.state.data)return o`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;if(t.length===0)return o`<p class="muted">${e.t("devices.no_instances")}</p>`;let r=this.instanceId(),C=t.find(a=>a.id===r)?.bridge?.log_level??null;return o`<div class="toolbar">
                ${t.length>1&&!this.ctx.instanceId?o`<label class="field"
                              >${e.t("header.instance")}
                              <select
                                  .value=${E1(r)}
                                  @change=${a=>{this.chosen=a.target.value}}
                              >
                                  ${t.map(a=>o`<option value=${a.id}>${a.name}</option>`)}
                              </select></label
                          >`:M}
                <label class="field"
                    >${e.t("log.min_level")}
                    <select
                        .value=${E1(this.minLevel)}
                        @change=${a=>{this.minLevel=a.target.value,this.refilter()}}
                    >
                        ${L9.map(a=>o`<option value=${a}>${e.t(`log.min.${a}`)}</option>`)}
                    </select></label
                >
                <label class="field"
                    >${e.t("log.search")}
                    <input
                        type="search"
                        .value=${E1(this.text)}
                        @input=${a=>{this.text=a.target.value,this.refilter()}}
                    />
                </label>
            </div>
            <p class="hint">
                ${e.t("log.hint",{level:C?e.textOr(`log.level.${C}`,C):e.t("value.missing")})}
            </p>
            <div class="state">
                ${this.follow?o`<span class="muted small">${e.t("log.following")}</span>`:o`<span class="chip" role="status">${e.t("log.paused",{count:this.unread})}</span>
                              <button class="btn secondary" @click=${()=>this.box.latest()}>
                                  <azd-icon .path=${E3}></azd-icon>${e.t("log.latest")}
                              </button>`}
                ${this.gap?o`<span class="muted small">${e.t("log.gap")}</span>`:M}
            </div>
            ${this.problem?o`<p class="error-box" role="alert">${this.problem}</p>`:M}
            ${this.loaded?M:o`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`}
            <div class="logbox" role="log" aria-label=${e.t("log.lines")} tabindex="0"></div>`}};I2.properties={...h.properties,minLevel:{state:!0},text:{state:!0},follow:{state:!0},unread:{state:!0},loaded:{state:!0},problem:{state:!0},gap:{state:!0},chosen:{state:!0}},I2.styles=[g,N5(V9),v`
            .logbox {
                height: calc(100dvh - 300px);
                min-height: 240px;
            }
            .toolbar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 12px;
                align-items: flex-end;
                margin-bottom: 12px;
            }
            .toolbar label.field {
                flex: 1 1 180px;
                min-width: 0;
            }
            .state {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin-bottom: 8px;
                min-height: 40px;
            }
        `];var s9=v`
    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 14px;
        font-size: 0.85rem;
        align-items: center;
    }
    .legend .key {
        display: inline-flex;
        gap: 6px;
        align-items: center;
    }
    .legend svg {
        width: 28px;
        height: 12px;
        overflow: visible;
    }
    .legend line {
        stroke-width: 2.2;
    }
    .k-observed line {
        stroke: var(--primary-color, #03a9f4);
        stroke-width: 3;
    }
    .k-possible line {
        stroke: var(--success-color, #43a047);
    }
    .k-historical line {
        stroke: var(--secondary-text-color, #727272);
        stroke-dasharray: 2 3;
    }
    .k-unknown line {
        stroke: var(--disabled-text-color, #9e9e9e);
        stroke-dasharray: 10 4 2 4;
    }
    .k-weak line {
        stroke: var(--warning-color, #ffa600);
        stroke-dasharray: 7 5;
    }
    .k-unmeasured line {
        stroke: var(--disabled-text-color, #9e9e9e);
        stroke-dasharray: 1 5;
        stroke-width: 2.5;
        stroke-linecap: round;
    }
    .shape-key {
        fill: var(--card-background-color, #fff);
        stroke: var(--primary-text-color, #212121);
        stroke-width: 1.4;
    }
`,W0=o`<svg viewBox="0 0 28 12" aria-hidden="true"><line x1="2" y1="6" x2="26" y2="6"></line></svg>`;function M9(H,i){let e=s4(i),t=M4(i);return o`<div class="legend" role="group" aria-label=${H.t("map.legend")}>
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><rect class="shape-key" x="-5" y="-5" width="10" height="10" rx="2"></rect></svg
            >${H.t("map.role.coordinator")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><circle class="shape-key" r="5"></circle></svg>${H.t("map.role.router")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true">
                <rect class="shape-key" x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)"></rect></svg
            >${H.t("map.role.end_device")}</span
        >
        ${e.map(r=>o`<span class="key k-${r.kind}" data-kind=${r.kind} data-count=${r.count}
                    >${W0}${H.t(`map.kind.${r.kind}`)} (${r.count})</span
                >`)}
        ${t.weak?o`<span class="key k-weak">${W0}${H.t("map.style.weak")} (${t.weak})</span>`:M}
        ${t.unmeasured?o`<span class="key k-unmeasured">${W0}${H.t("map.style.unmeasured")} (${t.unmeasured})</span>`:M}
    </div>`}var Ce=1e4,d9=[1,2,3,5,10],l9="azd.map.neighbors",x3=new Map,c9=new Map,K={search:"",filters:{...w0},routes:!1,skipOffline:!1},ie=0;function G0(H,i,e){return H.query("network_map/get",{instance_id:i,neighbors:e})}var N2=class extends h{constructor(){super(...arguments);this.route={view:"map"};this.message=null;this.now=Date.now();this.timer=null;this.mount=++ie;this.onKey=e=>{e.key==="Escape"&&this.selectedFor(this.instanceId()??"")&&this.select(null)}}connectedCallback(){super.connectedCallback(),this.dataset.mount=String(this.mount),window.addEventListener("keydown",this.onKey),this.timer=setInterval(()=>{let e=this.result();(e?.scan?.running||T0(e,Date.now())>0)&&(this.now=Date.now()),e?.scan?.running&&this.rereadWhileScanning()},1e3)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("keydown",this.onKey),this.timer&&clearInterval(this.timer),this.timer=null}rereadWhileScanning(){let e=this.instanceId();if(!this.ctx||!e)return;let t=G0(this.ctx.store,e,this.neighbors()),{loading:r,fetchedAt:C}=t.state;!r&&Date.now()-(C??0)>=Ce&&t.refresh(!0)}instanceId(){return this.route.instanceId?this.route.instanceId:this.ctx.instanceId?this.ctx.instanceId:this.ctx.store.status.state.data?.instances[0]?.id}neighbors(){let e=this.ctx.platform.storage?.getItem(l9);if(e==="all")return"all";let t=Number(e);return d9.includes(t)?t:3}result(){let e=this.instanceId();return!this.ctx||!e?null:G0(this.ctx.store,e,this.neighbors()).state.data??null}selectedFor(e){let t=this.route.instanceId===e?this.route.ieee:void 0;return t&&c9.get(e)!==t&&(c9.set(e,t),x3.set(e,t)),x3.get(e)??null}select(e){let t=this.instanceId();t&&(x3.set(t,e),this.requestUpdate(),e&&this.canvas()?.reveal(e))}canvas(){return this.renderRoot.querySelector("azd-map-canvas")}renderSafe(){let{i18n:e}=this.ctx,t=this.instanceId();if(!t)return o`<azd-card><p class="muted">${e.t("devices.no_instances")}</p></azd-card>`;let r=this.watch(G0(this.ctx.store,t,this.neighbors())),C=r.data;if(!C)return f(this.ctx,r.error,{failed:"map.load_failed",reason:"call"});queueMicrotask(()=>{this.dataset.ready=String(this.mount)}),this.watch(this.ctx.store.query("system/info"));let a=this.watch(C2(this.ctx,t,"24h")).data,V=new Map((a?.devices??[]).map(b=>[b.ieee,b.category])),n=new Map;for(let[b,F]of V)(F==="warning"||F==="critical")&&n.set(b,F);let L=L4(C.edges),d=K.filters!==w0&&Object.values(K.filters).some(Boolean)?new Set(C.nodes.filter(b=>!n4(b,K.filters,V,L)).map(b=>b.ieee)):null,p=d?.size?C.nodes.filter(b=>!d.has(b.ieee)):C.nodes,l=this.selectedFor(t);l&&d?.has(l)&&(x3.set(t,null),l=null);let c=C.nodes.find(b=>b.ieee===l),m=k0(p,K.search),u=new Set(m.map(b=>b.ieee)),A=K.search.trim()?new Set(p.filter(b=>!u.has(b.ieee)).map(b=>b.ieee)):null,y=d4(c),k=C.nodes.find(b=>b.role==="coordinator")?.ieee,Z=new Map;for(let b of k?C.edges:[]){let F=b.a===k?b.b:b.b===k?b.a:null,B5=F?D1(this.ctx,t,F):null;F&&B5&&Z.set(F,B5)}let Q=this.ctx.store.status.state.data?.mode==="replay";return o`${Q?o`<p><span class="chip warn">${e.t("map.replay")}</span></p>`:M}
            ${this.renderScanBar(C)}
            ${this.message?o`<div class="banner ${this.message.tone}" role=${this.message.tone==="error"?"alert":"status"}>${this.message.text}</div>`:M}
            ${this.renderTools(C,m.length,l,m)}
            <div class="layout">
                <div class="stage">
                    <azd-map-canvas
                        .nodes=${C.nodes}
                        .edges=${C.edges}
                        .selected=${l}
                        .highlight=${y}
                        .dimmed=${A}
                        .excluded=${d}
                        .hits=${u}
                        .badges=${n}
                        ?movable=${D(this.ctx)==="write"}
                        label=${e.t("map.canvas_label",{nodes:C.nodes.length,edges:C.edges.length})}
                        .describeNode=${b=>this.describeNode(C,b)}
                        .describeEdge=${b=>this.describeEdge(C,b,Z)}
                        @node-select=${b=>this.select(b.detail.ieee)}
                        @node-move=${b=>{this.move(t,b.detail)}}
                        @layout-settle=${b=>{this.keepRest(t,b.detail.positions)}}
                    ></azd-map-canvas>
                    <div class="zoom">
                        <button aria-label=${e.t("map.zoom_in")} @click=${()=>this.canvas()?.zoom(1.3)}>
                            <azd-icon .path=${e0}></azd-icon>
                        </button>
                        <button aria-label=${e.t("map.zoom_out")} @click=${()=>this.canvas()?.zoom(1/1.3)}>
                            <azd-icon .path=${J3}></azd-icon>
                        </button>
                        <button aria-label=${e.t("map.fit")} @click=${()=>this.canvas()?.fit(!0)}>
                            <azd-icon .path=${W3}></azd-icon>
                        </button>
                    </div>
                    <div class="over">${M9(this.ctx.i18n,C.edges)}</div>
                </div>
                <azd-card class="detail">${c?this.renderDetail(C,c,V):this.renderSummary(C,p)}</azd-card>
            </div>`}renderScanBar(e){let{i18n:t}=this.ctx,r=e.scan,C=D(this.ctx),a=T0(e,this.now),V=r?.running===!0,n=V&&r?this.renderScanProgress(e,r):o`<div class="grow">${this.renderLastScan(e)}</div>`,L=this.renderScanControls(e,C,V,a);return o`<div class="scanbar">
                ${n}
                ${L}
            </div>
            ${!V&&C==="write"?o`<p class="muted small">
                          ${K.routes?t.t("map.scan.routes_hint"):t.t("map.scan.hint")}
                          ${e.channel.streamed?M:o` ${t.t("map.scan.not_streamed_hint")}`}
                          ${a>0?o` <strong>${t.t("map.scan.locked",{min:Math.ceil(a/6e4)})}</strong>`:M}
                      </p>`:M}`}renderScanProgress(e,t){let{i18n:r}=this.ctx,C=t.total??0,a=t.done??0,V=t.current,n=V?Math.max(0,Math.round((this.now-V.since)/1e3)):null;return o`<div class="grow" role="status">
            <strong>${r.t("map.scan.progress",{done:a,total:C})}</strong>
            ${t.mode==="not_streamed"?o` · <span class="chip">${r.t("map.scan.not_streamed")}</span>`:M}
            ${t.state==="waiting"?o`<div class="muted small">${r.t("map.scan.waiting_radio")}</div>`:M}
            ${V?o`<div class="muted small">
                          ${r.t(`map.scan.query.${V.query}`,{name:V.ieee?this.nameOf(e,V.ieee):"",attempt:V.attempt})}
                          · ${r.t("map.scan.wait",{s:n??0,max:Math.round(V.timeout_ms/1e3)})}
                      </div>`:M}
            ${t.last_answer?o`<div class="muted small">
                          ${r.t("map.scan.last_answer",{name:t.last_answer.ieee?this.nameOf(e,t.last_answer.ieee):r.t("map.scan.z2m"),ago:r.ago(t.last_answer.at,this.now)})}
                      </div>`:M}
            <progress max=${Math.max(1,C)} .value=${a} aria-label=${r.t("map.scan.progress",{done:a,total:C})}></progress>
        </div>`}renderScanControls(e,t,r,C){let{i18n:a}=this.ctx,V=e.scan;return t!=="write"?o`<span class="muted small">${a.t(t==="replay"?"map.scan.replay":"map.scan.read_only")}</span>`:r?o`<button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>{this.cancel(V?.task_id??null)}}>
                ${a.t("map.scan.cancel")}
            </button>`:o`<label class="check"
                ><input
                    type="checkbox"
                    .checked=${K.routes}
                    @change=${n=>{K.routes=n1(n),this.requestUpdate()}}
                />${a.t("map.scan.routes")}</label
            >
            <label class="check" title=${e.channel.streamed?"":a.t("map.scan.skip_offline_z2m")}
                ><input
                    type="checkbox"
                    .checked=${K.skipOffline}
                    ?disabled=${!e.channel.streamed}
                    @change=${n=>{K.skipOffline=n1(n),this.requestUpdate()}}
                />${a.t("map.scan.skip_offline")}</label
            >
            <button class="btn" ?disabled=${!!this.busy||C>0} @click=${()=>{this.scan(e.instance_id)}}>
                <azd-icon .path=${r1}></azd-icon>${a.t("map.scan.start")}
            </button>
            ${V1(this.ctx,"network_map/scan")}`}renderLastScan(e){let{i18n:t}=this.ctx,r=e.scan;if(!r?.finished_at)return o`<span class="muted">${t.t(e.tables.count?"map.scan.tables_only":"map.scan.never")}</span>`;let C=r.state!=="succeeded";return o`<span class=${C?"chip warn":"muted"}
            >${t.t(`map.source.${r.source}`)} · ${t.dateTime(r.finished_at)}
            (${t.ago(r.finished_at,this.now)})${C?o` · ${t.textOr(`map.scan.state.${r.state}`,r.state)}`:M}${r.mode==="not_streamed"?o` · ${t.t("map.scan.not_streamed")}`:M}</span
        >`}async scan(e){this.message=null;let t={instance_id:e,routes:K.routes,...K.skipOffline?{skip_offline:!0}:{}};await this.call("network_map/scan",t,r=>{r.started||(this.message={tone:"info",text:this.ctx.i18n.t("map.scan.joined")})},`${this.ctx.i18n.t("map.scan.failed")} `)}async cancel(e){if(e){this.busy=!0;try{await this.ctx.store.client.call("task/cancel",{id:e})}catch(t){this.message={tone:"error",text:T(this.ctx,t)}}finally{this.busy=!1}}}async call(e,t,r,C=""){await this.whileBusy(async()=>{try{r?.(await this.ctx.store.client.call(e,t))}catch(a){this.message={tone:"error",text:`${C}${T(this.ctx,a)}`}}})}async move(e,t){try{await this.ctx.store.client.call("network_map/layout/move",{instance_id:e,...t,pinned:!0})}catch(r){this.canvas()?.revert(t.ieee),this.message={tone:"error",text:T(this.ctx,r)}}}async keepRest(e,t){if(D(this.ctx)!=="write"||t.length===0)return;let r=this.result()?.layout_version;try{await this.ctx.store.client.call("network_map/layout/settle",{instance_id:e,positions:t,...r===void 0?{}:{layout_version:r}})}catch(C){this.message={tone:"error",text:T(this.ctx,C)}}}async rearrange(e){await this.call("network_map/layout/reset",{instance_id:e},()=>this.canvas()?.follow())}renderTools(e,t,r,C){let{i18n:a}=this.ctx,V=K.filters,n=c=>{K.filters={...K.filters,...c},this.requestUpdate()},L=e.nodes.filter(c=>c.role==="router").sort((c,m)=>(c.name??c.ieee).localeCompare(m.name??m.ieee)),s=p4(e.nodes),d=r?C.findIndex(c=>c.ieee===r):-1,p=this.neighbors(),l=(c,m)=>z1(a.t(`map.filter.${c}`),String(V[c]??""),[["",a.t(`map.filter.${c}_all`)],...m],u=>n({[c]:u}));return o`<div class="toolbar">
            <input
                class="search"
                type="search"
                aria-label=${a.t("map.search")}
                placeholder=${a.t("map.search")}
                .value=${K.search}
                @input=${c=>{K.search=R(c);let m=k0(e.nodes,K.search)[0];m&&this.select(m.ieee),this.requestUpdate()}}
                @keydown=${c=>{if(c.key!=="Enter"||C.length===0)return;let m=C[(d+1)%C.length];m&&this.select(m.ieee)}}
            />
            ${K.search.trim()?o`<span class="count" aria-live="polite">${t?`${d+1>0?d+1:1}/${t}`:a.t("map.no_hits")}</span>`:M}
            ${l("role",[["router",a.t("map.role.router")],["end_device",a.t("map.role.end_device")]])}
            ${l("category",["critical","warning","watch","insufficient","ok"].map(c=>[c,a.t(`diag.category.${c}`)]))}
            ${l("router",L.map(c=>[c.ieee,$(a,c.name,c.ieee)]))}
            ${l("signal",[["weak",a.t("map.filter.signal_weak")],["unmeasured",a.t("map.filter.signal_unmeasured")]])}
            ${s.length?l("area",s.map(c=>[c,c])):M}
            ${z1(a.t("map.neighbors"),String(p),[...d9.map(c=>[String(c),a.t("map.neighbors_n",{n:c})]),["all",a.t("map.neighbors_all")]],c=>{this.ctx.platform.storage?.setItem(l9,c),this.requestUpdate()})}
            ${D(this.ctx)==="write"?o`<button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>{this.rearrange(e.instance_id)}}>
                          ${a.t("map.rearrange")}
                      </button>`:M}
        </div>`}nameOf(e,t){let r=e.nodes.find(C=>C.ieee===t);return r?.role==="coordinator"?this.ctx.i18n.t("map.role.coordinator"):$(this.ctx.i18n,r?.name??null,t)}describeNode(e,t){let{i18n:r}=this.ctx,C=[this.nameOf(e,t.ieee),r.t(`map.role.${t.role}`)];return t.availability==="offline"&&C.push(r.t("map.availability.offline")),t.unattached&&C.push(r.t(`map.unattached.${t.unattached}`)),C.join(", ")}describeEdge(e,t,r){let{i18n:C}=this.ctx,a=e.nodes.find(d=>d.role==="coordinator")?.ieee,V=t.a===a?r.get(t.b):t.b===a?r.get(t.a):void 0,n=`${this.nameOf(e,t.a)} – ${this.nameOf(e,t.b)}`,L=Object.entries(t.lqi_by).map(([d,p])=>C.t("map.edge.lqi_by",{name:this.nameOf(e,d),lqi:p??"–"})).join(", "),s=t.lqi_at??t.observed_at;return[n,C.t(`map.kind.${t.kind}`),t.measured?L:C.t("map.style.unmeasured"),V?C.t("map.edge.rssi",{value:C.withUnit(V.rssi,"unit.dbm")}):"",s?C.ago(s,this.now):""].filter(Boolean).join(" · ")}renderSummary(e,t){let{i18n:r}=this.ctx,C={coordinator:0,router:0,end_device:0,unknown:0};for(let L of e.nodes)C[L.role]+=1;let a={coordinator:0,router:0,end_device:0,unknown:0};for(let L of t)a[L.role]+=1;let V=L=>t.length===e.nodes.length?C[L]:r.t("map.x_of_y",{x:a[L],y:C[L]}),n=e.nodes.filter(L=>L.zone==="offline").length;return o`<h2>${r.t("map.summary")}</h2>
            ${I([[r.t("map.role.router"),V("router")],[r.t("map.role.end_device"),V("end_device")],[r.t("map.tables"),e.tables.newest_at?r.t("map.tables_age",{count:e.tables.count,ago:r.ago(e.tables.newest_at,this.now)}):r.t("map.no_tables")],!!n&&[r.t("map.offline_zone"),n],!!e.rtg_unsupported&&[r.t("map.rtg_unsupported"),e.rtg_unsupported]],"")}
            <p class="muted small">${r.t("map.select_hint")}</p>`}renderDetail(e,t,r){let{i18n:C}=this.ctx,a=e.instance_id,V=r.get(t.ieee),n=t.table,L=this.ctx.platform.deviceLink?.(t.ieee)??null,s={view:"diagnosis",stop:"devices",instanceId:a,ieee:t.ieee},d={view:"device",instanceId:a,ieee:t.ieee};return o`<h2>${this.nameOf(e,t.ieee)}</h2>
            ${I([[C.t("map.detail.role"),C.t(`map.role.${t.role}`)],(t.manufacturer||t.model)&&[C.t("map.detail.model"),[t.manufacturer,t.model].filter(Boolean).join(" · ")],[C.t("map.detail.availability"),o`${C.t(`map.availability.${t.availability??"unknown"}`)}${t.last_seen?o` · ${C.t("map.detail.last_seen",{ago:C.ago(t.last_seen,this.now)})}`:M}`],V&&[C.t("map.detail.diagnosis"),C.t(`diag.category.${V}`)],t.area&&[C.t("map.detail.area"),t.area],t.role==="end_device"&&[C.t("map.detail.parent"),this.parentValue(e,t)],t.unattached&&[C.t("map.detail.note"),C.t(`map.unattached.${t.unattached}`)],[C.t("map.detail.path"),this.pathValue(e,t)],[C.t("map.detail.neighbors"),C.t(`map.neighbor_state.${t.neighbor_state}`)],n&&[C.t("map.detail.table"),this.tableValue(t,n)]],"")}
            <div class="links">
                ${_(this.ctx,s,C.t("map.open_diagnosis"),"btn secondary")}
                ${_(this.ctx,d,C.t("map.open_device"),"btn secondary")}
                ${L?o`<a class="btn secondary" href=${L} target="_top">${C.t("map.open_ha")}</a>`:M}
            </div>`}parentValue(e,t){let{i18n:r}=this.ctx;return t.parent?.value?o`${this.nameOf(e,t.parent.value)}
            <span class="muted small"
                >(${r.t(`map.source.${t.parent.source??"unknown"}`)}${t.parent.observed_at?o`, ${r.ago(t.parent.observed_at,this.now)}`:M})</span
            >`:r.t(t.parent?.reliability==="contradictory"?"map.detail.parent_contradictory":"map.detail.parent_unknown")}pathValue(e,t){let{i18n:r}=this.ctx,C=t.path;return C?o`<ol class="chain">
                ${C.nodes.map(a=>o`<li>${this.nameOf(e,a)}</li>`)}
            </ol>
            <span class="muted small"
                >${r.t(`map.path.${C.kind}`)} · ${r.ago(C.observed_at,this.now)}${C.estimated?o` · ${r.t("map.path.estimated")}`:M}${C.gap?.hops?o` · ${r.t("map.path.gap",{hops:C.gap.hops})}`:M}</span
            >`:r.t("map.path.none")}tableValue(e,t){let{i18n:r}=this.ctx;return o`${t.last_query?o`<strong>${r.t(`map.table.${t.last_query.status}`)}</strong>
                      (${t.last_query.reason}) · ${r.t("map.table.data_from")}`:r.t(`map.table.${t.status}`)} · ${r.t("map.table.entries",{n:t.neighbors})} ·
            ${r.ago(t.at,this.now)} · ${r.t(`map.source.${t.source}`)}
            ${t.routes_status!=="not_asked"?o`<br />${r.t(`map.routes.${t.routes_status}`,{n:t.active_routes})}`:M}
            ${e.rtg_unsupported?o`<br />${r.t("map.routes.remembered")}`:M}`}};N2.properties={...h.properties,route:{attribute:!1},message:{state:!0},now:{state:!0}},N2.styles=[g,s9,v`
            .layout {
                display: grid;
                grid-template-columns: minmax(0, 1fr) 320px;
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 1000px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .stage {
                position: relative;
                height: min(72vh, 820px);
                min-height: 380px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
                background: var(--card-background-color, #fff);
                overflow: hidden;
            }
            @media (max-width: 600px) {
                .stage {
                    height: 62vh;
                }
            }
            .zoom {
                position: absolute;
                right: 10px;
                top: 10px;
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .zoom button {
                width: 40px;
                height: 40px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
                cursor: pointer;
                display: grid;
                place-items: center;
            }
            .over {
                position: absolute;
                left: 10px;
                bottom: 10px;
                right: 60px;
                background: color-mix(in srgb, var(--card-background-color, #fff) 88%, transparent);
                border-radius: 8px;
                padding: 6px 10px;
            }
            .scanbar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 16px;
                align-items: center;
                margin-bottom: 12px;
            }
            .scanbar .grow {
                flex: 1 1 260px;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            label.check {
                display: inline-flex;
                gap: 6px;
                align-items: center;
                min-height: 40px;
            }
            progress {
                width: 100%;
                height: 8px;
            }
            .detail dl {
                display: grid;
                grid-template-columns: auto minmax(0, 1fr);
                gap: 6px 12px;
                margin: 0;
                font-size: 0.92rem;
            }
            .detail dt {
                color: var(--secondary-text-color, #616161);
            }
            .detail dd {
                margin: 0;
                overflow-wrap: anywhere;
            }
            .detail h2 {
                font-size: 1.1rem;
                margin: 0 0 8px;
                overflow-wrap: anywhere;
            }
            .detail .links {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-top: 12px;
            }
            .count {
                font-variant-numeric: tabular-nums;
                color: var(--secondary-text-color, #616161);
                white-space: nowrap;
            }
            .chain {
                margin: 0;
                padding-left: 18px;
            }
        `];function U0(H){let i=H.connection;return i?H.transport==="replay"?{tone:"unknown",key:"infra.mqtt.replay"}:i.connected?{tone:"ok",key:"infra.mqtt.connected"}:{tone:"bad",key:i.problem?`infra.mqtt.problem.${i.problem}`:"infra.mqtt.down"}:{tone:"unknown",key:"infra.mqtt.none"}}function K0(H){let i=H.collector?.state??(H.ingest.last_batch_at==null?"none":void 0);return i==="none"?{tone:"unknown",key:"infra.collector.none"}:i==="active"?{tone:"ok",key:"infra.collector.active"}:i==="quiet"?{tone:"warn",key:"infra.collector.quiet"}:{tone:"unknown",key:"infra.collector.unjudged"}}function f3(H,i){if(i!=="connected")return{tone:"unknown",key:"infra.z2m.connecting"};if(!H.connection?.connected)return{tone:"unknown",key:"infra.z2m.no_mqtt"};let e=H.bridge;return e?e.state==="online"?{tone:"ok",key:"infra.z2m.online"}:e.state==="offline"?{tone:"bad",key:"infra.z2m.offline"}:e.received?{tone:"unknown",key:"infra.z2m.no_state"}:{tone:"unknown",key:"infra.z2m.waiting"}:{tone:"unknown",key:"infra.z2m.unknown"}}function p9(H){return H.connection?.connected===!0&&H.ingest.last_batch_at===null}function b3(H){return H?H.failure?{tone:"bad",key:"infra.storage.failed"}:H.backend==="memory"?{tone:"warn",key:"infra.storage.memory"}:H.ready!==!0?{tone:"unknown",key:"infra.storage.opening"}:H.state==="failed"?{tone:"bad",key:"infra.storage.failed"}:H.paused?{tone:"warn",key:"infra.storage.paused"}:(H.write_errors??0)>0&&H.write_backoff_s?{tone:"warn",key:"infra.storage.write_errors"}:{tone:"ok",key:"infra.storage.ok"}:{tone:"unknown",key:"infra.storage.unknown"}}var m9=["batches_lost","batches_rejected","batches_late","batches_bad_time","collector_dropped_events","events_invalid","events_unknown_type","events_bad_time","events_unresolved_device","internal_errors"];function z5(H){return H.includes("bad")?"bad":H.includes("warn")?"warn":H.includes("unknown")?"unknown":"ok"}var u9="azd.dismissed.collector.v1",P5=class extends h{constructor(){super(...arguments);this.dismissed=new Set;this.onPeriod=()=>this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(Y,this.onPeriod)}connectedCallback(){super.connectedCallback(),window.addEventListener(Y,this.onPeriod);try{let e=this.ctx?.platform.storage?.getItem(u9);this.dismissed=new Set(e?JSON.parse(e):[])}catch{this.dismissed=new Set}}renderSafe(){let{store:e,i18n:t}=this.ctx,r=e.status.state,C=r.data,a=m1(this.ctx),V=r.stale?"stale":"",n=(s,d)=>o`<azd-card class="span-6 ${V}" .heading=${s}>${d}</azd-card>`,L=s=>a.map(s);return o`
            <div class="grid">
                ${this.renderBanners(a)}
                <azd-card class="span-12 ${V}">${this.renderBand(C,a)}</azd-card>
                ${C?[L(s=>o`<azd-metric-overview
                                      class="span-12"
                                      .ctx=${this.ctx}
                                      .rev=${this.rev}
                                      .instance=${s}
                                      ?multiple=${a.length>1}
                                      ><azd-card slot="side" class=${V} .heading=${t.t("infra.title")}
                                          >${this.renderInfrastructure(s,C)}</azd-card
                                      ></azd-metric-overview
                                  >`),L(s=>n(t.t("bridge.title"),this.renderBridge(s))),L(s=>o`<azd-router-card
                                      class="span-6"
                                      .ctx=${this.ctx}
                                      .rev=${this.rev}
                                      .instance=${s}
                                      .period=${o1(this.ctx.platform.storage??void 0)}
                                  ></azd-router-card>`),L(s=>o`<azd-radio-card class="span-6" .ctx=${this.ctx} .rev=${this.rev} .instance=${s}></azd-radio-card>`),L(s=>n(t.t("collector.title"),this.renderCollector(s))),n(t.t("storage.title"),this.renderStorage(C.storage))]:o`<azd-card class="span-6" .heading=${t.t("infra.title")}>${this.renderSourceState()}</azd-card>`}
            </div>
        `}renderSourceState(){return f(this.ctx,this.ctx.store.status.state.error,{failed:null})}renderBanners(e){let{i18n:t,store:r,platform:C}=this.ctx,a=[];r.status.state.data?.mode==="replay"&&a.push(O("info",l1,t.t("banner.replay")));for(let V of e){if(!p9(V)||this.dismissed.has(V.id))continue;let n=C.storage?o`<button
                      class="icon-btn"
                      @click=${()=>this.dismiss(V.id)}
                      aria-label=${t.t("action.dismiss")}
                      title=${t.t("action.dismiss")}
                  >
                      <azd-icon .path=${X1}></azd-icon>
                  </button>`:M;a.push(O("warn",q,o`<strong>${e.length>1?`${V.name}: `:""}${t.t("banner.collector.title")}</strong>
                        – ${t.t("banner.collector.text")}
                        <a href=${Z5} target="_blank" rel="noreferrer">${t.t("banner.collector.link")}</a>
                        · ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}`,{end:n}))}for(let V of e){let n=V.collector_install;n?.state==="update_available"&&a.push(O("info",N,o`<strong>${e.length>1?`${V.name}: `:""}${t.t("banner.collector_update.title")}</strong>
                        – ${t.t("banner.collector_update.text",{installed:n.installed?.version??n.running_version??"–",bundle:n.bundle?.version??"–"})}
                        · ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}`))}return a.length?o`<div class="span-12 banners">${a}</div>`:o``}dismiss(e){this.dismissed.add(e);try{this.ctx.platform.storage?.setItem(u9,JSON.stringify([...this.dismissed].slice(-50)))}catch{}this.requestUpdate()}renderBand(e,t){let{i18n:r}=this.ctx;if(!e)return o`<div class="band">
                <div class="band-main">
                    <azd-icon class="band-icon unknown" .path=${l1}></azd-icon>
                    <div>${this.renderSourceState()}</div>
                </div>
            </div>`;let C=t.map(U0),a=t.map(Z=>f3(Z,this.ctx.store.client.link)),V=t.map(Z=>K0(Z)),n=b3(e.storage),L=V.map(Z=>Z.tone==="unknown"?"warn":Z.tone),s=t.length===0?"unknown":z5([...C.map(Z=>Z.tone),...a.map(Z=>Z.tone),...L,n.tone]),d=t.length===0?r.t("band.no_instances"):r.t(`band.headline.${s}`),p=t.length===0?r.t("band.add_instance"):this.bandSentence(C,a,V),l=t.map(Z=>Z.bridge).filter(Z=>Z&&Z.devices!==null),c=Z=>l.some(Q=>Q?.[Z]!==null&&Q?.[Z]!==void 0)?l.reduce((Q,b)=>Q+(b?.[Z]??0),0):null,m=l.length?c("devices"):t.reduce((Z,Q)=>Z+Q.devices,0),u=c("routers"),A=c("offline"),y=t.filter(Z=>Z.connection?.connected).length,k=(Z,Q,b)=>o`<div class="stat">
            <azd-icon .path=${Z}></azd-icon>
            <div>
                <div class="value">${Q}</div>
                <div class="muted small">${b}</div>
            </div>
        </div>`;return o`<div class="band">
            <div class="band-main">
                <azd-icon class="band-icon ${s}" .path=${s==="ok"?d1:s==="unknown"?l1:q}></azd-icon>
                <div>
                    <h2>${d}</h2>
                    <p class="muted">${p}</p>
                </div>
            </div>
            <div class="stats">
                ${m!==null?k(x1,r.number(m),r.t("band.devices")):M}
                ${u!==null?k(J1,r.number(u),r.t("band.routers")):M}
                ${A!==null?k(q,r.number(A),r.t("band.offline")):M}
                ${k(l5,`${r.number(y)}/${r.number(t.length)}`,r.t("band.instances_connected"))}
                ${this.renderRatings(t)}
            </div>
        </div>`}renderRatings(e){let{i18n:t}=this.ctx;if(e.length===0)return M;let r=o1(this.ctx.platform.storage??void 0),C=c3(e.map(n=>this.watch(C2(this.ctx,n.id,r,!1)).data?.counts));if(!C)return M;let a=this.ctx.platform.basePath,V=(n,L)=>{let s={view:"diagnosis",stop:"devices",filter:n};return o`<a
                class="stat ${n}"
                data-rating=${n}
                href=${B(s,a)}
                @click=${d=>C1(this.ctx,d,s)}
            >
                <azd-icon .path=${L}></azd-icon>
                <div>
                    <div class="value">${t.number(C[n])}</div>
                    <div class="muted small">${t.t(`band.rating.${n}`)}</div>
                </div>
            </a>`};return o`${V("critical",h1)}${C.warning>0?V("warning",q):M}${V("watch",f1)}`}bandSentence(e,t,r){let{i18n:C}=this.ctx,a=z5(e.map(L=>L.tone)),V=z5(t.map(L=>L.tone)),n=z5(r.map(L=>L.tone));return C.t("band.sentence",{mqtt:C.t(`band.mqtt.${a}`),z2m:C.t(`band.z2m.${V}`),collector:C.t(`band.collector.${n}`)})}dot(e){return o`<span class="dot ${e}"></span>`}badge(e){return o`<span class="badge">${this.dot(e.tone)}${this.ctx.i18n.t(e.key)}</span>`}renderInfrastructure(e,t){let{i18n:r}=this.ctx,C=t.generated_at??Date.now(),a=e.connection,V=f3(e,this.ctx.store.client.link),n=e.bridge,L=n?.last_device_message??null,s=e.ingest.last_batch_at,d=l=>l?o`<span class="muted small">${l}</span>`:M,p=(l,c,m)=>o`<div class="row">
            <azd-icon .path=${l}></azd-icon>
            <span>${c}</span>
            <span class="state">${m}</span>
        </div>`;return o`
            <div class="inst-title">
                <strong>${e.name}</strong><span class="muted small">${e.base_topic}</span>
            </div>
            <div class="rows">
                ${p(i0,r.t("infra.mqtt"),o`${this.badge(U0(e))}
                    ${d(a?.connected&&a.since&&e.transport!=="replay"?r.t("infra.since",{time:r.ago(a.since,C)}):a?.message)}`)}
                ${p(X3,r.t("infra.z2m"),o`${this.badge(V)} ${d(n?.version&&r.t("infra.z2m.version",{version:n.version}))}
                    ${d(n?.state_at&&V.tone!=="unknown"&&r.t("infra.z2m.reported",{time:r.ago(n.state_at,C)}))}`)}
                ${p(m5,r.t("infra.last_message"),L?o`<span>${r.ago(L.at,C)}</span>${d(L.name??L.ieee)}`:o`<span class="badge">${this.dot("unknown")}${r.t("infra.last_message.none")}</span>`)}
                ${p(H5,r.t("infra.collector"),o`${this.badge(K0(e))}
                    ${d(s&&r.t("infra.collector.last",{time:r.ago(s,C)}))}`)}
                ${p(V5,r.t("infra.storage"),this.badge(b3(t.storage)))}
            </div>
            <div class="card-foot muted small">
                ${t.generated_at?r.t("state.as_of",{time:r.dateTime(t.generated_at)}):M}
                ${this.ctx.store.status.state.stale?o` · <strong>${r.t("state.stale")}</strong>`:M}
            </div>
        `}renderBridge(e){let{i18n:t,store:r}=this.ctx,C=e.bridge,a=this.ctx.platform.basePath,V=t.t("value.missing"),n=(p,l)=>p==null?V:l(p),L=(p,l,c,m)=>o`<a
            class="navrow"
            href=${B(p,a)}
            @click=${u=>C1(this.ctx,u,p)}
        >
            <azd-icon .path=${l}></azd-icon>
            <span class="grow">${c}<span class="muted small detail">${m}</span></span>
            <azd-icon .path=${Q3}></azd-icon>
        </a>`,s=C?.devices??null,d=C?.groups??null;return o`
            <div class="inst-title">
                <strong>${e.name}</strong>
                ${this.badge(f3(e,r.client.link))}
            </div>
            ${C?.restart_required?O("warn",q,t.t("bridge.restart_required")):M}
            ${C?.received?I([[t.t("bridge.version"),C.version??V],[t.t("bridge.coordinator"),C.coordinator?.type?t.t("bridge.coordinator_value",{type:C.coordinator.type,revision:C.coordinator.revision??V}):V],[t.t("bridge.channel"),C.network?.channel??V],[t.t("bridge.permit_join"),n(C.permit_join,p=>t.t(`bridge.permit_join.${p?"open":"closed"}`))],[t.t("bridge.availability"),n(C.availability_enabled,p=>t.t(p?"value.on":"value.off"))]]):o`<p class="muted">${t.t("bridge.no_data")}</p>`}
            <nav class="navrows" aria-label=${t.t("bridge.nav")}>
                ${L({view:"devices",tab:"list"},Y1,t.t("devices.tab.list"),s===null?"":C?.offline!==null&&C?.offline!==void 0?t.t("bridge.nav.devices_offline",{count:t.number(s),offline:t.number(C.offline)}):t.t("bridge.nav.devices",{count:t.number(s)}))}
                ${L({view:"devices",tab:"groups"},L5,t.t("devices.tab.groups"),d===null?"":t.t("bridge.nav.groups",{count:t.number(d)}))}
                ${L({view:"devices",tab:"bindings"},s5,t.t("devices.tab.bindings"),"")}
            </nav>
        `}renderCollector(e){let{i18n:t}=this.ctx,r=e.ingest,C=m9.filter(a=>(r[a]??0)>0);return o`
            <div class="inst-title">
                <strong>${e.name}</strong>
            </div>
            ${I([[t.t("collector.batches_accepted"),t.withUnit(r.batches_accepted,"unit.batches")],[t.t("collector.events_accepted"),t.withUnit(r.events_accepted,"unit.events")],[t.t("collector.observations_created"),t.withUnit(r.observations_created,"unit.values")],...C.map(a=>[t.t(`collector.${a}`),o`<span class="badge">${this.dot("warn")}${t.number(r[a])}</span>`]),[t.t("collector.last_rejection"),r.last_rejection||null]])}
            ${C.length===0&&r.batches_accepted>0?o`<p class="muted small">${t.t("collector.no_problems")}</p>`:M}
            ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}
        `}renderStorage(e){let{i18n:t}=this.ctx,r=e.used_bytes??e.size_bytes,C=e.max_size_bytes,a=r!==void 0&&C?Math.min(100,r/C*100):void 0,V=(n,L)=>n?L(n):null;return o`
            ${this.badge(b3(e))}
            ${a!==void 0&&r!==void 0&&C?o`<div
                              class="meter"
                              role="meter"
                              aria-valuemin="0"
                              aria-valuemax="100"
                              aria-valuenow=${Math.round(a)}
                              aria-label=${t.t("storage.used")}
                          >
                              <svg width="100%" height="8" aria-hidden="true">${S`<rect class="fill" x="0" y="0" height="8" width=${`${a}%`}></rect>`}</svg>
                          </div>
                          <p class="small">${t.t("storage.used_of",{used:t.bytes(r),max:t.bytes(C)})}</p>`:M}
            ${I([[t.t("storage.failure"),e.failure||null],[t.t("storage.set_aside"),e.set_aside?`${e.set_aside}${e.set_aside_reason?` (${e.set_aside_reason})`:""}`:null],[t.t("storage.oldest_raw"),V(e.oldest?.raw,n=>t.dateTime(n))],[t.t("storage.oldest_events"),V(e.oldest?.events,n=>t.dateTime(n))],[t.t("storage.last_flush"),V(e.last_flush_at,n=>t.ago(n))],typeof e.buffered_observations=="number"&&[t.t("storage.buffered"),t.withUnit(e.buffered_observations,"unit.values")],(e.dropped_observations??0)>0&&[t.t("storage.dropped"),t.withUnit(e.dropped_observations??0,"unit.values")]])}
        `}};P5.styles=[g,v`
            .grid {
                display: grid;
                /* Each card as high as its content (real test 2026-12-23: storage card). */
                align-items: start;
                gap: 16px;
                grid-template-columns: repeat(12, minmax(0, 1fr));
            }
            .span-12 {
                grid-column: span 12;
            }
            .span-6 {
                grid-column: span 6;
            }
            .span-4 {
                grid-column: span 4;
            }
            .span-8 {
                grid-column: span 8;
            }
            @media (max-width: 1100px) {
                .span-6,
                .span-4,
                .span-8 {
                    grid-column: span 12;
                }
            }
            .band {
                display: flex;
                align-items: center;
                gap: 20px;
                flex-wrap: wrap;
            }
            .band-main {
                display: flex;
                align-items: center;
                gap: 16px;
                flex: 1 1 320px;
                min-width: 0;
            }
            .band-icon {
                --azd-icon-size: 48px;
            }
            .band-icon.ok {
                color: var(--success-color, #43a047);
            }
            .band-icon.warn {
                color: var(--warning-color, #ffa600);
            }
            .band-icon.bad {
                color: var(--error-color, #db4437);
            }
            .band-icon.unknown {
                color: var(--disabled-text-color, #9e9e9e);
            }
            .band h2 {
                margin: 0;
                font-size: 1.35rem;
                font-weight: 600;
                line-height: 1.25;
            }
            .band p {
                margin: 4px 0 0;
            }
            .stats {
                display: flex;
                gap: 0;
                flex-wrap: wrap;
            }
            .stat {
                display: flex;
                align-items: center;
                gap: 10px;
                padding: 4px 20px;
                border-left: 1px solid var(--divider-color, #e0e0e0);
            }
            .stat .value {
                font-size: 1.5rem;
                font-weight: 600;
                line-height: 1.1;
            }
            .stat azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            a.stat {
                color: inherit;
                text-decoration: none;
                border-radius: 8px;
            }
            a.stat:hover .value,
            a.stat:focus-visible .value {
                color: var(--primary-color, #03a9f4);
                text-decoration: underline;
            }
            a.stat.critical azd-icon {
                color: var(--error-color, #db4437);
            }
            a.stat.warning azd-icon,
            a.stat.watch azd-icon {
                color: var(--warning-color, #ffa600);
            }
            @media (max-width: 600px) {
                .stat {
                    border-left: none;
                    padding: 4px 12px 4px 0;
                }
            }
            .rows {
                display: flex;
                flex-direction: column;
            }
            .row {
                display: grid;
                grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1.2fr);
                align-items: center;
                gap: 12px;
                padding: 10px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .row:last-child {
                border-bottom: none;
            }
            .row azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            .row .state {
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 0;
            }
            .card-foot {
                margin-top: 8px;
                text-align: right;
            }
            .inst-title {
                display: flex;
                align-items: baseline;
                gap: 8px;
                flex-wrap: wrap;
                margin-bottom: 4px;
            }
            .inst-title strong {
                font-size: 1.05rem;
            }
            .meter {
                height: 8px;
                border-radius: 4px;
                background: var(--secondary-background-color, #eee);
                overflow: hidden;
                margin: 8px 0 12px;
            }
            .meter svg {
                display: block;
            }
            .meter .fill {
                fill: var(--primary-color, #03a9f4);
            }
            .placeholder {
                display: inline-block;
                min-width: 2ch;
                color: var(--secondary-text-color, #616161);
            }
            .navrows {
                display: flex;
                flex-direction: column;
                margin-top: 12px;
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            a.navrow {
                display: flex;
                align-items: center;
                gap: 12px;
                min-height: 48px;
                padding: 6px 4px;
                color: inherit;
                text-decoration: none;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            a.navrow:last-child {
                border-bottom: none;
            }
            a.navrow:hover {
                background: color-mix(in srgb, var(--primary-color, #03a9f4) 6%, transparent);
            }
            a.navrow azd-icon {
                color: var(--secondary-text-color, #616161);
            }
            a.navrow .grow {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
            }
            .banners {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .banner azd-icon {
                margin-top: 1px;
            }
        `];var A9=["response_time","loss","retries","signal","hops","report_interval","rejoins","routing","availability","samples","checks"],ae="exclusions",He={watch_ms:"response_ms",watch_p95_ms:"response_p95_ms"},X0={ms:"unit.ms","%":"unit.percent",dBm:"unit.dbm",lqi:"unit.lqi",hops:"unit.hops",min:"unit.minutes",count:"diag.unit.count","count/h":"diag.unit.per_hour"};function j0(H,i,e){let{i18n:t}=H;if(e==null)return t.t("diag.value.unset");if(typeof e=="boolean")return t.t(e?"diag.value.on":"diag.value.off");if(Array.isArray(e))return e.length?e.map(r=>v9(H,String(r))).join(", "):t.t("diag.value.none");if(typeof e=="number"){let r=i?.unit?X0[i.unit]:void 0;return r?t.withUnit(e,r):t.number(e)}return String(e)}function Y0(H,i){return i?H.i18n.textOr(`diag.source.${i}`,i):""}function v9(H,i){return H.i18n.textOr(`diag.warning.${i}`,i)}function Ve(H){return H.platform.canWrite}var Q2=class extends h{constructor(){super(...arguments);this.instanceId="";this.level={kind:"global"};this.status=null;this.open=new Set;this.draft=null;this.draftOf="";this.dirty=!1}config(){return this.ctx.store.query("diagnostics/config",{instance_id:this.instanceId})}device(){return this.level.kind!=="device"?null:this.ctx.store.query("diagnostics/effective",{instance_id:this.instanceId,ieee:this.level.ieee})}levelKey(){let e=this.level;return`${this.instanceId}|${e.kind}|${e.kind==="profile"?e.id:e.kind==="device"?e.ieee:""}`}willUpdate(e){(e.has("level")||e.has("instanceId"))&&this.draftOf.split("#")[0]!==this.levelKey()&&(this.open.clear(),this.draft=null,this.dirty=!1,this.status=null)}saved(e,t){let r=this.level;if(r.kind==="global")return e.global;if(r.kind==="instance")return e.instance;if(r.kind==="profile"){let C=e.profiles.find(a=>a.id===r.id);return C?{settings:C.settings,effective:C.effective,profile:C}:null}return t?{settings:t.settings,effective:t.effective}:null}savedProfile(e,t){if(this.level.kind!=="device")return"";let r=e.devices[this.level.ieee]?.profile;return r||(t?.profile.mode==="none"?"none":t?.profile.mode==="manual"?t.profile.id??"auto":"auto")}initDraft(e,t){let r=this.saved(e,t);if(!r)return;let C=`${this.levelKey()}#${JSON.stringify(r.settings)}#${this.savedProfile(e,t)}`;if(this.draft&&(this.dirty||C===this.draftOf))return;let a={};for(let[n,L]of Object.entries(r.settings))n==="excluded_warnings"||n==="excluded_warnings_inherit"||L!=null&&(a[n]=typeof L=="boolean"?L?"on":"off":String(L));let V=r.settings.excluded_warnings;this.draft={values:a,exclOwn:Array.isArray(V)?V.map(String):null,exclInherit:!Array.isArray(V)||r.settings.excluded_warnings_inherit===!0,profile:this.savedProfile(e,t),name:r.profile?.name??""},this.draftOf=C,this.dirty=!1}parentEffective(e,t){let r=this.level;if(r.kind==="global")return()=>{};if(r.kind==="instance")return n=>e.global.effective[n];if(r.kind==="profile"){let n=e.profiles.find(s=>s.id===r.id),L=s=>n&&s in n.standard_settings?{value:n.standard_settings[s],source:"standard_profile"}:e.instance.effective[s];return s=>{let d=He[s],p=L(s);if(!d||p&&p.source!=="default"&&!p.coupled_to)return p;let l=L(d);return l&&l.source!=="default"?{...l,coupled_to:d}:p}}let C=this.draft?.profile??"auto",a=C==="auto"?t?.profile.automatic.profile??null:C==="none"?null:C,V=a?e.profiles.find(n=>n.id===a):void 0;return n=>V?V.effective[n]:e.instance.effective[n]}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.config()),r=this.device(),C=r?this.watch(r):null,a=t.data,V=C?.data?.devices[0];if(!a)return this.waiting(t);if(C&&!C.data)return this.waiting(C);let n=this.saved(a,V);if(!n)return o`<p class="muted">${e.t("diag.settings.not_found")}</p>`;this.initDraft(a,V);let L=this.draft,s=this.parentEffective(a,V),d=new Map;for(let[c,m]of Object.entries(a.fields)){let u=d.get(m.group)??[];u.push(c),d.set(m.group,u)}let p=[...d.keys()].sort((c,m)=>(A9.indexOf(c)+1||99)-(A9.indexOf(m)+1||99)),l=Ve(this.ctx);return o`
            ${this.renderHeadFields(a,V,L,l)}
            ${p.map(c=>this.section(c,e.textOr(`diag.fgroup.${c}`,c),()=>o`${(d.get(c)??[]).map(m=>this.renderField(m,a.fields[m],n,s,L,l))}`))}
            ${this.section(ae,e.t("diag.fgroup.exclusions"),()=>this.renderExclusions(a,n,s,L,l))}
            ${this.level.kind==="device"||this.level.kind==="profile"?this.section("suggest",e.t("diag.suggest.title"),()=>this.renderSuggestion(l)):M}
            ${n2(this.status)}
            ${l?this.renderActions(n):o`<p class="muted small">${e.t("diag.settings.read_only")}</p>`}
        `}waiting(e){return f(this.ctx,e.error,{failed:"diag.load_failed",reason:"call"})}section(e,t,r){let C=this.open.has(e);return o`<details
            class="group"
            data-group=${e}
            ?open=${C}
            @toggle=${a=>{if(!this.isConnected)return;let V=a.target;V.open?this.open.add(e):this.open.delete(e),V.open!==C&&this.requestUpdate()}}
        >
            <summary>${t}</summary>
            ${C?r():M}
        </details>`}renderHeadFields(e,t,r,C){let{i18n:a}=this.ctx,V=this.level;if(V.kind==="profile"){let s=e.profiles.find(d=>d.id===V.id);return o`<div class="head-fields">
                <label class="field"
                    >${a.t(s?.builtin?"diag.profile.name_builtin":"diag.profile.name")}
                    <input
                        type="text"
                        maxlength="100"
                        .value=${r.name}
                        ?disabled=${!C}
                        placeholder=${s?.builtin?_1(a,s.id):""}
                        @input=${d=>this.edit(()=>r.name=R(d))}
                /></label>
            </div>`}if(V.kind!=="device"||!t)return M;let n=t.profile.automatic,L=_1(a,n.profile,e.profiles);return o`<div class="head-fields">
            <label class="field"
                >${a.t("diag.settings.profile")}
                <select
                    ?disabled=${!C}
                    @change=${s=>this.edit(()=>r.profile=R(s))}
                >
                    <option value="auto" ?selected=${r.profile==="auto"}>
                        ${a.t("diag.settings.profile_auto",{profile:L})}
                    </option>
                    ${e.profiles.map(s=>o`<option value=${s.id} ?selected=${r.profile===s.id}>${_1(a,s.id,e.profiles)}</option>`)}
                    <option value="none" ?selected=${r.profile==="none"}>${a.t("diag.settings.profile_none")}</option>
                </select>
            </label>
            <p class="muted small" data-assign>
                ${a.t("diag.settings.assign_reason",{profile:L,reason:R4(a,n.reason)})}
            </p>
        </div>`}edit(e){e(),this.dirty=!0,this.status=null,this.requestUpdate()}renderField(e,t,r,C,a,V){let{i18n:n}=this.ctx,L=`f-${e}`,s=a.values[e]??"",d=s===(r.settings[e]===void 0||r.settings[e]===null?"":this.asText(r.settings[e]))&&!this.profileChanged(),p=s===""&&d?r.effective[e]:C(e)??(this.level.kind==="global"?{value:t.default,source:"default"}:void 0),l=n.textOr(`diag.field.${e}`,e),c=t.unit?X0[t.unit]?n.t(X0[t.unit]):t.unit:"",m=this.fieldHint(e,t,s,p,C),u=this.fieldControl(e,t,s,p,V);return o`<div class="field" data-field=${e}>
            <label for=${L}>${l}${c?o` <span class="muted small">(${c})</span>`:M}</label>
            ${u}
            <p class="hint muted small" id="${L}-hint" data-hint>${m}</p>
        </div>`}fieldHint(e,t,r,C,a){let{i18n:V}=this.ctx;if(r!==""){let L=a(e);return V.t("diag.own_value",{parent:L?`${j0(this.ctx,t,L.value)} (${Y0(this.ctx,L.source)})`:V.t("diag.value.unset")})}let n=C?V.t("diag.inherits",{value:j0(this.ctx,t,C.value),source:Y0(this.ctx,C.source)}):V.t("diag.inherits_unknown");return C?.coupled_to&&(n+=` ${V.t("diag.coupled",{field:V.textOr(`diag.field.${C.coupled_to}`,C.coupled_to)})}`),n}fieldControl(e,t,r,C,a){let{i18n:V}=this.ctx,n=`f-${e}`;return t.kind==="boolean"?o`<select id=${n} ?disabled=${!a} @change=${L=>this.setValue(e,R(L))}>
                ${U([["",V.t("diag.inherit_option")],["on",V.t("diag.value.on")],["off",V.t("diag.value.off")]],r)}
            </select>`:o`<input
                id=${n}
                type="number"
                inputmode="decimal"
                .value=${r}
                min=${t.min??""}
                max=${t.max??""}
                step=${t.kind==="integer"?"1":"any"}
                ?disabled=${!a}
                placeholder=${C&&C.value!==null?String(C.value):""}
                aria-describedby="${n}-hint"
                @input=${L=>{let s=L.target;s.validity.badInput||this.setValue(e,s.value)}}
            />`}asText(e){return typeof e=="boolean"?e?"on":"off":String(e)}profileChanged(){return this.level.kind!=="device"||!this.draft?!1:!this.draftOf.endsWith(`#${this.draft.profile}`)}setValue(e,t){this.edit(()=>{let r=this.draft;t.trim()===""?delete r.values[e]:r.values[e]=t.trim()})}renderExclusions(e,t,r,C,a){let{i18n:V}=this.ctx,n=t.effective.excluded_warnings,L=n?.inherited&&!this.profileChanged()?n:r("excluded_warnings")??{value:[],source:"default"},s=Array.isArray(L.value)?L.value.map(String):[],d=C.exclInherit?s:C.exclOwn??[],p=(c,m)=>this.edit(()=>{let u=C.exclInherit?[...s]:[...C.exclOwn??[]],A=m?[...new Set([...u,c])]:u.filter(y=>y!==c);C.exclOwn=A,C.exclInherit=!1}),l=this.level.kind!=="global";return o`<div data-exclusions>
            ${l?o`<label class="check">
                          <input
                              type="checkbox"
                              data-inherit
                              .checked=${C.exclInherit}
                              ?disabled=${!a}
                              @change=${c=>this.edit(()=>{C.exclInherit=n1(c),!C.exclInherit&&C.exclOwn===null&&(C.exclOwn=[...s])})}
                          />
                          ${V.t("diag.exclusions.inherit")}
                      </label>`:M}
            <p class="muted small" data-exclusion-source>
                ${C.exclInherit&&l?V.t("diag.exclusions.inherited",{list:j0(this.ctx,void 0,s),source:Y0(this.ctx,L.source)}):V.t("diag.exclusions.own")}
            </p>
            <div class="checks">
                ${e.warnings.map(c=>o`<label class="check">
                        <input
                            type="checkbox"
                            data-warning=${c}
                            .checked=${d.includes(c)}
                            ?disabled=${!a}
                            @change=${m=>p(c,n1(m))}
                        />
                        ${v9(this.ctx,c)}
                    </label>`)}
            </div>
            <p class="muted small">${V.t("diag.exclusions.note")}</p>
        </div>`}suggestions(){let e={instance_id:this.instanceId};return this.level.kind==="device"&&(e.ieee=this.level.ieee),this.ctx.store.query("diagnostics/suggestions",e)}renderSuggestion(e){let{i18n:t}=this.ctx,r=this.watch(this.suggestions());if(!r.data)return this.waiting(r);let C=this.level,a=C.kind==="device"?r.data.devices.find(d=>d.ieee===C.ieee):C.kind==="profile"?r.data.profiles?.find(d=>d.profile_id===C.id):void 0;if(!a)return o`<p class="muted small">${t.t("diag.suggest.state.none")}</p>`;let V=a.basis,n=d=>typeof d=="number"?t.withUnit(d,"unit.ms"):t.t("diag.not_measured"),L=typeof V.n=="number"?t.t("diag.suggest.basis",{n:t.number(V.n),from:t.dateTime(r.data.start),to:t.dateTime(r.data.end),p50:n(V.p50??V.max_p50),p95:n(V.p95??V.max_p95)}):"",s=t.textOr(`diag.suggest.state.${a.state}`,a.state);return o`<div class="suggest" data-suggestion=${a.state}>
            <p>${s}</p>
            ${a.suggested?o`<p>
                          ${t.t("diag.suggest.values",{p50:n(a.suggested.response_ms),p95:n(a.suggested.response_p95_ms)})}
                      </p>`:M}
            ${L?o`<p class="muted small">${L}</p>`:M}
            ${a.suggested&&e?o`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.applySuggestion()}>
                          ${t.t("diag.suggest.apply")}
                      </button>`:M}
        </div>`}renderActions(e){let{i18n:t}=this.ctx,C=this.level.kind==="profile"&&e.profile?.kind==="own";return o`<div class="actions">
            <button class="btn" ?disabled=${this.busy} aria-busy=${this.busy?"true":"false"} @click=${a=>a.detail<=1&&void this.save()}>
                ${t.t("diag.settings.save")}
            </button>
            <button class="btn secondary" ?disabled=${this.busy} @click=${()=>{this.reset()}}>${t.t("diag.settings.reset")}</button>
            ${C?o`<button class="btn danger" ?disabled=${this.busy} @click=${()=>{this.removeProfile()}}>
                          <azd-icon .path=${o5}></azd-icon>${t.t("diag.profile.delete")}
                      </button>`:M}
        </div>`}ownSettings(){let e=this.draft,t={};for(let[r,C]of Object.entries(e.values))if(C==="on"||C==="off")t[r]=C==="on";else{let a=Number(C.replace(",","."));t[r]=Number.isFinite(a)?a:C}return this.level.kind==="global"?e.exclOwn!==null&&(t.excluded_warnings=e.exclOwn):e.exclInherit?e.exclOwn!==null&&(t.excluded_warnings=e.exclOwn,t.excluded_warnings_inherit=!0):t.excluded_warnings=e.exclOwn??[],t}async run(e,t,r){return await this.whileBusy(async()=>{this.status={phase:"running",text:this.ctx.i18n.t("action.state.running")};try{let a=await this.ctx.platform.client.call(e,t);return this.dirty=!1,this.status={phase:"confirmed",text:this.ctx.i18n.t(r)},this.config().refresh(),this.device()?.refresh(),a??!0}catch(a){return this.status={phase:"error",text:T(this.ctx,a)},null}})??null}async save(){let e=this.level,t=this.draft;if(!t)return;let r=this.ownSettings(),C={instance_id:this.instanceId};if(e.kind==="global")await this.run("diagnostics/global/update",{settings:r},"diag.settings.saved");else if(e.kind==="instance")await this.run("diagnostics/instance/update",{...C,settings:r},"diag.settings.saved");else if(e.kind==="profile"){if(this.config().state.data?.profiles.find(V=>V.id===e.id)?.kind==="own"&&!t.name.trim()){this.status={phase:"error",text:this.ctx.i18n.t("diag.profile.name_required")};return}await this.run("diagnostics/profile/save",{...C,profile_id:e.id,name:t.name.trim(),settings:r},"diag.settings.saved")}else await this.run("diagnostics/device/save",{...C,ieee:e.ieee,profile:t.profile,settings:r},"diag.settings.saved")}async reset(){let{i18n:e}=this.ctx,t=e.t("diag.settings.reset_text");if(!await W(this.ctx,{title:e.t("diag.settings.reset_title"),text:t,confirm:e.t("diag.settings.reset")}))return;let r=this.level,C={instance_id:this.instanceId};r.kind==="global"?await this.run("diagnostics/global/update",{settings:{}},"diag.settings.reset_done"):r.kind==="instance"?await this.run("diagnostics/instance/update",{...C,settings:{}},"diag.settings.reset_done"):r.kind==="profile"?await this.run("diagnostics/profile/reset",{...C,profile_id:r.id},"diag.settings.reset_done"):await this.run("diagnostics/device/reset",{...C,ieee:r.ieee},"diag.settings.reset_done")}async removeProfile(){let{i18n:e}=this.ctx,t=this.level;if(t.kind!=="profile")return;let r=this.config().state.data?.profiles.find(V=>V.id===t.id);if(!await W(this.ctx,{title:e.t("diag.profile.delete_title"),text:e.t("diag.profile.delete_text",{name:_1(e,t.id,this.config().state.data?.profiles),count:e.number(r?.devices.length??0)}),confirm:e.t("diag.profile.delete"),danger:!0}))return;let a=await this.run("diagnostics/profile/delete",{instance_id:this.instanceId,profile_id:t.id},"diag.profile.deleted");a&&this.dispatchEvent(new CustomEvent("profile-deleted",{detail:a.devices?.length??0,bubbles:!0,composed:!0}))}async applySuggestion(){let e=this.level,t={instance_id:this.instanceId};if(e.kind==="device")t.ieee=e.ieee;else if(e.kind==="profile")t.profile_id=e.id;else return;await this.run("diagnostics/suggestion/apply",t,"diag.suggest.applied"),this.suggestions().refresh()}};Q2.properties={...h.properties,instanceId:{type:String},level:{attribute:!1},status:{state:!0}},Q2.styles=[g,v`
            details.group {
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 10px;
                margin: 8px 0;
                padding: 0 12px;
            }
            details.group > summary {
                cursor: pointer;
                min-height: 44px;
                display: flex;
                align-items: center;
                font-weight: 500;
            }
            details.group > summary::before {
                content: "";
                width: 7px;
                height: 7px;
                margin: 0 12px 0 2px;
                border-right: 2px solid currentColor;
                border-bottom: 2px solid currentColor;
                transform: rotate(-45deg);
                transition: transform 0.15s;
                flex: none;
            }
            details.group[open] > summary::before {
                transform: rotate(45deg);
            }
            .field {
                display: grid;
                grid-template-columns: minmax(0, 1fr) minmax(0, 180px);
                gap: 4px 12px;
                align-items: center;
                padding: 6px 0 10px;
            }
            .field + .field {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            .field .hint {
                grid-column: 1 / -1;
                margin: 0;
            }
            .field input,
            .field select {
                width: 100%;
                min-height: 40px;
                box-sizing: border-box;
                padding: 0 8px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: inherit;
                font: inherit;
            }
            .checks {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr));
                gap: 4px 12px;
                padding-bottom: 10px;
            }
            label.check {
                min-height: 36px;
            }
            .head-fields {
                display: grid;
                gap: 8px;
                margin-bottom: 8px;
            }
            .actions {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                margin-top: 12px;
            }
            .suggest p {
                margin: 6px 0;
            }
            @media (max-width: 480px) {
                .field {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `];var F1={selected:"global",deleted:-1},q2=class extends h{constructor(){super(...arguments);this.chosenInstance="";this.assignChoice=""}instanceId(){let e=this.ctx.store.status.state.data?.instances??[],t=this.ctx.instanceId??this.chosenInstance;return e.some(r=>r.id===t)?t:e[0]?.id??""}level(e){let t=F1.selected;return t==="instance"?{kind:"instance"}:t.startsWith("p:")&&e.profiles.some(r=>`p:${r.id}`===t)?{kind:"profile",id:t.slice(2)}:{kind:"global"}}renderSafe(){let{i18n:e,store:t}=this.ctx,r=t.status.state,C=r.data?.instances??[],a=this.instanceId();if(!r.data)return f(this.ctx,null);if(!a)return o`<p class="muted">${e.t("devices.no_instances")}</p>`;let V=this.watch(t.query("diagnostics/config",{instance_id:a})),n=V.data;if(!n)return f(this.ctx,V.error,{failed:"diag.load_failed",reason:"call"});let L=this.level(n),s=L.kind==="profile"?`p:${L.id}`:L.kind,d=p=>e.t(`diag.profile.kind.${p.kind}`);return o`
            <div class="bar">
                ${C.length>1&&!this.ctx.instanceId?o`<label class="field"
                              >${e.t("header.instance")}
                              <select @change=${p=>this.chosenInstance=R(p)}>
                                  ${U(C.map(p=>[p.id,p.name]),a)}
                              </select></label
                          >`:M}
                <label class="field"
                    >${e.t("diag.editor.level")}
                    <select
                        data-level
                        @change=${p=>{Object.assign(F1,{selected:R(p),deleted:-1}),this.requestUpdate()}}
                    >
                        <option value="global" ?selected=${s==="global"}>${e.t("diag.editor.global")}</option>
                        <option value="instance" ?selected=${s==="instance"}>${e.t("diag.editor.instance")}</option>
                        ${n.profiles.map(p=>o`<option value="p:${p.id}" ?selected=${s===`p:${p.id}`}>
                                ${_1(e,p.id,n.profiles)} – ${d(p)} (${e.t("diag.editor.devices",{count:e.number(p.devices.length)})})
                            </option>`)}
                    </select></label
                >
                ${this.ctx.platform.canWrite?o`<button class="btn secondary" @click=${()=>{this.create(a)}}>
                              <azd-icon .path=${H0}></azd-icon>${e.t("diag.profile.create")}
                          </button>`:M}
            </div>
            ${F1.deleted>=0?o`<p class="banner info" role="status">${e.t("diag.profile.deleted_note",{count:e.number(F1.deleted)})}</p>`:M}
            <azd-card .heading=${this.levelTitle(L,n)}>
                <div class="meta">${this.renderMeta(L,n,a)}</div>
                <azd-diag-settings
                    .ctx=${this.ctx}
                    .rev=${this.rev}
                    .instanceId=${a}
                    .level=${L}
                    @profile-deleted=${p=>{F1.selected="global",F1.deleted=p.detail,this.requestUpdate()}}
                ></azd-diag-settings>
            </azd-card>
        `}levelTitle(e,t){let{i18n:r}=this.ctx;return e.kind==="global"?r.t("diag.editor.global"):e.kind==="instance"?r.t("diag.editor.instance"):e.kind==="profile"?_1(r,e.id,t.profiles):""}renderMeta(e,t,r){let{i18n:C}=this.ctx;if(e.kind!=="profile")return o`<p class="muted small">${C.t(`diag.editor.${e.kind}_help`)}</p>`;let a=t.profiles.find(d=>d.id===e.id);if(!a)return o``;let V=this.watch(this.ctx.store.query("diagnostics/effective",{instance_id:r})).data,n=new Map((V?.devices??[]).map(d=>[d.ieee,d.name])),L=a.devices.slice(0,10),s=d=>({view:"diagnosis",stop:"devices",instanceId:r,ieee:d});return o`<p class="muted small">${C.t(`diag.profile.kind_help.${a.kind}`)}</p>
            <p>${C.t("diag.editor.devices",{count:C.number(a.devices.length)})}</p>
            ${L.length?o`<ul class="devs">
                          ${L.map(d=>o`<li>
                                  <a
                                      class="link"
                                      href=${B(s(d),this.ctx.platform.basePath)}
                                      @click=${p=>Z1(p,()=>N0(this.ctx,r,d,{view:"settings",section:"profiles"}))}
                                      >${$(C,n.get(d)??null,d)}</a
                                  >
                              </li>`)}
                      </ul>`:M}
            ${a.devices.length>L.length?o`<p class="muted small">${C.t("diag.editor.more_devices",{count:C.number(a.devices.length-L.length)})}</p>`:M}
            ${this.ctx.platform.canWrite&&V?this.renderAssign(a,V,r):M}`}renderAssign(e,t,r){let{i18n:C}=this.ctx,a=t.devices.filter(V=>!e.devices.includes(V.ieee));return a.length===0?o``:o`<div class="assign">
            <label class="visually-hidden" for="assign-device">${C.t("diag.editor.assign_device")}</label>
            <select
                id="assign-device"
                @change=${V=>this.assignChoice=R(V)}
            >
                ${U([["",C.t("diag.editor.assign_device")],...a.map(V=>[V.ieee,$(C,V.name,V.ieee)])],this.assignChoice)}
            </select>
            <button
                class="btn secondary"
                @click=${async()=>{let V=this.assignChoice;if(V)try{await this.ctx.platform.client.call("diagnostics/device/save",{instance_id:r,ieee:V,profile:e.id}),this.assignChoice="",this.ctx.store.query("diagnostics/config",{instance_id:r}).refresh()}catch(n){await v0(this.ctx,C.t("diag.editor.assign_failed"),n)}}}
            >
                ${C.t("diag.editor.assign")}
            </button>
        </div>`}async create(e){let{i18n:t}=this.ctx,r=await T1(this.ctx,{title:t.t("diag.profile.create"),text:t.t("diag.profile.create_text"),confirm:t.t("diag.profile.create_confirm"),fields:[{key:"name",label:t.t("diag.profile.name"),kind:"text",required:!0}],validate:C=>String(C.name??"").trim()?null:t.t("diag.profile.name_required")});if(r)try{let C=await this.ctx.platform.client.call("diagnostics/profile/save",{instance_id:e,name:String(r.name).trim()});F1.selected=`p:${C.id}`,F1.deleted=-1,await this.ctx.store.query("diagnostics/config",{instance_id:e}).refresh(),this.requestUpdate()}catch(C){await v0(this.ctx,t.t("diag.profile.create_failed"),C)}}};q2.properties={...h.properties,chosenInstance:{state:!0}},q2.styles=[g,v`
            .bar {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 12px;
                align-items: flex-end;
                margin-bottom: 16px;
            }
            .bar label.field {
                flex: 1 1 260px;
                min-width: 0;
            }
            .meta p {
                margin: 4px 0;
            }
            ul.devs {
                margin: 4px 0 8px;
                padding-left: 18px;
            }
            .assign {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin: 8px 0;
            }
            .assign select {
                flex: 1 1 220px;
                min-width: 0;
            }
        `];var h9="energy_scan/start",oe=5;function g9(H){let i=new Date(H),e=t=>String(t).padStart(2,"0");return`${i.getFullYear()}_${e(i.getMonth()+1)}_${e(i.getDate())}_${e(i.getHours())}_${e(i.getMinutes())}_${e(i.getSeconds())}`}function u1(H,i){return i.name??g9(i.at)}function J0(H,i){return H.i18n.withUnit(Math.round(i/100)/10,"unit.s")}function x9(H,i,e){let{i18n:t}=H,r=e.recommendation,C=i.quietest.join(", "),a=[t.t("radio.snapshot")];if(C&&a.push(t.t("radio.quietest",{channels:C})),r.state==="available"){let V=r.channels.map(n=>n.channel).join(", ");a.push(t.t("radio.recommend.available",{channels:V,scans:r.scans}))}else a.push(t.t("radio.recommend.missing",{scans:r.scans,required:r.required_scans,windows:r.windows,required_windows:r.required_windows}));return a.push(t.t("radio.never_automatic")),a.join(" ")}var f9=v`
    .info-box {
        display: flex;
        gap: 10px;
        align-items: flex-start;
        margin-top: 12px;
    }
    .info-box azd-icon {
        flex: none;
        --azd-icon-size: 20px;
    }
`,W2=class extends h{constructor(){super(...arguments);this.chosen="";this.shown="";this.picked=[];this.problem="";this.lastInstance=""}willUpdate(e){super.willUpdate(e);let t=this.instanceId();t!==this.lastInstance&&(this.lastInstance=t,this.shown="",this.picked=[])}instances(){return this.ctx.store.status.state.data?.instances??[]}instanceId(){if(!this.ctx)return"";let e=this.instances(),t=this.ctx.instanceId??this.chosen;return e.some(r=>r.id===t)?t:e[0]?.id??""}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.instanceId(),C=this.watch(t.query("energy_scan/status")),a=C.data,V=a?.instances.find(l=>l.instance_id===r);if(!r)return o`<p class="muted">${e.t("devices.no_instances")}</p>`;if(!a||!V)return f(this.ctx,C.error,{failed:null,reason:"call"});let L=this.watch(t.query("energy_scan/list",{instance_id:r})).data,s=L?.scans??[],d=s.find(l=>l.id===this.shown)??s[0],p=s.filter(l=>this.picked.includes(l.id)).map(l=>l.id);return o`<div class="page">
            <azd-card class="wide">${this.renderHead(V,a,L?.over_limit===!0)}</azd-card>
            ${this.renderBanners(V,L)}
            <div class="col">
                <azd-card .heading=${e.t("radio.occupancy")}>${this.renderOccupancy(V,L,d)}</azd-card>
                ${L&&p.length===2?this.renderCompare(V,L,p):M}
            </div>
            <div class="col">
                <azd-card .heading=${e.t("radio.saved")}>${this.renderSaved(L,d,p)}</azd-card>
                <azd-card .heading=${e.t("radio.meaning")}>${this.renderMeaning()}</azd-card>
            </div>
        </div>`}renderHead(e,t,r){let{i18n:C}=this.ctx,a=this.instances(),V=D(this.ctx)==="write",n=e.state==="available"&&!e.running_task&&!e.attention&&!e.foreign_operation&&!r,L=[C.t("radio.head.scan"),e.coordinator.channel!==null?C.t("radio.head.channel",{channel:e.coordinator.channel}):"",e.coordinator.type?C.t("radio.head.coordinator",{type:e.coordinator.type}):""].filter(Boolean);return o`<div class="head">
            <div>
                <p class="muted">${L.join(" · ")}</p>
                ${!this.ctx.instanceId&&a.length>1?o`<label
                              ><span class="visually-hidden">${C.t("radio.instance")}</span
                              ><select class="plain" @change=${s=>this.chosen=R(s)}>
                                  ${U(a.map(s=>[s.id,s.name]),e.instance_id)}
                              </select></label
                          >`:M}
            </div>
            <div class="action-row">
                ${V&&t.ways.length>0?o`<button class="btn secondary" @click=${()=>this.setup(e)}>
                              <azd-icon .path=${g1}></azd-icon>${C.t("radio.setup.open")}
                          </button>`:M}
                ${V?o`<button class="btn" ?disabled=${!n||this.busy} @click=${()=>this.start(e)}>
                              ${C.t("radio.start")} ${V1(this.ctx,h9)}
                          </button>`:M}
            </div>
        </div>
        ${this.problem?o`<p class="error-box" role="alert">${this.problem}</p>`:M}`}renderBanners(e,t){let{i18n:r}=this.ctx,C=[],a=(n,L,s="status")=>O(n,n==="info"?N:q,L,{role:s,cls:"wide"});if(e.attention){let n=e.attention,L=n.service?.target??"";C.push(a("error",o`<strong>${r.t(`radio.attention.${n.code}`,{target:L})}</strong><br />${r.t("radio.attention.steps")}
                        ${n.error?o`<br /><span class="small">${n.error}</span>`:M}`,"alert"))}let V=this.runningTask(e);if(V){let n=V.progress,L=n?.stage?r.t(`radio.stage.${n.stage}`,{sweep:n.sweep??0,sweeps:n.sweeps??0}):"";C.push(a("info",o`${r.t("radio.running",{stage:L})}
                        ${n?o`<progress aria-label=${r.t("radio.running_label")} max=${n.total} .value=${n.done}></progress>`:M}
                        ${_(this.ctx,{view:"tasks",tasksTab:"running"},r.t("radio.to_tasks"),"")}`))}else if(e.state!=="available"){let n=e.reason??"",L=r.textOr(`radio.reason.${n}`,n);C.push(a("info",r.t(`radio.state.${e.state}`,{reason:L})))}else if(e.foreign_operation)C.push(a("warn",r.t("radio.foreign",{time:r.dateTime(e.foreign_operation.expires_at)})));else{let n=e.last_interruption_ms;C.push(a("warn",n!==null?r.t("radio.warn_last",{duration:J0(this.ctx,n)}):r.t("radio.warn")))}return t?.over_limit&&C.push(a("warn",r.t("radio.over_limit",{max:t.max_scans}))),C}runningTask(e){return e.running_task?(this.watch(this.ctx.store.query("task/list")).data?.tasks??[]).find(r=>r.id===e.running_task):void 0}renderOccupancy(e,t,r){let{i18n:C}=this.ctx;if(!t)return f(this.ctx,null);if(!r)return o`<p class="muted">${C.t("radio.none")}</p>`;let a=[{label:u1(this.ctx,r),values:r.values}];return o`<p class="muted small sub">
                ${C.t("radio.scan_line",{name:u1(this.ctx,r),time:C.dateTime(r.at)})}
            </p>
            <azd-energy-chart
                .i18n=${C}
                .series=${a}
                .channel=${r.channel??e.coordinator.channel}
                .wifi=${t.wifi_overlap}
                label=${C.t("radio.chart.label",{name:u1(this.ctx,r)})}
            ></azd-energy-chart>
            <div class="banner info info-box">
                <azd-icon .path=${N}></azd-icon>
                <div class="grow">${x9(this.ctx,r,t)}</div>
            </div>`}renderSaved(e,t,r){let{i18n:C}=this.ctx;if(!e)return f(this.ctx,null);let a=D(this.ctx)==="write",V=n=>[C.dateTime(n.at),n.offline_ms!==null?C.t("radio.offline",{duration:J0(this.ctx,n.offline_ms)}):"",n.channel!==null?C.t("radio.head.channel",{channel:n.channel}):""].filter(Boolean).join(" · ");return o`<p class="muted small sub">${C.t("radio.saved_help")}</p>
            ${e.scans.length===0?o`<p class="muted">${C.t("radio.none")}</p>`:o`<ul class="scans">
                          ${e.scans.map(n=>{let L=r.includes(n.id),s=u1(this.ctx,n);return o`<li class=${n.id===t?.id?"shown":""}>
                                  <input
                                      type="checkbox"
                                      aria-label=${C.t("radio.pick",{name:s})}
                                      .checked=${L}
                                      ?disabled=${!L&&r.length>=2}
                                      @change=${()=>this.picked=L?r.filter(d=>d!==n.id):[...r,n.id]}
                                  />
                                  <div>
                                      <button class="name" aria-pressed=${n.id===t?.id?"true":"false"} @click=${()=>this.shown=n.id}>
                                          ${s}</button
                                      >${n.id===t?.id?o`<span class="tag">${C.t("radio.tag.shown")}</span>`:M}${L?o`<span class="tag">${C.t("radio.tag.compare")}</span>`:M}
                                      <div class="muted small">${V(n)}</div>
                                  </div>
                                  ${a?o`<div class="row-tools">
                                                <button class="icon-btn" aria-label=${C.t("radio.rename",{name:s})} @click=${()=>this.rename(n)}>
                                                    <azd-icon .path=${a0}></azd-icon>
                                                </button>
                                                <button class="icon-btn" aria-label=${C.t("radio.delete",{name:s})} @click=${()=>this.deleteScan(n,e)}>
                                                    <azd-icon .path=${o5}></azd-icon>
                                                </button>
                                            </div>`:o`<span></span>`}
                              </li>`})}
                      </ul>`}
            <p class="muted small">${C.t("radio.failed_not_saved")}</p>`}renderCompare(e,t,[r,C]){let a=t.scans,V=t.wifi_overlap,{i18n:n}=this.ctx,L=a.find(m=>m.id===r),s=a.find(m=>m.id===C),d=this.watch(this.ctx.store.query("energy_scan/compare",{a:r,b:C})),p=u1(this.ctx,L),l=u1(this.ctx,s),c=d.data?.rows.slice(0,oe)??[];return o`<azd-card .heading=${n.t("radio.compare")}>
            <p class="muted small sub">
                ${n.t("radio.compare_line",{a:p,at:n.dateTime(L.at),b:l,bt:n.dateTime(s.at)})}
            </p>
            <azd-energy-chart
                .i18n=${n}
                .series=${[{label:p,values:L.values},{label:l,values:s.values}]}
                .channel=${L.channel??e.coordinator.channel}
                .wifi=${V}
                label=${n.t("radio.compare_chart",{a:p,b:l})}
            ></azd-energy-chart>
            <h3>${n.t("radio.diff_title")}</h3>
            ${d.error||!d.data?f(this.ctx,d.error,{failed:null,reason:"call"}):o`<table>
                            <thead>
                                <tr>
                                    <th scope="col">${n.t("radio.channel")}</th>
                                    <th scope="col">${p}</th>
                                    <th scope="col">${l}</th>
                                    <th scope="col">${n.t("radio.diff",{unit:n.t("radio.unit.pp")})}</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${c.map(m=>o`<tr>
                                        <th scope="row">${n.t("radio.channel_n",{n:m.channel})}</th>
                                        <td>${n.withUnit(m.a,"unit.percent")}</td>
                                        <td>${n.withUnit(m.b,"unit.percent")}</td>
                                        <td>${m.diff>0?"+":""}${n.number(m.diff)}</td>
                                    </tr>`)}
                            </tbody>
                        </table>`}
            <p class="muted small">${n.t("radio.diff_help")}</p>
        </azd-card>`}renderMeaning(){let{i18n:e}=this.ctx;return I(["quantity","limits","own","after"].map(r=>[e.t(`radio.meaning.${r}`),e.t(`radio.meaning.${r}.text`)]))}async call(e,t){this.busy=!0,this.problem="";try{return await this.ctx.platform.client.call(e,t)}catch(r){return this.problem=T(this.ctx,r),null}finally{this.busy=!1,this.requestUpdate()}}refresh(){let e=this.instanceId();this.ctx.store.query("energy_scan/status").refresh(),this.ctx.store.query("energy_scan/list",{instance_id:e}).refresh()}async start(e){let{i18n:t}=this.ctx,C=(this.ctx.store.query("task/list").state.data?.tasks??[]).some(d=>d.instance_id===e.instance_id&&d.impact!=="none"&&d.impact!=="passive"),a=e.last_interruption_ms,V=g9(Date.now()),n=await T1(this.ctx,{title:t.t("radio.confirm.title"),text:a!==null?t.t("radio.confirm.text_last",{duration:J0(this.ctx,a)}):t.t("radio.confirm.text"),notes:[t.t("radio.confirm.no_control"),t.t("radio.confirm.planned"),t.t("radio.confirm.restart"),C?t.t("radio.confirm.radio_busy"):t.t("radio.confirm.radio_free")],fields:[{key:"name",kind:"text",label:t.t("radio.confirm.name"),help:t.t("radio.confirm.name_help")}],initial:{name:V},confirm:t.t("radio.confirm.go"),danger:!0,validate:d=>String(d.name??"").trim().length>80?t.t("radio.name_too_long"):null});if(!n)return;let L=String(n.name??"").trim(),s={instance_id:e.instance_id,confirm:!0};L&&L!==V&&(s.name=L),await this.call(h9,s),this.refresh()}async rename(e){let{i18n:t}=this.ctx,r=await T1(this.ctx,{title:t.t("radio.rename_title"),text:t.t("radio.rename_text"),fields:[{key:"name",kind:"text",label:t.t("radio.confirm.name")}],initial:{name:e.name??""},confirm:t.t("action.save"),validate:a=>String(a.name??"").trim().length>80?t.t("radio.name_too_long"):null});if(!r)return;let C=String(r.name??"").trim();await this.call("energy_scan/rename",{id:e.id,name:C||null}),this.refresh()}async deleteScan(e,t){let{i18n:r}=this.ctx;await W(this.ctx,{title:r.t("radio.delete_title"),text:r.t("radio.delete_text",{name:u1(this.ctx,e),time:r.dateTime(e.at)}),confirm:r.t("radio.delete_confirm"),danger:!0})&&await this.call("energy_scan/delete",{id:e.id})!==null&&((this.shown===e.id||!this.shown&&t.scans[0]?.id===e.id)&&(this.shown=""),this.picked=this.picked.filter(a=>a!==e.id),this.refresh())}async setup(e){let{i18n:t}=this.ctx,r=await this.call("energy_scan/settings",{});if(!r)return;let C=r.instances[e.instance_id],a=r.settings,V=A=>r.limits[A]??{min:0,max:1e3},n=r.candidates.ha_supervisor??[],L=A=>{let y=[{key:"way",kind:"select",label:t.t("radio.setup.way"),options:[["",t.t("radio.setup.way.none")],...r.ways.map(k=>[k,t.t(`radio.setup.way.${k}`)])],help:t.t("radio.setup.way_help")}];return A.way==="ha_supervisor"&&y.push(n.length>0?{key:"target",kind:"select",label:t.t("radio.setup.addon"),options:n.map(k=>[k.target,`${k.name??k.target} (${k.target})`])}:{key:"target",kind:"text",label:t.t("radio.setup.addon"),required:!0}),A.way&&y.push({key:"coordinator",kind:"text",label:t.t("radio.setup.coordinator"),help:t.t("radio.setup.coordinator_help")}),y.push({key:"max_scans",kind:"number",label:t.t("radio.setup.max_scans"),...V("max_scans")},{key:"recommend_min_scans",kind:"number",label:t.t("radio.setup.min_scans"),...V("recommend_min_scans")},{key:"recommend_min_windows",kind:"number",label:t.t("radio.setup.min_windows"),...V("recommend_min_windows")}),y},s=C?.service,d=await T1(this.ctx,{title:t.t("radio.setup.title"),text:t.t("radio.setup.text"),fields:L,initial:{way:s?.kind??"",target:s?.target??n[0]?.target??"",coordinator:C?.coordinator??"",max_scans:String(a.max_scans),recommend_min_scans:String(a.recommend_min_scans),recommend_min_windows:String(a.recommend_min_windows)},confirm:t.t("action.save")});if(!d)return;let p=String(d.way??""),l=String(d.target??"").trim(),c=String(d.coordinator??"").trim()||null,m=p==="ha_supervisor"?{service:{kind:p,addon:l},coordinator:c}:null,u={instances:{[e.instance_id]:m},max_scans:Number(d.max_scans),recommend_min_scans:Number(d.recommend_min_scans),recommend_min_windows:Number(d.recommend_min_windows)};await this.call("energy_scan/settings/update",u),this.refresh()}};W2.properties={...h.properties,chosen:{state:!0},shown:{state:!0},picked:{state:!0},problem:{state:!0}},W2.styles=[g,f9,v`
            .page {
                display: grid;
                grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            .page > .wide {
                grid-column: 1 / -1;
            }
            .col {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                gap: 16px;
                min-width: 0;
            }
            @media (max-width: 900px) {
                .page {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            .head {
                display: flex;
                flex-wrap: wrap;
                gap: 8px 16px;
                align-items: center;
                justify-content: space-between;
            }
            .head p {
                margin: 0;
            }
            .sub {
                margin: 0 0 8px;
            }
            ul.scans {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.scans li {
                display: grid;
                grid-template-columns: auto minmax(0, 1fr) auto;
                gap: 4px 10px;
                align-items: center;
                padding: 8px 4px;
                border-radius: 8px;
            }
            ul.scans li + li {
                border-top: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.scans li.shown {
                background: var(--secondary-background-color, #f5f5f5);
            }
            ul.scans input {
                width: 20px;
                height: 20px;
            }
            button.name {
                all: unset;
                cursor: pointer;
                font-weight: 500;
                overflow-wrap: anywhere;
            }
            button.name:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 2px;
            }
            .tag {
                font-size: 0.75rem;
                padding: 0 6px;
                margin-left: 6px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #bdbdbd);
                font-weight: 400;
            }
            .row-tools {
                display: flex;
                gap: 4px;
            }
            table {
                width: 100%;
                border-collapse: collapse;
            }
            th,
            td {
                padding: 8px;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                text-align: right;
            }
            th:first-child,
            td:first-child {
                text-align: left;
            }
            th {
                font-weight: 500;
                color: var(--secondary-text-color, #616161);
                overflow-wrap: anywhere;
                hyphens: auto;
            }
            @media (max-width: 480px) {
                th,
                td {
                    padding: 6px 4px;
                }
            }
            progress {
                width: 100%;
            }
        `];var G2=class extends h{list(){return this.watch(this.ctx.store.query("energy_scan/list",{instance_id:this.instance.id})).data}updated(i){super.updated(i),this.ctx&&this.instance&&this.toggleAttribute("hidden",!this.list()?.scans.length)}renderSafe(){let{i18n:i}=this.ctx,e=this.list(),t=e?.scans[0];return!e||!t?M:o`<azd-card .heading=${i.t("radio.card.title")}>
            <p class="muted small">${i.t("radio.scan_line",{name:u1(this.ctx,t),time:i.dateTime(t.at)})}</p>
            <azd-energy-chart
                compact
                height="160"
                .i18n=${i}
                .series=${[{label:u1(this.ctx,t),values:t.values}]}
                .channel=${t.channel??this.instance.bridge?.network?.channel??null}
                .wifi=${e.wifi_overlap}
                label=${i.t("radio.chart.label",{name:u1(this.ctx,t)})}
            ></azd-energy-chart>
            <p class="small">${x9(this.ctx,t,e)}</p>
            ${_(this.ctx,{view:"radio"},i.t("radio.card.open"),"btn secondary")}
        </azd-card>`}};G2.properties={...h.properties,instance:{attribute:!1}},G2.styles=[g,f9,v`
            :host([hidden]) {
                display: none;
            }
        `];function b9(H,i,e,t){let{i18n:r}=H;return i.lqi_mean===null?o`<span class="muted">${_2(r,i.state)}</span>`:o`${_5(r,i.level)} ${r.t("route.lqi_value",{value:r.number(i.lqi_mean)})}
        <span class="muted">${i.level?r.t(`route.lqi.${i.level}`):""}</span>${T2(H,D1(H,e,t))}`}function Z9(H,i){let{i18n:e}=H;return i.p50===null?o`<span class="muted">${_2(e,i.state)}</span>`:o`${e.t("routers.rtt_value",{p50:e.withUnit(Math.round(i.p50),"unit.ms"),p95:i.p95===null?e.t("value.missing"):e.withUnit(Math.round(i.p95),"unit.ms")})}`}var S9=v`
    /* Room between the dependency and its warning (real test 2026-12-23). */
    [data-critical] {
        margin-left: 12px;
    }
    .summary-line {
        margin: 0 0 12px;
    }
    .banner {
        margin-bottom: 12px;
    }
    details.router {
        border-top: 1px solid var(--divider-color, #e0e0e0);
    }
    details.router:first-of-type {
        border-top: none;
    }
    details.router > summary {
        display: grid;
        grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
        gap: 4px 16px;
        align-items: center;
        padding: 12px 8px;
        cursor: pointer;
        list-style: none;
        border-radius: 8px;
    }
    details.router > summary::-webkit-details-marker {
        display: none;
    }
    details.router > summary:hover {
        background: var(--secondary-background-color, #f5f5f5);
    }
    details.router > summary:focus-visible {
        outline: 2px solid var(--primary-color, #03a9f4);
        outline-offset: -2px;
    }
    @media (max-width: 700px) {
        details.router > summary {
            grid-template-columns: minmax(0, 1fr);
        }
    }
    .rname {
        font-weight: 500;
        overflow-wrap: anywhere;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        align-items: center;
    }
    .rname::before {
        content: "▸";
        color: var(--secondary-text-color, #616161);
    }
    details[open] > summary .rname::before {
        content: "▾";
    }
    .cell .label {
        display: block;
        font-size: 0.75rem;
        color: var(--secondary-text-color, #616161);
    }
    .bar {
        height: 8px;
        border-radius: 4px;
        background: var(--secondary-background-color, #eceff1);
        overflow: hidden;
        margin-top: 4px;
    }
    .bar span {
        display: block;
        height: 100%;
        background: var(--primary-color, #03a9f4);
    }
    .bar.bottleneck span {
        background: var(--warning-color, #ffa600);
    }
    .devices {
        padding: 0 8px 12px 28px;
    }
    @media (max-width: 600px) {
        .devices {
            padding-left: 8px;
        }
    }
    table.devs td {
        overflow-wrap: anywhere;
    }
    h3 {
        font-size: 1rem;
        font-weight: 500;
        margin: 16px 0 8px;
    }
    ul.plain {
        list-style: none;
        margin: 0;
        padding: 0;
    }
    ul.plain li {
        padding: 8px 0;
        border-top: 1px solid var(--divider-color, #e0e0e0);
        overflow-wrap: anywhere;
    }
`,U2=class extends h{constructor(){super(...arguments);this.period="24h"}renderSafe(){let{i18n:e}=this.ctx,t=m1(this.ctx);return t.length===0?o`<azd-card><p class="muted">${e.t("devices.no_instances")}</p></azd-card>`:o`${t.map(r=>{let C=this.ctx.store.query("routing/routers",{instance_id:r.id,period:this.period}),a=this.watch(C);return o`<azd-card .heading=${t.length>1?r.name:e.t("routers.title")}
                >${a.data?this.renderResult(r,a.data,a.stale):f(this.ctx,a.error,{failed:"routers.load_failed"})}</azd-card
            >`})}`}renderResult(e,t,r){let{i18n:C}=this.ctx,a=t.critical_dependencies.filter(L=>L.level!=="hint"),V=t.critical_dependencies.length-a.length,n=(L,s)=>$(C,s,L);return o`<div class=${r?"stale":""}>
            <p class="muted small summary-line">
                ${t.state==="ok"?C.t("routers.basis",{period:C.t(`metrics.period.short.${t.period??this.period}`),devices:C.number(t.devices_with_path_data),frames:C.number(t.frames),direct:t.direct_share===null?C.t("value.missing"):O2(C,t.direct_share)}):C.t("routers.basis_period",{period:C.t(`metrics.period.short.${t.period??this.period}`)})}
                · ${C.t("state.as_of",{time:C.dateTime(t.generated_at)})}
            </p>
            ${t.state!=="ok"?O("info",N,C.t(`routers.state.${t.state}`)):M}
            ${t.bottlenecks.map(L=>{let s=t.routers.find(d=>d.ieee===L);return O("warn",q,C.t("routers.bottleneck_banner",{name:n(L,s?.name??null),uses:C.number(s?.uses??0),devices:C.number(t.devices_with_path_data),pct:C.number(t.settings.bottleneck_pct)}))})}
            ${a.length?O("warn",q,o`${C.t("routers.critical",{count:C.number(a.length)})}
                              <ul class="plain">
                                  ${a.map(L=>o`<li>
                                          ${i1(this.ctx,e.id,L.ieee,n(L.ieee,L.name))}
                                          ${C.t("routers.critical_on",{router:n(L.router,L.router_name)})}
                                      </li>`)}
                              </ul>`):M}
            ${V>0?o`<p class="muted small">${C.t("routers.critical_hints",{count:C.number(V)})}</p>`:M}
            <div>${t.routers.map(L=>this.renderRouter(e,t,L))}</div>
            ${t.routers.length===0&&t.state==="ok"?o`<p class="muted">${C.t("routers.none_with_traffic")}</p>`:M}
            ${this.renderWithout(e,t)} ${this.renderUnresolved(e,t)}
            <p class="muted small">${C.t("routers.note",{share:C.number(t.settings.dependency_min_share_pct),messages:C.number(t.settings.dependency_min_messages),hours:C.number(t.settings.dependency_max_age_h)})}</p>
        </div>`}renderRouter(e,t,r){let{i18n:C}=this.ctx,a=D0(t,r.observed),V=$(C,r.name,r.ieee),n=r.observed===null?o`<span class="muted">${C.t(`routers.state.${t.state}`)}</span>`:o`${C.t("routers.usage",{observed:C.number(r.observed),devices:C.number(t.devices_with_path_data),uses:C.number(r.uses??0)})}
                      <div class="bar ${r.bottleneck?"bottleneck":""}" aria-hidden="true">
                          <span style=${w1({width:`${Math.round((a??0)*100)}%`})}></span>
                      </div>`;return o`<details class="router" data-ieee=${r.ieee}>
            <summary>
                <span class="rname"
                    >${V}
                    ${r.bottleneck?o`<span class="chip warn">${C.t("routers.bottleneck")}</span>`:M}
                    ${(r.critical_dependents??0)>0?o`<span class="chip warn">${C.t("routers.critical_chip",{count:C.number(r.critical_dependents??0)})}</span>`:M}</span
                >
                <span class="cell"><span class="label">${C.t("routers.col.usage")}</span>${n}</span>
                <span class="cell"><span class="label">${C.t("routers.col.link")}</span>${b9(this.ctx,r.link,e.id,r.ieee)}</span>
                <span class="cell"><span class="label">${C.t("routers.col.rtt")}</span>${Z9(this.ctx,r.response_time)}</span>
            </summary>
            <div class="devices">
                <p class="small">${i1(this.ctx,e.id,r.ieee,C.t("routers.open_router",{name:V}))}</p>
                ${$2(this.ctx,e.id,r.ieee,"router",this.deviceNames(e.id))}
                ${r.devices===null?o`<p class="muted">${C.t(`routers.state.${t.state}`)}</p>`:this.renderDevices(e,t,r.devices)}
            </div>
        </details>`}renderDevices(e,t,r){let{i18n:C}=this.ctx;if(r.length===0)return o`<p class="muted">${C.t("routers.no_devices")}</p>`;let a=(V,n,L)=>({label:C.t(`routers.dev.${V}`),cell:n,cls:L,named:!0});return o`<div class="table-scroll">
            ${r2("devs stack",[a("name",V=>i1(this.ctx,e.id,V.ieee,$(C,V.name,V.ieee))),a("share",V=>O2(C,V.share),"num"),a("count",V=>C.t("routers.dev.count_value",{count:C.number(V.count),total:C.number(V.total)}),"num"),a("last",V=>V.last_used?C.ago(V.last_used,t.generated_at):C.t("value.missing")),a("dependency",V=>o`${C.t(`routers.dependency.${V.dependency}`)}${V.critical==="finding"?o` <span class="chip warn" data-critical>${C.t("routers.dev.critical")}</span>`:M}`)],r)}
        </div>`}renderWithout(e,t){let{i18n:r}=this.ctx;return t.without_observed_traffic.length===0?M:o`<h3>${r.t("routers.without")}</h3>
            <ul class="plain without">
                ${t.without_observed_traffic.map(C=>o`<li>
                        ${i1(this.ctx,e.id,C.ieee,$(r,C.name,C.ieee))} ·
                        <span class="muted">${r.t(`routers.note.${C.note}`)}</span>
                        <span class="small"> · ${r.t("routers.col.link")}: ${b9(this.ctx,C.link,e.id,C.ieee)}</span>
                        <span class="small"> · ${r.t("routers.col.rtt")}: ${Z9(this.ctx,C.response_time)}</span>
                    </li>`)}
            </ul>`}renderUnresolved(e,t){let{i18n:r}=this.ctx;return t.unresolved.length===0?M:o`<h3>${r.t("routers.unresolved")}</h3>
            <ul class="plain">
                ${t.unresolved.map(C=>o`<li>
                        ${r.t("route.node.unresolved",{address:C.label.replace(/^nwk:/,"")})} ·
                        ${r.t("routers.unresolved_line",{count:r.number(C.count)})}:
                        ${C.devices.map((a,V)=>o`${V>0?", ":""}${i1(this.ctx,e.id,a.ieee,$(r,a.name,a.ieee))}`)}
                    </li>`)}
            </ul>`}};U2.properties={...h.properties,period:{type:String}},U2.styles=[g,k5,S9];var K2=class extends h{constructor(){super(...arguments);this.period="24h"}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.query("routing/routers",{instance_id:this.instance.id,period:this.period})),r=t.data,C={view:"diagnosis",stop:"routers"},a=r?r.state!=="ok"?o`<p class="muted">${e.t(`routers.state.${r.state}`)}</p>`:this.renderTop(r):f(this.ctx,t.error,{failed:"routers.load_failed",reason:"none"});return o`<azd-card class=${t.stale?"stale":""} .heading=${e.t("routers.card.title")}>
            ${r?.state==="ok"?o`<p class="muted small">
                          ${e.t("routers.card.basis",{period:e.t(`metrics.period.short.${r.period??this.period}`),devices:e.number(r.devices_with_path_data)})}
                      </p>`:M}
            ${a}
            ${_(this.ctx,C,e.t("routers.card.open"),"btn secondary")}
        </azd-card>`}renderTop(e){let{i18n:t}=this.ctx,r=q4(e);return r.length===0?o`<p class="muted">${t.t("routers.none_with_traffic")}</p>`:o`<ul class="top">
            ${r.map(C=>{let a=D0(e,C.observed)??0;return o`<li>
                    <div class="line">
                        ${i1(this.ctx,this.instance.id,C.ieee,$(t,C.name,C.ieee))}
                        <span class="small"
                            >${t.t("routers.usage",{observed:t.number(C.observed??0),devices:t.number(e.devices_with_path_data),uses:t.number(C.uses??0)})}${C.bottleneck?` · ${t.t("routers.bottleneck")}`:""}</span
                        >
                    </div>
                    <div
                        class="bar ${C.bottleneck?"bottleneck":""}"
                        role="img"
                        aria-label=${t.t("routers.card.bar",{share:O2(t,a)})}
                    >
                        <span style=${w1({width:`${Math.round(a*100)}%`})}></span>
                    </div>
                </li>`})}
        </ul>`}};K2.properties={...h.properties,instance:{attribute:!1},period:{type:String}},K2.styles=[g,k5,S9,v`
            ul.top {
                list-style: none;
                margin: 0 0 12px;
                padding: 0;
            }
            ul.top li {
                padding: 6px 0;
            }
            .line {
                display: flex;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
            }
            .line a {
                overflow-wrap: anywhere;
                min-width: 0;
            }
        `];var y9={raw_retention_hours:"unit.hours",rollup_5m_retention_days:"unit.days",rollup_1h_retention_days:"unit.days",event_retention_days:"unit.days",max_size_mb:"unit.mb",flush_interval_s:"unit.seconds",buffer_limit:"unit.values"},ne={raw_retention_hours:"raw_hours",rollup_5m_retention_days:"rollup_5m_days",rollup_1h_retention_days:"rollup_1h_days",event_retention_days:"event_days"},j2=class extends h{constructor(){super(...arguments);this.storageDraft=null;this.storageMessage=null}renderSafe(){let{i18n:e,platform:t}=this.ctx,r=this.section??"instances",C=[{id:"instances",label:e.t("settings.instances"),icon:l5},{id:"storage",label:e.t("settings.storage"),icon:V5},{id:"export",label:e.t("settings.export"),icon:G3},{id:"system",label:e.t("settings.system"),icon:e2},{id:"profiles",label:e.t("settings.profiles"),icon:g1},{id:"z2m",label:e.t("settings.z2m"),icon:m5},{id:"collector",label:e.t("settings.collector"),icon:o0},{id:"info",label:e.t("settings.info"),icon:N}];return o`<div class="layout">
            <nav class="sections" aria-label=${e.t("nav.settings")}>
                ${C.map(a=>o`<a
                        href=${`${t.basePath}/settings/${a.id}`}
                        aria-current=${r===a.id?"page":"false"}
                        @click=${V=>C1(this.ctx,V,{view:"settings",section:a.id})}
                        ><azd-icon .path=${a.icon}></azd-icon>${a.label}</a
                    >`)}
            </nav>
            <div class="stack">${this.renderSection(r)}</div>
        </div>`}renderSection(e){return e==="storage"?this.renderStorage():e==="export"?o`<azd-export .ctx=${this.ctx} .rev=${this.rev}></azd-export>`:e==="system"?o`<azd-system-status .ctx=${this.ctx} .rev=${this.rev}></azd-system-status>`:e==="profiles"?o`<azd-profile-editor .ctx=${this.ctx} .rev=${this.rev}></azd-profile-editor>`:e==="collector"?this.renderCollector():e==="z2m"?this.renderZ2m():e==="info"?o`<azd-info .ctx=${this.ctx} .rev=${this.rev}></azd-info>`:this.renderInstances()}renderZ2m(){let{i18n:e,store:t}=this.ctx,r=t.status.state;return r.data?o`${r.data.instances.map(C=>o`<azd-card .heading=${C.name}>
                <p class="muted small">${e.t("settings.z2m.help")}</p>
                ${C.bridge?.received?o`<azd-bridge-actions .ctx=${this.ctx} .rev=${this.rev} .instance=${C}></azd-bridge-actions>`:o`<p class="muted">${e.t("bridge.no_data")}</p>`}
            </azd-card>`)}`:f(this.ctx,r.error)}renderCollector(){let{i18n:e,store:t}=this.ctx,r=t.status.state;return r.data?o`${r.data.instances.map(C=>o`<azd-card .heading=${C.name}>
                <p class="muted small">${e.t("settings.collector.help")}</p>
                <azd-collector-install .ctx=${this.ctx} .rev=${this.rev} .instance=${C}></azd-collector-install>
            </azd-card>`)}`:f(this.ctx,r.error)}renderInstances(){let{i18n:e,store:t}=this.ctx,r=t.instances.state,C=t.status.state.data;return o`
            <azd-card .heading=${e.t("settings.instances")} class=${r.stale?"stale":""}>
                <p class="muted">${e.t("instances.ha_hint")} <a href="/config/integrations/integration/azd">${e.t("instances.ha_link")}</a></p>
                ${r.data===void 0?f(this.ctx,r.error,{reason:"none"}):M}
                ${r.data?.length===0?o`<p class="muted">${e.t("instances.empty")}</p>`:M}
                ${(r.data??[]).map(a=>{let n=C?.instances.find(L=>L.id===a.id)?.connection?.connected;return o`<div class="inst">
                        <div class="meta">
                            <strong>${a.name}</strong>
                            <span class="muted small">${e.t("instances.base_topic")}: ${a.base_topic}</span>
                            <span class="badge"
                                ><span class="dot ${n===void 0?"unknown":n?"ok":"bad"}"></span
                                >${n===void 0?e.t("infra.mqtt.none"):n?e.t("infra.mqtt.connected"):e.t("infra.mqtt.down")}</span
                            >
                        </div>
                    </div>`})}
            </azd-card>
        `}renderStorage(){let{i18n:e,platform:t,store:r}=this.ctx,C=r.storage.state,a=C.data;if(!a)return o`<azd-card .heading=${e.t("settings.storage")}>${f(this.ctx,C.error,{reason:"none"})}</azd-card>`;let V=this.storageDraft??Object.fromEntries(Object.entries(a.settings).map(([s,d])=>[s,String(d)])),n=Object.keys(a.limits),L=s=>y9[s]?e.t(y9[s]):e.t("unit.raw");return o`<azd-card .heading=${e.t("settings.storage")} class=${C.stale?"stale":""}>
            <p class="muted">${e.t("storage.intro")}</p>
            ${t.canWrite?M:o`<p class="muted">${e.t("state.read_only")}</p>`}
            <form @submit=${s=>this.saveStorage(s)}>
                ${n.map(s=>{let d=a.limits[s],p=e.textOr(`storage.setting.${s}`,s),l=a.effective_retention?.[ne[s]??""];return o`<label class="field"
                        >${p} (${L(s)})<input
                            type="number"
                            name=${s}
                            min=${d?.min??""}
                            max=${d?.max??""}
                            step="1"
                            ?disabled=${!t.canWrite}
                            .value=${V[s]??""}
                            @input=${c=>{this.storageDraft={...V,[s]:c.target.value}}}
                        /><span class="hint"
                            >${e.t("storage.range",{min:e.number(d?.min??0),max:e.number(d?.max??0),unit:L(s)})}</span
                        >${typeof l=="number"?o`<span class="hint" role="note"
                                      >${e.t("storage.effective",{value:e.number(l),unit:L(s)})}</span
                                  >`:M}</label
                    >`})}
                ${t.canWrite?o`<div class="full actions">
                              <button class="btn" type="submit" ?disabled=${this.busy||!this.storageDraft}>${e.t("action.save")}</button>
                              ${this.storageDraft?o`<button class="btn secondary" type="button" @click=${()=>{this.storageDraft=null,this.storageMessage=null}}>${e.t("action.reset")}</button>`:M}
                          </div>`:M}
                ${this.storageMessage?o`<p class="full ${this.storageMessage.kind==="error"?"error-box":""}" role="status">${this.storageMessage.text}</p>`:M}
            </form>
        </azd-card>`}async saveStorage(e){e.preventDefault();let t=this.storageDraft,r=this.ctx.store.storage.state.data;if(!t||!r||this.busy)return;let C={};for(let[V,n]of Object.entries(t)){let L=Number(n);if(n.trim()===""||!Number.isInteger(L)){this.storageMessage={kind:"error",text:this.ctx.i18n.t("storage.invalid")};return}r.settings[V]!==L&&(C[V]=L)}if(Object.keys(C).length===0){this.storageDraft=null;return}if(Object.entries(C).some(([V,n])=>V.includes("retention")&&n<(r.settings[V]??n))){let{i18n:V}=this.ctx,n=V.t("storage.shorter_title");if(!await W(this.ctx,{title:n,text:V.t("storage.shorter_text"),confirm:V.t("action.save"),danger:!0}))return}await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("storage/settings/update",C),this.storageDraft=null,this.storageMessage={kind:"ok",text:this.ctx.i18n.t("storage.saved")},await this.ctx.store.storage.refresh()}catch(V){this.storageMessage={kind:"error",text:o2(this.ctx.i18n,V)}}})}};j2.properties={...h.properties,section:{type:String},storageDraft:{state:!0},storageMessage:{state:!0}},j2.styles=[g,v`
            .layout {
                display: grid;
                grid-template-columns: 240px minmax(0, 1fr);
                gap: 16px;
                align-items: start;
            }
            @media (max-width: 870px) {
                .layout {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
            nav.sections {
                display: flex;
                flex-direction: column;
                gap: 2px;
            }
            @media (max-width: 870px) {
                nav.sections {
                    flex-direction: row;
                    flex-wrap: wrap;
                    gap: 8px;
                }
            }
            nav.sections a {
                display: flex;
                align-items: center;
                gap: 12px;
                min-height: 44px;
                padding: 0 12px;
                border-radius: 10px;
                color: var(--primary-text-color, #212121);
                text-decoration: none;
            }
            nav.sections a[aria-current="page"] {
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
                color: var(--primary-color, #03a9f4);
                font-weight: 500;
            }
            .stack {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            .inst {
                display: flex;
                gap: 12px;
                align-items: flex-start;
                justify-content: space-between;
                flex-wrap: wrap;
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .inst:last-child {
                border-bottom: none;
            }
            .inst .meta {
                display: flex;
                flex-direction: column;
                gap: 4px;
                min-width: 0;
            }
            .actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
            }
            form {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 12px 16px;
            }
            form .full {
                grid-column: 1 / -1;
            }
            @media (max-width: 600px) {
                form {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `];var w9={min:"unit.minutes",s:"unit.s",ms:"unit.ms","%":"unit.percent",count:"unit.count"},Le=[3600,21600,43200,86400],Y2=class extends h{constructor(){super(...arguments);this.message=null;this.draft=null;this.checks={};this.zsErrors={}}renderSafe(){let e=this.ctx.store.status.state.data;return e?o`
            ${this.renderCore(e)}
            ${e.instances.map(t=>this.renderInstance(t))}
            ${this.renderDiagnosisSettings(e)}
        `:f(this.ctx,null)}n(e){return e==null?"–":this.ctx.i18n.number(e)}core(e){return e.self_diagnosis}time(e){return e?`${this.ctx.i18n.dateTime(e)} (${this.ctx.i18n.ago(e)})`:"–"}renderCore(e){let{i18n:t}=this.ctx,r=this.core(e),C=e.storage,a=r?.medium,V=r?.writes;return o`<azd-card .heading=${t.t("sys.core")}>
            ${I([[t.t("sys.version"),`AZD ${e.version} · ${t.t(`sys.mode.${e.mode}`)}`],[t.t("sys.database"),o`${C.ready===!1?t.t("infra.storage.failed"):t.t("infra.storage.ok")}
                    ${typeof C.size_bytes=="number"?o` · ${t.bytes(C.size_bytes)}`:M}
                    ${C.write_errors?o` · ${t.t("infra.storage.write_errors",{count:C.write_errors})}`:M}`],[t.t("sys.medium"),o`${a?t.t(`sys.medium.${a.medium}`):"–"}
                    ${a&&!a.certain?o` · ${t.t("sys.medium.uncertain")}`:M}`],[t.t("sys.writes"),V?.bytes_per_day!==null&&V?.bytes_per_day!==void 0?t.t("sys.writes.value",{amount:t.bytes(V.bytes_per_day)}):z(this.ctx,"sys.writes.reason",V?.reason??"not_readable")],r?.disk_life&&[t.t("sys.disk_life"),t.withUnit(r.disk_life.disk_life_time,"unit.percent")],[t.t("sys.active_tasks"),this.n(r?.active_tasks)],[t.t("sys.errors"),t.t("sys.errors.core",{failures:this.n(r?.failures)})]])}
            ${r?.hint?o`<p class="banner" role="note">
                          ${t.t("sys.medium.hint",{hours:t.number(r.hint.raw_retention_hours)})}
                          ${_(this.ctx,{view:"settings",section:"storage"},t.t("sys.medium.hint_link"))}
                      </p>`:M}
        </azd-card>`}renderInstance(e){let{i18n:t}=this.ctx,r=S5(e);return r?o`<azd-card .heading=${e.name}>
            ${I([...this.connectionFacts(r,e),...this.healthFacts(r,e)])}
        </azd-card>`:o`<azd-card .heading=${e.name}><p class="muted">${t.t("sys.no_data")}</p></azd-card>`}connectionFacts(e,t){let{i18n:r}=this.ctx,C=e.interfaces.diagnostics,a=t.transport==="replay"?r.t("infra.mqtt.replay"):e.broker.connected===null?r.t("infra.mqtt.none"):e.broker.connected?r.t("infra.mqtt.connected"):r.t("infra.mqtt.down");return[[r.t("infra.mqtt"),o`${a}
                    ${e.broker.dropped?o` · ${r.t("sys.dropped",{count:r.number(e.broker.dropped)})}`:M}`],[r.t("sys.queue"),e.broker.queued===null||e.broker.queued===void 0?r.t("sys.queue.none"):r.t("sys.queue.value",{queued:r.number(e.broker.queued),limit:e.broker.queue_limit?r.number(e.broker.queue_limit):"–"}),"queue"],[r.t("infra.z2m"),e.z2m.state?z(this.ctx,"infra.z2m",e.z2m.state):r.t("infra.z2m.unknown")],[r.t("sys.coordinator"),`${r.t(`coord.state.${e.coordinator.state}`)}${e.coordinator.reason&&e.coordinator.state!=="ok"?` · ${z(this.ctx,"coord.reason",e.coordinator.reason)}`:""}`],[r.t("sys.interface.diagnostics"),`${r.t(`sys.collector.${C.state}`)}${C.cause?` · ${z(this.ctx,"sys.cause",C.cause)}`:""}`],[r.t("sys.interface.management"),e.interfaces.management?z(this.ctx,"sys.management",e.interfaces.management.state):"–"],[r.t("sys.messages"),e.messages_per_min.mqtt===null||e.messages_per_min.collector_observations===null?r.t("sys.messages.too_little",{covered:r.number(e.messages_per_min.covered_min??0),window:r.number(e.messages_per_min.window_min)}):r.t("sys.messages.value",{mqtt:r.number(e.messages_per_min.mqtt),collector:r.number(e.messages_per_min.collector_observations)}),"messages"]]}healthFacts(e,t){let{i18n:r}=this.ctx,C=t.capabilities??[],a=V=>C.filter(n=>n.state===V).length;return[[r.t("sys.last_telemetry"),this.time(e.last_telemetry_at)],[r.t("sys.processing"),e.processing_ms.p95===null?"–":r.t("sys.processing.value",{p50:this.n(e.processing_ms.p50),p95:r.number(e.processing_ms.p95)})],[r.t("sys.gaps"),o`${r.t("sys.gaps.value",{batches:this.n(e.gaps.batches_lost),events:this.n(e.gaps.collector_dropped_events),transport:this.n(e.gaps.transport_dropped)})}
                    ${e.gaps.last_gap_at?o` · ${r.t("sys.gaps.last",{time:r.dateTime(e.gaps.last_gap_at)})}`:M}`],[r.t("sys.capabilities"),r.t("sys.capabilities.value",{available:r.number(a("available")),limited:r.number(a("limited")),unsupported:r.number(a("unsupported"))})],[r.t("sys.errors"),r.t("sys.errors.value",{ingest:this.n(e.errors.ingest_internal),infra:r.number(e.errors.infrastructure_failures),diagnosis:this.n(e.errors.diagnosis_failures)})],[r.t("sys.warnings"),e.warnings.length?e.warnings.map(V=>V==="collector_copy"?r.t("sys.warning.collector_copy",{names:(t.collector_install?.other_copies??[]).join(", ")||"–"}):z(this.ctx,r.has(`infra.kind.${V}`)?"infra.kind":"infra.flag",V)).join(", "):r.t("sys.warnings.none")],[r.t("sys.versions"),r.t("sys.versions.value",{collector:e.versions.collector??"–",z2m:e.versions.z2m??"–",herdsman:e.versions.herdsman??"–",firmware:e.versions.coordinator_firmware??"–"})]]}intervalText(e){let{i18n:t}=this.ctx;if(e%3600!==0)return t.withUnit(e/60,"unit.minutes");let r=e/3600;return r===1?t.t("sys.background.hour"):t.t("sys.background.hours",{count:t.number(r)})}renderDiagnosisSettings(e){let{i18n:t,platform:r}=this.ctx;return o`<azd-card .heading=${t.t("sys.diag_settings")}>
            ${this.renderBackground(r.canWrite)}
            ${e.instances.map(C=>this.renderInstanceChecks(C,e.instances.length>1))}
        </azd-card>
        ${this.renderThresholds(r.canWrite)}`}renderInstanceChecks(e,t){let{i18n:r,platform:C}=this.ctx,a=this.watch(this.ctx.store.query("coordinator/info",{instance_id:e.id})).data,V=this.checks[e.id],n=t?` (${e.name})`:"";return o`${G4(this.ctx,a?.zerostack_telemetry,n,{canWrite:C.canWrite,busy:!!this.busy,error:this.zsErrors[e.id]??null,check:()=>{this.zerostack(e,"zerostack/check",{})},toggle:L=>{this.zerostack(e,"zerostack/settings/update",{telemetry:L})}})}
            <div class="row">
                <span>
                    <strong>${r.t("coord.health_check")}${n}</strong>
                    <div class="muted small">${r.t("coord.health_check.help")}</div>
                    ${typeof V=="string"?o`<div class="error-box" role="alert">${V}</div>`:V?o`<div class="small" role="status">
                                    ${V.reachable?r.t("coord.health_check.reachable",{ms:r.withUnit(V.elapsed_ms??0,"unit.ms")}):r.t("coord.health_check.unreachable",{seconds:r.number(V.timeout_s)})}
                                </div>`:M}
                </span>
                ${C.canWrite?o`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.healthCheck(e)}>
                              <azd-icon .path=${r1}></azd-icon>${r.t("coord.check_now")}
                          </button>`:o`<span class="muted small">${r.t("state.read_only")}</span>`}
            </div>`}renderBackground(e){let{i18n:t}=this.ctx,C=this.watch(this.ctx.store.query("operations/settings")).data?.settings,a=!!C?.background_checks,V=C?.background_interval_s??3600,n=[...new Set([...Le,V])].sort((s,d)=>s-d),L=!e||this.busy||!C;return o`<div class="row" data-background>
            <span>
                <strong>${t.t("sys.background")}</strong>
                <div class="muted small">${t.t("sys.background.help")}</div>
            </span>
            <span class="bg-controls">
                <label class="switch">
                    <input
                        type="checkbox"
                        .checked=${a}
                        ?disabled=${L}
                        @change=${s=>this.setOperations({background_checks:s.target.checked?1:0})}
                    />
                    ${t.t("sys.background.switch")}
                </label>
                <label class="field-inline">
                    <span>${t.t("sys.background.interval")}</span>
                    <select
                        class="plain"
                        ?disabled=${L}
                        @change=${s=>this.setOperations({background_interval_s:Number(s.target.value)})}
                    >
                        ${n.map(s=>o`<option value=${s} ?selected=${s===V}>${this.intervalText(s)}</option>`)}
                    </select>
                </label>
            </span>
        </div>`}async setOperations(e){this.message=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("operations/settings/update",e)}catch(t){this.message={kind:"error",text:T(this.ctx,t)}}}),this.ctx.store.query("operations/settings").refresh()}async zerostack(e,t,r){await this.whileBusy(async()=>{let C=null;try{(await this.ctx.platform.client.call(t,{instance_id:e.id,...r})).answered===!1&&(C=this.ctx.i18n.t("sys.zerostack.no_answer"))}catch(a){C=T(this.ctx,a)}this.zsErrors={...this.zsErrors,[e.id]:C}}),this.ctx.store.query("coordinator/info",{instance_id:e.id}).refresh()}async healthCheck(e){await this.whileBusy(async()=>{let t;try{t=await this.ctx.platform.client.call("bridge/health_check",{instance_id:e.id})}catch(r){t=T(this.ctx,r)}this.checks={...this.checks,[e.id]:t}})}renderThresholds(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("infrastructure/settings")),C=r.data;if(!C)return o`<azd-card .heading=${t.t("sys.thresholds")}>${f(this.ctx,r.error,{reason:"none"})}</azd-card>`;let a=this.draft;return o`<azd-card .heading=${t.t("sys.thresholds")}>
            <p class="muted small">${t.t("sys.thresholds.help")}</p>
            <form class="fields" novalidate @submit=${V=>this.save(V,C)}>
                ${Object.entries(C.fields).map(([V,n])=>{let L=C.effective[V],s=w9[n.unit]?t.t(w9[n.unit]):n.unit,d=z(this.ctx,"sys.threshold",V);return o`<label>
                        <span>${d} (${s})</span>
                        <input
                            type="number"
                            name=${V}
                            min=${n.min}
                            max=${n.max}
                            step="1"
                            ?disabled=${!e||this.busy}
                            .value=${a?.[V]??String(L?.value??n.default)}
                            @input=${p=>{this.draft={...this.draft??{},[V]:R(p)}}}
                        />
                        <span class="muted small">
                            ${t.t("sys.threshold.default",{value:t.number(n.default)})} ·
                            ${t.t(`sys.origin.${n.origin}`)}${L?.source==="configured"?` · ${t.t("sys.threshold.changed")}`:""}
                        </span>
                    </label>`})}
                ${e?o`<div class="actions">
                              <button class="btn" type="submit" ?disabled=${this.busy||!a}>${t.t("action.save")}</button>
                              <button class="btn secondary" type="button" ?disabled=${this.busy} @click=${()=>this.reset(C)}>${t.t("sys.thresholds.reset")}</button>
                          </div>`:o`<p class="muted small">${t.t("state.read_only")}</p>`}
            </form>
            ${this.message?o`<p class=${this.message.kind==="error"?"error-box":""} role="status">${this.message.text}</p>`:M}
        </azd-card>`}async save(e,t){if(e.preventDefault(),!this.draft)return;let r={};for(let[C,a]of Object.entries(this.draft)){let V=Number(a);if(a.trim()===""||!Number.isInteger(V)){this.message={kind:"error",text:this.ctx.i18n.t("sys.thresholds.invalid",{name:z(this.ctx,"sys.threshold",C)})};return}V!==t.effective[C]?.value&&(r[C]=V)}if(Object.keys(r).length===0){this.draft=null;return}await this.update_(r)}async reset(e){let t={};for(let r of Object.keys(e.settings))t[r]=null;if(Object.keys(t).length===0){this.draft=null;return}await this.update_(t)}async update_(e){this.message=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("infrastructure/settings/update",{settings:e}),this.message={kind:"ok",text:this.ctx.i18n.t("sys.thresholds.saved")}}catch(t){this.message={kind:"error",text:`${T(this.ctx,t)} ${this.ctx.i18n.t("sys.thresholds.kept")}`}}this.draft=null}),this.ctx.store.query("infrastructure/settings").refresh()}};Y2.properties={...h.properties,message:{state:!0},draft:{state:!0},checks:{state:!0},zsErrors:{state:!0}},Y2.styles=[g,v`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            dl.facts {
                display: grid;
                grid-template-columns: minmax(140px, max-content) minmax(0, 1fr);
                gap: 6px 16px;
                margin: 0;
            }
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
            }
            dl.facts dd {
                margin: 0;
                overflow-wrap: anywhere;
            }
            .bg-controls {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px 16px;
            }
            .row {
                display: flex;
                gap: 8px;
                align-items: center;
                justify-content: space-between;
                flex-wrap: wrap;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .row:last-child {
                border-bottom: none;
            }
            .fields {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                gap: 12px 16px;
            }
            .fields label {
                display: flex;
                flex-direction: column;
                gap: 4px;
                font-size: 0.9rem;
            }
            .fields input {
                font: inherit;
                padding: 6px 8px;
                border-radius: 8px;
                border: 1px solid var(--divider-color, #e0e0e0);
                background: var(--card-background-color, #fff);
                color: var(--primary-text-color, #212121);
            }
            .actions {
                display: flex;
                gap: 8px;
                margin-top: 12px;
                flex-wrap: wrap;
            }
        `];var se=864e5,k9={device:"test/device/start",network:"test/network/start",wake:"test/wake/start"},Me=["battery_device","mains_device","not_readable","needs_collector","no_routers"],O9=["not_readable","needs_collector"],P={kind:"device",ieee:"",routers:new Set,pickOpen:!1},de={zstack:"Z-Stack"};function I1(H,i){let e=i?.includes(":")?i.split(":")[0]:null,t=N7[H]??(H==="other"&&e?de[e]??e:H),r=i?.includes(":")?i.split(":").pop():i;return r?`${t} (${r})`:t}function a2(H,i,e=null){let{i18n:t}=H;return i==="other"&&e?.includes(":")?t.t("tests.code.other_status"):t.has(`tests.code.${i}`)?t.t(`tests.code.${i}`):t.textOr(`read.reason.${i}`,i)}function H1(H,i){return i==null?"–":H.i18n.withUnit(Math.round(i),"unit.ms")}function e7(H,i){return o`<span class="answers">
        ${i.map(e=>e.ok?o`<span class="chip ok">${H1(H,e.ms)}</span>`:O9.includes(e.code??"")?o`<span class="chip">${a2(H,e.code??"")}</span>`:o`<span class="chip bad" title=${a2(H,e.code??"timeout",e.status)}
                        >${I1(e.code??"timeout",e.status)}</span
                    >`)}
    </span>`}function Z3(H,i){let{i18n:e}=H,t=i.verdict;if(!t)return{cls:"",text:""};let r=t.flags.map(C=>e.textOr(`tests.flag.${C}`,C));return t.passed===!1?{cls:"bad",text:r.join(" · ")||e.t("tests.verdict.failed")}:t.insufficient?{cls:"",text:e.t("tests.verdict.insufficient")}:r.length?{cls:"warn",text:r.join(" · ")}:{cls:"ok",text:e.t("tests.verdict.passed")}}function _9(H,i){let{i18n:e}=H;if(!i.reason)return"";if(O9.includes(i.reason.code))return a2(H,i.reason.code);let t=[I1(i.reason.code,i.reason.status),a2(H,i.reason.code,i.reason.status)];return i.offline_suspected&&t.push(e.t("tests.offline_suspected")),t.join(" · ")}function le(H,i){let{i18n:e}=H;return i.hints.map(t=>e.textOr(`tests.hint.${t.code}`,t.code)).join(" · ")}function ce(H,i){let{i18n:e}=H,t=i.reason??"unknown",r=i.retry_at?e.dateTime(i.retry_at):"–",C=i.task?L1(e,i.task.type):"";return e.has(`tests.refused.${t}`)?e.t(`tests.refused.${t}`,{time:r,task:C}):e.t("tests.refused.other",{reason:t})}function pe(H,i){let e=i instanceof J?i.message.split(":")[0]??"":"";return Me.includes(e)?H.i18n.t(`tests.error.${e}`):T(H,i)}async function T9(H,i,e){try{let t=await H.platform.client.call(i,e);return t.started&&t.task?{phase:"ok",text:H.i18n.t("tests.started"),route:{view:"tests",taskId:t.task.id}}:{phase:"warn",text:ce(H,t),route:t.task?{view:"tests",taskId:t.task.id}:void 0}}catch(t){return{phase:"bad",text:pe(H,t)}}}function $9(H,i,e){if(!i)return M;let t=i.phase==="ok"?"confirmed":i.phase==="warn"?"pending":"error",r=i.phase==="ok"&&e?H.i18n.t("tests.task_state",{state:H.i18n.t(`tasks.state.${e.state}`)}):i.text;return o`<p class="action-status ${t}" role="status" aria-live="polite">
        ${r}
        ${i.route?o` · ${_(H,i.route,H.i18n.t("tests.show"))}`:M}
    </p>`}var R9=v`
    .stack {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }
    h2 {
        margin: 0 0 8px;
        font-size: 1.2rem;
        font-weight: 500;
    }
    h3 {
        margin: 12px 0 4px;
        font-size: 1rem;
        font-weight: 500;
    }
    .answers {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 4px;
    }
    .answers .chip {
        font-variant-numeric: tabular-nums;
    }
    .line {
        color: var(--secondary-text-color, #616161);
        font-size: 0.9rem;
        overflow-wrap: anywhere;
    }
    .buttons {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        align-items: center;
        margin-top: 12px;
    }
    .verdict.ok {
        color: var(--success-color, #2e7d32);
    }
    .verdict.warn {
        color: color-mix(in srgb, var(--warning-color, #f9a825) 60%, var(--primary-text-color, #212121));
    }
    .verdict.bad {
        color: color-mix(in srgb, var(--error-color, #db4437) 70%, var(--primary-text-color, #212121));
    }
`,X2=class extends h{constructor(){super(...arguments);this.taskId="";this.message=null;this.showAll=!1;this.cancelling=new Set;this.ticking=!1;this.timer=null;this.seen=new Map;this.since=Math.floor((Date.now()-7*se)/36e5)*36e5}instanceId(){return this.ctx.instanceId??this.ctx.store.status.state.data?.instances[0]?.id??""}devices(e){return this.watch(this.ctx.store.query("device/list",{instance_id:e})).data??[]}name(e){let t=this.devices(this.instanceId()).find(r=>r.ieee===e);return $(this.ctx.i18n,t?.name??null,e)}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{this.ticking&&this.requestUpdate()},1e3)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.instanceId();if(this.ticking=!1,!r)return o`<p class="muted">${e.t("state.loading")}</p>`;this.watch(t.query("system/info"));let C=this.watch(t.query("test/status",{instance_id:r})),a=C.data;if(!a)return f(this.ctx,C.error,{failed:null,reason:"call"});let V=t.status.state.data?.instances??[],n=!this.ctx.instanceId&&V.length>1?V.find(L=>L.id===r)?.name:null;return o`<p class="muted">
                ${e.t("tests.intro")}${n?` ${e.t("tests.instance",{name:n})}`:""}
            </p>
            <div class="stack ${C.stale?"stale":""}">
                ${this.renderNotices(a)} ${this.renderStart(a,r)} ${this.renderActive(a)}
                ${this.renderResult(a)} ${this.renderRecent(a)} ${this.renderMore(a,r)}
                ${this.renderBackground(a)} ${this.renderFailures(r)}
                <p class="muted small">${e.t("tests.explain",{channel:a.channel})}</p>
            </div>`}renderNotices(e){let{i18n:t}=this.ctx,r=D(this.ctx);return e.replay||r==="replay"?O("info",N,t.t("tests.replay")):r==="read_only"?O("info",N,t.t("tests.read_only")):M}options(e,t){let r=this.devices(e).filter(a=>a.in_inventory&&a.type!=="Coordinator"&&a.disabled!==!0);return(t==="wake"?r.filter(a=>a.battery_powered===!0):r.filter(a=>a.battery_powered!==!0)).sort((a,V)=>(a.name??a.ieee).localeCompare(V.name??V.ieee))}routerOptions(e){return this.options(e,"device").filter(t=>t.type==="Router")}chosenRouters(e){let t=new Set(this.routerOptions(e).map(r=>r.ieee));return[...P.routers].filter(r=>t.has(r))}renderStart(e,t){let{i18n:r}=this.ctx;if(D(this.ctx)!=="write"||e.replay)return M;let C=(s,d,p)=>o`<button
                class="tile"
                aria-pressed=${P.kind===s?"true":"false"}
                @click=${()=>{P.kind=s,P.ieee="",this.message=null,this.requestUpdate()}}
            >
                <strong><azd-icon .path=${d}></azd-icon> ${r.t(`tests.kind.${s}`)}</strong>
                <span class="small">${p}</span>
            </button>`,a=P.kind==="network"?[]:this.options(t,P.kind);P.kind!=="network"&&!a.some(s=>s.ieee===P.ieee)&&(P.ieee=a[0]?.ieee??"");let V=e.network_test_retry_at,n=P.kind==="network"&&V!==null&&V>Date.now(),L=P.kind==="network"?this.chosenRouters(t):[];return o`<azd-card>
            <h2>${r.t("tests.start.title")}</h2>
            <div class="tiles" role="group" aria-label=${r.t("tests.start.kind")}>
                ${C("device",d5,r.t("tests.kind.device_help",{queries:e.limits.queries}))}
                ${C("network",Y1,r.t("tests.kind.network_help",{routers:e.routers,offline:e.routers_offline}))}
                ${C("wake",e3,r.t("tests.kind.wake_help",{samples:e.limits.wake_samples}))}
            </div>
            <div class="start">
                ${this.renderTarget(e,L,a)}
                <button
                    class="btn"
                    ?disabled=${this.busy||n||P.kind!=="network"&&!P.ieee}
                    @click=${()=>this.start(t)}
                >
                    <azd-icon .path=${d5}></azd-icon>${r.t("tests.start.button")}
                    ${V1(this.ctx,k9[P.kind])}
                </button>
            </div>
            <p class="line">
                ${this.radioText(e)}
                ${n&&V?o` · ${r.t("tests.refused.too_soon",{time:r.dateTime(V)})}`:M}
            </p>
            ${this.renderKindNotes(e,t)}
            ${$9(this.ctx,this.message,this.startedTask())}
        </azd-card>`}renderTarget(e,t,r){let{i18n:C}=this.ctx;return P.kind==="network"?o`<span class="grow" role="status"
                >${t.length?C.t("tests.start.routers_chosen",{count:t.length}):C.t("tests.start.routers",{count:e.routers})}</span
            >`:o`<label>
            <span class="visually-hidden">${C.t("tests.start.device")}</span>
            <select
                aria-label=${C.t("tests.start.device")}
                .value=${P.ieee}
                @change=${a=>{P.ieee=R(a),this.requestUpdate()}}
            >
                ${U(r.map(a=>[a.ieee,$(C,a.name,a.ieee)]),P.ieee)}
            </select>
        </label>`}radioText(e){let{i18n:t}=this.ctx,r=e.radio;return r?t.t("tests.radio.busy",{task:L1(t,r.type??""),since:r.since?t.ago(r.since):"–"}):t.t("tests.radio.free")}renderKindNotes(e,t){let{i18n:r}=this.ctx;return P.kind==="network"?o`${this.renderRouterPick(t)}
                <p class="line">${r.t("tests.start.network_note")}</p>`:P.kind==="wake"?o`<p class="line">
                ${r.t("tests.wake.slots",{used:e.wake_slots.used,limit:e.wake_slots.limit})}
            </p>`:M}startedTask(){let e=this.message?.phase==="ok"?this.message.route?.taskId:void 0;return e?this.watch(this.ctx.store.query("task/get",{id:e})).data??null:null}renderRouterPick(e){let{i18n:t}=this.ctx;return o`<details
            class="pick"
            .open=${P.pickOpen}
            @toggle=${r=>{P.pickOpen=r.target.open}}
        >
            <summary>${t.t("tests.start.pick_routers")}</summary>
            <p class="line">${t.t("tests.start.pick_hint")}</p>
            <azd-device-picker
                .i18n=${t}
                .devices=${this.routerOptions(e)}
                .selected=${P.routers}
                @selection-changed=${r=>{P.routers=r.detail,this.requestUpdate()}}
            ></azd-device-picker>
        </details>`}async start(e){if(this.busy)return;let{i18n:t}=this.ctx;if(P.kind==="network"){let C=t.t("tests.network.confirm_title");if(!await W(this.ctx,{title:C,text:t.t("tests.network.confirm_text"),confirm:t.t("tests.start.button")}))return}let r={instance_id:e};if(P.kind!=="network")r.ieee=P.ieee;else{let C=this.chosenRouters(e);C.length&&(r.ieees=C)}await this.run(k9[P.kind],r)}async run(e,t){this.message=null,await this.whileBusy(async()=>{this.message=await T9(this.ctx,e,t),this.message?.phase==="ok"&&this.message.route&&this.ctx.navigate(this.message.route)})}renderActive(e){let{i18n:t}=this.ctx,r=e.tasks.filter(V=>V.type!=="wake_test"),C=[...e.tasks.filter(V=>V.type==="wake_test"),...e.wake_reads],a=(V,n,L)=>L.length?o`<azd-card>
                      <h2>${V}</h2>
                      ${n?o`<p class="line">${n}</p>`:M}
                      <ul class="list">
                          ${L.map(s=>this.renderTask(s))}
                      </ul>
                  </azd-card>`:M;return o`${a(t.t("tests.running"),"",r)}
        ${a(t.t("tests.wake.title"),t.t("tests.wake.slots",{used:e.wake_slots.used,limit:e.wake_slots.limit}),C)}`}scope(e){let t=e.target.ieee;if(typeof t=="string")return this.name(t);if(e.type==="network_test"){let r=e.target.devices;return e.target.selection===!0&&typeof r=="number"?this.ctx.i18n.t("tests.scope.selection",{count:r}):this.ctx.i18n.t("tests.scope.routers")}return this.ctx.i18n.t("tasks.scope.network")}phaseText(e){let{i18n:t}=this.ctx,r=e.progress??{},C=typeof r.expires_at=="number"?t.dateTime(r.expires_at):"–";if(e.wait)return this.waitText(e.wait,C);let a=typeof r.timeout_ms=="number"?r.timeout_ms:null,V=a!==null?H1(this.ctx,a):"–",n=typeof r.since=="number"?this.waited(e.id,r.since,(a??0)+Number(r.late_ms??0)):null;n!==null&&(this.ticking=!0);let L=n!==null?t.withUnit(Math.floor(n/1e3),"unit.s"):"–";return r.phase==="answer"?t.t("tests.phase.answer",{waited:L,timeout:V,until:C}):typeof r.ieee=="string"&&typeof r.query=="number"?this.queryText(r,r.ieee,r.query,{waited:L,timeout:V,waitedMs:n,timeoutMs:a}):t.t(`tasks.state.${e.state}`)}waitText(e,t){let{i18n:r}=this.ctx;if(e.code==="device_asleep"){let C=typeof e.sample=="number"?e.sample:null;return C!==null?r.t("tests.phase.wake",{sample:C,samples:Number(e.samples??0),until:t}):r.t("tasks.wait.device_asleep",{until:typeof e.expires_at=="number"?r.dateTime(e.expires_at):"–"})}return e.code==="radio_busy"?r.t("tasks.wait.radio_busy",{task:L1(r,String(e.type??""))}):r.textOr(`tasks.wait.${e.code}`,e.code)}queryText(e,t,r,C){let{i18n:a}=this.ctx,{waitedMs:V,timeoutMs:n}=C,L={device:this.name(t),query:r,queries:Number(e.queries??0),waited:C.waited,timeout:C.timeout},s=typeof e.late_ms=="number"?e.late_ms:0;if(V!==null&&n!==null&&s>0&&V>n){let d=Math.max(0,Math.ceil((n+s-V)/1e3));return a.t("tests.phase.query_late",{...L,left:a.withUnit(d,"unit.s")})}return a.t("tests.phase.query",L)}waited(e,t,r){let C=Date.now(),a=this.seen.get(e);return a?.since!==t&&(a={since:t,local:C,base:Math.min(Math.max(0,C-t),r)},this.seen.set(e,a)),a.base+(C-a.local)}renderTask(e){let{i18n:t}=this.ctx,r=e.progress,C=h5(e),a=C?.kind==="wake"?C.device.samples??[]:[],V=`${L1(t,e.type)} · ${this.scope(e)}`,n=M2(e.type)?{view:"tests",taskId:e.id}:{view:"device",instanceId:e.instance_id,ieee:String(e.target.ieee??"")};return o`<li>
            <div class="row">
                <div class="grow">
                    <strong>${V}</strong>
                    <span class="impact impact-${e.impact}" title=${t.t(`impact.${e.impact}.help`)}
                        >${t.t(`impact.${e.impact}`)}</span
                    >
                    <div class="line">
                        ${this.phaseText(e)} ·
                        ${t.t("tasks.started",{time:t.dateTime(e.started_at??e.created_at)})}
                    </div>
                    ${e.type==="wake_test"?o`<div class="answers" role="group" aria-label=${t.t("tests.wake.samples")}>
                                  ${a.map(L=>L.ok?o`<span class="chip ok">${H1(this.ctx,L.ms)}</span>`:o`<span class="chip bad">${I1(L.code??"timeout",L.status)}</span>`)}
                                  ${Array.from({length:Math.max(0,(r?.total??0)-a.length)},()=>o`<span class="chip">${t.t("tests.wake.open")}</span>`)}
                              </div>`:M}
                </div>
                <div class="buttons">
                    ${_(this.ctx,n,t.t("tests.details"),"btn secondary")} ${this.renderCancel(e,V)}
                </div>
            </div>
            ${r&&r.total>0?o`<progress
                          class="bar"
                          aria-label=${t.t("tasks.progress_label",{task:V})}
                          max=${r.total}
                          .value=${r.done}
                      ></progress>`:M}
        </li>`}renderCancel(e,t){let{i18n:r}=this.ctx;return D(this.ctx)!=="write"?M:o`<button
            class="btn secondary cancel"
            ?disabled=${this.cancelling.has(e.id)}
            aria-label=${r.t("tasks.cancel_label",{task:t})}
            @click=${()=>this.cancel(e)}
        >
            ${r.t("tasks.cancel")}
        </button>`}async cancel(e){if(!this.cancelling.has(e.id)){this.cancelling.add(e.id),this.requestUpdate();try{await this.ctx.platform.client.call("task/cancel",{id:e.id})}catch(t){this.message={phase:"bad",text:T(this.ctx,t)}}finally{this.cancelling.delete(e.id),this.requestUpdate()}}}renderResult(e){let{i18n:t}=this.ctx,r=null;if(this.taskId){let s=this.watch(this.ctx.store.query("task/get",{id:this.taskId}));if(!s.data)return o`<azd-card>${f(this.ctx,s.error,{failed:null,reason:"call"})}</azd-card>`;r=s.data}else r=e.recent[0]??null;if(!r)return M;let C=h5(r),a=r.state==="running"||r.state==="waiting",V=`${L1(t,r.type)} · ${this.scope(r)}`,n=r.finished_at?t.t("tests.result.finished",{time:t.dateTime(r.finished_at)}):t.t(`tasks.state.${r.state}`),L=r.reason&&r.state!=="succeeded"?t.textOr(`tasks.reason.${r.reason.code}`,a2(this.ctx,r.reason.code)):"";return o`<azd-card>
            <h2>${a?t.t("tests.result.partial"):t.t("tests.result.title")} · ${V}</h2>
            <p class="line">${n}${L?` · ${L}`:""}</p>
            ${C?C.kind==="devices"?r.type==="device_test"?this.renderDevice(r,C):this.renderNetwork(C):C.kind==="wake"?this.renderWake(r,C):this.renderE2e(C):o`<p class="muted">${t.t("tests.result.none")}</p>`}
        </azd-card>`}renderDevice(e,t){let{i18n:r}=this.ctx,C=t.rows[0];if(!C)return o`<p class="muted">${r.t("tests.result.none")}</p>`;let a=Z3(this.ctx,C),V=le(this.ctx,C);return o`<p>${e7(this.ctx,C.answers)}</p>
            <p>
                ${r.t("tests.result.answered",{answered:C.answered,total:C.total})} ·
                ${r.t("tests.result.median",{value:H1(this.ctx,C.median_ms)})}
                ${a.text?o` · <span class="verdict ${a.cls}">${a.text}</span>`:M}
            </p>
            ${C.reason?o`<p class="line">${_9(this.ctx,C)}</p>`:M}
            ${V?o`<p class="line">${r.t("tests.result.hint",{text:V})}</p>`:M}
            ${C.query==="basic_read"?o`<p class="line">${r.t("tests.query.basic_read")}</p>`:M}
            <div class="buttons">
                ${D(this.ctx)==="write"&&e.state!=="running"&&e.state!=="waiting"?o`<button
                              class="btn secondary"
                              ?disabled=${this.busy}
                              @click=${()=>this.run("test/device/start",{instance_id:e.instance_id,ieee:C.ieee})}
                          >
                              ${r.t("tests.again")} ${V1(this.ctx,"test/device/start")}
                          </button>`:M}
                ${_(this.ctx,{view:"device",instanceId:e.instance_id,ieee:C.ieee},r.t("tests.open_device"),"btn secondary")}
            </div>`}renderNetwork(e){let{i18n:t}=this.ctx,C=Object.entries(e.no_answer_reasons).sort((L,s)=>s[1]-L[1])[0],a=Math.max(1,...e.rows.map(L=>L.median_ms??0)),V=e.rows.filter(L=>L.total>0&&L.answered===L.total).length,n=(L,s,d="")=>o`<div class="kpi">
                <div class="small muted">${L}</div>
                <div class="value">${s}</div>
                ${d?o`<div class="small muted">${d}</div>`:M}
            </div>`;return o`<div class="kpis">
                ${n(t.t("tests.kpi.answers"),`${e.answered}/${e.total}`)}
                ${n(t.t("tests.kpi.median"),H1(this.ctx,e.median_ms))}
                ${n(t.t("tests.kpi.slowest"),H1(this.ctx,e.slowest_ms))}
                ${n(t.t("tests.kpi.unanswered"),String(e.unanswered),C?`${I1(C[0].split("|")[0]??"",C[0].split("|")[1]??null)} · ${C[1]}`:"")}
            </div>
            <table class=${this.showAll?"all":""}>
                <thead>
                    <tr>
                        <th>${t.t("tests.col.router")}</th>
                        <th>${t.t("tests.col.queries",{count:e.queries})}</th>
                        <th>${t.t("tests.col.median")}</th>
                        <th>${t.t("tests.col.result")}</th>
                    </tr>
                </thead>
                <tbody>
                    ${e.rows.map(L=>{let s=Z3(this.ctx,L),d=L.total>0&&L.answered===L.total;return o`<tr class=${d?"fine":""}>
                            <td>
                                ${this.name(L.ieee)}
                                ${L.query==="basic_read"?o`<div class="small muted" title=${t.t("tests.query.basic_read")}>
                                              ${t.t("tests.query.basic_read_short")}
                                          </div>`:M}
                            </td>
                            <td class="wide">${e7(this.ctx,L.answers)}</td>
                            <td class="num">
                                ${H1(this.ctx,L.median_ms)}
                                ${L.median_ms!==null?o`<span
                                              class="medianbar"
                                              aria-hidden="true"
                                              style=${w1({width:`${Math.round(100*L.median_ms/a)}%`})}
                                          ></span>`:M}
                            </td>
                            <td class="wide">
                                ${L.answered}/${L.total}${L.reason?` ${_9(this.ctx,L)}`:""}
                                ${s.text?o`<div class="verdict small ${s.cls}">${s.text}</div>`:M}
                            </td>
                        </tr>`})}
                </tbody>
            </table>
            ${V?o`<button
                          class="btn secondary more"
                          aria-expanded=${this.showAll?"true":"false"}
                          @click=${()=>{this.showAll=!this.showAll,this.requestUpdate()}}
                      >
                          ${this.showAll?t.t("tests.network.fewer"):t.t("tests.network.all",{count:V,queries:e.queries})}
                      </button>`:M}`}renderWake(e,t){let{i18n:r}=this.ctx,C=t.device,a=Z3(this.ctx,C);return o`<ul class="list">
                ${(C.samples??[]).map((V,n)=>o`<li class="row">
                        <span class="grow">${r.t("tests.wake.sample",{n:n+1})}</span>
                        ${V.ok?o`<span class="chip ok">${H1(this.ctx,V.ms)}</span>`:o`<span class="chip bad">${I1(V.code??"timeout",V.status)}</span>`}
                        <span class="line"
                            >${r.t("tests.wake.sample_times",{wake:H1(this.ctx,V.wake_wait_ms),radio:H1(this.ctx,V.radio_wait_ms)})}</span
                        >
                    </li>`)}
            </ul>
            <p>
                ${r.t("tests.result.answered",{answered:t.answered,total:t.samples})} ·
                ${r.t("tests.result.median",{value:H1(this.ctx,C.median_ms)})}
                ${a.text?o` · <span class="verdict ${a.cls}">${a.text}</span>`:M}
            </p>
            <p class="line">${r.t("tests.wake.note")}</p>
            <div class="buttons">
                ${_(this.ctx,{view:"device",instanceId:e.instance_id,ieee:C.ieee},r.t("tests.open_device"),"btn secondary")}
            </div>`}renderE2e(e){let{i18n:t}=this.ctx,r=e.sections,C=(a,V,n="")=>o`<li class="row">
                <span class="grow">${t.t(`tests.e2e.${a}`)}</span>
                <span>${V===null?n||"–":H1(this.ctx,V)}</span>
            </li>`;return o`<p>
                ${e.ok?o`<span class="chip ok">${t.t("tests.e2e.ok")}</span>`:o`<span class="chip bad">${I1(e.answer.code??"timeout",e.answer.status)}</span>
                              ${a2(this.ctx,e.answer.code??"timeout",e.answer.status)}`}
                · ${this.name(e.ieee)}
            </p>
            <ul class="list">
                ${C("total",r.total_ms)} ${C("radio",r.radio_ms,t.t("tests.e2e.radio_missing"))}
                ${C("z2m_mqtt",r.z2m_mqtt_ms)} ${C("azd",r.azd_ms)}
            </ul>
            <p class="line">${t.t("tests.e2e.mqtt_note")}</p>`}renderRecent(e){let{i18n:t}=this.ctx;return o`<azd-card>
            <h2>${t.t("tests.recent")}</h2>
            ${e.recent.length?o`<ul class="list">
                          ${e.recent.map(r=>{let C=h5(r),a=C?.kind==="devices"?`${C.answered}/${C.total}`:C?.kind==="wake"?`${C.answered}/${C.samples}`:C?.kind==="e2e"?H1(this.ctx,C.sections.total_ms):"",V=r.state==="succeeded"?C?.kind==="devices"&&C.unanswered?"warn":"ok":r.state==="cancelled"?"unknown":"bad";return o`<li class="row">
                                  <span class="dot ${V}" aria-hidden="true"></span>
                                  <span class="grow"
                                      >${L1(t,r.type)} · ${this.scope(r)} · ${t.t(`tasks.state.${r.state}`)}${a?` · ${a}`:""}</span
                                  >
                                  ${_(this.ctx,{view:"tests",taskId:r.id},t.dateTime(r.finished_at??r.created_at))}
                              </li>`})}
                      </ul>`:o`<p class="muted">${t.t("tests.recent_none")}</p>`}
            <p>${_(this.ctx,{view:"tasks",tasksTab:"history"},t.t("tests.all_history"))}</p>
        </azd-card>`}renderMore(e,t){let{i18n:r}=this.ctx;if(D(this.ctx)!=="write"||e.replay)return M;let C=async()=>{let a=r.t("tests.routes.confirm_title");await W(this.ctx,{title:a,text:r.t("tests.routes.confirm_text"),confirm:r.t("tests.routes.button")})&&await this.call("network_map/scan",{instance_id:t,routes:!0},()=>{this.message={phase:"ok",text:r.t("tests.routes.started"),route:{view:"map"}}})};return o`<azd-card>
            <h2>${r.t("tests.more.title")}</h2>
            <div class="row">
                <div class="grow">
                    <strong>${r.t("tests.e2e.title")}</strong>
                    <div class="line">
                        ${e.e2e_target?r.t("tests.e2e.help",{device:this.name(e.e2e_target)}):r.t("tests.e2e.no_target")}
                    </div>
                </div>
                <button
                    class="btn secondary"
                    ?disabled=${this.busy||!e.e2e_target}
                    @click=${()=>this.run("test/e2e/start",{instance_id:t})}
                >
                    <azd-icon .path=${p5}></azd-icon>${r.t("tests.e2e.button")}
                    ${V1(this.ctx,"test/e2e/start")}
                </button>
            </div>
            <div class="row spaced">
                <div class="grow">
                    <strong>${r.t("tests.routes.title")}</strong>
                    <div class="line">${r.t("tests.routes.help")}</div>
                </div>
                <button class="btn secondary" ?disabled=${this.busy} @click=${C}>
                    ${r.t("tests.routes.button")} ${V1(this.ctx,"network_map/scan")}
                </button>
            </div>
        </azd-card>`}renderBackground(e){let{i18n:t}=this.ctx,r=e.background,C=D(this.ctx)==="write"&&!e.replay,a=r.paused?t.textOr(`tests.background.paused.${r.paused}`,r.paused):t.t("tests.background.checking"),V=r.last?t.t("tests.background.last",{device:this.name(r.last.ieee),time:t.dateTime(r.last.at),result:r.last.ok?H1(this.ctx,r.last.ms):I1(r.last.code??"timeout",r.last.status)}):"";return o`<azd-card>
            <h2>${t.t("tests.background.title")}</h2>
            <label class="switch">
                <input
                    type="checkbox"
                    .checked=${r.enabled}
                    ?disabled=${!C||this.busy}
                    @change=${n=>this.setBackground(n1(n))}
                />
                ${t.t("tests.background.switch")}
            </label>
            <p class="line">
                ${t.t("tests.background.state",{interval:t.withUnit(r.interval_s,"unit.s"),candidates:r.candidates??"–",checks:r.checks})}
                · ${a}
            </p>
            ${V?o`<p class="line">${V}</p>`:M}
            <p class="muted small">
                ${t.t("tests.background.explain")}
                ${t.t(r.persistent?"tests.background.kept":"tests.background.memory")}
            </p>
        </azd-card>`}async setBackground(e){await this.call("operations/settings/update",{background_checks:e?1:0},()=>this.ctx.store.query("test/status",{instance_id:this.instanceId()}).refresh())}async call(e,t,r){await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(e,t),await r()}catch(C){this.message={phase:"bad",text:T(this.ctx,C)}}})}renderFailures(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("test/failures",{instance_id:e,since:this.since})),C=r.data;return o`<azd-card>
            <h2>${t.t("tests.failures.title")}</h2>
            ${C?C.devices.length===0?o`<p class="muted">${t.t("tests.failures.none",{tasks:C.tasks})}</p>`:o`<ul class="list">
                            ${C.devices.map(a=>o`<li class="row">
                                    <span class="grow"
                                        >${_(this.ctx,{view:"device",instanceId:e,ieee:a.ieee},this.name(a.ieee))}</span
                                    >
                                    <span class="answers">
                                        ${a.codes.map(V=>o`<span class="chip bad" title=${a2(this.ctx,V.code,V.status)}
                                                    >${I1(V.code,V.status)} × ${V.count}</span
                                                >`)}
                                    </span>
                                </li>`)}
                        </ul>`:o`<p class="muted">${r.error?T(this.ctx,r.error):t.t("state.loading")}</p>`}
            <p class="muted small">${t.t("tests.failures.explain")}</p>
        </azd-card>`}};X2.properties={...h.properties,taskId:{type:String}},X2.styles=[g,R9,f0,v`
            .tiles {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 8px;
            }
            .tile {
                display: flex;
                flex-direction: column;
                gap: 4px;
                padding: 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
                background: none;
                color: var(--primary-text-color, #212121);
                font: inherit;
                text-align: left;
                cursor: pointer;
            }
            .tile[aria-pressed="true"] {
                border-color: var(--primary-color, #03a9f4);
                background: var(--sidebar-selected-background-color, rgba(3, 169, 244, 0.12));
            }
            .tile .small {
                color: var(--secondary-text-color, #616161);
            }
            .start {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
                align-items: center;
                margin-top: 12px;
            }
            .start select {
                min-height: 36px;
                min-width: 220px;
                max-width: 100%;
                font: inherit;
            }
            ul.list {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.list > li {
                padding: 12px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.list > li:last-child {
                border-bottom: none;
            }
            .row {
                display: flex;
                gap: 8px 16px;
                align-items: center;
                flex-wrap: wrap;
            }
            .row .grow {
                flex: 1;
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .kpis {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 8px;
                margin: 8px 0 12px;
            }
            .kpi {
                padding: 8px 12px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
            }
            .kpi .value {
                font-size: 1.3rem;
                font-weight: 500;
                font-variant-numeric: tabular-nums;
            }
            table {
                width: 100%;
                border-collapse: collapse;
            }
            th,
            td {
                text-align: left;
                padding: 8px 8px 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                vertical-align: top;
                overflow-wrap: anywhere;
            }
            th {
                white-space: nowrap;
                color: var(--secondary-text-color, #616161);
                font-weight: 500;
                font-size: 0.9rem;
            }
            td.num {
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .medianbar {
                display: block;
                height: 6px;
                margin-top: 4px;
                border-radius: 3px;
                background: var(--primary-color, #03a9f4);
                max-width: 100%;
            }
            button.more {
                display: none;
            }
            .row.spaced {
                margin-top: 12px;
            }
            label.switch {
                display: inline-flex;
                gap: 8px;
                align-items: center;
                min-height: 36px;
            }
            @media (max-width: 700px) {
                .kpis {
                    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
                }
                .tiles {
                    grid-template-columns: minmax(0, 1fr);
                }
                table:not(.all) tr.fine {
                    display: none;
                }
                button.more {
                    display: inline-flex;
                }
                thead {
                    display: none;
                }
                tr {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) auto;
                    border-bottom: 1px solid var(--divider-color, #e0e0e0);
                }
                td {
                    border-bottom: none;
                }
                td.wide {
                    grid-column: 1 / -1;
                }
            }
        `];var J2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.battery=!1;this.message=null}renderSafe(){let{i18n:e,store:t}=this.ctx;if(D(this.ctx)!=="write"||!this.instanceId)return M;let r=this.watch(t.query("test/status",{instance_id:this.instanceId})).data,C=this.battery?"wake_test":"device_test",a=this.battery?"test/wake/start":"test/device/start",V=r?.tasks.find(L=>L.type===C&&L.target.ieee===this.ieee)??null,n=V??this.lastTest(r,C);return o`<div class="box">
            <div class="row buttons flush">
                ${V?o`<span class="line">${e.t(this.battery?"tests.device.wake_running":"tests.device.running")}</span>`:this.renderStartButton(a)}
                ${V&&this.battery?o`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.cancelWake()}>
                              ${e.t("tests.device.wake_cancel")}
                          </button>`:M}
                ${n?_(this.ctx,{view:"tests",taskId:n.id},e.t("tests.device.details")):M}
            </div>
            ${V?M:this.renderLast(n)}
            ${$9(this.ctx,this.message?.phase==="ok"?null:this.message)}
        </div>`}lastTest(e,t){return e?.recent.find(r=>r.type===t&&r.target.ieee===this.ieee)??(e?.last[t]?.target.ieee===this.ieee?e.last[t]:null)??null}renderStartButton(e){let{i18n:t}=this.ctx;return o`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.start(e)}>
            <azd-icon .path=${this.battery?e3:d5}></azd-icon>${t.t(this.battery?"tests.device.wake_button":"tests.device.button")}
            ${V1(this.ctx,e)}
        </button>`}renderLast(e){let{i18n:t}=this.ctx,r=h5(e),C=r?.kind==="devices"?r.rows[0]:r?.kind==="wake"?r.device:null;if(!C)return M;let a=Z3(this.ctx,C);return o`<p class="line">
            ${t.t("tests.device.last",{time:t.dateTime(e?.finished_at??e?.created_at??0)})}
            ${e7(this.ctx,C.answers)}
            ${t.t("tests.result.answered",{answered:C.answered,total:C.total})}
            ${a.text?o` · <span class="verdict ${a.cls}">${a.text}</span>`:M}
        </p>`}async start(e){this.busy||(this.message=null,await this.whileBusy(async()=>{this.message=await T9(this.ctx,e,{instance_id:this.instanceId,ieee:this.ieee})}))}async cancelWake(){await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("test/wake/cancel",{instance_id:this.instanceId,ieee:this.ieee})}catch(e){this.message={phase:"bad",text:T(this.ctx,e)}}})}};J2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},battery:{type:Boolean}},J2.styles=[g,R9,v`
            .box {
                margin-top: 12px;
            }
            .buttons.flush {
                margin-top: 0;
            }
        `];function z9(){g4(),w("azd-confirm-dialog",v2),w("azd-trunc",b2),w("azd-rtt-chart",f2),w("azd-energy-chart",g2),w("azd-radio-card",G2),w("azd-router-card",K2),w("azd-routers",U2),w("azd-device-route",z2),w("azd-radio",W2),w("azd-map-canvas",x2),w("azd-network-map",N2),w("azd-metric-overview",L2),w("azd-metric-device",s2),w("azd-overview",P5),w("azd-system-status",Y2),w("azd-info",R5),w("azd-settings",j2),w("azd-device-picker",h2),w("azd-export",F2),w("azd-devices",D2),w("azd-device-actions",k2),w("azd-bridge-actions",Z2),w("azd-collector-install",S2),w("azd-device",w2),w("azd-diag-settings",Q2),w("azd-diagnosis-sheet",E2),w("azd-diagnosis-summary",B2),w("azd-coordinator",y2),w("azd-diagnosis",P2),w("azd-profile-editor",q2),w("azd-events",$5),w("azd-tasks",u2),w("azd-tests",X2),w("azd-device-test",J2),w("azd-log-view",I2),w("azd-app",A2)}var P9=new WeakMap;function E9(H,i){if(!H)return null;let e=P9.get(H);if(!e){e=new Map;for(let r of Object.values(H))for(let[C,a]of r.identifiers??[])C==="mqtt"&&a.startsWith("zigbee2mqtt_")&&e.set(a.slice(12).toLowerCase(),r.id);P9.set(H,e)}let t=e.get(i.toLowerCase());return t?`/config/devices/device/${encodeURIComponent(t)}`:null}function B9(H){if(!(H instanceof HTMLElement))return!1;if(H.style.paddingTop.includes("safe-area-inset-top"))return!0;let i=me(H);return i<=0?!1:(Number.parseFloat(getComputedStyle(H).paddingTop)||0)>=i-.5}function me(H){let i=document.createElement("div");i.style.cssText="position:absolute;visibility:hidden;padding-top:var(--safe-area-inset-top, 0px)",H.append(i);let e=Number.parseFloat(getComputedStyle(i).paddingTop)||0;return i.remove(),e}var E5=class extends E{constructor(){super(...arguments);this.narrow=!1;this.platform=null;this.padded=!1;this.language="";this.containerObserver=null}connectedCallback(){super.connectedCallback(),this.watchContainer(),this.setup()}watchContainer(){let e=this.parentElement;this.padded=B9(e),this.containerObserver?.disconnect(),!(!e||typeof MutationObserver>"u")&&(this.containerObserver=new MutationObserver(()=>{let t=B9(e);t!==this.padded&&(this.padded=t)}),this.containerObserver.observe(e,{attributes:!0,attributeFilter:["style","class"]}))}disconnectedCallback(){super.disconnectedCallback(),this.containerObserver?.disconnect(),this.containerObserver=null,this.platform?.client.close(),this.platform=null}willUpdate(e){if(e.has("hass")){this.setup();let t=this.currentLanguage();t!==this.language&&(this.language=t,this.renderRoot?.querySelector("azd-app")?.requestUpdate())}}currentLanguage(){return this.hass?.locale?.language||this.hass?.language||"en"}setup(){let e=this.hass;if(this.platform||!e||!this.isConnected)return;v4(!0);let t=this,r=new Y5(e.connection);this.language=this.currentLanguage(),this.platform={userKey:this.hass?.user?.id??"",client:r,basePath:`/${this.panel?.url_path??"azd"}`,get language(){return t.currentLanguage()},get canWrite(){return t.hass?.user?.is_admin===!0},get narrow(){return t.narrow},get hostVersion(){return t.hass?.config?.version},storage:k7(),announceLocation(C){window.dispatchEvent(new CustomEvent("location-changed",{detail:{replace:C}}))},deviceLink(C){return E9(t.hass?.devices,C)},toggleHostMenu(){t.dispatchEvent(new CustomEvent("hass-toggle-menu",{bubbles:!0,composed:!0}))}}}render(){return this.platform?o`<azd-app embedded ?inset=${!this.padded} .platform=${this.platform} .narrow=${this.narrow}></azd-app>`:M}};E5.properties={hass:{attribute:!1},narrow:{type:Boolean},route:{attribute:!1},panel:{attribute:!1},platform:{state:!0},padded:{type:Boolean,reflect:!0}},E5.styles=v`
        :host {
            display: block;
            height: 100vh;
            height: 100dvh;
        }
        :host([padded]) {
            --azd-host-inset: calc(var(--safe-area-inset-top, 0px) + var(--safe-area-inset-bottom, 0px));
            height: calc(100vh - var(--azd-host-inset));
            height: calc(100dvh - var(--azd-host-inset));
        }
    `;z9();w("azd-panel",E5);export{E5 as AzdPanel,B9 as containerPadded};
/*! Bundled license information:

@lit/reactive-element/css-tag.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

@lit/reactive-element/reactive-element.js:
lit-html/lit-html.js:
lit-element/lit-element.js:
lit-html/directive.js:
lit-html/directives/repeat.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/is-server.js:
  (**
   * @license
   * Copyright 2022 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)

lit-html/directive-helpers.js:
lit-html/directives/live.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   * SPDX-License-Identifier: BSD-3-Clause
   *)
*/

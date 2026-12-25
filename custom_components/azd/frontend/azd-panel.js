var _6=Object.create;var S7=Object.defineProperty;var $6=Object.getOwnPropertyDescriptor;var T6=Object.getOwnPropertyNames;var O6=Object.getPrototypeOf,R6=Object.prototype.hasOwnProperty;var y7=a=>C=>{var e=a[C];if(e)return e();throw new Error("Module not found in bundle: "+C)};var w7=(a,C)=>()=>{try{return C||a((C={exports:{}}).exports,C),C.exports}catch(e){throw C=0,e}};var z6=(a,C,e,t)=>{if(C&&typeof C=="object"||typeof C=="function")for(let r of T6(C))!R6.call(a,r)&&r!==e&&S7(a,r,{get:()=>C[r],enumerable:!(t=$6(C,r))||t.enumerable});return a};var k7=(a,C,e)=>(e=a!=null?_6(O6(a)):{},z6(C||!a||!a.__esModule?S7(e,"default",{value:a,enumerable:!0}):e,a));var Y7=w7((Cr,c8)=>{c8.exports={"action.back":"Zurück","action.cancel":"Abbrechen","action.close":"Schließen","action.dismiss":"Hinweis schließen","action.less":"weniger","action.menu":"Menü","action.more":"mehr","action.refresh":"Aktualisieren","action.reset":"Verwerfen","action.save":"Speichern","action.state.confirmed":"Bestätigt: Zigbee2MQTT hat die Aktion ausgeführt.","action.state.no_text":"ohne Begründung","action.state.pending":"Wartet: Das Gerät schläft vermutlich. Die Änderung kommt an, wenn es aufwacht. Eilt es, drück eine Taste am Gerät und versuch es nochmal.","action.state.rejected":"Abgelehnt von Zigbee2MQTT: {text}","action.state.running":"Läuft …","band.add_instance":"Verbinde zuerst Zigbee2MQTT: Einstellungen → Instanzen.","band.collector.bad":"Sammler liefert fehlerhafte Daten","band.collector.ok":"Sammler aktiv","band.collector.unknown":"Sammler noch nicht gemeldet","band.collector.warn":"Sammler schweigt","band.devices":"Geräte","band.headline.bad":"Verbindungsproblem","band.headline.ok":"Alles verbunden","band.headline.unknown":"Zustand noch unbekannt","band.headline.warn":"Nicht alle Daten kommen an","band.instances_connected":"Instanzen verbunden","band.mqtt.bad":"MQTT getrennt","band.mqtt.ok":"MQTT verbunden","band.mqtt.unknown":"MQTT-Zustand unbekannt","band.mqtt.warn":"MQTT eingeschränkt","band.no_instances":"Keine Instanz eingerichtet","band.offline":"offline","band.rating.critical":"Kritisch","band.rating.warning":"Warnung","band.rating.watch":"Beobachten","band.routers":"Router","band.sentence":"{mqtt} · {z2m} · {collector}","band.z2m.bad":"Zigbee2MQTT offline","band.z2m.ok":"Zigbee2MQTT online","band.z2m.unknown":"Zigbee2MQTT-Zustand unbekannt","band.z2m.warn":"Zigbee2MQTT eingeschränkt","banner.collector.link":"Anleitung zur Installation","banner.collector.settings":"Sammler in den Einstellungen","banner.collector.text":"ohne ihn fehlen die meisten Messwerte wie Antwortzeiten und Wege. Geräte verwalten geht trotzdem.","banner.collector.title":"Sammler nicht installiert","banner.collector_mismatch.title":"Sammler passt nicht zu AZD","banner.collector_update.text":"{installed} → {bundle}. Betrifft nur Zigbee2MQTT, nicht deine Geräte.","banner.collector_update.title":"Neuer Sammler verfügbar","banner.replay":"Replay – keine Live-Daten, Aktionen gesperrt.","bindings.col.cluster":"Cluster","bindings.col.source":"Quelle","bindings.col.target":"Ziel","bindings.endpoint":"Endpunkt {endpoint}","bindings.explain":"Aus dem Inventar von Zigbee2MQTT, ohne Funkabfrage. Ein Binding auf den Coordinator heißt: Das Gerät meldet an Zigbee2MQTT.","bindings.group":"Gruppe {name}","bindings.none":"Keine Bindings.","bindings.orphaned":"verwaist","bindings.to_z2m":"Zigbee2MQTT (Coordinator)","bridge.availability":"Verfügbarkeitsprüfung","bridge.channel":"Funkkanal","bridge.coordinator":"Coordinator","bridge.coordinator_value":"{type}, Revision {revision}","bridge.log_level":"Log-Level von Zigbee2MQTT","bridge.log_level.debug":"Debug","bridge.log_level.error":"Fehler","bridge.log_level.info":"Info","bridge.log_level.warning":"Warnung","bridge.log_level_apply":"Übernehmen","bridge.log_level_help":"Angezeigt wird, was Zigbee2MQTT bestätigt hat.","bridge.nav":"Geräteverwaltung","bridge.nav.devices":"{count} Geräte","bridge.nav.devices_offline":"{count} Geräte, {offline} offline","bridge.nav.groups":"{count} Gruppen","bridge.no_data":"Noch nichts von Zigbee2MQTT gehört.","bridge.permit_join":"Anlernen","bridge.permit_join.closed":"geschlossen","bridge.permit_join.open":"offen","bridge.restart":"Zigbee2MQTT neu starten","bridge.restart_required":"Zigbee2MQTT will neu gestartet werden.","bridge.restart_text":"Deine Zigbee-Geräte lassen sich kurz nicht schalten, bis Zigbee2MQTT „{name}“ wieder läuft.","bridge.restart_title":"Zigbee2MQTT neu starten?","bridge.title":"Zigbee2MQTT","bridge.version":"Version","capability.ash_errors":"ASH-Fehler","capability.confirm_time":"Bestätigungszeit","capability.coordinator_reset":"Coordinator-Neustart","capability.frames":"Empfangene Funkrahmen","capability.hops":"Letzter Hop und Radius","capability.join_parent":"Parent beim Beitritt","capability.management":"Verwaltung von Zigbee2MQTT","capability.ncp_errors":"NCP-Fehler","capability.network_status":"Netzwerkzustand","capability.read_requests":"Abfragekanal für Gerätetests","capability.table_requests":"Nachbartabellen für den Kartenscan","capability.reason.adapter":"Adapter {adapter}","capability.reason.adapter_no_stream":"Adapter {adapter} bietet keinen Z-Stack-Bytestrom","capability.reason.addon_found":"Zigbee2MQTT-Add-on {slug} ({state}) erkannt; der Energy Scan nutzt es, sobald du es in AZD wählst","capability.reason.attribute_output":"advanced.output ist „attribute“: keine Zustandsmeldung, deren Zeit messbar wäre","capability.reason.ember_ash":"Fehlerzähler der ASH-Schicht des Hosts","capability.reason.ember_confirm":"von ezspSendUnicast bis zu seinem messageSent","capability.reason.ember_frames":"EmberZNet-Rückmeldung eingehender Nachrichten (LQI und RSSI)","capability.reason.ember_join":"EmberZNet-Rückmeldung des Trust Centers beim Beitritt","capability.reason.ember_ncp":"schwere ASH-Fehler und EZSP-Neustartanforderungen","capability.reason.ember_network":"EmberZNet-Rückmeldung des Netzwerkzustands","capability.reason.ember_no_hops":"EmberZNet meldet keinen Last Hop und keinen Radius je Funkrahmen","capability.reason.ember_no_reset":"EmberZNet meldet keinen Neustart; Fehler der seriellen Verbindung zählen als ncp_errors","capability.reason.ember_no_unpi":"UNPI gibt es nur bei Z-Stack; EmberZNet meldet ash_errors","capability.reason.ember_only":"nur der EmberZNet-Adapter meldet das","capability.reason.ember_route":"EmberZNet-Rückmeldung der Route Records","capability.reason.ember_rssi":"EmberZNet lastHopRssi jedes Funkrahmens","capability.reason.ember_sent":"EmberZNet messageSent (SLStatus)","capability.reason.ember_stack":"EmberZNet-Rückmeldung des Stack-Zustands","capability.reason.ezsp_missing":"Ezsp von zigbee-herdsman hat kein {name}","capability.reason.firmware_hops":"die Firmware hängt Last Hop und Radius an","capability.reason.firmware_no_hops":"die Firmware hängt weder Last Hop noch Radius an","capability.reason.no_ash_counters":"die ASH-Schicht von zigbee-herdsman hat keine lesbaren Zähler","capability.reason.no_attempts":"nur der Z-Stack-Adapter meldet Sendeversuche","capability.reason.no_confirm":"nur der Z-Stack-Adapter meldet AF_DATA_CONFIRM (dataRequest nicht gefunden)","capability.reason.no_ezsp":"der EmberAdapter von zigbee-herdsman hat keine EZSP-Schicht","capability.reason.no_frame_source":"keine Quelle für empfangene Funkrahmen","capability.reason.no_frame_yet":"noch kein Funkrahmen empfangen","capability.reason.no_mqtt_event":"Zigbee2MQTT bietet kein MQTT-Nachrichtenereignis und keine Geräteliste","capability.reason.no_ncp_events":"EZSP- und ASH-Schicht von zigbee-herdsman senden keine Ereignisse","capability.reason.no_publish":"Zigbee2MQTT bietet kein Veröffentlichungsereignis und keine Gerätezuordnung","capability.reason.no_rssi":"der Coordinator meldet keinen RSSI je Funkrahmen","capability.reason.no_send_method":"die Sendemethode des Adapters wurde nicht gefunden","capability.reason.no_stream":"kein lesbarer Z-Stack-Bytestrom","capability.reason.no_supervisor":"kein Home Assistant Supervisor","capability.reason.no_z2m_addon":"kein Zigbee2MQTT-Add-on installiert","capability.reason.not_installed":"nicht eingerichtet","capability.reason.old_herdsman":"zigbee-herdsman bietet kein adapter.transport (vor 11.0.0)","capability.reason.read_on_request":"liest nur auf Anfrage von AZD die ZCL-Version (genBasic zclVersion)","capability.reason.report_to_state":"vom gemeldeten Funkrahmen bis zum veröffentlichten Gerätezustand","capability.reason.several_addons":"mehrere Zigbee2MQTT-Add-ons ({slugs}); die Zuordnung zu Instanzen kommt später","capability.reason.some_hops":"nur manche Funkrahmen tragen Last Hop und Radius","capability.reason.supervisor_not_ready":"Supervisor-Daten noch nicht bereit","capability.reason.unpi_dropped":"verworfene UNPI-Rahmen","capability.reason.z2m_messages":"Gerätemeldungen von Zigbee2MQTT (nur LQI)","capability.reason.zcl_sequence":"ZCL-Transaktionsnummern empfangener Funkrahmen","capability.reason.zs_needs_zstack":"nur ein Z-Stack-Coordinator kann gefragt werden","capability.reason.zs_no":"der Coordinator meldet kein MT_CAP_ZS","capability.reason.zs_table_retry":"die Gerätetabelle des Coordinators ist gerade nicht lesbar; AZD versucht es später nochmal","capability.reason.zs_table_rssi":"nur der letzte Funkrahmen je Gerät, aus der Gerätetabelle des Coordinators (ZeroStack, regelmäßig gelesen)","capability.reason.zs_unchecked":"noch nicht geprüft; die Prüfung startest du unter Einstellungen → System","capability.reason.zs_yes":"der Coordinator meldet MT_CAP_ZS","capability.reason.zstack_attempts":"Z-Stack-Sendeversuche","capability.reason.zstack_confirm":"Z-Stack AF_DATA_CONFIRM","capability.reason.zstack_join":"Z-Stack ZDO_TC_DEV_IND","capability.reason.zstack_reset":"Z-Stack SYS_RESET_IND","capability.reason.zstack_route":"Z-Stack-Meldungen der Quellrouten","capability.reason.zstack_stream":"Z-Stack-Bytestrom","capability.retries":"Wiederholungen","capability.round_trips":"Antwortzeiten","capability.route_records":"Route Records","capability.rssi":"Signalstärke (RSSI)","capability.send_status":"Sendestatus","capability.sequence":"Transaktionsnummern","capability.stack_status":"Stack-Zustand","capability.transport_errors":"Übertragungsfehler","capability.z2m_processing":"Verarbeitung in Zigbee2MQTT","capability.zerostack":"ZeroStack-Erweiterungen","caps.group.available":"Verfügbar","caps.group.missing":"Nicht verfügbar","caps.group.other_adapter":"Nur mit einem anderen Adapter (z. B. EmberZNet)","caps.group.partial":"Eingeschränkt oder noch unklar","caps.none":"Noch keine Fähigkeiten gemeldet.","caps.event_state.unknown":"gerade nicht verfügbar","caps.state.available":"verfügbar","caps.state.limited":"eingeschränkt","caps.state.other_adapter":"anderer Adapter","caps.state.unknown":"unbekannt","caps.state.unsupported":"nicht unterstützt","caps.title":"Fähigkeiten","chart.answers":"{n} Antworten","chart.col.answers":"Antworten","chart.col.state":"Zustand","chart.col.time":"Zeitabschnitt","chart.col.unanswered":"Ohne Antwort","chart.describe.keys":"Mit den Pfeiltasten gehst du die Zeitabschnitte durch","chart.describe.marks":"{outages} Abschnitte mit Ausfall, {gaps} nicht aufgezeichnet","chart.legend.few":"weniger als {min} Werte","chart.legend.gap":"Lücke: keine Werte","chart.legend.not_recorded":"nicht aufgezeichnet","chart.legend.outage":"Ausfall (keine Antwort)","chart.legend.marker":"Firmware gewechselt","chart.marker.at":"{label} am {time}","chart.marker.firmware":"Firmware gewechselt: {from} → {to}","chart.median":"Median","chart.note":"Ein Punkt = {width}. Gemessen vom Sammler.","chart.p95":"p95","chart.state.insufficient_data":"Zu wenig Werte ({n} von mindestens {min})","chart.state.no_data":"Keine Anfrage","chart.state.no_rtt":"Keine Antwortzeit gemessen","chart.state.not_recorded":"Nicht aufgezeichnet","chart.state.ok":"Werte da","chart.state.outage":"Ausfall: keine von {count} Anfragen beantwortet","chart.table":"Werte als Tabelle","chart.title":"Antwortzeiten","chart.unanswered":"{count} von {attempts} Anfragen ohne Antwort","chart.zoom_hint":"Zum Vergrößern einen Bereich mit der Maus aufziehen, Doppelklick setzt zurück.","chart.zoom_reset":"Zoom zurücksetzen","chart.zoomed":"Ausschnitt {from} – {to}","collector.batches_accepted":"Angenommene Pakete","collector.batches_bad_time":"Pakete mit unplausibler Zeit","collector.batches_late":"Verspätete Pakete","collector.batches_lost":"Verlorene Pakete","collector.batches_rejected":"Abgelehnte Pakete","collector.collector_dropped_events":"Vom Sammler verworfene Ereignisse","collector.events_accepted":"Angenommene Ereignisse","collector.events_bad_time":"Ereignisse mit unplausibler Zeit","collector.events_invalid":"Ungültige Ereignisse","collector.events_unknown_type":"Ereignisse unbekannter Art","collector.events_unresolved_device":"Ereignisse ohne bekanntes Gerät","collector.internal_errors":"Interne Verarbeitungsfehler","collector.last_rejection":"Letzter Ablehnungsgrund","collector.no_problems":"Nichts verworfen, nichts zweifelhaft.","collector.observations_created":"Erzeugte Messwerte","collector.title":"Datenerfassung","collector_install.blocked.bundle_missing":"Diese AZD-Installation bringt keinen Sammler mit.","collector_install.blocked.external_js_disabled":"Zigbee2MQTT lässt keine externen Erweiterungen zu (advanced.enable_external_js: false). Ändere das in Zigbee2MQTT und starte es neu, oder installiere den Sammler von Hand.","collector_install.blocked.no_connection":"Keine MQTT-Verbindung; installieren geht erst wieder, wenn sie steht.","collector_install.blocked.other":"Installieren aus AZD geht gerade nicht.","collector_install.blocked.z2m_offline":"Zigbee2MQTT ist offline; installieren geht erst wieder, wenn es online ist.","collector_install.blocked.z2m_too_old":"Zigbee2MQTT {version} ist zu alt; der Sammler braucht Zigbee2MQTT 2.x.","collector_install.blocked.z2m_unknown":"Zigbee2MQTT hat sich noch nicht gemeldet; installieren geht erst danach.","collector_install.checksum":"Prüfsumme","collector_install.checksum_differs":"weicht vom mitgelieferten Sammler ab","collector_install.checksum_equal":"gleich dem mitgelieferten Sammler","collector_install.dialog.code":"Übertragen wird nur der Code, der mit AZD kommt (SHA-256 {sha}…).","collector_install.dialog.downgrade":"Ich will die installierte neuere Version {from} durch die ältere {version} ersetzen.","collector_install.dialog.downgrade_needed":"Bestätige das Herunterstufen ausdrücklich.","collector_install.dialog.effect":"Der Sammler hört nur mit. Er sendet von sich aus nichts an deine Geräte; nur bei Tests, die du startest, fragt er die ZCL-Version ab.","collector_install.dialog.install_text":"Installiert den Sammler {version} als Erweiterung in Zigbee2MQTT „{name}“, ohne Neustart.","collector_install.dialog.install_title":"Sammler installieren?","collector_install.dialog.modified_lost":"Der installierte Sammler wurde von Hand geändert; diese Änderungen gehen verloren.","collector_install.dialog.other_copies":"Ein zweiter Sammler ({names}) bleibt installiert und läuft womöglich statt des neuen. Lösch ihn vorher in Zigbee2MQTT.","collector_install.dialog.remove_text":"Entfernt den Sammler aus Zigbee2MQTT „{name}“. Danach fehlen die meisten Messwerte; Geräte verwalten geht weiter.","collector_install.dialog.remove_title":"Sammler entfernen?","collector_install.dialog.replace_needed":"Bestätige das Ersetzen ausdrücklich.","collector_install.dialog.replace_unknown":"Ich will die installierte Version {from} durch {version} ersetzen, obwohl sie neuer sein könnte.","collector_install.dialog.undo":"Entfernen kannst du ihn jederzeit hier oder in Zigbee2MQTT unter „Erweiterungen“.","collector_install.dialog.update_text":"Ersetzt in Zigbee2MQTT „{name}“ den Sammler {from} durch {version}, ohne Neustart.","collector_install.dialog.update_title":"Sammler aktualisieren?","collector_install.downgrade":"Ältere Version {version} installieren","collector_install.failed.code_mismatch":"Fehlgeschlagen: Der Code in Zigbee2MQTT weicht vom mitgelieferten Sammler ab.","collector_install.failed.not_sent":"Fehlgeschlagen: nicht gesendet ({text}).","collector_install.failed.other":"Fehlgeschlagen.","collector_install.failed.z2m_rejected":"Fehlgeschlagen: Zigbee2MQTT meldet „{text}“.","collector_install.install":"Sammler installieren","collector_install.installed":"Installierte Version","collector_install.doc_file":"SAMMLER_INSTALLATION.de.md","collector_install.manual":"Installation von Hand","collector_install.no_bundle":"nicht enthalten","collector_install.no_report":"noch keine Meldung","collector_install.not_installed":"nicht installiert","collector_install.other_copies":"Es gibt noch einen zweiten Sammler ({names}). Lösch ihn in Zigbee2MQTT unter „Erweiterungen“, sonst läuft womöglich der alte.","collector_install.phase.confirmed":"Bestätigt: Sammler {version} ist installiert, unverändert, und hat sich gemeldet.","collector_install.phase.removed":"Bestätigt: Sammler aus Zigbee2MQTT entfernt.","collector_install.phase.sending":"Läuft: Zigbee2MQTT speichert und lädt den Sammler …","collector_install.phase.verifying":"Läuft: Zigbee2MQTT hat zugestimmt, warte auf die erste Meldung des Sammlers {version} …","collector_install.phase.verifying_remove":"Läuft: Zigbee2MQTT hat zugestimmt, warte auf die neue Liste der Erweiterungen …","collector_install.reinstall":"{version} neu installieren","collector_install.remove":"Sammler entfernen","collector_install.running":"Gemeldete Version","collector_install.sha":"SHA-256 {sha}…","collector_install.shipped":"Mitgelieferte Version","collector_install.state":"Zustand","collector_install.state.bundle_missing":"kein Sammler mitgeliefert","collector_install.state.current":"aktuell","collector_install.state.modified":"weicht vom mitgelieferten Sammler ab","collector_install.state.newer_installed":"neuere Version installiert","collector_install.state.not_installed":"nicht installiert","collector_install.state.unknown":"unbekannt","collector_install.state.unknown_version":"Version nicht erkennbar","collector_install.state.update_available":"Aktualisierung verfügbar","collector_install.timeout.collector_silent":"Zeitüberschreitung: Zigbee2MQTT hat den Sammler gespeichert, aber er hat sich nicht mit Version {version} gemeldet. Den Grund findest du im Log von Zigbee2MQTT.","collector_install.timeout.no_extension_list":"Zeitüberschreitung: Zigbee2MQTT hat keine Liste der Erweiterungen geschickt; ob die Änderung angekommen ist, ist unklar.","collector_install.timeout.not_listed":"Zeitüberschreitung: Zigbee2MQTT hat zugestimmt, listet den Sammler aber nicht bei den Erweiterungen. Den Grund findest du im Log von Zigbee2MQTT.","collector_install.timeout.other":"Zeitüberschreitung.","collector_install.timeout.still_listed":"Zeitüberschreitung: Zigbee2MQTT hat zugestimmt, listet den Sammler aber weiter bei den Erweiterungen.","collector_install.timeout.z2m_no_answer":"Zeitüberschreitung: Zigbee2MQTT hat nicht geantwortet. Oft sind externe Erweiterungen abgeschaltet (advanced.enable_external_js).","collector_install.title":"Sammler in Zigbee2MQTT","collector_install.unknown":"unbekannt (Zigbee2MQTT meldet keine Erweiterungen)","collector_install.update":"Auf {version} aktualisieren","collector_install.update_short":"Aktualisieren","collector_install.version_unknown":"nicht erkennbar","coord.channel":"Kanal","coord.check.at":"Geprüft {time}","coord.check.confirm.text":"Zigbee2MQTT fragt den Coordinator nach seiner Routertabelle. Das dauert etwa 45 s und belegt so lange den Funk; geändert wird nichts.","coord.check.confirm.title":"Fehlende Router prüfen?","coord.check.healthy":"Alle Router sind in der Tabelle des Coordinators.","coord.check.help":"Vergleicht die bekannten Router mit der Tabelle des Coordinators. Ein fehlender Router kann über Nachbarn trotzdem erreichbar sein. Dauert etwa 45 s.","coord.check.missing":"Fehlen in der Tabelle des Coordinators: {count}","coord.check.never":"Noch nicht geprüft.","coord.check.progress":"Läuft: {done} von etwa {total} s","coord.check.read_failed":"Ließ sich nicht lesen.","coord.check.start":"Erneut prüfen","coord.check.timeout":"Der Coordinator hat nicht rechtzeitig geantwortet.","coord.check.title":"Fehlende Router laut Coordinator","coord.check.unavailable":"Abgebrochen: Zigbee2MQTT war zwischendurch nicht erreichbar.","coord.check.waiting":"Wartet auf den Funk …","coord.check_now":"Jetzt prüfen","coord.checking":"Wird geprüft …","coord.connection.serial":"seriell","coord.connection.tcp":"TCP","coord.extended_pan_id":"Extended PAN ID","coord.firmware":"Firmware","coord.flags":"Hinweise fürs ganze Netz","coord.flags.none":"Keine Hinweise fürs ganze Netz.","coord.flags.values":"Verarbeitung in Zigbee2MQTT p95 {z2m} · Verzögerung der Ereignisschleife p99 {lag} (geschätzt) · MQTT-Laufzeit p95 {mqtt} (geschätzt)","coord.health.help":"Nur mit Schreibrecht sichtbar. „Veraltet“ heißt: Zigbee2MQTT hat das länger nicht aktualisiert.","coord.health.load":"Last","coord.health.memory":"Speicher","coord.health.mqtt":"MQTT","coord.health.none":"Zigbee2MQTT hat noch keinen Zustand (bridge/health) gesendet.","coord.health.queued":"{count} in der Warteschlange","coord.health.received":"Empfangen","coord.health.stale":"veraltet","coord.health.title":"Zustand von Zigbee2MQTT","coord.health.uptime":"Laufzeit","coord.health_check":"Erreichbarkeit von Zigbee2MQTT","coord.health_check.help":"„Jetzt prüfen“ fragt, ob Zigbee2MQTT antwortet. Ohne Antwort in der Frist gilt es als nicht erreichbar. Geändert wird nichts.","coord.health_check.reachable":"Antwortet ({ms})","coord.health_check.unreachable":"Keine Antwort in {seconds} s: nicht erreichbar","coord.host.binary.connectivity.off":"getrennt","coord.host.binary.connectivity.on":"verbunden","coord.host.binary.off":"aus","coord.host.binary.on":"an","coord.host.help":"Diagnosewerte aus den zugeordneten Home-Assistant-Entitäten, nur zum Ansehen. Schalter gibt es hier nie.","coord.host.no_value":"nicht verfügbar","coord.host.not_configured":"Optional: Hat dein Coordinator eine eigene Home-Assistant-Integration (etwa ein Netzwerk-Coordinator mit Temperatur, Laufzeit oder Firmware als Entitäten), kann AZD diese Werte hier zeigen. Dazu in Home Assistant unter Einstellungen → Geräte & Dienste → Advanced Zigbee Diagnostics beim Eintrag auf das Zahnrad (Konfigurieren) → Allgemein → „Coordinator-Gerät“ das Gerät wählen; AZD schlägt dann die passenden Entitäten vor. Ohne eigene Integration gibt es hier nichts zu tun.","coord.host.origin":"aus {name}","coord.host.role.board_temperature":"Board-Temperatur","coord.host.role.connection_mode":"Verbindungsmodus","coord.host.role.firmware":"Firmware","coord.host.role.firmware_update":"Firmware-Update","coord.host.role.uptime":"Laufzeit","coord.host.title":"Coordinator-Board (Home Assistant)","coord.host.unavailable":"Die zugeordneten Entitäten ließen sich nicht lesen.","coord.host.up_to_date":"aktuell ({installed})","coord.host.update_available":"Update verfügbar: {installed} → {latest}","coord.ieee":"IEEE-Adresse","coord.incident.devices":"{count} Gerät(e) betroffen","coord.incident.since":"seit {time}","coord.incidents":"Aktuelle Störung","coord.incidents.help":"Solange die Infrastruktur gestört ist, werden Geräte nicht schlechter bewertet; es gibt ein Ereignis statt vieler.","coord.mode":"Betriebsmodus","coord.no_info":"bridge/info noch nicht empfangen","coord.pan_id":"PAN ID","coord.path.help":"Typische und schlechteste Dauer je Abschnitt in den letzten {minutes} min (p50 und p95).","coord.path.title":"Weg von Funk bis Home Assistant","coord.provenance.estimated":"geschätzt","coord.provenance.measured":"gemessen","coord.provenance.not_measured":"nicht gemessen","coord.reason.capture_disturbed":"keine Daten","coord.reason.coordinator_unresponsive":"Sendungen schlagen fehl","coord.reason.no_frames":"noch kein Funkverkehr beobachtet","coord.reason.z2m_offline":"Zigbee2MQTT offline","coord.received":"bridge/info empfangen {time}","coord.segment.azd":"AZD","coord.segment.coordinator_queue":"Warteschlange Coordinator","coord.segment.ha":"Home Assistant","coord.segment.mqtt":"MQTT","coord.segment.radio":"Funk","coord.segment.reason.mqtt_disconnected":"MQTT getrennt","coord.segment.reason.z2m_offline":"Zigbee2MQTT offline","coord.segment.state.disturbed":"gestört","coord.segment.state.no_data":"keine Messwerte","coord.segment.state.not_measured":"wird nicht gemessen","coord.segment.state.ok":"in Ordnung","coord.segment.values":"{p50} typisch · {p95} schlechteste","coord.segment.z2m":"Zigbee2MQTT","coord.state.ok":"Funkverkehr aktiv","coord.state.unknown":"Unbekannt","coord.state.unresponsive":"Reagiert nicht","coord.stop.flags":"{count} Hinweis(e) zum ganzen Netz","coord.stop.ok":"Alles in Ordnung","coord.stop.unknown":"Noch keine Eigendiagnose","coord.title":"Coordinator und Netz","coord.type":"Typ","coord.unknown":"unbekannt","coord.versions":"Versionen","coord.versions.value":"Zigbee2MQTT {z2m} · herdsman {herdsman}","coord.zerostack":"ZeroStack","coord.zerostack.confirmed":"bestätigt","coord.zerostack.none":"nicht erkannt","coord.zerostack.not_zerostack":"kein ZeroStack (geprüft)","coord.zerostack.suspected":"vermutet","device.addresses.none":"Der Sammler hat keine Adresswechsel gesehen.","device.addresses.open":"seit {from}","device.addresses.range":"{from} bis {to}","device.addresses.title":"Netzwerkadressen","device.availability.offline":"Offline","device.availability.online":"Online","device.availability.unknown":"Unbekannt","device.back_to_list":"Zur Geräteliste","device.bindings.controlled_by":"Gesteuert von","device.bindings.controls":"Steuert","device.bindings.explain":"Nur zum Ansehen; Bindings ändern kommt später.","device.bindings.none":"Keine.","device.bindings.reports_to_z2m":"Meldet an Zigbee2MQTT","device.bindings.title":"Bindings, Reporting und Endpunkte","device.chip.area":"Bereich: {value}","device.chip.battery_low":"Batterie schwach","device.chip.disabled":"In Zigbee2MQTT deaktiviert","device.chip.not_in_inventory":"Nicht im Zigbee2MQTT-Inventar","device.chip.power":"Strom: {value}","device.chip.unsupported":"Nicht unterstützt","device.coordinator_hint":"Den Coordinator findest du in der Diagnose unter „Coordinator bis HA“.","device.coordinator_link":"Zu „Coordinator bis HA“","device.details.title":"Gerätedetails","device.endpoints.input":"Eingang","device.endpoints.output":"Ausgang","device.endpoints.title":"Endpunkte und Cluster","device.field.area":"Bereich","device.field.description":"Beschreibung","device.field.disabled":"Deaktiviert","device.field.firmware":"Firmware","device.field.ieee":"IEEE-Adresse","device.field.interview_state":"Interview","device.field.manufacturer":"Hersteller (Gerät)","device.field.model":"Modell","device.field.model_id":"Modellkennung","device.field.name":"Name","device.field.nwk":"Netzwerkadresse","device.field.power_source":"Stromquelle","device.field.supported":"Unterstützt","device.field.type":"Gerätetyp","device.field.vendor":"Hersteller","device.groups.none":"In keiner Gruppe.","device.groups.title":"Gruppen","device.interview.FAILED":"fehlgeschlagen","device.interview.IN_PROGRESS":"läuft","device.interview.PENDING":"ausstehend","device.interview.SUCCESSFUL":"erfolgreich","device.last_seen_title":"{time} · Quelle: {source}","device.last_seen_title_unknown":"{time} · Quelle unbekannt","device.not_found":"Dieses Gerät kennt AZD nicht.","device.nwk_value":"{hex} ({dec})","device.offline_notice":"Laut Zigbee2MQTT offline","device.power.battery":"Batterie","device.power.dc":"Gleichstrom","device.power.emergency":"Netzstrom mit Notstrom","device.power.mains":"Netzstrom","device.power.mains3":"Netzstrom (3 Phasen)","device.power.unknown":"unbekannt","device.reportings.attribute":"Attribut","device.reportings.change":"Änderung","device.reportings.max":"Höchstens alle","device.reportings.min":"Frühestens nach","device.reportings.raw":"{value} (Rohwert)","device.reportings.title":"Reporting-Konfiguration","device.since":"seit {time}","device.status.critical":"Kritisch","device.status.hint":"Hinweis","device.status.jump":"Warum?","device.status.warning":"Warnung","device.status.watch":"Beobachten","device.tab.diagnosis":"Diagnose","device.tab.manage":"Verwaltung","device.tab.history":"Verlauf","device.tabs":"Bereiche des Geräts","device.type.Coordinator":"Coordinator","device.type.EndDevice":"Endgerät","device.type.Router":"Router","device.unnamed":"Ohne Namen ({ieee})","devices.col.area":"Bereich","devices.col.availability":"Verfügbarkeit","devices.col.diagnosis":"Diagnose","devices.col.instance":"Instanz","devices.col.last_seen":"Zuletzt gesehen","devices.col.linkquality":"Signal (LQI)","devices.col.name":"Name","devices.col.type":"Typ","devices.columns":"Spalten","devices.columns_legend":"Weitere Spalten der Geräteliste","devices.count":"{shown} von {total} Geräten","devices.filter.area":"Bereich filtern","devices.filter.area_all":"Alle Bereiche","devices.filter.area_none":"Ohne Bereich","devices.filter.availability":"Verfügbarkeit filtern","devices.filter.availability_all":"Alle Zustände","devices.filter.diagnosis":"Diagnose filtern","devices.filter.diagnosis_all":"Jede Bewertung","devices.filter.origin":"Herkunft filtern","devices.filter.origin_all":"Alle Herkünfte","devices.filter.origin_z2m":"Nur aus Zigbee2MQTT","devices.filter.origin_other":"Nur außerhalb von Zigbee2MQTT","devices.filter.sort":"Sortierung","devices.filter.type":"Typ filtern","devices.filter.type_all":"Alle Typen","devices.no_instances":"Keine Instanz eingerichtet.","devices.no_match":"Kein Gerät passt zu Suche und Filtern.","devices.none":"Noch keine Geräte bekannt.","devices.outside":"Nicht in Zigbee2MQTT","devices.outside_since":"neue Adresse {time}","devices.outside_title":"Zigbee2MQTT kennt dieses Gerät nicht. Der Sammler hat es gesehen, als es sich am Netz an- oder neu angemeldet hat.","devices.outside_note":"{count} Geräte kennt Zigbee2MQTT nicht. Der Sammler hat sie gesehen, als sie sich am Netz an- oder neu angemeldet haben. Meist sind das entfernte Geräte, die noch den Netzschlüssel haben und es weiter versuchen; Zurücksetzen oder Batterie entfernen beendet das.","devices.outside_note_one":"1 Gerät kennt Zigbee2MQTT nicht. Der Sammler hat es gesehen, als es sich am Netz an- oder neu angemeldet hat. Meist ist das ein entferntes Gerät, das noch den Netzschlüssel hat und es weiter versucht; Zurücksetzen oder Batterie entfernen beendet das.","devices.reset_filters":"Suche und Filter zurücksetzen","devices.search":"Suche nach Name, Modell, Hersteller","devices.search_clear":"Suche leeren","devices.sort_asc":"Aufsteigend sortiert, umkehren","devices.sort_asc_short":"Aufsteigend ↑","devices.sort_by":"Sortieren: {field}","devices.sort_desc":"Absteigend sortiert, umkehren","devices.sort_desc_short":"Absteigend ↓","devices.tab.bindings":"Bindings","devices.tab.groups":"Gruppen","devices.tab.list":"Geräte","devices.tabs":"Geräteansichten","diag.aspect.answers":"Antworten","diag.aspect.held_back":"Verzögerung in Zigbee2MQTT","diag.aspect.losing_reports":"Verlorene Meldungen","diag.aspect.missing_reports":"Ausbleibende Meldungen","diag.aspect.signal":"Signal","diag.assign.category_buttons":"es Tasten hat","diag.assign.category_climate":"es Temperatur oder Feuchte misst","diag.assign.category_heating":"es heizt (Thermostat)","diag.assign.category_lighting":"es eine Lampe ist","diag.assign.category_motion":"es Bewegung meldet","diag.assign.category_open_close":"es Öffnen und Schließen meldet","diag.assign.category_switched_metering":"es schaltet und Strom misst","diag.assign.coordinator":"es der Coordinator ist","diag.assign.dedicated_router":"es ein reiner Router ist","diag.assign.end_device_battery":"es ein Batterie-Endgerät ist","diag.assign.end_device_mains":"es ein Endgerät mit Netzstrom ist","diag.assign.mains_type_unknown":"es Netzstrom hat, der Typ aber unbekannt ist","diag.assign.no_inventory":"Zigbee2MQTT das Gerät nicht kennt","diag.assign.power_source_unknown":"die Stromquelle unbekannt ist","diag.assign.router_unclassified":"es ein Router ohne eindeutige Kategorie ist","diag.before_restart":"vor dem Neustart","diag.before_restart.count":"{count} mit Bewertung von vor dem Neustart","diag.before_restart.text":"Stand vor dem Neustart {time} ({cause}). Neue Bewertung folgt, sobald genug Daten da sind.","diag.category.critical":"Kritisch","diag.category.insufficient":"Zu wenig Daten","diag.category.ok":"Unauffällig","diag.category.warning":"Warnung","diag.category.watch":"Beobachten","diag.code.address_changes":"Adresse gewechselt","diag.code.behind_weak_relay":"Hinter schwachem Relais","diag.code.dup_repeats":"Doppelte Meldungen","diag.code.failing":"Antwortet nicht","diag.code.far":"Weiter Weg","diag.code.held_back":"Zigbee2MQTT verzögert","diag.code.insufficient_data":"Zu wenig Messwerte","diag.code.losing_reports":"Verliert Meldungen","diag.code.low_availability":"Selten erreichbar","diag.code.missing_reports":"Meldet sich nicht","diag.code.offline":"Offline","diag.code.pairing_failed":"Kopplung gescheitert","diag.code.path_varies":"Kein fester Weg","diag.code.rejoins":"Neu beigetreten","diag.code.route_flapping":"Route pendelt","diag.code.route_search":"Routensuche","diag.code.route_unstable":"Route wechselt häufig","diag.code.settling":"Zu wenig Daten seit Neustart","diag.code.silent_router":"Stiller Router","diag.code.slow":"Antwortet langsam","diag.code.slow_route":"Langsames Relais auf dem Weg","diag.code.unreliable":"Unzuverlässig","diag.code.watch":"Manchmal verzögert","diag.code.weak_signal":"Schwaches Signal","diag.count":"{shown} von {total} Geräten","diag.coupled":"Folgt der Grenze „{field}“.","diag.device_more":"Details und Grenzwerte","diag.device_title":"Diagnose","diag.editor.assign":"Zuweisen","diag.editor.assign_device":"Gerät diesem Profil zuweisen","diag.editor.assign_failed":"Zuweisung fehlgeschlagen","diag.editor.devices":"Geräte: {count}","diag.editor.global":"Globale Werte","diag.editor.global_help":"Gelten für alle Instanzen, solange Instanz, Profil oder Gerät nichts anderes festlegen.","diag.editor.instance":"Werte dieser Instanz","diag.editor.instance_help":"Gelten für alle Geräte dieser Instanz, solange Profil oder Gerät nichts anderes festlegen.","diag.editor.level":"Bearbeiten","diag.editor.more_devices":"und {count} weitere","diag.error_class.busy":"Coordinator ausgelastet","diag.error_class.coordinator_timeout":"Zeitüberschreitung im Coordinator","diag.error_class.expired":"abgelaufen (schlafendes Gerät)","diag.error_class.no_ack":"keine Bestätigung","diag.error_class.no_route":"keine Route","diag.error_class.other":"sonstiger Fehler","diag.error_help":"Meist: {classes}.","diag.excluded":"Ausgeblendet (Messwerte bleiben sichtbar): {codes}","diag.hints_row":"Außerdem: {list}","diag.exclusions.inherit":"Wie die Ebene darüber","diag.exclusions.inherited":"Übernommen: {list} ({source}).","diag.exclusions.note":"Ausblenden entfernt nur die Warnung, die Messwerte bleiben sichtbar.","diag.exclusions.own":"Eigene Auswahl (auch leer zählt als eigene).","diag.fgroup.availability":"Verfügbarkeit","diag.fgroup.checks":"Prüfungen","diag.fgroup.exclusions":"Ausgeblendete Warnungen","diag.fgroup.hops":"Hops","diag.fgroup.loss":"Ohne Antwort und verloren","diag.fgroup.rejoins":"Netzbeitritte","diag.fgroup.report_interval":"Meldeintervall","diag.fgroup.response_time":"Antwortzeit","diag.fgroup.retries":"Wiederholungen","diag.fgroup.routing":"Routing","diag.fgroup.samples":"Mindestmenge","diag.fgroup.signal":"Signal","diag.field.availability_check":"Verfügbarkeit von Zigbee2MQTT berücksichtigen","diag.field.background":"Hintergrundprüfungen","diag.field.failed_pct":"Unzuverlässig ab ohne Antwort","diag.field.failing_pct":"Antwortet nicht ab ohne Antwort","diag.field.link_retry_pct":"Coordinator-Wiederholungen ab","diag.field.lost_pct":"Verlorene Meldungen ab","diag.field.max_hops":"Weiter Weg ab Hops","diag.field.min_availability_pct":"Mindestens erreichbar","diag.field.min_lqi":"Schwaches Signal unter LQI","diag.field.min_rssi":"Schwaches Signal bis RSSI","diag.field.min_samples":"Mindestzahl Messwerte","diag.field.rejoins":"Netzbeitritte ab","diag.field.report_interval_min":"Erwartetes Meldeintervall","diag.field.response_ms":"Antwortgrenze Median","diag.field.response_p95_ms":"Antwortgrenze p95","diag.field.retry_pct":"Wiederholungen ab","diag.field.route_changes":"Routenwechsel ab","diag.field.watch_ms":"Beobachten ab Median","diag.field.watch_p95_ms":"Beobachten ab p95","diag.filter_clear":"Alle Geräte zeigen","diag.filtered":"Gefiltert: {category}.","diag.findings":"{count} gescheiterte Kopplung(en)","diag.group.attention":"Handlungsbedarf","diag.group.insufficient":"Zu wenig Daten","diag.group.ok":"Unauffällig","diag.group.watch":"Beobachten","diag.inherit_option":"Erben","diag.inherits":"Leer: übernimmt {value} ({source}).","diag.inherits_unknown":"Leer: übernimmt den Wert der Ebene darüber.","diag.key.failing":"{failed} von {attempts} ohne Antwort","diag.key.far":"{typical}","diag.key.insufficient_data":"{n} von {min} Messwerten","diag.key.losing_reports":"{missed} Meldungen fehlen","diag.key.missing_reports":"zuletzt {last}","diag.key.offline":"zuletzt {since}","diag.key.route_unstable":"{per_hour} Wechsel/h","diag.key.settling":"noch {remaining}","diag.key.slow":"Median {p50}","diag.key.slow_route":"{relay}","diag.key.unreliable":"{failed} von {attempts} ohne Antwort, Wiederholungen {retry}","diag.key.watch":"Median {p50}","diag.key.weak_signal":"LQI {lqi}","diag.limit.dup_repeats":"Grenze {limit}.","diag.limit.failing":"Grenze {limit} ab {min} Anfragen.","diag.limit.far":"Grenze {limit}, aus {n} Werten.","diag.limit.held_back":"Grenze {limit}.","diag.limit.losing_reports":"Grenze {limit}.","diag.limit.low_availability":"Grenze {limit}.","diag.limit.missing_reports":"Erwartet mindestens alle {interval}.","diag.limit.path_varies":"{frames} Nachrichten ausgewertet.","diag.limit.rejoins":"Grenze {limit} pro gleitende Stunde.","diag.limit.route_flapping":"Hinweis ab {limit} Wechseln.","diag.limit.route_search":"Ab {limit}.","diag.limit.route_unstable":"Grenze {limit} pro gleitende Stunde.","diag.limit.slow":"Grenze {limit} bzw. {limit95}.","diag.limit.unreliable":"Grenzen {limit} bzw. {limit_retry}.","diag.limit.watch":"Beobachten ab {limit} bzw. {limit95}.","diag.limit.weak_signal":"Grenze LQI {limit} bzw. RSSI {limit_rssi}.","diag.load_failed":"Bewertung ließ sich nicht laden.","diag.more":"{count} weitere anzeigen","diag.no_devices":"Keine Geräte bewertet.","diag.no_match":"Kein Gerät passt zur Suche.","diag.not_measured":"nicht gemessen","diag.not_rated":"Für dieses Gerät gibt es noch keine Bewertung.","diag.ok_row":"Keine Auffälligkeiten","diag.ok_sentence":"Alles in Ordnung ({n} Messwerte).","diag.ok_show":"{count} unauffällige Geräte anzeigen","diag.open_device":"Gerät öffnen","diag.own_value":"Eigener Wert; ohne ihn gilt {parent}.","diag.period":"Zeitraum: {period}","diag.persistent":"Seit {duration}.","diag.profile.climate_sensor":"Temperatursensor","diag.profile.create":"Neues Profil","diag.profile.create_confirm":"Anlegen","diag.profile.create_failed":"Profil nicht angelegt","diag.profile.create_text":"Ein neues Profil übernimmt alle Werte, bis du eigene setzt.","diag.profile.delete":"Profil löschen","diag.profile.delete_text":"„{name}“ wird gelöscht. Seine Geräte ({count}) nutzen dann die globalen und Instanzwerte; ihre eigenen Werte bleiben.","diag.profile.delete_title":"Profil löschen?","diag.profile.deleted":"Profil gelöscht.","diag.profile.deleted_note":"Profil gelöscht. Seine Geräte ({count}) nutzen jetzt die globalen und Instanzwerte.","diag.profile.door_window":"Fensterkontakt","diag.profile.fallback_battery":"Rückfall: Batterie-Endgerät","diag.profile.fallback_mains":"Rückfall: Netzstrom-Endgerät","diag.profile.fallback_router":"Rückfall: Router","diag.profile.kind.fallback":"Rückfallprofil","diag.profile.kind.own":"eigenes Profil","diag.profile.kind.standard":"Standardprofil","diag.profile.kind_help.fallback":"Rückfallprofil für Geräte, die zu keinem anderen passen. Eigene Werte gehen, löschen nicht.","diag.profile.kind_help.own":"Eigenes Profil. Löschst du es, nutzen seine Geräte die globalen und Instanzwerte; ihre eigenen Werte bleiben.","diag.profile.kind_help.standard":"Eingebautes Profil. Eigene Werte ersetzen die eingebauten, „Zurücksetzen“ nimmt sie wieder weg. Löschen geht nicht.","diag.profile.light":"Lampe","diag.profile.motion":"Bewegungsmelder","diag.profile.name":"Name","diag.profile.name_builtin":"Eigener Name (leer: Standardname)","diag.profile.name_required":"Gib einen Namen ein.","diag.profile.none":"kein Profil","diag.profile.plug":"Steckdose","diag.profile.remote":"Fernbedienung","diag.profile.router":"Router","diag.profile.thermostat":"Heizkörperthermostat","diag.rated_by.auto":"Profil „{profile}“ (automatisch)","diag.rated_by.manual":"Profil „{profile}“ (von dir gewählt)","diag.rated_by.none":"Ohne Profil (globale und Instanzwerte)","diag.reason.address_changes":"Hat laut Zigbee2MQTT {count}-mal die Netzwerkadresse gewechselt.","diag.reason.behind_weak_relay":"Hängt hinter einem schwachen Relais: {relay} empfängt schlecht (LQI {lqi}).","diag.reason.dup_repeats":"{count} Meldungen kamen doppelt an.","diag.reason.failing":"Antwortet nicht: {failed} von {attempts} Anfragen blieben ohne Antwort ({pct}).","diag.reason.far":"Weiter Weg: meist {typical} (im Schnitt {mean}).","diag.reason.held_back":"Zigbee2MQTT hält Meldungen auf: im Median {p50} bei {n} Meldungen. Das liegt an Zigbee2MQTT, nicht am Gerät.","diag.reason.insufficient_data":"Zu wenig Messwerte für eine Bewertung: {n} von mindestens {min}.","diag.reason.losing_reports":"Verliert Meldungen: {missed} fehlen ({pct}).","diag.reason.low_availability":"Selten erreichbar: nur in {share} der Zeitabschnitte ({with} von {recorded}).","diag.reason.missing_reports":"Meldet sich nicht: zuletzt {last}.","diag.reason.offline":"Laut Zigbee2MQTT offline, zuletzt gehört {since}.","diag.reason.offline_unknown":"Laut Zigbee2MQTT offline, seit wann ist unbekannt.","diag.reason.other":"Befund {code}.","diag.reason.pairing_failed":"Kopplung vermutlich gescheitert: {after} nach dem Beitritt wieder raus (Schlüsselaustausch).","diag.reason.path_varies":"Kein fester Weg: Die Nachrichten kommen über {hops} verschiedene letzte Hops, keiner überwiegt (höchstens {share}).","diag.reason.rejoins":"Laut Zigbee2MQTT bis zu {count}-mal pro Stunde neu beigetreten ({total} im Zeitraum).","diag.reason.route_flapping":"Route pendelt: {changes} Wechsel in {window}.","diag.reason.route_search":"{count}-mal dauerte die Bestätigung wegen einer Routensuche lange. Das zählt nicht als langsame Antwort.","diag.reason.route_unstable":"Route wechselt häufig: bis zu {per_hour}-mal pro Stunde ({changes} im Zeitraum).","diag.reason.settling":"Zu wenig Daten seit dem Neustart: noch {remaining}, {n} von {min} Messwerten.","diag.reason.silent_router":"Laut letzter Zustandsmeldung von Zigbee2MQTT ein Router ohne Nachrichten.","diag.reason.slow":"Antwortet langsam: Median {p50}, p95 {p95} bei {n} Antworten.","diag.reason.slow_route":"Langsames Relais auf dem Weg: {relay} fällt auf ({flags}).","diag.reason.unreliable":"Unzuverlässig: {failed} von {attempts} Anfragen ohne Antwort ({pct}), Wiederholungen {retry}.","diag.reason.watch":"Manchmal verzögert: Median {p50}, p95 {p95} bei {n} Antworten.","diag.reason.weak_signal":"Schwaches Signal: LQI {lqi}, RSSI {rssi}.","diag.reason.weak_signal_reliable":"Schwaches Signal (LQI {lqi}, RSSI {rssi}), kommt aber zuverlässig an. Kein Handlungsbedarf.","diag.recommendation.interference_or_distance":"Gutes Signal, aber viele Wiederholungen – vermutlich Störungen oder zu weit weg. Halte Abstand zu WLAN-Routern und Metall oder stell einen Zigbee-Router näher dran.","diag.restart":"Neustart {time} ({cause})","diag.restart.collector_restarted":"Sammler","diag.restart.coordinator_reset":"Coordinator","diag.restart.z2m_online":"Zigbee2MQTT","diag.search":"Gerät suchen","diag.settings.assign_reason":"Automatische Zuordnung: {profile}, weil {reason}.","diag.settings.not_found":"Diese Einstellungen gibt es nicht (mehr).","diag.settings.profile":"Profil","diag.settings.profile_auto":"Automatisch ({profile})","diag.settings.profile_none":"Kein Profil (globale und Instanzwerte)","diag.settings.read_only":"Nur lesen: Ändern dürfen nur Administratoren oder Konten mit Schreibrecht.","diag.settings.reset":"Zurücksetzen","diag.settings.reset_done":"Zurückgesetzt.","diag.settings.reset_text":"Alle eigenen Werte dieser Ebene fallen weg; danach gilt wieder der übernommene Wert.","diag.settings.reset_title":"Eigene Werte zurücksetzen?","diag.settings.save":"Speichern","diag.settings.saved":"Gespeichert, gilt ab sofort.","diag.settings.title":"Grenzwerte und Profil","diag.short":"Bisher nur kurz ({duration}).","diag.source.default":"Standard","diag.source.device":"Gerät","diag.source.global":"global","diag.source.instance":"Instanz","diag.source.profile":"Profil","diag.source.standard_profile":"Standardprofil","diag.stop.coordinator":"Coordinator bis HA","diag.stop.devices":"Geräte","diag.stop.devices.line":"{attention} mit Handlungsbedarf · {watch} beobachten","diag.stop.routers":"Relais/Router","diag.stop.routers.line":"{routers} mit Verkehr · {bottlenecks} Engpässe","diag.stops":"Stationen der Diagnose","diag.suggest.applied":"Vorschlag übernommen.","diag.suggest.apply":"Vorschlag übernehmen","diag.suggest.basis":"Grundlage: {n} Antworten von {from} bis {to}, gemessen Median {p50}, p95 {p95}.","diag.suggest.state.insufficient_data":"Noch kein Vorschlag: Dafür braucht es mindestens 100 beantwortete Anfragen.","diag.suggest.state.insufficient_history":"Noch kein Vorschlag: Dafür braucht es mindestens 7 Tage Verlauf.","diag.suggest.state.none":"Für diese Ebene gibt es keinen Vorschlag.","diag.suggest.state.out_of_range":"Kein Vorschlag: Die Werte liegen außerhalb des Messbereichs.","diag.suggest.state.suggested":"Vorschlag für Antwortgrenzen, passend zum bisherigen Verhalten.","diag.suggest.state.unreliable":"Kein Vorschlag: Zu viele Anfragen blieben ohne Antwort.","diag.suggest.state.within_limits":"Kein Vorschlag nötig: Alles liegt innerhalb der Grenzen.","diag.suggest.title":"Vorschlag aus dem Verlauf","diag.suggest.values":"Vorschlag: Antwortgrenze Median {p50}, p95 {p95}.","diag.suspected":"(vermutlich)","diag.unit.count":"Anzahl","diag.unit.per_hour":"je Stunde","diag.unknown_time":"unbekannt","diag.unrated.debounced":"nicht bewertet (Gerät mit debounce)","diag.unrated.no_sign_of_life":"noch nie gehört","diag.unrated.not_measured":"nicht gemessen","diag.unrated.not_supported":"nicht unterstützt","diag.unrated.only_not_device_failures":"nur Fehler außerhalb des Geräts","diag.unrated.signal_unrated":"nicht bewertet (keine Signalwerte)","diag.unrated_item":"{aspect}: {reason}","diag.value.none":"keine","diag.value.off":"aus","diag.value.on":"an","diag.value.unset":"nicht gesetzt (wird nicht bewertet)","diag.verdict.attention":"Handlungsbedarf","diag.verdict.line":"{critical} kritisch · {warning} Warnung · {watch} beobachten · {ok} unauffällig · {insufficient} mit zu wenig Daten","diag.verdict.none":"Noch keine Werte","diag.verdict.none_line":"Noch hat kein Gerät genug Messwerte für eine Bewertung.","diag.verdict.ok":"Alles in Ordnung","diag.verdict.watch":"Nichts Dringendes, einiges im Blick behalten","diag.warning.address_changes":"Adresswechsel","diag.warning.behind_weak_relay":"hinter schwachem Relais","diag.warning.dup_repeats":"doppelte Meldungen","diag.warning.failing":"antwortet nicht","diag.warning.far":"weiter Weg","diag.warning.held_back":"Zigbee2MQTT verzögert","diag.warning.link_retries":"Wiederholungen auf der Verbindung","diag.warning.losing_reports":"verliert Meldungen","diag.warning.not_answering":"fehlende Antworten","diag.warning.offline":"offline (Verfügbarkeit)","diag.warning.path_varies":"kein fester Weg","diag.warning.rejoins":"Netzbeitritte","diag.warning.route_unstable":"Route wechselt häufig","diag.warning.silent":"meldet sich nicht","diag.warning.slow":"langsam","diag.warning.slow_route":"langsamer Weg","diag.warning.unreliable":"unzuverlässig","diag.warning.watch":"manchmal verzögert","diag.warning.weak_signal":"schwaches Signal","duration.days":"{days} d","duration.days_hours":"{days} d {hours} h","duration.hours":"{hours} h","duration.hours_minutes":"{hours} h {minutes} min","duration.minutes":"{minutes} min","error.code.disconnected":"Keine Verbindung","error.code.forbidden":"Dafür fehlt die Berechtigung","error.code.internal":"Interner Fehler, Details im Protokoll","error.code.invalid_request":"Ungültige Eingabe","error.code.not_found":"Nicht gefunden","error.code.timeout":"Zeitüberschreitung","error.code.unavailable":"Gerade nicht verfügbar","error.code.unknown_command":"Vom Server nicht unterstützt","error.code.unsupported_version":"API-Version passt nicht","error.component":"Dieser Teil lässt sich gerade nicht anzeigen. Der Rest der Seite funktioniert.","error.load_failed":"Laden fehlgeschlagen.","event.certainty.observed":"beobachtet","event.certainty.suspected":"vermutet","event.firmware.compare":"Vorher und nachher vergleichen","event.level.critical":"kritisch","event.level.normal":"unauffällig","event.level.warning":"Warnung","event.reset_reason.external":"externer Reset","event.reset_reason.power_up":"Einschalten","event.reset_reason.unknown":"unbekannt","event.reset_reason.watchdog":"Watchdog","event.stack_status.channel_changed":"Kanal gewechselt","event.stack_status.network_closed":"Beitritt geschlossen","event.stack_status.network_down":"Netz ausgefallen","event.stack_status.network_opened":"Beitritt geöffnet","event.stack_status.network_up":"Netz läuft","event.stack_status.not_joined":"nicht im Netz","event.stack_status.unknown":"unbekannter Zustand","event.summary.address_changed":"Das Gerät hat seine Netzwerkadresse gewechselt: {from} → {to}.","event.summary.capability_changed":"{capability} ist jetzt {state}.","event.summary.collector_restarted":"Der Sammler in Zigbee2MQTT ist neu gestartet.","event.summary.coordinator_reset":"Der Coordinator ist neu gestartet (Grund: {reason}).","event.summary.firmware_changed":"Die Firmware des Coordinators wurde gewechselt: {from} → {to}.","event.summary.data_gap.azd_stopped":"AZD lief {duration} nicht; aus dieser Zeit fehlen Daten.","event.summary.data_gap.collector_dropped":"Der Sammler hat {count} Ereignis(se) verworfen, bevor sie gesendet wurden.","event.summary.data_gap.collector_restart":"Der Sammler ist neu gestartet; dazwischen ({duration}) fehlen Daten.","event.summary.data_gap.mqtt_disconnected":"Die Verbindung zum MQTT-Broker war {duration} weg; aus dieser Zeit fehlen Daten.","event.summary.data_gap.transport_queue":"{count} Nachricht(en) wurden vor der Verarbeitung verworfen (Warteschlange voll).","event.summary.data_gap_batches":"{count} Sammler-Paket(e) sind nicht angekommen; es fehlen Daten.","event.summary.data_gap_storage":"Der Speicher hat {observations} Messung(en) und {events} Ereignis(se) verworfen; im Verlauf fehlt etwas.","event.summary.incident_end":"Vorbei nach {duration}: {text}.","event.summary.incident_start":"Beginn: {text}.","event.summary.mass_outage":"{count} Geräte gleichzeitig offline","event.summary.pairing_failed":"Anlernen fehlgeschlagen: Das Gerät hat das Netz nach {seconds} s wieder verlassen (vermutlich beim Schlüsselaustausch).","event.summary.pairing_failed_unknown":"Anlernen fehlgeschlagen: Das Gerät hat das Netz wieder verlassen (vermutlich beim Schlüsselaustausch).","event.summary.planned_interruption":"Zigbee2MQTT war für einen Energy Scan {duration} gestoppt und läuft wieder.","event.summary.planned_interruption_failed":"Zigbee2MQTT wurde für einen Energy Scan gestoppt und läuft nicht wieder. Starte es von Hand.","event.summary.rating_changed":"Bewertung geändert: {from} → {to}.","event.summary.rating_removed":"Keine Bewertung mehr: Das Gerät wurde entfernt.","event.summary.recovery_action":"AZD hat Zigbee2MQTT nach dem Energy Scan wieder gestartet; es läuft wieder.","event.summary.recovery_action_failed":"AZD hat Zigbee2MQTT nach dem Energy Scan gestartet, es meldet sich aber nicht.","event.summary.stabilized":"Das Netz ist wieder stabil: {minutes} min ohne neue Störung.","event.summary.stabilized_unknown":"Das Netz ist wieder stabil.","event.summary.stack_status":"Der Zigbee-Stack des Coordinators meldet: {status}.","event.summary.test_failed":"{test} ist fehlgeschlagen ({reason}).","event.summary.transport_failure":"Die serielle Verbindung zum Coordinator ist ausgefallen ({layer}, Status {status}).","event.summary.z2m_restarted":"Zigbee2MQTT ist nach einer Unterbrechung wieder online.","event.test.coordinator_check":"Prüfung auf fehlende Router","event.test.e2e_test":"Ende-zu-Ende-Test","event.test.health_check":"Erreichbarkeitsprüfung","event.test_reason.no_answer":"keine Antwort","event.test_reason.not_in_inventory":"nicht im Inventar","event.test_reason.not_sent":"nicht gesendet","event.test_reason.other":"anderer Fehler","event.test_reason.read_failed":"konnte nicht gelesen werden","event.test_reason.timeout":"Zeitüberschreitung","event.test_reason.unavailable":"Zigbee2MQTT war nicht mehr erreichbar","event.transport_layer.ash":"ASH-Schicht","event.transport_layer.ezsp":"EZSP-Schicht","event.type.address_changed":"Adresswechsel","event.type.capability_changed":"Fähigkeit geändert","event.type.capture_disturbed":"Keine Daten bei AZD","event.type.collector_restarted":"Sammler neu gestartet","event.type.communication_interrupted":"Kommunikationsunterbrechung","event.type.coordinator_reset":"Coordinator neu gestartet","event.type.data_gap":"Datenlücke","event.type.firmware_changed":"Firmware gewechselt","event.type.infrastructure_problem":"Infrastrukturproblem","event.type.mass_outage":"Gehäufte Ausfälle","event.type.pairing_failed":"Kopplung fehlgeschlagen","event.type.planned_interruption":"Geplante Unterbrechung","event.type.rating_changed":"Bewertung geändert","event.type.recording_stopped":"Mitschnitt beendet","event.type.recovery_action":"Wiederherstellungsmaßnahme","event.type.stabilized":"Stabilisiert","event.type.stack_status":"Zustand des Zigbee-Stacks","event.type.test_failed":"Prüfung fehlgeschlagen","event.type.transport_failure":"Verbindung zum Coordinator gestört","event.type.z2m_restarted":"Zigbee2MQTT neu gestartet","events.explain":"Der Verlauf übersteht Neustarts von AZD, Home Assistant und Zigbee2MQTT. Was zusammengehört, steht als Gruppe beisammen; „beobachtet“ ist eine Tatsache, „vermutet“ eine mögliche Ursache.","events.filter.all":"Alle Ereignisarten","events.filter.all_devices":"Alle Geräte","events.filter.all_instances":"Alle Instanzen","events.filter.device":"Gerät","events.filter.instance":"Instanz","events.filter.period":"Zeitraum","events.filter.type":"Ereignisart","events.group":"Zusammenhängend: {count} Ereignisse von {from} bis {to}","events.more":"Ältere laden","events.more_devices":"und {count} weitere","events.none":"Keine Ereignisse.","events.period.0":"Alles Gespeicherte","events.period.168":"Letzte 7 Tage","events.period.24":"Letzte 24 Stunden","events.period.720":"Letzte 30 Tage","export.coordinator_hint":"Der Coordinator ist immer enthalten.","export.data":"Datenarten","export.data.availability":"Verfügbarkeit","export.data.devices":"Geräteinventar","export.data.events":"Ereignisse","export.data.groups":"Gruppen","export.data.messages":"Alles zum Nachstellen (Replay)","export.data.network":"Netz (Bridge, Coordinator, Kanal)","export.data.observations":"Einzelne Messwerte","export.data.state":"Gerätezustand (Signal, Batterie schwach)","export.data.statistics":"Statistik","export.data_none":"Wähl mindestens eine Datenart.","export.devices":"Geräte","export.devices.all":"Alle Geräte","export.devices.recorded":"Alle mitgeschnittenen Geräte","export.devices.selected":"Ausgewählte Geräte","export.devices_none":"Wähl mindestens ein Gerät.","export.download":"Herunterladen","export.downloaded":"Heruntergeladen.","export.fact.messages":"{count} Nachrichten","export.fact.omitted":"Weggelassen","export.fact.omitted_count":"{count} Einträge (Gründe stehen in „omitted“)","export.fact.origin":"Quelle","export.fact.period":"Zeitraum","export.fact.period_relative":"{duration}, Zeiten relativ zum Beginn","export.fact.presence.included":"Bewegung und Anwesenheit enthalten","export.fact.presence.removed":"Bewegung und Anwesenheit entfernt","export.fact.removed":"{count} ohne Zeitverlauf (Bewegung, Anwesenheit)","export.fact.series":"{series} Reihen mit {points} Werten","export.fact.series_only":"{series} Reihen","export.fact.size":"Größe unkomprimiert","export.fact.summarized":"{count} nur zusammengefasst (Schalten)","export.fact.switching.included":"Schaltzeiten enthalten","export.fact.switching.summary_only":"Schaltzeiten nur zusammengefasst","export.generating":"Export wird erstellt …","export.instance":"Instanz","export.intro":"Diagnosedaten als Datei, etwa für eine Fehlermeldung. Namen, IEEE-Adressen, Bereiche und Zugangsdaten werden ersetzt. Sieh dir die Vorschau an, bevor du herunterlädst.","export.json":"Exportdatei (JSON)","export.notice":"Ganz anonym ist die Datei nicht: Welche und wie viele Geräte du hast und wann sie aktiv sind, lässt Rückschlüsse auf deine Wohnung zu.","export.origin":"Quelle","export.origin.live":"Gespeicherte Daten","export.origin.recording":"Mitschnitt","export.period":"Zeitraum","export.period.14d":"Letzte 14 Tage","export.period.1h":"Letzte Stunde","export.period.24h":"Letzte 24 Stunden","export.period.7d":"Letzte 7 Tage","export.presence":"Bewegung und Anwesenheit mitnehmen","export.presence_hint":"Zeigt, wann jemand zu Hause war (Bewegung, Türen, Fenster, Fernbedienungen, Taster, Schlösser). Ohne Haken bleiben diese Zeitpunkte draußen.","export.preview":"Vorschau erstellen","export.preview_cut":"Hier stehen die ersten {shown} Zeichen; der Download enthält die ganze Datei.","export.preview_title":"Vorschau","export.privacy":"Datenschutz","export.read_only":"Vorschau und Download nur für Administratoren.","export.recording_range":"Zeitraum des Mitschnitts: {from} – {to}","export.recording_release_hint":"Der Mitschnitt bleibt erhalten. Wenn du alles hast, gib ihn oben frei.","export.resolution":"Statistik-Auflösung","export.resolution.1h":"1 Stunde","export.resolution.5m":"5 Minuten","export.resolution.auto":"Automatisch","export.split_hint":"Zu groß für eine Datei? Exportiere die Geräte in mehreren Teilen.","export.switching":"Schaltzeiten mitnehmen","export.switching_hint":"Wann Lampen, Steckdosen, Schalter und Rollläden geschaltet wurden. Ohne Haken nur zusammengefasst, ohne Zeitpunkte.","export.time":"Zeitangaben","export.time.absolute":"Echte Uhrzeit","export.time.relative":"Ab Beginn gezählt (empfohlen)","export.title":"Daten exportieren","export.truncated":"Wegen Grenzen gekürzt: {sections}. Wähl weniger aus.","form.choose":"Auswählen","form.whole_number":"Gib eine ganze Zahl ein.","format.value_unit":"{value} {unit}","fw.after":"Nachher","fw.after_start":"Nachher beginnt","fw.before":"Vorher","fw.before_end":"Vorher endet","fw.change":"Update","fw.change.custom":"Eigener Zeitpunkt","fw.change.option":"{time}: {from} → {to}","fw.col.after":"Nachher","fw.col.before":"Vorher","fw.col.diff":"Abweichung","fw.col.figure":"Kennzahl","fw.col.verdict":"Bewertung","fw.compare":"Vergleichen","fw.counts":"{better} besser, {worse} schlechter, {unchanged} gleich","fw.counts_open":"{count} ohne Bewertung","fw.current":"Aktuelle Firmware: {version} ({type})","fw.current_unknown":"Firmware noch unbekannt: Zigbee2MQTT hat noch keine Revision gemeldet.","fw.figure.disturbances_per_day":"Störungen im Netz","fw.figure.mac_retry_share":"Funk-Wiederholungen (ZeroStack)","fw.figure.noack_share":"Ohne Bestätigung (ZeroStack)","fw.figure.rejoins_per_day":"Rejoins","fw.figure.report_loss_share":"Verlorene Meldungen","fw.figure.response_median":"Antwortzeit (Median)","fw.figure.response_p95":"Antwortzeit (p95)","fw.figure.retries_per_request":"Wiederholungen je Anfrage","fw.figure.route_changes_per_day":"Routingänderungen","fw.figure.unanswered_share":"Anfragen ohne Antwort","fw.gaps":"{count} Lücke(n)","fw.help":"Beide Zeiträume sind gleich lang. „Nachher“ beginnt {settle} Minuten nach dem Update, damit sich das Netz einspielt. Verglichen werden nur vorhandene Daten; gesendet wird nichts.","fw.none":"Noch kein Firmware-Wechsel erkannt. Du kannst trotzdem zwei Zeiträume vergleichen.","fw.period":"{from} bis {to}, {coverage} erfasst","fw.problem.future":"„Nachher“ muss in der Vergangenheit beginnen.","fw.problem.order":"„Vorher“ muss vor „Nachher“ enden.","fw.problem.time":"Gib beide Zeitpunkte an.","fw.rules":"Verglichen werden Anteile je Anfrage und Ereignisse je Tag, keine Summen. Keine Bewertung unter {coverage} % erfasster Zeit, unter {requests} Anfragen oder unter {events} Ereignissen zusammen. Unter {threshold} % Abweichung gilt ein Wert als gleich.","fw.running":"läuft noch","fw.since":"seit {time}","fw.span":"Länge je Zeitraum","fw.span.14d":"14 Tage","fw.span.24h":"24 Stunden","fw.span.3d":"3 Tage","fw.span.6h":"6 Stunden","fw.span.7d":"7 Tage","fw.state.insufficient_data":"zu wenig Daten","fw.state.no_data":"keine Daten","fw.state.not_available":"nicht verfügbar","fw.state.ok":"–","fw.table":"Vergleich vorher und nachher","fw.title":"Firmware-Vergleich","fw.unit.per_day":"je Tag","fw.unit.per_request":"je Anfrage","fw.unknown":"unbekannt","fw.verdict.better":"besser","fw.verdict.insufficient_data":"zu wenig Daten","fw.verdict.not_available":"nicht verfügbar","fw.verdict.unchanged":"gleich","fw.verdict.worse":"schlechter","groups.meta":"Gruppe {id} · {members} Mitglieder","groups.none":"Keine Gruppen in Zigbee2MQTT.","groups.unnamed":"Gruppe {id}","history.availability.note":"Letzte Meldung von Zigbee2MQTT","history.availability.offline":"Offline gemeldet","history.availability.online":"Online gemeldet","history.empty":"Nichts passiert in diesem Zeitraum.","history.empty_help":"Hier erscheinen Statuswechsel, neue Wege, Parent-Wechsel, Anmeldungen und Tests.","history.joined.text":"Über {parent}","history.joined.title":"Im Netz angemeldet","history.joins_partial":"Anmeldungen nur für die letzten 2 Tage.","history.parent.changed":"Parent gewechselt","history.parent.first":"Parent bekannt","history.parent.first_text":"Hängt an {to}","history.parent.text":"Vorher {from}, jetzt {to}","history.rating.text":"Von {from} zu {to}","history.route.text":"Vorher {from} ({hops_from} Hops), jetzt {to} ({hops_to} Hops)","history.route.title":"Weg geändert","history.subtitle":"{period}, neueste zuerst","history.test.failed":"Nicht bestanden: {answered} von {total} Antworten","history.test.median":", Median {ms}","history.test.no_answers":"Kein Ergebnis ({state})","history.test.open":"Ergebnis ansehen","history.test.passed":"Bestanden: {answered} von {total} Antworten","history.test.reason":" · {reason}","history.test.state.cancelled":"abgebrochen","history.test.state.failed":"fehlgeschlagen","history.test.state.instance_stopped":"Instanz gestoppt","history.test.state.restart":"Neustart","history.test.state.succeeded":"nichts abgefragt","history.test.state.timed_out":"Zeit abgelaufen","history.test.unrated":"{answered} von {total} Antworten","history.title":"Was passiert ist","history.truncated":"Nur die neuesten {n} Einträge.","header.all_instances":"Alle Instanzen","header.instance":"Instanz","header.tasks_chip":"Läuft: {text}. Zu den Aufgaben","impact.active":"aktiv","impact.active.help":"Sendet Nachrichten an Geräte und erzeugt so zusätzlichen Funkverkehr.","impact.disruptive":"unterbrechend","impact.disruptive.help":"Kann Geräte oder das Netz kurz oder dauerhaft stören.","impact.none":"ohne Funkverkehr","impact.none.help":"Ändert nur Zigbee2MQTT, sendet nichts an Geräte.","impact.passive":"passiv","impact.passive.help":"Kein Zigbee-Funkverkehr.","info.api":"API-Version","info.azd":"AZD und Plattform","info.collector_bundle":"Sammler: mitgeliefert","info.collector_installed":"Sammler: installiert","info.collector_running":"Sammler: läuft","info.config_schema":"Konfigurationsschema","info.connection.serial":"seriell (USB)","info.connection.tcp":"Netzwerk (TCP)","info.contract":"Sammler-Schnittstelle","info.coordinator_adapter":"Coordinator: Adapter","info.coordinator_connection":"Coordinator: Anbindung","info.coordinator_ezsp":"Coordinator: EZSP-Version","info.coordinator_firmware":"Coordinator: Firmware","info.coordinator_ieee":"Coordinator: IEEE-Adresse","info.coordinator_product":"Coordinator: Produktkennung","info.coordinator_release":"Coordinator: Release","info.coordinator_transport":"Coordinator: Transport-Revision","info.coordinator_type":"Coordinator: Typ","info.ha":"Home Assistant","info.herdsman":"zigbee-herdsman","info.hint":"Alle Versionen, die AZD ermitteln kann. Die Firmware einzelner Geräte steht auf deren Geräteseite.","info.python":"Python","info.schema":"Datenbankschema","info.sqlite":"SQLite","info.version":"AZD","info.z2m":"Zigbee2MQTT","info.zerostack":"ZeroStack","infra.collector":"Datenerfassung","infra.collector.active":"Aktiv","infra.collector.last":"letztes Paket {time}","infra.collector.none":"Unbekannt – Sammler noch nicht gemeldet","infra.collector.quiet":"Keine neuen Daten","infra.collector.unjudged":"Unbekannt","infra.flag.bridge_busy":"Zigbee2MQTT ist zeitweise ausgelastet","infra.flag.bridge_late":"Zigbee2MQTT ist langsam","infra.flag.help.bridge_busy":"Bei Lastspitzen kommen einzelne Antworten später.","infra.flag.help.bridge_late":"Nachrichten hängen in Zigbee2MQTT. Das betrifft alle Geräte, nicht ein einzelnes.","infra.flag.help.mqtt_slow":"Nachrichten brauchen über den MQTT-Broker ungewöhnlich lange.","infra.flag.mqtt_slow":"MQTT ist langsam","infra.kind.capture_disturbed":"Keine Daten","infra.kind.coordinator_unresponsive":"Coordinator reagiert nicht","infra.kind.help.capture_disturbed":"AZD bekommt gerade keine Daten. Die Geräte sind vermutlich in Ordnung, lassen sich aber so lange nicht bewerten.","infra.kind.help.coordinator_unresponsive":"Der Coordinator ist verbunden, aber kaum etwas kommt durch. Vermutung von AZD.","infra.kind.help.host_transport":"Viele abgelehnte Parameter oder doppelte Sendungen: Das liegt eher am Host oder an der Integration als an den Geräten.","infra.kind.help.mass_outage":"Viele Geräte sind kurz nacheinander offline gegangen. Wahrscheinlich gibt es einen gemeinsamen Grund.","infra.kind.help.z2m_offline":"Zigbee2MQTT ist offline. So lange lassen sich die Geräte nicht bewerten.","infra.kind.host_transport":"Problem bei Host oder Integration","infra.kind.mass_outage":"Viele Geräte auf einmal offline","infra.kind.z2m_offline":"Zigbee2MQTT nicht erreichbar","infra.last_message":"Letzte Gerätenachricht","infra.last_message.none":"Seit dem Start keine","infra.mqtt":"MQTT","infra.mqtt.connected":"Verbunden","infra.mqtt.down":"Getrennt","infra.mqtt.none":"Unbekannt","infra.mqtt.problem.auth_failed":"Anmeldung abgelehnt","infra.mqtt.problem.error":"Getrennt (Fehler)","infra.mqtt.problem.refused":"Verbindung abgewiesen","infra.mqtt.problem.timeout":"Zeitüberschreitung","infra.mqtt.problem.tls_failed":"TLS fehlgeschlagen","infra.mqtt.problem.unreachable":"Broker nicht erreichbar","infra.mqtt.replay":"Replay, kein MQTT","infra.since":"seit {time}","infra.storage":"Datenbank","infra.storage.failed":"Nicht nutzbar","infra.storage.memory":"Nur Live-Daten (keine Datenbank)","infra.storage.ok":"Bereit","infra.storage.opening":"Wird geöffnet","infra.storage.paused":"Pausiert (Sicherung)","infra.storage.unknown":"Unbekannt","infra.storage.write_errors":"Schreibfehler, versucht es erneut","infra.title":"Infrastruktur","infra.z2m":"Zigbee2MQTT","infra.z2m.connecting":"Wird verbunden","infra.z2m.no_mqtt":"Unbekannt – MQTT getrennt","infra.z2m.no_state":"Unbekannt – kein Bridge-Zustand","infra.z2m.offline":"Offline","infra.z2m.online":"Online","infra.z2m.reported":"gemeldet {time}","infra.z2m.unknown":"Unbekannt","infra.z2m.version":"Version {version}","infra.z2m.waiting":"Unbekannt – noch keine Daten","instances.base_topic":"Basis-Topic","instances.empty":"Noch keine Instanz eingerichtet.","instances.ha_hint":"Instanzen verwaltest du in Home Assistant über die Integration.","instances.ha_link":"Zu Geräte & Dienste","link.down.text":"Verbindung unterbrochen. Du siehst den letzten bekannten, veralteten Stand.","link.down.title":"Verbindung unterbrochen","log.following":"Folgt den neuesten Zeilen","log.gap":"Zwischendurch kamen mehr Zeilen, als AZD aufhebt; ältere fehlen.","log.hint":"Die letzten Zeilen des Zigbee2MQTT-Logs (Level in Zigbee2MQTT: {level}). Die Filter ändern nur diese Anzeige.","log.latest":"Zum neuesten","log.level.debug":"DEBUG","log.level.error":"FEHLER","log.level.info":"INFO","log.level.warn":"WARNUNG","log.level.warning":"WARNUNG","log.lines":"Logzeilen","log.min.debug":"Alles","log.min.error":"nur Fehler","log.min.info":"ab Info","log.min.warning":"ab Warnung","log.min_level":"Mindestlevel (nur Anzeige)","log.paused":"Pausiert – {count} neue Zeilen","log.search":"Text filtern (nur Anzeige)","log.values_hidden":"(Gerätewerte ausgeblendet)","log.write_only":"Das Zigbee2MQTT-Log sehen nur Benutzer mit Schreibrecht, weil es MQTT-Nutzdaten enthält.","manage.actions":"Aktionen","manage.replay_locked":"Replay – Aktionen gesperrt, AZD sendet nichts.","map.availability.offline":"offline","map.availability.online":"online","map.availability.unknown":"unbekannt","map.canvas_label":"Netzwerkkarte mit {nodes} Geräten und {edges} Verbindungen","map.card.open":"Karte in AZD öffnen","map.card.title":"Zigbee-Netzwerkkarte","map.detail.area":"Bereich","map.detail.availability":"Erreichbarkeit","map.detail.diagnosis":"Diagnose","map.detail.last_seen":"zuletzt gesehen {ago}","map.detail.model":"Modell","map.detail.neighbors":"Nachbartabelle","map.detail.note":"Hinweis","map.detail.parent":"Parent","map.detail.parent_contradictory":"widersprüchlich – mehrere Router melden das Gerät","map.detail.parent_unknown":"nicht bekannt","map.detail.path":"Letzter Weg","map.detail.role":"Rolle","map.detail.table":"Tabelle","map.edge.lqi_by":"LQI laut {name}: {lqi}","map.edge.rssi":"RSSI laut Coordinator: {value} (ZeroStack)","map.filter.area":"Bereich","map.filter.area_all":"Alle Bereiche","map.filter.category":"Diagnose","map.filter.category_all":"Alle Kategorien","map.filter.role":"Rolle","map.filter.role_all":"Alle Rollen","map.filter.router":"Router","map.filter.router_all":"Alle Router","map.filter.signal":"Signal","map.filter.signal_all":"Alle Verbindungen","map.filter.signal_unmeasured":"Nicht gemessen","map.filter.signal_weak":"Nur schwache","map.fit":"Einpassen","map.kind.historical":"Frühere Route (24 h)","map.kind.observed":"Beobachteter Weg","map.kind.possible":"Mögliche Verbindung (Nachbartabelle)","map.kind.unknown":"Weg mit unbekannten Zwischenstationen","map.legend":"Legende","map.load_failed":"Karte ließ sich nicht laden.","map.neighbor_state.no_scan":"noch nicht abgefragt","map.neighbor_state.not_reported":"von keinem Router gemeldet","map.neighbor_state.reported":"in Nachbartabellen gemeldet","map.neighbors":"Nachbarn je Router","map.neighbors_all":"Alle Nachbarn","map.neighbors_n":"{n} stärkste Nachbarn","map.no_hits":"keine Treffer","map.no_tables":"keine Nachbartabellen","map.offline_zone":"Offline-Router ohne Position","map.open_device":"Geräteseite","map.open_diagnosis":"Diagnose öffnen","map.open_ha":"In Home Assistant öffnen","map.path.estimated":"vermutet","map.path.gap":"{hops} Sprünge, Zwischenstationen unbekannt","map.path.last_hop":"letzter Sprung","map.path.none":"noch kein Weg beobachtet","map.path.route_record":"Route Record","map.rearrange":"Neu anordnen","map.replay":"Replay – Scan nicht möglich","map.role.coordinator":"Coordinator","map.role.end_device":"Endgerät","map.role.router":"Router","map.role.unknown":"Unbekannt","map.routes.failed":"Routing-Tabelle nicht beantwortet","map.routes.not_asked":"Routing-Tabelle nicht abgefragt","map.routes.not_supported":"Routing-Tabelle wird nicht unterstützt","map.routes.offline_skipped":"Routing-Tabelle ausgelassen (offline)","map.routes.ok":"{n} aktive Routen","map.routes.remembered":"Wird beim nächsten Scan übersprungen (keine Routing-Tabelle).","map.rtg_unsupported":"Ohne Routing-Tabelle","map.scan.cancel":"Abbrechen","map.scan.failed":"Der Kartenscan konnte nicht gestartet werden.","map.scan.hint":"Fragt die Nachbartabellen von {n} Routern nacheinander ab, mit Pause vor jedem. Meist einige Sekunden je Router (z. B. 30 Router in rund 4 min); AZD wartet höchstens {max} min.","map.scan.joined":"Ein Kartenscan läuft bereits; der Fortschritt wird angezeigt.","map.scan.last_answer":"Zuletzt geantwortet: {name}, {ago}","map.scan.locked":"Nächster Scan in {min} min möglich.","map.scan.never":"Noch kein Kartenscan.","map.scan.not_streamed":"nicht gestreamt","map.scan.not_streamed_hint":"Ohne Sammler-Kanal fragt Zigbee2MQTT selbst ab; die Karte erscheint erst am Ende.","map.scan.not_streamed_progress":"Zigbee2MQTT fragt {total} Router ab und meldet dabei keinen Zwischenstand; die Karte kommt am Ende auf einmal.","map.scan.progress":"Router {done} von {total}","map.scan.query.lqi":"Frage Nachbartabelle von {name} (Versuch {attempt})","map.scan.query.rtg":"Frage Routing-Tabelle von {name} (Versuch {attempt})","map.scan.query.z2m_networkmap":"Zigbee2MQTT fragt alle Router ab","map.scan.read_only":"Nur Administratoren können die Karte aktualisieren.","map.scan.replay":"Im Replay wird nicht gescannt.","map.scan.routes":"Routen mit auslesen","map.scan.routes_hint":"Mit Routen wird je Router auch die Routing-Tabelle gelesen: dauert länger und erzeugt mehr Funkverkehr; AZD wartet höchstens {max} min.","map.scan.skip_offline":"Offline-Router auslassen","map.scan.skip_offline_z2m":"Nur mit Sammler-Kanal möglich","map.scan.start":"Aktualisieren","map.scan.state.cancelled":"abgebrochen","map.scan.state.failed":"fehlgeschlagen","map.scan.state.interrupted":"unterbrochen","map.scan.state.timed_out":"Zeitlimit überschritten","map.scan.tables_only":"Nachbartabellen aus Zigbee2MQTT vorhanden, noch kein eigener Scan.","map.scan.wait":"wartet {s} von {max} s","map.scan.waiting_radio":"Wartet auf freien Funk (andere Aufgabe läuft).","map.scan.z2m":"Zigbee2MQTT","map.search":"Gerät suchen","map.select_hint":"Tipp ein Gerät an für Details, Weg und Verbindungen. Esc hebt die Auswahl auf.","map.show_on_map":"Auf Karte zeigen","map.source.azd_scan":"AZD-Scan","map.source.join":"Beitritt","map.source.last_hop":"letzter Sprung","map.source.neighbor_table":"Nachbartabelle","map.source.route_record":"Route Record","map.source.routing_table":"Routing-Tabelle","map.source.unknown":"unbekannt","map.source.z2m_observed":"Zigbee2MQTT-Karte","map.source.z2m_request":"Scan über Zigbee2MQTT","map.style.unmeasured":"Nicht gemessen","map.style.weak":"Schwach","map.summary":"Übersicht","map.table.data_from":"Stand des vorigen Scans","map.table.entries":"{n} Nachbarn","map.table.failed":"nicht beantwortet","map.table.not_asked":"nicht abgefragt","map.table.not_supported":"nicht unterstützt","map.table.offline_skipped":"ausgelassen (offline)","map.table.ok":"beantwortet","map.tables":"Nachbartabellen","map.tables_age":"{count} Router, neueste {ago}","map.unattached.no_connection":"Keine Verbindung bekannt","map.unattached.no_parent":"Parent nicht bekannt","map.x_of_y":"{x} von {y}","map.zoom_in":"Vergrößern","map.zoom_out":"Verkleinern","metric.as_of":"Stand {time}","metric.availability":"Verfügbarkeit","metric.availability.detail":"In {with} von {recorded} Zeitabschnitten erreichbar","metric.incomplete":"Zeitraum nicht ganz aufgezeichnet","metric.reason.few_everywhere":"In keinem Zeitabschnitt genug Werte.","metric.reason.gap_open":"Unbekannt: AZD hatte zwischendurch keine Daten.","metric.reason.needs_diagnosis":"Erst möglich, wenn die Geräte bewertet sind.","metric.reason.no_answer":"Keine Anfrage beantwortet.","metric.reason.no_observation":"Nichts von diesem Gerät gehört.","metric.reason.no_request":"Keine Anfragen gesehen.","metric.reason.no_retries":"Keine Wiederholungen gezählt.","metric.reason.no_rtt":"Keine Antwortzeit gemessen.","metric.reason.not_recorded":"In diesem Zeitraum nichts aufgezeichnet.","metric.reason.not_supported":"Sammler oder Coordinator liefern diesen Wert nicht.","metric.reason.short_history":"Erst {minutes} min Verlauf nötig.","metric.reason.stable_whole_only":"Nur fürs ganze Netz und bis jetzt.","metric.reason.state.insufficient_data":"Zu wenige Werte für eine Aussage.","metric.reason.state.no_data":"Keine Werte in diesem Zeitraum.","metric.reason.state.not_countable":"Lässt sich hier nicht zählen.","metric.reason.state.not_supported":"Sammler oder Coordinator liefern diesen Wert nicht.","metric.reason.state.unavailable":"Noch nicht verfügbar.","metric.reason.too_few":"{n} von mindestens {min} Werten","metric.response_time":"Antwortzeit","metric.response_time.detail":"Median · p95 {p95} · {n} Antworten","metric.retries":"Wiederholungen","metric.retries.detail":"{total} Wiederholungen bei {requests} Anfragen","metric.retries.value":"{rate} je Anfrage","metric.stable.at_least":"mindestens seit {time}","metric.stable.critical":"{count} Geräte kritisch","metric.stable.critical_more":"{count} kritisch","metric.stable.critical_one":"1 Gerät kritisch","metric.stable.disturbed":"Gerade gestört","metric.stable.disturbed_detail":"Die Störung hält noch an.","metric.stable.exact":"seit {time}","metric.stable.warning":"{count} Geräte mit Warnung","metric.stable.warning_one":"1 Gerät mit Warnung","metric.stable_since":"Stabil seit","metric.state.insufficient_data":"Zu wenig Daten","metric.state.no_data":"Keine Daten","metric.state.not_countable":"Nicht zählbar","metric.state.not_supported":"Nicht unterstützt","metric.state.ok":"Werte vorhanden","metric.state.unavailable":"Nicht verfügbar","metric.unanswered.detail":"{count} von {attempts}","metric.unanswered.timeouts":"davon {count} Zeitüberschreitungen","metric.unanswered_requests":"Ohne Antwort","metrics.device_title":"Kennzahlen und Antwortzeit","metrics.load_failed":"Kennzahlen ließen sich nicht laden.","metrics.period":"Zeitraum","metrics.period.14d":"Letzte 14 Tage","metrics.period.1h":"Letzte Stunde","metrics.period.24h":"Letzte 24 Stunden","metrics.period.7d":"Letzte 7 Tage","metrics.period.button.14d":"14 d","metrics.period.button.1h":"1 h","metrics.period.button.24h":"24 h","metrics.period.button.7d":"7 d","metrics.period.short.14d":"letzte 14 Tage","metrics.period.short.1h":"letzte 1 h","metrics.period.short.24h":"letzte 24 h","metrics.period.short.7d":"letzte 7 Tage","metrics.replay":"Replay","metrics.title":"Kennzahlen","nav.devices":"Geräte","nav.devices_short":"Geräte","nav.diagnosis":"Diagnose","nav.diagnosis_short":"Diagnose","nav.events":"Ereignisse","nav.label":"AZD-Navigation","nav.log":"Z2M-Log","nav.map":"Netzwerkkarte","nav.more":"Mehr","nav.more_label":"Weitere Ansichten","nav.overview":"Übersicht","nav.overview_short":"Übersicht","nav.radio":"Funkanalyse","nav.routers":"Router","nav.routers_short":"Router","nav.settings":"Einstellungen","nav.tasks":"Aufgaben","nav.tasks_active":"{count} laufend oder wartend","nav.tests":"Tests","picker.all":"Alle wählen","picker.count":"{selected} von {total} gewählt","picker.empty":"Keine passenden Geräte.","picker.none":"Keine wählen","picker.search":"Geräte suchen","provenance.coordinator":"vom Coordinator","provenance.derived":"berechnet","provenance.estimated":"geschätzt","provenance.measured":"gemessen","radio.attention.restart_failed":"Zigbee2MQTT ({target}) läuft nach dem Energy Scan nicht wieder.","radio.attention.steps":"Starte Zigbee2MQTT von Hand (Add-on bzw. Container) und sieh danach in den Aufgaben nach.","radio.attention.waiting_for_access":"Zigbee2MQTT ({target}) wurde für einen Energy Scan gestoppt; AZD wartet auf die Management-Schnittstelle, um es wieder zu starten.","radio.card.open":"Funkanalyse öffnen","radio.card.title":"Funkkanäle","radio.channel":"Kanal","radio.channel_n":"Kanal {n}","radio.chart.label":"Energie je Kanal: {name}","radio.chart.own":"Betriebskanal {channel} (mit eigenem Zigbee-Verkehr)","radio.chart.own_short":"in Betrieb","radio.chart.table":"Werte als Tabelle","radio.chart.wifi":"Überlappt mit WLAN-Kanal (nach Frequenz, nicht gemessen)","radio.chart.wifi_channel":"Kanal {n}","radio.chart.wifi_short":"WLAN","radio.compare":"Vergleich","radio.compare_chart":"Vergleich der Energie je Kanal: {a} und {b}","radio.compare_line":"{a} ({at}) gegenüber {b} ({bt})","radio.confirm.go":"Zigbee2MQTT stoppen und messen","radio.confirm.name":"Name der Messung","radio.confirm.name_help":"Gib einen eigenen Namen, wenn du die Messung behalten willst; sonst wird sie irgendwann automatisch gelöscht.","radio.confirm.no_control":"In der Zeit lässt sich nichts schalten und Automationen reagieren nicht.","radio.confirm.planned":"AZD meldet die Pause nicht als Ausfall.","radio.confirm.radio_busy":"Eine andere Funkaufgabe läuft; der Scan wartet, bis sie fertig ist.","radio.confirm.radio_free":"Funk frei, keine andere Aufgabe läuft.","radio.confirm.restart":"Danach startet AZD Zigbee2MQTT in jedem Fall wieder, auch nach Fehler oder Abbruch.","radio.confirm.text":"Zigbee2MQTT ist dafür etwa 30 s aus.","radio.confirm.text_last":"Zigbee2MQTT ist dafür aus, beim letzten Mal {duration}.","radio.confirm.title":"Energy Scan starten?","radio.delete":"{name} löschen","radio.delete_confirm":"Löschen","radio.delete_text":"Die Messung „{name}“ vom {time} wird gelöscht.","radio.delete_title":"Messung löschen?","radio.diff":"Differenz ({unit})","radio.diff_help":"Unterschied in Prozentpunkten (erste minus zweite Messung). Kanäle, die in einer Messung fehlen, sind nicht dabei.","radio.diff_title":"Größte Unterschiede","radio.error.bad_answer":"Unerwartete Antwort vom Coordinator","radio.error.connect_failed":"Keine Verbindung zum Coordinator","radio.error.connection_lost":"Verbindung zum Coordinator abgerissen","radio.error.formation_failure":"Coordinator meldet FormationFailure","radio.error.no_answer":"Coordinator antwortet nicht","radio.error.scan_failed":"Coordinator meldet einen Fehlerstatus","radio.error.scan_refused":"Coordinator lehnt den Scan ab","radio.error.scan_timeout":"Scan-Ergebnis kam nicht rechtzeitig","radio.error.start_failed":"Coordinator-Netz ließ sich nicht starten","radio.error.start_timeout":"Coordinator-Netz startete nicht rechtzeitig","radio.error.start_z2m_manually":"Starte Zigbee2MQTT von Hand","radio.failed_not_saved":"Fehlgeschlagene oder abgebrochene Scans werden nicht gespeichert; du findest sie nur in den Aufgaben.","radio.foreign":"Eine andere AZD-Installation arbeitet gerade an diesem Netz (spätestens bis {time}).","radio.head.channel":"Betriebskanal {channel}","radio.head.coordinator":"Coordinator {type}","radio.head.scan":"Energy Scan aller 16 Zigbee-Kanäle","radio.instance":"Instanz","radio.meaning":"Was der Wert bedeutet","radio.meaning.after":"Nachher","radio.meaning.after.text":"Die Pause gilt als geplant. Nach dem Neustart wartet AZD eine Weile, bevor es Geräte wieder als auffällig bewertet.","radio.meaning.limits":"Grenzen","radio.meaning.limits.text":"Momentaufnahme von Sekunden; WLAN, Bluetooth und Mikrowellen schwanken über den Tag.","radio.meaning.own":"Betriebskanal","radio.meaning.own.text":"Enthält deinen eigenen Zigbee-Verkehr und ist deshalb höher.","radio.meaning.quantity":"Messgröße","radio.meaning.quantity.text":"Empfangsenergie je Kanal, kurz vom Coordinator gemessen, auf 0–100 % skaliert.","radio.name_too_long":"Höchstens 80 Zeichen.","radio.never_automatic":"Den Kanal wechselt AZD nie von selbst.","radio.none":"Noch keine Messung gespeichert.","radio.not_measured":"nicht gemessen","radio.occupancy":"Kanalbelegung","radio.offline":"Z2M {duration} gestoppt","radio.over_limit":"Alle {max} gespeicherten Messungen haben einen Namen. Lösch eine oder nimm ihr den Namen, sonst startet kein neuer Scan.","radio.pick":"{name} zum Vergleich auswählen","radio.quietest":"Ruhigste Kanäle dieser Messung: {channels}.","radio.reason.coordinator_address_unknown":"Die Adresse des Coordinators ist unbekannt. Gib sie beim Einrichten an.","radio.reason.coordinator_not_accessible":"AZD kommt nicht an den Coordinator (z. B. gehört der USB-Stick dem Zigbee2MQTT-Add-on).","radio.reason.coordinator_not_zstack":"Der Energy Scan geht nur mit Z-Stack-Coordinators.","radio.reason.intervention_open":"Zigbee2MQTT ist nach einem früheren Energy Scan noch nicht zurück.","radio.reason.no_bridge_info":"Noch keine Bridge-Information von Zigbee2MQTT.","radio.reason.no_way":"Diese Installation kann Zigbee2MQTT nicht anhalten; in Home Assistant geht das nur mit Supervisor und Zigbee2MQTT-Add-on.","radio.reason.not_set_up":"Keine Management-Schnittstelle eingerichtet. Ein Admin kann sie unter „Einrichten“ wählen.","radio.reason.replay":"Im Replay geht das nicht.","radio.reason.way_not_offered":"Der eingerichtete Weg geht in dieser Betriebsart nicht.","radio.recommend.available":"Kanäle mit dem niedrigsten Höchstwert über {scans} Messungen: {channels}.","radio.recommend.missing":"Für eine Kanalempfehlung braucht AZD Messungen zu verschiedenen Tageszeiten: {scans} von {required} Messungen, {windows} von {required_windows} Tageszeiten.","radio.rename":"{name} umbenennen","radio.rename_text":"Leer lassen entfernt den Namen.","radio.rename_title":"Messung umbenennen","radio.running":"Energy Scan läuft: {stage}.","radio.running_label":"Fortschritt des Energy Scans","radio.saved":"Gespeicherte Messungen","radio.saved_help":"Wähl zwei zum Vergleichen; tipp auf den Namen, um sie anzuzeigen.","radio.scan_line":"Messung: „{name}“ · {time} · Energie je Kanal, relativ 0–100 %","radio.setup.addon":"Zigbee2MQTT-Add-on","radio.setup.coordinator":"Adresse des Coordinators (optional)","radio.setup.coordinator_help":"z. B. tcp://192.0.2.10:6638 oder /dev/ttyUSB0. Leer: aus der Konfiguration von Zigbee2MQTT.","radio.setup.max_scans":"Höchstens gespeicherte Messungen","radio.setup.min_scans":"Messungen für eine Empfehlung","radio.setup.min_windows":"Tageszeitfenster für eine Empfehlung","radio.setup.open":"Einrichten","radio.setup.text":"Darüber stoppt AZD Zigbee2MQTT für den Energy Scan und startet es danach wieder. Ohne Einrichtung gibt es keinen Energy Scan.","radio.setup.title":"Management-Schnittstelle","radio.setup.way":"Weg","radio.setup.way.ha_supervisor":"Home Assistant Supervisor (Add-on)","radio.setup.way.none":"Keine (Energy Scan aus)","radio.setup.way_help":"Wie AZD Zigbee2MQTT stoppt und startet.","radio.snapshot":"Eine Messung ist eine Momentaufnahme.","radio.stage.checking":"Zustand prüfen","radio.stage.restarting":"Zigbee2MQTT starten","radio.stage.saving":"Messung speichern","radio.stage.scanning":"Kanäle messen ({sweep} von {sweeps})","radio.stage.stopping":"Zigbee2MQTT stoppen","radio.start":"Energy Scan starten","radio.state.unavailable":"Energy Scan nicht verfügbar: {reason}","radio.state.unsupported":"Energy Scan nicht unterstützt: {reason}","radio.tag.compare":"Vergleich","radio.tag.shown":"angezeigt","radio.to_tasks":"In den Aufgaben ansehen","radio.unit.pp":"Prozentpunkte","radio.warn":"Für den Scan ist Zigbee2MQTT kurz aus. AZD startet es danach in jedem Fall wieder, auch nach Fehler oder Abbruch.","radio.warn_last":"Für den Scan ist Zigbee2MQTT kurz aus, beim letzten Mal {duration}. AZD startet es danach in jedem Fall wieder, auch nach Fehler oder Abbruch.","read.answered_after":"Erste Antwort nach {value} (ab dem Senden gemessen)","read.button":"Vom Gerät abrufen","read.cancel":"Abbrechen","read.counts":"{answered} von {total} Werten beantwortet, {failed} fehlgeschlagen","read.failed_names":"Fehlgeschlagen: {names}","read.not_answered":"Keine Antwort erhalten","read.nothing_readable":"Für dieses Gerät ist kein Wert abrufbar. AZD prüft nur, ob es antwortet.","read.progress":"{sent} von {total} Werten angefragt","read.reason":"Grund: {reason}","read.reason.aps_no_ack":"Gerät hat den Empfang nicht bestätigt","read.reason.channel_access_failure":"Funkkanal belegt (Störung)","read.reason.delivery_failed":"Zustellung fehlgeschlagen","read.reason.internal":"Interner Fehler, Details im Protokoll","read.reason.mac_no_ack":"Der nächste Funkpartner hat nicht bestätigt","read.reason.no_answer":"Keine Antwort in der Wartezeit","read.reason.no_route":"Der Coordinator kennt keinen Weg zum Gerät","read.reason.not_awake":"Das Gerät hat sich in der Wartezeit nicht gemeldet","read.reason.not_in_inventory":"Gerät ist nicht mehr im Inventar","read.reason.not_readable":"Zigbee2MQTT kennt keine abrufbaren Werte für dieses Gerät","read.reason.not_sent":"Konnte nicht gesendet werden","read.reason.other":"Anderer Fehler","read.reason.timeout":"Zeitüberschreitung","read.reason.transaction_expired":"Nachricht beim Parent verfallen (schläft das Gerät?)","read.reason.unsupported_attribute":"Das Gerät kennt diesen Wert nicht","read.reason.wake_limit":"Gerät schläft, und es warten schon zu viele Geräte aufs Aufwachen","read.state.answered":"Gerät hat geantwortet","read.state.cancelled":"Abgebrochen","read.state.expired":"Gerät ist nicht aufgewacht","read.state.failed":"Abfrage fehlgeschlagen","read.state.no_answer":"Keine Antwort","read.state.not_readable":"Nichts abrufbar","read.state.running":"Gerät wird gefragt …","read.state.waiting":"Wird gefragt, sobald es aufwacht","read.unanswered_names":"Ohne Antwort: {names}","read.values_hint":"Aktualisiert Signal und „zuletzt gehört“. Die abgerufenen Werte selbst siehst du in Zigbee2MQTT oder Home Assistant.","read.waiting_until":"Das Gerät schläft. AZD fragt sofort, wenn es sich meldet (bis {time}). Eine Taste am Gerät weckt es meist.","recording.chosen":"{count} Geräte gewählt.","recording.duration":"Dauer","recording.duration_hint":"Ganze Stunden von 1 bis {max}, vorgeschlagen {default}.","recording.export":"Mitschnitt exportieren","recording.export_instance":"Mitschnitt von {name} exportieren","recording.exported_none":"noch keine Instanz","recording.fact.ends":"Endet spätestens","recording.fact.exported":"Vollständig exportiert","recording.fact.keep_until":"Behalten bis","recording.fact.last":"Letzter Mitschnitt","recording.fact.limit":"Größengrenze","recording.fact.max_duration":"Höchstdauer","recording.fact.observations":"Messwerte","recording.fact.runtime":"Laufzeit","recording.fact.scope":"Umfang","recording.fact.space":"Platzbedarf (geschätzt)","recording.fact.started":"Gestartet","recording.fact.state":"Zustand","recording.fact.stopped":"Beendet","recording.intro":"Hält alles fest, was in einem Zeitraum passiert, damit du einen Fehler später genau nachstellen oder als Testdaten weitergeben kannst. Die Daten bleiben, bis du sie exportierst oder freigibst, höchstens {keep} Tage.","recording.keeps_running":"Läuft weiter, auch wenn du die Seite schließt.","recording.limit_hint":"Höchstens {limit}. Stoppt an der Grenze, ohne etwas zu löschen.","recording.load_error":"Der gespeicherte Mitschnitt-Zustand war nicht lesbar; ein früherer Mitschnitt ist freigegeben.","recording.not_persistent":"Ohne Datenbank geht der Mitschnitt beim nächsten Neustart verloren.","recording.outcome.discarded":"freigegeben","recording.outcome.expired":"Frist abgelaufen","recording.outcome.exported":"exportiert und freigegeben","recording.read_only":"Starten, Beenden und Exportieren nur für Administratoren.","recording.reason.duration":"Höchstdauer erreicht","recording.reason.manual":"von Hand beendet","recording.reason.size":"Größengrenze erreicht","recording.release":"Freigeben","recording.release_note":"Ohne dein Zutun wird er am {time} freigegeben.","recording.release_text":"Die Daten werden dann wie alle anderen nach der normalen Aufbewahrungszeit gelöscht. Exportiere vorher, was du brauchst.","recording.release_title":"Mitschnitt freigeben?","recording.released":"Freigegeben; es gilt wieder die normale Aufbewahrung.","recording.replay":"Im Replay gibt es keinen Mitschnitt; Testdaten exportieren geht trotzdem.","recording.scope":"Umfang","recording.scope_all":"Alle Geräte aller Instanzen","recording.scope_choose":"Ausgewählte Geräte","recording.scope_selected":"{count} ausgewählte Geräte","recording.space":"{used} von {max} ({percent} %)","recording.start":"Mitschnitt starten","recording.started":"Mitschnitt läuft.","recording.state.idle":"Kein Mitschnitt","recording.state.recording":"Läuft","recording.state.stopped":"Beendet, Daten werden behalten","recording.stop":"Mitschnitt beenden","recording.stop_text":"Das bisher Mitgeschnittene bleibt erhalten, bis du es exportierst oder freigibst, höchstens {days} Tage.","recording.stop_title":"Mitschnitt beenden?","recording.stopped":"Mitschnitt beendet.","recording.title":"Mitschnitt","refresh.failed":"Nicht aktualisiert: {sources}. Der Rest ist aktuell.","route.auto_period":"Die Route wechselt oft ({changes}-mal in 2 h), deshalb zeigt die Ansicht 2 h. Häufige Wechsel heißen meist: mehrere gleich gute oder lauter schwache Wege.","route.before_first":"vor dem ersten Route Record","route.chain.direct":"direkt","route.chain_line":"{hops} Hops · {share} · {records}× · {time}","route.changes":"Letzte Wechsel","route.changes.all":"Alle {count} Wechsel anzeigen","route.changes.from":"Bisher","route.changes.held":"Dauer bisher","route.changes.less":"Weniger Wechsel anzeigen","route.changes.time":"Zeit","route.changes.to":"Neu","route.claim":"{source}: {value} ({time})","route.current":"aktuell","route.deviates_banner":"Route zeitweise vermutlich veraltet: In {minutes} Minuten ({pct} %) kam die Nachricht über ein anderes letztes Relais als erwartet. Route Records kommen nur bei Änderungen.","route.direct":"direkt (ohne Relais)","route.estimated_hops":"geschätzte Hop-Zahl","route.fact.differs":"weicht ab – Route möglicherweise veraltet","route.fact.differs_now":"weicht ab","route.fact.direction":"Richtung Gerät → Coordinator; der Rückweg ist bestenfalls vermutlich derselbe","route.fact.fits":"passt zur Route","route.fact.hops":"Hops","route.fact.last_hop":"Last Hop","route.fact.older":"älter als der Route Record; der neuere gilt","route.fact.parent":"Parent","route.fact.parent_na":"entfällt (Router leiten selbst weiter)","route.fact.parent_none":"keine Quelle nennt ihn","route.fact.path":"Pfad","route.fact.path_last_hop":"unvollständig: kein Route Record, nur der letzte Hop","route.fact.path_route":"Route Record {time} · {ago}","route.fact.path_unknown":"unbekannt: keine Pfaddaten","route.fact.searches":"Routensuchen","route.fact.searches_value":"{count} Bestätigungen „keine Route“ im Zeitraum","route.fact.signal":"Signal je Hop","route.fact.signal_measured":"{count} von {total} Abschnitten gemessen","route.fact.superseded":"Die letzte Route ({chain}) ist nur noch die zuletzt bekannte: Die meisten späteren Nachrichten kamen über ein anderes letztes Relais.","route.history":"Verlauf der Route","route.history_empty":"Keine Pfaddaten im Zeitraum.","route.history_incomplete":"Rohdaten gibt es erst ab {from}. Davor zeigt der Verlauf nur die damals gültige Route; einzelne Wechsel stehen unter „Letzte Wechsel“.","route.history_range":"{from} – {to}","route.hop_label":"Hop {n}","route.hop_label_unnumbered":"Hop","route.hops.no_data":"keine Daten im Zeitraum","route.hops.not_supported":"nicht unterstützt (Sammler liefert keinen letzten Hop)","route.hops.source.direct":"gemessen","route.hops.source.estimated":"geschätzt","route.hops.source.route":"geschätzt, durch Route Records bestätigt","route.hops.value":"{hops} ({relays} Relais)","route.hops_label":"Hop {from}–{to}","route.last_hop_line":"{count}× gehört · zuletzt {time}","route.legend.current":"aktuelle Kette","route.legend.deviates":"Last Hop weicht ab","route.legend.former":"frühere Kette","route.legend.last_hop_minute":"Nachricht kam über dieses letzte Relais (je Minute)","route.legend.match":"Last Hop passt","route.legend.no_chain":"Ohne Route Record ist keine Relaiskette bekannt.","route.legend.no_route":"Last Hop, Route unbekannt","route.legend.record":"Route Record bestätigt Kette","route.legend.unknown":"Route unbekannt","route.link.coordinator_origin":"vom Coordinator gemessen, Mittel aus {count} Nachrichten im Zeitraum","route.link.hears":"{owner} meldet {other} mit LQI {value}","route.link.not_reported":"{owner} meldet {other} nicht","route.link.table_origin":"Nachbartabelle · {ago}","route.link.weaker":"schwächere Richtung","route.load_failed":"Der Weg zum Coordinator ließ sich nicht laden.","route.lqi.good":"gut","route.lqi.medium":"mittel","route.lqi.strong":"stark","route.lqi.weak":"schwach","route.lqi_value":"LQI {value}","route.node.coordinator":"Coordinator","route.node.device_line":"Gerät · {role}","route.node.last_hop":"Last Hop","route.node.relay":"Relais {n}","route.node.relay_unnumbered":"Relais","route.node.target":"Ziel","route.node.unknown":"unbekannt","route.node.unresolved":"unbekanntes Gerät (Adresse {address})","route.not_supported":"Hops und letzter Hop gibt es hier nicht: Der Sammler dieses Coordinators liefert sie nicht. Der Weg bleibt unbekannt, die übrige Diagnose läuft weiter.","route.parent":"Parent","route.parent_hint":"Kein Parent bekannt: Weder Route Record noch Beitrittsmeldung nennen ihn, und ohne Kartenscan gibt es keine Nachbartabellen. Bei schlafenden Batteriegeräten ist das häufig und allein kein Fehler. Zuletzt gehört {heard}.","route.parent_hint_tables":"Kein Parent bekannt: Weder Route Record noch Beitrittsmeldung nennen ihn, und keine Nachbartabelle des letzten Kartenscans führt das Gerät als Kind. Bei schlafenden Batteriegeräten ist das häufig und allein kein Fehler. Zuletzt gehört {heard}.","route.parent_presumed":"Parent (vermutet)","route.path_label":"Weg vom Gerät zum Coordinator","route.period":"Zeitraum des Wegs","route.period.14d":"14 d","route.period.1h":"1 h","route.period.24h":"24 h","route.period.2h":"2 h","route.period.7d":"7 d","route.period.custom":"im gewählten Zeitraum","route.rare":"Seltene Wege ({count})","route.receiver_hears":"{receiver} hört {sender}","route.reliability.confirmed":"gemessen","route.reliability.contradictory":"widersprüchlich","route.reliability.possibly_stale":"möglicherweise veraltet","route.reliability.suspected":"vermutet","route.reliability.unknown":"unbekannt","route.reverse_unknown":"Gegenrichtung unbekannt","route.role.coordinator":"Coordinator","route.role.end_device":"Endgerät","route.role.router":"Router","route.role.unknown":"Rolle unbekannt","route.section_unknown":"unbekannt – {why}","route.select_chain":"Diese Route im Weg zeigen","route.selected":"ausgewählt","route.selected_banner":"Frühere Route: gültig {from} bis {to} laut Route Record.","route.show_current":"Aktuelle Route zeigen","route.signal_unknown":"Signal unbekannt","route.source.join":"Beitrittsmeldung","route.source.last_hop":"Last Hop am Coordinator","route.source.neighbor_table":"Nachbartabelle","route.source.none":"ohne Quelle","route.source.route_record":"Route Record","route.source.routing_table":"Routingtabelle","route.sources_note":"Quellen: Route Record (vom Gerät zum Coordinator, nur bei Änderung), letzter Hop am Coordinator, Beitrittsmeldung. Nachbartabellen kommen erst mit dem Kartenscan.","route.stripe":"Last Hop am Coordinator (je Minute)","route.stripe_line":"{minutes} Minuten mit Empfang · {deviating}× abweichend","route.subtitle":"Gerät → Parent → Relais → Coordinator","route.suspected.last_hop_estimated_two_hops":"nur vermutet: Nach der geschätzten Hop-Zahl lief es über genau ein Relais; kein Route Record bestätigt das","route.tile.chains":"Ketten","route.tile.chains_sub":"verschiedene Relaisketten","route.tile.changes":"Wechsel","route.tile.changes_many":"mindestens {count}","route.tile.changes_sub":"in {period}","route.tile.hops":"Hops","route.tile.hops_sub":"kürzeste bis längste Route","route.tile.phase":"Längste Phase","route.tile.phase_sub":"ohne Wechsel","route.title":"Weg zum Coordinator","route.unknown_hops":"unbekannt ({count} Hops)","route.unknown_hops_none":"unbekannt (Hop-Zahl unbekannt)","route.via_last_hop":"über {name} (Last Hop)","route.why.insufficient_data":"zu wenig Daten","route.why.needs_neighbor_or_routing_table":"Nachbartabellen kommen erst mit dem Kartenscan","route.why.no_data":"keine Daten im Zeitraum","route.why.no_frame_with_last_hop":"keine Nachricht mit letztem Hop","route.why.no_link_quality":"keine Linkqualität gemessen","route.why.no_path_data":"keine Pfaddaten im Zeitraum","route.why.no_route_record":"ohne Route Record sind die Zwischenstationen unbekannt","route.why.not_heard_directly_only":"der Sender kam nicht nur direkt beim Coordinator an","route.why.not_measured":"Nachbartabelle ohne LQI-Wert","route.why.not_reported":"keine der beiden Seiten meldet die andere in ihrer Nachbartabelle","route.why.not_supported":"nicht unterstützt","route.why.unavailable":"nicht verfügbar","route.why.unknown":"Grund unbekannt","routers.basis":"Zeitraum {period} · Grundlage: {devices} Geräte mit Wegdaten, {frames} Nachrichten, davon {direct} direkt","routers.basis_period":"Zeitraum {period}","routers.bottleneck":"Engpass","routers.bottleneck_banner":"Engpass: {uses} von {devices} Geräten mit Wegdaten hängen an {name} (mehr als {pct} %).","routers.card.bar":"{share} der Geräte mit Wegdaten","routers.card.basis":"Zeitraum {period} · Grundlage: {devices} Geräte mit Wegdaten","routers.card.open":"Alle Router","routers.card.title":"Aktive Router","routers.col.link":"Verbindung","routers.col.rtt":"Antwortzeit","routers.col.usage":"Nutzung","routers.critical":"Kritisch abhängig (Netzgeräte: {count}): Sie hängen an genau einem Router, ein anderer Weg war im Zeitraum nicht zu sehen.","routers.critical_chip":"{count} kritisch abhängig","routers.critical_hints":"Endgeräte mit nur einem Router: {count}. Bei Endgeräten mit einem Parent ist das normal.","routers.critical_on":"hängt nur an {router}","routers.dependency.dependent":"abhängig","routers.dependency.occasional":"gelegentlich","routers.dev.count":"Nachrichten","routers.dev.count_value":"{count} von {total}","routers.dev.critical":"kritisch: kein anderer Weg","routers.dev.dependency":"Abhängigkeit","routers.dev.last":"zuletzt","routers.dev.name":"Gerät","routers.dev.share":"Anteil","routers.load_failed":"Router-Nutzung ließ sich nicht laden.","routers.no_devices":"Keine Geräte im Zeitraum.","routers.none_with_traffic":"Kein Router war im Zeitraum letzter Hop.","routers.note":"Nutzung = Nachrichten, die mit diesem Router als letztem Hop beim Coordinator ankamen. Route Records zählen nicht. Abhängig heißt: mindestens {share} % Anteil, {messages} Nachrichten und genutzt in den letzten {hours} h (einstellbar).","routers.note.no_forwarded_traffic_observed":"kein weitergeleiteter Verkehr beobachtet","routers.note.seen_only_in_route_records":"nur als Zwischenrelais in Route Records gesehen","routers.open_router":"{name} öffnen","routers.rtt_value":"Median {p50} · p95 {p95}","routers.state.no_data":"Zu wenig Daten: Im Zeitraum kam keine Nachricht mit letztem Hop. Die Router können trotzdem weiterleiten.","routers.state.not_supported":"Router-Nutzung nicht unterstützt: Der Sammler dieses Coordinators liefert keinen letzten Hop (z. B. EmberZNet). Verbindungsqualität und Antwortzeit siehst du trotzdem.","routers.title":"Router","routers.unresolved":"Unbekannte letzte Relais","routers.unresolved_line":"{count} Nachrichten","routers.usage":"{observed} von {devices} Geräten · {uses} abhängig","routers.without":"Ohne beobachteten Verkehr","rssi.source":"RSSI am Coordinator, letzte Nachricht (Gerätetabelle über ZeroStack, gelesen {ago})","rssi.value":" · RSSI {value}","scenes.title":"Szenen","scenes.unnamed":"Szene {id}","settings.collector":"Sammler","settings.collector.auto":"Sammler automatisch aktualisieren","settings.collector.auto_help":"Läuft in Zigbee2MQTT eine andere Sammler-Version als die mitgelieferte, installiert AZD nach kurzer Wartezeit selbst die passende. Gilt für alle Instanzen; ist kein Sammler installiert oder wurde er von Hand geändert, passiert nichts. Je AZD-Version höchstens ein Versuch; das Ergebnis steht unten bei der Instanz.","settings.collector.auto_title":"Automatisch aktualisieren","settings.collector.help":"Der Sammler ist eine Erweiterung in Zigbee2MQTT. Installieren, Aktualisieren und Entfernen ändern nur Zigbee2MQTT und erzeugen keinen Funkverkehr.","settings.export":"Export und Mitschnitt","settings.info":"Info","settings.instances":"Instanzen","settings.profiles":"Diagnoseprofile","settings.storage":"Speicher","settings.system":"System","settings.z2m":"Zigbee2MQTT","settings.z2m.help":"Log-Level und Neustart von Zigbee2MQTT. Angezeigt wird, was Zigbee2MQTT bestätigt hat.","source.device_get":"Gerätedetails","source.device_list":"Geräteliste","source.event_list":"Ereignisse","source.instances":"Instanzen","source.other":"weitere Daten","source.status":"Systemzustand","source.storage":"Speicher-Einstellungen","source_of.azd":"in AZD gespeichert","source_of.collector":"vom Sammler beobachtet","source_of.ha":"aus Home Assistant","source_of.inventory":"aus dem Zigbee2MQTT-Inventar","source_of.none":"keine Quelle","source_of.z2m":"von Zigbee2MQTT gemeldet","state.as_of":"Stand: {time}","state.loading":"Wird geladen …","state.read_only":"Nur lesen: Ändern dürfen nur Administratoren.","state.stale":"veraltet","storage.buffered":"Noch nicht geschrieben","storage.dropped":"Verworfen (Puffer voll)","storage.effective":"Tatsächlich: {value} {unit} – die Größengrenze hat gekürzt.","storage.failure":"Grund","storage.intro":"Wie lange AZD Messwerte und Ereignisse behält und wie groß die Datenbank werden darf. Gilt ohne Neustart.","storage.profile":"Profil","storage.profile.custom":"Eigene Werte","storage.profile.sd_card":"SD-Karte schonen","storage.profile.sd_card_price":"Rohdaten 24 h, Schreiben alle {minutes} min. Nach einem harten Absturz fehlen bis zu {minutes} Minuten Daten.","storage.profile.standard":"Standard","storage.invalid":"Gib ganze Zahlen ein.","storage.last_flush":"Zuletzt geschrieben","storage.oldest_events":"Ältestes Ereignis","storage.oldest_raw":"Ältester Rohwert","storage.range":"erlaubt {min} bis {max} {unit}","storage.saved":"Gespeichert.","storage.set_aside":"Beschädigte Datei beiseitegelegt","storage.setting.buffer_limit":"Puffergrenze","storage.setting.event_retention_days":"Ereignisse aufbewahren","storage.setting.flush_interval_s":"Schreibintervall","storage.setting.max_size_mb":"Größengrenze der Datenbank","storage.setting.raw_retention_hours":"Rohdaten aufbewahren","storage.setting.rollup_1h_retention_days":"Stundenwerte aufbewahren","storage.setting.rollup_5m_retention_days":"5-Minuten-Werte aufbewahren","storage.shorter_text":"Ältere Daten werden beim nächsten Aufräumen endgültig gelöscht.","storage.shorter_title":"Aufbewahrung verkürzen?","storage.title":"Speicher","storage.used":"Belegter Speicher","storage.used_of":"{used} von {max} belegt","sys.active_tasks":"Aktive Aufgaben","sys.background":"Hintergrundprüfungen","sys.background.help":"Fragt Geräte mit Netzstrom regelmäßig kurz ab, damit auffällt, wenn eines nicht mehr antwortet. Kostet etwas Funkverkehr; Batteriegeräte werden nie geweckt. Ein Profil kann Geräte ausnehmen.","sys.background.hour":"1 Stunde","sys.background.hours":"{count} Stunden","sys.background.interval":"Jedes Gerät höchstens alle","sys.background.switch":"Hintergrundprüfungen aktiv","sys.capabilities":"Fähigkeiten","sys.capabilities.value":"{available} verfügbar · {limited} eingeschränkt · {unsupported} nicht unterstützt","sys.cause.bridge_state_offline":"Zigbee2MQTT ist offline","sys.cause.bridge_state_online":"Zigbee2MQTT ist wieder online","sys.cause.broker_disconnected":"Broker getrennt","sys.cause.no_batch_since_install":"seit der Installation kein Paket","sys.cause.no_collector_batch":"kein Paket vom Sammler","sys.cause.z2m_offline":"Zigbee2MQTT offline","sys.collector.installed_no_data":"Installiert, aber keine Daten","sys.collector.quiet":"Keine Daten mehr","sys.collector.receiving":"Daten kommen an","sys.collector.setting_up":"Wird eingerichtet","sys.collector.unknown":"Unbekannt","sys.coordinator":"Coordinator","sys.core":"AZD","sys.database":"Datenbank","sys.diag_settings":"Diagnose-Einstellungen","sys.disk_life":"Verschleiß des Datenträgers laut Supervisor","sys.disk_life.none":"keine Angabe (nur Home Assistant OS mit Supervisor meldet ihn)","sys.dropped":"{count} Nachricht(en) verworfen","sys.errors":"Interne Fehler","sys.errors.core":"{failures} in der Eigendiagnose","sys.errors.value":"Verarbeitung {ingest} · Eigendiagnose {infra} · Bewertung {diagnosis}","sys.gaps":"Erkannte Lücken","sys.gaps.last":"letzte {time}","sys.gaps.value":"{batches} Pakete verloren · {events} Ereignisse im Sammler verworfen · {transport} Nachrichten im Transport verworfen","sys.interface.diagnostics":"Diagnose-Schnittstelle (Sammler)","sys.interface.management":"Management-Schnittstelle","sys.last_telemetry":"Letzte Telemetrie","sys.management.available":"verfügbar","sys.management.not_set_up":"nicht eingerichtet","sys.management.unavailable":"nicht verfügbar","sys.management.unsupported":"nicht unterstützt","sys.medium":"Speichermedium","sys.medium.emmc":"eMMC","sys.medium.hdd":"Festplatte","sys.medium.hint":"Auf diesem Speicher schont das Profil „SD-Karte schonen“ den Datenträger: Rohdaten {hours} h, Schreiben alle {minutes} min. AZD ändert nichts von selbst.","sys.medium.hint_link":"Profil wählen","sys.medium.nvme":"NVMe","sys.medium.profile_active":"Profil „SD-Karte schonen“ ist aktiv.","sys.medium.sd_card":"SD-Karte","sys.medium.ssd":"SATA-SSD","sys.medium.uncertain":"Erkennung unsicher","sys.medium.unknown":"Unbekannt","sys.medium.usb":"USB (Art nicht sicher erkennbar)","sys.medium.virtual":"Virtuelles Laufwerk","sys.messages":"Nachrichten pro Minute","sys.messages.too_little":"zu wenig Daten: erst {covered} von {window} Minuten","sys.messages.value":"MQTT {mqtt} · Sammler-Beobachtungen {collector}","sys.mode.production":"Betrieb","sys.mode.replay":"Wiedergabe","sys.mode.test":"Test","sys.no_data":"Keine Eigendiagnose verfügbar.","sys.origin.decision":"Nutzerentscheidung","sys.origin.former":"aus dem Altprojekt","sys.origin.new":"Annahme","sys.processing":"Verarbeitung in AZD","sys.processing.value":"{p50} ms typisch · {p95} ms schlechteste","sys.queue":"Warteschlange","sys.queue.none":"nicht verfügbar (keine eigene Warteschlange oder nicht verbunden)","sys.queue.value":"{queued} von höchstens {limit} Nachrichten warten","sys.threshold.azd_gap_min_s":"AZD-Stillstand als Lücke ab","sys.threshold.bridge_busy_p99_ms":"Zigbee2MQTT ausgelastet ab (p99)","sys.threshold.bridge_late_min_samples":"Zigbee2MQTT langsam: Mindestwerte","sys.threshold.bridge_late_p95_ms":"Zigbee2MQTT langsam ab (p95)","sys.threshold.capture_silence_s":"„Keine Daten“ nach Stille von","sys.threshold.changed":"geändert","sys.threshold.collector_setup_s":"Sammler: Einrichtungszeit","sys.threshold.coordinator_check_timeout_s":"Frist der Routerprüfung","sys.threshold.default":"Standard {value}","sys.threshold.flags_window_min":"Netzhinweise: Fenster","sys.threshold.hang_baseline_min":"Hänger: Vergleichszeitraum","sys.threshold.hang_baseline_min_frames":"Hänger: Mindestverkehr im Vergleich","sys.threshold.hang_failed_pct":"Hänger: Anteil fehlgeschlagener Sendungen","sys.threshold.hang_frame_rate_pct":"Hänger: Funkverkehr unter","sys.threshold.hang_min_sends":"Hänger: Mindestzahl Sendungen","sys.threshold.hang_srsp_timeouts":"Hänger: SRSP-Zeitüberschreitungen","sys.threshold.hang_window_min":"Hänger: Fenster","sys.threshold.health_check_timeout_s":"Frist der Erreichbarkeitsprüfung","sys.threshold.health_stale_min":"bridge/health veraltet nach","sys.threshold.host_duplicates_min":"Host: doppelte Sendungen","sys.threshold.host_rejections_min":"Host: Parameter-Ablehnungen","sys.threshold.host_window_min":"Host: Fenster","sys.threshold.mass_outage_min_devices":"Massenausfall: Mindestzahl Geräte","sys.threshold.mass_outage_pct":"Massenausfall: Anteil der Geräte","sys.threshold.mass_outage_window_s":"Massenausfall: Zeitfenster","sys.threshold.mqtt_slow_min_samples":"MQTT langsam: Mindestwerte","sys.threshold.mqtt_slow_p95_ms":"MQTT langsam ab (p95)","sys.threshold.stabilization_min":"Stabil nach","sys.thresholds":"Grenzwerte für Infrastrukturprobleme","sys.thresholds.help":"Ab wann AZD das Problem bei der Infrastruktur sieht statt bei einzelnen Geräten. Bei jedem Wert steht, woher er kommt.","sys.thresholds.invalid":"{name}: Gib eine ganze Zahl ein.","sys.thresholds.kept":"Die bisherigen Werte gelten weiter.","sys.thresholds.reset":"Alle auf Standard","sys.thresholds.saved":"Gespeichert.","sys.version":"Version","sys.versions":"Versionen","sys.versions.value":"Sammler {collector} · Zigbee2MQTT {z2m} · herdsman {herdsman} · Coordinator-Firmware {firmware}","sys.warning.collector_copy":"Zweiter Sammler unter anderem Namen ({names}); womöglich läuft der alte","sys.warnings":"Warnungen","sys.warnings.none":"keine","sys.writes":"Schreibmenge","sys.writes.reason.not_readable":"nicht lesbar","sys.writes.reason.too_little_data":"noch zu wenig Daten","sys.writes.value":"{amount} pro Tag (ganzes Laufwerk)","sys.zerostack":"ZeroStack-Telemetrie","sys.zerostack.check":"Auf ZeroStack prüfen","sys.zerostack.check_failed":"letzte Prüfung ohne Antwort des Coordinators","sys.zerostack.checked":"geprüft {time}","sys.zerostack.dup_failed":"letzter Abruf der Duplikatzähler gescheitert ({reason})","sys.zerostack.dup_off":"Duplikatzähler nach drei Fehlern abgeschaltet","sys.zerostack.dup_paused":"Duplikatzähler gerade nicht abrufbar ({reason}); nächster Versuch {time}","sys.zerostack.help":"Zusätzliche Messwerte direkt aus einer ZeroStack-Firmware. „Auf ZeroStack prüfen“ fragt den Coordinator einmal, ohne Funkverkehr.","sys.zerostack.help_on":"ZeroStack erkannt. Eingeschaltet meldet der Coordinator Wiederholungen und Signal beim ersten Funksprung, seine Gerätetabelle und verworfene Duplikate. Kein zusätzlicher Funkverkehr.","sys.zerostack.history":"Verlauf laut Coordinator (ZeroStack)","sys.zerostack.history.chart":"Anteil wiederholter Frames je {step}, höchster Wert {max}","sys.zerostack.history.device":"{name}: {retried} wiederholt · {noack} ohne ACK ({sent} Frames)","sys.zerostack.history.dup":"{n} Duplikate verworfen","sys.zerostack.history.empty":"In diesem Zeitraum noch keine gespeicherten Werte.","sys.zerostack.history.incomplete":"Ältere Werte sind schon gelöscht; vollständig ab {time}.","sys.zerostack.history.dropped":"Lücke: {n} Werte ließen sich nicht speichern (Puffer voll oder Schreibfehler).","sys.zerostack.history.rssi":"ACK-RSSI Ø {mean}, schwächster {min}","sys.zerostack.history.summary":"{sent} Frames gesendet · {retried} mit Wiederholung · {noack} ohne ACK","sys.zerostack.history.unavailable":"Verlauf gerade nicht abrufbar.","sys.zerostack.history.worst":"Meiste Wiederholungen","sys.zerostack.no_answer":"Der Sammler hat nicht rechtzeitig geantwortet. Der Zustand erscheint, sobald er sich meldet.","sys.zerostack.nodes":"{n} Geräte beim Coordinator","sys.zerostack.overflow":"Duplikatzähler übergelaufen: {n} nicht erfasst (24 h)","sys.zerostack.read_error.cursor":"Seitenfolge der Antwort fehlerhaft","sys.zerostack.read_error.malformed":"unerwartete Antwort","sys.zerostack.read_error.pages":"zu viele Seiten","sys.zerostack.read_error.slow_answer":"Antwort kam zu spät","sys.zerostack.read_error.status":"Coordinator meldet Status {status}","sys.zerostack.read_error.timeout":"keine Antwort","sys.zerostack.reason.collector_outdated":"Sammler zu alt, aktualisiere ihn","sys.zerostack.reason.no_collector":"kein Sammler","sys.zerostack.reason.not_zerostack":"Coordinator ohne ZeroStack","sys.zerostack.reason.not_zstack":"nur mit Z-Stack-Coordinator","sys.zerostack.reason.waiting":"warte auf den Sammler","sys.zerostack.state.error":"Fehler","sys.zerostack.state.not_checked":"nicht geprüft","sys.zerostack.state.off":"aus","sys.zerostack.state.on":"an","sys.zerostack.state.refused":"abgelehnt (bis Neustart aus)","sys.zerostack.state.starting":"wird eingeschaltet","sys.zerostack.state.unavailable":"nicht verfügbar","sys.zerostack.state.unsupported":"vom Coordinator nicht unterstützt","sys.zerostack.switch":"Telemetrie einschalten","sys.zerostack.topo":"Gerätetabelle gelesen {time}","sys.zerostack.topo_failed":"letzter Abruf der Gerätetabelle gescheitert ({reason})","sys.zerostack.topo_off":"Gerätetabelle nach drei Fehlern abgeschaltet","sys.zerostack.topo_paused":"Gerätetabelle des Coordinators gerade nicht abrufbar ({reason}); nächster Versuch {time}","task.type.background_check":"Hintergrundprüfung","task.type.device_read":"Vom Gerät abrufen","task.type.device_test":"Gerätetest","task.type.e2e_test":"Ende-zu-Ende-Test","task.type.energy_scan":"Energy Scan","task.type.network_map":"Netzwerkkarte","task.type.network_test":"Routertest","task.type.wake_test":"Wake-up-Test","tasks.all_history":"Ganzer Verlauf","tasks.cancel":"Abbrechen","tasks.cancel_label":"{task} abbrechen","tasks.cancelled.instance_stopped":"abgebrochen (Instanz neu geladen oder entfernt)","tasks.cancelled.restart":"abgebrochen (Neustart)","tasks.cancelled.user":"abgebrochen (von Hand)","tasks.col.duration":"Dauer","tasks.col.result":"Ergebnis","tasks.col.scope":"Umfang","tasks.col.time":"Zeit","tasks.col.type":"Art","tasks.details":"Details","tasks.details_label":"Details zu {task}","tasks.duration.min_s":"{min} min {s} s","tasks.duration.observed":"–","tasks.duration.unknown":"–","tasks.explain":"Pro Zigbee-Netz läuft immer nur eine funkintensive Aufgabe; die übrigen starten danach von selbst in dieser Reihenfolge. Die Wartezeit zählt nicht zur Antwortzeit.","tasks.filter.all":"Alle","tasks.filter.errors":"nur mit Fehlern","tasks.filter.label":"Verlauf filtern","tasks.filter.observed":"auch Z2M-Oberfläche","tasks.history.explain":"Auch abgebrochene und fehlgeschlagene Aufgaben bleiben hier. Anfragen aus der Oberfläche von Zigbee2MQTT sieht AZD erst an der Antwort, ihre Dauer ist unbekannt. Der Verlauf übersteht Neustarts.","tasks.history.none":"In diesem Zeitraum ist keine Aufgabe fertig geworden.","tasks.intro.history":"Alle abgeschlossenen Abfragen, Scans und Tests an einer Stelle.","tasks.intro.running":"Abfragen, Scans und Tests laufen weiter, auch wenn du die Seite schließt.","tasks.journal_error":"Das Aufgabenjournal war unlesbar und wurde beiseitegelegt (Endung .broken). Der bisherige Verlauf fehlt deshalb.","tasks.more":"Weitere laden","tasks.none_recent":"Noch keine Aufgabe beendet.","tasks.none_running":"Gerade läuft nichts. Eine Aufgabe startet zum Beispiel mit „Vom Gerät abrufen“ auf der Geräteseite.","tasks.not_persistent":"Ohne Speicherort für das Journal gehen Aufgaben und Verlauf beim nächsten Neustart verloren.","tasks.open_device":"Gerät ansehen","tasks.origin.azd":"AZD","tasks.origin.observed":"Z2M-Oberfläche · nur beobachtet · Zeit = Ende","tasks.period.24h":"24 h","tasks.period.30d":"30 d","tasks.period.7d":"7 d","tasks.progress":"{done} von {total}","tasks.progress_label":"Fortschritt von {task}","tasks.progress_not_streamed":"{total} Router, kein Zwischenstand von Zigbee2MQTT","tasks.queue_position":"Platz {n} in der Warteschlange","tasks.radio.busy":"Funk belegt durch „{task}“ (gestartet {since})","tasks.radio.explain":"Immer nur eine funkintensive Aufgabe gleichzeitig. Die übrigen starten danach von selbst in dieser Reihenfolge.","tasks.reason.coordinator_failed":"Coordinator-Fehler beim Scan","tasks.reason.internal":"Interner Fehler, siehe Protokoll","tasks.reason.service_failed":"Zigbee2MQTT ließ sich nicht steuern","tasks.reason.service_state_unknown":"Zustand von Zigbee2MQTT unbekannt","tasks.reason.timeout":"Höchstdauer der Aufgabe erreicht","tasks.reason.z2m_not_back":"Zigbee2MQTT kam nicht zurück","tasks.recent":"Zuletzt beendet","tasks.recovered":"{count} Aufgaben wurden durch einen Neustart von AZD abgebrochen und nicht neu gestartet.","tasks.recovered_one":"1 Aufgabe wurde durch einen Neustart von AZD abgebrochen und nicht neu gestartet.","tasks.result.energy_saved":"Messung gespeichert","tasks.result.map":"{nodes} Geräte · {links} Verbindungen","tasks.result.read":"{answered}/{total} beantwortet","tasks.result.read_failed":"{count} fehlgeschlagen","tasks.result.test":"{answered}/{total} beantwortet","tasks.running":"Läuft","tasks.scope.network":"ganzes Netz","tasks.scope.network_no_routes":"ganzes Netz, ohne Routen","tasks.scope.network_routes":"ganzes Netz, mit Routen","tasks.started":"gestartet {time}","tasks.state.cancelled":"abgebrochen","tasks.state.failed":"fehlgeschlagen","tasks.state.running":"läuft","tasks.state.succeeded":"fertig","tasks.state.timed_out":"Zeitüberschreitung","tasks.state.waiting":"wartet","tasks.tab.history":"Verlauf","tasks.tab.running":"Laufend und wartend","tasks.tab.running_count":"Laufend und wartend ({count})","tasks.tabs":"Bereiche der Aufgaben","tasks.times.queue":"Warten auf Funk {value}","tasks.times.radio":"davon Adapter und Funk {value} (Sammler)","tasks.times.radio_missing":"Zeit in Adapter und Funk nicht gemessen (kein Sammler-Wert)","tasks.times.response":"Antwort {value} (gemessen in AZD)","tasks.times.wake":"Warten auf Aufwachen {value}","tasks.times.z2m":"Zigbee2MQTT und MQTT {value} (berechnet)","tasks.wait.device_asleep":"wartet auf Aufwachen des Geräts · belegt keinen Funk · höchstens bis {until}","tasks.wait.radio_busy":"wartet auf freien Funk · Grund: „{task}“ läuft","tasks.wait.starting":"startet …","tasks.waiting":"Wartet","tests.again":"Erneut testen","tests.all_history":"Alle im Verlauf","tests.background.checking":"prüft","tests.background.explain":"Fragt einzelne Geräte mit Netzstrom in großem Abstand ab, nie während eines Tests oder einer anderen Aufgabe. Ein Profil kann Geräte ausnehmen. Abstand und Schalter gibt es auch unter Einstellungen → System.","tests.background.kept":"Ergebnisse und letzte Prüfungen überstehen Neustarts.","tests.background.last":"Zuletzt: {device} um {time} · {result}","tests.background.memory":"Ergebnisse bleiben nur bis zum Neustart.","tests.background.paused.after_task":"pausiert: kurz nach einer Aufgabe","tests.background.paused.no_candidates":"kein geeignetes Gerät (Netzstrom, interviewt, abrufbarer Wert, vom Profil nicht ausgenommen)","tests.background.paused.off":"ausgeschaltet","tests.background.paused.radio_busy":"pausiert: Funk belegt","tests.background.paused.settling":"pausiert: Netz kommt nach dem Start zur Ruhe","tests.background.paused.task_active":"pausiert: andere Aufgabe läuft","tests.background.paused.unavailable":"pausiert: Zigbee2MQTT nicht erreichbar","tests.background.paused.wake_test":"pausiert: Wake-up-Test läuft","tests.background.state":"Abstand {interval} je Gerät · {candidates} Geräte geeignet · {checks} Prüfungen","tests.background.switch":"Geräte im Hintergrund prüfen","tests.background.title":"Hintergrundprüfungen","tests.code.busy":"Coordinator ausgelastet, nicht das Gerät","tests.code.channel_error":"Abfragekanal des Sammlers hat die Anfrage nicht angenommen, nicht das Gerät","tests.code.channel_timeout":"keine Rückmeldung des Sammlers, nicht das Gerät","tests.code.coordinator_timeout":"Coordinator hat die Anfrage nicht angenommen, nicht das Gerät","tests.code.needs_collector":"nur mit Sammler testbar","tests.code.not_readable":"kein abrufbarer Wert","tests.code.other":"Fehler von Zigbee2MQTT, den AZD nicht zuordnen kann","tests.code.other_status":"Status des Coordinators, den AZD nicht kennt (Code in Klammern)","tests.code.timeout":"keine Antwort in der Wartezeit","tests.col.median":"Median","tests.col.queries":"{count} Abfragen","tests.col.result":"Ergebnis","tests.col.router":"Router","tests.details":"Details","tests.device.button":"Gerät testen","tests.device.cancel":"Test abbrechen","tests.device.details":"Testergebnis","tests.device.last":"Letzter Test {time}:","tests.device.asleep":"Das Gerät schläft. AZD fragt sofort, wenn es sich meldet.","tests.device.running":"Test läuft …","tests.device.wake_button":"Wake-up-Test","tests.device.wake_cancel":"Wake-up-Test abbrechen","tests.device.wake_running":"Wake-up-Test wartet auf das Gerät …","tests.e2e.azd":"AZD","tests.e2e.button":"Ende-zu-Ende testen","tests.e2e.help":"Fragt {device} (Router nahe am Coordinator) einmal ab und teilt die Zeit auf.","tests.e2e.mqtt_note":"MQTT lässt sich ohne Zeitstempel des Brokers nicht von Zigbee2MQTT trennen.","tests.e2e.no_target":"Kein erreichbarer Router mit abrufbarem Wert bekannt.","tests.e2e.ok":"Antwort erhalten","tests.e2e.radio":"Funk (Sammler)","tests.e2e.radio_missing":"nur mit Sammler","tests.e2e.title":"Ende-zu-Ende-Test","tests.e2e.total":"Gesamt","tests.e2e.z2m_mqtt":"Zigbee2MQTT und MQTT","tests.error.mains_device":"Gerät mit Netzstrom: Nimm „Gerät testen“.","tests.error.needs_collector":"Das Gerät hat keinen abfragbaren Wert. Testen geht nur mit installiertem Sammler.","tests.error.no_routers":"Kein Router gefunden, der sich testen lässt.","tests.error.not_readable":"Zigbee2MQTT kennt keinen abrufbaren Wert für dieses Gerät; Testen geht nicht.","tests.explain":"Abfrageweg: {channel} (Zigbee2MQTT liest einen Wert des Geräts). Die Antwortzeit enthält MQTT und Zigbee2MQTT; die reine Funkzeit gibt es nur mit Sammler. Meldet sich das Gerät während der Abfrage von selbst, zählt das als Antwort – sehr kurze Zeiten also mit Vorsicht lesen.","tests.explain_collector":"Abfrageweg: Abfragekanal des Sammlers. Jede Abfrage hat eine eigene ID, und nur die Antwort auf genau diese zählt – normale Meldungen des Geräts nie. Die Antwortzeit enthält MQTT und den Sammler; die Funkzeit misst der Sammler.","tests.failures.explain":"Je Gerät aus Tests und Hintergrundprüfungen gezählt.","tests.failures.none":"Keine Fehlercodes ({tasks} Tests ausgewertet).","tests.failures.title":"Fehlercodes der letzten 7 Tage","tests.flag.failing":"antwortet nicht","tests.flag.slow":"langsam","tests.flag.unreliable":"unzuverlässig","tests.flag.watch":"beobachten","tests.hint.first_slow":"erste Antwort deutlich langsamer (Weg wurde vermutlich neu gesucht)","tests.instance":"Du siehst die Instanz „{name}“; eine andere wählst du oben.","tests.intro":"Fragt Geräte gezielt ab: Antwortzeit, Fehlercode und Bewertung nach Profil. Jeder Test startet nur auf Knopfdruck und erzeugt Funkverkehr.","tests.kind.device":"Gerät testen","tests.kind.device_help":"{queries} Abfragen an ein Gerät mit Netzstrom","tests.kind.network":"Router testen","tests.kind.network_help":"{routers} Router, davon {offline} offline","tests.kind.wake":"Wake-up-Test","tests.kind.wake_help":"Batteriegerät: wartet auf {samples}× Aufwachen","tests.kpi.answers":"Antworten","tests.kpi.median":"Median","tests.kpi.slowest":"Langsamste","tests.kpi.unanswered":"Ohne Antwort","tests.more.title":"Weitere Prüfungen","tests.network.all":"{count} Router mit {queries}/{queries} anzeigen","tests.network.confirm_text":"Jeder Router wird nacheinander mehrmals abgefragt. So lange ist der Funk für anderes belegt.","tests.network.confirm_title":"Alle Router testen?","tests.network.fewer":"Nur auffällige Router zeigen","tests.offline_suspected":"vermutlich offline (auch passiv nicht gehört)","tests.open_device":"Gerät öffnen","tests.phase.answer":"Gerät ist wach: Abfrage läuft · wartet seit {waited} (Zeitlimit {timeout}) · Test endet spätestens {until}","tests.phase.query":"Abfrage {query}/{queries} an {device} · wartet seit {waited} auf Antwort (Zeitlimit {timeout})","tests.phase.query_late":"Abfrage {query}/{queries} an {device} · keine Antwort im Zeitlimit {timeout} · wartet seit {waited}, noch höchstens {left} auf eine späte Meldung von Zigbee2MQTT","tests.phase.wake":"Probe {sample}/{samples}: wartet auf Aufwachen · belegt keinen Funk · höchstens bis {until}","tests.query.basic_read":"Fallback ohne Abfragekanal: Grundabfrage (zclVersion) über Zigbee2MQTT, weil das Gerät keinen anderen Wert hat. Die Antwortzeit misst der Sammler; eine andere Anfrage ans Gerät zur selben Zeit kann mitzählen.","tests.query.basic_read_short":"Grundabfrage (Fallback)","tests.query.channel_lost":"Der Abfragekanal des Sammlers hat in diesem Lauf nicht geantwortet; ab da lief es über den Fallback.","tests.query.collector_read":"Abgefragt über den Abfragekanal des Sammlers (genBasic/zclVersion, je Abfrage eine eigene Anfrage-ID).","tests.query.property":"Fallback ohne Abfragekanal: ein Wert über Zigbee2MQTT (/get). Meldet sich das Gerät währenddessen von selbst, kann das als Antwort zählen.","tests.query.property_short":"Fallback /get","tests.radio.busy":"Funk belegt: „{task}“ seit {since}; der Test wartet in der Reihe","tests.radio.free":"Funk frei","tests.read_only":"Nur lesen: Tests starten dürfen nur Benutzer mit Schreibrecht.","tests.recent":"Zuletzt fertig","tests.recent_none":"Noch kein Test gelaufen.","tests.refused.already_running":"Läuft schon: „{task}“","tests.refused.other":"Nicht gestartet: {reason}","tests.refused.too_many_tasks":"Zu viele Aufgaben in der Reihe; versuch es später nochmal","tests.refused.too_soon":"Nächster Routertest ab {time} möglich","tests.refused.wake_limit":"Zu viele Geräte warten schon aufs Aufwachen; beende erst einen Test","tests.replay":"Replay: Tests sind gesperrt, du siehst nur aufgezeichnete Ergebnisse.","tests.result.answered":"Ergebnis {answered}/{total}","tests.result.finished":"fertig {time}","tests.result.hint":"Auffällig: {text}","tests.result.median":"Median {value}","tests.result.none":"Noch keine Ergebnisse.","tests.result.partial":"Zwischenstand","tests.result.title":"Ergebnis","tests.routes.button":"Routing-Tabellen abfragen","tests.routes.confirm_text":"Zigbee2MQTT fragt jeden Router nach seinen Tabellen. Das erzeugt viel Funkverkehr und kann einige Minuten dauern.","tests.routes.confirm_title":"Routing-Tabellen abfragen?","tests.routes.help":"Fragt alle Router nach Nachbar- und Routing-Tabellen und aktualisiert die Netzwerkkarte. Ohne Abfragekanal des Sammlers macht Zigbee2MQTT das in einem Rutsch – ohne sinnvolle Reihenfolge und ohne sich Router ohne Routing-Tabelle zu merken.","tests.routes.started":"Abfrage gestartet; die Ergebnisse erscheinen in der Netzwerkkarte","tests.routes.title":"Routing-Tabellen abfragen","tests.running":"Laufende Tests","tests.scope.routers":"alle Router","tests.scope.selection":"{count} Router","tests.show":"anzeigen","tests.start.button":"Test starten","tests.start.device":"Gerät","tests.start.kind":"Art des Tests","tests.start.network_note":"Router, die lange nichts gemeldet haben, kommen zuletzt; zwischen zwei Routertests liegt eine Pause.","tests.start.pick_hint":"Ohne Auswahl werden alle Router getestet.","tests.start.pick_routers":"Einzelne Router auswählen","tests.start.routers":"{count} Router werden nacheinander abgefragt.","tests.start.routers_chosen":"{count} ausgewählte Router werden nacheinander abgefragt.","tests.start.title":"Test starten","tests.started":"Test gestartet","tests.task_state":"Test {state}","tests.verdict.failed":"auffällig","tests.verdict.insufficient":"zu wenige Antworten für eine Bewertung","tests.verdict.passed":"unauffällig","tests.wake.note":"Bei schlafenden Geräten zählt langes Warten nicht als langsam; bewertet wird nur die Antwort nach dem Aufwachen.","tests.wake.open":"offen","tests.wake.sample":"Probe {n}","tests.wake.sample_times":"Wartezeit aufs Aufwachen {wake} · auf Funk {radio}","tests.wake.samples":"Proben","tests.wake.slots":"Wartende Geräte: {used} von höchstens {limit} (Tests und Abrufe zusammen)","tests.wake.title":"Wake-up-Tests","title.device":"Gerät","title.devices":"Geräte","title.diagnosis":"Diagnose","title.events":"Ereignisse","title.log":"Zigbee2MQTT-Log","title.map":"Netzwerkkarte","title.overview":"Übersicht","title.profiles":"Diagnoseprofile","title.radio":"Funkanalyse","title.routers":"Router","title.settings":"Einstellungen","title.tasks":"Aufgaben","title.tests":"Tests","unit.batches":"Pakete","unit.count":"Mal","unit.days":"Tage","unit.dbm":"dBm","unit.events":"Ereignisse","unit.gib":"GiB","unit.hops":"Hops","unit.hours":"Stunden","unit.lqi":"LQI","unit.mb":"MB","unit.mib":"MiB","unit.minutes":"min","unit.ms":"ms","unit.percent":"%","unit.raw":"Rohwert","unit.s":"s","unit.seconds":"Sekunden","unit.values":"Messwerte","value.missing":"nicht verfügbar","value.no":"nein","value.off":"aus","value.on":"ein","value.yes":"ja","zs.ack_signal":"Signal der Bestätigung Ø {mean} (min. {min}, {n} Werte)","zs.ack_signal_none":"kein Signal der Bestätigung","zs.coordinator_view":"Sicht des Coordinators ({time}): letzter Sprung {last_hop}, {hops} Sprünge, RSSI {rssi}, LQI {lqi}, Alter {age}","zs.direct":"direkt","zs.duplicates":"Verworfene Duplikate: {aps} APS, {nwk} NWK","zs.first_hop":"Erster Funksprung: {retried} von {sent} Sendungen wiederholt ({pct}), {noack} ohne Bestätigung, {aps} APS-Wiederholungen","zs.note.dup_repeats":"Wiederholte Nachrichten","zs.note.link_retries":"Coordinator-Wiederholungen","zs.note.weak_signal":"Schwaches Signal","zs.source":"Coordinator (ZeroStack)","zs.view_note":"Aus der Gerätetabelle des Coordinators beim Lesen; getrennt von den gemessenen Sprüngen oben."}});var X7=w7((ar,p8)=>{p8.exports={"action.back":"Back","action.cancel":"Cancel","action.close":"Close","action.dismiss":"Dismiss notice","action.less":"less","action.menu":"Menu","action.more":"more","action.refresh":"Refresh","action.reset":"Discard","action.save":"Save","action.state.confirmed":"Confirmed: Zigbee2MQTT carried out the action.","action.state.no_text":"no reason given","action.state.pending":"Waiting: the device is probably asleep. The change goes through when it wakes up. In a hurry? Press a button on the device and try again.","action.state.rejected":"Rejected by Zigbee2MQTT: {text}","action.state.running":"Running …","band.add_instance":"Connect Zigbee2MQTT first: Settings → Instances.","band.collector.bad":"collector sends bad data","band.collector.ok":"collector active","band.collector.unknown":"collector not heard yet","band.collector.warn":"collector silent","band.devices":"Devices","band.headline.bad":"Connection problem","band.headline.ok":"All connected","band.headline.unknown":"State not known yet","band.headline.warn":"Not all data is coming in","band.instances_connected":"Instances connected","band.mqtt.bad":"MQTT disconnected","band.mqtt.ok":"MQTT connected","band.mqtt.unknown":"MQTT state unknown","band.mqtt.warn":"MQTT limited","band.no_instances":"No instance set up","band.offline":"offline","band.rating.critical":"Critical","band.rating.warning":"Warning","band.rating.watch":"Worth a look","band.routers":"Routers","band.sentence":"{mqtt} · {z2m} · {collector}","band.z2m.bad":"Zigbee2MQTT offline","band.z2m.ok":"Zigbee2MQTT online","band.z2m.unknown":"Zigbee2MQTT state unknown","band.z2m.warn":"Zigbee2MQTT limited","banner.collector.link":"Installation guide","banner.collector.settings":"Collector settings","banner.collector.text":"without it most measurements, such as response times and routes, are missing. Managing devices still works.","banner.collector.title":"Collector not installed","banner.collector_mismatch.title":"Collector does not match AZD","banner.collector_update.text":"{installed} → {bundle}. Only touches Zigbee2MQTT, not your devices.","banner.collector_update.title":"Collector update available","banner.replay":"Replay – no live data, actions are locked.","bindings.col.cluster":"Cluster","bindings.col.source":"Source","bindings.col.target":"Target","bindings.endpoint":"endpoint {endpoint}","bindings.explain":"Taken from the Zigbee2MQTT inventory, no radio queries. A binding to the coordinator means the device reports to Zigbee2MQTT.","bindings.group":"Group {name}","bindings.none":"No bindings.","bindings.orphaned":"orphaned","bindings.to_z2m":"Zigbee2MQTT (coordinator)","bridge.availability":"Availability check","bridge.channel":"Radio channel","bridge.coordinator":"Coordinator","bridge.coordinator_value":"{type}, revision {revision}","bridge.log_level":"Zigbee2MQTT log level","bridge.log_level.debug":"Debug","bridge.log_level.error":"Error","bridge.log_level.info":"Info","bridge.log_level.warning":"Warning","bridge.log_level_apply":"Apply","bridge.log_level_help":"Shows what Zigbee2MQTT has confirmed.","bridge.nav":"Device management","bridge.nav.devices":"{count} devices","bridge.nav.devices_offline":"{count} devices, {offline} offline","bridge.nav.groups":"{count} groups","bridge.no_data":"Nothing heard from Zigbee2MQTT yet.","bridge.permit_join":"Pairing","bridge.permit_join.closed":"closed","bridge.permit_join.open":"open","bridge.restart":"Restart Zigbee2MQTT","bridge.restart_required":"Zigbee2MQTT needs a restart.","bridge.restart_text":"Your Zigbee devices can't be controlled for a moment, until Zigbee2MQTT “{name}” is back.","bridge.restart_title":"Restart Zigbee2MQTT?","bridge.title":"Zigbee2MQTT","bridge.version":"Version","capability.ash_errors":"ASH errors","capability.confirm_time":"Confirmation time","capability.coordinator_reset":"Coordinator restart","capability.frames":"Received radio frames","capability.hops":"Last hop and radius","capability.join_parent":"Parent at join","capability.management":"Management of Zigbee2MQTT","capability.ncp_errors":"NCP errors","capability.network_status":"Network status","capability.read_requests":"Query channel for device tests","capability.table_requests":"Neighbour tables for the map scan","capability.reason.adapter":"adapter {adapter}","capability.reason.adapter_no_stream":"adapter {adapter} offers no Z-Stack byte stream","capability.reason.addon_found":"Zigbee2MQTT add-on {slug} ({state}) found; the energy scan uses it once you pick it in AZD","capability.reason.attribute_output":"advanced.output is attribute: no device state message to time","capability.reason.ember_ash":"error counters of the host's ASH layer","capability.reason.ember_confirm":"from ezspSendUnicast to its messageSent","capability.reason.ember_frames":"EmberZNet incoming message callback (LQI and RSSI)","capability.reason.ember_join":"EmberZNet trust center join callback","capability.reason.ember_ncp":"ASH fatal errors and EZSP reset requests","capability.reason.ember_network":"EmberZNet network status callback","capability.reason.ember_no_hops":"EmberZNet reports no last hop or radius per frame","capability.reason.ember_no_reset":"EmberZNet sends no reset indication; serial link failures are ncp_errors","capability.reason.ember_no_unpi":"UNPI framing is Z-Stack only; EmberZNet reports ash_errors","capability.reason.ember_only":"only the EmberZNet adapter reports this","capability.reason.ember_route":"EmberZNet route record callback","capability.reason.ember_rssi":"EmberZNet lastHopRssi of every frame","capability.reason.ember_sent":"EmberZNet messageSent (SLStatus)","capability.reason.ember_stack":"EmberZNet stack status callback","capability.reason.ezsp_missing":"zigbee-herdsman's Ezsp has no {name}","capability.reason.firmware_hops":"the firmware appends last hop and radius","capability.reason.firmware_no_hops":"the firmware appends no last hop and radius","capability.reason.no_ash_counters":"zigbee-herdsman's ASH layer has no readable counters","capability.reason.no_attempts":"only the Z-Stack adapter reports send attempts","capability.reason.no_confirm":"only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)","capability.reason.no_ezsp":"zigbee-herdsman's EmberAdapter has no ezsp layer","capability.reason.no_frame_source":"no source for received frames","capability.reason.no_frame_yet":"no frame received yet","capability.reason.no_mqtt_event":"Zigbee2MQTT offers no MQTT message event or device list","capability.reason.no_ncp_events":"zigbee-herdsman's EZSP and ASH layers emit no events","capability.reason.no_publish":"Zigbee2MQTT offers no publish event or entity lookup","capability.reason.no_rssi":"the coordinator reports no RSSI per frame","capability.reason.no_send_method":"the adapter's send method was not found","capability.reason.no_stream":"no readable Z-Stack byte stream","capability.reason.no_supervisor":"no Home Assistant Supervisor","capability.reason.no_z2m_addon":"no Zigbee2MQTT add-on installed","capability.reason.not_installed":"not installed","capability.reason.old_herdsman":"zigbee-herdsman offers no adapter.transport (before 11.0.0)","capability.reason.read_on_request":"only reads the ZCL version (genBasic zclVersion) when AZD asks","capability.reason.report_to_state":"report frame to published device state","capability.reason.several_addons":"several Zigbee2MQTT add-ons ({slugs}); assigning them to instances comes later","capability.reason.some_hops":"only some frames carry last hop and radius","capability.reason.supervisor_not_ready":"Supervisor data not ready yet","capability.reason.unpi_dropped":"dropped UNPI frames","capability.reason.z2m_messages":"Zigbee2MQTT device messages (LQI only)","capability.reason.zcl_sequence":"ZCL transaction numbers of received frames","capability.reason.zs_needs_zstack":"only a Z-Stack coordinator can be asked","capability.reason.zs_no":"the coordinator does not report MT_CAP_ZS","capability.reason.zs_table_retry":"the coordinator's device table can't be read right now; AZD tries again later","capability.reason.zs_table_rssi":"only the last frame per device, from the coordinator's device table (ZeroStack, read regularly)","capability.reason.zs_unchecked":"not checked yet; start the check under Settings → System","capability.reason.zs_yes":"the coordinator reports MT_CAP_ZS","capability.reason.zstack_attempts":"Z-Stack send attempts","capability.reason.zstack_confirm":"Z-Stack AF_DATA_CONFIRM","capability.reason.zstack_join":"Z-Stack ZDO_TC_DEV_IND","capability.reason.zstack_reset":"Z-Stack SYS_RESET_IND","capability.reason.zstack_route":"Z-Stack source route indications","capability.reason.zstack_stream":"Z-Stack byte stream","capability.retries":"Retries","capability.round_trips":"Response times","capability.route_records":"Route records","capability.rssi":"Signal strength (RSSI)","capability.send_status":"Send status","capability.sequence":"Transaction numbers","capability.stack_status":"Stack status","capability.transport_errors":"Transport errors","capability.z2m_processing":"Processing in Zigbee2MQTT","capability.zerostack":"ZeroStack extensions","caps.group.available":"Available","caps.group.missing":"Not available","caps.group.other_adapter":"Only with another adapter (e.g. EmberZNet)","caps.group.partial":"Limited or not known yet","caps.none":"No capabilities reported yet.","caps.event_state.unknown":"currently unavailable","caps.state.available":"available","caps.state.limited":"limited","caps.state.other_adapter":"other adapter","caps.state.unknown":"unknown","caps.state.unsupported":"not supported","caps.title":"Capabilities","chart.answers":"{n} answers","chart.col.answers":"Answers","chart.col.state":"State","chart.col.time":"Time slot","chart.col.unanswered":"Unanswered","chart.describe.keys":"Use the arrow keys to step through the time slots","chart.describe.marks":"{outages} slots with an outage, {gaps} not recorded","chart.legend.few":"fewer than {min} values","chart.legend.gap":"Gap: no values","chart.legend.not_recorded":"not recorded","chart.legend.outage":"Outage (no answer)","chart.legend.marker":"Firmware changed","chart.marker.at":"{label} on {time}","chart.marker.firmware":"Firmware changed: {from} → {to}","chart.median":"Median","chart.note":"One point = {width}. Measured by the collector.","chart.p95":"p95","chart.state.insufficient_data":"Too few values ({n} of at least {min})","chart.state.no_data":"No request","chart.state.no_rtt":"No response time measured","chart.state.not_recorded":"Not recorded","chart.state.ok":"Values available","chart.state.outage":"Outage: none of {count} requests answered","chart.table":"Values as a table","chart.title":"Response times","chart.unanswered":"{count} of {attempts} requests unanswered","chart.zoom_hint":"Drag across a range to zoom in, double-click to reset.","chart.zoom_reset":"Reset zoom","chart.zoomed":"Range {from} – {to}","collector.batches_accepted":"Accepted batches","collector.batches_bad_time":"Batches with implausible time","collector.batches_late":"Late batches","collector.batches_lost":"Lost batches","collector.batches_rejected":"Rejected batches","collector.collector_dropped_events":"Events dropped by the collector","collector.events_accepted":"Accepted events","collector.events_bad_time":"Events with implausible time","collector.events_invalid":"Invalid events","collector.events_unknown_type":"Events of unknown type","collector.events_unresolved_device":"Events without a known device","collector.internal_errors":"Internal processing errors","collector.last_rejection":"Last rejection reason","collector.no_problems":"Nothing dropped, nothing doubtful.","collector.observations_created":"Measurements created","collector.title":"Data collection","collector_install.blocked.bundle_missing":"This AZD installation has no collector included.","collector_install.blocked.external_js_disabled":"Zigbee2MQTT doesn't allow external extensions (advanced.enable_external_js: false). Change that in Zigbee2MQTT and restart it, or install the collector by hand.","collector_install.blocked.no_connection":"No MQTT connection; you can install once it's back.","collector_install.blocked.other":"Installing from AZD isn't possible right now.","collector_install.blocked.z2m_offline":"Zigbee2MQTT is offline; you can install once it's back online.","collector_install.blocked.z2m_too_old":"Zigbee2MQTT {version} is too old; the collector needs Zigbee2MQTT 2.x.","collector_install.blocked.z2m_unknown":"Zigbee2MQTT hasn't reported yet; you can install after that.","collector_install.checksum":"Checksum","collector_install.checksum_differs":"differs from the shipped collector","collector_install.checksum_equal":"same as the shipped collector","collector_install.dialog.code":"Only the code that comes with AZD is transferred (SHA-256 {sha}…).","collector_install.dialog.downgrade":"I want to replace the installed newer version {from} with the older {version}.","collector_install.dialog.downgrade_needed":"Confirm the downgrade explicitly.","collector_install.dialog.effect":"The collector only listens. It never sends anything to your devices on its own; only for tests you start does it read the ZCL version.","collector_install.dialog.install_text":"Installs collector {version} as an extension in Zigbee2MQTT “{name}”, no restart needed.","collector_install.dialog.install_title":"Install the collector?","collector_install.dialog.modified_lost":"The installed collector was edited by hand; those edits will be lost.","collector_install.dialog.other_copies":"A second collector ({names}) stays installed and may run instead of the new one. Delete it in Zigbee2MQTT first.","collector_install.dialog.remove_text":"Removes the collector from Zigbee2MQTT “{name}”. Most measurements are then missing; managing devices still works.","collector_install.dialog.remove_title":"Remove the collector?","collector_install.dialog.replace_needed":"Confirm the replacement explicitly.","collector_install.dialog.replace_unknown":"I want to replace the installed version {from} with {version}, even though it might be newer.","collector_install.dialog.undo":"You can remove it any time here or in Zigbee2MQTT under “Extensions”.","collector_install.dialog.update_text":"Replaces collector {from} with {version} in Zigbee2MQTT “{name}”, no restart needed.","collector_install.dialog.update_title":"Update the collector?","collector_install.downgrade":"Install older version {version}","collector_install.failed.code_mismatch":"Failed: the code in Zigbee2MQTT differs from the shipped collector.","collector_install.failed.not_sent":"Failed: not sent ({text}).","collector_install.failed.other":"Failed.","collector_install.failed.z2m_rejected":"Failed: Zigbee2MQTT reports “{text}”.","collector_install.install":"Install collector","collector_install.installed":"Installed version","collector_install.doc_file":"SAMMLER_INSTALLATION.md","collector_install.manual":"Manual installation","collector_install.no_bundle":"not included","collector_install.no_report":"no report yet","collector_install.not_installed":"not installed","collector_install.other_copies":"There's a second collector ({names}). Delete it in Zigbee2MQTT under “Extensions”, otherwise the old one may be the one running.","collector_install.phase.confirmed":"Confirmed: collector {version} is installed, unmodified, and has checked in.","collector_install.phase.removed":"Confirmed: collector removed from Zigbee2MQTT.","collector_install.phase.sending":"Running: Zigbee2MQTT is saving and loading the collector …","collector_install.phase.verifying":"Running: Zigbee2MQTT agreed, waiting for collector {version} to check in …","collector_install.phase.verifying_remove":"Running: Zigbee2MQTT agreed, waiting for the new list of extensions …","collector_install.reinstall":"Reinstall {version}","collector_install.remove":"Remove collector","collector_install.running":"Reported version","collector_install.sha":"SHA-256 {sha}…","collector_install.shipped":"Shipped version","collector_install.state":"State","collector_install.state.bundle_missing":"no collector shipped","collector_install.state.current":"up to date","collector_install.state.modified":"differs from the shipped collector","collector_install.state.newer_installed":"newer version installed","collector_install.state.not_installed":"not installed","collector_install.state.unknown":"unknown","collector_install.state.unknown_version":"version unclear","collector_install.state.update_available":"Update available","collector_install.timeout.collector_silent":"Timed out: Zigbee2MQTT saved the collector, but it didn't check in as version {version}. The Zigbee2MQTT log says why.","collector_install.timeout.no_extension_list":"Timed out: Zigbee2MQTT sent no list of extensions; it's unclear whether the change arrived.","collector_install.timeout.not_listed":"Timed out: Zigbee2MQTT agreed but doesn't list the collector among its extensions. The Zigbee2MQTT log says why.","collector_install.timeout.other":"Timed out.","collector_install.timeout.still_listed":"Timed out: Zigbee2MQTT agreed but still lists the collector among its extensions.","collector_install.timeout.z2m_no_answer":"Timed out: Zigbee2MQTT didn't answer. Often external extensions are switched off (advanced.enable_external_js).","collector_install.title":"Collector in Zigbee2MQTT","collector_install.unknown":"unknown (Zigbee2MQTT reports no extensions)","collector_install.update":"Update to {version}","collector_install.update_short":"Update","collector_install.version_unknown":"unclear","coord.channel":"Channel","coord.check.at":"Checked {time}","coord.check.confirm.text":"Zigbee2MQTT asks the coordinator for its router table. It takes about 45 s and keeps the radio busy meanwhile; nothing is changed.","coord.check.confirm.title":"Check for missing routers?","coord.check.healthy":"Every router is in the coordinator’s table.","coord.check.help":"Compares the known routers with the coordinator's table. A missing router may still be reachable through neighbours. Takes about 45 s.","coord.check.missing":"Missing from the coordinator’s table: {count}","coord.check.never":"Not checked yet.","coord.check.progress":"Running: {done} of about {total} s","coord.check.read_failed":"Couldn't be read.","coord.check.start":"Check again","coord.check.timeout":"The coordinator didn't answer in time.","coord.check.title":"Routers missing at the coordinator","coord.check.unavailable":"Stopped: Zigbee2MQTT became unreachable during the check.","coord.check.waiting":"Waiting for the radio …","coord.check_now":"Check now","coord.checking":"Checking …","coord.connection.serial":"serial","coord.connection.tcp":"TCP","coord.extended_pan_id":"Extended PAN ID","coord.firmware":"Firmware","coord.flags":"Notes for the whole network","coord.flags.none":"No notes for the whole network.","coord.flags.values":"Processing in Zigbee2MQTT p95 {z2m} · event loop delay p99 {lag} (estimated) · MQTT transit p95 {mqtt} (estimated)","coord.health.help":"Only visible with write access. “Outdated” means Zigbee2MQTT hasn't updated it for a while.","coord.health.load":"Load","coord.health.memory":"Memory","coord.health.mqtt":"MQTT","coord.health.none":"Zigbee2MQTT has not sent its health (bridge/health) yet.","coord.health.queued":"{count} queued","coord.health.received":"Received","coord.health.stale":"outdated","coord.health.title":"Zigbee2MQTT health","coord.health.uptime":"Uptime","coord.health_check":"Zigbee2MQTT reachability","coord.health_check.help":"“Check now” asks whether Zigbee2MQTT answers. No answer in time means unreachable. Nothing is changed.","coord.health_check.reachable":"Answers ({ms})","coord.health_check.unreachable":"No answer in {seconds} s: unreachable","coord.host.binary.connectivity.off":"disconnected","coord.host.binary.connectivity.on":"connected","coord.host.binary.off":"off","coord.host.binary.on":"on","coord.host.help":"Diagnostic values from the assigned Home Assistant entities, view only. No switches here, ever.","coord.host.no_value":"not available","coord.host.not_configured":'Optional: if your coordinator has its own Home Assistant integration (for example a network coordinator with temperature, uptime or firmware as entities), AZD can show those values here. In Home Assistant open Settings → Devices & services → Advanced Zigbee Diagnostics, select the gear (Configure) at the entry → General → "Coordinator device" and pick the device; AZD then suggests the matching entities. Without such an integration there is nothing to do here.',"coord.host.origin":"from {name}","coord.host.role.board_temperature":"Board temperature","coord.host.role.connection_mode":"Connection mode","coord.host.role.firmware":"Firmware","coord.host.role.firmware_update":"Firmware update","coord.host.role.uptime":"Uptime","coord.host.title":"Coordinator board (Home Assistant)","coord.host.unavailable":"Couldn't read the assigned entities.","coord.host.up_to_date":"up to date ({installed})","coord.host.update_available":"Update available: {installed} → {latest}","coord.ieee":"IEEE address","coord.incident.devices":"{count} device(s) affected","coord.incident.since":"since {time}","coord.incidents":"Current disturbance","coord.incidents.help":"While the infrastructure is disturbed, devices aren't rated worse; you get one event instead of many.","coord.mode":"Operating mode","coord.no_info":"bridge/info not received yet","coord.pan_id":"PAN ID","coord.path.help":"Typical and worst time per segment over the last {minutes} min (p50 and p95).","coord.path.title":"Path from radio to Home Assistant","coord.provenance.estimated":"estimated","coord.provenance.measured":"measured","coord.provenance.not_measured":"not measured","coord.reason.capture_disturbed":"no data coming in","coord.reason.coordinator_unresponsive":"sends fail","coord.reason.no_frames":"no radio traffic observed yet","coord.reason.z2m_offline":"Zigbee2MQTT offline","coord.received":"bridge/info received {time}","coord.segment.azd":"AZD","coord.segment.coordinator_queue":"Coordinator queue","coord.segment.ha":"Home Assistant","coord.segment.mqtt":"MQTT","coord.segment.radio":"Radio","coord.segment.reason.mqtt_disconnected":"MQTT disconnected","coord.segment.reason.z2m_offline":"Zigbee2MQTT offline","coord.segment.state.disturbed":"disturbed","coord.segment.state.no_data":"no measurements","coord.segment.state.not_measured":"not measured","coord.segment.state.ok":"fine","coord.segment.values":"{p50} typical · {p95} worst","coord.segment.z2m":"Zigbee2MQTT","coord.state.ok":"Radio traffic active","coord.state.unknown":"Unknown","coord.state.unresponsive":"Not responding","coord.stop.flags":"{count} note(s) on the whole network","coord.stop.ok":"All fine","coord.stop.unknown":"No self-diagnosis yet","coord.title":"Coordinator and network","coord.type":"Type","coord.unknown":"unknown","coord.versions":"Versions","coord.versions.value":"Zigbee2MQTT {z2m} · herdsman {herdsman}","coord.zerostack":"ZeroStack","coord.zerostack.confirmed":"confirmed","coord.zerostack.none":"not detected","coord.zerostack.not_zerostack":"no ZeroStack (checked)","coord.zerostack.suspected":"suspected","device.addresses.none":"The collector hasn't seen any address changes.","device.addresses.open":"since {from}","device.addresses.range":"{from} to {to}","device.addresses.title":"Network addresses","device.availability.offline":"Offline","device.availability.online":"Online","device.availability.unknown":"Unknown","device.back_to_list":"Back to the device list","device.bindings.controlled_by":"Controlled by","device.bindings.controls":"Controls","device.bindings.explain":"View only; editing bindings comes later.","device.bindings.none":"None.","device.bindings.reports_to_z2m":"Reports to Zigbee2MQTT","device.bindings.title":"Bindings, reporting and endpoints","device.chip.area":"Area: {value}","device.chip.battery_low":"Battery low","device.chip.disabled":"Disabled in Zigbee2MQTT","device.chip.not_in_inventory":"Not in the Zigbee2MQTT inventory","device.chip.power":"Power: {value}","device.chip.unsupported":"Not supported","device.coordinator_hint":"You'll find the coordinator in the diagnosis under “Coordinator to HA”.","device.coordinator_link":"Go to “Coordinator to HA”","device.details.title":"Device details","device.endpoints.input":"Input","device.endpoints.output":"Output","device.endpoints.title":"Endpoints and clusters","device.field.area":"Area","device.field.description":"Description","device.field.disabled":"Disabled","device.field.firmware":"Firmware","device.field.ieee":"IEEE address","device.field.interview_state":"Interview","device.field.manufacturer":"Manufacturer (device)","device.field.model":"Model","device.field.model_id":"Model ID","device.field.name":"Name","device.field.nwk":"Network address","device.field.power_source":"Power source","device.field.supported":"Supported","device.field.type":"Device type","device.field.vendor":"Vendor","device.groups.none":"Not in any group.","device.groups.title":"Groups","device.interview.FAILED":"failed","device.interview.IN_PROGRESS":"in progress","device.interview.PENDING":"pending","device.interview.SUCCESSFUL":"successful","device.last_seen_title":"{time} · source: {source}","device.last_seen_title_unknown":"{time} · source unknown","device.not_found":"AZD doesn't know this device.","device.nwk_value":"{hex} ({dec})","device.offline_notice":"Offline according to Zigbee2MQTT","device.power.battery":"Battery","device.power.dc":"DC source","device.power.emergency":"Mains with emergency supply","device.power.mains":"Mains","device.power.mains3":"Mains (3 phase)","device.power.unknown":"unknown","device.reportings.attribute":"Attribute","device.reportings.change":"Change","device.reportings.max":"At most every","device.reportings.min":"No sooner than","device.reportings.raw":"{value} (raw value)","device.reportings.title":"Reporting configuration","device.since":"since {time}","device.status.critical":"Critical","device.status.hint":"Hint","device.status.jump":"Why?","device.status.warning":"Warning","device.status.watch":"Worth a look","device.tab.diagnosis":"Diagnosis","device.tab.manage":"Management","device.tab.history":"History","device.tabs":"Device sections","device.type.Coordinator":"Coordinator","device.type.EndDevice":"End device","device.type.Router":"Router","device.unnamed":"Unnamed ({ieee})","devices.col.area":"Area","devices.col.availability":"Availability","devices.col.diagnosis":"Diagnosis","devices.col.instance":"Instance","devices.col.last_seen":"Last seen","devices.col.linkquality":"Signal (LQI)","devices.col.name":"Name","devices.col.type":"Type","devices.columns":"Columns","devices.columns_legend":"More columns for the device list","devices.count":"{shown} of {total} devices","devices.filter.area":"Filter by area","devices.filter.area_all":"All areas","devices.filter.area_none":"Without area","devices.filter.availability":"Filter by availability","devices.filter.availability_all":"All states","devices.filter.diagnosis":"Filter by diagnosis","devices.filter.diagnosis_all":"Any rating","devices.filter.origin":"Filter by origin","devices.filter.origin_all":"All origins","devices.filter.origin_z2m":"Only from Zigbee2MQTT","devices.filter.origin_other":"Only outside Zigbee2MQTT","devices.filter.sort":"Sort order","devices.filter.type":"Filter by type","devices.filter.type_all":"All types","devices.no_instances":"No instance set up.","devices.no_match":"No device matches the search and filters.","devices.none":"No devices yet.","devices.outside":"Not in Zigbee2MQTT","devices.outside_since":"new address {time}","devices.outside_title":"Zigbee2MQTT does not know this device. The collector saw it joining or rejoining the network.","devices.outside_note":"Zigbee2MQTT does not know {count} devices. The collector saw them joining or rejoining the network. Usually these are removed devices that still hold the network key and keep trying; a reset or removing the battery stops that.","devices.outside_note_one":"Zigbee2MQTT does not know 1 device. The collector saw it joining or rejoining the network. Usually this is a removed device that still holds the network key and keeps trying; a reset or removing the battery stops that.","devices.reset_filters":"Reset search and filters","devices.search":"Search by name, model, vendor","devices.search_clear":"Clear search","devices.sort_asc":"Sorted ascending, reverse","devices.sort_asc_short":"Ascending ↑","devices.sort_by":"Sort: {field}","devices.sort_desc":"Sorted descending, reverse","devices.sort_desc_short":"Descending ↓","devices.tab.bindings":"Bindings","devices.tab.groups":"Groups","devices.tab.list":"Devices","devices.tabs":"Device views","diag.aspect.answers":"Answers","diag.aspect.held_back":"Delay in Zigbee2MQTT","diag.aspect.losing_reports":"Lost reports","diag.aspect.missing_reports":"Missing reports","diag.aspect.signal":"Signal","diag.assign.category_buttons":"it has buttons","diag.assign.category_climate":"it measures temperature or humidity","diag.assign.category_heating":"it heats (thermostat)","diag.assign.category_lighting":"it is a light","diag.assign.category_motion":"it reports motion","diag.assign.category_open_close":"it reports opening and closing","diag.assign.category_switched_metering":"it switches and meters power","diag.assign.coordinator":"it is the coordinator","diag.assign.dedicated_router":"it is a dedicated router","diag.assign.end_device_battery":"it is a battery end device","diag.assign.end_device_mains":"it is a mains powered end device","diag.assign.mains_type_unknown":"it is mains powered but its type is unknown","diag.assign.no_inventory":"Zigbee2MQTT does not know the device","diag.assign.power_source_unknown":"its power source is unknown","diag.assign.router_unclassified":"it is a router without a clear category","diag.before_restart":"before the restart","diag.before_restart.count":"{count} rated before the restart","diag.before_restart.text":"As of before the restart at {time} ({cause}). A fresh rating follows once there's enough data.","diag.category.critical":"Critical","diag.category.insufficient":"Too little data","diag.category.ok":"Fine","diag.category.warning":"Warning","diag.category.watch":"Worth a look","diag.code.address_changes":"Address changed","diag.code.behind_weak_relay":"Behind a weak relay","diag.code.dup_repeats":"Duplicate reports","diag.code.failing":"Not answering","diag.code.far":"Long path","diag.code.held_back":"Held up in Zigbee2MQTT","diag.code.insufficient_data":"Too few measurements","diag.code.losing_reports":"Losing reports","diag.code.low_availability":"Rarely reachable","diag.code.missing_reports":"Not reporting","diag.code.offline":"Offline","diag.code.pairing_failed":"Pairing failed","diag.code.path_varies":"No steady route","diag.code.rejoins":"Rejoined","diag.code.route_flapping":"Route keeps flipping","diag.code.route_search":"Route search","diag.code.route_unstable":"Route changes often","diag.code.settling":"Too little data since restart","diag.code.silent_router":"Silent router","diag.code.slow":"Answers slowly","diag.code.slow_route":"Slow relay on the path","diag.code.unreliable":"Unreliable","diag.code.watch":"Sometimes slow","diag.code.weak_signal":"Weak signal","diag.count":"{shown} of {total} devices","diag.coupled":"Follows the “{field}” limit.","diag.device_more":"Details and limits","diag.device_title":"Diagnosis","diag.editor.assign":"Assign","diag.editor.assign_device":"Assign a device to this profile","diag.editor.assign_failed":"Assignment failed","diag.editor.devices":"Devices: {count}","diag.editor.global":"Global values","diag.editor.global_help":"Apply to every instance unless the instance, a profile or a device says otherwise.","diag.editor.instance":"Values of this instance","diag.editor.instance_help":"Apply to every device of this instance unless a profile or the device says otherwise.","diag.editor.level":"Edit","diag.editor.more_devices":"and {count} more","diag.error_class.busy":"coordinator busy","diag.error_class.coordinator_timeout":"timeout in the coordinator","diag.error_class.expired":"expired (sleeping device)","diag.error_class.no_ack":"no acknowledgement","diag.error_class.no_route":"no route","diag.error_class.other":"other error","diag.error_help":"Mostly: {classes}.","diag.excluded":"Hidden (measurements stay visible): {codes}","diag.hints_row":"Also: {list}","diag.exclusions.inherit":"Same as the level above","diag.exclusions.inherited":"Inherited: {list} ({source}).","diag.exclusions.note":"Hiding only removes the warning; the measurements stay visible.","diag.exclusions.own":"Own selection (an empty one counts too).","diag.fgroup.availability":"Availability","diag.fgroup.checks":"Checks","diag.fgroup.exclusions":"Hidden warnings","diag.fgroup.hops":"Hops","diag.fgroup.loss":"Unanswered and lost","diag.fgroup.rejoins":"Rejoins","diag.fgroup.report_interval":"Report interval","diag.fgroup.response_time":"Response time","diag.fgroup.retries":"Retries","diag.fgroup.routing":"Routing","diag.fgroup.samples":"Minimum amount","diag.fgroup.signal":"Signal","diag.field.availability_check":"Use the Zigbee2MQTT availability","diag.field.background":"Background checks","diag.field.failed_pct":"Unreliable from unanswered","diag.field.failing_pct":"Not answering from unanswered","diag.field.link_retry_pct":"Coordinator retries from","diag.field.lost_pct":"Lost reports from","diag.field.max_hops":"Long path from hops","diag.field.min_availability_pct":"Reachable at least","diag.field.min_lqi":"Weak signal below LQI","diag.field.min_rssi":"Weak signal up to RSSI","diag.field.min_samples":"Minimum number of measurements","diag.field.rejoins":"Rejoins from","diag.field.report_interval_min":"Expected report interval","diag.field.response_ms":"Response limit median","diag.field.response_p95_ms":"Response limit p95","diag.field.retry_pct":"Retries from","diag.field.route_changes":"Route changes from","diag.field.watch_ms":"Worth a look from median","diag.field.watch_p95_ms":"Worth a look from p95","diag.filter_clear":"Show all devices","diag.filtered":"Filtered: {category}.","diag.findings":"{count} failed pairing(s)","diag.group.attention":"Needs attention","diag.group.insufficient":"Too little data","diag.group.ok":"Fine","diag.group.watch":"Worth a look","diag.inherit_option":"Inherit","diag.inherits":"Empty: inherits {value} ({source}).","diag.inherits_unknown":"Empty: inherits the value from the level above.","diag.key.failing":"{failed} of {attempts} unanswered","diag.key.far":"{typical}","diag.key.insufficient_data":"{n} of {min} measurements","diag.key.losing_reports":"{missed} reports missing","diag.key.missing_reports":"last heard {last}","diag.key.offline":"last heard {since}","diag.key.route_unstable":"{per_hour} changes/h","diag.key.settling":"{remaining} to go","diag.key.slow":"median {p50}","diag.key.slow_route":"{relay}","diag.key.unreliable":"{failed} of {attempts} unanswered, retries {retry}","diag.key.watch":"median {p50}","diag.key.weak_signal":"LQI {lqi}","diag.limit.dup_repeats":"Limit {limit}.","diag.limit.failing":"Limit {limit} from {min} requests.","diag.limit.far":"Limit {limit}, from {n} values.","diag.limit.held_back":"Limit {limit}.","diag.limit.losing_reports":"Limit {limit}.","diag.limit.low_availability":"Limit {limit}.","diag.limit.missing_reports":"Expected at least every {interval}.","diag.limit.path_varies":"{frames} messages evaluated.","diag.limit.rejoins":"Limit {limit} per sliding hour.","diag.limit.route_flapping":"Hint from {limit} changes.","diag.limit.route_search":"From {limit}.","diag.limit.route_unstable":"Limit {limit} per sliding hour.","diag.limit.slow":"Limits {limit} and {limit95}.","diag.limit.unreliable":"Limits {limit} and {limit_retry}.","diag.limit.watch":"Worth a look from {limit} and {limit95}.","diag.limit.weak_signal":"Limits LQI {limit} and RSSI {limit_rssi}.","diag.load_failed":"Couldn't load the rating.","diag.more":"Show {count} more","diag.no_devices":"No devices rated.","diag.no_match":"No device matches the search.","diag.not_measured":"not measured","diag.not_rated":"No rating for this device yet.","diag.ok_row":"Nothing found","diag.ok_sentence":"All good ({n} measurements).","diag.ok_show":"Show {count} fine devices","diag.open_device":"Open device","diag.own_value":"Own value; without it, {parent} applies.","diag.period":"Period: {period}","diag.persistent":"For {duration} now.","diag.profile.climate_sensor":"Temperature sensor","diag.profile.create":"New profile","diag.profile.create_confirm":"Create","diag.profile.create_failed":"Profile not created","diag.profile.create_text":"A new profile inherits every value until you set your own.","diag.profile.delete":"Delete profile","diag.profile.delete_text":"“{name}” will be deleted. Its devices ({count}) then use the global and instance values; their own values stay.","diag.profile.delete_title":"Delete profile?","diag.profile.deleted":"Profile deleted.","diag.profile.deleted_note":"Profile deleted. Its devices ({count}) now use the global and instance values.","diag.profile.door_window":"Door/window contact","diag.profile.fallback_battery":"Fallback: battery end device","diag.profile.fallback_mains":"Fallback: mains end device","diag.profile.fallback_router":"Fallback: router","diag.profile.kind.fallback":"fallback profile","diag.profile.kind.own":"own profile","diag.profile.kind.standard":"standard profile","diag.profile.kind_help.fallback":"Fallback for devices that fit no other profile. You can set your own values but not delete it.","diag.profile.kind_help.own":"Your own profile. If you delete it, its devices use the global and instance values; their own values stay.","diag.profile.kind_help.standard":"Built-in profile. Your values replace the built-in ones, “Reset” takes them away again. It can't be deleted.","diag.profile.light":"Light","diag.profile.motion":"Motion sensor","diag.profile.name":"Name","diag.profile.name_builtin":"Own name (empty: default name)","diag.profile.name_required":"Enter a name.","diag.profile.none":"no profile","diag.profile.plug":"Plug","diag.profile.remote":"Remote","diag.profile.router":"Router","diag.profile.thermostat":"Radiator thermostat","diag.rated_by.auto":"Profile “{profile}” (automatic)","diag.rated_by.manual":"Profile “{profile}” (chosen by you)","diag.rated_by.none":"No profile (global and instance values)","diag.reason.address_changes":"Changed its network address {count} times, says Zigbee2MQTT.","diag.reason.behind_weak_relay":"Behind a weak relay: {relay} has poor reception (LQI {lqi}).","diag.reason.dup_repeats":"{count} reports arrived twice.","diag.reason.failing":"Not answering: {failed} of {attempts} requests got no answer ({pct}).","diag.reason.far":"Long route: usually {typical} (average {mean}).","diag.reason.held_back":"Zigbee2MQTT holds reports up: median {p50} over {n} reports. That's Zigbee2MQTT, not the device.","diag.reason.insufficient_data":"Too few measurements to rate: {n} of at least {min}.","diag.reason.losing_reports":"Losing reports: {missed} missing ({pct}).","diag.reason.low_availability":"Rarely reachable: only in {share} of the time slots ({with} of {recorded}).","diag.reason.missing_reports":"Not reporting: last heard {last}.","diag.reason.offline":"Offline according to Zigbee2MQTT, last heard {since}.","diag.reason.offline_unknown":"Offline according to Zigbee2MQTT, since when is unknown.","diag.reason.other":"Finding {code}.","diag.reason.pairing_failed":"Pairing probably failed: left again {after} after joining (key exchange).","diag.reason.path_varies":"No steady route: messages arrive via {hops} different last hops, none of them dominant (at most {share}).","diag.reason.rejoins":"Rejoined up to {count} times an hour, says Zigbee2MQTT ({total} in the period).","diag.reason.route_flapping":"Route keeps flipping: {changes} changes within {window}.","diag.reason.route_search":"{count} confirmations took long because of a route search. Those don't count as slow answers.","diag.reason.route_unstable":"Route changes often: up to {per_hour} times an hour ({changes} in the period).","diag.reason.settling":"Not enough data since the restart: {remaining} to go, {n} of {min} measurements.","diag.reason.silent_router":"A router without messages, according to Zigbee2MQTT's latest health report.","diag.reason.slow":"Slow to answer: median {p50}, p95 {p95} over {n} answers.","diag.reason.slow_route":"Slow relay on the route: {relay} stands out ({flags}).","diag.reason.unreliable":"Unreliable: {failed} of {attempts} requests unanswered ({pct}), retries {retry}.","diag.reason.watch":"Sometimes slow: median {p50}, p95 {p95} over {n} answers.","diag.reason.weak_signal":"Weak signal: LQI {lqi}, RSSI {rssi}.","diag.reason.weak_signal_reliable":"Weak signal (LQI {lqi}, RSSI {rssi}), but gets through reliably. Nothing to do.","diag.recommendation.interference_or_distance":"Good signal but lots of retries – probably interference or distance. Keep it away from Wi-Fi routers and metal, or put a Zigbee router closer.","diag.restart":"restart {time} ({cause})","diag.restart.collector_restarted":"collector","diag.restart.coordinator_reset":"coordinator","diag.restart.z2m_online":"Zigbee2MQTT","diag.search":"Search device","diag.settings.assign_reason":"Automatic assignment: {profile}, because {reason}.","diag.settings.not_found":"These settings don't exist (any more).","diag.settings.profile":"Profile","diag.settings.profile_auto":"Automatic ({profile})","diag.settings.profile_none":"No profile (global and instance values)","diag.settings.read_only":"Read only: only administrators or accounts with write access can change this.","diag.settings.reset":"Reset","diag.settings.reset_done":"Reset.","diag.settings.reset_text":"All own values on this level are removed; the inherited ones apply again.","diag.settings.reset_title":"Reset own values?","diag.settings.save":"Save","diag.settings.saved":"Saved, applies right away.","diag.settings.title":"Limits and profile","diag.short":"Only briefly so far ({duration}).","diag.source.default":"default","diag.source.device":"device","diag.source.global":"global","diag.source.instance":"instance","diag.source.profile":"profile","diag.source.standard_profile":"standard profile","diag.stop.coordinator":"Coordinator to HA","diag.stop.devices":"Devices","diag.stop.devices.line":"{attention} need attention · {watch} worth a look","diag.stop.routers":"Relays/routers","diag.stop.routers.line":"{routers} with traffic · {bottlenecks} bottlenecks","diag.stops":"Diagnosis steps","diag.suggest.applied":"Suggestion applied.","diag.suggest.apply":"Apply suggestion","diag.suggest.basis":"Based on {n} answers from {from} to {to}, measured median {p50}, p95 {p95}.","diag.suggest.state.insufficient_data":"No suggestion yet: needs at least 100 answered requests.","diag.suggest.state.insufficient_history":"No suggestion yet: needs at least 7 days of history.","diag.suggest.state.none":"No suggestion for this level.","diag.suggest.state.out_of_range":"No suggestion: the values are outside the measuring range.","diag.suggest.state.suggested":"Suggested response limits that match how the device has behaved.","diag.suggest.state.unreliable":"No suggestion: too many requests went unanswered.","diag.suggest.state.within_limits":"No suggestion needed: everything is within the limits.","diag.suggest.title":"Suggestion from the history","diag.suggest.values":"Suggestion: response limit median {p50}, p95 {p95}.","diag.suspected":"(probably)","diag.unit.count":"count","diag.unit.per_hour":"per hour","diag.unknown_time":"unknown","diag.unrated.debounced":"not rated (device uses debounce)","diag.unrated.no_sign_of_life":"never heard","diag.unrated.not_measured":"not measured","diag.unrated.not_supported":"not supported","diag.unrated.only_not_device_failures":"only failures outside the device","diag.unrated.signal_unrated":"not rated (no signal values)","diag.unrated_item":"{aspect}: {reason}","diag.value.none":"none","diag.value.off":"off","diag.value.on":"on","diag.value.unset":"not set (not rated)","diag.verdict.attention":"Needs attention","diag.verdict.line":"{critical} critical · {warning} warning · {watch} worth a look · {ok} fine · {insufficient} with too little data","diag.verdict.none":"No values yet","diag.verdict.none_line":"No device has enough measurements to rate yet.","diag.verdict.ok":"Everything is fine","diag.verdict.watch":"Nothing urgent, a few to keep an eye on","diag.warning.address_changes":"address changes","diag.warning.behind_weak_relay":"behind a weak relay","diag.warning.dup_repeats":"duplicate reports","diag.warning.failing":"not answering","diag.warning.far":"long path","diag.warning.held_back":"Zigbee2MQTT delays","diag.warning.link_retries":"retries on the link","diag.warning.losing_reports":"losing reports","diag.warning.not_answering":"missing answers","diag.warning.offline":"offline (availability)","diag.warning.path_varies":"no steady route","diag.warning.rejoins":"rejoins","diag.warning.route_unstable":"route changes often","diag.warning.silent":"not reporting","diag.warning.slow":"slow","diag.warning.slow_route":"slow route","diag.warning.unreliable":"unreliable","diag.warning.watch":"sometimes slow","diag.warning.weak_signal":"weak signal","duration.days":"{days} d","duration.days_hours":"{days} d {hours} h","duration.hours":"{hours} h","duration.hours_minutes":"{hours} h {minutes} min","duration.minutes":"{minutes} min","error.code.disconnected":"Not connected","error.code.forbidden":"Permission missing","error.code.internal":"Internal error, see the log","error.code.invalid_request":"Invalid input","error.code.not_found":"Not found","error.code.timeout":"Timed out","error.code.unavailable":"Currently unavailable","error.code.unknown_command":"Not supported by the server","error.code.unsupported_version":"API version mismatch","error.component":"This part can't be shown right now. The rest of the page works.","error.load_failed":"Couldn't load the data.","event.certainty.observed":"observed","event.certainty.suspected":"suspected","event.firmware.compare":"Compare before and after","event.level.critical":"critical","event.level.normal":"unremarkable","event.level.warning":"warning","event.reset_reason.external":"external reset","event.reset_reason.power_up":"power on","event.reset_reason.unknown":"unknown","event.reset_reason.watchdog":"watchdog","event.stack_status.channel_changed":"channel changed","event.stack_status.network_closed":"joining closed","event.stack_status.network_down":"network down","event.stack_status.network_opened":"joining opened","event.stack_status.network_up":"network up","event.stack_status.not_joined":"not joined","event.stack_status.unknown":"unknown status","event.summary.address_changed":"The device changed its network address: {from} → {to}.","event.summary.capability_changed":"{capability} is now {state}.","event.summary.collector_restarted":"The collector in Zigbee2MQTT restarted.","event.summary.coordinator_reset":"The coordinator restarted (reason: {reason}).","event.summary.firmware_changed":"The coordinator firmware changed: {from} → {to}.","event.summary.data_gap.azd_stopped":"AZD wasn't running for {duration}; there's no data for that time.","event.summary.data_gap.collector_dropped":"The collector dropped {count} event(s) before sending them.","event.summary.data_gap.collector_restart":"The collector restarted; data is missing for the time in between ({duration}).","event.summary.data_gap.mqtt_disconnected":"The MQTT broker connection was down for {duration}; data is missing for that time.","event.summary.data_gap.transport_queue":"{count} message(s) were dropped before processing (queue full).","event.summary.data_gap_batches":"{count} collector batch(es) didn't arrive; some data is missing.","event.summary.data_gap_storage":"The storage dropped {observations} measurement(s) and {events} event(s); the history has gaps.","event.summary.incident_end":"Over after {duration}: {text}.","event.summary.incident_start":"Start: {text}.","event.summary.mass_outage":"{count} devices offline together","event.summary.pairing_failed":"Pairing failed: the device left the network again after {seconds} s (probably during the key exchange).","event.summary.pairing_failed_unknown":"Pairing failed: the device left the network again (probably during the key exchange).","event.summary.planned_interruption":"Zigbee2MQTT was stopped for an energy scan for {duration} and is running again.","event.summary.planned_interruption_failed":"Zigbee2MQTT was stopped for an energy scan and isn't running again. Start it by hand.","event.summary.rating_changed":"Rating changed: {from} → {to}.","event.summary.rating_removed":"No longer rated: the device was removed.","event.summary.recovery_action":"AZD started Zigbee2MQTT again after the energy scan; it is running again.","event.summary.recovery_action_failed":"AZD started Zigbee2MQTT after the energy scan, but it hasn't checked in.","event.summary.stabilized":"The network is stable again: {minutes} min without a new disturbance.","event.summary.stabilized_unknown":"The network is stable again.","event.summary.stack_status":"The coordinator's Zigbee stack reports: {status}.","event.summary.test_failed":"{test} failed ({reason}).","event.summary.transport_failure":"The serial link to the coordinator failed ({layer}, status {status}).","event.summary.z2m_restarted":"Zigbee2MQTT is online again after an interruption.","event.test.coordinator_check":"Check for missing routers","event.test.e2e_test":"End-to-end test","event.test.health_check":"Reachability check","event.test_reason.no_answer":"no answer","event.test_reason.not_in_inventory":"not in the inventory","event.test_reason.not_sent":"not sent","event.test_reason.other":"other error","event.test_reason.read_failed":"could not be read","event.test_reason.timeout":"timeout","event.test_reason.unavailable":"Zigbee2MQTT was no longer reachable","event.transport_layer.ash":"ASH layer","event.transport_layer.ezsp":"EZSP layer","event.type.address_changed":"Address change","event.type.capability_changed":"Capability changed","event.type.capture_disturbed":"No data reaching AZD","event.type.collector_restarted":"Collector restarted","event.type.communication_interrupted":"Communication interrupted","event.type.coordinator_reset":"Coordinator restarted","event.type.data_gap":"Data gap","event.type.firmware_changed":"Firmware changed","event.type.infrastructure_problem":"Infrastructure problem","event.type.mass_outage":"Mass outage","event.type.pairing_failed":"Pairing failed","event.type.planned_interruption":"Planned interruption","event.type.rating_changed":"Rating changed","event.type.recording_stopped":"Capture stopped","event.type.recovery_action":"Recovery action","event.type.stabilized":"Stabilized","event.type.stack_status":"Zigbee stack status","event.type.test_failed":"Check failed","event.type.transport_failure":"Coordinator link failure","event.type.z2m_restarted":"Zigbee2MQTT restarted","events.explain":"The history survives restarts of AZD, Home Assistant and Zigbee2MQTT. Related events are grouped; “observed” is a fact, “suspected” a likely cause.","events.filter.all":"All event types","events.filter.all_devices":"All devices","events.filter.all_instances":"All instances","events.filter.device":"Device","events.filter.instance":"Instance","events.filter.period":"Period","events.filter.type":"Event type","events.group":"Related: {count} events from {from} to {to}","events.more":"Load older","events.more_devices":"and {count} more","events.none":"No events.","events.period.0":"Everything stored","events.period.168":"Last 7 days","events.period.24":"Last 24 hours","events.period.720":"Last 30 days","export.coordinator_hint":"The coordinator is always included.","export.data":"Data","export.data.availability":"Availability","export.data.devices":"Device inventory","export.data.events":"Events","export.data.groups":"Groups","export.data.messages":"Everything for a replay","export.data.network":"Network (bridge, coordinator, channel)","export.data.observations":"Individual measurements","export.data.state":"Device state (signal, low battery)","export.data.statistics":"Statistics","export.data_none":"Pick at least one kind of data.","export.devices":"Devices","export.devices.all":"All devices","export.devices.recorded":"All captured devices","export.devices.selected":"Selected devices","export.devices_none":"Pick at least one device.","export.download":"Download","export.downloaded":"Downloaded.","export.fact.messages":"{count} messages","export.fact.omitted":"Left out","export.fact.omitted_count":"{count} entries (reasons are in “omitted”)","export.fact.origin":"Source","export.fact.period":"Period","export.fact.period_relative":"{duration}, times relative to the start","export.fact.presence.included":"motion and presence included","export.fact.presence.removed":"motion and presence removed","export.fact.removed":"{count} without timeline (motion, presence)","export.fact.series":"{series} series with {points} values","export.fact.series_only":"{series} series","export.fact.size":"Size uncompressed","export.fact.summarized":"{count} summarized only (switching)","export.fact.switching.included":"switching times included","export.fact.switching.summary_only":"switching times summarized only","export.generating":"Creating the export …","export.instance":"Instance","export.intro":"Diagnostic data as a file, for example for a bug report. Names, IEEE addresses, areas and credentials are replaced. Check the preview before you download.","export.json":"Export file (JSON)","export.notice":"The file isn't fully anonymous: which devices you have, how many, and when they're active can say something about your home.","export.origin":"Source","export.origin.live":"Stored data","export.origin.recording":"Capture","export.period":"Period","export.period.14d":"Last 14 days","export.period.1h":"Last hour","export.period.24h":"Last 24 hours","export.period.7d":"Last 7 days","export.presence":"Include motion and presence","export.presence_hint":"Shows when someone was home (motion, doors, windows, remotes, buttons, locks). Unticked, these times are left out.","export.preview":"Create preview","export.preview_cut":"Showing the first {shown} characters; the download has the whole file.","export.preview_title":"Preview","export.privacy":"Privacy","export.read_only":"Preview and download are for administrators only.","export.recording_range":"Capture period: {from} – {to}","export.recording_release_hint":"The capture is kept. Once you have everything, release it above.","export.resolution":"Statistics resolution","export.resolution.1h":"1 hour","export.resolution.5m":"5 minutes","export.resolution.auto":"Automatic","export.split_hint":"Too big for one file? Export the devices in several batches.","export.switching":"Include switching times","export.switching_hint":"When lights, plugs, switches and blinds were switched. Unticked, only a summary without times.","export.time":"Times","export.time.absolute":"Real time","export.time.relative":"Counted from the start (recommended)","export.title":"Export data","export.truncated":"Cut short by limits: {sections}. Select less.","form.choose":"Choose","form.whole_number":"Enter a whole number.","format.value_unit":"{value} {unit}","fw.after":"After","fw.after_start":"After starts","fw.before":"Before","fw.before_end":"Before ends","fw.change":"Update","fw.change.custom":"Own point in time","fw.change.option":"{time}: {from} → {to}","fw.col.after":"After","fw.col.before":"Before","fw.col.diff":"Difference","fw.col.figure":"Figure","fw.col.verdict":"Rating","fw.compare":"Compare","fw.counts":"{better} better, {worse} worse, {unchanged} unchanged","fw.counts_open":"{count} not rated","fw.current":"Current firmware: {version} ({type})","fw.current_unknown":"Firmware not known yet: Zigbee2MQTT hasn't reported a revision.","fw.figure.disturbances_per_day":"Network disturbances","fw.figure.mac_retry_share":"Radio retries (ZeroStack)","fw.figure.noack_share":"Not acknowledged (ZeroStack)","fw.figure.rejoins_per_day":"Rejoins","fw.figure.report_loss_share":"Lost reports","fw.figure.response_median":"Response time (median)","fw.figure.response_p95":"Response time (p95)","fw.figure.retries_per_request":"Retries per request","fw.figure.route_changes_per_day":"Route changes","fw.figure.unanswered_share":"Unanswered requests","fw.gaps":"{count} gap(s)","fw.help":"Both periods are the same length. “After” starts {settle} minutes after the update so the network can settle. Only existing data is compared; nothing is sent.","fw.none":"No firmware change seen yet. You can still compare two periods.","fw.period":"{from} to {to}, {coverage} recorded","fw.problem.future":"“After” must start in the past.","fw.problem.order":"“Before” must end before “after” starts.","fw.problem.time":"Enter both points in time.","fw.rules":"Compares shares per request and events per day, not totals. No rating below {coverage} % recorded time, {requests} requests or {events} events in total. Under {threshold} % difference a value counts as unchanged.","fw.running":"still running","fw.since":"since {time}","fw.span":"Length of each period","fw.span.14d":"14 days","fw.span.24h":"24 hours","fw.span.3d":"3 days","fw.span.6h":"6 hours","fw.span.7d":"7 days","fw.state.insufficient_data":"too little data","fw.state.no_data":"no data","fw.state.not_available":"not available","fw.state.ok":"–","fw.table":"Comparison before and after","fw.title":"Firmware comparison","fw.unit.per_day":"per day","fw.unit.per_request":"per request","fw.unknown":"unknown","fw.verdict.better":"better","fw.verdict.insufficient_data":"too little data","fw.verdict.not_available":"not available","fw.verdict.unchanged":"unchanged","fw.verdict.worse":"worse","groups.meta":"Group {id} · {members} members","groups.none":"No groups in Zigbee2MQTT.","groups.unnamed":"Group {id}","history.availability.note":"Latest report from Zigbee2MQTT","history.availability.offline":"Reported offline","history.availability.online":"Reported online","history.empty":"Nothing happened in this period.","history.empty_help":"Status changes, new routes, parent changes, joins and tests show up here.","history.joined.text":"Through {parent}","history.joined.title":"Joined the network","history.joins_partial":"Joins only for the last 2 days.","history.parent.changed":"Parent changed","history.parent.first":"Parent known","history.parent.first_text":"Connected via {to}","history.parent.text":"Before {from}, now {to}","history.rating.text":"From {from} to {to}","history.route.text":"Before {from} ({hops_from} hops), now {to} ({hops_to} hops)","history.route.title":"Route changed","history.subtitle":"{period}, newest first","history.test.failed":"Failed: {answered} of {total} answers","history.test.median":", median {ms}","history.test.no_answers":"No result ({state})","history.test.open":"View result","history.test.passed":"Passed: {answered} of {total} answers","history.test.reason":" · {reason}","history.test.state.cancelled":"cancelled","history.test.state.failed":"failed","history.test.state.instance_stopped":"instance stopped","history.test.state.restart":"restart","history.test.state.succeeded":"nothing asked","history.test.state.timed_out":"timed out","history.test.unrated":"{answered} of {total} answers","history.title":"What happened","history.truncated":"Only the newest {n} entries.","header.all_instances":"All instances","header.instance":"Instance","header.tasks_chip":"Running: {text}. Go to tasks","impact.active":"active","impact.active.help":"Sends messages to devices, so it adds radio traffic.","impact.disruptive":"disruptive","impact.disruptive.help":"Can disturb devices or the network, briefly or for good.","impact.none":"no radio traffic","impact.none.help":"Only changes Zigbee2MQTT, sends nothing to devices.","impact.passive":"passive","impact.passive.help":"No Zigbee radio traffic.","info.api":"API version","info.azd":"AZD and platform","info.collector_bundle":"Collector: shipped","info.collector_installed":"Collector: installed","info.collector_running":"Collector: running","info.config_schema":"Configuration schema","info.connection.serial":"serial (USB)","info.connection.tcp":"network (TCP)","info.contract":"Collector interface","info.coordinator_adapter":"Coordinator: adapter","info.coordinator_connection":"Coordinator: connection","info.coordinator_ezsp":"Coordinator: EZSP version","info.coordinator_firmware":"Coordinator: firmware","info.coordinator_ieee":"Coordinator: IEEE address","info.coordinator_product":"Coordinator: product id","info.coordinator_release":"Coordinator: release","info.coordinator_transport":"Coordinator: transport revision","info.coordinator_type":"Coordinator: type","info.ha":"Home Assistant","info.herdsman":"zigbee-herdsman","info.hint":"Every version AZD can find out. Device firmware is on each device's page.","info.python":"Python","info.schema":"Database schema","info.sqlite":"SQLite","info.version":"AZD","info.z2m":"Zigbee2MQTT","info.zerostack":"ZeroStack","infra.collector":"Data collection","infra.collector.active":"Active","infra.collector.last":"last batch {time}","infra.collector.none":"Unknown – collector not heard yet","infra.collector.quiet":"No new data","infra.collector.unjudged":"Unknown","infra.flag.bridge_busy":"Zigbee2MQTT is busy at times","infra.flag.bridge_late":"Zigbee2MQTT is slow","infra.flag.help.bridge_busy":"During load peaks some answers arrive late.","infra.flag.help.bridge_late":"Messages are held up inside Zigbee2MQTT. That affects every device, not just one.","infra.flag.help.mqtt_slow":"Messages take unusually long through the MQTT broker.","infra.flag.mqtt_slow":"MQTT is slow","infra.kind.capture_disturbed":"No data coming in","infra.kind.coordinator_unresponsive":"Coordinator not responding","infra.kind.help.capture_disturbed":"AZD isn't getting any data right now. Your devices are probably fine, but they can't be rated until it's back.","infra.kind.help.coordinator_unresponsive":"The coordinator is connected, but hardly anything gets through. AZD's guess.","infra.kind.help.host_transport":"Lots of rejected parameters or duplicate sends: more likely the host or the integration than the devices.","infra.kind.help.mass_outage":"Many devices went offline within a short time. There's probably one common cause.","infra.kind.help.z2m_offline":"Zigbee2MQTT is offline. Devices can't be rated until it's back.","infra.kind.host_transport":"Host or integration problem","infra.kind.mass_outage":"Many devices offline at once","infra.kind.z2m_offline":"Zigbee2MQTT not reachable","infra.last_message":"Last device message","infra.last_message.none":"None since start","infra.mqtt":"MQTT","infra.mqtt.connected":"Connected","infra.mqtt.down":"Disconnected","infra.mqtt.none":"Unknown","infra.mqtt.problem.auth_failed":"Login refused","infra.mqtt.problem.error":"Disconnected (error)","infra.mqtt.problem.refused":"Connection refused","infra.mqtt.problem.timeout":"Timed out","infra.mqtt.problem.tls_failed":"TLS failed","infra.mqtt.problem.unreachable":"Broker unreachable","infra.mqtt.replay":"Replay, no MQTT","infra.since":"since {time}","infra.storage":"Database","infra.storage.failed":"Not usable","infra.storage.memory":"Live data only (no database)","infra.storage.ok":"Ready","infra.storage.opening":"Opening","infra.storage.paused":"Paused (backup)","infra.storage.unknown":"Unknown","infra.storage.write_errors":"Write errors, retrying","infra.title":"Infrastructure","infra.z2m":"Zigbee2MQTT","infra.z2m.connecting":"Connecting","infra.z2m.no_mqtt":"Unknown – MQTT disconnected","infra.z2m.no_state":"Unknown – no bridge state","infra.z2m.offline":"Offline","infra.z2m.online":"Online","infra.z2m.reported":"reported {time}","infra.z2m.unknown":"Unknown","infra.z2m.version":"Version {version}","infra.z2m.waiting":"Unknown – no data yet","instances.base_topic":"Base topic","instances.empty":"No instance set up yet.","instances.ha_hint":"Instances are managed in Home Assistant through the integration.","instances.ha_link":"Go to Devices & services","link.down.text":"Connection lost. What you see is the last known state and may be out of date.","link.down.title":"Connection lost","log.following":"Following the newest lines","log.gap":"More lines came in than AZD keeps; older ones are missing.","log.hint":"The latest lines of the Zigbee2MQTT log (level in Zigbee2MQTT: {level}). The filters only change this view.","log.latest":"Jump to latest","log.level.debug":"DEBUG","log.level.error":"ERROR","log.level.info":"INFO","log.level.warn":"WARNING","log.level.warning":"WARNING","log.lines":"Log lines","log.min.debug":"Everything","log.min.error":"errors only","log.min.info":"info and above","log.min.warning":"warning and above","log.min_level":"Minimum level (display only)","log.paused":"Paused – {count} new lines","log.search":"Filter text (display only)","log.values_hidden":"(device values hidden)","log.write_only":"Only users with write access can see the Zigbee2MQTT log, because it contains MQTT payloads.","manage.actions":"Actions","manage.replay_locked":"Replay – actions are locked, AZD sends nothing.","map.availability.offline":"offline","map.availability.online":"online","map.availability.unknown":"unknown","map.canvas_label":"Network map with {nodes} devices and {edges} connections","map.card.open":"Open map in AZD","map.card.title":"Zigbee network map","map.detail.area":"Area","map.detail.availability":"Availability","map.detail.diagnosis":"Diagnosis","map.detail.last_seen":"last seen {ago}","map.detail.model":"Model","map.detail.neighbors":"Neighbour table","map.detail.note":"Note","map.detail.parent":"Parent","map.detail.parent_contradictory":"conflicting – several routers report the device","map.detail.parent_unknown":"not known","map.detail.path":"Last path","map.detail.role":"Role","map.detail.table":"Table","map.edge.lqi_by":"LQI according to {name}: {lqi}","map.edge.rssi":"RSSI according to the coordinator: {value} (ZeroStack)","map.filter.area":"Area","map.filter.area_all":"All areas","map.filter.category":"Diagnosis","map.filter.category_all":"All categories","map.filter.role":"Role","map.filter.role_all":"All roles","map.filter.router":"Router","map.filter.router_all":"All routers","map.filter.signal":"Signal","map.filter.signal_all":"All connections","map.filter.signal_unmeasured":"Not measured","map.filter.signal_weak":"Weak only","map.fit":"Fit to view","map.kind.historical":"Earlier route (24 h)","map.kind.observed":"Observed path","map.kind.possible":"Possible link (neighbour table)","map.kind.unknown":"Path with unknown hops","map.legend":"Legend","map.load_failed":"Couldn't load the map.","map.neighbor_state.no_scan":"not queried yet","map.neighbor_state.not_reported":"reported by no router","map.neighbor_state.reported":"reported in neighbour tables","map.neighbors":"Neighbours per router","map.neighbors_all":"All neighbours","map.neighbors_n":"{n} strongest neighbours","map.no_hits":"no matches","map.no_tables":"no neighbour tables","map.offline_zone":"Offline routers without position","map.open_device":"Device page","map.open_diagnosis":"Open diagnosis","map.open_ha":"Open in Home Assistant","map.path.estimated":"presumed","map.path.gap":"{hops} hops, stops in between unknown","map.path.last_hop":"last hop","map.path.none":"no path observed yet","map.path.route_record":"route record","map.rearrange":"Rearrange","map.replay":"Replay – no scan possible","map.role.coordinator":"Coordinator","map.role.end_device":"End device","map.role.router":"Router","map.role.unknown":"Unknown","map.routes.failed":"Routing table not answered","map.routes.not_asked":"Routing table not queried","map.routes.not_supported":"Routing table not supported","map.routes.offline_skipped":"Routing table skipped (offline)","map.routes.ok":"{n} active routes","map.routes.remembered":"Skipped next time (no routing table).","map.rtg_unsupported":"Without routing table","map.scan.cancel":"Cancel","map.scan.failed":"The map scan could not be started.","map.scan.hint":"Queries the neighbour tables of {n} routers one after another, with a pause before each. Usually a few seconds per router (e.g. 30 routers in about 4 min); AZD waits at most {max} min.","map.scan.joined":"A map scan is already running; its progress is shown.","map.scan.last_answer":"Last answer: {name}, {ago}","map.scan.locked":"Next scan possible in {min} min.","map.scan.never":"No map scan yet.","map.scan.not_streamed":"not streamed","map.scan.not_streamed_hint":"Without a collector channel Zigbee2MQTT queries by itself; the map appears only at the end.","map.scan.not_streamed_progress":"Zigbee2MQTT queries {total} routers and reports no progress meanwhile; the map arrives at the end, all at once.","map.scan.progress":"Router {done} of {total}","map.scan.query.lqi":"Asking {name} for its neighbour table (attempt {attempt})","map.scan.query.rtg":"Asking {name} for its routing table (attempt {attempt})","map.scan.query.z2m_networkmap":"Zigbee2MQTT queries all routers","map.scan.read_only":"Only administrators can refresh the map.","map.scan.replay":"No scans in replay.","map.scan.routes":"Read routes as well","map.scan.routes_hint":"With routes the routing table of each router is read as well: takes longer and causes more radio traffic; AZD waits at most {max} min.","map.scan.skip_offline":"Skip offline routers","map.scan.skip_offline_z2m":"Only with a collector channel","map.scan.start":"Refresh","map.scan.state.cancelled":"cancelled","map.scan.state.failed":"failed","map.scan.state.interrupted":"interrupted","map.scan.state.timed_out":"timed out","map.scan.tables_only":"Neighbour tables from Zigbee2MQTT available, no own scan yet.","map.scan.wait":"waiting {s} of {max} s","map.scan.waiting_radio":"Waiting for the radio (another task is running).","map.scan.z2m":"Zigbee2MQTT","map.search":"Search device","map.select_hint":"Tap a device for details, route and links. Esc clears the selection.","map.show_on_map":"Show on map","map.source.azd_scan":"AZD scan","map.source.join":"join","map.source.last_hop":"last hop","map.source.neighbor_table":"neighbour table","map.source.route_record":"route record","map.source.routing_table":"routing table","map.source.unknown":"unknown","map.source.z2m_observed":"Zigbee2MQTT map","map.source.z2m_request":"scan via Zigbee2MQTT","map.style.unmeasured":"Not measured","map.style.weak":"Weak","map.summary":"Summary","map.table.data_from":"data of the previous scan","map.table.entries":"{n} neighbours","map.table.failed":"not answered","map.table.not_asked":"not queried","map.table.not_supported":"not supported","map.table.offline_skipped":"skipped (offline)","map.table.ok":"answered","map.tables":"Neighbour tables","map.tables_age":"{count} routers, newest {ago}","map.unattached.no_connection":"No connection known","map.unattached.no_parent":"Parent not known","map.x_of_y":"{x} of {y}","map.zoom_in":"Zoom in","map.zoom_out":"Zoom out","metric.as_of":"as of {time}","metric.availability":"Availability","metric.availability.detail":"Reachable in {with} of {recorded} time slots","metric.incomplete":"period not fully recorded","metric.reason.few_everywhere":"Not enough values in any time slot.","metric.reason.gap_open":"Unknown: AZD had no data for a while.","metric.reason.needs_diagnosis":"Available once the devices have been rated.","metric.reason.no_answer":"No request was answered.","metric.reason.no_observation":"Nothing heard from this device.","metric.reason.no_request":"No requests seen.","metric.reason.no_retries":"No retries counted.","metric.reason.no_rtt":"No response time measured.","metric.reason.not_recorded":"Nothing recorded in this period.","metric.reason.not_supported":"The collector or coordinator doesn't provide this.","metric.reason.short_history":"Needs {minutes} min of history first.","metric.reason.stable_whole_only":"Only for the whole network and up to now.","metric.reason.state.insufficient_data":"Too few values to tell.","metric.reason.state.no_data":"No values in this period.","metric.reason.state.not_countable":"Can't be counted here.","metric.reason.state.not_supported":"The collector or coordinator doesn't provide this.","metric.reason.state.unavailable":"Not available yet.","metric.reason.too_few":"{n} of at least {min} values","metric.response_time":"Response time","metric.response_time.detail":"Median · p95 {p95} · {n} answers","metric.retries":"Retries","metric.retries.detail":"{total} retries for {requests} requests","metric.retries.value":"{rate} per request","metric.stable.at_least":"at least since {time}","metric.stable.critical":"{count} devices critical","metric.stable.critical_more":"{count} critical","metric.stable.critical_one":"1 device critical","metric.stable.disturbed":"Disturbed right now","metric.stable.disturbed_detail":"The disturbance is still going on.","metric.stable.exact":"since {time}","metric.stable.warning":"{count} devices with warnings","metric.stable.warning_one":"1 device with a warning","metric.stable_since":"Stable for","metric.state.insufficient_data":"Not enough data","metric.state.no_data":"No data","metric.state.not_countable":"Not countable","metric.state.not_supported":"Not supported","metric.state.ok":"Values available","metric.state.unavailable":"Not available","metric.unanswered.detail":"{count} of {attempts}","metric.unanswered.timeouts":"{count} of them timed out","metric.unanswered_requests":"No answer","metrics.device_title":"Key metrics and response time","metrics.load_failed":"Couldn't load the key metrics.","metrics.period":"Period","metrics.period.14d":"Last 14 days","metrics.period.1h":"Last hour","metrics.period.24h":"Last 24 hours","metrics.period.7d":"Last 7 days","metrics.period.button.14d":"14 d","metrics.period.button.1h":"1 h","metrics.period.button.24h":"24 h","metrics.period.button.7d":"7 d","metrics.period.short.14d":"last 14 days","metrics.period.short.1h":"last 1 h","metrics.period.short.24h":"last 24 h","metrics.period.short.7d":"last 7 days","metrics.replay":"Replay","metrics.title":"Key metrics","nav.devices":"Devices","nav.devices_short":"Devices","nav.diagnosis":"Diagnosis","nav.diagnosis_short":"Diagnosis","nav.events":"Events","nav.label":"AZD navigation","nav.log":"Z2M log","nav.map":"Network map","nav.more":"More","nav.more_label":"More views","nav.overview":"Overview","nav.overview_short":"Overview","nav.radio":"Radio analysis","nav.routers":"Routers","nav.routers_short":"Routers","nav.settings":"Settings","nav.tasks":"Tasks","nav.tasks_active":"{count} running or waiting","nav.tests":"Tests","picker.all":"Select all","picker.count":"{selected} of {total} selected","picker.empty":"No matching devices.","picker.none":"Select none","picker.search":"Search devices","provenance.coordinator":"from the coordinator","provenance.derived":"derived","provenance.estimated":"estimated","provenance.measured":"measured","radio.attention.restart_failed":"Zigbee2MQTT ({target}) didn't come back after the energy scan.","radio.attention.steps":"Start Zigbee2MQTT by hand (add-on or container), then check Tasks.","radio.attention.waiting_for_access":"Zigbee2MQTT ({target}) was stopped for an energy scan; AZD is waiting for management access to start it again.","radio.card.open":"Open radio analysis","radio.card.title":"Radio channels","radio.channel":"Channel","radio.channel_n":"Channel {n}","radio.chart.label":"Energy per channel: {name}","radio.chart.own":"Operating channel {channel} (includes your own Zigbee traffic)","radio.chart.own_short":"in use","radio.chart.table":"Values as table","radio.chart.wifi":"Overlaps a Wi-Fi channel (by frequency, not measured)","radio.chart.wifi_channel":"Channel {n}","radio.chart.wifi_short":"Wi-Fi","radio.compare":"Comparison","radio.compare_chart":"Comparison of the energy per channel: {a} and {b}","radio.compare_line":"{a} ({at}) versus {b} ({bt})","radio.confirm.go":"Stop Zigbee2MQTT and measure","radio.confirm.name":"Name of the scan","radio.confirm.name_help":"Give it a name of your own if you want to keep the measurement; otherwise it's removed automatically at some point.","radio.confirm.no_control":"Nothing can be switched in that time and automations won't react.","radio.confirm.planned":"AZD doesn't report the pause as an outage.","radio.confirm.radio_busy":"Another radio task is running; the scan waits until it's done.","radio.confirm.radio_free":"Radio free, no other task running.","radio.confirm.restart":"Afterwards AZD restarts Zigbee2MQTT no matter what, even after an error or cancel.","radio.confirm.text":"Zigbee2MQTT will be off for about 30 s.","radio.confirm.text_last":"Zigbee2MQTT will be off; last time for {duration}.","radio.confirm.title":"Start energy scan?","radio.delete":"Delete {name}","radio.delete_confirm":"Delete","radio.delete_text":"The scan “{name}” from {time} will be deleted.","radio.delete_title":"Delete scan?","radio.diff":"Difference ({unit})","radio.diff_help":"Difference in percentage points (first minus second scan). Channels missing from either scan are left out.","radio.diff_title":"Largest differences","radio.error.bad_answer":"Unexpected answer from the coordinator","radio.error.connect_failed":"No connection to the coordinator","radio.error.connection_lost":"Connection to the coordinator lost","radio.error.formation_failure":"Coordinator reports FormationFailure","radio.error.no_answer":"Coordinator does not answer","radio.error.scan_failed":"Coordinator reports an error status","radio.error.scan_refused":"Coordinator refuses the scan","radio.error.scan_timeout":"Scan result did not arrive in time","radio.error.start_failed":"Coordinator network could not be started","radio.error.start_timeout":"Coordinator network did not start in time","radio.error.start_z2m_manually":"Start Zigbee2MQTT by hand","radio.failed_not_saved":"Failed or cancelled scans aren't saved; you'll only find them under Tasks.","radio.foreign":"Another AZD installation is working on this network right now (until {time} at the latest).","radio.head.channel":"Operating channel {channel}","radio.head.coordinator":"Coordinator {type}","radio.head.scan":"Energy scan of all 16 Zigbee channels","radio.instance":"Instance","radio.meaning":"What the value means","radio.meaning.after":"Afterwards","radio.meaning.after.text":"The pause counts as planned. After the restart AZD waits a while before it flags devices again.","radio.meaning.limits":"Limits","radio.meaning.limits.text":"A few seconds' snapshot; Wi-Fi, Bluetooth and microwaves vary through the day.","radio.meaning.own":"Operating channel","radio.meaning.own.text":"Includes your own Zigbee traffic, so it's higher.","radio.meaning.quantity":"Quantity","radio.meaning.quantity.text":"Received energy per channel, briefly measured by the coordinator, scaled to 0–100 %.","radio.name_too_long":"80 characters at most.","radio.never_automatic":"AZD never changes the channel on its own.","radio.none":"No scan saved yet.","radio.not_measured":"not measured","radio.occupancy":"Channel occupancy","radio.offline":"Z2M stopped for {duration}","radio.over_limit":"All {max} saved scans have a name. Delete one or remove its name, otherwise no new scan can start.","radio.pick":"Select {name} for the comparison","radio.quietest":"Quietest channels of this scan: {channels}.","radio.reason.coordinator_address_unknown":"The coordinator's address is unknown. Enter it in the setup.","radio.reason.coordinator_not_accessible":"AZD can't reach the coordinator (e.g. the USB stick belongs to the Zigbee2MQTT add-on).","radio.reason.coordinator_not_zstack":"The energy scan only works with Z-Stack coordinators.","radio.reason.intervention_open":"Zigbee2MQTT isn't back yet from an earlier energy scan.","radio.reason.no_bridge_info":"No bridge info from Zigbee2MQTT yet.","radio.reason.no_way":"This installation can't stop Zigbee2MQTT; in Home Assistant that needs the Supervisor and the Zigbee2MQTT add-on.","radio.reason.not_set_up":"No management access set up. An admin can choose one under “Set up”.","radio.reason.replay":"Not possible in replay.","radio.reason.way_not_offered":"The chosen way isn't available in this mode.","radio.recommend.available":"Channels with the lowest maximum over {scans} scans: {channels}.","radio.recommend.missing":"For a channel recommendation AZD needs scans at different times of day: {scans} of {required} scans, {windows} of {required_windows} times of day.","radio.rename":"Rename {name}","radio.rename_text":"Leave it empty to remove the name.","radio.rename_title":"Rename scan","radio.running":"Energy scan running: {stage}.","radio.running_label":"Progress of the energy scan","radio.saved":"Saved scans","radio.saved_help":"Pick two to compare; tap a name to show it.","radio.scan_line":"Measurement: “{name}” · {time} · energy per channel, relative 0–100 %","radio.setup.addon":"Zigbee2MQTT add-on","radio.setup.coordinator":"Address of the coordinator (optional)","radio.setup.coordinator_help":"e.g. tcp://192.0.2.10:6638 or /dev/ttyUSB0. Empty: taken from the Zigbee2MQTT configuration.","radio.setup.max_scans":"Saved scans at most","radio.setup.min_scans":"Scans for a recommendation","radio.setup.min_windows":"Time windows for a recommendation","radio.setup.open":"Set up","radio.setup.text":"AZD uses this to stop Zigbee2MQTT for the energy scan and start it again afterwards. No setup, no energy scan.","radio.setup.title":"Management access","radio.setup.way":"Way","radio.setup.way.ha_supervisor":"Home Assistant Supervisor (add-on)","radio.setup.way.none":"None (energy scan off)","radio.setup.way_help":"How AZD stops and starts Zigbee2MQTT.","radio.snapshot":"A scan is a snapshot.","radio.stage.checking":"Checking state","radio.stage.restarting":"Starting Zigbee2MQTT","radio.stage.saving":"Saving the scan","radio.stage.scanning":"Measuring channels ({sweep} of {sweeps})","radio.stage.stopping":"Stopping Zigbee2MQTT","radio.start":"Start energy scan","radio.state.unavailable":"Energy scan not available: {reason}","radio.state.unsupported":"Energy scan not supported: {reason}","radio.tag.compare":"comparison","radio.tag.shown":"shown","radio.to_tasks":"View in Tasks","radio.unit.pp":"percentage points","radio.warn":"Zigbee2MQTT is off briefly for the scan. AZD restarts it afterwards no matter what, even after an error or cancel.","radio.warn_last":"Zigbee2MQTT is off briefly for the scan, last time for {duration}. AZD restarts it afterwards no matter what, even after an error or cancel.","read.answered_after":"First answer after {value} (measured from sending)","read.button":"Ask the device","read.cancel":"Cancel","read.counts":"{answered} of {total} values answered, {failed} failed","read.failed_names":"Failed: {names}","read.not_answered":"No answer received","read.nothing_readable":"No value of this device can be read. AZD only checks whether it answers.","read.progress":"{sent} of {total} values requested","read.reason":"Reason: {reason}","read.reason.aps_no_ack":"The device didn't confirm receipt","read.reason.channel_access_failure":"Radio channel busy (interference)","read.reason.delivery_failed":"Delivery failed","read.reason.internal":"Internal error, see the log","read.reason.mac_no_ack":"The next hop didn't confirm","read.reason.no_answer":"No answer in time","read.reason.no_route":"The coordinator has no route to the device","read.reason.not_awake":"The device didn't wake up in time","read.reason.not_in_inventory":"The device is no longer in the inventory","read.reason.not_readable":"Zigbee2MQTT knows nothing it can read from this device","read.reason.not_sent":"Could not be sent","read.reason.other":"Other error","read.reason.timeout":"Timed out","read.reason.transaction_expired":"The message expired at the parent (is the device asleep?)","read.reason.unsupported_attribute":"The device doesn't support this value","read.reason.wake_limit":"The device is asleep, and too many devices are already waiting to wake up","read.state.answered":"The device answered","read.state.cancelled":"Cancelled","read.state.expired":"The device didn't wake up","read.state.failed":"Request failed","read.state.no_answer":"No answer","read.state.not_readable":"Nothing to ask","read.state.running":"Asking the device …","read.state.waiting":"Will ask when it wakes up","read.unanswered_names":"Without answer: {names}","read.values_hint":"Updates the signal and “last heard”. You'll see the values themselves in Zigbee2MQTT or Home Assistant.","read.waiting_until":"The device is asleep. AZD asks as soon as it reports (until {time}). Pressing a button usually wakes it.","recording.chosen":"{count} devices selected.","recording.duration":"Duration","recording.duration_hint":"Whole hours from 1 to {max}, suggested {default}.","recording.export":"Export capture","recording.export_instance":"Export capture of {name}","recording.exported_none":"no instance yet","recording.fact.ends":"Ends at the latest","recording.fact.exported":"Fully exported","recording.fact.keep_until":"Kept until","recording.fact.last":"Last capture","recording.fact.limit":"Size limit","recording.fact.max_duration":"Maximum duration","recording.fact.observations":"Measurements","recording.fact.runtime":"Running for","recording.fact.scope":"Scope","recording.fact.space":"Space used (estimate)","recording.fact.started":"Started","recording.fact.state":"State","recording.fact.stopped":"Stopped","recording.intro":"Captures everything that happens during a period, so you can replay a fault later or share it as test data. The data is kept until you export or release it, for {keep} days at most.","recording.keeps_running":"Keeps running when you close this page.","recording.limit_hint":"Up to {limit}. Stops at the limit without deleting anything.","recording.load_error":"The saved capture state couldn't be read; an earlier capture has been released.","recording.not_persistent":"Without a database the capture is lost at the next restart.","recording.outcome.discarded":"released","recording.outcome.expired":"time limit reached","recording.outcome.exported":"exported and released","recording.read_only":"Starting, stopping and exporting are for administrators only.","recording.reason.duration":"maximum duration reached","recording.reason.manual":"stopped by hand","recording.reason.size":"size limit reached","recording.release":"Release","recording.release_note":"If you do nothing, it's released on {time}.","recording.release_text":"The data will then be deleted after the normal retention time, like everything else. Export what you need first.","recording.release_title":"Release the capture?","recording.released":"Released; normal retention applies again.","recording.replay":"No capture in replay; exporting test data still works.","recording.scope":"Scope","recording.scope_all":"All devices of all instances","recording.scope_choose":"Selected devices","recording.scope_selected":"{count} selected devices","recording.space":"{used} of {max} ({percent} %)","recording.start":"Start capture","recording.started":"Capture started.","recording.state.idle":"No capture","recording.state.recording":"Running","recording.state.stopped":"Stopped, data kept","recording.stop":"Stop capture","recording.stop_text":"What has been captured so far is kept until you export or release it, for {days} days at most.","recording.stop_title":"Stop the capture?","recording.stopped":"Capture stopped.","recording.title":"Capture","refresh.failed":"Not refreshed: {sources}. Everything else is up to date.","route.auto_period":"The route changes a lot ({changes} times in 2 h), so the view shows 2 h. Frequent changes usually mean several equally good or only weak paths.","route.before_first":"before the first route record","route.chain.direct":"direct","route.chain_line":"{hops} hops · {share} · {records}× · {time}","route.changes":"Last changes","route.changes.all":"Show all {count} changes","route.changes.from":"Before","route.changes.held":"Held for","route.changes.less":"Show fewer changes","route.changes.time":"Time","route.changes.to":"New","route.claim":"{source}: {value} ({time})","route.current":"current","route.deviates_banner":"Route probably out of date at times: in {minutes} minutes ({pct} %) messages came via a different last relay than expected. Route records only arrive on changes.","route.direct":"direct (no relay)","route.estimated_hops":"estimated hop count","route.fact.differs":"differs – route possibly out of date","route.fact.differs_now":"differs","route.fact.direction":"Device → coordinator; the way back is at best presumably the same","route.fact.fits":"matches the route","route.fact.hops":"Hops","route.fact.last_hop":"Last hop","route.fact.older":"older than the route record; the newer one applies","route.fact.parent":"Parent","route.fact.parent_na":"n/a (routers forward on their own)","route.fact.parent_none":"no source names one","route.fact.path":"Path","route.fact.path_last_hop":"incomplete: no route record, only the last hop","route.fact.path_route":"Route record {time} · {ago}","route.fact.path_unknown":"unknown: no path data","route.fact.searches":"Route searches","route.fact.searches_value":'{count} "no route" confirmations in the period',"route.fact.signal":"Signal per hop","route.fact.signal_measured":"{count} of {total} sections measured","route.fact.superseded":"The last route ({chain}) is just the last known one: most later messages came via a different last relay.","route.history":"Route history","route.history_empty":"No path data in the period.","route.history_incomplete":"Raw values only go back to {from}. Before that, the history only shows the route at the time; single changes are under “Last changes”.","route.history_range":"{from} – {to}","route.hop_label":"Hop {n}","route.hop_label_unnumbered":"Hop","route.hops.no_data":"no data in the period","route.hops.not_supported":"not supported (collector delivers no last hop)","route.hops.source.direct":"measured","route.hops.source.estimated":"estimated","route.hops.source.route":"estimated, confirmed by route records","route.hops.value":"{hops} ({relays} relays)","route.hops_label":"Hop {from}–{to}","route.last_hop_line":"heard {count}× · last {time}","route.legend.current":"current chain","route.legend.deviates":"last hop differs","route.legend.former":"former chain","route.legend.last_hop_minute":"message came over this last relay (per minute)","route.legend.match":"last hop matches","route.legend.no_chain":"Without a route record no relay chain is known.","route.legend.no_route":"last hop, route unknown","route.legend.record":"route record confirms chain","route.legend.unknown":"route unknown","route.link.coordinator_origin":"measured by the coordinator, mean of {count} messages in the period","route.link.hears":"{owner} reports {other} with LQI {value}","route.link.not_reported":"{owner} does not report {other}","route.link.table_origin":"neighbour table · {ago}","route.link.weaker":"weaker direction","route.load_failed":"Couldn't load the route to the coordinator.","route.lqi.good":"good","route.lqi.medium":"medium","route.lqi.strong":"strong","route.lqi.weak":"weak","route.lqi_value":"LQI {value}","route.node.coordinator":"Coordinator","route.node.device_line":"Device · {role}","route.node.last_hop":"Last hop","route.node.relay":"Relay {n}","route.node.relay_unnumbered":"Relay","route.node.target":"Destination","route.node.unknown":"unknown","route.node.unresolved":"unknown device (address {address})","route.not_supported":"No hops or last hop here: the collector for this coordinator doesn't provide them. The route stays unknown; the rest of the diagnosis carries on.","route.parent":"Parent","route.parent_hint":"No parent known: neither a route record nor the join message names one, and there are no neighbour tables without a map scan. Common for sleeping battery devices and not a fault on its own. Last heard {heard}.","route.parent_hint_tables":"No parent known: neither a route record nor the join message names one, and no neighbour table from the last map scan lists the device as a child. Common for sleeping battery devices and not a fault on its own. Last heard {heard}.","route.parent_presumed":"Parent (presumed)","route.path_label":"Path from the device to the coordinator","route.period":"Period of the path","route.period.14d":"14 d","route.period.1h":"1 h","route.period.24h":"24 h","route.period.2h":"2 h","route.period.7d":"7 d","route.period.custom":"in the chosen period","route.rare":"Rare paths ({count})","route.receiver_hears":"{receiver} hears {sender}","route.reliability.confirmed":"measured","route.reliability.contradictory":"contradictory","route.reliability.possibly_stale":"possibly out of date","route.reliability.suspected":"presumed","route.reliability.unknown":"unknown","route.reverse_unknown":"reverse direction unknown","route.role.coordinator":"Coordinator","route.role.end_device":"End device","route.role.router":"Router","route.role.unknown":"Role unknown","route.section_unknown":"unknown – {why}","route.select_chain":"Show this route in the path","route.selected":"selected","route.selected_banner":"Earlier route: valid {from} to {to} according to the route record.","route.show_current":"Show current route","route.signal_unknown":"Signal unknown","route.source.join":"Join message","route.source.last_hop":"Last hop at the coordinator","route.source.neighbor_table":"Neighbour table","route.source.none":"no source","route.source.route_record":"Route record","route.source.routing_table":"Routing table","route.sources_note":"Sources: route record (device to coordinator, only on change), last hop at the coordinator, join message. Neighbour tables only come with a map scan.","route.stripe":"Last hop at the coordinator (per minute)","route.stripe_line":"{minutes} minutes with reception · {deviating}× differing","route.subtitle":"Device → parent → relays → coordinator","route.suspected.last_hop_estimated_two_hops":"presumed only: the estimated hop count suggests exactly one relay; no route record confirms it","route.tile.chains":"Chains","route.tile.chains_sub":"different relay chains","route.tile.changes":"Changes","route.tile.changes_many":"at least {count}","route.tile.changes_sub":"in {period}","route.tile.hops":"Hops","route.tile.hops_sub":"shortest to longest route","route.tile.phase":"Longest phase","route.tile.phase_sub":"without a change","route.title":"Path to the coordinator","route.unknown_hops":"unknown ({count} hops)","route.unknown_hops_none":"unknown (hop count unknown)","route.via_last_hop":"via {name} (last hop)","route.why.insufficient_data":"too little data","route.why.needs_neighbor_or_routing_table":"neighbour tables only come with a map scan","route.why.no_data":"no data in the period","route.why.no_frame_with_last_hop":"no message with a last hop","route.why.no_link_quality":"no link quality measured","route.why.no_path_data":"no path data in the period","route.why.no_route_record":"without a route record the stops in between are unknown","route.why.not_heard_directly_only":"the sender didn't only reach the coordinator directly","route.why.not_measured":"neighbour table without an LQI value","route.why.not_reported":"neither side lists the other in its neighbour table","route.why.not_supported":"not supported","route.why.unavailable":"not available","route.why.unknown":"reason unknown","routers.basis":"Period {period} · based on {devices} devices with route data, {frames} messages, {direct} of them direct","routers.basis_period":"Period {period}","routers.bottleneck":"Bottleneck","routers.bottleneck_banner":"Bottleneck: {uses} of {devices} devices with route data depend on {name} (more than {pct} %).","routers.card.bar":"{share} of devices with route data","routers.card.basis":"Period {period} · based on {devices} devices with route data","routers.card.open":"All routers","routers.card.title":"Active routers","routers.col.link":"Link","routers.col.rtt":"Response time","routers.col.usage":"Usage","routers.critical":"Critically dependent (mains devices: {count}): they rely on exactly one router; no other route was seen in the period.","routers.critical_chip":"{count} critically dependent","routers.critical_hints":"End devices with only one router: {count}. That's normal for end devices with a parent.","routers.critical_on":"depends only on {router}","routers.dependency.dependent":"dependent","routers.dependency.occasional":"occasional","routers.dev.count":"Messages","routers.dev.count_value":"{count} of {total}","routers.dev.critical":"critical: no other path","routers.dev.dependency":"Dependency","routers.dev.last":"last","routers.dev.name":"Device","routers.dev.share":"Share","routers.load_failed":"Couldn't load router usage.","routers.no_devices":"No devices in the period.","routers.none_with_traffic":"No router was a last hop in the period.","routers.note":"Usage = messages that reached the coordinator with this router as the last hop. Route records don't count. Dependent means: at least {share} % share, {messages} messages and used in the last {hours} h (configurable).","routers.note.no_forwarded_traffic_observed":"no forwarded traffic observed","routers.note.seen_only_in_route_records":"only seen as an intermediate relay in route records","routers.open_router":"Open {name}","routers.rtt_value":"Median {p50} · p95 {p95}","routers.state.no_data":"Not enough data: no message with a last hop in this period. The routers may still be forwarding.","routers.state.not_supported":"Router usage not supported: the collector for this coordinator doesn't provide the last hop (e.g. EmberZNet). Link quality and response time are still shown.","routers.title":"Routers","routers.unresolved":"Unknown last relays","routers.unresolved_line":"{count} messages","routers.usage":"{observed} of {devices} devices · {uses} dependent","routers.without":"Without observed traffic","rssi.source":"RSSI at the coordinator, last message (device table via ZeroStack, read {ago})","rssi.value":" · RSSI {value}","scenes.title":"Scenes","scenes.unnamed":"Scene {id}","settings.collector":"Collector","settings.collector.auto":"Update the collector automatically","settings.collector.auto_help":"If Zigbee2MQTT runs another collector version than the one shipped with AZD, AZD installs the matching one by itself after a short wait. Applies to all instances; if no collector is installed or it was changed by hand, nothing happens. At most one attempt per AZD version; the outcome shows below at the instance.","settings.collector.auto_title":"Update automatically","settings.collector.help":"The collector is an extension inside Zigbee2MQTT. Installing, updating and removing it only change Zigbee2MQTT and cause no radio traffic.","settings.export":"Export and capture","settings.info":"About","settings.instances":"Instances","settings.profiles":"Diagnosis profiles","settings.storage":"Storage","settings.system":"System","settings.z2m":"Zigbee2MQTT","settings.z2m.help":"Log level and restart of Zigbee2MQTT. Shows what Zigbee2MQTT has confirmed.","source.device_get":"Device details","source.device_list":"Device list","source.event_list":"Events","source.instances":"Instances","source.other":"other data","source.status":"System state","source.storage":"Storage settings","source_of.azd":"stored in AZD","source_of.collector":"observed by the collector","source_of.ha":"from Home Assistant","source_of.inventory":"from the Zigbee2MQTT inventory","source_of.none":"no source","source_of.z2m":"reported by Zigbee2MQTT","state.as_of":"As of {time}","state.loading":"Loading …","state.read_only":"Read only: only administrators can make changes.","state.stale":"outdated","storage.buffered":"Not written yet","storage.dropped":"Dropped (buffer full)","storage.effective":"Actually: {value} {unit} – cut short by the size limit.","storage.failure":"Reason","storage.intro":"How long AZD keeps measurements and events and how big the database may get. Applies without a restart.","storage.profile":"Profile","storage.profile.custom":"Own values","storage.profile.sd_card":"Spare the SD card","storage.profile.sd_card_price":"Raw data 24 h, writing every {minutes} min. After a hard crash up to {minutes} minutes of data are missing.","storage.profile.standard":"Standard","storage.invalid":"Enter whole numbers.","storage.last_flush":"Last written","storage.oldest_events":"Oldest event","storage.oldest_raw":"Oldest raw value","storage.range":"allowed {min} to {max} {unit}","storage.saved":"Saved.","storage.set_aside":"Damaged file set aside","storage.setting.buffer_limit":"Buffer limit","storage.setting.event_retention_days":"Keep events","storage.setting.flush_interval_s":"Write interval","storage.setting.max_size_mb":"Database size limit","storage.setting.raw_retention_hours":"Keep raw data","storage.setting.rollup_1h_retention_days":"Keep hourly values","storage.setting.rollup_5m_retention_days":"Keep 5-minute values","storage.shorter_text":"Older data is deleted for good at the next cleanup.","storage.shorter_title":"Shorten retention?","storage.title":"Storage","storage.used":"Used storage","storage.used_of":"{used} of {max} used","sys.active_tasks":"Active tasks","sys.background":"Background checks","sys.background.help":"Pings mains-powered devices now and then so you notice when one stops answering. Costs a little radio traffic; battery devices are never woken. A profile can leave devices out.","sys.background.hour":"1 hour","sys.background.hours":"{count} hours","sys.background.interval":"Each device at most every","sys.background.switch":"Background checks on","sys.capabilities":"Capabilities","sys.capabilities.value":"{available} available · {limited} limited · {unsupported} not supported","sys.cause.bridge_state_offline":"Zigbee2MQTT went offline","sys.cause.bridge_state_online":"Zigbee2MQTT is back online","sys.cause.broker_disconnected":"broker disconnected","sys.cause.no_batch_since_install":"no batch since the installation","sys.cause.no_collector_batch":"no batch from the collector","sys.cause.z2m_offline":"Zigbee2MQTT offline","sys.collector.installed_no_data":"Installed, but no data","sys.collector.quiet":"No more data","sys.collector.receiving":"Data arriving","sys.collector.setting_up":"Setting up","sys.collector.unknown":"Unknown","sys.coordinator":"Coordinator","sys.core":"AZD","sys.database":"Database","sys.diag_settings":"Diagnosis settings","sys.disk_life":"Disk wear according to the Supervisor","sys.disk_life.none":"not reported (only Home Assistant OS with the Supervisor reports it)","sys.dropped":"{count} message(s) dropped","sys.errors":"Internal errors","sys.errors.core":"{failures} in the self-diagnosis","sys.errors.value":"Processing {ingest} · self-diagnosis {infra} · rating {diagnosis}","sys.gaps":"Detected gaps","sys.gaps.last":"last {time}","sys.gaps.value":"{batches} batches lost · {events} events dropped in the collector · {transport} messages dropped in transport","sys.interface.diagnostics":"Diagnostics interface (collector)","sys.interface.management":"Management interface","sys.last_telemetry":"Last telemetry","sys.management.available":"available","sys.management.not_set_up":"not set up","sys.management.unavailable":"not available","sys.management.unsupported":"not supported","sys.medium":"Storage medium","sys.medium.emmc":"eMMC","sys.medium.hdd":"Hard disk","sys.medium.hint":'On this medium the profile "Spare the SD card" spares the drive: raw data {hours} h, writing every {minutes} min. AZD changes nothing by itself.',"sys.medium.hint_link":"Choose profile","sys.medium.nvme":"NVMe","sys.medium.profile_active":'Profile "Spare the SD card" is active.',"sys.medium.sd_card":"SD card","sys.medium.ssd":"SATA SSD","sys.medium.uncertain":"detection uncertain","sys.medium.unknown":"Unknown","sys.medium.usb":"USB (exact type unclear)","sys.medium.virtual":"Virtual disk","sys.messages":"Messages per minute","sys.messages.too_little":"too little data: only {covered} of {window} minutes","sys.messages.value":"MQTT {mqtt} · collector observations {collector}","sys.mode.production":"production","sys.mode.replay":"replay","sys.mode.test":"test","sys.no_data":"No self-diagnosis available.","sys.origin.decision":"user decision","sys.origin.former":"from the former project","sys.origin.new":"assumption","sys.processing":"Processing in AZD","sys.processing.value":"{p50} ms typical · {p95} ms worst","sys.queue":"Queue","sys.queue.none":"not available (no queue of its own, or not connected)","sys.queue.value":"{queued} of at most {limit} messages waiting","sys.threshold.azd_gap_min_s":"AZD stop counts as gap from","sys.threshold.bridge_busy_p99_ms":"Zigbee2MQTT busy from (p99)","sys.threshold.bridge_late_min_samples":"Zigbee2MQTT slow: minimum samples","sys.threshold.bridge_late_p95_ms":"Zigbee2MQTT slow from (p95)","sys.threshold.capture_silence_s":"“No data” after silence of","sys.threshold.changed":"changed","sys.threshold.collector_setup_s":"Collector: setup time","sys.threshold.coordinator_check_timeout_s":"Router check timeout","sys.threshold.default":"default {value}","sys.threshold.flags_window_min":"Network notes: window","sys.threshold.hang_baseline_min":"Hang: comparison period","sys.threshold.hang_baseline_min_frames":"Hang: minimum traffic for comparison","sys.threshold.hang_failed_pct":"Hang: share of failed sends","sys.threshold.hang_frame_rate_pct":"Hang: radio traffic below","sys.threshold.hang_min_sends":"Hang: minimum sends","sys.threshold.hang_srsp_timeouts":"Hang: SRSP timeouts","sys.threshold.hang_window_min":"Hang: window","sys.threshold.health_check_timeout_s":"Reachability check timeout","sys.threshold.health_stale_min":"bridge/health outdated after","sys.threshold.host_duplicates_min":"Host: duplicate sends","sys.threshold.host_rejections_min":"Host: parameter rejections","sys.threshold.host_window_min":"Host: window","sys.threshold.mass_outage_min_devices":"Mass outage: minimum devices","sys.threshold.mass_outage_pct":"Mass outage: share of devices","sys.threshold.mass_outage_window_s":"Mass outage: window","sys.threshold.mqtt_slow_min_samples":"MQTT slow: minimum samples","sys.threshold.mqtt_slow_p95_ms":"MQTT slow from (p95)","sys.threshold.stabilization_min":"Stable after","sys.thresholds":"Limits for infrastructure problems","sys.thresholds.help":"When AZD blames the infrastructure rather than single devices. Each value shows where it comes from.","sys.thresholds.invalid":"{name}: enter a whole number.","sys.thresholds.kept":"The previous values still apply.","sys.thresholds.reset":"All to default","sys.thresholds.saved":"Saved.","sys.version":"Version","sys.versions":"Versions","sys.versions.value":"Collector {collector} · Zigbee2MQTT {z2m} · herdsman {herdsman} · coordinator firmware {firmware}","sys.warning.collector_copy":"Second collector under another name ({names}); the old one may be running","sys.warnings":"Warnings","sys.warnings.none":"none","sys.writes":"Writes","sys.writes.reason.not_readable":"not readable","sys.writes.reason.too_little_data":"too little data yet","sys.writes.value":"{amount} per day (whole disk)","sys.zerostack":"ZeroStack telemetry","sys.zerostack.check":"Check for ZeroStack","sys.zerostack.check_failed":"last check without an answer from the coordinator","sys.zerostack.checked":"checked {time}","sys.zerostack.dup_failed":"last reading of the duplicate counters failed ({reason})","sys.zerostack.dup_off":"duplicate counters switched off after three failures","sys.zerostack.dup_paused":"duplicate counters cannot be read right now ({reason}); next try {time}","sys.zerostack.help":"Extra values straight from a ZeroStack firmware. “Check for ZeroStack” asks the coordinator once, no radio traffic.","sys.zerostack.help_on":"ZeroStack detected. When on, the coordinator reports retries and signal on the first hop, its device table and dropped duplicates. No extra radio traffic.","sys.zerostack.history":"History reported by the coordinator (ZeroStack)","sys.zerostack.history.chart":"Share of retried frames per {step}, highest value {max}","sys.zerostack.history.device":"{name}: {retried} retried · {noack} without ACK ({sent} frames)","sys.zerostack.history.dup":"{n} duplicates dropped","sys.zerostack.history.empty":"No stored values in this period yet.","sys.zerostack.history.incomplete":"Older values are already deleted; complete from {time}.","sys.zerostack.history.dropped":"Gap: {n} values couldn't be stored (buffer full or write error).","sys.zerostack.history.rssi":"ACK RSSI mean {mean}, weakest {min}","sys.zerostack.history.summary":"{sent} frames sent · {retried} retried · {noack} without ACK","sys.zerostack.history.unavailable":"History cannot be loaded right now.","sys.zerostack.history.worst":"Most retries","sys.zerostack.no_answer":"The collector didn't answer in time. The state shows up once it does.","sys.zerostack.nodes":"{n} devices at the coordinator","sys.zerostack.overflow":"duplicate counters overflowed: {n} not counted (24 h)","sys.zerostack.read_error.cursor":"pages of the answer out of order","sys.zerostack.read_error.malformed":"unexpected answer","sys.zerostack.read_error.pages":"too many pages","sys.zerostack.read_error.slow_answer":"answer came too late","sys.zerostack.read_error.status":"coordinator reports status {status}","sys.zerostack.read_error.timeout":"no answer","sys.zerostack.reason.collector_outdated":"collector too old, update it","sys.zerostack.reason.no_collector":"no collector","sys.zerostack.reason.not_zerostack":"coordinator without ZeroStack","sys.zerostack.reason.not_zstack":"Z-Stack coordinators only","sys.zerostack.reason.waiting":"waiting for the collector","sys.zerostack.state.error":"error","sys.zerostack.state.not_checked":"not checked","sys.zerostack.state.off":"off","sys.zerostack.state.on":"on","sys.zerostack.state.refused":"refused (off until restart)","sys.zerostack.state.starting":"switching on","sys.zerostack.state.unavailable":"not available","sys.zerostack.state.unsupported":"not supported by the coordinator","sys.zerostack.switch":"Switch telemetry on","sys.zerostack.topo":"device table read {time}","sys.zerostack.topo_failed":"last reading of the device table failed ({reason})","sys.zerostack.topo_off":"device table switched off after three failures","sys.zerostack.topo_paused":"the coordinator's device table cannot be read right now ({reason}); next try {time}","task.type.background_check":"Background check","task.type.device_read":"Read from device","task.type.device_test":"Device test","task.type.e2e_test":"End-to-end test","task.type.energy_scan":"Energy scan","task.type.network_map":"Network map","task.type.network_test":"Router test","task.type.wake_test":"Wake-up test","tasks.all_history":"Full history","tasks.cancel":"Cancel","tasks.cancel_label":"Cancel {task}","tasks.cancelled.instance_stopped":"cancelled (instance reloaded or removed)","tasks.cancelled.restart":"cancelled (restart)","tasks.cancelled.user":"cancelled (by hand)","tasks.col.duration":"Duration","tasks.col.result":"Result","tasks.col.scope":"Scope","tasks.col.time":"Time","tasks.col.type":"Kind","tasks.details":"Details","tasks.details_label":"Details of {task}","tasks.duration.min_s":"{min} min {s} s","tasks.duration.observed":"–","tasks.duration.unknown":"–","tasks.explain":"Only one radio-heavy task runs per Zigbee network at a time; the others start on their own afterwards, in this order. The wait doesn't count towards response time.","tasks.filter.all":"All","tasks.filter.errors":"only with errors","tasks.filter.label":"Filter the history","tasks.filter.observed":"include Z2M frontend","tasks.history.explain":"Cancelled and failed tasks stay here too. AZD only sees requests from the Zigbee2MQTT frontend by their answer, so their duration is unknown. The history survives restarts.","tasks.history.none":"No task finished in this period.","tasks.intro.history":"All finished queries, scans and tests in one place.","tasks.intro.running":"Queries, scans and tests keep running when you close the page.","tasks.journal_error":"The task journal was unreadable and was set aside (ending .broken), so the earlier history is missing.","tasks.more":"Load more","tasks.none_recent":"No task has finished yet.","tasks.none_running":"Nothing running right now. A task starts, for example, with “Ask the device” on a device page.","tasks.not_persistent":"Without a place for the journal, tasks and history are lost at the next restart.","tasks.open_device":"Open device","tasks.origin.azd":"AZD","tasks.origin.observed":"Z2M frontend · only observed · time = end","tasks.period.24h":"24 h","tasks.period.30d":"30 d","tasks.period.7d":"7 d","tasks.progress":"{done} of {total}","tasks.progress_label":"Progress of {task}","tasks.progress_not_streamed":"{total} routers, no interim progress from Zigbee2MQTT","tasks.queue_position":"position {n} in the queue","tasks.radio.busy":"Radio in use by “{task}” (started {since})","tasks.radio.explain":"Only one radio-heavy task at a time. The others start on their own afterwards, in this order.","tasks.reason.coordinator_failed":"Coordinator error during the scan","tasks.reason.internal":"Internal error, see the log","tasks.reason.service_failed":"Zigbee2MQTT could not be controlled","tasks.reason.service_state_unknown":"State of Zigbee2MQTT unknown","tasks.reason.timeout":"Maximum duration of the task reached","tasks.reason.z2m_not_back":"Zigbee2MQTT did not come back","tasks.recent":"Recently finished","tasks.recovered":"{count} tasks were cancelled by an AZD restart and not started again.","tasks.recovered_one":"1 task was cancelled by an AZD restart and not started again.","tasks.result.energy_saved":"Scan saved","tasks.result.map":"{nodes} devices · {links} links","tasks.result.read":"{answered}/{total} answered","tasks.result.read_failed":"{count} failed","tasks.result.test":"{answered}/{total} answered","tasks.running":"Running","tasks.scope.network":"whole network","tasks.scope.network_no_routes":"whole network, without routes","tasks.scope.network_routes":"whole network, with routes","tasks.started":"started {time}","tasks.state.cancelled":"cancelled","tasks.state.failed":"failed","tasks.state.running":"running","tasks.state.succeeded":"done","tasks.state.timed_out":"timed out","tasks.state.waiting":"waiting","tasks.tab.history":"History","tasks.tab.running":"Running and waiting","tasks.tab.running_count":"Running and waiting ({count})","tasks.tabs":"Task sections","tasks.times.queue":"waiting for the radio {value}","tasks.times.radio":"of which adapter and radio {value} (collector)","tasks.times.radio_missing":"time in adapter and radio not measured (no collector value)","tasks.times.response":"answer {value} (measured in AZD)","tasks.times.wake":"waiting for wake-up {value}","tasks.times.z2m":"Zigbee2MQTT and MQTT {value} (calculated)","tasks.wait.device_asleep":"waiting for the device to wake up · uses no radio · at most until {until}","tasks.wait.radio_busy":"waiting for the radio · reason: “{task}” is running","tasks.wait.starting":"starting …","tasks.waiting":"Waiting","tests.again":"Test again","tests.all_history":"All in the history","tests.background.checking":"checking","tests.background.explain":"Checks single mains-powered devices at long intervals, never during a test or another task. A profile can leave devices out. Interval and switch are also under Settings → System.","tests.background.kept":"Results and last checks survive restarts.","tests.background.last":"Last: {device} at {time} · {result}","tests.background.memory":"Results are kept until the next restart only.","tests.background.paused.after_task":"paused: shortly after a task","tests.background.paused.no_candidates":"no suitable device (mains powered, interviewed, readable value, not excluded by its profile)","tests.background.paused.off":"switched off","tests.background.paused.radio_busy":"paused: radio busy","tests.background.paused.settling":"paused: network settles after the start","tests.background.paused.task_active":"paused: another task is running","tests.background.paused.unavailable":"paused: Zigbee2MQTT not reachable","tests.background.paused.wake_test":"paused: wake-up test running","tests.background.state":"Interval {interval} per device · {candidates} devices suitable · {checks} checks","tests.background.switch":"Check devices in the background","tests.background.title":"Background checks","tests.code.busy":"coordinator busy, not the device","tests.code.channel_error":"the collector's read channel did not take the request, not the device","tests.code.channel_timeout":"no reply from the collector, not the device","tests.code.coordinator_timeout":"coordinator did not take the request, not the device","tests.code.needs_collector":"testable only with the collector","tests.code.not_readable":"no readable value","tests.code.other":"a Zigbee2MQTT error AZD can't classify","tests.code.other_status":"coordinator status AZD does not know (code in brackets)","tests.code.timeout":"no answer within the wait","tests.col.median":"Median","tests.col.queries":"{count} queries","tests.col.result":"Result","tests.col.router":"Router","tests.details":"Details","tests.device.button":"Test device","tests.device.cancel":"Cancel test","tests.device.details":"Test result","tests.device.last":"Last test {time}:","tests.device.asleep":"The device is asleep. AZD asks as soon as it reports.","tests.device.running":"Test running …","tests.device.wake_button":"Wake-up test","tests.device.wake_cancel":"Cancel wake-up test","tests.device.wake_running":"Wake-up test waits for the device …","tests.e2e.azd":"AZD","tests.e2e.button":"Test end to end","tests.e2e.help":"Queries {device} (router close to the coordinator) once and splits the time.","tests.e2e.mqtt_note":"Without broker timestamps MQTT cannot be separated from Zigbee2MQTT.","tests.e2e.no_target":"No reachable router with a readable value known.","tests.e2e.ok":"Answer received","tests.e2e.radio":"Radio (collector)","tests.e2e.radio_missing":"only with collector","tests.e2e.title":"End-to-end test","tests.e2e.total":"Total","tests.e2e.z2m_mqtt":"Zigbee2MQTT and MQTT","tests.error.mains_device":"Mains-powered device: use “Test device”.","tests.error.needs_collector":"This device has nothing to query. It can only be tested with the collector installed.","tests.error.no_routers":"No router found that can be tested.","tests.error.not_readable":"Zigbee2MQTT knows nothing it can read from this device, so it can't be tested.","tests.explain":"Query path: {channel} (Zigbee2MQTT reads one value from the device). Response time includes MQTT and Zigbee2MQTT; pure radio time needs the collector. If the device reports on its own during the query, that counts as the answer – so take very short times with a grain of salt.","tests.explain_collector":"Query path: the collector's query channel. Each query has its own ID and only the answer to exactly that one counts – never ordinary device reports. Response time includes MQTT and the collector; the collector measures the radio time.","tests.failures.explain":"Counted per device from tests and background checks.","tests.failures.none":"No failure codes ({tasks} tests evaluated).","tests.failures.title":"Failure codes of the last 7 days","tests.flag.failing":"not answering","tests.flag.slow":"slow","tests.flag.unreliable":"unreliable","tests.flag.watch":"watch","tests.hint.first_slow":"first answer much slower (route probably looked up again)","tests.instance":"Showing instance “{name}”; pick another one above.","tests.intro":"Asks devices directly: response time, error code and rating by profile. Each test only starts when you click, and causes radio traffic.","tests.kind.device":"Test device","tests.kind.device_help":"{queries} queries to a mains powered device","tests.kind.network":"Test routers","tests.kind.network_help":"{routers} routers, {offline} of them offline","tests.kind.wake":"Wake-up test","tests.kind.wake_help":"Battery device: waits for {samples} wake-ups","tests.kpi.answers":"Answers","tests.kpi.median":"Median","tests.kpi.slowest":"Slowest","tests.kpi.unanswered":"Without answer","tests.more.title":"More checks","tests.network.all":"Show {count} routers with {queries}/{queries}","tests.network.confirm_text":"Each router is asked several times, one after another. The radio is busy for anything else meanwhile.","tests.network.confirm_title":"Test all routers?","tests.network.fewer":"Show only conspicuous routers","tests.offline_suspected":"probably offline (not heard passively either)","tests.open_device":"Open device","tests.phase.answer":"Device is awake: query running · waiting for {waited} (time limit {timeout}) · test ends by {until}","tests.phase.query":"Query {query}/{queries} to {device} · waiting for {waited} for an answer (time limit {timeout})","tests.phase.query_late":"Query {query}/{queries} to {device} · no answer within the time limit {timeout} · waiting for {waited}, at most {left} more for a late message of Zigbee2MQTT","tests.phase.wake":"Sample {sample}/{samples}: waiting for the wake-up · uses no radio · until {until} at most","tests.query.basic_read":"Fallback without the query channel: basic read (zclVersion) via Zigbee2MQTT, as the device has no other value. The collector measures the response time; another request to the device at the same time may count.","tests.query.basic_read_short":"basic read (fallback)","tests.query.channel_lost":"The collector's query channel didn't answer in this run; the fallback was used from then on.","tests.query.collector_read":"Queried over the collector's read channel (genBasic/zclVersion, each query with its own request id).","tests.query.property":"Fallback without the query channel: one value via Zigbee2MQTT (/get). If the device reports on its own meanwhile, that may count as the answer.","tests.query.property_short":"fallback /get","tests.radio.busy":"Radio busy: “{task}” since {since}; the test waits in line","tests.radio.free":"Radio free","tests.read_only":"Read only: only users with write access can start tests.","tests.recent":"Recently finished","tests.recent_none":"No test has run yet.","tests.refused.already_running":"Already running: “{task}”","tests.refused.other":"Not started: {reason}","tests.refused.too_many_tasks":"Too many tasks queued; try again later","tests.refused.too_soon":"Next router test possible from {time}","tests.refused.wake_limit":"Too many devices already waiting to wake up; stop a test first","tests.replay":"Replay: tests are locked; you only see recorded results.","tests.result.answered":"Result {answered}/{total}","tests.result.finished":"finished {time}","tests.result.hint":"Notable: {text}","tests.result.median":"Median {value}","tests.result.none":"No results yet.","tests.result.partial":"Interim result","tests.result.title":"Result","tests.routes.button":"Query routing tables","tests.routes.confirm_text":"Zigbee2MQTT asks every router for its tables. That's a lot of radio traffic and can take a few minutes.","tests.routes.confirm_title":"Query routing tables?","tests.routes.help":"Asks all routers for their neighbour and routing tables and updates the network map. Without the collector's query channel, Zigbee2MQTT does it in one go – no sensible order and no memory of routers without a routing table.","tests.routes.started":"Query started; the results appear in the network map","tests.routes.title":"Query routing tables","tests.running":"Running tests","tests.scope.routers":"all routers","tests.scope.selection":"{count} routers","tests.show":"show","tests.start.button":"Start test","tests.start.device":"Device","tests.start.kind":"Kind of test","tests.start.network_note":"Routers that haven't been heard from come last; there's a pause between two router tests.","tests.start.pick_hint":"Without a choice all routers are tested.","tests.start.pick_routers":"Choose single routers","tests.start.routers":"{count} routers are queried one after another.","tests.start.routers_chosen":"{count} chosen routers are queried one after another.","tests.start.title":"Start test","tests.started":"Test started","tests.task_state":"Test {state}","tests.verdict.failed":"conspicuous","tests.verdict.insufficient":"too few answers for a rating","tests.verdict.passed":"inconspicuous","tests.wake.note":"For sleeping devices a long wait doesn't count as slow; only the answer after waking up is rated.","tests.wake.open":"open","tests.wake.sample":"Sample {n}","tests.wake.sample_times":"Wait for wake-up {wake} · for radio {radio}","tests.wake.samples":"Samples","tests.wake.slots":"Waiting devices: {used} of at most {limit} (tests and reads together)","tests.wake.title":"Wake-up tests","title.device":"Device","title.devices":"Devices","title.diagnosis":"Diagnosis","title.events":"Events","title.log":"Zigbee2MQTT log","title.map":"Network map","title.overview":"Overview","title.profiles":"Diagnostic profiles","title.radio":"Radio analysis","title.routers":"Routers","title.settings":"Settings","title.tasks":"Tasks","title.tests":"Tests","unit.batches":"batches","unit.count":"times","unit.days":"days","unit.dbm":"dBm","unit.events":"events","unit.gib":"GiB","unit.hops":"hops","unit.hours":"hours","unit.lqi":"LQI","unit.mb":"MB","unit.mib":"MiB","unit.minutes":"min","unit.ms":"ms","unit.percent":"%","unit.raw":"raw value","unit.s":"s","unit.seconds":"seconds","unit.values":"measurements","value.missing":"not available","value.no":"no","value.off":"off","value.on":"on","value.yes":"yes","zs.ack_signal":"acknowledgement signal avg {mean} (min {min}, {n} values)","zs.ack_signal_none":"no acknowledgement signal","zs.coordinator_view":"Coordinator's view ({time}): last hop {last_hop}, {hops} hops, RSSI {rssi}, LQI {lqi}, age {age}","zs.direct":"direct","zs.duplicates":"Dropped duplicates: {aps} APS, {nwk} NWK","zs.first_hop":"First hop: {retried} of {sent} sends retried ({pct}), {noack} without acknowledgement, {aps} APS retries","zs.note.dup_repeats":"Repeated messages","zs.note.link_retries":"Coordinator retries","zs.note.weak_signal":"Weak signal","zs.source":"Coordinator (ZeroStack)","zs.view_note":"From the coordinator's device table when it was read; kept separate from the measured hops above."}});var j5=globalThis,Y5=j5.ShadowRoot&&(j5.ShadyCSS===void 0||j5.ShadyCSS.nativeShadow)&&"adoptedStyleSheets"in Document.prototype&&"replace"in CSSStyleSheet.prototype,I3=Symbol(),_7=new WeakMap,n5=class{constructor(C,e,t){if(this._$cssResult$=!0,t!==I3)throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");this.cssText=C,this.t=e}get styleSheet(){let C=this.o,e=this.t;if(Y5&&C===void 0){let t=e!==void 0&&e.length===1;t&&(C=_7.get(e)),C===void 0&&((this.o=C=new CSSStyleSheet).replaceSync(this.cssText),t&&_7.set(e,C))}return C}toString(){return this.cssText}},X5=a=>new n5(typeof a=="string"?a:a+"",void 0,I3),v=(a,...C)=>{let e=a.length===1?a[0]:C.reduce((t,r,i)=>t+(o=>{if(o._$cssResult$===!0)return o.cssText;if(typeof o=="number")return o;throw Error("Value passed to 'css' function must be a 'css' function result: "+o+". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.")})(r)+a[i+1],a[0]);return new n5(e,a,I3)},$7=(a,C)=>{if(Y5)a.adoptedStyleSheets=C.map(e=>e instanceof CSSStyleSheet?e:e.styleSheet);else for(let e of C){let t=document.createElement("style"),r=j5.litNonce;r!==void 0&&t.setAttribute("nonce",r),t.textContent=e.cssText,a.appendChild(t)}},N3=Y5?a=>a:a=>a instanceof CSSStyleSheet?(C=>{let e="";for(let t of C.cssRules)e+=t.cssText;return X5(e)})(a):a;var{is:P6,defineProperty:E6,getOwnPropertyDescriptor:B6,getOwnPropertyNames:D6,getOwnPropertySymbols:F6,getPrototypeOf:I6}=Object,J5=globalThis,T7=J5.trustedTypes,N6=T7?T7.emptyScript:"",q6=J5.reactiveElementPolyfillSupport,V5=(a,C)=>a,q3={toAttribute(a,C){switch(C){case Boolean:a=a?N6:null;break;case Object:case Array:a=a==null?a:JSON.stringify(a)}return a},fromAttribute(a,C){let e=a;switch(C){case Boolean:e=a!==null;break;case Number:e=a===null?null:Number(a);break;case Object:case Array:try{e=JSON.parse(a)}catch{e=null}}return e}},R7=(a,C)=>!P6(a,C),O7={attribute:!0,type:String,converter:q3,reflect:!1,useDefault:!1,hasChanged:R7};Symbol.metadata??=Symbol("metadata"),J5.litPropertyMetadata??=new WeakMap;var b1=class extends HTMLElement{static addInitializer(C){this._$Ei(),(this.l??=[]).push(C)}static get observedAttributes(){return this.finalize(),this._$Eh&&[...this._$Eh.keys()]}static createProperty(C,e=O7){if(e.state&&(e.attribute=!1),this._$Ei(),this.prototype.hasOwnProperty(C)&&((e=Object.create(e)).wrapped=!0),this.elementProperties.set(C,e),!e.noAccessor){let t=Symbol(),r=this.getPropertyDescriptor(C,t,e);r!==void 0&&E6(this.prototype,C,r)}}static getPropertyDescriptor(C,e,t){let{get:r,set:i}=B6(this.prototype,C)??{get(){return this[e]},set(o){this[e]=o}};return{get:r,set(o){let H=r?.call(this);i?.call(this,o),this.requestUpdate(C,H,t)},configurable:!0,enumerable:!0}}static getPropertyOptions(C){return this.elementProperties.get(C)??O7}static _$Ei(){if(this.hasOwnProperty(V5("elementProperties")))return;let C=I6(this);C.finalize(),C.l!==void 0&&(this.l=[...C.l]),this.elementProperties=new Map(C.elementProperties)}static finalize(){if(this.hasOwnProperty(V5("finalized")))return;if(this.finalized=!0,this._$Ei(),this.hasOwnProperty(V5("properties"))){let e=this.properties,t=[...D6(e),...F6(e)];for(let r of t)this.createProperty(r,e[r])}let C=this[Symbol.metadata];if(C!==null){let e=litPropertyMetadata.get(C);if(e!==void 0)for(let[t,r]of e)this.elementProperties.set(t,r)}this._$Eh=new Map;for(let[e,t]of this.elementProperties){let r=this._$Eu(e,t);r!==void 0&&this._$Eh.set(r,e)}this.elementStyles=this.finalizeStyles(this.styles)}static finalizeStyles(C){let e=[];if(Array.isArray(C)){let t=new Set(C.flat(1/0).reverse());for(let r of t)e.unshift(N3(r))}else C!==void 0&&e.push(N3(C));return e}static _$Eu(C,e){let t=e.attribute;return t===!1?void 0:typeof t=="string"?t:typeof C=="string"?C.toLowerCase():void 0}constructor(){super(),this._$Ep=void 0,this.isUpdatePending=!1,this.hasUpdated=!1,this._$Em=null,this._$Ev()}_$Ev(){this._$ES=new Promise(C=>this.enableUpdating=C),this._$AL=new Map,this._$E_(),this.requestUpdate(),this.constructor.l?.forEach(C=>C(this))}addController(C){(this._$EO??=new Set).add(C),this.renderRoot!==void 0&&this.isConnected&&C.hostConnected?.()}removeController(C){this._$EO?.delete(C)}_$E_(){let C=new Map,e=this.constructor.elementProperties;for(let t of e.keys())this.hasOwnProperty(t)&&(C.set(t,this[t]),delete this[t]);C.size>0&&(this._$Ep=C)}createRenderRoot(){let C=this.shadowRoot??this.attachShadow(this.constructor.shadowRootOptions);return $7(C,this.constructor.elementStyles),C}connectedCallback(){this.renderRoot??=this.createRenderRoot(),this.enableUpdating(!0),this._$EO?.forEach(C=>C.hostConnected?.())}enableUpdating(C){}disconnectedCallback(){this._$EO?.forEach(C=>C.hostDisconnected?.())}attributeChangedCallback(C,e,t){this._$AK(C,t)}_$ET(C,e){let t=this.constructor.elementProperties.get(C),r=this.constructor._$Eu(C,t);if(r!==void 0&&t.reflect===!0){let i=(t.converter?.toAttribute!==void 0?t.converter:q3).toAttribute(e,t.type);this._$Em=C,i==null?this.removeAttribute(r):this.setAttribute(r,i),this._$Em=null}}_$AK(C,e){let t=this.constructor,r=t._$Eh.get(C);if(r!==void 0&&this._$Em!==r){let i=t.getPropertyOptions(r),o=typeof i.converter=="function"?{fromAttribute:i.converter}:i.converter?.fromAttribute!==void 0?i.converter:q3;this._$Em=r;let H=o.fromAttribute(e,i.type);this[r]=H??this._$Ej?.get(r)??H,this._$Em=null}}requestUpdate(C,e,t,r=!1,i){if(C!==void 0){let o=this.constructor;if(r===!1&&(i=this[C]),t??=o.getPropertyOptions(C),!((t.hasChanged??R7)(i,e)||t.useDefault&&t.reflect&&i===this._$Ej?.get(C)&&!this.hasAttribute(o._$Eu(C,t))))return;this.C(C,e,t)}this.isUpdatePending===!1&&(this._$ES=this._$EP())}C(C,e,{useDefault:t,reflect:r,wrapped:i},o){t&&!(this._$Ej??=new Map).has(C)&&(this._$Ej.set(C,o??e??this[C]),i!==!0||o!==void 0)||(this._$AL.has(C)||(this.hasUpdated||t||(e=void 0),this._$AL.set(C,e)),r===!0&&this._$Em!==C&&(this._$Eq??=new Set).add(C))}async _$EP(){this.isUpdatePending=!0;try{await this._$ES}catch(e){Promise.reject(e)}let C=this.scheduleUpdate();return C!=null&&await C,!this.isUpdatePending}scheduleUpdate(){return this.performUpdate()}performUpdate(){if(!this.isUpdatePending)return;if(!this.hasUpdated){if(this.renderRoot??=this.createRenderRoot(),this._$Ep){for(let[r,i]of this._$Ep)this[r]=i;this._$Ep=void 0}let t=this.constructor.elementProperties;if(t.size>0)for(let[r,i]of t){let{wrapped:o}=i,H=this[r];o!==!0||this._$AL.has(r)||H===void 0||this.C(r,void 0,i,H)}}let C=!1,e=this._$AL;try{C=this.shouldUpdate(e),C?(this.willUpdate(e),this._$EO?.forEach(t=>t.hostUpdate?.()),this.update(e)):this._$EM()}catch(t){throw C=!1,this._$EM(),t}C&&this._$AE(e)}willUpdate(C){}_$AE(C){this._$EO?.forEach(e=>e.hostUpdated?.()),this.hasUpdated||(this.hasUpdated=!0,this.firstUpdated(C)),this.updated(C)}_$EM(){this._$AL=new Map,this.isUpdatePending=!1}get updateComplete(){return this.getUpdateComplete()}getUpdateComplete(){return this._$ES}shouldUpdate(C){return!0}update(C){this._$Eq&&=this._$Eq.forEach(e=>this._$ET(e,this[e])),this._$EM()}updated(C){}firstUpdated(C){}};b1.elementStyles=[],b1.shadowRootOptions={mode:"open"},b1[V5("elementProperties")]=new Map,b1[V5("finalized")]=new Map,q6?.({ReactiveElement:b1}),(J5.reactiveElementVersions??=[]).push("2.1.2");var Q3=globalThis,z7=a=>a,e3=Q3.trustedTypes,P7=e3?e3.createPolicy("lit-html",{createHTML:a=>a}):void 0,G3="$lit$",Z1=`lit$${Math.random().toFixed(9).slice(2)}$`,U3="?"+Z1,W6=`<${U3}>`,j1=document,L5=()=>j1.createComment(""),d5=a=>a===null||typeof a!="object"&&typeof a!="function",K3=Array.isArray,N7=a=>K3(a)||typeof a?.[Symbol.iterator]=="function",W3=`[ 	
\f\r]`,s5=/<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g,E7=/-->/g,B7=/>/g,U1=RegExp(`>|${W3}(?:([^\\s"'>=/]+)(${W3}*=${W3}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`,"g"),D7=/'/g,F7=/"/g,q7=/^(?:script|style|textarea|title)$/i,j3=a=>(C,...e)=>({_$litType$:a,strings:C,values:e}),n=j3(1),y=j3(2),zt=j3(3),J=Symbol.for("lit-noChange"),l=Symbol.for("lit-nothing"),I7=new WeakMap,K1=j1.createTreeWalker(j1,129);function W7(a,C){if(!K3(a)||!a.hasOwnProperty("raw"))throw Error("invalid template strings array");return P7!==void 0?P7.createHTML(C):C}var Q7=(a,C)=>{let e=a.length-1,t=[],r,i=C===2?"<svg>":C===3?"<math>":"",o=s5;for(let H=0;H<e;H++){let V=a[H],s,L,d=-1,c=0;for(;c<V.length&&(o.lastIndex=c,L=o.exec(V),L!==null);)c=o.lastIndex,o===s5?L[1]==="!--"?o=E7:L[1]!==void 0?o=B7:L[2]!==void 0?(q7.test(L[2])&&(r=RegExp("</"+L[2],"g")),o=U1):L[3]!==void 0&&(o=U1):o===U1?L[0]===">"?(o=r??s5,d=-1):L[1]===void 0?d=-2:(d=o.lastIndex-L[2].length,s=L[1],o=L[3]===void 0?U1:L[3]==='"'?F7:D7):o===F7||o===D7?o=U1:o===E7||o===B7?o=s5:(o=U1,r=void 0);let M=o===U1&&a[H+1].startsWith("/>")?" ":"";i+=o===s5?V+W6:d>=0?(t.push(s),V.slice(0,d)+G3+V.slice(d)+Z1+M):V+Z1+(d===-2?H:M)}return[W7(a,i+(a[e]||"<?>")+(C===2?"</svg>":C===3?"</math>":"")),t]},l5=class a{constructor({strings:C,_$litType$:e},t){let r;this.parts=[];let i=0,o=0,H=C.length-1,V=this.parts,[s,L]=Q7(C,e);if(this.el=a.createElement(s,t),K1.currentNode=this.el.content,e===2||e===3){let d=this.el.content.firstChild;d.replaceWith(...d.childNodes)}for(;(r=K1.nextNode())!==null&&V.length<H;){if(r.nodeType===1){if(r.hasAttributes())for(let d of r.getAttributeNames())if(d.endsWith(G3)){let c=L[o++],M=r.getAttribute(d).split(Z1),p=/([.?@])?(.*)/.exec(c);V.push({type:1,index:i,name:p[2],strings:M,ctor:p[1]==="."?r3:p[1]==="?"?i3:p[1]==="@"?C3:X1}),r.removeAttribute(d)}else d.startsWith(Z1)&&(V.push({type:6,index:i}),r.removeAttribute(d));if(q7.test(r.tagName)){let d=r.textContent.split(Z1),c=d.length-1;if(c>0){r.textContent=e3?e3.emptyScript:"";for(let M=0;M<c;M++)r.append(d[M],L5()),K1.nextNode(),V.push({type:2,index:++i});r.append(d[c],L5())}}}else if(r.nodeType===8)if(r.data===U3)V.push({type:2,index:i});else{let d=-1;for(;(d=r.data.indexOf(Z1,d+1))!==-1;)V.push({type:7,index:i}),d+=Z1.length-1}i++}}static createElement(C,e){let t=j1.createElement("template");return t.innerHTML=C,t}};function Y1(a,C,e=a,t){if(C===J)return C;let r=t!==void 0?e._$Co?.[t]:e._$Cl,i=d5(C)?void 0:C._$litDirective$;return r?.constructor!==i&&(r?._$AO?.(!1),i===void 0?r=void 0:(r=new i(a),r._$AT(a,e,t)),t!==void 0?(e._$Co??=[])[t]=r:e._$Cl=r),r!==void 0&&(C=Y1(a,r._$AS(a,C.values),r,t)),C}var t3=class{constructor(C,e){this._$AV=[],this._$AN=void 0,this._$AD=C,this._$AM=e}get parentNode(){return this._$AM.parentNode}get _$AU(){return this._$AM._$AU}u(C){let{el:{content:e},parts:t}=this._$AD,r=(C?.creationScope??j1).importNode(e,!0);K1.currentNode=r;let i=K1.nextNode(),o=0,H=0,V=t[0];for(;V!==void 0;){if(o===V.index){let s;V.type===2?s=new d2(i,i.nextSibling,this,C):V.type===1?s=new V.ctor(i,V.name,V.strings,this,C):V.type===6&&(s=new a3(i,this,C)),this._$AV.push(s),V=t[++H]}o!==V?.index&&(i=K1.nextNode(),o++)}return K1.currentNode=j1,r}p(C){let e=0;for(let t of this._$AV)t!==void 0&&(t.strings!==void 0?(t._$AI(C,t,e),e+=t.strings.length-2):t._$AI(C[e])),e++}},d2=class a{get _$AU(){return this._$AM?._$AU??this._$Cv}constructor(C,e,t,r){this.type=2,this._$AH=l,this._$AN=void 0,this._$AA=C,this._$AB=e,this._$AM=t,this.options=r,this._$Cv=r?.isConnected??!0}get parentNode(){let C=this._$AA.parentNode,e=this._$AM;return e!==void 0&&C?.nodeType===11&&(C=e.parentNode),C}get startNode(){return this._$AA}get endNode(){return this._$AB}_$AI(C,e=this){C=Y1(this,C,e),d5(C)?C===l||C==null||C===""?(this._$AH!==l&&this._$AR(),this._$AH=l):C!==this._$AH&&C!==J&&this._(C):C._$litType$!==void 0?this.$(C):C.nodeType!==void 0?this.T(C):N7(C)?this.k(C):this._(C)}O(C){return this._$AA.parentNode.insertBefore(C,this._$AB)}T(C){this._$AH!==C&&(this._$AR(),this._$AH=this.O(C))}_(C){this._$AH!==l&&d5(this._$AH)?this._$AA.nextSibling.data=C:this.T(j1.createTextNode(C)),this._$AH=C}$(C){let{values:e,_$litType$:t}=C,r=typeof t=="number"?this._$AC(C):(t.el===void 0&&(t.el=l5.createElement(W7(t.h,t.h[0]),this.options)),t);if(this._$AH?._$AD===r)this._$AH.p(e);else{let i=new t3(r,this),o=i.u(this.options);i.p(e),this.T(o),this._$AH=i}}_$AC(C){let e=I7.get(C.strings);return e===void 0&&I7.set(C.strings,e=new l5(C)),e}k(C){K3(this._$AH)||(this._$AH=[],this._$AR());let e=this._$AH,t,r=0;for(let i of C)r===e.length?e.push(t=new a(this.O(L5()),this.O(L5()),this,this.options)):t=e[r],t._$AI(i),r++;r<e.length&&(this._$AR(t&&t._$AB.nextSibling,r),e.length=r)}_$AR(C=this._$AA.nextSibling,e){for(this._$AP?.(!1,!0,e);C!==this._$AB;){let t=z7(C).nextSibling;z7(C).remove(),C=t}}setConnected(C){this._$AM===void 0&&(this._$Cv=C,this._$AP?.(C))}},X1=class{get tagName(){return this.element.tagName}get _$AU(){return this._$AM._$AU}constructor(C,e,t,r,i){this.type=1,this._$AH=l,this._$AN=void 0,this.element=C,this.name=e,this._$AM=r,this.options=i,t.length>2||t[0]!==""||t[1]!==""?(this._$AH=Array(t.length-1).fill(new String),this.strings=t):this._$AH=l}_$AI(C,e=this,t,r){let i=this.strings,o=!1;if(i===void 0)C=Y1(this,C,e,0),o=!d5(C)||C!==this._$AH&&C!==J,o&&(this._$AH=C);else{let H=C,V,s;for(C=i[0],V=0;V<i.length-1;V++)s=Y1(this,H[t+V],e,V),s===J&&(s=this._$AH[V]),o||=!d5(s)||s!==this._$AH[V],s===l?C=l:C!==l&&(C+=(s??"")+i[V+1]),this._$AH[V]=s}o&&!r&&this.j(C)}j(C){C===l?this.element.removeAttribute(this.name):this.element.setAttribute(this.name,C??"")}},r3=class extends X1{constructor(){super(...arguments),this.type=3}j(C){this.element[this.name]=C===l?void 0:C}},i3=class extends X1{constructor(){super(...arguments),this.type=4}j(C){this.element.toggleAttribute(this.name,!!C&&C!==l)}},C3=class extends X1{constructor(C,e,t,r,i){super(C,e,t,r,i),this.type=5}_$AI(C,e=this){if((C=Y1(this,C,e,0)??l)===J)return;let t=this._$AH,r=C===l&&t!==l||C.capture!==t.capture||C.once!==t.once||C.passive!==t.passive,i=C!==l&&(t===l||r);r&&this.element.removeEventListener(this.name,this,t),i&&this.element.addEventListener(this.name,this,C),this._$AH=C}handleEvent(C){typeof this._$AH=="function"?this._$AH.call(this.options?.host??this.element,C):this._$AH.handleEvent(C)}},a3=class{constructor(C,e,t){this.element=C,this.type=6,this._$AN=void 0,this._$AM=e,this.options=t}get _$AU(){return this._$AM._$AU}_$AI(C){Y1(this,C)}},G7={M:G3,P:Z1,A:U3,C:1,L:Q7,R:t3,D:N7,V:Y1,I:d2,H:X1,N:i3,U:C3,B:r3,F:a3},Q6=Q3.litHtmlPolyfillSupport;Q6?.(l5,d2),(Q3.litHtmlVersions??=[]).push("3.3.3");var U7=(a,C,e)=>{let t=e?.renderBefore??C,r=t._$litPart$;if(r===void 0){let i=e?.renderBefore??null;t._$litPart$=r=new d2(C.insertBefore(L5(),i),i,void 0,e??{})}return r._$AI(a),r};var Y3=globalThis,D=class extends b1{constructor(){super(...arguments),this.renderOptions={host:this},this._$Do=void 0}createRenderRoot(){let C=super.createRenderRoot();return this.renderOptions.renderBefore??=C.firstChild,C}update(C){let e=this.render();this.hasUpdated||(this.renderOptions.isConnected=this.isConnected),super.update(C),this._$Do=U7(e,this.renderRoot,this.renderOptions)}connectedCallback(){super.connectedCallback(),this._$Do?.setConnected(!0)}disconnectedCallback(){super.disconnectedCallback(),this._$Do?.setConnected(!1)}render(){return J}};D._$litElement$=!0,D.finalized=!0,Y3.litElementHydrateSupport?.({LitElement:D});var G6=Y3.litElementPolyfillSupport;G6?.({LitElement:D});(Y3.litElementVersions??=[]).push("4.2.2");var J1=class{constructor(){this.items=new Set}add(C){return this.items.add(C),()=>{this.items.delete(C)}}emit(C){for(let e of[...this.items])try{e(C)}catch(t){console.error("azd: listener failed",t)}}get size(){return this.items.size}clear(){this.items.clear()}};var r1=class extends Error{constructor(C,e){super(e),this.code=C,this.name="ApiCallError"}};var U6=new Set(["invalid_request","unsupported_version","unknown_command","forbidden","not_found","unavailable","timeout","internal"]);function K7(a){let C=typeof a?.code=="string"&&U6.has(a.code)?a.code:"unavailable",e=typeof a?.message=="string"?a.message:"";return new r1(C,e)}var o3=class{constructor(C){this.links=new J1;this.events=new J1;this.unsubscribeServer=null;this.closed=!1;this.active=!1;this.retryTimer=null;this.onReady=()=>{this.setLink("connected"),!this.unsubscribeServer&&this.events.size>0&&this.ensureServerSubscription()};this.onDisconnected=()=>this.setLink("disconnected");this.connection=C,this.state=C.connected===!1?"disconnected":"connected",C.addEventListener("ready",this.onReady),C.addEventListener("disconnected",this.onDisconnected)}get link(){return this.state}get serverSubscriptions(){return this.active?1:0}onLink(C){return this.links.add(C)}async call(C,e={}){if(this.state==="disconnected")throw new r1("disconnected","");let t;try{t=await this.connection.sendMessagePromise({type:"azd/command",command:C,params:e})}catch(r){let i=r;throw i?.code===3||this.link==="disconnected"?new r1("disconnected",""):K7({code:"unavailable",message:i?.message})}if(!t.ok)throw K7(t.error);return t.result}subscribe(C){let e=this.events.add(C);return this.ensureServerSubscription(),()=>{e(),this.events.size===0&&this.dropServerSubscription()}}ensureServerSubscription(){if(this.unsubscribeServer||this.closed)return;let C=this.connection.subscribeMessage(e=>this.events.emit(e),{type:"azd/subscribe_events"}).then(e=>(this.unsubscribeServer===C&&(this.active=!0),e)).catch(()=>(this.unsubscribeServer===C&&(this.unsubscribeServer=null,this.active=!1,this.scheduleRetry()),null));this.unsubscribeServer=C}scheduleRetry(){this.closed||this.retryTimer||this.events.size===0||(this.retryTimer=setTimeout(()=>{this.retryTimer=null,this.ensureServerSubscription()},5e3))}close(){this.closed=!0,this.retryTimer&&clearTimeout(this.retryTimer),this.retryTimer=null,this.connection.removeEventListener("ready",this.onReady),this.connection.removeEventListener("disconnected",this.onDisconnected),this.events.clear(),this.links.clear(),this.dropServerSubscription()}dropServerSubscription(){let C=this.unsubscribeServer;this.unsubscribeServer=null,this.active=!1,C?.then(e=>e?.()).catch(()=>{})}setLink(C){this.state!==C&&(this.state=C,this.links.emit(C))}};var e2=class{constructor(C,e,t=Date.now){this.value={data:void 0,error:void 0,loading:!1,fetchedAt:void 0,stale:!1};this.inflight=null;this.followUp=null;this.listeners=new Set;this.generation=0;this.name=C,this.load=e,this.now=t}get state(){return this.value}onChange(C){return this.listeners.add(C),()=>{this.listeners.delete(C)}}refresh(C=!1){if(this.inflight){if(!C)return this.inflight;if(!this.followUp){let t=this.generation;this.followUp=this.inflight.then(()=>{if(this.followUp=null,t===this.generation)return this.refresh()})}return this.followUp}let e=this.generation;return this.update({loading:!0}),this.inflight=this.load().then(t=>{e===this.generation&&this.update({data:t,error:void 0,loading:!1,fetchedAt:this.now(),stale:!1})}).catch(t=>{e===this.generation&&this.update({error:t,loading:!1,stale:this.value.data!==void 0})}).finally(()=>{this.inflight=null}),this.inflight}get watched(){return this.listeners.size>0}patch(C){this.value.data!==void 0&&this.update({data:C(this.value.data),fetchedAt:this.now()})}restore(C,e){this.value.data===void 0&&this.update({data:C,fetchedAt:e,stale:!0})}markStale(){this.value.data!==void 0&&!this.value.stale&&this.update({stale:!0})}reset(){this.generation+=1,this.inflight=null,this.followUp=null,this.listeners.clear()}update(C){this.value={...this.value,...C};for(let e of[...this.listeners])e()}};var X3=1,K6=256*1024,j6=40,Y6=500,X6=new Set(["device/list","device/get","device/bindings","binding/list","scene/list","group/list"]),J6=new Set(["group/list","scene/list","device/get","binding/list","device/bindings"]),e8=new Set,t8=new Set(["device/list"]),r8=new Set(["device/get"]),i8=new Set(["device/read/result"]),j7=new Set(["event/list","device/history"]),C8=new Set(["firmware/history"]),a8=new Set(["network_map/get"]),o8=new Set(["task/list"]),H8=new Set(["energy_scan/status","energy_scan/list","energy_scan/compare"]),n8=new Set(["infrastructure/path","coordinator/info","bridge/health","zerostack/status"]),V8=new Set(["diagnostics/evaluate","stats/summary","routing/routers","routing/device","network_map/get","zerostack/devices","device/history"]),s8=new Set(["zerostack/history"]),L8=3e5,d8=new Set(["diagnostics/config","diagnostics/effective","diagnostics/suggestions","diagnostics/evaluate","network_map/get"]),l8=15e3,M8=5e3,H3=class{constructor(C,e,t){this.stops=[];this.timer=null;this.running=!1;this.queries=new Map;this.pushed=new J1;this.dirty=new Set;this.dirtyTimer=null;this.availability=new Map;this.lastWake=0;this.onVisible=()=>{if(typeof document<"u"&&document.visibilityState!=="visible")return;let C=Date.now();C-this.lastWake<M8||(this.lastWake=C,this.refreshAll())};this.pushHandlers=new Map([["bridge_changed",(C,e)=>this.onBridgeChanged(C,e)],["device_changed",(C,e)=>this.onDeviceChanged(C,e)],["device_read_changed",(C,e)=>this.onDeviceReadChanged(C,e)],["task_changed",C=>this.onTaskChanged(C)],["energy_scan_changed",()=>this.markDirty(this.queriesFor(H8))],["infrastructure_updated",(C,e)=>this.markDirty([this.status,...this.queriesOf(e,n8),...this.queriesFor(j7)])],["diagnosis_updated",(C,e)=>this.markDirty([...this.queriesOf(e,V8),...this.queriesOf(e,s8).filter(t=>{let r=t.state.fetchedAt;return r===void 0||Date.now()-r>=L8})])],["network_map_changed",(C,e)=>this.markDirty(this.queriesOf(e,a8))],["diagnostics_changed",(C,e)=>this.onDiagnosticsChanged(e)]]);this.client=C,this.cacheKey=e,this.kv=t,this.status=new e2("status",()=>C.call("system/status")),this.instances=new e2("instances",()=>C.call("instance/list")),this.storage=new e2("storage",()=>C.call("storage/settings"))}get sources(){return[...[this.status,this.instances,this.storage],...[...this.queries.values()].filter(e=>e.watched)]}query(C,e={}){let t=`${C} ${JSON.stringify(e)}`,r=this.queries.get(t);return r?(this.queries.delete(t),this.queries.set(t,r)):(r=new e2(C.replace(/\//g,"_"),()=>this.client.call(C,e)),r.command=C,r.params=e,this.queries.set(t,r),this.trimQueries(),this.running&&r.refresh()),r}onEvent(C){return this.pushed.add(C)}trimQueries(){for(let[C,e]of this.queries){if(this.queries.size<=j6)break;e.watched||(e.reset(),this.queries.delete(C))}}queriesOf(C,e){return[...this.queries.values()].filter(t=>{let r=t;return e.has(r.command)&&r.params.instance_id===C})}markDirty(C){for(let e of C)this.dirty.add(e);this.dirtyTimer||this.dirty.size===0||(this.dirtyTimer=setTimeout(()=>{this.dirtyTimer=null;let e=[...this.dirty];this.dirty.clear();for(let t of e)(t===this.status||t.watched)&&t.refresh(!0)},Y6))}queriesFor(C){return[...this.queries.values()].filter(e=>C.has(e.command))}onPush(C){let e=C.data,t=typeof e.instance_id=="string"?e.instance_id:"",r=this.pushHandlers.get(C.type);r?r(e,t):this.markDirty([this.status,...this.queriesFor(j7)]),this.pushed.emit(C)}onBridgeChanged(C,e){let t=C.part,r=t==="groups"?J6:t==="devices"?X6:t==="info"?C8:e8;this.markDirty([this.status,...this.queriesOf(e,r)])}onDeviceChanged(C,e){let t=C.device,r=typeof C.ieee=="string"?C.ieee:t?.ieee;t&&r&&this.applyDevice(t,r,e);let i=this.queriesOf(e,r8).filter(o=>{let H=o.params;return H.ieee===void 0||H.ieee===r});this.markDirty(i)}applyDevice(C,e,t){for(let o of this.queriesOf(t,t8))o.patch(H=>{let V=H.findIndex(L=>L.ieee===e);if(V<0)return[...H,C];let s=H.slice();return s[V]=C,s});let r=`${t} ${e}`,i=this.availability.get(r);this.availability.set(r,C.availability),i!==void 0&&i!==C.availability&&this.markDirty([this.status]),this.availability.size>2e4&&this.availability.clear()}onDeviceReadChanged(C,e){let t=C.read;for(let r of this.queriesOf(e,i8)){let i=r.params;t&&i.ieee===C.ieee&&r.patch(()=>t)}}onTaskChanged(C){let e=C.task,r=(e?["succeeded","failed","cancelled","timed_out"].includes(e.state):!0)?["test/failures","device/history"]:[],i=new Set(["task/list","task/history","test/status",...r]),o=this.queriesFor(i);for(let H of this.queries.values()){let V=H;e&&V.command==="task/get"&&V.params.id===e.id&&H.patch(()=>e)}this.markDirty(o)}onDiagnosticsChanged(C){let e=[...this.queries.values()].filter(t=>{let r=t;return d8.has(r.command)&&(!C||r.params.instance_id===C)});this.markDirty(e)}start(){this.running||(this.running=!0,this.restoreCache(),this.stops.push(this.client.onLink(C=>this.onLink(C))),this.stops.push(this.client.subscribe(C=>this.onPush(C))),this.stops.push(this.status.onChange(()=>this.saveCache())),this.stops.push(this.instances.onChange(()=>this.saveCache())),this.timer=setInterval(()=>{if(!(typeof document<"u"&&document.visibilityState!=="visible")){this.status.refresh();for(let C of this.queriesFor(o8)){let e=C.state.data?.tasks;C.watched&&e?.length&&C.refresh(!0)}}},l8),typeof document<"u"&&document.addEventListener("visibilitychange",this.onVisible),typeof window<"u"&&window.addEventListener("focus",this.onVisible),this.refreshAll())}stop(){if(this.running){this.running=!1;for(let C of this.stops.splice(0))C();this.timer&&clearInterval(this.timer),this.dirtyTimer&&clearTimeout(this.dirtyTimer),this.timer=null,this.dirtyTimer=null,this.dirty.clear(),this.pushed.clear(),typeof document<"u"&&document.removeEventListener("visibilitychange",this.onVisible),typeof window<"u"&&window.removeEventListener("focus",this.onVisible);for(let C of this.sources)C.reset();for(let C of this.queries.values())C.reset();this.queries.clear()}}async refreshAll(){await Promise.all(this.sources.map(C=>C.refresh(!0)))}onLink(C){if(C==="connected")this.refreshAll();else if(C==="disconnected")for(let e of this.sources)e.markStale()}restoreCache(){if(this.kv)try{let C=this.kv.getItem(this.cacheKey);if(!C)return;let e=JSON.parse(C);if(e.version!==X3){this.kv.removeItem(this.cacheKey);return}e.status&&this.status.restore(e.status.data,e.status.at),e.instances&&this.instances.restore(e.instances.data,e.instances.at)}catch{this.kv.removeItem(this.cacheKey)}}saveCache(){if(!this.kv)return;let C=this.status.state,e=this.instances.state,t=C.data&&C.fetchedAt&&!C.stale,r=e.data&&e.fetchedAt&&!e.stale;if(!t&&!r)return;let i={version:X3};try{let o=JSON.parse(this.kv.getItem(this.cacheKey)??"null");o?.version===X3&&(i=o)}catch{}t&&C.data&&C.fetchedAt&&(i.status={data:C.data,at:C.fetchedAt}),r&&e.data&&e.fetchedAt&&(i.instances={data:e.data,at:e.fetchedAt});try{let o=JSON.stringify(i);if(o.length>K6){this.kv.removeItem(this.cacheKey);return}this.kv.setItem(this.cacheKey,o)}catch{}}};var m8=y7({"./locales/de.json":()=>Promise.resolve().then(()=>k7(Y7())),"./locales/en.json":()=>Promise.resolve().then(()=>k7(X7()))});async function e4(a){let C=(a||"en").toLowerCase().split(/[-_]/)[0]??"en",e=await J7("en");if(C==="en")return{language:C,messages:e??{}};let t=await J7(C);return t?{language:C,messages:{...e,...t}}:{language:"en",messages:e??{}}}async function J7(a){if(!/^[a-z]{2,3}$/.test(a))return null;try{return(await m8(`./locales/${a}.json`)).default}catch{return null}}var n3=class{constructor(C,e){this.language=C,this.messages=e,this.numbers=new Intl.NumberFormat(C,{maximumFractionDigits:1}),this.dates=new Intl.DateTimeFormat(C,{dateStyle:"short",timeStyle:"medium"}),this.relative=new Intl.RelativeTimeFormat(C,{numeric:"auto"})}t(C,e={}){let t=this.messages[C];return t===void 0?C:t.replace(/\{(\w+)\}/g,(r,i)=>i in e?String(e[i]):r)}has(C){return C in this.messages}textOr(C,e,t={}){return this.has(C)?this.t(C,t):e}number(C){return this.numbers.format(C)}withUnit(C,e){return this.t("format.value_unit",{value:this.number(C),unit:this.t(e)})}bytes(C){let e=C/1048576;return e>=1024?this.withUnit(e/1024,"unit.gib"):this.withUnit(e,"unit.mib")}dateTime(C){return this.dates.format(new Date(C))}span(C){let e=Math.max(1,Math.round(C/6e4)),[t,r]=e<60?[e,"minute"]:e<1440?[Math.round(e/60),"hour"]:[Math.round(e/1440),"day"];return new Intl.NumberFormat(this.language,{style:"unit",unit:r,unitDisplay:"long"}).format(t)}ago(C,e=Date.now()){let t=Math.round((C-e)/1e3),r=Math.abs(t);return r<60?this.relative.format(t,"second"):r<3600?this.relative.format(Math.round(t/60),"minute"):r<86400?this.relative.format(Math.round(t/3600),"hour"):this.relative.format(Math.round(t/86400),"day")}};var t2="M4.93,4.93C3.12,6.74 2,9.24 2,12C2,14.76 3.12,17.26 4.93,19.07L6.34,17.66C4.89,16.22 4,14.22 4,12C4,9.79 4.89,7.78 6.34,6.34L4.93,4.93M19.07,4.93L17.66,6.34C19.11,7.78 20,9.79 20,12C20,14.22 19.11,16.22 17.66,17.66L19.07,19.07C20.88,17.26 22,14.76 22,12C22,9.24 20.88,6.74 19.07,4.93M7.76,7.76C6.67,8.85 6,10.35 6,12C6,13.65 6.67,15.15 7.76,16.24L9.17,14.83C8.45,14.11 8,13.11 8,12C8,10.89 8.45,9.89 9.17,9.17L7.76,7.76M16.24,7.76L14.83,9.17C15.55,9.89 16,10.89 16,12C16,13.11 15.55,14.11 14.83,14.83L16.24,16.24C17.33,15.15 18,13.65 18,12C18,10.35 17.33,8.85 16.24,7.76M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10Z";var G="M13 14H11V9H13M13 18H11V16H13M1 21H23L12 2L1 21Z";var l1="M13,13H11V7H13M13,17H11V15H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z";var J3="M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z";var e0="M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z";var t0="M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z";var r0="M13 14H11V8H13M13 18H11V16H13M16.7 4H15V2H9V4H7.3C6.6 4 6 4.6 6 5.3V20.6C6 21.4 6.6 22 7.3 22H16.6C17.3 22 17.9 21.4 17.9 20.7V5.3C18 4.6 17.4 4 16.7 4Z";var i0="M19 3H18V1H16V3H8V1H6V3H5C3.9 3 3 3.9 3 5V19C3 20.11 3.9 21 5 21H19C20.11 21 21 20.11 21 19V5C21 3.9 20.11 3 19 3M19 19H5V9H19V19M5 7V5H19V7H5M10.56 17.46L16.5 11.53L15.43 10.47L10.56 15.34L8.45 13.23L7.39 14.29L10.56 17.46Z";var A1="M12 2C6.5 2 2 6.5 2 12S6.5 22 12 22 22 17.5 22 12 17.5 2 12 2M10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z";var C0="M15,20A1,1 0 0,0 14,19H13V17H17A2,2 0 0,0 19,15V5A2,2 0 0,0 17,3H7A2,2 0 0,0 5,5V15A2,2 0 0,0 7,17H11V19H10A1,1 0 0,0 9,20H2V22H9A1,1 0 0,0 10,23H14A1,1 0 0,0 15,22H22V20H15M7,15V5H17V15H7M8,10.37L9.24,9.13L10.93,10.83L14.76,7L16,8.5L10.93,13.57L8,10.37Z";var a0="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z";var M5="M6,4H18V5H21V7H18V9H21V11H18V13H21V15H18V17H21V19H18V20H6V19H3V17H6V15H3V13H6V11H3V9H6V7H3V5H6V4M11,15V18H12V15H11M13,15V18H14V15H13M15,15V18H16V15H15Z";var r2="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z";var o0="M19.8 22.6L17.15 20H6.5Q4.2 20 2.6 18.4T1 14.5Q1 12.58 2.19 11.08 3.38 9.57 5.25 9.15 5.33 8.95 5.4 8.76 5.5 8.57 5.55 8.35L1.4 4.2L2.8 2.8L21.2 21.2M6.5 18H15.15L7.1 9.95Q7.05 10.23 7.03 10.5 7 10.73 7 11H6.5Q5.05 11 4.03 12.03 3 13.05 3 14.5 3 15.95 4.03 17 5.05 18 6.5 18M11.13 14M21.6 18.75L20.15 17.35Q20.58 17 20.79 16.54 21 16.08 21 15.5 21 14.45 20.27 13.73 19.55 13 18.5 13H17V11Q17 8.93 15.54 7.46 14.08 6 12 6 11.33 6 10.7 6.16 10.07 6.33 9.5 6.68L8.05 5.23Q8.93 4.63 9.91 4.31 10.9 4 12 4 14.93 4 16.96 6.04 19 8.07 19 11 20.73 11.2 21.86 12.5 23 13.78 23 15.5 23 16.5 22.63 17.31 22.25 18.15 21.6 18.75M14.83 12.03Z";var S1="M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M12,10A2,2 0 0,0 10,12A2,2 0 0,0 12,14A2,2 0 0,0 14,12A2,2 0 0,0 12,10M10,22C9.75,22 9.54,21.82 9.5,21.58L9.13,18.93C8.5,18.68 7.96,18.34 7.44,17.94L4.95,18.95C4.73,19.03 4.46,18.95 4.34,18.73L2.34,15.27C2.21,15.05 2.27,14.78 2.46,14.63L4.57,12.97L4.5,12L4.57,11L2.46,9.37C2.27,9.22 2.21,8.95 2.34,8.73L4.34,5.27C4.46,5.05 4.73,4.96 4.95,5.05L7.44,6.05C7.96,5.66 8.5,5.32 9.13,5.07L9.5,2.42C9.54,2.18 9.75,2 10,2H14C14.25,2 14.46,2.18 14.5,2.42L14.87,5.07C15.5,5.32 16.04,5.66 16.56,6.05L19.05,5.05C19.27,4.96 19.54,5.05 19.66,5.27L21.66,8.73C21.79,8.95 21.73,9.22 21.54,9.37L19.43,11L19.5,12L19.43,13L21.54,14.63C21.73,14.78 21.79,15.05 21.66,15.27L19.66,18.73C19.54,18.95 19.27,19.04 19.05,18.95L16.56,17.95C16.04,18.34 15.5,18.68 14.87,18.93L14.5,21.58C14.46,21.82 14.25,22 14,22H10M11.25,4L10.88,6.61C9.68,6.86 8.62,7.5 7.85,8.39L5.44,7.35L4.69,8.65L6.8,10.2C6.4,11.37 6.4,12.64 6.8,13.8L4.68,15.36L5.43,16.66L7.86,15.62C8.63,16.5 9.68,17.14 10.87,17.38L11.24,20H12.76L13.13,17.39C14.32,17.14 15.37,16.5 16.14,15.62L18.57,16.66L19.32,15.36L17.2,13.81C17.6,12.64 17.6,11.37 17.2,10.2L19.31,8.65L18.56,7.35L16.15,8.39C15.38,7.5 14.32,6.86 13.12,6.62L12.75,4H11.25Z";var H0="M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8M3.05,13H1V11H3.05C3.5,6.83 6.83,3.5 11,3.05V1H13V3.05C17.17,3.5 20.5,6.83 20.95,11H23V13H20.95C20.5,17.17 17.17,20.5 13,20.95V23H11V20.95C6.83,20.5 3.5,17.17 3.05,13M12,5A7,7 0 0,0 5,12A7,7 0 0,0 12,19A7,7 0 0,0 19,12A7,7 0 0,0 12,5Z";var n0="M17.86 18L18.9 19C17.5 20.2 14.94 21 12 21C7.59 21 4 19.21 4 17V7C4 4.79 7.58 3 12 3C14.95 3 17.5 3.8 18.9 5L17.86 6L17.5 6.4C16.65 5.77 14.78 5 12 5C8.13 5 6 6.5 6 7S8.13 9 12 9C13.37 9 14.5 8.81 15.42 8.54L16.38 9.5H13.5V10.92C13 10.97 12.5 11 12 11C9.61 11 7.47 10.47 6 9.64V12.45C7.3 13.4 9.58 14 12 14C12.5 14 13 13.97 13.5 13.92V14.5H16.38L15.38 15.5L15.5 15.61C14.41 15.86 13.24 16 12 16C9.72 16 7.61 15.55 6 14.77V17C6 17.5 8.13 19 12 19C14.78 19 16.65 18.23 17.5 17.61L17.86 18M18.92 7.08L17.5 8.5L20 11H15V13H20L17.5 15.5L18.92 16.92L23.84 12L18.92 7.08Z";var c5="M12 3C7.58 3 4 4.79 4 7V17C4 19.21 7.59 21 12 21S20 19.21 20 17V7C20 4.79 16.42 3 12 3M18 17C18 17.5 15.87 19 12 19S6 17.5 6 17V14.77C7.61 15.55 9.72 16 12 16S16.39 15.55 18 14.77V17M18 12.45C16.7 13.4 14.42 14 12 14C9.58 14 7.3 13.4 6 12.45V9.64C7.47 10.47 9.61 11 12 11C14.39 11 16.53 10.47 18 9.64V12.45M12 9C8.13 9 6 7.5 6 7S8.13 5 12 5C15.87 5 18 6.5 18 7S15.87 9 12 9Z";var p5="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z";var y1="M3 6H21V4H3C1.9 4 1 4.9 1 6V18C1 19.1 1.9 20 3 20H7V18H3V6M13 12H9V13.78C8.39 14.33 8 15.11 8 16C8 16.89 8.39 17.67 9 18.22V20H13V18.22C13.61 17.67 14 16.88 14 16S13.61 14.33 13 13.78V12M11 17.5C10.17 17.5 9.5 16.83 9.5 16S10.17 14.5 11 14.5 12.5 15.17 12.5 16 11.83 17.5 11 17.5M22 8H16C15.5 8 15 8.5 15 9V19C15 19.5 15.5 20 16 20H22C22.5 20 23 19.5 23 19V9C23 8.5 22.5 8 22 8M21 18H17V10H21V18Z";var V0="M16,12A2,2 0 0,1 18,10A2,2 0 0,1 20,12A2,2 0 0,1 18,14A2,2 0 0,1 16,12M10,12A2,2 0 0,1 12,10A2,2 0 0,1 14,12A2,2 0 0,1 12,14A2,2 0 0,1 10,12M4,12A2,2 0 0,1 6,10A2,2 0 0,1 8,12A2,2 0 0,1 6,14A2,2 0 0,1 4,12Z";var s0="M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z";var M1="M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9M12,4.5C17,4.5 21.27,7.61 23,12C21.27,16.39 17,19.5 12,19.5C7,19.5 2.73,16.39 1,12C2.73,7.61 7,4.5 12,4.5M3.18,12C4.83,15.36 8.24,17.5 12,17.5C15.76,17.5 19.17,15.36 20.82,12C19.17,8.64 15.76,6.5 12,6.5C8.24,6.5 4.83,8.64 3.18,12Z";var m5="M3,5H9V11H3V5M5,7V9H7V7H5M11,7H21V9H11V7M11,15H21V17H11V15M5,20L1.5,16.5L2.91,15.09L5,17.17L9.59,12.59L11,14L5,20Z";var L0="M19.5 17C19.36 17 19.24 17 19.11 17.04L17.5 13.8C17.95 13.35 18.25 12.71 18.25 12C18.25 10.62 17.13 9.5 15.75 9.5C15.61 9.5 15.5 9.5 15.35 9.54L13.74 6.3C14.21 5.84 14.5 5.21 14.5 4.5C14.5 3.12 13.38 2 12 2S9.5 3.12 9.5 4.5C9.5 5.2 9.79 5.84 10.26 6.29L8.65 9.54C8.5 9.5 8.39 9.5 8.25 9.5C6.87 9.5 5.75 10.62 5.75 12C5.75 12.71 6.04 13.34 6.5 13.79L4.89 17.04C4.76 17 4.64 17 4.5 17C3.12 17 2 18.12 2 19.5C2 20.88 3.12 22 4.5 22S7 20.88 7 19.5C7 18.8 6.71 18.16 6.24 17.71L7.86 14.46C8 14.5 8.12 14.5 8.25 14.5C8.38 14.5 8.5 14.5 8.63 14.46L10.26 17.71C9.79 18.16 9.5 18.8 9.5 19.5C9.5 20.88 10.62 22 12 22S14.5 20.88 14.5 19.5C14.5 18.12 13.38 17 12 17C11.87 17 11.74 17 11.61 17.04L10 13.8C10.45 13.35 10.75 12.71 10.75 12C10.75 11.3 10.46 10.67 10 10.21L11.61 6.96C11.74 7 11.87 7 12 7C12.13 7 12.26 7 12.39 6.96L14 10.21C13.54 10.66 13.25 11.3 13.25 12C13.25 13.38 14.37 14.5 15.75 14.5C15.88 14.5 16 14.5 16.13 14.46L17.76 17.71C17.29 18.16 17 18.8 17 19.5C17 20.88 18.12 22 19.5 22S22 20.88 22 19.5C22 18.12 20.88 17 19.5 17M4.5 20.5C3.95 20.5 3.5 20.05 3.5 19.5S3.95 18.5 4.5 18.5 5.5 18.95 5.5 19.5 5.05 20.5 4.5 20.5M13 19.5C13 20.05 12.55 20.5 12 20.5S11 20.05 11 19.5 11.45 18.5 12 18.5 13 18.95 13 19.5M7.25 12C7.25 11.45 7.7 11 8.25 11S9.25 11.45 9.25 12 8.8 13 8.25 13 7.25 12.55 7.25 12M11 4.5C11 3.95 11.45 3.5 12 3.5S13 3.95 13 4.5 12.55 5.5 12 5.5 11 5.05 11 4.5M14.75 12C14.75 11.45 15.2 11 15.75 11S16.75 11.45 16.75 12 16.3 13 15.75 13 14.75 12.55 14.75 12M19.5 20.5C18.95 20.5 18.5 20.05 18.5 19.5S18.95 18.5 19.5 18.5 20.5 18.95 20.5 19.5 20.05 20.5 19.5 20.5Z";var u5="M1,1V5H2V19H1V23H5V22H19V23H23V19H22V5H23V1H19V2H5V1M5,4H19V5H20V19H19V20H5V19H4V5H5M6,6V14H9V18H18V9H14V6M8,8H12V12H8M14,11H16V16H11V14H14";var v1="M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z";var A5="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3";var I="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z";var d0="M12,18.54L19.37,12.8L21,14.07L12,21.07L3,14.07L4.62,12.81L12,18.54M12,16L3,9L12,2L21,9L12,16M12,4.53L6.26,9L12,13.47L17.74,9L12,4.53Z";var v5="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z";var h5="M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z";var l0="M15.5,14H14.71L14.43,13.73C15.41,12.59 16,11.11 16,9.5A6.5,6.5 0 0,0 9.5,3A6.5,6.5 0 0,0 3,9.5A6.5,6.5 0 0,0 9.5,16C11.11,16 12.59,15.41 13.73,14.43L14,14.71V15.5L19,20.5L20.5,19L15.5,14M9.5,14C7,14 5,12 5,9.5C5,7 7,5 9.5,5C12,5 14,7 14,9.5C14,12 12,14 9.5,14M7,9H12V10H7V9Z";var M0="M15.5,14L20.5,19L19,20.5L14,15.5V14.71L13.73,14.43C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.43,13.73L14.71,14H15.5M9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14M12,10H10V12H9V10H7V9H9V7H10V9H12V10Z";var c0="M18,15A3,3 0 0,1 21,18A3,3 0 0,1 18,21C16.69,21 15.58,20.17 15.17,19H14V17H15.17C15.58,15.83 16.69,15 18,15M18,17A1,1 0 0,0 17,18A1,1 0 0,0 18,19A1,1 0 0,0 19,18A1,1 0 0,0 18,17M18,8A1.43,1.43 0 0,0 19.43,6.57C19.43,5.78 18.79,5.14 18,5.14C17.21,5.14 16.57,5.78 16.57,6.57A1.43,1.43 0 0,0 18,8M18,2.57A4,4 0 0,1 22,6.57C22,9.56 18,14 18,14C18,14 14,9.56 14,6.57A4,4 0 0,1 18,2.57M8.83,17H10V19H8.83C8.42,20.17 7.31,21 6,21A3,3 0 0,1 3,18C3,16.69 3.83,15.58 5,15.17V14H7V15.17C7.85,15.47 8.53,16.15 8.83,17M6,17A1,1 0 0,0 5,18A1,1 0 0,0 6,19A1,1 0 0,0 7,18A1,1 0 0,0 6,17M6,3A3,3 0 0,1 9,6C9,7.31 8.17,8.42 7,8.83V10H5V8.83C3.83,8.42 3,7.31 3,6A3,3 0 0,1 6,3M6,5A1,1 0 0,0 5,6A1,1 0 0,0 6,7A1,1 0 0,0 7,6A1,1 0 0,0 6,5M11,19V17H13V19H11M7,13H5V11H7V13Z";var p0="M3,6H21V8H3V6M3,11H21V13H3V11M3,16H21V18H3V16Z";var m0="M13,10H11V6H13V10M13,12H11V14H13V12M22,4V16A2,2 0 0,1 20,18H6L2,22V4A2,2 0 0,1 4,2H20A2,2 0 0,1 22,4M20,4H4V17.2L5.2,16H20V4Z";var u0="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2M20 16H5.2L4 17.2V4H20V16Z";var A0="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z";var g5="M8,5.14V19.14L19,12.14L8,5.14Z";var v0="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z";var h0="M16,7V3H14V7H10V3H8V7H8C7,7 6,8 6,9V14.5L9.5,18V21H14.5V18L18,14.5V9C18,8 17,7 16,7Z";var g0="M22,13.5C22,15.26 20.7,16.72 19,16.96V20A2,2 0 0,1 17,22H13.2V21.7A2.7,2.7 0 0,0 10.5,19C9,19 7.8,20.21 7.8,21.7V22H4A2,2 0 0,1 2,20V16.2H2.3C3.79,16.2 5,15 5,13.5C5,12 3.79,10.8 2.3,10.8H2V7A2,2 0 0,1 4,5H7.04C7.28,3.3 8.74,2 10.5,2C12.26,2 13.72,3.3 13.96,5H17A2,2 0 0,1 19,7V10.04C20.7,10.28 22,11.74 22,13.5M17,15H18.5A1.5,1.5 0 0,0 20,13.5A1.5,1.5 0 0,0 18.5,12H17V7H12V5.5A1.5,1.5 0 0,0 10.5,4A1.5,1.5 0 0,0 9,5.5V7H4V9.12C5.76,9.8 7,11.5 7,13.5C7,15.5 5.75,17.2 4,17.88V20H6.12C6.8,18.25 8.5,17 10.5,17C12.5,17 14.2,18.25 14.88,20H17V15Z";var x0="M12.5,5A7.5,7.5 0 0,0 5,12.5A7.5,7.5 0 0,0 12.5,20A7.5,7.5 0 0,0 20,12.5A7.5,7.5 0 0,0 12.5,5M7,10H9A1,1 0 0,1 10,11V12C10,12.5 9.62,12.9 9.14,12.97L10.31,15H9.15L8,13V15H7M12,10H14V11H12V12H14V13H12V14H14V15H12A1,1 0 0,1 11,14V11A1,1 0 0,1 12,10M16,10H18V11H16V14H18V15H16A1,1 0 0,1 15,14V11A1,1 0 0,1 16,10M8,11V12H9V11";var C1="M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z";var i2="M20.2,5.9L21,5.1C19.6,3.7 17.8,3 16,3C14.2,3 12.4,3.7 11,5.1L11.8,5.9C13,4.8 14.5,4.2 16,4.2C17.5,4.2 19,4.8 20.2,5.9M19.3,6.7C18.4,5.8 17.2,5.3 16,5.3C14.8,5.3 13.6,5.8 12.7,6.7L13.5,7.5C14.2,6.8 15.1,6.5 16,6.5C16.9,6.5 17.8,6.8 18.5,7.5L19.3,6.7M19,13H17V9H15V13H5A2,2 0 0,0 3,15V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V15A2,2 0 0,0 19,13M8,18H6V16H8V18M11.5,18H9.5V16H11.5V18M15,18H13V16H15V18Z";var x5="M13,19H14A1,1 0 0,1 15,20H22V22H15A1,1 0 0,1 14,23H10A1,1 0 0,1 9,22H2V20H9A1,1 0 0,1 10,19H11V17H4A1,1 0 0,1 3,16V12A1,1 0 0,1 4,11H20A1,1 0 0,1 21,12V16A1,1 0 0,1 20,17H13V19M4,3H20A1,1 0 0,1 21,4V8A1,1 0 0,1 20,9H4A1,1 0 0,1 3,8V4A1,1 0 0,1 4,3M9,7H10V5H9V7M9,15H10V13H9V15M5,5V7H7V5H5M5,13V15H7V13H5Z";var f5="M21,11C21,16.55 17.16,21.74 12,23C6.84,21.74 3,16.55 3,11V5L12,1L21,5V11M12,21C15.75,20 19,15.54 19,11.22V6.3L12,3.18L5,6.3V11.22C5,15.54 8.25,20 12,21M11,7H13V13H11V7M11,15H13V17H11V15Z";var f0="M16.5,21C13.5,21 12.31,16.76 11.05,12.28C10.14,9.04 9,5 7.5,5C4.11,5 4,11.93 4,12H2C2,11.63 2.06,3 7.5,3C10.5,3 11.71,7.25 12.97,11.74C13.83,14.8 15,19 16.5,19C19.94,19 20.03,12.07 20.03,12H22.03C22.03,12.37 21.97,21 16.5,21Z";var V3="M23,12H17V10L20.39,6H17V4H23V6L19.62,10H23V12M15,16H9V14L12.39,10H9V8H15V10L11.62,14H15V16M7,20H1V18L4.39,14H1V12H7V14L3.62,18H7V20Z";var b5="M12,16A3,3 0 0,1 9,13C9,11.88 9.61,10.9 10.5,10.39L20.21,4.77L14.68,14.35C14.18,15.33 13.17,16 12,16M12,3C13.81,3 15.5,3.5 16.97,4.32L14.87,5.53C14,5.19 13,5 12,5A8,8 0 0,0 4,13C4,15.21 4.89,17.21 6.34,18.65H6.35C6.74,19.04 6.74,19.67 6.35,20.06C5.96,20.45 5.32,20.45 4.93,20.07V20.07C3.12,18.26 2,15.76 2,13A10,10 0 0,1 12,3M22,13C22,15.76 20.88,18.26 19.07,20.07V20.07C18.68,20.45 18.05,20.45 17.66,20.06C17.27,19.67 17.27,19.04 17.66,18.65V18.65C19.11,17.2 20,15.21 20,13C20,12 19.81,11 19.46,10.1L20.67,8C21.5,9.5 22,11.18 22,13Z";var C2="M19,8C19.56,8 20,8.43 20,9A1,1 0 0,1 19,10C18.43,10 18,9.55 18,9C18,8.43 18.43,8 19,8M2,2V11C2,13.96 4.19,16.5 7.14,16.91C7.76,19.92 10.42,22 13.5,22A6.5,6.5 0 0,0 20,15.5V11.81C21.16,11.39 22,10.29 22,9A3,3 0 0,0 19,6A3,3 0 0,0 16,9C16,10.29 16.84,11.4 18,11.81V15.41C18,17.91 16,19.91 13.5,19.91C11.5,19.91 9.82,18.7 9.22,16.9C12,16.3 14,13.8 14,11V2H10V5H12V11A4,4 0 0,1 8,15A4,4 0 0,1 4,11V5H6V2H2Z";var b0="M18,18H6V6H18V18Z";var Z0="M12,18A6,6 0 0,1 6,12C6,11 6.25,10.03 6.7,9.2L5.24,7.74C4.46,8.97 4,10.43 4,12A8,8 0 0,0 12,20V23L16,19L12,15M12,4V1L8,5L12,9V6A6,6 0 0,1 18,12C18,13 17.75,13.97 17.3,14.8L18.76,16.26C19.54,15.03 20,13.57 20,12A8,8 0 0,0 12,4Z";var S0="M5,3C3.89,3 3,3.89 3,5V19C3,20.11 3.89,21 5,21H19C20.11,21 21,20.11 21,19V5C21,3.89 20.11,3 19,3H5M5,5H19V19H5V5M7,7V9H17V7H7M7,11V13H17V11H7M7,15V17H14V15H7Z";var y0="M5 12C5 13.11 4.11 14 3 14C1.9 14 1 13.11 1 12C1 10.9 1.9 10 3 10C4.11 10 5 10.9 5 12M4 2V8H2V2H4M2 22V16H4V22H2M24 6V18C24 19.11 23.11 20 22 20H10C8.9 20 8 19.11 8 18V14L6 12L8 10V6C8 4.89 8.9 4 10 4H22C23.11 4 24 4.89 24 6M22 6H10V10.83L8.83 12L10 13.17V18H22V6M12 9H20V11H12V9M12 13H18V15H12V13Z";var s3="M12,20A7,7 0 0,1 5,13A7,7 0 0,1 12,6A7,7 0 0,1 19,13A7,7 0 0,1 12,20M19.03,7.39L20.45,5.97C20,5.46 19.55,5 19.04,4.56L17.62,6C16.07,4.74 14.12,4 12,4A9,9 0 0,0 3,13A9,9 0 0,0 12,22C17,22 21,17.97 21,13C21,10.88 20.26,8.93 19.03,7.39M11,14H13V8H11M15,1H9V3H15V1Z";var w0="M19,5V7H15V5H19M9,5V11H5V5H9M19,13V19H15V13H19M9,17V19H5V17H9M21,3H13V9H21V3M11,3H3V13H11V3M21,11H13V21H21V11M11,15H3V21H11V15Z";var Z5="M4.06,6.15C3.97,6.17 3.88,6.22 3.8,6.28C2.66,7.9 2,9.87 2,12A10,10 0 0,0 12,22C15,22 17.68,20.68 19.5,18.6L17,18.85C14.25,19.15 11.45,19.19 8.66,18.96C7.95,18.94 7.24,18.76 6.59,18.45C5.73,18.06 5.15,17.23 5.07,16.29C5.06,16.13 5.12,16 5.23,15.87L7.42,13.6L15.03,5.7V5.6H10.84C8.57,5.64 6.31,5.82 4.06,6.15M20.17,17.5C20.26,17.47 20.35,17.44 20.43,17.39C21.42,15.83 22,14 22,12A10,10 0 0,0 12,2C9.22,2 6.7,3.13 4.89,4.97H5.17C8.28,4.57 11.43,4.47 14.56,4.65C15.5,4.64 16.45,4.82 17.33,5.17C18.25,5.53 18.89,6.38 19,7.37C19,7.53 18.93,7.7 18.82,7.82L9.71,17.19L9,17.95V18.06H13.14C15.5,18 17.84,17.81 20.17,17.5Z";var t4="azd.cache.";function r4(){try{return window.localStorage}catch{return null}}var h1=["critical","warning","watch","insufficient","ok"];var C4=["history","manage"],u8=["instances","storage","export","system","profiles","z2m","collector","info"],A8=["groups","bindings"],d3=/^[A-Za-z0-9_-]{1,64}$/,$0=/^0x[0-9a-fA-F]{16}$/,k0=a=>C=>C.length===1?{view:a}:null;function v8(a){if(a.length>3)return null;if(a.length===1)return{view:"map"};let[,C,e]=a;if(!C||!d3.test(C)||e!==void 0&&!$0.test(e))return null;let t={view:"map",instanceId:C};return e&&(t.ieee=e.toLowerCase()),t}function h8(a){return a.length===1?{view:"tests"}:a.length===2&&d3.test(a[1]??"")?{view:"tests",taskId:a[1]}:null}function g8(a){return a.length===1?{view:"tasks",tasksTab:"running"}:a.length===2&&a[1]==="history"?{view:"tasks",tasksTab:"history"}:null}function x8(a){if(a.length===1)return{view:"devices",tab:"list"};let C=a[1];if(a.length===2&&A8.includes(C))return{view:"devices",tab:C};let[,e="",t="",r]=a,i=a.length===4?C4.find(H=>H===r):void 0;if(a.length!==3&&!i||!d3.test(e)||!$0.test(t))return null;let o={view:"device",instanceId:e,ieee:t.toLowerCase()};return i&&(o.deviceTab=i),o}var f8=new Map([["devices",()=>({view:"diagnosis",stop:"devices"})],["profiles",()=>({view:"settings",section:"profiles"})],["routers",()=>({view:"diagnosis",stop:"routers"})],["coordinator",()=>({view:"diagnosis",stop:"coordinator"})]]);function b8(a){if(a.length===1)return{view:"diagnosis",stop:"devices"};if(a.length===2)return f8.get(a[1]??"")?.()??null;let C=a[2]?.toLowerCase();return a.length===3&&a[1]==="devices"&&h1.includes(C)?{view:"diagnosis",stop:"devices",filter:C}:Z8(a)}function Z8(a){let[,C,...e]=a,t=e.length===3?e.shift()?.toLowerCase():void 0,[r="",i=""]=e,o=t===void 0||h1.includes(t);if(e.length!==2||C!=="devices"||!o||!d3.test(r)||!$0.test(i))return null;let H={view:"diagnosis",stop:"devices",instanceId:r,ieee:i.toLowerCase()};return t&&(H.filter=t),H}function S8(a){if(a.length===1)return{view:"settings"};let C=a[1];return a.length===2&&u8.includes(C)?{view:"settings",section:C}:null}var y8=new Map([["events",k0("events")],["log",k0("log")],["radio",k0("radio")],["map",v8],["tests",h8],["tasks",g8],["devices",x8],["diagnosis",b8],["settings",S8]]);function a4(a,C){let e=a.startsWith(C)?a.slice(C.length):"";e=e.replace(/^\/+|\/+$/g,"");let t=e===""?[]:e.split("/");if(t.length===0)return{route:{view:"overview"},known:!0};let r=y8.get(t[0]??"")?.(t)??null;return r?{route:r,known:!0}:{route:{view:"overview"},known:!1}}var i4={overview:(a,C)=>`${C}/`,events:(a,C)=>`${C}/events`,log:(a,C)=>`${C}/log`,radio:(a,C)=>`${C}/radio`,map:(a,C)=>a.instanceId?`${C}/map/${a.instanceId}${a.ieee?`/${a.ieee}`:""}`:`${C}/map`,tests:(a,C)=>a.taskId?`${C}/tests/${a.taskId}`:`${C}/tests`,tasks:(a,C)=>a.tasksTab==="history"?`${C}/tasks/history`:`${C}/tasks`,devices:(a,C)=>a.tab&&a.tab!=="list"?`${C}/devices/${a.tab}`:`${C}/devices`,device:(a,C)=>{let e=a.deviceTab&&C4.includes(a.deviceTab)?`/${a.deviceTab}`:"";return`${C}/devices/${a.instanceId??""}/${a.ieee??""}${e}`},profiles:(a,C)=>`${C}/diagnosis/profiles`,diagnosis:(a,C)=>{let e=`${C}/diagnosis/${a.stop??"devices"}${a.filter?`/${a.filter}`:""}`;return a.instanceId&&a.ieee?`${e}/${a.instanceId}/${a.ieee}`:e},settings:(a,C)=>a.section?`${C}/settings/${a.section}`:`${C}/settings`};function P(a,C){return(i4[a.view]??i4.settings)(a,C)}function S5(a){return a.view==="settings"&&a.section?{view:"settings"}:a.view==="device"?{view:"devices",tab:"list"}:a.view==="diagnosis"&&a.ieee?{view:"diagnosis",stop:a.stop??"devices",...a.filter?{filter:a.filter}:{}}:a.view==="profiles"?{view:"diagnosis",stop:"devices"}:a.view==="diagnosis"&&(a.stop==="routers"||a.stop==="coordinator")?{view:"diagnosis",stop:"devices"}:null}function _0(a){return a&&typeof a=="object"&&a.azd===!0?a:null}var L3=class{constructor(C,e,t){this.history=C,this.currentPath=e,this.announce=t}go(C){if(C===this.currentPath())return;let t={azd:!0,depth:(_0(this.history.state)?.depth??0)+1,previous:this.currentPath()};this.history.pushState(t,"",C),this.announce(!1)}replace(C){let e=_0(this.history.state)??{azd:!0,depth:0,previous:null};this.history.replaceState(e,"",C),this.announce(!0)}up(C){let e=_0(this.history.state);if(e&&e.depth>0&&e.previous===C){this.history.back();return}this.replace(C)}};var x=v`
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
    /* Label beside value; a long label wraps instead of squeezing the value (the value
       keeps at least 10em). On phones the label stands above its value. */
    dl.facts {
        display: grid;
        grid-template-columns: minmax(0, max-content) minmax(min(100%, 10em), 1fr);
        gap: 6px 16px;
        margin: 0;
    }
    dl.facts dt {
        color: var(--secondary-text-color, #616161);
        overflow-wrap: break-word;
    }
    dl.facts dd {
        margin: 0;
        overflow-wrap: anywhere;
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
    /* Phones: three tabs with icons fit without scrolling. */
    @media (max-width: 480px) {
        nav.subtabs a {
            padding: 10px 8px;
            gap: 6px;
            --azd-icon-size: 16px;
        }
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
`;var l3=["1h","24h","7d","14d"];function c1(a,C){a.metaKey||a.ctrlKey||a.shiftKey||a.button!==0||(a.preventDefault(),C())}function a1(a,C,e){c1(C,()=>a.navigate(e))}function _(a,C,e,t="link"){return n`<a class=${t} href=${P(C,a.platform.basePath)} @click=${r=>a1(a,r,C)}
        >${e}</a
    >`}function o1(a,C,e,t){return _(a,{view:"device",instanceId:C,ieee:e},t)}function l2(a,C,e){return n`<nav class="subtabs" aria-label=${C}>
        ${e.map(t=>n`<a
                href=${P(t.route,a.platform.basePath)}
                aria-current=${t.current?"page":"false"}
                @click=${r=>a1(a,r,t.route)}
                ><azd-icon .path=${t.icon}></azd-icon>${t.label}</a
            >`)}
    </nav>`}var y5=null;function z1(a){return y5?y5.watchSource(a):a.state}var h=class extends D{constructor(){super(...arguments);this.rev=0;this.failed=!1;this.watching=new Map;this.used=new Set;this.busy=!1}watchSource(e){return this.watch(e)}watch(e){let t=e;return this.used.add(t),this.watching.has(t)||this.watching.set(t,e.onChange(()=>this.requestUpdate())),e.state}async whileBusy(e,t=!0){if(!this.busy){this.busy=t,this.requestUpdate();try{return await e()}finally{this.busy=!1,this.requestUpdate()}}}deviceNames(e){let t=this.watch(this.ctx.store.query("device/list",{instance_id:e})).data;return new Map((t??[]).filter(r=>r.name).map(r=>[r.ieee,r.name]))}disconnectedCallback(){super.disconnectedCallback();for(let e of this.watching.values())e();this.watching.clear()}dropUnused(){for(let[e,t]of this.watching)this.used.has(e)||(t(),this.watching.delete(e))}render(){if(!this.ctx)return n``;if(this.failed)return this.failed=!1,this.renderError();this.used=new Set;let e=y5;y5=this;try{let t=this.renderSafe();return this.dropUnused(),t}catch(t){return console.error("azd: view failed to render",this.localName,t),this.renderError()}finally{y5=e}}update(e){try{super.update(e)}catch(t){console.error("azd: view failed to update",this.localName,t),this.failed=!0,this.requestUpdate()}}renderError(){return n`<div role="alert" class="component-error">
            ${this.ctx.i18n.t("error.component")}
        </div>`}};h.properties={ctx:{attribute:!1},rev:{type:Number}};var w8=15e4;function E(a){return a.platform.canWrite?a.store.status.state.data?.mode==="replay"?"replay":"write":"read_only"}function k8(a,C){return z1(a.store.query("system/info")).data?.commands.find(t=>t.name===C)?.impact??null}function V1(a,C){let e=k8(a,C);if(!e)return l;let{i18n:t}=a;return n`<span class="impact impact-${e}" title=${t.t(`impact.${e}.help`)}
        >${t.t(`impact.${e}`)}</span
    >`}function T0(a,C,e="unavailable"){return a.textOr(`error.code.${C}`,e===null?"":a.t(`error.code.${e}`))}function Z(a,C,{failed:e="error.load_failed",prefix:t="",unknown:r="unavailable",reason:i="code"}={}){let{i18n:o}=a;if(!C)return n`<p class="muted" aria-busy="true">${t}${o.t("state.loading")}</p>`;let H=i==="none"?"":i==="call"?T(a,C):T0(o,C.code,r),V=[e?o.t(e):"",H].filter(Boolean).join(" ");return n`<p class="error-box" role="alert">${t}${V}</p>`}function U(a,C){return a.dialog.ask({cancel:a.i18n.t("action.cancel"),...C})}function P1(a,C){return a.dialog.form({cancel:a.i18n.t("action.cancel"),...C})}async function O0(a,C,e){await U(a,{title:C,text:T(a,e),confirm:a.i18n.t("action.close")})}function a2(a,C){if(!(C instanceof r1))return a.t("error.code.internal");let e=T0(a,C.code,"internal");return C.code==="invalid_request"&&C.message?`${e}: ${C.message}`:e}function T(a,C){let{i18n:e}=a,t=C instanceof r1?C.code:"internal",r=T0(e,t);return C instanceof r1&&t==="invalid_request"&&C.message?`${r} (${C.message})`:r}function _8(a,C){let{i18n:e}=a;return C.status==="confirmed"?{phase:"confirmed",text:e.t("action.state.confirmed")}:C.status==="pending"?{phase:"pending",text:e.t("action.state.pending")}:{phase:"rejected",text:e.t("action.state.rejected",{text:C.error||e.t("action.state.no_text")})}}async function o4(a,C,e,t){t({phase:"running",text:a.i18n.t("action.state.running")});try{let r=await a.platform.client.call(C,e,{timeoutMs:w8});return t(_8(a,r)),r}catch(r){return t({phase:"error",text:T(a,r)}),null}}function M2(a){return a?n`<p class="action-status ${a.phase}" role="status" aria-live="polite">${a.text}</p>`:l}function w1(a,C,e,t,{icon:r="",cls:i="btn secondary",disabled:o=!1}={}){return n`<button class=${i} ?disabled=${o} @click=${t}>
        ${r?n`<azd-icon .path=${r}></azd-icon>`:l}${e} ${V1(a,C)}
    </button>`}var M3={"6h":216e5,"24h":864e5,"3d":2592e5,"7d":6048e5,"14d":12096e5},R0="24h",$8=30*6e4;function k1(a,C){let e=C?.release??null,t=C?.revision??null;return e&&t?`${e} (${t})`:e??t??a.t("fw.unknown")}function H4(a){return{beforeEnd:a,afterStart:a+$8}}function z0(a){let C=new Date(a),e=t=>String(t).padStart(2,"0");return`${C.getFullYear()}-${e(C.getMonth()+1)}-${e(C.getDate())}T${e(C.getHours())}:${e(C.getMinutes())}`}function P0(a){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(a))return null;let C=new Date(a).getTime();return Number.isFinite(C)?C:null}function n4(a,C,e,t,r){return C===null||e===null?{problem:"fw.problem.time"}:C>e?{problem:"fw.problem.order"}:e>=r?{problem:"fw.problem.future"}:{params:{instance_id:a,before_from:C-t,after_from:e,span_ms:t}}}var T8={ms:"unit.ms","%":"unit.percent",per_request:"fw.unit.per_request",per_day:"fw.unit.per_day"};function V4(a,C,e){let t=C==="ms"?Math.round(e):C==="per_request"?Math.round(e*100)/100:e;return a.withUnit(t,T8[C]??"unit.raw")}function E0(a,C,e){return e.state==="ok"&&e.value!==null?V4(a,C,e.value):a.t(`fw.state.${e.state}`)}function s4(a,C){if(C.diff===null)return"–";let e=i=>i>0?"+":i<0?"−":"±",t=V4(a,C.unit,Math.abs(C.diff)),r=C.diff_pct===null?"":` (${e(C.diff_pct)}${a.withUnit(Math.abs(C.diff_pct),"unit.percent")})`;return`${e(C.diff)}${t}${r}`}var O8={"no request observed":"no_request","no answered request in the period":"no_answer","no recorded interval in the period":"not_recorded","no observation in the period":"no_observation","no retry count observed":"no_retries","needs device ratings of the diagnosis engine (T-007c)":"needs_diagnosis","recording gap without known end: unknown":"gap_open","too few values in every time slice":"few_everywhere","no request answered in the period":"no_answer","no response time measured in the period":"no_rtt","only for the whole instance and periods ending now":"stable_whole_only"};function B0(a,C){if(C.state==="insufficient_data"){let r=C.n??C.attempts??C.requests??C.counted,i=C.min_samples??C.min_counted;if(typeof r=="number"&&typeof i=="number")return a.t("metric.reason.too_few",{n:a.number(r),min:a.number(i)})}if(C.state==="not_supported")return a.t("metric.reason.not_supported");let e=C.reason?O8[C.reason]:void 0;if(e)return a.t(`metric.reason.${e}`);if(C.reason?.startsWith("capability "))return a.t("metric.reason.not_supported");let t=/^less than (\d+) min of history$/.exec(C.reason??"");return t?a.t("metric.reason.short_history",{minutes:a.number(Number(t[1]))}):a.t(`metric.reason.state.${C.state}`)}function R8(a,C,e=Date.now()){let t=i=>new Date(i).toDateString(),r=t(C)===t(e)?{timeStyle:"short"}:{dateStyle:"short",timeStyle:"short"};return new Intl.DateTimeFormat(a.language,r).format(new Date(C))}function z8(a,C){let e=[];for(let t of C??[]){let r=e.length?" · ":"";if(t.type==="device_rating"){let i=!0;for(let o of["warning","critical"]){let H=t.counts[o]??0;if(H===0)continue;let V=!i&&o==="critical"?"critical_more":H===1?`${o}_one`:o;e.push({text:a.t(`metric.stable.${V}`,{count:a.number(H)}),route:{view:"diagnosis",stop:"devices",filter:o},sep:i?r:", "}),i=!1}}else t.type==="infrastructure"&&e.push({text:a.textOr(`infra.kind.${t.kind}`,t.kind),route:{view:"diagnosis",stop:"coordinator"},sep:r})}return e}function L4(a,C){return a.withUnit(C,"unit.percent")}function d4(a,C){return a.withUnit(C,"unit.ms")}function l4(a,C,e,t){if(!e)return{value:a.t("metric.state.unavailable"),detail:a.t("metric.reason.state.unavailable"),ok:!1};if(e.state!=="ok"||C==="stable_since"&&e.stable===null)return{value:a.t(`metric.state.${e.state}`),detail:B0(a,e),ok:!1};let r=i=>a.number(i);switch(C){case"response_time":return{value:d4(a,e.p50),detail:a.t("metric.response_time.detail",{p95:d4(a,e.p95),n:r(e.n)}),ok:!0};case"unanswered_requests":{let i=t?.state==="ok"?t.count:null,o=a.t("metric.unanswered.detail",{count:r(e.count),attempts:r(e.attempts)});return{value:L4(a,e.share),detail:i!==null?`${o} · ${a.t("metric.unanswered.timeouts",{count:r(i)})}`:o,ok:!0}}case"retries":return{value:a.t("metric.retries.value",{rate:r(e.rate)}),detail:a.t("metric.retries.detail",{total:r(e.total),requests:r(e.requests)}),ok:!0};case"availability":return{value:L4(a,e.share),detail:a.t("metric.availability.detail",{with:r(e.intervals_with_data),recorded:r(e.intervals_recorded)}),ok:!0};case"stable_since":if(e.stable===!1){let i=z8(a,e.open),o=e.disturbed_since,H=typeof o=="number"?a.t("metric.stable.exact",{time:R8(a,o)}):"",V=i.map(s=>s.sep+s.text).join("");return{value:a.t("metric.stable.disturbed"),detail:V?[V,H].filter(Boolean).join(" · "):a.t("metric.stable.disturbed_detail"),ok:!0,...V?{parts:i,tail:H}:{}}}return{value:a.span(Date.now()-e.since),detail:a.t(e.qualifier==="at_least"?"metric.stable.at_least":"metric.stable.exact",{time:a.dateTime(e.since)}),ok:!0};default:return{value:a.t("metric.state.unavailable"),detail:"",ok:!1}}}function M4(a,C,e,t){if(!C)return"";let i=[C.provenance.map(o=>a.textOr(`provenance.${o}`,o)).join(", "),a.t(`metrics.period.short.${e}`)];return t&&i.push(a.t("metric.as_of",{time:a.dateTime(t)})),C.complete===!1&&i.push(a.t("metric.incomplete")),i.filter(Boolean).join(" · ")}var c4="azd.metrics.period.v1",W="azd-period-changed";function p4(a,C,e){try{a?.setItem(c4,C)}catch{}e.dispatchEvent(new CustomEvent(W,{detail:C,bubbles:!0,composed:!0}))}var P8={"1h":6e4,"24h":3e5,"7d":9e5,"14d":9e5};function c3(a,C,e){return n`<div class="periods" role="group" aria-label=${a.t("metrics.period")}>
        ${l3.map(t=>n`<button
                type="button"
                data-period=${t}
                title=${a.t(`metrics.period.${t}`)}
                aria-pressed=${t===C?"true":"false"}
                @click=${()=>e(t)}
            >
                ${a.t(`metrics.period.button.${t}`)}
            </button>`)}
    </div>`}function m4(a,C,e){return n`<select
        class="plain period-select"
        aria-label=${a.t("metrics.period")}
        @change=${t=>e(t.target.value)}
    >
        ${l3.map(t=>n`<option value=${t} ?selected=${t===C}>${a.t(`metrics.period.button.${t}`)}</option>`)}
    </select>`}function e1(a){try{let C=a?.getItem(c4);return l3.includes(C)?C:"24h"}catch{return"24h"}}var E8={response_time:s3,unanswered_requests:m0,retries:Z0,availability:C0,stable_since:i0},u4=v`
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
`,D0=30*6e4,o2=class extends h{constructor(){super(...arguments);this.period="24h";this.zoom=null;this.timer=null;this.lastRefresh=Date.now();this.onPeriod=e=>{let t=e.detail;t!==this.period&&(this.zoom=null,this.period=t)}}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod),this.timer=setInterval(()=>{if(!(typeof document<"u"&&document.visibilityState!=="visible")&&!(Date.now()-this.lastRefresh<P8[this.period])){this.lastRefresh=Date.now();for(let e of this.sources())e.refresh()}},3e4)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod),this.timer&&clearInterval(this.timer),this.timer=null}chartRange(){return this.zoom?{from:this.zoom.from,to:this.zoom.to}:{period:this.period}}onZoom(e){if(e&&e.to-e.from<D0){let t=(e.from+e.to)/2;e={from:Math.round(t-D0/2),to:Math.round(t+D0/2)}}this.zoom=e}stateOf(e){return e.data!==void 0?null:Z(this.ctx,e.error,{failed:"metrics.load_failed"})}tile(e,t,r,i){let{i18n:o}=this.ctx,H=l4(o,e,r,i);return n`<div class="tile" data-metric=${e}>
            <azd-icon .path=${E8[e]??s3}></azd-icon>
            <span class="label">${t}</span>
            <span class="value ${H.ok?"":"none"}">${H.value}</span>
            <span class="muted small"
                >${H.parts?n`${H.parts.map(V=>n`${V.sep}${_(this.ctx,V.route,V.text)}`)}${H.tail?` · ${H.tail}`:""}`:H.detail}</span
            >
            <span class="muted origin">${M4(o,r,this.period,this.asOf)}</span>
        </div>`}firmwareMarkers(e){let{i18n:t}=this.ctx;return(this.watch(this.ctx.store.query("firmware/history",{instance_id:e})).data?.changes??[]).map(i=>({at:i.at,label:t.t("chart.marker.firmware",{from:k1(t,i.from),to:k1(t,i.to)})}))}renderChart(e,t,r=[]){let{i18n:i}=this.ctx,o=this.stateOf(e);if(o)return o;let H=e.data,V=H.points.some(s=>s.state!=="no_data");return n`<div class=${e.loading||e.stale?"busy":""} aria-busy=${e.loading?"true":"false"}>
            ${this.zoom?n`<p class="chart-zoom">
                          <span class="muted small">${i.t("chart.zoomed",{from:i.dateTime(this.zoom.from),to:i.dateTime(this.zoom.to)})}</span>
                          <button class="btn" @click=${()=>this.onZoom(null)}>${i.t("chart.zoom_reset")}</button>
                      </p>`:l}
            ${V?n`<azd-rtt-chart
                          .series=${H}
                          .markers=${r}
                          .i18n=${i}
                          label=${t}
                          @chart-zoom=${s=>this.onZoom(s.detail)}
                      ></azd-rtt-chart>`:l}
            ${V&&!this.zoom?n`<p class="muted small chart-note">${i.t("chart.zoom_hint")}</p>`:l}
            ${H.state!=="ok"?n`<p class="muted chart-note">
                          <strong>${i.t(`metric.state.${H.state}`)}</strong> –
                          ${B0(i,H)}
                      </p>`:l}
            <p class="muted small chart-note">
                ${i.t("chart.note",{width:this.sliceText(H.point_ms)})}
                ${H.complete?l:n` · <strong>${i.t("metric.incomplete")}</strong>`}
                ${e.stale?n` · <strong>${i.t("state.stale")}</strong>`:l}
            </p>
        </div>`}sliceText(e){let{i18n:t}=this.ctx,r=Math.round(e/6e4);return r<60?t.withUnit(r,"unit.minutes"):t.withUnit(r/60,"unit.hours")}replayChip(){let{i18n:e,store:t}=this.ctx;return t.status.state.data?.mode==="replay"?n`<span class="chip replay">${e.t("metrics.replay")}</span>`:l}};o2.properties={...h.properties,period:{state:!0},zoom:{state:!0}};var c2=class extends o2{constructor(){super(...arguments);this.multiple=!1}summary(){return this.ctx.store.query("stats/summary",{instance_id:this.instance.id,period:this.period,include_devices:!1})}series(){return this.ctx.store.query("stats/series",{instance_id:this.instance.id,...this.chartRange()})}sources(){return this.instance?[this.summary(),this.series()]:[]}renderSafe(){let{i18n:e}=this.ctx;if(!this.instance)return n``;let t=this.watch(this.summary()),r=this.watch(this.series()),i=this.multiple?`${this.instance.name}: `:"",o=t.data?.network;this.asOf=t.data?.requested_end;let H=this.stateOf(t),V=`${e.t("chart.title")}, ${e.t(`metrics.period.${this.period}`)}`;return n`
            <div class="head">
                <h2>${i}${e.t("metrics.title")}${this.replayChip()}</h2>
            </div>
            ${H?n`<azd-card>${H}</azd-card>`:n`<div class="cards ${t.loading||t.stale?"busy":""}" aria-busy=${t.loading?"true":"false"}>
                          <azd-card>${this.tile("response_time",e.t("metric.response_time"),o?.response_time)}</azd-card>
                          <azd-card
                              >${this.tile("unanswered_requests",e.t("metric.unanswered_requests"),o?.unanswered_requests,o?.timeouts)}</azd-card
                          >
                          <azd-card>${this.tile("retries",e.t("metric.retries"),o?.retries)}</azd-card>
                          <azd-card>${this.tile("stable_since",e.t("metric.stable_since"),o?.stable_since)}</azd-card>
                      </div>`}
            <div class="pair">
                <azd-card .heading=${`${i}${e.t("chart.title")}`}>${this.renderChart(r,V,this.firmwareMarkers(this.instance.id))}</azd-card>
                <slot name="side"></slot>
            </div>
        `}};c2.properties={...o2.properties,instance:{attribute:!1},multiple:{type:Boolean}},c2.styles=[x,u4];var p2=class extends o2{constructor(){super(...arguments);this.instanceId="";this.ieee=""}summary(){return this.ctx.store.query("stats/summary",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})}series(){return this.ctx.store.query("stats/series",{instance_id:this.instanceId,ieee:this.ieee,...this.chartRange()})}sources(){return this.ieee?[this.summary(),this.series()]:[]}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.summary()),r=this.watch(this.series()),i=t.data?.devices?.[0]?.metrics;this.asOf=t.data?.requested_end;let o=this.stateOf(t),H=`${e.t("chart.title")}, ${e.t(`metrics.period.${this.period}`)}`;return n`<azd-card .heading=${e.t("metrics.device_title")}>
            <div class="head">
                <span>${this.replayChip()}</span>
            </div>
            ${o??n`<div class="device-tiles ${t.loading||t.stale?"busy":""}" aria-busy=${t.loading?"true":"false"}>
                    ${this.tile("response_time",e.t("metric.response_time"),i?.response_time)}
                    ${this.tile("unanswered_requests",e.t("metric.unanswered_requests"),i?.unanswered_requests,i?.timeouts)}
                    ${this.tile("retries",e.t("metric.retries"),i?.retries)}
                    ${this.tile("availability",e.t("metric.availability"),i?.availability)}
                </div>`}
            <h3>${e.t("chart.title")}</h3>
            ${this.renderChart(r,H,this.firmwareMarkers(this.instanceId))}
        </azd-card>`}};p2.properties={...o2.properties,instanceId:{type:String},ieee:{type:String}},p2.styles=[x,u4];var B8=["device_test","network_test","wake_test","e2e_test"],A4={no_route:"NWK_NO_ROUTE",mac_no_ack:"MAC_NO_ACK",aps_no_ack:"APS_NO_ACK",transaction_expired:"MAC_TRANSACTION_EXPIRED",channel_access_failure:"MAC_CHANNEL_ACCESS_FAILURE",unsupported_attribute:"UNSUPPORTED_ATTRIBUTE"};function m2(a){return B8.includes(a)}function w5(a){let C=a?.result;return C&&typeof C=="object"&&"kind"in C?C:null}var u2=class{constructor(C,e,t){this.older=[];this.cursor=void 0;this.loading=!1;this.error="";this.key="";this.params={};this.host=C,this.command=e,this.items=t}use(C){let e=JSON.stringify(C);this.params=C,e!==this.key&&(this.key=e,this.older=[],this.cursor=void 0,this.error="")}renderMore(C,e){let t=this.cursor===void 0?C?.next_cursor:this.cursor;return t?n`<div class="more">
            <button class="btn secondary" ?disabled=${this.loading} @click=${()=>this.more(t)}>${e}</button>
            ${this.error?n`<p class="error-box" role="alert">${this.error}</p>`:l}
        </div>`:l}async more(C){if(this.loading)return;this.loading=!0,this.host.requestUpdate();let e=this.key;try{let t=await this.host.ctx.store.client.call(this.command,{...this.params,cursor:C});if(e!==this.key)return;this.older=[...this.older,...this.items(t)],this.cursor=t.next_cursor,this.error=""}catch(t){let r=t instanceof r1?t.code:"internal";this.error=this.host.ctx.i18n.t(`error.code.${r}`)}finally{this.loading=!1,this.host.requestUpdate()}}};var p1={ATTRIBUTE:1,CHILD:2,PROPERTY:3,BOOLEAN_ATTRIBUTE:4,EVENT:5,ELEMENT:6},A2=a=>(...C)=>({_$litDirective$:a,values:C}),E1=class{constructor(C){}get _$AU(){return this._$AM._$AU}_$AT(C,e,t){this._$Ct=C,this._$AM=e,this._$Ci=t}_$AS(C,e){return this.update(C,e)}update(C,e){return this.render(...e)}};var{I:D8}=G7,v4=a=>a;var g4=a=>a.strings===void 0,h4=()=>document.createComment(""),v2=(a,C,e)=>{let t=a._$AA.parentNode,r=C===void 0?a._$AB:C._$AA;if(e===void 0){let i=t.insertBefore(h4(),r),o=t.insertBefore(h4(),r);e=new D8(i,o,a,a.options)}else{let i=e._$AB.nextSibling,o=e._$AM,H=o!==a;if(H){let V;e._$AQ?.(a),e._$AM=a,e._$AP!==void 0&&(V=a._$AU)!==o._$AU&&e._$AP(V)}if(i!==r||H){let V=e._$AA;for(;V!==i;){let s=v4(V).nextSibling;v4(t).insertBefore(V,r),V=s}}}return e},B1=(a,C,e=a)=>(a._$AI(C,e),a),F8={},p3=(a,C=F8)=>a._$AH=C,x4=a=>a._$AH,m3=a=>{a._$AR(),a._$AA.remove()};var f4=(a,C,e)=>{let t=new Map;for(let r=C;r<=e;r++)t.set(a[r],r);return t},h2=A2(class extends E1{constructor(a){if(super(a),a.type!==p1.CHILD)throw Error("repeat() can only be used in text expressions")}dt(a,C,e){let t;e===void 0?e=C:C!==void 0&&(t=C);let r=[],i=[],o=0;for(let H of a)r[o]=t?t(H,o):o,i[o]=e(H,o),o++;return{values:i,keys:r}}render(a,C,e){return this.dt(a,C,e).values}update(a,[C,e,t]){let r=x4(a),{values:i,keys:o}=this.dt(C,e,t);if(!Array.isArray(r))return this.ut=o,i;let H=this.ut??=[],V=[],s,L,d=0,c=r.length-1,M=0,p=i.length-1;for(;d<=c&&M<=p;)if(r[d]===null)d++;else if(r[c]===null)c--;else if(H[d]===o[M])V[M]=B1(r[d],i[M]),d++,M++;else if(H[c]===o[p])V[p]=B1(r[c],i[p]),c--,p--;else if(H[d]===o[p])V[p]=B1(r[d],i[p]),v2(a,V[p+1],r[d]),d++,p--;else if(H[c]===o[M])V[M]=B1(r[c],i[M]),v2(a,r[d],r[c]),c--,M++;else if(s===void 0&&(s=f4(o,M,p),L=f4(H,d,c)),s.has(H[d]))if(s.has(H[c])){let m=L.get(o[M]),u=m!==void 0?r[m]:null;if(u===null){let A=v2(a,r[d]);B1(A,i[M]),V[M]=A}else V[M]=B1(u,i[M]),v2(a,r[d],u),r[m]=null;M++}else m3(r[c]),c--;else m3(r[d]),d++;for(;M<=p;){let m=v2(a,V[p+1]);B1(m,i[M]),V[M++]=m}for(;d<=c;){let m=r[d++];m!==null&&m3(m)}return this.ut=o,p3(a,V),J}});function R(a,C,e,{end:t=l,role:r="status",cls:i=""}={}){return n`<div class="banner ${a} ${i}" role=${r}>
        <azd-icon .path=${C}></azd-icon>
        <div class="grow">${e}</div>
        ${t}
    </div>`}function N(a,C="facts"){return n`<dl class=${C}>
        ${a.map(e=>e&&e[1]!==null&&e[1]!==void 0&&e[1]!==!1?n`<dt>${e[0]}</dt>
                      <dd data-field=${e[2]??l}>${e[1]}</dd>`:l)}
    </dl>`}function q(a,C){return a.map(([e,t])=>n`<option value=${e} ?selected=${e===C}>${t}</option>`)}function O(a){return a.target.value}function s1(a){return a.target.checked}function H2(a,C,e,{row:t=(i,o)=>n`<tr>${o}</tr>`,key:r}={}){let i=C.filter(H=>!!H&&H.label!==!1),o=H=>t(H,n`${i.map(V=>n`<td class=${V.cls??l} data-label=${V.named?V.label:l}>${V.cell(H)}</td>`)}`);return n`<table class="data ${a}">
        <thead>
            <tr>
                ${i.map(H=>n`<th scope="col" class=${H.cls??l}>${H.label}</th>`)}
            </tr>
        </thead>
        <tbody>
            ${r?h2(e,r,o):e.map(o)}
        </tbody>
    </table>`}function D1(a,C,e,t,r="plain"){return n`<select class=${r} aria-label=${a} @change=${i=>t(O(i))}>
        ${q(e,C)}
    </select>`}var b4=28;function m1(a){return n`<span class="dot ${a}"></span>`}function u3(a){return a==="online"?"ok":a==="offline"?"bad":"unknown"}function A3(a,C){return a.t(`device.availability.${C==="online"||C==="offline"?C:"unknown"}`)}function k5(a,C){return C==="Router"||C==="EndDevice"||C==="Coordinator"?a.t(`device.type.${C}`):a.t("value.missing")}var I8={Battery:"battery","Mains (single phase)":"mains","Mains (3 phase)":"mains3","DC Source":"dc","Emergency mains constantly powered":"emergency","Emergency mains and transfer switch":"emergency",Unknown:"unknown"};function F0(a,C){let e=I8[C];return e?a.t(`device.power.${e}`):C}var N8=new Set(["PENDING","IN_PROGRESS","SUCCESSFUL","FAILED"]);function Z4(a,C){return N8.has(C)?a.t(`device.interview.${C}`):C}function _1(a){return n`<span class="muted" title=${a.t("value.missing")}>–<span class="visually-hidden"
            >${a.t("value.missing")}</span
        ></span>`}function z(a,C,e){return C??a.t("device.unnamed",{ieee:e})}function v3(a,C){return C?a.textOr(`source_of.${C}`,C):a.t("source_of.none")}function q8(a,C,e=Date.now(),t){if(!C)return _1(a);let r=a.dateTime(C);return n`<time datetime=${new Date(C).toISOString()} title=${t?t(r):r}>${a.ago(C,e)}</time>`}function S4(a,C,e){return q8(a,C,Date.now(),t=>e?a.t("device.last_seen_title",{time:t,source:v3(a,e)}):a.t("device.last_seen_title_unknown",{time:t}))}function g1(a,C,e){return n`<span class="chip ${a}"
        >${e?n`<azd-icon .path=${e}></azd-icon>`:m1(a==="info"?"unknown":a)}${C}</span
    >`}var W8=50,h3=864e5,y4=[{key:"24h",ms:h3},{key:"7d",ms:7*h3},{key:"30d",ms:30*h3}],t1={type:"",onlyErrors:!1,observed:!1,period:"7d"},I0=v`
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
`;function L1(a,C){return a.textOr(`task.type.${C}`,C)}function w4(a){let C=a.progress;return!C||C.total<=0||k4(a)?"":`${C.done}/${C.total}`}function k4(a){return a.progress?.mode==="not_streamed"&&a.state==="running"}var g2=class extends h{constructor(){super(...arguments);this.tab="running";this.cancelling=new Set;this.cancelError=new Map;this.pager=new u2(this,"task/history",e=>e.tasks);this.since=0;this.sinceKey=""}renderSafe(){let{i18n:e}=this.ctx,t=this.ctx.instanceId?{instance_id:this.ctx.instanceId}:{},r=this.watch(this.ctx.store.query("task/list",t)).data,i=r?r.tasks.length:null,o=(H,V,s)=>({route:{view:"tasks",tasksTab:H},label:V,icon:s,current:H===this.tab});return n`<p class="muted">${e.t(this.tab==="history"?"tasks.intro.history":"tasks.intro.running")}</p>
            ${l2(this.ctx,e.t("tasks.tabs"),[o("running",i?e.t("tasks.tab.running_count",{count:i}):e.t("tasks.tab.running"),m5),o("history",e.t("tasks.tab.history"),A5)])}
            ${this.tab==="history"?this.renderHistory():this.renderRunning()}`}instanceName(e){let t=this.ctx.store.status.state.data?.instances??[];return t.length<2?null:t.find(r=>r.id===e)?.name??null}scope(e){let{i18n:t}=this.ctx,r=e.target.ieee;if(typeof r=="string")return z(t,this.deviceNames(e.instance_id).get(r)??null,r);if(e.type==="network_map"){let i=e.result?.routes;return t.t(i===!0?"tasks.scope.network_routes":i===!1?"tasks.scope.network_no_routes":"tasks.scope.network")}return t.t("tasks.scope.network")}resultRoute(e){if(m2(e.type))return{view:"tests",taskId:e.id};let t=e.target.ieee;return typeof t=="string"?{view:"device",instanceId:e.instance_id,ieee:t}:e.type==="energy_scan"?{view:"radio"}:null}label(e){return L1(this.ctx.i18n,e.type)}duration(e){let{i18n:t}=this.ctx;if(e==null)return t.t("tasks.duration.unknown");if(e<1e3)return t.withUnit(Math.round(e),"unit.ms");if(e<6e4)return t.withUnit(Math.round(e/100)/10,"unit.s");let r=Math.floor(e/6e4),i=Math.round(e%6e4/1e3);return t.t("tasks.duration.min_s",{min:r,s:i})}stateText(e){let{i18n:t}=this.ctx,r=e.reason?.code;return e.state==="cancelled"&&r&&t.has(`tasks.cancelled.${r}`)?t.t(`tasks.cancelled.${r}`):t.t(`tasks.state.${e.state}`)}resultText(e){return[...this.outcomeParts(e),...this.reasonParts(e)].join(" · ")}outcomeParts(e){let{i18n:t}=this.ctx,r=e.result??{},i=H=>typeof H=="number"&&Number.isFinite(H)?H:null,o=[];if(e.type==="device_read"&&i(r.total)!==null){o.push(t.t("tasks.result.read",{answered:i(r.answered)??0,total:i(r.total)??0}));let H=i(r.failed)??0;H>0&&o.push(t.t("tasks.result.read_failed",{count:H}))}else if(e.type==="network_map"&&i(r.nodes)!==null)o.push(t.t("tasks.result.map",{nodes:i(r.nodes)??0,links:i(r.links)??0}));else if(m2(e.type)&&i(r.answered)!==null){let H=i(r.total)??i(r.samples)??0;o.push(t.t("tasks.result.test",{answered:i(r.answered)??0,total:H}))}else if(e.type==="energy_scan"){r.scan_id&&o.push(t.t("tasks.result.energy_saved"));let H=i(r.offline_ms);H!==null&&o.push(t.t("radio.offline",{duration:this.duration(H)}))}return o}reasonParts(e){let{i18n:t}=this.ctx,r=e.reason?.code;if(!r||e.state==="cancelled")return[];let i=t.has(`tasks.reason.${r}`)?`tasks.reason.${r}`:`read.reason.${r}`,o=[t.textOr(i,r)],H=e.reason?.status;return H&&o.push(t.textOr(`radio.error.${H}`,H)),o}dot(e){if(e.state==="succeeded"){let t=e.result?.failed;return typeof t=="number"&&t>0?"warn":"ok"}return e.state==="cancelled"?"unknown":"bad"}times(e){let{i18n:t}=this.ctx,r=e.times,i=[];return r.queue_ms&&i.push(t.t("tasks.times.queue",{value:this.duration(r.queue_ms)})),r.wake_ms&&i.push(t.t("tasks.times.wake",{value:this.duration(r.wake_ms)})),r.response_ms!==void 0&&r.response_ms!==null&&i.push(t.t("tasks.times.response",{value:this.duration(r.response_ms)})),r.radio_ms!==void 0&&r.radio_ms!==null?i.push(t.t("tasks.times.radio",{value:this.duration(r.radio_ms)})):r.radio_reason&&i.push(t.t("tasks.times.radio_missing")),r.z2m_ms!==void 0&&r.z2m_ms!==null&&i.push(t.t("tasks.times.z2m",{value:this.duration(r.z2m_ms)})),i.join(" · ")}loadError(e){return Z(this.ctx,e,{unknown:null})}renderRunning(){let{i18n:e,store:t}=this.ctx,r=this.ctx.instanceId?{instance_id:this.ctx.instanceId}:{},i=this.watch(t.query("task/list",r)),o=i.data;if(!o)return this.loadError(i.error);let H=o.tasks.filter(s=>s.state==="running"),V=o.tasks.filter(s=>s.state==="waiting");return n`<div class="stack ${i.stale?"stale":""}">
            ${this.renderNotices(o)}
            ${Object.entries(o.radio).map(([s,L])=>{let d=o.tasks.find(M=>M.id===L.task_id),c=d?this.label(d):L1(e,L.type??"");return R("info",t2,n`<strong
                            >${e.t("tasks.radio.busy",{task:c,since:L.since?e.ago(L.since):"–"})}${this.instanceName(s)?` · ${this.instanceName(s)}`:""}</strong
                        >
                        <div class="small">${e.t("tasks.radio.explain")}</div>`)})}
            <azd-card>
                <h2>${e.t("tasks.running")}</h2>
                ${H.length?n`<ul class="tasks">
                              ${H.map(s=>this.renderActive(s,o))}
                          </ul>`:n`<p class="muted empty">${e.t("tasks.none_running")}</p>`}
            </azd-card>
            ${V.length?n`<azd-card>
                          <h2>${e.t("tasks.waiting")}</h2>
                          <ul class="tasks">
                              ${V.map(s=>this.renderActive(s,o))}
                          </ul>
                      </azd-card>`:l}
            <azd-card>
                <h2>${e.t("tasks.recent")}</h2>
                ${o.recent.length?n`<ul class="recent">
                              ${o.recent.map(s=>n`<li>
                                      <span class="dot ${this.dot(s)}" aria-hidden="true"></span>
                                      <span class="grow"
                                          >${this.label(s)} · ${this.scope(s)} · ${this.stateText(s)}${this.resultText(s)?` · ${this.resultText(s)}`:""}</span
                                      >
                                      <time class="muted small" datetime=${new Date(s.finished_at??s.created_at).toISOString()}
                                          >${e.dateTime(s.finished_at??s.created_at)}</time
                                      >
                                  </li>`)}
                          </ul>`:n`<p class="muted empty">${e.t("tasks.none_recent")}</p>`}
                <p>
                    ${_(this.ctx,{view:"tasks",tasksTab:"history"},e.t("tasks.all_history"))}
                </p>
            </azd-card>
            <p class="muted small">${e.t("tasks.explain")}</p>
        </div>`}renderNotices(e){let{i18n:t,store:r}=this.ctx,i=[];return r.status.state.data?.mode==="replay"&&i.push(R("info",I,t.t("banner.replay"))),e.recovered.length&&i.push(R("warn",G,n`${e.recovered.length===1?t.t("tasks.recovered_one"):t.t("tasks.recovered",{count:e.recovered.length})}
                    <div class="small">
                        ${e.recovered.map(o=>`${this.label(o)} · ${this.scope(o)}`).join("; ")}
                    </div>`)),e.journal_error&&i.push(R("warn",G,t.t("tasks.journal_error"))),e.persistent||i.push(R("info",I,t.t("tasks.not_persistent"))),i}waitText(e,t){let{i18n:r}=this.ctx,i=e.wait;if(!i)return"";if(i.code==="radio_busy"){let o=t.tasks.find(s=>s.id===i.task_id),H=o?this.label(o):L1(r,i.type??""),V=r.t("tasks.wait.radio_busy",{task:H});return e.queue_position?`${V} · ${r.t("tasks.queue_position",{n:e.queue_position})}`:V}if(i.code==="device_asleep"){let o=typeof i.expires_at=="number"?r.dateTime(i.expires_at):"–";return r.t("tasks.wait.device_asleep",{until:o})}return r.textOr(`tasks.wait.${i.code}`,i.code)}renderActive(e,t){let{i18n:r}=this.ctx,i=e.progress,o=k4(e),H=i&&i.total>0&&!o?Math.min(100,100*i.done/i.total):null,V=this.resultRoute(e),s=this.instanceName(e.instance_id),L=[i?o?r.t("tasks.progress_not_streamed",{total:i.total}):r.t("tasks.progress",{done:i.done,total:i.total}):"",this.waitText(e,t),r.t("tasks.started",{time:r.dateTime(e.started_at??e.created_at)}),s??""].filter(Boolean);return n`<li>
            <div>
                <div class="title">
                    ${this.label(e)} · ${this.scope(e)}
                    <span class="impact impact-${e.impact}" title=${r.t(`impact.${e.impact}.help`)}
                        >${r.t(`impact.${e.impact}`)}</span
                    >
                </div>
                <div class="line">${L.join(" · ")}</div>
                ${H!==null?n`<progress
                              class="bar"
                              aria-label=${r.t("tasks.progress_label",{task:this.label(e)})}
                              max=${i?.total??0}
                              .value=${i?.done??0}
                          ></progress>`:l}
            </div>
            <div class="buttons">
                ${V?_(this.ctx,V,r.t(m2(e.type)?"tests.details":"tasks.open_device"),"btn secondary"):l}
                ${this.renderCancel(e)}
            </div>
        </li>`}renderCancel(e){let{i18n:t}=this.ctx;if(E(this.ctx)!=="write")return l;let r=this.cancelError.get(e.id);return n`<button
                class="btn secondary cancel"
                ?disabled=${this.cancelling.has(e.id)}
                aria-label=${t.t("tasks.cancel_label",{task:`${this.label(e)} · ${this.scope(e)}`})}
                @click=${i=>{i.detail<=1&&this.cancel(e)}}
            >
                ${t.t("tasks.cancel")}
            </button>
            ${r?n`<p class="error-box" role="alert">${r}</p>`:l}`}async cancel(e){if(!this.cancelling.has(e.id)){this.cancelling.add(e.id),this.cancelError.delete(e.id),this.requestUpdate();try{await this.ctx.platform.client.call("task/cancel",{id:e.id})}catch(t){this.cancelError.set(e.id,T(this.ctx,t))}finally{this.cancelling.delete(e.id),this.requestUpdate()}}}historyParams(){let e=y4.find(i=>i.key===t1.period),t=`${t1.period}|${t1.type}|${t1.onlyErrors}|${t1.observed}|${this.ctx.instanceId??""}`;t!==this.sinceKey&&(this.sinceKey=t,this.since=Date.now()-(e?.ms??7*h3));let r={limit:W8,since:this.since};return this.ctx.instanceId&&(r.instance_id=this.ctx.instanceId),t1.type&&(r.types=[t1.type]),t1.onlyErrors&&(r.only_errors=!0),t1.observed&&(r.include_observed=!0),r}renderHistory(){let{i18n:e,store:t}=this.ctx,i=(this.watch(t.query("task/list")).data?.types??[]).map(M=>M.name),o=this.historyParams();this.pager.use(o);let H=this.watch(t.query("task/history",o)),V=H.data,s=new Set((V?.tasks??[]).map(M=>M.id)),L=[...V?.tasks??[],...this.pager.older.filter(M=>!s.has(M.id))],d=M=>{Object.assign(t1,M),this.sinceKey="",this.requestUpdate()},c=(M,p,m)=>n`<button class="chip" aria-pressed=${p?"true":"false"} @click=${()=>d(m)}>${M}</button>`;return n`<div class="stack">
            ${t.status.state.data?.mode==="replay"?R("info",I,e.t("banner.replay")):l}
            <azd-card>
                <div class="filters" role="group" aria-label=${e.t("tasks.filter.label")}>
                    ${c(e.t("tasks.filter.all"),!t1.type,{type:""})}
                    ${i.map(M=>c(L1(e,M),t1.type===M,{type:M}))}
                    <span class="sep"></span>
                    <button
                        class="chip"
                        aria-pressed=${t1.onlyErrors?"true":"false"}
                        @click=${()=>d({onlyErrors:!t1.onlyErrors})}
                    >
                        ${e.t("tasks.filter.errors")}
                    </button>
                    <button
                        class="chip"
                        aria-pressed=${t1.observed?"true":"false"}
                        @click=${()=>d({observed:!t1.observed})}
                    >
                        ${e.t("tasks.filter.observed")}
                    </button>
                    ${y4.map(M=>c(e.t(`tasks.period.${M.key}`),t1.period===M.key,{period:M.key}))}
                </div>
            </azd-card>
            <azd-card class=${H.stale?"stale":""}>
                ${V?L.length===0?n`<p class="muted empty">${e.t("tasks.history.none")}</p>`:n`<ul class="history">
                                <li class="head" aria-hidden="true">
                                    <span>${e.t("tasks.col.time")}</span><span>${e.t("tasks.col.type")}</span
                                    ><span>${e.t("tasks.col.scope")}</span><span class="num">${e.t("tasks.col.duration")}</span
                                    ><span>${e.t("tasks.col.result")}</span><span></span>
                                </li>
                                ${L.map(M=>this.renderHistoryRow(M))}
                            </ul>`:this.loadError(H.error)}
                ${this.pager.renderMore(V,e.t("tasks.more"))}
                <p class="muted small">${e.t("tasks.history.explain")}</p>
                ${V&&!V.persistent?n`<p class="muted small">${e.t("tasks.not_persistent")}</p>`:l}
            </azd-card>
        </div>`}renderHistoryRow(e){let{i18n:t}=this.ctx,r=e.finished_at??e.created_at,i=this.resultRoute(e),o=e.origin==="observed",H=o?t.t("tasks.origin.observed"):t.t("tasks.origin.azd"),V=this.instanceName(e.instance_id),s=this.resultText(e),L=this.times(e);return n`<li>
            <span><time datetime=${new Date(r).toISOString()}>${t.dateTime(r)}</time></span>
            <span><strong>${this.label(e)}</strong></span>
            <span class="wide"
                >${this.scope(e)}
                <div class="muted small">${H}${V?` · ${V}`:""}</div></span
            >
            <span class="num">${o?t.t("tasks.duration.observed"):this.duration(e.times.total_ms)}</span>
            <span class="wide"
                ><span class="result"
                    ><span class="dot ${this.dot(e)}" aria-hidden="true"></span>${this.stateText(e)}${s?` · ${s}`:""}</span
                >${L?n`<div class="muted small">${L}</div>`:l}</span
            >
            <span
                >${i?n`<a
                              class="link"
                              href=${P(i,this.ctx.platform.basePath)}
                              aria-label=${t.t("tasks.details_label",{task:`${this.label(e)} · ${this.scope(e)}`})}
                              @click=${d=>a1(this.ctx,d,i)}
                              >${t.t("tasks.details")}</a
                          >`:l}</span
            >
        </li>`}};g2.properties={...h.properties,tab:{type:String}},g2.styles=[x,I0,v`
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
        `];var g3=new WeakMap;function _4(a,C){if(C.target!==a)return!1;let e=a.getBoundingClientRect(),{clientX:t,clientY:r}=C;return t<e.left||t>e.right||r<e.top||r>e.bottom}function x3(a){return{mousedown(C){let e=C.currentTarget;C.button===0&&_4(e,C)?g3.set(e,{x:C.clientX,y:C.clientY}):g3.delete(e)},click(C){let e=C.currentTarget,t=g3.get(e);g3.delete(e),!(!t||!_4(e,C))&&(Math.hypot(C.clientX-t.x,C.clientY-t.y)>10||(C.preventDefault(),a()))}}}var $4=["nav.overview","nav.devices","nav.routers","nav.diagnosis"],T4=["overview","diagnosis","device"],x2=class extends D{constructor(){super(...arguments);this.narrow=!1;this.route={view:"overview"};this.rev=0;this.i18n=null;this.link="connecting";this.instanceId=void 0;this.refreshing=!1;this.period="24h";this.store=null;this.attachedTo=null;this.navigator=null;this.scrollPositions=new Map;this.unlisten=[];this.loadingLanguage="";this.onLocation=()=>this.readLocation();this.onPeriod=e=>{this.period=e.detail};this.moreTarget=null;this.moreOpen=!1;this.moreBeside=x3(()=>this.closeMore());this.onMorePop=()=>{window.removeEventListener("popstate",this.onMorePop),this.moreOpen=!1;let e=this.moreDialog();e?.open&&e.close();let t=this.moreTarget;this.moreTarget=null,t?this.navigate(t):this.renderRoot.querySelector(".bottom-nav [data-more]")?.focus()}}connectedCallback(){super.connectedCallback(),window.addEventListener(W,this.onPeriod),this.platform&&this.attach()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod),this.detach()}willUpdate(e){e.has("platform")&&this.platform&&this.isConnected&&(this.store&&this.attachedTo!==this.platform&&this.detach(),this.store||this.attach()),this.platform&&this.platform.language!==this.loadingLanguage&&this.loadLanguage(this.platform.language)}moreDialog(){return this.renderRoot.querySelector("dialog.more")}openMore(){let e=this.moreDialog();!e||e.open||(e.showModal(),this.moreOpen=!0,history.pushState({...history.state??{},azdDialog:!0},""),window.addEventListener("popstate",this.onMorePop))}closeMore(e=null){this.moreOpen&&(this.moreTarget=e,history.state?.azdDialog?history.back():this.onMorePop())}attach(){if(this.store)return;let e=this.platform;this.attachedTo=e,this.period=e1(e.storage??void 0),this.navigator=new L3(history,()=>location.pathname,i=>e.announceLocation(i));let t=new H3(e.client,`${t4}ha.${e.userKey??""}`,e.storage);this.store=t,this.link=e.client.link;let r=()=>{this.rev+=1};this.unlisten=[...t.sources.map(i=>i.onChange(r)),e.client.onLink(i=>{this.link=i})],window.addEventListener("popstate",this.onLocation),window.addEventListener("location-changed",this.onLocation),this.unlisten.push(()=>{window.removeEventListener("popstate",this.onLocation),window.removeEventListener("location-changed",this.onLocation)}),this.readLocation(),this.unlisten.push(t.query("task/list").onChange(r)),t.start()}detach(){for(let e of this.unlisten.splice(0))e();this.store?.stop(),this.store=null,this.attachedTo=null}async loadLanguage(e){this.loadingLanguage=e;let{language:t,messages:r}=await e4(e);this.loadingLanguage===e&&(this.i18n=new n3(t,r))}readLocation(){let{route:e,known:t}=a4(location.pathname,this.platform.basePath);t||this.navigator?.replace(P(e,this.platform.basePath));let r=P(this.route,this.platform.basePath),i=this.renderRoot?.querySelector(".content");i&&this.scrollPositions.set(r,i.scrollTop),this.route=e;let o=P(e,this.platform.basePath);this.restoreScroll(o)}async restoreScroll(e){await this.updateComplete;let t=this.renderRoot.querySelector(".content");if(!t)return;let r=t.querySelector("[data-view]");r?.updateComplete&&await r.updateComplete,t.scrollTop=this.scrollPositions.get(e)??0}navigate(e){this.navigator?.go(P(e,this.platform.basePath)),this.readLocation()}up(){let e=S5(this.route);e&&this.leave(e)}leave(e){this.navigator?.up(P(e,this.platform.basePath)),this.readLocation()}async refresh(){if(!(this.refreshing||!this.store)){this.refreshing=!0;try{await this.store.refreshAll()}finally{this.refreshing=!1}}}context(){let e=this.store,t=this.i18n;if(!e||!t)return null;let r=this.renderRoot;return{platform:this.platform,store:e,i18n:t,get dialog(){return r.querySelector("azd-confirm-dialog")},instanceId:this.instanceId,navigate:i=>this.navigate(i),leave:i=>this.leave(i)}}choosePeriod_(e){this.period=e,p4(this.platform.storage,e,this)}link_(e,t){c1(e,()=>this.navigate(t))}render(){let e=this.i18n;if(!e||!this.store)return n`<div class="loading" aria-busy="true"><azd-icon class="spin" .path=${C1}></azd-icon></div>
                <azd-confirm-dialog></azd-confirm-dialog>`;let t=this.context(),r=this.platform.basePath,i=[{route:{view:"overview"},key:"nav.overview",icon:w0},{route:{view:"devices",tab:"list"},key:"nav.devices",icon:y1},{route:{view:"diagnosis",stop:"routers"},key:"nav.routers",icon:i2},{route:{view:"diagnosis",stop:"devices"},key:"nav.diagnosis",icon:C2},{route:{view:"map"},key:"nav.map",icon:c0},{route:{view:"radio"},key:"nav.radio",icon:f0},{route:{view:"tests"},key:"nav.tests",icon:b5},{route:{view:"tasks",tasksTab:"running"},key:"nav.tasks",icon:m5},{route:{view:"events"},key:"nav.events",icon:y0}];this.platform.canWrite&&i.push({route:{view:"log"},key:"nav.log",icon:S0});let o={route:{view:"settings"},key:"nav.settings",icon:S1},H=p=>p.view==="device"?"devices":p.view==="profiles"?"diagnosis":p.view==="diagnosis"&&p.stop==="routers"?"routers":p.view,V=p=>H(p)===H(this.route)?"page":"false",s=this.store.query("task/list").state.data?.tasks.length??0,L=p=>n`<a
                href=${P(p.route,r)}
                aria-current=${V(p.route)}
                @click=${m=>this.link_(m,p.route)}
                ><azd-icon .path=${p.icon}></azd-icon>${e.t(p.key)}${p.route.view==="tasks"&&s>0?n`<span class="count" aria-label=${e.t("nav.tasks_active",{count:s})}
                              >${s}</span
                          >`:l}</a
            >`,d=S5(this.route),c=e.t(this.route.view==="diagnosis"&&this.route.stop==="routers"?"title.routers":`title.${this.route.view}`),M=this.store.status.state.data?.instances??[];return n`<div class="shell">
            <aside aria-label=${e.t("nav.label")}>
                <div class="brand"><azd-icon .path=${L0}></azd-icon>AZD</div>
                ${i.map(L)}
                <div class="spacer"></div>
                ${L(o)}
            </aside>
            <div class="main">
                <header>
                    ${this.platform.toggleHostMenu&&this.narrow?n`<button class="icon-btn" aria-label=${e.t("action.menu")} @click=${()=>this.platform.toggleHostMenu?.()}>
                                  <azd-icon .path=${p0}></azd-icon>
                              </button>`:l}
                    ${d?n`<button class="icon-btn" aria-label=${e.t("action.back")} @click=${()=>this.up()}>
                                  <azd-icon .path=${e0}></azd-icon>
                              </button>`:l}
                    <h1>${c}</h1>
                    ${this.renderTaskChip(e)}
                    ${T4.includes(this.route.view)?m4(e,this.period,p=>this.choosePeriod_(p)):l}
                    <div class="tools">
                        ${M.length>1&&["overview","devices","diagnosis","profiles","radio","map","events","tasks","tests","log"].includes(this.route.view)?n`<select
                                      class="plain"
                                      aria-label=${e.t("header.instance")}
                                      @change=${p=>{this.instanceId=p.target.value||void 0}}
                                  >
                                      <option value="" ?selected=${!this.instanceId}>${e.t("header.all_instances")}</option>
                                      ${M.map(p=>n`<option value=${p.id} ?selected=${this.instanceId===p.id}>${p.name}</option>`)}
                                  </select>`:l}
                        ${T4.includes(this.route.view)?c3(e,this.period,p=>this.choosePeriod_(p)):l}
                    </div>
                    <button
                        class="btn secondary refresh"
                        aria-label=${e.t("action.refresh")}
                        title=${e.t("action.refresh")}
                        ?disabled=${this.refreshing}
                        aria-busy=${this.refreshing?"true":"false"}
                        @click=${p=>{p.detail<=1&&this.refresh()}}
                    >
                        <azd-icon class=${this.refreshing?"spin":""} .path=${C1}></azd-icon
                        ><span class="refresh-label">${e.t("action.refresh")}</span>
                    </button>
                </header>
                <div class="content">
                    <div class="notices">${this.renderNotices(e)}</div>
                    ${t?this.renderView(t):l}
                </div>
                ${this.renderBottomNav(e,[...i,o],V,s)}
            </div>
        </div>
        <azd-confirm-dialog></azd-confirm-dialog>`}renderBottomNav(e,t,r,i){let o=this.platform.basePath,H=t.filter(d=>$4.includes(d.key)),V=t.filter(d=>!$4.includes(d.key)),s=V.some(d=>r(d.route)==="page"),L=d=>d.route.view==="tasks"&&i>0?n`<span class="count" aria-label=${e.t("nav.tasks_active",{count:i})}>${i}</span>`:l;return n`<nav class="bottom-nav" aria-label=${e.t("nav.label")}>
                ${H.map(d=>n`<a
                        href=${P(d.route,o)}
                        aria-current=${r(d.route)}
                        @click=${c=>this.link_(c,d.route)}
                        ><span class="pill"><azd-icon .path=${d.icon}></azd-icon></span
                        ><span class="label">${e.t(`${d.key}_short`)}</span></a
                    >`)}
                <button
                    type="button"
                    data-more
                    aria-haspopup="dialog"
                    aria-current=${s?"page":"false"}
                    @click=${()=>this.openMore()}
                >
                    <span class="pill"><azd-icon .path=${V0}></azd-icon></span
                    ><span class="label">${e.t("nav.more")}</span>${i>0&&V.some(d=>d.route.view==="tasks")?n`<span class="count" aria-hidden="true">${i}</span>`:l}
                </button>
            </nav>
            <dialog
                class="more"
                aria-label=${e.t("nav.more_label")}
                @cancel=${d=>{d.preventDefault(),this.closeMore()}}
                @mousedown=${this.moreBeside.mousedown}
                @click=${this.moreBeside.click}
            >
                <span class="grip" aria-hidden="true"></span>
                ${V.map(d=>n`<a
                        href=${P(d.route,o)}
                        aria-current=${r(d.route)}
                        @click=${c=>c1(c,()=>this.closeMore(d.route))}
                        ><azd-icon .path=${d.icon}></azd-icon>${e.t(d.key)}${L(d)}</a
                    >`)}
            </dialog>`}renderTaskChip(e){let t=this.store?.query("task/list").state.data?.tasks??[];if(t.length===0)return l;let r=t.find(s=>s.state==="running")??t[0];if(!r)return l;let i=w4(r),o=t.length>1?` +${t.length-1}`:"",H=`${L1(e,r.type)}${i?` ${i}`:""}${o}`,V={view:"tasks",tasksTab:"running"};return n`<a
            class="task-chip"
            href=${P(V,this.platform.basePath)}
            aria-label=${e.t("header.tasks_chip",{text:H})}
            @click=${s=>this.link_(s,V)}
            ><azd-icon class=${r.state==="running"?"spin":""} .path=${C1}></azd-icon>${H}</a
        >`}renderNotices(e){let t=[];if(this.link==="disconnected"){let r=this.store?.status.state.fetchedAt;t.push(R("error",o0,n`<strong>${e.t("link.down.title")}</strong> – ${e.t("link.down.text")}
                    ${r?n`<span class="muted"> ${e.t("state.as_of",{time:e.dateTime(r)})}</span>`:l}`,{role:"alert"}))}else if(this.link==="connected"){let r=(this.store?.sources??[]).filter(i=>i.state.error&&i.state.error.code!=="disconnected");r.length&&t.push(n`<div class="banner warn" role="status">
                    <div class="grow">
                        ${e.t("refresh.failed",{sources:[...new Set(r.map(i=>e.textOr(`source.${i.name}`,e.t("source.other"))))].join(", ")})}
                    </div>
                </div>`)}return t}renderView(e){let t=this.route;return t.view==="settings"?n`<azd-settings data-view .ctx=${e} .rev=${this.rev} .section=${t.section}></azd-settings>`:t.view==="devices"?n`<azd-devices data-view .ctx=${e} .rev=${this.rev} .tab=${t.tab??"list"}></azd-devices>`:t.view==="device"?n`<azd-device
                data-view
                .ctx=${e}
                .rev=${this.rev}
                .instanceId=${t.instanceId}
                .ieee=${t.ieee}
                .tab=${t.deviceTab??"diagnosis"}
            ></azd-device>`:t.view==="diagnosis"?n`<azd-diagnosis
                data-view
                .ctx=${e}
                .rev=${this.rev}
                .route=${t}
            ></azd-diagnosis>`:t.view==="profiles"?n`<azd-profile-editor data-view .ctx=${e} .rev=${this.rev}></azd-profile-editor>`:t.view==="map"?n`<azd-network-map data-view .ctx=${e} .rev=${this.rev} .route=${t}></azd-network-map>`:t.view==="radio"?n`<azd-radio data-view .ctx=${e} .rev=${this.rev}></azd-radio>`:t.view==="tests"?n`<azd-tests data-view .ctx=${e} .rev=${this.rev} .taskId=${t.taskId??""}></azd-tests>`:t.view==="tasks"?n`<azd-tasks data-view .ctx=${e} .rev=${this.rev} .tab=${t.tasksTab??"running"}></azd-tasks>`:t.view==="events"?n`<azd-events data-view .ctx=${e} .rev=${this.rev}></azd-events>`:t.view==="log"?n`<azd-log-view data-view .ctx=${e} .rev=${this.rev}></azd-log-view>`:n`<azd-overview data-view .ctx=${e} .rev=${this.rev}></azd-overview>`}};x2.properties={platform:{attribute:!1},narrow:{type:Boolean,reflect:!0},route:{state:!0},rev:{state:!0},i18n:{state:!0},link:{state:!0},instanceId:{state:!0},refreshing:{state:!0},period:{state:!0}},x2.styles=[x,v`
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
        `];var f2=class extends D{constructor(){super(...arguments);this.options=null;this.values={};this.problem=null;this.resolve=null;this.onPop=()=>this.finish(null,!1)}async ask(e){return await this.form(e)!==null}form(e){return this.finish(null,!0),this.options=e,this.values={...e.initial??{}},this.problem=null,new Promise(t=>{this.resolve=t,this.updateComplete.then(()=>{let r=this.renderRoot.querySelector("dialog");r&&(r.showModal(),history.pushState({...history.state??{},azdDialog:!0},""),window.addEventListener("popstate",this.onPop))})})}disconnectedCallback(){super.disconnectedCallback(),this.finish(null,!0)}finish(e,t){let r=this.resolve;if(!r)return;this.resolve=null,window.removeEventListener("popstate",this.onPop);let i=this.renderRoot?.querySelector("dialog");i?.open&&i.close(),t&&history.state?.azdDialog&&history.back(),this.options=null,r(e)}fields(){let e=this.options?.fields;return e?typeof e=="function"?e(this.values):e:[]}set(e,t){this.values={...this.values,[e]:t},this.problem=null}submit(){let e=this.options;if(!e)return;let t=new Set(this.fields().map(o=>o.key)),r=Object.fromEntries(Object.entries(this.values).filter(([o])=>t.has(o))),i=e.validate?.(r)??null;if(i){this.problem=i;return}this.finish(r,!0)}renderField(e){let t=this.values[e.key],r=e.help?n`<span class="hint">${e.help}</span>`:l;if(e.kind==="checkbox")return n`<div>
                <label class="check"
                    ><input
                        type="checkbox"
                        name=${e.key}
                        .checked=${t===!0}
                        @change=${i=>this.set(e.key,i.target.checked)}
                    />${e.label}</label
                >${r}
            </div>`;if(e.kind==="checks"){let i=Array.isArray(t)?t:[];return n`<fieldset class="checks-box">
                <legend class="small">${e.label}</legend>
                <div class="checks">
                    ${(e.options??[]).map(([o,H])=>n`<label class="check"
                            ><input
                                type="checkbox"
                                name=${e.key}
                                value=${o}
                                .checked=${i.includes(o)}
                                @change=${V=>{let s=V.target.checked;this.set(e.key,s?[...i,o]:i.filter(L=>L!==o))}}
                            />${H}</label
                        >`)}
                </div>
                ${r}
            </fieldset>`}return e.kind==="select"?n`<label class="field"
                >${e.label}
                <select
                    name=${e.key}
                    @change=${i=>this.set(e.key,i.target.value)}
                >
                    ${(e.options??[]).map(([i,o])=>n`<option value=${i} ?selected=${t===i}>${o}</option>`)}
                </select>
                ${r}</label
            >`:n`<label class="field"
            >${e.label}
            <input
                name=${e.key}
                type=${e.kind==="number"?"number":"text"}
                inputmode=${e.kind==="number"?"numeric":"text"}
                min=${e.min??l}
                max=${e.max??l}
                ?required=${e.required===!0}
                .value=${typeof t=="string"?t:""}
                @input=${i=>this.set(e.key,i.target.value)}
            />
            ${r}</label
        >`}render(){let e=this.options;return n`<dialog
            aria-labelledby="t"
            @cancel=${t=>{t.preventDefault(),this.finish(null,!0)}}
        >
            ${e?n`<form
                          method="dialog"
                          @submit=${t=>{t.preventDefault(),this.submit()}}
                      >
                          <h2 id="t">${e.title}</h2>
                          <p>${e.text}</p>
                          ${e.notes?.length?n`<ul class="notes">${e.notes.map(t=>n`<li>${t}</li>`)}</ul>`:l}
                          ${e.fields?n`<div class="fields">${this.fields().map(t=>this.renderField(t))}</div>`:l}
                          ${this.problem?n`<p class="problem error-box" role="alert">${this.problem}</p>`:l}
                          <div class="actions">
                              <button type="button" class="btn secondary" @click=${()=>this.finish(null,!0)}>${e.cancel}</button>
                              <button type="submit" class="btn ${e.danger?"danger":""}">${e.confirm}</button>
                          </div>
                      </form>`:l}
        </dialog>`}};f2.properties={options:{attribute:!1},values:{attribute:!1},problem:{attribute:!1}},f2.styles=[x,v`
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
        `];var b2=class extends D{constructor(){super(...arguments);this.devices=void 0;this.selected=new Set;this.disabled=!1;this.search=""}visible(){let e=this.search.trim().toLowerCase();return(this.devices??[]).filter(t=>t.type!=="Coordinator").filter(t=>!e||[t.name,t.ieee,t.model,t.vendor,t.description].some(r=>r?.toLowerCase().includes(e))).sort((t,r)=>(t.name??t.ieee).localeCompare(r.name??r.ieee))}emit(e){this.dispatchEvent(new CustomEvent("selection-changed",{detail:e,bubbles:!0,composed:!0}))}toggle(e,t){let r=new Set(this.selected);t?r.add(e):r.delete(e),this.emit(r)}setAll(e,t){let r=new Set(this.selected);for(let i of e)t?r.add(i.ieee):r.delete(i.ieee);this.emit(r)}render(){let e=this.i18n;if(!e)return n``;if(this.devices===void 0)return n`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;let t=this.visible(),r=this.devices.filter(i=>i.type!=="Coordinator").length;return n`<div class="toolbar">
                <input
                    class="search"
                    type="search"
                    aria-label=${e.t("picker.search")}
                    placeholder=${e.t("picker.search")}
                    .value=${this.search}
                    @input=${i=>{this.search=i.target.value}}
                />
                <button class="btn secondary" type="button" ?disabled=${this.disabled||t.length===0} @click=${()=>this.setAll(t,!0)}>
                    ${e.t("picker.all")}
                </button>
                <button class="btn secondary" type="button" ?disabled=${this.disabled||t.length===0} @click=${()=>this.setAll(t,!1)}>
                    ${e.t("picker.none")}
                </button>
                <span class="muted small" role="status">${e.t("picker.count",{selected:e.number(this.selected.size),total:e.number(r)})}</span>
            </div>
            ${t.length===0?n`<p class="muted">${e.t("picker.empty")}</p>`:l}
            ${t.length?n`<ul>
                          ${t.map(i=>n`<li>
                                  <label class="check"
                                      ><input
                                          type="checkbox"
                                          .checked=${this.selected.has(i.ieee)}
                                          ?disabled=${this.disabled}
                                          @change=${o=>this.toggle(i.ieee,o.target.checked)}
                                      /><span
                                          >${i.name??i.ieee} <span class="muted small"
                                              >${[i.model,i.type?e.t(`device.type.${i.type}`):null].filter(Boolean).join(" · ")}</span
                                          ></span
                                      ></label
                                  >
                              </li>`)}
                      </ul>`:l}`}};b2.properties={i18n:{attribute:!1},devices:{attribute:!1},selected:{attribute:!1},disabled:{type:Boolean},search:{state:!0}},b2.styles=[x,v`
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
        `];var f3=Array.from({length:16},(a,C)=>11+C),i1={top:34,right:8,bottom:52,left:44},Q8=0,Z2=class extends D{constructor(){super(...arguments);this.series=[];this.channel=null;this.wifi=[];this.label="";this.height=260;this.compact=!1;this.width=0;this.observer=null;this.uid=`azd-energy-${Q8++}`}connectedCallback(){super.connectedCallback(),typeof ResizeObserver<"u"?(this.observer=new ResizeObserver(e=>{let t=Math.round(e[0]?.contentRect.width??0);t>0&&Math.abs(t-this.width)>1&&requestAnimationFrame(()=>this.width=t)}),this.observer.observe(this)):this.width=600}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null}shouldUpdate(e){return!!this.i18n&&super.shouldUpdate(e)}render(){let{i18n:e}=this;if(this.width===0)return n`<div class="pending"></div>`;let t=Math.max(240,this.width),r=this.height,i=t-i1.left-i1.right,o=r-i1.top-i1.bottom,H=i/f3.length,V=Math.max(1,this.series.length),s=Math.max(2,H*.72/V),L=A=>i1.top+o-Math.min(100,Math.max(0,A))/100*o,d=A=>i1.left+(A-11)*H,c=!this.compact&&s>=14,M=[];for(let A of f3){let g=A===this.channel;this.series.forEach((w,b)=>{let F=w.values[String(A)],S=d(A)+(H-s*V)/2+b*s;if(F==null){b===0&&M.push(y`<text x=${d(A)+H/2} y=${i1.top+o-4} text-anchor="middle"
                            >–</text>`);return}let Q=L(F);M.push(y`<rect class="s${b} ${g&&b===0?"own":""}" x=${S} y=${Q}
                    width=${s-1} height=${i1.top+o-Q} rx="2"></rect>`),g&&b===0&&M.push(y`<rect class="frame" x=${S-1} y=${Q-1} width=${s+1}
                        height=${i1.top+o-Q+1} rx="2"></rect>`),c&&M.push(y`<text class="value" x=${S+s/2} y=${Q-3} text-anchor="middle"
                        >${Math.round(F)}</text>`)}),g&&M.push(y`<text class="own" x=${d(A)+H/2} y=${i1.top-20} text-anchor="middle"
                    >${e.t("radio.chart.own_short")}</text>`)}let p=[0,25,50,75,100],m=i1.top+o,u=m+26;return n`<svg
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
                    ${p.map(A=>y`<line x1=${i1.left} x2=${t-i1.right} y1=${L(A)} y2=${L(A)}></line>
                            <text x=${i1.left-6} y=${L(A)+4} text-anchor="end">${A} %</text>`)}
                </g>
                ${M}
                ${f3.map(A=>y`<text class=${A===this.channel?"own":""} x=${d(A)+H/2} y=${m+16}
                        text-anchor="middle">${H>=16||A%5===0||A===this.channel?A:""}</text>`)}
                ${this.wifi.length?y`<g class="wifi">
                              <text x=${i1.left-6} y=${u+12} text-anchor="end">${e.t("radio.chart.wifi_short")}</text>
                              ${this.wifi.map(A=>{let g=Math.min(...A.channels),w=Math.max(...A.channels),b=d(g)+2,F=d(w)+H-2-b;return y`<rect x=${b} y=${u} width=${F} height="16" rx="3" fill=${`url(#${this.uid}-hatch)`}></rect>
                                      <text x=${b+F/2} y=${u+12} text-anchor="middle"
                                          >${e.t("radio.chart.wifi_channel",{n:A.wifi})}</text>`})}
                          </g>`:l}
            </svg>
            <div class="legend">
                ${this.channel!==null?n`<span><i class="swatch own"></i>${e.t("radio.chart.own",{channel:this.channel})}</span>`:l}
                ${this.series.map((A,g)=>n`<span><i class="swatch s${g}"></i>${A.label}</span>`)}
                ${this.wifi.length?n`<span><i class="swatch wifi"></i>${e.t("radio.chart.wifi")}</span>`:l}
            </div>
            ${this.compact?l:this.renderTable()}`}renderTable(){let{i18n:e}=this,t=r=>r==null?e.t("radio.not_measured"):e.withUnit(r,"unit.percent");return n`<details>
            <summary>${e.t("radio.chart.table")}</summary>
            <table>
                <thead>
                    <tr>
                        <th scope="col">${e.t("radio.channel")}</th>
                        ${this.series.map(r=>n`<th scope="col">${r.label}</th>`)}
                    </tr>
                </thead>
                <tbody>
                    ${f3.map(r=>n`<tr>
                            <th scope="row">${r}${r===this.channel?` (${e.t("radio.chart.own_short")})`:""}</th>
                            ${this.series.map(i=>n`<td>${t(i.values[String(r)])}</td>`)}
                        </tr>`)}
                </tbody>
            </table>
        </details>`}};Z2.properties={series:{attribute:!1},channel:{attribute:!1},wifi:{attribute:!1},i18n:{attribute:!1},label:{type:String},height:{type:Number},compact:{type:Boolean},width:{state:!0}},Z2.styles=v`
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
    `;var O4=(a,C)=>a<C?-1:a>C?1:0;function b3(a){return a.role==="router"||a.role==="coordinator"}function N0(a){return a.kind==="observed"?1:a.kind!=="possible"?20:a.measured?a.weak?4:1.6-Math.min(255,a.lqi??0)/1e3:3}function q0(a,C){let e=new Set(a.filter(b3).map(H=>H.ieee)),t=new Map,r=(H,V,s)=>{if(!(H===V||!e.has(H)||!e.has(V)))for(let[L,d]of[[H,V],[V,H]]){let c=t.get(L)??new Map;c.set(d,Math.min(s,c.get(d)??Number.POSITIVE_INFINITY)),t.set(L,c)}};for(let H of C)r(H.a,H.b,N0(H));for(let H of a){let V=H.path?.nodes[1];H.role==="router"&&V&&H.path?.gap?.after!==H.ieee&&r(H.ieee,V,.4)}let i=new Map,o=a.find(H=>H.role==="coordinator")?.ieee;return o&&G8(o,t,i),i}function G8(a,C,e){let t=new Map([[a,0]]),r=new Set([a]),i=new Set;for(;r.size;){let o="";for(let H of r){let V=(t.get(H)??0)-(t.get(o)??Number.POSITIVE_INFINITY);(o===""||V<0||V===0&&H<o)&&(o=H)}r.delete(o),i.add(o);for(let[H,V]of C.get(o)??[]){if(i.has(H))continue;let s=(t.get(o)??0)+V,L=t.get(H)??Number.POSITIVE_INFINITY;(s<L||s===L&&o<(e.get(H)??""))&&(t.set(H,s),e.set(H,o),r.add(H))}}}function U8(a,C){let e=new Map(a.map(o=>[o.ieee,o])),t=a.find(o=>o.role==="coordinator")?.ieee,r=new Map;for(let o of a){if(b3(o))continue;let H=o.parent?.value,V=H==="coordinator"?t:H;V&&e.has(V)&&r.set(o.ieee,V)}let i=new Map;for(let o of C)for(let[H,V]of[[o.a,o.b],[o.b,o.a]]){let s=e.get(H),L=e.get(V);if(!s||!L||b3(s)||!b3(L)||s.parent?.value)continue;let d=N0(o);d<(i.get(H)??Number.POSITIVE_INFINITY)&&(i.set(H,d),r.set(H,V))}return r}function Z3(a,C,e={x:0,y:0}){let t=new Map,r=a.find(m=>m.role==="coordinator")?.ieee;if(!r)return t;let i=q0(a,C),o=new Map;for(let[m,u]of[...i].sort((A,g)=>O4(A[0],g[0])))o.set(u,[...o.get(u)??[],m]);let H=new Map;for(let[m,u]of[...U8(a,C)].sort((A,g)=>O4(A[0],g[0])))H.set(u,[...H.get(u)??[],m]);Y8(r,i,o,j8(C,i,r));let V=[[r]];for(let m=V[0];m?.length;m=V.at(-1)){let u=m.flatMap(A=>o.get(A)??[]);if(!u.length)break;V.push(u)}let s=m=>105+Math.min(75,7*(H.get(m)?.length??0)),L=V.map((m,u)=>u*165),d=new Map,c=()=>{for(let m=V.length-1;m>0;m--)for(let u of V[m]??[]){let A=(o.get(u)??[]).reduce((g,w)=>g+(d.get(w)??0),0);d.set(u,Math.max(s(u)/(L[m]??165),A))}return(V[1]??[]).reduce((m,u)=>m+(d.get(u)??0),0)},M=c();if(M>2*Math.PI){let m=M/(2*Math.PI);L.forEach((u,A)=>{L[A]=u*m}),M=c()}t.set(r,e);let p=(m,u,A,g)=>{let w=o.get(m)??[],b=w.reduce((Q,Y)=>Q+(d.get(Y)??0),0);if(!b)return;let F=g===0?A/b:Math.min(1.5,A/b),S=u-b*F/2;for(let Q of w){let Y=(d.get(Q)??0)*F,H5=S+Y/2,f=L[g+1]??165;t.set(Q,{x:e.x+f*Math.cos(H5),y:e.y+f*Math.sin(H5)}),p(Q,H5,Y,g+1),S+=Y}};p(r,-Math.PI/2,2*Math.PI,0);for(let[m,u]of H){let A=t.get(m);A&&K8(u,A,e,m===r,t)}return t}function K8(a,C,e,t,r){let i=Math.atan2(C.y-e.y,C.x-e.x),o=t?14:7;a.forEach((H,V)=>{let s=Math.floor(V/o),L=Math.min(o,a.length-s*o),d=40+s*24,c=t?2*Math.PI/L:Math.min(.5,Math.PI/L),M=i+(V%o-(L-1)/2)*c;r.set(H,{x:C.x+d*Math.cos(M),y:C.y+d*Math.sin(M)})})}function j8(a,C,e){let t=r=>r===e||C.has(r);return a.filter(r=>t(r.a)&&t(r.b)&&C.get(r.a)!==r.b&&C.get(r.b)!==r.a).map(r=>[r.a,r.b,1/N0(r)])}function Y8(a,C,e,t){let r=H=>{let V=[H];for(let s=C.get(H);s;s=C.get(s))V.push(s);return V.reverse()},i=new Map;for(let[H,V,s]of t){let[L,d]=[r(H),r(V)],c=0;for(;c<L.length&&c<d.length&&L[c]===d[c];)c++;let[M,p]=[L[c],d[c]];if(M===void 0||p===void 0)continue;let m=M<p?`${M}|${p}`:`${p}|${M}`;i.set(m,(i.get(m)??0)+s)}let o=(H,V)=>i.get(H<V?`${H}|${V}`:`${V}|${H}`)??0;for(let[H,V]of e)e.set(H,X8(V,o,H===a))}function X8(a,C,e){let t=a.length;if(t<3)return[...a];let r=[...a],i=[r.shift()];for(;r.length;){let V=i.at(-1),s=0;for(let L=1;L<r.length;L++)C(V,r[L])>C(V,r[s])&&(s=L);i.push(...r.splice(s,1))}if(t>40)return i;let o=(V,s)=>{let L=Math.abs(V-s);return e?Math.min(L,t-L):L},H=(V,s,L)=>i.reduce((d,c,M)=>M===V||M===L?d:d+C(s,c)*o(V,M),0);for(let V=0,s=!0;s&&V<20;V++){s=!1;for(let L=0;L<t;L++)for(let d=L+1;d<t;d++){let[c,M]=[i[L],i[d]];H(L,M,d)+H(d,c,L)<H(L,c,d)+H(d,M,L)-1e-9&&(i[L]=M,i[d]=c,s=!0)}}return i}var W0=.001,R4=240,J8=130,j0=600,z4=.62,ee=.81,S2=1,te=700*700,P4={coordinator:-700,router:-600,end_device:0,unknown:0},re=-30,Q0=150,E4={coordinator:16,router:14,end_device:9,unknown:9},B4=115,ie=.7,Ce=.04,ae=.09,oe=.03,D4=150,He=34,ne=.05,Ve=90,se=.02,_5=class{constructor(C,e,t){this.index=new Map;this.alpha=0;this.alphaTarget=0;this.ticks=0;this.unfold=!1;let r=[...C].sort((L,d)=>L.id<d.id?-1:L.id>d.id?1:0),i=r.length;this.decay=1-W0**(1/(i>j0?J8:R4)),this.ids=r.map(L=>L.id),this.x=new Float64Array(i),this.y=new Float64Array(i),this.vx=new Float64Array(i),this.vy=new Float64Array(i),this.fixed=new Uint8Array(i),this.charge=new Float64Array(i),this.radius=new Float64Array(i),this.gravity=new Float64Array(i),this.hub=new Uint8Array(i),r.forEach((L,d)=>{this.index.set(L.id,d),this.x[d]=L.x,this.y[d]=L.y,this.fixed[d]=L.fixed?1:0,this.charge[d]=P4[L.role]??P4.unknown,this.radius[d]=E4[L.role]??E4.unknown,this.hub[d]=U0(L.role)?0:1});let{kept:o,count:H,hubCount:V}=Le(e,this.index,r);this.links=o.map(({a:L,b:d,distance:c,strength:M,hub:p})=>{let m=H[L]??1,u=H[d]??1,A=p?Math.sqrt(Math.min(V[L]??1,V[d]??1)):1;return{a:L,b:d,distance:c,strength:M/A,bias:m/(m+u)}});for(let L=0;L<i;L++)this.gravity[L]=(H[L]??0)===0?ae:this.hub[L]?Ce:0;let s=t??de(this.x,this.y);this.cx=s.x,this.cy=s.y}get size(){return this.ids.length}get running(){return this.alphaTarget>0||this.alpha>=W0}has(C){return this.index.has(C)}position(C){let e=this.index.get(C);return e===void 0?void 0:{x:this.x[e]??0,y:this.y[e]??0}}isFixed(C){let e=this.index.get(C);return e!==void 0&&this.fixed[e]===1}setFixed(C,e){let t=this.index.get(C);t!==void 0&&(this.fixed[t]=e?1:0,this.vx[t]=0,this.vy[t]=0)}place(C,e,t){let r=this.index.get(C);r!==void 0&&(this.x[r]=e,this.y[r]=t,this.vx[r]=0,this.vy[r]=0)}start(C=1){this.alpha=Math.max(this.alpha,C),this.ticks=0,this.unfold=C>=.9}continueFrom(C){this.alpha=C.alpha,this.ticks=C.ticks,this.unfold=C.unfold}stop(){this.alpha=0,this.alphaTarget=0,this.vx.fill(0),this.vy.fill(0)}settle(C=R4*4){let e=0;for(;this.running&&e<C;)this.tick(),e+=1;return e}tick(){if(!this.running)return;this.alpha+=(this.alphaTarget-this.alpha)*this.decay,this.ticks+=1;let C=this.alpha,e=this.unfold?Math.min(1,ne+this.ticks/Ve):1;this.applyLinks(C),this.applyCharge(C*e),this.applyGravity(C),e>=1&&this.applyCollisions();let t=0,r=this.size;for(let i=0;i<r;i++){if(this.fixed[i]){this.vx[i]=0,this.vy[i]=0;continue}let o=(this.vx[i]??0)*z4,H=(this.vy[i]??0)*z4;this.vx[i]=o,this.vy[i]=H,this.x[i]=(this.x[i]??0)+o,this.y[i]=(this.y[i]??0)+H,t=Math.max(t,Math.abs(o),Math.abs(H))}this.alphaTarget===0&&(this.alpha<W0||this.alpha<.05&&t<se)&&this.stop()}applyLinks(C){let{x:e,y:t,vx:r,vy:i}=this;for(let o of this.links){let{a:H,b:V}=o,s=(e[V]??0)+(r[V]??0)-(e[H]??0)-(r[H]??0),L=(t[V]??0)+(i[V]??0)-(t[H]??0)-(i[H]??0);s===0&&L===0&&(s=F1(H,V),L=F1(V,H));let d=Math.sqrt(s*s+L*L),c=(d-o.distance)/d*C*o.strength;s*=c,L*=c;let M=this.fixed[H]?1:this.fixed[V]?0:o.bias;r[V]=(r[V]??0)-s*M,i[V]=(i[V]??0)-L*M,r[H]=(r[H]??0)+s*(1-M),i[H]=(i[H]??0)+L*(1-M)}}applyGravity(C){let e=this.size;for(let t=0;t<e;t++){if(this.fixed[t])continue;let r=(this.gravity[t]??0)*C;this.vx[t]=(this.vx[t]??0)+(this.cx-(this.x[t]??0))*r,this.vy[t]=(this.vy[t]??0)+(this.cy-(this.y[t]??0))*r}}applyCharge(C){let e=this.size,t=[];for(let i=0;i<e;i++)this.hub[i]&&t.push(i);let r=this.buildTree(t,this.charge);for(let i of t){if(this.fixed[i])continue;let[o,H]=this.pushOn(i,r,this.charge,te);this.vx[i]=(this.vx[i]??0)+o*C,this.vy[i]=(this.vy[i]??0)+H*C}this.applyNearCharge(C)}applyNearCharge(C){let e=Q0*Q0,t=re*C,r=Q0,i=F4(this.x,this.y,r);for(let o=0;o<this.size;o++){let H=Math.floor((this.x[o]??0)/r),V=Math.floor((this.y[o]??0)/r);for(let s=-1;s<=1;s++)for(let L=-1;L<=1;L++){let d=i.get(K0(H+s,V+L));if(d)for(let c of d)c>o&&this.nearChargePair(o,c,t,e)}}}nearChargePair(C,e,t,r){if(this.fixed[C]&&this.fixed[e])return;let i=this.x[C]??0,o=this.y[C]??0,H=(this.x[e]??0)-i,V=(this.y[e]??0)-o;H===0&&V===0&&(H=F1(C,e),V=F1(e,C));let s=H*H+V*V;if(s>=r)return;s<S2&&(s=Math.sqrt(S2*s));let L=H*t/s,d=V*t/s;this.fixed[C]||(this.vx[C]=(this.vx[C]??0)+L,this.vy[C]=(this.vy[C]??0)+d),this.fixed[e]||(this.vx[e]=(this.vx[e]??0)-L,this.vy[e]=(this.vy[e]??0)-d)}pushOn(C,e,t,r){if(!e)return[0,0];let i=this.x[C]??0,o=this.y[C]??0,H=0,V=0,s=[e];for(;s.length;){let L=s.pop();if(L.charge===0)continue;let d=Math.max(L.x0-i,0,i-L.x0-L.size),c=Math.max(L.y0-o,0,o-L.y0-L.size);if(d*d+c*c>=r)continue;let M=L.cx-i,p=L.cy-o,m=M*M+p*p;if(L.children){if(L.size*L.size/ee<m){m<r&&(m<S2&&(m=Math.sqrt(S2*m)),H+=M*L.charge/m,V+=p*L.charge/m);continue}for(let u of L.children)u&&s.push(u);continue}for(let u of L.points){if(u===C||(M=(this.x[u]??0)-i,p=(this.y[u]??0)-o,M===0&&p===0&&(M=F1(C,u),p=F1(u,C)),m=M*M+p*p,m>=r))continue;m<S2&&(m=Math.sqrt(S2*m));let A=t[u]??0;H+=M*A/m,V+=p*A/m}}return[H,V]}buildTree(C,e){if(C.length===0)return null;let t=Number.POSITIVE_INFINITY,r=Number.POSITIVE_INFINITY,i=Number.NEGATIVE_INFINITY,o=Number.NEGATIVE_INFINITY;for(let s of C){let L=this.x[s]??0,d=this.y[s]??0;L<t&&(t=L),d<r&&(r=d),L>i&&(i=L),d>o&&(o=d)}let H=Math.max(i-t,o-r,1)*1.0001,V=G0(t,r,H);for(let s of C)this.insert(V,s,0);return this.accumulate(V,e),V}insert(C,e,t){let r=C,i=t;for(;;){if(!r.children){if(r.points.length===0||i>=32){r.points.push(e);return}let c=r.points[0];if(this.x[c]===this.x[e]&&this.y[c]===this.y[e]){r.points.push(e);return}let M=r.points;r.points=[],r.children=[null,null,null,null];for(let p of M)this.insertChild(r,p,i)}let o=r.size/2,H=(this.x[e]??0)>=r.x0+o?1:0,V=(this.y[e]??0)>=r.y0+o?1:0,s=H+2*V,L=r.children,d=L[s]??null;d||(d=G0(r.x0+H*o,r.y0+V*o,o),L[s]=d),r=d,i+=1}}insertChild(C,e,t){let r=C.size/2,i=(this.x[e]??0)>=C.x0+r?1:0,o=(this.y[e]??0)>=C.y0+r?1:0,H=i+2*o,V=C.children,s=V[H]??null;s||(s=G0(C.x0+i*r,C.y0+o*r,r),V[H]=s),this.insert(s,e,t+1)}accumulate(C,e){let t=0,r=0,i=0,o=0;if(C.children)for(let H of C.children){if(!H)continue;this.accumulate(H,e);let V=Math.abs(H.charge);t+=H.charge,r+=V,i+=H.cx*V,o+=H.cy*V}else for(let H of C.points){let V=e[H]??0,s=Math.abs(V);t+=V,r+=s,i+=(this.x[H]??0)*s,o+=(this.y[H]??0)*s}C.charge=t,C.cx=r?i/r:C.x0+C.size/2,C.cy=r?o/r:C.y0+C.size/2}applyCollisions(){let C=this.size,e=new Float64Array(C),t=new Float64Array(C);for(let o=0;o<C;o++)e[o]=(this.x[o]??0)+(this.vx[o]??0),t[o]=(this.y[o]??0)+(this.vy[o]??0);let r=B4,i=F4(e,t,r);for(let o=0;o<C;o++){let H=Math.floor((e[o]??0)/r),V=Math.floor((t[o]??0)/r);for(let s=-1;s<=1;s++)for(let L=-1;L<=1;L++){let d=i.get(K0(H+s,V+L));if(d)for(let c of d)c>o&&this.collidePair(o,c,e,t)}}}collidePair(C,e,t,r){if(this.fixed[C]&&this.fixed[e])return;let i=this.hub[C]&&this.hub[e]?B4:(this.radius[C]??0)+(this.radius[e]??0),o=(t[C]??0)-(t[e]??0),H=(r[C]??0)-(r[e]??0),V=o*o+H*H;if(V>=i*i)return;V===0&&(o=F1(C,e),H=F1(e,C),V=o*o+H*H);let s=Math.sqrt(V),L=(i-s)/s*ie;o*=L,H*=L;let d=this.radius[C]??1,c=this.radius[e]??1,M=this.fixed[C]?0:this.fixed[e]?1:c*c/(d*d+c*c);this.vx[C]=(this.vx[C]??0)+o*M,this.vy[C]=(this.vy[C]??0)+H*M,this.vx[e]=(this.vx[e]??0)-o*(1-M),this.vy[e]=(this.vy[e]??0)-H*(1-M)}};function F4(a,C,e){let t=new Map;for(let r=0;r<a.length;r++){let i=K0(Math.floor((a[r]??0)/e),Math.floor((C[r]??0)/e)),o=t.get(i);o?o.push(r):t.set(i,[r])}return t}function Le(a,C,e){let t=new Float64Array(e.length),r=new Float64Array(e.length),i=new Set,o=[];for(let H of a){let V=C.get(H.a),s=C.get(H.b);if(V===void 0||s===void 0||V===s)continue;let L=V<s?`${V}|${s}`:`${s}|${V}`;if(i.has(L))continue;i.add(L);let d=!U0(e[V]?.role)&&!U0(e[s]?.role);o.push({a:V,b:s,distance:H.distance,strength:H.strength,hub:d}),t[V]=(t[V]??0)+1,t[s]=(t[s]??0)+1,d&&!H.side&&(r[V]=(r[V]??0)+1,r[s]=(r[s]??0)+1)}return o.sort((H,V)=>H.a-V.a||H.b-V.b),{kept:o,count:t,hubCount:r}}function de(a,C){let e=a.length,t=0,r=0;for(let i=0;i<e;i++)t+=a[i]??0,r+=C[i]??0;return{x:e?t/e:0,y:e?r/e:0}}function U0(a){return a==="end_device"||a==="unknown"}function G0(a,C,e){return{x0:a,y0:C,size:e,children:null,points:[],charge:0,cx:0,cy:0}}function K0(a,C){return(a+1048576)*2097152+(C+1048576)}function F1(a,C){return((a*7919+C*104729)%1e3/1e3-.5)*1e-6||1e-7}function I4(a,C){let e=new Map(a.map(V=>[V.ieee,V.role])),t=a.find(V=>V.role==="coordinator")?.ieee,r=q0(a,C),i=Z3(a,C),o=new Map,H=(V,s,L)=>{if(V===s||!e.has(V)||!e.has(s)||L<=0)return;let d=V<s?`${V}|${s}`:`${s}|${V}`,c=e.get(V)==="end_device"||e.get(s)==="end_device",M=o.get(d);if(!(M&&M.strength>=L))if(c)o.set(d,{a:V,b:s,distance:He,strength:L});else if(r.get(V)===s||r.get(s)===V){let[p,m]=[i.get(V),i.get(s)],u=p&&m?Math.hypot(p.x-m.x,p.y-m.y):D4;o.set(d,{a:V,b:s,distance:u,strength:Math.max(L,.5)})}else o.set(d,{a:V,b:s,distance:D4,strength:L*oe,side:!0})};for(let V of C)H(V.a,V.b,le(V));for(let[V,s]of r)H(V,s,.5);for(let V of a){if(V.role!=="end_device")continue;let s=V.parent?.value,L=s==="coordinator"?t:s;L&&H(V.ieee,L,.9)}return[...o.values()]}function le(a){return a.kind==="observed"?1:a.kind==="possible"?a.measured?a.weak?.5:.7:.4:a.kind==="historical"?.04:.02}function N4(a,C,e){let t=new Map,r=(H,V)=>{let s=t.get(H);s?s.push(V):t.set(H,[V])};for(let H of a)r(H.a,H.b),r(H.b,H.a);let i=new Set([C]),o=[C];for(let H=0;H<e;H++){let V=[];for(let s of o)for(let L of t.get(s)??[])i.has(L)||(i.add(L),V.push(L));o=V}return i}var Y0={role:"",category:"",router:"",signal:"",area:""},Me=.08,ce=6,pe=1.6,me=6.6,ue=15;function q4(a){return Math.min(ce,Math.max(Me,a))}function Ae(a,C){let e=C.trim().toLowerCase();return e?[a.name,a.manufacturer,a.model,a.ieee].some(t=>t?.toLowerCase().includes(e)):!1}function X0(a,C){let e={coordinator:0,router:1,end_device:2,unknown:3};return a.filter(t=>Ae(t,C)).sort((t,r)=>e[t.role]-e[r.role]||(t.name??t.ieee).localeCompare(r.name??r.ieee))}function W4(a,C,e,t){if(C.role&&a.role!==C.role||C.category&&e.get(a.ieee)!==C.category||C.area&&a.area!==C.area||C.router&&!(a.ieee===C.router||a.parent?.value===C.router)&&!a.path?.nodes.includes(C.router))return!1;if(C.signal){let r=t.get(a.ieee)??[];if(C.signal==="weak"&&!r.some(i=>i.weak)||C.signal==="unmeasured"&&!r.some(i=>!i.measured))return!1}return!0}function Q4(a){let C=new Map;for(let e of a)for(let t of[e.a,e.b]){let r=C.get(t);r?r.push(e):C.set(t,[e])}return C}function G4(a){let C=new Map;for(let t of a)C.set(t.kind,(C.get(t.kind)??0)+1);return["observed","possible","historical","unknown"].filter(t=>(C.get(t)??0)>0).map(t=>({kind:t,count:C.get(t)??0}))}function U4(a){let C=0,e=0;for(let t of a)t.weak&&(C+=1),!t.measured&&t.kind==="possible"&&(e+=1);return{weak:C,unmeasured:e}}function K4(a){let C=new Set,e=a?.path;if(!e)return C;for(let t=0;t+1<e.nodes.length;t++){let r=e.nodes[t],i=e.nodes[t+1];e.gap&&e.gap.after===r&&e.gap.before===i||C.add(r<i?`${r}|${i}`:`${i}|${r}`)}return C}function j4(a,C,e,t=40,r=t){if(a.length===0||C<=0||e<=0)return{k:1,x:C/2,y:e/2};let i=Number.POSITIVE_INFINITY,o=Number.POSITIVE_INFINITY,H=Number.NEGATIVE_INFINITY,V=Number.NEGATIVE_INFINITY;for(let c of a)i=Math.min(i,c.x),o=Math.min(o,c.y),H=Math.max(H,c.x),V=Math.max(V,c.y);let s=Math.max(1,H-i),L=Math.max(1,V-o),d=q4(Math.min((C-2*r)/s,(e-2*t)/L,2));return{k:d,x:C/2-(i+H)/2*d,y:e/2-(o+V)/2*d}}function J0(a,C,e,t=1.2){return{k:t,x:C/2-a.x*t,y:e/2-a.y*t}}function S3(a,C,e,t){let r=q4(a.k*C),i=r/a.k;return{k:r,x:e-(e-a.x)*i,y:t-(t-a.y)*i}}function Y4(a,C,e,t){let r=L=>L.ieee===e?0:t.has(L.ieee)?1:L.role==="coordinator"?2:L.role==="router"?3:4,i=a.filter(L=>L.role!=="end_device"||L.ieee===e||t.has(L.ieee)||C.k>=pe).sort((L,d)=>r(L)-r(d)||L.ieee.localeCompare(d.ieee)),o=[],H=64,V=new Map,s=new Set;for(let L of i){let c=e7(L).length*me,M=L.x*C.k+C.x-c/2,p=L.y*C.k+C.y+12,m=[M,p,M+c,p+ue],u=[];for(let g=Math.floor(m[0]/H);g<=Math.floor(m[2]/H);g++)for(let w=Math.floor(m[1]/H);w<=Math.floor(m[3]/H);w++)u.push(`${g},${w}`);if(!(u.some(g=>(V.get(g)??[]).some(w=>{let b=o[w];return m[0]<b[2]&&m[2]>b[0]&&m[1]<b[3]&&m[3]>b[1]}))&&r(L)>1)){o.push(m);for(let g of u){let w=V.get(g);w?w.push(o.length-1):V.set(g,[o.length-1])}s.add(L.ieee)}}return s}function e7(a){let C=a.name??a.ieee;return C.length>28?`${C.slice(0,27)}…`:C}function t7(a,C){let e=a?.next_scan_at;return e?Math.max(0,e-C):0}function X4(a){return[...new Set(a.map(C=>C.area).filter(C=>!!C))].sort((C,e)=>C.localeCompare(e))}var ve=600,he=4,ge=14,xe=40,fe=1e3/60,be=2,y3=.3,Ze=.5,Se=.3,y2=class extends D{constructor(){super(...arguments);this.nodes=[];this.edges=[];this.selected=null;this.highlight=new Set;this.dimmed=null;this.excluded=null;this.hits=new Set;this.badges=new Map;this.movable=!1;this.label="";this.describeNode=e=>e.name??e.ieee;this.describeEdge=null;this.focusId=null;this.transform={k:1,x:0,y:0};this.width=0;this.height=0;this.fitted=!1;this.observer=null;this.pointers=new Map;this.drag=null;this.pinch=null;this.heldFrom=new Map;this.main=null;this.view=null;this.links=[];this.sideLinks=new Set;this.consumed=new Map;this.restless=new Set;this.held=null;this.dropped=new Set;this.frame=null;this.timer=null;this.painted=null;this.heldWasFixed=!1;this.viewLinks=[];this.excludedKey="";this.lastStep=0;this.autoFit=!1}connectedCallback(){super.connectedCallback(),this.observer=new ResizeObserver(()=>this.measure()),this.observer.observe(this)}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null,this.pointers.clear(),this.drag=null,this.held&&this.release(!0),this.stopLoop()}measure(){let e=this.getBoundingClientRect();this.width=e.width,this.height=e.height,!this.fitted&&this.width>0&&this.height>0&&this.nodes.length>0&&this.autoFitNow()}willUpdate(e){(e.has("nodes")||e.has("edges"))&&this.syncMain();let t=this.excluded?.size?[...this.excluded].sort().join(","):"",r=t!==this.excludedKey;this.excludedKey=t,(r||e.has("nodes")||e.has("edges"))&&this.syncView(r)}updated(e){e.has("nodes")&&!this.fitted&&this.width>0&&this.height>0&&this.nodes.length>0&&this.autoFitNow(),(e.has("excluded")||e.has("nodes")||e.has("edges"))&&this.paint(null),(this.main?.running||this.view?.running)&&this.startLoop()}get settling(){return!!(this.main?.running||this.view?.running)}syncMain(){let e=this.main;this.links=I4(this.nodes,this.edges),this.sideLinks=new Set(this.links.filter(d=>d.side).map(d=>`${d.a}|${d.b}`));let t=new Set(this.nodes.map(d=>d.ieee));for(let d of[...this.consumed.keys()])t.has(d)||this.consumed.delete(d);let r=[],i=!1,o=!1,H=!1;for(let d of this.nodes){let c=`${d.x},${d.y},${d.pinned},${d.settled},${d.zone}`,M=this.consumed.get(d.ieee)===c&&!!e?.has(d.ieee);this.consumed.set(d.ieee,c);let p=M&&e?.position(d.ieee)||{x:d.x,y:d.y};d.pinned?this.dropped.delete(d.ieee):H||=(M||d.settled)&&d.zone==="map";let m;d.ieee===this.held||this.dropped.has(d.ieee)||d.pinned||d.zone!=="map"?m=!0:M?m=!(e?.running&&!e.isFixed(d.ieee)):m=d.settled,m||(i=!0,o||=!M,this.restless.add(d.ieee)),r.push({id:d.ieee,role:d.role,x:p.x,y:p.y,fixed:m})}let V=r.find(d=>d.role==="coordinator"),s=o&&!H&&V!==void 0;if(s){let d=Z3(this.nodes,this.edges,{x:V.x,y:V.y});for(let c of r){let M=d.get(c.id);M&&!c.fixed&&([c.x,c.y]=[M.x,M.y])}}let L=new _5(r,this.links,this.centre());i&&(s?L.start(Se):o||!e?.running?L.start(1):L.continueFrom(e),this.held&&(L.alphaTarget=y3)),this.main=L}syncView(e){let t=this.excluded;if(!t||t.size===0){this.view=null;return}let r=this.main;if(!r)return;let i=this.view,o=this.nodes.filter(L=>!t.has(L.ieee)),H=L=>L.ieee===this.held||this.dropped.has(L.ieee)||L.pinned||L.zone!=="map";if(!e&&i&&i.size===o.length&&o.every(L=>i.has(L.ieee))){for(let L of o)H(L)&&!i.isFixed(L.ieee)&&i.setFixed(L.ieee,!0);return}let V=o.map(L=>{let d=!e&&i?.position(L.ieee)||r.position(L.ieee)||{x:L.x,y:L.y};return{id:L.ieee,role:L.role,x:d.x,y:d.y,fixed:H(L)}}),s=new Set(o.map(L=>L.ieee));this.viewLinks=this.links.filter(L=>s.has(L.a)&&s.has(L.b)),this.view=new _5(V,this.viewLinks,this.centre()),e||!i?.running?this.view.start(Ze):this.view.continueFrom(i)}centre(){let e=this.nodes.find(t=>t.role==="coordinator");return e?this.main?.position(e.ieee)??{x:e.x,y:e.y}:void 0}reducedMotion(){return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1}startLoop(){this.frame!==null||this.timer!==null||!this.isConnected||(this.toggleAttribute("data-settling",!0),this.frame=requestAnimationFrame(()=>this.step()))}stopLoop(){this.frame!==null&&cancelAnimationFrame(this.frame),this.timer!==null&&clearTimeout(this.timer),this.frame=null,this.timer=null,this.toggleAttribute("data-settling",!1)}step(){this.frame=null,this.timer=null;let e=performance.now(),t=this.lastStep?Math.min(6,Math.max(1,(e-this.lastStep)/fe)):1;this.lastStep=e;let r=this.runLayouts(t);this.main&&!this.main.running&&this.restless.size&&this.rest();let i=!!(this.main?.running||this.view?.running),o=this.autoFit?this.fitTarget(!1)??this.transform:this.transform;if(i&&r||this.paint(o),i){r?this.timer=setTimeout(()=>this.step(),0):this.frame=requestAnimationFrame(()=>this.step());return}this.settled(o)}runLayouts(e){let t=this.reducedMotion(),r=!1;for(let i of[this.main,this.view]){if(!i?.running||t&&i.alphaTarget>0)continue;let o=(t||i.size>j0)&&i.alphaTarget===0;r||=o;let H=performance.now(),V=o?xe:Math.min(50,ge*e),s=o?Number.POSITIVE_INFINITY:Math.ceil(he*e),L=0;do i.tick(),L+=1;while(i.running&&L<s&&performance.now()-H<V)}return r}settled(e){e!==this.transform&&(this.transform=e),this.painted=null,this.autoFit=!1,this.lastStep=0,this.requestUpdate(),this.toggleAttribute("data-settling",!1)}paint(e){let t=this.renderRoot,r=t.querySelector("g.viewport");if(!r)return;e&&(r.setAttribute("transform",`translate(${e.x} ${e.y}) scale(${e.k})`),this.painted=e===this.transform?null:e);let i=V=>V?this.active()?.position(V)??null:null,o=(V,s,L)=>{V.getAttribute(s)!==L&&V.setAttribute(s,L)};for(let V of t.querySelectorAll("g.node")){let s=i(V.dataset.ieee??null);s&&o(V,"transform",`translate(${s.x} ${s.y})`)}for(let V of t.querySelectorAll("line[data-a]")){let s=i(V.getAttribute("data-a")),L=i(V.getAttribute("data-b"));!s||!L||(o(V,"x1",String(s.x)),o(V,"y1",String(s.y)),o(V,"x2",String(L.x)),o(V,"y2",String(L.y)))}let H=e??this.painted??this.transform;for(let V of t.querySelectorAll("g.labels text")){let s=i(V.getAttribute("data-ieee"));s&&(o(V,"x",String(s.x*H.k+H.x)),o(V,"y",String(s.y*H.k+H.y+24)))}}rest(){let e=this.main;if(!e)return;let t=[];for(let r of[...this.restless].sort()){let i=e.position(r);if(!i||e.isFixed(r))continue;let o=Math.round(i.x*10)/10,H=Math.round(i.y*10)/10;e.place(r,o,H),e.setFixed(r,!0),t.push({ieee:r,x:o,y:H})}this.restless.clear(),t.length&&this.emit("layout-settle",{positions:t})}active(){return this.view??this.main}shown(){let e=this.excluded;return e?.size?this.nodes.filter(t=>!e.has(t.ieee)):this.nodes}autoFitNow(){this.fitNow(!1),this.autoFit=!0}follow(){this.autoFitNow()}takeOver(){this.painted&&(this.transform=this.painted),this.painted=null,this.autoFit=!1}fit(e=!1){this.takeOver(),this.fitNow(e)}fitNow(e){let t=this.fitTarget(e);t&&(this.fitted=!0,this.transform=t)}fitTarget(e){if(this.width<=0||this.height<=0)return null;let t=this.shown();if(!e&&this.width<ve){let r=t.find(i=>i.ieee===this.selected)??t.find(i=>i.role==="coordinator");if(r)return J0(this.pos(r),this.width,this.height)}return j4(t.map(r=>this.pos(r)),this.width,this.height,40,Math.min(90,this.width/6))}reveal(e){let t=this.nodes.find(H=>H.ieee===e);if(!t||this.width<=0)return;this.takeOver();let r=this.pos(t),i=r.x*this.transform.k+this.transform.x,o=r.y*this.transform.k+this.transform.y;i>40&&i<this.width-40&&o>40&&o<this.height-40||(this.transform=J0(r,this.width,this.height,this.transform.k))}zoom(e){this.takeOver(),this.transform=S3(this.transform,e,this.width/2,this.height/2)}pos(e){return this.active()?.position(e.ieee)??this.main?.position(e.ieee)??{x:e.x,y:e.y}}local(e){let t=this.getBoundingClientRect();return{x:e.clientX-t.left,y:e.clientY-t.top}}onPointerDown(e){if(typeof e.pointerId!="number"||!Number.isFinite(e.pointerId)||e.button!==void 0&&e.button>0)return;let t=this.local(e);this.pointers.set(e.pointerId,t),this.takeOver();try{e.currentTarget?.setPointerCapture?.(e.pointerId)}catch{}if(this.pointers.size===2){let[V,s]=[...this.pointers.values()];this.pinch={distance:Math.hypot(V.x-s.x,V.y-s.y)||1,k:this.transform.k},this.held&&this.release(!0),this.drag=null;return}let i=e.target?.closest?.("g.node")?.dataset.ieee??null,o=i?this.nodes.find(V=>V.ieee===i):void 0,H=o?this.pos(o):{x:0,y:0};this.drag={pointer:e.pointerId,ieee:i,startX:t.x,startY:t.y,panX:this.transform.x,panY:this.transform.y,nodeX:H.x,nodeY:H.y,moved:!1}}onPointerMove(e){if(!this.pointers.has(e.pointerId))return;let t=this.local(e);if(this.pointers.set(e.pointerId,t),this.pinch&&this.pointers.size>=2){let[H,V]=[...this.pointers.values()],s=Math.hypot(H.x-V.x,H.y-V.y)||1,L=this.pinch.k*(s/this.pinch.distance)/this.transform.k;this.transform=S3(this.transform,L,(H.x+V.x)/2,(H.y+V.y)/2);return}let r=this.drag;if(!r||r.pointer!==e.pointerId)return;let i=t.x-r.startX,o=t.y-r.startY;if(!(!r.moved&&Math.hypot(i,o)<4))if(!r.moved&&r.ieee&&this.movable&&this.hold(r.ieee),r.moved=!0,r.ieee&&this.movable){let H=Math.round((r.nodeX+i/this.transform.k)*10)/10,V=Math.round((r.nodeY+o/this.transform.k)*10)/10;this.main?.place(r.ieee,H,V),this.view?.place(r.ieee,H,V),this.frame===null&&this.requestUpdate()}else r.ieee=null,this.transform={...this.transform,x:r.panX+i,y:r.panY+o}}hold(e){this.held=e,this.heldFrom.clear();for(let i of[this.main,this.view]){let o=i?.has(e)?i.position(e):void 0;i&&o&&this.heldFrom.set(i,{x:o.x,y:o.y})}this.heldWasFixed=this.active()?.isFixed(e)??!0,this.main?.setFixed(e,!0),this.view?.setFixed(e,!0);let t=this.view??this.main;if(!t)return;let r=new Set(this.nodes.filter(i=>i.pinned||i.zone!=="map").map(i=>i.ieee));for(let i of this.dropped)r.add(i);for(let i of N4(this.view?this.viewLinks:this.links,e,be))i===e||r.has(i)||!t.has(i)||(t.setFixed(i,!1),t===this.main&&this.restless.add(i));t.alphaTarget=y3,t.start(y3),this.startLoop()}release(e){let t=this.held;this.held=null;for(let r of[this.main,this.view])if(r&&(r.alphaTarget=0,e&&t&&r.has(t))){let i=this.nodes.find(H=>H.ieee===t),o=this.heldFrom.get(r)??i;o&&r.place(t,o.x,o.y),!this.heldWasFixed&&!this.dropped.has(t)&&r.setFixed(t,!1)}this.heldFrom.clear(),(this.main?.running||this.view?.running)&&this.startLoop()}onPointerUp(e){if(!this.pointers.delete(e.pointerId))return;this.pointers.size<2&&(this.pinch=null);let t=this.drag;if(!(!t||t.pointer!==e.pointerId)){if(this.drag=null,!t.moved){this.emit("node-select",{ieee:t.ieee});return}if(t.ieee&&this.held===t.ieee){let r=this.main?.position(t.ieee);this.release(!1),this.dropped.add(t.ieee),r&&this.emit("node-move",{ieee:t.ieee,x:r.x,y:r.y})}else this.held&&this.release(!0)}}onPointerCancel(e){this.pointers.delete(e.pointerId),this.pointers.size<2&&(this.pinch=null);let t=this.drag;!t||t.pointer!==e.pointerId||(this.drag=null,t.ieee&&this.held===t.ieee&&this.release(!0))}revert(e){this.dropped.delete(e);let t=this.nodes.find(r=>r.ieee===e);if(t){for(let r of[this.main,this.view])r?.has(e)&&(r.place(e,t.x,t.y),!t.pinned&&!t.settled&&r.setFixed(e,!1),r.start(y3));this.requestUpdate(),this.startLoop()}}onKeyDown(e){let r=e.target?.closest?.("g.node")?.getAttribute("data-ieee");if(!r)return;if(e.key==="Enter"||e.key===" "){e.preventDefault(),this.emit("node-select",{ieee:r});return}let i={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key],o=this.shown();if(!i||o.length===0)return;e.preventDefault();let H=o.findIndex(s=>s.ieee===r),V=o[(H+i+o.length)%o.length];V&&(this.focusId=V.ieee,this.reveal(V.ieee),this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelector(`g.node[data-ieee="${V.ieee}"]`)?.focus()}))}onWheel(e){e.preventDefault(),this.takeOver();let t=this.local(e),r=Math.exp(-e.deltaY*(e.deltaMode===1?.05:.0015));this.transform=S3(this.transform,r,t.x,t.y)}emit(e,t){this.dispatchEvent(new CustomEvent(e,{detail:t,bubbles:!0,composed:!0}))}shape(e){return e.role==="coordinator"?y`<rect class="shape" x="-12" y="-12" width="24" height="24" rx="4"></rect>`:e.role==="router"?y`<circle class="shape" r="9.5"></circle>`:e.role==="end_device"?y`<rect class="shape" x="-5.5" y="-5.5" width="11" height="11" transform="rotate(45)"></rect>`:y`<polygon class="shape" points="0,-8 7,6 -7,6"></polygon>`}edgeClass(e){let t=["edge",e.kind];return(e.kind==="possible"||e.kind==="observed")&&(!e.measured&&e.kind==="possible"?t.push("unmeasured"):e.weak?t.push("weak"):e.level&&t.push(e.level)),this.sideLinks.has(`${e.a}|${e.b}`)&&t.push("side"),e.faded&&t.push("faded"),this.highlight.has(e.id)?t.push("hl"):this.dimmed&&(this.dimmed.has(e.a)||this.dimmed.has(e.b))&&t.push("dim"),t.join(" ")}renderEdge(e,t){let r=t.get(e.a),i=t.get(e.b);if(!r||!i)return l;let o=this.describeEdge?.(e);return y`<line class=${this.edgeClass(e)} data-id=${e.id} data-a=${e.a} data-b=${e.b} data-kind=${e.kind} x1=${r.x} y1=${r.y} x2=${i.x} y2=${i.y}>${o?y`<title>${o}</title>`:l}</line>`}nodeClass(e){return["node",e.role,e.availability==="offline"?"offline":"",e.unattached?"unattached":"",e.faded?"faded":"",e.ieee===this.selected?"selected":"",this.hits.has(e.ieee)?"hit":"",this.dimmed?.has(e.ieee)&&e.ieee!==this.selected?"dim":""].filter(Boolean).join(" ")}badge(e){let t=this.badges.get(e);return t==="critical"?y`<circle class="badge critical" cx="9" cy="-9" r="5"></circle>`:t==="warning"?y`<polygon class="badge warning" points="9,-15 15,-4 3,-4"></polygon>`:l}renderNode(e,t,r){let i=this.describeNode(e);return y`<g class=${this.nodeClass(e)} data-ieee=${e.ieee} data-role=${e.role} transform=${`translate(${t.x} ${t.y})`}
            role="button" aria-label=${i} aria-pressed=${e.ieee===this.selected?"true":"false"}
            tabindex=${e.ieee===r?"0":"-1"}>
            <title>${i}</title>
            ${this.hits.has(e.ieee)?y`<circle class="ring" r="16"></circle>`:l}
            ${this.shape(e)}
            ${this.badge(e.ieee)}
            ${e.pinned?y`<circle class="pin" cx="-9" cy="-9" r="2.5"></circle>`:l}
        </g>`}render(){let e=this.painted??this.transform,t=this.shown(),r=new Map(t.map(V=>[V.ieee,this.pos(V)])),i=t===this.nodes?this.edges:this.edges.filter(V=>r.has(V.a)&&r.has(V.b)),o=Y4(t.map(V=>({...V,...r.get(V.ieee)})),e,this.selected,this.hits),H=t.find(V=>V.ieee===(this.focusId??this.selected))?.ieee??t.find(V=>V.role==="coordinator")?.ieee??t[0]?.ieee;return n`<svg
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
                    ${h2(i,V=>V.id,V=>this.renderEdge(V,r))}
                </g>
                <g class="nodes">
                    ${h2(t,V=>V.ieee,V=>this.renderNode(V,r.get(V.ieee),H))}
                </g>
            </g>
            <g class="labels">
                ${h2(t.filter(V=>o.has(V.ieee)),V=>V.ieee,V=>{let s=r.get(V.ieee),L=this.dimmed?.has(V.ieee)&&V.ieee!==this.selected;return y`<text class=${L?"dim":""} data-ieee=${V.ieee} text-anchor="middle" x=${s.x*e.k+e.x} y=${s.y*e.k+e.y+24}>${e7(V)}</text>`})}
            </g>
        </svg>`}};y2.properties={nodes:{attribute:!1},edges:{attribute:!1},selected:{attribute:!1},highlight:{attribute:!1},dimmed:{attribute:!1},excluded:{attribute:!1},hits:{attribute:!1},badges:{attribute:!1},movable:{type:Boolean},label:{type:String},describeNode:{attribute:!1},describeEdge:{attribute:!1},transform:{state:!0}},y2.styles=v`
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
        /* Possible links beside the main paths step back, so the groups stand out. */
        line.possible.side:not(.weak) {
            opacity: 0.4;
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
    `;function J4(a){let C=Math.max(a,10)/4,e=10**Math.floor(Math.log10(C)),t=([1,2,2.5,5,10].find(r=>r*e>=C)??10)*e;return{top:Math.ceil(Math.max(a,10)/t)*t,step:t}}function e9(a,C){let e=[],t=[];for(let r of a)r[C]===null?(t.length&&e.push(t),t=[]):t.push(r);return t.length&&e.push(t),e}var r7=class extends E1{constructor(e){super(e);this.previous=new Set;if(e.type!==p1.ATTRIBUTE||e.name!=="style")throw new Error("cssProps can only be used in the style attribute")}render(e){return J}update(e,[t]){let{style:r}=e.element;for(let i of this.previous)i in t||r.removeProperty(i);for(let[i,o]of Object.entries(t))r.setProperty(i,o);return this.previous=new Set(Object.keys(t)),J}},$1=A2(r7);var w3=220,X={top:12,right:12,bottom:28,left:60},i7=[5,10,15,30,60,120,180,360,720,1440,2880,10080].map(a=>a*6e4),C7=864e5,ye=8,we=0,w2=class extends D{constructor(){super(...arguments);this.label="";this.markers=[];this.width=640;this.active=null;this.tableOpen=!1;this.brush=null;this.brushPlot=null;this.observer=null;this.uid=`azd-rtt-${we++}`}connectedCallback(){super.connectedCallback(),typeof ResizeObserver<"u"&&(this.observer=new ResizeObserver(e=>{let t=Math.round(e[0]?.contentRect.width??0);t>0&&Math.abs(t-this.width)>1&&(this.width=t)}),this.observer.observe(this))}disconnectedCallback(){super.disconnectedCallback(),this.observer?.disconnect(),this.observer=null}willUpdate(e){e.has("series")&&this.active!==null&&this.active>=(this.series?.points.length??0)&&(this.active=null)}none(){return n`<span aria-hidden="true">–</span><span class="vh">${this.i18n.t("value.missing")}</span>`}fmtMs(e){return this.i18n.withUnit(e,"unit.ms")}requestedSpan(e){return e.requested_end-e.requested_start}timeFormat(e){return e<=C7?new Intl.DateTimeFormat(this.i18n.language,{hour:"2-digit",minute:"2-digit"}):new Intl.DateTimeFormat(this.i18n.language,{day:"2-digit",month:"2-digit"})}render(){let e=this.series;return!e||!this.i18n?n``:e.points.some(r=>r.state!=="no_data")?n`${this.renderPlot(e)}${this.renderLegend(e)}${this.renderTable(e)}`:n``}renderPlot(e){let{i18n:t}=this,r=Math.max(this.width,240),i=r-X.left-X.right,o=w3-X.top-X.bottom,H=e.end-e.start,V=f=>X.left+(f-e.start)/H*i,s=f=>V((f.start+f.end)/2),L=Math.max(0,...e.points.map(f=>f.p95??0)),d=J4(L),c=f=>X.top+o-f/d.top*o,M=X.top+o,p=[];for(let f=0;f<=d.top+1e-9;f+=d.step)p.push(f);let m=Math.max(2,Math.floor(i/80)),u=i7.find(f=>H/f<=m)??i7[i7.length-1]??C7,A=new Date(e.start).getTimezoneOffset()*6e4,g=[];for(let f=Math.ceil((e.start-A)/u)*u+A;f<=e.end;f+=u)g.push(f);let w=this.timeFormat(this.requestedSpan(e)),b=(f,R1)=>f.map((G1,L2)=>`${L2?"L":"M"}${s(G1).toFixed(1)},${c(G1[R1]).toFixed(1)}`).join(""),F=[];for(let f of["p95","p50"])for(let R1 of e9(e.points,f))if(R1.length===1){let G1=R1[0];F.push(y`<circle class=${f==="p95"?"dot95":"dot50"} cx=${s(G1)} cy=${c(G1[f])} r="3"></circle>`)}else F.push(y`<path class=${f} d=${b(R1,f)}></path>`);let S=[];for(let f of e.points){let R1=V(f.start),G1=Math.max(1,V(f.end)-R1);if(f.state==="not_recorded")S.push(y`<rect x=${R1} y=${X.top} width=${G1} height=${o} fill=${`url(#${this.uid}-hatch)`}></rect>`);else if(f.state==="outage"){let L2=s(f),K5=M-8;S.push(y`<line class="outage" x1=${L2-5} y1=${K5-5} x2=${L2+5} y2=${K5+5}></line><line class="outage" x1=${L2-5} y1=${K5+5} x2=${L2+5} y2=${K5-5}></line>`)}else f.state==="insufficient_data"&&S.push(y`<circle class="few" cx=${s(f)} cy=${M-8} r="3.5"></circle>`)}let Q=this.visibleMarkers(e).map(f=>y`<g data-marker=${f.at}><title>${f.label}</title><line class="marker" x1=${V(f.at)} x2=${V(f.at)} y1=${X.top} y2=${M}></line><path class="marker-flag" d=${`M${V(f.at)},${X.top}l6,-4v8z`}></path></g>`),Y=this.active!==null?e.points[this.active]:void 0,H5=Y?Math.min(Math.max(s(Y)+12,0),r-250):0;return n`<div
            class="plot"
            tabindex="0"
            role="img"
            aria-label=${this.describe(e)}
            @keydown=${f=>this.onKey(f,e)}
            @blur=${()=>this.active=null}
            @pointerleave=${()=>this.active=null}
            @pointermove=${f=>this.onPointer(f,e,i)}
            @pointerdown=${f=>this.onBrushStart(f,e,i)}
            @pointerup=${f=>this.onBrushEnd(f)}
            @pointercancel=${()=>this.brush=null}
            @dblclick=${()=>this.zoomTo(null)}
        >
            <svg width=${r} height=${w3} viewBox=${`0 0 ${r} ${w3}`} aria-hidden="true">
                <defs>
                    <pattern id=${`${this.uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <line class="hatch-line" x1="0" y1="0" x2="0" y2="6"></line>
                    </pattern>
                </defs>
                <g class="grid">
                    ${p.map(f=>y`<line x1=${X.left} x2=${X.left+i} y1=${c(f)} y2=${c(f)}></line>`)}
                </g>
                ${S}
                ${Q}
                ${F}
                <g class="axis">
                    ${p.map(f=>y`<text x=${X.left-6} y=${c(f)+4} text-anchor="end">${this.fmtMs(f)}</text>`)}
                    ${g.map(f=>y`<text x=${V(f)} y=${w3-8} text-anchor="middle">${w.format(new Date(f))}</text>`)}
                </g>
                ${Y?y`<line class="cross" x1=${s(Y)} x2=${s(Y)} y1=${X.top} y2=${M}></line>`:l}
                ${this.brush?y`<rect class="brush" x=${X.left+Math.min(this.brush.from,this.brush.to)} y=${X.top} width=${Math.abs(this.brush.to-this.brush.from)} height=${o}></rect>`:l}
            </svg>
            ${Y?n`<div class="tip" style=${$1({left:`${H5}px`})} aria-hidden="true">${this.tipText(Y,t)}</div>`:l}
        </div>
        <div class="vh" aria-live="polite">${Y?this.tipText(Y,t):""}</div>`}plotX(e,t){let r=e.currentTarget.getBoundingClientRect();return Math.min(Math.max(e.clientX-r.left-X.left,0),t)}onBrushStart(e,t,r){if(e.button!==0||e.pointerType==="touch")return;let i=this.plotX(e,r);this.brushPlot={width:r,start:t.start,end:t.end},this.brush={from:i,to:i},e.currentTarget.setPointerCapture?.(e.pointerId)}onBrushEnd(e){let t=this.brush,r=this.brushPlot;if(this.brush=null,this.brushPlot=null,!t||!r)return;let i=this.plotX(e,r.width),o=Math.min(t.from,i),H=Math.max(t.from,i);if(H-o<ye)return;let V=s=>Math.round(r.start+s/r.width*(r.end-r.start));this.zoomTo({from:V(o),to:V(H)})}zoomTo(e){this.dispatchEvent(new CustomEvent("chart-zoom",{detail:e,bubbles:!0,composed:!0}))}onPointer(e,t,r){this.brush&&(this.brush={...this.brush,to:this.plotX(e,r)});let i=e.currentTarget.getBoundingClientRect(),o=(e.clientX-i.left-X.left)/r;if(o<0||o>1){this.active=null;return}let H=t.start+o*(t.end-t.start),V=t.points.findIndex(s=>s.start<=H&&H<s.end);this.active=V<0?t.points.length-1:V}onKey(e,t){let r=t.points.length-1,i=this.active??r+1,o=null;if(e.key==="ArrowLeft")o=Math.max(0,i-1);else if(e.key==="ArrowRight")o=Math.min(r,this.active===null?r:i+1);else if(e.key==="Home")o=0;else if(e.key==="End")o=r;else if(e.key==="Escape"){this.active=null;return}else return;e.preventDefault(),this.active=o}stateText(e,t){return e.state==="insufficient_data"?t.t("chart.state.insufficient_data",{n:t.number(e.n),min:t.number(this.series?.min_samples??0)}):e.state==="outage"?t.t("chart.state.outage",{count:t.number(e.attempts)}):e.state==="no_data"&&e.attempts>0?t.t("chart.state.no_rtt"):t.t(`chart.state.${e.state}`)}range(e){let t=this.series?this.requestedSpan(this.series):0,r=new Intl.DateTimeFormat(this.i18n.language,{hour:"2-digit",minute:"2-digit"}),i=new Intl.DateTimeFormat(this.i18n.language,{day:"2-digit",month:"2-digit"});return`${t>C7?`${i.format(new Date(e.start))} ${r.format(new Date(e.start))}`:r.format(new Date(e.start))} – ${r.format(new Date(e.end))}`}tipText(e,t){return n`<div>${this.range(e)}</div>
            ${e.state==="ok"?n`<div><strong>${this.fmtMs(e.p95)}</strong> ${t.t("chart.p95")}</div>
                          <div><strong>${this.fmtMs(e.p50)}</strong> ${t.t("chart.median")}</div>
                          <div>${t.t("chart.answers",{n:t.number(e.n)})}</div>`:n`<div><strong>${this.stateText(e,t)}</strong></div>`}
            ${e.unanswered>0&&e.state!=="outage"?n`<div>${t.t("chart.unanswered",{count:t.number(e.unanswered),attempts:t.number(e.attempts)})}</div>`:l}`}visibleMarkers(e){return(this.markers??[]).filter(t=>t.at>=e.start&&t.at<=e.end).sort((t,r)=>t.at-r.at)}describe(e){let{i18n:t}=this,r=e.points.filter(H=>H.state==="outage").length,i=e.points.filter(H=>H.state==="not_recorded").length,o=[this.label];o.push(t.t("chart.describe.marks",{outages:t.number(r),gaps:t.number(i)}));for(let H of this.visibleMarkers(e))o.push(t.t("chart.marker.at",{label:H.label,time:t.dateTime(H.at)}));return o.push(t.t("chart.describe.keys")),o.join(". ")}renderLegend(e){let{i18n:t}=this,r=i=>e.points.some(o=>o.state===i);return n`<div class="legend">
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${y`<line class="p95" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${t.t("chart.p95")}</span
            >
            <span
                ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${y`<line class="p50" x1="0" x2="22" y1="5" y2="5"></line>`}</svg
                >${t.t("chart.median")}</span
            >
            ${r("outage")?n`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${y`<line class="outage" x1="7" y1="1" x2="15" y2="9"></line><line class="outage" x1="7" y1="9" x2="15" y2="1"></line>`}</svg
                          >${t.t("chart.legend.outage")}</span
                      >`:l}
            ${r("insufficient_data")?n`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${y`<circle class="few" cx="11" cy="5" r="3.5"></circle>`}</svg
                          >${t.t("chart.legend.few",{min:t.number(e.min_samples)})}</span
                      >`:l}
            ${r("not_recorded")?n`<span
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">
                              <defs>
                                  <pattern id=${`${this.uid}-key`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                                      ${y`<line class="hatch-line" x1="0" y1="0" x2="0" y2="4"></line>`}
                                  </pattern>
                              </defs>
                              ${y`<rect x="0" y="0" width="22" height="10" fill=${`url(#${this.uid}-key)`}></rect>`}</svg
                          >${t.t("chart.legend.not_recorded")}</span
                      >`:l}
            ${this.visibleMarkers(e).length?n`<span data-legend="marker"
                          ><svg class="key" viewBox="0 0 22 10" aria-hidden="true">${y`<line class="marker" x1="11" x2="11" y1="0" y2="10"></line>`}</svg
                          >${t.t("chart.legend.marker")}</span
                      >`:l}
            <span>${t.t("chart.legend.gap")}</span>
        </div>`}renderTable(e){let{i18n:t}=this,r=e.points.filter(i=>i.state!=="no_data");return n`<details @toggle=${i=>this.tableOpen=i.target.open}>
            <summary>${t.t("chart.table")}</summary>
            ${this.tableOpen?n`<div class="table-scroll" tabindex="0" role="region" aria-label=${t.t("chart.table")}>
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
                                  ${r.map(i=>n`<tr>
                                          <td>${this.range(i)}</td>
                                          <td class="num">${i.p50===null?this.none():this.fmtMs(i.p50)}</td>
                                          <td class="num">${i.p95===null?this.none():this.fmtMs(i.p95)}</td>
                                          <td class="num">${i.state==="not_recorded"?this.none():t.number(i.n)}</td>
                                          <td class="num">${i.state==="not_recorded"?this.none():t.number(i.unanswered)}</td>
                                          <td>${this.stateText(i,t)}</td>
                                      </tr>`)}
                              </tbody>
                          </table>
                      </div>`:l}
        </details>`}};w2.properties={series:{attribute:!1},i18n:{attribute:!1},label:{type:String},markers:{attribute:!1},width:{state:!0},active:{state:!0},tableOpen:{state:!0},brush:{state:!0}},w2.styles=v`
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
        .marker {
            stroke: var(--warning-color, #e65100);
            stroke-width: 2;
            stroke-dasharray: 2 3;
        }
        .marker-flag {
            fill: var(--warning-color, #e65100);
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
    `;var k2=class extends D{constructor(){super(...arguments);this.text="";this.limit=28;this.moreLabel="";this.lessLabel="";this.open=!1}render(){if(this.text.length<=this.limit)return n`${this.text}`;let e=this.open?this.text:`${this.text.slice(0,this.limit)}…`;return n`<span title=${this.text}>${e}</span
            ><button class="link" aria-expanded=${this.open?"true":"false"} @click=${()=>{this.open=!this.open}}>
                ${this.open?this.lessLabel:this.moreLabel}
            </button>${l}`}};k2.properties={text:{type:String},limit:{type:Number},moreLabel:{type:String},lessLabel:{type:String},open:{state:!0}},k2.styles=[x,v`
            :host {
                display: inline;
                overflow-wrap: anywhere;
            }
            button.link {
                margin-left: 4px;
                font-size: 0.85rem;
            }
        `];var t9={enabled:!1};function r9(a){t9.enabled=a}function i9(a,C){return!t9.enabled||typeof customElements>"u"?!1:customElements.get(a)?!0:(customElements.whenDefined(a).then(C),!1)}var $5=class extends D{constructor(){super(...arguments);this.heading="";this.host=!1}connectedCallback(){super.connectedCallback(),this.host=i9("ha-card",()=>{this.host=!0,this.requestUpdate()})}render(){let e=n`<div class="inner" part="inner">
            ${this.heading?n`<h2>${this.heading}</h2>`:l}<slot></slot>
        </div>`;return this.host?n`<ha-card>${e}</ha-card>`:n`<div class="own">${e}</div>`}};$5.properties={heading:{type:String}},$5.styles=v`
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
    `;var T5=class extends D{constructor(){super(...arguments);this.path="";this.host=!1}connectedCallback(){super.connectedCallback(),this.host=i9("ha-svg-icon",()=>{this.host=!0,this.requestUpdate()})}willUpdate(e){this.hasAttribute("aria-hidden")||this.setAttribute("aria-hidden","true"),super.willUpdate(e)}render(){return this.host?n`<ha-svg-icon .path=${this.path}></ha-svg-icon>`:n`<svg viewBox="0 0 24 24" focusable="false">${y`<path d=${this.path}></path>`}</svg>`}};T5.properties={path:{type:String}},T5.styles=v`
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
    `;function C9(){k("azd-card",$5),k("azd-icon",T5)}function k(a,C){customElements.get(a)||customElements.define(a,C)}var I1=A2(class extends E1{constructor(a){if(super(a),a.type!==p1.PROPERTY&&a.type!==p1.ATTRIBUTE&&a.type!==p1.BOOLEAN_ATTRIBUTE)throw Error("The `live` directive is not allowed on child or event bindings");if(!g4(a))throw Error("`live` bindings can only contain a single expression")}render(a){return a}update(a,[C]){if(C===J||C===l)return C;let e=a.element,t=a.name;if(a.type===p1.PROPERTY){if(C===e[t])return J}else if(a.type===p1.BOOLEAN_ATTRIBUTE){if(!!C===e.hasAttribute(t))return J}else if(a.type===p1.ATTRIBUTE&&e.getAttribute(t)===C+"")return J;return p3(a),C}});var a9=["error","warning","info","debug"],_2=class extends h{constructor(){super(...arguments);this.instance=null;this.status=null;this.chosen=null}renderSafe(){let e=this.instance,{i18n:t}=this.ctx;if(!e||E(this.ctx)!=="write"||!e.bridge?.received)return n``;let r=e.bridge.log_level??"";return n`<div class="action-row">
                <label class="field"
                    >${t.t("bridge.log_level")} ${V1(this.ctx,"bridge/log_level")}
                    <select
                        ?disabled=${this.busy}
                        .value=${I1(this.chosen??r)}
                        @change=${i=>this.chosen=O(i)}
                    >
                        ${r?l:n`<option value="">${t.t("value.missing")}</option>`}
                        ${a9.map(i=>n`<option value=${i}>${t.t(`bridge.log_level.${i}`)}</option>`)}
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
                ${w1(this.ctx,"bridge/restart",t.t("bridge.restart"),()=>this.restart(),{disabled:!!this.busy})}
            </div>
            ${M2(this.status)}`}async setLevel(){let e=this.chosen;this.chosen=null,!(!this.instance||!e||!a9.includes(e))&&await this.act("bridge/log_level",{instance_id:this.instance.id,level:e})}async restart(){let e=this.instance;if(!e)return;let{i18n:t}=this.ctx;await U(this.ctx,{title:t.t("bridge.restart_title"),text:t.t("bridge.restart_text",{name:e.name}),confirm:t.t("bridge.restart"),danger:!0})&&await this.act("bridge/restart",{instance_id:e.id})}async act(e,t){await this.whileBusy(()=>o4(this.ctx,e,t,r=>this.status=r))}};_2.properties={...h.properties,instance:{attribute:!1},status:{attribute:!1},chosen:{attribute:!1}},_2.styles=[x,v`
            :host {
                display: block;
            }
            label.field {
                max-width: 260px;
            }
        `];function x1(a){let C=a.store.status.state.data?.instances??[];return a.instanceId?C.filter(e=>e.id===a.instanceId):C}var ke="https://github.com/pascalschmiederer/AZD/blob/main/docs/";function O5(a){return ke+a.t("collector_install.doc_file")}var _e=12e4,$e=new Set(["not_installed","unknown","update_available","modified","unknown_version"]),o9=new Set(["sending","verifying"]),a7=new Set(["update_available","newer_installed","unknown_version"]),$2=class extends h{constructor(){super(...arguments);this.instance=null;this.compact=!1;this.local=null}renderSafe(){let e=this.instance?.collector_install;return!this.instance||!e?n``:(this.watch(this.ctx.store.query("system/info")),this.compact?this.renderCompact(e):this.renderFull(e))}canAct(e){return E(this.ctx)==="write"&&e.blocked===null&&!this.running(e)}running(e){return!!this.busy||e.operation!==null&&o9.has(e.operation.phase)}renderCompact(e){let{i18n:t}=this.ctx,r=e.state==="not_installed"||e.state==="unknown",i=this.canAct(e)&&(r||a7.has(e.state)),o=this.local?this.shown(e):null;return n`${i?w1(this.ctx,"collector/install",r?t.t("collector_install.install"):t.t("collector_install.update",{version:e.bundle?.version??""}),()=>this.install(e),{cls:"btn"}):l}
        ${o?this.renderShown(o):l}`}renderFull(e){let{i18n:t}=this.ctx,r=e.installed,i=r?r.version??t.t("collector_install.version_unknown"):e.extensions_known?t.t("collector_install.not_installed"):t.t("collector_install.unknown");return n`<div class="section">
            <h3>${t.t("collector_install.title")}</h3>
            ${N([[t.t("collector_install.state"),n`<span class="badge">${t.t(`collector_install.state.${e.state}`)}</span>`],[t.t("collector_install.shipped"),e.bundle?e.bundle.version:t.t("collector_install.no_bundle")],[t.t("collector_install.installed"),i],[t.t("collector_install.running"),e.running_version??t.t("collector_install.no_report")],r&&[t.t("collector_install.checksum"),n`${t.t(r.matches_bundle?"collector_install.checksum_equal":"collector_install.checksum_differs")}
                        <span class="hint"><code>${t.t("collector_install.sha",{sha:r.sha256.slice(0,16)})}</code></span>`]])}
            ${e.other_copies.length?n`<p class="hint">
                          ${t.t("collector_install.other_copies",{names:e.other_copies.join(", ")})}
                      </p>`:l}
            ${this.renderBlocked(e)} ${this.renderButtons(e)} ${this.renderOutcome(e)}
        </div>`}renderBlocked(e){let{i18n:t}=this.ctx,r=e.blocked;if(!r||r==="replay"||E(this.ctx)!=="write")return l;let i=`collector_install.blocked.${r}`;return n`<p class="hint" role="note">
            ${t.t(t.has(i)?i:"collector_install.blocked.other",{version:this.instance?.bridge?.version??""})}
            <a href=${O5(t)} target="_blank" rel="noreferrer">${t.t("collector_install.manual")}</a>
        </p>`}renderButtons(e){let{i18n:t}=this.ctx;if(E(this.ctx)!=="write"||e.blocked!==null)return l;let r=this.running(e),i=e.bundle?.version??"",o=l;if($e.has(e.state)||e.state==="current"){let s=e.state==="update_available"||e.state==="unknown"&&e.running_version!==null?t.t("collector_install.update",{version:i}):e.state==="not_installed"||e.state==="unknown"?t.t("collector_install.install"):t.t("collector_install.reinstall",{version:i});o=w1(this.ctx,"collector/install",s,()=>this.install(e),{cls:"btn",disabled:r})}else if(e.state==="newer_installed"){let s=t.t("collector_install.downgrade",{version:i});o=w1(this.ctx,"collector/install",s,()=>this.install(e),{disabled:r})}let V=e.installed!==null||!e.extensions_known&&e.running_version!==null?w1(this.ctx,"collector/remove",t.t("collector_install.remove"),()=>this.uninstall(),{disabled:r}):l;return o===l&&V===l?l:n`<div class="action-row">${o} ${V}</div>`}shown(e){let t=e.operation;if(t&&o9.has(t.phase))return{phase:"running",text:this.phaseText(t),manual:!1};let r=this.local;return r&&(!t||(r.startedAt==null?r.seen===t.started_at:r.startedAt===t.started_at))?r:t?{phase:t.phase==="confirmed"?"confirmed":"error",text:this.phaseText(t),manual:t.phase!=="confirmed"}:null}renderOutcome(e){let t=this.shown(e);return t?this.renderShown(t):l}renderShown(e){return n`<p class="action-status ${e.phase}" role="status" aria-live="polite">
            ${e.text}
            ${e.manual?n`<a href=${O5(this.ctx.i18n)} target="_blank" rel="noreferrer"
                          >${this.ctx.i18n.t("collector_install.manual")}</a
                      >`:l}
        </p>`}phaseText(e){let{i18n:t}=this.ctx,r={version:e.version??"",text:e.error||t.t("action.state.no_text")};if(e.phase==="sending")return t.t("collector_install.phase.sending");if(e.phase==="verifying")return t.t(e.action==="remove"?"collector_install.phase.verifying_remove":"collector_install.phase.verifying",r);if(e.phase==="confirmed")return t.t(e.action==="remove"?"collector_install.phase.removed":"collector_install.phase.confirmed",r);let i=`collector_install.${e.phase}.${e.reason??"other"}`;return t.textOr(i,t.t(`collector_install.${e.phase}.other`,r),r)}async install(e){let t=this.instance,r=e.bundle;if(!t||!r)return;let{i18n:i}=this.ctx,o=e.state==="newer_installed"||e.state==="unknown_version",H=e.state==="unknown_version",V=e.installed?.version??e.running_version,s=[i.t("collector_install.dialog.effect"),i.t("collector_install.dialog.code",{sha:r.sha256.slice(0,16)})];e.state==="modified"&&s.push(i.t("collector_install.dialog.modified_lost")),e.other_copies.length&&s.push(i.t("collector_install.dialog.other_copies",{names:e.other_copies.join(", ")})),s.push(i.t("collector_install.dialog.undo"));let L=e.state!=="not_installed"&&e.state!=="unknown"&&V!==null,d=L?i.t("collector_install.dialog.update_text",{name:t.name,version:r.version,from:V??""}):i.t("collector_install.dialog.install_text",{name:t.name,version:r.version});await P1(this.ctx,{title:i.t(L?"collector_install.dialog.update_title":"collector_install.dialog.install_title"),text:d,notes:s,fields:o?[{key:"downgrade",kind:"checkbox",label:i.t(H?"collector_install.dialog.replace_unknown":"collector_install.dialog.downgrade",{version:r.version,from:V??""})}]:void 0,validate:M=>o&&M.downgrade!==!0?i.t(H?"collector_install.dialog.replace_needed":"collector_install.dialog.downgrade_needed"):null,confirm:L?i.t("collector_install.update_short"):i.t("collector_install.install"),danger:o})&&await this.act("collector/install",{instance_id:t.id,version:r.version,...o?{allow_downgrade:!0}:{}})}async uninstall(){let e=this.instance;if(!e)return;let{i18n:t}=this.ctx;await U(this.ctx,{title:t.t("collector_install.dialog.remove_title"),text:t.t("collector_install.dialog.remove_text",{name:e.name}),notes:[t.t("collector_install.dialog.effect")],confirm:t.t("collector_install.remove"),danger:!0})&&await this.act("collector/remove",{instance_id:e.id})}async act(e,t){if(this.busy)return;let r=this.instance?.collector_install?.operation?.started_at??null;await this.whileBusy(async()=>{this.local={phase:"running",text:this.ctx.i18n.t("collector_install.phase.sending"),manual:!1};try{let i=await this.ctx.platform.client.call(e,t,{timeoutMs:_e}),o=i.phase==="confirmed",H=this.phaseText(i);this.local={phase:o?"confirmed":"error",text:H,manual:!o,startedAt:i.started_at}}catch(i){let o=i instanceof r1&&i.code==="unavailable";this.local={phase:"error",text:T(this.ctx,i),manual:o,seen:r}}}),this.ctx.store.status.refresh()}};$2.properties={...h.properties,instance:{attribute:!1},compact:{type:Boolean},local:{attribute:!1}},$2.styles=[x,v`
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
        `];function R5(a){return a.self_diagnosis}function $(a,C,e){let t=`${C}.${e}`;return a.i18n.textOr(t,e)}function n9(a,C,e){let{i18n:t}=a,r={view:"diagnosis",stop:"coordinator"},i=C.map(R5).filter(s=>s!==void 0),o=i.flatMap(s=>s.incidents),H=i.flatMap(s=>s.flags),V=i.length===0?t.t("coord.stop.unknown"):o.length>0?$(a,"infra.kind",o[0]?.kind??""):H.length>0?t.t("coord.stop.flags",{count:t.number(H.length)}):t.t("coord.stop.ok");return n`<a href=${P(r,a.platform.basePath)} aria-current=${e?"page":"false"} @click=${s=>a1(a,s,r)}>
        <azd-icon .path=${M5}></azd-icon>
        <span>
            <strong>${t.t("diag.stop.coordinator")}</strong>
            <span class="line">${V}</span>
        </span>
    </a>`}var H9=["radio","coordinator_queue","z2m","mqtt","azd","ha"],T2=class extends h{constructor(){super(...arguments);this.problem=""}renderSafe(){let{i18n:e}=this.ctx,t=x1(this.ctx);if(t.length===0)return n`<p class="muted empty">${e.t("devices.no_instances")}</p>`;let r=t.length>1;return n`${t.map(i=>this.renderInstance(i,r))}
            ${this.problem?n`<p class="error-box" role="alert">${this.problem}</p>`:l}`}renderInstance(e,t){let{i18n:r,store:i}=this.ctx,o={instance_id:e.id},H=this.watch(i.query("infrastructure/path",o)),V=this.watch(i.query("coordinator/info",o));return n`
            ${t?n`<h2>${e.name}</h2>`:l}
            ${H.data?.incidents.length?this.renderIncidents(H.data.incidents,e):l}
            <div class="grid">
                <azd-card .heading=${r.t("coord.path.title")} class=${H.stale?"stale":""}>
                    ${H.data?this.renderPath(H.data):this.waiting(H.error?.code)}
                </azd-card>
                <azd-card .heading=${r.t("coord.title")} class=${V.stale?"stale":""}>
                    ${V.data?this.renderInfo(V.data,e):this.waiting(V.error?.code)}
                </azd-card>
                ${V.data?.host_card?this.renderHostCard(V.data.host_card):l}
                ${this.ctx.platform.canWrite?this.renderHealth(e):l}
                <azd-card .heading=${r.t("coord.check.title")}>
                    ${this.renderCheck(e,V.data?.coordinator_check??null)}
                </azd-card>
            </div>
            <azd-firmware-compare .ctx=${this.ctx} .rev=${this.rev} .instance=${e}></azd-firmware-compare>
        `}waiting(e){return Z(this.ctx,e?{code:e}:null,{unknown:null})}ms(e){return e===null?"–":this.ctx.i18n.withUnit(Math.round(e),"unit.ms")}renderIncidents(e,t){let{i18n:r}=this.ctx;return n`<azd-card .heading=${r.t("coord.incidents")}>
            ${e.map(i=>n`<div class="incident" role="status">
                    <strong>${$(this.ctx,"infra.kind",i.kind)}</strong>
                    <div class="muted small">
                        ${r.t("coord.incident.since",{time:r.dateTime(i.since)})} ·
                        ${r.t(`event.certainty.${i.certainty==="suspected"?"suspected":"observed"}`)}
                        ${i.devices.length?n` · ${r.t("coord.incident.devices",{count:r.number(i.devices.length)})}`:l}
                    </div>
                    <div class="small">${$(this.ctx,"infra.kind.help",i.kind)}</div>
                    ${i.devices.length&&i.devices.length<=12?this.renderDevices(t,i.devices):l}
                </div>`)}
            <p class="muted small">${r.t("coord.incidents.help")}</p>
        </azd-card>`}renderDevices(e,t){let r=this.deviceNames(e.id);return n`<div class="small">${t.map((i,o)=>n`${o?", ":""}${z(this.ctx.i18n,r.get(i)??null,i)}`)}</div>`}renderPath(e){let{i18n:t}=this.ctx,r=[...e.segments].sort((i,o)=>H9.indexOf(i.segment)-H9.indexOf(o.segment));return n`
            <p class="muted small">${t.t("coord.path.help",{minutes:t.number(Math.round(e.window_ms/6e4))})}</p>
            <ol class="path">
                ${r.map(i=>this.renderSegment(i))}
            </ol>
            ${e.flags.length?n`<h3>${t.t("coord.flags")}</h3>
                          <ul class="plain">
                              ${e.flags.map(i=>n`<li><strong>${$(this.ctx,"infra.flag",i)}</strong> – ${$(this.ctx,"infra.flag.help",i)}</li>`)}
                          </ul>`:n`<p class="small"><azd-icon class="ok" .path=${A1}></azd-icon> ${t.t("coord.flags.none")}</p>`}
            <p class="muted small">
                ${t.t("coord.flags.values",{z2m:this.ms(e.flag_values.z2m_processing.p95),lag:this.ms(e.flag_values.loop_lag.p99),mqtt:this.ms(e.flag_values.mqtt_transit.p95)})}
            </p>
        `}renderSegment(e){let{i18n:t}=this.ctx,r=e.state==="ok"?n`<azd-icon class="ok" .path=${A1}></azd-icon>`:e.state==="disturbed"?n`<azd-icon class="bad" .path=${l1}></azd-icon>`:n`<azd-icon class="none" .path=${v1}></azd-icon>`,i=e.state==="ok"?t.t("coord.segment.values",{p50:this.ms(e.p50),p95:this.ms(e.p95)}):e.state==="disturbed"?$(this.ctx,"coord.segment.reason",e.reason??""):t.t(`coord.segment.state.${e.state}`);return n`<li data-segment=${e.segment}>
            ${r}
            <span>
                <strong>${t.t(`coord.segment.${e.segment}`)}</strong>
                <span class="small">${i}</span>
                <span class="muted small"> · ${t.t(`coord.provenance.${e.provenance}`)}</span>
            </span>
        </li>`}unknown(e){return e==null||e===""?this.ctx.i18n.t("coord.unknown"):String(e)}renderInfo(e,t){let{i18n:r}=this.ctx,i=e.coordinator,o=e.network,H=c=>c===null?null:`0x${c.toString(16).padStart(4,"0").toUpperCase()}`,V=[i.firmware_release,i.firmware_revision].filter(Boolean).join(" · "),s=e.mode.connection?`${e.mode.adapter??r.t("coord.unknown")} · ${r.t(`coord.connection.${e.mode.connection}`)}`:null,L=e.state.state;return n`
            <p>
                <span class="badge"><span class="dot ${L==="ok"?"ok":L==="unresponsive"?"bad":"unknown"}"></span>${r.t(`coord.state.${L}`)}</span>
                ${e.state.reason&&L!=="ok"?n`<span class="muted small"> · ${$(this.ctx,"coord.reason",e.state.reason)}</span>`:l}
            </p>
            ${N([...[["type",i.type],["firmware",V],["mode",s],["channel",o.channel],["pan_id",H(o.pan_id)],["extended_pan_id",o.extended_pan_id],["ieee",i.ieee]].map(([c,M])=>[r.t(`coord.${c}`),this.unknown(M)]),[r.t("coord.versions"),r.t("coord.versions.value",{z2m:this.unknown(e.z2m_version),herdsman:this.unknown(e.herdsman_version)})],[r.t("coord.zerostack"),e.zerostack?r.t(`coord.zerostack.${e.zerostack}`):r.t("coord.zerostack.none")]])}
            <p class="muted small">
                ${e.received_at?r.t("coord.received",{time:r.dateTime(e.received_at)}):r.t("coord.no_info")}
            </p>
            ${this.ctx.platform.canWrite?this.renderHealthCheck(t,e.health_check):l}
        `}renderHostCard(e){let{i18n:t,platform:r}=this.ctx;return e.state==="unsupported"?l:e.state==="not_configured"&&!r.canWrite?l:n`<azd-card .heading=${t.t("coord.host.title")} data-card="host">
            ${e.state==="not_configured"?n`<p class="muted">${t.t("coord.host.not_configured")}</p>`:e.state==="unavailable"?n`<p class="error-box" role="status">${t.t("coord.host.unavailable")}</p>`:n`<dl class="facts">
                            ${e.values.map(i=>n`<dt>${t.t(`coord.host.role.${i.role}`)}</dt>
                                    <dd data-role=${i.role}>
                                        ${this.hostValue(i)}
                                        <span class="muted small">
                                            · ${t.t("coord.host.origin",{name:i.name??"–"})}${i.observed_at?n` · ${t.dateTime(i.observed_at)}`:l}
                                        </span>
                                    </dd>`)}
                        </dl>`}
            <p class="muted small">${t.t("coord.host.help")}</p>
        </azd-card>`}hostValue(e){let{i18n:t}=this.ctx;if(e.value===null)return t.t("coord.host.no_value");if(typeof e.value=="boolean"){let r=e.value?"on":"off",i=`coord.host.binary.${e.device_class??""}.${r}`;return t.has(i)?t.t(i):t.t(`coord.host.binary.${r}`)}if(typeof e.value=="object"){let r=e.value.installed??t.t("coord.unknown");return e.value.available?t.t("coord.host.update_available",{installed:r,latest:e.value.latest??t.t("coord.unknown")}):t.t("coord.host.up_to_date",{installed:r})}if(e.kind==="duration"&&typeof e.value=="number"){let r=e.value;return r>=86400?t.withUnit(Math.floor(r/86400),"unit.days"):r>=3600?t.withUnit(Math.floor(r/3600),"unit.hours"):t.withUnit(Math.floor(r/60),"unit.minutes")}return typeof e.value=="number"?`${t.number(e.value)} ${e.unit??""}`.trim():e.value}renderHealthCheck(e,t){let{i18n:r}=this.ctx,i=`health:${e.id}`;return n`<div class="head">
                <strong>${r.t("coord.health_check")}</strong>
                <span class="impact impact-passive" data-impact="passive">${r.t("impact.passive")}</span>
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>this.healthCheck(e)}>
                    <azd-icon .path=${C1}></azd-icon>${this.busy===i?r.t("coord.checking"):r.t("coord.check_now")}
                </button>
            </div>
            <p class="muted small">${r.t("coord.health_check.help")}</p>
            ${t?n`<p class="small" role="status">
                          ${t.reachable?r.t("coord.health_check.reachable",{ms:this.ms(t.elapsed_ms??null)}):r.t("coord.health_check.unreachable",{seconds:r.number(t.timeout_s)})}
                          · ${r.dateTime(t.checked_at)}
                      </p>`:l}`}renderHealth(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("bridge/health",{instance_id:e.id})),i=r.data,o=i?.health;return n`<azd-card .heading=${t.t("coord.health.title")}>
            ${i?o?n`${N([[t.t("coord.health.received"),n`${i.received_at?t.dateTime(i.received_at):"–"}
                                ${i.stale?n`<span class="badge"><span class="dot warn"></span>${t.t("coord.health.stale")}</span>`:l}`],[t.t("coord.health.uptime"),o.process.uptime_s===null?"–":t.withUnit(Math.round(o.process.uptime_s/3600),"unit.hours")],[t.t("coord.health.memory"),o.process.memory_percent===null?"–":t.withUnit(Math.round(o.process.memory_percent*10)/10,"unit.percent")],[t.t("coord.health.load"),o.os.load_average?o.os.load_average.map(H=>t.number(H)).join(" · "):"–"],[t.t("coord.health.mqtt"),n`${o.mqtt.connected===null?"–":o.mqtt.connected?t.t("infra.mqtt.connected"):t.t("infra.mqtt.down")}
                                ${o.mqtt.queued!==null?n` · ${t.t("coord.health.queued",{count:t.number(o.mqtt.queued)})}`:l}`]])}
                            <p class="muted small">${t.t("coord.health.help")}</p>`:n`<p class="muted">${t.t("coord.health.none")}</p>`:this.waiting(r.error?.code)}
        </azd-card>`}renderCheck(e,t){let{i18n:r,platform:i}=this.ctx,H=(this.watch(this.ctx.store.query("task/list")).data?.tasks??[]).find(s=>s.type==="coordinator_check"&&s.instance_id===e.id&&(s.state==="running"||s.state==="waiting")),V=this.deviceNames(e.id);return n`
            ${i.canWrite?n`<div class="head">
                          <span class="impact impact-active">${r.t("impact.active")}</span>
                          <button class="btn secondary" ?disabled=${!!this.busy||H!==void 0} @click=${()=>this.coordinatorCheck(e)}>
                              <azd-icon .path=${C1}></azd-icon>${r.t("coord.check.start")}
                          </button>
                      </div>`:l}
            ${H?n`<p role="status" aria-live="polite">
                          ${H.progress?r.t("coord.check.progress",{done:r.number(H.progress.done),total:r.number(H.progress.total)}):r.t("coord.check.waiting")}
                      </p>`:l}
            ${t?t.state==="healthy"?n`<p class="banner" role="status"><azd-icon class="ok" .path=${A1}></azd-icon> ${r.t("coord.check.healthy")}</p>`:t.state==="missing_routers"?n`<p role="status"><azd-icon class="bad" .path=${l1}></azd-icon> ${r.t("coord.check.missing",{count:r.number(t.missing_routers?.length??0)})}</p>
                              <ul class="plain">
                                  ${(t.missing_routers??[]).map(s=>n`<li>${z(r,V.get(s.ieee)??s.name,s.ieee)}</li>`)}
                              </ul>`:n`<p class="error-box" role="status">${r.t(`coord.check.${t.state}`)}</p>`:n`<p class="muted">${r.t("coord.check.never")}</p>`}
            ${t?n`<p class="muted small">${r.t("coord.check.at",{time:r.dateTime(t.checked_at)})}</p>`:l}
            <p class="muted small">${r.t("coord.check.help")}</p>
        `}async healthCheck(e){await this.check(`health:${e.id}`,"bridge/health_check",e),this.ctx.store.query("coordinator/info",{instance_id:e.id}).refresh()}async coordinatorCheck(e){let{i18n:t}=this.ctx,r=t.t("coord.check.confirm.title");await U(this.ctx,{title:r,text:t.t("coord.check.confirm.text"),confirm:t.t("coord.check.start")})&&(await this.check(`check:${e.id}`,"coordinator/check",e),this.ctx.store.query("task/list").refresh())}async check(e,t,r){this.problem="",await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(t,{instance_id:r.id})}catch(i){this.problem=T(this.ctx,i)}},e)}};T2.properties={...h.properties,problem:{state:!0}},T2.styles=[x,v`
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
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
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
        `];function L9(a){return!a||a.critical+a.warning+a.watch+a.ok===0?"none":a.critical+a.warning>0?"attention":a.watch>0?"watch":"ok"}function k3(a){if(a.length===0||a.some(e=>!e))return null;let C={critical:0,warning:0,watch:0,insufficient:0,ok:0};for(let e of a)for(let t of Object.keys(C))C[t]+=e[t];return C}function d9(a){return{critical:"bad",warning:"warn",watch:"watch",insufficient:"unknown",ok:"ok"}[a]}function l9(a){return a==="critical"||a==="warning"?"attention":a}function o7(a,C,e){return typeof C!="number"||!Number.isFinite(C)?a.t("diag.not_measured"):e?a.withUnit(C,e):a.number(C)}function T1(a,C){let e=C/6e4;return e<90?a.withUnit(Math.max(1,Math.round(e)),"unit.minutes"):e<2880?a.withUnit(Math.round(e/6)/10,"unit.hours"):a.withUnit(Math.round(e/144)/10,"unit.days")}function V9(a,C,e){return typeof C=="number"?a.ago(C,e):a.t("diag.unknown_time")}function s9(a,C){let e=Array.isArray(C.relay_flags)?C.relay_flags:[];return{relay:typeof C.relay_name=="string"&&C.relay_name?C.relay_name:String(C.relay??"?"),flags:e.map(t=>z5(a.i18n,String(t))).join(", "),lqi:a.num(C.lqi_mean)}}var Te=new Map([["slow",(a,C,e)=>({p50:a.ms(C.p50),p95:a.ms(C.p95),n:a.num(C.n),limit:a.ms(e.response_ms),limit95:a.ms(e.response_p95_ms)})],["watch",(a,C,e)=>({p50:a.ms(C.p50),p95:a.ms(C.p95),n:a.num(C.n),limit:a.ms(e.watch_ms),limit95:a.ms(e.watch_p95_ms)})],["failing",(a,C,e)=>({failed:a.num(C.failed),attempts:a.num(C.attempts),pct:a.pct(C.failed_pct),limit:a.pct(e.failing_pct),min:a.num(e.min_attempts)})],["unreliable",(a,C,e)=>({failed:a.num(C.failed),attempts:a.num(C.attempts),pct:a.pct(C.failed_pct),retry:a.pct(C.retry_pct),limit:a.pct(e.failed_pct),limit_retry:a.pct(e.retry_pct)})],["losing_reports",(a,C,e)=>({missed:a.num(C.missed),pct:a.pct(C.missed_pct),limit:a.pct(e.lost_pct)})],["held_back",(a,C,e)=>({p50:a.ms(C.p50),n:a.num(C.n),limit:a.ms(e.held_back_ms)})],["weak_signal",(a,C,e)=>({lqi:a.num(C.lqi_mean),rssi:a.num(C.rssi_mean,"unit.dbm"),limit:a.num(e.min_lqi),limit_rssi:a.num(e.min_rssi,"unit.dbm")})],["far",(a,C,e)=>({typical:a.num(C.typical,"unit.hops"),mean:a.num(C.mean,"unit.hops"),n:a.num(C.n),limit:a.num(e.max_hops,"unit.hops")})],["route_unstable",(a,C,e)=>({changes:a.num(C.changes),per_hour:a.num(C.max_per_hour),limit:a.num(e.route_changes)})],["route_flapping",(a,C,e)=>({changes:a.num(C.changes),window:a.minutes(e.flapping_window_min),limit:a.num(e.flapping_changes)})],["path_varies",(a,C)=>({share:a.pct(C.top_share_pct),frames:a.num(C.frames),hops:a.num(C.last_hops)})],["slow_route",s9],["behind_weak_relay",s9],["route_search",(a,C,e)=>({count:a.num(C.confirms),limit:a.ms(e.route_search_ms)})],["dup_repeats",(a,C,e)=>({count:a.num(C.repeats),limit:a.num(e.min_repeats)})],["offline",(a,C)=>({since:V9(a.i18n,C.since??C.last_seen,a.now)})],["missing_reports",(a,C,e)=>({last:V9(a.i18n,C.last_seen,a.now),interval:a.minutes(e.report_interval_min)})],["low_availability",(a,C,e)=>({share:a.pct(C.share),with:a.num(C.intervals_with_data),recorded:a.num(C.intervals_recorded),limit:a.pct(e.min_availability_pct)})],["rejoins",(a,C,e)=>({count:a.num(C.count),total:a.num(C.total??C.count),limit:a.num(e.rejoins)})],["address_changes",(a,C)=>({count:a.num(C.count)})],["pairing_failed",(a,C)=>({after:a.num(C.left_after_s,"unit.s")})],["insufficient_data",(a,C)=>({n:a.num(C.n),min:a.num(C.min_samples)})],["settling",(a,C)=>({remaining:typeof C.remaining_ms=="number"?T1(a.i18n,C.remaining_ms):a.i18n.t("diag.unknown_time"),n:a.num(C.samples_since),min:a.num(C.min_samples)})]]);function M9(a,C,e){let t=Te.get(C.code);return t?t({i18n:a,now:e,num:(i,o)=>o7(a,i,o),ms:i=>o7(a,i,"unit.ms"),pct:i=>o7(a,i,"unit.percent"),minutes:i=>typeof i=="number"?T1(a,i*6e4):a.t("diag.not_measured")},C.values,C.reference):{}}function z5(a,C){return a.textOr(`diag.code.${C}`,C)}function P5(a,C,e,t=Date.now(),r=!1){let i=M9(a,C,t),o=`diag.reason.${C.code}`;C.code==="weak_signal"&&C.values.transmits_reliably===!0&&(o="diag.reason.weak_signal_reliable"),C.code==="offline"&&C.values.since==null&&C.values.last_seen==null&&(o="diag.reason.offline_unknown");let H=[a.textOr(o,a.t("diag.reason.other",{code:C.code}),i)],V=`diag.limit.${C.code}`;r&&a.has(V)&&H.push(a.t(V,i));let s=C.values.error_classes;if(Array.isArray(s)&&s.length>0&&(C.code==="failing"||C.code==="unreliable")){let L=s.map(d=>a.textOr(`diag.error_class.${d}`,String(d)));H.push(a.t("diag.error_help",{classes:L.join(", ")}))}return C.persistent&&typeof C.duration_ms=="number"?H.push(a.t("diag.persistent",{duration:T1(a,C.duration_ms)})):C.persistent===!1&&typeof C.duration_ms=="number"&&H.push(a.t("diag.short",{duration:T1(a,C.duration_ms)})),C.certainty==="suspected"&&H.push(a.t("diag.suspected")),e&&H.push(e),H.join(" ")}function c9(a,C,e=Date.now()){if(!C)return"";let t=M9(a,C,e),r=`diag.key.${C.code}`;return a.textOr(r,"",t)}function _3(a){return a.reasons[0]}function $3(a){return a.category==="ok"?a.reasons:a.reasons.slice(1)}var Oe=new Set(["insufficient_data","settling"]);function p9(a){return $3(a).filter(C=>!Oe.has(C.code))}function m9(a,C,e=[]){let t=[...p9(C).map(r=>z5(a,r.code)),...e.map(r=>a.textOr(`zs.note.${r}`,r))];return[...new Set(t)]}function u9(a,C=[]){return a.category==="critical"||a.category==="warning"||a.category==="watch"?a.category:p9(a).length>0||C.length>0?"hint":null}function H7(a,C){let e=C.before_restart;return e?a.t("diag.before_restart.text",{time:a.dateTime(e.restart_at),cause:a.textOr(`diag.restart.${e.cause}`,e.cause)}):""}function A9(a,C){return C.unrated.map(e=>{let t=a.textOr(`diag.aspect.${e.aspect}`,e.aspect),r=a.textOr(`diag.unrated.${e.reason}`,e.reason);return a.t("diag.unrated_item",{aspect:t,reason:r})}).join(" · ")}function O1(a,C,e){if(!C)return a.t("diag.profile.none");let t=e?.find(r=>r.id===C)?.name;return t||a.textOr(`diag.profile.${C}`,C)}function v9(a,C){return C?a.textOr(`diag.assign.${C}`,C):""}function x9(a,C,e){return z1(a.store.query("zerostack/devices",{instance_id:C})).data?.devices?.[e]??null}function s7(a,C,e){return x9(a,C,e)?.notes??[]}function f9(a,C){let e=z1(a.store.query("zerostack/devices",{instance_id:C})),t=new Map;for(let[r,i]of Object.entries(e.data?.devices??{}))i.notes.length&&t.set(r,i.notes);return t}function b9(a,C,e){let t=s7(a,C,e);return t.length?n`<p class="small" data-zs-notes-source><strong>${a.i18n.t("zs.source")}</strong></p>
        <div class="chips" data-zs-notes>
            ${t.map(r=>n`<span class="chip warn">${$(a,"zs.note",r)}</span>`)}
        </div>`:l}function N1(a,C,e,t){let r=z1(a.store.query("zerostack/devices",{instance_id:C}));if(r.data?.state!=="on"||r.data.topo_fresh!==!0)return null;let i=r.data.devices?.[e]?.topo;if(!i||i.age_s===null||typeof i.rssi!="number")return null;let o=i.last_hop==="self"?e:i.last_hop;return o===null||o!==(t===void 0?e:t)?null:{rssi:i.rssi,at:i.at}}function O2(a,C,e=Date.now()){if(!C)return l;let{i18n:t}=a;return n`<span class="rssi" data-rssi title=${t.t("rssi.source",{ago:t.ago(C.at,e)})}
        >${t.t("rssi.value",{value:t.withUnit(C.rssi,"unit.dbm")})}</span
    >`}function V7(a,C){return C==null?null:a.i18n.withUnit(C,"unit.dbm")}function Re(a,C,e){return C==="self"?a.i18n.t("zs.direct"):C===null?"–":e.get(C)??C}function ze(a,C){return C.notes.length?n`<div class="chips" data-zs-notes>
        ${C.notes.map(e=>n`<span class="chip warn">${$(a,"zs.note",e)}</span>`)}
    </div>`:l}function h9(a,C){let{i18n:e}=a,t=C.link;if(!t)return l;let r=t.rssi?e.t("zs.ack_signal",{mean:V7(a,t.rssi.mean)??"–",min:V7(a,t.rssi.min)??"–",n:e.number(t.rssi.n)}):e.t("zs.ack_signal_none");return n`<li data-zs-link>
        ${e.t("zs.first_hop",{retried:e.number(t.retried),sent:e.number(t.sent),pct:t.retried_pct===null?"–":e.withUnit(t.retried_pct,"unit.percent"),noack:e.number(t.noack),aps:e.number(t.aps)})}
        · ${r}
    </li>`}function n7(a,C,e){let{i18n:t}=a,r=C.topo;return r?n`<li data-zs-topo>
        ${t.t("zs.coordinator_view",{time:t.dateTime(r.at),last_hop:Re(a,r.last_hop,e),hops:r.hops===null?"–":t.number(r.hops),rssi:V7(a,r.rssi)??"–",lqi:t.number(r.lqi),age:r.age_s===null?"–":t.withUnit(r.age_s,"unit.s")})}
    </li>`:l}function Pe(a,C){return C.dup?n`<li data-zs-dup>
        ${a.i18n.t("zs.duplicates",{aps:a.i18n.number(C.dup.aps),nwk:a.i18n.number(C.dup.nwk)})}
    </li>`:l}function R2(a,C,e,t,r=new Map){let i=x9(a,C,e);if(!i)return l;let o=t==="route"?[n7(a,i,r)]:t==="router"?[h9(a,i),n7(a,i,r)]:[h9(a,i),n7(a,i,r),Pe(a,i)];return o.every(H=>H===l)?l:n`<div data-zerostack>
        <p class="small"><strong>${a.i18n.t("zs.source")}</strong></p>
        <ul class="small">
            ${o}
        </ul>
        ${t==="route"?n`<p class="muted small">${a.i18n.t("zs.view_note")}</p>`:ze(a,i)}
    </div>`}function Ee(a,C){let e=/^status_(0x[0-9a-f]{2})$/.exec(C);return e?a.i18n.t("sys.zerostack.read_error.status",{status:e[1]??""}):$(a,"sys.zerostack.read_error",C)}function g9(a,C,e,t,r){let{i18n:i}=a,o=t?Ee(a,t):"–";return e&&r?[i.t(`sys.zerostack.${C}_paused`,{reason:o,time:i.dateTime(r)})]:e?[i.t(`sys.zerostack.${C}_off`)]:t?[i.t(`sys.zerostack.${C}_failed`,{reason:o})]:[]}function Be(a,C){let{i18n:e}=a,t=[];return C.state==="unavailable"&&C.reason&&t.push($(a,"sys.zerostack.reason",C.reason)),C.checked_at&&t.push(e.t("sys.zerostack.checked",{time:e.dateTime(C.checked_at)})),C.check_error&&t.push(e.t("sys.zerostack.check_failed")),C.state==="on"&&(C.nodes!==null&&C.nodes!==void 0&&t.push(e.t("sys.zerostack.nodes",{n:e.number(C.nodes)})),C.topo_at&&t.push(e.t("sys.zerostack.topo",{time:e.dateTime(C.topo_at)}))),t.push(...g9(a,"topo",C.topo_off,C.topo_error,C.topo_retry_at)),t.push(...g9(a,"dup",C.dup_off,C.dup_error,C.dup_retry_at)),C.dup_overflow&&t.push(e.t("sys.zerostack.overflow",{n:e.number(C.dup_overflow)})),t}function Z9(a,C,e,t){let{i18n:r}=a,i=C??{state:"unavailable",reason:null},o=i.detected==="yes",H=i.can_check===!0,V=i.state==="on"?"ok":["error","refused"].includes(i.state)?"warn":"unknown",s=Be(a,i),L=l;return t.canWrite?o?L=n`<label class="switch">
            <input
                type="checkbox"
                data-zs-switch
                .checked=${I1(i.wanted===!0)}
                ?disabled=${t.busy}
                @change=${d=>t.toggle(d.target.checked)}
            />
            ${r.t("sys.zerostack.switch")}
        </label>`:H&&!o&&(L=n`<button class="btn secondary" data-zs-check ?disabled=${t.busy} @click=${()=>t.check()}>
            ${r.t("sys.zerostack.check")}
        </button>`):L=n`<span class="muted small">${r.t("state.read_only")}</span>`,n`<div class="row" data-zerostack-row>
        <span>
            <strong>${r.t("sys.zerostack")}${e}</strong>
            <div class="muted small">${r.t(o?"sys.zerostack.help_on":"sys.zerostack.help")}</div>
            ${s.length?n`<div class="small" data-zs-details>${s.join(" · ")}</div>`:l}
            ${t.error?n`<div class="error-box" role="alert">${t.error}</div>`:l}
        </span>
        <span class="bg-controls">
            <span class="badge" data-zs-state
                ><span class="dot ${V}"></span>${$(a,"sys.zerostack.state",i.state)}</span
            >
            ${L}
        </span>
    </div>`}var De={critical:{tone:"bad",icon:l1},warning:{tone:"warn",icon:G},watch:{tone:"warn",icon:M1},hint:{tone:"info",icon:I}},Fe=["name","ieee","nwk","manufacturer","vendor","model","model_id","description","firmware","type","power_source","interview_state","supported","disabled","area"],z2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.tab="diagnosis";this.period="24h";this.jumpPending=!1;this.onPeriod=e=>{this.period=e.detail}}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod)}updated(e){if(super.updated(e),!this.jumpPending||this.tab!=="diagnosis")return;let t=this.renderRoot.querySelector("azd-diagnosis-summary");t&&(this.jumpPending=!1,t.focusCause())}renderSafe(){let{i18n:e,store:t}=this.ctx,r={instance_id:this.instanceId,ieee:this.ieee},i=this.watch(t.query("device/get",r)),o=t.status.state.data?.instances.find(s=>s.id===this.instanceId);if(!i.data)return i.error?.code==="not_found"?n`<azd-card
                    ><p>${e.t("device.not_found")}</p>
                    ${_(this.ctx,{view:"devices",tab:"list"},e.t("device.back_to_list"))}</azd-card
                >`:this.loadingOr(i);let H=i.data,V=(s,L,d)=>({route:{view:"device",instanceId:this.instanceId,ieee:this.ieee,deviceTab:s},label:e.t(L),icon:d,current:s===this.tab});return n`
            ${this.renderHead(H,o,i.stale)}
            ${l2(this.ctx,e.t("device.tabs"),[V("diagnosis","device.tab.diagnosis",C2),V("history","device.tab.history",A5),V("manage","device.tab.manage",S1)])}
            ${this.tab==="manage"?this.renderManage(H):this.tab==="history"?this.renderHistory(H):this.renderDiagnosis(H)}
        `}isCoordinator(e){return this.value(e,"type")==="Coordinator"}coordinatorHint(e){let{i18n:t}=this.ctx;return n`<azd-card .heading=${e}
            ><p>${t.t("device.coordinator_hint")}</p>
            ${_(this.ctx,{view:"diagnosis",stop:"coordinator"},t.t("device.coordinator_link"))}</azd-card
        >`}renderHistory(e){return this.isCoordinator(e)?this.coordinatorHint(this.ctx.i18n.t("device.tab.history")):n`<azd-device-history
            .ctx=${this.ctx}
            .rev=${this.rev}
            instanceId=${this.instanceId}
            ieee=${this.ieee}
        ></azd-device-history>`}statusChip(e){if(this.isCoordinator(e))return l;let{i18n:t}=this.ctx,i=this.watch(this.ctx.store.query("diagnostics/evaluate",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})).data?.devices?.[0];if(!i)return l;let o=u9(i,s7(this.ctx,this.instanceId,this.ieee));if(!o)return l;let{tone:H,icon:V}=De[o],s={view:"device",instanceId:this.instanceId,ieee:this.ieee};return n`<a
            class="chip ${H} status-chip"
            data-status=${o}
            href=${P(s,this.ctx.platform.basePath)}
            title=${t.t("device.status.jump")}
            @click=${L=>c1(L,()=>this.jumpToReason(s))}
            ><azd-icon .path=${V}></azd-icon>${t.t(`device.status.${o}`)}</a
        >`}jumpToReason(e){this.jumpPending=!0,this.tab!=="diagnosis"?this.ctx.navigate(e):this.requestUpdate()}renderDiagnosis(e){return this.isCoordinator(e)?this.coordinatorHint(this.ctx.i18n.t("device.tab.diagnosis")):n`<div class="stack">
            <azd-diagnosis-summary .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-diagnosis-summary>
            <azd-metric-device .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-metric-device>
            <azd-device-route .ctx=${this.ctx} .rev=${this.rev} instanceId=${this.instanceId} ieee=${this.ieee}></azd-device-route>
        </div>`}renderManage(e){let{i18n:t}=this.ctx,r=[],i=this.value(e,"area");i&&r.push(g1("info",t.t("device.chip.area",{value:i}))),this.value(e,"supported")===!1&&r.push(g1("warn",t.t("device.chip.unsupported"))),this.value(e,"disabled")===!0&&r.push(g1("warn",t.t("device.chip.disabled"))),e.in_inventory||r.push(g1("warn",t.t("device.chip.not_in_inventory")));let o=this.value(e,"type");return n`${r.length?n`<div class="chips manage-chips">${r}</div>`:l}
            <azd-device-actions
                .ctx=${this.ctx}
                .rev=${this.rev}
                .instanceId=${this.instanceId}
                .ieee=${this.ieee}
                .device=${{name:this.value(e,"name"),type:o,battery:this.value(e,"power_source")==="Battery",readable:e.readable&&[...e.readable,...e.direct_readable??[]]}}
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
            </div>`}loadingOr(e){return Z(this.ctx,e.error)}value(e,t){return e.fields[t]?.value??null}renderHead(e,t,r){let{i18n:i}=this.ctx,o=z(i,this.value(e,"name"),e.ieee),H=e.availability.value,V=this.value(e,"type"),s=this.value(e,"power_source"),L=[this.value(e,"vendor")??this.value(e,"manufacturer"),this.value(e,"model")].filter(Boolean).join(" · "),d=[this.statusChip(e),g1(u3(H),A3(i,H)),g1("info",k5(i,V))];if(s){let c=s==="Battery"?t0:h0;d.push(g1("info",i.t("device.chip.power",{value:F0(i,s)}),c))}return e.battery_low===!0&&d.push(g1("warn",i.t("device.chip.battery_low"),r0)),!e.in_inventory&&this.tab!=="manage"&&d.push(g1("warn",i.t("device.chip.not_in_inventory"))),n`<div class="head ${r?"stale":""}">
            <div>
                <h2>${o}</h2>
                <p class="sub muted small">${L?`${L} · `:""}${e.ieee}${t?` · ${t.name}`:""}</p>
                ${e.in_inventory?l:n`<p class="sub muted small" data-outside>${i.t("devices.outside_title")}</p>`}
                ${e.in_inventory?n`<p class="sub small">
                              ${_(this.ctx,{view:"map",instanceId:this.instanceId,ieee:e.ieee},i.t("map.show_on_map"))}
                          </p>`:l}
            </div>
            <div class="chips">${d}</div>
            ${H==="offline"?R("warn",G,n`${i.t("device.offline_notice")}
                              ${e.availability.at?n`<span class="muted">${i.t("device.since",{time:i.ago(e.availability.at)})}</span>`:l}`):l}
        </div>`}renderFields(e){let{i18n:t}=this.ctx,r=(i,o)=>o==null||o===""?_1(t):i==="type"?k5(t,o):i==="power_source"?F0(t,String(o)):i==="interview_state"?Z4(t,String(o)):i==="nwk"&&typeof o=="number"?t.t("device.nwk_value",{hex:`0x${o.toString(16).padStart(4,"0").toUpperCase()}`,dec:o}):typeof o=="boolean"?t.t(o?"value.yes":"value.no"):n`<azd-trunc
                .text=${String(o)}
                .limit=${b4}
                .moreLabel=${t.t("action.more")}
                .lessLabel=${t.t("action.less")}
            ></azd-trunc>`;return n`<dl class="facts">
            ${Fe.map(i=>{let o=i==="ieee"?{value:e.ieee,source:"inventory"}:i==="firmware"?this.firmwareField(e):e.fields[i],H=o?.value??null;return n`<dt>${t.t(`device.field.${i}`)}</dt>
                    <dd>${r(i,H)}<span class="src">${v3(t,H===null?null:o?.source)}</span></dd>`})}
        </dl>`}firmwareField(e){let t=e.fields.software_build_id,r=this.value(e,"date_code");return t?.value?{value:r?`${String(t.value)} (${r})`:String(t.value),source:t.source}:{value:null,source:null}}renderAddresses(e){let{i18n:t}=this.ctx;if(e.addresses.length===0)return n`<p class="muted">${t.t("device.addresses.none")}</p>`;let r=i=>`0x${i.toString(16).padStart(4,"0").toUpperCase()}`;return n`<ul class="plain">
                ${[...e.addresses].reverse().map(i=>n`<li>
                        <code>${r(i.nwk)}</code>
                        <span class="muted small">
                            ${t.t(i.to?"device.addresses.range":"device.addresses.open",{from:t.dateTime(i.from),to:i.to?t.dateTime(i.to):""})}
                        </span>
                    </li>`)}
            </ul>
            <p class="muted small">${v3(t,"collector")}</p>`}renderGroups(e){let{i18n:t}=this.ctx;return e.groups.length===0?n`<p class="muted">${t.t("device.groups.none")}</p>`:n`<ul class="plain">
            ${e.groups.map(r=>n`<li>
                    ${r.name??t.t("groups.unnamed",{id:r.id})}
                    ${r.endpoint!==null?n`<span class="muted small">${t.t("bindings.endpoint",{endpoint:r.endpoint})}</span>`:l}
                </li>`)}
        </ul>`}target(e){let{i18n:t}=this.ctx;if(e.type==="group")return n`${t.t("bindings.group",{name:e.name??String(e.id)})}${e.name===null?n` <span class="badge">${m1("warn")}${t.t("bindings.orphaned")}</span>`:l}`;let r=e.name??e.ieee??t.t("value.missing"),i={view:"device",instanceId:this.instanceId,ieee:e.ieee??"",deviceTab:"manage"},o=e.name&&e.ieee?_(this.ctx,i,r):n`${r}`;return n`${o}${e.endpoint!==null?n` <span class="muted small">${t.t("bindings.endpoint",{endpoint:e.endpoint})}</span>`:l}${e.name===null?n` <span class="badge">${m1("warn")}${t.t("bindings.orphaned")}</span>`:l}`}renderBindings(){let{i18n:e,store:t}=this.ctx,r=this.watch(t.query("device/bindings",{instance_id:this.instanceId,ieee:this.ieee}));if(!r.data)return this.loadingOr(r);let{endpoints:i,bound_by:o}=r.data,H=i.flatMap(M=>M.bindings.filter(p=>!(p.target.type==="endpoint"&&p.target.is_coordinator)).map(p=>({ep:M,b:p}))),V=i.flatMap(M=>M.bindings.filter(p=>p.target.type==="endpoint"&&p.target.is_coordinator).map(p=>({ep:M,b:p}))),s=i.flatMap(M=>M.reportings.map(p=>({ep:M,r:p}))),L=i.flatMap(M=>M.scenes.map(p=>({ep:M,s:p}))),d=M=>M===null?"":e.t("bindings.endpoint",{endpoint:M}),c=M=>M===null?_1(e):e.withUnit(M,"unit.seconds");return n`
            <h3>${e.t("device.bindings.controls")}</h3>
            ${H.length?n`<ul class="plain">
                          ${H.map(({ep:M,b:p})=>n`<li>
                                  <code>${p.cluster}</code> <span class="muted small">${d(M.endpoint)}</span> → ${this.target(p.target)}
                              </li>`)}
                      </ul>`:n`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            <h3>${e.t("device.bindings.controlled_by")}</h3>
            ${o.length?n`<ul class="plain">
                          ${o.map(M=>n`<li>
                                  ${this.target({type:"endpoint",ieee:M.ieee,endpoint:M.endpoint,name:M.name,is_coordinator:!1})}
                                  → <code>${M.cluster}</code> <span class="muted small">${d(M.target_endpoint)}</span>
                              </li>`)}
                      </ul>`:n`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            <h3>${e.t("device.bindings.reports_to_z2m")}</h3>
            ${V.length?n`<p class="small">
                          ${V.map(({ep:M,b:p})=>n`<span class="nowrap"
                                      ><code>${p.cluster}</code> <span class="muted small">${d(M.endpoint)}</span></span
                                  > `)}
                      </p>`:n`<p class="muted small">${e.t("device.bindings.none")}</p>`}
            ${s.length?n`<h3>${e.t("device.reportings.title")}</h3>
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
                                  ${s.map(({ep:M,r:p})=>n`<tr>
                                          <td><code>${p.cluster}.${p.attribute}</code> <span class="muted small">${d(M.endpoint)}</span></td>
                                          <td class="num">${c(p.min_interval_s)}</td>
                                          <td class="num">${c(p.max_interval_s)}</td>
                                          <td class="num">
                                              ${p.reportable_change===null||p.reportable_change===void 0?_1(e):e.t("device.reportings.raw",{value:JSON.stringify(p.reportable_change)})}
                                          </td>
                                      </tr>`)}
                              </tbody>
                          </table></div>`:l}
            ${L.length?n`<h3>${e.t("scenes.title")}</h3>
                          <p class="small">
                              ${L.map(({ep:M,s:p})=>n`<span class="chip">${p.name||e.t("scenes.unnamed",{id:p.id})} · ${d(M.endpoint)}</span> `)}
                          </p>`:l}
            ${i.length?n`<h3>${e.t("device.endpoints.title")}</h3>
                          ${i.map(M=>n`<div class="ep">
                                  <strong>${d(M.endpoint)}</strong>
                                  <div class="clusters muted">
                                      ${e.t("device.endpoints.input")}: ${M.clusters.input.join(", ")||"–"}
                                  </div>
                                  <div class="clusters muted">
                                      ${e.t("device.endpoints.output")}: ${M.clusters.output.join(", ")||"–"}
                                  </div>
                              </div>`)}`:l}
            <p class="muted small">${e.t("device.bindings.explain")}</p>
        `}};z2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},tab:{type:String},period:{state:!0}},z2.styles=[x,v`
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
            a.status-chip {
                color: inherit;
                text-decoration: none;
                cursor: pointer;
                --azd-icon-size: 18px;
            }
            a.status-chip:hover {
                text-decoration: underline;
            }
            a.status-chip:focus-visible {
                outline: 2px solid var(--primary-color, #03a9f4);
                outline-offset: 2px;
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
        `];var Ie=new Map([["answered","confirmed"],["waiting","pending"],["running","pending"],["cancelled","running"]]),P2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.device={name:null,type:null,battery:!1};this.status=null}renderSafe(){let{i18n:e}=this.ctx,t=E(this.ctx);if(t==="read_only"||this.device.type==="Coordinator")return n``;if(t==="replay")return n`<p class="muted small">${e.t("manage.replay_locked")}</p>`;this.watch(this.ctx.store.query("system/info"));let r=this.watch(this.ctx.store.query("device/read/result",{instance_id:this.instanceId,ieee:this.ieee})).data,i=r?.state==="running"||r?.state==="waiting",o=this.device.readable!==void 0&&this.device.readable.length===0;return n`<div class="action-row" role="group" aria-label=${e.t("manage.actions")}>
                ${w1(this.ctx,"device/read",e.t("read.button"),()=>this.read(),{icon:C1,cls:"btn",disabled:!!this.busy||i})}
            </div>
            ${o?n`<p class="muted small" data-nothing-readable>${e.t("read.nothing_readable")}</p>`:l}
            ${this.renderRead(r??null)} ${M2(this.status)}
            <azd-device-test
                .ctx=${this.ctx}
                .rev=${this.rev}
                .instanceId=${this.instanceId}
                .ieee=${this.ieee}
                .battery=${this.device.battery}
            ></azd-device-test>`}params(e={}){return{instance_id:this.instanceId,ieee:this.ieee,...e}}async read(){this.status=null,await this.whileBusy(async()=>{try{let e=await this.ctx.platform.client.call("device/read",this.params());this.ctx.store.query("device/read/result",{instance_id:this.instanceId,ieee:this.ieee}).patch(()=>e)}catch(e){this.status={phase:"error",text:T(this.ctx,e)}}})}async cancelRead(){try{await this.ctx.platform.client.call("device/read/cancel",this.params())}catch(e){this.status={phase:"error",text:T(this.ctx,e)}}}renderRead(e){if(!e)return l;let{i18n:t}=this.ctx,r=Ie.get(e.state)??"error",i=this.readLines(e);return n`<div class="read action-status ${r}" role="status" aria-live="polite">
            <strong>${t.t(`read.state.${e.state}`)}</strong>
            ${i.length?n`<ul>${i.map(o=>n`<li>${o}</li>`)}</ul>`:l}
            ${e.state==="waiting"||e.state==="running"?n`<button class="btn secondary" @click=${()=>this.cancelRead()}>${t.t("read.cancel")}</button>`:l}
        </div>`}readLines(e){let{i18n:t}=this.ctx,r=e.attributes,i=[];e.state==="waiting"&&e.expires_at&&i.push(t.t("read.waiting_until",{time:t.dateTime(e.expires_at)})),e.state==="running"&&r.sent&&i.push(t.t("read.progress",{sent:r.sent,total:r.total})),(e.state==="answered"||e.state==="failed"||e.state==="no_answer")&&(i.push(e.response_ms!==null?t.t("read.answered_after",{value:t.withUnit(e.response_ms,"unit.ms")}):t.t("read.not_answered")),r.total&&i.push(t.t("read.counts",{answered:r.answered,failed:r.failed,total:r.total})),r.failed_names.length&&i.push(n`<span class="names">${t.t("read.failed_names",{names:r.failed_names.join(", ")})}</span>`),r.unanswered_names.length&&i.push(n`<span class="names">${t.t("read.unanswered_names",{names:r.unanswered_names.join(", ")})}</span>`),r.total&&i.push(t.t("read.values_hint")));let o=e.reason?`${t.textOr(`read.reason.${e.reason.code}`,e.reason.code)}${e.reason.status?` (${e.reason.status})`:""}`:null;return o&&i.push(t.t("read.reason",{reason:o})),i}};P2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},device:{attribute:!1},status:{attribute:!1}},P2.styles=[x,v`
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
        `];var Ne=["communication_interrupted","test_failed","mass_outage","infrastructure_problem","capture_disturbed","z2m_restarted","collector_restarted","coordinator_reset","planned_interruption","recovery_action","stabilized","data_gap","rating_changed","pairing_failed","address_changed","capability_changed","transport_failure","stack_status","recording_stopped","firmware_changed"],qe=[24,168,720,0],u1=a=>typeof a=="number"&&Number.isFinite(a)?a:null;function L7(a,C){let e=u1(a);return e===null?"?":`0x${e.toString(16).padStart(C,"0").toUpperCase()}`}function d7(a,C){let e=typeof C=="number"&&Number.isFinite(C)?C:0;return e<12e4?a.withUnit(Math.round(e/1e3),"unit.s"):a.withUnit(Math.round(e/6e4),"unit.minutes")}function We({i18n:a,d:C}){let e=String(C.capability??""),t=String(C.state??"");if(!e||!a.has(`caps.state.${t}`))return null;let r=a.has(`caps.event_state.${t}`)?`caps.event_state.${t}`:`caps.state.${t}`;return a.t("event.summary.capability_changed",{capability:a.textOr(`capability.${e}`,e),state:a.t(r)})}function Qe({i18n:a,d:C}){let e=u1(C.missing_batches);if(e!==null)return a.t("event.summary.data_gap_batches",{count:e});if(C.source==="storage_buffer")return a.t("event.summary.data_gap_storage",{observations:u1(C.dropped_observations)??0,events:u1(C.dropped_events)??0});let t=String(C.source??"");return a.has(`event.summary.data_gap.${t}`)?a.t(`event.summary.data_gap.${t}`,{duration:d7(a,(u1(C.to)??0)-(u1(C.from)??0)),count:u1(C.dropped_messages)??u1(C.dropped_events)??0}):null}function T3({ctx:a,i18n:C,d:e,e:t}){let r=String(e.kind??"");if(!C.has(`infra.kind.${r}`))return null;let i=$(a,"infra.kind",r),o=e.cause?` (${$(a,"sys.cause",String(e.cause))})`:"",H=u1(e.offline_together)??t.devices.length,V=r==="mass_outage"?C.t("event.summary.mass_outage",{count:H}):`${i}${o}`;return e.phase==="end"?C.t("event.summary.incident_end",{text:V,duration:d7(C,e.duration_ms)}):C.t("event.summary.incident_start",{text:V})}function Ge({ctx:a,i18n:C,d:e}){if(e.category==="removed")return C.t("event.summary.rating_removed");let t=r=>$(a,"event.level",String(r??""));return C.t("event.summary.rating_changed",{from:t(e.from_level),to:t(e.to_level)})}function Ue({i18n:a,d:C}){let e=u1(C.left_after_s);return e===null?a.t("event.summary.pairing_failed_unknown"):a.t("event.summary.pairing_failed",{seconds:a.number(e)})}function Ke({i18n:a,d:C}){let e=u1(C.stabilization_min);return e===null?a.t("event.summary.stabilized_unknown"):a.t("event.summary.stabilized",{minutes:e})}function je({ctx:a,i18n:C,d:e}){let t=$(a,"event.test",String(e.test??""));return C.t("event.summary.test_failed",{test:t,reason:$(a,C.has(`event.test_reason.${String(e.reason??"")}`)?"event.test_reason":"read.reason",String(e.reason??""))})}var Ye=new Map([["capability_changed",We],["collector_restarted",({i18n:a})=>a.t("event.summary.collector_restarted")],["address_changed",({i18n:a,d:C})=>a.t("event.summary.address_changed",{from:L7(C.from_nwk,4),to:L7(C.to_nwk,4)})],["data_gap",Qe],["infrastructure_problem",T3],["mass_outage",T3],["capture_disturbed",T3],["communication_interrupted",T3],["z2m_restarted",({i18n:a})=>a.t("event.summary.z2m_restarted")],["coordinator_reset",({ctx:a,i18n:C,d:e})=>C.t("event.summary.coordinator_reset",{reason:$(a,"event.reset_reason",String(e.reason_name??"unknown"))})],["transport_failure",({ctx:a,i18n:C,d:e})=>C.t("event.summary.transport_failure",{layer:$(a,"event.transport_layer",String(e.source??"")),status:L7(e.status,2)})],["stack_status",({ctx:a,i18n:C,d:e})=>C.t("event.summary.stack_status",{status:$(a,"event.stack_status",String(e.status_name??"unknown"))})],["rating_changed",Ge],["pairing_failed",Ue],["planned_interruption",({i18n:a,d:C})=>a.t(C.restored===!1?"event.summary.planned_interruption_failed":"event.summary.planned_interruption",{duration:d7(a,C.duration_ms)})],["recovery_action",({i18n:a,d:C})=>a.t(C.restored===!1?"event.summary.recovery_action_failed":"event.summary.recovery_action")],["stabilized",Ke],["test_failed",je],["firmware_changed",({i18n:a,d:C})=>a.t("event.summary.firmware_changed",{from:S9(a,C,"from"),to:S9(a,C,"to")})]]);function l7(a,C){return Ye.get(C.type)?.({ctx:a,i18n:a.i18n,d:C.details??{},e:C})??C.summary}function S9(a,C,e){let t=r=>{let i=C[`${e}_${r}`];return typeof i=="string"?i:null};return k1(a,{type:t("type"),revision:t("revision"),release:t("release")})}var Xe=50,H1={type:"",period:168,instance:"",device:""};function Je(a){let C=[],e=new Map;for(let t of a){let r=t.correlation_id,i=r?e.get(r):void 0;if(i){i.push(t);continue}let o=[t];C.push(o),r&&e.set(r,o)}return C}var E5=class extends h{constructor(){super(...arguments);this.pager=new u2(this,"event/list",e=>e.events);this.since=0;this.sinceKey=""}params(){let e={limit:Xe},t=this.ctx.instanceId??H1.instance;if(t&&(e.instance_id=t),H1.type&&(e.type=H1.type),H1.device&&t&&(e.ieee=H1.device),H1.period>0){let r=this.watch(this.ctx.store.status).data,i=r?.mode==="replay"&&r.generated_at!==void 0,o=`${H1.period}:${i?"replay":r?"live":"?"}`;if(o!==this.sinceKey){this.sinceKey=o;let H=i?r.generated_at:Date.now();this.since=Math.floor((H-H1.period*36e5)/6e4)*6e4}e.from=this.since}else this.sinceKey="";return e}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.params();this.pager.use(r);let i=this.watch(t.query("event/list",r)),o=i.data,H=[...o?.events??[],...this.pager.older];return n`
            ${this.renderFilters()}
            <azd-card class=${i.stale?"stale":""}>
                ${o?H.length===0?n`<p class="muted">${e.t("events.none")}</p>`:n`<ul class="events">
                                ${Je(H).map(V=>this.renderGroup(V))}
                            </ul>`:Z(this.ctx,i.error,{unknown:null})}
                ${this.pager.renderMore(o,e.t("events.more"))}
            </azd-card>
            <p class="muted small">${e.t("events.explain")}</p>
        `}set(e){Object.assign(H1,e),this.requestUpdate()}renderFilters(){let{i18n:e,store:t}=this.ctx,r=t.status.state.data?.instances??[],i=this.ctx.instanceId??H1.instance,o=i?this.watch(t.query("device/list",{instance_id:i})).data??[]:[];return n`<div class="toolbar">
            ${D1(e.t("events.filter.period"),String(H1.period),qe.map(H=>[String(H),e.t(`events.period.${H}`)]),H=>this.set({period:Number(H)}))}
            ${D1(e.t("events.filter.type"),H1.type||"",[["",e.t("events.filter.all")],...Ne.map(H=>[H,$(this.ctx,"event.type",H)])],H=>this.set({type:H}))}
            ${!this.ctx.instanceId&&r.length>1?D1(e.t("events.filter.instance"),H1.instance||"",[["",e.t("events.filter.all_instances")],...r.map(H=>[H.id,H.name])],H=>this.set({instance:H,device:""})):l}
            ${i?D1(e.t("events.filter.device"),H1.device||"",[["",e.t("events.filter.all_devices")],...o.map(H=>[H.ieee,z(e,H.name,H.ieee)]).sort((H,V)=>H[1].localeCompare(V[1]))],H=>this.set({device:H})):l}
        </div>`}summary(e){return l7(this.ctx,e)}renderGroup(e){let{i18n:t}=this.ctx;if(e.length===1)return n`<li>${this.renderEvent(e[0])}</li>`;let r=e[e.length-1],i=e[0];return n`<li class="group" data-correlation=${i.correlation_id??""}>
            <div class="group-head">
                ${t.t("events.group",{count:t.number(e.length),from:t.dateTime(r.at),to:t.dateTime(i.at)})}
            </div>
            ${e.map(o=>this.renderEvent(o))}
        </li>`}renderEvent(e){let{i18n:t}=this.ctx,r=this.ctx.store.status.state.data?.instances??[],i=r.find(L=>L.id===e.instance_id),o=e.devices.length?this.deviceNames(e.instance_id):new Map,H=$(this.ctx,"event.type",e.type),V=e.certainty==="suspected",s=e.devices.slice(0,20);return n`<div class="event" data-type=${e.type}>
            <div>
                <div><time datetime=${new Date(e.at).toISOString()}>${t.dateTime(e.at)}</time></div>
                <div class="muted small">${t.ago(e.at)}</div>
            </div>
            <div>
                <div><strong>${H}</strong>${r.length>1&&i?n` <span class="muted small">· ${i.name}</span>`:l}</div>
                <div class=${V?"suspected":""}>${this.summary(e)}</div>
                ${e.type==="firmware_changed"?n`<div class="small">${_(this.ctx,{view:"diagnosis",stop:"coordinator"},t.t("event.firmware.compare"))}</div>`:l}
                <div class="muted small">${t.t(`event.certainty.${V?"suspected":"observed"}`)}</div>
                ${s.length?n`<div class="devices">
                              ${s.map(L=>o1(this.ctx,e.instance_id,L,z(t,o.get(L)??null,L)))}
                              ${e.devices.length>s.length?n`<span class="muted">${t.t("events.more_devices",{count:t.number(e.devices.length-s.length)})}</span>`:l}
                          </div>`:l}
            </div>
        </div>`}};E5.styles=[x,v`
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
        `];function y9(a){return a?a==="weak"?"warn":"ok":"unknown"}function w9(a){return a?{weak:1,medium:2,good:3,strong:4}[a]:0}function d1(a,C){return C?C.kind==="coordinator"?a.t("route.node.coordinator"):C.kind==="unresolved"?a.t("route.node.unresolved",{address:C.id.replace(/^nwk:/,"")}):z(a,C.name,C.ieee??C.id):a.t("route.node.unknown")}function q1(a,C){return C.length===0?a.t("route.chain.direct"):C.map(e=>d1(a,e)).join(" → ")}function O3(a,C){return a.t(`route.reliability.${C}`)}function k9(a){switch(a){case"confirmed":return"ok";case"possibly_stale":case"suspected":return"info";case"contradictory":return"warn";default:return"unknown"}}function B5(a,C){return C?a.textOr(`route.source.${C}`,C):a.t("route.source.none")}function E2(a,C){return C&&a.has(`route.why.${C}`)?a.t(`route.why.${C}`):a.t("route.why.unknown")}function _9(a,C,e){if(C.unknown)return C.unknown_hops===null?a.t("route.unknown_hops_none"):a.t("route.unknown_hops",{count:a.number(C.unknown_hops)});let t=[O3(a,C.reliability)];return C.source&&t.push(B5(a,C.source)),C.estimated&&t.push(a.t("route.estimated_hops")),C.observed_at!==null&&t.push(a.ago(C.observed_at,e)),t.join(" · ")}function $9(a,C){let e=C.hops;if(e.state==="not_supported")return a.t("route.hops.not_supported");if(e.value===null)return a.t("route.hops.no_data");let t=Math.max(0,e.value-1);return`${a.t("route.hops.value",{hops:a.number(e.value),relays:a.number(t)})} · ${a.t(`route.hops.source.${e.source??"estimated"}`)}`}function T9(a){let C=[...a.history.chains.map(e=>e.hops),...(a.hops.distribution??[]).map(e=>e.hops)];return C.length===0?null:[Math.min(...C),Math.max(...C)]}function O9(a){let C=a.flatMap(e=>e.spans??[]);return C.length===0?null:Math.max(...C.map(e=>e.end-e.start))}function R9(a){return{common:a.filter(C=>!C.rare),rare:a.filter(C=>C.rare)}}function B2(a,C){if(C==null)return a.t("value.missing");let e=C*100;if(e>0&&e<.05)return`< ${a.withUnit(.1,"unit.percent")}`;let t=e>0&&e<10?Math.round(e*10)/10:Math.round(e);return a.withUnit(t,"unit.percent")}function M7(a,C,e){return e<=C?0:Math.min(100,Math.max(0,(a-C)/(e-C)*100))}function z9(a,C,e=4){if(C<=a)return[];let t=(C-a)/e;return Array.from({length:e+1},(r,i)=>Math.round(a+i*t))}function P9(a,C=5){return a.state!=="ok"?[]:a.routers.filter(e=>(e.observed??0)>0).slice(0,C)}function c7(a,C){return C===null||a.devices_with_path_data<=0?null:C/a.devices_with_path_data}var et={critical:"bad",warning:"warn",normal:"ok"},D2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.period="24h";this.onPeriod=e=>{this.period=e.detail}}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod)}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.query("device/history",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})),r=t.data,i=e.t(`metrics.period.${this.period}`);return n`<azd-card .heading=${e.t("history.title")}>
            <p class="muted small">${e.t("history.subtitle",{period:i})}</p>
            ${r?r.entries.length===0?n`<div data-empty>
                            <p>${e.t("history.empty")}</p>
                            <p class="muted small">${e.t("history.empty_help")}</p>
                        </div>`:n`<ul class="history ${t.stale?"stale":""}">
                            ${r.entries.map(o=>this.renderEntry(o,r.generated_at))}
                        </ul>`:Z(this.ctx,t.error)}
            ${r?.truncated?n`<p class="muted small note">${e.t("history.truncated",{n:e.number(r.entries.length)})}</p>`:l}
            ${r&&!r.joins_complete?n`<p class="muted small note" data-joins-partial>${e.t("history.joins_partial")}</p>`:l}
        </azd-card>`}renderEntry(e,t){let{i18n:r}=this.ctx,i=this.line(e);return n`<li data-kind=${e.kind}>
            <div>
                <div><time datetime=${new Date(e.at).toISOString()}>${r.dateTime(e.at)}</time></div>
                <div class="muted small">${r.ago(e.at,t)}</div>
            </div>
            <div class="what">
                ${m1(i.tone)}
                <div>
                    <strong>${i.title}</strong>
                    <div class=${i.suspected?"suspected":""}>
                        ${i.text}${i.suspected?` ${r.t("diag.suspected")}`:""}
                    </div>
                    ${i.link?n`<div class="small">${i.link}</div>`:l}
                </div>
            </div>
        </li>`}line(e){let{i18n:t}=this.ctx;switch(e.kind){case"event":{let r=e.event,i=r.details??{},o=r.type==="rating_changed"?et[String(i.to_level)]??"unknown":["mass_outage","test_failed","pairing_failed"].includes(r.type)?"warn":"unknown",H=s=>$(this.ctx,"event.level",String(s??"")),V=r.type==="rating_changed"&&i.category!=="removed"?t.t("history.rating.text",{from:H(i.from_level),to:H(i.to_level)}):l7(this.ctx,r);return{title:$(this.ctx,"event.type",r.type),text:V,tone:o,suspected:r.certainty==="suspected"}}case"availability":return{title:t.t(`history.availability.${e.state}`),text:t.t("history.availability.note"),tone:e.state==="online"?"ok":"warn"};case"route_changed":return{title:t.t("history.route.title"),text:t.t("history.route.text",{from:q1(t,e.from),to:q1(t,e.to),hops_from:t.number(e.hops_from),hops_to:t.number(e.hops_to)}),tone:"unknown"};case"parent_changed":return{title:t.t(e.previous?"history.parent.changed":"history.parent.first"),text:e.previous?t.t("history.parent.text",{from:d1(t,e.previous),to:d1(t,e.parent)}):t.t("history.parent.first_text",{to:d1(t,e.parent)}),tone:"unknown"};case"joined":return{title:t.t("history.joined.title"),text:t.t("history.joined.text",{parent:d1(t,e.parent)}),tone:"unknown"};case"test":return this.testLine(e)}}testLine(e){let{i18n:t}=this.ctx,r=_(this.ctx,{view:"tests",taskId:e.task_id},t.t("history.test.open")),i=$(this.ctx,"task.type",e.test);if(e.total===null||e.total===void 0||e.total===0){let L=e.task_reason?.code??e.state;return{title:i,text:t.t("history.test.no_answers",{state:$(this.ctx,"history.test.state",L)}),tone:"unknown",link:r}}let o={answered:t.number(e.answered??0),total:t.number(e.total)},H=e.median_ms===null?"":t.t("history.test.median",{ms:t.withUnit(e.median_ms,"unit.ms")}),V=e.reason?.code?t.t("history.test.reason",{reason:$(this.ctx,"read.reason",e.reason.code)}):"",s=e.passed===!0?"history.test.passed":e.passed===!1?"history.test.failed":"history.test.unrated";return{title:i,text:`${t.t(s,o)}${H}${e.passed===!0?"":V}`,tone:e.passed===!0?"ok":e.passed===!1?"warn":"unknown",link:r}}};D2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},period:{state:!0}},D2.styles=[x,v`
            ul.history {
                list-style: none;
                margin: 0;
                padding: 0;
            }
            ul.history > li {
                display: grid;
                grid-template-columns: minmax(130px, auto) minmax(0, 1fr);
                gap: 2px 16px;
                padding: 10px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            ul.history > li:last-child {
                border-bottom: none;
            }
            .what {
                display: flex;
                align-items: baseline;
                gap: 8px;
                min-width: 0;
            }
            .what > div {
                min-width: 0;
                overflow-wrap: anywhere;
            }
            .suspected {
                font-style: italic;
            }
            .note {
                margin: 12px 0 0;
            }
            @media (max-width: 600px) {
                ul.history > li {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `];var D5=v`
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
`;function F5(a,C){let e=w9(C);return n`<span class="lqi ${y9(C)}" aria-hidden="true"
            >${[1,2,3,4].map(t=>n`<i class=${t<=e?"on":""}></i>`)}</span
        ><span class="visually-hidden">${C?a.t(`route.lqi.${C}`):""}</span>`}var E9=5;function F2(a,C,e,t){let r=M7(a,e,t);return $1(C===null?{left:`${r}%`}:{left:`${r}%`,width:`${M7(C,e,t)-r}%`})}function tt(a,C){if(!C?.exact||C.segment.unknown&&C.segment.unknown_hops===null)return a.t("route.node.relay_unnumbered");let e=C.segment.unknown?C.segment.unknown_hops??1:1;return a.t("route.node.relay",{n:a.number(C.hop+e-1)})}var I2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.period="24h";this.selected=null;this.allChanges=!1;this.onPeriod=e=>{this.period=e.detail,this.selected=null}}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod)}willUpdate(e){(e.has("ieee")&&e.get("ieee")!==void 0||e.has("instanceId")&&e.get("instanceId")!==void 0)&&(this.selected=null,this.allChanges=!1),super.willUpdate(e)}source(){let e={instance_id:this.instanceId,ieee:this.ieee};return this.period!=="24h"&&(e.period=this.period),this.watch(this.ctx.store.query("routing/device",e))}renderSafe(){let{i18n:e}=this.ctx,t=this.source(),r=t.data;return n`<azd-card>
            <div class="top">
                <div>
                    <h2>${e.t("route.title")}</h2>
                    <p class="muted small">
                        ${e.t("route.subtitle")}${r?` · ${e.t("state.as_of",{time:e.dateTime(r.generated_at)})}`:""}
                    </p>
                </div>
            </div>
            ${r?this.renderData(r,t.stale):this.renderWaiting(t)}
        </azd-card>`}renderWaiting(e){return Z(this.ctx,e.error,{failed:"route.load_failed"})}renderData(e,t){let{i18n:r}=this.ctx,i=this.selected===null?void 0:e.history.chains[this.selected];return n`<div class=${t?"stale":""}>
            ${this.renderBanners(e,i)}
            <div class="layout">
                <div>${i?this.renderChainPath(e,i):this.renderPath(e)}</div>
                <div>${this.renderFacts(e)} ${this.renderTiles(e)}</div>
            </div>
            ${R2(this.ctx,this.instanceId,this.ieee,"route",this.deviceNames(this.instanceId))}
            ${this.renderHistory(e)} ${this.renderChanges(e.history.changes)}
            <p class="muted small note">${r.t("route.sources_note")}</p>
        </div>`}renderBanners(e,t){let{i18n:r}=this.ctx,i=[];t&&i.push(R("info",I,n`${r.t("route.selected_banner",{from:r.dateTime(t.spans?.[t.spans.length-1]?.start??t.first),to:r.dateTime(t.spans?.[t.spans.length-1]?.end??t.last)})}
                    <div><button class="btn secondary" type="button" @click=${()=>this.selected=null}>${r.t("route.show_current")}</button></div>`)),e.auto_period&&i.push(R("warn",G,r.t("route.auto_period",{changes:r.number(e.auto_period.changes)}))),e.history.banner&&e.history.deviating_pct!==null&&i.push(R("info",I,r.t("route.deviates_banner",{minutes:r.number(e.history.minutes_deviating),pct:r.number(e.history.deviating_pct)})));let o=e.parent.hint;return e.parent.applicable&&o?.code==="parent_unknown"&&i.push(R("info",I,r.t(e.parent.child_entries?.state==="not_reported"?"route.parent_hint_tables":"route.parent_hint",{heard:o.last_heard?r.ago(o.last_heard,e.generated_at):r.t("diag.unknown_time")}))),!e.history.complete&&e.history.raw_from&&e.history.raw_from>e.start&&i.push(R("info",I,r.t("route.history_incomplete",{from:r.dateTime(e.history.raw_from)}))),e.hops.state==="not_supported"&&i.push(R("info",I,r.t("route.not_supported"))),n`${i}`}nodeRole(e,t,r,i,o){let{i18n:H}=this.ctx;if(r===0){let d=e.role?H.t(`route.role.${e.role}`):H.t("route.role.unknown");return n`${H.t("route.node.device_line",{role:d})}`}if(i&&t.kind==="coordinator")return n`${H.t("route.node.target")}`;let V=e.parent,s=r===1&&V.applicable&&V.value!==null&&V.value===t.id,L=i?l:e.last_hop.latest?.value===t.id?n`<span>${H.t("route.node.last_hop")}</span>`:l;return n`${s?n`<span class="tag ${V.reliability==="suspected"?"info":""}"
                      >${V.reliability==="suspected"?H.t("route.parent_presumed"):H.t("route.parent")}</span
                  >`:l}<span>${tt(H,o)}</span>${L}`}renderNodes(e,t,r){let{i18n:i}=this.ctx;return n`<ol class="path" aria-label=${i.t("route.path_label")}>
            ${t.map((o,H)=>{let V=H===t.length-1,s=H===1&&e.parent.applicable&&e.parent.value===o.id,L=H===0?"device":o.kind==="coordinator"?"coordinator":s?"parent":"";return n`<li class="node">
                        <span class="dot-node ${L}" aria-hidden="true"></span>
                        <div>
                            <div class="node-name">${d1(i,o)}</div>
                            <div class="node-role">${this.nodeRole(e,o,H,V,r[H-1])}</div>
                        </div>
                    </li>
                    ${V?l:this.renderSection(e,r[H])}`})}
        </ol>`}renderPath(e){let t=e.path,r=1,i=!0,o=t.segments.map(H=>{let V={segment:H,hop:r,exact:i};return H.unknown&&H.unknown_hops===null&&(i=!1),r+=H.unknown?H.unknown_hops??1:1,V});return this.renderNodes(e,t.nodes,o)}renderChainPath(e,t){let r=e.path.nodes[0]??{id:e.ieee,ieee:e.ieee,name:e.name,kind:"device"},i=e.path.nodes[e.path.nodes.length-1]??{id:"coordinator",ieee:null,name:null,kind:"coordinator"},o=[r,...t.nodes,i],H=t.record_times?.[t.record_times.length-1]??t.last,V=o.slice(0,-1).map((s,L)=>({hop:L+1,exact:!0,segment:{from:s.id,to:o[L+1]?.id??"",from_node:s,to_node:o[L+1],source:"route_record",observed_at:H,age_ms:null,reliability:"confirmed",claims:[],conflicts:[],unknown:!1,unknown_hops:null,link:{state:"unknown",reason:"needs_neighbor_or_routing_table"}}}));return this.renderNodes(e,o,V)}renderSection(e,t){if(!t)return l;let{i18n:r}=this.ctx,i=t.segment,o=i.unknown&&i.unknown_hops&&i.unknown_hops>1,H=t.exact?o?r.t("route.hops_label",{from:r.number(t.hop),to:r.number(t.hop+(i.unknown_hops??1)-1)}):r.t("route.hop_label",{n:r.number(t.hop)}):r.t("route.hop_label_unnumbered"),V=k9(i.reliability);return n`<li class="section" aria-label=${H}>
            <span class="line ${i.unknown?"unknown":""}" aria-hidden="true"></span>
            <div class="body">
                <div class="hop">${H}</div>
                ${i.unknown?n`<div>${r.t("route.section_unknown",{why:r.t(`route.why.${e.path.kind==="unknown"?"no_path_data":"no_route_record"}`)})}</div>`:this.renderLink(i.link,i,e.generated_at)}
                <span class="origin ${V}">${_9(r,i,e.generated_at)}</span>
                ${i.reliability==="contradictory"&&i.claims.length?n`<ul class="claims">
                              ${i.claims.map(s=>n`<li>
                                      ${r.t("route.claim",{source:B5(r,s.source),value:this.valueName(e,s.value),time:r.ago(s.observed_at,e.generated_at)})}
                                  </li>`)}
                          </ul>`:l}
            </div>
        </li>`}valueName(e,t){let{i18n:r}=this.ctx;return t==="self"?r.t("route.direct"):d1(r,this.nodeOf(e,t))}nodeOf(e,t){return[...e.path.nodes,...e.route?.relays??[],...e.history.chains.flatMap(i=>i.nodes)].find(i=>i.id===t)??(t==="coordinator"?{id:t,ieee:null,name:null,kind:"coordinator"}:{id:t,ieee:t.startsWith("0x")?t:null,name:null,kind:t.startsWith("nwk:")?"unresolved":"relay"})}renderLink(e,t,r){let{i18n:i}=this.ctx;if(e.state==="ok"&&typeof e.lqi=="number"){let o=d1(i,t.to_node),H=d1(i,t.from_node),V=t.to_node.kind==="coordinator"?N1(this.ctx,this.instanceId,this.ieee,t.from_node.ieee):null,s=n`${F5(i,e.level)}
                <strong>${i.t("route.lqi_value",{value:i.number(e.lqi)})}</strong>
                ${e.level?i.t(`route.lqi.${e.level}`):l}${O2(this.ctx,V,r)}`;if(e.source==="neighbor_table"){let L=e.by??{},d=(c,M,p)=>{let m=L[c.ieee??c.id];return typeof m=="number"?i.t("route.link.hears",{owner:p,other:M,value:i.number(m)}):i.t("route.link.not_reported",{owner:p,other:M})};return n`<div>
                    ${s} · ${i.t("route.link.weaker")}
                    <div class="small">${d(t.to_node,H,o)} · ${d(t.from_node,o,H)}</div>
                    <div class="small muted">
                        ${i.t("route.link.table_origin",{ago:e.observed_at?i.ago(e.observed_at,r):i.t("diag.unknown_time")})}
                    </div>
                </div>`}return n`<div>
                ${s} · ${i.t("route.receiver_hears",{receiver:o,sender:H})}
                <span class="reverse">· ${i.t("route.reverse_unknown")}</span>
                <div class="small muted">
                    ${i.t("route.link.coordinator_origin",{count:i.number(e.n??0)})}
                </div>
            </div>`}return n`<div>
            ${F5(i,null)} ${i.t("route.signal_unknown")}
            <span class="muted">(${E2(i,e.reason)})</span>
        </div>`}renderFacts(e){let{i18n:t}=this.ctx,r=e.route,i=e.path;return n`<dl class="facts">
            <dt>${t.t("route.fact.path")}</dt>
            <dd>
                ${this.pathText(e)}
                <span class="sub">${t.t("route.fact.direction")}</span>
                ${i.route_superseded&&r?n`<span class="sub">${t.t("route.fact.superseded",{chain:q1(t,r.relays)})}</span>`:l}
            </dd>
            <dt>${t.t("route.fact.hops")}</dt>
            <dd>${$9(t,e)}</dd>
            <dt>${t.t("route.fact.parent")}</dt>
            <dd>${this.renderParent(e)}</dd>
            <dt>${t.t("route.fact.last_hop")}</dt>
            <dd>${this.renderLastHop(e)}</dd>
            <dt>${t.t("route.fact.signal")}</dt>
            <dd>${this.signalFact(e)}</dd>
            ${e.route_searches.count>0?n`<dt>${t.t("route.fact.searches")}</dt>
                          <dd>${t.t("route.fact.searches_value",{count:t.number(e.route_searches.count)})}</dd>`:l}
        </dl>`}pathText(e){let{i18n:t}=this.ctx,r=e.route;return e.path.kind==="route_record"&&r?t.t("route.fact.path_route",{time:t.dateTime(r.observed_at),ago:t.ago(r.observed_at,e.generated_at)}):e.path.kind==="last_hop"?t.t("route.fact.path_last_hop"):t.t("route.fact.path_unknown")}fitsKey(e){let t=e.last_hop.latest,r=e.route;if(!t||!r)return null;if(r.stale_reason)return"route.fact.differs";let i=r.relays[r.relays.length-1]?.id;return t.value===i||t.value==="self"&&!i?"route.fact.fits":t.observed_at<=r.observed_at?"route.fact.older":"route.fact.differs_now"}renderParent(e){let{i18n:t}=this.ctx,r=e.generated_at,i=e.parent;return i.applicable?i.value!==null?n`${d1(t,i.node)}
                <span class="sub"
                    >${O3(t,i.reliability)} · ${B5(t,i.source)}${i.observed_at?` · ${t.ago(i.observed_at,r)}`:""}</span
                >
                ${i.suspected_reason?n`<span class="sub">${t.t(`route.suspected.${i.suspected_reason}`)}</span>`:l}`:n`${O3(t,i.reliability)}
            <span class="sub"
                >${i.reliability==="contradictory"?(i.claims??[]).map(o=>t.t("route.claim",{source:B5(t,o.source),value:this.valueName(e,o.value),time:t.ago(o.observed_at,r)})).join(" · "):t.t("route.fact.parent_none")}</span
            >`:t.t("route.fact.parent_na")}renderLastHop(e){let{i18n:t}=this.ctx,r=e.last_hop.latest;if(e.last_hop.state==="not_supported")return t.t("route.hops.not_supported");if(!r)return t.t("route.hops.no_data");let i=this.fitsKey(e);return n`${this.valueName(e,r.value)} ·
            ${t.ago(r.observed_at,e.generated_at)}
            ${i===null?l:n`<span class="sub">${t.t(i)}</span>`}`}signalFact(e){let{i18n:t}=this.ctx,r=e.path.segments,i=r.filter(H=>H.link.state==="ok").length;if(r.length&&i>0)return n`${t.t("route.fact.signal_measured",{count:t.number(i),total:t.number(r.length)})}`;let o=r.find(H=>!H.unknown)?.link.reason??"needs_neighbor_or_routing_table";return n`${t.t("route.signal_unknown")}<span class="sub">${E2(t,o)}</span>`}renderTiles(e){let{i18n:t}=this.ctx,r=T9(e),i=O9(e.history.chains),o=e.history.changes.length,H=(s,L,d)=>n`<div class="tile"><div class="label">${s}</div><div class="value">${L}</div><div class="sub">${d}</div></div>`,V=t.t("value.missing");return n`<div class="tiles">
            ${H(t.t("route.tile.chains"),t.number(e.history.chains.length),t.t("route.tile.chains_sub"))}
            ${H(t.t("route.tile.changes"),o>=50?t.t("route.tile.changes_many",{count:t.number(o)}):t.number(o),t.t("route.tile.changes_sub",{period:this.periodName(e)}))}
            ${H(t.t("route.tile.hops"),r?r[0]===r[1]?t.number(r[0]):`${t.number(r[0])}–${t.number(r[1])}`:V,t.t("route.tile.hops_sub"))}
            ${H(t.t("route.tile.phase"),i===null?V:T1(t,i),t.t("route.tile.phase_sub"))}
        </div>`}periodName(e){let{i18n:t}=this.ctx;return e.period?t.t(`route.period.${e.period}`):t.t("route.period.custom")}renderHistory(e){let{i18n:t}=this.ctx,r=e.history,{start:i,end:o}=e,{common:H,rare:V}=R9(r.chains),s=z9(i,o),L=r.chains.length===0?r.last_hops??[]:[];return n`<h3>
                ${t.t("route.history")}
                <span class="muted small">${t.t("route.history_range",{from:t.dateTime(i),to:t.dateTime(o)})}</span>
            </h3>
            <div class="rows">
                ${r.unknown_before&&r.chains.length?this.trackRow(n`${t.t("route.before_first")}<span class="sub">${T1(t,r.unknown_before)}</span>`,n`<span class="span unknown" style=${F2(i,i+r.unknown_before,i,o)}></span>`,t.t("route.before_first")):l}
                ${H.map(d=>this.chainRow(e,d))}
                ${V.length?n`<details class="rare">
                              <summary>${t.t("route.rare",{count:t.number(V.length)})}</summary>
                              <div class="rows">${V.map(d=>this.chainRow(e,d))}</div>
                          </details>`:l}
                ${L.map(d=>this.lastHopRow(e,d))}
                ${r.chains.length===0&&L.length===0?n`<p class="muted">${t.t("route.history_empty")}</p>`:l}
                ${r.minutes_with_frames>0&&r.chains.length?this.stripeRow(e):l}
                ${this.trackRow(n``,n``,"",n`<div class="axis" aria-hidden="true">
                        ${s.map(d=>n`<span style=${F2(d,null,i,o)}>${this.time(d,o-i)}</span>`)}
                    </div>`)}
            </div>
            ${this.renderLegend(e,L.length>0)}`}time(e,t){let r=new Date(e),i=t>2*864e5?{day:"2-digit",month:"2-digit"}:{hour:"2-digit",minute:"2-digit"};return r.toLocaleString(this.ctx.i18n.language,i)}trackRow(e,t,r,i){return n`<div class="track-row">
            <div class="track-label">${e}</div>
            ${i??n`<div class="track" role="img" aria-label=${r}>${t}</div>`}
        </div>`}chainRow(e,t){let{i18n:r}=this.ctx,i=e.history.chains.indexOf(t),o=q1(r,t.nodes),H=r.t("route.chain_line",{hops:r.number(t.hops),share:B2(r,t.share),records:r.number(t.records),time:T1(r,t.duration_ms)}),V=this.selected===i,{start:s,end:L}=e,d=n`${(t.spans??[]).map(M=>n`<span
                    class="span ${t.current?"current":""}"
                    style=${F2(M.start,M.end,s,L)}
                ></span>`)}${(t.record_times??[]).map(M=>n`<span class="record" style=${F2(M,null,s,L)}></span>`)}`,c=n`${t.current?n`<span>${o}</span>`:n`<button type="button" aria-pressed=${V?"true":"false"} title=${r.t("route.select_chain")} @click=${()=>this.selected=V?null:i}>
                      ${o}
                  </button>`}
            ${t.current?n`<span class="tag">${r.t("route.current")}</span>`:l}
            ${V?n`<span class="tag info">${r.t("route.selected")}</span>`:l}
            <span class="sub">${H}</span>`;return n`<div class="track-row">
            <div class="track-label">${c}</div>
            <div class="track ${V?"selected":""}" role="img" aria-label=${`${o}: ${H}`}>${d}</div>
        </div>`}lastHopRow(e,t){let{i18n:r}=this.ctx,{start:i,end:o}=e,H=t.value==="self"?r.t("route.direct"):r.t("route.via_last_hop",{name:d1(r,t.node)}),V=r.t("route.last_hop_line",{count:r.number(t.count),time:r.dateTime(t.last)});return this.trackRow(n`${H}<span class="sub">${V}</span>`,n`${t.minutes.map(s=>n`<span class="span" style=${F2(s,s+6e4,i,o)}></span>`)}`,`${H}: ${V}`)}stripeRow(e){let{i18n:t}=this.ctx,r=e.history,{start:i,end:o}=e,H=t.t("route.stripe_line",{minutes:t.number(r.minutes_with_frames),deviating:t.number(r.minutes_deviating)});return this.trackRow(n`${t.t("route.stripe")}<span class="sub">${H}</span>`,n`${r.stripe.filter(V=>V.state!=="no_data").map(V=>n`<span
                            class="run ${V.state}"
                            style=${F2(V.start,V.end,i,o)}
                        ></span>`)}`,`${t.t("route.stripe")}: ${H}`)}renderLegend(e,t){let{i18n:r}=this.ctx;return t?n`<div class="legend"><span><i class="former"></i>${r.t("route.legend.last_hop_minute")}</span><span>${r.t("route.legend.no_chain")}</span></div>`:e.history.chains.length===0?n``:n`<div class="legend">
            <span><i class="current"></i>${r.t("route.legend.current")}</span>
            <span><i class="former"></i>${r.t("route.legend.former")}</span>
            <span>○ ${r.t("route.legend.record")}</span>
            <span><i class="unknown"></i>${r.t("route.legend.unknown")}</span>
            <span><i class="match"></i>${r.t("route.legend.match")}</span>
            <span><i class="deviates"></i>${r.t("route.legend.deviates")}</span>
            <span><i class="no_route"></i>${r.t("route.legend.no_route")}</span>
        </div>`}renderChanges(e){let{i18n:t}=this.ctx;if(e.length===0)return l;let i=(this.allChanges?e:e.slice(0,E9)).map((H,V)=>({c:H,before:e[V+1]})),o=(H,V,s)=>({label:t.t(`route.changes.${H}`),cell:V,cls:s,named:!0});return n`<h3>${t.t("route.changes")}</h3>
            <div class="table-scroll">
                ${H2("changes stack",[o("time",({c:H})=>t.dateTime(H.at)),o("from",({c:H})=>q1(t,H.from)),o("to",({c:H})=>q1(t,H.to)),o("held",({c:H,before:V})=>V?T1(t,H.at-V.at):t.t("value.missing"),"num")],i)}
            </div>
            ${e.length>E9?n`<button class="link" type="button" aria-expanded=${this.allChanges?"true":"false"} @click=${()=>this.allChanges=!this.allChanges}>
                          ${this.allChanges?t.t("route.changes.less"):t.t("route.changes.all",{count:t.number(e.length)})}
                      </button>`:l}`}};I2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},period:{state:!0},selected:{state:!0},allChanges:{state:!0}},I2.styles=[x,D5,v`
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
        `];var rt=5,it=["attention","watch","insufficient","ok"],Ct={critical:l1,warning:G,watch:M1,insufficient:v1,ok:A1};function I5(a,C){return n`<span class="chip cat ${d9(C)}" data-category=${C}
        ><svg viewBox="0 0 24 24" aria-hidden="true"><path d=${Ct[C]}></path></svg>${a.i18n.t(`diag.category.${C}`)}</span
    >`}var N5=v`
    .chip.cat {
        white-space: nowrap;
        /* Beside a long name that wraps, the chip keeps its own height. */
        align-self: start;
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
`;function n2(a,C,e,t=!0){return a.store.query("diagnostics/evaluate",{instance_id:C,period:e,include_devices:t})}var K={search:"",shown:{},okOpen:!1,focusKey:"",opened:null};function p7(a,C,e,t){let r=`${C}/${e}`;K.opened={key:r,from:t},K.focusKey=t.view==="diagnosis"?r:"";let i=t.view==="diagnosis"?t.filter:void 0;a.navigate({view:"diagnosis",stop:"devices",instanceId:C,ieee:e,...i?{filter:i}:{}})}var N2=class extends h{constructor(){super(...arguments);this.route={view:"diagnosis",stop:"devices"};this.period="24h";this.zsNotes=new Map;this.onPeriod=e=>{let t=e.detail;t!==this.period&&(this.period=t)}}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod),K.focusKey=""}updated(e){super.updated(e),!this.route.ieee&&K.focusKey&&((this.renderRoot.querySelector(`a.row[data-key="${CSS.escape(K.focusKey)}"]`)??this.renderRoot.querySelector("input.search"))?.focus(),K.focusKey="")}periodText(){return this.ctx.i18n.t("diag.period",{period:this.ctx.i18n.t(`metrics.period.short.${this.period}`)})}renderSafe(){let{i18n:e,store:t}=this.ctx,r=t.status.state;if(!r.data)return this.waiting(r);let i=x1(this.ctx);if(i.length===0)return n`<p class="muted empty">${e.t("devices.no_instances")}</p>`;let o=i.map(c=>({instance:c,state:this.watch(n2(this.ctx,c.id,this.period))})),H=k3(o.map(c=>c.state.data?.counts));this.zsNotes=new Map(i.flatMap(c=>[...f9(this.ctx,c.id)].map(([M,p])=>[`${c.id}/${M}`,p])));let V=o.flatMap(({instance:c,state:M})=>(M.data?.devices??[]).map(p=>({instance:c,device:p}))).sort((c,M)=>h1.indexOf(c.device.category)-h1.indexOf(M.device.category)),s=o.some(c=>c.state.loading),L=o.filter(c=>c.state.data===void 0),d=this.route.ieee?V.find(c=>c.instance.id===this.route.instanceId&&c.device.ieee===this.route.ieee):void 0;return n`
            <azd-card>${this.renderHead(o.map(c=>c.state),H,s)}</azd-card>
            ${this.renderStops(H,o.some(c=>c.state.data===void 0&&c.state.error&&!c.state.loading),i)}
            ${this.route.stop==="routers"?n`<azd-routers .ctx=${this.ctx} .rev=${this.rev} .period=${this.period}></azd-routers>`:this.route.stop==="coordinator"?n`<azd-coordinator .ctx=${this.ctx} .rev=${this.rev}></azd-coordinator>`:n`${L.map(({instance:c,state:M})=>n`<azd-card>${this.waiting(M,i.length>1?c.name:"")}</azd-card>`)}
                      ${L.length===o.length?l:n`<azd-card class=${s?"busy":""} aria-busy=${s?"true":"false"}>${this.renderList(V,i.length>1)}</azd-card>`}`}
            ${this.route.ieee?n`<azd-diagnosis-sheet
                          .ctx=${this.ctx}
                          .rev=${this.rev}
                          .row=${d??null}
                          .loading=${L.length>0}
                          .periodText=${this.periodText()}
                          .instanceId=${this.route.instanceId??""}
                          .ieee=${this.route.ieee}
                          @sheet-close=${()=>this.closePanel()}
                      ></azd-diagnosis-sheet>`:l}
        `}waiting(e,t=""){return Z(this.ctx,e.error,{failed:"diag.load_failed",prefix:t?`${t}: `:""})}renderHead(e,t,r){let{i18n:i}=this.ctx,o=e.every(u=>u.data!==void 0),H=!o&&e.some(u=>u.data===void 0&&u.error&&!u.loading),V=L9(t),s={attention:l1,watch:M1,ok:A1,none:v1}[V],L=Math.max(0,...e.map(u=>u.data?.generated_at??0)),d=e.map(u=>u.data?.restart).find(Boolean),c=e.reduce((u,A)=>u+(A.data?.findings.length??0),0),M=e.reduce((u,A)=>u+(A.data?.before_restart??0),0),p=H?i.t("diag.load_failed"):i.t("state.loading"),m=o?V==="none"?i.t("diag.verdict.none_line"):i.t("diag.verdict.line",{critical:i.number(t?.critical??0),warning:i.number(t?.warning??0),watch:i.number(t?.watch??0),ok:i.number(t?.ok??0),insufficient:i.number(t?.insufficient??0)}):p;return n`<div class="head">
            <div class="verdict" aria-busy=${r?"true":"false"}>
                <azd-icon class=${o?V:"none"} .path=${s}></azd-icon>
                <div>
                    <h2>${o?i.t(`diag.verdict.${V}`):p}</h2>
                    <p class="muted small">${m}</p>
                    <p class="muted small">
                        ${this.periodText()}${L?` · ${i.t("state.as_of",{time:i.dateTime(L)})}`:""}
                        ${d?n` · ${i.t("diag.restart",{time:i.dateTime(d.at),cause:i.t(`diag.restart.${d.cause}`)})}`:l}
                        ${M>0?n` · <span data-before-restart>${i.t("diag.before_restart.count",{count:i.number(M)})}</span>`:l}
                        ${c>0?n` · ${i.t("diag.findings",{count:i.number(c)})}`:l}
                    </p>
                </div>
            </div>
        </div>`}renderStops(e,t,r){let{i18n:i}=this.ctx,o={view:"diagnosis",stop:"devices"},H={view:"diagnosis",stop:"routers"},V=r.map(M=>this.watch(this.ctx.store.query("routing/routers",{instance_id:M.id,period:this.period}))),s=V.map(M=>M.data),L=s.filter(M=>M?.state==="ok"),d=V.some(M=>M.error&&!M.data)?i.t("routers.load_failed"):s.every(M=>M!==void 0)?L.length===0?i.t(`routers.state.${s[0]?.state??"no_data"}`):i.t("diag.stop.routers.line",{routers:i.number(L.reduce((M,p)=>M+(p?.routers.filter(m=>(m.observed??0)>0).length??0),0)),bottlenecks:i.number(L.reduce((M,p)=>M+(p?.bottlenecks.length??0),0))}):i.t("state.loading"),c=e?i.t("diag.stop.devices.line",{attention:i.number(e.critical+e.warning),watch:i.number(e.watch)}):i.t(t?"diag.load_failed":"state.loading");return n`<nav class="stops" aria-label=${i.t("diag.stops")}>
            <a
                href=${P(o,this.ctx.platform.basePath)}
                aria-current=${this.route.stop==="devices"?"page":"false"}
                @click=${M=>a1(this.ctx,M,o)}
            >
                <azd-icon .path=${y1}></azd-icon>
                <span>
                    <strong>${i.t("diag.stop.devices")}</strong>
                    <span class="line">${c}</span>
                </span>
            </a>
            <a
                href=${P(H,this.ctx.platform.basePath)}
                aria-current=${this.route.stop==="routers"?"page":"false"}
                @click=${M=>a1(this.ctx,M,H)}
            >
                <azd-icon .path=${i2}></azd-icon>
                <span>
                    <strong>${i.t("diag.stop.routers")}</strong>
                    <span class="line">${d}</span>
                </span>
            </a>
            ${n9(this.ctx,r,this.route.stop==="coordinator")}
        </nav>`}renderList(e,t){let{i18n:r}=this.ctx,i=this.route.filter,o=K.search.trim().toLowerCase(),H=e.filter(s=>i&&s.device.category!==i?!1:o?[s.device.name,s.device.ieee,t?s.instance.name:""].join(" ").toLowerCase().includes(o):!0),V=it.map(s=>({group:s,rows:H.filter(L=>l9(L.device.category)===s)})).filter(s=>s.rows.length>0);return n`
            ${i?n`<p class="filter-note">
                          ${r.t("diag.filtered",{category:r.t(`diag.category.${i}`)})}
                          ${_(this.ctx,{view:"diagnosis",stop:"devices"},r.t("diag.filter_clear"))}
                      </p>`:l}
            <div class="search-wrap">
                <azd-icon .path=${h5}></azd-icon>
                <input
                    class="search"
                    type="search"
                    .value=${K.search}
                    placeholder=${r.t("diag.search")}
                    aria-label=${r.t("diag.search")}
                    @input=${s=>{K.search=s.target.value,this.requestUpdate()}}
                    @keydown=${s=>{s.key==="Escape"&&K.search&&(s.preventDefault(),K.search="",s.target.value="",this.requestUpdate())}}
                />
            </div>
            <p class="muted small" aria-live="polite">
                ${r.t("diag.count",{shown:r.number(H.length),total:r.number(e.length)})}
            </p>
            ${e.length===0?n`<p class="muted empty">${r.t("diag.no_devices")}</p>`:H.length===0?n`<p class="muted empty">
                            ${r.t("diag.no_match")}
                            <button class="link" @click=${()=>this.clearSearch()}>${r.t("devices.reset_filters")}</button>
                        </p>`:V.map(s=>this.renderGroup(s.group,s.rows,t,!!o||!!i))}
        `}clearSearch(){K.search="",this.requestUpdate(),this.updateComplete.then(()=>this.renderRoot.querySelector("input.search")?.focus())}renderGroup(e,t,r,i){let{i18n:o}=this.ctx,H=n`<h3 id="g-${e}">${o.t(`diag.group.${e}`)} <span class="muted">(${o.number(t.length)})</span></h3>`;if(e==="ok"&&!i&&!K.okOpen)return n`<section class="group" aria-labelledby="g-${e}">
                ${H}
                <button class="link" aria-expanded="false" @click=${()=>this.openOk()}>
                    ${o.t("diag.ok_show",{count:o.number(t.length)})}
                </button>
            </section>`;let V=i||e==="ok"?t.length:K.shown[e]??rt,s=t.slice(0,V),L=t.length-s.length;return n`<section class="group" aria-labelledby="g-${e}">
            ${H}
            <ul class="rows">
                ${s.map(d=>n`<li>${this.renderRow(d,r)}</li>`)}
            </ul>
            ${L>0?n`<button class="link more" @click=${()=>this.showMore(e,V)}>
                          ${o.t("diag.more",{count:o.number(L)})}
                      </button>`:l}
        </section>`}showMore(e,t){K.shown[e]=Number.MAX_SAFE_INTEGER,this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelectorAll(`section[aria-labelledby="g-${e}"] a.row`)[t]?.focus()})}openOk(){K.okOpen=!0,this.requestUpdate(),this.updateComplete.then(()=>{this.renderRoot.querySelector('section[aria-labelledby="g-ok"] a.row')?.focus()})}renderRow(e,t){let{i18n:r}=this.ctx,i=e.device,o=_3(i),H=this.route.filter,V={view:"diagnosis",stop:"devices",instanceId:e.instance.id,ieee:i.ieee,...H?{filter:H}:{}},s=`${e.instance.id}/${i.ieee}`,L=i.category==="ok"?r.t("diag.ok_row"):o?z5(r,o.code):r.t(`diag.category.${i.category}`),d=i.category==="ok"?"":c9(r,o),c=m9(r,i,this.zsNotes.get(s)??[]);return n`<a
            class="row"
            data-key=${s}
            href=${P(V,this.ctx.platform.basePath)}
            @click=${M=>c1(M,()=>p7(this.ctx,e.instance.id,i.ieee,{view:"diagnosis",stop:this.route.stop??"devices",...H?{filter:H}:{}}))}
        >
            <span class="name">${z(r,i.name,i.ieee)}${t?n` <span class="muted small">· ${e.instance.name}</span>`:l}</span>
            ${I5(this.ctx,i.category)}
            <span class="why"
                >${L}${d?` · ${d}`:""}${i.before_restart?n` · <span class="muted" data-before-restart>${r.t("diag.before_restart")}</span>`:l}${c.length?n` · <span data-hints>${r.t("diag.hints_row",{list:c.join(", ")})}</span>`:l}</span
            >
        </a>`}closePanel(){let e=`${this.route.instanceId??""}/${this.route.ieee??""}`,t=K.opened?.key===e?K.opened.from:S5(this.route)??this.route;K.opened=null,K.focusKey=t.view==="diagnosis"?e:"",this.ctx.leave(t)}};N2.properties={...h.properties,route:{attribute:!1},period:{state:!0}},N2.styles=[x,N5,v`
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
        `];var q2=class extends h{constructor(){super(...arguments);this.row=null;this.loading=!1;this.settingsOpen=!1;this.periodText="";this.instanceId="";this.ieee="";this.level=null;this.beside=x3(()=>this.close())}firstUpdated(){let e=this.renderRoot.querySelector("dialog");e&&!e.open&&e.showModal()}deviceLevel(e){return this.level?.ieee!==e&&(this.level={kind:"device",ieee:e}),this.level}close(){this.dispatchEvent(new CustomEvent("sheet-close"))}renderSafe(){let{i18n:e}=this.ctx,t=this.row?.device,r=t?z(e,t.name,t.ieee):this.ieee;return n`<dialog
            aria-labelledby="sheet-title"
            @mousedown=${this.beside.mousedown}
            @click=${this.beside.click}
            @cancel=${i=>{i.preventDefault(),this.close()}}
        >
            <div class="inner">
                <div class="top">
                    <h2 id="sheet-title">${r}</h2>
                    <button class="icon-btn" aria-label=${e.t("action.close")} @click=${()=>this.close()}>
                        <azd-icon .path=${r2}></azd-icon>
                    </button>
                </div>
                ${t?this.renderBody(t):this.loading?n`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`:n`<p class="muted">${e.t("diag.not_rated")}</p>`}
            </div>
        </dialog>`}renderBody(e){let{i18n:t}=this.ctx,r=Date.now(),i=_3(e),o=$3(e),H=this.row?.instance.id??this.instanceId,V=this.ctx.store.query("diagnostics/config",{instance_id:H}),s=this.watch(V).data?.profiles,L=e.category==="ok"?t.t("diag.ok_sentence",{n:t.number(e.evidence.n)}):i?P5(t,i,this.periodText,r,!0):t.t(`diag.category.${e.category}`),d=A9(t,e),c=H7(t,e),M={view:"device",instanceId:H,ieee:e.ieee},p=e.profile.mode;return n`
            <div class="chips">${I5(this.ctx,e.category)}</div>
            ${c?n`<p class="banner info" data-before-restart>${c}</p>`:l}
            <p class="cause" data-cause>${L}</p>
            ${o.length?n`<ul class="more">
                          ${o.map(m=>n`<li>${P5(t,m,"",r,!0)}</li>`)}
                      </ul>`:l}
            ${e.recommendations.map(m=>n`<p class="banner info">${t.t(`diag.recommendation.${m.code}`)}</p>`)}
            ${e.excluded.length?n`<p class="muted small">
                          ${t.t("diag.excluded",{codes:e.excluded.map(m=>z5(t,m.code)).join(", ")})}
                      </p>`:l}
            ${d?n`<p class="muted small">${d}</p>`:l}
            <p class="muted small">
                ${t.t(`diag.rated_by.${p}`,{profile:O1(t,e.profile.id,s)})}
            </p>
            ${R2(this.ctx,H,e.ieee,"diagnosis",this.deviceNames(H))}
            <div class="links">
                ${_(this.ctx,M,t.t("diag.open_device"),"btn secondary")}
                ${_(this.ctx,{view:"map",instanceId:H,ieee:e.ieee},t.t("map.show_on_map"),"btn secondary")}
            </div>
            <details
                class="settings"
                ?open=${this.settingsOpen}
                @toggle=${m=>{this.isConnected&&(this.settingsOpen=m.target.open,this.requestUpdate())}}
            >
                <summary>${t.t("diag.settings.title")}</summary>
                ${this.settingsOpen?n`<azd-diag-settings
                              .ctx=${this.ctx}
                              .rev=${this.rev}
                              .instanceId=${H}
                              .level=${this.deviceLevel(e.ieee)}
                          ></azd-diag-settings>`:l}
            </details>
        `}};q2.properties={...h.properties,row:{attribute:!1},loading:{type:Boolean},periodText:{type:String},instanceId:{type:String},ieee:{type:String}},q2.styles=[x,N5,v`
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
        `];var W2=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.period="24h";this.sheetOpen=!1;this.onPeriod=e=>{this.period=e.detail}}async focusCause(){await this.updateComplete;let e=this.renderRoot.querySelector("[data-cause]")??this;e.scrollIntoView({block:"center"}),e.focus({preventScroll:!0})}connectedCallback(){super.connectedCallback(),this.period=e1(this.ctx?.platform.storage??void 0),window.addEventListener(W,this.onPeriod)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod)}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.query("diagnostics/evaluate",{instance_id:this.instanceId,ieee:this.ieee,period:this.period})),r={view:"diagnosis",stop:"devices",instanceId:this.instanceId,ieee:this.ieee},i=t.data?.devices?.[0],o;if(!t.data)o=t.error?n`<p class="error-box" role="alert">${e.t("diag.load_failed")}</p>`:n`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;else if(!i)o=n`<p class="muted">${e.t("diag.not_rated")}</p>`;else{let H=_3(i),V=e.t("diag.period",{period:e.t(`metrics.period.short.${this.period}`)}),s=H7(e,i),L=Date.now(),d=$3(i);o=n`<div class="chips">${I5(this.ctx,i.category)}</div>
                ${s?n`<p class="muted small" data-before-restart>${s}</p>`:l}
                <p data-cause tabindex="-1">
                    ${i.category==="ok"?e.t("diag.ok_sentence",{n:e.number(i.evidence.n)}):H?P5(e,H,V,L):l}
                </p>
                ${d.length?n`<ul class="more" data-hints>
                              ${d.map(c=>n`<li>${P5(e,c,"",L)}</li>`)}
                          </ul>`:l}
                ${i.recommendations.map(c=>n`<p class="banner info">${e.t(`diag.recommendation.${c.code}`)}</p>`)}
                ${b9(this.ctx,this.instanceId,this.ieee)}`}return n`<azd-card .heading=${e.t("diag.device_title")}>
            ${o}
            <p>
                <a
                    class="link"
                    data-sheet-link
                    href=${P(r,this.ctx.platform.basePath)}
                    @click=${H=>c1(H,()=>this.sheetOpen=!0)}
                    >${e.t("diag.device_more")}</a
                >
            </p>
        </azd-card>
        ${this.sheetOpen?this.renderSheet(i??null,!t.data):l}`}renderSheet(e,t){let r=this.ctx.store.status.state.data?.instances.find(H=>H.id===this.instanceId),i=e&&r?{instance:r,device:e}:null,o=this.ctx.i18n.t("diag.period",{period:this.ctx.i18n.t(`metrics.period.short.${this.period}`)});return n`<azd-diagnosis-sheet
            .ctx=${this.ctx}
            .rev=${this.rev}
            .row=${i}
            .loading=${t}
            .periodText=${o}
            .instanceId=${this.instanceId}
            .ieee=${this.ieee}
            @sheet-close=${()=>this.closeSheet()}
        ></azd-diagnosis-sheet>`}closeSheet(){this.sheetOpen=!1,this.updateComplete.then(()=>this.renderRoot.querySelector("a[data-sheet-link]")?.focus())}};W2.properties={...h.properties,instanceId:{type:String},ieee:{type:String},period:{state:!0},sheetOpen:{state:!0}},W2.styles=[x,N5,v`
            p {
                margin: 8px 0 0;
            }
            ul.more {
                margin: 8px 0 0;
                padding-left: 18px;
            }
            ul.more li {
                margin: 4px 0;
            }
            [data-zs-notes] {
                margin-top: 4px;
            }
        `];var D9=["linkquality","last_seen"],F9="azd.devices.columns.v1";function B9(a){return a?h1.indexOf(a):h1.length}function at(a){try{let C=JSON.parse(a?.getItem(F9)??"[]");return new Set(D9.filter(e=>Array.isArray(C)&&C.includes(e)))}catch{return new Set}}var V2={search:"",availability:"",type:"",area:"",origin:"",diagnosis:"",sort:"diagnosis",descending:!1},ot=["name","area","availability","diagnosis","type","last_seen","linkquality"],Q2=class extends h{constructor(){super(...arguments);this.tab="list";this.columns=new Set}connectedCallback(){super.connectedCallback(),this.columns=at(this.ctx?.platform.storage)}update(e){let t=this.renderRoot,r=t?.activeElement?.closest("tbody tr")?t.activeElement:null;super.update(e),r?.isConnected&&!t?.activeElement&&r.focus({preventScroll:!0})}renderSafe(){let{i18n:e}=this.ctx,t=(r,i,o)=>({route:{view:"devices",tab:r},label:e.t(i),icon:o,current:r===this.tab});return n`${l2(this.ctx,e.t("devices.tabs"),[t("list","devices.tab.list",y1),t("groups","devices.tab.groups",u5),t("bindings","devices.tab.bindings",v5)])}
            ${this.renderTab()}`}renderTab(){let e=x1(this.ctx),t=this.ctx.store.status.state;return t.data?e.length===0?n`<p class="muted empty">${this.ctx.i18n.t("devices.no_instances")}</p>`:this.tab==="groups"?this.renderGroups(e):this.tab==="bindings"?this.renderBindings(e):this.renderList(e):Z(this.ctx,t.error)}renderList(e){let{i18n:t,store:r}=this.ctx,i=e.map(g=>({instance:g,state:this.watch(r.query("device/list",{instance_id:g.id}))}));if(this.columns.has("linkquality"))for(let g of e)this.watch(r.query("zerostack/devices",{instance_id:g.id}));let o=e1(this.ctx.platform.storage??void 0),H=new Map,V=!1,s=!1;for(let g of e){let w=this.watch(n2(this.ctx,g.id,o));w.data?.devices&&(V=!0),!w.data&&!w.error&&(s=!0);for(let b of w.data?.devices??[])H.set(`${g.id} ${b.ieee}`,b.category)}let L=i.flatMap(({instance:g,state:w})=>(w.data??[]).filter(b=>b.type!=="Coordinator").map(b=>({...b,instance:g,category:H.get(`${g.id} ${b.ieee}`)}))),d=i.filter(g=>g.state.data===void 0),c=[...new Set(L.map(g=>g.area).filter(g=>!!g))].sort((g,w)=>g.localeCompare(w,t.language)),M=c.length>0,p=L.filter(g=>!g.in_inventory).length,m=this.filterAndSort(L,V,g=>this.sortable(g,M)),u=e.length>1,A=V2;return n`
            <div class="toolbar">
                <div class="search-wrap">
                    <azd-icon .path=${h5}></azd-icon>
                    <input
                        class="search"
                        type="search"
                        .value=${A.search}
                        placeholder=${t.t("devices.search")}
                        aria-label=${t.t("devices.search")}
                        @input=${g=>{A.search=O(g),this.requestUpdate()}}
                    />
                    ${A.search?n`<button
                                  class="icon-btn"
                                  aria-label=${t.t("devices.search_clear")}
                                  @click=${()=>this.clearSearch()}
                              >
                                  <azd-icon .path=${r2}></azd-icon>
                              </button>`:l}
                </div>
                ${this.select("availability",A.availability,[["",t.t("devices.filter.availability_all")],["online",t.t("device.availability.online")],["offline",t.t("device.availability.offline")],["unknown",t.t("device.availability.unknown")]])}
                ${this.select("type",A.type,[["",t.t("devices.filter.type_all")],["Router",t.t("device.type.Router")],["EndDevice",t.t("device.type.EndDevice")]])}
                ${this.select("diagnosis",A.diagnosis,[["",t.t("devices.filter.diagnosis_all")],...h1.map(g=>[g,t.t(`diag.category.${g}`)])])}
                ${M?this.select("area",A.area,[["",t.t("devices.filter.area_all")],["\0",t.t("devices.filter.area_none")],...c.map(g=>[g,g])]):l}
                ${p?this.select("origin",A.origin,[["",t.t("devices.filter.origin_all")],["z2m",t.t("devices.filter.origin_z2m")],["other",t.t("devices.filter.origin_other")]]):l}
                ${this.select("sort",this.sortable(A.sort,M)?A.sort:"diagnosis",ot.filter(g=>this.sortable(g,M)).map(g=>[g,t.t("devices.sort_by",{field:t.t(`devices.col.${g}`)})]))}
                <button
                    class="btn secondary"
                    title=${t.t(A.descending?"devices.sort_desc":"devices.sort_asc")}
                    @click=${()=>{A.descending=!A.descending,this.requestUpdate()}}
                >
                    ${t.t(A.descending?"devices.sort_desc_short":"devices.sort_asc_short")}
                </button>
                ${this.renderColumnChoice()}
            </div>
            ${d.map(({instance:g,state:w})=>Z(this.ctx,w.error,{prefix:`${g.name}: `,reason:"none"}))}
            <p class="count muted small" aria-live="polite">
                ${t.t("devices.count",{shown:t.number(m.length),total:t.number(L.length)})}
            </p>
            ${p?n`<p class="outside-note muted small" data-outside-note>
                          ${p===1?t.t("devices.outside_note_one"):t.t("devices.outside_note",{count:t.number(p)})}
                      </p>`:l}
            <azd-card>
                ${m.length===0&&L.length>0?n`<div class="empty muted">
                              ${t.t("devices.no_match")}
                              <button class="link" @click=${()=>this.clearFilters()}>${t.t("devices.reset_filters")}</button>
                          </div>`:m.length===0?n`<p class="empty muted">${d.length?t.t("state.loading"):t.t("devices.none")}</p>`:H2("responsive",this.listColumns(u,M,s),m,{key:g=>`${g.instance.id}/${g.ieee}`})}
            </azd-card>
        `}listColumns(e,t,r){let{i18n:i}=this.ctx,o=(H,V,s)=>({label:i.t(`devices.col.${H}`),cell:V,cls:s,named:!0});return[{label:i.t("devices.col.name"),cls:"name-cell",cell:H=>{let V=[H.vendor??H.manufacturer,H.model??H.model_id].filter(Boolean).join(" · ");return n`${o1(this.ctx,H.instance.id,H.ieee,z(i,H.name,H.ieee))}
                        <span class="sub">${V||H.ieee}</span>`}},e&&o("instance",H=>H.instance.name),t&&o("area",H=>H.area??_1(i)),o("type",H=>H.in_inventory?k5(i,H.type):n`<span class="outside" title=${i.t("devices.outside_title")}>${i.t("devices.outside")}</span>
                          ${H.address_since!==null&&H.address_since!==void 0?n`<span class="sub">${i.t("devices.outside_since",{time:i.ago(H.address_since)})}</span>`:l}`),o("availability",H=>n`<span class="badge">${m1(u3(H.availability))}${A3(i,H.availability)}</span>`),o("diagnosis",H=>H.category?I5(this.ctx,H.category):r?n`<span class="muted small" aria-busy="true">${i.t("state.loading")}</span>`:_1(i)),this.columns.has("linkquality")&&o("linkquality",H=>H.linkquality===null?_1(i):n`${i.withUnit(H.linkquality,"unit.lqi")}${O2(this.ctx,N1(this.ctx,H.instance.id,H.ieee))}`,"num"),this.columns.has("last_seen")&&o("last_seen",H=>S4(i,H.last_seen,H.last_seen_source))]}sortable(e,t){return e==="area"?t:e==="linkquality"||e==="last_seen"?this.columns.has(e):!0}renderColumnChoice(){let{i18n:e}=this.ctx;return n`<details class="columns">
            <summary>${e.t("devices.columns")}</summary>
            <fieldset>
                <legend class="visually-hidden">${e.t("devices.columns_legend")}</legend>
                ${D9.map(t=>n`<label
                        ><input type="checkbox" .checked=${this.columns.has(t)} @change=${r=>this.chooseColumn(t,s1(r))} />${e.t(`devices.col.${t}`)}</label
                    >`)}
            </fieldset>
        </details>`}chooseColumn(e,t){let r=new Set(this.columns);t?r.add(e):r.delete(e),this.columns=r,!t&&V2.sort===e&&Object.assign(V2,{sort:"diagnosis",descending:!1});try{this.ctx.platform.storage?.setItem(F9,JSON.stringify([...r]))}catch{}}select(e,t,r){let{i18n:i}=this.ctx;return n`<select
            class="plain"
            aria-label=${i.t(`devices.filter.${e}`)}
            @change=${o=>{V2[e]=O(o),this.requestUpdate()}}
        >
            ${q(r,t)}
        </select>`}clearSearch(){V2.search="",this.requestUpdate(),this.updateComplete.then(()=>{let e=this.renderRoot.querySelector("input.search");e&&(e.value="",e.focus())})}clearFilters(){Object.assign(V2,{availability:"",type:"",area:"",origin:"",diagnosis:""}),this.clearSearch()}filterAndSort(e,t,r){let i=V2,o=i.search.trim().toLowerCase(),H=e.filter(m=>!(o&&![m.name,m.model,m.model_id,m.vendor,m.manufacturer,m.ieee,m.description].filter(Boolean).join(" ").toLowerCase().includes(o)||i.availability&&(m.availability??"unknown")!==i.availability||i.type&&m.type!==i.type||i.origin==="z2m"&&!m.in_inventory||i.origin==="other"&&m.in_inventory||t&&i.diagnosis&&m.category!==i.diagnosis||i.area==="\0"&&m.area||i.area&&i.area!=="\0"&&m.area!==i.area)),V=this.ctx.i18n.language,s=m=>m??"",L=m=>m===null?Number.NEGATIVE_INFINITY:m,d=m=>m==="offline"?0:m===null?1:2,c={name:(m,u)=>s(m.name).localeCompare(s(u.name),V),area:(m,u)=>s(m.area).localeCompare(s(u.area),V),availability:(m,u)=>d(m.availability)-d(u.availability),diagnosis:(m,u)=>B9(m.category)-B9(u.category),type:(m,u)=>s(m.type).localeCompare(s(u.type)),last_seen:(m,u)=>L(m.last_seen)-L(u.last_seen),linkquality:(m,u)=>L(m.linkquality)-L(u.linkquality)},M=r(i.sort)?c[i.sort]:c.diagnosis,p=i.descending?-1:1;return H.sort((m,u)=>p*M(m,u)||s(m.name).localeCompare(s(u.name),V))}renderGroups(e){let{i18n:t,store:r}=this.ctx;return n`${e.map(i=>{let o=this.watch(r.query("group/list",{instance_id:i.id}));return o.data?n`${e.length>1?n`<h3>${i.name}</h3>`:l}
                ${o.data.length===0?n`<p class="muted empty">${t.t("groups.none")}</p>`:n`<div class="groups">
                              ${o.data.map(H=>n`<azd-card .heading=${H.name??t.t("groups.unnamed",{id:H.id})}>
                                      <p class="muted small">
                                          ${t.t("groups.meta",{id:H.id,members:t.number(H.members.length)})}
                                      </p>
                                      <ul class="plain">
                                          ${H.members.map(V=>n`<li>
                                                  ${V.name?o1(this.ctx,i.id,V.ieee,V.name):n`<span>${V.ieee}</span>
                                                                <span class="badge">${m1("warn")}${t.t("bindings.orphaned")}</span>`}
                                                  ${this.endpoint(V.endpoint)}
                                              </li>`)}
                                      </ul>
                                      ${H.scenes.length?n`<p class="small">
                                                    <span class="muted">${t.t("scenes.title")}:</span>
                                                    ${H.scenes.map(V=>V.name||t.t("scenes.unnamed",{id:V.id})).join(", ")}
                                                </p>`:l}
                                  </azd-card>`)}
                          </div>`}`:Z(this.ctx,o.error)})}`}endpoint(e){return e===null?l:n`<span class="muted small">${this.ctx.i18n.t("bindings.endpoint",{endpoint:e})}</span>`}targetText(e,t){let{i18n:r}=this.ctx;if(t.type==="group")return n`${r.t("bindings.group",{name:t.name??String(t.id)})}
                ${t.name===null?n`<span class="badge">${m1("warn")}${r.t("bindings.orphaned")}</span>`:l}`;if(t.is_coordinator)return n`${r.t("bindings.to_z2m")}`;let i=t.name??t.ieee??r.t("value.missing");return n`${t.name&&t.ieee?o1(this.ctx,e,t.ieee,i):i}
            ${this.endpoint(t.endpoint)}
            ${t.name===null?n`<span class="badge">${m1("warn")}${r.t("bindings.orphaned")}</span>`:l}`}renderBindings(e){let{i18n:t,store:r}=this.ctx;return n`${e.map(i=>{let o=this.watch(r.query("binding/list",{instance_id:i.id}));if(!o.data)return Z(this.ctx,o.error);let H=o.data;return n`${e.length>1?n`<h3>${i.name}</h3>`:l}
                <p class="muted small">${t.t("bindings.explain")}</p>
                <azd-card>
                    ${H.length===0?n`<p class="muted empty">${t.t("bindings.none")}</p>`:H2("responsive",[{label:t.t("bindings.col.source"),cell:V=>n`${o1(this.ctx,i.id,V.source.ieee,z(t,V.source.name,V.source.ieee))}
                                      ${this.endpoint(V.source.endpoint)}`},{label:t.t("bindings.col.cluster"),named:!0,cell:V=>n`<code>${V.cluster}</code>`},{label:t.t("bindings.col.target"),named:!0,cell:V=>this.targetText(i.id,V.target)}],H)}
                </azd-card>`})}`}};Q2.properties={...h.properties,tab:{type:String},columns:{attribute:!1}},Q2.styles=[x,N5,v`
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
            .outside {
                color: var(--warning-color, #ffa600);
            }
            .outside-note {
                margin: 0 0 8px;
            }
            td .sub,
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
        `];var R3=["network","devices","groups","availability","state","observations","statistics","events","messages"],I9=["1h","24h","7d","14d"];var z3=1e5,Ht=18e4,nt=3e4,N9="azd-export.json";async function Vt(a){if(typeof CompressionStream>"u")return{blob:new Blob([a],{type:"application/json"}),name:N9};let C=new Blob([a]).stream().pipeThrough(new CompressionStream("gzip")),e=await new Response(C).blob();return{blob:new Blob([e],{type:"application/gzip"}),name:`${N9}.gz`}}function q9(a,C){return a.devices===null?[...C]:C.filter(e=>a.devices?.some(([t])=>t===e))}var G2=class extends h{constructor(){super(...arguments);this.form=null;this.recForm=null;this.preview=null;this.message=null;this.recMessage=null;this.downloaded=!1;this.now=Date.now();this.timer=null;this.stopEvents=null;this.selectionRun=0}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{if(typeof document<"u"&&document.visibilityState!=="visible")return;this.now=Date.now(),this.recordingSource()?.refresh()},nt)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null,this.stopEvents?.(),this.stopEvents=null}recordingSource(){return this.ctx?this.ctx.store.query("recording/status"):null}listen(){this.stopEvents||!this.ctx||(this.stopEvents=this.ctx.store.onEvent(e=>{e.type==="diagnostic_event"&&e.data.type==="recording_stopped"&&this.recordingSource()?.refresh()}))}renderSafe(){this.listen();let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.instances).data??[],r=this.watch(this.ctx.store.query("recording/status"));return n`${this.renderRecording(r.data,r.error!==null&&!r.data,t)}
            ${this.renderExport(t,r.data)}
            <p class="muted small">${e.t("export.split_hint")}</p>`}duration(e){let{i18n:t}=this.ctx,r=Math.max(0,Math.floor(e/6e4)),i=Math.floor(r/1440),o=Math.floor(r%1440/60);if(r>=2880)return o===0?t.t("duration.days",{days:t.number(i)}):t.t("duration.days_hours",{days:t.number(i),hours:t.number(o)});let H=Math.floor(r/60);return H===0?t.t("duration.minutes",{minutes:t.number(r)}):r%60===0?t.t("duration.hours",{hours:t.number(H)}):t.t("duration.hours_minutes",{hours:t.number(H),minutes:t.number(r%60)})}instanceName(e,t){return e.find(r=>r.id===t)?.name??t}devicesOf(e){return e?this.watch(this.ctx.store.query("device/list",{instance_id:e})).data:[]}renderRecording(e,t,r){let{i18n:i,platform:o}=this.ctx,H=i.t("recording.title");if(!e)return n`<azd-card .heading=${H}>${Z(this.ctx,t?{code:""}:null,{reason:"none"})}</azd-card>`;let V=e.limits;return n`<azd-card .heading=${H}>
            <div class="stack">
                <p class="muted">
                    ${i.t("recording.intro",{default:i.number(V.default_duration_h),max:i.number(V.max_duration_h/24),keep:i.number(V.keep_days)})}
                </p>
                ${e.persistent?l:n`<div class="banner warn" role="status">${i.t("recording.not_persistent")}</div>`}
                ${e.load_error?n`<div class="banner error" role="alert">${i.t("recording.load_error")}</div>`:l}
                ${this.renderRecordingFacts(e,r)}
                ${o.canWrite?this.ctx.store.status.state.data?.mode==="replay"?n`<p class="muted">${i.t("recording.replay")}</p>`:this.renderRecordingActions(e,r):n`<p class="muted">${i.t("recording.read_only")}</p>`}
                ${this.recMessage?n`<p class=${this.recMessage.kind==="error"?"error-box":""} role=${this.recMessage.kind==="error"?"alert":"status"}>${this.recMessage.text}</p>`:l}
            </div>
        </azd-card>`}renderRecordingFacts(e,t){let{i18n:r}=this.ctx,i=n`<span class="muted">${r.t("value.missing")}</span>`,o=u=>u===null?i:r.dateTime(u),H=e.devices===null?r.t("recording.scope_all"):r.t("recording.scope_selected",{count:r.number(e.devices.length)}),V=this.renderSpace(e),s=n`<span class="badge"
            ><span class="dot ${e.state==="recording"?"ok":e.state==="stopped"?"warn":"unknown"}"></span
            >${r.t(`recording.state.${e.state}`)}</span
        >`,L=(u,A)=>[r.t(`recording.fact.${u}`),A],d=L("max_duration",r.withUnit(e.limits.max_duration_h,"unit.hours"));if(e.state==="idle"){let u=e.last;return N([L("state",s),d,L("limit",e.max_bytes===null?i:r.bytes(e.max_bytes)),u&&L("last",`${r.t(`recording.outcome.${u.outcome}`)}${u.released_at!==null?` (${r.dateTime(u.released_at)})`:""}`)])}let c=Math.max(this.now,Date.now()),M=e.state==="recording"?c:e.stopped_at??c,p=e.started_at===null?i:this.duration(M-e.started_at),m=e.state==="stopped";return N([L("state",n`${s}${e.stop_reason?n` – ${r.t(`recording.reason.${e.stop_reason}`)}`:l}`),L("started",o(e.started_at)),L("runtime",p),e.state==="recording"?L("ends",o(e.ends_at)):L("stopped",o(e.stopped_at)),d,L("scope",H),L("space",V),L("observations",e.observations===null?i:r.withUnit(e.observations,"unit.values")),m&&L("keep_until",o(e.keep_until)),m&&L("exported",e.exported.length?e.exported.map(u=>this.instanceName(t,u)).join(", "):r.t("recording.exported_none"))])}renderSpace(e){let{i18n:t}=this.ctx;if(e.used_bytes===null||e.max_bytes===null||e.max_bytes<=0)return n`<span class="muted">${t.t("value.missing")}</span>`;let r=Math.min(100,Math.round(e.used_bytes/e.max_bytes*100)),i=t.t("recording.space",{used:t.bytes(e.used_bytes),max:t.bytes(e.max_bytes),percent:t.number(r)});return n`${i}
            <progress
                class=${r>=90?"full":""}
                max="100"
                .value=${r}
                aria-label=${t.t("recording.fact.space")}
            ></progress>`}recDefaults(e,t){return{duration:String(e.limits.default_duration_h),scope:"all",instanceId:this.ctx.instanceId??t[0]?.id??"",devices:new Map}}renderRecordingActions(e,t){let{i18n:r}=this.ctx;if(e.state==="recording")return n`<div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${()=>this.stopRecording(e)}>
                    <azd-icon .path=${b0}></azd-icon>${r.t("recording.stop")}
                </button>
                <span class="muted small">${r.t("recording.keeps_running")}</span>
            </div>`;if(e.state==="stopped"){let V=q9(e,t.map(s=>s.id));return n`<div class="actions">
                ${V.map(s=>n`<button class="btn" ?disabled=${!!this.busy} @click=${()=>this.exportRecording(s)}>
                        <azd-icon .path=${M1}></azd-icon>${V.length>1?r.t("recording.export_instance",{name:this.instanceName(t,s)}):r.t("recording.export")}
                    </button>`)}
                <button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>this.releaseRecording(e)}>
                    <azd-icon .path=${f5}></azd-icon>${r.t("recording.release")}
                </button>
            </div>`}let i=this.recForm??this.recDefaults(e,t),o=e.limits.max_duration_h,H=[...i.devices.values()].reduce((V,s)=>V+s.size,0);return n`<form @submit=${V=>this.startRecording(V,e,i)}>
            <label class="field"
                >${r.t("recording.duration")} (${r.t("unit.hours")})<input
                    type="number"
                    name="duration_h"
                    min="1"
                    max=${o}
                    step="1"
                    required
                    .value=${i.duration}
                    @input=${V=>{this.recForm={...i,duration:O(V)}}}
                /><span class="hint"
                    >${r.t("recording.duration_hint",{max:r.number(o),default:r.number(e.limits.default_duration_h)})}</span
                ></label
            >
            <label class="field"
                >${r.t("recording.scope")}
                <select @change=${V=>this.recForm={...i,scope:O(V)}}>
                    ${q([["all",r.t("recording.scope_all")],["selected",r.t("recording.scope_choose")]],i.scope)}
                </select></label
            >
            ${i.scope==="selected"?this.renderRecordingPicker(i,t,H):l}
            <p class="full muted small">
                ${r.t("recording.limit_hint",{limit:e.max_bytes===null?r.t("value.missing"):r.bytes(e.max_bytes)})}
            </p>
            <div class="full actions">
                <button class="btn" type="submit" ?disabled=${!!this.busy||i.scope==="selected"&&H===0}>
                    <azd-icon .path=${x0}></azd-icon>${r.t("recording.start")}
                </button>
            </div>
        </form>`}renderRecordingPicker(e,t,r){let{i18n:i}=this.ctx;return n`<div class="full stack">
            ${t.length>1?n`<label class="field"
                          >${i.t("export.instance")}
                          <select @change=${o=>this.recForm={...e,instanceId:O(o)}}>
                              ${q(t.map(o=>[o.id,o.name]),e.instanceId)}
                          </select></label
                      >`:l}
            <azd-device-picker
                .i18n=${i}
                .devices=${this.devicesOf(e.instanceId)}
                .selected=${e.devices.get(e.instanceId)??new Set}
                @selection-changed=${o=>{let H=new Map(e.devices);H.set(e.instanceId,o.detail),this.recForm={...e,devices:H}}}
            ></azd-device-picker>
            <p class="muted small">${i.t("recording.chosen",{count:i.number(r)})}</p>
        </div>`}async recordingAction(e,t,r,i){this.busy||(this.recMessage=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(t,r),this.recMessage={kind:"ok",text:i},this.recForm=null}catch(o){this.recMessage={kind:"error",text:a2(this.ctx.i18n,o)}}},e),await this.recordingSource()?.refresh())}async startRecording(e,t,r){e.preventDefault();let{i18n:i}=this.ctx,o=Number(r.duration);if(!Number.isInteger(o)||o<1||o>t.limits.max_duration_h){this.recMessage={kind:"error",text:i.t("recording.duration_hint",{max:i.number(t.limits.max_duration_h),default:i.number(t.limits.default_duration_h)})};return}let H={duration_h:o};r.scope==="selected"&&(H.devices=[...r.devices].flatMap(([V,s])=>[...s].map(L=>({instance_id:V,ieee:L})))),await this.recordingAction("start","recording/start",H,i.t("recording.started"))}async stopRecording(e){let{i18n:t}=this.ctx;await U(this.ctx,{title:t.t("recording.stop_title"),text:t.t("recording.stop_text",{days:t.number(e.limits.keep_days)}),confirm:t.t("recording.stop")})&&await this.recordingAction("stop","recording/stop",{},t.t("recording.stopped"))}async releaseRecording(e){let{i18n:t}=this.ctx;await U(this.ctx,{title:t.t("recording.release_title"),text:t.t("recording.release_text"),notes:e.keep_until!==null?[t.t("recording.release_note",{time:t.dateTime(e.keep_until)})]:void 0,confirm:t.t("recording.release"),danger:!0})&&(await this.recordingAction("discard","recording/discard",{},t.t("recording.released")),this.form?.origin==="recording"&&this.patch({origin:"live"}))}exportRecording(e){this.patch({instanceId:e,origin:"recording",scope:"all",devices:new Set}),this.updateComplete.then(()=>{this.renderRoot.querySelector("#export")?.scrollIntoView({block:"start"})})}formDefaults(e){return{instanceId:this.ctx.instanceId??e[0]?.id??"",origin:"live",period:"24h",scope:"all",devices:new Set,data:new Set(R3),presence:!1,switching:!1,time:"relative",resolution:"auto"}}currentForm(){return this.form??this.formDefaults(this.ctx.store.instances.state.data??[])}patch(e){this.form={...this.currentForm(),...e},this.selectionRun+=1,this.preview=null,this.downloaded=!1,this.message=null}renderExport(e,t){let{i18n:r,platform:i}=this.ctx,o=r.t("export.title"),H=R("warn",f5,r.t("export.notice"),{role:"note"});if(!i.canWrite)return n`<azd-card id="export" .heading=${o}>
                <div class="stack"><p class="muted">${r.t("export.intro")}</p><p class="muted">${r.t("export.read_only")}</p></div>
            </azd-card>`;let V=this.currentForm(),s=t?.state==="stopped"?q9(t,e.map(p=>p.id)):[],L=V.origin==="recording"&&s.includes(V.instanceId),d=L&&t?.devices?this.recordedDevices(t,V.instanceId):null,c=this.devicesOf(V.instanceId)?.filter(p=>!d||d.has(p.ieee)),M=V.scope==="selected"&&V.devices.size===0;return n`<azd-card id="export" .heading=${o}>
            <div class="stack">
                <p class="muted">${r.t("export.intro")}</p>
                ${H}
                <form @submit=${p=>this.createPreview(p,L)}>
                    ${this.renderInstanceField(e,V)}
                    <label class="field"
                        >${r.t("export.origin")}
                        <select @change=${p=>this.patch({origin:O(p),devices:new Set})}>
                            <option value="live" ?selected=${!L}>${r.t("export.origin.live")}</option>
                            ${s.includes(V.instanceId)?n`<option value="recording" ?selected=${L}>${r.t("export.origin.recording")}</option>`:l}
                        </select></label
                    >
                    ${L?this.renderRecordingRange(t):this.renderPeriodField(V)}
                    <label class="field"
                        >${r.t("export.devices")}
                        <select @change=${p=>this.patch({scope:O(p)})}>
                            ${q([["all",r.t(L?"export.devices.recorded":"export.devices.all")],["selected",r.t("export.devices.selected")]],V.scope)}
                        </select><span class="hint">${r.t("export.coordinator_hint")}</span></label
                    >
                    ${V.scope==="selected"?n`<div class="full">
                                  <azd-device-picker
                                      .i18n=${r}
                                      .devices=${c}
                                      .selected=${V.devices}
                                      @selection-changed=${p=>this.patch({devices:p.detail})}
                                  ></azd-device-picker>
                              </div>`:l}
                    <fieldset class="full">
                        <legend>${r.t("export.data")}</legend>
                        <div class="kinds">
                            ${R3.map(p=>n`<label class="check"
                                    ><input
                                        type="checkbox"
                                        .checked=${V.data.has(p)}
                                        @change=${m=>{let u=new Set(V.data);s1(m)?u.add(p):u.delete(p),this.patch({data:u})}}
                                    /><span>${r.t(`export.data.${p}`)}</span></label
                                >`)}
                        </div>
                    </fieldset>
                    <fieldset class="full">
                        <legend>${r.t("export.privacy")}</legend>
                        ${["presence","switching"].map(p=>n`<label class="check"
                                ><input
                                    type="checkbox"
                                    name="include_${p}"
                                    .checked=${V[p]}
                                    @change=${m=>this.patch({[p]:s1(m)})}
                                /><span>${r.t(`export.${p}`)}<span class="hint">${r.t(`export.${p}_hint`)}</span></span></label
                            >`)}
                    </fieldset>
                    <label class="field"
                        >${r.t("export.time")}
                        <select @change=${p=>this.patch({time:O(p)})}>
                            ${q(["relative","absolute"].map(p=>[p,r.t(`export.time.${p}`)]),V.time)}
                        </select></label
                    >
                    <label class="field"
                        >${r.t("export.resolution")}
                        <select @change=${p=>this.patch({resolution:O(p)})}>
                            ${q(["auto","5m","1h"].map(p=>[p,r.t(`export.resolution.${p}`)]),V.resolution)}
                        </select></label
                    >
                    ${this.renderActions(V,M)}
                </form>
                ${this.busy==="preview"?n`<p class="muted" aria-busy="true" role="status">${r.t("export.generating")}</p>`:l}
                ${this.message?n`<p class=${this.message.kind==="error"?"error-box":""} role=${this.message.kind==="error"?"alert":"status"}>${this.message.text}</p>`:l}
                ${this.preview?this.renderPreview(this.preview,t):l}
            </div>
        </azd-card>`}renderInstanceField(e,t){return e.length<=1?l:n`<label class="field"
            >${this.ctx.i18n.t("export.instance")}
            <select @change=${r=>this.patch({instanceId:O(r),devices:new Set})}>
                ${q(e.map(r=>[r.id,r.name]),t.instanceId)}
            </select></label
        >`}renderRecordingRange(e){let{i18n:t}=this.ctx;return n`<p class="muted small full">
            ${t.t("export.recording_range",{from:e?.started_at?t.dateTime(e.started_at):t.t("value.missing"),to:e?.stopped_at?t.dateTime(e.stopped_at):t.t("value.missing")})}
        </p>`}renderPeriodField(e){let{i18n:t}=this.ctx;return n`<label class="field"
            >${t.t("export.period")}
            <select @change=${r=>this.patch({period:O(r)})}>
                ${q(I9.map(r=>[r,t.t(`export.period.${r}`)]),e.period)}
            </select></label
        >`}renderActions(e,t){let{i18n:r}=this.ctx;return n`<div class="full actions">
            <button
                class="btn"
                type="submit"
                ?disabled=${!!this.busy||e.data.size===0||t||!e.instanceId}
                aria-busy=${this.busy==="preview"?"true":"false"}
            >
                <azd-icon .path=${M1}></azd-icon>${r.t("export.preview")}
            </button>
            ${e.data.size===0?n`<span class="muted small">${r.t("export.data_none")}</span>`:l}
            ${t?n`<span class="muted small">${r.t("export.devices_none")}</span>`:l}
        </div>`}recordedDevices(e,t){return new Set((e.devices??[]).filter(([r])=>r===t).map(([,r])=>r))}params(e,t){let r={instance_id:e.instanceId,data:R3.filter(i=>e.data.has(i)),include_presence:e.presence,include_switching:e.switching,time:e.time,statistics_resolution:e.resolution,format:"json"};return e.scope==="selected"&&(r.devices=[...e.devices]),t?r.release=!1:r.period=e.period,r}async createPreview(e,t){if(e.preventDefault(),this.busy)return;let r=this.currentForm(),i=this.selectionRun;this.preview=null,this.downloaded=!1,this.message=null,await this.whileBusy(async()=>{try{let o=await this.ctx.platform.client.call(t?"recording/export":"export/create",this.params(r,t),{timeoutMs:Ht});if(i!==this.selectionRun)return;let H=JSON.stringify(o),V=JSON.stringify(o,null,2);this.preview={shown:V.length>z3?V.slice(0,z3):V,cut:V.length>z3,doc:o,json:H,bytes:new Blob([H]).size,origin:t?"recording":"live",instanceId:r.instanceId}}catch(o){i===this.selectionRun&&(this.message={kind:"error",text:a2(this.ctx.i18n,o)})}},"preview")}dataFacts(e){let{i18n:t}=this.ctx,r=d=>t.number(d),i=e.devices??[],o=i.filter(d=>d.time_series==="removed").length,H=i.filter(d=>d.time_series==="summary_only").length,V=(e.observations??[]).reduce((d,c)=>d+c.points.length,0),s=e.selection.data,L=d=>s.includes(d);return[["devices",n`${r(i.length)}${o?n`; ${t.t("export.fact.removed",{count:r(o)})}`:l}${H?n`; ${t.t("export.fact.summarized",{count:r(H)})}`:l}`],["groups",r(e.groups?.length??0)],["observations",t.t("export.fact.series",{series:r(e.observations?.length??0),points:r(V)})],["statistics",t.t("export.fact.series_only",{series:r(e.statistics?.series.length??0)})],["events",t.withUnit(e.events?.length??0,"unit.events")],["messages",t.t("export.fact.messages",{count:r(e.messages?.items.length??0)})]].map(([d,c])=>L(d)&&[t.t(`export.data.${d}`),c])}renderPreview(e,t){let{i18n:r}=this.ctx,i=e.doc,o=s=>r.number(s),H=Object.values(i.omitted??{}).reduce((s,L)=>s+L,0),V=i.time.end-i.time.start;return n`<section class="stack" aria-label=${r.t("export.preview_title")}>
            <h3>${r.t("export.preview_title")}</h3>
            ${N([[r.t("export.fact.period"),i.time.mode==="relative"?r.t("export.fact.period_relative",{duration:this.duration(V)}):`${r.dateTime(i.time.start)} – ${r.dateTime(i.time.end)}`],[r.t("export.fact.origin"),r.t(`export.origin.${e.origin}`)],...this.dataFacts(i),[r.t("export.privacy"),`${r.t(`export.fact.presence.${i.selection.presence_sensitive==="included"?"included":"removed"}`)}; ${r.t(`export.fact.switching.${i.selection.switching==="included"?"included":"summary_only"}`)}`],[r.t("export.fact.omitted"),r.t("export.fact.omitted_count",{count:o(H)})],[r.t("export.fact.size"),r.bytes(e.bytes)]])}
            ${i.truncated?.length?n`<div class="banner warn" role="status">${r.t("export.truncated",{sections:i.truncated.join(", ")})}</div>`:l}
            ${R("warn",f5,r.t("export.notice"),{role:"note"})}
            <pre tabindex="0" aria-label=${r.t("export.json")} data-preview>${e.shown}</pre>
            ${e.cut?n`<p class="muted small">${r.t("export.preview_cut",{shown:o(z3)})}</p>`:l}
            <div class="actions">
                <button class="btn" ?disabled=${!!this.busy} @click=${()=>this.download(e)}>
                    <azd-icon .path=${s0}></azd-icon>${r.t("export.download")}
                </button>
                ${this.downloaded?n`<span role="status">${r.t("export.downloaded")}</span>`:l}
            </div>
            ${this.downloaded&&e.origin==="recording"&&t?.state==="stopped"?n`<p class="muted">${r.t("export.recording_release_hint")}</p>`:l}
        </section>`}async download(e){await this.whileBusy(async()=>{try{let{blob:t,name:r}=await Vt(e.json),i=URL.createObjectURL(t),o=document.createElement("a");o.href=i,o.download=r,o.style.display="none",document.body.append(o),o.click(),o.remove(),setTimeout(()=>URL.revokeObjectURL(i),6e4),this.downloaded=!0}catch(t){this.message={kind:"error",text:a2(this.ctx.i18n,t)}}},"download")}};G2.properties={...h.properties,form:{state:!0},recForm:{state:!0},preview:{state:!0},message:{state:!0},recMessage:{state:!0},downloaded:{state:!0},now:{state:!0}},G2.styles=[x,v`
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
        `];var m7="custom",U2=class extends h{constructor(){super(...arguments);this.choice="";this.span=R0;this.beforeEnd="";this.afterStart="";this.params=null;this.problem=""}renderSafe(){let{i18n:e,store:t}=this.ctx;if(!this.instance)return n``;let r=this.watch(t.query("firmware/history",{instance_id:this.instance.id})),i=r.data;return n`<azd-card .heading=${e.t("fw.title")} data-card="firmware">
            ${i?this.renderBody(i):Z(this.ctx,r.error,{unknown:null})}
        </azd-card>`}chosenChange(e){if(this.choice!==m7)return e.changes.find(t=>t.event_id===this.choice)??e.changes[0]}renderBody(e){let{i18n:t}=this.ctx,r=this.chosenChange(e),i=M3[this.span]??M3[R0],o=r?H4(r.at):null,H=this.beforeEnd||(o?z0(o.beforeEnd):""),V=this.afterStart||(o?z0(o.afterStart):""),s=e.changes.map(L=>[L.event_id,t.t("fw.change.option",{time:t.dateTime(L.at),from:k1(t,L.from),to:k1(t,L.to)})]);return s.push([m7,t.t("fw.change.custom")]),n`
            <p data-fw-current>
                ${e.current?t.t("fw.current",{version:k1(t,e.current),type:e.current.type??"–"}):t.t("fw.current_unknown")}
                ${e.since?n`<span class="muted small">· ${t.t("fw.since",{time:t.dateTime(e.since)})}</span>`:l}
            </p>
            ${e.changes.length===0?n`<p class="muted small" data-fw-none>${t.t("fw.none")}</p>`:l}
            <form class="controls" @submit=${L=>this.compare(L,H,V,i)}>
                <label class="field"
                    >${t.t("fw.change")}
                    <select
                        name="change"
                        @change=${L=>{this.choice=O(L),this.beforeEnd="",this.afterStart=""}}
                    >
                        ${q(s,r?.event_id??m7)}
                    </select></label
                >
                <label class="field"
                    >${t.t("fw.span")}
                    <select name="span" @change=${L=>this.span=O(L)}>
                        ${q(Object.keys(M3).map(L=>[L,t.t(`fw.span.${L}`)]),this.span)}
                    </select></label
                >
                <label class="field"
                    >${t.t("fw.before_end")}<input
                        type="datetime-local"
                        name="before_end"
                        .value=${H}
                        @change=${L=>this.beforeEnd=O(L)}
                /></label>
                <label class="field"
                    >${t.t("fw.after_start")}<input
                        type="datetime-local"
                        name="after_start"
                        .value=${V}
                        @change=${L=>this.afterStart=O(L)}
                /></label>
                <div><button class="btn" type="submit">${t.t("fw.compare")}</button></div>
            </form>
            <p class="muted small">${t.t("fw.help",{settle:t.number(30)})}</p>
            ${this.problem?n`<p class="error-box" role="alert">${this.problem}</p>`:l}
            ${this.params?this.renderResult(this.params):l}
        `}compare(e,t,r,i){e.preventDefault();let o=n4(this.instance.id,P0(t),P0(r),i,Date.now());if("problem"in o){this.problem=this.ctx.i18n.t(o.problem),this.params=null;return}this.problem="",this.params=o.params,this.ctx.store.query("firmware/compare",o.params).refresh()}renderResult(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("firmware/compare",e)),i=r.data;if(!i)return r.error?n`<p class="error-box" role="alert">${T(this.ctx,r.error)}</p>`:Z(this.ctx,null,{unknown:null});let o=i.counts;return n`<div data-fw-result aria-busy=${r.loading?"true":"false"}>
            <p role="status" data-fw-counts>
                <strong
                    >${t.t("fw.counts",{better:t.number(o.better),worse:t.number(o.worse),unchanged:t.number(o.unchanged)})}</strong
                >
                ${o.insufficient_data+o.not_available>0?n`<span class="muted small">
                              · ${t.t("fw.counts_open",{count:t.number(o.insufficient_data+o.not_available)})}</span
                          >`:l}
            </p>
            ${this.periodLine("fw.before",i.before)} ${this.periodLine("fw.after",i.after)}
            <div class="table-scroll" tabindex="0" role="region" aria-label=${t.t("fw.table")}>
                <table>
                    <thead>
                        <tr>
                            <th scope="col">${t.t("fw.col.figure")}</th>
                            <th scope="col" class="num">${t.t("fw.col.before")}</th>
                            <th scope="col" class="num">${t.t("fw.col.after")}</th>
                            <th scope="col" class="num">${t.t("fw.col.diff")}</th>
                            <th scope="col">${t.t("fw.col.verdict")}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${i.figures.map(H=>this.row(H))}
                    </tbody>
                </table>
            </div>
            <p class="muted small">
                ${t.t("fw.rules",{coverage:t.number(i.limits.min_coverage_pct),requests:t.number(i.limits.min_requests),events:t.number(i.limits.min_events),threshold:t.number(i.limits.threshold_pct)})}
            </p>
        </div>`}periodLine(e,t){let{i18n:r}=this.ctx;return n`<p class="small" data-fw-period=${e}>
            <strong>${r.t(e)}:</strong>
            ${r.t("fw.period",{from:r.dateTime(t.from),to:r.dateTime(t.until),coverage:r.withUnit(t.coverage_pct,"unit.percent")})}
            ${t.until<t.to?n` · <strong>${r.t("fw.running")}</strong>`:l}
            ${t.gaps>0?n` · ${r.t("fw.gaps",{count:r.number(t.gaps)})}`:l}
        </p>`}row(e){let{i18n:t}=this.ctx,r=e.verdict==="better"||e.verdict==="worse"||e.verdict==="unchanged";return n`<tr data-figure=${e.key}>
            <th scope="row">${t.t(`fw.figure.${e.key}`)}</th>
            <td class="num">${E0(t,e.unit,e.before)}</td>
            <td class="num">${E0(t,e.unit,e.after)}</td>
            <td class="num">${s4(t,e)}</td>
            <td><span class="verdict ${r?e.verdict:"none"}">${t.t(`fw.verdict.${e.verdict}`)}</span></td>
        </tr>`}};U2.properties={...h.properties,instance:{attribute:!1},choice:{state:!0},span:{state:!0},beforeEnd:{state:!0},afterStart:{state:!0},params:{state:!0},problem:{state:!0}},U2.styles=[x,v`
            .controls {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
                gap: 12px;
                align-items: end;
                margin: 12px 0;
            }
            .table-scroll {
                overflow-x: auto;
            }
            table {
                border-collapse: collapse;
                width: 100%;
                font-size: 0.9rem;
            }
            th,
            td {
                text-align: left;
                padding: 6px 8px;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
                vertical-align: top;
            }
            th {
                font-weight: 500;
                color: var(--secondary-text-color, #616161);
            }
            td.num,
            th.num {
                text-align: right;
                font-variant-numeric: tabular-nums;
                white-space: nowrap;
            }
            .verdict {
                font-weight: 500;
                white-space: nowrap;
            }
            .verdict.better {
                color: var(--success-color, #2e7d32);
            }
            .verdict.worse {
                color: var(--error-color, #c62828);
            }
            .verdict.none {
                color: var(--secondary-text-color, #616161);
                font-weight: 400;
            }
        `];var W9={"Z-Stack byte stream":"zstack_stream","Zigbee2MQTT device messages (LQI only)":"z2m_messages","no source for received frames":"no_frame_source","no readable Z-Stack byte stream":"no_stream","no frame received yet":"no_frame_yet","the firmware appends last hop and radius":"firmware_hops","the firmware appends no last hop and radius":"firmware_no_hops","only some frames carry last hop and radius":"some_hops","Z-Stack source route indications":"zstack_route","Z-Stack SYS_RESET_IND":"zstack_reset","Z-Stack ZDO_TC_DEV_IND":"zstack_join","ZCL transaction numbers of received frames":"zcl_sequence","dropped UNPI frames":"unpi_dropped","Zigbee2MQTT offers no publish event or entity lookup":"no_publish","advanced.output is attribute: no device state message to time":"attribute_output","report frame to published device state":"report_to_state","Z-Stack AF_DATA_CONFIRM":"zstack_confirm","only the Z-Stack adapter reports AF_DATA_CONFIRM (dataRequest not found)":"no_confirm","the adapter's send method was not found":"no_send_method","Z-Stack send attempts":"zstack_attempts","only the Z-Stack adapter reports send attempts":"no_attempts","the coordinator reports no RSSI per frame":"no_rssi","only the EmberZNet adapter reports this":"ember_only","the coordinator reports MT_CAP_ZS":"zs_yes","read of genBasic zclVersion on request of the core":"read_on_request","Zigbee2MQTT offers no MQTT message event or device list":"no_mqtt_event","only the last frame per device, from the coordinator's device table (ZeroStack)":"zs_table_rssi","the coordinator's device table cannot be read right now; it is tried again later":"zs_table_retry","the coordinator does not report MT_CAP_ZS":"zs_no","only a Z-Stack coordinator with herdsman's request queue can be asked":"zs_needs_zstack","not checked yet; the check is started by the user":"zs_unchecked","EmberZNet incoming message callback (LQI and RSSI)":"ember_frames","EmberZNet lastHopRssi of every frame":"ember_rssi","EmberZNet reports no last hop or radius per frame":"ember_no_hops","EmberZNet route record callback":"ember_route","EmberZNet sends no reset indication; serial link failures are ncp_errors":"ember_no_reset","EmberZNet trust center join callback":"ember_join","UNPI framing is Z-Stack only; EmberZNet reports ash_errors":"ember_no_unpi","EmberZNet messageSent (SLStatus)":"ember_sent","from ezspSendUnicast to its messageSent":"ember_confirm","error counters of the host's ASH layer":"ember_ash","ASH fatal errors and EZSP reset requests":"ember_ncp","EmberZNet stack status callback":"ember_stack","EmberZNet network status callback":"ember_network","zigbee-herdsman's EmberAdapter has no ezsp layer":"no_ezsp","zigbee-herdsman's ASH layer has no readable counters":"no_ash_counters","zigbee-herdsman's EZSP and ASH layers emit no events":"no_ncp_events","not installed":"not_installed","zigbee-herdsman offers no adapter.transport (before 11.0.0)":"old_herdsman","no Home Assistant Supervisor":"no_supervisor","Supervisor data not ready yet":"supervisor_not_ready","no Zigbee2MQTT add-on installed":"no_z2m_addon"},Q9=[[/^adapter (.+) offers no Z-Stack byte stream$/,"adapter_no_stream",["adapter"]],[/^zigbee-herdsman's Ezsp has no (.+)$/,"ezsp_missing",["name"]],[/^several Zigbee2MQTT add-ons \((.+)\); assignment to instances follows later$/,"several_addons",["slugs"]],[/^Zigbee2MQTT add-on (\S+) \((.+)\) detected; the energy scan uses it once it is chosen in AZD$/,"addon_found",["slug","state"]],[/^adapter (\S+)$/,"adapter",["adapter"]]];function G9(a,C){let e=W9[C];if(e)return a.t(`capability.reason.${e}`);for(let[t,r,i]of Q9){let o=t.exec(C);if(o)return a.t(`capability.reason.${r}`,Object.fromEntries(i.map((H,V)=>[H,o[V+1]??""])))}return C}var st=new Set(["ember_only","no_attempts","no_confirm","adapter_no_stream","ember_no_hops","ember_no_reset","ember_no_unpi","no_ezsp","zs_needs_zstack"]);function U9(a){if(!a)return!1;let C=W9[a]??Q9.find(([e])=>e.test(a))?.[1];return C!==void 0&&st.has(C)}var q5=class extends h{renderSafe(){let C=this.ctx.store.status.state.data;return C?n`${this.renderAzd(C)} ${C.instances.map(e=>this.renderInstance(e))}`:Z(this.ctx,this.ctx.store.status.state.error)}num(C){return C==null?null:String(C)}renderAzd(C){let{i18n:e,platform:t}=this.ctx;return n`<azd-card .heading=${e.t("info.azd")}>
            <p class="muted small">${e.t("info.hint")}</p>
            ${N([[e.t("info.version"),`${C.version} · ${e.t(`sys.mode.${C.mode}`)}`,"azd"],[e.t("info.api"),this.num(C.api_version)],[e.t("info.schema"),this.num(C.schema_version)],[e.t("info.config_schema"),this.num(C.config_schema_version)],[e.t("info.contract"),this.num(C.collector_contract_version)],[e.t("info.ha"),t.hostVersion??null,"ha"],[e.t("info.python"),C.platform?.python??null],[e.t("info.sqlite"),C.platform?.sqlite??null]])}
        </azd-card>`}renderInstance(C){let{i18n:e}=this.ctx,t=R5(C)?.versions,r=C.bridge,i=t?.coordinator??{},o=C.collector_install,H=i.connection?e.t(`info.connection.${i.connection}`):null;return n`<azd-card .heading=${C.name}>
            ${N([[e.t("info.z2m"),t?.z2m??r?.version??null,"z2m"],[e.t("info.herdsman"),t?.herdsman??null],[e.t("info.coordinator_type"),i.type??r?.coordinator?.type??null,"coordinator"],[e.t("info.coordinator_firmware"),i.firmware_revision??t?.coordinator_firmware??r?.coordinator?.revision??null],[e.t("info.coordinator_release"),i.firmware_release??null],[e.t("info.coordinator_product"),this.num(i.product)],[e.t("info.coordinator_transport"),this.num(i.transport_rev)],[e.t("info.coordinator_ezsp"),this.num(i.ezsp_version)],[e.t("info.coordinator_adapter"),i.adapter??null],[e.t("info.coordinator_connection"),H],[e.t("info.zerostack"),i.zerostack?e.textOr(`coord.zerostack.${i.zerostack}`,i.zerostack):null],[e.t("info.coordinator_ieee"),i.ieee??r?.coordinator?.ieee??null],[e.t("info.collector_running"),t?.collector??o?.running_version??null,"collector"],[e.t("info.collector_installed"),o?.installed?.version??null],[e.t("info.collector_bundle"),o?.bundle?.version??null]])}
            ${this.renderCapabilities(C)}
        </azd-card>`}renderCapabilities(C){let{i18n:e}=this.ctx,t={available:"ok",limited:"warn",unsupported:"bad",unknown:"unknown"},r=H=>H.state==="available"?"available":H.state==="unsupported"?U9(H.reason)?"other_adapter":"missing":"partial",i=(H,V)=>e.textOr(`capability.${H.name}`,H.name).localeCompare(e.textOr(`capability.${V.name}`,V.name)),o=(H,V)=>n`<div class="cap">
            <span>${e.textOr(`capability.${H.name}`,H.name)}</span>
            <span class="badge"
                ><span class="dot ${V==="other_adapter"?"unknown":t[H.state]??"unknown"}"></span>${V==="other_adapter"?e.t("caps.state.other_adapter"):e.t(`caps.state.${H.state}`)}</span
            >
            ${H.reason?n`<span class="reason muted small">${G9(e,H.reason)}</span>`:l}
        </div>`;return n`<h3>${e.t("caps.title")}</h3>
            ${C.capabilities.length===0?n`<p class="muted">${e.t("caps.none")}</p>`:n`<div class="caps" data-caps>
                          ${Lt.map(H=>{let V=C.capabilities.filter(s=>r(s)===H).sort(i);return V.length===0?l:n`<section class="cap-group" data-cap-group=${H}>
                                        <h4>${e.t(`caps.group.${H}`)}</h4>
                                        ${V.map(s=>o(s,H))}
                                    </section>`})}
                      </div>`}`}};q5.styles=[x,v`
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
        `];var Lt=["available","partial","missing","other_adapter"];var P3=class{constructor(C,e,t){this.follow=!0;this.unread=0;this.box=null;this.onScroll=()=>this.scrolled();this.render=C,this.changed=e,this.max=t}attach(C){C!==this.box&&(this.box?.removeEventListener("scroll",this.onScroll),this.box=C,C?.addEventListener("scroll",this.onScroll,{passive:!0}))}detach(){this.attach(null)}replace(C){let e=this.box;e&&(e.replaceChildren(),this.unread=0,this.add(C.slice(-this.max)),this.toBottom(),this.report())}append(C){C.length===0||!this.box||(this.add(C),this.follow?(this.trim(this.max),this.toBottom()):(this.unread+=C.length,this.trim(this.max*5)),this.report())}latest(){this.follow=!0,this.unread=0,this.trim(this.max),this.toBottom(),this.report()}add(C){let e=this.box;if(!e)return;let t=document.createDocumentFragment();for(let r of C)t.append(this.render(r));e.append(t)}trim(C){let e=this.box;if(!e)return;let t=e.childElementCount-C;if(t<=0)return;let r=e.scrollHeight;for(let i=0;i<t;i++)e.firstElementChild?.remove();this.follow||(e.scrollTop-=r-e.scrollHeight)}toBottom(){let C=this.box;C&&(C.scrollTop=C.scrollHeight)}scrolled(){let C=this.box;if(!C)return;let e=C.scrollHeight-C.scrollTop-C.clientHeight<24;this.follow&&!e?(this.follow=!1,this.report()):!this.follow&&e&&(this.follow=!0,this.unread=0,this.report())}report(){this.changed({follow:this.follow,unread:this.unread})}},K9="<values hidden>";function j9(a,C,e,t=K9){let r=document.createElement("div");r.className=`line lvl-${a.level}`;let i=document.createElement("span");i.className="at",i.textContent=C;let o=document.createElement("span");o.className="lvl",o.textContent=e;let H=document.createElement("span");return H.className="msg",H.textContent=a.message.replaceAll(K9,t),r.append(i," ",o," ",H),r}var Y9=`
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
`;var dt=1e3,X9=2e3,lt=1e3,e6=["debug","info","warning","error"];function J9(a,C,e){let t=r=>{let i=e6.indexOf(r==="warn"?"warning":r);return i<0?1:i};return t(a.level)<t(C)?!1:e===""||a.message.toLowerCase().includes(e.toLowerCase())}var K2=class extends h{constructor(){super(...arguments);this.minLevel="debug";this.text="";this.follow=!0;this.unread=0;this.loaded=!1;this.problem=null;this.gap=!1;this.chosen="";this.lines=[];this.cursor=0;this.timer=null;this.reading=!1;this.instanceOf="";this.box=new P3(e=>j9(e,new Date(e.at).toLocaleTimeString(this.ctx.i18n.language),this.ctx.i18n.textOr(`log.level.${e.level}`,e.level),this.ctx.i18n.t("log.values_hidden")),e=>{this.follow=e.follow,this.unread=e.unread},lt)}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{this.read()},dt)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null,this.box.detach()}instances(){return this.ctx.store.status.state.data?.instances??[]}instanceId(){let e=this.instances(),t=this.ctx.instanceId??this.chosen;return e.some(r=>r.id===t)?t:e[0]?.id??""}updated(e){super.updated(e),this.box.attach(this.renderRoot.querySelector(".logbox"));let t=this.instanceId();t&&t!==this.instanceOf&&(this.instanceOf=t,this.lines=[],this.cursor=0,this.loaded=!1,this.box.replace([]),this.read())}async read(){let e=this.instanceOf;if(!(!e||this.reading||!this.ctx||!this.ctx.platform.canWrite)){this.reading=!0;try{let t=await this.ctx.platform.client.call("log/list",{instance_id:e,after:this.cursor});if(e!==this.instanceOf)return;this.problem=null,this.cursor=t.next,t.gap&&this.loaded&&(this.gap=!0),this.lines.push(...t.lines),this.lines.length>X9&&this.lines.splice(0,this.lines.length-X9);let r=t.lines.filter(i=>J9(i,this.minLevel,this.text));this.loaded?this.box.append(r):this.box.replace(r),this.loaded=!0}catch(t){this.problem=T(this.ctx,t)}finally{this.reading=!1}}}refilter(){this.box.replace(this.lines.filter(e=>J9(e,this.minLevel,this.text)))}renderSafe(){let{i18n:e}=this.ctx;if(!this.ctx.platform.canWrite)return n`<p class="banner info" role="status">${e.t("log.write_only")}</p>`;let t=this.instances();if(!this.ctx.store.status.state.data)return n`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`;if(t.length===0)return n`<p class="muted">${e.t("devices.no_instances")}</p>`;let r=this.instanceId(),i=t.find(o=>o.id===r)?.bridge?.log_level??null;return n`<div class="toolbar">
                ${t.length>1&&!this.ctx.instanceId?n`<label class="field"
                              >${e.t("header.instance")}
                              <select
                                  .value=${I1(r)}
                                  @change=${o=>{this.chosen=o.target.value}}
                              >
                                  ${t.map(o=>n`<option value=${o.id}>${o.name}</option>`)}
                              </select></label
                          >`:l}
                <label class="field"
                    >${e.t("log.min_level")}
                    <select
                        .value=${I1(this.minLevel)}
                        @change=${o=>{this.minLevel=o.target.value,this.refilter()}}
                    >
                        ${e6.map(o=>n`<option value=${o}>${e.t(`log.min.${o}`)}</option>`)}
                    </select></label
                >
                <label class="field"
                    >${e.t("log.search")}
                    <input
                        type="search"
                        .value=${I1(this.text)}
                        @input=${o=>{this.text=o.target.value,this.refilter()}}
                    />
                </label>
            </div>
            <p class="hint">
                ${e.t("log.hint",{level:i?e.textOr(`log.level.${i}`,i):e.t("value.missing")})}
            </p>
            <div class="state">
                ${this.follow?n`<span class="muted small">${e.t("log.following")}</span>`:n`<span class="chip" role="status">${e.t("log.paused",{count:this.unread})}</span>
                              <button class="btn secondary" @click=${()=>this.box.latest()}>
                                  <azd-icon .path=${J3}></azd-icon>${e.t("log.latest")}
                              </button>`}
                ${this.gap?n`<span class="muted small">${e.t("log.gap")}</span>`:l}
            </div>
            ${this.problem?n`<p class="error-box" role="alert">${this.problem}</p>`:l}
            ${this.loaded?l:n`<p class="muted" aria-busy="true">${e.t("state.loading")}</p>`}
            <div class="logbox" role="log" aria-label=${e.t("log.lines")} tabindex="0"></div>`}};K2.properties={...h.properties,minLevel:{state:!0},text:{state:!0},follow:{state:!0},unread:{state:!0},loaded:{state:!0},problem:{state:!0},gap:{state:!0},chosen:{state:!0}},K2.styles=[x,X5(Y9),v`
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
        `];var t6=v`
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
`,u7=n`<svg viewBox="0 0 28 12" aria-hidden="true"><line x1="2" y1="6" x2="26" y2="6"></line></svg>`;function r6(a,C){let e=G4(C),t=U4(C);return n`<div class="legend" role="group" aria-label=${a.t("map.legend")}>
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><rect class="shape-key" x="-5" y="-5" width="10" height="10" rx="2"></rect></svg
            >${a.t("map.role.coordinator")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true"><circle class="shape-key" r="5"></circle></svg>${a.t("map.role.router")}</span
        >
        <span class="key"
            ><svg viewBox="-14 -6 28 12" aria-hidden="true">
                <rect class="shape-key" x="-3.5" y="-3.5" width="7" height="7" transform="rotate(45)"></rect></svg
            >${a.t("map.role.end_device")}</span
        >
        ${e.map(r=>n`<span class="key k-${r.kind}" data-kind=${r.kind} data-count=${r.count}
                    >${u7}${a.t(`map.kind.${r.kind}`)} (${r.count})</span
                >`)}
        ${t.weak?n`<span class="key k-weak">${u7}${a.t("map.style.weak")} (${t.weak})</span>`:l}
        ${t.unmeasured?n`<span class="key k-unmeasured">${u7}${a.t("map.style.unmeasured")} (${t.unmeasured})</span>`:l}
    </div>`}var Mt=1e4,i6=[1,2,3,5,10],C6="azd.map.neighbors",E3=new Map,a6=new Map,j={search:"",filters:{...Y0},routes:!1,skipOffline:!1},ct=0;function A7(a,C,e){return a.query("network_map/get",{instance_id:C,neighbors:e})}var j2=class extends h{constructor(){super(...arguments);this.route={view:"map"};this.message=null;this.now=Date.now();this.timer=null;this.mount=++ct;this.onKey=e=>{e.key==="Escape"&&this.selectedFor(this.instanceId()??"")&&this.select(null)}}connectedCallback(){super.connectedCallback(),this.dataset.mount=String(this.mount),window.addEventListener("keydown",this.onKey),this.timer=setInterval(()=>{let e=this.result();(e?.scan?.running||t7(e,Date.now())>0)&&(this.now=Date.now()),e?.scan?.running&&this.rereadWhileScanning()},1e3)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener("keydown",this.onKey),this.timer&&clearInterval(this.timer),this.timer=null}rereadWhileScanning(){let e=this.instanceId();if(!this.ctx||!e)return;let t=A7(this.ctx.store,e,this.neighbors()),{loading:r,fetchedAt:i}=t.state;!r&&Date.now()-(i??0)>=Mt&&t.refresh(!0)}instanceId(){return this.route.instanceId?this.route.instanceId:this.ctx.instanceId?this.ctx.instanceId:this.ctx.store.status.state.data?.instances[0]?.id}neighbors(){let e=this.ctx.platform.storage?.getItem(C6);if(e==="all")return"all";let t=Number(e);return i6.includes(t)?t:3}result(){let e=this.instanceId();return!this.ctx||!e?null:A7(this.ctx.store,e,this.neighbors()).state.data??null}selectedFor(e){let t=this.route.instanceId===e?this.route.ieee:void 0;return t&&a6.get(e)!==t&&(a6.set(e,t),E3.set(e,t)),E3.get(e)??null}select(e){let t=this.instanceId();t&&(E3.set(t,e),this.requestUpdate(),e&&this.canvas()?.reveal(e))}canvas(){return this.renderRoot.querySelector("azd-map-canvas")}renderSafe(){let{i18n:e}=this.ctx,t=this.instanceId();if(!t)return n`<azd-card><p class="muted">${e.t("devices.no_instances")}</p></azd-card>`;let r=this.watch(A7(this.ctx.store,t,this.neighbors())),i=r.data;if(!i)return Z(this.ctx,r.error,{failed:"map.load_failed",reason:"call"});queueMicrotask(()=>{this.dataset.ready=String(this.mount)}),this.watch(this.ctx.store.query("system/info"));let o=this.watch(n2(this.ctx,t,"24h")).data,H=new Map((o?.devices??[]).map(S=>[S.ieee,S.category])),V=new Map;for(let[S,Q]of H)(Q==="warning"||Q==="critical")&&V.set(S,Q);let s=Q4(i.edges),d=j.filters!==Y0&&Object.values(j.filters).some(Boolean)?new Set(i.nodes.filter(S=>!W4(S,j.filters,H,s)).map(S=>S.ieee)):null,c=d?.size?i.nodes.filter(S=>!d.has(S.ieee)):i.nodes,M=this.selectedFor(t);M&&d?.has(M)&&(E3.set(t,null),M=null);let p=i.nodes.find(S=>S.ieee===M),m=X0(c,j.search),u=new Set(m.map(S=>S.ieee)),A=j.search.trim()?new Set(c.filter(S=>!u.has(S.ieee)).map(S=>S.ieee)):null,g=K4(p),w=i.nodes.find(S=>S.role==="coordinator")?.ieee,b=new Map;for(let S of w?i.edges:[]){let Q=S.a===w?S.b:S.b===w?S.a:null,Y=Q?N1(this.ctx,t,Q):null;Q&&Y&&b.set(Q,Y)}let F=this.ctx.store.status.state.data?.mode==="replay";return n`${F?n`<p><span class="chip warn">${e.t("map.replay")}</span></p>`:l}
            ${this.renderScanBar(i)}
            ${this.message?n`<div class="banner ${this.message.tone}" role=${this.message.tone==="error"?"alert":"status"}>${this.message.text}</div>`:l}
            ${this.renderTools(i,m.length,M,m)}
            <div class="layout">
                <div class="stage">
                    <div class="area">
                        <azd-map-canvas
                            .nodes=${i.nodes}
                            .edges=${i.edges}
                            .selected=${M}
                            .highlight=${g}
                            .dimmed=${A}
                            .excluded=${d}
                            .hits=${u}
                            .badges=${V}
                            ?movable=${E(this.ctx)==="write"}
                            label=${e.t("map.canvas_label",{nodes:i.nodes.length,edges:i.edges.length})}
                            .describeNode=${S=>this.describeNode(i,S)}
                            .describeEdge=${S=>this.describeEdge(i,S,b)}
                            @node-select=${S=>this.select(S.detail.ieee)}
                            @node-move=${S=>{this.move(t,S.detail)}}
                            @layout-settle=${S=>{this.keepRest(t,S.detail.positions)}}
                        ></azd-map-canvas>
                        <div class="zoom">
                            <button aria-label=${e.t("map.zoom_in")} @click=${()=>this.canvas()?.zoom(1.3)}>
                                <azd-icon .path=${M0}></azd-icon>
                            </button>
                            <button aria-label=${e.t("map.zoom_out")} @click=${()=>this.canvas()?.zoom(1/1.3)}>
                                <azd-icon .path=${l0}></azd-icon>
                            </button>
                            <button aria-label=${e.t("map.fit")} @click=${()=>this.canvas()?.fit(!0)}>
                                <azd-icon .path=${H0}></azd-icon>
                            </button>
                        </div>
                    </div>
                    <div class="under">${r6(this.ctx.i18n,i.edges)}</div>
                </div>
                <azd-card class="detail">${p?this.renderDetail(i,p,H):this.renderSummary(i,c)}</azd-card>
            </div>`}renderScanBar(e){let{i18n:t}=this.ctx,r=e.scan,i=E(this.ctx),o=t7(e,this.now),H=r?.running===!0,V=H&&r?this.renderScanProgress(e,r):n`<div class="grow">${this.renderLastScan(e)}</div>`,s=this.renderScanControls(e,i,H,o);return n`<div class="scanbar">
                ${V}
                ${s}
            </div>
            ${!H&&i==="write"?n`<p class="muted small" data-scan-hint>
                          ${this.scanHint(e)}
                          ${e.channel.streamed?l:n` ${t.t("map.scan.not_streamed_hint")}`}
                          ${o>0?n` <strong>${t.t("map.scan.locked",{min:Math.ceil(o/6e4)})}</strong>`:l}
                      </p>`:l}`}scanHint(e){let{i18n:t}=this.ctx,r=e.scan_estimate,i=o=>t.number(Math.max(1,Math.ceil(o/60)));return j.routes?t.t("map.scan.routes_hint",{max:i(r.max_routes_s)}):t.t("map.scan.hint",{n:t.number(r.routers),max:i(r.max_s)})}renderScanProgress(e,t){let{i18n:r}=this.ctx,i=t.total??0,o=t.done??0,H=t.current,V=H?Math.max(0,Math.round((this.now-H.since)/1e3)):null,s=t.mode!=="not_streamed";return n`<div class="grow" role="status">
            ${s?n`<strong>${r.t("map.scan.progress",{done:o,total:i})}</strong>`:n`<span class="chip">${r.t("map.scan.not_streamed")}</span>
                          <div class="small" data-no-progress>${r.t("map.scan.not_streamed_progress",{total:i})}</div>`}
            ${t.state==="waiting"?n`<div class="muted small">${r.t("map.scan.waiting_radio")}</div>`:l}
            ${H?n`<div class="muted small">
                          ${r.t(`map.scan.query.${H.query}`,{name:H.ieee?this.nameOf(e,H.ieee):"",attempt:H.attempt})}
                          · ${r.t("map.scan.wait",{s:V??0,max:Math.round(H.timeout_ms/1e3)})}
                      </div>`:l}
            ${t.last_answer?n`<div class="muted small">
                          ${r.t("map.scan.last_answer",{name:t.last_answer.ieee?this.nameOf(e,t.last_answer.ieee):r.t("map.scan.z2m"),ago:r.ago(t.last_answer.at,this.now)})}
                      </div>`:l}
            ${s?n`<progress max=${Math.max(1,i)} .value=${o} aria-label=${r.t("map.scan.progress",{done:o,total:i})}></progress>`:n`<progress aria-label=${r.t("map.scan.not_streamed")}></progress>`}
        </div>`}renderScanControls(e,t,r,i){let{i18n:o}=this.ctx,H=e.scan;return t!=="write"?n`<span class="muted small">${o.t(t==="replay"?"map.scan.replay":"map.scan.read_only")}</span>`:r?n`<button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>{this.cancel(H?.task_id??null)}}>
                ${o.t("map.scan.cancel")}
            </button>`:n`<label class="check"
                ><input
                    type="checkbox"
                    .checked=${j.routes}
                    @change=${V=>{j.routes=s1(V),this.requestUpdate()}}
                />${o.t("map.scan.routes")}</label
            >
            <label class="check" title=${e.channel.streamed?"":o.t("map.scan.skip_offline_z2m")}
                ><input
                    type="checkbox"
                    .checked=${j.skipOffline}
                    ?disabled=${!e.channel.streamed}
                    @change=${V=>{j.skipOffline=s1(V),this.requestUpdate()}}
                />${o.t("map.scan.skip_offline")}</label
            >
            <button class="btn" ?disabled=${!!this.busy||i>0} @click=${()=>{this.scan(e.instance_id)}}>
                <azd-icon .path=${C1}></azd-icon>${o.t("map.scan.start")}
            </button>
            ${V1(this.ctx,"network_map/scan")}`}renderLastScan(e){let{i18n:t}=this.ctx,r=e.scan;if(!r?.finished_at)return n`<span class="muted">${t.t(e.tables.count?"map.scan.tables_only":"map.scan.never")}</span>`;let i=r.state!=="succeeded";return n`<span class=${i?"chip warn":"muted"}
            >${t.t(`map.source.${r.source}`)} · ${t.dateTime(r.finished_at)}
            (${t.ago(r.finished_at,this.now)})${i?n` · ${t.textOr(`map.scan.state.${r.state}`,r.state)}`:l}${r.mode==="not_streamed"?n` · ${t.t("map.scan.not_streamed")}`:l}</span
        >`}async scan(e){this.message=null;let t={instance_id:e,routes:j.routes,...j.skipOffline?{skip_offline:!0}:{}};await this.call("network_map/scan",t,r=>{r.started||(this.message={tone:"info",text:this.ctx.i18n.t("map.scan.joined")})},`${this.ctx.i18n.t("map.scan.failed")} `)}async cancel(e){if(e){this.busy=!0;try{await this.ctx.store.client.call("task/cancel",{id:e})}catch(t){this.message={tone:"error",text:T(this.ctx,t)}}finally{this.busy=!1}}}async call(e,t,r,i=""){await this.whileBusy(async()=>{try{r?.(await this.ctx.store.client.call(e,t))}catch(o){this.message={tone:"error",text:`${i}${T(this.ctx,o)}`}}})}async move(e,t){try{await this.ctx.store.client.call("network_map/layout/move",{instance_id:e,...t,pinned:!0})}catch(r){this.canvas()?.revert(t.ieee),this.message={tone:"error",text:T(this.ctx,r)}}}async keepRest(e,t){if(E(this.ctx)!=="write"||t.length===0)return;let r=this.result()?.layout_version;try{await this.ctx.store.client.call("network_map/layout/settle",{instance_id:e,positions:t,...r===void 0?{}:{layout_version:r}})}catch(i){this.message={tone:"error",text:T(this.ctx,i)}}}async rearrange(e){await this.call("network_map/layout/reset",{instance_id:e},()=>this.canvas()?.follow())}renderTools(e,t,r,i){let{i18n:o}=this.ctx,H=j.filters,V=p=>{j.filters={...j.filters,...p},this.requestUpdate()},s=e.nodes.filter(p=>p.role==="router").sort((p,m)=>(p.name??p.ieee).localeCompare(m.name??m.ieee)),L=X4(e.nodes),d=r?i.findIndex(p=>p.ieee===r):-1,c=this.neighbors(),M=(p,m)=>D1(o.t(`map.filter.${p}`),String(H[p]??""),[["",o.t(`map.filter.${p}_all`)],...m],u=>V({[p]:u}));return n`<div class="toolbar">
            <input
                class="search"
                type="search"
                aria-label=${o.t("map.search")}
                placeholder=${o.t("map.search")}
                .value=${j.search}
                @input=${p=>{j.search=O(p);let m=X0(e.nodes,j.search)[0];m&&this.select(m.ieee),this.requestUpdate()}}
                @keydown=${p=>{if(p.key!=="Enter"||i.length===0)return;let m=i[(d+1)%i.length];m&&this.select(m.ieee)}}
            />
            ${j.search.trim()?n`<span class="count" aria-live="polite">${t?`${d+1>0?d+1:1}/${t}`:o.t("map.no_hits")}</span>`:l}
            ${M("role",[["router",o.t("map.role.router")],["end_device",o.t("map.role.end_device")]])}
            ${M("category",["critical","warning","watch","insufficient","ok"].map(p=>[p,o.t(`diag.category.${p}`)]))}
            ${M("router",s.map(p=>[p.ieee,z(o,p.name,p.ieee)]))}
            ${M("signal",[["weak",o.t("map.filter.signal_weak")],["unmeasured",o.t("map.filter.signal_unmeasured")]])}
            ${L.length?M("area",L.map(p=>[p,p])):l}
            ${D1(o.t("map.neighbors"),String(c),[...i6.map(p=>[String(p),o.t("map.neighbors_n",{n:p})]),["all",o.t("map.neighbors_all")]],p=>{this.ctx.platform.storage?.setItem(C6,p),this.requestUpdate()})}
            ${E(this.ctx)==="write"?n`<button class="btn secondary" ?disabled=${!!this.busy} @click=${()=>{this.rearrange(e.instance_id)}}>
                          ${o.t("map.rearrange")}
                      </button>`:l}
        </div>`}nameOf(e,t){let r=e.nodes.find(i=>i.ieee===t);return r?.role==="coordinator"?this.ctx.i18n.t("map.role.coordinator"):z(this.ctx.i18n,r?.name??null,t)}describeNode(e,t){let{i18n:r}=this.ctx,i=[this.nameOf(e,t.ieee),r.t(`map.role.${t.role}`)];return t.availability==="offline"&&i.push(r.t("map.availability.offline")),t.unattached&&i.push(r.t(`map.unattached.${t.unattached}`)),i.join(", ")}describeEdge(e,t,r){let{i18n:i}=this.ctx,o=e.nodes.find(d=>d.role==="coordinator")?.ieee,H=t.a===o?r.get(t.b):t.b===o?r.get(t.a):void 0,V=`${this.nameOf(e,t.a)} – ${this.nameOf(e,t.b)}`,s=Object.entries(t.lqi_by).map(([d,c])=>i.t("map.edge.lqi_by",{name:this.nameOf(e,d),lqi:c??"–"})).join(", "),L=t.lqi_at??t.observed_at;return[V,i.t(`map.kind.${t.kind}`),t.measured?s:i.t("map.style.unmeasured"),H?i.t("map.edge.rssi",{value:i.withUnit(H.rssi,"unit.dbm")}):"",L?i.ago(L,this.now):""].filter(Boolean).join(" · ")}renderSummary(e,t){let{i18n:r}=this.ctx,i={coordinator:0,router:0,end_device:0,unknown:0};for(let s of e.nodes)i[s.role]+=1;let o={coordinator:0,router:0,end_device:0,unknown:0};for(let s of t)o[s.role]+=1;let H=s=>t.length===e.nodes.length?i[s]:r.t("map.x_of_y",{x:o[s],y:i[s]}),V=e.nodes.filter(s=>s.zone==="offline").length;return n`<h2>${r.t("map.summary")}</h2>
            ${N([[r.t("map.role.router"),H("router")],[r.t("map.role.end_device"),H("end_device")],[r.t("map.tables"),e.tables.newest_at?r.t("map.tables_age",{count:e.tables.count,ago:r.ago(e.tables.newest_at,this.now)}):r.t("map.no_tables")],!!V&&[r.t("map.offline_zone"),V],!!e.rtg_unsupported&&[r.t("map.rtg_unsupported"),e.rtg_unsupported]],"")}
            <p class="muted small">${r.t("map.select_hint")}</p>`}renderDetail(e,t,r){let{i18n:i}=this.ctx,o=e.instance_id,H=r.get(t.ieee),V=t.table,s=this.ctx.platform.deviceLink?.(t.ieee)??null,L={view:"diagnosis",stop:"devices",instanceId:o,ieee:t.ieee},d={view:"device",instanceId:o,ieee:t.ieee};return n`<h2>${this.nameOf(e,t.ieee)}</h2>
            ${N([[i.t("map.detail.role"),i.t(`map.role.${t.role}`)],(t.manufacturer||t.model)&&[i.t("map.detail.model"),[t.manufacturer,t.model].filter(Boolean).join(" · ")],[i.t("map.detail.availability"),n`${i.t(`map.availability.${t.availability??"unknown"}`)}${t.last_seen?n` · ${i.t("map.detail.last_seen",{ago:i.ago(t.last_seen,this.now)})}`:l}`],H&&[i.t("map.detail.diagnosis"),i.t(`diag.category.${H}`)],t.area&&[i.t("map.detail.area"),t.area],t.role==="end_device"&&[i.t("map.detail.parent"),this.parentValue(e,t)],t.unattached&&[i.t("map.detail.note"),i.t(`map.unattached.${t.unattached}`)],[i.t("map.detail.path"),this.pathValue(e,t)],[i.t("map.detail.neighbors"),i.t(`map.neighbor_state.${t.neighbor_state}`)],V&&[i.t("map.detail.table"),this.tableValue(t,V)]],"")}
            <div class="links">
                ${_(this.ctx,L,i.t("map.open_diagnosis"),"btn secondary")}
                ${_(this.ctx,d,i.t("map.open_device"),"btn secondary")}
                ${s?n`<a class="btn secondary" href=${s} target="_top">${i.t("map.open_ha")}</a>`:l}
            </div>`}parentValue(e,t){let{i18n:r}=this.ctx;return t.parent?.value?n`${this.nameOf(e,t.parent.value)}
            <span class="muted small"
                >(${r.t(`map.source.${t.parent.source??"unknown"}`)}${t.parent.observed_at?n`, ${r.ago(t.parent.observed_at,this.now)}`:l}${t.parent.reliability==="possibly_stale"?n`, <span data-parent-stale>${r.t("route.reliability.possibly_stale")}</span>`:l})</span
            >`:r.t(t.parent?.reliability==="contradictory"?"map.detail.parent_contradictory":"map.detail.parent_unknown")}pathValue(e,t){let{i18n:r}=this.ctx,i=t.path;return i?n`<ol class="chain">
                ${i.nodes.map(o=>n`<li>${this.nameOf(e,o)}</li>`)}
            </ol>
            <span class="muted small"
                >${r.t(`map.path.${i.kind}`)} · ${r.ago(i.observed_at,this.now)}${i.estimated?n` · ${r.t("map.path.estimated")}`:l}${i.gap?.hops?n` · ${r.t("map.path.gap",{hops:i.gap.hops})}`:l}</span
            >`:r.t("map.path.none")}tableValue(e,t){let{i18n:r}=this.ctx;return n`${t.last_query?n`<strong>${r.t(`map.table.${t.last_query.status}`)}</strong>
                      (${t.last_query.reason}) · ${r.t("map.table.data_from")}`:r.t(`map.table.${t.status}`)} · ${r.t("map.table.entries",{n:t.neighbors})} ·
            ${r.ago(t.at,this.now)} · ${r.t(`map.source.${t.source}`)}
            ${t.routes_status!=="not_asked"?n`<br />${r.t(`map.routes.${t.routes_status}`,{n:t.active_routes})}`:l}
            ${e.rtg_unsupported?n`<br />${r.t("map.routes.remembered")}`:l}`}};j2.properties={...h.properties,route:{attribute:!1},message:{state:!0},now:{state:!0}},j2.styles=[x,t6,v`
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
            /* Map above, legend below it in the same frame: the legend never covers a
               node (it used to lie over the lower edge, where the coordinator can sit). */
            .stage {
                display: flex;
                flex-direction: column;
                height: min(72vh, 820px);
                min-height: 380px;
                border: 1px solid var(--divider-color, #e0e0e0);
                border-radius: 12px;
                background: var(--card-background-color, #fff);
                overflow: hidden;
            }
            .area {
                position: relative;
                flex: 1 1 auto;
                min-height: 0;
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
            .under {
                flex: none;
                border-top: 1px solid var(--divider-color, #e0e0e0);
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
        `];function v7(a){let C=a.connection;return C?a.transport==="replay"?{tone:"unknown",key:"infra.mqtt.replay"}:C.connected?{tone:"ok",key:"infra.mqtt.connected"}:{tone:"bad",key:C.problem?`infra.mqtt.problem.${C.problem}`:"infra.mqtt.down"}:{tone:"unknown",key:"infra.mqtt.none"}}function h7(a){let C=a.collector?.state??(a.ingest.last_batch_at==null?"none":void 0);return C==="none"?{tone:"unknown",key:"infra.collector.none"}:C==="active"?{tone:"ok",key:"infra.collector.active"}:C==="quiet"?{tone:"warn",key:"infra.collector.quiet"}:{tone:"unknown",key:"infra.collector.unjudged"}}function B3(a,C){if(C!=="connected")return{tone:"unknown",key:"infra.z2m.connecting"};if(!a.connection?.connected)return{tone:"unknown",key:"infra.z2m.no_mqtt"};let e=a.bridge;return e?e.state==="online"?{tone:"ok",key:"infra.z2m.online"}:e.state==="offline"?{tone:"bad",key:"infra.z2m.offline"}:e.received?{tone:"unknown",key:"infra.z2m.no_state"}:{tone:"unknown",key:"infra.z2m.waiting"}:{tone:"unknown",key:"infra.z2m.unknown"}}function o6(a){return a.connection?.connected===!0&&a.ingest.last_batch_at===null}function D3(a){return a?a.failure?{tone:"bad",key:"infra.storage.failed"}:a.backend==="memory"?{tone:"warn",key:"infra.storage.memory"}:a.ready!==!0?{tone:"unknown",key:"infra.storage.opening"}:a.state==="failed"?{tone:"bad",key:"infra.storage.failed"}:a.paused?{tone:"warn",key:"infra.storage.paused"}:(a.write_errors??0)>0&&a.write_backoff_s?{tone:"warn",key:"infra.storage.write_errors"}:{tone:"ok",key:"infra.storage.ok"}:{tone:"unknown",key:"infra.storage.unknown"}}var H6=["batches_lost","batches_rejected","batches_late","batches_bad_time","collector_dropped_events","events_invalid","events_unknown_type","events_bad_time","events_unresolved_device","internal_errors"];function W5(a){return a.includes("bad")?"bad":a.includes("warn")?"warn":a.includes("unknown")?"unknown":"ok"}var n6="azd.dismissed.collector.v1",Q5=class extends h{constructor(){super(...arguments);this.dismissed=new Set;this.onPeriod=()=>this.requestUpdate()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(W,this.onPeriod)}connectedCallback(){super.connectedCallback(),window.addEventListener(W,this.onPeriod);try{let e=this.ctx?.platform.storage?.getItem(n6);this.dismissed=new Set(e?JSON.parse(e):[])}catch{this.dismissed=new Set}}renderSafe(){let{store:e,i18n:t}=this.ctx,r=e.status.state,i=r.data,o=x1(this.ctx),H=r.stale?"stale":"",V=(L,d)=>n`<azd-card class="span-6 ${H}" .heading=${L}>${d}</azd-card>`,s=L=>o.map(L);return n`
            <div class="grid">
                ${this.renderBanners(o)}
                <azd-card class="span-12 ${H}">${this.renderBand(i,o)}</azd-card>
                ${i?[s(L=>n`<azd-metric-overview
                                      class="span-12"
                                      .ctx=${this.ctx}
                                      .rev=${this.rev}
                                      .instance=${L}
                                      ?multiple=${o.length>1}
                                      ><azd-card slot="side" class=${H} .heading=${t.t("infra.title")}
                                          >${this.renderInfrastructure(L,i)}</azd-card
                                      ></azd-metric-overview
                                  >`),s(L=>V(t.t("bridge.title"),this.renderBridge(L))),s(L=>n`<azd-router-card
                                      class="span-6"
                                      .ctx=${this.ctx}
                                      .rev=${this.rev}
                                      .instance=${L}
                                      .period=${e1(this.ctx.platform.storage??void 0)}
                                  ></azd-router-card>`),s(L=>n`<azd-radio-card class="span-6" .ctx=${this.ctx} .rev=${this.rev} .instance=${L}></azd-radio-card>`),s(L=>V(t.t("collector.title"),this.renderCollector(L))),V(t.t("storage.title"),this.renderStorage(i.storage))]:n`<azd-card class="span-6" .heading=${t.t("infra.title")}>${this.renderSourceState()}</azd-card>`}
            </div>
        `}renderSourceState(){return Z(this.ctx,this.ctx.store.status.state.error,{failed:null})}renderBanners(e){let{i18n:t,store:r,platform:i}=this.ctx,o=[];r.status.state.data?.mode==="replay"&&o.push(R("info",v1,t.t("banner.replay")));for(let H of e){if(!o6(H)||this.dismissed.has(H.id))continue;let V=i.storage?n`<button
                      class="icon-btn"
                      @click=${()=>this.dismiss(H.id)}
                      aria-label=${t.t("action.dismiss")}
                      title=${t.t("action.dismiss")}
                  >
                      <azd-icon .path=${r2}></azd-icon>
                  </button>`:l;o.push(R("warn",G,n`<strong>${e.length>1?`${H.name}: `:""}${t.t("banner.collector.title")}</strong>
                        – ${t.t("banner.collector.text")}
                        <a href=${O5(t)} target="_blank" rel="noreferrer">${t.t("banner.collector.link")}</a>
                        · ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}`,{end:V}))}for(let H of e){let V=H.collector_install;if(!V||!a7.has(V.state))continue;let s=V.state==="update_available"?"banner.collector_update.title":"banner.collector_mismatch.title";o.push(R("info",I,n`<strong>${e.length>1?`${H.name}: `:""}${t.t(s)}</strong>
                        – ${t.t("banner.collector_update.text",{installed:V.installed?.version??V.running_version??"–",bundle:V.bundle?.version??"–"})}
                        · ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}`,{cls:"with-action",end:n`<azd-collector-install
                            compact
                            .ctx=${this.ctx}
                            .rev=${this.rev}
                            .instance=${H}
                        ></azd-collector-install>`}))}return o.length?n`<div class="span-12 banners">${o}</div>`:n``}dismiss(e){this.dismissed.add(e);try{this.ctx.platform.storage?.setItem(n6,JSON.stringify([...this.dismissed].slice(-50)))}catch{}this.requestUpdate()}renderBand(e,t){let{i18n:r}=this.ctx;if(!e)return n`<div class="band">
                <div class="band-main">
                    <azd-icon class="band-icon unknown" .path=${v1}></azd-icon>
                    <div>${this.renderSourceState()}</div>
                </div>
            </div>`;let i=t.map(v7),o=t.map(b=>B3(b,this.ctx.store.client.link)),H=t.map(b=>h7(b)),V=D3(e.storage),s=H.map(b=>b.tone==="unknown"?"warn":b.tone),L=t.length===0?"unknown":W5([...i.map(b=>b.tone),...o.map(b=>b.tone),...s,V.tone]),d=t.length===0?r.t("band.no_instances"):r.t(`band.headline.${L}`),c=t.length===0?r.t("band.add_instance"):this.bandSentence(i,o,H),M=t.map(b=>b.bridge).filter(b=>b&&b.devices!==null),p=b=>M.some(F=>F?.[b]!==null&&F?.[b]!==void 0)?M.reduce((F,S)=>F+(S?.[b]??0),0):null,m=M.length?p("devices"):t.reduce((b,F)=>b+F.devices,0),u=p("routers"),A=p("offline"),g=t.filter(b=>b.connection?.connected).length,w=(b,F,S)=>n`<div class="stat">
            <azd-icon .path=${b}></azd-icon>
            <div>
                <div class="value">${F}</div>
                <div class="muted small">${S}</div>
            </div>
        </div>`;return n`<div class="band">
            <div class="band-main">
                <azd-icon class="band-icon ${L}" .path=${L==="ok"?A1:L==="unknown"?v1:G}></azd-icon>
                <div>
                    <h2>${d}</h2>
                    <p class="muted">${c}</p>
                </div>
            </div>
            <div class="stats">
                ${m!==null?w(y1,r.number(m),r.t("band.devices")):l}
                ${u!==null?w(i2,r.number(u),r.t("band.routers")):l}
                ${A!==null?w(G,r.number(A),r.t("band.offline")):l}
                ${w(x5,`${r.number(g)}/${r.number(t.length)}`,r.t("band.instances_connected"))}
                ${this.renderRatings(t)}
            </div>
        </div>`}renderRatings(e){let{i18n:t}=this.ctx;if(e.length===0)return l;let r=e1(this.ctx.platform.storage??void 0),i=k3(e.map(V=>this.watch(n2(this.ctx,V.id,r,!1)).data?.counts));if(!i)return l;let o=this.ctx.platform.basePath,H=(V,s)=>{let L={view:"diagnosis",stop:"devices",filter:V};return n`<a
                class="stat ${V}"
                data-rating=${V}
                href=${P(L,o)}
                @click=${d=>a1(this.ctx,d,L)}
            >
                <azd-icon .path=${s}></azd-icon>
                <div>
                    <div class="value">${t.number(i[V])}</div>
                    <div class="muted small">${t.t(`band.rating.${V}`)}</div>
                </div>
            </a>`};return n`${H("critical",l1)}${i.warning>0?H("warning",G):l}${H("watch",M1)}`}bandSentence(e,t,r){let{i18n:i}=this.ctx,o=W5(e.map(s=>s.tone)),H=W5(t.map(s=>s.tone)),V=W5(r.map(s=>s.tone));return i.t("band.sentence",{mqtt:i.t(`band.mqtt.${o}`),z2m:i.t(`band.z2m.${H}`),collector:i.t(`band.collector.${V}`)})}dot(e){return n`<span class="dot ${e}"></span>`}badge(e){return n`<span class="badge">${this.dot(e.tone)}${this.ctx.i18n.t(e.key)}</span>`}renderInfrastructure(e,t){let{i18n:r}=this.ctx,i=t.generated_at??Date.now(),o=e.connection,H=B3(e,this.ctx.store.client.link),V=e.bridge,s=V?.last_device_message??null,L=e.ingest.last_batch_at,d=M=>M?n`<span class="muted small">${M}</span>`:l,c=(M,p,m)=>n`<div class="row">
            <azd-icon .path=${M}></azd-icon>
            <span>${p}</span>
            <span class="state">${m}</span>
        </div>`;return n`
            <div class="inst-title">
                <strong>${e.name}</strong><span class="muted small">${e.base_topic}</span>
            </div>
            <div class="rows">
                ${c(u0,r.t("infra.mqtt"),n`${this.badge(v7(e))}
                    ${d(o?.connected&&o.since&&e.transport!=="replay"?r.t("infra.since",{time:r.ago(o.since,i)}):o?.message)}`)}
                ${c(d0,r.t("infra.z2m"),n`${this.badge(H)} ${d(V?.version&&r.t("infra.z2m.version",{version:V.version}))}
                    ${d(V?.state_at&&H.tone!=="unknown"&&r.t("infra.z2m.reported",{time:r.ago(V.state_at,i)}))}`)}
                ${c(Z5,r.t("infra.last_message"),s?n`<span>${r.ago(s.at,i)}</span>${d(s.name??s.ieee)}`:n`<span class="badge">${this.dot("unknown")}${r.t("infra.last_message.none")}</span>`)}
                ${c(M5,r.t("infra.collector"),n`${this.badge(h7(e))}
                    ${d(L&&r.t("infra.collector.last",{time:r.ago(L,i)}))}`)}
                ${c(c5,r.t("infra.storage"),this.badge(D3(t.storage)))}
            </div>
            <div class="card-foot muted small">
                ${t.generated_at?r.t("state.as_of",{time:r.dateTime(t.generated_at)}):l}
                ${this.ctx.store.status.state.stale?n` · <strong>${r.t("state.stale")}</strong>`:l}
            </div>
        `}renderBridge(e){let{i18n:t,store:r}=this.ctx,i=e.bridge,o=this.ctx.platform.basePath,H=t.t("value.missing"),V=(c,M)=>c==null?H:M(c),s=(c,M,p,m)=>n`<a
            class="navrow"
            href=${P(c,o)}
            @click=${u=>a1(this.ctx,u,c)}
        >
            <azd-icon .path=${M}></azd-icon>
            <span class="grow">${p}<span class="muted small detail">${m}</span></span>
            <azd-icon .path=${a0}></azd-icon>
        </a>`,L=i?.devices??null,d=i?.groups??null;return n`
            <div class="inst-title">
                <strong>${e.name}</strong>
                ${this.badge(B3(e,r.client.link))}
            </div>
            ${i?.restart_required?R("warn",G,t.t("bridge.restart_required")):l}
            ${i?.received?N([[t.t("bridge.version"),i.version??H],[t.t("bridge.coordinator"),i.coordinator?.type?t.t("bridge.coordinator_value",{type:i.coordinator.type,revision:i.coordinator.revision??H}):H],[t.t("bridge.channel"),i.network?.channel??H],[t.t("bridge.permit_join"),V(i.permit_join,c=>t.t(`bridge.permit_join.${c?"open":"closed"}`))],[t.t("bridge.availability"),V(i.availability_enabled,c=>t.t(c?"value.on":"value.off"))]]):n`<p class="muted">${t.t("bridge.no_data")}</p>`}
            <nav class="navrows" aria-label=${t.t("bridge.nav")}>
                ${s({view:"devices",tab:"list"},t2,t.t("devices.tab.list"),L===null?"":i?.offline!==null&&i?.offline!==void 0?t.t("bridge.nav.devices_offline",{count:t.number(L),offline:t.number(i.offline)}):t.t("bridge.nav.devices",{count:t.number(L)}))}
                ${s({view:"devices",tab:"groups"},u5,t.t("devices.tab.groups"),d===null?"":t.t("bridge.nav.groups",{count:t.number(d)}))}
                ${s({view:"devices",tab:"bindings"},v5,t.t("devices.tab.bindings"),"")}
            </nav>
        `}renderCollector(e){let{i18n:t}=this.ctx,r=e.ingest,i=H6.filter(o=>(r[o]??0)>0);return n`
            <div class="inst-title">
                <strong>${e.name}</strong>
            </div>
            ${N([[t.t("collector.batches_accepted"),t.withUnit(r.batches_accepted,"unit.batches")],[t.t("collector.events_accepted"),t.withUnit(r.events_accepted,"unit.events")],[t.t("collector.observations_created"),t.withUnit(r.observations_created,"unit.values")],...i.map(o=>[t.t(`collector.${o}`),n`<span class="badge">${this.dot("warn")}${t.number(r[o])}</span>`]),[t.t("collector.last_rejection"),r.last_rejection||null]])}
            ${i.length===0&&r.batches_accepted>0?n`<p class="muted small">${t.t("collector.no_problems")}</p>`:l}
            ${_(this.ctx,{view:"settings",section:"collector"},t.t("banner.collector.settings"))}
        `}renderStorage(e){let{i18n:t}=this.ctx,r=e.used_bytes??e.size_bytes,i=e.max_size_bytes,o=r!==void 0&&i?Math.min(100,r/i*100):void 0,H=(V,s)=>V?s(V):null;return n`
            ${this.badge(D3(e))}
            ${o!==void 0&&r!==void 0&&i?n`<div
                              class="meter"
                              role="meter"
                              aria-valuemin="0"
                              aria-valuemax="100"
                              aria-valuenow=${Math.round(o)}
                              aria-label=${t.t("storage.used")}
                          >
                              <svg width="100%" height="8" aria-hidden="true">${y`<rect class="fill" x="0" y="0" height="8" width=${`${o}%`}></rect>`}</svg>
                          </div>
                          <p class="small">${t.t("storage.used_of",{used:t.bytes(r),max:t.bytes(i)})}</p>`:l}
            ${N([[t.t("storage.failure"),e.failure||null],[t.t("storage.set_aside"),e.set_aside?`${e.set_aside}${e.set_aside_reason?` (${e.set_aside_reason})`:""}`:null],[t.t("storage.oldest_raw"),H(e.oldest?.raw,V=>t.dateTime(V))],[t.t("storage.oldest_events"),H(e.oldest?.events,V=>t.dateTime(V))],[t.t("storage.last_flush"),H(e.last_flush_at,V=>t.ago(V))],typeof e.buffered_observations=="number"&&[t.t("storage.buffered"),t.withUnit(e.buffered_observations,"unit.values")],(e.dropped_observations??0)>0&&[t.t("storage.dropped"),t.withUnit(e.dropped_observations??0,"unit.values")]])}
        `}};Q5.styles=[x,v`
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
            /* A band with an action: on narrow screens the action moves below the text
               instead of squeezing it into a column. */
            .banner.with-action {
                flex-wrap: wrap;
            }
            .banner.with-action .grow {
                flex: 1 1 16em;
            }
            .banner.with-action > azd-collector-install {
                margin-left: auto;
            }
        `];var V6=["response_time","loss","retries","signal","hops","report_interval","rejoins","routing","availability","samples","checks"],pt="exclusions",mt={watch_ms:"response_ms",watch_p95_ms:"response_p95_ms"},f7={ms:"unit.ms","%":"unit.percent",dBm:"unit.dbm",lqi:"unit.lqi",hops:"unit.hops",min:"unit.minutes",count:"diag.unit.count","count/h":"diag.unit.per_hour"};function g7(a,C,e){let{i18n:t}=a;if(e==null)return t.t("diag.value.unset");if(typeof e=="boolean")return t.t(e?"diag.value.on":"diag.value.off");if(Array.isArray(e))return e.length?e.map(r=>s6(a,String(r))).join(", "):t.t("diag.value.none");if(typeof e=="number"){let r=C?.unit?f7[C.unit]:void 0;return r?t.withUnit(e,r):t.number(e)}return String(e)}function x7(a,C){return C?a.i18n.textOr(`diag.source.${C}`,C):""}function s6(a,C){return a.i18n.textOr(`diag.warning.${C}`,C)}function ut(a){return a.platform.canWrite}var Y2=class extends h{constructor(){super(...arguments);this.instanceId="";this.level={kind:"global"};this.status=null;this.open=new Set;this.draft=null;this.draftOf="";this.dirty=!1}config(){return this.ctx.store.query("diagnostics/config",{instance_id:this.instanceId})}device(){return this.level.kind!=="device"?null:this.ctx.store.query("diagnostics/effective",{instance_id:this.instanceId,ieee:this.level.ieee})}levelKey(){let e=this.level;return`${this.instanceId}|${e.kind}|${e.kind==="profile"?e.id:e.kind==="device"?e.ieee:""}`}willUpdate(e){(e.has("level")||e.has("instanceId"))&&this.draftOf.split("#")[0]!==this.levelKey()&&(this.open.clear(),this.draft=null,this.dirty=!1,this.status=null)}saved(e,t){let r=this.level;if(r.kind==="global")return e.global;if(r.kind==="instance")return e.instance;if(r.kind==="profile"){let i=e.profiles.find(o=>o.id===r.id);return i?{settings:i.settings,effective:i.effective,profile:i}:null}return t?{settings:t.settings,effective:t.effective}:null}savedProfile(e,t){if(this.level.kind!=="device")return"";let r=e.devices[this.level.ieee]?.profile;return r||(t?.profile.mode==="none"?"none":t?.profile.mode==="manual"?t.profile.id??"auto":"auto")}initDraft(e,t){let r=this.saved(e,t);if(!r)return;let i=`${this.levelKey()}#${JSON.stringify(r.settings)}#${this.savedProfile(e,t)}`;if(this.draft&&(this.dirty||i===this.draftOf))return;let o={};for(let[V,s]of Object.entries(r.settings))V==="excluded_warnings"||V==="excluded_warnings_inherit"||s!=null&&(o[V]=typeof s=="boolean"?s?"on":"off":String(s));let H=r.settings.excluded_warnings;this.draft={values:o,exclOwn:Array.isArray(H)?H.map(String):null,exclInherit:!Array.isArray(H)||r.settings.excluded_warnings_inherit===!0,profile:this.savedProfile(e,t),name:r.profile?.name??""},this.draftOf=i,this.dirty=!1}parentEffective(e,t){let r=this.level;if(r.kind==="global")return()=>{};if(r.kind==="instance")return V=>e.global.effective[V];if(r.kind==="profile"){let V=e.profiles.find(L=>L.id===r.id),s=L=>V&&L in V.standard_settings?{value:V.standard_settings[L],source:"standard_profile"}:e.instance.effective[L];return L=>{let d=mt[L],c=s(L);if(!d||c&&c.source!=="default"&&!c.coupled_to)return c;let M=s(d);return M&&M.source!=="default"?{...M,coupled_to:d}:c}}let i=this.draft?.profile??"auto",o=i==="auto"?t?.profile.automatic.profile??null:i==="none"?null:i,H=o?e.profiles.find(V=>V.id===o):void 0;return V=>H?H.effective[V]:e.instance.effective[V]}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.config()),r=this.device(),i=r?this.watch(r):null,o=t.data,H=i?.data?.devices[0];if(!o)return this.waiting(t);if(i&&!i.data)return this.waiting(i);let V=this.saved(o,H);if(!V)return n`<p class="muted">${e.t("diag.settings.not_found")}</p>`;this.initDraft(o,H);let s=this.draft,L=this.parentEffective(o,H),d=new Map;for(let[p,m]of Object.entries(o.fields)){let u=d.get(m.group)??[];u.push(p),d.set(m.group,u)}let c=[...d.keys()].sort((p,m)=>(V6.indexOf(p)+1||99)-(V6.indexOf(m)+1||99)),M=ut(this.ctx);return n`
            ${this.renderHeadFields(o,H,s,M)}
            ${c.map(p=>this.section(p,e.textOr(`diag.fgroup.${p}`,p),()=>n`${(d.get(p)??[]).map(m=>this.renderField(m,o.fields[m],V,L,s,M))}`))}
            ${this.section(pt,e.t("diag.fgroup.exclusions"),()=>this.renderExclusions(o,V,L,s,M))}
            ${this.level.kind==="device"||this.level.kind==="profile"?this.section("suggest",e.t("diag.suggest.title"),()=>this.renderSuggestion(M)):l}
            ${M2(this.status)}
            ${M?this.renderActions(V):n`<p class="muted small">${e.t("diag.settings.read_only")}</p>`}
        `}waiting(e){return Z(this.ctx,e.error,{failed:"diag.load_failed",reason:"call"})}section(e,t,r){let i=this.open.has(e);return n`<details
            class="group"
            data-group=${e}
            ?open=${i}
            @toggle=${o=>{if(!this.isConnected)return;let H=o.target;H.open?this.open.add(e):this.open.delete(e),H.open!==i&&this.requestUpdate()}}
        >
            <summary>${t}</summary>
            ${i?r():l}
        </details>`}renderHeadFields(e,t,r,i){let{i18n:o}=this.ctx,H=this.level;if(H.kind==="profile"){let L=e.profiles.find(d=>d.id===H.id);return n`<div class="head-fields">
                <label class="field"
                    >${o.t(L?.builtin?"diag.profile.name_builtin":"diag.profile.name")}
                    <input
                        type="text"
                        maxlength="100"
                        .value=${r.name}
                        ?disabled=${!i}
                        placeholder=${L?.builtin?O1(o,L.id):""}
                        @input=${d=>this.edit(()=>r.name=O(d))}
                /></label>
            </div>`}if(H.kind!=="device"||!t)return l;let V=t.profile.automatic,s=O1(o,V.profile,e.profiles);return n`<div class="head-fields">
            <label class="field"
                >${o.t("diag.settings.profile")}
                <select
                    ?disabled=${!i}
                    @change=${L=>this.edit(()=>r.profile=O(L))}
                >
                    <option value="auto" ?selected=${r.profile==="auto"}>
                        ${o.t("diag.settings.profile_auto",{profile:s})}
                    </option>
                    ${e.profiles.map(L=>n`<option value=${L.id} ?selected=${r.profile===L.id}>${O1(o,L.id,e.profiles)}</option>`)}
                    <option value="none" ?selected=${r.profile==="none"}>${o.t("diag.settings.profile_none")}</option>
                </select>
            </label>
            <p class="muted small" data-assign>
                ${o.t("diag.settings.assign_reason",{profile:s,reason:v9(o,V.reason)})}
            </p>
        </div>`}edit(e){e(),this.dirty=!0,this.status=null,this.requestUpdate()}renderField(e,t,r,i,o,H){let{i18n:V}=this.ctx,s=`f-${e}`,L=o.values[e]??"",d=L===(r.settings[e]===void 0||r.settings[e]===null?"":this.asText(r.settings[e]))&&!this.profileChanged(),c=L===""&&d?r.effective[e]:i(e)??(this.level.kind==="global"?{value:t.default,source:"default"}:void 0),M=V.textOr(`diag.field.${e}`,e),p=t.unit?f7[t.unit]?V.t(f7[t.unit]):t.unit:"",m=this.fieldHint(e,t,L,c,i),u=this.fieldControl(e,t,L,c,H);return n`<div class="field" data-field=${e}>
            <label for=${s}>${M}${p?n` <span class="muted small">(${p})</span>`:l}</label>
            ${u}
            <p class="hint muted small" id="${s}-hint" data-hint>${m}</p>
        </div>`}fieldHint(e,t,r,i,o){let{i18n:H}=this.ctx;if(r!==""){let s=o(e);return H.t("diag.own_value",{parent:s?`${g7(this.ctx,t,s.value)} (${x7(this.ctx,s.source)})`:H.t("diag.value.unset")})}let V=i?H.t("diag.inherits",{value:g7(this.ctx,t,i.value),source:x7(this.ctx,i.source)}):H.t("diag.inherits_unknown");return i?.coupled_to&&(V+=` ${H.t("diag.coupled",{field:H.textOr(`diag.field.${i.coupled_to}`,i.coupled_to)})}`),V}fieldControl(e,t,r,i,o){let{i18n:H}=this.ctx,V=`f-${e}`;return t.kind==="boolean"?n`<select id=${V} ?disabled=${!o} @change=${s=>this.setValue(e,O(s))}>
                ${q([["",H.t("diag.inherit_option")],["on",H.t("diag.value.on")],["off",H.t("diag.value.off")]],r)}
            </select>`:n`<input
                id=${V}
                type="number"
                inputmode="decimal"
                .value=${r}
                min=${t.min??""}
                max=${t.max??""}
                step=${t.kind==="integer"?"1":"any"}
                ?disabled=${!o}
                placeholder=${i&&i.value!==null?String(i.value):""}
                aria-describedby="${V}-hint"
                @input=${s=>{let L=s.target;L.validity.badInput||this.setValue(e,L.value)}}
            />`}asText(e){return typeof e=="boolean"?e?"on":"off":String(e)}profileChanged(){return this.level.kind!=="device"||!this.draft?!1:!this.draftOf.endsWith(`#${this.draft.profile}`)}setValue(e,t){this.edit(()=>{let r=this.draft;t.trim()===""?delete r.values[e]:r.values[e]=t.trim()})}renderExclusions(e,t,r,i,o){let{i18n:H}=this.ctx,V=t.effective.excluded_warnings,s=V?.inherited&&!this.profileChanged()?V:r("excluded_warnings")??{value:[],source:"default"},L=Array.isArray(s.value)?s.value.map(String):[],d=i.exclInherit?L:i.exclOwn??[],c=(p,m)=>this.edit(()=>{let u=i.exclInherit?[...L]:[...i.exclOwn??[]],A=m?[...new Set([...u,p])]:u.filter(g=>g!==p);i.exclOwn=A,i.exclInherit=!1}),M=this.level.kind!=="global";return n`<div data-exclusions>
            ${M?n`<label class="check">
                          <input
                              type="checkbox"
                              data-inherit
                              .checked=${i.exclInherit}
                              ?disabled=${!o}
                              @change=${p=>this.edit(()=>{i.exclInherit=s1(p),!i.exclInherit&&i.exclOwn===null&&(i.exclOwn=[...L])})}
                          />
                          ${H.t("diag.exclusions.inherit")}
                      </label>`:l}
            <p class="muted small" data-exclusion-source>
                ${i.exclInherit&&M?H.t("diag.exclusions.inherited",{list:g7(this.ctx,void 0,L),source:x7(this.ctx,s.source)}):H.t("diag.exclusions.own")}
            </p>
            <div class="checks">
                ${e.warnings.map(p=>n`<label class="check">
                        <input
                            type="checkbox"
                            data-warning=${p}
                            .checked=${d.includes(p)}
                            ?disabled=${!o}
                            @change=${m=>c(p,s1(m))}
                        />
                        ${s6(this.ctx,p)}
                    </label>`)}
            </div>
            <p class="muted small">${H.t("diag.exclusions.note")}</p>
        </div>`}suggestions(){let e={instance_id:this.instanceId};return this.level.kind==="device"&&(e.ieee=this.level.ieee),this.ctx.store.query("diagnostics/suggestions",e)}renderSuggestion(e){let{i18n:t}=this.ctx,r=this.watch(this.suggestions());if(!r.data)return this.waiting(r);let i=this.level,o=i.kind==="device"?r.data.devices.find(d=>d.ieee===i.ieee):i.kind==="profile"?r.data.profiles?.find(d=>d.profile_id===i.id):void 0;if(!o)return n`<p class="muted small">${t.t("diag.suggest.state.none")}</p>`;let H=o.basis,V=d=>typeof d=="number"?t.withUnit(d,"unit.ms"):t.t("diag.not_measured"),s=typeof H.n=="number"?t.t("diag.suggest.basis",{n:t.number(H.n),from:t.dateTime(r.data.start),to:t.dateTime(r.data.end),p50:V(H.p50??H.max_p50),p95:V(H.p95??H.max_p95)}):"",L=t.textOr(`diag.suggest.state.${o.state}`,o.state);return n`<div class="suggest" data-suggestion=${o.state}>
            <p>${L}</p>
            ${o.suggested?n`<p>
                          ${t.t("diag.suggest.values",{p50:V(o.suggested.response_ms),p95:V(o.suggested.response_p95_ms)})}
                      </p>`:l}
            ${s?n`<p class="muted small">${s}</p>`:l}
            ${o.suggested&&e?n`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.applySuggestion()}>
                          ${t.t("diag.suggest.apply")}
                      </button>`:l}
        </div>`}renderActions(e){let{i18n:t}=this.ctx,i=this.level.kind==="profile"&&e.profile?.kind==="own";return n`<div class="actions">
            <button class="btn" ?disabled=${this.busy} aria-busy=${this.busy?"true":"false"} @click=${o=>o.detail<=1&&void this.save()}>
                ${t.t("diag.settings.save")}
            </button>
            <button class="btn secondary" ?disabled=${this.busy} @click=${()=>{this.reset()}}>${t.t("diag.settings.reset")}</button>
            ${i?n`<button class="btn danger" ?disabled=${this.busy} @click=${()=>{this.removeProfile()}}>
                          <azd-icon .path=${p5}></azd-icon>${t.t("diag.profile.delete")}
                      </button>`:l}
        </div>`}ownSettings(){let e=this.draft,t={};for(let[r,i]of Object.entries(e.values))if(i==="on"||i==="off")t[r]=i==="on";else{let o=Number(i.replace(",","."));t[r]=Number.isFinite(o)?o:i}return this.level.kind==="global"?e.exclOwn!==null&&(t.excluded_warnings=e.exclOwn):e.exclInherit?e.exclOwn!==null&&(t.excluded_warnings=e.exclOwn,t.excluded_warnings_inherit=!0):t.excluded_warnings=e.exclOwn??[],t}async run(e,t,r){return await this.whileBusy(async()=>{this.status={phase:"running",text:this.ctx.i18n.t("action.state.running")};try{let o=await this.ctx.platform.client.call(e,t);return this.dirty=!1,this.status={phase:"confirmed",text:this.ctx.i18n.t(r)},this.config().refresh(),this.device()?.refresh(),o??!0}catch(o){return this.status={phase:"error",text:T(this.ctx,o)},null}})??null}async save(){let e=this.level,t=this.draft;if(!t)return;let r=this.ownSettings(),i={instance_id:this.instanceId};if(e.kind==="global")await this.run("diagnostics/global/update",{settings:r},"diag.settings.saved");else if(e.kind==="instance")await this.run("diagnostics/instance/update",{...i,settings:r},"diag.settings.saved");else if(e.kind==="profile"){if(this.config().state.data?.profiles.find(H=>H.id===e.id)?.kind==="own"&&!t.name.trim()){this.status={phase:"error",text:this.ctx.i18n.t("diag.profile.name_required")};return}await this.run("diagnostics/profile/save",{...i,profile_id:e.id,name:t.name.trim(),settings:r},"diag.settings.saved")}else await this.run("diagnostics/device/save",{...i,ieee:e.ieee,profile:t.profile,settings:r},"diag.settings.saved")}async reset(){let{i18n:e}=this.ctx,t=e.t("diag.settings.reset_text");if(!await U(this.ctx,{title:e.t("diag.settings.reset_title"),text:t,confirm:e.t("diag.settings.reset")}))return;let r=this.level,i={instance_id:this.instanceId};r.kind==="global"?await this.run("diagnostics/global/update",{settings:{}},"diag.settings.reset_done"):r.kind==="instance"?await this.run("diagnostics/instance/update",{...i,settings:{}},"diag.settings.reset_done"):r.kind==="profile"?await this.run("diagnostics/profile/reset",{...i,profile_id:r.id},"diag.settings.reset_done"):await this.run("diagnostics/device/reset",{...i,ieee:r.ieee},"diag.settings.reset_done")}async removeProfile(){let{i18n:e}=this.ctx,t=this.level;if(t.kind!=="profile")return;let r=this.config().state.data?.profiles.find(H=>H.id===t.id);if(!await U(this.ctx,{title:e.t("diag.profile.delete_title"),text:e.t("diag.profile.delete_text",{name:O1(e,t.id,this.config().state.data?.profiles),count:e.number(r?.devices.length??0)}),confirm:e.t("diag.profile.delete"),danger:!0}))return;let o=await this.run("diagnostics/profile/delete",{instance_id:this.instanceId,profile_id:t.id},"diag.profile.deleted");o&&this.dispatchEvent(new CustomEvent("profile-deleted",{detail:o.devices?.length??0,bubbles:!0,composed:!0}))}async applySuggestion(){let e=this.level,t={instance_id:this.instanceId};if(e.kind==="device")t.ieee=e.ieee;else if(e.kind==="profile")t.profile_id=e.id;else return;await this.run("diagnostics/suggestion/apply",t,"diag.suggest.applied"),this.suggestions().refresh()}};Y2.properties={...h.properties,instanceId:{type:String},level:{attribute:!1},status:{state:!0}},Y2.styles=[x,v`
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
        `];var W1={selected:"global",deleted:-1},X2=class extends h{constructor(){super(...arguments);this.chosenInstance="";this.assignChoice=""}instanceId(){let e=this.ctx.store.status.state.data?.instances??[],t=this.ctx.instanceId??this.chosenInstance;return e.some(r=>r.id===t)?t:e[0]?.id??""}level(e){let t=W1.selected;return t==="instance"?{kind:"instance"}:t.startsWith("p:")&&e.profiles.some(r=>`p:${r.id}`===t)?{kind:"profile",id:t.slice(2)}:{kind:"global"}}renderSafe(){let{i18n:e,store:t}=this.ctx,r=t.status.state,i=r.data?.instances??[],o=this.instanceId();if(!r.data)return Z(this.ctx,null);if(!o)return n`<p class="muted">${e.t("devices.no_instances")}</p>`;let H=this.watch(t.query("diagnostics/config",{instance_id:o})),V=H.data;if(!V)return Z(this.ctx,H.error,{failed:"diag.load_failed",reason:"call"});let s=this.level(V),L=s.kind==="profile"?`p:${s.id}`:s.kind,d=c=>e.t(`diag.profile.kind.${c.kind}`);return n`
            <div class="bar">
                ${i.length>1&&!this.ctx.instanceId?n`<label class="field"
                              >${e.t("header.instance")}
                              <select @change=${c=>this.chosenInstance=O(c)}>
                                  ${q(i.map(c=>[c.id,c.name]),o)}
                              </select></label
                          >`:l}
                <label class="field"
                    >${e.t("diag.editor.level")}
                    <select
                        data-level
                        @change=${c=>{Object.assign(W1,{selected:O(c),deleted:-1}),this.requestUpdate()}}
                    >
                        <option value="global" ?selected=${L==="global"}>${e.t("diag.editor.global")}</option>
                        <option value="instance" ?selected=${L==="instance"}>${e.t("diag.editor.instance")}</option>
                        ${V.profiles.map(c=>n`<option value="p:${c.id}" ?selected=${L===`p:${c.id}`}>
                                ${O1(e,c.id,V.profiles)} – ${d(c)} (${e.t("diag.editor.devices",{count:e.number(c.devices.length)})})
                            </option>`)}
                    </select></label
                >
                ${this.ctx.platform.canWrite?n`<button class="btn secondary" @click=${()=>{this.create(o)}}>
                              <azd-icon .path=${v0}></azd-icon>${e.t("diag.profile.create")}
                          </button>`:l}
            </div>
            ${W1.deleted>=0?n`<p class="banner info" role="status">${e.t("diag.profile.deleted_note",{count:e.number(W1.deleted)})}</p>`:l}
            <azd-card .heading=${this.levelTitle(s,V)}>
                <div class="meta">${this.renderMeta(s,V,o)}</div>
                <azd-diag-settings
                    .ctx=${this.ctx}
                    .rev=${this.rev}
                    .instanceId=${o}
                    .level=${s}
                    @profile-deleted=${c=>{W1.selected="global",W1.deleted=c.detail,this.requestUpdate()}}
                ></azd-diag-settings>
            </azd-card>
        `}levelTitle(e,t){let{i18n:r}=this.ctx;return e.kind==="global"?r.t("diag.editor.global"):e.kind==="instance"?r.t("diag.editor.instance"):e.kind==="profile"?O1(r,e.id,t.profiles):""}renderMeta(e,t,r){let{i18n:i}=this.ctx;if(e.kind!=="profile")return n`<p class="muted small">${i.t(`diag.editor.${e.kind}_help`)}</p>`;let o=t.profiles.find(d=>d.id===e.id);if(!o)return n``;let H=this.watch(this.ctx.store.query("diagnostics/effective",{instance_id:r})).data,V=new Map((H?.devices??[]).map(d=>[d.ieee,d.name])),s=o.devices.slice(0,10),L=d=>({view:"diagnosis",stop:"devices",instanceId:r,ieee:d});return n`<p class="muted small">${i.t(`diag.profile.kind_help.${o.kind}`)}</p>
            <p>${i.t("diag.editor.devices",{count:i.number(o.devices.length)})}</p>
            ${s.length?n`<ul class="devs">
                          ${s.map(d=>n`<li>
                                  <a
                                      class="link"
                                      href=${P(L(d),this.ctx.platform.basePath)}
                                      @click=${c=>c1(c,()=>p7(this.ctx,r,d,{view:"settings",section:"profiles"}))}
                                      >${z(i,V.get(d)??null,d)}</a
                                  >
                              </li>`)}
                      </ul>`:l}
            ${o.devices.length>s.length?n`<p class="muted small">${i.t("diag.editor.more_devices",{count:i.number(o.devices.length-s.length)})}</p>`:l}
            ${this.ctx.platform.canWrite&&H?this.renderAssign(o,H,r):l}`}renderAssign(e,t,r){let{i18n:i}=this.ctx,o=t.devices.filter(H=>!e.devices.includes(H.ieee));return o.length===0?n``:n`<div class="assign">
            <label class="visually-hidden" for="assign-device">${i.t("diag.editor.assign_device")}</label>
            <select
                id="assign-device"
                @change=${H=>this.assignChoice=O(H)}
            >
                ${q([["",i.t("diag.editor.assign_device")],...o.map(H=>[H.ieee,z(i,H.name,H.ieee)])],this.assignChoice)}
            </select>
            <button
                class="btn secondary"
                @click=${async()=>{let H=this.assignChoice;if(H)try{await this.ctx.platform.client.call("diagnostics/device/save",{instance_id:r,ieee:H,profile:e.id}),this.assignChoice="",this.ctx.store.query("diagnostics/config",{instance_id:r}).refresh()}catch(V){await O0(this.ctx,i.t("diag.editor.assign_failed"),V)}}}
            >
                ${i.t("diag.editor.assign")}
            </button>
        </div>`}async create(e){let{i18n:t}=this.ctx,r=await P1(this.ctx,{title:t.t("diag.profile.create"),text:t.t("diag.profile.create_text"),confirm:t.t("diag.profile.create_confirm"),fields:[{key:"name",label:t.t("diag.profile.name"),kind:"text",required:!0}],validate:i=>String(i.name??"").trim()?null:t.t("diag.profile.name_required")});if(r)try{let i=await this.ctx.platform.client.call("diagnostics/profile/save",{instance_id:e,name:String(r.name).trim()});W1.selected=`p:${i.id}`,W1.deleted=-1,await this.ctx.store.query("diagnostics/config",{instance_id:e}).refresh(),this.requestUpdate()}catch(i){await O0(this.ctx,t.t("diag.profile.create_failed"),i)}}};X2.properties={...h.properties,chosenInstance:{state:!0}},X2.styles=[x,v`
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
        `];var L6="energy_scan/start",At=5;function d6(a){let C=new Date(a),e=t=>String(t).padStart(2,"0");return`${C.getFullYear()}_${e(C.getMonth()+1)}_${e(C.getDate())}_${e(C.getHours())}_${e(C.getMinutes())}_${e(C.getSeconds())}`}function f1(a,C){return C.name??d6(C.at)}function b7(a,C){return a.i18n.withUnit(Math.round(C/100)/10,"unit.s")}function l6(a,C,e){let{i18n:t}=a,r=e.recommendation,i=C.quietest.join(", "),o=[t.t("radio.snapshot")];if(i&&o.push(t.t("radio.quietest",{channels:i})),r.state==="available"){let H=r.channels.map(V=>V.channel).join(", ");o.push(t.t("radio.recommend.available",{channels:H,scans:r.scans}))}else o.push(t.t("radio.recommend.missing",{scans:r.scans,required:r.required_scans,windows:r.windows,required_windows:r.required_windows}));return o.push(t.t("radio.never_automatic")),o.join(" ")}var M6=v`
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
`,J2=class extends h{constructor(){super(...arguments);this.chosen="";this.shown="";this.picked=[];this.problem="";this.lastInstance=""}willUpdate(e){super.willUpdate(e);let t=this.instanceId();t!==this.lastInstance&&(this.lastInstance=t,this.shown="",this.picked=[])}instances(){return this.ctx.store.status.state.data?.instances??[]}instanceId(){if(!this.ctx)return"";let e=this.instances(),t=this.ctx.instanceId??this.chosen;return e.some(r=>r.id===t)?t:e[0]?.id??""}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.instanceId(),i=this.watch(t.query("energy_scan/status")),o=i.data,H=o?.instances.find(M=>M.instance_id===r);if(!r)return n`<p class="muted">${e.t("devices.no_instances")}</p>`;if(!o||!H)return Z(this.ctx,i.error,{failed:null,reason:"call"});let s=this.watch(t.query("energy_scan/list",{instance_id:r})).data,L=s?.scans??[],d=L.find(M=>M.id===this.shown)??L[0],c=L.filter(M=>this.picked.includes(M.id)).map(M=>M.id);return n`<div class="page">
            <azd-card class="wide">${this.renderHead(H,o,s?.over_limit===!0)}</azd-card>
            ${this.renderBanners(H,s)}
            <div class="col">
                <azd-card .heading=${e.t("radio.occupancy")}>${this.renderOccupancy(H,s,d)}</azd-card>
                ${s&&c.length===2?this.renderCompare(H,s,c):l}
            </div>
            <div class="col">
                <azd-card .heading=${e.t("radio.saved")}>${this.renderSaved(s,d,c)}</azd-card>
                <azd-card .heading=${e.t("radio.meaning")}>${this.renderMeaning()}</azd-card>
            </div>
        </div>`}renderHead(e,t,r){let{i18n:i}=this.ctx,o=this.instances(),H=E(this.ctx)==="write",V=e.state==="available"&&!e.running_task&&!e.attention&&!e.foreign_operation&&!r,s=[i.t("radio.head.scan"),e.coordinator.channel!==null?i.t("radio.head.channel",{channel:e.coordinator.channel}):"",e.coordinator.type?i.t("radio.head.coordinator",{type:e.coordinator.type}):""].filter(Boolean);return n`<div class="head">
            <div>
                <p class="muted">${s.join(" · ")}</p>
                ${!this.ctx.instanceId&&o.length>1?n`<label
                              ><span class="visually-hidden">${i.t("radio.instance")}</span
                              ><select class="plain" @change=${L=>this.chosen=O(L)}>
                                  ${q(o.map(L=>[L.id,L.name]),e.instance_id)}
                              </select></label
                          >`:l}
            </div>
            <div class="action-row">
                ${H&&t.ways.length>0?n`<button class="btn secondary" @click=${()=>this.setup(e)}>
                              <azd-icon .path=${S1}></azd-icon>${i.t("radio.setup.open")}
                          </button>`:l}
                ${H?n`<button class="btn" ?disabled=${!V||this.busy} @click=${()=>this.start(e)}>
                              ${i.t("radio.start")} ${V1(this.ctx,L6)}
                          </button>`:l}
            </div>
        </div>
        ${this.problem?n`<p class="error-box" role="alert">${this.problem}</p>`:l}`}renderBanners(e,t){let{i18n:r}=this.ctx,i=[],o=(V,s,L="status")=>R(V,V==="info"?I:G,s,{role:L,cls:"wide"});if(e.attention){let V=e.attention,s=V.service?.target??"";i.push(o("error",n`<strong>${r.t(`radio.attention.${V.code}`,{target:s})}</strong><br />${r.t("radio.attention.steps")}
                        ${V.error?n`<br /><span class="small">${V.error}</span>`:l}`,"alert"))}let H=this.runningTask(e);if(H){let V=H.progress,s=V?.stage?r.t(`radio.stage.${V.stage}`,{sweep:V.sweep??0,sweeps:V.sweeps??0}):"";i.push(o("info",n`${r.t("radio.running",{stage:s})}
                        ${V?n`<progress aria-label=${r.t("radio.running_label")} max=${V.total} .value=${V.done}></progress>`:l}
                        ${_(this.ctx,{view:"tasks",tasksTab:"running"},r.t("radio.to_tasks"),"")}`))}else if(e.state!=="available"){let V=e.reason??"",s=r.textOr(`radio.reason.${V}`,V);i.push(o("info",r.t(`radio.state.${e.state}`,{reason:s})))}else if(e.foreign_operation)i.push(o("warn",r.t("radio.foreign",{time:r.dateTime(e.foreign_operation.expires_at)})));else{let V=e.last_interruption_ms;i.push(o("warn",V!==null?r.t("radio.warn_last",{duration:b7(this.ctx,V)}):r.t("radio.warn")))}return t?.over_limit&&i.push(o("warn",r.t("radio.over_limit",{max:t.max_scans}))),i}runningTask(e){return e.running_task?(this.watch(this.ctx.store.query("task/list")).data?.tasks??[]).find(r=>r.id===e.running_task):void 0}renderOccupancy(e,t,r){let{i18n:i}=this.ctx;if(!t)return Z(this.ctx,null);if(!r)return n`<p class="muted">${i.t("radio.none")}</p>`;let o=[{label:f1(this.ctx,r),values:r.values}];return n`<p class="muted small sub">
                ${i.t("radio.scan_line",{name:f1(this.ctx,r),time:i.dateTime(r.at)})}
            </p>
            <azd-energy-chart
                .i18n=${i}
                .series=${o}
                .channel=${r.channel??e.coordinator.channel}
                .wifi=${t.wifi_overlap}
                label=${i.t("radio.chart.label",{name:f1(this.ctx,r)})}
            ></azd-energy-chart>
            <div class="banner info info-box">
                <azd-icon .path=${I}></azd-icon>
                <div class="grow">${l6(this.ctx,r,t)}</div>
            </div>`}renderSaved(e,t,r){let{i18n:i}=this.ctx;if(!e)return Z(this.ctx,null);let o=E(this.ctx)==="write",H=V=>[i.dateTime(V.at),V.offline_ms!==null?i.t("radio.offline",{duration:b7(this.ctx,V.offline_ms)}):"",V.channel!==null?i.t("radio.head.channel",{channel:V.channel}):""].filter(Boolean).join(" · ");return n`<p class="muted small sub">${i.t("radio.saved_help")}</p>
            ${e.scans.length===0?n`<p class="muted">${i.t("radio.none")}</p>`:n`<ul class="scans">
                          ${e.scans.map(V=>{let s=r.includes(V.id),L=f1(this.ctx,V);return n`<li class=${V.id===t?.id?"shown":""}>
                                  <input
                                      type="checkbox"
                                      aria-label=${i.t("radio.pick",{name:L})}
                                      .checked=${s}
                                      ?disabled=${!s&&r.length>=2}
                                      @change=${()=>this.picked=s?r.filter(d=>d!==V.id):[...r,V.id]}
                                  />
                                  <div>
                                      <button class="name" aria-pressed=${V.id===t?.id?"true":"false"} @click=${()=>this.shown=V.id}>
                                          ${L}</button
                                      >${V.id===t?.id?n`<span class="tag">${i.t("radio.tag.shown")}</span>`:l}${s?n`<span class="tag">${i.t("radio.tag.compare")}</span>`:l}
                                      <div class="muted small">${H(V)}</div>
                                  </div>
                                  ${o?n`<div class="row-tools">
                                                <button class="icon-btn" aria-label=${i.t("radio.rename",{name:L})} @click=${()=>this.rename(V)}>
                                                    <azd-icon .path=${A0}></azd-icon>
                                                </button>
                                                <button class="icon-btn" aria-label=${i.t("radio.delete",{name:L})} @click=${()=>this.deleteScan(V,e)}>
                                                    <azd-icon .path=${p5}></azd-icon>
                                                </button>
                                            </div>`:n`<span></span>`}
                              </li>`})}
                      </ul>`}
            <p class="muted small">${i.t("radio.failed_not_saved")}</p>`}renderCompare(e,t,[r,i]){let o=t.scans,H=t.wifi_overlap,{i18n:V}=this.ctx,s=o.find(m=>m.id===r),L=o.find(m=>m.id===i),d=this.watch(this.ctx.store.query("energy_scan/compare",{a:r,b:i})),c=f1(this.ctx,s),M=f1(this.ctx,L),p=d.data?.rows.slice(0,At)??[];return n`<azd-card .heading=${V.t("radio.compare")}>
            <p class="muted small sub">
                ${V.t("radio.compare_line",{a:c,at:V.dateTime(s.at),b:M,bt:V.dateTime(L.at)})}
            </p>
            <azd-energy-chart
                .i18n=${V}
                .series=${[{label:c,values:s.values},{label:M,values:L.values}]}
                .channel=${s.channel??e.coordinator.channel}
                .wifi=${H}
                label=${V.t("radio.compare_chart",{a:c,b:M})}
            ></azd-energy-chart>
            <h3>${V.t("radio.diff_title")}</h3>
            ${d.error||!d.data?Z(this.ctx,d.error,{failed:null,reason:"call"}):n`<table>
                            <thead>
                                <tr>
                                    <th scope="col">${V.t("radio.channel")}</th>
                                    <th scope="col">${c}</th>
                                    <th scope="col">${M}</th>
                                    <th scope="col">${V.t("radio.diff",{unit:V.t("radio.unit.pp")})}</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${p.map(m=>n`<tr>
                                        <th scope="row">${V.t("radio.channel_n",{n:m.channel})}</th>
                                        <td>${V.withUnit(m.a,"unit.percent")}</td>
                                        <td>${V.withUnit(m.b,"unit.percent")}</td>
                                        <td>${m.diff>0?"+":""}${V.number(m.diff)}</td>
                                    </tr>`)}
                            </tbody>
                        </table>`}
            <p class="muted small">${V.t("radio.diff_help")}</p>
        </azd-card>`}renderMeaning(){let{i18n:e}=this.ctx;return N(["quantity","limits","own","after"].map(r=>[e.t(`radio.meaning.${r}`),e.t(`radio.meaning.${r}.text`)]))}async call(e,t){this.busy=!0,this.problem="";try{return await this.ctx.platform.client.call(e,t)}catch(r){return this.problem=T(this.ctx,r),null}finally{this.busy=!1,this.requestUpdate()}}refresh(){let e=this.instanceId();this.ctx.store.query("energy_scan/status").refresh(),this.ctx.store.query("energy_scan/list",{instance_id:e}).refresh()}async start(e){let{i18n:t}=this.ctx,i=(this.ctx.store.query("task/list").state.data?.tasks??[]).some(d=>d.instance_id===e.instance_id&&d.impact!=="none"&&d.impact!=="passive"),o=e.last_interruption_ms,H=d6(Date.now()),V=await P1(this.ctx,{title:t.t("radio.confirm.title"),text:o!==null?t.t("radio.confirm.text_last",{duration:b7(this.ctx,o)}):t.t("radio.confirm.text"),notes:[t.t("radio.confirm.no_control"),t.t("radio.confirm.planned"),t.t("radio.confirm.restart"),i?t.t("radio.confirm.radio_busy"):t.t("radio.confirm.radio_free")],fields:[{key:"name",kind:"text",label:t.t("radio.confirm.name"),help:t.t("radio.confirm.name_help")}],initial:{name:H},confirm:t.t("radio.confirm.go"),danger:!0,validate:d=>String(d.name??"").trim().length>80?t.t("radio.name_too_long"):null});if(!V)return;let s=String(V.name??"").trim(),L={instance_id:e.instance_id,confirm:!0};s&&s!==H&&(L.name=s),await this.call(L6,L),this.refresh()}async rename(e){let{i18n:t}=this.ctx,r=await P1(this.ctx,{title:t.t("radio.rename_title"),text:t.t("radio.rename_text"),fields:[{key:"name",kind:"text",label:t.t("radio.confirm.name")}],initial:{name:e.name??""},confirm:t.t("action.save"),validate:o=>String(o.name??"").trim().length>80?t.t("radio.name_too_long"):null});if(!r)return;let i=String(r.name??"").trim();await this.call("energy_scan/rename",{id:e.id,name:i||null}),this.refresh()}async deleteScan(e,t){let{i18n:r}=this.ctx;await U(this.ctx,{title:r.t("radio.delete_title"),text:r.t("radio.delete_text",{name:f1(this.ctx,e),time:r.dateTime(e.at)}),confirm:r.t("radio.delete_confirm"),danger:!0})&&await this.call("energy_scan/delete",{id:e.id})!==null&&((this.shown===e.id||!this.shown&&t.scans[0]?.id===e.id)&&(this.shown=""),this.picked=this.picked.filter(o=>o!==e.id),this.refresh())}async setup(e){let{i18n:t}=this.ctx,r=await this.call("energy_scan/settings",{});if(!r)return;let i=r.instances[e.instance_id],o=r.settings,H=A=>r.limits[A]??{min:0,max:1e3},V=r.candidates.ha_supervisor??[],s=A=>{let g=[{key:"way",kind:"select",label:t.t("radio.setup.way"),options:[["",t.t("radio.setup.way.none")],...r.ways.map(w=>[w,t.t(`radio.setup.way.${w}`)])],help:t.t("radio.setup.way_help")}];return A.way==="ha_supervisor"&&g.push(V.length>0?{key:"target",kind:"select",label:t.t("radio.setup.addon"),options:V.map(w=>[w.target,`${w.name??w.target} (${w.target})`])}:{key:"target",kind:"text",label:t.t("radio.setup.addon"),required:!0}),A.way&&g.push({key:"coordinator",kind:"text",label:t.t("radio.setup.coordinator"),help:t.t("radio.setup.coordinator_help")}),g.push({key:"max_scans",kind:"number",label:t.t("radio.setup.max_scans"),...H("max_scans")},{key:"recommend_min_scans",kind:"number",label:t.t("radio.setup.min_scans"),...H("recommend_min_scans")},{key:"recommend_min_windows",kind:"number",label:t.t("radio.setup.min_windows"),...H("recommend_min_windows")}),g},L=i?.service,d=await P1(this.ctx,{title:t.t("radio.setup.title"),text:t.t("radio.setup.text"),fields:s,initial:{way:L?.kind??"",target:L?.target??V[0]?.target??"",coordinator:i?.coordinator??"",max_scans:String(o.max_scans),recommend_min_scans:String(o.recommend_min_scans),recommend_min_windows:String(o.recommend_min_windows)},confirm:t.t("action.save")});if(!d)return;let c=String(d.way??""),M=String(d.target??"").trim(),p=String(d.coordinator??"").trim()||null,m=c==="ha_supervisor"?{service:{kind:c,addon:M},coordinator:p}:null,u={instances:{[e.instance_id]:m},max_scans:Number(d.max_scans),recommend_min_scans:Number(d.recommend_min_scans),recommend_min_windows:Number(d.recommend_min_windows)};await this.call("energy_scan/settings/update",u),this.refresh()}};J2.properties={...h.properties,chosen:{state:!0},shown:{state:!0},picked:{state:!0},problem:{state:!0}},J2.styles=[x,M6,v`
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
        `];var e5=class extends h{list(){return this.watch(this.ctx.store.query("energy_scan/list",{instance_id:this.instance.id})).data}updated(C){super.updated(C),this.ctx&&this.instance&&this.toggleAttribute("hidden",!this.list()?.scans.length)}renderSafe(){let{i18n:C}=this.ctx,e=this.list(),t=e?.scans[0];return!e||!t?l:n`<azd-card .heading=${C.t("radio.card.title")}>
            <p class="muted small">${C.t("radio.scan_line",{name:f1(this.ctx,t),time:C.dateTime(t.at)})}</p>
            <azd-energy-chart
                compact
                height="160"
                .i18n=${C}
                .series=${[{label:f1(this.ctx,t),values:t.values}]}
                .channel=${t.channel??this.instance.bridge?.network?.channel??null}
                .wifi=${e.wifi_overlap}
                label=${C.t("radio.chart.label",{name:f1(this.ctx,t)})}
            ></azd-energy-chart>
            <p class="small">${l6(this.ctx,t,e)}</p>
            ${_(this.ctx,{view:"radio"},C.t("radio.card.open"),"btn secondary")}
        </azd-card>`}};e5.properties={...h.properties,instance:{attribute:!1}},e5.styles=[x,M6,v`
            :host([hidden]) {
                display: none;
            }
        `];function c6(a,C,e,t){let{i18n:r}=a;return C.lqi_mean===null?n`<span class="muted">${E2(r,C.state)}</span>`:n`${F5(r,C.level)} ${r.t("route.lqi_value",{value:r.number(C.lqi_mean)})}
        <span class="muted">${C.level?r.t(`route.lqi.${C.level}`):""}</span>${O2(a,N1(a,e,t))}`}function p6(a,C){let{i18n:e}=a;return C.p50===null?n`<span class="muted">${E2(e,C.state)}</span>`:n`${e.t("routers.rtt_value",{p50:e.withUnit(Math.round(C.p50),"unit.ms"),p95:C.p95===null?e.t("value.missing"):e.withUnit(Math.round(C.p95),"unit.ms")})}`}var m6=v`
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
`,t5=class extends h{constructor(){super(...arguments);this.period="24h"}renderSafe(){let{i18n:e}=this.ctx,t=x1(this.ctx);return t.length===0?n`<azd-card><p class="muted">${e.t("devices.no_instances")}</p></azd-card>`:n`${t.map(r=>{let i=this.ctx.store.query("routing/routers",{instance_id:r.id,period:this.period}),o=this.watch(i);return n`<azd-card .heading=${t.length>1?r.name:e.t("routers.title")}
                >${o.data?this.renderResult(r,o.data,o.stale):Z(this.ctx,o.error,{failed:"routers.load_failed"})}</azd-card
            >`})}`}renderResult(e,t,r){let{i18n:i}=this.ctx,o=t.critical_dependencies.filter(s=>s.level!=="hint"),H=t.critical_dependencies.length-o.length,V=(s,L)=>z(i,L,s);return n`<div class=${r?"stale":""}>
            <p class="muted small summary-line">
                ${t.state==="ok"?i.t("routers.basis",{period:i.t(`metrics.period.short.${t.period??this.period}`),devices:i.number(t.devices_with_path_data),frames:i.number(t.frames),direct:t.direct_share===null?i.t("value.missing"):B2(i,t.direct_share)}):i.t("routers.basis_period",{period:i.t(`metrics.period.short.${t.period??this.period}`)})}
                · ${i.t("state.as_of",{time:i.dateTime(t.generated_at)})}
            </p>
            ${t.state!=="ok"?R("info",I,i.t(`routers.state.${t.state}`)):l}
            ${t.bottlenecks.map(s=>{let L=t.routers.find(d=>d.ieee===s);return R("warn",G,i.t("routers.bottleneck_banner",{name:V(s,L?.name??null),uses:i.number(L?.uses??0),devices:i.number(t.devices_with_path_data),pct:i.number(t.settings.bottleneck_pct)}))})}
            ${o.length?R("warn",G,n`${i.t("routers.critical",{count:i.number(o.length)})}
                              <ul class="plain">
                                  ${o.map(s=>n`<li>
                                          ${o1(this.ctx,e.id,s.ieee,V(s.ieee,s.name))}
                                          ${i.t("routers.critical_on",{router:V(s.router,s.router_name)})}
                                      </li>`)}
                              </ul>`):l}
            ${H>0?n`<p class="muted small">${i.t("routers.critical_hints",{count:i.number(H)})}</p>`:l}
            <div>${t.routers.map(s=>this.renderRouter(e,t,s))}</div>
            ${t.routers.length===0&&t.state==="ok"?n`<p class="muted">${i.t("routers.none_with_traffic")}</p>`:l}
            ${this.renderWithout(e,t)} ${this.renderUnresolved(e,t)}
            <p class="muted small">${i.t("routers.note",{share:i.number(t.settings.dependency_min_share_pct),messages:i.number(t.settings.dependency_min_messages),hours:i.number(t.settings.dependency_max_age_h)})}</p>
        </div>`}renderRouter(e,t,r){let{i18n:i}=this.ctx,o=c7(t,r.observed),H=z(i,r.name,r.ieee),V=r.observed===null?n`<span class="muted">${i.t(`routers.state.${t.state}`)}</span>`:n`${i.t("routers.usage",{observed:i.number(r.observed),devices:i.number(t.devices_with_path_data),uses:i.number(r.uses??0)})}
                      <div class="bar ${r.bottleneck?"bottleneck":""}" aria-hidden="true">
                          <span style=${$1({width:`${Math.round((o??0)*100)}%`})}></span>
                      </div>`;return n`<details class="router" data-ieee=${r.ieee}>
            <summary>
                <span class="rname"
                    >${H}
                    ${r.bottleneck?n`<span class="chip warn">${i.t("routers.bottleneck")}</span>`:l}
                    ${(r.critical_dependents??0)>0?n`<span class="chip warn">${i.t("routers.critical_chip",{count:i.number(r.critical_dependents??0)})}</span>`:l}</span
                >
                <span class="cell"><span class="label">${i.t("routers.col.usage")}</span>${V}</span>
                <span class="cell"><span class="label">${i.t("routers.col.link")}</span>${c6(this.ctx,r.link,e.id,r.ieee)}</span>
                <span class="cell"><span class="label">${i.t("routers.col.rtt")}</span>${p6(this.ctx,r.response_time)}</span>
            </summary>
            <div class="devices">
                <p class="small">${o1(this.ctx,e.id,r.ieee,i.t("routers.open_router",{name:H}))}</p>
                ${R2(this.ctx,e.id,r.ieee,"router",this.deviceNames(e.id))}
                ${r.devices===null?n`<p class="muted">${i.t(`routers.state.${t.state}`)}</p>`:this.renderDevices(e,t,r.devices)}
            </div>
        </details>`}renderDevices(e,t,r){let{i18n:i}=this.ctx;if(r.length===0)return n`<p class="muted">${i.t("routers.no_devices")}</p>`;let o=(H,V,s)=>({label:i.t(`routers.dev.${H}`),cell:V,cls:s,named:!0});return n`<div class="table-scroll">
            ${H2("devs stack",[o("name",H=>o1(this.ctx,e.id,H.ieee,z(i,H.name,H.ieee))),o("share",H=>B2(i,H.share),"num"),o("count",H=>i.t("routers.dev.count_value",{count:i.number(H.count),total:i.number(H.total)}),"num"),o("last",H=>H.last_used?i.ago(H.last_used,t.generated_at):i.t("value.missing")),o("dependency",H=>n`${i.t(`routers.dependency.${H.dependency}`)}${H.critical==="finding"?n` <span class="chip warn" data-critical>${i.t("routers.dev.critical")}</span>`:l}`)],r)}
        </div>`}renderWithout(e,t){let{i18n:r}=this.ctx;return t.without_observed_traffic.length===0?l:n`<h3>${r.t("routers.without")}</h3>
            <ul class="plain without">
                ${t.without_observed_traffic.map(i=>n`<li>
                        ${o1(this.ctx,e.id,i.ieee,z(r,i.name,i.ieee))} ·
                        <span class="muted">${r.t(`routers.note.${i.note}`)}</span>
                        <span class="small"> · ${r.t("routers.col.link")}: ${c6(this.ctx,i.link,e.id,i.ieee)}</span>
                        <span class="small"> · ${r.t("routers.col.rtt")}: ${p6(this.ctx,i.response_time)}</span>
                    </li>`)}
            </ul>`}renderUnresolved(e,t){let{i18n:r}=this.ctx;return t.unresolved.length===0?l:n`<h3>${r.t("routers.unresolved")}</h3>
            <ul class="plain">
                ${t.unresolved.map(i=>n`<li>
                        ${r.t("route.node.unresolved",{address:i.label.replace(/^nwk:/,"")})} ·
                        ${r.t("routers.unresolved_line",{count:r.number(i.count)})}:
                        ${i.devices.map((o,H)=>n`${H>0?", ":""}${o1(this.ctx,e.id,o.ieee,z(r,o.name,o.ieee))}`)}
                    </li>`)}
            </ul>`}};t5.properties={...h.properties,period:{type:String}},t5.styles=[x,D5,m6];var r5=class extends h{constructor(){super(...arguments);this.period="24h"}renderSafe(){let{i18n:e}=this.ctx,t=this.watch(this.ctx.store.query("routing/routers",{instance_id:this.instance.id,period:this.period})),r=t.data,i={view:"diagnosis",stop:"routers"},o=r?r.state!=="ok"?n`<p class="muted">${e.t(`routers.state.${r.state}`)}</p>`:this.renderTop(r):Z(this.ctx,t.error,{failed:"routers.load_failed",reason:"none"});return n`<azd-card class=${t.stale?"stale":""} .heading=${e.t("routers.card.title")}>
            ${r?.state==="ok"?n`<p class="muted small">
                          ${e.t("routers.card.basis",{period:e.t(`metrics.period.short.${r.period??this.period}`),devices:e.number(r.devices_with_path_data)})}
                      </p>`:l}
            ${o}
            ${_(this.ctx,i,e.t("routers.card.open"),"btn secondary")}
        </azd-card>`}renderTop(e){let{i18n:t}=this.ctx,r=P9(e);return r.length===0?n`<p class="muted">${t.t("routers.none_with_traffic")}</p>`:n`<ul class="top">
            ${r.map(i=>{let o=c7(e,i.observed)??0;return n`<li>
                    <div class="line">
                        ${o1(this.ctx,this.instance.id,i.ieee,z(t,i.name,i.ieee))}
                        <span class="small"
                            >${t.t("routers.usage",{observed:t.number(i.observed??0),devices:t.number(e.devices_with_path_data),uses:t.number(i.uses??0)})}${i.bottleneck?` · ${t.t("routers.bottleneck")}`:""}</span
                        >
                    </div>
                    <div
                        class="bar ${i.bottleneck?"bottleneck":""}"
                        role="img"
                        aria-label=${t.t("routers.card.bar",{share:B2(t,o)})}
                    >
                        <span style=${$1({width:`${Math.round(o*100)}%`})}></span>
                    </div>
                </li>`})}
        </ul>`}};r5.properties={...h.properties,instance:{attribute:!1},period:{type:String}},r5.styles=[x,D5,m6,v`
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
        `];var u6={raw_retention_hours:"unit.hours",rollup_5m_retention_days:"unit.days",rollup_1h_retention_days:"unit.days",event_retention_days:"unit.days",max_size_mb:"unit.mb",flush_interval_s:"unit.seconds",buffer_limit:"unit.values"},vt={raw_retention_hours:"raw_hours",rollup_5m_retention_days:"rollup_5m_days",rollup_1h_retention_days:"rollup_1h_days",event_retention_days:"event_days"},i5=class extends h{constructor(){super(...arguments);this.storageDraft=null;this.storageMessage=null;this.collectorMessage=null}renderSafe(){let{i18n:e,platform:t}=this.ctx,r=this.section??"instances",i=[{id:"instances",label:e.t("settings.instances"),icon:x5},{id:"storage",label:e.t("settings.storage"),icon:c5},{id:"export",label:e.t("settings.export"),icon:n0},{id:"system",label:e.t("settings.system"),icon:C2},{id:"profiles",label:e.t("settings.profiles"),icon:S1},{id:"z2m",label:e.t("settings.z2m"),icon:Z5},{id:"collector",label:e.t("settings.collector"),icon:g0},{id:"info",label:e.t("settings.info"),icon:I}];return n`<div class="layout">
            <nav class="sections" aria-label=${e.t("nav.settings")}>
                ${i.map(o=>n`<a
                        href=${`${t.basePath}/settings/${o.id}`}
                        aria-current=${r===o.id?"page":"false"}
                        @click=${H=>a1(this.ctx,H,{view:"settings",section:o.id})}
                        ><azd-icon .path=${o.icon}></azd-icon>${o.label}</a
                    >`)}
            </nav>
            <div class="stack">${this.renderSection(r)}</div>
        </div>`}renderSection(e){return e==="storage"?this.renderStorage():e==="export"?n`<azd-export .ctx=${this.ctx} .rev=${this.rev}></azd-export>`:e==="system"?n`<azd-system-status .ctx=${this.ctx} .rev=${this.rev}></azd-system-status>`:e==="profiles"?n`<azd-profile-editor .ctx=${this.ctx} .rev=${this.rev}></azd-profile-editor>`:e==="collector"?this.renderCollector():e==="z2m"?this.renderZ2m():e==="info"?n`<azd-info .ctx=${this.ctx} .rev=${this.rev}></azd-info>`:this.renderInstances()}renderZ2m(){let{i18n:e,store:t}=this.ctx,r=t.status.state;return r.data?n`${r.data.instances.map(i=>n`<azd-card .heading=${i.name}>
                <p class="muted small">${e.t("settings.z2m.help")}</p>
                ${i.bridge?.received?n`<azd-bridge-actions .ctx=${this.ctx} .rev=${this.rev} .instance=${i}></azd-bridge-actions>`:n`<p class="muted">${e.t("bridge.no_data")}</p>`}
            </azd-card>`)}`:Z(this.ctx,r.error)}renderCollector(){let{i18n:e,store:t}=this.ctx,r=t.status.state;return r.data?n`${this.renderCollectorAuto()}
        ${r.data.instances.map(i=>n`<azd-card .heading=${i.name}>
                <p class="muted small">${e.t("settings.collector.help")}</p>
                <azd-collector-install .ctx=${this.ctx} .rev=${this.rev} .instance=${i}></azd-collector-install>
            </azd-card>`)}`:Z(this.ctx,r.error)}renderCollectorAuto(){let{i18n:e}=this.ctx,r=this.watch(this.ctx.store.query("operations/settings")).data?.settings,i=E(this.ctx)!=="write"||this.busy||!r,o=this.collectorMessage;return n`<azd-card .heading=${e.t("settings.collector.auto_title")}>
            <label class="switch" data-collector-auto>
                <input
                    type="checkbox"
                    .checked=${!!r?.collector_auto_update}
                    ?disabled=${i}
                    @change=${H=>this.setCollectorAuto(H.target.checked)}
                />
                ${e.t("settings.collector.auto")}
            </label>
            <p class="muted small">${e.t("settings.collector.auto_help")}</p>
            ${o?n`<p class="action-status ${o.kind==="ok"?"confirmed":"error"}" role="status">
                          ${o.text}
                      </p>`:l}
        </azd-card>`}async setCollectorAuto(e){this.collectorMessage=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("operations/settings/update",{collector_auto_update:e?1:0})}catch(t){this.collectorMessage={kind:"error",text:a2(this.ctx.i18n,t)}}}),this.ctx.store.query("operations/settings").refresh()}renderInstances(){let{i18n:e,store:t}=this.ctx,r=t.instances.state,i=t.status.state.data;return n`
            <azd-card .heading=${e.t("settings.instances")} class=${r.stale?"stale":""}>
                <p class="muted">${e.t("instances.ha_hint")} <a href="/config/integrations/integration/azd">${e.t("instances.ha_link")}</a></p>
                ${r.data===void 0?Z(this.ctx,r.error,{reason:"none"}):l}
                ${r.data?.length===0?n`<p class="muted">${e.t("instances.empty")}</p>`:l}
                ${(r.data??[]).map(o=>{let V=i?.instances.find(s=>s.id===o.id)?.connection?.connected;return n`<div class="inst">
                        <div class="meta">
                            <strong>${o.name}</strong>
                            <span class="muted small">${e.t("instances.base_topic")}: ${o.base_topic}</span>
                            <span class="badge"
                                ><span class="dot ${V===void 0?"unknown":V?"ok":"bad"}"></span
                                >${V===void 0?e.t("infra.mqtt.none"):V?e.t("infra.mqtt.connected"):e.t("infra.mqtt.down")}</span
                            >
                        </div>
                    </div>`})}
            </azd-card>
        `}renderStorage(){let{i18n:e,platform:t,store:r}=this.ctx,i=r.storage.state,o=i.data;if(!o)return n`<azd-card .heading=${e.t("settings.storage")}>${Z(this.ctx,i.error,{reason:"none"})}</azd-card>`;let H=this.storageDraft??Object.fromEntries(Object.entries(o.settings).map(([L,d])=>[L,String(d)])),V=Object.keys(o.limits),s=L=>u6[L]?e.t(u6[L]):e.t("unit.raw");return n`<azd-card .heading=${e.t("settings.storage")} class=${i.stale?"stale":""}>
            <p class="muted">${e.t("storage.intro")}</p>
            ${t.canWrite?l:n`<p class="muted">${e.t("state.read_only")}</p>`}
            <form @submit=${L=>this.saveStorage(L)}>
                ${this.renderStorageProfile(o,H)}
                ${V.map(L=>{let d=o.limits[L],c=e.textOr(`storage.setting.${L}`,L),M=o.effective_retention?.[vt[L]??""];return n`<label class="field"
                        >${c} (${s(L)})<input
                            type="number"
                            name=${L}
                            min=${d?.min??""}
                            max=${d?.max??""}
                            step="1"
                            ?disabled=${!t.canWrite}
                            .value=${H[L]??""}
                            @input=${p=>{this.storageDraft={...H,[L]:p.target.value}}}
                        /><span class="hint"
                            >${e.t("storage.range",{min:e.number(d?.min??0),max:e.number(d?.max??0),unit:s(L)})}</span
                        >${typeof M=="number"?n`<span class="hint" role="note"
                                      >${e.t("storage.effective",{value:e.number(M),unit:s(L)})}</span
                                  >`:l}</label
                    >`})}
                ${t.canWrite?n`<div class="full actions">
                              <button class="btn" type="submit" ?disabled=${this.busy||!this.storageDraft}>${e.t("action.save")}</button>
                              ${this.storageDraft?n`<button class="btn secondary" type="button" @click=${()=>{this.storageDraft=null,this.storageMessage=null}}>${e.t("action.reset")}</button>`:l}
                          </div>`:l}
                ${this.storageMessage?n`<p class="full ${this.storageMessage.kind==="error"?"error-box":""}" role="status">${this.storageMessage.text}</p>`:l}
            </form>
        </azd-card>`}renderStorageProfile(e,t){let{i18n:r,platform:i}=this.ctx,o=e.profiles;if(!o)return l;let H=L=>Object.entries(L).every(([d,c])=>Number(t[d])===c),V=Object.keys(o).find(L=>H(o[L]??{}))??"custom",s=o.sd_card;return n`<label class="field full"
            >${r.t("storage.profile")}<select
                name="profile"
                ?disabled=${!i.canWrite}
                @change=${L=>{let d=o[L.target.value];d&&(this.storageDraft={...t,...Object.fromEntries(Object.entries(d).map(([c,M])=>[c,String(M)]))})}}
            >
                ${q([...Object.keys(o),"custom"].map(L=>[L,r.textOr(`storage.profile.${L}`,L)]),V)}
            </select>
            ${V==="sd_card"&&s?n`<span class="hint" role="note"
                          >${r.t("storage.profile.sd_card_price",{minutes:r.number(Math.round((s.flush_interval_s??300)/60))})}</span
                      >`:l}</label
        >`}async saveStorage(e){e.preventDefault();let t=this.storageDraft,r=this.ctx.store.storage.state.data;if(!t||!r||this.busy)return;let i={};for(let[H,V]of Object.entries(t)){let s=Number(V);if(V.trim()===""||!Number.isInteger(s)){this.storageMessage={kind:"error",text:this.ctx.i18n.t("storage.invalid")};return}r.settings[H]!==s&&(i[H]=s)}if(Object.keys(i).length===0){this.storageDraft=null;return}if(Object.entries(i).some(([H,V])=>H.includes("retention")&&V<(r.settings[H]??V))){let{i18n:H}=this.ctx,V=H.t("storage.shorter_title");if(!await U(this.ctx,{title:V,text:H.t("storage.shorter_text"),confirm:H.t("action.save"),danger:!0}))return}await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("storage/settings/update",i),this.storageMessage={kind:"ok",text:this.ctx.i18n.t("storage.saved")},await this.ctx.store.storage.refresh(),this.storageDraft===t&&(this.storageDraft=null)}catch(H){this.storageMessage={kind:"error",text:a2(this.ctx.i18n,H)}}})}};i5.properties={...h.properties,section:{type:String},storageDraft:{state:!0},storageMessage:{state:!0},collectorMessage:{state:!0}},i5.styles=[x,v`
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
        `];function G5(a,C){return C===null?"–":a.i18n.withUnit(C,"unit.percent")}function ht(a,C){let e=C.buckets.map(H=>H.retried_pct),t=Math.max(0,...e.map(H=>H??0));if(!e.some(H=>H!==null))return l;let r=Math.max(1,Math.round((C.end-C.start)/C.resolution_ms)),i=Math.max(t,5),o=a.i18n.t("sys.zerostack.history.chart",{step:a.i18n.withUnit(C.resolution_ms/6e4,"unit.minutes"),max:G5(a,t)});return n`<svg class="zs-bars" data-zs-bars viewBox="0 0 ${r} 40" preserveAspectRatio="none" role="img" aria-label=${o}>
        ${C.buckets.map(H=>{if(H.retried_pct===null)return l;let V=Math.floor((H.t-C.start)/C.resolution_ms),s=Math.max(.5,40*H.retried_pct/i);return y`<rect x=${V} y=${40-s} width="0.8" height=${s}></rect>`})}
    </svg>`}function A6(a,C,e,t,r){let{i18n:i}=a,o=z1(a.store.query("zerostack/history",{instance_id:C,period:e})),H=o.data,V=l;if(o.error&&!H)V=n`<div class="muted small">${i.t("sys.zerostack.history.unavailable")}</div>`;else if(H&&H.summary.sent===0&&H.summary.topo_n===0)V=n`<div class="muted small" data-zs-history-empty>${i.t("sys.zerostack.history.empty")}</div>`;else if(H){let s=H.summary,L=[i.t("sys.zerostack.history.summary",{sent:i.number(s.sent),retried:G5(a,s.retried_pct),noack:G5(a,s.noack_pct)})];s.rssi_mean!==null&&L.push(i.t("sys.zerostack.history.rssi",{mean:i.withUnit(s.rssi_mean,"unit.dbm"),min:i.withUnit(s.rssi_min??s.rssi_mean,"unit.dbm")})),s.dup_aps+s.dup_nwk>0&&L.push(i.t("sys.zerostack.history.dup",{n:i.number(s.dup_aps+s.dup_nwk)}));let d=H.devices??[];V=n`<div class="small" data-zs-history-summary>${L.join(" · ")}</div>
            ${ht(a,H)}
            ${H.purged_before&&H.purged_before>H.start?n`<div class="muted small">${i.t("sys.zerostack.history.incomplete",{time:i.dateTime(H.purged_before)})}</div>`:l}
            ${H.instance.dropped?n`<div class="muted small" data-zs-history-dropped>${i.t("sys.zerostack.history.dropped",{n:i.number(H.instance.dropped)})}</div>`:l}
            ${d.length?n`<div class="small"><strong>${i.t("sys.zerostack.history.worst")}</strong></div>
                          <ul class="small zs-worst" data-zs-history-devices>
                              ${d.slice(0,5).map(c=>n`<li>${i.t("sys.zerostack.history.device",{name:r.get(c.ieee)??c.ieee,retried:G5(a,c.retried_pct),noack:G5(a,c.noack_pct),sent:i.number(c.sent)})}</li>`)}
                          </ul>`:l}`}return n`<div class="zs-history" data-zs-history>
        <div class="zs-history-head">
            <strong class="small">${i.t("sys.zerostack.history")}</strong>
            ${c3(i,e,t)}
        </div>
        ${V}
    </div>`}var v6={min:"unit.minutes",s:"unit.s",ms:"unit.ms","%":"unit.percent",count:"unit.count"},gt=[3600,21600,43200,86400],C5=class extends h{constructor(){super(...arguments);this.message=null;this.draft=null;this.checks={};this.zsErrors={};this.zsPeriod="24h"}renderSafe(){let e=this.ctx.store.status.state.data;return e?n`
            ${this.renderCore(e)}
            ${e.instances.map(t=>this.renderInstance(t))}
            ${this.renderDiagnosisSettings(e)}
        `:Z(this.ctx,null)}n(e){return e==null?"–":this.ctx.i18n.number(e)}core(e){return e.self_diagnosis}time(e){return e?`${this.ctx.i18n.dateTime(e)} (${this.ctx.i18n.ago(e)})`:"–"}renderCore(e){let{i18n:t}=this.ctx,r=this.core(e),i=e.storage,o=r?.medium,H=r?.writes;return n`<azd-card .heading=${t.t("sys.core")}>
            ${N([[t.t("sys.version"),`AZD ${e.version} · ${t.t(`sys.mode.${e.mode}`)}`],[t.t("sys.database"),n`${i.ready===!1?t.t("infra.storage.failed"):t.t("infra.storage.ok")}
                    ${typeof i.size_bytes=="number"?n` · ${t.bytes(i.size_bytes)}`:l}
                    ${i.write_errors?n` · ${t.t("infra.storage.write_errors",{count:i.write_errors})}`:l}`],[t.t("sys.medium"),n`${o?t.t(`sys.medium.${o.medium}`):"–"}
                    ${o&&!o.certain?n` · ${t.t("sys.medium.uncertain")}`:l}`],[t.t("sys.writes"),H?.bytes_per_day!==null&&H?.bytes_per_day!==void 0?t.t("sys.writes.value",{amount:t.bytes(H.bytes_per_day)}):$(this.ctx,"sys.writes.reason",H?.reason??"not_readable")],[t.t("sys.disk_life"),r?.disk_life?t.withUnit(r.disk_life.disk_life_time,"unit.percent"):r?t.t("sys.disk_life.none"):"–"],[t.t("sys.active_tasks"),this.n(r?.active_tasks)],[t.t("sys.errors"),t.t("sys.errors.core",{failures:this.n(r?.failures)})]])}
            ${r?.hint?n`<p class="banner" role="note" data-medium-hint>
                          ${r.hint.profile==="sd_card"?t.t("sys.medium.profile_active"):n`${t.t("sys.medium.hint",{hours:t.number(r.hint.suggested?.raw_retention_hours??24),minutes:t.number(Math.round((r.hint.suggested?.flush_interval_s??300)/60))})}
                                    ${_(this.ctx,{view:"settings",section:"storage"},t.t("sys.medium.hint_link"))}`}
                      </p>`:l}
        </azd-card>`}renderInstance(e){let{i18n:t}=this.ctx,r=R5(e);return r?n`<azd-card .heading=${e.name}>
            ${N([...this.connectionFacts(r,e),...this.healthFacts(r,e)])}
        </azd-card>`:n`<azd-card .heading=${e.name}><p class="muted">${t.t("sys.no_data")}</p></azd-card>`}connectionFacts(e,t){let{i18n:r}=this.ctx,i=e.interfaces.diagnostics,o=t.transport==="replay"?r.t("infra.mqtt.replay"):e.broker.connected===null?r.t("infra.mqtt.none"):e.broker.connected?r.t("infra.mqtt.connected"):r.t("infra.mqtt.down");return[[r.t("infra.mqtt"),n`${o}
                    ${e.broker.dropped?n` · ${r.t("sys.dropped",{count:r.number(e.broker.dropped)})}`:l}`],[r.t("sys.queue"),e.broker.queued===null||e.broker.queued===void 0?r.t("sys.queue.none"):r.t("sys.queue.value",{queued:r.number(e.broker.queued),limit:e.broker.queue_limit?r.number(e.broker.queue_limit):"–"}),"queue"],[r.t("infra.z2m"),e.z2m.state?$(this.ctx,"infra.z2m",e.z2m.state):r.t("infra.z2m.unknown")],[r.t("sys.coordinator"),`${r.t(`coord.state.${e.coordinator.state}`)}${e.coordinator.reason&&e.coordinator.state!=="ok"?` · ${$(this.ctx,"coord.reason",e.coordinator.reason)}`:""}`],[r.t("sys.interface.diagnostics"),`${r.t(`sys.collector.${i.state}`)}${i.cause?` · ${$(this.ctx,"sys.cause",i.cause)}`:""}`],[r.t("sys.interface.management"),e.interfaces.management?$(this.ctx,"sys.management",e.interfaces.management.state):"–"],[r.t("sys.messages"),e.messages_per_min.mqtt===null||e.messages_per_min.collector_observations===null?r.t("sys.messages.too_little",{covered:r.number(e.messages_per_min.covered_min??0),window:r.number(e.messages_per_min.window_min)}):r.t("sys.messages.value",{mqtt:r.number(e.messages_per_min.mqtt),collector:r.number(e.messages_per_min.collector_observations)}),"messages"]]}healthFacts(e,t){let{i18n:r}=this.ctx,i=t.capabilities??[],o=H=>i.filter(V=>V.state===H).length;return[[r.t("sys.last_telemetry"),this.time(e.last_telemetry_at)],[r.t("sys.processing"),e.processing_ms.p95===null?"–":r.t("sys.processing.value",{p50:this.n(e.processing_ms.p50),p95:r.number(e.processing_ms.p95)})],[r.t("sys.gaps"),n`${r.t("sys.gaps.value",{batches:this.n(e.gaps.batches_lost),events:this.n(e.gaps.collector_dropped_events),transport:this.n(e.gaps.transport_dropped)})}
                    ${e.gaps.last_gap_at?n` · ${r.t("sys.gaps.last",{time:r.dateTime(e.gaps.last_gap_at)})}`:l}`],[r.t("sys.capabilities"),r.t("sys.capabilities.value",{available:r.number(o("available")),limited:r.number(o("limited")),unsupported:r.number(o("unsupported"))})],[r.t("sys.errors"),r.t("sys.errors.value",{ingest:this.n(e.errors.ingest_internal),infra:r.number(e.errors.infrastructure_failures),diagnosis:this.n(e.errors.diagnosis_failures)})],[r.t("sys.warnings"),e.warnings.length?e.warnings.map(H=>H==="collector_copy"?r.t("sys.warning.collector_copy",{names:(t.collector_install?.other_copies??[]).join(", ")||"–"}):$(this.ctx,r.has(`infra.kind.${H}`)?"infra.kind":"infra.flag",H)).join(", "):r.t("sys.warnings.none")],[r.t("sys.versions"),r.t("sys.versions.value",{collector:e.versions.collector??"–",z2m:e.versions.z2m??"–",herdsman:e.versions.herdsman??"–",firmware:e.versions.coordinator_firmware??"–"})]]}intervalText(e){let{i18n:t}=this.ctx;if(e%3600!==0)return t.withUnit(e/60,"unit.minutes");let r=e/3600;return r===1?t.t("sys.background.hour"):t.t("sys.background.hours",{count:t.number(r)})}renderDiagnosisSettings(e){let{i18n:t,platform:r}=this.ctx;return n`<azd-card .heading=${t.t("sys.diag_settings")}>
            ${this.renderBackground(r.canWrite)}
            ${e.instances.map(i=>this.renderInstanceChecks(i,e.instances.length>1))}
        </azd-card>
        ${this.renderThresholds(r.canWrite)}`}renderInstanceChecks(e,t){let{i18n:r,platform:i}=this.ctx,o=this.watch(this.ctx.store.query("coordinator/info",{instance_id:e.id})).data,H=this.checks[e.id],V=t?` (${e.name})`:"";return n`${Z9(this.ctx,o?.zerostack_telemetry,V,{canWrite:i.canWrite,busy:!!this.busy,error:this.zsErrors[e.id]??null,check:()=>{this.zerostack(e,"zerostack/check",{})},toggle:s=>{this.zerostack(e,"zerostack/settings/update",{telemetry:s})}})}
            ${o?.zerostack_telemetry?.state==="on"?A6(this.ctx,e.id,this.zsPeriod,s=>this.zsPeriod=s,this.deviceNames(e.id)):l}
            <div class="row">
                <span>
                    <strong>${r.t("coord.health_check")}${V}</strong>
                    <div class="muted small">${r.t("coord.health_check.help")}</div>
                    ${typeof H=="string"?n`<div class="error-box" role="alert">${H}</div>`:H?n`<div class="small" role="status">
                                    ${H.reachable?r.t("coord.health_check.reachable",{ms:r.withUnit(H.elapsed_ms??0,"unit.ms")}):r.t("coord.health_check.unreachable",{seconds:r.number(H.timeout_s)})}
                                </div>`:l}
                </span>
                ${i.canWrite?n`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.healthCheck(e)}>
                              <azd-icon .path=${C1}></azd-icon>${r.t("coord.check_now")}
                          </button>`:n`<span class="muted small">${r.t("state.read_only")}</span>`}
            </div>`}renderBackground(e){let{i18n:t}=this.ctx,i=this.watch(this.ctx.store.query("operations/settings")).data?.settings,o=!!i?.background_checks,H=i?.background_interval_s??3600,V=[...new Set([...gt,H])].sort((L,d)=>L-d),s=!e||this.busy||!i;return n`<div class="row" data-background>
            <span>
                <strong>${t.t("sys.background")}</strong>
                <div class="muted small">${t.t("sys.background.help")}</div>
            </span>
            <span class="bg-controls">
                <label class="switch">
                    <input
                        type="checkbox"
                        .checked=${o}
                        ?disabled=${s}
                        @change=${L=>this.setOperations({background_checks:L.target.checked?1:0})}
                    />
                    ${t.t("sys.background.switch")}
                </label>
                <label class="field-inline">
                    <span>${t.t("sys.background.interval")}</span>
                    <select
                        class="plain"
                        ?disabled=${s}
                        @change=${L=>this.setOperations({background_interval_s:Number(L.target.value)})}
                    >
                        ${V.map(L=>n`<option value=${L} ?selected=${L===H}>${this.intervalText(L)}</option>`)}
                    </select>
                </label>
            </span>
        </div>`}async setOperations(e){this.message=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("operations/settings/update",e)}catch(t){this.message={kind:"error",text:T(this.ctx,t)}}}),this.ctx.store.query("operations/settings").refresh()}async zerostack(e,t,r){await this.whileBusy(async()=>{let i=null;try{(await this.ctx.platform.client.call(t,{instance_id:e.id,...r})).answered===!1&&(i=this.ctx.i18n.t("sys.zerostack.no_answer"))}catch(o){i=T(this.ctx,o)}this.zsErrors={...this.zsErrors,[e.id]:i}}),this.ctx.store.query("coordinator/info",{instance_id:e.id}).refresh()}async healthCheck(e){await this.whileBusy(async()=>{let t;try{t=await this.ctx.platform.client.call("bridge/health_check",{instance_id:e.id})}catch(r){t=T(this.ctx,r)}this.checks={...this.checks,[e.id]:t}})}renderThresholds(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("infrastructure/settings")),i=r.data;if(!i)return n`<azd-card .heading=${t.t("sys.thresholds")}>${Z(this.ctx,r.error,{reason:"none"})}</azd-card>`;let o=this.draft;return n`<azd-card .heading=${t.t("sys.thresholds")}>
            <p class="muted small">${t.t("sys.thresholds.help")}</p>
            <form class="fields" novalidate @submit=${H=>this.save(H,i)}>
                ${Object.entries(i.fields).map(([H,V])=>{let s=i.effective[H],L=v6[V.unit]?t.t(v6[V.unit]):V.unit,d=$(this.ctx,"sys.threshold",H);return n`<label>
                        <span>${d} (${L})</span>
                        <input
                            type="number"
                            name=${H}
                            min=${V.min}
                            max=${V.max}
                            step="1"
                            ?disabled=${!e||this.busy}
                            .value=${o?.[H]??String(s?.value??V.default)}
                            @input=${c=>{this.draft={...this.draft??{},[H]:O(c)}}}
                        />
                        <span class="muted small">
                            ${t.t("sys.threshold.default",{value:t.number(V.default)})} ·
                            ${t.t(`sys.origin.${V.origin}`)}${s?.source==="configured"?` · ${t.t("sys.threshold.changed")}`:""}
                        </span>
                    </label>`})}
                ${e?n`<div class="actions">
                              <button class="btn" type="submit" ?disabled=${this.busy||!o}>${t.t("action.save")}</button>
                              <button class="btn secondary" type="button" ?disabled=${this.busy} @click=${()=>this.reset(i)}>${t.t("sys.thresholds.reset")}</button>
                          </div>`:n`<p class="muted small">${t.t("state.read_only")}</p>`}
            </form>
            ${this.message?n`<p class=${this.message.kind==="error"?"error-box":""} role="status">${this.message.text}</p>`:l}
        </azd-card>`}async save(e,t){if(e.preventDefault(),!this.draft)return;let r={};for(let[i,o]of Object.entries(this.draft)){let H=Number(o);if(o.trim()===""||!Number.isInteger(H)){this.message={kind:"error",text:this.ctx.i18n.t("sys.thresholds.invalid",{name:$(this.ctx,"sys.threshold",i)})};return}H!==t.effective[i]?.value&&(r[i]=H)}if(Object.keys(r).length===0){this.draft=null;return}await this.update_(r)}async reset(e){let t={};for(let r of Object.keys(e.settings))t[r]=null;if(Object.keys(t).length===0){this.draft=null;return}await this.update_(t)}async update_(e){this.message=null,await this.whileBusy(async()=>{try{await this.ctx.platform.client.call("infrastructure/settings/update",{settings:e}),this.message={kind:"ok",text:this.ctx.i18n.t("sys.thresholds.saved")}}catch(t){this.message={kind:"error",text:`${T(this.ctx,t)} ${this.ctx.i18n.t("sys.thresholds.kept")}`}}this.draft=null}),this.ctx.store.query("infrastructure/settings").refresh()}};C5.properties={...h.properties,message:{state:!0},draft:{state:!0},checks:{state:!0},zsErrors:{state:!0},zsPeriod:{state:!0}},C5.styles=[x,v`
            :host {
                display: flex;
                flex-direction: column;
                gap: 16px;
            }
            dl.facts dt {
                color: var(--secondary-text-color, #727272);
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
            .zs-history {
                display: flex;
                flex-direction: column;
                gap: 6px;
                padding: 8px 0;
                border-bottom: 1px solid var(--divider-color, #e0e0e0);
            }
            .zs-history-head {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .zs-bars {
                width: 100%;
                height: 40px;
                fill: var(--primary-color, #03a9f4);
            }
            .zs-worst {
                margin: 0;
                padding-left: 20px;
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
        `];var xt=864e5,h6={device:"test/device/start",network:"test/network/start",wake:"test/wake/start"},ft=["mains_device","not_readable","needs_collector","no_routers"],x6=["not_readable","needs_collector"],B={kind:"device",ieee:"",routers:new Set,pickOpen:!1},bt={zstack:"Z-Stack"};function Q1(a,C){let e=C?.includes(":")?C.split(":")[0]:null,t=A4[a]??(a==="other"&&e?bt[e]??e:a),r=C?.includes(":")?C.split(":").pop():C;return r?`${t} (${r})`:t}function s2(a,C,e=null){let{i18n:t}=a;return C==="other"&&e?.includes(":")?t.t("tests.code.other_status"):t.has(`tests.code.${C}`)?t.t(`tests.code.${C}`):t.textOr(`read.reason.${C}`,C)}function Zt(a,C){return C!=="collector_read"&&C!=="basic_read"&&C!=="property"?l:n`<p class="line">${a.i18n.t(`tests.query.${C}`)}</p>`}function n1(a,C){return C==null?"–":a.i18n.withUnit(Math.round(C),"unit.ms")}function Z7(a,C){return n`<span class="answers">
        ${C.map(e=>e.ok?n`<span class="chip ok">${n1(a,e.ms)}</span>`:x6.includes(e.code??"")?n`<span class="chip">${s2(a,e.code??"")}</span>`:n`<span class="chip bad" title=${s2(a,e.code??"timeout",e.status)}
                        >${Q1(e.code??"timeout",e.status)}</span
                    >`)}
    </span>`}function F3(a,C){let{i18n:e}=a,t=C.verdict;if(!t)return{cls:"",text:""};let r=t.flags.map(i=>e.textOr(`tests.flag.${i}`,i));return t.passed===!1?{cls:"bad",text:r.join(" · ")||e.t("tests.verdict.failed")}:t.insufficient?{cls:"",text:e.t("tests.verdict.insufficient")}:r.length?{cls:"warn",text:r.join(" · ")}:{cls:"ok",text:e.t("tests.verdict.passed")}}function g6(a,C){let{i18n:e}=a;if(!C.reason)return"";if(x6.includes(C.reason.code))return s2(a,C.reason.code);let t=[Q1(C.reason.code,C.reason.status),s2(a,C.reason.code,C.reason.status)];return C.offline_suspected&&t.push(e.t("tests.offline_suspected")),t.join(" · ")}function St(a,C){let{i18n:e}=a;return C.hints.map(t=>e.textOr(`tests.hint.${t.code}`,t.code)).join(" · ")}function yt(a,C){let{i18n:e}=a,t=C.reason??"unknown",r=C.retry_at?e.dateTime(C.retry_at):"–",i=C.task?L1(e,C.task.type):"";return e.has(`tests.refused.${t}`)?e.t(`tests.refused.${t}`,{time:r,task:i}):e.t("tests.refused.other",{reason:t})}function wt(a,C){let e=C instanceof r1?C.message.split(":")[0]??"":"";return ft.includes(e)?a.i18n.t(`tests.error.${e}`):T(a,C)}async function f6(a,C,e){try{let t=await a.platform.client.call(C,e);return t.started&&t.task?{phase:"ok",text:a.i18n.t("tests.started"),route:{view:"tests",taskId:t.task.id}}:{phase:"warn",text:yt(a,t),route:t.task?{view:"tests",taskId:t.task.id}:void 0}}catch(t){return{phase:"bad",text:wt(a,t)}}}function b6(a,C,e){if(!C)return l;let t=C.phase==="ok"?"confirmed":C.phase==="warn"?"pending":"error",r=C.phase==="ok"&&e?a.i18n.t("tests.task_state",{state:a.i18n.t(`tasks.state.${e.state}`)}):C.text;return n`<p class="action-status ${t}" role="status" aria-live="polite">
        ${r}
        ${C.route?n` · ${_(a,C.route,a.i18n.t("tests.show"))}`:l}
    </p>`}var Z6=v`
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
`,a5=class extends h{constructor(){super(...arguments);this.taskId="";this.message=null;this.showAll=!1;this.cancelling=new Set;this.ticking=!1;this.timer=null;this.seen=new Map;this.since=Math.floor((Date.now()-7*xt)/36e5)*36e5}instanceId(){return this.ctx.instanceId??this.ctx.store.status.state.data?.instances[0]?.id??""}devices(e){return this.watch(this.ctx.store.query("device/list",{instance_id:e})).data??[]}name(e){let t=this.devices(this.instanceId()).find(r=>r.ieee===e);return z(this.ctx.i18n,t?.name??null,e)}connectedCallback(){super.connectedCallback(),this.timer=setInterval(()=>{this.ticking&&this.requestUpdate()},1e3)}disconnectedCallback(){super.disconnectedCallback(),this.timer&&clearInterval(this.timer),this.timer=null}renderSafe(){let{i18n:e,store:t}=this.ctx,r=this.instanceId();if(this.ticking=!1,!r)return n`<p class="muted">${e.t("state.loading")}</p>`;this.watch(t.query("system/info"));let i=this.watch(t.query("test/status",{instance_id:r})),o=i.data;if(!o)return Z(this.ctx,i.error,{failed:null,reason:"call"});let H=t.status.state.data?.instances??[],V=!this.ctx.instanceId&&H.length>1?H.find(s=>s.id===r)?.name:null;return n`<p class="muted">
                ${e.t("tests.intro")}${V?` ${e.t("tests.instance",{name:V})}`:""}
            </p>
            <div class="stack ${i.stale?"stale":""}">
                ${this.renderNotices(o)} ${this.renderStart(o,r)} ${this.renderActive(o)}
                ${this.renderResult(o)} ${this.renderRecent(o)} ${this.renderMore(o,r)}
                ${this.renderBackground(o)} ${this.renderFailures(r)}
                <p class="muted small">
                    ${o.channel==="collector"?e.t("tests.explain_collector"):e.t("tests.explain",{channel:o.channel})}
                </p>
            </div>`}renderNotices(e){let{i18n:t}=this.ctx,r=E(this.ctx);return e.replay||r==="replay"?R("info",I,t.t("tests.replay")):r==="read_only"?R("info",I,t.t("tests.read_only")):l}options(e,t){let r=this.devices(e).filter(o=>o.in_inventory&&o.type!=="Coordinator"&&o.disabled!==!0);return(t==="wake"?r.filter(o=>o.battery_powered===!0):r.filter(o=>o.battery_powered!==!0)).sort((o,H)=>(o.name??o.ieee).localeCompare(H.name??H.ieee))}routerOptions(e){return this.options(e,"device").filter(t=>t.type==="Router")}chosenRouters(e){let t=new Set(this.routerOptions(e).map(r=>r.ieee));return[...B.routers].filter(r=>t.has(r))}renderStart(e,t){let{i18n:r}=this.ctx;if(E(this.ctx)!=="write"||e.replay)return l;let i=(L,d,c)=>n`<button
                class="tile"
                aria-pressed=${B.kind===L?"true":"false"}
                @click=${()=>{B.kind=L,B.ieee="",this.message=null,this.requestUpdate()}}
            >
                <strong><azd-icon .path=${d}></azd-icon> ${r.t(`tests.kind.${L}`)}</strong>
                <span class="small">${c}</span>
            </button>`,o=B.kind==="network"?[]:this.options(t,B.kind);B.kind!=="network"&&!o.some(L=>L.ieee===B.ieee)&&(B.ieee=o[0]?.ieee??"");let H=e.network_test_retry_at,V=B.kind==="network"&&H!==null&&H>Date.now(),s=B.kind==="network"?this.chosenRouters(t):[];return n`<azd-card>
            <h2>${r.t("tests.start.title")}</h2>
            <div class="tiles" role="group" aria-label=${r.t("tests.start.kind")}>
                ${i("device",g5,r.t("tests.kind.device_help",{queries:e.limits.queries}))}
                ${i("network",t2,r.t("tests.kind.network_help",{routers:e.routers,offline:e.routers_offline}))}
                ${i("wake",V3,r.t("tests.kind.wake_help",{samples:e.limits.wake_samples}))}
            </div>
            <div class="start">
                ${this.renderTarget(e,s,o)}
                <button
                    class="btn"
                    ?disabled=${this.busy||V||B.kind!=="network"&&!B.ieee}
                    @click=${()=>this.start(t)}
                >
                    <azd-icon .path=${g5}></azd-icon>${r.t("tests.start.button")}
                    ${V1(this.ctx,h6[B.kind])}
                </button>
            </div>
            <p class="line">
                ${this.radioText(e)}
                ${V&&H?n` · ${r.t("tests.refused.too_soon",{time:r.dateTime(H)})}`:l}
            </p>
            ${this.renderKindNotes(e,t)}
            ${b6(this.ctx,this.message,this.startedTask())}
        </azd-card>`}renderTarget(e,t,r){let{i18n:i}=this.ctx;return B.kind==="network"?n`<span class="grow" role="status"
                >${t.length?i.t("tests.start.routers_chosen",{count:t.length}):i.t("tests.start.routers",{count:e.routers})}</span
            >`:n`<label>
            <span class="visually-hidden">${i.t("tests.start.device")}</span>
            <select
                aria-label=${i.t("tests.start.device")}
                .value=${B.ieee}
                @change=${o=>{B.ieee=O(o),this.requestUpdate()}}
            >
                ${q(r.map(o=>[o.ieee,z(i,o.name,o.ieee)]),B.ieee)}
            </select>
        </label>`}radioText(e){let{i18n:t}=this.ctx,r=e.radio;return r?t.t("tests.radio.busy",{task:L1(t,r.type??""),since:r.since?t.ago(r.since):"–"}):t.t("tests.radio.free")}renderKindNotes(e,t){let{i18n:r}=this.ctx;return B.kind==="network"?n`${this.renderRouterPick(t)}
                <p class="line">${r.t("tests.start.network_note")}</p>`:B.kind==="wake"?n`<p class="line">
                ${r.t("tests.wake.slots",{used:e.wake_slots.used,limit:e.wake_slots.limit})}
            </p>`:l}startedTask(){let e=this.message?.phase==="ok"?this.message.route?.taskId:void 0;return e?this.watch(this.ctx.store.query("task/get",{id:e})).data??null:null}renderRouterPick(e){let{i18n:t}=this.ctx;return n`<details
            class="pick"
            .open=${B.pickOpen}
            @toggle=${r=>{B.pickOpen=r.target.open}}
        >
            <summary>${t.t("tests.start.pick_routers")}</summary>
            <p class="line">${t.t("tests.start.pick_hint")}</p>
            <azd-device-picker
                .i18n=${t}
                .devices=${this.routerOptions(e)}
                .selected=${B.routers}
                @selection-changed=${r=>{B.routers=r.detail,this.requestUpdate()}}
            ></azd-device-picker>
        </details>`}async start(e){if(this.busy)return;let{i18n:t}=this.ctx;if(B.kind==="network"){let i=t.t("tests.network.confirm_title");if(!await U(this.ctx,{title:i,text:t.t("tests.network.confirm_text"),confirm:t.t("tests.start.button")}))return}let r={instance_id:e};if(B.kind!=="network")r.ieee=B.ieee;else{let i=this.chosenRouters(e);i.length&&(r.ieees=i)}await this.run(h6[B.kind],r)}async run(e,t){this.message=null,await this.whileBusy(async()=>{this.message=await f6(this.ctx,e,t),this.message?.phase==="ok"&&this.message.route&&this.ctx.navigate(this.message.route)})}renderActive(e){let{i18n:t}=this.ctx,r=e.tasks.filter(H=>H.type!=="wake_test"),i=[...e.tasks.filter(H=>H.type==="wake_test"),...e.wake_reads],o=(H,V,s)=>s.length?n`<azd-card>
                      <h2>${H}</h2>
                      ${V?n`<p class="line">${V}</p>`:l}
                      <ul class="list">
                          ${s.map(L=>this.renderTask(L))}
                      </ul>
                  </azd-card>`:l;return n`${o(t.t("tests.running"),"",r)}
        ${o(t.t("tests.wake.title"),t.t("tests.wake.slots",{used:e.wake_slots.used,limit:e.wake_slots.limit}),i)}`}scope(e){let t=e.target.ieee;if(typeof t=="string")return this.name(t);if(e.type==="network_test"){let r=e.target.devices;return e.target.selection===!0&&typeof r=="number"?this.ctx.i18n.t("tests.scope.selection",{count:r}):this.ctx.i18n.t("tests.scope.routers")}return this.ctx.i18n.t("tasks.scope.network")}phaseText(e){let{i18n:t}=this.ctx,r=e.progress??{},i=typeof r.expires_at=="number"?t.dateTime(r.expires_at):"–";if(e.wait)return this.waitText(e.wait,i);let o=typeof r.timeout_ms=="number"?r.timeout_ms:null,H=o!==null?n1(this.ctx,o):"–",V=typeof r.since=="number"?this.waited(e.id,r.since,(o??0)+Number(r.late_ms??0)):null;V!==null&&(this.ticking=!0);let s=V!==null?t.withUnit(Math.floor(V/1e3),"unit.s"):"–";return r.phase==="answer"?t.t("tests.phase.answer",{waited:s,timeout:H,until:i}):typeof r.ieee=="string"&&typeof r.query=="number"?this.queryText(r,r.ieee,r.query,{waited:s,timeout:H,waitedMs:V,timeoutMs:o}):t.t(`tasks.state.${e.state}`)}waitText(e,t){let{i18n:r}=this.ctx;if(e.code==="device_asleep"){let i=typeof e.sample=="number"?e.sample:null;return i!==null?r.t("tests.phase.wake",{sample:i,samples:Number(e.samples??0),until:t}):r.t("tasks.wait.device_asleep",{until:typeof e.expires_at=="number"?r.dateTime(e.expires_at):"–"})}return e.code==="radio_busy"?r.t("tasks.wait.radio_busy",{task:L1(r,String(e.type??""))}):r.textOr(`tasks.wait.${e.code}`,e.code)}queryText(e,t,r,i){let{i18n:o}=this.ctx,{waitedMs:H,timeoutMs:V}=i,s={device:this.name(t),query:r,queries:Number(e.queries??0),waited:i.waited,timeout:i.timeout},L=typeof e.late_ms=="number"?e.late_ms:0;if(H!==null&&V!==null&&L>0&&H>V){let d=Math.max(0,Math.ceil((V+L-H)/1e3));return o.t("tests.phase.query_late",{...s,left:o.withUnit(d,"unit.s")})}return o.t("tests.phase.query",s)}waited(e,t,r){let i=Date.now(),o=this.seen.get(e);return o?.since!==t&&(o={since:t,local:i,base:Math.min(Math.max(0,i-t),r)},this.seen.set(e,o)),o.base+(i-o.local)}renderTask(e){let{i18n:t}=this.ctx,r=e.progress,i=w5(e),o=i?.kind==="wake"?i.device.samples??[]:[],H=`${L1(t,e.type)} · ${this.scope(e)}`,V=m2(e.type)?{view:"tests",taskId:e.id}:{view:"device",instanceId:e.instance_id,ieee:String(e.target.ieee??"")};return n`<li>
            <div class="row">
                <div class="grow">
                    <strong>${H}</strong>
                    <span class="impact impact-${e.impact}" title=${t.t(`impact.${e.impact}.help`)}
                        >${t.t(`impact.${e.impact}`)}</span
                    >
                    <div class="line">
                        ${this.phaseText(e)} ·
                        ${t.t("tasks.started",{time:t.dateTime(e.started_at??e.created_at)})}
                    </div>
                    ${e.type==="wake_test"?n`<div class="answers" role="group" aria-label=${t.t("tests.wake.samples")}>
                                  ${o.map(s=>s.ok?n`<span class="chip ok">${n1(this.ctx,s.ms)}</span>`:n`<span class="chip bad">${Q1(s.code??"timeout",s.status)}</span>`)}
                                  ${Array.from({length:Math.max(0,(r?.total??0)-o.length)},()=>n`<span class="chip">${t.t("tests.wake.open")}</span>`)}
                              </div>`:l}
                </div>
                <div class="buttons">
                    ${_(this.ctx,V,t.t("tests.details"),"btn secondary")} ${this.renderCancel(e,H)}
                </div>
            </div>
            ${r&&r.total>0?n`<progress
                          class="bar"
                          aria-label=${t.t("tasks.progress_label",{task:H})}
                          max=${r.total}
                          .value=${r.done}
                      ></progress>`:l}
        </li>`}renderCancel(e,t){let{i18n:r}=this.ctx;return E(this.ctx)!=="write"?l:n`<button
            class="btn secondary cancel"
            ?disabled=${this.cancelling.has(e.id)}
            aria-label=${r.t("tasks.cancel_label",{task:t})}
            @click=${()=>this.cancel(e)}
        >
            ${r.t("tasks.cancel")}
        </button>`}async cancel(e){if(!this.cancelling.has(e.id)){this.cancelling.add(e.id),this.requestUpdate();try{await this.ctx.platform.client.call("task/cancel",{id:e.id})}catch(t){this.message={phase:"bad",text:T(this.ctx,t)}}finally{this.cancelling.delete(e.id),this.requestUpdate()}}}renderResult(e){let{i18n:t}=this.ctx,r=null;if(this.taskId){let L=this.watch(this.ctx.store.query("task/get",{id:this.taskId}));if(!L.data)return n`<azd-card>${Z(this.ctx,L.error,{failed:null,reason:"call"})}</azd-card>`;r=L.data}else r=e.recent[0]??null;if(!r)return l;let i=w5(r),o=r.state==="running"||r.state==="waiting",H=`${L1(t,r.type)} · ${this.scope(r)}`,V=r.finished_at?t.t("tests.result.finished",{time:t.dateTime(r.finished_at)}):t.t(`tasks.state.${r.state}`),s=r.reason&&r.state!=="succeeded"?t.textOr(`tasks.reason.${r.reason.code}`,s2(this.ctx,r.reason.code)):"";return n`<azd-card>
            <h2>${o?t.t("tests.result.partial"):t.t("tests.result.title")} · ${H}</h2>
            <p class="line">${V}${s?` · ${s}`:""}</p>
            ${i?i.kind==="devices"?r.type==="device_test"?this.renderDevice(r,i):this.renderNetwork(i):i.kind==="wake"?this.renderWake(r,i):this.renderE2e(i):n`<p class="muted">${t.t("tests.result.none")}</p>`}
        </azd-card>`}renderDevice(e,t){let{i18n:r}=this.ctx,i=t.rows[0];if(!i)return n`<p class="muted">${r.t("tests.result.none")}</p>`;let o=F3(this.ctx,i),H=St(this.ctx,i);return n`<p>${Z7(this.ctx,i.answers)}</p>
            <p>
                ${r.t("tests.result.answered",{answered:i.answered,total:i.total})} ·
                ${r.t("tests.result.median",{value:n1(this.ctx,i.median_ms)})}
                ${o.text?n` · <span class="verdict ${o.cls}">${o.text}</span>`:l}
            </p>
            ${i.reason?n`<p class="line">${g6(this.ctx,i)}</p>`:l}
            ${H?n`<p class="line">${r.t("tests.result.hint",{text:H})}</p>`:l}
            ${Zt(this.ctx,i.query)}
            ${i.channel_lost?n`<p class="line">${r.t("tests.query.channel_lost")}</p>`:l}
            <div class="buttons">
                ${E(this.ctx)==="write"&&e.state!=="running"&&e.state!=="waiting"?n`<button
                              class="btn secondary"
                              ?disabled=${this.busy}
                              @click=${()=>this.run("test/device/start",{instance_id:e.instance_id,ieee:i.ieee})}
                          >
                              ${r.t("tests.again")} ${V1(this.ctx,"test/device/start")}
                          </button>`:l}
                ${_(this.ctx,{view:"device",instanceId:e.instance_id,ieee:i.ieee},r.t("tests.open_device"),"btn secondary")}
            </div>`}renderNetwork(e){let{i18n:t}=this.ctx,i=Object.entries(e.no_answer_reasons).sort((s,L)=>L[1]-s[1])[0],o=Math.max(1,...e.rows.map(s=>s.median_ms??0)),H=e.rows.filter(s=>s.total>0&&s.answered===s.total).length,V=(s,L,d="")=>n`<div class="kpi">
                <div class="small muted">${s}</div>
                <div class="value">${L}</div>
                ${d?n`<div class="small muted">${d}</div>`:l}
            </div>`;return n`<div class="kpis">
                ${V(t.t("tests.kpi.answers"),`${e.answered}/${e.total}`)}
                ${V(t.t("tests.kpi.median"),n1(this.ctx,e.median_ms))}
                ${V(t.t("tests.kpi.slowest"),n1(this.ctx,e.slowest_ms))}
                ${V(t.t("tests.kpi.unanswered"),String(e.unanswered),i?`${Q1(i[0].split("|")[0]??"",i[0].split("|")[1]??null)} · ${i[1]}`:"")}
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
                    ${e.rows.map(s=>{let L=F3(this.ctx,s),d=s.total>0&&s.answered===s.total;return n`<tr class=${d?"fine":""}>
                            <td>
                                ${this.name(s.ieee)}
                                ${s.query==="basic_read"||s.query==="property"?n`<div class="small muted" title=${t.t(`tests.query.${s.query}`)}>
                                              ${t.t(`tests.query.${s.query}_short`)}
                                          </div>`:l}
                            </td>
                            <td class="wide">${Z7(this.ctx,s.answers)}</td>
                            <td class="num">
                                ${n1(this.ctx,s.median_ms)}
                                ${s.median_ms!==null?n`<span
                                              class="medianbar"
                                              aria-hidden="true"
                                              style=${$1({width:`${Math.round(100*s.median_ms/o)}%`})}
                                          ></span>`:l}
                            </td>
                            <td class="wide">
                                ${s.answered}/${s.total}${s.reason?` ${g6(this.ctx,s)}`:""}
                                ${L.text?n`<div class="verdict small ${L.cls}">${L.text}</div>`:l}
                            </td>
                        </tr>`})}
                </tbody>
            </table>
            ${H?n`<button
                          class="btn secondary more"
                          aria-expanded=${this.showAll?"true":"false"}
                          @click=${()=>{this.showAll=!this.showAll,this.requestUpdate()}}
                      >
                          ${this.showAll?t.t("tests.network.fewer"):t.t("tests.network.all",{count:H,queries:e.queries})}
                      </button>`:l}`}renderWake(e,t){let{i18n:r}=this.ctx,i=t.device,o=F3(this.ctx,i);return n`<ul class="list">
                ${(i.samples??[]).map((H,V)=>n`<li class="row">
                        <span class="grow">${r.t("tests.wake.sample",{n:V+1})}</span>
                        ${H.ok?n`<span class="chip ok">${n1(this.ctx,H.ms)}</span>`:n`<span class="chip bad">${Q1(H.code??"timeout",H.status)}</span>`}
                        <span class="line"
                            >${r.t("tests.wake.sample_times",{wake:n1(this.ctx,H.wake_wait_ms),radio:n1(this.ctx,H.radio_wait_ms)})}</span
                        >
                    </li>`)}
            </ul>
            <p>
                ${r.t("tests.result.answered",{answered:t.answered,total:t.samples})} ·
                ${r.t("tests.result.median",{value:n1(this.ctx,i.median_ms)})}
                ${o.text?n` · <span class="verdict ${o.cls}">${o.text}</span>`:l}
            </p>
            <p class="line">${r.t("tests.wake.note")}</p>
            <div class="buttons">
                ${_(this.ctx,{view:"device",instanceId:e.instance_id,ieee:i.ieee},r.t("tests.open_device"),"btn secondary")}
            </div>`}renderE2e(e){let{i18n:t}=this.ctx,r=e.sections,i=(o,H,V="")=>n`<li class="row">
                <span class="grow">${t.t(`tests.e2e.${o}`)}</span>
                <span>${H===null?V||"–":n1(this.ctx,H)}</span>
            </li>`;return n`<p>
                ${e.ok?n`<span class="chip ok">${t.t("tests.e2e.ok")}</span>`:n`<span class="chip bad">${Q1(e.answer.code??"timeout",e.answer.status)}</span>
                              ${s2(this.ctx,e.answer.code??"timeout",e.answer.status)}`}
                · ${this.name(e.ieee)}
            </p>
            <ul class="list">
                ${i("total",r.total_ms)} ${i("radio",r.radio_ms,t.t("tests.e2e.radio_missing"))}
                ${i("z2m_mqtt",r.z2m_mqtt_ms)} ${i("azd",r.azd_ms)}
            </ul>
            <p class="line">${t.t("tests.e2e.mqtt_note")}</p>`}renderRecent(e){let{i18n:t}=this.ctx;return n`<azd-card>
            <h2>${t.t("tests.recent")}</h2>
            ${e.recent.length?n`<ul class="list">
                          ${e.recent.map(r=>{let i=w5(r),o=i?.kind==="devices"?`${i.answered}/${i.total}`:i?.kind==="wake"?`${i.answered}/${i.samples}`:i?.kind==="e2e"?n1(this.ctx,i.sections.total_ms):"",H=r.state==="succeeded"?i?.kind==="devices"&&i.unanswered?"warn":"ok":r.state==="cancelled"?"unknown":"bad";return n`<li class="row">
                                  <span class="dot ${H}" aria-hidden="true"></span>
                                  <span class="grow"
                                      >${L1(t,r.type)} · ${this.scope(r)} · ${t.t(`tasks.state.${r.state}`)}${o?` · ${o}`:""}</span
                                  >
                                  ${_(this.ctx,{view:"tests",taskId:r.id},t.dateTime(r.finished_at??r.created_at))}
                              </li>`})}
                      </ul>`:n`<p class="muted">${t.t("tests.recent_none")}</p>`}
            <p>${_(this.ctx,{view:"tasks",tasksTab:"history"},t.t("tests.all_history"))}</p>
        </azd-card>`}renderMore(e,t){let{i18n:r}=this.ctx;if(E(this.ctx)!=="write"||e.replay)return l;let i=async()=>{let o=r.t("tests.routes.confirm_title");await U(this.ctx,{title:o,text:r.t("tests.routes.confirm_text"),confirm:r.t("tests.routes.button")})&&await this.call("network_map/scan",{instance_id:t,routes:!0},()=>{this.message={phase:"ok",text:r.t("tests.routes.started"),route:{view:"map"}}})};return n`<azd-card>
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
                    <azd-icon .path=${b5}></azd-icon>${r.t("tests.e2e.button")}
                    ${V1(this.ctx,"test/e2e/start")}
                </button>
            </div>
            <div class="row spaced">
                <div class="grow">
                    <strong>${r.t("tests.routes.title")}</strong>
                    <div class="line">${r.t("tests.routes.help")}</div>
                </div>
                <button class="btn secondary" ?disabled=${this.busy} @click=${i}>
                    ${r.t("tests.routes.button")} ${V1(this.ctx,"network_map/scan")}
                </button>
            </div>
        </azd-card>`}renderBackground(e){let{i18n:t}=this.ctx,r=e.background,i=E(this.ctx)==="write"&&!e.replay,o=r.paused?t.textOr(`tests.background.paused.${r.paused}`,r.paused):t.t("tests.background.checking"),H=r.last?t.t("tests.background.last",{device:this.name(r.last.ieee),time:t.dateTime(r.last.at),result:r.last.ok?n1(this.ctx,r.last.ms):Q1(r.last.code??"timeout",r.last.status)}):"";return n`<azd-card>
            <h2>${t.t("tests.background.title")}</h2>
            <label class="switch">
                <input
                    type="checkbox"
                    .checked=${r.enabled}
                    ?disabled=${!i||this.busy}
                    @change=${V=>this.setBackground(s1(V))}
                />
                ${t.t("tests.background.switch")}
            </label>
            <p class="line">
                ${t.t("tests.background.state",{interval:t.withUnit(r.interval_s,"unit.s"),candidates:r.candidates??"–",checks:r.checks})}
                · ${o}
            </p>
            ${H?n`<p class="line">${H}</p>`:l}
            <p class="muted small">
                ${t.t("tests.background.explain")}
                ${t.t(r.persistent?"tests.background.kept":"tests.background.memory")}
            </p>
        </azd-card>`}async setBackground(e){await this.call("operations/settings/update",{background_checks:e?1:0},()=>this.ctx.store.query("test/status",{instance_id:this.instanceId()}).refresh())}async call(e,t,r){await this.whileBusy(async()=>{try{await this.ctx.platform.client.call(e,t),await r()}catch(i){this.message={phase:"bad",text:T(this.ctx,i)}}})}renderFailures(e){let{i18n:t}=this.ctx,r=this.watch(this.ctx.store.query("test/failures",{instance_id:e,since:this.since})),i=r.data;return n`<azd-card>
            <h2>${t.t("tests.failures.title")}</h2>
            ${i?i.devices.length===0?n`<p class="muted">${t.t("tests.failures.none",{tasks:i.tasks})}</p>`:n`<ul class="list">
                            ${i.devices.map(o=>n`<li class="row">
                                    <span class="grow"
                                        >${_(this.ctx,{view:"device",instanceId:e,ieee:o.ieee},this.name(o.ieee))}</span
                                    >
                                    <span class="answers">
                                        ${o.codes.map(H=>n`<span class="chip bad" title=${s2(this.ctx,H.code,H.status)}
                                                    >${Q1(H.code,H.status)} × ${H.count}</span
                                                >`)}
                                    </span>
                                </li>`)}
                        </ul>`:n`<p class="muted">${r.error?T(this.ctx,r.error):t.t("state.loading")}</p>`}
            <p class="muted small">${t.t("tests.failures.explain")}</p>
        </azd-card>`}};a5.properties={...h.properties,taskId:{type:String}},a5.styles=[x,Z6,I0,v`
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
            /* Text keeps at least 16em; a button that does not fit moves below it (phones). */
            .row .grow {
                flex: 1 1 16em;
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
        `];var o5=class extends h{constructor(){super(...arguments);this.instanceId="";this.ieee="";this.battery=!1;this.message=null}renderSafe(){let{store:e}=this.ctx;if(E(this.ctx)!=="write"||!this.instanceId)return l;let t=this.watch(e.query("test/status",{instance_id:this.instanceId})).data,r=t?.tasks.filter(o=>o.target.ieee===this.ieee)??[],i=this.battery?["device_test","wake_test"]:["device_test"];return n`<div class="box">
            ${i.map(o=>this.renderTest(o,r.find(H=>H.type===o)??null,this.lastTest(t,o)))}
            ${b6(this.ctx,this.message?.phase==="ok"?null:this.message)}
        </div>`}renderTest(e,t,r){let{i18n:i}=this.ctx,o=e==="wake_test",H=t??r,V=t?.wait?.code==="device_asleep",s=o?"tests.device.wake_running":V?"tests.device.asleep":"tests.device.running";return n`<div class="row buttons flush">
                ${t?n`<span class="line">${i.t(s)}</span>`:this.renderStartButton(o)}
                ${t&&this.battery?n`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.cancel(t,o)}>
                              ${i.t(o?"tests.device.wake_cancel":"tests.device.cancel")}
                          </button>`:l}
                ${H?_(this.ctx,{view:"tests",taskId:H.id},i.t("tests.device.details")):l}
            </div>
            ${t?l:this.renderLast(H)}`}lastTest(e,t){return e?.recent.find(r=>r.type===t&&r.target.ieee===this.ieee)??(e?.last[t]?.target.ieee===this.ieee?e.last[t]:null)??null}renderStartButton(e){let{i18n:t}=this.ctx,r=e?"test/wake/start":"test/device/start";return n`<button class="btn secondary" ?disabled=${this.busy} @click=${()=>this.start(r)}>
            <azd-icon .path=${e?V3:g5}></azd-icon>${t.t(e?"tests.device.wake_button":"tests.device.button")}
            ${V1(this.ctx,r)}
        </button>`}renderLast(e){let{i18n:t}=this.ctx,r=w5(e),i=r?.kind==="devices"?r.rows[0]:r?.kind==="wake"?r.device:null;if(!i)return l;let o=F3(this.ctx,i);return n`<p class="line">
            ${t.t("tests.device.last",{time:t.dateTime(e?.finished_at??e?.created_at??0)})}
            ${Z7(this.ctx,i.answers)}
            ${t.t("tests.result.answered",{answered:i.answered,total:i.total})}
            ${o.text?n` · <span class="verdict ${o.cls}">${o.text}</span>`:l}
        </p>`}async start(e){this.busy||(this.message=null,await this.whileBusy(async()=>{this.message=await f6(this.ctx,e,{instance_id:this.instanceId,ieee:this.ieee})}))}async cancel(e,t){await this.whileBusy(async()=>{try{t?await this.ctx.platform.client.call("test/wake/cancel",{instance_id:this.instanceId,ieee:this.ieee}):await this.ctx.platform.client.call("task/cancel",{id:e.id})}catch(r){this.message={phase:"bad",text:T(this.ctx,r)}}})}};o5.properties={...h.properties,instanceId:{type:String},ieee:{type:String},battery:{type:Boolean}},o5.styles=[x,Z6,v`
            .box {
                margin-top: 12px;
            }
            .buttons.flush {
                margin-top: 0;
            }
        `];function S6(){C9(),k("azd-confirm-dialog",f2),k("azd-trunc",k2),k("azd-rtt-chart",w2),k("azd-firmware-compare",U2),k("azd-energy-chart",Z2),k("azd-radio-card",e5),k("azd-router-card",r5),k("azd-routers",t5),k("azd-device-route",I2),k("azd-radio",J2),k("azd-map-canvas",y2),k("azd-network-map",j2),k("azd-metric-overview",c2),k("azd-metric-device",p2),k("azd-overview",Q5),k("azd-system-status",C5),k("azd-info",q5),k("azd-settings",i5),k("azd-device-picker",b2),k("azd-export",G2),k("azd-devices",Q2),k("azd-device-actions",P2),k("azd-bridge-actions",_2),k("azd-collector-install",$2),k("azd-device",z2),k("azd-device-history",D2),k("azd-diag-settings",Y2),k("azd-diagnosis-sheet",q2),k("azd-diagnosis-summary",W2),k("azd-coordinator",T2),k("azd-diagnosis",N2),k("azd-profile-editor",X2),k("azd-events",E5),k("azd-tasks",g2),k("azd-tests",a5),k("azd-device-test",o5),k("azd-log-view",K2),k("azd-app",x2)}var y6=new WeakMap;function w6(a,C){if(!a)return null;let e=y6.get(a);if(!e){e=new Map;for(let r of Object.values(a))for(let[i,o]of r.identifiers??[])i==="mqtt"&&o.startsWith("zigbee2mqtt_")&&e.set(o.slice(12).toLowerCase(),r.id);y6.set(a,e)}let t=e.get(C.toLowerCase());return t?`/config/devices/device/${encodeURIComponent(t)}`:null}function k6(a){if(!(a instanceof HTMLElement))return!1;if(a.style.paddingTop.includes("safe-area-inset-top"))return!0;let C=kt(a);return C<=0?!1:(Number.parseFloat(getComputedStyle(a).paddingTop)||0)>=C-.5}function kt(a){let C=document.createElement("div");C.style.cssText="position:absolute;visibility:hidden;padding-top:var(--safe-area-inset-top, 0px)",a.append(C);let e=Number.parseFloat(getComputedStyle(C).paddingTop)||0;return C.remove(),e}var U5=class extends D{constructor(){super(...arguments);this.narrow=!1;this.platform=null;this.padded=!1;this.language="";this.containerObserver=null}connectedCallback(){super.connectedCallback(),this.watchContainer(),this.setup()}watchContainer(){let e=this.parentElement;this.padded=k6(e),this.containerObserver?.disconnect(),!(!e||typeof MutationObserver>"u")&&(this.containerObserver=new MutationObserver(()=>{let t=k6(e);t!==this.padded&&(this.padded=t)}),this.containerObserver.observe(e,{attributes:!0,attributeFilter:["style","class"]}))}disconnectedCallback(){super.disconnectedCallback(),this.containerObserver?.disconnect(),this.containerObserver=null,this.platform?.client.close(),this.platform=null}willUpdate(e){if(e.has("hass")){this.setup();let t=this.currentLanguage();t!==this.language&&(this.language=t,this.renderRoot?.querySelector("azd-app")?.requestUpdate())}}currentLanguage(){return this.hass?.locale?.language||this.hass?.language||"en"}setup(){let e=this.hass;if(this.platform||!e||!this.isConnected)return;r9(!0);let t=this,r=new o3(e.connection);this.language=this.currentLanguage(),this.platform={userKey:this.hass?.user?.id??"",client:r,basePath:`/${this.panel?.url_path??"azd"}`,get language(){return t.currentLanguage()},get canWrite(){return t.hass?.user?.is_admin===!0},get narrow(){return t.narrow},get hostVersion(){return t.hass?.config?.version},storage:r4(),announceLocation(i){window.dispatchEvent(new CustomEvent("location-changed",{detail:{replace:i}}))},deviceLink(i){return w6(t.hass?.devices,i)},toggleHostMenu(){t.dispatchEvent(new CustomEvent("hass-toggle-menu",{bubbles:!0,composed:!0}))}}}render(){return this.platform?n`<azd-app embedded ?inset=${!this.padded} .platform=${this.platform} .narrow=${this.narrow}></azd-app>`:l}};U5.properties={hass:{attribute:!1},narrow:{type:Boolean},route:{attribute:!1},panel:{attribute:!1},platform:{state:!0},padded:{type:Boolean,reflect:!0}},U5.styles=v`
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
    `;S6();k("azd-panel",U5);export{U5 as AzdPanel,k6 as containerPadded};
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

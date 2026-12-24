PRAGMA user_version = 3;
BEGIN TRANSACTION;
CREATE TABLE addresses (
            device_id INTEGER NOT NULL REFERENCES devices(id),
            valid_from INTEGER NOT NULL,
            nwk INTEGER NOT NULL,
            valid_to INTEGER,
            PRIMARY KEY (device_id, valid_from)
        ) WITHOUT ROWID;
INSERT INTO "addresses" VALUES(1,1797926400000,6699,NULL);
INSERT INTO "addresses" VALUES(2,1797926400000,15437,1797926415000);
INSERT INTO "addresses" VALUES(2,1797926415000,24175,NULL);
CREATE TABLE devices (
            id INTEGER PRIMARY KEY,
            instance_id TEXT NOT NULL,
            ieee TEXT NOT NULL,
            name TEXT,
            UNIQUE (instance_id, ieee)
        );
INSERT INTO "devices" VALUES(1,'00000000-0000-4000-8000-0000000000a1','0x00124b0000000001',NULL);
INSERT INTO "devices" VALUES(2,'00000000-0000-4000-8000-0000000000a1','0x00124b0000000002',NULL);
CREATE TABLE event_devices (
            ieee TEXT NOT NULL,
            event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
            PRIMARY KEY (ieee, event_id)
        ) WITHOUT ROWID;
INSERT INTO "event_devices" VALUES('0x00124b0000000002','66fef05a-c076-4277-b3df-23de8a6887ff');
INSERT INTO "event_devices" VALUES('0xa2d0000000000003','ev-migration-0001');
CREATE TABLE events (
            seq INTEGER PRIMARY KEY,
            id TEXT NOT NULL UNIQUE,
            instance_id TEXT NOT NULL,
            type TEXT NOT NULL,
            at INTEGER NOT NULL,
            certainty TEXT NOT NULL,
            summary TEXT NOT NULL,
            devices TEXT NOT NULL,
            details TEXT NOT NULL,
            correlation_id TEXT
        );
INSERT INTO "events" VALUES(1,'52c0354a-a51d-4896-bf54-f0c52401bf76','00000000-0000-4000-8000-0000000000a1','capability_changed',1797926400000,'observed','Capability frame_trailer is now available.','[]','{"capability": "frame_trailer", "state": "available", "reason": null}',NULL);
INSERT INTO "events" VALUES(2,'5658b4b0-a4ea-4064-823b-5f7201886053','00000000-0000-4000-8000-0000000000a1','capability_changed',1797926400000,'observed','Capability zerostack_telemetry is now unsupported.','[]','{"capability": "zerostack_telemetry", "state": "unsupported", "reason": "coordinator firmware has no ZeroStack extensions"}',NULL);
INSERT INTO "events" VALUES(3,'57231900-26e9-4587-8dcf-1cd39c2f0703','00000000-0000-4000-8000-0000000000a1','data_gap',1797926420000,'observed','1 collector batch(es) did not arrive; data is incomplete.','[]','{"missing_batches": 1, "after_seq": 1}',NULL);
INSERT INTO "events" VALUES(4,'66fef05a-c076-4277-b3df-23de8a6887ff','00000000-0000-4000-8000-0000000000a1','address_changed',1797926415000,'observed','Device changed its network address.','["0x00124b0000000002"]','{"from_nwk": 15437, "to_nwk": 24175}',NULL);
INSERT INTO "events" VALUES(5,'04a30d30-ff27-49a7-8bd5-e80569231cc6','00000000-0000-4000-8000-0000000000a1','collector_restarted',1797926460000,'observed','The collector in Zigbee2MQTT started a new run.','[]','{"previous": "run-a", "current": "run-b"}',NULL);
INSERT INTO "events" VALUES(6,'ev-migration-0001','00000000-0000-4000-8000-0000000000a1','address_changed',1797930060100,'observed','address changed','["0xa2d0000000000003"]','{"old_nwk": 4660, "new_nwk": 22136}',NULL);
CREATE TABLE labels (id INTEGER PRIMARY KEY, text TEXT NOT NULL UNIQUE);
INSERT INTO "labels" VALUES(1,'link_quality');
INSERT INTO "labels" VALUES(2,'lqi');
INSERT INTO "labels" VALUES(3,'coordinator');
INSERT INTO "labels" VALUES(4,'coordinator_frame_lqi');
INSERT INTO "labels" VALUES(5,'good');
INSERT INTO "labels" VALUES(6,'signal_strength');
INSERT INTO "labels" VALUES(7,'dBm');
INSERT INTO "labels" VALUES(8,'coordinator_frame_rssi');
INSERT INTO "labels" VALUES(9,'last_hop');
INSERT INTO "labels" VALUES(10,'raw');
INSERT INTO "labels" VALUES(11,'self');
INSERT INTO "labels" VALUES(12,'mac_source');
INSERT INTO "labels" VALUES(13,'hop_count');
INSERT INTO "labels" VALUES(14,'hops');
INSERT INTO "labels" VALUES(15,'derived');
INSERT INTO "labels" VALUES(16,'mac_source_is_sender');
INSERT INTO "labels" VALUES(17,'0x00124b0000000001');
INSERT INTO "labels" VALUES(18,'estimated');
INSERT INTO "labels" VALUES(19,'radius_assumed_initial');
INSERT INTO "labels" VALUES(20,'limited');
INSERT INTO "labels" VALUES(21,'request_outcome');
INSERT INTO "labels" VALUES(22,'ok');
INSERT INTO "labels" VALUES(23,'measured');
INSERT INTO "labels" VALUES(24,'collector_request');
INSERT INTO "labels" VALUES(25,'round_trip_time');
INSERT INTO "labels" VALUES(26,'ms');
INSERT INTO "labels" VALUES(27,'collector_request_timer');
INSERT INTO "labels" VALUES(28,'queue_time');
INSERT INTO "labels" VALUES(29,'collector_queue_timer');
INSERT INTO "labels" VALUES(30,'retries');
INSERT INTO "labels" VALUES(31,'count');
INSERT INTO "labels" VALUES(32,'adapter_retries');
INSERT INTO "labels" VALUES(33,'timeout');
INSERT INTO "labels" VALUES(34,'request ended with timeout');
INSERT INTO "labels" VALUES(35,'route_record');
CREATE TABLE meta (key TEXT PRIMARY KEY, value) WITHOUT ROWID;
CREATE TABLE observations (
            id INTEGER PRIMARY KEY,
            device_id INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            at INTEGER NOT NULL,
            num,
            text_id INTEGER,
            unit_id INTEGER NOT NULL,
            provenance_id INTEGER NOT NULL,
            method_id INTEGER NOT NULL,
            quality_id INTEGER NOT NULL,
            reason_id INTEGER
        );
INSERT INTO "observations" VALUES(1,1,1,1797926401000,200,NULL,2,3,4,5,NULL);
INSERT INTO "observations" VALUES(2,1,6,1797926401000,-55,NULL,7,3,8,5,NULL);
INSERT INTO "observations" VALUES(3,1,9,1797926401000,NULL,11,10,3,12,5,NULL);
INSERT INTO "observations" VALUES(4,1,13,1797926401000,1,NULL,14,15,16,5,NULL);
INSERT INTO "observations" VALUES(5,2,1,1797926402000,120,NULL,2,3,4,5,NULL);
INSERT INTO "observations" VALUES(6,2,6,1797926402000,-78,NULL,7,3,8,5,NULL);
INSERT INTO "observations" VALUES(7,2,9,1797926402000,NULL,17,10,3,12,5,NULL);
INSERT INTO "observations" VALUES(8,2,13,1797926402000,2,NULL,14,18,19,20,NULL);
INSERT INTO "observations" VALUES(9,1,21,1797926406000,NULL,22,10,23,24,5,NULL);
INSERT INTO "observations" VALUES(10,1,25,1797926406000,45.5,NULL,26,23,27,5,NULL);
INSERT INTO "observations" VALUES(11,1,28,1797926406000,3.0,NULL,26,23,29,5,NULL);
INSERT INTO "observations" VALUES(12,1,30,1797926406000,0,NULL,31,23,32,5,NULL);
INSERT INTO "observations" VALUES(13,2,21,1797926407000,NULL,33,10,23,24,5,NULL);
INSERT INTO "observations" VALUES(14,2,25,1797926407000,NULL,NULL,26,23,27,5,34);
INSERT INTO "observations" VALUES(15,2,28,1797926407000,2.0,NULL,26,23,29,5,NULL);
INSERT INTO "observations" VALUES(16,2,30,1797926407000,2,NULL,31,23,32,5,NULL);
INSERT INTO "observations" VALUES(17,2,35,1797926408000,NULL,17,10,3,35,5,NULL);
INSERT INTO "observations" VALUES(18,2,1,1797926459000,110,NULL,2,3,4,5,NULL);
INSERT INTO "observations" VALUES(19,2,9,1797926459000,NULL,17,10,3,12,5,NULL);
INSERT INTO "observations" VALUES(20,2,13,1797926459000,2,NULL,14,18,19,20,NULL);
CREATE TABLE "rollup_values" (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            value_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            PRIMARY KEY (resolution, device_id, bucket, kind_id, value_id)
        ) WITHOUT ROWID;
INSERT INTO "rollup_values" VALUES(300000,1,1797926400000,9,11,1);
INSERT INTO "rollup_values" VALUES(300000,1,1797926400000,21,22,1);
INSERT INTO "rollup_values" VALUES(300000,2,1797926400000,9,17,2);
INSERT INTO "rollup_values" VALUES(300000,2,1797926400000,21,33,1);
INSERT INTO "rollup_values" VALUES(300000,2,1797926400000,35,17,1);
INSERT INTO "rollup_values" VALUES(3600000,1,1797926400000,9,11,1);
INSERT INTO "rollup_values" VALUES(3600000,1,1797926400000,21,22,1);
INSERT INTO "rollup_values" VALUES(3600000,2,1797926400000,9,17,2);
INSERT INTO "rollup_values" VALUES(3600000,2,1797926400000,21,33,1);
INSERT INTO "rollup_values" VALUES(3600000,2,1797926400000,35,17,1);
CREATE TABLE "rollups" (
            resolution INTEGER NOT NULL,
            device_id INTEGER NOT NULL,
            bucket INTEGER NOT NULL,
            kind_id INTEGER NOT NULL,
            unit_id INTEGER NOT NULL,
            count INTEGER NOT NULL,
            missing INTEGER NOT NULL,
            degraded INTEGER NOT NULL,
            numeric INTEGER NOT NULL,
            total REAL NOT NULL,
            low,
            high,
            PRIMARY KEY (resolution, device_id, bucket, kind_id)
        ) WITHOUT ROWID;
INSERT INTO "rollups" VALUES(300000,1,1797926400000,1,2,1,0,0,1,200.0,200,200);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,6,7,1,0,0,1,-55.0,-55,-55);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,9,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,13,14,1,0,0,1,1.0,1,1);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,21,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,25,26,1,0,0,1,45.5,45.5,45.5);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,28,26,1,0,0,1,3.0,3.0,3.0);
INSERT INTO "rollups" VALUES(300000,1,1797926400000,30,31,1,0,0,1,0.0,0,0);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,1,2,2,0,0,2,230.0,110,120);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,6,7,1,0,0,1,-78.0,-78,-78);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,9,10,2,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,13,14,2,0,2,2,4.0,2,2);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,21,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,25,26,1,1,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,28,26,1,0,0,1,2.0,2.0,2.0);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,30,31,1,0,0,1,2.0,2,2);
INSERT INTO "rollups" VALUES(300000,2,1797926400000,35,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,1,2,1,0,0,1,200.0,200,200);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,6,7,1,0,0,1,-55.0,-55,-55);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,9,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,13,14,1,0,0,1,1.0,1,1);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,21,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,25,26,1,0,0,1,45.5,45.5,45.5);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,28,26,1,0,0,1,3.0,3.0,3.0);
INSERT INTO "rollups" VALUES(3600000,1,1797926400000,30,31,1,0,0,1,0.0,0,0);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,1,2,2,0,0,2,230.0,110,120);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,6,7,1,0,0,1,-78.0,-78,-78);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,9,10,2,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,13,14,2,0,2,2,4.0,2,2);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,21,10,1,0,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,25,26,1,1,0,0,0.0,NULL,NULL);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,28,26,1,0,0,1,2.0,2.0,2.0);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,30,31,1,0,0,1,2.0,2,2);
INSERT INTO "rollups" VALUES(3600000,2,1797926400000,35,10,1,0,0,0,0.0,NULL,NULL);
CREATE INDEX observations_series ON observations (device_id, kind_id, at);
CREATE INDEX observations_at ON observations (at);
CREATE INDEX events_at ON events (at, id);
CREATE INDEX events_instance ON events (instance_id, at, id);
CREATE INDEX event_devices_event ON event_devices (event_id);
COMMIT;

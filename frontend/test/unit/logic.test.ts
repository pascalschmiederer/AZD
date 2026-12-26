// Router, data sources, status facts and the HA client without a browser.

import assert from "node:assert/strict";
import { test } from "node:test";
import type { InstanceStatus } from "../../src/api/types.ts";
import { Source } from "../../src/data/source.ts";
import {
    CACHE_LIMIT,
    CACHE_VERSION,
    HISTORY_REFRESH_MS,
    type KeyValueStore,
    PUSH_BATCH_MS,
    Store,
} from "../../src/data/store.ts";
import { Translator } from "../../src/i18n.ts";
import { type HistoryLike, Navigator, parentRoute, parsePath, routePath } from "../../src/router.ts";
import { collectorFact, collectorMissing, mqttFact, storageFact, z2mFact, zhaFact } from "../../src/status-model.ts";

test("every view has a path and unknown paths lead to the start view", () => {
    assert.deepEqual(parsePath("/app/", "/app"), { route: { view: "overview" }, known: true });
    assert.deepEqual(parsePath("/app", "/app"), { route: { view: "overview" }, known: true });
    assert.deepEqual(parsePath("/azd/settings/storage", "/azd"), {
        route: { view: "settings", section: "storage" },
        known: true,
    });
    assert.deepEqual(parsePath("/app/settings/nothing", "/app"), { route: { view: "overview" }, known: false });
    assert.deepEqual(parsePath("/app/x/y", "/app"), { route: { view: "overview" }, known: false });
    assert.equal(routePath({ view: "settings", section: "instances" }, "/azd"), "/azd/settings/instances");
    assert.deepEqual(parentRoute({ view: "settings", section: "storage" }), { view: "settings" });
    assert.equal(parentRoute({ view: "overview" }), null);
});

test("the device page has a path per tab; both lead back to the list (T-007e)", () => {
    const home = "11111111-1111-4111-8111-111111111111";
    const ieee = "0x00158d0000000004";
    const diagnosis = parsePath(`/azd/devices/${home}/${ieee}`, "/azd");
    assert.deepEqual(diagnosis, { route: { view: "device", instanceId: home, ieee }, known: true });
    const manage = parsePath(`/azd/devices/${home}/${ieee.toUpperCase().replace("0X", "0x")}/manage`, "/azd");
    assert.deepEqual(manage, { route: { view: "device", instanceId: home, ieee, deviceTab: "manage" }, known: true });
    assert.equal(routePath(manage.route, "/azd"), `/azd/devices/${home}/${ieee}/manage`);
    assert.equal(routePath({ ...manage.route, deviceTab: "diagnosis" }, "/azd"), `/azd/devices/${home}/${ieee}`);
    assert.deepEqual(parentRoute(manage.route), { view: "devices", tab: "list" });
    const history = parsePath(`/azd/devices/${home}/${ieee}/history`, "/azd");
    assert.deepEqual(history, { route: { view: "device", instanceId: home, ieee, deviceTab: "history" }, known: true });
    assert.equal(routePath(history.route, "/azd"), `/azd/devices/${home}/${ieee}/history`);
    assert.deepEqual(parentRoute(history.route), { view: "devices", tab: "list" });
    assert.equal(parsePath(`/azd/devices/${home}/${ieee}/other`, "/azd").known, false);
    assert.equal(parsePath(`/azd/devices/${home}/${ieee}/diagnosis`, "/azd").known, false);
});

class FakeHistory implements HistoryLike {
    entries: Array<{ state: unknown; url: string }> = [{ state: null, url: "/app/" }];
    index = 0;
    get state(): unknown {
        return this.entries[this.index]?.state;
    }
    get url(): string {
        return this.entries[this.index]?.url ?? "";
    }
    pushState(state: unknown, _unused: string, url?: string): void {
        this.entries = this.entries.slice(0, this.index + 1);
        this.entries.push({ state, url: url ?? this.url });
        this.index += 1;
    }
    replaceState(state: unknown, _unused: string, url?: string): void {
        this.entries[this.index] = { state, url: url ?? this.url };
    }
    back(): void {
        this.index = Math.max(0, this.index - 1);
    }
}

test("header arrow and browser back reach the same target without growing the history", () => {
    const history = new FakeHistory();
    const nav = new Navigator(
        history,
        () => history.url,
        () => undefined,
    );
    nav.go("/app/settings");
    nav.go("/app/settings/storage");
    assert.equal(history.entries.length, 3);
    nav.up("/app/settings");
    assert.equal(history.url, "/app/settings");
    assert.equal(history.entries.length, 3, "the arrow went back instead of adding an entry");
    // Deep link (cold start): no AZD entry behind, the arrow replaces instead of pushing.
    const cold = new FakeHistory();
    cold.entries = [{ state: null, url: "/app/settings/storage" }];
    const coldNav = new Navigator(
        cold,
        () => cold.url,
        () => undefined,
    );
    coldNav.up("/app/settings");
    assert.equal(cold.url, "/app/settings");
    assert.equal(cold.entries.length, 1);
});

test("a source shares one request between concurrent refreshes and keeps data on errors", async () => {
    let calls = 0;
    let fail = false;
    const source = new Source("status", async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        if (fail) throw Object.assign(new Error("x"), { code: "unavailable" });
        return { value: calls };
    });
    assert.equal(source.state.data, undefined, "no number before the first answer");
    await Promise.all([source.refresh(), source.refresh()]);
    assert.equal(calls, 1);
    assert.deepEqual(source.state.data, { value: 1 });
    fail = true;
    await source.refresh();
    assert.deepEqual(source.state.data, { value: 1 }, "old data stays visible");
    assert.equal(source.state.stale, true);
    assert.ok(source.state.error);
});

class MemoryKv implements KeyValueStore {
    items = new Map<string, string>();
    getItem(key: string): string | null {
        return this.items.get(key) ?? null;
    }
    setItem(key: string, value: string): void {
        this.items.set(key, value);
    }
    removeItem(key: string): void {
        this.items.delete(key);
    }
}

test("a change pushed while a request is on its way is read once more, not lost", async () => {
    // The server answers with the state at the time it received the request.
    let state = "running";
    let calls = 0;
    const source = new Source("map", async () => {
        calls += 1;
        const seen = state;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return seen;
    });
    const first = source.refresh();
    state = "finished"; // the scan ends while the first answer is on its way
    const pushed = [source.refresh(true), source.refresh(true)];
    await Promise.all([first, ...pushed]);
    assert.equal(calls, 2, "one follow-up for both pushes");
    assert.equal(source.state.data, "finished");
    // Without a change in between, a second refresh still shares the request.
    await Promise.all([source.refresh(), source.refresh()]);
    assert.equal(calls, 3);
});

test("data that changed while no view showed it is read again when shown", async () => {
    let calls = 0;
    const source = new Source("list", async () => ++calls);
    const stop = source.onChange(() => {});
    await source.refresh();
    stop();
    // Nothing changed: showing it again costs no request.
    source.onChange(() => {})();
    assert.equal(calls, 1);
    source.expire();
    assert.equal(calls, 1);
    const close = source.onChange(() => {});
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(source.state.data, 2);
    close();
    source.onChange(() => {})();
    assert.equal(calls, 2);
});

test("the last known state is versioned, bounded and shown as outdated", () => {
    const kv = new MemoryKv();
    const status = { version: "x", instances: [], storage: {}, mode: "production", api_version: 1, started: true };
    kv.setItem("k", JSON.stringify({ version: CACHE_VERSION, status: { data: status, at: 5 } }));
    const client = {
        link: "disconnected" as const,
        serverSubscriptions: 0,
        call: () => Promise.reject(Object.assign(new Error(""), { code: "disconnected" })),
        subscribe: () => () => undefined,
        onLink: () => () => undefined,
        close: () => undefined,
    };
    const store = new Store(client, "k", kv);
    store.start();
    try {
        assert.deepEqual(store.status.state.data, status);
        assert.equal(store.status.state.stale, true);
        assert.equal(store.status.state.fetchedAt, 5);
    } finally {
        store.stop();
    }
    kv.setItem("k", JSON.stringify({ version: CACHE_VERSION + 1, status: { data: status, at: 5 } }));
    const other = new Store(client, "k", kv);
    other.start();
    try {
        assert.equal(other.status.state.data, undefined, "another cache version is ignored");
        assert.equal(kv.getItem("k"), null);
    } finally {
        other.stop();
    }
    assert.ok(CACHE_LIMIT <= 512 * 1024);
});

test("a rating update reads the ZeroStack history again only every few minutes", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    const calls: string[] = [];
    let push: ((event: { api_version: number; type: string; data: Record<string, unknown> }) => void) | null = null;
    const client = {
        link: "connected" as const,
        serverSubscriptions: 0,
        call: (command: string) => {
            calls.push(command);
            return Promise.resolve({});
        },
        subscribe: (fn: typeof push) => {
            push = fn;
            return () => undefined;
        },
        onLink: () => () => undefined,
        close: () => undefined,
    };
    const store = new Store(client as never, "k", null);
    store.start();
    try {
        const params = { instance_id: "i", period: "14d" };
        const stops = [
            store.query("zerostack/history", params).onChange(() => undefined),
            store.query("zerostack/devices", { instance_id: "i" }).onChange(() => undefined),
        ];
        const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
        await settle();
        const count = (command: string): number => calls.filter((c) => c === command).length;
        const before = count("zerostack/history");
        const rated = async (): Promise<void> => {
            push?.({ api_version: 1, type: "diagnosis_updated", data: { instance_id: "i" } });
            t.mock.timers.tick(PUSH_BATCH_MS);
            await settle();
        };
        await rated();
        assert.equal(count("zerostack/history"), before, "read just now: not again");
        assert.equal(count("zerostack/devices"), 2, "the live values follow every rating");
        t.mock.timers.tick(HISTORY_REFRESH_MS);
        await rated();
        assert.equal(count("zerostack/history"), before + 1, "older than the limit: read again");
        for (const stop of stops) stop();
    } finally {
        store.stop();
    }
});

function instance(patch: Partial<InstanceStatus> = {}): InstanceStatus {
    return {
        id: "i",
        name: "n",
        base_topic: "zigbee2mqtt",
        transport: "production",
        connection: { connected: true, since: 1, problem: null, message: null },
        devices: 0,
        ingest: {
            batches_accepted: 0,
            batches_duplicate: 0,
            batches_retained_ignored: 0,
            batches_rejected: 0,
            batches_lost: 0,
            batches_late: 0,
            batches_bad_time: 0,
            collector_dropped_events: 0,
            events_accepted: 0,
            events_invalid: 0,
            events_unknown_type: 0,
            events_bad_time: 0,
            events_unresolved_device: 0,
            events_late_address: 0,
            observations_created: 0,
            internal_errors: 0,
            last_batch_at: null,
            last_rejection: null,
        },
        capabilities: [],
        ...patch,
    };
}

test("states name observed facts only; without an observation they are unknown", () => {
    assert.equal(mqttFact(instance()).tone, "ok");
    assert.equal(mqttFact(instance({ connection: null })).tone, "unknown");
    const down = mqttFact(
        instance({ connection: { connected: false, since: null, problem: "auth_failed", message: null } }),
    );
    assert.deepEqual([down.tone, down.key], ["bad", "infra.mqtt.problem.auth_failed"]);
    // A replay has no broker: never "connected" although its transport reports so.
    const replay = mqttFact(instance({ transport: "replay" }));
    assert.deepEqual([replay.tone, replay.key], ["unknown", "infra.mqtt.replay"]);
    assert.equal(collectorFact(instance()).tone, "unknown", "no batch: not 'active'");
    // The core judges activity; the frontend only maps its verdict.
    assert.equal(collectorFact(instance({ collector: { state: "active", active_window_s: 300 } })).tone, "ok");
    assert.equal(collectorFact(instance({ collector: { state: "quiet", active_window_s: 300 } })).tone, "warn");
    const withBatch = { ...instance().ingest, last_batch_at: 5 };
    assert.equal(collectorFact(instance({ ingest: withBatch })).tone, "unknown", "no verdict: unknown");
    assert.equal(collectorMissing(instance()), true);
    assert.equal(collectorMissing(instance({ connection: null })), false);
    assert.equal(storageFact(undefined).tone, "unknown");
    const bridge = (state: "online" | "offline" | null) => instance({ bridge: { received: true, state } as never });
    assert.equal(z2mFact(bridge("online"), "connected").tone, "ok");
    assert.equal(z2mFact(bridge("offline"), "connected").tone, "bad");
    // Lost UI link: "connecting", never "offline".
    assert.equal(z2mFact(bridge("offline"), "disconnected").key, "infra.z2m.connecting");
    assert.equal(z2mFact(instance(), "connected").key, "infra.z2m.unknown");
    assert.equal(z2mFact(bridge(null), "connected").tone, "unknown");
    assert.equal(storageFact({ backend: "sqlite", ready: false }).key, "infra.storage.opening");
    assert.equal(storageFact({ backend: "sqlite", ready: true, state: "open" }).tone, "ok");
    assert.equal(storageFact({ backend: "memory", ready: true, failure: "disk full" }).tone, "bad");
});

test("ZHA: running, stopped, starting and partly readable are different states", () => {
    const zha = (extra: object) =>
        instance({
            backend: "zha",
            connection: null,
            zha: {
                online: true,
                extended: true,
                version: "2.5.2",
                version_tested: true,
                radio: "znp",
                missing: [],
                snapshot_at: 1,
                ...extra,
            },
        });
    assert.equal(zhaFact(zha({}), "connected").tone, "ok");
    assert.equal(zhaFact(zha({ online: false }), "connected").tone, "bad");
    assert.equal(zhaFact(zha({ online: null }), "connected").tone, "unknown");
    assert.equal(zhaFact(zha({ missing: ["routes"] }), "connected").tone, "warn");
    // A version that was not checked is no fault by itself; a lost link says nothing on ZHA.
    assert.equal(zhaFact(zha({ version_tested: false }), "connected").tone, "ok");
    assert.equal(zhaFact(zha({ online: false }), "disconnected").key, "infra.zha.connecting");
    assert.equal(collectorMissing(zha({})), false);
});

test("texts for ZHA exchange the product name in the text, never in a value", () => {
    const own = new Translator("en", {
        plain: "Reported by Zigbee2MQTT: {name}",
        special: "Zigbee2MQTT needs MQTT",
        "special@zha": "ZHA needs nothing",
    });
    const zha = own.forZha();
    assert.equal(zha.t("plain", { name: "Zigbee2MQTT lamp" }), "Reported by ZHA: Zigbee2MQTT lamp");
    assert.equal(zha.t("special"), "ZHA needs nothing");
    assert.equal(zha.forZha(), zha);
    assert.equal(own.t("plain", { name: "x" }), "Reported by Zigbee2MQTT: x");
    assert.equal(own.t("special"), "Zigbee2MQTT needs MQTT");
});

test("texts fill placeholders and keep unknown keys visible", () => {
    const t = new Translator("de", { a: "Hallo {name}", "format.value_unit": "{value} {unit}", "unit.days": "Tage" });
    assert.equal(t.t("a", { name: "AZD" }), "Hallo AZD");
    assert.equal(t.t("missing"), "missing");
    assert.equal(t.withUnit(14, "unit.days"), "14 Tage");
});

test("a failed HA event subscription is not counted and is tried again (review N2)", async () => {
    const { HaClient } = await import("../../src/api/ha-client.ts");
    let attempts = 0;
    const listeners = new Map<string, () => void>();
    const connection = {
        connected: true,
        sendMessagePromise: async () => ({}) as never,
        subscribeMessage: async () => {
            attempts += 1;
            if (attempts === 1) throw new Error("not loaded");
            return async () => undefined;
        },
        addEventListener: (event: string, listener: () => void) => listeners.set(event, listener),
        removeEventListener: () => undefined,
    };
    const client = new HaClient(connection);
    client.subscribe(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(client.serverSubscriptions, 0, "a failed subscription is not counted");
    listeners.get("ready")?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(attempts, 2);
    assert.equal(client.serverSubscriptions, 1);
    client.close();
    assert.equal(client.serverSubscriptions, 0);
});

test("tasks paths (T-010a): running, history, unknown tab", () => {
    assert.deepEqual(parsePath("/azd/tasks", "/azd"), { route: { view: "tasks", tasksTab: "running" }, known: true });
    assert.deepEqual(parsePath("/azd/tasks/history", "/azd"), {
        route: { view: "tasks", tasksTab: "history" },
        known: true,
    });
    assert.equal(parsePath("/azd/tasks/other", "/azd").known, false);
    assert.equal(routePath({ view: "tasks", tasksTab: "history" }, "/app"), "/app/tasks/history");
    assert.equal(routePath({ view: "tasks", tasksTab: "running" }, "/app"), "/app/tasks");
});

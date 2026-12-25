// SVG drawing of the network map: nodes, connections, labels, zoom, pan, pinch
// and dragging. Start positions come from the core; a force layout (map-force.ts)
// lets the net settle after opening and swing along while a node is dragged. Kept rest
// states do not move when the map opens again; live data never resets zoom, pan
// or positions. Used by the page "Netzwerkkarte" and the Lovelace card.

import { css, html, LitElement, nothing, type PropertyValues, svg, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import type { MapEdge, MapNode } from "../api/network-map-types.ts";
import {
    ForceLayout,
    type ForceLinkInput,
    type ForceNodeInput,
    forceLinks,
    LARGE_NET,
    neighbourhood,
} from "../views/map-force.ts";
import { centreOn, fitTransform, labelText, type Transform, visibleLabels, zoomAt } from "../views/map-model.ts";
import { treePositions } from "../views/map-tree.ts";

/** Below this width the map shows a section around the selection. */
const NARROW_PX = 600;
/**
 * Simulation steps per frame and their time budget: a small net swings visibly for
 * about a second; a large one takes more steps per frame to settle within 3 s.
 */
const TICKS_PER_FRAME = 4;
const FRAME_BUDGET_MS = 14;
/** Computation per frame while a large net settles without drawing. */
const QUIET_BUDGET_MS = 40;
/** Length of a frame the step counts are made for; slower frames run more steps. */
const FRAME_MS = 1000 / 60;
/** Links around a dragged node whose nodes swing along. */
const DRAG_HOPS = 2;
/** Temperature while a node is held, after a drag and when a filter changes. */
const DRAG_ALPHA = 0.3;
const FILTER_ALPHA = 0.5;
/** Temperature of a map arranged from scratch: the tree is nearly right already. */
const TREE_ALPHA = 0.3;

/** Position of a node at rest, sent to the core to keep it (``layout-settle``). */
export interface RestPosition {
    ieee: string;
    x: number;
    y: number;
}

interface Drag {
    pointer: number;
    ieee: string | null;
    startX: number;
    startY: number;
    /** Transform at the start (panning) and node position (dragging). */
    panX: number;
    panY: number;
    nodeX: number;
    nodeY: number;
    moved: boolean;
}

export class AzdMapCanvas extends LitElement {
    static override properties = {
        nodes: { attribute: false },
        edges: { attribute: false },
        selected: { attribute: false },
        highlight: { attribute: false },
        dimmed: { attribute: false },
        excluded: { attribute: false },
        hits: { attribute: false },
        badges: { attribute: false },
        movable: { type: Boolean },
        label: { type: String },
        describeNode: { attribute: false },
        describeEdge: { attribute: false },
        transform: { state: true },
    };
    nodes: MapNode[] = [];
    edges: MapEdge[] = [];
    selected: string | null = null;
    /** Ids of highlighted connections (path of the selection). */
    highlight: ReadonlySet<string> = new Set();
    /** Nodes dimmed by the search (``null``: none). */
    dimmed: ReadonlySet<string> | null = null;
    /** Nodes left out by a filter: not drawn, without their links, not in the layout. */
    excluded: ReadonlySet<string> | null = null;
    hits: ReadonlySet<string> = new Set();
    /** Warning symbols from the diagnosis (``warning`` or ``critical``). */
    badges: ReadonlyMap<string, "warning" | "critical"> = new Map();
    /** Nodes can be dragged (write permission); a drop pins the node. */
    movable = false;
    label = "";
    /** Accessible name and tooltip of a node (name, role, state; from the page's texts). */
    describeNode: (node: MapNode) => string = (node) => node.name ?? node.ieee;
    /** Tooltip of a connection (LQI per side, source, age). */
    describeEdge: ((edge: MapEdge) => string) | null = null;
    /** Node with tabindex 0 (roving focus: arrow keys move, Enter selects). */
    private focusId: string | null = null;
    transform: Transform = { k: 1, x: 0, y: 0 };

    private width = 0;
    private height = 0;
    private fitted = false;
    private observer: ResizeObserver | null = null;
    private readonly pointers = new Map<number, { x: number; y: number }>();
    private drag: Drag | null = null;
    private pinch: { distance: number; k: number } | null = null;
    /** Drawn position of the held node per layout (main, filtered view) at the start. */
    private heldFrom = new Map<ForceLayout, { x: number; y: number }>();
    /** Force layout of all nodes; its rest state is what the core keeps. */
    private main: ForceLayout | null = null;
    /** Layout of the visible nodes while a filter hides some (not kept). */
    private view: ForceLayout | null = null;
    private links: ForceLinkInput[] = [];
    /** Links between routers beside their main paths (``a|b``), drawn fainter. */
    private sideLinks: ReadonlySet<string> = new Set();
    /** Core value of each node the layout started from (``x,y,pinned,settled,zone``). */
    private readonly consumed = new Map<string, string>();
    /** Nodes that moved freely since the last rest (sent with ``layout-settle``). */
    private readonly restless = new Set<string>();
    /** Node held by the pointer. */
    private held: string | null = null;
    /** Dropped nodes whose pin the core has not confirmed yet (they stay fixed). */
    private readonly dropped = new Set<string>();
    private frame: number | null = null;
    /** Pending slice of a quiet run (``setTimeout``; ``frame`` is the animation frame). */
    private timer: ReturnType<typeof setTimeout> | null = null;
    /** Transform drawn while the view follows the settling net (not yet in ``transform``). */
    private painted: Transform | null = null;
    /** The held node was fixed before the drag (restored when the drag is cancelled). */
    private heldWasFixed = false;
    /** Links of the filtered view. */
    private viewLinks: ForceLinkInput[] = [];
    /** Content of ``excluded`` the view was built for (a new set with the same ids is no change). */
    private excludedKey = "";
    /** Time of the previous frame (a throttled browser gets more steps per frame). */
    private lastStep = 0;
    /** The view follows the settling net until the user zooms or pans. */
    private autoFit = false;

    static override styles = css`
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
    `;

    override connectedCallback(): void {
        super.connectedCallback();
        this.observer = new ResizeObserver(() => this.measure());
        this.observer.observe(this);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this.observer?.disconnect();
        this.observer = null;
        this.pointers.clear();
        this.drag = null;
        if (this.held) this.release(true);
        this.stopLoop();
    }

    /** Size changed: the first real size fits the map; a 0x0 box waits. */
    private measure(): void {
        const rect = this.getBoundingClientRect();
        this.width = rect.width;
        this.height = rect.height;
        if (!this.fitted && this.width > 0 && this.height > 0 && this.nodes.length > 0) this.autoFitNow();
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has("nodes") || changed.has("edges")) this.syncMain();
        // The page builds a new set on every render: only other ids are a new filter.
        const key = this.excluded?.size ? [...this.excluded].sort().join(",") : "";
        const filterChanged = key !== this.excludedKey;
        this.excludedKey = key;
        if (filterChanged || changed.has("nodes") || changed.has("edges")) this.syncView(filterChanged);
    }

    protected override updated(changed: PropertyValues<this>): void {
        if (changed.has("nodes") && !this.fitted && this.width > 0 && this.height > 0 && this.nodes.length > 0)
            this.autoFitNow();
        // Lit only writes values that differ from its own last ones; positions drawn
        // directly in between (paint) are brought back in line here.
        if (changed.has("excluded") || changed.has("nodes") || changed.has("edges")) this.paint(null);
        if (this.main?.running || this.view?.running) this.startLoop();
    }

    /** True while the net is still moving (tests wait for the rest). */
    get settling(): boolean {
        return !!(this.main?.running || this.view?.running);
    }

    // -- force layout ----------------------------------------------------------

    /**
     * New data from the core: keep what is unchanged where it is, take over kept
     * positions and let new or freshly computed ones settle. Kept rest states, pinned
     * nodes and the offline zone stay fixed, so opening the map again moves nothing and a
     * new device moves only itself.
     */
    private syncMain(): void {
        const prev = this.main;
        this.links = forceLinks(this.nodes, this.edges);
        this.sideLinks = new Set(this.links.filter((l) => l.side).map((l) => `${l.a}|${l.b}`));
        const ids = new Set(this.nodes.map((n) => n.ieee));
        for (const id of [...this.consumed.keys()]) if (!ids.has(id)) this.consumed.delete(id);
        const input: ForceNodeInput[] = [];
        let free = false;
        /** Nodes with new start values from the core (new device, "Neu anordnen"). */
        let fresh = false;
        /** Nodes that already have their place, beside those placed by hand. */
        let kept = false;
        for (const n of this.nodes) {
            const signature = `${n.x},${n.y},${n.pinned},${n.settled},${n.zone}`;
            const same = this.consumed.get(n.ieee) === signature && !!prev?.has(n.ieee);
            this.consumed.set(n.ieee, signature);
            const position = (same && prev?.position(n.ieee)) || { x: n.x, y: n.y };
            if (n.pinned) this.dropped.delete(n.ieee);
            else kept ||= (same || n.settled) && n.zone === "map";
            let fixed: boolean;
            if (n.ieee === this.held || this.dropped.has(n.ieee)) fixed = true;
            else if (n.pinned || n.zone !== "map") fixed = true;
            else if (same) fixed = !(prev?.running && !prev.isFixed(n.ieee));
            else fixed = n.settled;
            if (!fixed) {
                free = true;
                fresh ||= !same;
                this.restless.add(n.ieee);
            }
            input.push({ id: n.ieee, role: n.role, x: position.x, y: position.y, fixed });
        }
        // Arranged from scratch: the routers start as the tree of their main paths.
        const root = input.find((n) => n.role === "coordinator");
        const scratch = fresh && !kept && root !== undefined;
        if (scratch) {
            const spots = treePositions(this.nodes, this.edges, { x: root.x, y: root.y });
            for (const n of input) {
                const spot = spots.get(n.id);
                if (spot && !n.fixed) [n.x, n.y] = [spot.x, spot.y];
            }
        }
        const layout = new ForceLayout(input, this.links, this.centre());
        if (free) {
            // New start values settle freely (unfolding); otherwise the running net goes
            // on with its temperature, so live data do not heat it up again.
            if (scratch) layout.start(TREE_ALPHA);
            else if (fresh || !prev?.running) layout.start(1);
            else layout.continueFrom(prev);
            if (this.held) layout.alphaTarget = DRAG_ALPHA;
        }
        this.main = layout;
    }

    /** Layout of the visible nodes while a filter is set; ``changed``: the filter changed. */
    private syncView(changed: boolean): void {
        const hidden = this.excluded;
        if (!hidden || hidden.size === 0) {
            this.view = null;
            return;
        }
        const main = this.main;
        if (!main) return;
        const prev = this.view;
        const visible = this.nodes.filter((n) => !hidden.has(n.ieee));
        const held = (n: MapNode) => n.ieee === this.held || this.dropped.has(n.ieee) || n.pinned || n.zone !== "map";
        if (!changed && prev && prev.size === visible.length && visible.every((n) => prev.has(n.ieee))) {
            // Same nodes: keep the view, take over new pins only.
            for (const n of visible) if (held(n) && !prev.isFixed(n.ieee)) prev.setFixed(n.ieee, true);
            return;
        }
        const input = visible.map((n) => {
            const p = (!changed && prev?.position(n.ieee)) || main.position(n.ieee) || { x: n.x, y: n.y };
            return { id: n.ieee, role: n.role, x: p.x, y: p.y, fixed: held(n) };
        });
        const ids = new Set(visible.map((n) => n.ieee));
        this.viewLinks = this.links.filter((l) => ids.has(l.a) && ids.has(l.b));
        this.view = new ForceLayout(input, this.viewLinks, this.centre());
        // The visible nodes close up without the hidden ones; nothing of this is kept.
        if (changed || !prev?.running) this.view.start(FILTER_ALPHA);
        else this.view.continueFrom(prev);
    }

    private centre(): { x: number; y: number } | undefined {
        const c = this.nodes.find((n) => n.role === "coordinator");
        return c ? (this.main?.position(c.ieee) ?? { x: c.x, y: c.y }) : undefined;
    }

    private reducedMotion(): boolean {
        return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    }

    private startLoop(): void {
        if (this.frame !== null || this.timer !== null || !this.isConnected) return;
        this.toggleAttribute("data-settling", true);
        this.frame = requestAnimationFrame(() => this.step());
    }

    private stopLoop(): void {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        if (this.timer !== null) clearTimeout(this.timer);
        this.frame = null;
        this.timer = null;
        this.toggleAttribute("data-settling", false);
    }

    /** One frame: a few simulation steps, then draw; stops at rest (no CPU when idle). */
    private step(): void {
        this.frame = null;
        this.timer = null;
        const now = performance.now();
        const late = this.lastStep ? Math.min(6, Math.max(1, (now - this.lastStep) / FRAME_MS)) : 1;
        this.lastStep = now;
        const quiet = this.runLayouts(late);
        if (this.main && !this.main.running && this.restless.size) this.rest();
        const moving = !!(this.main?.running || this.view?.running);
        const t = this.autoFit ? (this.fitTarget(false) ?? this.transform) : this.transform;
        // While moving, positions go straight into the drawing (no template run for
        // 1,500 nodes per frame); at rest the template draws once with the labels.
        if (!(moving && quiet)) this.paint(t);
        if (moving) {
            // Without drawing, the next slice need not wait for a frame (which a busy
            // browser may hold back); a short pause keeps the page responsive.
            if (quiet) this.timer = setTimeout(() => this.step(), 0);
            else this.frame = requestAnimationFrame(() => this.step());
            return;
        }
        this.settled(t);
    }

    /** Simulation steps of this frame for both layouts; true when drawing waits for the rest state. */
    private runLayouts(late: number): boolean {
        const reduced = this.reducedMotion();
        let quiet = false;
        for (const layout of [this.main, this.view]) {
            if (!layout?.running) continue;
            if (reduced && layout.alphaTarget > 0) continue; // held node: only it follows the pointer
            // A large net settles without drawing every step: redrawing 1,500 nodes per
            // frame costs some browsers far more than the computation (criterion 4).
            // Reduced motion draws nothing until the rest state either.
            const large = (reduced || layout.size > LARGE_NET) && layout.alphaTarget === 0;
            quiet ||= large;
            const started = performance.now();
            // Never blocks the page longer than 50 ms per frame (the limit is 100 ms).
            const budget = large ? QUIET_BUDGET_MS : Math.min(50, FRAME_BUDGET_MS * late);
            const most = large ? Number.POSITIVE_INFINITY : Math.ceil(TICKS_PER_FRAME * late);
            let ticks = 0;
            do {
                layout.tick();
                ticks += 1;
            } while (layout.running && ticks < most && performance.now() - started < budget);
        }
        return quiet;
    }

    /** At rest: keep the view, draw once with the labels. */
    private settled(t: Transform): void {
        if (t !== this.transform) this.transform = t;
        this.painted = null;
        // Only the first settling (or one asked for, "Neu anordnen") moves the view;
        // later live data leave zoom and section alone.
        this.autoFit = false;
        this.lastStep = 0;
        this.requestUpdate();
        this.toggleAttribute("data-settling", false);
    }

    /** Move the drawn nodes, links and labels to the current positions. */
    private paint(t: Transform | null): void {
        const root = this.renderRoot;
        const viewport = root.querySelector("g.viewport");
        if (!viewport) return;
        if (t) {
            viewport.setAttribute("transform", `translate(${t.x} ${t.y}) scale(${t.k})`);
            this.painted = t === this.transform ? null : t;
        }
        const at = (ieee: string | null) => (ieee ? (this.active()?.position(ieee) ?? null) : null);
        // Only what changed is written: while dragging, most nodes stand still.
        const put = (el: Element, name: string, value: string) => {
            if (el.getAttribute(name) !== value) el.setAttribute(name, value);
        };
        for (const g of root.querySelectorAll<SVGGElement>("g.node")) {
            const p = at(g.dataset.ieee ?? null);
            if (p) put(g, "transform", `translate(${p.x} ${p.y})`);
        }
        for (const line of root.querySelectorAll<SVGLineElement>("line[data-a]")) {
            const a = at(line.getAttribute("data-a"));
            const b = at(line.getAttribute("data-b"));
            if (!a || !b) continue;
            put(line, "x1", String(a.x));
            put(line, "y1", String(a.y));
            put(line, "x2", String(b.x));
            put(line, "y2", String(b.y));
        }
        const k = t ?? this.painted ?? this.transform;
        for (const text of root.querySelectorAll<SVGTextElement>("g.labels text")) {
            const p = at(text.getAttribute("data-ieee"));
            if (!p) continue;
            put(text, "x", String(p.x * k.k + k.x));
            put(text, "y", String(p.y * k.k + k.y + 24));
        }
    }

    /** The net came to rest: round, remember and hand the new positions to the page. */
    private rest(): void {
        const main = this.main;
        if (!main) return;
        const positions: RestPosition[] = [];
        for (const ieee of [...this.restless].sort()) {
            const p = main.position(ieee);
            if (!p || main.isFixed(ieee)) continue;
            const x = Math.round(p.x * 10) / 10;
            const y = Math.round(p.y * 10) / 10;
            main.place(ieee, x, y);
            main.setFixed(ieee, true);
            positions.push({ ieee, x, y });
        }
        this.restless.clear();
        if (positions.length) this.emit("layout-settle", { positions });
    }

    /** Layout the drawing uses (the filtered one while a filter is set). */
    private active(): ForceLayout | null {
        return this.view ?? this.main;
    }

    /** Nodes that are drawn (without those a filter hides). */
    private shown(): MapNode[] {
        const hidden = this.excluded;
        return hidden?.size ? this.nodes.filter((n) => !hidden.has(n.ieee)) : this.nodes;
    }

    private autoFitNow(): void {
        this.fitNow(false);
        this.autoFit = true;
    }

    /** Follow the next settling with the view (after "Neu anordnen"). */
    follow(): void {
        this.autoFitNow();
    }

    /** The user takes over the view: keep what is drawn now and stop following. */
    private takeOver(): void {
        if (this.painted) this.transform = this.painted;
        this.painted = null;
        this.autoFit = false;
    }

    /** Show all nodes ("Einpassen"); narrow screens show a section. */
    fit(all = false): void {
        this.takeOver();
        this.fitNow(all);
    }

    private fitNow(all: boolean): void {
        const t = this.fitTarget(all);
        if (!t) return;
        this.fitted = true;
        this.transform = t;
    }

    /** Transform that shows the drawn nodes (``null`` without a size yet). */
    private fitTarget(all: boolean): Transform | null {
        if (this.width <= 0 || this.height <= 0) return null;
        const nodes = this.shown();
        if (!all && this.width < NARROW_PX) {
            const centre = nodes.find((n) => n.ieee === this.selected) ?? nodes.find((n) => n.role === "coordinator");
            if (centre) return centreOn(this.pos(centre), this.width, this.height);
        }
        return fitTransform(
            nodes.map((n) => this.pos(n)),
            this.width,
            this.height,
            40,
            Math.min(90, this.width / 6),
        );
    }

    /** Bring a node into view without changing the zoom. */
    reveal(ieee: string): void {
        const node = this.nodes.find((n) => n.ieee === ieee);
        if (!node || this.width <= 0) return;
        this.takeOver();
        const p = this.pos(node);
        const sx = p.x * this.transform.k + this.transform.x;
        const sy = p.y * this.transform.k + this.transform.y;
        if (sx > 40 && sx < this.width - 40 && sy > 40 && sy < this.height - 40) return;
        this.transform = centreOn(p, this.width, this.height, this.transform.k);
    }

    zoom(factor: number): void {
        this.takeOver();
        this.transform = zoomAt(this.transform, factor, this.width / 2, this.height / 2);
    }

    private pos(node: MapNode): { x: number; y: number } {
        return this.active()?.position(node.ieee) ?? this.main?.position(node.ieee) ?? { x: node.x, y: node.y };
    }

    private local(event: PointerEvent | WheelEvent): { x: number; y: number } {
        const rect = this.getBoundingClientRect();
        return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    // -- pointer handling (mouse, pen, touch) -------------------------------------------

    private onPointerDown(event: PointerEvent): void {
        // Events without a valid pointer id (synthetic, some old browsers) are ignored.
        if (typeof event.pointerId !== "number" || !Number.isFinite(event.pointerId)) return;
        if (event.button !== undefined && event.button > 0) return;
        const point = this.local(event);
        this.pointers.set(event.pointerId, point);
        this.takeOver(); // pan and drag start from what is drawn now
        try {
            (event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
        } catch {
            // Capture is a convenience; without it moves outside the map are lost.
        }
        if (this.pointers.size === 2) {
            const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
            this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: this.transform.k };
            // A pinch ends a drag without a drop: the node goes back.
            if (this.held) this.release(true);
            this.drag = null;
            return;
        }
        const target = (event.target as Element | null)?.closest?.("g.node") as SVGGElement | null;
        const ieee = target?.dataset.ieee ?? null;
        const node = ieee ? this.nodes.find((n) => n.ieee === ieee) : undefined;
        const origin = node ? this.pos(node) : { x: 0, y: 0 };
        this.drag = {
            pointer: event.pointerId,
            ieee,
            startX: point.x,
            startY: point.y,
            panX: this.transform.x,
            panY: this.transform.y,
            nodeX: origin.x,
            nodeY: origin.y,
            moved: false,
        };
    }

    private onPointerMove(event: PointerEvent): void {
        if (!this.pointers.has(event.pointerId)) return;
        const point = this.local(event);
        this.pointers.set(event.pointerId, point);
        if (this.pinch && this.pointers.size >= 2) {
            const [a, b] = [...this.pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
            const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1;
            const factor = (this.pinch.k * (distance / this.pinch.distance)) / this.transform.k;
            this.transform = zoomAt(this.transform, factor, (a.x + b.x) / 2, (a.y + b.y) / 2);
            return;
        }
        const drag = this.drag;
        if (!drag || drag.pointer !== event.pointerId) return;
        const dx = point.x - drag.startX;
        const dy = point.y - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        if (!drag.moved && drag.ieee && this.movable) this.hold(drag.ieee);
        drag.moved = true;
        if (drag.ieee && this.movable) {
            const x = Math.round((drag.nodeX + dx / this.transform.k) * 10) / 10;
            const y = Math.round((drag.nodeY + dy / this.transform.k) * 10) / 10;
            this.main?.place(drag.ieee, x, y);
            this.view?.place(drag.ieee, x, y);
            if (this.frame === null) this.requestUpdate(); // the running loop draws it
        } else {
            drag.ieee = null; // a node that cannot be moved pans the map
            this.transform = { ...this.transform, x: drag.panX + dx, y: drag.panY + dy };
        }
    }

    /** A drag starts: the node follows the pointer, its neighbours swing along. */
    private hold(ieee: string): void {
        this.held = ieee;
        // Where it was drawn in each layout: a cancelled drag returns there, not to the
        // last stored position (the rest state may not be stored yet).
        this.heldFrom.clear();
        for (const layout of [this.main, this.view]) {
            const p = layout?.has(ieee) ? layout.position(ieee) : undefined;
            if (layout && p) this.heldFrom.set(layout, { x: p.x, y: p.y });
        }
        this.heldWasFixed = this.active()?.isFixed(ieee) ?? true;
        this.main?.setFixed(ieee, true);
        this.view?.setFixed(ieee, true);
        // With a filter only the visible net moves along, and nothing of it is kept.
        const layout = this.view ?? this.main;
        if (!layout) return;
        const pinned = new Set(this.nodes.filter((n) => n.pinned || n.zone !== "map").map((n) => n.ieee));
        for (const id of this.dropped) pinned.add(id);
        for (const id of neighbourhood(this.view ? this.viewLinks : this.links, ieee, DRAG_HOPS)) {
            if (id === ieee || pinned.has(id) || !layout.has(id)) continue;
            layout.setFixed(id, false);
            if (layout === this.main) this.restless.add(id);
        }
        layout.alphaTarget = DRAG_ALPHA;
        layout.start(DRAG_ALPHA);
        this.startLoop();
    }

    /** The pointer lets go: the net settles (``back``: the node returns to its start). */
    private release(back: boolean): void {
        const ieee = this.held;
        this.held = null;
        for (const layout of [this.main, this.view]) {
            if (!layout) continue;
            layout.alphaTarget = 0;
            if (back && ieee && layout.has(ieee)) {
                const node = this.nodes.find((n) => n.ieee === ieee);
                const to = this.heldFrom.get(layout) ?? node;
                if (to) layout.place(ieee, to.x, to.y);
                if (!this.heldWasFixed && !this.dropped.has(ieee)) layout.setFixed(ieee, false);
            }
        }
        this.heldFrom.clear();
        if (this.main?.running || this.view?.running) this.startLoop();
    }

    private onPointerUp(event: PointerEvent): void {
        if (!this.pointers.delete(event.pointerId)) return;
        if (this.pointers.size < 2) this.pinch = null;
        const drag = this.drag;
        if (!drag || drag.pointer !== event.pointerId) return;
        this.drag = null;
        if (!drag.moved) {
            this.emit("node-select", { ieee: drag.ieee });
            return;
        }
        if (drag.ieee && this.held === drag.ieee) {
            const p = this.main?.position(drag.ieee);
            this.release(false);
            // A drop pins the node; it stays fixed in the layout.
            this.dropped.add(drag.ieee);
            if (p) this.emit("node-move", { ieee: drag.ieee, x: p.x, y: p.y });
        } else if (this.held) this.release(true);
    }

    /** A cancelled gesture neither selects nor moves; a dragged node goes back. */
    private onPointerCancel(event: PointerEvent): void {
        this.pointers.delete(event.pointerId);
        if (this.pointers.size < 2) this.pinch = null;
        const drag = this.drag;
        if (!drag || drag.pointer !== event.pointerId) return;
        this.drag = null;
        if (drag.ieee && this.held === drag.ieee) this.release(true);
    }

    /** The move of a node was not stored: it goes back to the core's position. */
    revert(ieee: string): void {
        this.dropped.delete(ieee);
        const node = this.nodes.find((n) => n.ieee === ieee);
        if (!node) return;
        for (const layout of [this.main, this.view]) {
            if (!layout?.has(ieee)) continue;
            layout.place(ieee, node.x, node.y);
            if (!node.pinned && !node.settled) layout.setFixed(ieee, false);
            layout.start(DRAG_ALPHA);
        }
        this.requestUpdate();
        this.startLoop();
    }

    /** Keyboard: arrows move the focus between nodes, Enter or Space selects. */
    private onKeyDown(event: KeyboardEvent): void {
        const target = (event.target as Element | null)?.closest?.("g.node");
        const ieee = target?.getAttribute("data-ieee");
        if (!ieee) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.emit("node-select", { ieee });
            return;
        }
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        const nodes = this.shown();
        if (!step || nodes.length === 0) return;
        event.preventDefault();
        const index = nodes.findIndex((n) => n.ieee === ieee);
        const next = nodes[(index + step + nodes.length) % nodes.length];
        if (!next) return;
        this.focusId = next.ieee;
        this.reveal(next.ieee);
        this.requestUpdate();
        void this.updateComplete.then(() => {
            (this.renderRoot.querySelector(`g.node[data-ieee="${next.ieee}"]`) as SVGGElement | null)?.focus();
        });
    }

    private onWheel(event: WheelEvent): void {
        event.preventDefault();
        this.takeOver();
        const point = this.local(event);
        const factor = Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.05 : 0.0015));
        this.transform = zoomAt(this.transform, factor, point.x, point.y);
    }

    private emit(name: string, detail: unknown): void {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }

    // -- drawing -----------------------------------------------------------------------

    private shape(node: MapNode): TemplateResult {
        if (node.role === "coordinator")
            return svg`<rect class="shape" x="-12" y="-12" width="24" height="24" rx="4"></rect>`;
        if (node.role === "router") return svg`<circle class="shape" r="9.5"></circle>`;
        if (node.role === "end_device")
            return svg`<rect class="shape" x="-5.5" y="-5.5" width="11" height="11" transform="rotate(45)"></rect>`;
        return svg`<polygon class="shape" points="0,-8 7,6 -7,6"></polygon>`;
    }

    private edgeClass(e: MapEdge): string {
        const parts = ["edge", e.kind];
        if (e.kind === "possible" || e.kind === "observed") {
            if (!e.measured && e.kind === "possible") parts.push("unmeasured");
            else if (e.weak) parts.push("weak");
            else if (e.level) parts.push(e.level);
        }
        if (this.sideLinks.has(`${e.a}|${e.b}`)) parts.push("side");
        if (e.faded) parts.push("faded");
        if (this.highlight.has(e.id)) parts.push("hl");
        else if (this.dimmed && (this.dimmed.has(e.a) || this.dimmed.has(e.b))) parts.push("dim");
        return parts.join(" ");
    }

    private renderEdge(
        e: MapEdge,
        byId: ReadonlyMap<string, { x: number; y: number }>,
    ): TemplateResult | typeof nothing {
        const a = byId.get(e.a);
        const b = byId.get(e.b);
        if (!a || !b) return nothing;
        const title = this.describeEdge?.(e);
        return svg`<line class=${this.edgeClass(e)} data-id=${e.id} data-a=${e.a} data-b=${e.b} data-kind=${e.kind} x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y}>${title ? svg`<title>${title}</title>` : nothing}</line>`;
    }

    private nodeClass(n: MapNode): string {
        return [
            "node",
            n.role,
            n.availability === "offline" ? "offline" : "",
            n.unattached ? "unattached" : "",
            n.faded ? "faded" : "",
            n.ieee === this.selected ? "selected" : "",
            this.hits.has(n.ieee) ? "hit" : "",
            this.dimmed?.has(n.ieee) && n.ieee !== this.selected ? "dim" : "",
        ]
            .filter(Boolean)
            .join(" ");
    }

    /** Mark of the rating: a dot for critical, a triangle for a warning. */
    private badge(ieee: string): TemplateResult | typeof nothing {
        const badge = this.badges.get(ieee);
        if (badge === "critical") return svg`<circle class="badge critical" cx="9" cy="-9" r="5"></circle>`;
        if (badge === "warning") return svg`<polygon class="badge warning" points="9,-15 15,-4 3,-4"></polygon>`;
        return nothing;
    }

    private renderNode(n: MapNode, p: { x: number; y: number }, focusId: string | undefined): TemplateResult {
        const text = this.describeNode(n);
        return svg`<g class=${this.nodeClass(n)} data-ieee=${n.ieee} data-role=${n.role} transform=${`translate(${p.x} ${p.y})`}
            role="button" aria-label=${text} aria-pressed=${n.ieee === this.selected ? "true" : "false"}
            tabindex=${n.ieee === focusId ? "0" : "-1"}>
            <title>${text}</title>
            ${this.hits.has(n.ieee) ? svg`<circle class="ring" r="16"></circle>` : nothing}
            ${this.shape(n)}
            ${this.badge(n.ieee)}
            ${n.pinned ? svg`<circle class="pin" cx="-9" cy="-9" r="2.5"></circle>` : nothing}
        </g>`;
    }

    override render(): TemplateResult {
        // While the view follows the settling net, the drawn transform is the current one.
        const t = this.painted ?? this.transform;
        const nodes = this.shown();
        // Positions once per frame; links of hidden nodes are left out with them.
        const byId = new Map(nodes.map((n) => [n.ieee, this.pos(n)]));
        const edges = nodes === this.nodes ? this.edges : this.edges.filter((e) => byId.has(e.a) && byId.has(e.b));
        const labels = visibleLabels(
            nodes.map((n) => ({ ...n, ...(byId.get(n.ieee) as { x: number; y: number }) })),
            t,
            this.selected,
            this.hits,
        );
        const focusId =
            nodes.find((n) => n.ieee === (this.focusId ?? this.selected))?.ieee ??
            nodes.find((n) => n.role === "coordinator")?.ieee ??
            nodes[0]?.ieee;
        // Labels keep their size on screen: drawn outside the scaled group.
        return html`<svg
            role="group"
            aria-label=${this.label}
            class=${this.drag?.moved && !this.drag.ieee ? "panning" : ""}
            @pointerdown=${this.onPointerDown}
            @pointermove=${this.onPointerMove}
            @pointerup=${this.onPointerUp}
            @pointercancel=${this.onPointerCancel}
            @keydown=${this.onKeyDown}
            @wheel=${this.onWheel}
        >
            <g class="viewport" transform=${`translate(${t.x} ${t.y}) scale(${t.k})`}>
                <g class="edges">
                    ${repeat(
                        edges,
                        (e) => e.id,
                        (e) => this.renderEdge(e, byId),
                    )}
                </g>
                <g class="nodes">
                    ${repeat(
                        nodes,
                        (n) => n.ieee,
                        (n) => this.renderNode(n, byId.get(n.ieee) as { x: number; y: number }, focusId),
                    )}
                </g>
            </g>
            <g class="labels">
                ${repeat(
                    nodes.filter((n) => labels.has(n.ieee)),
                    (n) => n.ieee,
                    (n) => {
                        const p = byId.get(n.ieee) as { x: number; y: number };
                        const dim = this.dimmed?.has(n.ieee) && n.ieee !== this.selected;
                        return svg`<text class=${dim ? "dim" : ""} data-ieee=${n.ieee} text-anchor="middle" x=${p.x * t.k + t.x} y=${p.y * t.k + t.y + 24}>${labelText(n)}</text>`;
                    },
                )}
            </g>
        </svg>`;
    }
}

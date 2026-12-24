/**
 * Observing adapter methods without changing them (rules of the previous project):
 *
 * - A wrapper is installed as an OWN property of the adapter instance; the
 *   prototype is never touched.
 * - It calls the original with the original `this` and arguments and returns the
 *   ORIGINAL result (the same promise object). The outcome is only watched through
 *   `then` handlers that cannot throw; a fault in the collector is reported to
 *   `onError`, never propagated.
 * - `restore` puts back exactly what was there, but only while the property is
 *   still our wrapper. If something wrapped over us, ours stays as a pure
 *   passthrough (`active = false`).
 */

// biome-ignore lint/suspicious/noExplicitAny: adapter methods have arbitrary signatures
type AnyFunction = (this: unknown, ...args: any[]) => unknown;

export interface Hook {
    target: object;
    name: string;
    wrapper: AnyFunction;
    desc: PropertyDescriptor | undefined;
    active: boolean;
}

export interface Watch {
    /** Called before the original; its result is handed to `after`. */
    before(args: unknown[]): unknown;
    /** Called once the original settled; `failed` tells whether it threw or rejected. */
    after(state: unknown, value: unknown, error: unknown, failed: boolean): void;
}

/** Install a watching wrapper; returns null when `name` is no function of `target`. */
export function installWatch(
    target: object,
    name: string,
    watch: Watch,
    onError: (error: unknown) => void,
): Hook | null {
    try {
        const record = target as Record<string, unknown>;
        const original = record[name];
        if (typeof original !== "function") return null;
        const hook: Hook = {
            target,
            name,
            wrapper: () => undefined,
            desc: Object.getOwnPropertyDescriptor(target, name),
            active: true,
        };
        hook.wrapper = function (this: unknown, ...args: unknown[]): unknown {
            if (!hook.active) return (original as AnyFunction).apply(this, args);
            let state: unknown = null;
            try {
                state = watch.before(args);
            } catch (error) {
                onError(error);
            }
            let result: unknown;
            try {
                result = (original as AnyFunction).apply(this, args);
            } catch (error) {
                settle(watch, state, undefined, error, true, onError);
                throw error;
            }
            try {
                if (isThenable(result)) {
                    result.then(
                        (value: unknown) => settle(watch, state, value, undefined, false, onError),
                        (error: unknown) => settle(watch, state, undefined, error, true, onError),
                    );
                } else {
                    settle(watch, state, result, undefined, false, onError);
                }
            } catch (error) {
                onError(error);
            }
            return result;
        };
        Object.defineProperty(target, name, {
            value: hook.wrapper,
            writable: true,
            configurable: true,
            enumerable: hook.desc?.enumerable === true,
        });
        return hook;
    } catch (error) {
        onError(error);
        return null;
    }
}

function settle(
    watch: Watch,
    state: unknown,
    value: unknown,
    error: unknown,
    failed: boolean,
    onError: (error: unknown) => void,
): void {
    try {
        watch.after(state, value, error, failed);
    } catch (e) {
        onError(e);
    }
}

function isThenable(
    value: unknown,
): value is { then: (ok: (v: unknown) => void, err: (e: unknown) => void) => unknown } {
    return value !== null && typeof value === "object" && typeof (value as { then?: unknown }).then === "function";
}

/** Put back what was there, only while the property is still our wrapper. */
export function restore(hook: Hook, onError: (error: unknown) => void): void {
    hook.active = false;
    try {
        const record = hook.target as Record<string, unknown>;
        if (record[hook.name] === hook.wrapper) {
            if (hook.desc) Object.defineProperty(hook.target, hook.name, hook.desc);
            else delete record[hook.name];
        }
    } catch (error) {
        onError(error);
    }
}

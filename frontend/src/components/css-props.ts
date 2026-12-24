import { noChange } from "lit";
import { type AttributePart, Directive, directive, type PartInfo, PartType } from "lit/directive.js";

/**
 * Sets inline style properties through the CSSOM only.
 *
 * Lit's styleMap writes a ``style`` attribute on first render, which a strict
 * Content-Security-Policy (``style-src 'self'``, enforced by the browser test harness)
 * blocks. Properties set with ``style.setProperty`` are not affected by that policy.
 */
class CssPropsDirective extends Directive {
    private previous = new Set<string>();

    constructor(part: PartInfo) {
        super(part);
        if (part.type !== PartType.ATTRIBUTE || part.name !== "style") {
            throw new Error("cssProps can only be used in the style attribute");
        }
    }

    render(_props: Record<string, string>): unknown {
        return noChange;
    }

    override update(part: AttributePart, [props]: [Record<string, string>]): unknown {
        const { style } = part.element as HTMLElement;
        for (const name of this.previous) {
            if (!(name in props)) style.removeProperty(name);
        }
        for (const [name, value] of Object.entries(props)) style.setProperty(name, value);
        this.previous = new Set(Object.keys(props));
        return noChange;
    }
}

export const cssProps = directive(CssPropsDirective);

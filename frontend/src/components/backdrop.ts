// Closing a modal side panel or sheet by a click beside it (on its backdrop). A modal
// <dialog> catches that click itself, so nothing behind it (a list row) is chosen; only a
// plain click closes: a press that starts inside (selecting text) or moves (dragging) does not.

/** Movement in pixels up to which a press still counts as a click (touch jitter). */
export const CLICK_SLOP = 10;

/** Where a press beside a dialog started; a press inside clears it. Mouse events, not pointer
 *  events: WebKit can drop the pointer events of a press that follows a drag, and a tap fires
 *  them too (a touch drag or scroll fires neither them nor a click). */
const presses = new WeakMap<HTMLDialogElement, { x: number; y: number }>();

/** Whether ``event`` hit the backdrop: the dialog itself, outside its box. */
function beside(dialog: HTMLDialogElement, event: MouseEvent): boolean {
    if (event.target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x < box.left || x > box.right || y < box.top || y > box.bottom;
}

/**
 * Event handlers for a modal dialog that closes on a click beside it:
 * ``html`<dialog @mousedown=${h.mousedown} @click=${h.click}>`` .
 */
export function backdropClose(close: () => void): {
    mousedown: (event: MouseEvent) => void;
    click: (event: MouseEvent) => void;
} {
    return {
        mousedown(event: MouseEvent): void {
            const dialog = event.currentTarget as HTMLDialogElement;
            if (event.button === 0 && beside(dialog, event))
                presses.set(dialog, { x: event.clientX, y: event.clientY });
            else presses.delete(dialog);
        },
        click(event: MouseEvent): void {
            const dialog = event.currentTarget as HTMLDialogElement;
            const press = presses.get(dialog);
            presses.delete(dialog);
            if (!press || !beside(dialog, event)) return;
            if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > CLICK_SLOP) return;
            event.preventDefault();
            close();
        },
    };
}

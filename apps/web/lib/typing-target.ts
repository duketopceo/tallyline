// Single-key shortcuts (j/k, c, g p, ?) must not fire while the user types. Only text entry
// counts as typing: a focused checkbox, radio, range or button input (the kit Checkbox is a
// native checkbox) leaves the shortcuts live, so selecting a row never strands the keyboard.
const NON_TEXT_INPUTS = new Set(["checkbox", "radio", "range", "button", "submit", "reset", "color", "file", "image"]);

export function isTypingTarget(el: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type);
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

/**
 * The webviews re-render by rebuilding innerHTML from scratch on every
 * state change (simplest way to stay in lockstep with a plain object,
 * mirroring the render-on-state-change pattern of the source design).
 * That would normally steal focus/cursor position out of whatever input
 * the user is typing in, so we snapshot and restore it around each render.
 */
export function renderPreservingFocus(root: HTMLElement, renderFn: () => void): void {
  const active = document.activeElement as (HTMLInputElement | HTMLTextAreaElement) | null;
  let saved: { id: string; start: number | null; end: number | null } | null = null;
  if (active && root.contains(active) && active.id && 'value' in active) {
    let start: number | null = null;
    let end: number | null = null;
    try {
      start = active.selectionStart;
      end = active.selectionEnd;
    } catch {
      // certains types d'input (ex: select) ne supportent pas selectionStart
    }
    saved = { id: active.id, start, end };
  }

  renderFn();

  if (saved) {
    const el = document.getElementById(saved.id) as (HTMLInputElement | HTMLTextAreaElement) | null;
    if (el) {
      el.focus();
      if (saved.start !== null && saved.end !== null) {
        try {
          el.setSelectionRange(saved.start, saved.end);
        } catch {
          // no-op pour les éléments qui ne supportent pas la sélection
        }
      }
    }
  }
}

export function on<K extends keyof HTMLElementEventMap>(
  root: HTMLElement,
  type: K,
  selector: string,
  handler: (el: HTMLElement, ev: HTMLElementEventMap[K]) => void
): void {
  root.addEventListener(type, (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;
    const match = target.closest(selector);
    if (match && root.contains(match)) {
      handler(match as HTMLElement, ev);
    }
  });
}

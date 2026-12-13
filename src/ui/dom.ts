export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function link(text: string, href: string, className?: string): HTMLAnchorElement {
  const a = el("a", className, text);
  a.href = href;
  return a;
}

/** A piece of UI that can clean up after itself. */
export interface View {
  element: HTMLElement;
  /** Called after the element has been added to the page (sizes are known). */
  afterMount?(): void;
  dispose(): void;
}
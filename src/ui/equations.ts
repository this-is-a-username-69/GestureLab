import katex from "katex";
import "katex/dist/katex.min.css";

/** Renders LaTeX equations into a box, redrawing only when they change. */
export function createEquationRenderer(box: HTMLElement): { update(latex: readonly string[]): void } {
  let key = "";
  return {
    update(latex) {
      const next = latex.join("\n");
      if (next === key) return;
      key = next;
      box.hidden = latex.length === 0;
      box.replaceChildren(
        ...latex.map((source) => {
          const span = document.createElement("span");
          span.className = "equation";
          try {
            katex.render(source, span, { throwOnError: false, displayMode: false });
          } catch {
            span.textContent = source;
          }
          return span;
        }),
      );
    },
  };
}
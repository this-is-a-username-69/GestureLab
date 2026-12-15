import type {
  Experiment,
  ExperimentContext,
  ExperimentInfo,
  ParameterDef,
  Readout,
  TheoryContent,
} from "../../core/experiment";
import type { InteractionEvent } from "../../interaction/manager";
import { COLORS } from "../../rendering/colors";
import { drawHudButtons, hitHudButton, layoutHudButtons, type HudButton } from "../../rendering/hud";
import { drawPointers } from "../../rendering/pointers";
import { LIMITS, QuadraticEditor, type HandleId } from "./editor";
import { discriminantLatex, formatNumber, standardFormLatex, vertexFormLatex } from "./format";
import { discriminant, evaluate, roots, vertex } from "./quadratic";
import { GraphView, PanController } from "./graph-view";
import { niceTicks } from "./ticks";
import type { Viewport } from "./viewport";

export const FUNCTION_EXPLORER_INFO: ExperimentInfo = {
  id: "function-explorer",
  name: "Function Explorer",
  subject: "math",
  description: "Shape a parabola by dragging it or changing its coefficients, and watch its equation update.",
  learningObjectives: [
    "See how a, b and c change the shape and position of f(x) = ax\u00b2 + bx + c.",
    "Find the vertex, the axis of symmetry and the y-intercept of a parabola.",
    "Relate the discriminant to the number of real roots.",
  ],
};

// A hand is less precise than a mouse, so it gets a larger grab zone.
const HIT_RADIUS_PX = { hand: 44, mouse: 28 } as const;
const HUD_PAD_PX = { hand: 12, mouse: 4 } as const;
const HANDLE_RADIUS_PX = 12;
const HALO_RADIUS_PX = 24;
const CURVE_STEP_PX = 2;
const WHEEL_ZOOM = 0.2; // zoom per wheel notch (as an exponent)
const BUTTON_ZOOM_STEP = 1.25; // one tap on + or -
const BUTTON_ZOOM_RATE = 1.4; // continuous zoom while held (exponent per second)

const HUD_ITEMS = [
  { id: "zoom-in", label: "+" },
  { id: "zoom-out", label: "\u2212" },
  { id: "reset-view", label: "\u21BA" },
] as const;

class FunctionExplorer implements Experiment {
  readonly id = FUNCTION_EXPLORER_INFO.id;
  readonly name = FUNCTION_EXPLORER_INFO.name;
  readonly subject = FUNCTION_EXPLORER_INFO.subject;
  readonly description = FUNCTION_EXPLORER_INFO.description;
  readonly learningObjectives = FUNCTION_EXPLORER_INFO.learningObjectives;

  readonly parameters: readonly ParameterDef[] = [
    { id: "a", label: "a (shape)", min: LIMITS.a.min, max: LIMITS.a.max, step: 0.1 },
    { id: "b", label: "b (slope at x = 0)", min: LIMITS.b.min, max: LIMITS.b.max, step: 0.1 },
    { id: "c", label: "c (y-intercept)", min: LIMITS.c.min, max: LIMITS.c.max, step: 0.1 },
  ];

  readonly theory: TheoryContent = {
    summary:
      "A quadratic function f(x) = ax\u00b2 + bx + c graphs as a parabola. a sets how wide it is and whether it opens up or down; " +
      "the vertex is at x = \u2212b / 2a; the discriminant \u0394 = b\u00b2 \u2212 4ac tells how many real roots there are " +
      "(two if \u0394 > 0, one if \u0394 = 0, none if \u0394 < 0). Only real values are shown, and a cannot be zero.",
    instructions: [
      "Drag the yellow dot on the vertex to move the whole parabola.",
      "Drag the second yellow dot (one unit to the right of the vertex) up or down to change a.",
      "Drag empty space to pan the graph (with your hand: pinch on empty space and move).",
      "Zoom with the mouse wheel, the + and \u2212 keys, or the + and \u2212 buttons on the graph; \u21BA resets the view.",
      "Or use the sliders for a, b and c. Green dots mark the real roots; the pink dot is the y-intercept.",
      "Moves that would push b or c beyond \u00b130 are ignored.",
    ],
  };

  private readonly editor = new QuadraticEditor({ a: 1, b: -2, c: -3 });
  private readonly graph = new GraphView();
  private readonly pan = new PanController(this.graph);
  /** Pointer id -> zoom direction (+1 in, -1 out) while a zoom button is held. */
  private readonly heldZoom = new Map<string, 1 | -1>();
  private readonly pressedButtons = new Map<string, string>();
  private buttons: HudButton[] = [];
  private context: ExperimentContext | null = null;
  private unsubscribe: (() => void) | null = null;

  initialize(context: ExperimentContext): void {
    this.context = context;
    this.unsubscribe = context.interaction.subscribe((event: InteractionEvent) => this.onEvent(event));
  }

  resize(width: number, height: number): void {
    this.graph.resize(width, height);
    this.buttons = layoutHudButtons(width, HUD_ITEMS);
  }

  update(deltaTime: number): void {
    // Continuous zoom while a zoom button is held.
    let direction = 0;
    for (const value of this.heldZoom.values()) direction += value;
    const { width, height } = this.graph.size;
    if (direction !== 0 && width > 0) {
      this.graph.zoomAt(Math.exp(Math.sign(direction) * BUTTON_ZOOM_RATE * deltaTime), width / 2, height / 2);
    }
  }

  private onEvent(event: InteractionEvent): void {
    const view = this.graph.viewport();
    if (!view) return;
    const p = event.pointer;
    const px = p.x * view.width;
    const py = p.y * view.height;
    const kind = p.kind === "hand" ? "hand" : "mouse";

    switch (event.type) {
      case "down": {
        const button = hitHudButton(this.buttons, px, py, HUD_PAD_PX[kind]);
        if (button) {
          this.pressButton(p.id, button);
          return;
        }
        this.editor.handle(event, view, HIT_RADIUS_PX[kind]);
        if (!this.editor.holds(p.id)) this.pan.start(p.id, px, py);
        return;
      }
      case "move":
        if (this.editor.holds(p.id)) this.editor.handle(event, view, HIT_RADIUS_PX[kind]);
        else if (this.pan.has(p.id)) this.pan.move(p.id, px, py);
        return;
      case "up":
      case "leave":
        this.editor.handle(event, view, HIT_RADIUS_PX[kind]);
        this.pan.end(p.id);
        this.releaseButton(p.id);
        return;
      case "cancel":
        this.editor.handle(event, view, HIT_RADIUS_PX[kind]);
        this.pan.cancel(p.id);
        this.releaseButton(p.id);
        return;
      case "wheel":
        this.graph.zoomAt(Math.exp(-event.delta * WHEEL_ZOOM), px, py);
        return;
      case "enter":
        return;
    }
  }

  private pressButton(pointerId: string, button: string): void {
    this.pressedButtons.set(pointerId, button);
    const { width, height } = this.graph.size;
    if (button === "reset-view") {
      this.graph.reset();
      return;
    }
    const direction = button === "zoom-in" ? 1 : -1;
    this.graph.zoomAt(direction === 1 ? BUTTON_ZOOM_STEP : 1 / BUTTON_ZOOM_STEP, width / 2, height / 2);
    this.heldZoom.set(pointerId, direction);
  }

  private releaseButton(pointerId: string): void {
    this.pressedButtons.delete(pointerId);
    this.heldZoom.delete(pointerId);
  }

  getParameter(id: string): number {
    const q = this.editor.quadratic;
    return id === "a" ? q.a : id === "b" ? q.b : id === "c" ? q.c : 0;
  }

  setParameter(id: string, value: number): void {
    if (id === "a" || id === "b" || id === "c") this.editor.setCoefficient(id, value);
  }

  readouts(): Readout[] {
    const q = this.editor.quadratic;
    const v = vertex(q);
    const r = roots(q);
    const rootText =
      r.length === 0
        ? "none (no real roots)"
        : r.length === 1
          ? `x = ${formatNumber(r[0] ?? 0)}`
          : `x = ${formatNumber(r[0] ?? 0)}, ${formatNumber(r[1] ?? 0)}`;
    return [
      { label: "Vertex", value: `(${formatNumber(v.x)}, ${formatNumber(v.y)})` },
      { label: "Axis of symmetry", value: `x = ${formatNumber(v.x)}` },
      { label: "Opens", value: q.a > 0 ? "upward" : "downward" },
      { label: "y-intercept", value: formatNumber(q.c) },
      { label: "Real roots", value: rootText },
      { label: "Discriminant", value: formatNumber(discriminant(q)) },
      { label: "Zoom", value: `${formatNumber(this.graph.zoom)}\u00d7` },
    ];
  }

  equations(): string[] {
    const q = this.editor.quadratic;
    return [standardFormLatex(q), vertexFormLatex(q), discriminantLatex(q)];
  }

  render(): void {
    const context = this.context;
    const view = this.graph.viewport();
    if (!context || !view) return;
    const { ctx } = context;
    const pointers = context.interaction.getPointers();

    this.drawGrid(ctx, view);
    this.drawCurve(ctx, view);
    this.drawMarkers(ctx, view);

    const hoveredHandles = new Set<HandleId>();
    const hoveredButtons = new Set<string>();
    for (const p of pointers) {
      const kind = p.kind === "hand" ? "hand" : "mouse";
      const px = p.x * view.width;
      const py = p.y * view.height;
      const handle = this.editor.hitTest(px, py, view, HIT_RADIUS_PX[kind], true);
      if (handle) hoveredHandles.add(handle);
      const button = hitHudButton(this.buttons, px, py, HUD_PAD_PX[kind]);
      if (button) hoveredButtons.add(button);
    }
    this.drawHandles(ctx, view, hoveredHandles);
    drawHudButtons(ctx, this.buttons, new Set(this.pressedButtons.values()), hoveredButtons);
    drawPointers(ctx, pointers, view.width, view.height);
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.context = null;
    this.heldZoom.clear();
    this.pressedButtons.clear();
  }

  private drawGrid(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const { xMin, xMax, yMin, yMax } = view.bounds;
    const xTicks = niceTicks(xMin, xMax, 10);
    const yTicks = niceTicks(yMin, yMax, 6);
    const origin = view.worldToPixel(0, 0);

    ctx.lineWidth = 1;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    for (const x of xTicks) {
      const { px } = view.worldToPixel(x, 0);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, view.height);
    }
    for (const y of yTicks) {
      const { py } = view.worldToPixel(0, y);
      ctx.moveTo(0, py);
      ctx.lineTo(view.width, py);
    }
    ctx.stroke();

    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, origin.py);
    ctx.lineTo(view.width, origin.py);
    ctx.moveTo(origin.px, 0);
    ctx.lineTo(origin.px, view.height);
    ctx.stroke();

    ctx.fillStyle = COLORS.label;
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const labelY = Math.min(Math.max(origin.py + 4, 2), view.height - 14);
    for (const x of xTicks) {
      if (x === 0) continue;
      ctx.fillText(formatNumber(x), view.worldToPixel(x, 0).px, labelY);
    }
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const labelX = Math.min(Math.max(origin.px - 4, 24), view.width - 4);
    for (const y of yTicks) {
      if (y === 0) continue;
      ctx.fillText(formatNumber(y), labelX, view.worldToPixel(0, y).py);
    }
  }

  private drawCurve(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const q = this.editor.quadratic;
    ctx.strokeStyle = COLORS.curve;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.beginPath();
    let penDown = false;
    for (let px = 0; px <= view.width + CURVE_STEP_PX; px += CURVE_STEP_PX) {
      const x = view.pixelToWorld(px, 0).x;
      const { py } = view.worldToPixel(x, evaluate(q, x));
      // Lift the pen far outside the canvas instead of drawing enormous segments.
      if (!Number.isFinite(py) || py < -view.height || py > 2 * view.height) {
        penDown = false;
        continue;
      }
      if (penDown) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
      penDown = true;
    }
    ctx.stroke();
  }

  private drawMarkers(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const q = this.editor.quadratic;
    const v = vertex(q);

    // Axis of symmetry.
    const axis = view.worldToPixel(v.x, 0);
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(axis.px, 0);
    ctx.lineTo(axis.px, view.height);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const r of roots(q)) this.dot(ctx, view, r, 0, COLORS.root, 5);
    this.dot(ctx, view, 0, q.c, COLORS.intercept, 5);
  }

  private drawHandles(ctx: CanvasRenderingContext2D, view: Viewport, hovered: ReadonlySet<HandleId>): void {
    const handles = this.editor.handles();
    for (const key of ["vertex", "shape"] as const) {
      const at = view.worldToPixel(handles[key].x, handles[key].y);
      const active = this.editor.isGrabbed(key);
      // A soft halo shows how far away a handle can be grabbed from.
      ctx.beginPath();
      ctx.arc(at.px, at.py, HALO_RADIUS_PX, 0, Math.PI * 2);
      ctx.fillStyle = hovered.has(key) || active ? "rgba(251, 191, 36, 0.35)" : "rgba(251, 191, 36, 0.14)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(at.px, at.py, active ? HANDLE_RADIUS_PX + 3 : HANDLE_RADIUS_PX, 0, Math.PI * 2);
      ctx.fillStyle = active ? COLORS.handleActive : COLORS.handle;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#101216";
      ctx.stroke();
    }
  }

  private dot(ctx: CanvasRenderingContext2D, view: Viewport, x: number, y: number, color: string, radius: number): void {
    const { px, py } = view.worldToPixel(x, y);
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

export function createFunctionExplorer(): Experiment {
  return new FunctionExplorer();
}
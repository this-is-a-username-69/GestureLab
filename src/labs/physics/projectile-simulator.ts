import type {
  Experiment,
  ExperimentContext,
  ExperimentInfo,
  ParameterDef,
  Readout,
  TheoryContent,
} from "../../core/experiment";
import { formatNumber } from "../../core/numbers";
import type { InteractionEvent } from "../../interaction/manager";
import { COLORS } from "../../rendering/colors";
import { GraphView, PanController, type ViewState } from "../../rendering/graph/graph-view";
import { drawGrid } from "../../rendering/graph/grid";
import type { Viewport } from "../../rendering/graph/viewport";
import { drawHudButtons, hitHudButton, layoutHudButtons, type HudButton } from "../../rendering/hud";
import { drawPointers } from "../../rendering/pointers";
import { aimFromPixel, aimTip } from "./aim";
import { fitView, trajectoryBounds, type Margins } from "./fit";
import { FlightSim } from "./flight";
import { projectileEquationsLatex } from "./format";
import {
  DEFAULT_PARAMS,
  LIMITS,
  positionAt,
  samplePath,
  sanitize,
  solve,
  type ProjectileParams,
} from "./projectile";

export const PROJECTILE_INFO: ExperimentInfo = {
  id: "projectile-simulator",
  name: "Projectile Simulator",
  subject: "physics",
  description: "Launch a projectile, change its speed, angle and gravity, and compare the predicted path with the flight.",
  learningObjectives: [
    "See how launch speed, angle and gravity set the height, range and flight time.",
    "Discover that complementary angles reach the same range and 45\u00b0 reaches the farthest.",
    "Compare the same launch under different gravity (Moon, Mars, Earth, Jupiter).",
  ],
};

/** Free space around the fitted path, in pixels (the top row holds the buttons). */
export const FIT_MARGINS: Margins = { left: 70, right: 50, top: 80, bottom: 60 };

// A hand is less precise than a mouse, so it gets a larger grab zone.
const HIT_RADIUS_PX = { hand: 44, mouse: 28 } as const;
const HUD_PAD_PX = { hand: 12, mouse: 4 } as const;
const HANDLE_RADIUS_PX = 12;
const HALO_RADIUS_PX = 24;
const BALL_RADIUS_PX = 8;
const WHEEL_ZOOM = 0.2;
const BUTTON_ZOOM_STEP = 1.25;
const BUTTON_ZOOM_RATE = 1.4;
const FIT_RATE = 8; // how quickly the view follows the auto-fit target (per second)

const HUD_ITEMS = [
  { id: "launch", label: "\u25B6" },
  { id: "zoom-in", label: "+" },
  { id: "zoom-out", label: "\u2212" },
  { id: "fit", label: "Fit" },
  { id: "clear", label: "\u2715" },
] as const;

const DEFAULT_VIEW: ViewState = { centerX: 20, centerY: 10, halfWidthUnits: 40 };

interface AimDrag {
  pointerId: string;
  start: ProjectileParams;
  /** Arrow tip minus pointer, in pixels, at grab time. */
  offsetX: number;
  offsetY: number;
}

class ProjectileSimulator implements Experiment {
  readonly id = PROJECTILE_INFO.id;
  readonly name = PROJECTILE_INFO.name;
  readonly subject = PROJECTILE_INFO.subject;
  readonly description = PROJECTILE_INFO.description;
  readonly learningObjectives = PROJECTILE_INFO.learningObjectives;

  readonly parameters: readonly ParameterDef[] = [
    { id: "speed", label: "Launch speed v\u2080", min: LIMITS.speed.min, max: LIMITS.speed.max, step: 0.5, unit: "m/s" },
    { id: "angle", label: "Launch angle \u03B8", min: LIMITS.angle.min, max: LIMITS.angle.max, step: 1, unit: "\u00B0" },
    { id: "gravity", label: "Gravity g", min: LIMITS.gravity.min, max: LIMITS.gravity.max, step: 0.1, unit: "m/s\u00B2" },
  ];

  readonly theory: TheoryContent = {
    summary:
      "Ideal projectile motion: the horizontal velocity stays constant while gravity pulls the projectile down at a constant rate, " +
      "so the path is a parabola. H = v\u2080\u00B2 sin\u00B2\u03B8 / 2g, R = v\u2080\u00B2 sin 2\u03B8 / g and T = 2 v\u2080 sin \u03B8 / g. " +
      "Assumptions: no air resistance, constant g, a point mass, flat ground at the launch height, no wind or spin. " +
      "Real projectiles are slowed by the air, so their real height and range are smaller. " +
      "For comparison, g is 9.81 m/s\u00B2 on Earth, 1.62 on the Moon, 3.71 on Mars and 24.8 on Jupiter.",
    instructions: [
      "Drag the arrow tip (the yellow dot) to aim: its direction sets the angle and its length sets the speed.",
      "Or use the sliders for speed, angle and gravity, then press \u25B6 on the graph to launch.",
      "Dotted line: the predicted path. Orange line and ball: the flight. Faint curves: earlier flights.",
      "Drag empty space to pan; use the wheel, + and \u2212 or the buttons to zoom. Fit shows the whole path again; \u2715 clears the flights.",
      "A fist cancels an aim or a pan.",
    ],
  };

  private params: ProjectileParams = { ...DEFAULT_PARAMS };
  private readonly sim = new FlightSim();
  private readonly graph = new GraphView({
    defaultView: DEFAULT_VIEW,
    minHalfWidth: 0.5,
    maxHalfWidth: 5000,
    centerLimit: 1e6,
  });
  private readonly pan = new PanController(this.graph);
  private autoFit = true;
  private aim: AimDrag | null = null;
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
    const first = !this.graph.viewport();
    this.graph.resize(width, height);
    this.buttons = layoutHudButtons(width, HUD_ITEMS);
    if (first || this.autoFit) {
      const target = this.fitTarget();
      if (target) this.graph.set(target);
    }
  }

  update(deltaTime: number): void {
    this.sim.step(deltaTime);

    let direction = 0;
    for (const value of this.heldZoom.values()) direction += value;
    const { width, height } = this.graph.size;
    if (direction !== 0 && width > 0) {
      this.autoFit = false;
      this.graph.zoomAt(Math.exp(Math.sign(direction) * BUTTON_ZOOM_RATE * deltaTime), width / 2, height / 2);
    }

    // Follow the predicted path, but never while the user is aiming or panning:
    // the picture must hold still under the pointer.
    if (this.autoFit && !this.aim && !this.pan.active) {
      const target = this.fitTarget();
      if (target) this.graph.approach(target, 1 - Math.exp(-FIT_RATE * deltaTime));
    }
  }

  private fitTarget(): ViewState | null {
    const { width, height } = this.graph.size;
    return fitView(trajectoryBounds(solve(this.params)), width, height, FIT_MARGINS);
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
        const tip = aimTip(view.worldToPixel(0, 0), this.params);
        if (!this.aim && Math.hypot(px - tip.px, py - tip.py) <= HIT_RADIUS_PX[kind]) {
          this.aim = { pointerId: p.id, start: { ...this.params }, offsetX: tip.px - px, offsetY: tip.py - py };
          return;
        }
        this.autoFit = false;
        this.pan.start(p.id, px, py);
        return;
      }
      case "move":
        if (this.aim?.pointerId === p.id) {
          const aim = aimFromPixel(view.worldToPixel(0, 0), { px: px + this.aim.offsetX, py: py + this.aim.offsetY });
          this.params = sanitize({ ...this.params, speed: aim.speed, angle: aim.angle });
        } else if (this.pan.has(p.id)) {
          this.pan.move(p.id, px, py);
        }
        return;
      case "up":
      case "leave":
        if (this.aim?.pointerId === p.id) this.aim = null;
        this.pan.end(p.id);
        this.releaseButton(p.id);
        return;
      case "cancel":
        if (this.aim?.pointerId === p.id) {
          this.params = { ...this.aim.start };
          this.aim = null;
        }
        this.pan.cancel(p.id);
        this.releaseButton(p.id);
        return;
      case "wheel":
        this.autoFit = false;
        this.graph.zoomAt(Math.exp(-event.delta * WHEEL_ZOOM), px, py);
        return;
      case "enter":
        return;
    }
  }

  private pressButton(pointerId: string, button: string): void {
    this.pressedButtons.set(pointerId, button);
    const { width, height } = this.graph.size;
    switch (button) {
      case "launch":
        this.sim.launch(this.params);
        return;
      case "clear":
        this.sim.clear();
        return;
      case "fit":
        this.autoFit = true;
        return;
      case "zoom-in":
      case "zoom-out": {
        const direction = button === "zoom-in" ? 1 : -1;
        this.autoFit = false;
        this.graph.zoomAt(direction === 1 ? BUTTON_ZOOM_STEP : 1 / BUTTON_ZOOM_STEP, width / 2, height / 2);
        this.heldZoom.set(pointerId, direction);
        return;
      }
    }
  }

  private releaseButton(pointerId: string): void {
    this.pressedButtons.delete(pointerId);
    this.heldZoom.delete(pointerId);
  }

  getParameter(id: string): number {
    return id === "speed" ? this.params.speed : id === "angle" ? this.params.angle : id === "gravity" ? this.params.gravity : 0;
  }

  setParameter(id: string, value: number): void {
    if (id === "speed" || id === "angle" || id === "gravity") {
      this.params = sanitize({ ...this.params, [id]: value });
    }
  }

  readouts(): Readout[] {
    const r = solve(this.params);
    const flight = this.sim.state;
    const view = this.graph.viewport();
    const out: Readout[] = [
      { label: "Status", value: !flight ? "Ready" : flight.landed ? "Landed" : "In flight" },
      { label: "Velocity components", value: `vx = ${formatNumber(r.vx)}, vy = ${formatNumber(r.vy)} m/s` },
      { label: "Max height H", value: `${formatNumber(r.maxHeight)} m` },
      { label: "Range R", value: `${formatNumber(r.range)} m` },
      { label: "Flight time T", value: `${formatNumber(r.timeOfFlight)} s` },
      { label: "Time to apex", value: `${formatNumber(r.timeToApex)} s` },
    ];
    if (flight) {
      out.push(
        { label: "Time t", value: `${formatNumber(flight.t)} s` },
        { label: "Position", value: `(${formatNumber(flight.x)}, ${formatNumber(flight.y)}) m` },
        { label: "Speed", value: `${formatNumber(Math.hypot(flight.vx, flight.vy))} m/s` },
      );
    }
    out.push(
      { label: "View", value: this.autoFit ? "auto-fit" : "manual" },
      { label: "Scale", value: view ? `${formatNumber(view.scale)} px/m` : "-" },
    );
    return out;
  }

  equations(): string[] {
    return projectileEquationsLatex(this.params, solve(this.params));
  }

  render(): void {
    const context = this.context;
    const view = this.graph.viewport();
    if (!context || !view) return;
    const { ctx } = context;
    const pointers = context.interaction.getPointers();

    const ground = view.worldToPixel(0, 0).py;
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(0, Math.min(Math.max(ground, 0), view.height), view.width, view.height);
    drawGrid(ctx, view, { xTitle: "distance x (m)", yTitle: "height y (m)" });

    this.drawTrails(ctx, view);
    this.drawPreview(ctx, view);
    this.drawFlight(ctx, view);
    this.drawAim(ctx, view, pointers.some((p) => this.isNearTip(p.x * view.width, p.y * view.height, p.kind, view)));

    const hoveredButtons = new Set<string>();
    for (const p of pointers) {
      const kind = p.kind === "hand" ? "hand" : "mouse";
      const button = hitHudButton(this.buttons, p.x * view.width, p.y * view.height, HUD_PAD_PX[kind]);
      if (button) hoveredButtons.add(button);
    }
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

  private isNearTip(px: number, py: number, kind: string, view: Viewport): boolean {
    const tip = aimTip(view.worldToPixel(0, 0), this.params);
    return Math.hypot(px - tip.px, py - tip.py) <= HIT_RADIUS_PX[kind === "hand" ? "hand" : "mouse"];
  }

  private path(ctx: CanvasRenderingContext2D, view: Viewport, points: ReadonlyArray<{ x: number; y: number }>): void {
    ctx.beginPath();
    points.forEach((point, i) => {
      const { px, py } = view.worldToPixel(point.x, point.y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
  }

  private drawTrails(ctx: CanvasRenderingContext2D, view: Viewport): void {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(251, 146, 60, 0.3)";
    for (const flight of this.sim.previous) {
      this.path(ctx, view, samplePath(flight.params));
      ctx.stroke();
    }
  }

  private drawPreview(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const r = solve(this.params);
    if (!(r.timeOfFlight > 0)) return;
    ctx.lineWidth = 2;
    ctx.strokeStyle = COLORS.curve;
    ctx.setLineDash([5, 7]);
    this.path(ctx, view, samplePath(this.params));
    ctx.stroke();
    ctx.setLineDash([]);

    const apex = view.worldToPixel(r.range / 2, r.maxHeight);
    const landing = view.worldToPixel(r.range, 0);
    ctx.fillStyle = COLORS.root;
    for (const at of [apex, landing]) {
      ctx.beginPath();
      ctx.arc(at.px, at.py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.text;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(`H = ${formatNumber(r.maxHeight)} m`, apex.px, apex.py - 10);
    ctx.fillText(`R = ${formatNumber(r.range)} m`, landing.px, landing.py - 10);
  }

  private drawFlight(ctx: CanvasRenderingContext2D, view: Viewport): void {
    const flight = this.sim.state;
    if (!flight) return;
    const trace: Array<{ x: number; y: number }> = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = (flight.t * i) / steps;
      const p = positionAt(flight.params, t);
      trace.push({ x: p.x, y: Math.max(0, p.y) });
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.projectile;
    this.path(ctx, view, trace);
    ctx.stroke();

    const ball = view.worldToPixel(flight.x, flight.y);
    ctx.beginPath();
    ctx.arc(ball.px, ball.py, BALL_RADIUS_PX, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.projectile;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#101216";
    ctx.stroke();
  }

  private drawAim(ctx: CanvasRenderingContext2D, view: Viewport, hovered: boolean): void {
    const origin = view.worldToPixel(0, 0);
    const tip = aimTip(origin, this.params);

    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.handle;
    ctx.beginPath();
    ctx.moveTo(origin.px, origin.py);
    ctx.lineTo(tip.px, tip.py);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(origin.px, origin.py, 6, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.text;
    ctx.fill();

    const active = this.aim !== null;
    ctx.beginPath();
    ctx.arc(tip.px, tip.py, HALO_RADIUS_PX, 0, Math.PI * 2);
    ctx.fillStyle = hovered || active ? "rgba(251, 191, 36, 0.35)" : "rgba(251, 191, 36, 0.14)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tip.px, tip.py, active ? HANDLE_RADIUS_PX + 3 : HANDLE_RADIUS_PX, 0, Math.PI * 2);
    ctx.fillStyle = active ? COLORS.handleActive : COLORS.handle;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#101216";
    ctx.stroke();

    ctx.fillStyle = COLORS.text;
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const labelX = Math.min(Math.max(tip.px + 18, 4), view.width - 140);
    const labelY = Math.min(Math.max(tip.py - 4, 12), view.height - 12);
    ctx.fillText(`v\u2080 = ${formatNumber(this.params.speed, 1)} m/s  \u03B8 = ${formatNumber(this.params.angle, 1)}\u00B0`, labelX, labelY);
  }
}

export function createProjectileSimulator(): Experiment {
  return new ProjectileSimulator();
}
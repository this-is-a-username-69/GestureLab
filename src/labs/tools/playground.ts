import type {
  Experiment,
  ExperimentContext,
  ExperimentInfo,
  ParameterDef,
  Readout,
  TheoryContent,
} from "../../core/experiment";
import type { InteractionEvent } from "../../interaction/manager";
import { DiscBoard } from "./disc-board";

export const PLAYGROUND_INFO: ExperimentInfo = {
  id: "playground",
  name: "Interaction Playground",
  subject: "tools",
  description: "Practice pointing, pinching and dragging with your hand, the mouse or the keyboard.",
  learningObjectives: [
    "Move a cursor by pointing with your index finger.",
    "Grab and drag an object with a pinch, and drop it by opening your fingers.",
    "Cancel a grab with a closed fist, and pause with an open palm.",
  ],
};

class Playground implements Experiment {
  readonly id = PLAYGROUND_INFO.id;
  readonly name = PLAYGROUND_INFO.name;
  readonly subject = PLAYGROUND_INFO.subject;
  readonly description = PLAYGROUND_INFO.description;
  readonly learningObjectives = PLAYGROUND_INFO.learningObjectives;

  readonly parameters: readonly ParameterDef[] = [{ id: "size", label: "Disc size", min: 0.04, max: 0.14, step: 0.01 }];
  readonly theory: TheoryContent = {
    summary:
      "Every input method produces the same pointer events, so all experiments work with a mouse, a keyboard or a hand.",
    instructions: [
      "Mouse: click and drag a disc.",
      "Hand: point with your index finger to move; pinch thumb and index finger to grab; open your fingers to drop.",
      "Hand: a closed fist cancels a grab (the disc jumps back); an open palm pauses.",
      "Keyboard: arrow keys move, Space grabs and releases, Escape cancels.",
    ],
  };

  private readonly board = new DiscBoard([
    { x: 0.25, y: 0.5, r: 0.07, color: "#4cc2ff" },
    { x: 0.5, y: 0.3, r: 0.07, color: "#f472b6" },
    { x: 0.75, y: 0.6, r: 0.07, color: "#a3e635" },
  ]);
  private context: ExperimentContext | null = null;
  private unsubscribe: (() => void) | null = null;
  private width = 1;
  private height = 1;

  initialize(context: ExperimentContext): void {
    this.context = context;
    this.unsubscribe = context.interaction.subscribe((e: InteractionEvent) => this.board.handle(e));
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.board.setAspect(width / height);
  }

  update(): void {
    // Nothing is simulated; the discs only move when dragged.
  }

  render(): void {
    const context = this.context;
    if (!context) return;
    const { ctx } = context;
    for (const disc of this.board.discs) {
      ctx.beginPath();
      ctx.arc(disc.x * this.width, disc.y * this.height, disc.r * this.width, 0, Math.PI * 2);
      ctx.fillStyle = disc.color;
      ctx.globalAlpha = this.board.isGrabbed(disc) ? 1 : 0.6;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    for (const p of context.interaction.getPointers()) {
      ctx.beginPath();
      ctx.arc(p.x * this.width, p.y * this.height, p.down ? 8 : 12, 0, Math.PI * 2);
      ctx.strokeStyle = p.id.startsWith("hand") ? (p.down ? "#4ade80" : "#fbbf24") : "#ffffff";
      ctx.stroke();
    }
  }

  getParameter(id: string): number {
    return id === "size" ? (this.board.discs[0]?.r ?? 0.07) : 0;
  }

  setParameter(id: string, value: number): void {
    if (id !== "size") return;
    const def = this.parameters[0];
    if (!def || !Number.isFinite(value)) return;
    const r = Math.min(def.max, Math.max(def.min, value));
    for (const disc of this.board.discs) disc.r = r;
  }

  readouts(): Readout[] {
    const pointers = this.context?.interaction.getPointers() ?? [];
    return [
      { label: "Pointers", value: pointers.length ? pointers.map((p) => p.id).join(", ") : "none" },
      { label: "Discs held", value: String(this.board.grabCount()) },
    ];
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.context = null;
  }
}

export function createPlayground(): Experiment {
  return new Playground();
}
import type { Experiment, ExperimentInfo, Subject } from "./experiment";

export type ExperimentFactory = () => Experiment;

/** Experiments are created on demand, so every visit starts from a fresh state. */
export class ExperimentRegistry {
  private readonly entries = new Map<string, { info: ExperimentInfo; create: ExperimentFactory }>();

  register(info: ExperimentInfo, create: ExperimentFactory): void {
    if (this.entries.has(info.id)) throw new Error(`Experiment already registered: ${info.id}`);
    this.entries.set(info.id, { info, create });
  }

  getInfo(id: string): ExperimentInfo | undefined {
    return this.entries.get(id)?.info;
  }

  list(subject?: Subject): ExperimentInfo[] {
    const all = [...this.entries.values()].map((e) => e.info);
    return subject ? all.filter((i) => i.subject === subject) : all;
  }

  create(id: string): Experiment | undefined {
    const entry = this.entries.get(id);
    if (!entry) return undefined;
    const experiment = entry.create();
    if (experiment.id !== id) {
      throw new Error(`Experiment factory for "${id}" created "${experiment.id}"`);
    }
    return experiment;
  }
}
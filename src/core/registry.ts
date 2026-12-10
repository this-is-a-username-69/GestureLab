import type { Experiment, Subject } from "./experiment";

export class ExperimentRegistry {
  private readonly experiments = new Map<string, Experiment>();

  register(experiment: Experiment): void {
    if (this.experiments.has(experiment.id)) {
      throw new Error(`Experiment already registered: ${experiment.id}`);
    }
    this.experiments.set(experiment.id, experiment);
  }

  get(id: string): Experiment | undefined {
    return this.experiments.get(id);
  }

  list(subject?: Subject): Experiment[] {
    const all = [...this.experiments.values()];
    return subject ? all.filter((e) => e.subject === subject) : all;
  }
}
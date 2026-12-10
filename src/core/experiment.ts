export type Subject = "math" | "physics" | "music" | "cs";

export interface Experiment {
  id: string;
  name: string;
  subject: Subject;
  description: string;
  learningObjectives: string[];

  initialize(): void;
  update(deltaTime: number): void; // seconds
  render(): void;
  dispose(): void;
}
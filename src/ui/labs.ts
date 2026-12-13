import type { LabSubject } from "../core/router";

export interface LabMeta {
  subject: LabSubject;
  title: string;
  blurb: string;
  firstExperiment: string;
  available: boolean;
}

export const LABS: readonly LabMeta[] = [
  {
    subject: "math",
    title: "Mathematics Lab",
    blurb: "Plot functions, manipulate parameters, and see how graphs respond.",
    firstExperiment: "Function Explorer",
    available: true,
  },
  {
    subject: "physics",
    title: "Physics Lab",
    blurb: "Launch projectiles and explore motion under gravity.",
    firstExperiment: "Projectile Simulator",
    available: true,
  },
  {
    subject: "music",
    title: "Music & Acoustics Lab",
    blurb: "Generate waves, hear them, and connect frequency to pitch.",
    firstExperiment: "Wave Synthesizer",
    available: true,
  },
  {
    subject: "cs",
    title: "Computer Science Lab",
    blurb: "Visualize algorithms and data structures.",
    firstExperiment: "Sorting Visualizer",
    available: false,
  },
];

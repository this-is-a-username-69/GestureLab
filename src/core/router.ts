import type { Subject } from "./experiment";

export type LabSubject = Exclude<Subject, "tools">;

export type Route =
  | { name: "dashboard" }
  | { name: "settings" }
  | { name: "lab"; subject: LabSubject }
  | { name: "experiment"; id: string };

const LAB_SUBJECTS: readonly LabSubject[] = ["math", "physics", "music", "cs"];

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** Parses a location hash such as "#/experiment/playground". Anything
 *  unrecognized goes to the dashboard. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/^\/+/, "").replace(/\/+$/, "");
  const [first, second, ...rest] = path.split("/");
  if (rest.length > 0) return { name: "dashboard" };

  if (first === "settings" && second === undefined) return { name: "settings" };
  if (first === "lab" && second !== undefined) {
    const subject = decode(second);
    if (subject && (LAB_SUBJECTS as readonly string[]).includes(subject)) {
      return { name: "lab", subject: subject as LabSubject };
    }
  }
  if (first === "experiment" && second !== undefined) {
    const id = decode(second);
    if (id) return { name: "experiment", id };
  }
  return { name: "dashboard" };
}

export function formatRoute(route: Route): string {
  switch (route.name) {
    case "dashboard":
      return "#/";
    case "settings":
      return "#/settings";
    case "lab":
      return `#/lab/${encodeURIComponent(route.subject)}`;
    case "experiment":
      return `#/experiment/${encodeURIComponent(route.id)}`;
  }
}
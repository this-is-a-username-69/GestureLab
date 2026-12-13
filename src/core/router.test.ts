import { describe, it, expect } from "vitest";
import { formatRoute, parseRoute, type Route } from "./router";

describe("parseRoute", () => {
  it("parses the known routes", () => {
    expect(parseRoute("")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/settings")).toEqual({ name: "settings" });
    expect(parseRoute("#/lab/physics")).toEqual({ name: "lab", subject: "physics" });
    expect(parseRoute("#/experiment/playground")).toEqual({ name: "experiment", id: "playground" });
  });

  it("tolerates a missing leading slash and a trailing slash", () => {
    expect(parseRoute("#settings")).toEqual({ name: "settings" });
    expect(parseRoute("#/lab/math/")).toEqual({ name: "lab", subject: "math" });
  });

  it("falls back to the dashboard for unknown or malformed routes", () => {
    expect(parseRoute("#/nope")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/lab")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/lab/biology")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/lab/tools")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/experiment")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/experiment/a/b")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/settings/extra")).toEqual({ name: "dashboard" });
    expect(parseRoute("#/experiment/%E0%A4%A")).toEqual({ name: "dashboard" });
  });

  it("round-trips every route, including ids that need escaping", () => {
    const routes: Route[] = [
      { name: "dashboard" },
      { name: "settings" },
      { name: "lab", subject: "music" },
      { name: "experiment", id: "projectile" },
      { name: "experiment", id: "a b/c" },
    ];
    for (const route of routes) expect(parseRoute(formatRoute(route))).toEqual(route);
  });
});
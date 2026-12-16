import { ExperimentRegistry } from "../core/registry";
import { createFunctionExplorer, FUNCTION_EXPLORER_INFO } from "../labs/math/function-explorer";
import { createProjectileSimulator, PROJECTILE_INFO } from "../labs/physics/projectile-simulator";
import { createPlayground, PLAYGROUND_INFO } from "../labs/tools/playground";

/** All experiments in the app. Each new experiment registers itself here. */
export function createRegistry(): ExperimentRegistry {
  const registry = new ExperimentRegistry();
  registry.register(FUNCTION_EXPLORER_INFO, createFunctionExplorer);
  registry.register(PROJECTILE_INFO, createProjectileSimulator);
  registry.register(PLAYGROUND_INFO, createPlayground);
  return registry;
}
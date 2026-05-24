import type { Environment } from "./types";
import { game24 } from "./game24";

export const environments: Record<string, Environment> = {
  game24,
};

export function getEnvironment(name: string): Environment {
  const env = environments[name];
  if (!env) throw new Error(`unknown environment: ${name}`);
  return env;
}

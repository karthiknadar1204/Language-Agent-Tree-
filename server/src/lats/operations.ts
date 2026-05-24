import type { Environment } from "../envs/types";

export async function select(taskId: string, w: number): Promise<string> {
  throw new Error("not implemented");
}

export async function expand(
  nodeId: string,
  env: Environment,
  n: number,
  reflections: string[],
): Promise<string[]> {
  throw new Error("not implemented");
}

export async function evaluate(
  childIds: string[],
  lambda: number,
  reflections: string[],
): Promise<void> {
  throw new Error("not implemented");
}

export async function simulate(
  nodeId: string,
  env: Environment,
  maxDepth: number,
  lambda: number,
  n: number,
  reflections: string[],
): Promise<string> {
  throw new Error("not implemented");
}

export async function backpropagate(terminalId: string, reward: number): Promise<void> {
  throw new Error("not implemented");
}

export async function reflect(taskId: string, terminalId: string): Promise<void> {
  throw new Error("not implemented");
}

import type { Environment } from "../envs/types";
import type { Hyperparams } from "./types";

export async function runSearch(
  taskId: string,
  input: string,
  env: Environment,
  params: Hyperparams,
): Promise<void> {
  throw new Error("not implemented");
}

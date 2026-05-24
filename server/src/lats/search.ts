import type { Environment } from "../envs/types";
import type { Hyperparams } from "./types";
import {
  createNode,
  saveNode,
  setRoot,
  setStatus,
  getNodeOrThrow,
  getReflections,
  saveBestTrajectory,
  incrementIteration,
} from "./storage";
import {
  select,
  expand,
  evaluate,
  simulate,
  backpropagate,
  reflect,
} from "./operations";

export async function runSearch(
  taskId: string,
  input: string,
  env: Environment,
  params: Hyperparams,
): Promise<void> {
  await setStatus(taskId, "running");

  try {
    const root = createNode({
      taskId,
      parentId: null,
      depth: 0,
      state: env.initialState(input),
      action: null,
      observation: null,
    });
    await saveNode(root);
    await setRoot(taskId, root.id);

    for (let k = 0; k < params.maxIterations; k++) {
      await incrementIteration(taskId);
      const reflections = await getReflections(taskId);

      const leafId = await select(taskId, params.w);
      const leaf = await getNodeOrThrow(leafId);

      let terminalId: string;

      if (leaf.isTerminal) {
        terminalId = leafId;
      } else if (leaf.depth >= params.maxDepth) {
        leaf.isTerminal = true;
        leaf.reward = 0;
        await saveNode(leaf);
        terminalId = leafId;
      } else {
        const childIds = await expand(leafId, env, params.n, reflections);

        if (childIds.length === 0) {
          leaf.isTerminal = true;
          leaf.reward = 0;
          await saveNode(leaf);
          terminalId = leafId;
        } else {
          await evaluate(env, childIds, params.lambda, reflections);

          let bestChildId = childIds[0];
          let bestV = -Infinity;
          for (const cid of childIds) {
            const c = await getNodeOrThrow(cid);
            if (c.value > bestV) {
              bestV = c.value;
              bestChildId = cid;
            }
          }

          terminalId = await simulate(
            bestChildId,
            env,
            params.maxDepth,
            params.lambda,
            params.n,
            reflections,
          );
        }
      }

      const terminal = await getNodeOrThrow(terminalId);
      const reward = terminal.reward ?? 0;

      await backpropagate(terminalId, reward);

      if (env.isSuccess(reward)) {
        await saveBestTrajectory(taskId, {
          nodeId: terminalId,
          state: terminal.state,
          reward,
          iterations: k + 1,
        });
        await setStatus(taskId, "success");
        return;
      }

      await reflect(env, taskId, terminalId);
    }

    await setStatus(taskId, "failed");
  } catch (err) {
    await setStatus(taskId, "failed");
    throw err;
  }
}

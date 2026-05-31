import * as logsneat from "logsneat";
import type { Environment } from "../envs/types";
import type { Hyperparams, LatsNode } from "./types";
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
      const iterResult = await logsneat.trace(
        "iteration",
        {
          kind: "CHAIN",
          attributes: {
            "lats.taskId": taskId,
            "lats.iteration": k + 1,
          },
        },
        async (span): Promise<{ terminalId: string; terminal: LatsNode; reward: number }> => {
          await incrementIteration(taskId);
          const reflections = await getReflections(taskId);
          span.setAttribute("lats.reflections.count", reflections.length);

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

          span.setAttribute("lats.iteration.reward", reward);
          span.setAttribute("lats.iteration.terminalDepth", terminal.depth);
          span.setAttribute(
            "lats.iteration.outcome",
            env.isSuccess(reward) ? "success" : "failure",
          );

          return { terminalId, terminal, reward };
        },
      );

      if (env.isSuccess(iterResult.reward)) {
        await saveBestTrajectory(taskId, {
          nodeId: iterResult.terminalId,
          state: iterResult.terminal.state,
          reward: iterResult.reward,
          iterations: k + 1,
        });
        await setStatus(taskId, "success");
        return;
      }

      await reflect(env, taskId, iterResult.terminalId);
    }

    await setStatus(taskId, "failed");
  } catch (err) {
    await setStatus(taskId, "failed");
    throw err;
  }
}

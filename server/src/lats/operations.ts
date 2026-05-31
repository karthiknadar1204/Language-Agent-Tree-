import * as logsneat from "logsneat";
import type { Environment } from "../envs/types";
import type { State } from "./types";
import {
  createNode,
  saveNode,
  getNodeOrThrow,
  addChild,
  getRoot,
  appendReflection,
} from "./storage";
import { generateActions, evaluateState, generateReflection } from "./llm";
import { formatTrajectory } from "./prompts";

export async function select(taskId: string, w: number): Promise<string> {
  return logsneat.trace(
    "select",
    {
      kind: "TOOL",
      attributes: { "lats.taskId": taskId, "lats.uct.w": w },
    },
    async (span) => {
      const rootId = await getRoot(taskId);
      if (!rootId) throw new Error(`no root for task ${taskId}`);

      let currentId = rootId;
      let depth = 0;
      while (true) {
        const node = await getNodeOrThrow(currentId);
        if (node.isTerminal) break;
        if (node.childrenIds.length === 0) break;

        let bestId = node.childrenIds[0];
        let bestUct = -Infinity;
        for (const childId of node.childrenIds) {
          const child = await getNodeOrThrow(childId);
          const uct =
            child.value + w * Math.sqrt(Math.log(node.visits) / child.visits);
          if (uct > bestUct) {
            bestUct = uct;
            bestId = childId;
          }
        }
        currentId = bestId;
        depth += 1;
      }
      span.setAttribute("lats.select.leafId", currentId);
      span.setAttribute("lats.select.leafDepth", depth);
      return currentId;
    },
  );
}

export async function expand(
  nodeId: string,
  env: Environment,
  n: number,
  reflections: string[],
): Promise<string[]> {
  return logsneat.trace(
    "expand",
    {
      kind: "TOOL",
      attributes: {
        "lats.expand.parentId": nodeId,
        "lats.expand.n": n,
        "lats.reflections.count": reflections.length,
      },
    },
    async (span) => {
      const parent = await getNodeOrThrow(nodeId);
      const actions = await generateActions(env, parent.state, reflections, n);

      span.setAttribute("lats.expand.actions.total", actions.length);

      if (actions.length === 0) {
        span.setAttribute("lats.expand.actions.unique", 0);
        return [];
      }

      const counts = new Map<string, number>();
      for (const a of actions) counts.set(a, (counts.get(a) ?? 0) + 1);
      span.setAttribute("lats.expand.actions.unique", counts.size);
      span.setAttribute(
        "lats.expand.diversity",
        counts.size / actions.length,
      );

      const childIds: string[] = [];
      let terminalCount = 0;
      for (const action of actions) {
        const result = env.step(parent.state, action);
        if (result.done) terminalCount += 1;
        const newState: State = {
          input: parent.state.input,
          actions: [...parent.state.actions, action],
          observations: [...parent.state.observations, result.observation],
        };
        const child = createNode({
          taskId: parent.taskId,
          parentId: parent.id,
          depth: parent.depth + 1,
          state: newState,
          action,
          observation: result.observation,
          isTerminal: result.done,
          reward: result.done ? result.reward : null,
        });
        child.scScore = (counts.get(action) ?? 1) / actions.length;
        await saveNode(child);
        await addChild(parent.id, child.id);
        childIds.push(child.id);
      }
      span.setAttribute("lats.expand.terminalChildren", terminalCount);
      return childIds;
    },
  );
}

export async function evaluate(
  env: Environment,
  childIds: string[],
  lambda: number,
  reflections: string[],
): Promise<void> {
  await logsneat.trace(
    "evaluate",
    {
      kind: "TOOL",
      attributes: {
        "lats.evaluate.childCount": childIds.length,
        "lats.evaluate.lambda": lambda,
        "lats.reflections.count": reflections.length,
      },
    },
    async (span) => {
      let llmCalls = 0;
      let maxV = -Infinity;
      for (const childId of childIds) {
        const child = await getNodeOrThrow(childId);
        if (child.isTerminal && child.reward !== null) {
          child.lmScore = child.reward;
          child.value = child.reward;
          await saveNode(child);
          maxV = Math.max(maxV, child.value);
          continue;
        }
        const lmScore = await evaluateState(env, child.state, reflections);
        llmCalls += 1;
        const scScore = child.scScore ?? 0;
        child.lmScore = lmScore;
        child.value = lambda * lmScore + (1 - lambda) * scScore;
        await saveNode(child);
        maxV = Math.max(maxV, child.value);
      }
      span.setAttribute("lats.evaluate.llmCalls", llmCalls);
      span.setAttribute(
        "lats.evaluate.maxValue",
        maxV === -Infinity ? 0 : maxV,
      );
    },
  );
}

export async function simulate(
  startId: string,
  env: Environment,
  maxDepth: number,
  lambda: number,
  n: number,
  reflections: string[],
): Promise<string> {
  return logsneat.trace(
    "simulate",
    {
      kind: "TOOL",
      attributes: {
        "lats.simulate.startId": startId,
        "lats.simulate.maxDepth": maxDepth,
      },
    },
    async (span) => {
      let currentId = startId;
      let steps = 0;
      while (true) {
        const current = await getNodeOrThrow(currentId);
        if (current.isTerminal) {
          span.setAttribute("lats.simulate.steps", steps);
          span.setAttribute("lats.simulate.terminalDepth", current.depth);
          span.setAttribute("lats.simulate.reward", current.reward ?? 0);
          return currentId;
        }

        if (current.depth >= maxDepth) {
          current.isTerminal = true;
          current.reward = 0;
          await saveNode(current);
          span.setAttribute("lats.simulate.steps", steps);
          span.setAttribute("lats.simulate.terminalDepth", current.depth);
          span.setAttribute("lats.simulate.reward", 0);
          span.setAttribute("lats.simulate.depthCapped", true);
          return currentId;
        }

        if (current.childrenIds.length === 0) {
          const childIds = await expand(currentId, env, n, reflections);
          if (childIds.length === 0) {
            current.isTerminal = true;
            current.reward = 0;
            await saveNode(current);
            span.setAttribute("lats.simulate.steps", steps);
            span.setAttribute("lats.simulate.terminalDepth", current.depth);
            span.setAttribute("lats.simulate.reward", 0);
            return currentId;
          }
          await evaluate(env, childIds, lambda, reflections);
        }

        const refreshed = await getNodeOrThrow(currentId);
        let bestId = refreshed.childrenIds[0];
        let bestV = -Infinity;
        for (const cid of refreshed.childrenIds) {
          const c = await getNodeOrThrow(cid);
          if (c.value > bestV) {
            bestV = c.value;
            bestId = cid;
          }
        }
        currentId = bestId;
        steps += 1;
      }
    },
  );
}

export async function backpropagate(
  terminalId: string,
  reward: number,
): Promise<void> {
  await logsneat.trace(
    "backpropagate",
    {
      kind: "TOOL",
      attributes: {
        "lats.backprop.terminalId": terminalId,
        "lats.backprop.reward": reward,
      },
    },
    async (span) => {
      let currentId: string | null = terminalId;
      let pathLength = 0;
      while (currentId !== null) {
        const node = await getNodeOrThrow(currentId);
        const oldN = node.visits;
        node.visits = oldN + 1;
        node.value = (node.value * oldN + reward) / node.visits;
        await saveNode(node);
        currentId = node.parentId;
        pathLength += 1;
      }
      span.setAttribute("lats.backprop.pathLength", pathLength);
    },
  );
}

export async function reflect(
  env: Environment,
  taskId: string,
  terminalId: string,
): Promise<void> {
  await logsneat.trace(
    "reflect",
    {
      kind: "TOOL",
      attributes: {
        "lats.reflect.taskId": taskId,
        "lats.reflect.terminalId": terminalId,
      },
    },
    async (span) => {
      const terminal = await getNodeOrThrow(terminalId);
      const reward = terminal.reward ?? 0;
      const reflection = await generateReflection(env, terminal.state, reward);
      const trajectory = formatTrajectory(terminal.state);
      await appendReflection(taskId, reflection, trajectory);
      span.setAttribute("lats.reflect.length", reflection.length);
      span.setAttribute("lats.reflect.reward", reward);
    },
  );
}

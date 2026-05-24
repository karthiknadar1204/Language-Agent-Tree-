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
  const rootId = await getRoot(taskId);
  if (!rootId) throw new Error(`no root for task ${taskId}`);

  let currentId = rootId;
  while (true) {
    const node = await getNodeOrThrow(currentId);
    if (node.isTerminal) return currentId;
    if (node.childrenIds.length === 0) return currentId;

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
  }
}

export async function expand(
  nodeId: string,
  env: Environment,
  n: number,
  reflections: string[],
): Promise<string[]> {
  const parent = await getNodeOrThrow(nodeId);
  const actions = await generateActions(env, parent.state, reflections, n);

  if (actions.length === 0) return [];

  const counts = new Map<string, number>();
  for (const a of actions) counts.set(a, (counts.get(a) ?? 0) + 1);

  const childIds: string[] = [];
  for (const action of actions) {
    const result = env.step(parent.state, action);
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
  return childIds;
}

export async function evaluate(
  env: Environment,
  childIds: string[],
  lambda: number,
  reflections: string[],
): Promise<void> {
  for (const childId of childIds) {
    const child = await getNodeOrThrow(childId);
    if (child.isTerminal && child.reward !== null) {
      child.lmScore = child.reward;
      child.value = child.reward;
      await saveNode(child);
      continue;
    }
    const lmScore = await evaluateState(env, child.state, reflections);
    const scScore = child.scScore ?? 0;
    child.lmScore = lmScore;
    child.value = lambda * lmScore + (1 - lambda) * scScore;
    await saveNode(child);
  }
}

export async function simulate(
  startId: string,
  env: Environment,
  maxDepth: number,
  lambda: number,
  n: number,
  reflections: string[],
): Promise<string> {
  let currentId = startId;
  while (true) {
    const current = await getNodeOrThrow(currentId);
    if (current.isTerminal) return currentId;

    if (current.depth >= maxDepth) {
      current.isTerminal = true;
      current.reward = 0;
      await saveNode(current);
      return currentId;
    }

    if (current.childrenIds.length === 0) {
      const childIds = await expand(currentId, env, n, reflections);
      if (childIds.length === 0) {
        current.isTerminal = true;
        current.reward = 0;
        await saveNode(current);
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
  }
}

export async function backpropagate(
  terminalId: string,
  reward: number,
): Promise<void> {
  let currentId: string | null = terminalId;
  while (currentId !== null) {
    const node = await getNodeOrThrow(currentId);
    const oldN = node.visits;
    node.visits = oldN + 1;
    node.value = (node.value * oldN + reward) / node.visits;
    await saveNode(node);
    currentId = node.parentId;
  }
}

export async function reflect(
  env: Environment,
  taskId: string,
  terminalId: string,
): Promise<void> {
  const terminal = await getNodeOrThrow(terminalId);
  const reward = terminal.reward ?? 0;
  const reflection = await generateReflection(env, terminal.state, reward);
  const trajectory = formatTrajectory(terminal.state);
  await appendReflection(taskId, reflection, trajectory);
}

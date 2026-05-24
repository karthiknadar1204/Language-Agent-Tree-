import { randomUUID } from "node:crypto";
import { redis } from "../redis";
import type { LatsNode, State, TaskStatus } from "./types";

export function createNode(args: {
  taskId: string;
  parentId: string | null;
  depth: number;
  state: State;
  action: string | null;
  observation: string | null;
  isTerminal?: boolean;
  reward?: number | null;
}): LatsNode {
  return {
    id: randomUUID(),
    taskId: args.taskId,
    parentId: args.parentId,
    childrenIds: [],
    depth: args.depth,
    state: args.state,
    action: args.action,
    observation: args.observation,
    value: 0,
    visits: 1,
    lmScore: null,
    scScore: null,
    isTerminal: args.isTerminal ?? false,
    reward: args.reward ?? null,
  };
}

export async function saveNode(node: LatsNode): Promise<void> {
  await redis.set(`node:${node.id}`, JSON.stringify(node));
}

export async function getNode(nodeId: string): Promise<LatsNode | null> {
  const raw = await redis.get(`node:${nodeId}`);
  return raw ? (JSON.parse(raw) as LatsNode) : null;
}

export async function getNodeOrThrow(nodeId: string): Promise<LatsNode> {
  const node = await getNode(nodeId);
  if (!node) throw new Error(`node ${nodeId} not found`);
  return node;
}

export async function addChild(parentId: string, childId: string): Promise<void> {
  const parent = await getNodeOrThrow(parentId);
  parent.childrenIds.push(childId);
  await saveNode(parent);
}

export async function setRoot(taskId: string, rootId: string): Promise<void> {
  await redis.set(`task:${taskId}:root`, rootId);
}

export async function getRoot(taskId: string): Promise<string | null> {
  return await redis.get(`task:${taskId}:root`);
}

export async function setStatus(taskId: string, status: TaskStatus): Promise<void> {
  await redis.set(`task:${taskId}:status`, status);
}

export async function getStatus(taskId: string): Promise<TaskStatus | null> {
  return (await redis.get(`task:${taskId}:status`)) as TaskStatus | null;
}

export async function appendReflection(
  taskId: string,
  reflection: string,
  failedTrajectory: string,
): Promise<void> {
  await redis.rpush(`task:${taskId}:reflections`, reflection);
  await redis.rpush(`task:${taskId}:failedTrajectories`, failedTrajectory);
}

export async function getReflections(taskId: string): Promise<string[]> {
  return await redis.lrange(`task:${taskId}:reflections`, 0, -1);
}

export async function saveBestTrajectory(
  taskId: string,
  trajectory: unknown,
): Promise<void> {
  await redis.set(`task:${taskId}:bestTrajectory`, JSON.stringify(trajectory));
}

export async function getBestTrajectory(taskId: string): Promise<unknown | null> {
  const raw = await redis.get(`task:${taskId}:bestTrajectory`);
  return raw ? JSON.parse(raw) : null;
}

export async function incrementIteration(taskId: string): Promise<number> {
  return await redis.incr(`task:${taskId}:iterationCount`);
}

export async function getIteration(taskId: string): Promise<number> {
  const v = await redis.get(`task:${taskId}:iterationCount`);
  return v ? parseInt(v, 10) : 0;
}

import { redis } from "../redis";
import type { LatsNode, TaskStatus } from "./types";

export async function saveNode(node: LatsNode): Promise<void> {
  throw new Error("not implemented");
}

export async function getNode(nodeId: string): Promise<LatsNode | null> {
  throw new Error("not implemented");
}

export async function addChild(parentId: string, childId: string): Promise<void> {
  throw new Error("not implemented");
}

export async function setRoot(taskId: string, rootId: string): Promise<void> {
  throw new Error("not implemented");
}

export async function getRoot(taskId: string): Promise<string | null> {
  throw new Error("not implemented");
}

export async function setStatus(taskId: string, status: TaskStatus): Promise<void> {
  throw new Error("not implemented");
}

export async function appendReflection(taskId: string, reflection: string): Promise<void> {
  throw new Error("not implemented");
}

export async function getReflections(taskId: string): Promise<string[]> {
  throw new Error("not implemented");
}

export async function saveBestTrajectory(taskId: string, trajectory: unknown): Promise<void> {
  throw new Error("not implemented");
}

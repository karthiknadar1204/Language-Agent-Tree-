import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { randomUUID } from "node:crypto";
import { latsQueue } from "../queue";
import { redis } from "../redis";
import { getEnvironment } from "../envs";
import type { LatsNode } from "../lats/types";

export const taskRoutes = new Hono();

taskRoutes.post("/", async (c) => {
  const body = await c.req.json();
  const { input, task = "game24" } = body;

  if (!input) return c.json({ error: "input required" }, 400);

  const env = getEnvironment(task);
  const taskId = randomUUID();

  await redis.set(`task:${taskId}:status`, "pending");
  await latsQueue.add("lats-search", {
    taskId,
    input,
    task,
    params: env.defaultParams,
  });

  return c.json({ taskId });
});

taskRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  const status = await redis.get(`task:${id}:status`);
  if (!status) return c.json({ error: "not found" }, 404);
  return c.json({ taskId: id, status });
});

taskRoutes.get("/:id/result", async (c) => {
  const id = c.req.param("id");
  const result = await redis.get(`task:${id}:bestTrajectory`);
  if (!result) return c.json({ error: "no result" }, 404);
  return c.json({ taskId: id, result: JSON.parse(result) });
});

taskRoutes.get("/:id/reflections", async (c) => {
  const id = c.req.param("id");
  const reflections = await redis.lrange(`task:${id}:reflections`, 0, -1);
  return c.json({ taskId: id, reflections });
});

taskRoutes.get("/:id/stream", (c) => {
  const id = c.req.param("id");

  return streamSSE(c, async (stream) => {
    const snapshots = new Map<string, string>();
    let lastStatus = "";
    let lastIter = "";
    let lastReflectionLen = 0;
    let aborted = false;
    stream.onAbort(() => {
      aborted = true;
    });

    while (!aborted) {
      const status = await redis.get(`task:${id}:status`);
      if (!status) {
        await stream.writeSSE({ event: "error", data: JSON.stringify({ error: "task not found" }) });
        return;
      }

      const iter = (await redis.get(`task:${id}:iterationCount`)) ?? "0";
      if (status !== lastStatus || iter !== lastIter) {
        await stream.writeSSE({
          event: "status",
          data: JSON.stringify({ status, iterationCount: Number(iter) }),
        });
        lastStatus = status;
        lastIter = iter;
      }

      const rootId = await redis.get(`task:${id}:root`);
      if (rootId) {
        const collected: LatsNode[] = [];
        const queue = [rootId];
        while (queue.length > 0) {
          const batch = queue.splice(0, queue.length);
          const keys = batch.map((nid) => `node:${nid}`);
          const values = await redis.mget(...keys);
          for (const raw of values) {
            if (!raw) continue;
            const node = JSON.parse(raw) as LatsNode;
            collected.push(node);
            for (const cid of node.childrenIds) queue.push(cid);
          }
        }

        const changed: LatsNode[] = [];
        for (const node of collected) {
          const sig = `${node.visits}|${node.value.toFixed(4)}|${node.isTerminal}|${node.reward}|${node.childrenIds.length}`;
          if (snapshots.get(node.id) !== sig) {
            snapshots.set(node.id, sig);
            changed.push(node);
          }
        }

        if (changed.length > 0) {
          await stream.writeSSE({
            event: "nodes",
            data: JSON.stringify(changed),
          });
        }
      }

      if (status === "success") {
        const best = await redis.get(`task:${id}:bestTrajectory`);
        if (best) {
          await stream.writeSSE({ event: "result", data: best });
        }
      }

      const reflLen = await redis.llen(`task:${id}:reflections`);
      if (reflLen > lastReflectionLen) {
        const newOnes = await redis.lrange(`task:${id}:reflections`, lastReflectionLen, -1);
        await stream.writeSSE({
          event: "reflections",
          data: JSON.stringify({ startIndex: lastReflectionLen, items: newOnes }),
        });
        lastReflectionLen = reflLen;
      }

      if (status === "success" || status === "failed") {
        await stream.writeSSE({ event: "done", data: JSON.stringify({ status }) });
        return;
      }

      await stream.sleep(400);
    }
  });
});

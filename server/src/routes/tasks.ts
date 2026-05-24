import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { latsQueue } from "../queue";
import { redis } from "../redis";
import { getEnvironment } from "../envs";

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

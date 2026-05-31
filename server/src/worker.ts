import { Worker, type Job } from "bullmq";
import * as logsneat from "logsneat";
import { redis } from "./redis";
import { getEnvironment } from "./envs";
import { runSearch } from "./lats/search";
import type { Hyperparams } from "./lats/types";

type LatsJobData = {
  taskId: string;
  input: string;
  task: string;
  params: Hyperparams;
};

async function main() {
  await logsneat.init({
    apiKey: process.env.LOGSNEAT_API_KEY,
    endpoint:
      process.env.LOGSNEAT_ENDPOINT ??
      "https://server-production-ddcd.up.railway.app",
    workflowName: "lats",
    instrumentations: ["openai"],
    tags: ["lats"],
    autoSession: true,
  });

  const worker = new Worker(
    "lats-jobs",
    async (job: Job<LatsJobData>) => {
      const { taskId, input, task, params } = job.data;
      const env = getEnvironment(task);

      await logsneat.trace(
        "lats_search",
        {
          kind: "WORKFLOW",
          attributes: {
            "lats.taskId": taskId,
            "lats.input": input,
            "lats.task": task,
            "lats.params.n": params.n,
            "lats.params.maxIterations": params.maxIterations,
            "lats.params.maxDepth": params.maxDepth,
            "lats.params.lambda": params.lambda,
            "lats.params.w": params.w,
          },
        },
        async () => {
          await runSearch(taskId, input, env, params);
        },
      );
    },
    { connection: redis },
  );

  worker.on("completed", (job) => console.log(`completed ${job.id}`));
  worker.on("failed", (job, err) => console.error(`failed ${job?.id}:`, err));

  const shutdown = async () => {
    await worker.close();
    try {
      await logsneat.flush();
      await logsneat.shutdown();
    } catch {}
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  console.log("lats worker started");
}

main().catch((err) => {
  console.error("worker startup failed:", err);
  process.exit(1);
});

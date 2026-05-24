import { Worker, type Job } from "bullmq";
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

const worker = new Worker(
  "lats-jobs",
  async (job: Job<LatsJobData>) => {
    const { taskId, input, task, params } = job.data;
    const env = getEnvironment(task);
    await runSearch(taskId, input, env, params);
  },
  { connection: redis },
);

worker.on("completed", (job) => console.log(`completed ${job.id}`));
worker.on("failed", (job, err) => console.error(`failed ${job?.id}:`, err));

console.log("lats worker started");

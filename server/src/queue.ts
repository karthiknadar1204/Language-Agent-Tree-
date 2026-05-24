import { Queue } from "bullmq";
import { redis } from "./redis";

export const latsQueue = new Queue("lats-jobs", { connection: redis });

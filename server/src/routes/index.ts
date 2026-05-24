import { Hono } from "hono";
import { healthRoutes } from "./health";
import { taskRoutes } from "./tasks";

export const routes = new Hono();

routes.route("/health", healthRoutes);
routes.route("/tasks", taskRoutes);

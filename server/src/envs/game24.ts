import type { Environment, StepResult } from "./types";
import type { State } from "../lats/types";

export const game24: Environment = {
  name: "game24",
  defaultParams: {
    maxIterations: 30,
    n: 5,
    maxDepth: 5,
    lambda: 0.5,
    w: 1,
  },
  initialState(input) {
    return { input, actions: [], observations: [] };
  },
  step(state, action): StepResult {
    throw new Error("not implemented");
  },
  isTerminal(state) {
    throw new Error("not implemented");
  },
  isSuccess(reward) {
    return reward === 1.0;
  },
};

import type { Environment, StepResult } from "./types";
import type { State } from "../lats/types";

const ACTION_INSTRUCTIONS = `You are playing the Game of 24. Given 4 starting numbers, use the operations +, -, *, / to combine them step by step until only 24 remains.

At each step you pick exactly two numbers from the "left" set, apply one operation, and the result replaces those two numbers.

Output format (intermediate step): "<a> <op> <b> = <c> (left: <remaining numbers space-separated>)"
Output format (final step, when only one number remains): "<a> <op> <b> = 24 (left: 24)"

Rules:
- Use ONLY numbers currently in the "left" set.
- Each starting number can be used exactly once overall.
- Output ONE next step only. No reasoning, no extra text.`;

const ACTION_EXAMPLES = `Example (failed):
Input: 4 5 6 10
Action 1: 5 - 4 = 1 (left: 1 6 10)
Action 2: 6 * 10 = 60 (left: 1 60)
Action 3: 60 - 1 = 59 (left: 59)

Example (success):
Input: 1 4 8 8
Action 1: 8 / 4 = 2 (left: 1 2 8)
Action 2: 1 + 2 = 3 (left: 3 8)
Action 3: 3 * 8 = 24 (left: 24)`;

const VALUE_INSTRUCTIONS = `You are evaluating a partial Game of 24 attempt. Given the current "left" numbers, estimate the likelihood that 24 can still be reached. A higher score means more promising. Reason briefly, then end your response with exactly:
Thus the correctness score is s
where s is an integer from 1 to 10.`;

const VALUE_EXAMPLES = `Example 1:
Input: 4 5 6 10
Action 1: 5 - 4 = 1 (left: 1 6 10)
Analysis: From 1, 6, 10 the reachable values include 10+6+1=17, 10*6/1=60, (10-6)*1=4. None equal 24 and no obvious path exists.
Thus the correctness score is 3

Example 2:
Input: 1 4 8 8
Action 1: 8 / 4 = 2 (left: 1 2 8)
Analysis: From 1, 2, 8 we can compute 8 * (2 + 1) = 24. Clear path to 24.
Thus the correctness score is 9`;

const REFLECTION_INSTRUCTIONS = `You attempted the Game of 24 and failed. Analyze the failed trajectory. In 2-3 sentences explain (a) why the chosen operations could not reach 24, and (b) a concretely different strategy for the next attempt — for example targeting common factors of 24 early (6*4, 8*3, 12*2) or preserving larger numbers for multiplication.`;

export const game24: Environment = {
  name: "game24",
  defaultParams: { maxIterations: 30, n: 5, maxDepth: 5, lambda: 0.5, w: 1 },

  actionInstructions: ACTION_INSTRUCTIONS,
  actionExamples: ACTION_EXAMPLES,
  valueInstructions: VALUE_INSTRUCTIONS,
  valueExamples: VALUE_EXAMPLES,
  reflectionInstructions: REFLECTION_INSTRUCTIONS,

  initialState(input) {
    return { input, actions: [], observations: [] };
  },

  step(_state, _action): StepResult {
    throw new Error("not implemented");
  },

  isTerminal(_state) {
    throw new Error("not implemented");
  },

  isSuccess(reward) {
    return reward === 1.0;
  },
};

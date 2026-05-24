import type { Environment, StepResult } from "./types";
import type { State } from "../lats/types";

const ACTION_INSTRUCTIONS = `You are playing the Game of 24. Given 4 starting numbers, combine them step by step using +, -, *, / until only 24 remains. The puzzle is solved when the only number left equals 24.

CRITICAL: The "left" set after each step is shown in the next "Observation" line. ALWAYS use ONLY the numbers from the most recent Observation. Never reuse numbers that have already been consumed.

Action format: <a> <op> <b> = <c>
- a and b MUST both appear in the most recent Observation's "left:" list.
- Output ONE single next action. Nothing else. No "Action N:" prefix, no "(left: ...)", no reasoning.

If the most recent Observation shows only one number left, the puzzle is already over — do not output more actions.`;

const ACTION_EXAMPLES = `Example (failed):
Input: 4 5 6 10
Action 1: 5 - 4 = 1
Observation 1: left: 1 6 10
Action 2: 6 * 10 = 60
Observation 2: left: 1 60
Action 3: 60 - 1 = 59
Observation 3: left: 59

Example (success):
Input: 1 4 8 8
Action 1: 8 / 4 = 2
Observation 1: left: 1 2 8
Action 2: 1 + 2 = 3
Observation 2: left: 3 8
Action 3: 3 * 8 = 24
Observation 3: left: 24`;

const VALUE_INSTRUCTIONS = `You are evaluating a partial Game of 24 attempt. The "left" set shown in the most recent Observation is what remains. Estimate how likely it is that 24 can still be reached. Reason briefly, then end your response with exactly:
Thus the correctness score is s
where s is an integer from 1 to 10.`;

const VALUE_EXAMPLES = `Example 1:
Input: 4 5 6 10
Action 1: 5 - 4 = 1
Observation 1: left: 1 6 10
Analysis: From 1, 6, 10 the reachable values include 10+6+1=17, 10*6/1=60, (10-6)*1=4. No path to 24.
Thus the correctness score is 3

Example 2:
Input: 1 4 8 8
Action 1: 8 / 4 = 2
Observation 1: left: 1 2 8
Analysis: From 1, 2, 8 we can compute 8 * (2 + 1) = 24. Clear path.
Thus the correctness score is 9`;

const REFLECTION_INSTRUCTIONS = `You attempted the Game of 24 and failed. Analyze the failed trajectory. In 2-3 sentences explain (a) why the chosen operations could not reach 24, and (b) a concretely different strategy for the next attempt — for example targeting common factors of 24 early (6*4, 8*3, 12*2) or preserving larger numbers for multiplication.`;

const EPS = 1e-6;

function parseNumbers(s: string): number[] {
  return s
    .trim()
    .split(/\s+/)
    .map((x) => parseFloat(x))
    .filter((n) => !Number.isNaN(n));
}

function getCurrentLeft(state: State): number[] {
  if (state.observations.length === 0) return parseNumbers(state.input);
  const last = state.observations[state.observations.length - 1];
  const m = last.match(/left:\s*([^)]+)/i);
  if (!m) return [];
  return parseNumbers(m[1]);
}

type Parsed = { a: number; op: string; b: number; c: number };

function parseAction(action: string): Parsed | null {
  const m = action.match(
    /(-?\d+(?:\.\d+)?)\s*([+\-*\/])\s*(-?\d+(?:\.\d+)?)\s*=\s*(-?\d+(?:\.\d+)?)/,
  );
  if (!m) return null;
  return {
    a: parseFloat(m[1]),
    op: m[2],
    b: parseFloat(m[3]),
    c: parseFloat(m[4]),
  };
}

function compute(a: number, op: string, b: number): number | null {
  switch (op) {
    case "+":
      return a + b;
    case "-":
      return a - b;
    case "*":
      return a * b;
    case "/":
      return Math.abs(b) < EPS ? null : a / b;
    default:
      return null;
  }
}

function eq(x: number, y: number): boolean {
  return Math.abs(x - y) < EPS;
}

function consumeTwo(
  left: number[],
  a: number,
  b: number,
  c: number,
): number[] | null {
  const pool = [...left];
  const ia = pool.findIndex((n) => eq(n, a));
  if (ia < 0) return null;
  pool.splice(ia, 1);
  const ib = pool.findIndex((n) => eq(n, b));
  if (ib < 0) return null;
  pool.splice(ib, 1);
  pool.push(c);
  return pool;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? n.toString() : n.toFixed(4);
}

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

  step(state, action): StepResult {
    const left = getCurrentLeft(state);
    const parsed = parseAction(action);

    if (!parsed) {
      return { observation: "invalid: could not parse action", reward: 0, done: true };
    }

    const expected = compute(parsed.a, parsed.op, parsed.b);
    if (expected === null || !eq(expected, parsed.c)) {
      return {
        observation: `invalid: ${parsed.a} ${parsed.op} ${parsed.b} != ${parsed.c}`,
        reward: 0,
        done: true,
      };
    }

    const newLeft = consumeTwo(left, parsed.a, parsed.b, parsed.c);
    if (!newLeft) {
      return {
        observation: `invalid: ${parsed.a} or ${parsed.b} not in left set [${left.map(fmt).join(" ")}]`,
        reward: 0,
        done: true,
      };
    }

    const observation = `left: ${newLeft.map(fmt).join(" ")}`;

    if (newLeft.length === 1) {
      const reward = eq(newLeft[0], 24) ? 1.0 : 0.0;
      return { observation, reward, done: true };
    }

    return { observation, reward: 0, done: false };
  },

  isTerminal(state) {
    if (state.observations.length === 0) return false;
    const last = state.observations[state.observations.length - 1];
    if (last.startsWith("invalid")) return true;
    const left = getCurrentLeft(state);
    return left.length <= 1;
  },

  isSuccess(reward) {
    return reward === 1.0;
  },
};

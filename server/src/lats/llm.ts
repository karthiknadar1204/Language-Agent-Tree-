import { openai } from "../openai";
import type { Environment } from "../envs/types";
import type { State } from "./types";
import {
  buildActionPrompt,
  buildValuePrompt,
  buildReflectionPrompt,
  formatTrajectory,
} from "./prompts";

const MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

export async function generateActions(
  env: Environment,
  state: State,
  reflections: string[],
  n: number,
): Promise<string[]> {
  const prompt = buildActionPrompt(
    state,
    reflections,
    env.actionInstructions,
    env.actionExamples,
  );

  const calls = Array.from({ length: n }, () =>
    openai.chat.completions.create({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 1.0,
    }),
  );
  const results = await Promise.all(calls);

  return results
    .map((r) => (r.choices[0]?.message.content ?? "").trim())
    .filter((s) => s.length > 0);
}

export async function evaluateState(
  env: Environment,
  state: State,
  reflections: string[],
): Promise<number> {
  const prompt = buildValuePrompt(
    state,
    reflections,
    env.valueInstructions,
    env.valueExamples,
  );

  const res = await openai.chat.completions.create({
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
  });

  const text = res.choices[0]?.message.content ?? "";
  return parseScore(text);
}

export async function generateReflection(
  env: Environment,
  state: State,
  reward: number,
): Promise<string> {
  const trajectory = formatTrajectory(state);
  const prompt = buildReflectionPrompt(
    trajectory,
    reward,
    env.reflectionInstructions,
  );

  const res = await openai.chat.completions.create({
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.5,
  });

  return (res.choices[0]?.message.content ?? "").trim();
}

function parseScore(text: string): number {
  const match = text.match(/correctness score is\s+(\d+(?:\.\d+)?)/i);
  if (!match) return 0.5;
  const score = parseFloat(match[1]);
  if (Number.isNaN(score)) return 0.5;
  return Math.max(0, Math.min(1, score / 10));
}

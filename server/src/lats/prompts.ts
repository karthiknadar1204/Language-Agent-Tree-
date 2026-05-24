import type { State } from "./types";

export function formatTrajectory(state: State): string {
  const lines = [`Input: ${state.input}`];
  for (let i = 0; i < state.actions.length; i++) {
    lines.push(`Action ${i + 1}: ${state.actions[i]}`);
    if (state.observations[i] !== undefined) {
      lines.push(`Observation ${i + 1}: ${state.observations[i]}`);
    }
  }
  return lines.join("\n");
}

function formatReflections(reflections: string[]): string {
  if (reflections.length === 0) return "";
  const numbered = reflections
    .map((r, i) => `Reflection ${i + 1}: ${r}`)
    .join("\n\n");
  return `You have attempted this problem before and failed. Use the reflections below to avoid the same mistakes.

${numbered}

`;
}

export function buildActionPrompt(
  state: State,
  reflections: string[],
  instructions: string,
  examples: string,
): string {
  return `${instructions}

${examples}

${formatReflections(reflections)}Current attempt:
${formatTrajectory(state)}

Output ONLY the single next action. No commentary, no explanation.`;
}

export function buildValuePrompt(
  state: State,
  reflections: string[],
  instructions: string,
  examples: string,
): string {
  return `${instructions}

${examples}

${formatReflections(reflections)}Trajectory to evaluate:
${formatTrajectory(state)}

Reason briefly about whether this trajectory can succeed, then end your response with exactly:
Thus the correctness score is s
where s is an integer from 1 to 10.`;
}

export function buildReflectionPrompt(
  trajectory: string,
  reward: number,
  instructions: string,
): string {
  return `${instructions}

Failed trajectory:
${trajectory}

Final reward: ${reward}

In 2-3 sentences, diagnose why this attempt failed and propose a concretely different strategy for the next attempt.`;
}

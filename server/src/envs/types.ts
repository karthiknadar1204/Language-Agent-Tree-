import type { State, Hyperparams } from "../lats/types";

export type StepResult = {
  observation: string;
  reward: number;
  done: boolean;
};

export interface Environment {
  name: string;
  defaultParams: Hyperparams;
  initialState(input: string): State;
  step(state: State, action: string): StepResult;
  isTerminal(state: State): boolean;
  isSuccess(reward: number): boolean;
}

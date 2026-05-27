export type LatsState = {
  input: string;
  actions: string[];
  observations: string[];
};

export type LatsNode = {
  id: string;
  taskId: string;
  parentId: string | null;
  childrenIds: string[];
  depth: number;
  state: LatsState;
  action: string | null;
  observation: string | null;
  value: number;
  visits: number;
  lmScore: number | null;
  scScore: number | null;
  isTerminal: boolean;
  reward: number | null;
};

export type TaskStatus = "pending" | "running" | "success" | "failed";

export type StreamResult = {
  nodeId: string;
  state: LatsState;
  reward: number;
  iterations: number;
};

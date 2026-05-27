"use client";

import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/api";
import type { LatsNode, StreamResult, TaskStatus } from "@/lib/types";

export type TaskStreamState = {
  status: TaskStatus | "idle";
  iterationCount: number;
  nodes: Map<string, LatsNode>;
  reflections: string[];
  result: StreamResult | null;
  error: string | null;
};

const initialState: TaskStreamState = {
  status: "idle",
  iterationCount: 0,
  nodes: new Map(),
  reflections: [],
  result: null,
  error: null,
};

export function useTaskStream(taskId: string | null): TaskStreamState {
  const [state, setState] = useState<TaskStreamState>(initialState);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!taskId) {
      setState(initialState);
      return;
    }

    setState({ ...initialState, status: "pending" });

    const es = new EventSource(`${API_BASE}/tasks/${taskId}/stream`);
    esRef.current = es;

    es.addEventListener("status", (e) => {
      const { status, iterationCount } = JSON.parse(
        (e as MessageEvent).data,
      ) as { status: TaskStatus; iterationCount: number };
      setState((s) => ({ ...s, status, iterationCount }));
    });

    es.addEventListener("nodes", (e) => {
      const incoming = JSON.parse((e as MessageEvent).data) as LatsNode[];
      setState((s) => {
        const next = new Map(s.nodes);
        for (const n of incoming) next.set(n.id, n);
        return { ...s, nodes: next };
      });
    });

    es.addEventListener("reflections", (e) => {
      const { items } = JSON.parse((e as MessageEvent).data) as {
        startIndex: number;
        items: string[];
      };
      setState((s) => ({ ...s, reflections: [...s.reflections, ...items] }));
    });

    es.addEventListener("result", (e) => {
      const result = JSON.parse((e as MessageEvent).data) as StreamResult;
      setState((s) => ({ ...s, result }));
    });

    es.addEventListener("error", (e) => {
      try {
        const data = (e as MessageEvent).data;
        if (data) {
          const parsed = JSON.parse(data) as { error: string };
          setState((s) => ({ ...s, error: parsed.error }));
        }
      } catch {
        /* native EventSource error event with no data, ignore */
      }
    });

    es.addEventListener("done", () => {
      es.close();
    });

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [taskId]);

  return state;
}

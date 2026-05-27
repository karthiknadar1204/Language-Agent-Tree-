"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { createTask } from "@/lib/api";
import { useTaskStream } from "@/hooks/use-task-stream";
import { LatsTree } from "@/components/lats-tree";

const STATUS_COLORS: Record<string, string> = {
  idle: "bg-zinc-200 text-zinc-700",
  pending: "bg-amber-100 text-amber-800",
  running: "bg-blue-100 text-blue-800",
  success: "bg-emerald-100 text-emerald-800",
  failed: "bg-rose-100 text-rose-800",
};

export default function Home() {
  const [input, setInput] = useState("1 2 3 4");
  const [submitting, setSubmitting] = useState(false);
  const [taskId, setTaskId] = useState<string | null>(null);
  const stream = useTaskStream(taskId);

  async function handleRun() {
    if (!input.trim() || submitting) return;
    setSubmitting(true);
    try {
      const id = await createTask(input.trim());
      setTaskId(id);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  }

  function onReset() {
    setTaskId(null);
  }

  const nodeCount = stream.nodes.size;
  const terminals = Array.from(stream.nodes.values()).filter((n) => n.isTerminal);
  const successCount = terminals.filter((n) => n.reward === 1).length;
  const failureCount = terminals.length - successCount;

  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 dark:bg-zinc-950">
      <header className="border-b bg-background/70 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="h-2 w-2 rounded-full bg-indigo-500" />
            <h1 className="text-sm font-semibold tracking-tight">
              Language Agent Tree Search
            </h1>
            <span className="text-xs text-muted-foreground">Game of 24</span>
          </div>
          <Badge className={STATUS_COLORS[stream.status]} variant="secondary">
            {stream.status}
          </Badge>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 gap-4 px-6 py-4">
        <aside className="flex w-72 shrink-0 flex-col gap-3">
          <Card className="p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRun();
              }}
              className="space-y-3"
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  4 numbers (space-separated)
                </label>
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="e.g. 1 2 3 4"
                  disabled={
                    submitting ||
                    stream.status === "running" ||
                    stream.status === "pending"
                  }
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={
                    submitting ||
                    stream.status === "running" ||
                    stream.status === "pending"
                  }
                  className="flex-1"
                >
                  {submitting ? "Submitting..." : "Run"}
                </Button>
                {taskId && (
                  <Button type="button" variant="outline" onClick={onReset}>
                    Reset
                  </Button>
                )}
              </div>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Stats
            </h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <dt className="text-muted-foreground">iteration</dt>
              <dd className="font-mono">{stream.iterationCount}</dd>
              <dt className="text-muted-foreground">nodes</dt>
              <dd className="font-mono">{nodeCount}</dd>
              <dt className="text-muted-foreground">terminals</dt>
              <dd className="font-mono">{terminals.length}</dd>
              <dt className="text-muted-foreground">successes</dt>
              <dd className="font-mono text-emerald-600">{successCount}</dd>
              <dt className="text-muted-foreground">failures</dt>
              <dd className="font-mono text-rose-600">{failureCount}</dd>
              <dt className="text-muted-foreground">reflections</dt>
              <dd className="font-mono">{stream.reflections.length}</dd>
            </dl>
          </Card>

          {stream.result && (
            <Card className="border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-700 dark:bg-emerald-950/30">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                Solution
              </h2>
              <ol className="space-y-1 text-xs">
                {stream.result.state.actions.map((a, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-muted-foreground">
                      {i + 1}.
                    </span>
                    <span className="font-mono">{a}</span>
                  </li>
                ))}
              </ol>
              <Separator className="my-2" />
              <p className="text-xs text-muted-foreground">
                found in {stream.result.iterations} iteration
                {stream.result.iterations === 1 ? "" : "s"}
              </p>
            </Card>
          )}

          {stream.error && (
            <Card className="border-rose-300 bg-rose-50 p-4 text-xs text-rose-800">
              {stream.error}
            </Card>
          )}
        </aside>

        <section className="flex flex-1 flex-col gap-4">
          <Card className="flex-1 overflow-hidden p-0">
            <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Search Tree
              </h2>
              <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-indigo-500" />
                  root
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  open
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  success
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-red-500" />
                  failure
                </span>
              </div>
            </div>
            <div className="h-[calc(100vh-280px)] min-h-[400px]">
              <LatsTree nodes={stream.nodes} />
            </div>
          </Card>

          <Card className="flex h-56 flex-col overflow-hidden p-0">
            <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Reflections
              </h2>
              <span className="text-[10px] text-muted-foreground">
                {stream.reflections.length} accumulated
              </span>
            </div>
            <ScrollArea className="flex-1 px-4 py-2">
              {stream.reflections.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  reflections appear after each failed iteration
                </p>
              ) : (
                <ol className="space-y-3 text-xs">
                  {stream.reflections.map((r, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="shrink-0 font-mono text-muted-foreground">
                        #{i + 1}
                      </span>
                      <span className="whitespace-pre-wrap">{r}</span>
                    </li>
                  ))}
                </ol>
              )}
            </ScrollArea>
          </Card>
        </section>
      </main>
    </div>
  );
}

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3004";

export async function createTask(input: string): Promise<string> {
  const res = await fetch(`${API_BASE}/tasks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input }),
  });
  if (!res.ok) throw new Error(`createTask failed: ${res.status}`);
  const data = (await res.json()) as { taskId: string };
  return data.taskId;
}

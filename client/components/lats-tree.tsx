"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useReactFlow,
  Handle,
  Position,
  type Node as FlowNode,
  type Edge as FlowEdge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { LatsNode } from "@/lib/types";

type Props = {
  nodes: Map<string, LatsNode>;
};

const X_SPACING = 72;
const Y_SPACING = 110;

type Pos = { x: number; y: number };

function findRoot(nodes: Map<string, LatsNode>): LatsNode | null {
  for (const n of nodes.values()) if (n.parentId === null) return n;
  return null;
}

function computeLayout(nodes: Map<string, LatsNode>): Map<string, Pos> {
  const positions = new Map<string, Pos>();
  const root = findRoot(nodes);
  if (!root) return positions;

  const subtreeUnits = new Map<string, number>();
  function units(id: string): number {
    if (subtreeUnits.has(id)) return subtreeUnits.get(id)!;
    const n = nodes.get(id);
    if (!n || n.childrenIds.length === 0) {
      subtreeUnits.set(id, 1);
      return 1;
    }
    const sum = n.childrenIds.reduce((s, c) => s + units(c), 0);
    subtreeUnits.set(id, Math.max(1, sum));
    return subtreeUnits.get(id)!;
  }
  units(root.id);

  function place(id: string, leftUnit: number, depth: number) {
    const n = nodes.get(id);
    if (!n) return;
    const w = subtreeUnits.get(id) ?? 1;
    const centerUnit = leftUnit + w / 2;
    positions.set(id, {
      x: centerUnit * X_SPACING,
      y: depth * Y_SPACING,
    });
    let cursor = leftUnit;
    for (const cid of n.childrenIds) {
      place(cid, cursor, depth + 1);
      cursor += subtreeUnits.get(cid) ?? 1;
    }
  }
  place(root.id, 0, 0);

  return positions;
}

function nodeBg(n: LatsNode): string {
  if (n.isTerminal && n.reward === 1) return "#10b981";
  if (n.isTerminal) return "#ef4444";
  if (n.parentId === null) return "#6366f1";
  return "#3b82f6";
}

type LatsNodeData = { node: LatsNode };

const HANDLE_STYLE: React.CSSProperties = {
  width: 1,
  height: 1,
  minWidth: 1,
  minHeight: 1,
  background: "transparent",
  border: "none",
  opacity: 0,
};

function LatsCircleNode({ data, selected }: NodeProps) {
  const { node } = data as unknown as LatsNodeData;
  return (
    <div
      className="flex flex-col items-center"
      style={{ pointerEvents: "all" }}
    >
      <Handle
        type="target"
        position={Position.Top}
        style={HANDLE_STYLE}
        isConnectable={false}
      />
      <div
        className="flex h-9 w-9 items-center justify-center rounded-full text-[10px] font-semibold text-white"
        style={{
          background: nodeBg(node),
          boxShadow: selected
            ? "0 0 0 3px #0f172a"
            : "0 1px 2px rgba(0,0,0,0.15)",
          transition: "box-shadow 150ms ease-out",
        }}
      >
        {node.value.toFixed(2)}
      </div>
      <div className="mt-1 text-[9px] text-zinc-500">N={node.visits}</div>
      <Handle
        type="source"
        position={Position.Bottom}
        style={HANDLE_STYLE}
        isConnectable={false}
      />
    </div>
  );
}

const nodeTypes = { lats: LatsCircleNode };

function TreeInner({ nodes }: Props) {
  const [hover, setHover] = useState<LatsNode | null>(null);
  const { fitView } = useReactFlow();
  const hasFittedRef = useRef(false);

  const { rfNodes, rfEdges } = useMemo(() => {
    const positions = computeLayout(nodes);
    const rfNodes: FlowNode[] = [];
    const rfEdges: FlowEdge[] = [];
    for (const n of nodes.values()) {
      const p = positions.get(n.id);
      if (!p) continue;
      rfNodes.push({
        id: n.id,
        position: p,
        type: "lats",
        data: { node: n },
        draggable: false,
        selectable: true,
      });
      if (n.parentId) {
        rfEdges.push({
          id: `${n.parentId}->${n.id}`,
          source: n.parentId,
          target: n.id,
          type: "smoothstep",
          style: { stroke: "#94a3b8", strokeWidth: 1.75 },
        });
      }
    }
    return { rfNodes, rfEdges };
  }, [nodes]);

  useEffect(() => {
    if (rfNodes.length > 0 && !hasFittedRef.current) {
      hasFittedRef.current = true;
      requestAnimationFrame(() => fitView({ padding: 0.2, duration: 300 }));
    }
  }, [rfNodes, fitView]);

  if (nodes.size === 0) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        tree will render once the search starts
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        proOptions={{ hideAttribution: true }}
        minZoom={0.1}
        maxZoom={2.5}
        onNodeMouseEnter={(_, n) =>
          setHover((n.data as unknown as LatsNodeData).node)
        }
        onNodeMouseLeave={() => setHover(null)}
        onPaneClick={() => setHover(null)}
      >
        <Background gap={20} size={1} color="#e4e4e7" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) =>
            nodeBg((n.data as unknown as LatsNodeData).node)
          }
          maskColor="rgba(244,244,245,0.7)"
        />
      </ReactFlow>
      {hover && (
        <div className="pointer-events-none absolute right-4 top-4 z-10 max-w-sm rounded-md border bg-background/95 p-3 text-xs shadow-md backdrop-blur">
          <div className="mb-1 font-semibold">depth {hover.depth}</div>
          <div className="mb-1 font-mono text-xs text-muted-foreground">
            action: {hover.action ?? "(root)"}
          </div>
          <div className="mb-1 font-mono text-xs text-muted-foreground">
            obs: {hover.observation ?? "—"}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
            <span className="text-muted-foreground">value</span>
            <span className="font-mono">{hover.value.toFixed(3)}</span>
            <span className="text-muted-foreground">visits</span>
            <span className="font-mono">{hover.visits}</span>
            <span className="text-muted-foreground">lm score</span>
            <span className="font-mono">
              {hover.lmScore !== null ? hover.lmScore.toFixed(3) : "—"}
            </span>
            <span className="text-muted-foreground">sc score</span>
            <span className="font-mono">
              {hover.scScore !== null ? hover.scScore.toFixed(3) : "—"}
            </span>
            <span className="text-muted-foreground">terminal</span>
            <span className="font-mono">{String(hover.isTerminal)}</span>
            <span className="text-muted-foreground">reward</span>
            <span className="font-mono">
              {hover.reward !== null ? hover.reward : "—"}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function LatsTree(props: Props) {
  return (
    <ReactFlowProvider>
      <TreeInner {...props} />
    </ReactFlowProvider>
  );
}

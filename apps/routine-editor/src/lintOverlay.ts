import type { LintReport, RoutineNode } from "routine-core";
import { flattenElements } from "routine-core";

export type BlockLintState = {
  readonly tone: "counting" | "non-counting" | "neutral";
  readonly severity: "error" | "warning" | "none";
  readonly hasNg: boolean;
  readonly valueLabel: string | null;
};

const flatIndicesForNode = (nodes: readonly RoutineNode[], nodeIndex: number): number[] => {
  let offset = 0;
  for (let i = 0; i < nodeIndex; i++) {
    offset += flattenElements({ _tag: "Sequence", nodes: [nodes[i]!] }).length;
  }
  const node = nodes[nodeIndex];
  if (!node) return [];
  const count = flattenElements({ _tag: "Sequence", nodes: [node] }).length;
  return Array.from({ length: count }, (_, i) => offset + i);
};

export const blockLintState = (
  report: LintReport | undefined,
  nodes: readonly RoutineNode[],
  nodeIndex: number,
): BlockLintState => {
  const node = nodes[nodeIndex];
  if (!node || !report) {
    return { tone: "neutral", severity: "none", hasNg: false, valueLabel: null };
  }

  const indices = flatIndicesForNode(nodes, nodeIndex);
  const countingSet = new Set(report.score.countingIndices);
  const nonCountingSet = new Set(report.score.nonCountingIndices);
  const inCounting = indices.some((i) => countingSet.has(i));
  const inNonCounting = indices.some((i) => nonCountingSet.has(i));

  const flat = flattenElements({ _tag: "Sequence", nodes: [node] });
  const hasNg = flat.some((el) => el.ref.number === "?");

  const copIds = new Set(flat.map((el) => el.ref.copId));
  let severity: BlockLintState["severity"] = "none";
  for (const diagnostic of report.diagnostics) {
    if (diagnostic.severity === "error" && copIds.has(diagnostic.message.split(" ")[0] ?? "")) {
      severity = "error";
      break;
    }
    if (
      diagnostic.severity === "warning" &&
      [...copIds].some((id) => diagnostic.message.includes(id))
    ) {
      severity = severity === "error" ? "error" : "warning";
    }
  }

  const resolved = indices
    .map((i) => report.context.resolved.elements[i])
    .filter((el): el is NonNullable<typeof el> => el !== undefined);
  const valueLabel =
    resolved.length === 1
      ? typeof resolved[0]!.value === "string"
        ? resolved[0]!.value
        : null
      : resolved.length > 1
        ? `${resolved.length} el`
        : null;

  return {
    tone: inCounting ? "counting" : inNonCounting ? "non-counting" : "neutral",
    severity,
    hasNg,
    valueLabel,
  };
};

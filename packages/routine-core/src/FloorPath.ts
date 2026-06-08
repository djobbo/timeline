import type { Corner, LineSegmentNode, Routine } from "./Routine.ts";

export type ResolvedFloorSegment = {
  readonly from: Corner;
  readonly to: Corner;
  readonly node: LineSegmentNode;
  readonly implicitFrom: boolean;
};

export const floorLineKey = (from: Corner, to: Corner): string => [from, to].sort().join("-");

export const isDiagonal = (from: Corner, to: Corner): boolean => {
  const key = floorLineKey(from, to);
  return key === "NW-SE" || key === "NE-SW";
};

export const collectFloorSegments = (routine: Routine): LineSegmentNode[] =>
  routine.nodes.filter((n): n is LineSegmentNode => n._tag === "LineSegment");

export const resolveFloorSegments = (
  segments: readonly LineSegmentNode[],
): { resolved: ResolvedFloorSegment[]; errors: ResolvedFloorSegmentError[] } => {
  const errors: ResolvedFloorSegmentError[] = [];
  const resolved: ResolvedFloorSegment[] = [];

  for (const node of segments) {
    const implicitFrom = node.fromImplicit === true || node.from === undefined;

    if (implicitFrom) {
      const prev = resolved.at(-1);
      if (!prev) {
        errors.push({
          code: "FLOOR_SEGMENT_IMPLICIT_START",
          message: "First floor segment must include a start corner",
          span: node.span,
        });
        continue;
      }
      if (prev.to === node.to) {
        errors.push({
          code: "FLOOR_SEGMENT_SAME_CORNER",
          message: `Floor segment starts and ends at ${node.to}`,
          span: node.span,
          from: prev.to,
          to: node.to,
        });
        continue;
      }
      resolved.push({ from: prev.to, to: node.to, node, implicitFrom: true });
      continue;
    }

    const prev = resolved.at(-1);
    if (prev && node.from !== prev.to) {
      errors.push({
        code: "FLOOR_SEGMENT_DISCONTINUITY",
        message: `Floor segment starts at ${node.from} but previous segment ended at ${prev.to}`,
        span: node.span,
        from: node.from,
        previousTo: prev.to,
      });
    }
    if (node.from === node.to) {
      errors.push({
        code: "FLOOR_SEGMENT_SAME_CORNER",
        message: `Floor segment starts and ends at ${node.from}`,
        span: node.span,
        from: node.from,
        to: node.to,
      });
      continue;
    }
    resolved.push({ from: node.from, to: node.to, node, implicitFrom: false });
  }

  return { resolved, errors };
};

export type ResolvedFloorSegmentError =
  | {
      readonly code: "FLOOR_SEGMENT_IMPLICIT_START";
      readonly message: string;
      readonly span?: LineSegmentNode["span"];
    }
  | {
      readonly code: "FLOOR_SEGMENT_DISCONTINUITY";
      readonly message: string;
      readonly span?: LineSegmentNode["span"];
      readonly from: Corner;
      readonly previousTo: Corner;
    }
  | {
      readonly code: "FLOOR_SEGMENT_SAME_CORNER";
      readonly message: string;
      readonly span?: LineSegmentNode["span"];
      readonly from: Corner;
      readonly to: Corner;
    };

export const sameDiagonalStreakViolations = (
  resolved: readonly ResolvedFloorSegment[],
): { streak: number; diagonal: string; segment: ResolvedFloorSegment }[] => {
  const violations: { streak: number; diagonal: string; segment: ResolvedFloorSegment }[] = [];
  let streak = 0;
  let streakKey: string | undefined;

  for (const segment of resolved) {
    if (!isDiagonal(segment.from, segment.to)) {
      streak = 0;
      streakKey = undefined;
      continue;
    }

    const key = floorLineKey(segment.from, segment.to);
    if (key === streakKey) {
      streak += 1;
    } else {
      streakKey = key;
      streak = 1;
    }

    if (streak >= 3) {
      violations.push({ streak, diagonal: key, segment });
    }
  }

  return violations;
};

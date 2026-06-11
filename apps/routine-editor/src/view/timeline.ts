import { Option } from "effect";
import type { Html } from "foldkit/html";
import { html } from "foldkit/html";
import type { RoutineNode } from "routine-core";
import { blockLintState } from "../lintOverlay.ts";
import type { Message, Model } from "../messages.ts";
import {
  MovedBlockToIndex,
  OpenedPicker,
  RequestedAppendConnection,
  RequestedAppendElement,
  RequestedAppendLineSegment,
  SelectedBlock,
} from "../messages.ts";

const formatSegmentPath = (node: Extract<RoutineNode, { _tag: "LineSegment" }>): string => {
  if (node.fromImplicit === true || node.from === undefined) return `→${node.to}`;
  return `${node.from}→${node.to}`;
};

const innerNodeLabel = (node: RoutineNode): string => {
  switch (node._tag) {
    case "Element":
      return node.ref.copId;
    case "Connection":
      return node.elements.map((el) => el.ref.copId).join(" + ");
    case "LineSegment":
      return node.elements.map(innerNodeLabel).join(", ");
  }
};

const blockClasses = (clientId: string, model: Model, nodeIndex: number): ReadonlyArray<string> => {
  const classes = ["timeline-block"];
  const selected = Option.getOrNull(model.selectedBlockId) === clientId;
  if (selected) classes.push("selected");

  const lint = blockLintState(
    Option.getOrNull(model.maybeReport) ?? undefined,
    model.routine.nodes,
    nodeIndex,
  );
  classes.push(`tone-${lint.tone}`);
  if (lint.severity !== "none") classes.push(`severity-${lint.severity}`);
  if (lint.hasNg) classes.push("has-ng");

  const node = model.routine.nodes[nodeIndex];
  if (node) classes.push(`kind-${node._tag.toLowerCase()}`);
  return classes;
};

const blockBody = (node: RoutineNode, lintValue: string | null): ReadonlyArray<Html | string> => {
  const h = html<Message>();

  switch (node._tag) {
    case "Element":
      return [
        h.span([h.Class("block-id")], [node.ref.copId]),
        lintValue ? h.span([h.Class("block-value")], [lintValue]) : "",
      ];
    case "Connection":
      return [
        h.div(
          [h.Class("connection-chain")],
          node.elements.flatMap((el, index) => {
            const parts: Html[] = [h.span([h.Class("connection-element")], [el.ref.copId])];
            if (index < node.elements.length - 1) {
              parts.push(h.span([h.Class("connection-plus")], ["+"]));
            }
            return parts;
          }),
        ),
        h.span([h.Class("block-kind-label")], ["connection"]),
      ];
    case "LineSegment":
      return [
        h.span([h.Class("segment-path")], [formatSegmentPath(node)]),
        h.div(
          [h.Class("segment-inner")],
          node.elements.map((inner) => h.span([h.Class("segment-chip")], [innerNodeLabel(inner)])),
        ),
      ];
  }
};

const gapInsert = (model: Model, index: number): Html => {
  const h = html<Message>();
  return h.button(
    [
      h.Class("timeline-gap"),
      h.Title("Add element here"),
      h.OnClick(OpenedPicker({ insertIndex: index })),
    ],
    ["+"],
  );
};

const blockView = (model: Model, node: RoutineNode, nodeIndex: number, clientId: string): Html => {
  const h = html<Message>();
  const lint = blockLintState(
    Option.getOrNull(model.maybeReport) ?? undefined,
    model.routine.nodes,
    nodeIndex,
  );

  return h.div(
    [
      h.Class(blockClasses(clientId, model, nodeIndex).join(" ")),
      h.Role("button"),
      h.Tabindex(0),
      h.AriaLabel(`${node._tag} ${innerNodeLabel(node)}`),
      h.OnClick(SelectedBlock({ clientId })),
    ],
    blockBody(node, lint.valueLabel),
  );
};

export const timelineToolbar = (model: Model): Html => {
  const h = html<Message>();
  return h.div(
    [h.Class("timeline-toolbar")],
    [
      h.button([h.Class("toolbar-btn"), h.OnClick(RequestedAppendElement({}))], ["+ Element"]),
      model.apparatus !== "VT"
        ? h.button(
            [h.Class("toolbar-btn"), h.OnClick(RequestedAppendConnection({}))],
            ["+ Connection"],
          )
        : "",
      model.apparatus === "FX"
        ? h.button(
            [h.Class("toolbar-btn"), h.OnClick(RequestedAppendLineSegment({}))],
            ["+ Floor segment"],
          )
        : "",
    ],
  );
};

export const timelineView = (model: Model): Html => {
  const h = html<Message>();

  const blocks = model.routine.nodes.flatMap((node, index) => {
    const clientId = model.blockIds[index] ?? `missing-${index}`;
    return [gapInsert(model, index), blockView(model, node, index, clientId)];
  });

  const emptyState =
    model.routine.nodes.length === 0
      ? h.button(
          [h.Class("timeline-empty"), h.OnClick(OpenedPicker({ insertIndex: 0 }))],
          ["Add first element"],
        )
      : "";

  return h.section(
    [h.Class("timeline-panel")],
    [
      timelineToolbar(model),
      h.div(
        [
          h.Id("timeline-strip"),
          h.Class("timeline-strip"),
          ...(Option.isSome(model.selectedBlockId) ? [h.Class("has-selection")] : []),
        ],
        [...blocks, gapInsert(model, model.routine.nodes.length), emptyState],
      ),
      Option.isSome(model.selectedBlockId)
        ? h.p([h.Class("move-hint")], ["Select a position gap to move, or use inspector arrows."])
        : "",
    ],
  );
};

export const timelineMoveTargetGaps = (model: Model): ReadonlyArray<Html> => {
  const h = html<Message>();
  const clientId = Option.getOrNull(model.selectedBlockId);
  if (!clientId) return [];
  const fromIndex = model.blockIds.indexOf(clientId);
  if (fromIndex < 0) return [];

  return Array.from({ length: model.routine.nodes.length + 1 }, (_, toIndex) => {
    if (toIndex === fromIndex || toIndex === fromIndex + 1) return "";
    return h.button(
      [h.Class("move-target"), h.OnClick(MovedBlockToIndex({ clientId, toIndex }))],
      [`Move here (${toIndex})`],
    );
  }).filter(Boolean) as Html[];
};

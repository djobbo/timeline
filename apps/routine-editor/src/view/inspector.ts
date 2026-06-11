import { Option } from "effect";
import type { Html } from "foldkit/html";
import { html } from "foldkit/html";
import type { Corner, RoutineNode } from "routine-core";
import { blockIndexForId } from "../blockRegistry.ts";
import type { Message, Model } from "../messages.ts";
import {
  MergedBlockWithNext,
  MovedBlockLeft,
  MovedBlockRight,
  RemovedBlock,
  SplitConnectionBlock,
  UpdatedElementRef,
  UpdatedLineSegmentCorners,
} from "../messages.ts";
import { timelineMoveTargetGaps } from "./timeline.ts";

const corners: Corner[] = ["NW", "NE", "SW", "SE"];

const inspectorNode = (node: RoutineNode, clientId: string): Html => {
  const h = html<Message>();

  switch (node._tag) {
    case "Element":
      return h.label(
        [h.Class("inspector-field")],
        [
          "Element ID",
          h.input([
            h.Class("inspector-input"),
            h.Value(node.ref.copId),
            h.OnInput((copIdInput) => UpdatedElementRef({ clientId, copIdInput })),
          ]),
        ],
      );

    case "Connection":
      return h.div(
        [h.Class("inspector-connection")],
        [
          h.p([], ["Connection elements"]),
          ...node.elements.map((el, index) =>
            h.label(
              [h.Class("inspector-field")],
              [
                `Element ${index + 1}`,
                h.input([
                  h.Class("inspector-input"),
                  h.Value(el.ref.copId),
                  h.OnInput((copIdInput) =>
                    UpdatedElementRef({
                      clientId,
                      copIdInput,
                      connectionElementIndex: index,
                    }),
                  ),
                ]),
              ],
            ),
          ),
          node.elements.length >= 2
            ? h.button(
                [
                  h.Class("inspector-btn"),
                  h.OnClick(SplitConnectionBlock({ clientId, afterIndex: 0 })),
                ],
                ["Split after first"],
              )
            : "",
        ],
      );

    case "LineSegment":
      return h.div(
        [h.Class("inspector-segment")],
        [
          h.label(
            [h.Class("inspector-field")],
            [
              "From corner",
              h.select(
                [
                  h.OnChange((value) =>
                    UpdatedLineSegmentCorners({
                      clientId,
                      from: value === "" ? undefined : (value as Corner),
                      to: node.to,
                    }),
                  ),
                ],
                [
                  h.option([h.Value("")], ["(implicit)"]),
                  ...corners.map((corner) =>
                    h.option(
                      [h.Value(corner), ...(node.from === corner ? [h.Selected(true)] : [])],
                      [corner],
                    ),
                  ),
                ],
              ),
            ],
          ),
          h.label(
            [h.Class("inspector-field")],
            [
              "To corner",
              h.select(
                [
                  h.OnChange((value) =>
                    UpdatedLineSegmentCorners({
                      clientId,
                      from: node.from,
                      to: value as Corner,
                    }),
                  ),
                ],
                corners.map((corner) =>
                  h.option(
                    [h.Value(corner), ...(node.to === corner ? [h.Selected(true)] : [])],
                    [corner],
                  ),
                ),
              ),
            ],
          ),
          ...node.elements.flatMap((inner, index) => {
            if (inner._tag !== "Element") return [];
            return [
              h.label(
                [h.Class("inspector-field")],
                [
                  `Inner ${index + 1}`,
                  h.input([
                    h.Class("inspector-input"),
                    h.Value(inner.ref.copId),
                    h.OnInput((copIdInput) =>
                      UpdatedElementRef({
                        clientId,
                        copIdInput,
                        segmentInnerIndex: index,
                      }),
                    ),
                  ]),
                ],
              ),
            ];
          }),
        ],
      );
  }
};

export const inspectorView = (model: Model): Html => {
  const h = html<Message>();

  return Option.match(model.selectedBlockId, {
    onNone: () =>
      h.section(
        [h.Id("inspector-panel"), h.Class("inspector-panel empty")],
        [h.p([], ["Select a block to inspect and edit."])],
      ),
    onSome: (clientId) => {
      const index = blockIndexForId(model.blockIds, clientId);
      const node = index === undefined ? undefined : model.routine.nodes[index];
      if (index === undefined || !node) {
        return h.section(
          [h.Id("inspector-panel"), h.Class("inspector-panel empty")],
          [h.p([], ["Block not found."])],
        );
      }

      const hasNext = index < model.routine.nodes.length - 1;
      const canMerge =
        hasNext &&
        node._tag !== "LineSegment" &&
        model.routine.nodes[index + 1]?._tag !== "LineSegment" &&
        model.apparatus !== "VT";

      return h.section(
        [h.Id("inspector-panel"), h.Class("inspector-panel")],
        [
          h.h2([], ["Inspector"]),
          h.p([h.Class("inspector-kind")], [node._tag]),
          inspectorNode(node, clientId),
          h.div(
            [h.Class("inspector-actions")],
            [
              h.button(
                [h.Class("inspector-btn"), h.OnClick(MovedBlockLeft({ clientId }))],
                ["← Move"],
              ),
              h.button(
                [h.Class("inspector-btn"), h.OnClick(MovedBlockRight({ clientId }))],
                ["Move →"],
              ),
              canMerge
                ? h.button(
                    [h.Class("inspector-btn"), h.OnClick(MergedBlockWithNext({ clientId }))],
                    ["Connect with next"],
                  )
                : "",
              h.button(
                [h.Class("inspector-btn danger"), h.OnClick(RemovedBlock({ clientId }))],
                ["Remove"],
              ),
            ],
          ),
          h.div([h.Class("move-targets")], timelineMoveTargetGaps(model)),
        ],
      );
    },
  });
};

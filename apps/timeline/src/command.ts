import { Effect, Schema as S } from "effect";
import { Command } from "foldkit";
import { afterPaint } from "foldkit/render";

import { DRAG_HOLD_MS } from "./constant.ts";
import { Clip } from "./domain/clip.ts";
import {
  measureGhostAnchorTop,
  measureTimelinePanXFromDom,
  timelineScrollLeftForStartAtCenterInViewport,
} from "./dom/measure.ts";
import {
  ElapsedDragHold,
  GeneratedClipId,
  SetTimelineScrollLeft,
  TimelinePanAdjusted,
} from "./message.ts";

export const GenerateClipId = Command.define(
  "GenerateClipId",
  { duration: S.Number },
  GeneratedClipId,
)(({ duration }) => Effect.sync(() => GeneratedClipId({ id: crypto.randomUUID(), duration })));

export const ActivateDragAfterHold = Command.define(
  "ActivateDragAfterHold",
  {
    version: S.Number,
    itemId: S.String,
    clientX: S.Number,
  },
  ElapsedDragHold,
)(({ version, itemId, clientX }) =>
  Effect.gen(function* () {
    yield* Effect.sleep(DRAG_HOLD_MS);
    yield* afterPaint;
    const ghostAnchorTop = yield* Effect.sync(() => measureGhostAnchorTop(itemId));
    const panX = yield* Effect.sync(() => measureTimelinePanXFromDom(clientX));
    return ElapsedDragHold({ version, clientX, panX, ghostAnchorTop });
  }),
);

export const PrecomputeTimelinePan = Command.define(
  "PrecomputeTimelinePan",
  {
    clientX: S.Number,
  },
  TimelinePanAdjusted,
)(({ clientX }) =>
  Effect.gen(function* () {
    yield* afterPaint;
    return yield* Effect.sync(() =>
      TimelinePanAdjusted({ panX: measureTimelinePanXFromDom(clientX) }),
    );
  }),
);

export const CenterTimelineAtZero = Command.define(
  "CenterTimelineAtZero",
  {
    clips: S.Array(Clip),
    zoom: S.Number,
  },
  SetTimelineScrollLeft,
)(({ clips, zoom }) =>
  Effect.gen(function* () {
    yield* afterPaint;
    return SetTimelineScrollLeft({
      scrollLeft: timelineScrollLeftForStartAtCenterInViewport(clips, zoom),
    });
  }),
);

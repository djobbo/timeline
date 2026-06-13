import { Story, Ui } from "foldkit";
import { Option } from "effect";
import { describe, expect, test } from "vite-plus/test";
import {
  DRAG_MOVEMENT_THRESHOLD_PX,
  DROP_PLACEHOLDER_ID,
  MIN_CLIP_DURATION,
  PAN_INERTIA_FRICTION,
  PAN_INERTIA_MIN_VELOCITY,
  TIMELINE_CLIP_PADDING_X_PX,
  TIMELINE_UNITS_PER_SECOND,
  clampTimelineScrollLeft,
  clipLayoutStyle,
  clampDragTimelineScrollLeft,
  dragEdgeAutoScrollDelta,
  dragEdgeAutoScrollFactor,
  dragTimelineScrollBounds,
  maybeDragEdgeDropTarget,
  dragClipLayoutX,
  dragClipSizePx,
  dragPlaceholderLayoutX,
  dragPointerClientX,
  dragTimelineLayerScrollX,
  dragTimelineTrackPanX,
  initialDragTimelinePanX,
  nextDragEdgeAutoScroll,
  normalClipLayoutX,
  dragSourceIndex,
  dragTrackContentWidth,
  dragTrackLayoutIndexes,
  formatTimelineTimeLabel,
  ghostPositionStyle,
  initialTimelinePanSession,
  isDragModeActive,
  makeClip,
  measureTimelinePanX,
  normalizeFirstClipStartTime,
  packClipsFromZero,
  repackClipsBackward,
  repackClipsForward,
  resizeClipAtPointer,
  tickTimelinePanInertia,
  timeToLayoutX,
  timelineContentWidth,
  timelineExtentUnits,
  timelineLayerClass,
  timelinePanPointerDown,
  timelineScaleSeconds,
  timelineScrollBounds,
  timelineScrollLeftForClipStartAtPointer,
  timelineScrollLeftForStartAtCenter,
} from "../src/logic.ts";
import {
  ClickedTimelineBackground as DeselectAllClips,
  ClickedClip as SelectClip,
  ClickedRemoveClip as RemoveClip,
  ElapsedDragHold,
  EndedTimelinePan,
  GeneratedClipId,
  MovedClipResize,
  MovedDuringClipPress,
  MovedTimelinePan,
  PressedClip,
  ReleasedClip,
  StartedTimelinePan,
  GotClipsDragAndDropMessage,
  TickDragEdgeAutoScroll,
  TickTimelinePanInertia,
  createTestModel,
  dragTimelineTrackStyle,
  ghostStyle,
  update,
} from "../src/main.ts";

const viewportWidth = 800;
const zoom = 1;

const mountTimelineViewport = (width: number): void => {
  document.body.innerHTML = `<div class="timeline-viewport" style="width:${width}px;height:4rem"></div>`;
};

const clipA = makeClip("a", 100, { startTime: 0 });
const clipB = makeClip("b", 150, { startTime: 100 });
const clipC = makeClip("c", 80, { startTime: 250 });

describe("timeline logic", () => {
  describe("clip packing and CRUD", () => {
    test("packClipsFromZero places clips back-to-back from time 0", () => {
      const packed = packClipsFromZero([makeClip("1", 250), makeClip("2", 200)]);
      expect(packed[0]?.startTime).toBe(0);
      expect(packed[1]?.startTime).toBe(250);
    });

    test("normalizeFirstClipStartTime shifts timeline when first clip starts after 0", () => {
      const { clips, timeShift } = normalizeFirstClipStartTime([
        makeClip("1", 100, { startTime: 50 }),
        makeClip("2", 100, { startTime: 150 }),
      ]);
      expect(timeShift).toBe(50);
      expect(clips[0]?.startTime).toBe(0);
      expect(clips[1]?.startTime).toBe(100);
    });
  });

  describe("selection", () => {
    test("SelectClip selects one clip and deselects others", () => {
      Story.story(
        update,
        Story.with(createTestModel()),
        Story.message(SelectClip({ id: "2" })),
        Story.model((model) => {
          expect(model.clips.find((clip) => clip.id === "2")?.selected).toBe(true);
          expect(model.clips.find((clip) => clip.id === "1")?.selected).toBeFalsy();
        }),
      );
    });

    test("DeselectAllClips clears selection", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            clips: packClipsFromZero([makeClip("1", 250, { selected: true }), makeClip("2", 200)]),
          }),
        ),
        Story.message(DeselectAllClips()),
        Story.model((model) => {
          expect(model.clips.every((clip) => !clip.selected)).toBe(true);
        }),
      );
    });
  });

  describe("hold-to-drag", () => {
    test("PressedClip starts pending press and schedules hold commands", () => {
      const [model, commands] = update(
        createTestModel(),
        PressedClip({
          itemId: "1",
          containerId: "timeline-clips",
          index: 0,
          screenX: 10,
          screenY: 20,
          clientX: 100,
          clientY: 200,
        }),
      );

      expect(Option.isSome(model.maybePendingClipPress)).toBe(true);
      expect(model.dragHoldVersion).toBe(1);
      expect(commands).toHaveLength(1);
    });

    test("ReleasedClip before hold clears pending press", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            maybePendingClipPress: Option.some({
              itemId: "1",
              containerId: "timeline-clips",
              index: 0,
              screenX: 10,
              screenY: 20,
              clientX: 100,
              clientY: 200,
            }),
          }),
        ),
        Story.message(ReleasedClip()),
        Story.model((model) => {
          expect(Option.isNone(model.maybePendingClipPress)).toBe(true);
        }),
      );
    });

    test("ElapsedDragHold ignores stale versions", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            dragHoldVersion: 2,
            maybePendingClipPress: Option.some({
              itemId: "1",
              containerId: "timeline-clips",
              index: 0,
              screenX: 10,
              screenY: 20,
              clientX: 100,
              clientY: 200,
            }),
          }),
        ),
        Story.message(ElapsedDragHold({ version: 1, clientX: 100, panX: 0, ghostAnchorTop: 300 })),
        Story.model((model) => {
          expect(Option.isSome(model.maybePendingClipPress)).toBe(true);
        }),
      );
    });
  });

  describe("drag mode and dual timeline layout", () => {
    test("isDragModeActive is true for Pending drag state", () => {
      expect(isDragModeActive("Pending")).toBe(true);
      expect(isDragModeActive("Idle")).toBe(false);
    });

    test("dragTrackLayoutIndexes inserts placeholder at target index", () => {
      const layout = dragTrackLayoutIndexes(["a", "b", "c"], 1);
      expect(layout.get("a")).toBe(0);
      expect(layout.get(DROP_PLACEHOLDER_ID)).toBe(1);
      expect(layout.get("b")).toBe(2);
      expect(layout.get("c")).toBe(3);
    });

    test("drag timeline uses fixed clip width layout", () => {
      expect(dragClipLayoutX(0)).toBe(TIMELINE_CLIP_PADDING_X_PX);
      expect(dragClipLayoutX(1)).toBe(TIMELINE_CLIP_PADDING_X_PX + dragClipSizePx().width + 4);
    });

    test("dragTimelineTrackStyle applies pan and drag scroll offset", () => {
      const model = createTestModel({ timelinePanX: 42, timelineDragScrollLeft: 10 });
      expect(dragTimelineTrackStyle(model, 3)).toEqual({
        transform: "translateX(32px)",
        minWidth: `${dragTrackContentWidth(3)}px`,
      });
    });

    test("timeline layers toggle active/inactive classes", () => {
      expect(timelineLayerClass(true)).toContain("timeline-layer-active");
      expect(timelineLayerClass(false)).toContain("timeline-layer-inactive");
    });
  });

  describe("ghost clip positioning", () => {
    test("ghost is centered horizontally on pointer X", () => {
      const style = ghostPositionStyle(200, 120);
      const { width } = dragClipSizePx();
      expect(style.transform).toBe(`translate3d(${200 - width / 2}px, 120px, 0)`);
      expect(style.position).toBe("fixed");
    });

    test("ghostStyle appears in Pending drag state with anchor", () => {
      const model = createTestModel({
        maybeDragGhostAnchor: Option.some({ anchorTop: 100, anchorClientX: 150 }),
        clipsDragAndDrop: {
          ...Ui.DragAndDrop.init({ id: "clips-drag-and-drop", orientation: "Horizontal" }),
          dragState: {
            _tag: "Pending",
            itemId: "1",
            containerId: "timeline-clips",
            index: 0,
            origin: { screenX: 0, screenY: 0 },
          },
        },
      });

      expect(Option.isSome(ghostStyle(model))).toBe(true);
    });
  });

  describe("drag pan offset under placeholder", () => {
    test("initialDragTimelinePanX aligns ghost center to placeholder at drag start", () => {
      const layoutX = dragPlaceholderLayoutX(["a", "b"], 1);
      const { width } = dragClipSizePx();
      const viewportLeft = 100;
      const clientX = 400;
      const panX = initialDragTimelinePanX(clientX, layoutX, viewportLeft);
      const placeholderCenter = viewportLeft + layoutX + panX + width / 2;
      expect(placeholderCenter).toBeCloseTo(clientX, 5);
    });

    test("measureTimelinePanX aligns placeholder center to pointer", () => {
      const placeholderLeft = 300;
      const clientX = 400;
      const trackPanX = 10;
      const panX = measureTimelinePanX(clientX, trackPanX, Option.some(placeholderLeft));
      const { width } = dragClipSizePx();
      expect(panX).toBe(trackPanX + (clientX - (placeholderLeft + width / 2)));
    });
  });

  describe("time scale", () => {
    test("timelineScaleSeconds covers clip extent in seconds", () => {
      const extent = timelineExtentUnits([clipA, clipB, clipC]);
      expect(timelineScaleSeconds(extent)).toEqual([0, 1, 2, 3, 4]);
    });

    test("0s aligns to timeline padding", () => {
      expect(timeToLayoutX(0, zoom)).toBe(TIMELINE_CLIP_PADDING_X_PX);
    });

    test("formatTimelineTimeLabel renders second markers", () => {
      expect(formatTimelineTimeLabel(2)).toBe("2s");
    });

    test("timeline content width covers scale and clips", () => {
      const clips = [clipA, clipB];
      expect(timelineContentWidth(clips, zoom)).toBeGreaterThanOrEqual(
        timeToLayoutX(timelineExtentUnits(clips), zoom),
      );
    });
  });

  describe("clip resize", () => {
    const resizeSession = (edge: "Left" | "Right", clipIndex: number, clip: Clip) => ({
      clipId: clip.id,
      clipIndex,
      edge,
      anchorStartTime: clip.startTime,
      anchorEndTime: clip.startTime + clip.duration,
      anchorClientX: 100,
      anchorScrollLeft: 0,
    });

    test("right edge resize grows duration without changing other clip durations", () => {
      const clips = packClipsFromZero([clipA, clipB]);
      const { clips: nextClips } = resizeClipAtPointer(
        clips,
        { ...resizeSession("Right", 0, clips[0]!), anchorClientX: 100 },
        150,
        zoom,
      );
      expect(nextClips[0]?.duration).toBe(150);
      expect(nextClips[1]?.duration).toBe(clipB.duration);
      expect(nextClips[1]?.startTime).toBe(150);
    });

    test("left edge resize slides clip without changing neighbor durations", () => {
      const clips = packClipsFromZero([clipA, clipB]);
      const { clips: nextClips } = resizeClipAtPointer(
        clips,
        { ...resizeSession("Left", 1, clips[1]!), anchorClientX: 200 },
        250,
        zoom,
      );
      expect(nextClips[0]?.duration).toBe(clipA.duration);
      expect(nextClips[1]?.duration).toBe(100);
      expect(nextClips[0]?.startTime + nextClips[0]!.duration).toBe(nextClips[1]?.startTime);
    });

    test("resize respects minimum clip duration", () => {
      const clips = packClipsFromZero([makeClip("a", MIN_CLIP_DURATION)]);
      const { clips: nextClips } = resizeClipAtPointer(
        clips,
        { ...resizeSession("Right", 0, clips[0]!), anchorClientX: 100 },
        -200,
        zoom,
      );
      expect(nextClips[0]?.duration).toBe(MIN_CLIP_DURATION);
    });

    test("MovedClipResize shifts scroll when first clip start normalizes", () => {
      const clips = packClipsFromZero([makeClip("a", 100), makeClip("b", 100)]);
      Story.story(
        update,
        Story.with(
          createTestModel({
            clips,
            maybeClipResize: Option.some({
              clipId: "a",
              clipIndex: 0,
              edge: "Left",
              anchorStartTime: 0,
              anchorEndTime: 100,
              anchorClientX: 100,
              anchorScrollLeft: 50,
            }),
          }),
        ),
        Story.message(MovedClipResize({ clientX: 50 })),
        Story.model((model) => {
          expect(model.clips[0]?.startTime).toBe(0);
        }),
      );
    });
  });

  describe("repack helpers", () => {
    test("repackClipsForward keeps clips contiguous after index", () => {
      const clips = packClipsFromZero([clipA, clipB, clipC]);
      const repacked = repackClipsForward(
        [{ ...clips[0]!, duration: 200 }, clips[1]!, clips[2]!],
        0,
      );
      expect(repacked[1]?.startTime).toBe(200);
      expect(repacked[2]?.startTime).toBe(350);
    });

    test("repackClipsBackward keeps clips contiguous before index", () => {
      const clips = packClipsFromZero([clipA, clipB, clipC]);
      const repacked = repackClipsBackward(
        [clips[0]!, { ...clips[1]!, startTime: 120 }, clips[2]!],
        1,
      );
      expect(repacked[0]?.startTime + repacked[0]!.duration).toBe(repacked[1]?.startTime);
    });
  });

  describe("pan vs drag threshold on clip press", () => {
    test("small movement during hold keeps pending press", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            maybePendingClipPress: Option.some({
              itemId: "1",
              containerId: "timeline-clips",
              index: 0,
              screenX: 10,
              screenY: 20,
              clientX: 100,
              clientY: 200,
            }),
          }),
        ),
        Story.message(
          MovedDuringClipPress({
            clientX: 100 + DRAG_MOVEMENT_THRESHOLD_PX,
            clientY: 200,
            timestamp: 1,
          }),
        ),
        Story.model((model) => {
          expect(Option.isSome(model.maybePendingClipPress)).toBe(true);
          expect(Option.isNone(model.maybeTimelinePan)).toBe(true);
        }),
      );
    });

    test("movement beyond threshold starts timeline pan instead of drag", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            timelineScrollLeft: 20,
            maybePendingClipPress: Option.some({
              itemId: "1",
              containerId: "timeline-clips",
              index: 0,
              screenX: 10,
              screenY: 20,
              clientX: 100,
              clientY: 200,
            }),
          }),
        ),
        Story.message(
          MovedDuringClipPress({
            clientX: 100 + DRAG_MOVEMENT_THRESHOLD_PX + 1,
            clientY: 200,
            timestamp: 1,
          }),
        ),
        Story.model((model) => {
          expect(Option.isNone(model.maybePendingClipPress)).toBe(true);
          expect(Option.isSome(model.maybeTimelinePan)).toBe(true);
          expect(model.suppressNextClipClick).toBe(true);
        }),
      );
    });
  });

  describe("timeline pan and scroll bounds", () => {
    test("StartedTimelinePan opens pan session on pan surface click", () => {
      Story.story(
        update,
        Story.with(createTestModel()),
        Story.message(StartedTimelinePan({ clientX: 200, timestamp: 1 })),
        Story.model((model) => {
          expect(Option.isSome(model.maybeTimelinePan)).toBe(true);
        }),
      );
    });

    test("MovedTimelinePan scrolls relative to anchor", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            timelineScrollLeft: 10,
            maybeTimelinePan: Option.some(initialTimelinePanSession(200, 10, 0)),
          }),
        ),
        Story.message(MovedTimelinePan({ clientX: 180, timestamp: 1 })),
        Story.model((model) => {
          expect(model.timelineScrollLeft).toBe(30);
        }),
      );
    });

    test("scroll bounds allow 0s and end to reach viewport center", () => {
      const clips = packClipsFromZero([makeClip("a", TIMELINE_UNITS_PER_SECOND * 3)]);
      const bounds = timelineScrollBounds(clips, zoom, viewportWidth);
      expect(bounds.minScrollLeft).toBe(TIMELINE_CLIP_PADDING_X_PX - viewportWidth / 2);
      expect(bounds.maxScrollLeft).toBeGreaterThan(bounds.minScrollLeft);
    });

    test("init centers 0s in viewport", () => {
      const clips = packClipsFromZero([makeClip("a", 200)]);
      const scrollLeft = timelineScrollLeftForStartAtCenter(clips, zoom, viewportWidth);
      expect(scrollLeft).toBe(TIMELINE_CLIP_PADDING_X_PX - viewportWidth / 2);
    });

    test("clampTimelineScrollLeft respects bounds", () => {
      const clips = packClipsFromZero([makeClip("a", 200)]);
      const { minScrollLeft } = timelineScrollBounds(clips, zoom, viewportWidth);
      expect(clampTimelineScrollLeft(minScrollLeft - 100, clips, zoom, viewportWidth)).toBe(
        minScrollLeft,
      );
    });
  });

  describe("drag edge auto scroll", () => {
    test("dragEdgeAutoScrollDelta is zero away from viewport edges", () => {
      expect(dragEdgeAutoScrollDelta(500, 100, 800)).toBe(0);
    });

    test("dragEdgeAutoScrollFactor is null outside the edge threshold", () => {
      expect(dragEdgeAutoScrollFactor(48, 48)).toBeNull();
      expect(dragEdgeAutoScrollFactor(0, 48)).toBe(1);
      expect(dragEdgeAutoScrollFactor(-20, 48)).toBe(1);
    });

    test("dragEdgeAutoScrollFactor grows exponentially closer to the edge", () => {
      const midZone = dragEdgeAutoScrollFactor(24, 48, 2.5)!;
      const nearEdge = dragEdgeAutoScrollFactor(4, 48, 2.5)!;
      expect(nearEdge).toBeGreaterThan(midZone);
      expect(midZone).toBeGreaterThan(0);
    });

    test("dragEdgeAutoScrollDelta is slow mid-zone and faster at the edge", () => {
      const midZone = dragEdgeAutoScrollDelta(124, 100, 800, 48, 6, 2.5);
      const nearEdge = dragEdgeAutoScrollDelta(104, 100, 800, 48, 6, 2.5);
      expect(Math.abs(nearEdge)).toBeGreaterThan(Math.abs(midZone));
      expect(Math.abs(midZone)).toBeLessThan(6);
    });

    test("TickDragEdgeAutoScroll is ignored outside drag", () => {
      Story.story(
        update,
        Story.with(createTestModel()),
        Story.message(TickDragEdgeAutoScroll()),
        Story.model((model) => {
          expect(model.timelineScrollLeft).toBe(0);
          expect(model.timelineDragScrollLeft).toBe(0);
          expect(model.timelinePanX).toBe(0);
        }),
      );
    });

    test("dragTimelineLayerScrollX cancels frozen normal timeline scroll", () => {
      expect(dragTimelineLayerScrollX(100)).toBe(100);
    });

    test("dragTimelineScrollBounds account for pan offset and drag track width", () => {
      const bounds = dragTimelineScrollBounds(5, 200, 40);
      expect(bounds.minScrollLeft).toBe(0);
      expect(bounds.maxScrollLeft).toBeGreaterThan(0);
      expect(clampDragTimelineScrollLeft(-50, 5, 200, 40)).toBe(0);
      expect(dragTimelineScrollBounds(5, 200, -300).maxScrollLeft).toBe(0);
    });

    test("maybeDragEdgeDropTarget pins first and last insertion indexes", () => {
      expect(maybeDragEdgeDropTarget(110, 100, 800, "timeline-clips", 2)).toEqual({
        containerId: "timeline-clips",
        index: 0,
      });
      expect(maybeDragEdgeDropTarget(890, 100, 800, "timeline-clips", 2)).toEqual({
        containerId: "timeline-clips",
        index: 2,
      });
      expect(maybeDragEdgeDropTarget(500, 100, 800, "timeline-clips", 2)).toBeNull();
    });

    test("dragTimelineTrackPanX applies drag scroll on the track only", () => {
      expect(dragTimelineTrackPanX(42, 10)).toBe(32);
      expect(dragTimelineTrackPanX(-20, 0)).toBe(-20);
    });

    test("nextDragEdgeAutoScroll does not scroll away from edges", () => {
      const atCenter = nextDragEdgeAutoScroll(0, 0, 500, 100, 800, 5);
      expect(atCenter.appliedDelta).toBe(0);
      expect(atCenter.nextDragScrollLeft).toBe(0);
    });

    test("nextDragEdgeAutoScroll scrolls near the right edge with pan-aware bounds", () => {
      const { appliedDelta, nextDragScrollLeft } = nextDragEdgeAutoScroll(0, 40, 290, 100, 200, 8);
      expect(appliedDelta).toBeGreaterThan(0);
      expect(nextDragScrollLeft).toBe(appliedDelta);
    });

    test("nextDragEdgeAutoScroll respects pan offset when clamping max scroll", () => {
      const withoutPan = dragTimelineScrollBounds(8, 200, 0).maxScrollLeft;
      const withPan = dragTimelineScrollBounds(8, 200, 40).maxScrollLeft;
      expect(withPan).toBeGreaterThan(withoutPan);
      expect(withPan).toBeGreaterThan(0);
    });

    test("TickDragEdgeAutoScroll updates drag scroll and edge drop target while dragging", () => {
      mountTimelineViewport(200);

      Story.story(
        update,
        Story.with(
          createTestModel({
            timelinePanX: 20,
            timelineDragScrollLeft: 0,
            clips: packClipsFromZero([
              makeClip("1", 100),
              makeClip("2", 100),
              makeClip("3", 100),
              makeClip("4", 100),
              makeClip("5", 100),
              makeClip("6", 100),
              makeClip("7", 100),
              makeClip("8", 100),
            ]),
            clipsDragAndDrop: {
              ...Ui.DragAndDrop.init({
                id: "clips-drag-and-drop",
                orientation: "Horizontal",
              }),
              dragState: {
                _tag: "Dragging",
                itemId: "1",
                sourceContainerId: "timeline-clips",
                sourceIndex: 0,
                origin: { screenX: 0, screenY: 0 },
                current: { clientX: 290, clientY: 100 },
                maybeDropTarget: Option.none(),
              },
            },
          }),
        ),
        Story.message(TickDragEdgeAutoScroll()),
        Story.model((model) => {
          expect(model.timelineDragScrollLeft).toBeGreaterThan(0);
          expect(model.timelinePanX).toBe(20);
          expect(
            Option.match(Ui.DragAndDrop.maybeDropTarget(model.clipsDragAndDrop), {
              onNone: () => -1,
              onSome: ({ index }) => index,
            }),
          ).toBe(7);
        }),
      );
    });
  });

  describe("drag drop scroll", () => {
    test("timelineScrollLeftForClipStartAtPointer aligns clip start under pointer", () => {
      const clips = packClipsFromZero([makeClip("a", 100), makeClip("b", 150)]);
      const viewportLeft = 100;
      const clipIndex = 1;
      const clipStartX = normalClipLayoutX(clips, clipIndex, zoom);
      const clientX = viewportLeft + clipStartX - 50;

      const scrollLeft = timelineScrollLeftForClipStartAtPointer(
        clips,
        clipIndex,
        clientX,
        viewportLeft,
        zoom,
        viewportWidth,
      );

      expect(scrollLeft).toBe(50);
      expect(viewportLeft + clipStartX - scrollLeft).toBeCloseTo(clientX, 5);
    });

    test("dragPointerClientX prefers dragging pointer over ghost anchor", () => {
      expect(dragPointerClientX({ _tag: "Dragging", current: { clientX: 420 } }, 300)).toBe(420);
      expect(dragPointerClientX({ _tag: "Pending" }, 300)).toBe(300);
    });

    test("reorder scrolls normal timeline so dropped clip start is under pointer", () => {
      mountTimelineViewport(viewportWidth);

      const clips = packClipsFromZero([makeClip("1", 250), makeClip("2", 200)]);
      const pointerClientX = 500;
      const reorderedClips = packClipsFromZero([makeClip("2", 200), makeClip("1", 250)]);
      const viewportLeft = document
        .querySelector(".timeline-viewport")!
        .getBoundingClientRect().left;
      const expectedScroll = timelineScrollLeftForClipStartAtPointer(
        reorderedClips,
        1,
        pointerClientX,
        viewportLeft,
        zoom,
        viewportWidth,
      );

      Story.story(
        update,
        Story.with(
          createTestModel({
            zoom,
            clips,
            timelineScrollLeft: -300,
            timelinePanX: 15,
            timelineDragScrollLeft: 80,
            maybeDragGhostAnchor: Option.some({
              anchorTop: 200,
              anchorClientX: pointerClientX,
            }),
            clipsDragAndDrop: {
              ...Ui.DragAndDrop.init({
                id: "clips-drag-and-drop",
                orientation: "Horizontal",
              }),
              dragState: {
                _tag: "Dragging",
                itemId: "1",
                sourceContainerId: "timeline-clips",
                sourceIndex: 0,
                origin: { screenX: 0, screenY: 0 },
                current: { clientX: pointerClientX, clientY: 200 },
                maybeDropTarget: Option.some({
                  containerId: "timeline-clips",
                  index: 1,
                }),
              },
            },
          }),
        ),
        Story.message(GotClipsDragAndDropMessage({ message: Ui.DragAndDrop.ReleasedPointer() })),
        Story.model((model) => {
          const clipStartX = normalClipLayoutX(reorderedClips, 1, zoom);
          expect(model.clips.map((clip) => clip.id)).toEqual(["2", "1"]);
          expect(model.timelinePanX).toBe(0);
          expect(model.timelineDragScrollLeft).toBe(0);
          expect(model.timelineScrollLeft).toBe(expectedScroll);
          expect(viewportLeft + clipStartX - model.timelineScrollLeft).toBeCloseTo(
            pointerClientX,
            5,
          );
        }),
      );
    });
  });

  describe("pan inertia", () => {
    test("tickTimelinePanInertia decays velocity with friction", () => {
      const clips = packClipsFromZero([makeClip("a", 500)]);
      const first = tickTimelinePanInertia(100, -0.5, clips, zoom, viewportWidth);
      expect(first.velocity).toBeCloseTo(-0.5 * PAN_INERTIA_FRICTION, 5);
      expect(first.scrollLeft).toBeGreaterThan(100);
    });

    test("TickTimelinePanInertia message stops at minimum velocity", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            timelinePanInertiaVelocity: PAN_INERTIA_MIN_VELOCITY / 2,
          }),
        ),
        Story.message(TickTimelinePanInertia()),
        Story.model((model) => {
          expect(model.timelinePanInertiaVelocity).toBe(0);
        }),
      );
    });

    test("EndedTimelinePan stores velocity for inertia after movement", () => {
      Story.story(
        update,
        Story.with(
          createTestModel({
            maybeTimelinePan: Option.some({
              ...initialTimelinePanSession(100, 0, 0, true),
              lastClientX: 140,
              lastTimestamp: 16,
              velocityPxPerMs: -0.5,
            }),
          }),
        ),
        Story.message(EndedTimelinePan()),
        Story.model((model) => {
          expect(model.timelinePanInertiaVelocity).toBe(-0.5);
          expect(model.suppressNextClipClick).toBe(true);
        }),
      );
    });
  });

  describe("click suppression after pan", () => {
    test("SelectClip is ignored while suppressNextClipClick is set", () => {
      Story.story(
        update,
        Story.with(createTestModel({ suppressNextClipClick: true })),
        Story.message(SelectClip({ id: "1" })),
        Story.model((model) => {
          expect(model.suppressNextClipClick).toBe(false);
          expect(model.clips.find((clip) => clip.id === "1")?.selected).toBeFalsy();
        }),
      );
    });
  });

  describe("reorder via drag and drop", () => {
    test("reordered clips are repacked from time zero", () => {
      const clips = packClipsFromZero([makeClip("1", 250), makeClip("2", 200)]);
      const clip = clips.find((item) => item.id === "1")!;
      const reordered = [...clips];
      reordered.splice(0, 1);
      reordered.splice(1, 0, clip);
      const packed = packClipsFromZero(reordered);

      expect(packed[0]?.id).toBe("2");
      expect(packed[1]?.id).toBe("1");
      expect(packed[0]?.startTime).toBe(0);
      expect(packed[1]?.startTime).toBe(200);
    });
  });

  describe("clip add/remove messages", () => {
    test("AddClip appends and packs clips", () => {
      Story.story(
        update,
        Story.with(createTestModel()),
        Story.message(GeneratedClipId({ id: "3", duration: 120 })),
        Story.model((model) => {
          expect(model.clips).toHaveLength(3);
          expect(model.clips[2]?.startTime).toBe(450);
        }),
      );
    });

    test("RemoveClip removes and repacks clips", () => {
      Story.story(
        update,
        Story.with(createTestModel()),
        Story.message(RemoveClip({ id: "1" })),
        Story.model((model) => {
          expect(model.clips).toHaveLength(1);
          expect(model.clips[0]?.id).toBe("2");
          expect(model.clips[0]?.startTime).toBe(0);
        }),
      );
    });
  });

  describe("timeline pan pointer routing", () => {
    test("timelinePanPointerDown accepts left button only", () => {
      const message = timelinePanPointerDown(
        0,
        (args) => ({ _tag: "StartedTimelinePan", ...args }),
        100,
        1,
      );
      expect(Option.isSome(message)).toBe(true);
      expect(
        timelinePanPointerDown(1, (args) => ({ _tag: "StartedTimelinePan", ...args }), 100, 1),
      ).toEqual(Option.none());
    });
  });

  describe("layout helpers", () => {
    test("clipLayoutStyle uses translateX", () => {
      expect(clipLayoutStyle(120)).toEqual({ transform: "translateX(120px)" });
    });

    test("dragSourceIndex reads pending index", () => {
      expect(
        dragSourceIndex({
          _tag: "Pending",
          index: 2,
        }),
      ).toBe(2);
    });
  });
});

type Clip = import("../src/logic.ts").Clip;

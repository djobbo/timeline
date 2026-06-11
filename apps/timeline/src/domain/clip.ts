import { Schema as S } from "effect";

import { MIN_CLIP_DURATION } from "../constant.ts";

export const PreviewImage = S.Struct({
  url: S.String,
});

export const Clip = S.Struct({
  id: S.String,
  duration: S.Number,
  startTime: S.Number,
  selected: S.optionalKey(S.Boolean),
  hovered: S.optionalKey(S.Boolean),
  previewImage: PreviewImage,
});
export type Clip = typeof Clip.Type;

export const clipPreviewUrl = (id: string): string =>
  `https://picsum.photos/seed/${encodeURIComponent(id)}/1080/1080`;

export const makeClip = (
  id: string,
  duration: number,
  overrides: Partial<Omit<Clip, "id" | "duration">> = {},
): Clip =>
  Clip.make({
    id,
    duration,
    startTime: 0,
    previewImage: { url: clipPreviewUrl(id) },
    ...overrides,
  });

export const packClipsFromZero = (clips: readonly Clip[]): Clip[] => {
  let startTime = 0;
  return clips.map((clip) => {
    const packed = Clip.make({ ...clip, startTime });
    startTime += clip.duration;
    return packed;
  });
};

export const normalizeFirstClipStartTime = (
  clips: readonly Clip[],
): { clips: Clip[]; timeShift: number } => {
  if (clips.length === 0) {
    return { clips: [], timeShift: 0 };
  }

  const timeShift = clips[0]!.startTime;
  if (timeShift === 0) {
    return { clips: clips.map((clip) => Clip.make(clip)), timeShift: 0 };
  }

  return {
    clips: clips.map((clip) => Clip.make({ ...clip, startTime: clip.startTime - timeShift })),
    timeShift,
  };
};

const prefixDuration = (clips: readonly Clip[], index: number): number =>
  clips.slice(0, index).reduce((sum, clip) => sum + clip.duration, 0);

export const repackClipsForward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
  const nextClips = clips.map((clip) => Clip.make(clip));
  for (let index = fromIndex + 1; index < nextClips.length; index++) {
    const previousClip = nextClips[index - 1]!;
    nextClips[index] = Clip.make({
      ...nextClips[index]!,
      startTime: previousClip.startTime + previousClip.duration,
    });
  }
  return nextClips;
};

export const repackClipsBackward = (clips: readonly Clip[], fromIndex: number): Clip[] => {
  const nextClips = clips.map((clip) => Clip.make(clip));
  for (let index = fromIndex - 1; index >= 0; index--) {
    const nextClip = nextClips[index + 1]!;
    nextClips[index] = Clip.make({
      ...nextClips[index]!,
      startTime: nextClip.startTime - nextClips[index]!.duration,
    });
  }
  return nextClips;
};

export type ClipResizeSession = {
  readonly clipId: string;
  readonly clipIndex: number;
  readonly edge: "Left" | "Right";
  readonly anchorStartTime: number;
  readonly anchorEndTime: number;
  readonly anchorClientX: number;
  readonly anchorScrollLeft: number;
};

export const resizeClipAtPointer = (
  clips: readonly Clip[],
  session: ClipResizeSession,
  clientX: number,
  zoom: number,
): { clips: readonly Clip[]; timeShift: number } => {
  const deltaTime = (clientX - session.anchorClientX) / zoom;
  const anchorDuration = session.anchorEndTime - session.anchorStartTime;

  if (session.edge === "Right") {
    const duration = Math.max(MIN_CLIP_DURATION, anchorDuration + deltaTime);
    const nextClips = clips.map((clip) =>
      clip.id === session.clipId ? Clip.make({ ...clip, duration }) : clip,
    );
    return normalizeFirstClipStartTime(repackClipsForward(nextClips, session.clipIndex));
  }

  const minStartTime = prefixDuration(clips, session.clipIndex);
  const maxStartTime = session.anchorEndTime - MIN_CLIP_DURATION;
  const startTime = Math.min(
    Math.max(session.anchorStartTime + deltaTime, minStartTime),
    maxStartTime,
  );
  const duration = session.anchorEndTime - startTime;

  const nextClips = clips.map((clip) =>
    clip.id === session.clipId ? Clip.make({ ...clip, startTime, duration }) : clip,
  );
  return normalizeFirstClipStartTime(
    repackClipsForward(repackClipsBackward(nextClips, session.clipIndex), session.clipIndex),
  );
};

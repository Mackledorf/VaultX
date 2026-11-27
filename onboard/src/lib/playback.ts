import type { VideoEditRecipe } from '../types';

type VideoSegment = VideoEditRecipe['segments'][number];

export function shouldSeekScrubFrame(currentTime: number, targetTime: number, frameDuration: number, seeking: boolean, final = false) {
  const distance = Math.abs(targetTime - currentTime);
  return final ? distance > 0.000001 : !seeking && distance >= frameDuration;
}

export function getArrowScrubTime(
  time: number,
  direction: -1 | 1,
  frameDuration: number,
  segments: VideoSegment[],
  duration: number,
  reductionMode: boolean,
) {
  if (reductionMode) return Math.max(0, Math.min(duration, time));
  const first = segments[0];
  const last = segments[segments.length - 1];
  if (!first || !last) return null;
  const minimum = first.startTime;
  const maximum = Math.max(minimum, last.endTime - frameDuration);
  const requested = Math.max(minimum, Math.min(maximum, time));
  if (segments.some((segment) => requested >= segment.startTime && requested < segment.endTime)) return requested;
  if (direction > 0) return segments.find((segment) => segment.startTime > requested)?.startTime ?? maximum;
  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const previous = segments[index];
    if (previous.endTime <= requested) return Math.max(previous.startTime, previous.endTime - frameDuration);
  }
  return minimum;
}

export function sourceTimeToEditedTime(time: number, segments: VideoSegment[]) {
  let editedTime = 0;
  for (const segment of segments) {
    if (time >= segment.startTime && time < segment.endTime) {
      return editedTime + (time - segment.startTime) / segment.playbackRate;
    }
    editedTime += (segment.endTime - segment.startTime) / segment.playbackRate;
  }
  return null;
}

export type PlaybackTransition =
  | { type: 'rate'; playbackRate: number }
  | { type: 'seek'; time: number; playbackRate: number; segmentIndex: number };

export function getPlaybackTransition(
  mediaTime: number,
  frameDuration: number,
  segments: VideoSegment[],
): PlaybackTransition | null {
  if (!segments.length) return null;

  const segmentIndex = segments.findIndex(
    (segment) => mediaTime >= segment.startTime && mediaTime < segment.endTime,
  );
  if (segmentIndex < 0) {
    const nextSegmentIndex = segments.findIndex((segment) => segment.startTime > mediaTime);
    const targetIndex = nextSegmentIndex >= 0 ? nextSegmentIndex : 0;
    const target = segments[targetIndex];
    return {
      type: 'seek',
      time: target.startTime,
      playbackRate: target.playbackRate,
      segmentIndex: targetIndex,
    };
  }

  const current = segments[segmentIndex];
  if (mediaTime + frameDuration < current.endTime) {
    return { type: 'rate', playbackRate: current.playbackRate };
  }

  const nextIndex = segmentIndex + 1 < segments.length ? segmentIndex + 1 : 0;
  const next = segments[nextIndex];
  const boundaryTolerance = Math.max(frameDuration / 4, 0.001);
  if (Math.abs(next.startTime - current.endTime) <= boundaryTolerance) {
    return { type: 'rate', playbackRate: next.playbackRate };
  }

  return {
    type: 'seek',
    time: next.startTime,
    playbackRate: next.playbackRate,
    segmentIndex: nextIndex,
  };
}

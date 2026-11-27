import assert from 'node:assert/strict';
import test from 'node:test';
import { getArrowScrubTime, getPlaybackTransition, shouldSeekScrubFrame, sourceTimeToEditedTime } from './playback';

const segments = [
  { startTime: 0, endTime: 2, playbackRate: 1 },
  { startTime: 2, endTime: 4, playbackRate: 1.5 },
  { startTime: 6, endTime: 8, playbackRate: 0.8 },
];

test('coalesces pending and sub-frame scrub seeks but flushes the final target', () => {
  const frame = 1 / 30;
  assert.equal(shouldSeekScrubFrame(1, 1.1, frame, true), false);
  assert.equal(shouldSeekScrubFrame(1, 1.01, frame, false), false);
  assert.equal(shouldSeekScrubFrame(1, 1.1, frame, false), true);
  assert.equal(shouldSeekScrubFrame(1, 1.01, frame, true, true), true);
  assert.equal(shouldSeekScrubFrame(1, 1, frame, true, true), false);
});

test('held-arrow scrubbing skips gaps in either direction and stops at retained endpoints', () => {
  const frame = 1 / 30;
  assert.equal(getArrowScrubTime(4.5, 1, frame, segments, 10, false), 6);
  assert.equal(getArrowScrubTime(4.5, -1, frame, segments, 10, false), 4 - frame);
  assert.equal(getArrowScrubTime(-1, -1, frame, segments, 10, false), 0);
  assert.equal(getArrowScrubTime(10, 1, frame, segments, 10, false), 8 - frame);
  assert.equal(getArrowScrubTime(4.5, 1, frame, [], 10, true), 4.5);
  assert.equal(getArrowScrubTime(11, 1, frame, [], 10, true), 10);
  assert.equal(getArrowScrubTime(1, 1, frame, [], 10, false), null);
});

test('maps source positions to the encoded preview timeline across cuts and speeds', () => {
  assert.equal(sourceTimeToEditedTime(1, segments), 1);
  assert.equal(sourceTimeToEditedTime(3.5, segments), 3);
  assert.equal(sourceTimeToEditedTime(5, segments), null);
  assert.ok(Math.abs((sourceTimeToEditedTime(7, segments) ?? 0) - (2 + 2 / 1.5 + 1 / 0.8)) < 1e-10);
  assert.equal(sourceTimeToEditedTime(8, segments), null);
});

test('does not transition until the next source frame reaches the segment end', () => {
  assert.deepEqual(getPlaybackTransition(1.95, 1 / 30, segments), {
    type: 'rate',
    playbackRate: 1,
  });
});

test('changes playback speed at a contiguous boundary without seeking', () => {
  assert.deepEqual(getPlaybackTransition(1.99, 1 / 30, segments), {
    type: 'rate',
    playbackRate: 1.5,
  });
});

test('uses source-time frame deltas without multiplying by the clip playback rate', () => {
  const fastSegments = [
    { startTime: 0, endTime: 2, playbackRate: 2 },
    { startTime: 2, endTime: 4, playbackRate: 1 },
  ];
  assert.deepEqual(getPlaybackTransition(1.96, 0.02, fastSegments), {
    type: 'rate',
    playbackRate: 2,
  });
});

test('seeks to the next retained clip before playing a frame in the removed gap', () => {
  assert.deepEqual(getPlaybackTransition(3.99, 1 / 30, segments), {
    type: 'seek',
    time: 6,
    playbackRate: 0.8,
    segmentIndex: 2,
  });
});

test('wraps to the first clip at the end of the last retained clip', () => {
  assert.deepEqual(getPlaybackTransition(7.99, 1 / 30, segments), {
    type: 'seek',
    time: 0,
    playbackRate: 1,
    segmentIndex: 0,
  });
});

test('seeks out of an already-entered excluded range and handles empty sections', () => {
  assert.deepEqual(getPlaybackTransition(5, 1 / 30, segments), {
    type: 'seek',
    time: 6,
    playbackRate: 0.8,
    segmentIndex: 2,
  });
  assert.equal(getPlaybackTransition(5, 1 / 30, []), null);
});

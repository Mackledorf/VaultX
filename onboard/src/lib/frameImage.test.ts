import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCroppedFrame } from './frameImage';

test('crops rotated frames at source resolution and can scale saved-look thumbnails', () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousVideo = Object.getOwnPropertyDescriptor(globalThis, 'HTMLVideoElement');
  const canvases: Array<{
    width: number;
    height: number;
    context: {
      filter: string;
      imageSmoothingQuality: string;
      translate: (...args: number[]) => void;
      rotate: (...args: number[]) => void;
      drawImage: (...args: unknown[]) => void;
      calls: unknown[][];
    };
  }> = [];
  Object.defineProperty(globalThis, 'HTMLVideoElement', { configurable: true, value: class {} });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => {
        const calls: unknown[][] = [];
        const context = {
          filter: 'none',
          imageSmoothingQuality: 'low',
          translate: (...args: number[]) => calls.push(['translate', ...args]),
          rotate: (...args: number[]) => calls.push(['rotate', ...args]),
          drawImage: (...args: unknown[]) => calls.push(['drawImage', ...args]),
          calls,
        };
        const canvas = { width: 0, height: 0, context, getContext: () => context };
        canvases.push(canvas);
        return canvas;
      },
    },
  });
  try {
    const source: HTMLCanvasElement = Object.assign(Object.create(null), { width: 1600, height: 900 });
    const crop = { x: 0.1, y: 0.25, width: 0.8, height: 0.5 };
    const frame = createCroppedFrame(source, crop, 90);
    assert.deepEqual([frame.width, frame.height], [720, 800]);
    assert.deepEqual(canvases[0].context.calls.slice(0, 2), [['translate', 450, 800], ['rotate', Math.PI / 2]]);
    assert.deepEqual(canvases[1].context.calls[0], ['drawImage', canvases[0], 90, 400, 720, 800, 0, 0, 720, 800]);

    const thumbnail = createCroppedFrame(source, crop, 90, undefined, 320, 180);
    assert.deepEqual([thumbnail.width, thumbnail.height], [162, 180]);
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (previousVideo) Object.defineProperty(globalThis, 'HTMLVideoElement', previousVideo);
    else Reflect.deleteProperty(globalThis, 'HTMLVideoElement');
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { observePreview } from '../src/lib/preview-visibility.ts';

test('previews prioritize nearby images and suspend videos during scrolling or while hidden', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  const oldObserver = globalThis.IntersectionObserver;
  const window = new EventTarget();
  const document = new EventTarget();
  document.hidden = false;
  const observers = [];
  class Observer {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.targets = new Set();
      observers.push(this);
    }
    observe(target) { this.targets.add(target); }
    unobserve(target) { this.targets.delete(target); }
    disconnect() { this.targets.clear(); }
    change(target, isIntersecting) { this.callback([{ target, isIntersecting }]); }
  }
  globalThis.window = window;
  globalThis.document = document;
  globalThis.IntersectionObserver = Observer;
  t.after(() => {
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
    globalThis.IntersectionObserver = oldObserver;
  });

  const image = {};
  const video = {};
  const imageStates = [];
  const videoStates = [];
  const stopImage = observePreview(image, 'image', (active) => imageStates.push(active));
  const stopVideo = observePreview(video, 'video', (active) => videoStates.push(active));
  const [images, videos] = observers;
  assert.equal(images.options.rootMargin, '400px 0px');
  images.change(image, true);
  videos.change(video, true);
  assert.deepEqual(imageStates, [true]);
  assert.deepEqual(videoStates, []);
  t.mock.timers.tick(500);
  assert.deepEqual(videoStates, [true]);

  window.dispatchEvent(new Event('scroll'));
  assert.deepEqual(videoStates, [true, false]);
  t.mock.timers.tick(400);
  window.dispatchEvent(new Event('scroll'));
  t.mock.timers.tick(400);
  assert.deepEqual(videoStates, [true, false]);
  t.mock.timers.tick(100);
  assert.deepEqual(videoStates, [true, false, true]);

  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(videoStates, [true, false, true, false]);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  videos.change(video, false);
  t.mock.timers.tick(500);
  assert.deepEqual(videoStates, [true, false, true, false]);
  images.change(image, false);
  assert.deepEqual(imageStates, [true, false]);
  stopImage();
  stopVideo();
  assert.equal(images.targets.size, 0);
  assert.equal(videos.targets.size, 0);
});

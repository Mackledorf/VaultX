import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSharedUrl } from './resolver.js';

test('opens a discovered embedded post through the existing share-link handoff', async () => {
  const previous = new Map();
  function install(name, value) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  function element() {
    return {
      children: [],
      listeners: {},
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener(type, listener) { this.listeners[type] = listener; },
    };
  }
  const elements = Object.fromEntries(
    ['scan', 'stop-scan', 'status', 'candidates', 'enable-x', 'enable-redgifs']
      .map((id) => [id, element()]),
  );
  const popupDocument = {
    querySelector: (selector) => elements[selector.slice(1)],
    createElement: element,
  };
  const pageDocument = {
    title: 'Reddit post',
    querySelectorAll(selector) {
      if (selector === 'iframe[src]') return [{ src: 'https://redgifs.com/ifr/Example?embed=1' }];
      return [];
    },
  };
  const opened = [];
  const stored = {};
  const downloads = [];
  install('document', popupDocument);
  install('location', { href: 'https://www.reddit.com/comments/example' });
  install('performance', { getEntriesByType: () => [] });
  install('chrome', {
    downloads: { onChanged: { addListener() {} }, async download(options) { downloads.push(options); return 42; } },
    permissions: { async contains() { return true; }, async request() { return true; } },
    runtime: { async sendMessage() { return { candidates: [
      { kind: 'hls', url: 'https://video.twimg.com/master.m3u8', name: 'Stream', host: 'video.twimg.com', width: 0, height: 0, duration: 0 },
      { url: 'https://cdn.example/clip.mp4', name: 'Direct', host: 'cdn.example', width: 0, height: 0, duration: 0 },
    ] }; } },
    storage: { session: {
      async set(value) { Object.assign(stored, value); },
      async remove(key) { delete stored[key]; },
    } },
    scripting: {
      async executeScript({ func }) {
        globalThis.document = pageDocument;
        try {
          return [{ result: func() }];
        } finally {
          globalThis.document = popupDocument;
        }
      },
    },
    tabs: {
      async query() { return [{ id: 1, url: 'https://www.reddit.com/comments/example' }]; },
      async create(details) { opened.push(details.url); },
    },
  });
  try {
    await import('./popup.js');
    elements.scan.listeners.click();
    while (elements.scan.disabled) await new Promise((resolve) => setImmediate(resolve));
    assert.equal(elements.candidates.children.length, 3);
    const candidate = elements.candidates.children[0];
    const actions = candidate.children[2];
    assert.equal(actions.children.length, 1);
    assert.equal(actions.children[0].textContent, 'Open in Onboard');
    await actions.children[0].listeners.click();
    const target = new URL(opened[0]);
    assert.equal(target.origin, 'https://mackledorf.github.io');
    const source = new URLSearchParams(target.hash.slice(1)).get('source');
    assert.deepEqual(parseSharedUrl(source), { site: 'redgifs', id: 'example' });
    const stream = elements.candidates.children.find((item) => item.children[0].children[0].textContent === 'Stream');
    const streamActions = stream.children[2];
    assert.equal(streamActions.children.length, 1);
    await streamActions.children[0].listeners.click();
    const token = new URLSearchParams(new URL(opened[1]).hash.slice(1)).get('import');
    assert.deepEqual(stored[`import:${token}`], { kind: 'hls', url: 'https://video.twimg.com/master.m3u8' });

    const direct = elements.candidates.children.find((item) => item.children[0].children[0].textContent === 'Direct');
    const checkbox = direct.children[2].children[0];
    const directActions = direct.children[3];
    assert.notEqual(checkbox.checked, true);
    await directActions.children[0].listeners.click();
    const plainToken = new URLSearchParams(new URL(opened[2]).hash.slice(1)).get('import');
    assert.equal(stored[`import:${plainToken}`], 'https://cdn.example/clip.mp4');
    await directActions.children[1].listeners.click();
    assert.deepEqual(downloads, [{ url: 'https://cdn.example/clip.mp4', saveAs: true }]);
    checkbox.checked = true;
    for (const [index, action] of [[0, 'open'], [1, 'download']]) {
      await directActions.children[index].listeners.click();
      const remuxToken = new URLSearchParams(new URL(opened.at(-1)).hash.slice(1)).get('import');
      assert.deepEqual(stored[`import:${remuxToken}`], { kind: 'mp4', url: 'https://cdn.example/clip.mp4', remux: true, action });
    }
    assert.equal(downloads.length, 1);
  } finally {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});

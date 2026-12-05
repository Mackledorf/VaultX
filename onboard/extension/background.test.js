import assert from 'node:assert/strict';
import { test } from 'node:test';

let connect;
let allowed = false;
const session = {};
globalThis.chrome = {
  runtime: {
    id: 'test-extension',
    onConnect: { addListener(listener) { connect = listener; } },
    onMessage: { addListener() {} },
    getURL: (path) => `chrome-extension://test-extension/${path}`,
  },
  permissions: { async contains() { return allowed; } },
  webRequest: { onHeadersReceived: { addListener() {} } },
  tabs: { onRemoved: { addListener() {} }, onUpdated: { addListener() {} } },
  storage: {
    session: {
      async get(key) { return { [key]: session[key] }; },
      async set(values) { Object.assign(session, values); },
      async remove(key) { delete session[key]; },
    },
  },
};
await import('./background.js');

function createPort(url = 'https://mackledorf.github.io/VaultX/Onboard/', name = 'onboard-share-import') {
  let onMessage;
  let onDisconnect;
  const messages = [];
  let resolveMessage;
  const port = {
    name,
    sender: { id: 'test-extension', frameId: 0, url },
    onMessage: { addListener(listener) { onMessage = listener; } },
    onDisconnect: { addListener(listener) { onDisconnect = listener; } },
    postMessage(message) {
      messages.push(message);
      resolveMessage?.();
      resolveMessage = null;
    },
    disconnect() { port.disconnected = true; onDisconnect?.(); },
    send(message) { onMessage(message); },
    async next(type) {
      while (!messages.some((message) => message.type === type)) {
        await new Promise((resolve) => { resolveMessage = resolve; });
      }
      return messages.find((message) => message.type === type);
    },
    messages,
    disconnected: false,
  };
  return port;
}

test('rejects messages from unrelated pages and reports missing site permissions', async () => {
  const untrusted = createPort('https://mackledorf.github.io/other/');
  connect(untrusted);
  assert.equal(untrusted.disconnected, true);

  allowed = false;
  const port = createPort();
  connect(port);
  port.send({ type: 'start', url: 'https://x.com/user/status/123' });
  assert.match((await port.next('error')).message, /Enable X imports/);
});

test('imports only a selected, one-time direct MP4 and reports HTTP failures', async () => {
  const originalFetch = globalThis.fetch;
  const token = '11111111-1111-4111-8111-111111111111';
  allowed = true;
  session[`import:${token}`] = 'https://cdn.example/clip.mp4';
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://cdn.example/clip.mp4');
    assert.equal(options.credentials, 'omit');
    return new Response('denied', { status: 403 });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    assert.match((await port.next('error')).message, /\[IMPORT_HTTP_403\]/);
    assert.equal(session[`import:${token}`], undefined);
    const replay = createPort();
    connect(replay);
    replay.send({ type: 'start-direct', token });
    assert.match((await replay.next('error')).message, /\[IMPORT_HANDOFF\]/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('transfers the selected extensionless MP4 to the editor', async () => {
  const originalFetch = globalThis.fetch;
  const token = '22222222-2222-4222-8222-222222222222';
  allowed = true;
  session[`import:${token}`] = 'https://cdn.example/video?id=1';
  globalThis.fetch = async () => new Response('test', { headers: { 'content-type': 'video/mp4', 'content-length': '4' } });
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    assert.equal((await port.next('start')).name, 'onboard-video.mp4');
    assert.equal(Buffer.from((await port.next('chunk')).data, 'base64').toString(), 'test');
    port.send({ type: 'ack' });
    await port.next('done');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('carries only the selected remux action through the one-time MP4 handoff', async () => {
  const originalFetch = globalThis.fetch;
  const token = '33333333-3333-4333-8333-333333333333';
  allowed = true;
  globalThis.fetch = async () => new Response('test', { headers: { 'content-type': 'video/mp4' } });
  try {
    for (const action of ['open', 'download']) {
      session[`import:${token}`] = { kind: 'mp4', url: 'https://cdn.example/clip.mp4', remux: true, action };
      const port = createPort();
      connect(port);
      port.send({ type: 'start-direct', token });
      assert.equal((await port.next('start')).remuxAction, action);
      await port.next('chunk');
      port.send({ type: 'ack' });
      await port.next('done');
      assert.equal(session[`import:${token}`], undefined);
    }
    session[`import:${token}`] = { kind: 'mp4', url: 'https://cdn.example/clip.mp4', remux: true, action: 'invalid' };
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    assert.match((await port.next('error')).message, /\[IMPORT_HANDOFF\]/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('rejects an incomplete advertised response before remuxing', async () => {
  const originalFetch = globalThis.fetch;
  const token = '66666666-6666-4666-8666-666666666666';
  allowed = true;
  session[`import:${token}`] = { kind: 'mp4', url: 'https://cdn.example/clip.mp4', remux: true, action: 'open' };
  globalThis.fetch = async () => new Response('test', { headers: { 'content-type': 'video/mp4', 'content-length': '8' } });
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    await port.next('chunk');
    port.send({ type: 'ack' });
    assert.match((await port.next('error')).message, /\[IMPORT_INCOMPLETE\]/);
    assert.equal(port.messages.some((message) => message.type === 'done'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('imports a discovered shared post through the existing resolver', async () => {
  const originalFetch = globalThis.fetch;
  allowed = true;
  globalThis.fetch = async (url) => {
    if (url.endsWith('/auth/temporary')) return Response.json({ token: 'test-token' });
    if (url.endsWith('/v2/gifs/example')) {
      return Response.json({ gif: { urls: { hd: 'https://media.redgifs.com/example.mp4' } } });
    }
    assert.equal(url, 'https://media.redgifs.com/example.mp4');
    return new Response('video', { headers: { 'content-type': 'video/mp4' } });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start', url: 'https://www.redgifs.com/watch/example' });
    assert.equal((await port.next('start')).name, 'redgifs-example.mp4');
    assert.equal(Buffer.from((await port.next('chunk')).data, 'base64').toString(), 'video');
    port.send({ type: 'ack' });
    await port.next('done');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('imports a selected non-X HLS master with ordered video and audio resources', async () => {
  const originalFetch = globalThis.fetch;
  const token = '44444444-4444-4444-8444-444444444444';
  allowed = true;
  session[`import:${token}`] = { kind: 'hls', url: 'https://cdn.example/master.m3u8' };
  const requests = [];
  const responses = {
    '/master.m3u8': '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=100,AUDIO="a"\nvideo.m3u8',
    '/video.m3u8': '#EXTM3U\n#EXT-X-MAP:URI="init"\n#EXTINF:1,\nsegment\n#EXT-X-ENDLIST',
    '/audio.m3u8': '#EXTM3U\n#EXTINF:1,\naudio\n#EXT-X-ENDLIST',
    '/init': 'init', '/segment': 'video', '/audio': 'audio',
  };
  globalThis.fetch = async (url, options) => {
    requests.push(new URL(url).pathname);
    assert.equal(new URL(url).origin, 'https://cdn.example');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return new Response(responses[new URL(url).pathname] ?? '', { status: responses[new URL(url).pathname] ? 200 : 404 });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    assert.equal((await port.next('start')).format, 'hls');
    for (let count = 1; count <= 3; count += 1) {
      while (port.messages.filter((message) => message.type === 'chunk').length < count) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      port.send({ type: 'ack' });
    }
    await port.next('done');
    assert.deepEqual(port.messages.filter((message) => message.type === 'track-start').map((message) => message.track), ['video', 'audio']);
    assert.deepEqual(port.messages.filter((message) => message.type === 'chunk').map((message) => Buffer.from(message.data, 'base64').toString()), ['init', 'video', 'audio']);
    assert.deepEqual(requests, ['/master.m3u8', '/video.m3u8', '/audio.m3u8', '/init', '/segment', '/audio']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cancelling an HLS segment fetch stops the import', async () => {
  const originalFetch = globalThis.fetch;
  const token = '55555555-5555-4555-8555-555555555555';
  allowed = true;
  session[`import:${token}`] = { kind: 'hls', url: 'https://video.twimg.com/master.m3u8' };
  let segmentSignal;
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('master.m3u8')) return new Response('#EXTM3U\n#EXTINF:1,\nsegment.ts\n#EXT-X-ENDLIST');
    segmentSignal = options.signal;
    return new Promise((_resolve, reject) => {
      segmentSignal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start-direct', token });
    while (!segmentSignal) await new Promise((resolve) => setTimeout(resolve, 0));
    port.send({ type: 'cancel' });
    assert.equal(segmentSignal.aborted, true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(port.messages.some((message) => message.type === 'done'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('streams bounded chunks only after acknowledgements', async () => {
  const originalFetch = globalThis.fetch;
  const source = new Uint8Array(140000).map((_, index) => index % 251);
  allowed = true;
  globalThis.fetch = async (url) => {
    if (new URL(url).hostname === 'cdn.syndication.twimg.com') {
      return Response.json({ mediaDetails: [{ type: 'video', video_info: { variants: [
        { content_type: 'video/mp4', url: 'https://video.twimg.com/test.mp4', bitrate: 1 },
      ] } }] });
    }
    return new Response(source, { headers: { 'content-type': 'video/mp4', 'content-length': String(source.length) } });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start', url: 'https://x.com/user/status/123' });
    assert.equal((await port.next('start')).total, source.length);
    await port.next('chunk');
    assert.equal(port.messages.filter((message) => message.type === 'chunk').length, 1);
    for (let count = 1; count <= 3; count += 1) {
      port.send({ type: 'ack' });
      if (count < 3) {
        while (port.messages.filter((message) => message.type === 'chunk').length <= count) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
    }
    await port.next('done');
    const received = Buffer.concat(port.messages.filter((message) => message.type === 'chunk')
      .map((message) => Buffer.from(message.data, 'base64')));
    assert.deepEqual(received, Buffer.from(source));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cancellation aborts an in-flight transfer without reporting success', async () => {
  const originalFetch = globalThis.fetch;
  let downloadSignal;
  allowed = true;
  globalThis.fetch = async (url, options) => {
    if (new URL(url).hostname === 'cdn.syndication.twimg.com') {
      return Response.json({ mediaDetails: [{ type: 'video', video_info: { variants: [
        { content_type: 'video/mp4', url: 'https://video.twimg.com/test.mp4' },
      ] } }] });
    }
    downloadSignal = options.signal;
    return new Response(new Uint8Array(100000), { headers: { 'content-type': 'video/mp4' } });
  };
  try {
    const port = createPort();
    connect(port);
    port.send({ type: 'start', url: 'https://x.com/user/status/123' });
    await port.next('chunk');
    port.send({ type: 'cancel' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(downloadSignal.aborted, true);
    assert.equal(port.messages.some((message) => message.type === 'done'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('range sessions only read the one-time selected source and transfer bounded chunks', async () => {
  const originalFetch = globalThis.fetch;
  const token = '33333333-3333-4333-8333-333333333333';
  const source = new Uint8Array(70000).map((_, index) => index % 251);
  allowed = true;
  session[`import:${token}`] = 'https://cdn.example/clip.mp4';
  globalThis.fetch = async (target, options) => {
    assert.equal(target, 'https://cdn.example/clip.mp4');
    assert.equal(options.headers.Range, 'bytes=0-69999');
    assert.equal(options.credentials, 'omit');
    return new Response(source, { status: 206, headers: { 'Content-Range': 'bytes 0-69999/70000', ETag: '"v1"' } });
  };
  try {
    const untrusted = createPort('https://mackledorf.github.io/other/', 'onboard-range-import');
    connect(untrusted);
    assert.equal(untrusted.disconnected, true);
    const port = createPort(undefined, 'onboard-range-import');
    connect(port);
    port.send({ type: 'range-start', token });
    await port.next('range-ready');
    assert.equal(session[`import:${token}`], undefined);
    port.send({ type: 'range-read', id: 1, start: 0, end: 69999 });
    assert.equal((await port.next('range-response')).total, source.length);
    await port.next('range-chunk');
    assert.equal(port.messages.filter((message) => message.type === 'range-chunk').length, 1);
    port.send({ type: 'range-ack', id: 1 });
    while (port.messages.filter((message) => message.type === 'range-chunk').length < 2) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    port.send({ type: 'range-ack', id: 1 });
    await port.next('range-done');
    const received = Buffer.concat(port.messages.filter((message) => message.type === 'range-chunk')
      .map((message) => Buffer.from(message.data, 'base64')));
    assert.deepEqual(received, Buffer.from(source));

    const replay = createPort(undefined, 'onboard-range-import');
    connect(replay);
    replay.send({ type: 'range-start', token });
    assert.match((await replay.next('range-error')).message, /\[IMPORT_HANDOFF\]/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('range cancellation aborts pending transfers without sending success', async () => {
  const originalFetch = globalThis.fetch;
  const token = '44444444-4444-4444-8444-444444444444';
  allowed = true;
  session[`import:${token}`] = 'https://cdn.example/clip.mp4';
  globalThis.fetch = async () => new Response(new Uint8Array(100000), {
    status: 206, headers: { 'Content-Range': 'bytes 0-99999/100000', ETag: '"v1"' },
  });
  try {
    const port = createPort(undefined, 'onboard-range-import');
    connect(port);
    port.send({ type: 'range-start', token });
    await port.next('range-ready');
    port.send({ type: 'range-read', id: 1, start: 0, end: 99999 });
    await port.next('range-chunk');
    port.send({ type: 'range-cancel', id: 1 });
    await port.next('range-cancelled');
    assert.equal(port.messages.some((message) => message.type === 'range-done'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cancelling a range aborts the underlying network request', async () => {
  const originalFetch = globalThis.fetch;
  const token = '55555555-5555-4555-8555-555555555555';
  let downloadSignal;
  allowed = true;
  session[`import:${token}`] = 'https://cdn.example/clip.mp4';
  globalThis.fetch = async (_url, options) => {
    downloadSignal = options.signal;
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    });
  };
  try {
    const port = createPort(undefined, 'onboard-range-import');
    connect(port);
    port.send({ type: 'range-start', token });
    await port.next('range-ready');
    port.send({ type: 'range-read', id: 1, start: 0, end: 100 });
    port.send({ type: 'range-cancel', id: 1 });
    await port.next('range-cancelled');
    assert.equal(downloadSignal.aborted, true);
    assert.equal(port.messages.some((message) => message.type === 'range-done'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

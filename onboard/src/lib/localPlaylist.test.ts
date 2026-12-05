import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareLocalPlaylist } from './localPlaylist';

const file = (name: string, content: string) => new File([content], name);
const signal = () => new AbortController().signal;

test('assembles selected playlist files in order, including a master and separate audio', async () => {
  const source = await prepareLocalPlaylist([
    file('master.m3u8', '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="audio.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=10,AUDIO="a"\nvideo.m3u8'),
    file('video.m3u8', '#EXTM3U\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:1,\nsegment.m4s\n#EXT-X-ENDLIST'),
    file('audio.m3u8', '#EXTM3U\n#EXTINF:1,\nsound.aac\n#EXT-X-ENDLIST'),
    file('init.mp4', 'init'), file('segment.m4s', 'video'), file('sound.aac', 'audio'),
  ], () => {}, signal());
  assert.equal(await source.video.text(), 'initvideo');
  assert.equal(await source.audio?.text(), 'audio');
  assert.equal(source.name, 'master.mp4');
});

test('fetches absolute remote resources without credentials and surfaces missing local files', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://cdn.example/segment.ts');
      assert.equal(options?.credentials, 'omit');
      return new Response('remote');
    };
    const result = await prepareLocalPlaylist([
      file('playlist.m3u8', '#EXTM3U\n#EXTINF:1,\nhttps://cdn.example/segment.ts\n#EXT-X-ENDLIST'),
    ], () => {}, signal());
    assert.equal(await result.video.text(), 'remote');
    await assert.rejects(prepareLocalPlaylist([
      file('playlist.m3u8', '#EXTM3U\n#EXTINF:1,\nmissing.ts\n#EXT-X-ENDLIST'),
    ], () => {}, signal()), /Select the referenced local file: missing.ts/);
    await assert.rejects(prepareLocalPlaylist([
      file('playlist.m3u8', '#EXTM3U\n#EXTINF:1,\na.ts\n#EXT-X-ENDLIST'),
      file('a.ts', 'one'), file('a.ts', 'two'),
    ], () => {}, signal()), /Multiple selected files/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

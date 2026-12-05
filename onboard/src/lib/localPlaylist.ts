import { resolvePlaylist } from '../../extension/hls.js';
import type { ImportedStream } from './sharedSource';
import { isPlaylistFile } from './videoSource';

const localOrigin = 'https://onboard-local.invalid';

export async function prepareLocalPlaylist(
  files: File[],
  onProgress: (loaded: number) => void,
  signal: AbortSignal,
): Promise<ImportedStream> {
  const localFiles = new Map<string, File>();
  for (const file of files) {
    if (localFiles.has(file.name)) throw new Error(`[HLS_FILES] Multiple selected files are named ${file.name}. Select uniquely named files.`);
    localFiles.set(file.name, file);
  }
  const playlists = files.filter(isPlaylistFile);
  if (!playlists.length) throw new Error('[HLS_FILES] Select an M3U8 playlist.');
  const referenced = new Set<string>();
  for (const file of playlists) {
    const text = await file.text();
    for (const line of text.split(/\r?\n/)) {
      const value = line.trim().startsWith('#') ? line.match(/[:,]URI="([^"]+)"/)?.[1] : line.trim();
      if (!value) continue;
      try {
        const url = new URL(value, `${localOrigin}/`);
        if (url.origin === localOrigin) referenced.add(decodeURIComponent(url.pathname.split('/').pop() || ''));
      } catch {
        throw new Error('[HLS_URL] The playlist contains an invalid resource URL.');
      }
    }
  }
  const roots = playlists.filter((file) => !referenced.has(file.name));
  if (roots.length !== 1) throw new Error('[HLS_FILES] Select one master or media playlist and its referenced files.');

  const resolve = (value: string, base = `${localOrigin}/`) => {
    let url: URL;
    try {
      url = new URL(value, base);
    } catch {
      throw new Error('[HLS_URL] The playlist contains an invalid resource URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('[HLS_URL] Playlist URLs must be HTTP(S) without credentials.');
    }
    url.hash = '';
    return url.href;
  };
  const load = async (value: string, currentSignal: AbortSignal) => {
    if (currentSignal.aborted) throw new DOMException('Playlist import cancelled.', 'AbortError');
    const url = new URL(value);
    if (url.origin === localOrigin) {
      let name: string;
      try {
        name = decodeURIComponent(url.pathname.split('/').pop() || '');
      } catch {
        throw new Error('[HLS_URL] The playlist contains an invalid file name.');
      }
      const file = localFiles.get(name);
      if (!file) throw new Error(`[HLS_FILES] Select the referenced local file: ${name}.`);
      return new Response(file);
    }
    let response: Response;
    try {
      response = await fetch(url.href, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: currentSignal });
    } catch (error) {
      if (currentSignal.aborted) throw error;
      throw new Error('[HLS_NETWORK] Could not fetch a playlist resource. The host may block cross-origin access (CORS).');
    }
    if (response.status !== 200 || !response.body) throw new Error(`[HLS_HTTP] Playlist resource returned HTTP ${response.status} or no readable body.`);
    return response;
  };
  const rootUrl = `${localOrigin}/${encodeURIComponent(roots[0].name)}`;
  const tracks = await resolvePlaylist(rootUrl, signal, resolve, load);
  let loaded = 0;
  const assembled: { video: File | null; audio: File | null } = { video: null, audio: null };
  for (const track of tracks) {
    const parts: Blob[] = [];
    for (const resource of track.resources) {
      const response = await load(resource, signal);
      const type = response.headers.get('content-type')?.split(';', 1)[0].toLowerCase();
      if (type === 'text/html' || type === 'application/json') throw new Error('[HLS_FORMAT] A stream segment did not contain media.');
      const blob = await response.blob();
      if (!blob.size) throw new Error('[HLS_EMPTY] A stream resource was empty.');
      parts.push(blob);
      loaded += blob.size;
      onProgress(loaded);
    }
    assembled[track.name] = new File(parts, `${track.name}-input`);
  }
  if (!assembled.video) throw new Error('[HLS_FORMAT] The playlist has no video track.');
  return {
    kind: 'hls',
    name: `${roots[0].name.replace(/\.m3u8$/i, '') || 'video'}.mp4`,
    video: assembled.video,
    audio: assembled.audio,
  };
}

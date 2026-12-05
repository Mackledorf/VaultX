export type HlsTrack = { name: 'video' | 'audio'; resources: string[] };
export function resolvePlaylist(
  value: string,
  signal: AbortSignal,
  resolve: (value: string, base?: string) => string,
  load: (url: string, signal: AbortSignal) => Promise<Response>,
): Promise<HlsTrack[]>;

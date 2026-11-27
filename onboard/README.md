# Onboard

Onboard is an independent, browser-based video editor that exports MP4. It is not part of VaultX and does not use VaultX's API, authentication, database, or file storage. Video selection, preview, and MP4 processing happen in the browser; exported MP4s are offered as direct downloads and are not uploaded or saved to a server.

**v0.2 "Working Build"** — after the combined GitHub Pages deployment, [open Onboard](https://mackledorf.github.io/VaultX/Onboard/). VaultX is served separately at the repository root.

## Local development

```bash
npm ci
npm run dev
```

The app runs at the local Vite address shown in the terminal. The FFmpeg/WASM runtime is bundled as an app-owned build asset and runs locally in the browser.

## Editing and export

- Accepts MP4, MOV, and WEBM videos, GIFs, or batches of still images from the user's device without product-imposed input size, duration, or dimension caps. Still images are shown in selection order for one second each and converted locally to a temporary MP4. The first image determines the canvas size; other images are fitted without distortion and padded in black. Image format support depends on the browser. GIFs are converted locally to a temporary MP4 for preview and editing; WEBM preview depends on browser codec support. HEVC/H.265 support also depends on browser and bundled FFmpeg codec support; practical support depends on browser memory and available device resources.
- The Source panel offers local upload, direct MP4 URL loading, and Stitch. Stitch accepts multiple local MP4/MOV files, joins them in selection order into one temporary MP4, and replaces the current source for editing. Clips are normalized to a shared frame size while preserving their aspect ratios and audio; silent clips receive silence when other clips have audio. Stitching re-encodes the video and may take time or require substantial browser memory.
- Check **Remux MP4 on import** before choosing or dropping a local MP4 to remux it locally with FFmpeg before editing. The option remains selected for subsequent local imports; uncheck it for other media. Remuxing copies the first video track and all audio tracks without re-encoding, and cannot restore missing bytes or decrypt protected media. Check the output and any warnings.
- On phones and narrow screens, the editor keeps the preview large and uses centered buttons in a full-width bottom bar to switch among Video, Adjust, and Crop. The Video panel has a compact thumbnail timeline; Adjust uses a horizontal icon chooser and one slider; Crop combines playback rate, rotation, and crop presets. A header action menu provides Export, Source, and Stitch, and Source and Stitch use local device pickers. The desktop layout continues to show its editing panels beside the preview.
- The Source link button accepts direct MP4 URLs that allow cross-origin access (CORS). With the optional Chrome extension and site permissions enabled, it also accepts supported public X and Redgifs post URLs; other page URLs and DRM are not supported.
- Supports timeline trimming, splitting/removing sections, clicking kept timeline regions to seek, global Space playback toggle, and frame-by-frame left/right arrow-key scrubbing; double-click the playhead to reveal the cut and save-frame actions. Save frame is also available beside Cut in the timeline toolbar. It downloads a PNG at the current frame's cropped source resolution, with the current rotation and preview adjustments. It does not encode the video; preview processing, temporal denoising, and MP4 compression can differ from the exported MP4. Also includes 90-degree rotation with reset, freeform crop with reset, per-section playback speeds from 0.2x to 1.7x in 0.1x increments, and image adjustments.
- Timeline sections share one crop aspect ratio but can have different crop positions and zoom levels. Cutting a section copies its crop to both resulting sections; select a section by moving the playhead into it to change its crop. Changing the aspect ratio updates all sections, including those in the other timeline mode. Crop presets lock the shared ratio while resizing; select the active preset again to unlock it. Reset crop restores the selected section to the full frame and updates the shared ratio.
- Reductionist mode starts with no kept sections. Navigate the source, set in and out points, then add each non-overlapping clip; export uses those clips. Playback in this mode previews the full source, including excluded footage. Switching modes preserves each mode's separate timeline edits. Scroll over the timeline or pinch to zoom, and scroll horizontally or move two fingers to pan. With the timeline focused, plus and minus also zoom; arrow keys on a trim handle move its boundary by one source frame.
- Uses the bundled Roboto Mono variable typeface throughout the interface. The UI uses three type sizes and a regular/medium/bold weight scale.
- Before exporting, enter a name or space-separated tags; Onboard joins the tags with hyphens and adds the `.mp4` extension.
- Exports H.264 MP4 at CRF 18, 30 fps, and up to source resolution, with AAC audio when the source has audio. This is a lossy export and may produce larger files than the previous CRF 23 setting. Section trims and playback speeds apply to audio as well as video. Exports seek near kept sections to avoid decoding discarded footage; if FFmpeg reports a seek failure, the notification reports a retry decoding from the beginning. The complete source is still loaded into the browser encoder, and multiple sections require separate decoders. There are no product-imposed output-size caps or pre-export size estimates; the export notification reports the actual encoded size after completion. Large exports may still be limited by browser memory, processing time, or device resources.
- Shows adjustment changes live rather than encoding the whole video after each edit. The preview approximates the export: temporal denoising, scaling, color conversion, and MP4 compression can produce differences. If graphics acceleration is unavailable, Onboard reports that it is using a simpler live preview. Lighting controls from Exposure through Brightness range from -50 to +50 in steps of 5; other adjustments keep their existing ranges and steps.
- Before starting FFmpeg, Onboard validates the edit recipe and verifies that the crop can produce encodable dimensions. Device-dependent failures such as browser memory exhaustion cannot be predicted reliably; Onboard still reports those when the encoder encounters them.
- Exports use temporary browser Blobs and object URLs, which are released when no longer needed.

Large files or long/high-resolution encodes may use substantial browser memory and CPU; the browser can run out of resources while loading or exporting. Onboard surfaces processing errors rather than silently truncating media. The source video remains on the device; no upload endpoint or server-side export service is part of this app.

## Browser extension

Download the extension ZIP from the Onboard wordmark menu; installation instructions appear automatically. Unzip it, keeping the extracted folder in place. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted folder containing `manifest.json`. For development, the extension source is in `onboard/extension`. Opera GX supports many Chromium extensions; validate the current GX developer-mode flow and API compatibility before distributing it there.

The extension asks for site access when you select **Scan this page**. It scans accessible frames, open shadow roots, video/source elements, links, embeds, and page resource entries, and observes MP4 responses and supported streaming playlists for the selected tab. Supported shared-video links appear as sources, including links found in embeds; select **Open in Onboard** to resolve and import one. Play or reload the video after starting a scan, then scan again to see newly observed requests. Observation continues for that tab until you select **Stop observing this tab**, scan another tab, close the tab, or close the browser. Observed URLs are kept in extension session storage and cleared when observation stops or the page changes; they are not sent to an Onboard server. Chrome may display a broad site-access warning because embedded frames and media CDNs can be on different hosts.

Detection is best-effort: DASH, DRM, encrypted or live streams, some playlist features, closed shadow roots, and some media requests cannot be imported. Supported unencrypted, complete HLS playlists from the permitted media host are assembled and remuxed locally; separate audio is included when identified by the master playlist. An individually observed media playlist may not include separate audio: prefer a shared post or master playlist. Extensionless video sources are candidates, not a guarantee of an MP4. “Best observed” means the highest resolution found in the page metadata, not necessarily the site's highest available rendition.

Direct MP4 candidates offer **Open in Onboard** and **Download MP4**. Opening transfers the selected source through the extension into the browser-local editor without an intermediate download; the editor receives a one-time token rather than the media URL. Shared-video candidates instead pass the public post URL to the existing link importer and require the corresponding site permission. The current editor waits for the entire source before editing, even if the host supports byte ranges. If `[IMPORT_BRIDGE]` appears, check that the extension is enabled and allowed access to the Onboard site, then reload Onboard and select the source again. The extension fetch omits credentials and referrers, so a host may still refuse it with HTTP 403. Download uses Chrome's normal download mechanism, which can use the browser's site cookies and may succeed or fail differently; check Chrome's Downloads for its final status. A download can contain an error page or unsupported media rather than an MP4. Error tags such as `[SCAN_EMPTY]`, `[IMPORT_HTTP_403]`, `[DOWNLOAD_START]`, and `[PREVIEW_DECODE]` identify the failing stage. Use only media you have permission to edit.

For a direct MP4 candidate, optionally check **Remux before opening or downloading** before choosing either action. Onboard opens in a tab, fetches the source through the extension, and remuxes the first video track and all audio tracks locally with FFmpeg stream copy. A checked download requests a browser download named `*_remuxed.mp4` and provides a button to retry if the browser blocks it. Keep the tab open while processing; cancel from the progress display. The checked download uses the extension's credential-free fetch, unlike the normal Chrome download, so it may be refused even when the unchecked download works. Remuxing does not re-encode, decrypt, recover missing bytes, or guarantee a complete or playable result; check the output and any FFmpeg warnings. Large files can exceed browser memory. This extension option does not apply to HLS or shared-post candidates.

The Source panel's link button still fetches pasted direct MP4 URLs from the editor page and therefore requires CORS permission from the host. Authentication, signed-link expiry, and server policy may prevent either path. On failure, use the existing file picker or drag-and-drop.

To import a supported public post, open the extension popup and enable the desired site's imports when prompted for site permissions. Then paste the shared post URL into Onboard's Source link field. Reload Onboard after installing or updating the extension. The extension prefers a supported MP4, or prepares a supported stream locally when necessary. No account credentials are requested or sent, and no media is uploaded to an Onboard server. Imports can be cancelled in the Source panel.

The feature is intended for desktop Chrome; mobile browsers may not support this extension. Provider endpoints and media availability can change, and public posts may still be inaccessible or offer only unsupported formats. The extension cannot unlock private posts, DRM, or protected streams. Use media you have permission to edit and follow the source site's terms. If an import fails, use a local file instead. For local development, the bridge also supports Onboard at `localhost` or `127.0.0.1` on ports 4178 and 5173.

## Build and tests

```bash
npm test
npm run build
```

GitHub Pages builds set `ONBOARD_BASE_PATH=/VaultX/Onboard/` so app assets load from Onboard's subpath. Local development and builds default to `/`.

## GitHub Pages deployment

Set the repository's **Settings → Pages → Build and deployment** source to **GitHub Actions**. The combined deployment workflow tests and builds VaultX and Onboard, then publishes VaultX at [https://mackledorf.github.io/VaultX/](https://mackledorf.github.io/VaultX/) and Onboard at [https://mackledorf.github.io/VaultX/Onboard/](https://mackledorf.github.io/VaultX/Onboard/). Changes to either app or the deployment workflow on `main` trigger a new combined deployment.

Roboto Mono is bundled from `@fontsource-variable/roboto-mono` and is licensed under the SIL Open Font License 1.1. See [third-party notices](./THIRD_PARTY_NOTICES.md).

## Third-party runtime licensing

The browser bundle includes `@ffmpeg/core` 0.12.10, licensed under GPL-2.0-or-later. Review and satisfy its applicable source and notice obligations before hosting or redistributing a production build. See [third-party notices](./THIRD_PARTY_NOTICES.md).

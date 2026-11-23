Add a “Remux and download MP4” option to this browser extension.

First inspect the existing download pipeline and extension manifest.
Preserve existing download functionality and follow the repository’s
current architecture.

Goal:
For a user-selected, authorized MP4 URL or local MP4 file, retrieve
the available bytes, remux them locally, and download the resulting
MP4 without re-encoding or uploading media to a third-party service.

Implementation requirements:

1. Use @ffmpeg/ffmpeg with an appropriate bundled ffmpeg.wasm core.
   Start with the single-threaded core. Package the required JS,
   worker, and WASM assets with the extension, and configure the
   extension's CSP appropriately for WebAssembly.

2. Perform processing in a dedicated extension page or another
   suitable long-lived processing context, not solely in a popup
   that disappears when closed.

3. Reuse the existing authorized media-fetching pipeline where
   possible. Request only the necessary host permissions.
   Do not implement an unrestricted content-script-to-background
   arbitrary URL fetch proxy.

4. Write the retrieved bytes to ffmpeg.wasm's virtual filesystem,
   then execute these arguments:

   [
     "-i", "input.mp4",
     "-map", "0:v:0",
     "-map", "0:a?",
     "-c", "copy",
     "output.mp4"
   ]

5. Read output.mp4, create a video/mp4 Blob, and save it through
   the extension's downloads interface using a filename ending
   in "_remuxed.mp4". Avoid overwriting existing downloads.

6. Show separate fetching, processing, and saving states.
   Preserve FFmpeg logs and surface warnings. Do not label a
   remuxed output as complete or fully repaired merely because
   FFmpeg produced a file.

7. Handle cancellation, network failures, unsupported inputs,
   empty output, FFmpeg failures, and memory limits. Clean up
   virtual files and Blob URLs when they are no longer needed.

8. Keep this feature scoped to direct MP4 inputs initially.
   Detect manifest URLs or unsupported sources and report that
   they need a separate download/assembly pipeline.

9. Do not add DRM decryption or authentication/access-control
   bypasses. Remuxing should process only available media bytes.

10. Test with a normal MP4, an MP4 without audio, a malformed or
    truncated MP4, and a larger file. Document setup steps and
    any remaining limitations.
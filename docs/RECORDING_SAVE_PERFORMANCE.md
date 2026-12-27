# Recording save performance

The Windows stop path freezes capture, drains browser microphone/webcam data,
finishes the native encoder, finalizes the MP4 container, attaches audio, writes
project metadata, and routes the saved session into the main editor window.

Previously, container finalization always decoded and encoded the entire video
again using libx264. Capture already produces CFR 60 H.264 with yuv420p, even
dimensions, and a 60000 track timescale.

Recordings that require no timeline stretch now use stream copy and faststart
to finalize the container. Recordings that require timeline correction retain
the existing frame-based repair. Duration validation and backup/restore during
replacement remain in place. Failed finalization retains the original media.

## Local fixture result

A six-second 1280 × 720, 60 fps fragmented MP4 fixture was processed through
both finalization commands on the same Windows machine.

| Measurement | Result |
| --- | --- |
| Previous encode | 2.232 s |
| Stream-copy finalization | 0.228 s |
| Relative improvement for this step | 9.79× |
| Decode of both output files | Passed |
| Decoded frame hash before/after stream copy | Identical |

The reproducible script and machine-readable results are in ignored
`target/save-latency-check.py` and `target/save-latency-fixture/results.json`.
These figures measure container finalization, not the complete time from Stop
to a playable editor. Long recordings, mixed microphone/system audio, webcam
sidecars, and recordings requiring timeline repair need separate live timing.
This change is in the Windows capture implementation and does not establish
macOS performance.

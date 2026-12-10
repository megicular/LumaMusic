# Luma Music architecture

The project is organized by feature domain. Entry files assemble modules; they should not become feature implementations.

## Renderer

- `src/app/bootstrap.js` — application composition, shared playback state, AutoMix host settings binding, and UI event wiring.
- `src/features/automix/` — Luma Music's thin AutoMix host adapter: queue handoff, engine-event presentation, and player-specific state only.
- `src/features/visual-stage/` — visual-stage rendering only.
- `src/features/player-bar/` — the single production player-bar material and its GPU liquid-glass renderer.
- `src/features/media-controls/` — keyboard media commands and Media Session integration.
- `src/features/dsd/` — DSD capability, bitstream state and renderer event handling.
- `src/features/library/` — library loading, filtering, virtualized rows, albums, folders and queue rendering.
- `src/vendor/` — vendored third-party browser code.

AutoMix planning, analysis, profiles, gain/rate curves, DSD policy, format protection, Web Audio execution, settings schema, and preset validation live only in the pinned `@luma/automix-engine` package. Luma Music must not carry a second algorithm implementation.

## Electron main process

- `electron/main.cjs` — Electron composition root, protocol and IPC registration. It reads `%APPDATA%/Luma Music/settings/automix.json` before creating the engine service and atomically writes changes back to that player-owned file. Native AutoMix requests require matching engine Recipe and executor-contract versions before they can be armed.
- `electron/preload.cjs` — the sole renderer IPC bridge and a thin AutoMix configuration API.
- `electron/features/automix/qa-runner.cjs` — real-library AutoMix integration and transport regression runner; it contains no production algorithm.
- `electron/features/playback/dsd-routing.cjs` — the single DSD playback policy for shared mode, missing-driver fallback, and exclusive-output failure fallback.
- `electron/features/playback/process-lifecycle.cjs` — bounded native-process shutdown used before PCM/DSD handoffs.
- `electron/features/media-controls/service.cjs` — system media-key capture and global shortcut registration.
- `electron/features/library/cover-cache.cjs` — schema-v2 cover hashing, atomic metadata writes, secure size variants, and resumable legacy migration.
- `native/LumaDsdBridge.cs` — shared WASAPI PCM transport, in-process dual-deck AutoMix execution, pitch-preserving transition time-stretch, and exclusive/shared DSD output. For PCM tracks, the same native process and WASAPI clock own normal playback, transition mixing, and the incoming-track handoff; Chromium audio is not inserted at either boundary. Normal playback from the head retains the native Media Foundation decode path, while precise seeks and the incoming AutoMix deck use bundled FFmpeg float PCM decoding because Media Foundation can report a new FLAC timestamp while still returning samples from the file head.

The engine owns its cross-player analysis cache. Configuration ownership is different: every host player stores its own validated settings and injects them into the engine at startup.

## Tests and boundaries

- `tests/features/automix/engine-integration.test.cjs` verifies the pinned engine API, host-managed configuration, removed loudness override, and transition executor contract.
- `tests/features/playback/native-automix.test.cjs` generates temporary 44.1/48/96 kHz fixtures and verifies twelve chained native handoffs, non-zero continuation positions, finite output, smooth sample continuity, prebuffered incoming decoders, and content-correct FLAC seeking without leaving persistent QA folders.
- `electron/features/playback/native-runtime-qa-runner.cjs` verifies a real-library progress-bar seek followed by automatic preparation and a device-clock transition start without forcing a shortened AutoMix window. It deliberately removes one armed transition to prove that the missed-start watchdog rebuilds it once and starts automatically.
- QA-only runners are excluded from packaged builds. The main-process QA entry points therefore time out, write a failure report, and quit instead of leaving an installed build running indefinitely.
- `scripts/check-architecture.cjs` verifies required module boundaries, rejects retired flat paths and syntax-checks every JavaScript module.
- `scripts/manage-build-output.cjs` removes stale `dist` output and rebuilds `portable` from a fresh `dist/win-unpacked`, preventing old engine versions from surviving a copied build.
- New functionality should receive its own `src/features/<feature>/` folder. Main-process code for the same domain belongs in `electron/features/<feature>/`.
- A feature may expose a small API to `bootstrap.js` or `main.cjs`; unrelated features should not reach into its internal files.

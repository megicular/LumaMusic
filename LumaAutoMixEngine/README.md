# Luma AutoMix Engine

Luma AutoMix Engine packages Luma Music's intelligent transition system as a reusable, versioned engine. It includes FFmpeg analysis, transition planning, loudness-safe curves, DSD policy, a Web Audio executor, a host-embeddable settings panel and a JSON-RPC sidecar.

## Host-owned configuration

The player owns and persists AutoMix settings. The engine never creates a settings profile directory. On startup the player reads its own local file, database or `localStorage`, then passes those values to the engine:

```js
const {createEngineService}=require('@luma/automix-engine/node');
const localRecord=await playerSettings.load('automix');
const engine=createEngineService({
  clientId:'my-player',
  allowedRoots:['D:/Music'],
  initialConfig:localRecord?.values,
  configRevision:localRecord?.revision,
  onConfigChange:record=>playerSettings.save('automix',record),
  ffmpegPath:require('ffmpeg-static'),
});
await engine.initialize();
```

For the sidecar, send the locally loaded values as `config` in `engine.hello`. Persist the records returned by `config.update`, `config.reset` and `preset.import` in the player. A restarted sidecar intentionally returns defaults unless the host sends its local configuration again.

## Reusable settings panel

`dist/browser/settings-panel.umd.js` provides a small Schema-driven panel, preset import/export and one-click reset. Storage is injected by the host:

```html
<div id="automix-settings"></div>
<script src="settings-panel.umd.js"></script>
<script>
  const ui=LumaAutoMixSettingsUI;
  const storage=ui.createLocalStorageAdapter(localStorage,'my-player.automix');
  const client=ui.createHostSettingsClient(storage);
  const initial=await client.getConfig(); // read player-local settings first
  const engine=await startEngine(initial.values);
  client.setApplyHandler(record=>engine.updateConfig(record.values));
  await ui.mountSettingsPanel(document.querySelector('#automix-settings'),client);
</script>
```

Native players can implement the same `load()` / `save(record)` storage adapter with their own settings file or database and embed the panel in a WebView. Players with a custom UI can use the settings Schema without mounting this reference panel.

## Pitch-preserving rate matching

Transition recipes carry both `recipeVersion` and `executorContractVersion`, so incompatible hosts fail before arming a transition. They mark rate matching with `pitchPreservation.mode = "time-stretch"`. The official Web Audio executor forces the standard and vendor pitch-preservation controls before every transition-only rate write. Native and non-JavaScript hosts must use a pitch-preserving time stretcher; changing sample-read speed alone is not a compliant Recipe implementation.

The same `rateAt()` wall-clock timeline is used by `rateCurve()`, the Web Audio executor and the host-native executor contract. `hello().capabilities` now distinguishes `webAudioExecutor`, `nativePcmExecutor` and `hostNativeExecutor`, so a host cannot mistake the engine for a bundled native DSP implementation. `hello().executorContract` publishes the recipe version, rate limits, default limiter and pitch-preservation requirements used by all executors.

## JSON-RPC sidecar

Messages are newline-delimited JSON-RPC 2.0 over standard input/output. Call `engine.hello` first with protocol version `1`, a unique `clientId`, allowed music roots, and the host-loaded `config`. Standard output is reserved for JSON; diagnostics use standard error.

Native DSD/DoP exclusive output is intentionally not mixed; shared DSD is converted to PCM before transition execution. `analysisCacheLimitMb` controls the shared analysis cache from 64–4096 MB (default 512 MB). `analysis.status` and `analysisStatus()` report its directory and usage.

## Luma Music 播放器接入规范

播放器适配器、原生 WASAPI/WSOLA 执行器、Web Audio 回退路径、Recipe 时间轴、handoff、DSD 策略和验收矩阵见：[Luma Music 音频播放与 AutoMix 引擎接入方案](docs/LUMA_MUSIC_AUDIO_PLAYBACK_ENGINE_INTEGRATION.md)。该文档记录了播放器侧的执行边界；当前引擎发行版本以 `package.json` 和 Recipe 返回的 `engineVersion` 为准。

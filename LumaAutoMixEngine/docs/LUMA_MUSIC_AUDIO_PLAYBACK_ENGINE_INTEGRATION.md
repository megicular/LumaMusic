# 引擎项目接入说明

> 本文档由 Luma Music 接入规范归档至 `LumaAutoMixEngine/docs`，作为播放器适配器和原生执行器实现的参考契约。
> 
> 注意：原文记录的播放器内置引擎为 `1.2.0`；当前引擎版本为 `1.4.1`。涉及变速时间轴的实现应以当前引擎 Recipe 契约、`1.4.1` 测试和 `hello().executorContract` 为准。

---
Exit code: 0
Wall time: 0.7 seconds
Output:
# Luma Music 音频播放与 AutoMix 引擎接入方案

版本：1.0  
日期：2026-08-14  
参考播放器版本：Luma Music 0.4.29  
当前内置引擎版本：`@luma/automix-engine 1.4.1`

## 1. 文档目的

本文档描述 Luma Music 当前实际使用的音频播放方案，供 `@luma/automix-engine` 或其他播放器实现接入适配器时参考。

当前方案不是“所有音频都交给 Web Audio 播放”，而是一个混合架构：

- 引擎负责音频分析、过渡规划、音源准备和缓存；
- 播放器负责播放生命周期、音频设备、队列状态和最终执行；
- 普通 PCM 优先使用原生 WASAPI 播放；
- AutoMix 在普通 PCM 路径中由原生双轨执行器完成；
- Web Audio 只作为非原生路径的执行器或回退路径；
- DSD 独占模式使用原生 ASIO/DoP，不参与混音。

## 2. 总体架构

```mermaid
flowchart LR
  UI[播放器渲染进程\n队列 / 播放状态 / 设置] --> MAIN[Electron 主进程\nIPC / 进程管理 / 路径校验]
  MAIN --> ENGINE[AutoMix Engine\n分析 / 匹配 / Recipe / 音源准备]
  MAIN --> NATIVE[LumaDsdBridge.exe\nPCM / DSD / WASAPI / 原生 AutoMix]
  UI --> WEB[WebAudioTransitionExecutor\n备用双轨执行器]
  NATIVE --> PCM[PCM 音频设备]
  NATIVE --> DSD[ASIO / DoP 独占设备]
  WEB --> PCM
```

核心原则是：`Recipe` 是引擎和播放器之间的稳定协议；播放器不得重新规划节点、改变引擎返回的进出时长或擅自扩大调速范围。

## 3. 播放模式

| 模式 | 解码与输出 | AutoMix | 说明 |
|---|---|---|---|
| 普通 PCM | 原生桥接程序 + NAudio + WASAPI Shared | 支持 | 正常播放速度固定为 `1.0×` |
| PCM 智能过渡 | 原生桥接程序双轨混音 | 支持 | 下一首轨道使用 WSOLA 变速不变调 |
| WebAudio 回退 | `Audio` + `AudioContext` + 官方执行器 | 支持 | 仅在原生路径不可用、临时交接或强制测试时使用 |
| DSD 独占 | 原生桥接程序 + ASIO/DoP | 不支持 | 独占设备不能安全进行双轨混音 |
| DSD 共享 | DSD 先转换为 PCM，再走 PCM 路径 | 支持 | 由引擎准备兼容 PCM 音源 |

### 3.1 普通 PCM 播放

播放器通过 Electron 主进程启动：

```text
LumaDsdBridge.exe --play-pcm <file> --start <seconds> --volume <0..1> --ffmpeg <path>
```

原生桥接程序内部使用 `MediaFoundationReader` 读取普通 PCM，使用 NAudio `WasapiOut` 以共享模式输出。当前歌曲的实时输出线程保持正常优先级，正常播放期间不修改播放速度。

### 3.2 PCM 智能过渡

当当前歌曲接近过渡准备窗口时，播放器调用引擎的 `prepareTransition()`。引擎完成分析和匹配后，播放器把 Recipe 下发给原生桥接程序：

```text
luma.pcm.transition({
  requestId,
  recipeVersion,
  executorContractVersion,
  incomingId,
  incomingPath,
  kind,
  startAt,
  duration,
  incomingDelay,
  introOffset,
  curves,
  limiter,
  pitchPreservation
})
```

原生执行器随后完成：

1. 创建下一首 `TrackSampleSource`；
2. 对需要变速的轨道启动 FFmpeg 精确解码；
3. 对 beatmatch 轨道使用 WSOLA 变速不变调；
4. 预填充缓冲，但不提前改变当前歌曲的输出；
5. 到达 `startAt` 后按 Recipe 的淡出、淡入、调速曲线进行双轨混音；
6. 使用限幅器控制叠加峰值；
7. 过渡完成后把新轨交接为当前轨，并恢复正常播放速度 `1.0×`。

下一首的解码预热使用低优先级线程和低优先级 FFmpeg 进程，避免和当前歌曲的实时输出争抢 CPU。该优化只改变调度优先级，不改变音频数据、Recipe 或过渡曲线。

### 3.3 Web Audio 执行路径

非原生 PCM 路径会创建第二个 `Audio` 元素，并使用引擎提供的 `WebAudioTransitionExecutor`：

```text
outgoing Audio + incoming Audio
        ↓
AudioContext / AudioWorklet 时钟
        ↓
双轨增益、调速、限幅
        ↓
handoff 到 incoming Audio
```

该路径不是普通 PCM 的默认播放路径。交接完成后，播放器会尝试把新轨回迁到原生 PCM 播放，以减少长期使用 Web Audio 带来的额外 CPU、内存和音频链路差异。

## 4. 引擎与播放器的职责边界

### 4.1 AutoMix Engine 负责

- FFmpeg 音频分析和分析缓存；
- 节拍、乐句、人声、响度和格式识别；
- 在搜索窗口内匹配前后节点；
- 支持非对称进出时长；
- 生成 `TransitionRecipe`；
- 生成淡入、淡出、调速和响度曲线；
- 共享 DSD 转 PCM 音源准备；
- 分析任务取消、去重、版本化和缓存失效；
- 配置、预设和引擎版本管理。

### 4.2 播放器负责

- 当前歌曲、下一首歌曲和播放队列；
- 顺序、随机、单曲循环和手动切歌；
- 播放/暂停、定位、音量和设备选择；
- 启动、停止和销毁原生播放进程；
- 将 Recipe 传给具体执行器；
- 接收 `transition-start`、`handoff`、`cancelled` 和 `error` 事件；
- 在 handoff 后更新当前歌曲和连续播放位置；
- 发生异常时取消过渡并恢复 `1.0×`；
- UI 状态、质量徽标、智能过渡动画和队列展示。

引擎不应管理播放器队列、视觉舞台、主题、媒体按键或具体音频设备生命周期。

## 5. Recipe 接入契约

播放器执行器至少需要消费以下字段：

```json
{
  "recipeVersion": 1,
  "executorContractVersion": 1,
  "kind": "beatmatch",
  "confidence": 0.91,
  "startAt": 234.0,
  "duration": 20.0,
  "outgoingDuration": 16.0,
  "incomingDelay": 0.0,
  "incomingDuration": 15.0,
  "incomingSourceDuration": 14.4,
  "introOffset": 8.5,
  "playbackRate": 1.08,
  "maxPlaybackRateShift": 0.15,
  "rateEnvelope": { "enter": 0.14, "settle": 0.72, "correction": 0.014 },
  "curves": {
    "points": 256,
    "fadeOut": [1.0, 0.92, 0.65, 0.0],
    "fadeIn": [0.0, 0.24, 0.70, 1.0],
    "playbackRate": [1.0, 1.08, 1.04, 1.0]
  },
  "pitchPreservation": { "enabled": true, "required": true, "mode": "time-stretch" },
  "limiter": { "thresholdDb": -0.2, "ratio": 4, "kneeDb": 1, "attackSeconds": 0.008, "releaseSeconds": 0.16 },
  "formatTransition": {
    "mismatch": true,
    "sampleRate": true,
    "bitDepth": true,
    "outgoing": { "sampleRate": 44100, "bitsPerSample": 16 },
    "incoming": { "sampleRate": 96000, "bitsPerSample": 24 }
  }
}
```

### 5.1 时间轴规则

- `startAt` 是当前歌曲时间轴中的过渡开始位置；
- `duration` 是过渡墙钟时长；
- `incomingDelay` 是下一首轨道相对过渡开始的延迟；
- `incomingDuration` 是下一首实际参与淡入的时间，不要求与退出时长相等；
- `introOffset` 是下一首实际读取起点；
- `curves.playbackRate` 必须按过渡墙钟进度采样，而不是按音频源 `currentTime` 计算；
- `incomingDelay` 期间，下一首速率应保持 `1.0×`；
- 过渡结束后，新轨道必须连续交接并恢复正常播放 `1.0×`；
- 正常播放、暂停、手动切歌和取消状态不得保留过渡倍率。

### 5.2 增益与限幅

播放器应直接执行引擎提供的增益曲线，不额外叠加一套交叉淡化曲线。双轨相加后必须经过限幅器，避免两首歌重叠时瞬时峰值变大。

推荐执行顺序：

```text
轨道读取 → 变速/保音高 → fade 曲线 → 轨道相加 → 限幅 → 设备输出
```

## 6. 事件协议

执行器至少输出以下事件：

```json
{ "event": "transition-armed", "requestId": "native-12-a-b" }
{ "event": "transition-start", "requestId": "native-12-a-b" }
{ "event": "progress", "position": 235.2, "transitionActive": true }
{ "event": "handoff", "requestId": "native-12-a-b", "position": 8.5, "duration": 248.0 }
{ "event": "transition-cancelled", "requestId": "native-12-a-b", "reason": "host-cancelled" }
{ "event": "transition-error", "requestId": "native-12-a-b", "phase": "arm", "message": "..." }
```

`handoff.position` 必须是下一首实际连续播放位置，不能回到 `0`。播放器收到 handoff 后才更新队列当前索引和媒体元数据。

## 7. 格式差异与 DSD 策略

### 7.1 PCM 采样率和位深不同

双轨混音前应将两条轨道转换到同一个执行采样率和通道布局。位深差异不能直接把两个整数 PCM 缓冲区拼接，应先转换为统一的浮点处理格式，再进行增益和限幅。

### 7.2 共享 DSD

共享模式下，DSD 由引擎准备为兼容 PCM 音源，再进入普通 PCM AutoMix。接入方应保留原始曲目元数据，同时在 Recipe 或事件中报告实际播放格式。

### 7.3 独占 DSD

ASIO/DoP 独占输出不能与另一条轨道共享同一个混音链路，因此必须拒绝 AutoMix，并向宿主返回明确的 `unsupported` 或 `fallback` 状态，而不是静默混音。

## 8. 生命周期与异常恢复

```text
idle
  → preparing       分析 / 匹配 / 准备音源
  → planned         Recipe 已生成
  → armed           下一首已预热并等待 startAt
  → active          双轨过渡进行中
  → handoff         新轨成为当前轨
  → idle
```

以下情况必须立即取消当前 Recipe：

- 手动切歌；
- 用户关闭 AutoMix；
- 当前歌曲被定位或重新开始；
- 当前队列发生改变且下一首不再匹配；
- PCM 与 DSD 播放模式切换；
- 原生桥接程序退出或设备错误。

取消后必须：

1. 断开并释放 incoming 音源；
2. 清空 AudioNode、解码器和预热缓冲；
3. 恢复当前输出增益；
4. 恢复播放速度 `1.0×`；
5. 清除过渡状态并回退到普通播放或普通淡入淡出。

## 9. 接入方实现建议

引擎项目不应直接依赖 Electron、Windows WASAPI 或播放器队列。建议拆成三层：

### 9.1 Engine Core

只处理分析、Recipe 和确定性曲线，提供 JavaScript/TypeScript API 以及 JSON 协议。

### 9.2 Executor Adapter Contract

定义跨平台执行器接口：

```ts
interface AutoMixExecutorAdapter {
  prepare(recipe: TransitionRecipe, sources: PreparedSources): Promise<void>;
  arm(recipe: TransitionRecipe): Promise<void>;
  start(): Promise<void>;
  cancel(reason?: string): Promise<void>;
  dispose(): Promise<void>;
  onEvent(listener: (event: EngineEvent) => void): () => void;
}
```

Windows 原生播放器可以实现 `NativeWasapiExecutorAdapter`；浏览器/Electron 可以实现 `WebAudioExecutorAdapter`；其他语言播放器则通过 Sidecar JSON-RPC 调用 Engine Core，并自行实现双轨输出。

### 9.3 Host Integration

宿主只需提供：

- 当前轨和下一轨的 `TrackDescriptor`；
- 可访问的音频源路径或解码流；
- 两轨增益、播放速度和输出设备控制能力；
- 取消、手动切歌和异常退出回调；
- handoff 后更新当前轨的能力。

## 10. 验收测试矩阵

接入新的播放器执行器时至少覆盖：

- 普通 PCM 播放始终为 `1.0×`；
- `incomingDelay = 0`；
- 进入 15 秒、退出 16 秒；
- 进入 15 秒、退出 29 秒；
- `0.60×`、`1.40×` 极限调速；
- 过渡期间首个重音无额外峰值；
- 过渡结束不重播下一首开头；
- 取消、手动切歌和异常退出后恢复 `1.0×`；
- `44.1 kHz/16-bit → 96 kHz/24-bit`；
- 共享 DSD 转 PCM 后参与过渡；
- 独占 DSD 明确拒绝 AutoMix；
- 连续 100 次 handoff 不累积源帧误差；
- 分析完成时不阻塞当前音频输出；
- 分析取消、缓存命中、FFmpeg 异常和非法路径；
- Recipe、事件和播放器最终状态一致。

## 11. 当前实现状态与迁移建议

当前 Luma Music 仍保留原生执行器 `native/LumaDsdBridge.cs`，因此引擎和播放器之间存在两套执行实现：

- 引擎的 WebAudio 执行器；
- 播放器的原生 WASAPI/WSOLA 执行器。

这不是普通播放不可用，而是接入层需要明确声明的兼容边界。长期可以选择：

1. 将 WSOLA、双轨混音和统一时间轴正式迁入引擎，并由宿主只负责设备输出；或
2. 保留原生执行器，但把它正式定义为 `NativeWasapiExecutorAdapter`，并与引擎共享同一套时间轴规则、Recipe 夹具和诊断事件。

在没有完成第二套执行器的结果对照和真实设备测试前，不建议直接删除原生路径或强制所有普通 PCM 切换到 WebAudio。

## 12. 接入检查清单

- [ ] Engine Core 只负责分析、准备和 Recipe；
- [ ] Host 不改写 `startAt`、`duration`、`incomingDelay` 和曲线；
- [ ] 执行器使用墙钟时间采样 `playbackRate`；
- [ ] `incomingDelay` 期间保持 `1.0×`；
- [ ] 正常播放不启用变速；
- [ ] 双轨混音后统一经过限幅；
- [ ] handoff 使用连续源位置，不从头播放；
- [ ] 取消和异常退出恢复增益、速度和解码资源；
- [ ] 独占 DSD 拒绝混音，共享 DSD 先转 PCM；
- [ ] 原生和 WebAudio 执行器通过同一套回归夹具；
- [ ] 启动时报告 engine、algorithm 和 protocol 版本；
- [ ] 打包产物只包含一份实际使用的桥接程序和引擎运行时。

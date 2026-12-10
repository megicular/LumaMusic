# Luma Music 与 AutoMix Engine 职责边界及原生执行器迁移说明

> 状态：未完成的架构迁移提案。本文最初基于 Luma Music `0.4.4` 与引擎 `1.2.0` 编写，现已复核到播放器 `0.4.29` 与引擎 `1.4.1`；文中的“当前”除版本基线说明外，均指提案编写时状态。

## 文档目的

本文档用于说明 Luma Music `0.4.4` 与 `@luma/automix-engine` `1.2.0` 的实际播放架构，指出当前原生 PCM 路径与最初模块化目标之间的偏差，并向 AutoMix Engine 项目提出原生执行器归位需求。

本文档不是要求 AutoMix Engine 接管播放队列、音频设备、WASAPI、ASIO 或 DSD 位流。目标是让所有直接决定 AutoMix 听感的算法与 DSP 重新只有一份权威实现。

当前版本信息：

- Luma Music：`0.4.4`
- AutoMix Engine：`1.2.0`
- AutoMix 算法：`3.6.0`
- JSON-RPC 协议：`1`
- 目标平台：Windows x64 优先

## 一、结论摘要

当前架构可以概括为：

> AutoMix Engine 负责计算“怎样过渡”，Luma Music 的原生 PCM 后端负责“实际怎样处理并输出声音”。

引擎目前仍是过渡决策的唯一来源，负责分析、节点匹配、智能裁剪、调速曲线、增益曲线、响度目标、格式保护和限幅参数。但在主要使用的原生 PCM/WASAPI 路径中，以下 DSP 由 Luma Music 自己执行：

- 双轨 PCM 读取与混合
- 变速不变调
- 增益曲线采样与应用
- 峰值限幅
- 过渡开始、取消和交接状态机
- 交接后的播放位置连续性

这意味着相同的 `TransitionRecipe` 最终听感仍可能受到播放器本地实现影响。近期出现的“智能过渡期间类似混响、过渡结束立即恢复正常”问题就是实际案例：Recipe 没有错误，问题出在播放器原生执行器使用的保音高调速 DSP。

该问题现已在 Luma Music 中临时修复为 WSOLA，但代码位置仍不理想。应将通用的原生 AutoMix DSP 迁入引擎，由播放器仅保留设备、解码和传输适配。

## 二、当前实际职责划分

### AutoMix Engine 当前负责

- 使用 FFmpeg 分析音频。
- 识别节拍、BPM、乐句、重音、人声、静音和响度。
- 在设置的 `5–60 秒` 搜索范围内寻找前后歌曲的合适节点。
- 允许前后歌曲使用不相等的实际进出时长。
- 计算 `cueOut`、`cueIn`、`introOffset`、延迟和智能跳过区间。
- 判断使用锁拍、乐句融合还是普通淡入淡出。
- 计算过渡期间的目标调速倍率和完整调速曲线。
- 生成 256 点或指定点数的淡出、淡入和调速曲线。
- 计算前一首到后一首的线性响度目标。
- 计算格式差异保护、共享 DSD PCM 准备策略和限幅参数。
- 生成版本化 `TransitionRecipe`。
- 提供设置 Schema、校验、预设和引擎配置会话。
- 管理可跨播放器共享的分析缓存。
- 提供官方 Web Audio 执行器作为浏览器/Electron 回退路径。

### Luma Music 当前负责

- 播放队列、随机顺序、顺序播放、单曲循环和下一首选择。
- 决定何时请求预分析和何时把当前歌曲、下一首歌曲交给引擎。
- 普通 PCM 的 Media Foundation/FFmpeg 解码与 WASAPI 输出。
- DSD/DoP/ASIO、共享 DSD、独占模式和音频设备选择。
- 音量、暂停、恢复、拖动、媒体键和手动切歌。
- 将引擎 Recipe 传给原生 PCM 后端。
- 在原生路径中实际执行双轨混音、WSOLA、增益、限幅与交接。
- 处理过渡取消、丢失启动恢复、进度同步和歌曲状态更新。
- 播放栏、队列、视觉舞台、动画和所有 UI 展示。
- 保存 Luma Music 自己的引擎配置文件，并使用引擎 Schema 校验。

### 当前两条过渡执行路径

#### Web Audio 路径

引擎官方 `WebAudioTransitionExecutor`：

- 根据 Recipe 调度双轨媒体元素。
- 写入 `playbackRate`。
- 开启浏览器 `preservesPitch`。
- 应用增益曲线、限幅器和交接。

此路径的执行逻辑位于引擎，但真正的时域拉伸算法由 Chromium 媒体实现提供。

#### 原生 PCM 路径

Luma Music 的 `native/LumaDsdBridge.cs`：

- 保持同一个 WASAPI 进程完成正常播放、过渡和歌曲交接。
- 打开 incoming PCM 解码器。
- 读取 Recipe 中的 `fadeOut`、`fadeIn` 和 `playbackRate` 曲线。
- 使用播放器内的 WSOLA 执行保音高调速。
- 混合双轨、应用限幅并完成 handoff。

这是当前高音质 PCM 播放的主要路径，也是本次需要归位的部分。

## 三、为什么形成当前分叉

Luma Music 曾使用 Web Audio 完成过渡，但在 PCM 与 WebAudio 切换时出现过卡顿、位置错位、过渡后从头播放以及用户可感知的音质变化。为保持普通播放和过渡都处于同一个设备时钟，播放器改为原生 PCM/WASAPI 单进程执行。

这个方向本身正确：播放设备和连续 transport 应由播放器掌控。但实现过程中，通用 AutoMix DSP 也一起进入了播放器项目，导致原生执行器成为第二份 AutoMix 实现。

因此需要保留“原生单时钟播放”，但把其中可复用的 DSP 与过渡状态机抽回引擎。

## 四、已发生问题及归属证据

### 现象

部分锁拍过渡在播放速率偏离 `1.0×` 时出现类似混响、空心或立体声相位飘动的感觉；过渡结束、倍率回到 `1.0×` 后立即恢复正常。

### 原因

旧的 Luma Music 原生执行器采用重采样调速加相位声码器的组合保留音高。FFT 重叠处理会在鼓点、人声尾音和复杂立体声内容上产生时间扩散伪影。

### 当前临时修复

Luma Music `0.4.4` 已在播放器项目中用时域 WSOLA 替换旧相位声码器，并增加瞬态回归：

- `0.85×` 和 `1.15×` 测试音高误差均为 `0%`。
- 鼓点瞬态能量集中度分别为 `98.6%` 和 `100%`。
- 连续 12 次原生过渡均正确交接。
- 真实曲库的预分析、取消重备和自动启动测试通过。

此修复证明故障位于原生执行器，而不是节点规划或 Recipe。但 WSOLA 继续放在播放器中会造成长期双重维护，因此只应视为迁移前的可用基线。

## 五、目标职责边界

迁移后应遵守以下原则：

### 引擎拥有

- 节拍、人声、响度和结构分析。
- 节点规划、智能裁剪和所有 Recipe 生成。
- Web Audio 执行器。
- 原生 PCM AutoMix DSP 库。
- WSOLA 变速不变调。
- Recipe 曲线插值与逐样本/逐帧执行。
- 双轨增益与混合。
- 限幅器及其 attack/release 行为。
- 过渡执行状态机和引擎事件。
- 过渡取消后的倍率、增益和限幅复位。
- 与 Web Audio 执行器共享的确定性测试夹具。

### 播放器拥有

- 播放队列和播放模式。
- 正常播放 transport。
- 文件选择、解码器创建和 PCM 输入适配。
- WASAPI、ASIO、DSD/DoP 和设备生命周期。
- 主音量、暂停、拖动、媒体键和手动切歌。
- 向引擎提供当前/下一首 PCM 源。
- 消费 `EngineEvent`，更新当前歌曲和 UI。
- 发生原生执行器不可用时选择安全回退策略。

### 明确不迁入引擎

- 播放队列和随机播放顺序。
- “上一首还是回到开头”的播放器交互规则。
- 音频设备枚举与独占模式控制。
- DSD 位流输出实现。
- 媒体按键、系统媒体会话和全局快捷键。
- 播放器音量设置。
- 播放栏、队列、视觉舞台和动画。
- 封面与曲库缓存。

## 六、建议的引擎实现形式

不建议通过 JSON-RPC 标准输入输出实时传输 PCM。JSON-RPC 继续用于分析、配置和 Recipe；实时音频应通过进程内原生库处理，避免复制、IPC 抖动和额外延迟。

建议在引擎项目新增：

```text
native/
  windows/
    LumaAutoMix.Native/
      Contracts/
      Dsp/
        WsolaTempoProcessor.cs
        TransitionCurveSampler.cs
        TransitionLimiter.cs
        DualTrackMixer.cs
      Runtime/
        NativeTransitionExecutor.cs
        TransitionStateMachine.cs
      LumaAutoMix.Native.csproj
```

建议构建产物：

```text
dist/win-x64/LumaAutoMix.Native.dll
dist/win-x64/LumaAutoMix.Native.xml
```

建议由引擎定义与 NAudio 无关的 PCM 接口，避免把某个播放器的设备后端带进引擎：

```csharp
public interface IFloatPcmSource : IDisposable
{
    int SampleRate { get; }
    int Channels { get; }
    double PositionSeconds { get; }
    double DurationSeconds { get; }
    bool Ended { get; }
    int Read(float[] buffer, int offset, int frameCount);
}
```

播放器用薄适配器把 Media Foundation、FFmpeg 或其他解码器包装为 `IFloatPcmSource`。引擎不得创建或控制 WASAPI/ASIO 设备。

建议的执行器能力：

```csharp
public sealed class NativeTransitionExecutor : IDisposable
{
    public NativeTransitionExecutor(IFloatPcmSource outgoing, int outputSampleRate);
    public PreparedTransition Arm(TransitionRecipe recipe, IFloatPcmSource incoming);
    public int Read(float[] interleavedStereo, int offset, int frameCount);
    public bool Cancel(string reason);
    public TransitionSnapshot Snapshot { get; }
    public event EventHandler<EngineEvent> Event;
}
```

实际 API 可以调整，但必须满足：

- Recipe 是唯一参数来源，不在执行器中重新规划。
- 原生 arm 前必须校验 `recipeVersion` 与 `executorContractVersion`，不兼容时拒绝执行。
- 正常播放始终为 `1.0×`。
- 只有 `kind=beatmatch` 且 `pitchPreservation.required=true` 时启用 WSOLA。
- `fadeOut`、`fadeIn`、`playbackRate` 和 limiter 参数均按 Recipe 执行。
- incoming/outgoing 时长可以不对称。
- handoff 返回下一首的真实连续位置。
- 取消、手动切歌、seek 和异常都能恢复 `1.0×`、unity gain 和默认限幅状态。
- 立体声两声道必须共享同一套时间对齐决策，不能分别搜索造成声像漂移。

## 七、公共能力与版本建议

这是新增公开执行能力，建议 AutoMix Engine 升级到 `1.3.0`，算法版本仍保持 `3.6.0`，除非节点规划本身发生变化。

如果 JSON-RPC 方法没有变化，协议版本可以继续为 `1`。Node API 的 `hello()` 建议增加：

```json
{
  "capabilities": {
    "nativePcmExecutor": {
      "windowsX64": true,
      "transportOwnedByHost": true,
      "pitchPreservation": "wsola"
    }
  }
}
```

包中应包含原生 DLL、版本信息、许可证说明和最小 C# 接入示例。Luma Music 继续锁定精确 `.tgz`，安装包和 portable 不得引用工作区外的 DLL。

## 八、迁移步骤

1. 在引擎项目建立原生执行器合同和测试工程。
2. 从 Luma Music 提取 WSOLA、曲线采样、双轨混音、限幅和状态机。
3. 去除播放器特有的 WASAPI、FFmpeg 进程和 UI 依赖，使其成为通用 PCM DSP。
4. 使用 Luma Music 当前实现作为迁移前结果基线。
5. 发布 `@luma/automix-engine@1.3.0` 本地 `.tgz`，其中包含原生 DLL。
6. Luma Music 更新精确依赖并让 `LumaDsdBridge` 引用引擎 DLL。
7. 从 Luma Music 删除第二份 WSOLA、曲线、混音、限幅和 AutoMix 状态机实现。
8. Luma Music 只保留 PCM source adapter、WASAPI transport、DSD transport 和事件转发。
9. 重新构建安装包与 portable，并验证二者均内置同版本 DLL。

迁移期间不保留播放器旧 DSP 作为长期回退。出现异常时可以安全取消 AutoMix 或切换到引擎官方 Web Audio 执行器，但不能继续维护第二份算法源码。

## 九、测试与验收要求

### DSP 正确性

- 覆盖 `0.60×–1.40×` 全设置范围。
- 验证稳定音高、正确节奏比例和有限数值输出。
- 鼓点瞬态能量集中度不得低于当前 WSOLA 基线允许范围。
- 验证复杂立体声内容不会出现左右声道独立漂移。
- 验证倍率曲线起点和终点严格为 `1.0×`。
- 非过渡期间不得发生任何调速。

### 过渡正确性

- 节点、进出时长、introOffset、调速曲线和增益曲线与迁移前一致。
- 覆盖前 29 秒/后 15 秒等明显非对称过渡。
- 覆盖智能裁剪与淡入淡出同时存在。
- 覆盖锁拍、乐句融合和普通淡入淡出三类 Recipe。
- 覆盖单曲循环、顺序播放和固定随机队列。

### 格式与 transport

- `44.1 kHz/16-bit → 96 kHz/24-bit` 及反向过渡。
- FFmpeg 兼容转码源。
- 共享 DSD 转 PCM 后过渡。
- DSD 独占模式明确拒绝混音。
- 原生路径不得在过渡开始或结束时切换到 WebAudio。

### 生命周期

- 手动切歌、暂停、seek、取消和异常退出后状态完全复位。
- handoff 后下一首从实际过渡位置继续，不得从头播放。
- 第一首到第二首、第二首到第三首连续 AutoMix 均能触发。
- 连续执行至少 100 次过渡，无持续内存增长和解码器残留。

### 打包与源码唯一性

- Luma Music 源码中不再存在 `WsolaRateSampleProvider`。
- Luma Music 源码中不再存在通用的 Recipe 曲线采样、双轨 AutoMix 混音或限幅算法。
- 安装包和 portable 中的 `LumaAutoMix.Native.dll` 哈希一致。
- 安装版本内包含 AutoMix Engine、原生执行器和卸载程序。

## 十、完成定义

只有同时满足以下条件才算迁移完成：

- AutoMix Engine 成为规划和通用 DSP 执行的唯一源码来源。
- Luma Music 仍保持原生 WASAPI 单时钟连续播放，不重新引入 PCM/WebAudio 边界切换。
- 当前 `0.4.4` 的 WSOLA 听感、音高和瞬态基线没有退化。
- 队列、设备、DSD 和 UI 仍完全由播放器管理。
- 引擎升级后通过自身测试、Luma Music 完整测试、真实曲库原生冒烟和安装包验证。

## 相关现有实现位置

Luma Music 当前需要迁出的实现：

- `native/LumaDsdBridge.cs`：`WsolaRateSampleProvider`
- `native/LumaDsdBridge.cs`：`NativeAutomixProvider`
- `native/LumaDsdBridge.cs`：曲线采样、双轨增益、限幅与 handoff

Luma Music 应保留并改成薄适配器的部分：

- `native/LumaDsdBridge.cs`：Media Foundation/FFmpeg PCM source
- `native/LumaDsdBridge.cs`：WASAPI、ASIO 和 DSD transport
- `src/features/automix/runtime.js`：队列适配、预分析调度、事件展示和歌曲状态交接

AutoMix Engine 当前权威实现：

- `src/core/planner.js`
- `src/core/recipe.cjs`
- `src/analysis/`
- `src/web/web-audio-executor.js`
- `src/node/engine-service.cjs`

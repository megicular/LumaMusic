# Luma Music

一个从零构建的极简本地音乐播放器，不依赖在线曲库或旧播放器代码。

## 主要能力

- 播放 MP3、FLAC、WAV、OGG、OPUS、M4A、AAC 等常见格式，APE、WV、WMA、AIFF 自动转为兼容缓存。
- DSF / DFF 支持 DSD 位流独占与共享兼容模式；共享模式转换为 PCM 后可参与 AutoMix。
- 播放栏显示原始音质与实际输出规格，提供经典、高斯模糊、GPU 液态玻璃三种材质。
- 本地曲库、专辑、文件夹、固定随机队列、拖动排序、定位当前歌曲和媒体键控制。
- 独立 `@luma/automix-engine` 提供节拍/乐句分析、非对称智能过渡、智能裁剪、过渡期调速、响度衔接和格式保护。
- 智能锁拍由前后两首歌共同分担调速，两首歌都从 `1.0×` 线性变速到共同节奏，再线性恢复 `1.0×`。采用保持音调的时间拉伸，过渡结束、取消或手动切歌后恢复原速。

## AutoMix 设置归属

Luma Music 会先读取自己的本地 AutoMix 设置，再把设置传给引擎。设置保存在：

```text
%APPDATA%\Luma Music\settings\automix.json
```

引擎不会替播放器保存配置。设置页提供“一键恢复 AutoMix 默认设置”；重置结果同样写回上述播放器本地文件。引擎的音频分析缓存仍可跨播放器共享。

## 运行与构建

```powershell
pnpm install
pnpm check
pnpm start
```

构建 Windows 安装包：

```powershell
pnpm build:win
```

该命令会先删除旧的 `dist`，构建安装包，然后从新的 `dist/win-unpacked` 全量重建 `portable`，不会保留上一版本的引擎或资源文件。

源码边界见 [ARCHITECTURE.md](ARCHITECTURE.md)。Luma Music 只保留播放器队列、界面状态和交接适配；AutoMix 算法源码只存在于独立引擎项目中。

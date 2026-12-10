# 0.4.42 普通播放内存修复

同机、同一 1201 首曲库、1280×800 / DPR 1 测试，普通播放时原生音频进程约 42 MB，GPU 进程却约 542 MB。禁用 AutoMix 后依然能复现。

进一步单独启动用于 Windows 媒体控制的静音媒体元素，不播放任何歌曲，GPU 工作集也从 119.2 MB 涨到 545.2 MB。模块检查发现 GPU 进程额外载入 AMD H.264、HEVC 和 AV1 视频编码驱动。Chromium 在创建媒体加速工厂时探测编码支持；源代码参考：[RenderThreadImpl::GetGpuFactories](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/renderer/render_thread_impl.cc)。

启动时设置 `disable-accelerated-video-encode` 后，静音媒体元素继续正常播放，GPU 增量降到 0.3 MB。无需删除媒体控制锚点、切换音频执行器或关闭界面 WebGL 加速。

修复后的普通播放工作集总和为 568.4 MB，AutoMix 预分析为 575.9 MB，下一首原生预备完成后为 580.9 MB。原生音频进程分别为 41.7、42.5、50.1 MB。完整播放流程 GPU 峰值仅比启动时增加约 1 MB。统计口径是应用报告的各进程工作集相加，与任务管理器私有工作集的口径不同。

详细数据见 [原始进程统计汇总](qa/2026-10-03-memory.json)。完整功能回归继续覆盖双歌线性变速、变速不变调、12 次连续衔接、取消恢复、播放进度和原生生命周期。

复现检查：`pnpm test:memory`。此测试使用复制的配置、曲库和封面，不修改播放器原有设置；检查媒体控制锚点仍在播放，同时 GPU 工作集增量小于 80 MB。完整普通播放检查可运行 `node scripts/run-memory-audit.cjs --audit-assert-budget`。运行器结束后清理临时配置，保留 JSON 报告。

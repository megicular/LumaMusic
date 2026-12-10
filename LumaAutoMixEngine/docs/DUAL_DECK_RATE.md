# 双歌线性变速（1.5.0）

执行契约升级为 2，Recipe 版本仍为 1。旧原生执行器应拒绝新契约，避免静默忽略前一首的调速。

`playbackRate` 是后一首的目标倍速，新增 `outgoingPlaybackRate` 是前一首的目标倍速。两首歌分担相同幅度、相反方向的速度变化：若原始 BPM 比为 R，则前一首目标倍速为 2/(1+R)，后一首为 2R/(1+R)，目标 BPM 相同。每首歌仍受用户设置的最大调速幅度约束；分析可信度不足或节奏差过大时保留原速过渡。

`rateAt(recipe, elapsedSeconds, 'incoming' | 'outgoing')` 使用同一播放时钟。两首在 incomingDelay 后同时从 1 线性变化到目标速度，到达 rateEnvelope.enter 后保持，到 rateEnvelope.settle 后线性回到 1；settle 必须小于 1。曲线新增 `curves.outgoingPlaybackRate`，点数与其他曲线一致。媒体执行器不叠加相位修正或额外平滑，以保留线性斜率。

规划时按完整速度曲线的积分计算实际播放时长和起点，避免忽略加减速过程造成尾部截断或下一首交接位置偏差。原生播放器按实际消耗的源帧记录变速期间进度，并保留音频设备尚未播放的时间段。

两首均须保持音调：Web Audio 使用媒体元素 preservesPitch；原生 PCM 使用现有 WSOLA，前一首直接在当前解码缓冲上启用时间拉伸，避免重开文件造成跳帧。过渡完成或取消后恢复 1。

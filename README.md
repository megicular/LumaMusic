# Luma Music

A lightweight local music player for Windows with smart track transitions powered by AutoMix.

[简体中文](#简体中文) · [Windows Preview 7](https://github.com/megicular/LumaMusic/releases/tag/v0.4.43-preview.7)

## 简体中文

Luma Music 是一款面向 Windows 的轻量本地音乐播放器。做它的初衷很简单：用自己的音乐文件，也能听到自然的智能过渡，不必依赖在线曲库。

- **AutoMix 智能过渡**：分析前后两首歌的节拍和乐句，帮助两首歌自然衔接，不只是固定时长的淡入淡出。
- **常见本地格式**：支持 FLAC、MP3、WAV 等主流格式。DSD（DSF / DFF）在兼容播放模式下转为 PCM 输出；参与 AutoMix 时也使用 PCM。
- **轻量本地曲库**：按专辑、歌手或文件夹浏览和播放自己的音乐。

## 下载与构建

目前已有 [0.4.43 Preview 7](https://github.com/megicular/LumaMusic/releases/tag/v0.4.43-preview.7) Windows x64 私有预览包，不是正式版。

- [播放器文档](LumaMusic/README.md)
- [AutoMix 引擎文档](LumaAutoMixEngine/README.md)

## 许可证

播放器和 AutoMix 的自有代码采用 [MIT 许可证](LICENSE)。第三方组件仍按各自许可证分发，见 [第三方声明](LumaMusic/native/THIRD-PARTY-NOTICES.txt)。

# video-link-downloader

一个独立的小项目，用来从视频链接中提取视频并下载为 `mp4` 格式。

## 功能

- 输入一个视频页面链接
- 自动准备 `yt-dlp` 二进制
- 使用 `ffmpeg-static` 进行 `mp4` 输出
- 默认把文件保存到当前项目的 `downloads/` 目录

## 安装

```bash
cd /Users/zhengjialei/Desktop/自动化上传/brainstrom/video-link-downloader
npm install
```

## 使用

```bash
npm run download -- "https://www.youtube.com/watch?v=BaW_jenozKc"
```

自定义输出目录：

```bash
npm run download -- "https://example.com/video-page" --output-dir "./output"
```

自定义文件名：

```bash
npm run download -- "https://example.com/video-page" --name "我的视频"
```

查看帮助：

```bash
npm run download -- --help
```

## 说明

- 首次运行会自动下载 `yt-dlp` 到 `bin/` 目录。
- 如果系统里已经有 `yt-dlp` 或 `ffmpeg`，程序会优先直接使用系统版本。
- 输出目录默认是 `downloads/`。
- 该工具依赖 `yt-dlp` 对目标站点的支持情况。
- 某些站点可能需要登录态、Cookie 或额外参数，当前版本先实现通用公开链接下载。

## macOS 说明

如果你在 macOS 上遇到项目内二进制无法执行，可以直接安装系统版本：

```bash
brew install yt-dlp ffmpeg
```

安装后再次运行，程序会优先使用系统里的 `yt-dlp` 和 `ffmpeg`。

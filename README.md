# Video Transform

把公开视频链接异步转成 `MP4`，适合做本地工具验证和后续上线部署。

![Video Transform 首页截图](public/readme/homepage.png)

## 项目定位

这是一个移动优先的视频下载 Web App。用户粘贴单个公开视频链接后，服务端会异步排队处理，完成下载与转码，再提供一次性下载入口。

适合下面这类使用方式：

- 本地验证公开视频链接是否可以稳定下载
- 搭建自己的视频下载工具站
- 通过任务队列处理较慢的下载和转码流程
- 面向手机端和桌面端统一交互

## 核心功能

- 单链接异步任务：创建任务后轮询查看处理状态
- 多阶段状态：排队、解析、下载、转码、完成、失败、取消、过期
- 移动端适配：手机与桌面端均可顺畅提交和查看任务
- 匿名使用：无需登录，默认带单 IP 限流
- 即下即删：文件下载后立即从服务端删除；未下载文件按 TTL 自动清理
- 运行前诊断：会检查 Redis、worker、`yt-dlp` 和 `ffmpeg` 是否就绪

## 技术方案

- 前端与 BFF：Next.js App Router
- 队列：BullMQ
- 状态存储：Redis
- 执行器：独立 Node worker
- 媒体工具：`yt-dlp` + `ffmpeg`
- 部署：自有服务器，推荐 `web + worker + redis`

## 本地开发

1. 安装依赖

```bash
npm install
```

2. 准备环境变量

```bash
cp .env.example .env.local
```

3. 启动 Redis

```bash
docker run --rm -p 6379:6379 redis:7-alpine
```

4. 确保本机可执行 `yt-dlp` 和 `ffmpeg`

```bash
brew install yt-dlp ffmpeg
```

5. 启动 Web

```bash
npm run dev
```

6. 另开一个终端启动 worker

```bash
npm run worker
```

浏览器打开：

```bash
http://localhost:3000
```

## 环境变量

见 `.env.example`。

关键项：

- `REDIS_URL`：Redis 连接地址
- `DOWNLOAD_TMP_DIR`：临时下载目录
- `JOB_FILE_TTL_SECONDS`：未下载完成文件的保留秒数
- `JOB_TIMEOUT_SECONDS`：单任务最长执行时间
- `RATE_LIMIT_WINDOW_SECONDS`：限流窗口
- `RATE_LIMIT_MAX_REQUESTS`：每个窗口允许的匿名请求数
- `MAX_FILE_SIZE_MB`：单文件大小上限
- `YT_DLP_BIN` / `FFMPEG_BIN`：可执行程序路径

## 生产部署

项目已提供：

- `Dockerfile.web`
- `Dockerfile.worker`
- `docker-compose.yml`

直接启动：

```bash
docker compose up --build
```

## 附带 CLI 工具

仓库中还保留了一个轻量命令行下载工具目录 `video-link-downloader/`，适合单独通过终端快速验证下载链路。

## 主要文件

- `app/page.tsx`：首页入口
- `components/video-downloader-app.tsx`：主界面与轮询交互
- `app/api/jobs/route.ts`：创建任务
- `app/api/jobs/[jobId]/route.ts`：查询任务状态
- `app/api/jobs/[jobId]/download/route.ts`：下载文件
- `app/api/jobs/[jobId]/cancel/route.ts`：取消任务
- `scripts/worker.cjs`：队列消费与媒体处理
- `lib/jobs/*`：任务共享逻辑

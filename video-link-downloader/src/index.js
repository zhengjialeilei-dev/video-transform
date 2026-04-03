const path = require("node:path");

const { DOWNLOADS_DIR, downloadVideo, parseCliArgs } = require("./downloader");

function printHelp() {
  process.stdout.write(`
用法:
  npm run download -- "<视频链接>" [--output-dir ./downloads] [--name 文件名]

示例:
  npm run download -- "https://www.youtube.com/watch?v=BaW_jenozKc"
  npm run download -- "https://example.com/video-page" --name "我的视频"
  npm run download -- "https://example.com/video-page" --output-dir "./output"

说明:
  1. 首次运行会自动下载 yt-dlp 到当前项目的 bin/ 目录。
  2. 下载结果默认保存在当前项目的 downloads/ 目录。
  3. 程序会尽量将视频输出为 mp4 格式。
`);
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));

  if (args.help || !args.url) {
    printHelp();
    if (!args.url && !args.help) {
      process.exitCode = 1;
    }
    return;
  }

  const outputDir = path.resolve(process.cwd(), args.outputDir || DOWNLOADS_DIR);

  try {
    const result = await downloadVideo({
      url: args.url,
      outputDir,
      fileName: args.fileName,
    });

    process.stdout.write("\n下载完成。\n");
    process.stdout.write(`标题: ${result.title || "未知标题"}\n`);
    process.stdout.write(`平台: ${result.extractor || "未知平台"}\n`);
    process.stdout.write(`文件位置: ${result.outputPath}\n`);
  } catch (error) {
    process.stderr.write(`下载失败: ${error.message}\n`);
    process.exitCode = 1;
  }
}

main();


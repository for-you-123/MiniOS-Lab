# 复测与重新录制

## Step 4B 验收入口

双击 `CHECK_Windows.cmd` 使用交互模式。若希望脚本自动读取新服务的网址、检查并停止本次测试服务，请在 Windows 命令行运行 `CHECK_Windows.cmd --auto`。需要 WSL2、可用的 Windows Python 和 Playwright、Edge 或 Chrome，以及下文的 Linux 依赖。使用独立状态目录，自动模式不打开可见浏览器窗口。

检查 Windows-results 目录下的 host.txt、wsl.log、evidence.log、playwright.log 和各视口 audit.json。evidence.py 覆盖错误首答、真实编号、长度纠错、管道两条路径和全部页内阅读入口。完整浏览器通关另运行 acceptance/complete.py，须使用新的隔离实例。自动化结果只说明所测路径的功能表现。



本目录放独立验收工具。日常学习只需按项目 README 启动服务。所有运行都应使用普通用户及可信隔离环境。不要把已有学习服务地址交给自动测试。

## Windows 主机

运行根目录 CHECK_Windows.cmd，按窗口提示输入新启动的服务地址。详见 ../docs/Host-Verification.md。仅 WSL 终端复测可在项目根目录运行 bash acceptance/wsl-tests.sh。整个套件包含真实 367 秒等待。使用前台终端，如果后台运行继承了忽略 SIGINT 的设置，退出测试会超时。

## Linux 浏览器验收

确保 Python 3.10+、Playwright、可用 Chromium、Noto Sans CJK SC、FFmpeg（含 libass、libx264 和 AAC 编码器）。依赖建议装在独立环境中。示例在项目根目录运行。

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install playwright
python -m playwright install chromium
python acceptance/audit.py ./local-qa
```

可设置 BROWSER_EXE 为真实可用的 Chromium 可执行文件绝对路径，或用 BROWSER_CHANNEL=chrome。默认无头，可设置 SHOW_BROWSER=1。audit.py 检查五章课程目录、35 个入口、旧路径移除情况与第二章实时 FD 实验入口。默认检查 1280×720、1366×768、1536×864 和 1920×1080 的全部课程入口、前后导航、终端、实时观测、知识点和手册，移动端抽屉可另用 --width 390 检查；支持 --width 1366 单测。每个视口输出 audit.json、服务日志和 PNG。可用 --jobs 2 同时运行两组独立服务。LAB_URL 仅用于专用本机服务，切勿指向个人学习数据。未设置时 runner.py 每次均使用新端口、新进度目录，运行实际 bash start.sh 并在结束时核对清理。

### 整门课程操作检查

在未设置 LAB_URL 的 Linux 测试环境运行 python acceptance/complete.py。Windows 可将 LAB_URL 指向另一个全新的空进度测试服务。脚本在 1366×768 下按课程目录实际完成各项实验，校验服务结果、复盘、笔记和首页 35/35。不要与前述浏览器检查共用进度目录。

## 可选的自动录制和导出

手动录制请直接参考 [DEMO.md](../docs/DEMO.md)。本版未验证完整录制流程。旧版讲稿和字幕仅供参考。

```bash
unset LAB_URL
python3 verify.py
python3 acceptance/record.py ./take-01
python3 acceptance/export.py ./take-01
```

使用新目录。record.py --quick 可在另一目录快速排练，不能用于正式导出。正式录制约六分钟，通过 Chromium 截取随时间变化的原始 PNG 帧，保留 CDP 时间戳与脱去会话标识的事件记录。橙圈仅跟随鼠标。按实际时间戳在 25 fps 时间线上保留静止画面，视频上方为 1920×984 的浏览器视口，底部 96 像素独立放置章节和字幕。最后 8 秒展示随包历史 JSON 形成的验证表。历史 B 版曾使用 Playwright 1.62.0 和 Chromium 158。场景版未录制成片。可预留 2 GB 工作空间。

export.py 默认生成带内嵌中文字幕的无声 MP4、SRT 和 Markdown 中文讲稿。要制作同类合成旁白，在独立 Python 环境准备 numpy、sherpa-onnx 及 [MeloTTS 中英模型](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-melo-tts-zh_en.tar.bz2)，解压后运行以下命令。历史测试使用 sherpa-onnx 2.0.4，模型由 MyShell.ai 提供，许可见 MeloTTS-LICENSE.txt。模型与二进制依赖不随源代码分发。录屏与语音合成均在本地完成，未调用外部语音服务。

```bash
python3 -m pip install numpy sherpa-onnx
python3 acceptance/export.py ./take-01 --model /path/to/vits-melo-tts-zh_en
```

也可先用 --prepare 生成字幕和讲稿，放入自己录制的 360 秒 narration.wav，再用 --wav 导出。字幕中的 FD、进程号、管道编号、采样结论由本轮 run.json 生成。切勿沿用其他轮的讲解数据。录制器会验证正常对照、输出超时、已退出上游、实际读写端、错误选择前后 PID 及正确选择后的清理，证据不足时中止。不要为演示设置固定故障或指定 FD。录像自动化不代替现场亲手操作。

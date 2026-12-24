# MiniOS Lab · 运行验证与 Windows 复测说明

## Step 4B 验收入口

双击 `CHECK_Windows.cmd` 使用交互模式。若希望脚本自动读取新服务的网址、检查并停止本次测试服务，请在 Windows 命令行运行 `CHECK_Windows.cmd --auto`。需要 WSL2、可用的 Windows Python 和 Playwright、Edge 或 Chrome，以及下文的 Linux 依赖。使用独立状态目录，自动模式不打开可见浏览器窗口。

检查 Windows-results 目录下的 host.txt、wsl.log、evidence.log、playwright.log 和各视口 audit.json。evidence.py 覆盖错误首答、真实编号、长度纠错、管道两条路径和全部页内阅读入口。完整浏览器通关另运行 acceptance/complete.py，须使用新的隔离实例。自动化结果只说明所测路径的功能表现。



## 当前版本

课程共五章 35 项。verify.py 按目录执行 31 项命令、4 项实时实验及反例。test_regression.py 检查 8 组回归。test_course.py、test_fd_guide.py 和 test_seek.py 调用 Node 对接临时服务。在 Windows Node 转接环境，wait_service.cjs 等待本机端口转发就绪，限定 10 秒，只重试读取目录。失败时保留实际连接错误。

### 2026 年 12 月 23 日的 RC2 验收

在 Windows、WSL2 Ubuntu 和 Edge 环境中，独立副本的整门课程检查完成 35/35，核对了学习进度和笔记。此前的干净包解压后，Windows 启动脚本和 Linux 启动脚本均成功运行，四档桌面视口各检查 35 个入口。8 组回归通过，随机 Shell 排错完成 6 轮。另行指定两个故障位置各验证 4 轮。

以上结果来自移除旧组内决策题脚本前的验收。最后一次清理只核对源码引用、目录结构、文档链接和交付包内容，没有重复执行整套实验。下文的 Debian、旧版浏览器和 30 轮数据仅供历史对照。

## 场景版实测（课程结构改版前）

| 检查 | 历史结果 |
|---|---|
| 系统、内核和架构 | Debian GNU/Linux 13，Linux 6.18.64，x86_64，普通用户 |
| 构建与工具 | Python 3.12.16，GCC / g++ 14.2.0，GNU Make 4.4.1，Node.js 24.24.0，Playwright 1.62.0，FFmpeg 7.1.6 |
| 启动与代码 | bash start.sh 创建独立工作目录。JS 语法和 C++17 严格警告检查通过。 |
| 自动化测试 | 在 Linux 执行 bash acceptance/wsl-tests.sh，8 个既有入口全部完成。verify.py、demo_all.py、test_deep_all.py、check_ui.cjs、test_course.py、test_regression.py、benchmark.py、test_idle.py。回归 9/9。 |
| 浏览器 | Linux Chrome Headless Shell 159.0.8154.112。五个视口的 35/35 结果仅对应当时的八组路径首页。 |
| 刷新和清理 | Shell 刷新后会话、步骤和引擎 PID 一致。阻塞读者可停止。完成后检查进程组和临时目录。五个浏览器服务均以 SIGINT 正常退出。 |
| 空闲计时 | 等待 90 秒和 94 秒后分别恢复同一会话，再空闲 183 秒，进程组消失且恢复返回 410。累计真实等待 367 秒。 |
| 两份 C 练习 | 调度器初始版本把退出码 7 上报为 1792，管道初始版本在空输入上超时，由演练用定时器结束读者。两份参考程序各通过 4/4。 |

### 受控管道复测

| 过量写端位置 | 修复通过 | 直接确认阻塞读取 | 触发等待中位数 | 修复中位数 |
|---|---|---|---|---|
| cat → grep | 30/30 | 30/30 | 305.214 ms | 4.320 ms |
| grep → wc | 30/30 | 30/30 | 305.324 ms | 3.910 ms |

触发耗时包含设置的 300 ms 输出等待。上述结果只对应本机、这两处受控故障及该批输入。与教学成效无关。[旧场景版逐次记录](scenario-benchmark.json) 与 [历史 B 版数据](benchmark.json) 分开保留。

## 给本机复测人员

1. 解压到新的本地目录。确认默认 WSL 发行版为版本 2，使用普通用户，具有 README 工具链、gcc 和可用的 Node 18+。优先使用 WSL 原生 Node。若使用 Windows node.exe 转接，请如实记录并检查本机回环连接。
2. 在 Windows 激活已有的 Playwright Python 环境。先在命令行运行 python -c "import sys, playwright.sync_api; print(sys.executable)" 核对正在使用的解释器。日常学习无需安装 Playwright。
3. 在同一窗口运行 CHECK_Windows.cmd。WSL 套件包含 367 秒空闲计时。等新开的服务窗口打印地址后，将该地址填回检查窗口。不要填已有课程服务的地址。
4. 使用系统 Edge 或 Chrome 检查 1280×720、1366×768、1536×864 和 1920×1080 四个视口。核对新建 Windows-results-时间目录中的 host.txt、wsl.log、playwright.log 和 ui 下的四份 audit.json。留意最终退出码，任一阶段失败都分项记录。
5. 若 test_course.py 连接被拒绝，在 WSL 中记录 node -p "process.platform" 和 command -v node，再分别运行 python3 test_course.py 与 python3 test_regression.py，保留首次失败日志。最后再核对整套流程。
6. 在项目根目录的 WSL 终端运行 python3 practice/check.py both --reference。结束时按 Ctrl+C 停止本次服务，检查是否有残留进程、临时目录或未完成保存。不要删除本人学习目录。

本轮未录制新版成片，未上传视频或代码，未提交比赛。

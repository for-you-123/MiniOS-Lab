# B 版验证记录

> 历史 B 版验证记录，仅供追溯，不代表当前五章课程目录改版后的 UI 验收结果。当前课程导航的集成测试请运行 `python3 test_course.py`；浏览器复测状态见 [UI-Review](docs/UI-Review.md)。

2026-12-21，Debian GNU/Linux 13，Linux 6.18.64 x86_64，普通用户，Python 3.13.5、g++ 14.2.0、Node 24.24.0。所有结果为本地开发环境测量。这里的“通过”指相应脚本断言或记录项成功，不等于代码行覆盖率或教学效果。

## B 版实测

| 命令或检查 | 结果 |
|---|---|
| bash start.sh | 只提供系统 PATH 和临时 HOME 等最小环境启动。单次约 5.20 秒，6 个 HTML 页面 请求均为 HTTP 200。Ctrl+C 后退出 0，工作目录清理完成 |
| python3 verify.py | 5 章和完整顺序、31 项命令参考路径、4 组命令反例、3 组实时未完成路径、进程、FD、管道及 6 轮随机管道修复全部通过 |
| python3 demo_all.py | 旧版 24 项及原有 4 项命令拒绝检查通过 |
| python3 test_deep_all.py | process、fd、pipe、shell 四条路径通过，退出及清理符合断言 |
| node check_ui.cjs | 35 个引导和指定错误规则通过 |
| python3 test_course.py | 模拟 DOM 加真实服务。8 组主题、29 个链接、3 个预测、离页保存、恢复、错误选择、正确修复及复盘回写通过 |
| python3 test_regression.py | 历史测试结果，下表仅列当前保留的检查 |
| python3 test_idle.py | 真实计时。第 90 秒和第 184 秒恢复到原 PID 和步骤，再空闲 183 秒后组内无进程，恢复返回 410 |
| python3 benchmark.py --rounds 30 | 两处故障各 30 轮，60 轮均通过 |
| node --check 逐个检查 static/*.js | 13 个脚本语法检查通过 |
| g++ -std=c++17 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -pthread src/live.cpp tools/native_probe.cpp | 两个翻译单元均通过 |

## 回归范围

| 测试 | 校验内容 |
|---|---|
| test_build | 复现缺失依赖。带换行的 AB 未通过，两个字节 AB 通过，重新构建为 AC 后当前验收撤销 |
| test_ipc | 单独查看三个类别中的任意一个只满足一个里程碑。完整 ipcs 通过 |
| test_custom_tmp | 在自定义 TMPDIR 中核对真实 pwd 与隐藏文件 |
| test_state | 首次作答为 false 仍能保留，旧笔记不会覆盖新笔记。两服务并发写 20 条，重启读回 |
| test_fd_pipe | 父子偏移 0→3→4，重新打开后父 4 子 0，再读父 4 子 1。管道填满、排空、唤醒、关写端保留 5 字节、读完再 EOF |
| test_cleanup | 四类实验旧步骤 409，异常停止自有引擎后 410 且子进程消失。重复 100 次阻塞读者启动与停止，服务 FD 数前后一致 |
| test_scene | 对真实快照运行 JS 渲染。修复前无答案解释，修复后展示退出码。达到 80 步上限不会误报通过或显示 undefined |
| test_limits | 普通 sleep 超时和超出报告上限的输出均标记失败 |

## 管道诊断重复试验

在根目录执行 `python3 benchmark.py --rounds 30`。原始记录见 [docs/benchmark.json](docs/benchmark.json)。脚本固定故障位置以保障两类均有覆盖，FD 编号仍由引擎分配。不在正常教学运行中设置测试变量。

每轮从新引擎开始，触发受控故障后独立读取 /proc 核对 FD，先选择独立通道，验证两个写端都还存在，四个 PID 均未变化。再关闭证据匹配的写端，确认原控制 PID、输出 2、三条命令退出值均为 0、清理报告通过，四个 PID 随后消失。任何一次失败会中断脚本。

| 残留写端 | 通过 | 对应读者采样确认 | 触发动作中位数 | 修复动作中位数 |
|---|---:|---:|---:|---:|
| P1，cat 至 grep | 30/30 | 30/30 | 304.63 ms | 3.77 ms |
| P2，grep 至 wc | 30/30 | 30/30 | 304.34 ms | 4.04 ms |

时间用 perf_counter_ns 记录本机 HTTP 单次动作往返。触发包含设计中的 poll 等待 300 ms，修复包含再次采样、原管道收尾、清理和返回。不含人的思考时间、网页渲染和前面的准备步骤。没有用这些数字推断其他设备性能、外部故障识别率或多人并发能力。

## B 版验证范围和后续建议

- 本文记录的 B 版当时只做了模拟 DOM 等检查。后续五章版本的 Windows、WSL2 和 Edge 验收另见[运行验证](docs/Host-Verification.md)。
- 在答辩电脑实际双击启动，检查字体、缩放、按钮、页内滚动、复盘和切换端口。观察时以当地 /proc 权限为准。
- 尚未开展真人教学效果评估、长时间压力测试、完整代码覆盖率统计或跨发行版兼容性认证。

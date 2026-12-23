# MiniOS Lab 实验题目的公开问题参考

2026 年 12 月 22 日整理　｜　MiniOS Lab · 教学需求与题目设计

## 取材方法与边界

选取 [电子科技大学《Linux操作系统编程》课程页](https://www.icourse163.org/course/UESTC-1003040002?tid=1003244007) 所列的文件操作、进程、线程、同步和通信主题，按关键词寻找能够在本地用小实验复现的公开技术问题。下表是 9 个帖子及其与项目实验主题的对应关系。第一列链接指向原帖，第二列是对讨论问题的简述，第三、四列是本项目独立设计的实验主题和观察方法。

这些发帖者没有体验过 MiniOS Lab。帖子属于按主题挑选的案例，不能推算问题发生率，无法据此断言学习成绩提高。课程页只用于核对课程范围，没有把无法核验的 MOOC 评论当成学生反馈。校园在线评测系统及岗位设定均为虚构。

| 来源与主题 | 公开问题 | 在校园在线评测系统里怎么练 | 学生应留下什么 |
|---|---|---|---|
| [1 · Make 依赖](https://stackoverflow.com/questions/8244756/make-forcing-a-rule-to-be-used) | 构建缺少输入时，为什么找不到可用规则？ | 先预演构建，再复现缺少 b.txt 的失败，读规则、补回文件并重建。 | 首次报错、依赖关系和实际交付字节。 |
| [2 · 硬链接](https://unix.stackexchange.com/questions/122333/how-to-tell-which-file-is-original-if-hard-link-is-created) | 创建硬链接后，能否从文件名判断哪个是原件？ | 追查为什么日志和“备份”会一起变动。 | 同一文件系统中的 inode 对照。解释为何需要独立副本。 |
| [2 · 共享偏移](https://stackoverflow.com/questions/11324913/two-file-descriptor-from-different-process-point-to-the-same-entry-in-open-file) | 子进程读取继承的描述符，会改变父进程的读取位置吗？ | 父进程先检查文件开头，复核员分别用继承与重新打开的描述符读取。 | 两次读取字符与双方偏移，对照两种打开方式。 |
| [3 · 点号文件](https://stackoverflow.com/questions/28972757/linux-directory-starting-with-dot) | 点号开头的目录为何在普通列表中消失？ | 恢复漏项，排除子目录，复核成绩文件权限。 | 清单范围、隐藏项与权限变化。 |
| [4 · 已退出进程](https://stackoverflow.com/questions/2539124/how-to-detect-defunct-processes-on-linux) | 子进程已失去执行能力，为什么进程表里还有它？ | 同一个 PID 依次经过等待、退出、Z 态和回收。 | 状态快照、回收 PID、解码后的退出码。 |
| [5 · 线程身份](https://stackoverflow.com/questions/57755149/does-getpid-return-different-values-in-each-thread-of-a-process) | 多个线程调用 getpid 能否得到不同标识？ | 需要区分两份工作日志来自同一进程中的哪个线程。 | PID、TID 和信号掩码的对照。 |
| [6 · 生产和消费](https://stackoverflow.com/questions/27901236/multi-threading-consumers-and-producers) | 消费者被唤醒后，为何仍要检查条件？ | 分别核对单槽轨迹，推演两个消费者同时醒来的情况。 | 实测 put 与 take 次序。另行标明双消费者属于推演。 |
| [7 · 消息类型](https://stackoverflow.com/questions/14977723/ipc-msgrcv-receiving-only-two-specific-types-of-messages) | 请求和回复共用队列时，如何选取想要的消息？ | 区分评测任务和成绩，指定接收类型，核查清理。 | 类型、内容与清理结果。 |
| [8 · 管道未结束](https://stackoverflow.com/questions/9254198/do-i-understand-how-unix-file-descriptors-work-in-c) | 为什么连接管道后 wc 一直等待？ | 找出多余的写端，通过读者和上游状态排除干扰项。 | 本次管道对象、控制进程 PID、FD 方向、修复前后的输出和清理记录。 |

## 哪些问题值得优先演示

- **共享偏移**　既要复核员从头读，又要保留不受覆盖影响的原文。先让学生解释独立 open 能满足哪一项，再解释为什么还需要独立存储。
- **僵尸进程**　先让学生在进程表中找到已退出的 PID，再对照 waitpid 的返回值及其输出参数。第二步小程序让学生亲手修正错误的退出码。
- **管道故障**　保留原控制进程，容许一次选错。重新匹配读者与写端，再检查输出和退出码。随后把诊断还原成一处 C 代码修改。

## 将来如何验证学习效果

如果以后能安排自愿体验，可先记录学员在没有提示时对三个问题的判断，再让其操作实验。最后换一组文件、退出状态或管道布局，要求独立定位和解释。分别记录提示使用、能否完成、能否给出正确证据以及仍然困惑的地方。不要收集姓名、学号或账号信息。

| 问题 | 初次判断及依据 | 操作中卡在哪里 | 换条件后能否独立解释 | 需改进的内容 |
|---|---|---|---|---|
| 文件读取 | 待采集 | 待采集 | 待采集 | 待采集 |
| 进程回收 | 待采集 | 待采集 | 待采集 | 待采集 |
| 管道结束 | 待采集 | 待采集 | 待采集 | 待采集 |

目前仅完成问题调研与功能验证。浏览器脚本通过次数、服务响应时间和内核采样次数都不计作学生体验数据。

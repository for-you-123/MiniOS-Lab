#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

/* 调度器必须报告判题子进程的真实退出码。参数是本轮模拟的判题结果。 */
int main(int argc, char **argv) {
    if (argc != 2) return 64;
    char *end;
    long result = strtol(argv[1], &end, 10);
    if (*argv[1] == '\0' || *end != '\0' || result < 0 || result > 255) return 64;
    pid_t child = fork();
    if (child < 0) { perror("fork"); return 1; }
    if (child == 0) _exit((int)result);

    int status = 0;
    pid_t reaped;
    do {
        reaped = waitpid(child, &status, 0);
    } while (reaped == -1 && errno == EINTR);
    if (reaped != child) { perror("waitpid"); return 2; }

    /* TODO 判题失败有时被报告为成功。修复下面两行，区分终止类型、等待状态和退出码。
       不要直接使用命令行参数。子进程若因信号终止，父进程返回 3。 */
    if (reaped == 0) return 3;
    int code = status;

    printf("child=%ld reaped=%ld result=%d\n", (long)child, (long)reaped, code);
    return 0;
}

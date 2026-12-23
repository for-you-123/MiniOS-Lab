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

    /* waitpid 的返回值标识被回收的子进程。status 中编码了终止信息。 */
    if (!WIFEXITED(status)) return 3;
    int code = WEXITSTATUS(status);

    printf("child=%ld reaped=%ld result=%d\n", (long)child, (long)reaped, code);
    return 0;
}

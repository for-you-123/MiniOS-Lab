#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

/* 一个进程供给短日志，另一个一直统计到 EOF。父进程先结束写入，再等待回收。 */
static int count_lines(int fd) {
    char buf[16];
    size_t lines = 0;
    for (;;) {
        ssize_t n = read(fd, buf, sizeof buf);
        if (n < 0 && errno == EINTR) continue;
        if (n < 0) return 1;
        if (n == 0) break;
        for (ssize_t i = 0; i < n; ++i) if (buf[i] == '\n') ++lines;
    }
    if (dprintf(STDOUT_FILENO, "reader=%ld lines=%zu\n", (long)getpid(), lines) < 0)
        return 2;
    return 0;
}

int main(int argc, char **argv) {
    if (argc != 2 || strlen(argv[1]) > 512) return 64;
    int channel[2];
    if (pipe(channel) < 0) { perror("pipe"); return 1; }
    pid_t child = fork();
    if (child < 0) { perror("fork"); return 1; }
    if (child == 0) {
        close(channel[1]);
        alarm(3);  /* 仅为课堂故障设置上限。正常读到 EOF 时不会触发。 */
        int result = count_lines(channel[0]);
        close(channel[0]);
        _exit(result);
    }

    close(channel[0]);
    fprintf(stderr, "producer=%ld writer_fd=%d reader=%ld\n",
            (long)getpid(), channel[1], (long)child);
    size_t left = strlen(argv[1]);
    const char *p = argv[1];
    while (left) {
        ssize_t n = write(channel[1], p, left);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) { perror("write"); return 2; }
        left -= (size_t)n;
        p += n;
    }

    /* 读者还会消耗管道中的剩余数据，然后才能看到 EOF。 */
    close(channel[1]);
    int status = 0;
    pid_t reaped;
    do {
        reaped = waitpid(child, &status, 0);
    } while (reaped < 0 && errno == EINTR);

    if (reaped != child) return 3;
    if (!WIFEXITED(status)) {
        if (WIFSIGNALED(status))
            fprintf(stderr, "reader stopped by signal %d; check EOF\n", WTERMSIG(status));
        return 4;
    }
    return WEXITSTATUS(status);
}

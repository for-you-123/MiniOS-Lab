#!/usr/bin/env bash
# Use a private, throwaway copy inside the distribution, including for test fixtures.
set -eu
cd "$(dirname "$0")/.."
uname -srm
cat /etc/os-release
for tool in python3 g++ gcc node make; do "$tool" --version | head -n 1; done
if command -v ffmpeg >/dev/null; then ffmpeg -version|head -1; else echo "WSL ffmpeg unavailable (only needed to export video)"; fi
if ! python3 -m playwright --version; then echo "WSL Playwright optional when testing from Windows"; fi
test "$(id -u)" != 0 || { echo 'Use a non-root WSL user'; exit 1; }
test -r /proc/self/status
test -r /proc/self/fdinfo/0
work=$(mktemp -d /tmp/minios-verify.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
cp -r ./*.py ./*.cjs start.sh src static tools "$work"
cd "$work"
export MINIOS_LAB_STATE="$work/state"
unset PYTHONOPTIMIZE MINIOS_TEST_CHALLENGE_PIPE MINIOS_TEST_FD_PADDING
bash -n start.sh
for item in static/*.js; do node --check "$item"; done
g++ -std=c++17 -Wall -Wextra -Wpedantic -Werror -fsyntax-only -pthread src/live.cpp tools/native_probe.cpp
for t in verify.py demo_all.py test_deep_all.py check_ui.cjs test_course.py test_seek.py test_fd_guide.py test_regression.py benchmark.py test_idle.py; do
  echo "=== $t ==="
  case "$t" in
    *.cjs) node "$t";;
    benchmark.py) python3 "$t" --rounds 30;;
    *) python3 -u "$t";;
  esac
done
echo 'PASS all WSL scripted tests'

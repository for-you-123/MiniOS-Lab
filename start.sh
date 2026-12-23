#!/usr/bin/env bash
# MiniOS Lab 完整版一键启动（WSL2）
# 在 Linux 原生临时目录里运行，避免 /mnt/c 的 drvfs 挂载性能与权限问题。
set -euo pipefail
if [[ -n "${MINIOS_LAB_STATE:-}" && "$MINIOS_LAB_STATE" != /* ]]; then
  export MINIOS_LAB_STATE="$PWD/$MINIOS_LAB_STATE"
fi
cd "$(dirname "${BASH_SOURCE[0]}")"

missing=""
for cmd in python3 gcc g++ make readelf ps kill stat prlimit ipcs grep wc cat find chmod; do
  command -v "$cmd" >/dev/null 2>&1 || missing="$missing $cmd"
done
if [ -n "$missing" ]; then
  printf '缺少依赖:%s\n' "$missing" >&2
  printf 'Ubuntu/WSL 可一次安装：sudo apt update && sudo apt install -y build-essential python3 binutils procps util-linux\n' >&2
  exit 1
fi

work=$(mktemp -d /tmp/minios-full.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
cp -r server.py projects.py live_server.py assessment.py tools src static "$work"
cd "$work"

printf 'MiniOS Lab 启动中…（本次将用 g++ 编译观测器与实时实验引擎，请稍候）\n'
printf '编译完成后，用 Windows 浏览器打开下面显示的地址（默认 8767，被占用会自动换端口）。Ctrl+C 退出。\n'
python3 -u server.py "$@"

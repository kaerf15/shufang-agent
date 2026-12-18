#!/usr/bin/env bash
# 安全部署（避免打断线上正在回答的会话）：
#   1) 等待 eve 会话空闲：world.db 里最新事件时间距今 > 8 秒（最多等 180 秒）
#   2) 拉代码 → eve build → 优雅重启（systemd TimeoutStopSec=25，不再 SIGKILL 丢状态）
# 用法：bash scripts/deploy-safe.sh [ssh-host]   （默认 sg-vps；先在本地 git push）
set -euo pipefail
HOST="${1:-sg-vps}"
ssh -o ConnectTimeout=20 "$HOST" 'bash -s' <<'EOS'
set -e
cd /opt/shufang-agent
echo "[deploy-safe] 等待线上会话空闲…"
python3 - <<'PY'
import sqlite3,json,time,sys
try:
    con=sqlite3.connect("/opt/shufang-agent/.eve/.workflow-data/world.db")
    for attempt in range(60):
        mx=0
        for (doc,) in con.execute("select doc from events"):
            try:
                d=json.loads(doc); v=d.get("createdAt",{}).get("value")
                if v:
                    t=time.mktime(time.strptime(v[:19],"%Y-%m-%dT%H:%M:%S"))-time.timezone
                    if t>mx: mx=t
            except Exception: pass
        idle=time.time()-mx if mx else 999
        if idle>8:
            print("[deploy-safe] 会话空闲 %.0fs，继续部署" % idle); break
        print("[deploy-safe] 有会话活跃（%.1fs 前还有事件），等 3s…" % idle); time.sleep(3)
    else:
        print("[deploy-safe] 等待超时，放弃本次部署（不打断会话）"); sys.exit(1)
except FileNotFoundError:
    print("[deploy-safe] 无 world.db，直接继续")
PY
export PATH=/opt/node24/bin:$PATH
git pull -q origin main
set -a; . /etc/shufang-agent.env; set +a
npx eve build 2>&1 | tail -1
systemctl restart shufang-agent
sleep 6
systemctl is-active shufang-agent
EOS

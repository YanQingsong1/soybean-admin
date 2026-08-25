#!/bin/bash
# ============================================
# 服务器环境检查脚本
# 在服务器上执行: bash check-env.sh
# ============================================

echo "========================================"
echo "  Soybean Admin 环境检查"
echo "========================================"
echo ""

# 检查操作系统
echo "【操作系统】"
cat /etc/os-release 2>/dev/null || cat /etc/lsb-release 2>/dev/null || uname -a
echo ""

# 检查 CPU 和内存
echo "【系统资源】"
echo "CPU 核心数: $(nproc)"
echo "总内存: $(free -h | awk '/Mem:/ {print $2}')"
echo "可用内存: $(free -h | awk '/Mem:/ {print $7}')"
echo "磁盘空间:"
df -h / | tail -1
echo ""

# 检查 Node.js
echo "【Node.js 环境】"
if command -v node &> /dev/null; then
    echo "Node.js: $(node -v)"
else
    echo "Node.js: ❌ 未安装"
fi

if command -v pnpm &> /dev/null; then
    echo "pnpm: $(pnpm -v)"
else
    echo "pnpm: ❌ 未安装"
fi

if command -v npm &> /dev/null; then
    echo "npm: $(npm -v)"
else
    echo "npm: ❌ 未安装"
fi

if command -v pm2 &> /dev/null; then
    echo "pm2: $(pm2 -v)"
else
    echo "pm2: ❌ 未安装"
fi
echo ""

# 检查 PostgreSQL
echo "【PostgreSQL 环境】"
if command -v psql &> /dev/null; then
    echo "psql: $(psql --version)"
    # 检查服务状态
    if systemctl is-active --quiet postgresql 2>/dev/null; then
        echo "PostgreSQL 服务: ✅ 运行中"
    elif pg_isready 2>/dev/null; then
        echo "PostgreSQL 服务: ✅ 运行中 (pg_isready)"
    else
        echo "PostgreSQL 服务: ⚠️  未运行或状态未知"
    fi
    # 检查版本
    psql --version 2>/dev/null
    # 列出数据库
    echo "现有数据库:"
    sudo -u postgres psql -l 2>/dev/null || psql -U postgres -l 2>/dev/null || echo "  (无法获取数据库列表)"
else
    echo "PostgreSQL: ❌ 未安装"
fi
echo ""

# 检查 Redis
echo "【Redis 环境】"
if command -v redis-server &> /dev/null; then
    echo "redis-server: $(redis-server --version)"
    if command -v redis-cli &> /dev/null; then
        if redis-cli ping &> /dev/null; then
            echo "Redis 服务: ✅ 运行中"
        else
            echo "Redis 服务: ⚠️  未运行"
        fi
    fi
else
    echo "Redis: ❌ 未安装"
fi
echo ""

# 检查 Nginx
echo "【Nginx 环境】"
if command -v nginx &> /dev/null; then
    echo "nginx: $(nginx -v 2>&1)"
    if systemctl is-active --quiet nginx 2>/dev/null; then
        echo "Nginx 服务: ✅ 运行中"
    else
        echo "Nginx 服务: ⚠️  未运行"
    fi
else
    echo "Nginx: ❌ 未安装"
fi
echo ""

# 检查已占用端口
echo "【已占用端口】"
echo "以下端口正在使用:"
ss -tlnp 2>/dev/null | grep -E ':(80|443|3000|5432|6379|8080|9527|1314)' || netstat -tlnp 2>/dev/null | grep -E ':(80|443|3000|5432|6379|8080|9527|1314)' || echo "  (无法获取端口信息)"
echo ""

# 检查 iptables/防火墙
echo "【防火墙状态】"
if command -v iptables &> /dev/null; then
    echo "iptables 已安装"
    echo "当前规则 (前10条):"
    iptables -L -n 2>/dev/null | head -15
fi
echo ""

echo "========================================"
echo "  环境检查完成"
echo "========================================"
echo ""
echo "📋 请将以上输出反馈给部署助手，以便制定精确的部署方案。"

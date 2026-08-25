#!/bin/bash
# ============================================
# 服务器环境安装脚本 (Ubuntu 22.04)
# 在服务器上执行: bash setup-server.sh
# ============================================

set -e

echo "========================================"
echo "  Soybean Admin 服务器环境安装"
echo "  适用于 Ubuntu 22.04 LTS"
echo "========================================"
echo ""

# 确认操作
read -p "⚠️  此脚本将安装 Node.js, pnpm, PM2, Nginx, PostgreSQL, Redis。确认继续? (y/N): " confirm
if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
    echo "已取消"
    exit 0
fi

# 1. 更新系统
echo ""
echo "【1/7】更新系统..."
sudo apt update && sudo apt upgrade -y
echo "✅ 系统更新完成"

# 2. 安装基础工具
echo ""
echo "【2/7】安装基础工具..."
sudo apt install -y curl wget git unzip software-properties-common ca-certificates gnupg
echo "✅ 基础工具安装完成"

# 3. 安装 Node.js 20
echo ""
echo "【3/7】安装 Node.js 20..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
    if [ "$NODE_VERSION" -ge 20 ]; then
        echo "Node.js $(node -v) 已安装，跳过"
    else
        echo "当前 Node.js 版本过低，正在升级..."
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
        sudo apt install -y nodejs
    fi
else
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt install -y nodejs
fi
echo "Node.js 版本: $(node -v)"
echo "✅ Node.js 安装完成"

# 4. 安装 pnpm 和 PM2
echo ""
echo "【4/7】安装 pnpm 和 PM2..."
sudo npm install -g pnpm pm2
echo "pnpm 版本: $(pnpm -v)"
echo "pm2 版本: $(pm2 -v)"
echo "✅ pnpm 和 PM2 安装完成"

# 5. 安装 Nginx
echo ""
echo "【5/7】安装 Nginx..."
if command -v nginx &> /dev/null; then
    echo "Nginx 已安装: $(nginx -v 2>&1)"
else
    sudo apt install -y nginx
    sudo systemctl enable nginx
    sudo systemctl start nginx
    echo "✅ Nginx 安装完成"
fi

# 6. 安装 PostgreSQL
echo ""
echo "【6/7】安装 PostgreSQL..."
if command -v psql &> /dev/null; then
    echo "PostgreSQL 已安装: $(psql --version)"
else
    sudo apt install -y postgresql postgresql-contrib
    sudo systemctl enable postgresql
    sudo systemctl start postgresql
    echo "✅ PostgreSQL 安装完成"
fi

# 创建数据库和用户 (如果不存在)
echo "  配置数据库..."
DB_USER="soybean_admin"
DB_PASS="your_db_password"
DB_NAME="soybean_admin"

sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';"

sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"

sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};"

# 配置 PostgreSQL 允许本地连接
PG_HBA=$(sudo -u postgres psql -t -c "SHOW hba_file;" | tr -d ' ')
if [ -f "$PG_HBA" ]; then
    # 确保本地用户可以通过密码认证连接
    if ! grep -q "^local.*all.*all.*md5" "$PG_HBA" 2>/dev/null; then
        echo "local   all             all                                     md5" | sudo tee -a "$PG_HBA" > /dev/null
        echo "host    all             all             127.0.0.1/32            md5" | sudo tee -a "$PG_HBA" > /dev/null
        echo "host    all             all             ::1/128                 md5" | sudo tee -a "$PG_HBA" > /dev/null
        sudo systemctl restart postgresql
    fi
fi
echo "✅ PostgreSQL 配置完成"

# 7. 安装 Redis
echo ""
echo "【7/7】安装 Redis..."
if command -v redis-server &> /dev/null; then
    echo "Redis 已安装: $(redis-server --version)"
else
    sudo apt install -y redis-server
    sudo systemctl enable redis-server
    sudo systemctl start redis-server
fi

# 设置 Redis 密码
REDIS_PASS="your_redis_password"
REDIS_CONF="/etc/redis/redis.conf"
if [ -f "$REDIS_CONF" ]; then
    # 设置密码
    sudo sed -i "s/^# requirepass .*/requirepass ${REDIS_PASS}/" "$REDIS_CONF"
    sudo sed -i "s/^requirepass .*/requirepass ${REDIS_PASS}/" "$REDIS_CONF"
    # 如果没有 requirepass 行，添加一个
    if ! grep -q "^requirepass" "$REDIS_CONF"; then
        echo "requirepass ${REDIS_PASS}" | sudo tee -a "$REDIS_CONF" > /dev/null
    fi
    # 绑定本地访问
    sudo sed -i "s/^bind .*/bind 127.0.0.1/" "$REDIS_CONF"
    sudo systemctl restart redis-server
fi
echo "✅ Redis 安装完成"

# 完成
echo ""
echo "========================================"
echo "  ✅ 环境安装完成！"
echo "========================================"
echo ""
echo "已安装组件:"
echo "  - Node.js: $(node -v)"
echo "  - pnpm: $(pnpm -v)"
echo "  - PM2: $(pm2 -v)"
echo "  - Nginx: $(nginx -v 2>&1)"
echo "  - PostgreSQL: $(psql --version)"
echo "  - Redis: $(redis-server --version)"
echo ""
echo "⚠️  重要提示:"
echo "  1. 请修改数据库密码: your_db_password"
echo "  2. 请修改 Redis 密码: your_redis_password"
echo "  3. 数据库用户: soybean_admin"
echo "  4. 数据库名: soybean_admin"
echo ""
echo "下一步: 上传项目文件并运行 deploy.sh"

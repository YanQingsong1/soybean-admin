#!/bin/bash
# ============================================
# Soybean Admin 部署脚本
# 在服务器上执行: bash deploy.sh
# ============================================

set -e

# 配置变量
APP_DIR="/home/soybean-admin"
BACKEND_DIR="${APP_DIR}/backend"
FRONTEND_DIR="${APP_DIR}/frontend"
BACKEND_PORT=1314
FRONTEND_PORT=9527
REDIS_PASSWORD="your_redis_password"
DB_PASSWORD="your_db_password"
DB_USER="soybean_admin"
DB_NAME="soybean_admin"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo "========================================"
echo -e "  ${GREEN}Soybean Admin 部署脚本${NC}"
echo "========================================"
echo ""

# 检查必要的工具
check_tools() {
    echo "【检查依赖】"
    local missing=0
    
    for tool in node pnpm psql redis-cli nginx; do
        if ! command -v $tool &> /dev/null; then
            echo -e "  ${RED}❌ 缺少: $tool${NC}"
            missing=1
        else
            echo -e "  ${GREEN}✅ $tool: $(command -v $tool)${NC}"
        fi
    done
    
    if [ $missing -eq 1 ]; then
        echo -e "\n${RED}请先运行 setup-server.sh 安装依赖${NC}"
        exit 1
    fi
    echo ""
}

# 1. 检查环境
check_tools

# 2. 确认数据库连接
echo "【验证数据库连接】"
if PGPASSWORD="${DB_PASSWORD}" psql -h 127.0.0.1 -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT 1" &> /dev/null; then
    echo -e "  ${GREEN}✅ 数据库连接成功${NC}"
else
    echo -e "  ${YELLOW}⚠️  数据库连接失败，尝试修复...${NC}"
    # 可能需要修改 pg_hba.conf 允许密码认证
    PG_HBA=$(sudo -u postgres psql -t -c "SHOW hba_file;" | tr -d ' ')
    if [ -f "$PG_HBA" ]; then
        # 对于 soybean_admin 用户使用 md5 认证
        if ! grep -q "soybean_admin" "$PG_HBA"; then
            echo "host    ${DB_NAME}       ${DB_USER}      127.0.0.1/32            md5" | sudo tee -a "$PG_HBA" > /dev/null
            echo "host    ${DB_NAME}       ${DB_USER}      ::1/128                 md5" | sudo tee -a "$PG_HBA" > /dev/null
            sudo systemctl restart postgresql
            sleep 2
        fi
    fi
    
    if PGPASSWORD="${DB_PASSWORD}" psql -h 127.0.0.1 -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT 1" &> /dev/null; then
        echo -e "  ${GREEN}✅ 数据库连接修复成功${NC}"
    else
        echo -e "  ${RED}❌ 数据库连接失败，请手动配置${NC}"
        exit 1
    fi
fi
echo ""

# 3. 检查项目文件
echo "【检查项目文件】"
if [ ! -d "${BACKEND_DIR}" ]; then
    echo -e "  ${RED}❌ 后端目录不存在: ${BACKEND_DIR}${NC}"
    echo "  请将后端代码上传到: ${BACKEND_DIR}"
    exit 1
fi
echo -e "  ${GREEN}✅ 后端目录存在${NC}"

if [ ! -d "${FRONTEND_DIR}" ]; then
    echo -e "  ${RED}❌ 前端目录不存在: ${FRONTEND_DIR}${NC}"
    echo "  请将前端代码上传到: ${FRONTEND_DIR}"
    exit 1
fi
echo -e "  ${GREEN}✅ 前端目录存在${NC}"
echo ""

# 4. 部署后端
echo "【部署后端】"
cd "${BACKEND_DIR}"

# 如果没有 node_modules，安装依赖
if [ ! -d "node_modules" ]; then
    echo "  安装后端依赖..."
    pnpm install
    echo -e "  ${GREEN}✅ 后端依赖安装完成${NC}"
else
    echo -e "  ${GREEN}✅ node_modules 已存在，跳过安装${NC}"
fi

# 生成 Prisma 客户端
echo "  生成 Prisma 客户端..."
pnpm prisma generate

# 运行数据库迁移
echo "  运行数据库迁移..."
if PGPASSWORD="${DB_PASSWORD}" psql -h 127.0.0.1 -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT 1" &> /dev/null; then
    pnpm prisma migrate deploy
    echo -e "  ${GREEN}✅ 数据库迁移完成${NC}"
else
    echo -e "  ${YELLOW}⚠️  跳过数据库迁移（数据库连接失败）${NC}"
fi

# 种子数据（可选）
echo -e "  ${YELLOW}⚠️  跳过种子数据初始化（如需请手动运行 pnpm db:seed）${NC}"

# 构建后端
echo "  构建后端..."
pnpm build
echo -e "  ${GREEN}✅ 后端构建完成${NC}"

# 创建生产环境 .env
echo "  配置生产环境..."
cat > .env.production << 'ENVEOF'
# 数据库连接
DATABASE_URL="postgresql://soybean_admin:your_db_password@127.0.0.1:5432/soybean_admin?schema=public"
DIRECT_DATABASE_URL="postgresql://soybean_admin:your_db_password@127.0.0.1:5432/soybean_admin?schema=public"

# Redis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=your_redis_password
REDIS_DB=1

# JWT
JWT_SECRET="CHANGE_ME_TO_A_STRONG_RANDOM_STRING_1234567890"
JWT_EXPIRE_IN=3600
REFRESH_TOKEN_SECRET="CHANGE_ME_TO_DIFFERENT_STRONG_RANDOM_STRING_0987654321"
REFRESH_TOKEN_EXPIRE_IN=7200

# 应用
NODE_ENV=production
APP_PORT=1314
CASBIN_MODEL=model.conf
DOC_SWAGGER_ENABLE=false
DOC_SWAGGER_PATH=api-docs

# API Keys
VOLCANO_API_URL=https://ark.cn-beijing.volces.com/api/v3
VOLCANO_API_KEY=your_volcano_api_key
VOLCANO_MODEL=doubao-seed-2-0-pro-260215
SILICONFLOW_API_URL=https://api.siliconflow.cn/v1
SILICONFLOW_API_KEY=your_siliconflow_api_key
SILICONFLOW_MODEL=Qwen/Qwen3.5-4B
SILICONFLOW_MODELS=deepseek-ai/DeepSeek-R1-0528-Qwen3-8B,Qwen/Qwen3.5-4B,THUDM/GLM-Z1-9B-0414
VOLCANO_EMBEDDING_MODEL=your_embedding_model_id
INTERNAL_API_BASE=http://127.0.0.1:1314
ENVEOF

# 修改 PM2 配置
cat > ecosystem.config.js << 'PM2EOF'
module.exports = {
  apps: [
    {
      name: 'soybean-admin-backend',
      script: './dist/apps/base-system/src/main.js',
      cwd: '/home/soybean-admin/backend',
      autorestart: true,
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: '1314',
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: '1314',
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      error_file: 'logs/app-err.log',
      out_file: 'logs/app-out.log',
      merge_logs: true,
    },
  ],
};
PM2EOF

# 停止旧的 PM2 进程
pm2 delete soybean-admin-backend 2>/dev/null || true

# 启动后端
echo "  启动后端服务..."
pm2 start ecosystem.config.js --env production
pm2 save
echo -e "  ${GREEN}✅ 后端服务已启动${NC}"
echo ""

# 5. 部署前端
echo "【部署前端】"
cd "${FRONTEND_DIR}"

# 如果没有 node_modules，安装依赖
if [ ! -d "node_modules" ]; then
    echo "  安装前端依赖..."
    pnpm install
    echo -e "  ${GREEN}✅ 前端依赖安装完成${NC}"
else
    echo -e "  ${GREEN}✅ node_modules 已存在，跳过安装${NC}"
fi

# 构建前端
if [ ! -d "dist" ]; then
    echo "  构建前端..."
    pnpm run build
    echo -e "  ${GREEN}✅ 前端构建完成${NC}"
else
    echo -e "  ${GREEN}✅ dist 目录已存在，跳过构建${NC}"
    echo -e "  ${YELLOW}⚠️  如需重新构建，请手动删除 dist 目录${NC}"
fi

# 配置 Nginx
echo "  配置 Nginx..."
NGINX_CONF="/etc/nginx/sites-available/soybean-admin"
cat > "$NGINX_CONF" << 'NGINXEOF'
server {
    listen 9527;
    server_name _;

    root /home/soybean-admin/frontend/dist;
    index index.html;

    # Gzip
    gzip on;
    gzip_min_length 1k;
    gzip_comp_level 2;
    gzip_types text/plain text/css application/json application/javascript application/xml+rss;
    gzip_vary on;

    # SPA 路由
    location / {
        try_files $uri $uri/ /index.html;
    }

    # API 代理
    location /api/ {
        proxy_pass http://127.0.0.1:1314/v1/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 30s;
        proxy_send_timeout 30s;
        proxy_read_timeout 30s;
        client_max_body_size 100m;
    }

    # 后端直接访问
    location /v1/ {
        proxy_pass http://127.0.0.1:1314/v1/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
NGINXEOF

# 创建软链接并启用
sudo ln -sf "$NGINX_CONF" /etc/nginx/sites-enabled/soybean-admin
sudo rm -f /etc/nginx/sites-enabled/default

# 测试 Nginx 配置
sudo nginx -t
if [ $? -eq 0 ]; then
    sudo systemctl reload nginx
    echo -e "  ${GREEN}✅ Nginx 配置完成并已重载${NC}"
else
    echo -e "  ${RED}❌ Nginx 配置错误，请检查${NC}"
    exit 1
fi
echo ""

# 6. 验证部署
echo "========================================"
echo -e "  ${GREEN}验证部署${NC}"
echo "========================================"

echo ""
echo "PM2 进程状态:"
pm2 list

echo ""
echo "服务端口:"
echo "  前端: http://服务器IP:9527"
echo "  后端: http://服务器IP:1314"

# 测试后端 API
echo ""
echo "测试后端 API..."
if curl -s http://127.0.0.1:1314/v1/route/getConstantRoutes > /dev/null 2>&1; then
    echo -e "  ${GREEN}✅ 后端 API 正常${NC}"
else
    echo -e "  ${YELLOW}⚠️  后端 API 可能未完全启动，请稍后检查${NC}"
fi

# 测试前端
echo "测试前端..."
if curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:9527/ | grep -q "200"; then
    echo -e "  ${GREEN}✅ 前端页面正常${NC}"
else
    echo -e "  ${YELLOW}⚠️  前端页面可能未完全就绪${NC}"
fi

echo ""
echo "========================================"
echo -e "  ${GREEN}🎉 部署完成！${NC}"
echo "========================================"
echo ""
echo "📍 访问地址:"
echo "  前端页面: http://服务器IP:9527"
echo "  后端 API: http://服务器IP:1314"
echo "  API 文档: http://服务器IP:1314/api-docs (已禁用)"
echo ""
echo "📋 常用命令:"
echo "  pm2 list              # 查看后端进程"
echo "  pm2 logs              # 查看后端日志"
echo "  pm2 restart all       # 重启后端"
echo "  systemctl status nginx  # 查看 Nginx 状态"
echo "  nginx -t              # 检查 Nginx 配置"
echo "  systemctl reload nginx  # 重载 Nginx 配置"
echo ""
echo "⚠️  重要提醒:"
echo "  1. 请立即修改 .env.production 中的密码和密钥！"
echo "  2. 请修改 JWT_SECRET 和 REFRESH_TOKEN_SECRET 为强随机字符串！"
echo "  3. 请修改 API Keys 为您自己的密钥！"
echo "  4. 修改后运行: pm2 restart soybean-admin-backend"

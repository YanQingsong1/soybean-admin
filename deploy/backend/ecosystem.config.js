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

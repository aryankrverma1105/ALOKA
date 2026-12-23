module.exports = {
  apps: [
    {
      name: 'aloka-api',
      cwd: '/var/www/aloka/apps/api',
      script: 'dist/server.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
    },
  ],
};

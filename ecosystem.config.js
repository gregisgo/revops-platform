module.exports = {
  apps: [{
    name: 'revenue-ops-api',
    script: 'server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    log_file: './logs/pm2.log',
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    max_memory_restart: '1G',
    node_args: '--max_old_space_size=1024',
    
    // Auto-restart configuration
    autorestart: true,
    watch: false,
    max_restarts: 10,
    min_uptime: '10s',
    
    // Deployment configuration
    post_update: ['npm install', 'npm run db:migrate'],
    
    // Environment variables
    env_file: '.env'
  }],

  deploy: {
    production: {
      user: 'node',
      host: 'your-server-ip',
      ref: 'origin/main',
      repo: 'git@github.com:yourusername/revenue-ops-platform.git',
      path: '/var/www/revenue-ops',
      'pre-deploy-local': '',
      'post-deploy': 'npm install && npm run db:migrate && pm2 reload ecosystem.config.js --env production',
      'pre-setup': ''
    }
  }
};
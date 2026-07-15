module.exports = {
  apps: [{
    name: 'job-scraper',
    script: 'src/index.js',
    cwd: '/home/job-scraper/backend',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    env: {
      NODE_ENV: 'production',
      PORT: 4002
    },
    error_file: '/tmp/job-scraper-error.log',
    out_file: '/tmp/job-scraper-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true
  }]
};

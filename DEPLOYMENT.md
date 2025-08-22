# Deployment Guide

This guide covers multiple deployment options for the Revenue Operations Platform, from local development to production cloud deployment.

## 🚀 Quick Deploy Options

### Option 1: Docker (Recommended)
### Option 2: Cloud Platforms (Heroku, Railway, Render)  
### Option 3: VPS/Dedicated Server
### Option 4: AWS/GCP/Azure

---

## 🐳 Docker Deployment (Recommended)

### 1. Prerequisites
- Docker and Docker Compose installed
- Domain name (optional, for SSL)
- Basic understanding of environment variables

### 2. Environment Setup

Create a `.env` file in the project root:

```bash
# Database
DB_PASSWORD=your_secure_database_password

# Redis
REDIS_PASSWORD=your_redis_password

# Security (IMPORTANT: Change these in production!)
JWT_SECRET=your_very_long_jwt_secret_key_here
ENCRYPTION_KEY=your_32_character_encryption_key
WEBHOOK_SECRET=your_webhook_secret_key

# API Keys (Optional - add as needed)
HUBSPOT_API_KEY=your_hubspot_key
GOOGLE_ADS_DEVELOPER_TOKEN=your_google_token
FACEBOOK_APP_SECRET=your_facebook_secret
LINKEDIN_CLIENT_SECRET=your_linkedin_secret

# Optional: Custom domain
DOMAIN=yourdomain.com
```

### 3. Deploy with Docker Compose

```bash
# Clone the repository
git clone <your-repo-url>
cd revenue-ops-platform

# Start all services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f api
```

### 4. Initialize Database

```bash
# Run database migrations
docker-compose exec api npm run db:migrate

# Seed with sample data (optional)
docker-compose exec api npm run db:seed
```

### 5. Verify Deployment

- API Health: http://localhost/health
- API Documentation: http://localhost/api/v1/
- WebSocket: ws://localhost/ws

### 6. Production Tweaks

For production, update `docker-compose.yml`:

```yaml
# In the api service, add:
environment:
  NODE_ENV: production
  # ... other env vars
volumes:
  - ./logs:/app/logs:rw
restart: unless-stopped
```

---

## ☁️ Cloud Platform Deployment

### Heroku Deployment

1. **Create Heroku App**
```bash
heroku create your-revenue-ops-app
heroku addons:create heroku-postgresql:mini
heroku addons:create heroku-redis:mini
```

2. **Set Environment Variables**
```bash
heroku config:set NODE_ENV=production
heroku config:set JWT_SECRET=your_jwt_secret
heroku config:set HUBSPOT_API_KEY=your_hubspot_key
# ... add other API keys
```

3. **Create Procfile**
```bash
echo "web: npm start" > Procfile
echo "release: npm run db:migrate" >> Procfile
```

4. **Deploy**
```bash
git add .
git commit -m "Deploy to Heroku"
git push heroku main
```

### Railway Deployment

1. **Connect Repository**
   - Go to railway.app
   - Connect your GitHub repository
   - Select the revenue-ops-platform

2. **Add Services**
   - Add PostgreSQL database
   - Add Redis database
   - Deploy automatically triggers

3. **Environment Variables**
   - Set in Railway dashboard
   - Use Railway's database connection strings

### Render Deployment

1. **Create Blueprint** (`render.yaml`)

```yaml
services:
  - type: web
    name: revenue-ops-api
    env: node
    buildCommand: npm install
    startCommand: npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        fromDatabase:
          name: revenue-ops-db
          property: connectionString

databases:
  - name: revenue-ops-db
    databaseName: revenue_ops
    user: postgres
    plan: free
```

---

## 🖥️ VPS/Dedicated Server Deployment

### Prerequisites
- Ubuntu 20.04+ or CentOS 7+
- Root or sudo access
- Domain name with DNS pointed to server

### 1. Server Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PostgreSQL
sudo apt install postgresql postgresql-contrib -y

# Install Redis
sudo apt install redis-server -y

# Install Nginx
sudo apt install nginx -y

# Install PM2 (Process Manager)
sudo npm install -g pm2
```

### 2. Database Setup

```bash
# Configure PostgreSQL
sudo -u postgres createuser --interactive --pwprompt
# Enter username: revenue_ops
# Enter password: your_secure_password
# Superuser: n
# Create databases: y
# Create roles: n

sudo -u postgres createdb -O revenue_ops revenue_ops
```

### 3. Application Setup

```bash
# Clone repository
git clone <your-repo-url>
cd revenue-ops-platform

# Install dependencies
npm ci --only=production

# Create environment file
cp .env.example .env
# Edit .env with your configuration

# Run migrations
npm run db:migrate

# Start with PM2
pm2 start ecosystem.config.js
pm2 startup
pm2 save
```

### 4. Create PM2 Configuration

```javascript
// ecosystem.config.js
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
    log_file: './logs/pm2.log',
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    max_memory_restart: '1G'
  }]
}
```

### 5. Nginx Configuration

```bash
# Create Nginx config
sudo nano /etc/nginx/sites-available/revenue-ops

# Add configuration (similar to nginx/nginx.conf)
# Then enable site
sudo ln -s /etc/nginx/sites-available/revenue-ops /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

---

## 🏗️ AWS/GCP/Azure Deployment

### AWS Deployment (ECS + RDS)

1. **Create RDS PostgreSQL Instance**
2. **Create ElastiCache Redis Cluster**  
3. **Build and Push Docker Image to ECR**
4. **Create ECS Service with Load Balancer**
5. **Configure Route 53 for DNS**

### Google Cloud (Cloud Run + Cloud SQL)

```bash
# Build and deploy
gcloud builds submit --tag gcr.io/PROJECT_ID/revenue-ops
gcloud run deploy --image gcr.io/PROJECT_ID/revenue-ops --platform managed
```

### Azure (Container Instances + Azure Database)

```bash
# Deploy with Azure CLI
az container create \
  --resource-group myResourceGroup \
  --name revenue-ops \
  --image your-registry/revenue-ops \
  --environment-variables NODE_ENV=production
```

---

## 🔧 Production Configuration

### Environment Variables
```bash
# Production settings
NODE_ENV=production
PORT=5000

# Database with connection pooling
DB_HOST=your-db-host
DB_PORT=5432
DB_NAME=revenue_ops
DB_USER=revenue_ops
DB_PASS=secure_password
DB_POOL_MAX=20
DB_POOL_MIN=5

# Redis with auth
REDIS_HOST=your-redis-host
REDIS_PORT=6379
REDIS_PASSWORD=redis_password

# Security (CRITICAL - change these!)
JWT_SECRET=very_long_random_string_here
ENCRYPTION_KEY=32_character_key_for_encryption
WEBHOOK_SECRET=webhook_verification_secret

# Rate limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000

# SSL/TLS
FORCE_HTTPS=true
TRUST_PROXY=true
```

### SSL Certificate Setup

#### Option 1: Let's Encrypt (Free)
```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx

# Get certificate
sudo certbot --nginx -d yourdomain.com

# Auto-renewal
sudo crontab -e
# Add: 0 12 * * * /usr/bin/certbot renew --quiet
```

#### Option 2: CloudFlare (Easy)
- Point domain to CloudFlare
- Enable SSL/TLS encryption
- Use CloudFlare's proxied DNS

### Monitoring & Logging

#### Application Monitoring
```bash
# PM2 Monitoring
pm2 install pm2-logrotate
pm2 set pm2-logrotate:retain 7

# Health checks
pm2 install pm2-auto-pull  # Auto-deploy on git push
```

#### Database Monitoring
```sql
-- PostgreSQL monitoring queries
SELECT * FROM pg_stat_activity;
SELECT * FROM pg_stat_user_tables;
```

---

## 🚨 Production Checklist

### Pre-Deploy
- [ ] Environment variables configured
- [ ] Database credentials secured
- [ ] API keys added
- [ ] SSL certificate ready
- [ ] Domain DNS configured
- [ ] Backup strategy planned

### Security
- [ ] Change default passwords
- [ ] Enable firewall (ufw/iptables)
- [ ] Configure rate limiting
- [ ] Enable HTTPS redirect
- [ ] Set secure headers
- [ ] Regular security updates

### Performance
- [ ] Database indexes created
- [ ] Redis caching configured
- [ ] CDN setup (if needed)
- [ ] Load balancing (if multiple instances)
- [ ] Monitoring tools installed

### Backup & Recovery
- [ ] Database backup automation
- [ ] Application data backup
- [ ] Recovery testing
- [ ] Disaster recovery plan

---

## 🔄 Updates & Maintenance

### Rolling Updates
```bash
# Docker deployment
docker-compose pull
docker-compose up -d

# PM2 deployment
git pull origin main
npm ci --only=production
pm2 reload ecosystem.config.js
```

### Database Migrations
```bash
# Always backup first!
npm run db:migrate

# Rollback if needed
npm run db:migrate:undo
```

### Health Monitoring
```bash
# Check application health
curl https://yourdomain.com/health

# Database health
docker-compose exec postgres pg_isready

# Redis health
docker-compose exec redis redis-cli ping
```

---

## 🆘 Troubleshooting

### Common Issues

**Connection Refused**
```bash
# Check if services are running
docker-compose ps
systemctl status postgresql redis nginx

# Check logs
docker-compose logs api
sudo journalctl -u nginx
```

**Database Connection Error**
```bash
# Test connection
psql -h localhost -U revenue_ops -d revenue_ops

# Check credentials in .env file
# Verify firewall settings
```

**High Memory Usage**
```bash
# Monitor resources
docker stats
pm2 monit

# Optimize database queries
# Add Redis caching
# Scale horizontally
```

### Log Locations
- Application logs: `./logs/`
- Docker logs: `docker-compose logs`
- PM2 logs: `~/.pm2/logs/`
- Nginx logs: `/var/log/nginx/`
- PostgreSQL logs: `/var/log/postgresql/`

---

## 📞 Support

For deployment issues:
1. Check the logs first
2. Verify environment variables
3. Test database/Redis connections
4. Check firewall/security groups
5. Create GitHub issue with details

Happy deploying! 🚀
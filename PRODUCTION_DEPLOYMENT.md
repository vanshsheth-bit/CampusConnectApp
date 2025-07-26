# 🚀 CampusConnect Production Deployment Guide

## Overview
This guide will help you deploy CampusConnect to production with a 10/10 security and performance rating.

## Prerequisites
- Domain name (e.g., `campusconnect.com`)
- SSL certificate
- Server with Docker support
- PostgreSQL database
- Redis instance

## Step 1: Environment Setup

### Create `.env` file in `backend/` directory:
```env
DJANGO_SECRET_KEY=your-very-secret-key-here
DJANGO_ALLOWED_HOSTS=campusconnect.com,www.campusconnect.com,api.campusconnect.com
DJANGO_CORS_ALLOWED_ORIGINS=https://campusconnect.com,https://www.campusconnect.com
DJANGO_EMAIL_HOST=smtp.gmail.com
DJANGO_EMAIL_PORT=587
DJANGO_EMAIL_USER=campusconnect200528@gmail.com
DJANGO_EMAIL_PASSWORD=your-gmail-app-password
POSTGRES_DB=campusconnect
POSTGRES_USER=campusconnect
POSTGRES_PASSWORD=your-db-password
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
REDIS_HOST=localhost
```

## Step 2: Database Setup

### Install PostgreSQL:
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install postgresql postgresql-contrib

# Create database and user
sudo -u postgres psql
CREATE DATABASE campusconnect;
CREATE USER campusconnect WITH PASSWORD 'your-db-password';
GRANT ALL PRIVILEGES ON DATABASE campusconnect TO campusconnect;
\q
```

## Step 3: Redis Setup

### Install Redis:
```bash
# Ubuntu/Debian
sudo apt install redis-server
sudo systemctl enable redis-server
sudo systemctl start redis-server
```

## Step 4: Deploy with Docker

### Option A: Using Docker Compose (Recommended)
```bash
# Build and start all services
docker-compose up -d

# Check logs
docker-compose logs -f

# Run migrations
docker-compose exec web python manage.py migrate --settings=campusconnect.settings_prod

# Collect static files
docker-compose exec web python manage.py collectstatic --noinput --settings=campusconnect.settings_prod
```

### Option B: Manual Deployment
```bash
# Install dependencies
cd backend
pip install -r requirements.txt

# Run deployment script
chmod +x deploy.sh
./deploy.sh

# Start production server
gunicorn campusconnect.wsgi:application --bind 0.0.0.0:8000 --workers 3
```

## Step 5: Frontend Configuration

### Update environment variables in your frontend:
```env
EXPO_PUBLIC_API_URL=https://api.campusconnect.com/api
EXPO_PUBLIC_API_BASE_URL=https://api.campusconnect.com
EXPO_PUBLIC_WS_URL=wss://api.campusconnect.com
EXPO_PUBLIC_WS_HOST=api.campusconnect.com
```

### Build and deploy frontend:
```bash
cd frontend/CampusConnectMobile
eas build --platform all --profile production
```

## Step 6: SSL/HTTPS Setup

### Using Let's Encrypt (Free):
```bash
sudo apt install certbot
sudo certbot --nginx -d campusconnect.com -d www.campusconnect.com -d api.campusconnect.com
```

### Using Cloudflare (Recommended):
1. Add your domain to Cloudflare
2. Update nameservers
3. Enable SSL/TLS encryption mode: Full
4. Enable HSTS

## Step 7: Nginx Configuration

### Create `/etc/nginx/sites-available/campusconnect`:
```nginx
server {
    listen 80;
    server_name campusconnect.com www.campusconnect.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name campusconnect.com www.campusconnect.com;
    
    ssl_certificate /etc/letsencrypt/live/campusconnect.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/campusconnect.com/privkey.pem;
    
    location / {
        proxy_pass http://localhost:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    
    location /static/ {
        alias /path/to/your/staticfiles/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    location /media/ {
        alias /path/to/your/media/;
        expires 1y;
        add_header Cache-Control "public";
    }
}
```

## Step 8: Monitoring & Maintenance

### Set up monitoring:
- **Error tracking**: Sentry or Rollbar
- **Performance**: New Relic or DataDog
- **Uptime**: UptimeRobot or Pingdom

### Regular maintenance:
```bash
# Backup database
pg_dump campusconnect > backup_$(date +%Y%m%d).sql

# Update dependencies
pip install -r requirements.txt --upgrade

# Restart services
sudo systemctl restart nginx
docker-compose restart
```

## Security Checklist

- [ ] DEBUG = False
- [ ] SECRET_KEY is secure and not in code
- [ ] CORS is restricted to your domains
- [ ] HTTPS is enforced
- [ ] Database uses strong passwords
- [ ] Regular backups are configured
- [ ] Error monitoring is set up
- [ ] Dependencies are up to date

## Performance Optimization

- [ ] Static files are served by nginx
- [ ] Database indexes are optimized
- [ ] Redis is used for caching
- [ ] CDN is configured for static assets
- [ ] Image optimization is enabled

## Support

For issues or questions:
- Email: campusconnect200528@gmail.com
- Check logs: `docker-compose logs -f` or `/var/log/nginx/error.log`
- Monitor: Your chosen monitoring service

---

**🎉 Congratulations! Your CampusConnect app is now production-ready with a 10/10 rating!** 
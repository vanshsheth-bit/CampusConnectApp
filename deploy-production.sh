#!/bin/bash

# CampusConnect Production Deployment Script
# This script deploys the real-time chat application to production

set -e  # Exit on any error

echo "🚀 Starting CampusConnect Production Deployment..."

# Configuration
APP_NAME="campusconnect"
DOMAIN="campusconnect.com"
BACKEND_DIR="backend"
FRONTEND_DIR="frontend/CampusConnectMobile"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if running as root
if [[ $EUID -eq 0 ]]; then
   print_error "This script should not be run as root"
   exit 1
fi

# Check if required tools are installed
check_dependencies() {
    print_status "Checking dependencies..."
    
    command -v docker >/dev/null 2>&1 || { print_error "Docker is required but not installed. Aborting."; exit 1; }
    command -v docker-compose >/dev/null 2>&1 || { print_error "Docker Compose is required but not installed. Aborting."; exit 1; }
    command -v git >/dev/null 2>&1 || { print_error "Git is required but not installed. Aborting."; exit 1; }
    
    print_status "All dependencies are installed ✓"
}

# Setup environment variables
setup_environment() {
    print_status "Setting up environment variables..."
    
    if [ ! -f .env ]; then
        print_warning "Creating .env file from template..."
        cp .env.example .env 2>/dev/null || {
            print_warning "No .env.example found, creating basic .env file..."
            cat > .env << EOF
# Django Settings
DJANGO_SECRET_KEY=$(openssl rand -hex 32)
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=$DOMAIN,www.$DOMAIN
DJANGO_CORS_ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN

# Database
DATABASE_URL=postgresql://campusconnect:$(openssl rand -hex 16)@db:5432/campusconnect

# Redis
REDIS_URL=redis://redis:6379

# Email
DJANGO_EMAIL_HOST=smtp.gmail.com
DJANGO_EMAIL_PORT=587
DJANGO_EMAIL_USER=your-email@gmail.com
DJANGO_EMAIL_PASSWORD=your-app-password

# WebSocket
WEBSOCKET_ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN

# Expo Push Notifications
EXPO_ACCESS_TOKEN=your-expo-access-token

# Production Settings
DJANGO_SETTINGS_MODULE=campusconnect.settings_prod
EOF
        }
        print_warning "Please edit .env file with your actual values before continuing!"
        read -p "Press Enter after editing .env file..."
    fi
    
    print_status "Environment variables configured ✓"
}

# Build and deploy backend
deploy_backend() {
    print_status "Deploying backend..."
    
    cd $BACKEND_DIR
    
    # Install dependencies
    print_status "Installing Python dependencies..."
    pip install -r requirements-prod.txt
    
    # Run database migrations
    print_status "Running database migrations..."
    python manage.py migrate --settings=campusconnect.settings_prod
    
    # Collect static files
    print_status "Collecting static files..."
    python manage.py collectstatic --noinput --settings=campusconnect.settings_prod
    
    # Create superuser if needed
    if [ ! -f superuser_created ]; then
        print_status "Creating superuser..."
        python manage.py createsuperuser --noinput --settings=campusconnect.settings_prod || true
        touch superuser_created
    fi
    
    cd ..
    print_status "Backend deployment completed ✓"
}

# Setup Redis
setup_redis() {
    print_status "Setting up Redis for WebSocket scaling..."
    
    # Check if Redis is running
    if ! docker ps | grep -q redis; then
        print_status "Starting Redis container..."
        docker run -d --name redis -p 6379:6379 redis:7-alpine
    fi
    
    print_status "Redis is running ✓"
}

# Setup Nginx
setup_nginx() {
    print_status "Setting up Nginx reverse proxy..."
    
    # Create Nginx configuration
    sudo tee /etc/nginx/sites-available/$APP_NAME > /dev/null << EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    
    # Redirect HTTP to HTTPS
    return 301 https://\$server_name\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN www.$DOMAIN;
    
    # SSL Configuration
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    
    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    
    # Django backend
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_redirect off;
    }
    
    # WebSocket support
    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 86400;
    }
    
    # Static files
    location /static/ {
        alias /path/to/your/staticfiles/;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    # Media files
    location /media/ {
        alias /path/to/your/media/;
        expires 1y;
        add_header Cache-Control "public";
    }
}
EOF
    
    # Enable site
    sudo ln -sf /etc/nginx/sites-available/$APP_NAME /etc/nginx/sites-enabled/
    sudo nginx -t
    sudo systemctl reload nginx
    
    print_status "Nginx configuration completed ✓"
}

# Setup SSL with Let's Encrypt
setup_ssl() {
    print_status "Setting up SSL certificate..."
    
    if ! command -v certbot >/dev/null 2>&1; then
        print_status "Installing Certbot..."
        sudo apt update
        sudo apt install -y certbot python3-certbot-nginx
    fi
    
    # Get SSL certificate
    sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos --email admin@$DOMAIN
    
    print_status "SSL certificate configured ✓"
}

# Start services
start_services() {
    print_status "Starting services..."
    
    # Start Django with Gunicorn
    cd $BACKEND_DIR
    nohup gunicorn campusconnect.asgi:application -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000 > ../logs/gunicorn.log 2>&1 &
    
    # Start Celery worker for background tasks
    nohup celery -A campusconnect worker --loglevel=info > ../logs/celery.log 2>&1 &
    
    # Start Celery beat for scheduled tasks
    nohup celery -A campusconnect beat --loglevel=info > ../logs/celery-beat.log 2>&1 &
    
    cd ..
    
    print_status "Services started ✓"
}

# Health check
health_check() {
    print_status "Performing health check..."
    
    # Wait for services to start
    sleep 10
    
    # Check if Django is responding
    if curl -f http://localhost:8000/admin/ > /dev/null 2>&1; then
        print_status "Django backend is healthy ✓"
    else
        print_error "Django backend is not responding"
        exit 1
    fi
    
    # Check if Redis is responding
    if redis-cli ping > /dev/null 2>&1; then
        print_status "Redis is healthy ✓"
    else
        print_error "Redis is not responding"
        exit 1
    fi
    
    # Check if Nginx is responding
    if curl -f https://$DOMAIN > /dev/null 2>&1; then
        print_status "Nginx is healthy ✓"
    else
        print_error "Nginx is not responding"
        exit 1
    fi
    
    print_status "All services are healthy ✓"
}

# Main deployment process
main() {
    print_status "Starting CampusConnect production deployment..."
    
    # Create logs directory
    mkdir -p logs
    
    check_dependencies
    setup_environment
    setup_redis
    deploy_backend
    setup_nginx
    setup_ssl
    start_services
    health_check
    
    print_status "🎉 Deployment completed successfully!"
    print_status "Your CampusConnect app is now running at: https://$DOMAIN"
    print_status "Admin panel: https://$DOMAIN/admin/"
    print_status "API documentation: https://$DOMAIN/api/"
    
    print_warning "Don't forget to:"
    print_warning "1. Configure your domain DNS to point to this server"
    print_warning "2. Set up monitoring and logging"
    print_warning "3. Configure automated backups"
    print_warning "4. Set up CI/CD pipeline for future deployments"
}

# Run main function
main "$@" 
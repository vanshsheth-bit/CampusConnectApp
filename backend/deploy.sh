#!/bin/bash

# Production Deployment Script for CampusConnect
set -e

echo "🚀 Starting CampusConnect Production Deployment..."

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
    echo "✅ Environment variables loaded"
else
    echo "❌ .env file not found. Please create one with your production settings."
    exit 1
fi

# Create logs directory
mkdir -p logs

# Run database migrations
echo "📊 Running database migrations..."
python manage.py migrate --settings=campusconnect.settings_prod

# Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput --settings=campusconnect.settings_prod

# Create superuser if needed (uncomment if needed)
# echo "👤 Creating superuser..."
# python manage.py createsuperuser --settings=campusconnect.settings_prod

echo "✅ Deployment completed successfully!"
echo "🌐 Your app is ready at: https://api.campusconnect.com" 
#!/bin/bash

# Start script for CampusConnect on Railway
echo "🚀 Starting CampusConnect..."

# Run migrations
echo "🗄️ Running database migrations..."
python manage.py migrate

# Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

# Start the ASGI server
echo "🌐 Starting Daphne ASGI server..."
daphne campusconnect.asgi:application -b 0.0.0.0 -p $PORT 
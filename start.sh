#!/bin/bash

echo "🔍 DEBUG: Starting start.sh script"
echo "🔍 DEBUG: Current directory: $(pwd)"
echo "🔍 DEBUG: PORT variable: $PORT"
echo "🔍 DEBUG: DATABASE_URL length: ${#DATABASE_URL}"

# Change to backend directory (for Python environment)
if [ -d "backend" ]; then
    cd backend
    echo "🔍 DEBUG: Changed to backend directory: $(pwd)"
else
    echo "🔍 DEBUG: Already in backend directory: $(pwd)"
fi

# Set Django settings module
export DJANGO_SETTINGS_MODULE=campusconnect.settings_prod

# Check if we're using PostgreSQL
if [ -n "$DATABASE_URL" ]; then
    echo "🚀 Using Neon PostgreSQL database (persistent)"
    echo "🔍 DATABASE_URL: ${DATABASE_URL:0:50}..."
    
    # Run safe migration for PostgreSQL
    echo "🔄 Running PostgreSQL migrations..."
    python safe_migrate.py
    
else
    echo "🚀 Using SQLite database (data will be lost on restart)"
    echo "⚠️ DATABASE_URL is not set!"
    
    # Run safe migration for SQLite
    echo "🔄 Running SQLite migrations..."
    python safe_migrate.py
fi

# Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

# Migrate existing images to Cloudinary if configured
if [ -n "$CLOUD_NAME" ] && [ -n "$API_KEY" ] && [ -n "$API_SECRET" ]; then
    echo "🧹 Cleaning up broken image references..."
    python clear_broken_images.py
else
    echo "⚠️ Cloudinary not configured, skipping image cleanup"
fi

# Initialize XP configurations
echo "🔧 Initializing XP configurations..."
python manage.py initialize_xp_configs

# Generate fake users for testing (disabled by default in production)
if [ "${ENABLE_FAKE_USERS}" = "true" ]; then
    echo "🎭 Checking for fake users..."
    FAKE_USER_COUNT=$(python -c "
import os
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
import django
django.setup()
from users.models import CustomUser
print(CustomUser.objects.filter(email__endswith='@test.com').count())
" 2>/dev/null || echo "0")

    if [ "$FAKE_USER_COUNT" -eq 0 ]; then
        echo "🎭 No fake users found, generating test users..."
        python manage.py populate_fake_users
    else
        echo "✅ Found $FAKE_USER_COUNT fake users, skipping generation"
    fi
else
    echo "⏭️ Skipping fake user generation (ENABLE_FAKE_USERS not true)"
fi

# Start the server
echo "🚀 Starting server..."
echo "🔍 DEBUG: Using PORT: $PORT"
echo "🔍 DEBUG: Using DATABASE_URL: ${DATABASE_URL:0:50}..."

# Use daphne for WebSocket support
daphne campusconnect.asgi:application -b 0.0.0.0 -p $PORT 
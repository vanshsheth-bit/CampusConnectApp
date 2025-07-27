#!/bin/bash

echo "🔍 DEBUG: Starting start.sh script"
echo "🔍 DEBUG: Current directory: $(pwd)"
echo "🔍 DEBUG: PORT variable: $PORT"
echo "🔍 DEBUG: DATABASE_URL length: ${#DATABASE_URL}"

# Change to backend directory
cd backend
echo "🔍 DEBUG: Changed to backend directory: $(pwd)"

# Check if we're using Supabase
if [ -n "$DATABASE_URL" ]; then
    echo "🚀 Using Supabase PostgreSQL database"
    echo "🔍 DATABASE_URL: ${DATABASE_URL:0:50}..."
    
    # Run safe migration for PostgreSQL
    echo "🔄 Running PostgreSQL migrations..."
    python safe_migrate.py
    
else
    echo "🚀 Using SQLite database with backup system"
    echo "❌ DATABASE_URL is not set!"
    echo "🔍 Environment variables:"
    env | grep -E "(DATABASE|PORT)" || echo "No DATABASE or PORT vars found"
    
    # Create backup before starting (if SQLite database exists)
    if [ -f "db_prod.sqlite3" ]; then
        echo "📁 Creating database backup..."
        python backup_database.py
    fi
    
    # Run safe migration for SQLite
    echo "🔄 Running SQLite migrations..."
    python safe_migrate.py
fi

# Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

# Start the server
echo "🚀 Starting server..."
daphne campusconnect.asgi:application -b 0.0.0.0 -p $PORT 
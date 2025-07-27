#!/bin/bash
cd backend

# Create backup before starting (if database exists)
if [ -f "db_prod.sqlite3" ]; then
    echo "📁 Creating database backup..."
    python backup_database.py
fi

# Run migrations
python manage.py migrate

# Collect static files
python manage.py collectstatic --noinput

# Start the server
daphne campusconnect.asgi:application -b 0.0.0.0 -p $PORT 
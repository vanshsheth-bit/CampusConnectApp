#!/bin/bash

# CampusConnect Development Server Startup Script
# This script starts the development server with WebSocket support

echo "🚀 Starting CampusConnect Development Server..."
echo "📡 WebSocket support enabled!"
echo "=" * 50

# Check if we're in the right directory
if [ ! -f "manage.py" ]; then
    echo "❌ Error: manage.py not found. Please run this script from the backend directory."
    exit 1
fi

# Install dependencies if needed
echo "📦 Checking dependencies..."
pip install -r requirements.txt

# Run migrations
echo "🗄️ Running database migrations..."
python manage.py migrate

# Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

# Start the ASGI server with Daphne
echo "🌐 Starting ASGI server with WebSocket support..."
echo "📡 WebSocket URLs:"
echo "   - ws://localhost:8000/ws/notifications/"
echo "   - ws://localhost:8000/ws/chat/{match_id}/"
echo "🌐 HTTP URLs:"
echo "   - http://localhost:8000/admin/"
echo "   - http://localhost:8000/api/"
echo "=" * 50

# Start Daphne ASGI server
daphne -b 0.0.0.0 -p 8000 campusconnect.asgi:application 
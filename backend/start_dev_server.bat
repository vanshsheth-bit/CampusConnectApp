@echo off
REM CampusConnect Development Server Startup Script for Windows
REM This script starts the development server with WebSocket support

echo 🚀 Starting CampusConnect Development Server...
echo 📡 WebSocket support enabled!
echo ==================================================

REM Check if we're in the right directory
if not exist "manage.py" (
    echo ❌ Error: manage.py not found. Please run this script from the backend directory.
    pause
    exit /b 1
)

REM Install dependencies if needed
echo 📦 Checking dependencies...
pip install -r requirements.txt

REM Run migrations
echo 🗄️ Running database migrations...
python manage.py migrate

REM Collect static files
echo 📁 Collecting static files...
python manage.py collectstatic --noinput

REM Start the ASGI server with Daphne
echo 🌐 Starting ASGI server with WebSocket support...
echo 📡 WebSocket URLs:
echo    - ws://localhost:8000/ws/notifications/
echo    - ws://localhost:8000/ws/chat/{match_id}/
echo 🌐 HTTP URLs:
echo    - http://localhost:8000/admin/
echo    - http://localhost:8000/api/
echo ==================================================

REM Start Daphne ASGI server
daphne -b 0.0.0.0 -p 8000 campusconnect.asgi:application

pause 
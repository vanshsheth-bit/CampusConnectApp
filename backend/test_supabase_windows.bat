@echo off
echo 🚀 Testing Supabase Connection on Windows...

REM Set your Supabase connection string here
set DATABASE_URL=postgresql://postgres:Vvjv@12345@db.pmhkswefpurnnubzgglp.supabase.co:5432/postgres

echo 📋 Testing with connection string...
echo %DATABASE_URL%

REM Run the test
python test_supabase.py

echo.
echo ✅ Test completed!
pause 
#!/bin/bash

echo "🚀 CampusConnect Free Deployment Script"
echo "======================================"

# Step 1: Generate secure secret key
echo "🔐 Generating secure secret key..."
SECRET_KEY=$(python -c "import secrets; print(secrets.token_urlsafe(50))")
echo "✅ Secret key generated"

# Step 2: Create production environment file
echo "📝 Creating production environment file..."
cat > backend/.env << EOF
# Production Environment Variables
SECRET_KEY=$SECRET_KEY
DEBUG=False
ALLOWED_HOSTS=localhost,127.0.0.1

# Email Settings (Gmail - Free)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_HOST_USER=your-email@gmail.com
EMAIL_HOST_PASSWORD=your-app-password

# Razorpay Settings (Free tier available)
RAZORPAY_API_KEY=your-razorpay-key
RAZORPAY_API_SECRET=your-razorpay-secret

# Google OAuth (Free)
GOOGLE_CLIENT_ID=your-google-client-id
EOF

echo "✅ Environment file created"

# Step 3: Install production requirements
echo "📦 Installing production requirements..."
cd backend
pip install -r requirements-prod.txt

# Step 4: Run migrations
echo "🗄️ Running database migrations..."
python manage.py migrate

# Step 5: Collect static files
echo "📁 Collecting static files..."
python manage.py collectstatic --noinput

# Step 6: Create superuser (optional)
echo "👤 Create admin user? (y/n)"
read -r create_admin
if [ "$create_admin" = "y" ]; then
    python manage.py createsuperuser
fi

echo "✅ Backend setup complete!"

# Step 7: Deploy to Railway
echo "🚂 Deploying to Railway..."
echo "1. Go to https://railway.app"
echo "2. Sign up with GitHub"
echo "3. Create new project"
echo "4. Connect your GitHub repository"
echo "5. Set environment variables:"
echo "   - SECRET_KEY=$SECRET_KEY"
echo "   - DEBUG=False"
echo "   - ALLOWED_HOSTS=your-railway-domain.railway.app"

echo "✅ Deployment script complete!"
echo "🎉 Your app is ready for production!" 
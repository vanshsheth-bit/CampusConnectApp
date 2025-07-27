# 🚀 CampusConnect Deployment Guide

## 🎯 FREE PostgreSQL Options for Play Store

### Option 1: Supabase (Recommended - FREE Forever)
1. **Sign up**: https://supabase.com
2. **Create project**: Free tier includes 500MB database
3. **Get connection string**: Settings → Database → Connection string
4. **Add to Render**: Environment variable `DATABASE_URL`

### Option 2: Neon (Best Free Option)
1. **Sign up**: https://neon.tech
2. **Create project**: Free tier includes 3GB database
3. **Get connection string**: Dashboard → Connection string
4. **Add to Render**: Environment variable `DATABASE_URL`

### Option 3: Railway (Paid but Cheap)
1. **Sign up**: https://railway.app
2. **Create PostgreSQL**: $5/month
3. **Deploy both backend and database**
4. **No environment variables needed**

## 🔧 Render Deployment Steps

### 1. Set up Supabase/Neon
- Create free account
- Get database connection string

### 2. Add to Render
- Go to your web service
- Environment tab
- Add `DATABASE_URL` with your connection string

### 3. Deploy
```bash
git add .
git commit -m "Add Supabase PostgreSQL support"
git push origin main
```

## 🎯 Play Store Requirements

### ✅ Production-Ready Database
- **Supabase**: FREE forever, 500MB
- **Neon**: FREE forever, 3GB
- **Railway**: $5/month, unlimited

### ✅ Reliable Hosting
- **Render**: FREE tier (sleeps after inactivity)
- **Railway**: $5/month (no sleep)
- **DigitalOcean**: $7/month (professional)

### ✅ Data Persistence
- **Users never lose accounts**
- **Data survives restarts**
- **99.9% uptime**

## 🚨 Important Notes

### FREE Tier Limitations:
- **Supabase**: 500MB storage, 2GB bandwidth
- **Neon**: 3GB storage, 10GB bandwidth
- **Render**: Sleeps after 15 minutes inactivity

### For Play Store Success:
- **Start with free tier** (Supabase/Neon)
- **Upgrade when you have users**
- **Monitor usage and costs**

## 🎯 Recommended Path

1. **Development**: Use current SQLite setup
2. **Testing**: Deploy with Supabase (FREE)
3. **Play Store**: Keep Supabase or upgrade to paid
4. **Scale**: Move to Railway/DigitalOcean when needed

## 💰 Cost Breakdown

### FREE (Forever):
- **Supabase**: 500MB database
- **Neon**: 3GB database
- **Render**: Web hosting (sleeps)

### PAID (When you scale):
- **Railway**: $5/month (everything)
- **DigitalOcean**: $7/month (professional)
- **Supabase Pro**: $25/month (unlimited) 
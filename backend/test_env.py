#!/usr/bin/env python
import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

print("🔍 Environment Variables Test:")
print(f"DJANGO_EMAIL_PASSWORD: {'[REDACTED]' if os.environ.get('DJANGO_EMAIL_PASSWORD') else 'NOT_SET'}")
print(f"DJANGO_EMAIL_USER: {os.environ.get('DJANGO_EMAIL_USER', 'NOT_SET')}")
print(f"DJANGO_EMAIL_HOST: {os.environ.get('DJANGO_EMAIL_HOST', 'NOT_SET')}")

# Check if .env file exists
if os.path.exists('.env'):
    print("✅ .env file exists")
    with open('.env', 'r') as f:
        content = f.read()
        print(f"📄 .env file content (first 200 chars): {content[:200]}")
else:
    print("❌ .env file does not exist") 
#!/usr/bin/env python
"""
Script to add popular colleges to production database
Run this on Render using the shell feature
"""

import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import College

def add_popular_colleges():
    colleges = [
        "VJTI Mumbai",
        "Somaiya Vidyavihar",
        "SAKEC Mumbai", 
        "DTU Delhi",
        "IIIT Delhi",
        "MIT Pune",
        "BITS Pilani",
        "IIT Bombay",
        "IIT Delhi",
        "IIT Madras",
        "NIT Trichy",
        "Delhi University",
        "Mumbai University",
        "Pune University",
        "Anna University",
        "JNU Delhi",
        "Jamia Millia Islamia",
        "Amity University",
        "Manipal University",
        "VIT Vellore"
    ]
    
    created = 0
    for college_name in colleges:
        college, was_created = College.objects.get_or_create(
            name=college_name,
            defaults={'city': 'Mumbai'}  # Default city
        )
        if was_created:
            created += 1
            print(f"✅ Added: {college_name}")
    
    print(f"\n🎉 Successfully added {created} colleges!")
    print(f"📊 Total colleges in database: {College.objects.count()}")

if __name__ == '__main__':
    add_popular_colleges() 
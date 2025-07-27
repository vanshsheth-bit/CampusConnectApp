#!/usr/bin/env python
import os
import django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
django.setup()

from users.models import College

def quick_add_colleges():
    colleges = [
        "VJTI Mumbai", "Somaiya Vidyavihar", "SAKEC Mumbai", "DTU Delhi", "IIIT Delhi",
        "MIT Pune", "BITS Pilani", "IIT Bombay", "IIT Delhi", "IIT Madras",
        "NIT Trichy", "Delhi University", "Mumbai University", "Pune University",
        "Anna University", "JNU Delhi", "Jamia Millia Islamia", "Amity University",
        "Manipal University", "VIT Vellore", "SRM University", "Thapar University",
        "BITS Goa", "BITS Hyderabad", "IIT Kanpur", "IIT Kharagpur", "IIT Roorkee",
        "NIT Warangal", "NIT Surathkal", "NIT Calicut", "NIT Rourkela"
    ]
    
    created = 0
    for college_name in colleges:
        college, was_created = College.objects.get_or_create(
            name=college_name,
            defaults={'city': 'Mumbai'}
        )
        if was_created:
            created += 1
            print(f"✅ Added: {college_name}")
    
    print(f"\n🎉 Successfully added {created} colleges!")
    print(f"📊 Total colleges in database: {College.objects.count()}")
    
    # Show first 5 colleges
    print("\n📋 Sample colleges:")
    for college in College.objects.all()[:5]:
        print(f"  - {college.name}")

if __name__ == '__main__':
    quick_add_colleges() 
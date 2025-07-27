#!/usr/bin/env python
"""
Database backup script for CampusConnect
This script creates a backup of the current database and saves it to a file.
"""

import os
import sys
import shutil
from datetime import datetime
from pathlib import Path

# Add the project directory to Python path
BASE_DIR = Path(__file__).resolve().parent
sys.path.append(str(BASE_DIR))

# Django setup
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
import django
django.setup()

from django.conf import settings

def backup_database():
    """Create a backup of the current database"""
    try:
        # Get database path
        db_path = settings.DATABASES['default']['NAME']
        
        if not os.path.exists(db_path):
            print(f"❌ Database file not found: {db_path}")
            return False
        
        # Create backup directory
        backup_dir = BASE_DIR / 'backups'
        backup_dir.mkdir(exist_ok=True)
        
        # Create backup filename with timestamp
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        backup_filename = f"db_backup_{timestamp}.sqlite3"
        backup_path = backup_dir / backup_filename
        
        # Copy database file
        shutil.copy2(db_path, backup_path)
        
        # Get file size
        file_size = os.path.getsize(backup_path)
        file_size_mb = file_size / (1024 * 1024)
        
        print(f"✅ Database backup created successfully!")
        print(f"📁 Backup location: {backup_path}")
        print(f"📊 Backup size: {file_size_mb:.2f} MB")
        print(f"🕒 Backup time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        
        return True
        
    except Exception as e:
        print(f"❌ Backup failed: {e}")
        return False

def list_backups():
    """List all available backups"""
    backup_dir = BASE_DIR / 'backups'
    
    if not backup_dir.exists():
        print("❌ No backups directory found")
        return
    
    backups = list(backup_dir.glob('db_backup_*.sqlite3'))
    
    if not backups:
        print("❌ No backup files found")
        return
    
    print(f"📋 Found {len(backups)} backup(s):")
    for backup in sorted(backups, reverse=True):
        file_size = os.path.getsize(backup)
        file_size_mb = file_size / (1024 * 1024)
        print(f"  📁 {backup.name} ({file_size_mb:.2f} MB)")

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'list':
        list_backups()
    else:
        backup_database() 
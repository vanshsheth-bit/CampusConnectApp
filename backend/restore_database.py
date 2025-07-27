#!/usr/bin/env python
"""
Database restore script for CampusConnect
This script restores the database from a backup file.
"""

import os
import sys
import shutil
from pathlib import Path
from datetime import datetime

# Add the project directory to Python path
BASE_DIR = Path(__file__).resolve().parent
sys.path.append(str(BASE_DIR))

# Django setup
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'campusconnect.settings_prod')
import django
django.setup()

from django.conf import settings

def restore_database(backup_filename=None):
    """Restore database from backup"""
    try:
        # Get database path
        db_path = settings.DATABASES['default']['NAME']
        backup_dir = BASE_DIR / 'backups'
        
        if not backup_dir.exists():
            print("❌ No backups directory found")
            return False
        
        # Find backup file
        if backup_filename:
            backup_path = backup_dir / backup_filename
        else:
            # Use the most recent backup
            backups = list(backup_dir.glob('db_backup_*.sqlite3'))
            if not backups:
                print("❌ No backup files found")
                return False
            backup_path = sorted(backups, reverse=True)[0]
        
        if not backup_path.exists():
            print(f"❌ Backup file not found: {backup_path}")
            return False
        
        # Create backup of current database (if it exists)
        if os.path.exists(db_path):
            current_backup = BASE_DIR / f"db_current_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.sqlite3"
            shutil.copy2(db_path, current_backup)
            print(f"📁 Current database backed up to: {current_backup}")
        
        # Restore from backup
        shutil.copy2(backup_path, db_path)
        
        # Get file size
        file_size = os.path.getsize(db_path)
        file_size_mb = file_size / (1024 * 1024)
        
        print(f"✅ Database restored successfully!")
        print(f"📁 Restored from: {backup_path}")
        print(f"📊 Database size: {file_size_mb:.2f} MB")
        print(f"🕒 Restore time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        
        return True
        
    except Exception as e:
        print(f"❌ Restore failed: {e}")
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
    
    print(f"📋 Available backups:")
    for i, backup in enumerate(sorted(backups, reverse=True), 1):
        file_size = os.path.getsize(backup)
        file_size_mb = file_size / (1024 * 1024)
        print(f"  {i}. {backup.name} ({file_size_mb:.2f} MB)")

if __name__ == '__main__':
    if len(sys.argv) > 1:
        if sys.argv[1] == 'list':
            list_backups()
        else:
            restore_database(sys.argv[1])
    else:
        restore_database() 
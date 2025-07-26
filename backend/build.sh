#!/bin/bash
echo "Building CampusConnect..."
pip install -r requirements-prod.txt
python manage.py collectstatic --noinput
echo "Build complete!" 
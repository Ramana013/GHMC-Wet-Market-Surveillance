#!/usr/bin/env bash
# exit on error
set -o errexit

pip install -r requirements.txt

# Build the frontend
cd ghmc-frontend
npm install
npm run build
cd ..

# Run Django migrations
python manage.py migrate
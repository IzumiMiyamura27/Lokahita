@echo off
title Lokahita Database Setup
echo Pushing schema and seeding database...
cd /d "%~dp0"
echo 1. Pushing Drizzle schema to PostgreSQL...
call npx drizzle-kit push
if %errorlevel% neq 0 (
    echo [ERROR] Failed to push schema. Please make sure PostgreSQL is running and DATABASE_URL in .env.local is correct.
    pause
    exit /b %errorlevel%
)
echo.
echo 2. Seeding initial demo data (users, NGOs, needs)...
call npx tsx src/db/seed.ts
if %errorlevel% neq 0 (
    echo [ERROR] Seeding failed.
    pause
    exit /b %errorlevel%
)
echo.
echo [SUCCESS] Database setup and seed completed successfully!
pause

@echo off
title Stop PostgreSQL Database
echo Stopping local PostgreSQL server...
"C:\Users\user\tools\pgsql\bin\pg_ctl.exe" stop -D "C:\Users\user\tools\pgsql\data"
pause

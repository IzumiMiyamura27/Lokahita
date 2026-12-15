@echo off
title Local PostgreSQL Database
echo Starting local PostgreSQL server on port 5432...
"C:\Users\user\tools\pgsql\bin\pg_ctl.exe" start -D "C:\Users\user\tools\pgsql\data" -l "C:\Users\user\tools\pgsql\logfile.log"
"C:\Users\user\tools\pgsql\bin\pg_ctl.exe" status -D "C:\Users\user\tools\pgsql\data"
echo.
echo PostgreSQL is ready on localhost:5432 (database: app_db).
pause

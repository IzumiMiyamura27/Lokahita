# Lokahita — 100% Local Setup & Execution Guide

The entire platform (Frontend, Backend, ML AI service, and PostgreSQL database) is configured to run **100% locally** on your machine without requiring any external cloud services.

---

## 1. Quick Start (Run Locally in 2 Clicks)

We have provided simple Windows batch launchers in the project root:

1. **Step 1: Start PostgreSQL**  
   Double-click **`start-postgres.bat`**  
   *(Starts PostgreSQL on `localhost:5432` with database `app_db`)*

2. **Step 2: Start the Web Platform**  
   Double-click **`run-frontend.bat`**  
   *(Runs `npm run dev` and serves the app at **[http://localhost:3000](http://localhost:3000)**)*

3. **(Optional) Step 3: Start the Python AI Microservice**  
   Double-click **`run-ai-service.bat`**  
   *(Runs the FastAPI SentenceTransformer + FAISS ML engine at `http://localhost:8100`)*

---

## 2. Environment Configuration

Both `.env` and `.env.local` are pre-configured:

```env
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
SESSION_JWT_SECRET=lokahita-dev-jwt-secret-do-not-ship
ADMIN_ACCESS_CODE=LOKAHITA-OPS
GEMINI_API_KEY=
```

---

## 3. Local PostgreSQL Details

- **Binary Location**: `C:\Users\user\tools\pgsql\bin`
- **Data Directory**: `C:\Users\user\tools\pgsql\data`
- **Port**: `5432`
- **User / Password**: `postgres` / `postgres` (Trust authentication enabled on localhost)
- **Database Name**: `app_db`
- **Pre-seeded Records**:
  - `users`: 12 demo users across all roles (Admin, NGO, Donor, Volunteer)
  - `ngos`: 5 verified NGOs across India
  - `needs`: 10 open and partially fulfilled needs
  - `donations`: ledger records

To re-seed or push schema updates:
```powershell
npx drizzle-kit push
npx tsx src/db/seed.ts
```

---

## 4. Key Demo Accounts

You can log in at **http://localhost:3000/login** using any of these seeded accounts:

| Role | Email | Notes |
| :--- | :--- | :--- |
| **Admin / Ops** | `ops@lokahita.in` | Full access to review NGO documents |
| **Donor** | `aarav@demo.lokahita.in` | Direct donations, volunteering, 80G tax ledger |
| **Volunteer** | `isha@demo.lokahita.in` | Skill matching & volunteering |
| **NGO** | `asha.kiran@demo.lokahita.in` | Publish needs, post utilization proofs |

- **Admin Access Code**: `LOKAHITA-OPS` *(required when registering new Admin accounts)*
- **New Account Registration**: Available directly on the UI at `/register`.

---

## 5. Stopping the Services

- To stop the frontend or AI service, simply close their command prompt windows.
- To stop the PostgreSQL server, double-click **`stop-postgres.bat`**.

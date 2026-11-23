# Lokahita — Local Setup & Execution Guide

This guide walks you through running the **Lokahita AI-Powered Social Impact Platform** locally on your machine.

---

## 1. What Has Been Completed for You

The following setup steps have already been completed in this workspace:

1. **Frontend Dependencies**:
   - Installed all 404 npm packages (`npm install` completed).
   - Validated TypeScript typing (`npm run typecheck` passed with 0 errors).
2. **AI Microservice (FastAPI + ML)**:
   - Created a dedicated Python virtual environment in `.venv/`.
   - Installed **FastAPI**, **Uvicorn**, **PyTorch**, **FAISS CPU**, **Sentence Transformers (`all-MiniLM-L6-v2`)**, **Google Generative AI**, **TheFuzz**, and **psycopg2**.
   - Verified that all Python ML imports and FastAPI load successfully.
3. **Environment & Helper Scripts**:
   - Created [.env.example](file:///c:/Users/user/Desktop/College/Final%20year/Final%20year%20project/lokahita-technical-implementation-plan/.env.example) and [.env.local](file:///c:/Users/user/Desktop/College/Final%20year/Final%20year%20project/lokahita-technical-implementation-plan/.env.local).
   - Created one-click Windows batch runners:
     - `run-frontend.bat` — Starts the Next.js frontend at `http://localhost:3000`
     - `run-ai-service.bat` — Starts the Python FastAPI service at `http://localhost:8100`
     - `setup-database.bat` — Pushes database schema and seeds demo data

---

## 2. Setting Up the Database (PostgreSQL)

Lokahita uses PostgreSQL to store NGOs, user accounts, needs, verifications, and donation ledger.

Choose **either Option A (Fastest, zero local installation)** or **Option B (Local PostgreSQL)**:

### Option A: Free Instant Cloud PostgreSQL (Recommended — Takes 1 minute)
You do not need to install any heavy software on Windows:
1. Go to [Neon.tech](https://neon.tech) or [Supabase.com](https://supabase.com) and create a free PostgreSQL database.
2. Copy the connection string (looks like `postgresql://username:password@ep-xyz.neon.tech/neondb?sslmode=require`).
3. Open [.env.local](file:///c:/Users/user/Desktop/College/Final%20year/Final%20year%20project/lokahita-technical-implementation-plan/.env.local) and update `DATABASE_URL`:
   ```env
   DATABASE_URL="your-connection-string-here"
   ```

### Option B: Local PostgreSQL on Windows
1. Download and run the official PostgreSQL for Windows installer:  
   👉 [https://www.postgresql.org/download/windows/](https://www.postgresql.org/download/windows/)  
   *(or run in PowerShell as Administrator: `winget install PostgreSQL.PostgreSQL`)*
2. During installation, set the password for the `postgres` user (e.g. `postgres`).
3. Open `pgAdmin` or `psql` and create a database named `app_db`:
   ```sql
   CREATE DATABASE app_db;
   ```
4. Verify [.env.local](file:///c:/Users/user/Desktop/College/Final%20year/Final%20year%20project/lokahita-technical-implementation-plan/.env.local) has:
   ```env
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app_db
   ```

---

## 3. Push Schema & Seed Initial Demo Data

Once your `DATABASE_URL` is configured in `.env.local`, initialize the database:

**Method 1: Double-click `setup-database.bat`**  
OR  
**Method 2: In your terminal run:**
```powershell
npx drizzle-kit push
npx tsx src/db/seed.ts
```

This creates all required tables (users, ngos, needs, verifications, donations, audit logs) and seeds realistic demo data including verified NGOs, open needs across India, and test accounts.

---

## 4. Running the Project

### Running the Web Platform (Next.js)
Lokahita features a self-contained in-process edge pipeline — you can run the entire platform with just the frontend!

**Option 1: Double-click `run-frontend.bat`**  
OR  
**Option 2: Run in terminal:**
```powershell
npm run dev
```

Open your browser to:
👉 **http://localhost:3000**

---

### (Optional) Running the Python AI Microservice
If you want to run the standalone 9-stage Python ML pipeline (SentenceTransformers + FAISS + Gemini):

1. **Double-click `run-ai-service.bat`**  
   OR in terminal:
   ```powershell
   .\.venv\Scripts\activate
   cd ai-service
   python -m uvicorn main:app --port 8100 --reload
   ```
2. In [.env.local](file:///c:/Users/user/Desktop/College/Final%20year/Final%20year%20project/lokahita-technical-implementation-plan/.env.local), add:
   ```env
   AI_SERVICE_URL=http://localhost:8100
   ```
3. Restart `npm run dev`. Next.js will now route ML requests to the dedicated Python service.

---

## 5. Key Platform Credentials & Access

- **Admin Access Code**: `LOKAHITA-OPS`  
  *(Required when registering an Admin account or approving NGO verifications)*
- **Demo Accounts seeded in database**:
  - **Admin**: `ops@lokahita.in`
  - **Donor**: `aarav@demo.lokahita.in`
  - **Volunteer**: `isha@demo.lokahita.in`
  - **NGO**: `asha.kiran@demo.lokahita.in`
- You can register new donor, NGO, or volunteer accounts directly from the UI at `/register`.
- **Gemini LLM (Optional)**: Add your free API key from [Google AI Studio](https://aistudio.google.com/) as `GEMINI_API_KEY` in `.env.local` to enable generative natural language replies in the AI assistant.

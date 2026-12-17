# Lokahita — AI-Powered Social Impact Platform

Verified organisations, needs understood as data, contributions ranked by meaning,
and nothing marked complete without proof from the field.

## Why it exists

Four gaps break giving in India, and the platform is organised around closing them:

| The problem                                                             | Our answer                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Anyone can publish an appeal; donors cannot check who is real           | Document, registry and bank-identity checks clear before an organisation may request money |
| Needs are written as sentences; platforms demand rigid forms            | One plain sentence is parsed into category, quantity, location, urgency and skills         |
| Visibility is bought, so the loudest campaign outranks the closest need | Ranking uses meaning, distance, urgency and skills — never paid reach                      |
| The trail goes cold once a payment clears                               | A need cannot close without purchase invoices and geo-tagged distribution photographs      |

## Architecture

```
User message
  └─ React / Next.js frontend
       └─ Spring Boot (Java 25 · Hibernate · Maven)      ← state machines, JWT, payments
            └─ FastAPI (Python)                          ← Java↔Python bridge
                 ├─ NLP                 understand the request
                 ├─ Sentiment AI        understand the meaning
                 ├─ Sentence Transformer  all-MiniLM-L6-v2 → 384-dim
                 ├─ FAISS               search similar needs (IndexFlatIP)
                 ├─ Cosine similarity   find the best match
                 ├─ Recommendation      rank by need
                 ├─ Retrieve NGO info   grounded context
                 ├─ RAG                 build the prompt
                 └─ Gemini LLM          write the natural-language reply
            └─ PostgreSQL
  └─ Result rendered back to the user
```

### `backend/` — Spring Boot core (Java 25, Hibernate/JPA, Maven)

| Path                                   | Responsibility                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `pom.xml`                              | Maven build: Spring Boot 3.5, Spring Data JPA (Hibernate), PostgreSQL, JJWT, iText, WebFlux |
| `domain/`                              | JPA entities: `UserAccount`, `Ngo`, `NgoVerification`, `Need`, `Donation` + lifecycle enums |
| `repository/Repositories.java`         | Spring Data JPA repositories (Hibernate-generated implementations)                          |
| `service/WorkflowGuards.java`          | Legal transitions for all four state machines                                               |
| `service/AuthService.java`             | Registration (DONOR · NGO · ADMIN), PBKDF2 passwords, HS256 JWT issuing                     |
| `service/NeedLifecycleService.java`    | `DRAFT→OPEN`, fulfilment roll-up, `PROOF_PENDING`, `CLOSED_VERIFIED`                        |
| `service/DonationWorkflowService.java` | Razorpay orders in paise, HMAC-SHA256 verification, 80G receipt numbering                   |
| `service/NgoVerificationService.java`  | Pre-screen intake and admin approve / reject / request-changes                              |
| `service/AiGatewayService.java`        | The Java → Python bridge to FastAPI                                                         |
| `web/Controllers.java`                 | REST surface + cookie-based JWT sessions                                                    |

Hibernate runs with `ddl-auto: validate` — migrations own the schema.

### `ai-service/` — FastAPI + ML pipeline

**Live in the full stack.** The service boots against `DATABASE_URL`, hydrates
the FAISS index straight from the `needs` table (needs joined with NGOs), and
re-indexes on demand:

- `POST /ai/index/hydrate` — full clean rebuild from PostgreSQL (stale vectors are dropped first)
- `POST /ai/index` — upsert one freshly published need into the live index
- `POST /ai/index/bulk` — bulk resync (called by Spring Boot's `IndexBootstrap` on startup and by `POST /api/reindex`)
- `POST /ai/match-search` — the 9-stage pipeline with the trace echoed in `pipeline[]`
- `GET /health` — reports backend (`faiss-IndexFlatIP`), indexed count and Gemini state

Set `AI_SERVICE_URL=http://<ai-service-host>:8100` in the frontend environment
and every `/api/ai/match-search` call delegates to FastAPI with a 4s fallback
to the in-process pipeline. Every need published through `POST /api/needs`
also pushes into the live index, so retrieval never goes stale:

```bash
cd ai-service
pip install -r requirements.txt
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app_db \
  uvicorn main:app --port 8100
```

### Pipeline modules

| Module                     | Stage                                                                 |
| -------------------------- | --------------------------------------------------------------------- |
| `pipeline/nlp.py`          | Intent, quantity, place, deadline, skills                             |
| `pipeline/sentiment.py`    | Polarity, urgency signal, crisis detection                            |
| `pipeline/embeddings.py`   | SentenceTransformer `all-MiniLM-L6-v2` (384-dim), hashed fallback     |
| `pipeline/faiss_store.py`  | FAISS `IndexFlatIP` + explicit cosine similarity                      |
| `pipeline/recommender.py`  | `0.5·cosine + 0.2·1/(1+km) + 0.2·urgency + 0.1·skill`                 |
| `pipeline/rag.py`          | Grounded prompt construction from retrieved needs                     |
| `pipeline/gemini.py`       | Gemini LLM reply generation                                           |
| `pipeline/verification.py` | PAN/Darpan/IFSC regex, fuzzy bank-name match, OCR check               |
| `main.py`                  | `/ai/match-search`, `/ai/extract`, `/ai/verify-document`, `/ai/index` |

### Frontend (`src/`)

Next.js App Router. When `BACKEND_URL` / `AI_SERVICE_URL` are set it proxies to
Spring Boot and FastAPI; otherwise it executes the same pipeline in-process so the
product is always runnable from a single command. The assistant exposes every
retrieval stage in the chat panel.

## Accounts

Registration offers exactly three account types, all persisted to PostgreSQL:

- **Donor** — give money or goods, volunteer time, keep a private 80G ledger
- **NGO** — complete verification, publish needs, close them with proof
- **Admin** — review the verification queue; requires the `ADMIN_ACCESS_CODE`
  (default `LOKAHITA-OPS`) because the queue exposes applicant identity documents

Sessions are HS256 JWTs in an httpOnly cookie, revocable server-side.
**Donations and volunteering require a signed-in account.**

## Run

```bash
# full three-tier stack
docker compose up --build

# frontend only (edge pipeline, no Java/Python required)
npm install
npx drizzle-kit push
npx tsx src/db/seed.ts
npm run build && npm start
```

## Environment

| Variable                                  | Purpose                                             |
| ----------------------------------------- | --------------------------------------------------- |
| `DATABASE_URL` / `SPRING_DATASOURCE_*`    | PostgreSQL connection                               |
| `SESSION_JWT_SECRET`                      | HS256 signing key shared by the Node and Java tiers |
| `ADMIN_ACCESS_CODE`                       | Required to register an operations account          |
| `BACKEND_URL`                             | Spring Boot base URL (enables proxy mode)           |
| `AI_SERVICE_URL`                          | FastAPI base URL (enables the Python pipeline)      |
| `GEMINI_API_KEY`                          | Gemini reply generation                             |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Live payment orders and signatures                  |

## Test Accounts (Local Dev)

| Role  | Name            | Email                 | Password    | Location            |
| ----- | --------------- | --------------------- | ----------- | ------------------- |
| Donor | Test Donor      | `donor@lokahita.test` | `Test@1234` | Bandra West, Mumbai |
| NGO   | Test Relief NGO | `ngo@lokahita.test`   | `Test@1234` | Kothrud, Pune       |
| Admin | Test Admin      | `admin@lokahita.test` | `Test@1234` | Mumbai              |

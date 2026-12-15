# Lokahita — Final Year Project Defense & Viva Guide

This guide contains everything you need to confidently present **Lokahita** to your project guide, evaluation committee, and viva external examiners.

---

## 1. 30-Second Elevator Pitch

> *"Most NGO platforms in India function as static digital notice boards where donors must manually browse endless listings, and keyword search fails when a donor searches 'warm clothes' while an appeal is posted as 'blankets'. Lokahita solves this by formulating NGO coordination as a semantic matching and retrieval problem. We turn messy plain-text appeals into structured data, match donors and volunteers by meaning using 384-dimensional dense embeddings re-ranked by distance, urgency and skills, predict unfulfilled appeals early using Random Forest, and enforce trust through four-document verification and a mandatory 14-day post-fulfilment proof window with instant 80G tax receipts."*

---

## 2. Four-Tier Architecture Summary

```
[Layer 1: Presentation] Next.js 15 · TypeScript 5 · Tailwind CSS · Framer Motion · Recharts
         ↕ REST / JWT in httpOnly Cookie
[Layer 2: Core Gateway] Spring Boot 3.3 · Java 17 · Spring Security 6 RBAC · JPA / Hibernate
         ↕ Reactive WebClient
[Layer 3: AI Service]   FastAPI (Python) · SentenceTransformers · FAISS · scikit-learn · Gemini
         ↕ Vectors (In-Memory)              ↕ SQL / ACID Transactions
[Layer 4B: FAISS Store] IndexFlatIP        [Layer 4A: Relational Store] PostgreSQL 16
```

---

## 3. Core Algorithmic Formulations

### A. The Multi-Signal Hybrid Ranking Formula

$$\text{Final Score } S = 0.5 \cdot R + 0.2 \cdot \left(\frac{1}{1 + d}\right) + 0.2 \cdot U + 0.1 \cdot K$$

* **Semantic Relevance ($R$, Weight: $0.5$)**: Cosine similarity between the 384-dimensional query vector and need vector generated via `all-MiniLM-L6-v2`.
* **Proximity ($\frac{1}{1 + d}$, Weight: $0.2$)**: Smooth non-linear decay where $d$ is the Haversine distance in kilometers. Prioritizes local community help.
* **Urgency Decay ($U$, Weight: $0.2$)**: Time-sensitive urgency signal ($1.0$ for high urgency, $0.6$ for medium, $0.3$ for low) that elevates needs nearing critical deadlines.
* **Skill Overlap ($K$, Weight: $0.1$)**: Jaccard overlap between volunteer profile skills and need requirements ($|S_{\text{user}} \cap S_{\text{need}}| / |S_{\text{need}}|$).

### B. Machine Learning Fulfilment Risk Predictor
* **Algorithm**: `RandomForestClassifier` (100 trees, max depth 6).
* **Input Features**: Categorical need type, $\log_{10}(\text{quantity})$, urgency weight, remaining deadline days, city tier (Tier 1 vs. Tier 2), required skills count.
* **Output**: Calibrated probability of timely completion ($P_{\text{fulfilled}}$). Flags needs with risk $\ge 0.45$ as `At-Risk (ML)` on the NGO dashboard so organizers can intervene early.

---

## 4. Empirical Evaluation Benchmark Numbers

*(Generated using `scripts/evaluate.py` across 25 benchmark queries spanning exact keywords, synonym expansion, cross-modal funding requests, and vocabulary mismatches)*

| Metric | Traditional Keyword Baseline | Lokahita Multi-Signal Ranker | Improvement |
| :--- | :---: | :---: | :---: |
| **Precision@1 (P@1)** | 76.0% | **96.0%** | **+26.3%** |
| **Precision@5 (P@5)** | 16.0% | **20.0%** | **+25.0%** |
| **Recall@5 (R@5)** | 80.0% | **100.0%** | **+25.0%** |
| **F1-Score@5** | 26.7% | **33.3%** | **+25.0%** |
| **Mean Reciprocal Rank (MRR)** | 0.780 | **0.980** | **+25.6%** |
| **Query Latency** | 0.04 ms | **0.54 ms** | Sub-millisecond |

> **Key takeaway for examiners**: Traditional keyword search failed whenever the user's phrasing deviated from the exact words in the title. Lokahita achieved **96.0% Top-1 Precision** because dense vector embeddings bridge vocabulary mismatch, while the proximity and urgency signals ensure geographically relevant appeals appear first.

---

## 5. Top 10 Likely Viva Questions & Answers

#### Q1: Why did you use a polyglot architecture (Java Spring Boot + Python FastAPI + Next.js)?
> **Answer**: Each language handles what it does best:
> * **Spring Boot (Java)** provides rock-solid enterprise transaction management, strict state machine transitions, and Spring Security 6 RBAC for financial and audit operations.
> * **FastAPI (Python)** provides native, high-performance access to the PyTorch/HuggingFace ML ecosystem (Sentence-Transformers, FAISS, scikit-learn) without the performance overhead or instability of Java JNI bridges.
> * **Next.js (TypeScript)** gives donors and NGOs a responsive, reactive UI with client-side optimistic updates and standalone edge execution.

#### Q2: Why use FAISS instead of traditional database indexing?
> **Answer**: Relational databases index exact tokens using B-Trees or Inverted Indexes (like Postgres GiST/GIN). They cannot measure semantic similarity. FAISS (`IndexFlatIP`) performs exact inner-product nearest-neighbor search over L2-normalized 384-dimensional dense vectors in less than 1 millisecond, allowing "cold winter clothes" to match "warm blankets" with zero shared vocabulary.

#### Q3: How do you prevent the RAG chatbot from hallucinating?
> **Answer**: The chatbot uses strict **grounded prompt injection**. User questions are first embedded and searched against active database records in FAISS. The top ranked needs are injected into Gemini's system prompt as verified context. If the API key is absent or Gemini is unavailable, the pipeline falls back to a deterministic grounded template synthesizer that only prints facts present in the database.

#### Q4: How does Lokahita prevent fake NGOs and scam appeals?
> **Answer**: Lokahita uses a four-layer verification gate:
> 1. Regular expression validation for PAN (with `T`, `S`, or `C` entity flags) and NITI Aayog Darpan IDs.
> 2. Fuzzy string matching (`thefuzz` token-set ratio) between the registered NGO name and the bank account holder name.
> 3. Automated Vision OCR pre-screening on uploaded compliance documents.
> 4. Mandatory human admin review queue before any NGO account can publish appeals or accept funds.

#### Q5: How is payment integrity enforced?
> **Answer**: Payments use Razorpay order creation in paise. Client-side payment confirmation is **never trusted**. After payment, the server re-computes `HMAC-SHA256(order_id + "|" + payment_id)` using the private webhook secret. Only if the signature matches does the status advance to `SUCCESS`, the need fulfilment quantity roll up, and the 80G tax exemption receipt issue.

#### Q6: How does the 14-day proof accountability window work?
> **Answer**: When a need reaches 100% fulfilment, its status transitions to `PROOF_PENDING` with a strict 14-day deadline (`proofDueAt`). The NGO must upload vendor invoices and geotagged distribution photographs. Once submitted, the state advances to `CLOSED_VERIFIED`, generating a public utilization report that donors can inspect.

#### Q7: What machine learning model is used for fulfilment prediction?
> **Answer**: We trained a `RandomForestClassifier` on appeal parameters (category, log-quantity, urgency level, deadline days, city tier, and volunteer skills count). The model outputs completion probabilities and flags at-risk appeals early so NGOs can adjust their outreach strategy.

#### Q8: Can the platform run 100% locally without cloud dependencies?
> **Answer**: Yes. The frontend includes an in-process edge pipeline fallback with deterministic lexical embeddings and local rule matching, while the local PostgreSQL and FastAPI services run completely offline without external cloud hosting.

#### Q9: What happens if an NGO publishes an appeal with a typo or missing location?
> **Answer**: Lokahita keeps a **human-in-the-loop**. When an NGO types unstructured text, the `/ai/extract` pipeline generates an editable live preview. The NGO verifies and corrects any extracted fields before clicking "Publish".

#### Q10: What are the main future enhancements?
> **Answer**:
> 1. Learning-to-rank (LTR) algorithms to automatically tune multi-signal weights from click-through donor logs.
> 2. Multilingual support (Hindi, Marathi, Tamil) using IndicBERT embeddings.
> 3. WhatsApp Business API bot integration for rural NGO voice/text appeal submission.

---

## 6. Recommended 3-Minute Live Demo Flow

1. **Start Screen (`/explore`)**:
   * Show the unified explorer displaying open needs for money, goods, and volunteer hours.
2. **AI RAG Chatbot (Floating widget)**:
   * Click the chat widget in the bottom-right corner.
   * Type: *"I want to help with warm blankets near Mumbai"*.
   * Point out the live **Pipeline Trace** (NLP → Sentiment AI → Sentence Transformer → FAISS → Cosine → Recommender → RAG → Gemini) and the clickable need card result.
3. **NGO Need Creation (`/ngo/post-need`)**:
   * Type: *"Urgently need 40 warm sweaters and 20 blankets in Andheri, Mumbai before Friday"*.
   * Show how the AI automatically populates the category (`CLOTHING`), urgency (`HIGH`), quantity (`60`), and deadline (`3 days`) in the live preview.
4. **NGO Dashboard (`/ngo/dashboard`)**:
   * Show the active needs list, pointing out the **`At-Risk (ML)`** risk predictor badge.
5. **Donor Checkout & Instant 80G Receipt (`/needs/[id]`)**:
   * Click a need, open the Razorpay donation modal, complete the simulated payment.
   * Click **"Download 80G Receipt"** to open the generated tax exemption PDF.
6. **Admin Verification Queue (`/admin/verifications`)**:
   * Show the admin dashboard displaying uploaded compliance documents next to the fuzzy name match confidence score (e.g. 97.4%).

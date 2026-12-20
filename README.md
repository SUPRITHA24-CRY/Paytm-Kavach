# Paytm Kavach 🛡️ — AI-Powered Insurance Platform

> **Quick start:** `cp .env.example .env`, put your `GEMINI_API_KEY` in `.env` (default model `gemini-3.5-flash-lite`), then `npm install`, `npm run reset-demo`, `npm start`, and open http://localhost:3000 (full view) or http://localhost:3000/?pitch=1 (shop-only pitch view). Demo password for every persona: `RakshaDemo@2026`. See `CHANGES-PITCH-ROUND.md` for everything added for the hackathon.

**Paytm Raksha** is a full-stack AI-powered micro-insurance platform built for Indian kirana merchants, families, and everyday digital payments. It preserves and upgrades the original 3-track walkthrough (`Shop`, `Family`, `Moment`) into a production-structured Express + Supabase/Local JSON fintech application with Insurance Wallet, AI Claim Management, Razorpay Test Mode support, and an RBAC-protected Admin Console.

---

## ✨ Key Modules & Features

1. **Fintech Dashboard & Presenter Walkthrough Mode**
   - Modern Paytm-inspired Navy/White/Cyan UI with live system mode indicators (`Live` vs `Simulation`).
   - KPI overview, active policies, coverage & AI safeguard charts, recent transactions, claims tracking, and a docked **Raksha AI Assistant**.
   - **Presenter Mode** toggle preserves the original dual-column Presenter Notes + interactive Smartphone Mockup (`?track=shop|family|moment&lang=en|hi|kn&mode=presenter`).

2. **1. AI-Powered Shop Insurance (`?track=shop`)**
   - Upload shop photos or walkthrough videos with live preview and client-side `<canvas>` video frame extraction.
   - Server-side Vision AI integration (Gemini / OpenAI when configured) or clearly labelled Simulation Mode.
   - **Interactive Editable Inventory Dashboard**: edit detected item names, categories, quantities, unit prices, add/remove rows, recalculate Total Stock Valuation live, and compare **AI-Sized Cover** vs **Fixed ₹2L Plan** with explicit under-insurance warnings and exclusions.

3. **2. AI Family Insurance Assistant (`?track=family`)**
   - Multilingual UI & AI responses in **English**, **Hindi (हिन्दी)**, and **Kannada (ಕನ್ನಡ)**.
   - POSP shopkeeper certification badge, custom conversational Q&A, Web Speech-to-Text & Text-to-Speech.
   - **Policy PDF Upload & Analyzer** (`pdf-parse`) extracting coverages, exclusions, waiting periods, eligibility, and claim checklists, grounding subsequent AI answers strictly on approved terms.

4. **3. Context-Aware Insurance Engine (`?track=moment`)**
   - Evaluates transactions with Risk (0–100) and Relevance (0–100) scores plus full explainability.
   - **Ethical Safeguards**: strictly suppresses offers during medical/hospital payments, enforces weekly frequency caps and 3-ignored-offers cooldowns, and **never auto-adds** insurance to checkout.

5. **Insurance Wallet & AI Claim Management**
   - View active policies, renewal reminders (within 45 days), payment history, and download policy summaries.
   - Start claims, upload supporting PDF/image documents, extract key fields automatically, detect missing checklist documents, and track claim progress (AI assists preparation; insurer decides approval).

6. **Admin & Compliance Console (RBAC)**
   - Role-gated (`/api/admin/*`) dashboard for user management, shopkeeper POSP verification, AI recommendation analytics, suspicious activity alerts, and audit logs.

---

## 🚀 Setup & Running Locally

### Prerequisites
- **Node.js 20+** (tested on Node v24.22.1)

### 1. Install Dependencies
```bash
cd Paytm-Raksha-main
npm install
```

### 2. Configure Environment (Optional)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
- If you leave API keys blank, the app runs out-of-the-box in **Simulation Mode** with a local JSON persistence store (`data/store.json`).
- Add `GEMINI_API_KEY` or `OPENAI_API_KEY` for live Vision & Chat AI.
- Add `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and run `supabase/schema.sql` in your Supabase SQL Editor to connect PostgreSQL & Storage.
- Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` for Razorpay Test Mode checkout & HMAC signature verification.

### 3. Start the Server
```bash
npm start
```
Open **http://localhost:3000** in your browser.
- Direct module URLs:
  - `http://localhost:3000/?track=shop`
  - `http://localhost:3000/?track=family&lang=hi`
  - `http://localhost:3000/?track=moment`
  - `http://localhost:3000/?mode=presenter`

### 4. Run Automated QA Tests
```bash
npm test
```

---

## 👤 Demo Personas
All seeded demo accounts use password `RakshaDemo@2026` (or use the **Quick Demo Personas** switcher in the Sign In modal):
- **Customer:** `lakshmi@family.demo` (`customer`)
- **Shopkeeper / Merchant:** `ramesh@kirana.demo` (`merchant`)
- **Compliance Admin:** `admin@paytmraksha.demo` (`admin`)

---

## 🔍 Real vs. Simulated Capabilities

| Capability | Without External Keys (Default) | With `.env` Credentials Configured |
|---|---|---|
| Backend API, Auth (scrypt + HMAC), RBAC, Audit Logs | **Real** (Node.js + Express + `data/store.json`) | **Real** (+ Supabase sync via `supabase/schema.sql`) |
| Shop Media Upload, Preview, Frame Capture, Editable Valuation | **Real** file handling; **Simulated** AI item detection (clearly labelled) | **Real** Vision AI via Gemini / OpenAI |
| Family Policy PDF Parsing & Multilingual Q&A | **Real** PDF text extraction (`pdf-parse`); **Grounded Local Simulator** Q&A | **Real** LLM Q&A grounded in approved terms & PDF |
| Context Engine Scoring, Medical Safeguard, Frequency Cap | **Real** rule & scoring engine | **Real** |
| Insurance Wallet, Policy Download, Claim Checklist & Extraction | **Real** persistence, text extraction & checklist tracking | **Real** (+ Supabase Storage upload) |
| Payments & Partner Verification | **Simulated** checkout & failure handling (no real money) | **Real** Razorpay Test Mode order & HMAC verification; partner issuance check remains demo |

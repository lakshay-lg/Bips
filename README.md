# Bips

**Auditable AI Financial Intelligence Suite (Consumer Credit + Public Equities) — powered by deterministic rules engines and Google Gemini 4 Hydrogen (`@google/genai`).**

Bips offers two focused workspaces accessible from the landing launcher (`/`) and an always-visible top-bar toggle (`Credit` | `Equities`), responsive across desktop and mobile:

1. **Bips Credit (`/credit`)** — Treats a consumer's credit card portfolio like a yield-bearing asset book across **US (`$`)** and **India (`₹`)** markets with deterministic cap splitting, merchant-partner overrides, exclusions, multimodal PDF/Excel/CSV/receipt ingestion, and a tool-calling Gemini 4 Hydrogen agent.
2. **Bips Equities (`/equities`, FINN port)** — NSE Equity Surveillance across 20 core holdings and 2,635 symbols with filing materiality triage, unusual volume/price thresholds, word-for-word **Earnings Promise Ledger** verification (`INFY`, `KAYNES`) with constant-currency/bank accounting guardrails, and grounded Gemini 4 Hydrogen IC briefs.

---

## Core Architecture

| Layer | Implementation | Why It Matters |
|---|---|---|
| **Deterministic Rules Engine** | `backend/engine/rulesEngine.js` | Evaluates merchant overrides, category exclusions (e.g., Rent), and **monthly cycle cap splitting** (e.g., `$500/mo` Citi Custom Cash or `₹15,000/mo` HDFC Swiggy), emitting an exact `CalculationTrace` formula and basis-point (`bps`) yield for every transaction. |
| **Multimodal Statement Ingestion** | `backend/services/gemini.js` + `csvParser.js` | Extracts transactions from uploaded **PDF statements, receipt images (PNG/JPG), and CSVs** using Gemini 4 Hydrogen structured JSON (`responseSchema`) with automatic duplicate detection and human review before ledger commit. |
| **Tool-Calling AI Agent** | `backend/services/agent.js` | Multi-step Gemini function-calling agent (`get_portfolio_summary`, `query_transactions`, `simulate_purchase`, `inspect_card_rules_and_caps`, `optimize_wallet_what_if`, `lookup_live_card_terms`) with a collapsible **Agent Trace** showing exact tool calls, arguments, latencies, and Google Search citations. |
| **Live Google Search Card Discovery** | `discoverCardRuleWithGemini` | Searches live web sources via Gemini Google Search grounding (`{ googleSearch: {} }`) for any real credit card and structures its reward rates, caps, and exclusions into an importable wallet rulebook. |
| **What-If Wallet Optimizer** | `optimizeWallet` | Replays full historical spend across candidate unowned cards to compute incremental gross yield, annual fee drag, **net annual gain**, and fee-drag downgrade signals. |
| **Dual-Market Institutional UI** | React 18, Vite, Recharts, Lucide | Obsidian terminal palette, tabular `JetBrains Mono` figures, interactive Recharts attribution, clickable Calculation Audit Lineage drawer, and instant `US $` / `IN ₹` portfolio switcher. |

---

## Connecting Your $300 Google Cloud Credits

To bill Gemini API usage against your **$300 Google Cloud Free Trial / AI credits**:

1. Open [Google AI Studio](https://aistudio.google.com/) and sign in with the Google account that holds your $300 GCP credits.
2. Go to **API Keys → Create API key**, and link it to the **Google Cloud Project** that has your $300 billing credits attached (or click **Set up Billing** inside AI Studio and select that billing account).
3. Copy `.env.example` to `backend/.env` and set your key:

```env
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-4-hydrogen   # or gemini-3.8-flash
NODE_ENV=development
PORT=3001
```

> **Note:** Bips also includes a full deterministic fallback mode so the portfolio audit, spend router, CSV ingestion, What-If simulator, and local tool-calling agent work out of the box even before `GEMINI_API_KEY` is set.

---

## Local Development

```bash
# 1. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 2. Configure environment
cp .env.example backend/.env
# Add your GEMINI_API_KEY in backend/.env

# 3. Run unit & rules-engine verification tests
cd backend && npm test

# 4. Start backend (http://localhost:3001)
cd backend && npm run dev

# 5. Start frontend (http://localhost:5173, proxies /api -> :3001)
cd frontend && npm run dev
```

---

## Production Build & Verification

```bash
cd frontend && npm run build
cd ../backend && NODE_ENV=production node server.js
```

Open `http://localhost:3001`.

---

## API Reference

All endpoints accept `?market=US` or `?market=IN` (default `US`).

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Service & Gemini AI configuration status |
| `POST` | `/api/analyze` | Full deterministic portfolio audit, monthly trends, cap utilization, and alerts |
| `POST` | `/api/recommend` | Real-time cap-aware purchase router (`{ merchant, amount, category?, month? }`) |
| `POST` | `/api/ingest` | Parse PDF/image via Gemini multimodal or CSV/sample statement into staged review rows |
| `GET / POST / DELETE` | `/api/transactions` | Audited transaction ledger CRUD + `/batch` commit |
| `GET / POST / PATCH / DELETE` | `/api/cards` | Card portfolio & catalog CRUD |
| `POST` | `/api/cards/discover` | Google Search grounded card rule extraction (`{ query }`) |
| `POST` | `/api/wallet/optimize` | Net-of-fees What-If simulator across candidate cards |
| `POST` | `/api/chat` | Multi-step tool-calling AI agent (`{ message, history }`) returning `{ reply, toolTrace }` |
| `GET / PATCH` | `/api/settings` | Persist monthly target & preferences |
| `POST` | `/api/reset` | Restore seeded demo state for active market |

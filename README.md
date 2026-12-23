# Bips

[**Open the live demo**](https://bips.lakshay.app/) · [Credit dashboard](https://bips.lakshay.app/credit) · [Equity research](https://bips.lakshay.app/equities) · [Run locally](#run-locally)

Bips answers two questions. Which card would have earned more on a purchase? Did a company deliver what it promised on an earnings call? Each result comes with the rule, calculation or source behind it.

[![Bips home page with the credit rewards overview and NSE equity watchlist](docs/images/bips-overview.jpg)](https://bips.lakshay.app/)

## Try the demo

### Credit · Trace a missed reward

Open [Credit](https://bips.lakshay.app/credit), switch to **IN ₹** and select a row under **Top Missed Opportunities**. The drawer shows the matched rule and arithmetic for each card. In the sample data, a ₹24,500 purchase earns ₹245 at 1% and ₹1,225 at 5%. The difference is ₹980.

The [rules engine](backend/engine/rulesEngine.js) processes transactions in date order and tracks monthly caps separately for actual and simulated spending. When a purchase crosses a cap, it applies the bonus rate to the eligible portion and the fallback rate to the remainder.

**What “optimal” means here.** The simulation picks the highest reward available for each transaction at that point in time. This greedy strategy can use up a cap that would be worth more on a later purchase. The portfolio total reflects those choices. A different allocation across the billing cycle could earn more.

### Equities · Check a management forecast

Open the [Infosys earnings ledger](https://bips.lakshay.app/equities/research/INFY) and compare the two FY26 entries. The operating margin falls within the guided range. The revenue forecast uses constant currency, while the reported figure includes exchange-rate changes. The [ledger](backend/equities/ledger.js) marks that comparison **not comparable** and explains why.

[![Infosys ledger showing an operating margin within guidance and a revenue comparison excluded because the currency bases differ](docs/images/earnings-ledger.jpg)](https://bips.lakshay.app/equities/research/INFY)

## How it works

The React frontend talks to a Node.js and Express API. Gemini helps extract data from unstructured documents and calls tools for analysis. The calculations run in JavaScript and can be inspected independently.

| Component | Responsibility |
| --- | --- |
| [Statement import](backend/server.js) | Parse [CSV](backend/engine/csvParser.js) and [Excel](backend/engine/excelParser.js) locally on the server. Use [Gemini](backend/services/gemini.js) for PDFs and receipt images. Flag duplicates and stage rows for review before saving. |
| [Card rules](backend/engine/rulesEngine.js) | Apply merchant overrides, exclusions and monthly caps for US and Indian cards. Replay past spending to compare candidate cards after annual fees. |
| [Assistant](backend/services/agent.js) | Call tools for transaction searches, purchase simulations, reward caps and wallet comparisons. Return the tool trace alongside the answer. |
| [Market data](backend/equities/liveIngest.js) | Parse exchange price files and company filings. [Alerts](backend/equities/alerts.js) flag unusual price and volume moves. |
| [Earnings ledger](backend/equities/ledger.js) | Track guidance revisions, align reporting periods and check whether a comparison is valid before scoring it. |

## Run locally

Use **Node.js 22 or later** and npm. Start with the sample data. Credit calculations, CSV imports and the fallback assistant work without a Gemini key.

From the repository root, install dependencies, run the tests and start the API.

```sh
npm ci --prefix backend
npm ci --prefix frontend
npm test --prefix backend
npm run dev --prefix backend
```

In a second terminal, run the frontend from the repository root.

```sh
npm run dev --prefix frontend
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` requests to [localhost:3001](http://localhost:3001/api/health).

<details>
<summary>Enable Gemini for document extraction, research and tool calls</summary>

Copy [the environment template](.env.example) to `backend/.env` if you haven't configured it yet. Set `GEMINI_API_KEY` using [Google AI Studio](https://aistudio.google.com/), optionally set `GEMINI_MODEL`, then restart the backend. Keep the key on the server. If you use Google Cloud credits, check which billing project the key belongs to.

Use sample documents in the public demo. Files submitted for Gemini extraction are sent to the model provider.

</details>

<details>
<summary>Run the production build locally</summary>

```sh
npm run build --prefix frontend
cd backend
NODE_ENV=production node server.js
```

Open [localhost:3001](http://localhost:3001). The [Dockerfile](Dockerfile) also packages the compiled frontend and backend in a single image.

</details>

## Tests

- [Credit tests](backend/tests/rulesEngine.test.js) cover merchant overrides, split rewards, monthly resets, exclusions, fees and duplicate imports.
- [Equity tests](backend/tests/equities.test.js) cover guidance revisions, currency mismatches, bank-specific metrics, filing classification and alert thresholds.

<details>
<summary>API reference</summary>

Credit endpoints accept `?market=US` or `?market=IN`. The default is `US`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/health` | Service & Gemini AI configuration status |
| `POST` | `/api/analyze` | Full deterministic portfolio audit, monthly trends, cap utilization, and alerts |
| `POST` | `/api/recommend` | Real-time cap-aware purchase router (`{ merchant, amount, category?, month? }`) |
| `POST` | `/api/ingest` | Stage sample, CSV, Excel, PDF or image transactions for review |
| `GET / POST / DELETE` | `/api/transactions` | Read or create transactions. Use `/batch` to commit staged rows and `/:id` to delete a transaction. |
| `GET / POST / PATCH / DELETE` | `/api/cards` | List or add cards. Use `/:id` for updates and deletes. |
| `POST` | `/api/cards/discover` | Google Search grounded card rule extraction (`{ query }`) |
| `POST` | `/api/wallet/optimize` | Net-of-fees What-If simulator across candidate cards |
| `POST` | `/api/chat` | Multi-step tool-calling AI agent (`{ message, history }`) returning `{ reply, toolTrace }` |
| `GET / PATCH` | `/api/settings` | Persist monthly target & preferences |
| `POST` | `/api/reset` | Restore seeded demo state for active market |
| `GET` | `/api/equities/brief`, `/api/equities/alerts` | Portfolio summary and alerts |
| `GET` | `/api/equities/symbols`, `/api/equities/prices/:symbol` | Symbol lookup and price history |
| `GET` | `/api/equities/research/:symbol` | Company research and guidance |
| `GET` | `/api/equities/status` | Data refresh status |
| `POST` | `/api/equities/refresh`, `/api/equities/memo` | Refresh data or generate a research memo |

</details>

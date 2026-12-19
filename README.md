# PromptCraft — AI Prompt Generator Web Application

PromptCraft is an intelligent, full-stack web application that transforms rough ideas, casual thoughts, incomplete descriptions, and mixed-language inputs (English, Tamil, Thanglish, and colloquial phrasing) into structured, highly actionable, production-grade text prompts for AI tools.

- 🚀 **Live Production App (Full-Stack on Vercel):** [https://promptcraft-dusky.vercel.app](https://promptcraft-dusky.vercel.app)
- 🌐 **GitHub Pages (Static UI):** [https://deepak040708.github.io/PROMPT/](https://deepak040708.github.io/PROMPT/)
- 💻 **GitHub Repository:** [https://github.com/Deepak040708/PROMPT](https://github.com/Deepak040708/PROMPT)

---

## 🌟 Key Features

### 1. Focused One-Input Generation & Voice Dictation
- Minimal, zero-distraction Home screen: type an idea (in English, Tamil, Thanglish, or mixed informal text) or dictate via the Web Speech API microphone button (on supported browsers).
- Shimmer skeleton loading preview with smooth auto-scroll to the generated prompt card.
- Displays detected input language and estimated token/word metrics.

### 2. 1-Click Prompt Refinement & Management
- **1-Click Refine Chips:** Instantly reshape any generated prompt with **Concise**, **Step-by-Step**, **Technical Spec**, **Beginner-Friendly**, or **Custom Tweak** instructions.
- **Copy:** Universal clipboard utility with modern Clipboard API plus iOS range selection and legacy WebView fallback.
- **Export as Markdown (`.md`):** Download individual prompts or export full History / Saved collections cleanly as Markdown files.
- **Edit & Regenerate:** In-place editing with database persistence and alternative angle regeneration.
- **Save / Bookmark:** Persistent bookmarks stored in SQLite with real-time count badges.
- **Searchable Paginated History & Saved Tabs:** Keyword search with debounced queries and `Load More` pagination.

### 3. Privacy, Security & Per-Device Isolation
- **Masked API Keys:** Gemini API credentials remain strictly server-side; `/api/settings` never exposes key prefixes or suffixes.
- **Anonymous Per-Device History:** Each browser/device generates a local anonymous `X-Device-ID` (with in-memory fallback for private browsing / sandboxed WebViews), scoping history, edits, bookmarks, and deletions strictly to that device. Every prompt route **requires** this ID (requests without it get `400`), and the database layer refuses unscoped queries.
- **Locked-down API:** CORS only allows the known frontends (override with `CORS_ORIGINS`), the Gemini key is sent in a header rather than the URL, rate limiting is keyed by client IP, and `/api/settings` mutations plus `/api/settings/test` require `ADMIN_TOKEN` on Vercel.

### 4. Cross-Device Responsive Ergonomics
- Mobile bottom navigation bar (`< 640px`) with `env(safe-area-inset-bottom)` notch padding.
- `16px` mobile input typography to prevent iOS Safari auto-zoom on focus.
- Minimum `40px–48px` touch targets and `touch-action: manipulation`.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, Tailwind CSS 3, Lucide React, Oxlint |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic v2, HTTPX |
| **Database** | SQLite3 by default (`prompts.db` locally / `/tmp/prompts.db` on Vercel), or hosted **Postgres** when `DATABASE_URL` is set (Neon, Supabase, Vercel Postgres). Schema migrations are automatic. **Note:** `/tmp` on Vercel is ephemeral, so without `DATABASE_URL` server-side history there is best-effort. |
| **AI Integration** | Google Gemini Engine (`gemini-3.5-flash-lite` default with 7-model high-availability failover cascade) |
| **Testing & Lint** | Pytest, Pytest-Asyncio, HTTPX ASGI Client, Oxlint |

---

## 📂 Project Structure

```text
PROMPT/
├── api/
│   ├── index.py                 # Vercel serverless FastAPI entrypoint
│   └── requirements.txt
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, lifespan, SPA static hosting
│   │   ├── config.py            # Environment config & masked key utility
│   │   ├── database.py          # SQLite schema, migrations & device-scoped CRUD
│   │   ├── schemas.py           # Pydantic v2 validation models
│   │   ├── routes/
│   │   │   ├── prompts.py       # Generation, refinement, CRUD & search routes
│   │   │   └── settings.py      # Provider status, presets & latency test routes
│   │   └── services/
│   │       └── ai_service.py    # Gemini engine, presets & 2-pass fast failover
│   ├── tests/
│   │   ├── test_api.py          # Pytest unit & integration test suite (28 tests)
│   │   └── verify_live.py       # Live server end-to-end verification script
│   ├── requirements.txt
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── api/client.js        # Fetch client with X-Device-ID & private-mode fallback
│   │   ├── components/          # Navbar (desktop + mobile bottom bar), PromptCard, DeleteModal, Toast
│   │   ├── pages/               # HomePage, HistoryPage, SavedPage, SettingsPage
│   │   ├── utils/               # clipboard.js, exportPrompt.js, formatDate.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── tailwind.config.js
├── .env.example
├── vercel.json
└── README.md
```

---

## ⚙️ Prerequisites

- **Python:** 3.10+ (tested on Python 3.12)
- **Node.js:** v20+ (`npm.cmd` on Windows PowerShell)

---

## 🚀 Local Run Instructions (Windows PowerShell)

### 1. Configure Environment Variables

```powershell
Copy-Item .env.example backend\.env
```

Set your Gemini configuration inside `backend\.env`:

```ini
AI_API_KEY=your_gemini_api_key_here
AI_MODEL=gemini-3.5-flash-lite
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
PORT=8000
HOST=127.0.0.1
DATABASE_PATH=prompts.db
```

Optional production settings (see `.env.example`): `CORS_ORIGINS`, `ADMIN_TOKEN`, `GEMINI_TIME_BUDGET_SECONDS`, `OPENAI_API_KEY`.

### 2. Launch Backend & Frontend

```powershell
# Install backend dependencies & run FastAPI
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000

# In another terminal, install frontend dependencies & start Vite
npm.cmd install --prefix frontend
npm.cmd run dev --prefix frontend
```

---

## 💾 Durable History on Vercel (Postgres)

By default the app uses SQLite, and on Vercel that file lives in `/tmp`, which is wiped on cold starts. To keep history:

1. Create a free Postgres database (for example at [Neon](https://neon.tech)) and copy its **pooled** connection string.
2. In Vercel → Project → Settings → Environment Variables, add `DATABASE_URL` with that value, then redeploy.
3. Open `/api/health`. It should show `"database": "postgres"` and `"durable_history": true`.

Tables are created automatically on the first request. No code changes are needed, and removing `DATABASE_URL` switches back to SQLite.

---

## 🧪 Verification & Quality Checks

```powershell
# Backend automated test suite (28 tests)
python -m pytest backend/tests/test_api.py -v

# Frontend linter (0 warnings, 0 errors)
npm.cmd run lint --prefix frontend

# Frontend production build
npm.cmd run build --prefix frontend

# Live server end-to-end check (pass base URL if needed)
python backend/tests/verify_live.py https://promptcraft-dusky.vercel.app
```

---

## 📄 License
MIT License. Built for high-reliability, intelligent AI prompt engineering.

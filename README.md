# DMAARK — Outreach Desk

A fully local link-building / guest-posting CRM with a built-in AI outreach
agent (research, personalized drafting, negotiation assistance). No cloud
services — everything runs on your machine against a local SQLite database.

```
Frontend : HTML5 / CSS3 / vanilla JS (SPA, no build step)
Backend  : Python FastAPI
Database : SQLite (single file, backend/data is NOT used — db lives at data/dmaark.db)
Agent    : outreach_agent/ (scraper.py + ai_generator.py), wired in via backend/routers/agent.py
```

## 1. Install & run

Requires Python 3.10+.

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python3 -m uvicorn main:app --reload --port 8000
```

Open **http://localhost:8000** — the FastAPI app serves the frontend directly,
so there's no separate frontend server to run.

The SQLite database is created automatically on first launch at
`data/dmaark.db` (project root), along with 5 starter email templates
(Initial Outreach, Follow-up 1/2, Final Follow-up, Negotiation ask).

## 2. Folder structure

```
dmaark-crm/
├── backend/
│   ├── main.py                 FastAPI app, mounts routers + serves frontend
│   ├── database.py             SQLite connection + init + default settings/templates
│   ├── schema.sql               Full DB schema (10 tables, see below)
│   ├── requirements.txt
│   └── routers/
│       ├── prospects.py         CRUD, search/filter/sort, CSV export, timeline
│       ├── contacts.py          CRUD
│       ├── emails.py            drafts/scheduled/sent/inbox, SMTP send, IMAP check
│       ├── negotiations.py      rounds, conversation log, accept/decline, savings
│       ├── followups.py         Day 3/7/14 + custom scheduling
│       ├── guest_posts.py       pitched → published pipeline, invoice/payment status
│       ├── link_insertions.py   niche edits / link insertions pipeline
│       ├── templates.py         email templates + {{variable}} rendering
│       ├── settings.py          agency info, SMTP, IMAP, OAuth, AI key (masked)
│       ├── dashboard.py         all dashboard KPIs + status breakdown + activity feed
│       ├── reports.py           weekly/monthly, ROI, cost-per-link, publisher perf
│       └── agent.py             ties the outreach agent into the API
├── outreach_agent/
│   ├── scraper.py               real HTTP crawl of a prospect site (contacts, opportunity type)
│   └── ai_generator.py          Claude-powered email drafting + negotiation replies
├── frontend/
│   ├── index.html
│   ├── css/style.css            "newsroom wire desk" theme, dark/light
│   └── js/
│       ├── api.js               fetch wrapper
│       ├── app.js               router, dashboard, shared UI (modal/toast/ticker)
│       └── pages/*.js            one file per page (prospects, outreach, etc.)
└── data/
    └── dmaark.db                created on first run
```

## 3. Database schema

10 tables: `prospects`, `contacts`, `emails`, `negotiations`, `followups`,
`guest_posts`, `link_insertions`, `templates`, `settings`, `activity_log`.
Full DDL with indexes is in `backend/schema.sql`. Every write to a prospect
(status change, email sent, negotiation opened/accepted, publication) also
appends a row to `activity_log`, which powers the Timeline view and the live
ticker on the dashboard.

## 4. The Outreach Agent

The DMAARK agent prompt you provided maps onto the app like this:

| Workflow step | Where it lives |
|---|---|
| 1–4: research site, find contacts, classify opportunity | `POST /api/agent/research` → `outreach_agent/scraper.py` — real crawl of Home/About/Contact/Write-for-Us/etc., regex-based email + social extraction, keyword-based opportunity classification |
| 5–7: strategy + personalized email | `POST /api/agent/draft-email` → `outreach_agent/ai_generator.py` |
| 8: negotiation | `POST /api/agent/negotiate` → same file, suggests a counter price + message, respects your Max Budget and round limit from Settings |
| 9: sending / monitoring | `POST /api/emails/{id}/send` (SMTP) and `POST /api/emails/check-inbox` (IMAP), both configured in Settings |
| 11: link quality rejection | `POST /api/agent/quality-check` — auto-flags DR < 15, traffic < 500, spam score ≥ 30, or > 150 outbound links |
| 12: CRM logging | `activity_log` table + Timeline view on every prospect |

**AI drafting is optional.** Add your own Anthropic API key in
Settings → Outreach Agent to get fully personalized, research-grounded email
and negotiation copy from Claude. Without a key, the same endpoints still
work — they fall back to deterministic template substitution, so the app has
zero required external dependencies out of the box.

**Real network access required for research.** `scraper.py` makes actual
HTTP requests to whatever site you enter, so the machine running this app
needs internet access for the "Auto-research this URL" button to return
contacts/opportunity data. Respect each site's terms of service and
`robots.txt` when using this in production outreach.

## 5. Email sending & receiving

Configure SMTP and IMAP in **Settings**. For Gmail, use an
[App Password](https://myaccount.google.com/apppasswords) rather than your
normal password — Gmail blocks plain SMTP/IMAP logins otherwise. Google
OAuth fields are provided in Settings for teams who'd rather wire up OAuth
instead of an app password (this scaffold stores the client ID/secret; wiring
the actual OAuth consent flow is the one piece left as an extension point,
since it requires a registered redirect URI specific to your deployment).

## 6. Deploying (Render or Railway)

This app needs a host with a **persistent filesystem** — SQLite writes to a
file, so a stateless serverless platform (like Vercel's default setup) will
silently lose your data between requests. Render and Railway both give you a
real long-running process plus a mountable disk, so the app runs completely
unchanged. `render.yaml`, `railway.json`, and `Procfile` at the project root
already do the config for you.

### First, push to GitHub
```bash
cd dmaark-crm
git init
git add .
git commit -m "DMAARK Outreach CRM"
git remote add origin <your-repo-url>
git push -u origin main
```

### Option A — Render
1. Go to [render.com](https://render.com) → **New → Blueprint**, point it at
   your repo. Render reads `render.yaml` automatically and creates the web
   service *and* the 1GB persistent disk for you.
2. First deploy takes a couple of minutes. Once live, open the URL Render
   gives you (`https://dmaark-outreach-crm.onrender.com` or similar) — the
   full dashboard loads from there.
3. Go to **Settings** inside the app and add your real SMTP/IMAP/Anthropic
   credentials — they're stored in the SQLite DB on the persistent disk, not
   in your repo.

   *(No Blueprint? Manually: New → Web Service → connect repo → Build
   Command `pip install -r backend/requirements.txt` → Start Command
   `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT` → add a Disk
   mounted at `/var/data` → add env var `DMAARK_DATA_DIR=/var/data`.)*

### Option B — Railway
1. [railway.app](https://railway.app) → **New Project → Deploy from GitHub
   repo**. Railway auto-detects `railway.json`/`Procfile` via Nixpacks.
2. Add a **Volume**: project → your service → Settings → Volumes → mount
   path `/data`.
3. Add an environment variable: `DMAARK_DATA_DIR=/data`.
4. Deploy. Railway gives you a public URL immediately (or add a custom
   domain under Settings → Networking).

### Either way, afterward
- The app is now a real hosted web tool — anyone with the URL can use the
  dashboard from a browser, no local Python install needed on their end.
- SMTP/IMAP/Anthropic keys live in the DB on the persistent disk, configured
  once via the Settings page — not baked into the code or repo.
- Free tiers on both platforms spin the service down after inactivity, so
  the first request after idle time takes a few seconds to wake up — normal,
  not a bug.

## 7. What "no placeholders" means here in practice

Every button in the UI calls a real FastAPI endpoint that reads/writes SQLite
— there is no mock/demo data anywhere. The two integrations that depend on
*your* credentials (SMTP/IMAP sending, and Claude-powered drafting) work
exactly as described the moment you add real credentials in Settings; until
then, sending/checking-inbox return a clear "not configured" error instead of
silently pretending to succeed, and drafting falls back to template mode
rather than failing.

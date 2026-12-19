# NIDS - Network Intrusion Detection System

A real-time Network Intrusion Detection System with a live web dashboard. It captures traffic (or analyzes PCAP files), detects attacks, raises alerts and can block malicious IPs at the OS firewall.

- **Backend** (`backend`): Python, Scapy, FastAPI, SQLite
- **Frontend** (`frontend`): React, TypeScript, Vite, Tailwind, shadcn/ui

## Features

- Live packet capture and offline PCAP analysis
- Signature detection (Log4j/JNDI, SQL injection) and rate-based detection (DDoS, port scans)
- AUTO mode that learns a normal-traffic baseline before setting thresholds
- Severity-classified alerts with cooldown; optional email and Telegram notifications
- Auto-block of attacker IPs through the Windows firewall (`netsh`)
- PDF security reports and a threat log stored in SQLite
- Dashboard that shows the most recent run: live capture or PCAP analysis (switchable), with working search, filters and a Clear button

## Hosting limitation

When this project is hosted on Render, **live packet capture and automatic firewall blocking will not work**. The hosted service cannot access a viewer's local network interfaces or Windows firewall, and Render does not provide the elevated, host-level access these features require. You can still use the hosted dashboard for features available through the deployed app, including PCAP analysis if enabled. To use live capture or firewall blocking, run the backend locally on a supported machine with the required network access and permissions.

## Project structure

```
NIDS/
├── backend/
│   └──
│       ├── api_server.py      # FastAPI app (entry point)
│       ├── nids_core.py       # capture + detection engine
│       ├── database.py        # SQLite access
│       ├── config.py          # defaults; secrets come from .env
│       ├── utils/             # alerts, auto-defense, packet parser, reports
│       ├── requirements.txt
│       └── .env.example
└── frontend/                 # React dashboard
```

## Quick start

### Backend

Needs Python 3.10+. Live capture needs Npcap (Windows) and an elevated terminal; auto-blocking uses `netsh`, so it is Windows-only.

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env           # optional: add email/Telegram alert credentials
uvicorn api_server:app --host 127.0.0.1 --port 8000
```

API docs: `http://localhost:8000/docs`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:8080`. There is no login screen; the app opens straight on the dashboard.

## Configuration

| Where | What |
| ----- | ---- |
| `backend/.env` | Email/Telegram credentials, CORS origins, report cover details (see `.env.example`). Never committed. |
| `backend/config.py` | Detection defaults (profile, thresholds, cooldown). |
| `backend/runtime_settings.json` | Toggles saved from the Settings page. Generated, never committed. |
| `frontend/.env` | `VITE_API_URL`, the backend address. |

## Security notes

- Never commit `.env`. Secrets saved from the Settings page are written to `.env`, not to source code.
- There is no login and the API has no authentication, so run it on localhost or behind a reverse proxy with auth.
- Review the firewall rules NIDS creates (`NIDS_BLOCK_*`) before using AUTO_BLOCK on a machine you care about.

## License

Developed as an MCA capstone project. All rights reserved.

## Dashboard

Every live capture and every PCAP analysis is stored as a *run*. The dashboard shows one run at a time:

- **Latest run** (default): whichever finished or started last, live or PCAP.
- **Live capture** / **PCAP**: the most recent run of that kind.

Stats, charts and the alerts table all come from the selected run and refresh automatically while a run is in progress. **Search** matches any column; **Filter** narrows by severity and protocol; **Clear** deletes all stored alerts and runs (a live capture that is running keeps running but restarts from zero).

Live capture and PCAP analysis share one detection engine, so the API refuses to start one while the other is running.

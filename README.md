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
copy .env.example .env           # then edit .env (login + optional alert credentials)
uvicorn api_server:app --host 127.0.0.1 --port 8000
```

API docs: `http://localhost:8000/docs`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:8080` and sign in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` from your `.env`.

## Configuration

| Where | What |
| ----- | ---- |
| `backend/.env` | Login, email/Telegram credentials, CORS origins, report cover details (see `.env.example`). Never committed. |
| `backend/config.py` | Detection defaults (profile, thresholds, cooldown). |
| `backend/runtime_settings.json` | Toggles saved from the Settings page. Generated, never committed. |
| `frontend/.env` | `VITE_API_URL`, the backend address. |

## Security notes

- Never commit `.env`. Secrets saved from the Settings page are written to `.env`, not to source code.
- The dashboard login only gates the UI. The API itself has no authentication, so run it on localhost or behind a reverse proxy with auth.
- Review the firewall rules NIDS creates (`NIDS_BLOCK_*`) before using AUTO_BLOCK on a machine you care about.

## License

Developed as an MCA capstone project. All rights reserved.

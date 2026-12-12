"""
NIDS configuration.

Layers (later ones override earlier ones):
  1. Defaults in this file (safe to commit, contain no secrets).
  2. Secrets from environment variables / backend/nids_backend/.env (never committed).
  3. Non-secret runtime overrides saved by the Settings page in
     runtime_settings.json (never committed).

See .env.example for the list of supported environment variables.
"""
import json
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
RUNTIME_SETTINGS_PATH = BASE_DIR / "runtime_settings.json"

load_dotenv(ENV_PATH)


# ---------------- NETWORK PROFILE & LEARNING ---------------- #
# Modes: "AUTO", "SMALL", "MEDIUM", "LARGE", "CUSTOM"
NETWORK_PROFILE = "AUTO"

# CUSTOM mode thresholds (used when NETWORK_PROFILE == "CUSTOM")
MAX_PACKET_RATE = 150          # packets per second
MAX_CONNECTIONS_FROM_IP = 40   # per sliding window

# AUTO learning mode settings
LEARNING_DURATION_SECONDS = 7  # how long to "learn" normal traffic
AUTO_SENSITIVITY = 2.0


# ---------------- BLACKLIST & AUTO-DEFENSE ---------------- #
ENABLE_IP_BLACKLIST = True
BLACKLIST_FILE = "blacklist/malicious_ip.txt"
AUTO_BLOCK = False


# ---------------- ALERT SETTINGS ---------------- #
ENABLE_EMAIL_ALERT = False
ENABLE_TELEGRAM_ALERT = False
ENABLE_SOUND_ALERT = True

# Alert rate limiting
ALERT_COOLDOWN_SECONDS = 10    # Prevent spamming (1 alert per 10 sec)

# --- global switches ---
IS_PCAP_MODE = False           # Auto-controlled by PCAP Analyzer


# ---------------- SECRETS (from environment / .env) ---------------- #
EMAIL_SENDER = os.getenv("EMAIL_SENDER", "")
EMAIL_RECEIVER = os.getenv("EMAIL_RECEIVER", "")
EMAIL_APP_PASSWORD = os.getenv("EMAIL_APP_PASSWORD", "")   # Google App Password

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
TELEGRAM_CHAT_ID = os.getenv("TELEGRAM_CHAT_ID", "")


# ---------------- DASHBOARD LOGIN ---------------- #
# Login is disabled until both values are set.
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")


# ---------------- API ---------------- #
# Comma-separated list of origins allowed to call the API (the React dev server).
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "CORS_ORIGINS", "http://localhost:8080,http://127.0.0.1:8080"
    ).split(",")
    if o.strip()
]


# ---------------- PDF REPORT DETAILS (optional) ---------------- #
REPORT_DETAILS = {
    "title": "NIDS",
    "team": os.getenv("REPORT_TEAM", ""),
    "college": os.getenv("REPORT_COLLEGE", ""),
    "year": os.getenv("REPORT_YEAR", ""),
    "guide": os.getenv("REPORT_GUIDE", ""),
}


# ---------------- SETTINGS PERSISTENCE ---------------- #
# Keys the Settings page may change, and where each one is stored.
SECRET_KEYS = {
    "EMAIL_SENDER",
    "EMAIL_RECEIVER",
    "EMAIL_APP_PASSWORD",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_CHAT_ID",
}                                   # -> .env
RUNTIME_KEYS = {
    "AUTO_BLOCK",
    "AUTO_SENSITIVITY",
    "ENABLE_EMAIL_ALERT",
    "ENABLE_TELEGRAM_ALERT",
}                                   # -> runtime_settings.json


def _load_runtime_overrides():
    try:
        with open(RUNTIME_SETTINGS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError, OSError):
        return
    for key, value in data.items():
        if key in RUNTIME_KEYS:
            globals()[key] = value


_load_runtime_overrides()

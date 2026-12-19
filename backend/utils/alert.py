# utils/alert.py
import platform
import time
import smtplib
import requests
import re
from email.mime.text import MIMEText
import config
from collections import deque
from threading import Lock
from datetime import datetime

# Shared alert storage for the API and live capture thread
recent_alerts = deque(maxlen=500)
alert_lock = Lock()


def get_recent_alerts():
    """Return recent alerts, newest first."""
    with alert_lock:
        return list(reversed(recent_alerts))

def clear_recent_alerts():
    """Empty the live alert feed (used by the dashboard Clear button)."""
    global last_alert_time, last_alert_message
    with alert_lock:
        recent_alerts.clear()
    last_alert_time = 0
    last_alert_message = ""


# ----- legacy alert state -----
last_alert_time = 0
last_alert_message = ""

# ----- state for behavioral heuristics -----
# maps src_ip -> list of timestamps of recent packets
_recent_activity = {}
# maps src_ip -> set of dst_ports seen recently (for port-scan detection)
_recent_ports = {}

# sliding window parameters (tunable)
ACTIVITY_WINDOW_SECONDS = 10
ACTIVITY_THRESHOLD = 8        # >=8 connections in window => suspicious
PORTSCAN_PORT_THRESHOLD = 15  # >=15 distinct dst ports in window => port scan


# ---------------- SEVERITY MAPPING ---------------- #
def severity_of(reason: str):
    r = (reason or "").lower()
    if any(x in r for x in ("exploit", "injection", "rce", "log4j", "ldap", "jndi")):
        return "CRITICAL"
    if "ddos" in r or "flood" in r:
        return "HIGH"
    if "scan" in r or "port scan" in r or "suspicious https" in r or "tls fingerprint" in r:
        return "MEDIUM"
    return "LOW"


# ---------------- BEEP ALERT ---------------- #
def beep_alert():
    try:
        if platform.system() == "Windows":
            import winsound
            winsound.Beep(1800, 300)
        else:
            print("\a", end="")
    except:
        pass


# ---------------- EMAIL ALERT ---------------- #
def email_alert(message):
    if not getattr(config, "ENABLE_EMAIL_ALERT", False):
        return
    try:
        msg = MIMEText(message)
        msg['Subject'] = "🚨 NIDS Security Alert"
        msg['From'] = config.EMAIL_SENDER
        msg['To'] = config.EMAIL_RECEIVER

        server = smtplib.SMTP_SSL("smtp.gmail.com", 465)
        server.login(config.EMAIL_SENDER, config.EMAIL_APP_PASSWORD)
        server.send_message(msg)
        server.quit()
        print("[EMAIL SENT]")
    except Exception as e:
        print(f"[EMAIL FAILED] {e}")


# ---------------- TELEGRAM ALERT ---------------- #
def telegram_alert(message):
    if not getattr(config, "ENABLE_TELEGRAM_ALERT", False):
        return
    try:
        url = f"https://api.telegram.org/bot{config.TELEGRAM_BOT_TOKEN}/sendMessage"
        data = {"chat_id": config.TELEGRAM_CHAT_ID, "text": message}
        requests.post(url, data=data, timeout=6)
        print("[TELEGRAM SENT]")
    except Exception as e:
        print(f"[TELEGRAM FAILED] {e}")


# ---------------- MAIN ALERT WRAPPER ---------------- #
def trigger_alert(raw_reason, src_ip=None, dst_ip=None):
    """
    Send notifications (email/telegram/sound) - rate-limited by cooldown in config.
    """
    global last_alert_time, last_alert_message
    import config
    if getattr(config, "IS_PCAP_MODE", False):
        return   # <-- NO alerts while analyzing PCAP files
    severity = severity_of(raw_reason)
    message = f"🚨 [{severity}] {raw_reason}"

    if src_ip:
        message += f"\nAttacker: {src_ip}"
    if dst_ip:
        message += f"\nTarget:   {dst_ip}"

    now = time.time()

    # No duplicate spam for X seconds
    cooldown = getattr(config, "ALERT_COOLDOWN_SECONDS", 30)
    if message == last_alert_message and (now - last_alert_time) < cooldown:
        return

    last_alert_message = message
    last_alert_time = now
    alert = {
        "id": str(time.time_ns()),
        "timestamp": datetime.now().astimezone().isoformat(),
        "sourceIP": src_ip or "Unknown",
        "destIP": dst_ip or "Unknown",
        "type": raw_reason,
        "severity": severity.lower(),
    }

    with alert_lock:
        recent_alerts.append(alert)
    print(f"[ALERT] {message}")
    beep_alert()
    email_alert(message)
    telegram_alert(message)


# ----------------- Behavior helpers -----------------
def _prune_activity(src_ip):
    """Prune timestamps older than ACTIVITY_WINDOW_SECONDS."""
    now = time.time()
    lst = _recent_activity.get(src_ip, [])
    _recent_activity[src_ip] = [t for t in lst if (now - t) <= ACTIVITY_WINDOW_SECONDS]


def _note_activity(src_ip, dst_port):
    """Record one event for src_ip and the dst_port seen."""
    now = time.time()
    _recent_activity.setdefault(src_ip, []).append(now)
    _prune_activity(src_ip)

    s = _recent_ports.setdefault(src_ip, set())
    s.add(dst_port)


# ----------------- Detection Engine -----------------
# This is the "full advanced detection engine" requested.
# It returns a human-readable reason string (or "Normal Traffic")
# and triggers alerts for medium+ severity detections.
def detect_threat(payload: str,
                  protocol: str,
                  src_ip: str,
                  dst_ip: str,
                  flags: str,
                  dst_port: int,
                  packet_size: int):
    """
    payload: decoded payload or headers (may be empty for encrypted traffic)
    protocol: "TCP","UDP","OTHER"
    src_ip, dst_ip: strings
    flags: TCP flags string (like 'S', 'PA', etc.)
    dst_port: destination port (int)
    packet_size: total packet length in bytes (int)
    """

    # normalize
    p = (payload or "").lower().strip()

    # record activity for heuristics
    try:
        _note_activity(src_ip, dst_port)
    except Exception:
        pass

    # ----- 1) PLAINTEXT SIGNATURES (highest fidelity) -----
    # Log4j / JNDI patterns (including obfuscated variants)
    # common forms: ${jndi:ldap://...}, ${${::-j}${::-n}...}, ${jndi:rmi://...}
    if re.search(r"\$\{[^}]*jndi\s*:", p) or "ldap://" in p or "jndi:" in p:
        reason = "Log4j (JNDI) Exploit Attempt"
        severity = severity_of(reason)
        if severity in ("CRITICAL", "HIGH", "MEDIUM"):
            trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # obfuscated token patterns (like ${${::-j}ndi:...})
    if re.search(r"\$\{\s*\$\{.*\}", p):
        # suspicious nested substitution — could be obfuscation
        reason = "Obfuscated Payload (possible JNDI evasion)"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # SQL injection heuristics
    if any(token in p for token in ("union select", " or 1=1", "select * from", "sleep(")):
        reason = "SQL Injection Attempt"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # XSS heuristics
    if "<script" in p or "onerror=" in p or "alert(" in p:
        reason = "XSS Script Injection"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # Command injection
    if re.search(r"(;|\|\||`)\s*(wget|curl|nc|bash|sh)\b", p):
        reason = "Command Injection Attempt"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # Common scanner user-agents
    if any(x in p for x in ("nmap", "masscan", "nessus", "nikto", "acunetix")):
        reason = "Port Scan / Vulnerability Scan (user-agent)"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # ----- 2) TLS / ENCRYPTED TRAFFIC HEURISTICS ----------------
    # If payload is empty or looks like binary TLS, we use heuristics.
    if (not p) and protocol == "TCP" and dst_port == 443:
        # TLS ClientHello / small handshake size scanners are often 40-400 bytes
        if 40 <= packet_size <= 400:
            reason = "Possible Encrypted Log4Shell Scan (TLS fingerprint heuristic)"
            trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
            return reason

        # suspicious TCP flags with port 443
        if flags and any(ch in flags for ch in ("S", "P", "A")):
            reason = "Suspicious HTTPS Probe (behavioral)"
            trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
            return reason

    # ----- 3) BEHAVIORAL DETECTION (rate / portscan) -----------
    # high request rate from single IP in short window
    lst = _recent_activity.get(src_ip, [])
    if len(lst) >= ACTIVITY_THRESHOLD:
        reason = f"High-frequency connections ({len(lst)} in {ACTIVITY_WINDOW_SECONDS}s) — possible scanner"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # port-scan style: many distinct dst ports observed recently
    ports = _recent_ports.get(src_ip, set())
    if len(ports) >= PORTSCAN_PORT_THRESHOLD:
        reason = f"Port Scan Detected ({len(ports)} distinct ports in {ACTIVITY_WINDOW_SECONDS}s)"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # ----- 4) UDP / DDoS heuristics ----------------------------
    if protocol == "UDP" and packet_size > 800:
        reason = "Possible UDP Flood / DDoS"
        trigger_alert(reason, src_ip=src_ip, dst_ip=dst_ip)
        return reason

    # ----- 5) default: not detected
    return "Normal Traffic"

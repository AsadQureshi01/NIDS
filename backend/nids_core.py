from backend_state import state

from scapy.all import sniff, rdpcap
from datetime import datetime
from collections import defaultdict, deque
import threading
import time
import re

from utils.packet_parser import parse_packet
from utils.auto_defense import block_ip, load_blocked_ips
from utils.alert import trigger_alert
from database import insert_log, create_table
import config


# ---------------- GLOBAL STATE ---------------- #

blacklist_ips = set()

PACKET_WINDOW = deque()                    # timestamps for all packets
IP_WINDOW = defaultdict(lambda: deque())   # per-IP timestamps

# Learning / adaptive thresholds
baseline_pkt_sum = 0.0
baseline_pkt_samples = 0
baseline_conn_sum = 0.0
baseline_conn_samples = 0

dos_limit_dynamic = None
scan_limit_dynamic = None


# ---------------- BLACKLIST ---------------- #
def load_blacklist():
    global blacklist_ips
    try:
        with open(config.BLACKLIST_FILE, "r") as f:
            blacklist_ips = {line.strip() for line in f.readlines() if line.strip()}
        print(f"[INFO] Loaded {len(blacklist_ips)} blacklisted IPs.")
    except FileNotFoundError:
        blacklist_ips = set()
        print("[WARN] No blacklist file found.")


# ---------------- PAYLOAD SIGNATURES ---------------- #
SIGNATURES = {
    "log4j": re.compile(r"\$\{jndi|ldap://", re.IGNORECASE),
    "sql_injection": re.compile(r"(union\s+select|or\s+1=1|sleep\(|--)", re.IGNORECASE)
}


# ---------------- LEARNING INIT ---------------- #
def init_learning_state():
    """Initialize learning state when starting capture or PCAP analysis."""
    global baseline_pkt_sum, baseline_pkt_samples
    global baseline_conn_sum, baseline_conn_samples
    global dos_limit_dynamic, scan_limit_dynamic

    profile = getattr(config, "NETWORK_PROFILE", "CUSTOM").upper()

    if profile == "AUTO":
        state.learning_active = True
        state.learning_start_time = time.time()

        baseline_pkt_sum = 0.0
        baseline_pkt_samples = 0
        baseline_conn_sum = 0.0
        baseline_conn_samples = 0

        dos_limit_dynamic = None
        scan_limit_dynamic = None

        print(f"[INFO] AUTO mode: learning baseline for {config.LEARNING_DURATION_SECONDS} seconds...")
    else:
        state.learning_active = False
        state.learning_start_time = None
        dos_limit_dynamic = None
        scan_limit_dynamic = None
        print(f"[INFO] NETWORK_PROFILE = {profile} (no learning phase).")


def get_learning_status():
    """
    Returns (is_learning: bool, remaining_seconds: int)
    """
    profile = getattr(config, "NETWORK_PROFILE", "CUSTOM").upper()
    if profile != "AUTO":
        return False, 0

    if not state.learning_active or state.learning_start_time is None:
        return False, 0

    elapsed = time.time() - state.learning_start_time
    total = config.LEARNING_DURATION_SECONDS
    remaining = total - elapsed

    if remaining <= 0:
        state.learning_active = False
        return False, 0

    return True, max(1, round(remaining))


# ---------------- THRESHOLD CALCULATOR ---------------- #
def get_thresholds(packet_rate, ip_rate):
    """
    Returns (dos_limit, scan_limit, in_learning_phase: bool)
    """
    global baseline_pkt_sum, baseline_pkt_samples
    global baseline_conn_sum, baseline_conn_samples
    global dos_limit_dynamic, scan_limit_dynamic

    profile = getattr(config, "NETWORK_PROFILE", "CUSTOM").upper()

    # AUTO mode → learning + dynamic thresholds
    if profile == "AUTO":
        now = time.time()

        if state.learning_active and state.learning_start_time is not None:
            elapsed = now - state.learning_start_time

            if elapsed < config.LEARNING_DURATION_SECONDS:
                baseline_pkt_sum += packet_rate
                baseline_pkt_samples += 1
                baseline_conn_sum += ip_rate
                baseline_conn_samples += 1
                return None, None, True
            else:
                avg_pkt = baseline_pkt_sum / max(baseline_pkt_samples, 1)
                avg_conn = baseline_conn_sum / max(baseline_conn_samples, 1)

                dos_limit_dynamic = max(avg_pkt * config.AUTO_SENSITIVITY, 30)
                scan_limit_dynamic = max(avg_conn * config.AUTO_SENSITIVITY, 10)

                state.learning_active = False

                print(
                    f"[INFO] Learning finished. "
                    f"DOS_LIMIT={dos_limit_dynamic:.2f}, "
                    f"SCAN_LIMIT={scan_limit_dynamic:.2f}"
                )

        dos = dos_limit_dynamic if dos_limit_dynamic is not None else config.MAX_PACKET_RATE
        scan = scan_limit_dynamic if scan_limit_dynamic is not None else config.MAX_CONNECTIONS_FROM_IP
        return dos, scan, False

    # Predefined profiles
    if profile == "SMALL":
        return 60, 20, False
    if profile == "MEDIUM":
        return 150, 40, False
    if profile == "LARGE":
        return 400, 80, False

    # CUSTOM → static config values
    return config.MAX_PACKET_RATE, config.MAX_CONNECTIONS_FROM_IP, False


# ---------------- DETECTION ENGINE ---------------- #
def detect_anomalies(pkt_info):
    now = time.time()
    src = pkt_info["src_ip"]

    PACKET_WINDOW.append(now)
    IP_WINDOW[src].append(now)

    while PACKET_WINDOW and now - PACKET_WINDOW[0] > 5:
        PACKET_WINDOW.popleft()

    while IP_WINDOW[src] and now - IP_WINDOW[src][0] > 5:
        IP_WINDOW[src].popleft()

    packet_rate = len(PACKET_WINDOW)
    ip_rate = len(IP_WINDOW[src])

    dos_limit, scan_limit, in_learning = get_thresholds(packet_rate, ip_rate)
    if in_learning:
        return None

    for name, regex in SIGNATURES.items():
        if regex.search(pkt_info.get("payload", "") or ""):
            return f"Payload Attack — {name.upper()}"

    if pkt_info["src_ip"] in blacklist_ips or pkt_info["dst_ip"] in blacklist_ips:
        return "Packet From Blacklisted IP"

    if ip_rate > scan_limit:
        return "TCP Port Scan"

    if packet_rate > dos_limit:
        return "DDoS Attempt"

    return None


# ---------------- PACKET HANDLER ---------------- #
def handle_packet(pkt):
    if not state.capture_running:
        return

    info = parse_packet(pkt)
    if info is None:
        return

    attack = detect_anomalies(info)
    if attack:
        ts = float(pkt.time)

        insert_log(
            ts,
            info["src_ip"], info["dst_ip"], info["protocol"],
            info["src_port"], info["dst_port"], info["packet_size"],
            info["flags"], info["ttl"], info["payload"], attack
        )

        trigger_alert(attack, info["src_ip"], info["dst_ip"])

        if getattr(config, "AUTO_BLOCK", True) and info["src_ip"] not in load_blocked_ips():
            block_ip(info["src_ip"])


# ---------------- LIVE CAPTURE ---------------- #
def start_live_capture(interface=None, packet_limit=0):
    create_table()
    load_blacklist()
    init_learning_state()

    state.capture_running = True

    print("[INFO] Starting live capture...")
    sniff(iface=interface, prn=handle_packet, store=False, count=packet_limit)
    print("[INFO] Live capture stopped.")


def stop_live_capture():
    state.capture_running = False
    print("[INFO] Capture flag set to False.")


def start_live_capture_in_thread(interface=None, packet_limit=0):
    t = threading.Thread(
        target=start_live_capture,
        args=(interface, packet_limit),
        daemon=True
    )
    t.start()
    return t


# ---------------- PCAP ANALYSIS ---------------- #
def analyze_pcap(file_path, progress_callback=None):
    create_table()
    load_blacklist()
    init_learning_state()

    packets = rdpcap(file_path)

    for pkt in packets:
        info = parse_packet(pkt)
        if info is None:
            continue

        attack = detect_anomalies(info)
        if attack:
            ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            insert_log(
                ts,
                info["src_ip"], info["dst_ip"], info["protocol"],
                info["src_port"], info["dst_port"], info["packet_size"],
                info["flags"], info["ttl"], info["payload"], attack
            )

        if progress_callback:
            progress_callback()

    print("[INFO] PCAP analysis completed.")

# ---------------- BACKEND ENTRY POINTS ---------------- #
# start_live_capture_in_thread
# stop_live_capture
# analyze_pcap
# get_learning_status
# load_logs_df (from database.py)

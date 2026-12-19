from backend_state import state

from scapy.all import sniff, rdpcap
from datetime import datetime
from collections import Counter, defaultdict, deque
import os
import threading
import time
import re

from utils.packet_parser import parse_packet
from utils.auto_defense import block_ip, load_blocked_ips
from utils.alert import trigger_alert
from database import (
    insert_log,
    insert_logs_bulk,
    create_table,
    create_run,
    update_run_stats,
    finish_run,
)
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


# ---------------- RUN TRACKING ---------------- #
class RunTracker:
    """
    One live capture or one PCAP analysis.
    Counts every parsed packet (for the dashboard's protocol chart) and
    writes the counters to the `runs` table about once per second.
    """
    FLUSH_INTERVAL = 1.0

    def __init__(self, run_id, source):
        self.run_id = run_id
        self.source = source
        self.total_packets = 0
        self.expected_packets = None
        self.protocol_counts = Counter()
        self.finished = False
        self._lock = threading.Lock()
        self._last_flush = 0.0
        self._dirty = False

    def count(self, protocol):
        with self._lock:
            self.total_packets += 1
            self.protocol_counts[protocol] += 1
            self._dirty = True
            now = time.time()
            if now - self._last_flush >= self.FLUSH_INTERVAL:
                self._flush_locked(now)

    def _flush_locked(self, now):
        if not self._dirty:
            return
        update_run_stats(
            self.run_id,
            self.total_packets,
            dict(self.protocol_counts),
            self.expected_packets,
        )
        self._last_flush = now
        self._dirty = False

    def snapshot(self):
        """Current counters, straight from memory (always up to date)."""
        with self._lock:
            return self.total_packets, dict(self.protocol_counts)

    def reset_counters(self):
        """Used by the dashboard Clear button while a capture is running."""
        with self._lock:
            self.total_packets = 0
            self.protocol_counts.clear()
            self._dirty = False

    def finish(self, status, error=None):
        with self._lock:
            if self.finished:
                return
            self.finished = True
            self._dirty = True
            self._flush_locked(time.time())
        finish_run(self.run_id, status, error)


def begin_run(source, label=""):
    create_table()
    return RunTracker(create_run(source, label), source)


def reset_detection_state():
    """Forget the previous run's sliding windows so runs never mix."""
    PACKET_WINDOW.clear()
    IP_WINDOW.clear()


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
def get_thresholds(packet_rate, ip_rate, now):
    """
    Returns (dos_limit, scan_limit, in_learning_phase: bool)
    `now` is the packet clock: wall-clock time for live capture, the
    packet's own timestamp when analysing a PCAP file.
    """
    global baseline_pkt_sum, baseline_pkt_samples
    global baseline_conn_sum, baseline_conn_samples
    global dos_limit_dynamic, scan_limit_dynamic

    profile = getattr(config, "NETWORK_PROFILE", "CUSTOM").upper()

    # AUTO mode → learning + dynamic thresholds
    if profile == "AUTO":
        # PCAP runs start learning at the first packet's timestamp
        if state.learning_active and state.learning_start_time is None:
            state.learning_start_time = now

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
def detect_anomalies(pkt_info, now=None):
    # `now` defaults to wall-clock time (live capture). PCAP analysis passes
    # the packet's own timestamp so replaying a file is not mistaken for a flood.
    if now is None:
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

    dos_limit, scan_limit, in_learning = get_thresholds(packet_rate, ip_rate, now)

    # Signatures and the blacklist do not depend on traffic baselines,
    # so they are checked even while AUTO mode is still learning.
    for name, regex in SIGNATURES.items():
        if regex.search(pkt_info.get("payload", "") or ""):
            return f"Payload Attack — {name.upper()}"

    if pkt_info["src_ip"] in blacklist_ips or pkt_info["dst_ip"] in blacklist_ips:
        return "Packet From Blacklisted IP"

    if in_learning:
        return None

    if ip_rate > scan_limit:
        return "TCP Port Scan"

    if packet_rate > dos_limit:
        return "DDoS Attempt"

    return None


def _fmt_ts(epoch):
    return datetime.fromtimestamp(float(epoch)).strftime("%Y-%m-%d %H:%M:%S")


# ---------------- PACKET HANDLER ---------------- #
def handle_packet(pkt, run):
    if run.finished or not state.capture_running:
        return

    info = parse_packet(pkt)
    if info is None:
        return

    run.count(info["protocol"])

    attack = detect_anomalies(info)
    if attack:
        insert_log(
            _fmt_ts(pkt.time),
            info["src_ip"], info["dst_ip"], info["protocol"],
            info["src_port"], info["dst_port"], info["packet_size"],
            info["flags"], info["ttl"], info["payload"], attack,
            source="live", run_id=run.run_id,
        )

        trigger_alert(attack, info["src_ip"], info["dst_ip"])

        if getattr(config, "AUTO_BLOCK", True) and info["src_ip"] not in load_blocked_ips():
            block_ip(info["src_ip"])


# ---------------- LIVE CAPTURE ---------------- #
def start_live_capture(run, interface=None, packet_limit=0):
    load_blacklist()
    reset_detection_state()
    init_learning_state()

    print("[INFO] Starting live capture...")
    try:
        sniff(
            iface=interface,
            prn=lambda p: handle_packet(p, run),
            store=False,
            count=packet_limit,
            # Lets this thread exit after Stop, so a later Start never
            # leaves two sniffers feeding the same dashboard.
            stop_filter=lambda p: run.finished,
        )
    except Exception as exc:  # no Npcap, no admin rights, bad interface...
        print(f"[ERROR] Live capture failed: {exc}")
        state.last_error = str(exc)
        if state.current_run is run:
            state.capture_running = False
        run.finish("error", str(exc))
        return

    if state.current_run is run and state.capture_running:
        state.capture_running = False
    run.finish("completed" if not run.finished else "stopped")
    print("[INFO] Live capture stopped.")


def stop_live_capture():
    state.capture_running = False
    run = state.current_run
    if run is not None and run.source == "live":
        run.finish("stopped")
    print("[INFO] Capture flag set to False.")


def start_live_capture_in_thread(interface=None, packet_limit=0):
    """Starts a live capture and returns its RunTracker."""
    run = begin_run("live", interface or "default interface")

    state.last_error = None
    state.current_run = run
    state.capture_running = True

    t = threading.Thread(
        target=start_live_capture,
        args=(run, interface, packet_limit),
        daemon=True
    )
    state.capture_thread = t
    t.start()
    return run


# ---------------- PCAP ANALYSIS ---------------- #
def analyze_pcap(file_path, progress_callback=None, run=None):
    """
    Analyse a PCAP file. `run` is created by the API so the browser gets
    its id immediately; when called directly one is created here.
    """
    if run is None:
        run = begin_run("pcap", os.path.basename(file_path))

    state.pcap_running = True
    rows = []

    try:
        load_blacklist()
        reset_detection_state()
        init_learning_state()
        if state.learning_active:
            # learning window is measured in packet time for PCAP files
            state.learning_start_time = None

        packets = rdpcap(file_path)
        run.expected_packets = len(packets)

        for pkt in packets:
            info = parse_packet(pkt)
            if info is None:
                continue

            run.count(info["protocol"])

            pkt_time = float(pkt.time)
            attack = detect_anomalies(info, now=pkt_time)
            if attack:
                rows.append((
                    _fmt_ts(pkt_time),
                    info["src_ip"], info["dst_ip"], info["protocol"],
                    info["src_port"], info["dst_port"], info["packet_size"],
                    info["flags"], info["ttl"], info["payload"], attack,
                    "pcap", run.run_id,
                ))
                if len(rows) >= 200:
                    insert_logs_bulk(rows)
                    rows = []

            if progress_callback:
                progress_callback()

        insert_logs_bulk(rows)
        run.finish("completed")
        print("[INFO] PCAP analysis completed.")

    except Exception as exc:
        print(f"[ERROR] PCAP analysis failed: {exc}")
        try:
            insert_logs_bulk(rows)
        except Exception:
            pass
        run.finish("error", str(exc))

    finally:
        state.pcap_running = False


# ---------------- BACKEND ENTRY POINTS ---------------- #
# start_live_capture_in_thread
# stop_live_capture
# analyze_pcap
# get_learning_status
# load_logs_df (from database.py)

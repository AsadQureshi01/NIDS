import json
import os
import sqlite3
from datetime import datetime

import pandas as pd


# ---------------- DB PATH (ABSOLUTE) ---------------- #

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_DIR = os.path.join(BASE_DIR, "logs")
DB_PATH = os.path.join(DB_DIR, "detections.db")

os.makedirs(DB_DIR, exist_ok=True)

TS_FORMAT = "%Y-%m-%d %H:%M:%S"


def now_str():
    return datetime.now().strftime(TS_FORMAT)


# ---------------- CONNECTION ---------------- #

def connect_db():
    return sqlite3.connect(DB_PATH, check_same_thread=False)


# ---------------- TABLE SETUP ---------------- #

def create_table():
    conn = connect_db()
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT,
        src_ip TEXT,
        dst_ip TEXT,
        protocol TEXT,
        src_port INTEGER,
        dst_port INTEGER,
        packet_size INTEGER,
        flags TEXT,
        ttl INTEGER,
        payload TEXT,
        reason TEXT,
        source TEXT DEFAULT 'legacy',
        run_id INTEGER
    );
    """)

    # One row per live capture / PCAP analysis. The dashboard shows one run.
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL,              -- 'live' | 'pcap'
        label TEXT,                        -- interface name or PCAP file name
        status TEXT NOT NULL,              -- running | completed | stopped | error
        started_at TEXT,
        ended_at TEXT,
        total_packets INTEGER DEFAULT 0,
        expected_packets INTEGER,
        protocol_counts TEXT DEFAULT '{}',
        error TEXT
    );
    """)

    # Upgrade a database created by an older version of NIDS
    cursor.execute("PRAGMA table_info(logs)")
    existing = {row[1] for row in cursor.fetchall()}
    if "source" not in existing:
        cursor.execute("ALTER TABLE logs ADD COLUMN source TEXT DEFAULT 'legacy'")
    if "run_id" not in existing:
        cursor.execute("ALTER TABLE logs ADD COLUMN run_id INTEGER")

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_logs_run ON logs(run_id)")

    conn.commit()
    conn.close()


# ---------------- INSERT LOG ---------------- #

_INSERT_SQL = """
    INSERT INTO logs (
        timestamp, src_ip, dst_ip, protocol,
        src_port, dst_port, packet_size,
        flags, ttl, payload, reason,
        source, run_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
"""


def insert_log(timestamp, src_ip, dst_ip, protocol,
               src_port, dst_port, packet_size,
               flags, ttl, payload, reason,
               source="live", run_id=None):

    conn = connect_db()
    cursor = conn.cursor()
    cursor.execute(_INSERT_SQL, (
        timestamp, src_ip, dst_ip, protocol,
        src_port, dst_port, packet_size,
        flags, ttl, payload, reason,
        source, run_id,
    ))
    conn.commit()
    conn.close()


def insert_logs_bulk(rows):
    """rows: list of tuples in the same order as insert_log() arguments."""
    if not rows:
        return
    conn = connect_db()
    conn.executemany(_INSERT_SQL, rows)
    conn.commit()
    conn.close()


# ---------------- LOAD LOGS ---------------- #

def load_logs_df(limit=1000):
    if not os.path.exists(DB_PATH):
        return None

    conn = connect_db()

    query = """
    SELECT *
    FROM logs
    ORDER BY id DESC
    LIMIT ?
    """

    df = pd.read_sql_query(query, conn, params=(limit,))
    conn.close()

    # Normalize timestamp safely
    def normalize_ts(t):
        try:
            return datetime.fromtimestamp(float(t)).strftime("%Y-%m-%d %H:%M:%S")
        except Exception:
            return t

    if "timestamp" in df.columns:
        df["timestamp"] = df["timestamp"].apply(normalize_ts)

    return df


# ---------------- RUNS ---------------- #

def create_run(source, label=""):
    conn = connect_db()
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO runs (source, label, status, started_at) VALUES (?, ?, 'running', ?)",
        (source, label, now_str()),
    )
    run_id = cur.lastrowid
    conn.commit()
    conn.close()
    return run_id


def update_run_stats(run_id, total_packets, protocol_counts, expected_packets=None):
    conn = connect_db()
    conn.execute(
        "UPDATE runs SET total_packets=?, protocol_counts=?, "
        "expected_packets=COALESCE(?, expected_packets) WHERE id=?",
        (total_packets, json.dumps(protocol_counts), expected_packets, run_id),
    )
    conn.commit()
    conn.close()


def finish_run(run_id, status, error=None):
    conn = connect_db()
    conn.execute(
        "UPDATE runs SET status=?, ended_at=?, error=? WHERE id=?",
        (status, now_str(), error, run_id),
    )
    conn.commit()
    conn.close()


def mark_interrupted_runs():
    """A run still marked 'running' at start-up was cut off by a restart."""
    conn = connect_db()
    conn.execute(
        "UPDATE runs SET status='stopped', ended_at=COALESCE(ended_at, ?) "
        "WHERE status='running'",
        (now_str(),),
    )
    conn.commit()
    conn.close()


def _run_to_dict(cur, row):
    if row is None:
        return None
    run = dict(row)
    run["alerts"] = cur.execute(
        "SELECT COUNT(*) FROM logs WHERE run_id=?", (run["id"],)
    ).fetchone()[0]
    try:
        run["protocol_counts"] = json.loads(run.get("protocol_counts") or "{}")
    except json.JSONDecodeError:
        run["protocol_counts"] = {}
    return run


def get_run(run_id):
    conn = connect_db()
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    row = cur.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
    run = _run_to_dict(cur, row)
    conn.close()
    return run


def get_latest_run(source=None):
    conn = connect_db()
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    if source:
        row = cur.execute(
            "SELECT * FROM runs WHERE source=? ORDER BY id DESC LIMIT 1", (source,)
        ).fetchone()
    else:
        row = cur.execute("SELECT * FROM runs ORDER BY id DESC LIMIT 1").fetchone()
    run = _run_to_dict(cur, row)
    conn.close()
    return run


# ---------------- CLEAR ---------------- #

def clear_logs():
    conn = connect_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM logs")
    conn.commit()
    conn.close()


def clear_all_results(keep_run_id=None):
    """
    Delete every stored alert and finished run.
    A live capture that is still running (keep_run_id) is kept but its
    counters are reset, so the dashboard starts again from zero.
    Returns the number of alert rows removed.
    """
    conn = connect_db()
    cur = conn.cursor()
    removed = cur.execute("SELECT COUNT(*) FROM logs").fetchone()[0]
    cur.execute("DELETE FROM logs")
    if keep_run_id is None:
        cur.execute("DELETE FROM runs")
    else:
        cur.execute("DELETE FROM runs WHERE id != ?", (keep_run_id,))
        cur.execute(
            "UPDATE runs SET total_packets=0, protocol_counts='{}' WHERE id=?",
            (keep_run_id,),
        )
    conn.commit()
    conn.close()
    return removed


# ---------------- DASHBOARD OVERVIEW ---------------- #

def _bucket_timeline(stamps, max_buckets=30):
    """Group alert timestamps into at most ~max_buckets time buckets."""
    epochs = []
    for s in stamps:
        try:
            epochs.append(datetime.strptime(s, TS_FORMAT).timestamp())
        except (ValueError, TypeError):
            continue

    if not epochs:
        return []

    lo, hi = min(epochs), max(epochs)
    span = hi - lo
    sizes = [1, 5, 10, 30, 60, 300, 600, 1800, 3600, 21600, 86400]
    size = next((s for s in sizes if span / s < max_buckets), sizes[-1])

    start = int(lo // size) * size
    n = int((hi - start) // size) + 1
    counts = [0] * n
    for e in epochs:
        counts[int((e - start) // size)] += 1

    fmt = "%H:%M:%S" if size < 60 else "%H:%M"
    if span >= 86400:
        fmt = "%m-%d " + fmt

    return [
        {"time": datetime.fromtimestamp(start + i * size).strftime(fmt), "alerts": c}
        for i, c in enumerate(counts)
    ]


def get_overview(run_id, alert_limit=500):
    """Everything the dashboard shows for one run."""
    conn = connect_db()
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    total_alerts, unique_attackers = cur.execute(
        "SELECT COUNT(*), COUNT(DISTINCT src_ip) FROM logs WHERE run_id=?", (run_id,)
    ).fetchone()

    attack_types = [
        {"name": r["reason"] or "Unknown", "count": r["c"]}
        for r in cur.execute(
            "SELECT reason, COUNT(*) AS c FROM logs WHERE run_id=? "
            "GROUP BY reason ORDER BY c DESC LIMIT 8",
            (run_id,),
        )
    ]

    alerts = [
        {
            "id": r["id"],
            "timestamp": r["timestamp"],
            "src_ip": r["src_ip"],
            "dst_ip": r["dst_ip"],
            "protocol": r["protocol"],
            "dst_port": r["dst_port"],
            "reason": r["reason"],
        }
        for r in cur.execute(
            "SELECT id, timestamp, src_ip, dst_ip, protocol, dst_port, reason "
            "FROM logs WHERE run_id=? ORDER BY id DESC LIMIT ?",
            (run_id, alert_limit),
        )
    ]

    stamps = [r[0] for r in cur.execute(
        "SELECT timestamp FROM logs WHERE run_id=? ORDER BY id", (run_id,)
    )]

    conn.close()

    return {
        "total_alerts": total_alerts,
        "unique_attackers": unique_attackers,
        "attack_types": attack_types,
        "alerts": alerts,
        "timeline": _bucket_timeline(stamps),
    }

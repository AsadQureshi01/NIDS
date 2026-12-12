import sqlite3
import os
import pandas as pd
from datetime import datetime


# ---------------- DB PATH (ABSOLUTE) ---------------- #

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_DIR = os.path.join(BASE_DIR, "logs")
DB_PATH = os.path.join(DB_DIR, "detections.db")

os.makedirs(DB_DIR, exist_ok=True)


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
        reason TEXT
    );
    """)

    conn.commit()
    conn.close()


# ---------------- INSERT LOG ---------------- #

def insert_log(timestamp, src_ip, dst_ip, protocol,
               src_port, dst_port, packet_size,
               flags, ttl, payload, reason):

    conn = connect_db()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT INTO logs (
            timestamp, src_ip, dst_ip, protocol,
            src_port, dst_port, packet_size,
            flags, ttl, payload, reason
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        timestamp,
        src_ip,
        dst_ip,
        protocol,
        src_port,
        dst_port,
        packet_size,
        flags,
        ttl,
        payload,
        reason
    ))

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


# ---------------- CLEAR LOGS ---------------- #

def clear_logs():
    conn = connect_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM logs")
    conn.commit()
    conn.close()

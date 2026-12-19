// Backend URL. Set VITE_API_URL in frontend/.env (see .env.example).
export const API_BASE: string = (
  import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

async function handle(res: Response) {
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body?.detail ?? detail;
    } catch {
      /* response had no JSON body */
    }
    throw new Error(`${res.status}: ${detail}`);
  }
  return res.json();
}

/* ================= LIVE CAPTURE ================= */
export async function startCapture() {
  const res = await fetch(`${API_BASE}/api/capture/start`, {
    method: "POST",
  });
  return handle(res);
}

export async function stopCapture() {
  const res = await fetch(`${API_BASE}/api/capture/stop`, {
    method: "POST",
  });
  return handle(res);
}

export async function getCaptureStatus() {
  const res = await fetch(`${API_BASE}/api/capture/status`);
  return handle(res);
}

export async function getLatestAlerts() {
  const res = await fetch(`${API_BASE}/api/alerts/latest`);
  return handle(res);
}

/* ================= DASHBOARD ================= */
export type DashboardSource = "latest" | "live" | "pcap";
export type Severity = "critical" | "high" | "medium" | "low";

export interface RunInfo {
  id: number;
  source: "live" | "pcap";
  label: string;
  status: "running" | "completed" | "stopped" | "error";
  started_at: string;
  ended_at: string | null;
  total_packets: number;
  expected_packets: number | null;
  alerts: number;
  error: string | null;
}

export interface DashboardAlert {
  id: number;
  timestamp: string;
  src_ip: string;
  dst_ip: string;
  protocol: string;
  dst_port: number;
  reason: string;
  severity: Severity;
}

export interface DashboardOverview {
  run: RunInfo | null;
  summary: {
    total_alerts: number;
    unique_attackers: number;
    top_attack: string;
    total_packets: number;
  };
  timeline: { time: string; alerts: number }[];
  protocols: { name: string; value: number }[];
  attack_types: { name: string; count: number }[];
  alerts: DashboardAlert[];
}

export async function getDashboardOverview(
  source: DashboardSource = "latest"
): Promise<DashboardOverview> {
  const res = await fetch(
    `${API_BASE}/api/dashboard/overview?source=${encodeURIComponent(source)}`
  );
  return handle(res);
}

export async function clearResults() {
  const res = await fetch(`${API_BASE}/api/results/clear`, { method: "POST" });
  return handle(res);
}

export async function getRun(runId: number): Promise<RunInfo> {
  const res = await fetch(`${API_BASE}/api/runs/${runId}`);
  return handle(res);
}

export async function getDashboardSummary() {
  const res = await fetch(`${API_BASE}/api/dashboard/summary`);
  return handle(res);
}

export async function getLatestLogs() {
  const res = await fetch(`${API_BASE}/api/logs/latest`);
  return handle(res);
}

/* ================= PCAP ================= */
export async function uploadPcap(file: File) {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_BASE}/api/pcap/analyze`, {
    method: "POST",
    body: formData,
  });
  return handle(res);
}

/* ================= DEFENSE ================= */
export async function getBlockedIPs() {
  const res = await fetch(`${API_BASE}/api/defense/blocked`);
  return handle(res);
}

export async function unblockIP(ip: string) {
  const res = await fetch(
    `${API_BASE}/api/defense/unblock?ip=${encodeURIComponent(ip)}`,
    { method: "POST" }
  );
  return handle(res);
}

/* ================= REPORTS ================= */
export async function generateReport(
  reportType: string,
  dateRange: string
) {
  const res = await fetch(
    `${API_BASE}/api/reports/generate?report_type=${encodeURIComponent(
      reportType
    )}&date_range=${encodeURIComponent(dateRange)}`,
    { method: "POST" }
  );
  return handle(res);
}

export function downloadReport(file: string) {
  window.open(
    `${API_BASE}/api/reports/download?file=${encodeURIComponent(file)}`,
    "_blank"
  );
}

/* ================= SETTINGS ================= */
export async function getSettings() {
  const res = await fetch(`${API_BASE}/api/settings`);
  return handle(res);
}

export async function saveSettings(data: unknown) {
  const res = await fetch(`${API_BASE}/api/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return handle(res);
}

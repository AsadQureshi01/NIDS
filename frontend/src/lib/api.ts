// Backend URL. Set VITE_API_URL in frontend/sentinel-view-main/.env (see .env.example).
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

/* ================= AUTH ================= */
export async function login(username: string, password: string) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return handle(res);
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

import { useEffect, useState } from "react";
import { StatCard } from "@/components/dashboard/StatCard";
import { AlertsTable } from "@/components/dashboard/AlertsTable";
import { ThreatChart } from "@/components/dashboard/ThreatChart";
import { ProtocolChart } from "@/components/dashboard/ProtocolChart";
import { AttackTypesChart } from "@/components/dashboard/AttackTypesChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Shield,
  Network,
  Activity,
  Search,
  Filter,
  RefreshCw,
} from "lucide-react";
import {
  getDashboardSummary,
  getLatestLogs,
} from "@/lib/api";

/* ================= TYPES ================= */
interface DashboardSummary {
  total_alerts: number;
  unique_attackers: number;
  top_attack: string;
}

export default function Dashboard() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  // 🔴 SAFE DEFAULT STATE (VERY IMPORTANT)
  const [summary, setSummary] = useState<DashboardSummary>({
    total_alerts: 0,
    unique_attackers: 0,
    top_attack: "N/A",
  });

  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  /* ================= LOAD DATA ================= */
  const loadData = async () => {
    try {
      const [summaryData, logsData] = await Promise.all([
        getDashboardSummary(),
        getLatestLogs(),
      ]);

      // 🔴 Defensive checks
      setSummary({
        total_alerts: summaryData?.total_alerts ?? 0,
        unique_attackers: summaryData?.unique_attackers ?? 0,
        top_attack: summaryData?.top_attack ?? "N/A",
      });

      setLogs(Array.isArray(logsData) ? logsData : []);
    } catch (err) {
      console.error("Failed to load dashboard data", err);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  /* ================= LOAD ON MOUNT ================= */
  useEffect(() => {
    loadData();
  }, []);

  /* ================= REFRESH ================= */
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadData();
    setIsRefreshing(false);
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Security Dashboard
          </h1>
          <p className="text-muted-foreground">
            Real-time network intrusion monitoring and analysis
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search alerts..." className="pl-9 w-64" />
          </div>
          <Button variant="outline" size="icon">
            <Filter className="h-4 w-4" />
          </Button>
          <Button
            variant="cyber"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={`h-4 w-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {/* Status Banner */}
      <div className="flex items-center justify-between p-4 rounded-lg bg-success/10 border border-success/30">
        <div className="flex items-center gap-3">
          <div className="h-3 w-3 rounded-full bg-success animate-pulse" />
          <span className="font-medium text-success">System Active</span>
          <Badge variant="success" className="ml-2">
            Protected
          </Badge>
        </div>
        <span className="text-sm text-muted-foreground font-mono">
          Live backend data
        </span>
      </div>

      {/* Loading State */}
      {loading && (
        <p className="text-sm text-muted-foreground">
          Loading dashboard data...
        </p>
      )}

      {/* Stats Grid */}
      {!loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Alerts"
            value={summary.total_alerts}
            change="Last scan"
            changeType="neutral"
            icon={AlertTriangle}
            variant="threat"
          />
          <StatCard
            title="Unique Attackers"
            value={summary.unique_attackers}
            change="Distinct IPs"
            changeType="neutral"
            icon={Network}
            variant="default"
          />
          <StatCard
            title="Top Attack Type"
            value={summary.top_attack}
            change="Most frequent"
            changeType="negative"
            icon={Shield}
            variant="warning"
          />
          <StatCard
            title="Active Alerts"
            value={logs.length}
            change="Current session"
            changeType="neutral"
            icon={Activity}
            variant="success"
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ThreatChart />
        <ProtocolChart />
      </div>

      {/* Attack Types + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <AttackTypesChart />
        <div className="lg:col-span-2">
          <AlertsTable logs={logs} />
        </div>
      </div>
    </div>
  );
}

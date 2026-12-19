
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { StatCard } from "@/components/dashboard/StatCard";
import { AlertsTable } from "@/components/dashboard/AlertsTable";
import { ThreatChart } from "@/components/dashboard/ThreatChart";
import { ProtocolChart } from "@/components/dashboard/ProtocolChart";
import { AttackTypesChart } from "@/components/dashboard/AttackTypesChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertTriangle,
  Shield,
  Network,
  Activity,
  Search,
  Filter,
  Trash2,
  Radio,
  FileSearch,
  X,
} from "lucide-react";
import {
  clearResults,
  getDashboardOverview,
  type DashboardOverview,
  type DashboardSource,
  type Severity,
} from "@/lib/api";

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

const EMPTY: DashboardOverview = {
  run: null,
  summary: {
    total_alerts: 0,
    unique_attackers: 0,
    top_attack: "N/A",
    total_packets: 0,
  },
  timeline: [],
  protocols: [],
  attack_types: [],
  alerts: [],
};

const SOURCE_OPTIONS: { value: DashboardSource; label: string }[] = [
  { value: "latest", label: "Latest run" },
  { value: "live", label: "Live capture" },
  { value: "pcap", label: "PCAP" },
];

export default function Dashboard() {
  const [source, setSource] = useState<DashboardSource>("latest");
  const [data, setData] = useState<DashboardOverview>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<Severity[]>([]);
  const [protocolFilter, setProtocolFilter] = useState<string[]>([]);

  const [confirmClear, setConfirmClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  // Ignore answers that arrive after the source was switched.
  const requestId = useRef(0);

  /* ================= LOAD DATA ================= */
  const loadData = useCallback(async () => {
    const id = ++requestId.current;

    try {
      const overview = await getDashboardOverview(source);

      if (id !== requestId.current) return;

      setData(overview);
      setLoadError(false);
    } catch (err) {
      if (id !== requestId.current) return;

      console.error("Failed to load dashboard data", err);
      setLoadError(true);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [source]);

  /* Load on mount / when the source changes, then keep polling:
     quickly while a run is in progress, slowly otherwise. */
  const runStatus = data.run?.status;

  useEffect(() => {
    loadData();

    const delay = runStatus === "running" ? 2000 : 8000;
    const timer = setInterval(loadData, delay);

    return () => clearInterval(timer);
  }, [loadData, runStatus]);

  /* ================= CLEAR ================= */
  const handleClear = async () => {
    setIsClearing(true);

    try {
      const res = await clearResults();

      toast.success("Results cleared", {
        description: `${res.alerts_removed} alert(s) removed`,
      });

      setSearch("");
      setSeverityFilter([]);
      setProtocolFilter([]);

      await loadData();
    } catch (err) {
      toast.error("Could not clear results", {
        description:
          err instanceof Error ? err.message : "Backend error",
      });
    } finally {
      setIsClearing(false);
      setConfirmClear(false);
    }
  };

  /* ================= SEARCH + FILTER ================= */
  const protocolsInAlerts = useMemo(
    () =>
      Array.from(
        new Set(
          data.alerts
            .map((a) => a.protocol)
            .filter(Boolean)
        )
      ).sort(),
    [data.alerts]
  );

  const filteredAlerts = useMemo(() => {
    const q = search.trim().toLowerCase();

    return data.alerts.filter((a) => {
      if (
        severityFilter.length &&
        !severityFilter.includes(a.severity)
      ) {
        return false;
      }

      if (
        protocolFilter.length &&
        !protocolFilter.includes(a.protocol)
      ) {
        return false;
      }

      if (!q) return true;

      return [
        a.timestamp,
        a.src_ip,
        a.dst_ip,
        a.reason,
        a.protocol,
        a.severity,
        String(a.dst_port),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [
    data.alerts,
    search,
    severityFilter,
    protocolFilter,
  ]);

  const activeFilterCount =
    severityFilter.length + protocolFilter.length;

  const isFiltered =
    search.trim() !== "" || activeFilterCount > 0;

  const resetFilters = () => {
    setSearch("");
    setSeverityFilter([]);
    setProtocolFilter([]);
  };

  const toggle = <T,>(list: T[], value: T): T[] =>
    list.includes(value)
      ? list.filter((v) => v !== value)
      : [...list, value];

  /* ================= RUN BANNER ================= */
  const run = data.run;

  const RunIcon = run?.source === "pcap" ? FileSearch : Radio;

  const runLabel = run
    ? run.source === "pcap"
      ? `PCAP analysis · ${run.label}`
      : `Live capture · ${run.label}`
    : "";

  const statusBadge: Record<
    string,
    "success" | "warning" | "secondary" | "destructive"
  > = {
    running: "success",
    completed: "secondary",
    stopped: "secondary",
    error: "destructive",
  };

  const progress =
    run?.source === "pcap" &&
    run.status === "running" &&
    run.expected_packets
      ? Math.min(
          100,
          Math.round(
            (run.total_packets / run.expected_packets) * 100
          )
        )
      : null;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Security Dashboard
          </h1>

          <p className="text-muted-foreground">
            Results of the most recent live capture or PCAP analysis
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />

            <Input
              placeholder="Search alerts..."
              className="pl-9 pr-8 w-64"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filter */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="gap-2"
                aria-label="Filter alerts"
              >
                <Filter className="h-4 w-4" />

                {activeFilterCount > 0 && (
                  <Badge variant="default" className="px-1.5 py-0">
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                Severity
              </DropdownMenuLabel>

              {SEVERITIES.map((sev) => (
                <DropdownMenuCheckboxItem
                  key={sev}
                  checked={severityFilter.includes(sev)}
                  onCheckedChange={() =>
                    setSeverityFilter((l) => toggle(l, sev))
                  }
                  onSelect={(e) => e.preventDefault()}
                  className="capitalize"
                >
                  {sev}
                </DropdownMenuCheckboxItem>
              ))}

              <DropdownMenuSeparator />

              <DropdownMenuLabel>
                Protocol
              </DropdownMenuLabel>

              {protocolsInAlerts.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">
                  No protocols in current alerts
                </p>
              ) : (
                protocolsInAlerts.map((proto) => (
                  <DropdownMenuCheckboxItem
                    key={proto}
                    checked={protocolFilter.includes(proto)}
                    onCheckedChange={() =>
                      setProtocolFilter((l) => toggle(l, proto))
                    }
                    onSelect={(e) => e.preventDefault()}
                  >
                    {proto}
                  </DropdownMenuCheckboxItem>
                ))
              )}

              <DropdownMenuSeparator />

              <DropdownMenuItem
                disabled={!isFiltered}
                onSelect={resetFilters}
                className="text-primary"
              >
                Reset search &amp; filters
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Clear Results */}
          <Button
            variant="outline"
            onClick={() => setConfirmClear(true)}
            disabled={isClearing}
            className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:border-destructive"
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Clear
          </Button>
        </div>
      </div>

      {/* Source selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground mr-1">
          Showing:
        </span>

        {SOURCE_OPTIONS.map((opt) => (
          <Button
            key={opt.value}
            size="sm"
            variant={source === opt.value ? "cyber" : "ghost"}
            onClick={() => setSource(opt.value)}
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* Run banner */}
      {run ? (
        <div className="p-4 rounded-lg bg-secondary/40 border border-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <RunIcon className="h-5 w-5 text-primary shrink-0" />

              <span className="font-medium text-foreground truncate">
                {runLabel}
              </span>

              <Badge
                variant={statusBadge[run.status] ?? "secondary"}
                className="capitalize"
              >
                {run.status === "running" && (
                  <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                )}

                {run.status}
              </Badge>
            </div>

            <span className="text-sm text-muted-foreground font-mono">
              Started {run.started_at}
              {run.ended_at ? ` · Ended ${run.ended_at}` : ""}
            </span>
          </div>

          {progress !== null && (
            <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {run.status === "error" && run.error && (
            <p className="text-sm text-destructive">
              {run.error}
            </p>
          )}
        </div>
      ) : (
        !loading && (
          <div className="p-4 rounded-lg bg-secondary/40 border border-border text-sm text-muted-foreground">
            {loadError ? (
              "Cannot reach the NIDS backend. Check that it is running."
            ) : (
              <>
                {source === "latest"
                  ? "Nothing analysed yet."
                  : `No ${source === "live" ? "live capture" : "PCAP analysis"} results yet.`}{" "}
                Start a{" "}
                <Link
                  to="/live-capture"
                  className="text-primary hover:underline"
                >
                  live capture
                </Link>{" "}
                or analyse a{" "}
                <Link
                  to="/pcap-analyzer"
                  className="text-primary hover:underline"
                >
                  PCAP file
                </Link>{" "}
                and the results will appear here.
              </>
            )}
          </div>
        )
      )}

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
            value={data.summary.total_alerts}
            change={run ? "In this run" : "No run yet"}
            changeType="neutral"
            icon={AlertTriangle}
            variant="threat"
          />

          <StatCard
            title="Unique Attackers"
            value={data.summary.unique_attackers}
            change="Distinct source IPs"
            changeType="neutral"
            icon={Network}
            variant="default"
          />

          <StatCard
            title="Top Attack Type"
            value={data.summary.top_attack}
            change="Most frequent"
            changeType="negative"
            icon={Shield}
            variant="warning"
          />

          <StatCard
            title="Packets Analyzed"
            value={data.summary.total_packets.toLocaleString()}
            change={run?.status === "running" ? "Updating live" : "In this run"}
            changeType="neutral"
            icon={Activity}
            variant="success"
          />
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ThreatChart data={data.timeline} />
        <ProtocolChart data={data.protocols} />
      </div>

      {/* Attack Types + Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <AttackTypesChart data={data.attack_types} />

        <div className="lg:col-span-2">
          <AlertsTable
            alerts={filteredAlerts}
            totalInRun={data.summary.total_alerts}
            isFiltered={isFiltered}
            onResetFilters={resetFilters}
          />
        </div>
      </div>

      {/* Clear confirmation */}
      <AlertDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Clear all results?
            </AlertDialogTitle>

            <AlertDialogDescription>
              This permanently deletes every stored alert and every live / PCAP run
              from the database and empties the live alert feed. Reports will have no
              data until new traffic is analysed. A live capture that is running keeps
              running but starts again from zero.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearing}>
              Cancel
            </AlertDialogCancel>

            <AlertDialogAction
              disabled={isClearing}
              onClick={(e) => {
                e.preventDefault();
                handleClear();
              }}
            >
              {isClearing ? "Clearing…" : "Clear results"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

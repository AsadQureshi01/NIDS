import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle } from "lucide-react";
import type { DashboardAlert } from "@/lib/api";

interface AlertsTableProps {
  alerts?: DashboardAlert[];
  /** alerts stored for this run (can be more than the rows loaded) */
  totalInRun?: number;
  /** a search or filter is narrowing the list */
  isFiltered?: boolean;
  onResetFilters?: () => void;
}

const HEAD = "pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider";

export function AlertsTable({
  alerts = [],
  totalInRun = 0,
  isFiltered = false,
  onResetFilters,
}: AlertsTableProps) {
  const safe = Array.isArray(alerts) ? alerts : [];

  return (
    <Card variant="glass" className="slide-up">
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <CardTitle>Recent Alerts</CardTitle>
        </div>
        <span className="text-xs text-muted-foreground font-mono">
          {isFiltered
            ? `${safe.length} matching`
            : `${safe.length}${totalInRun > safe.length ? ` of ${totalInRun}` : ""} shown`}
        </span>
      </CardHeader>

      <CardContent>
        {safe.length === 0 ? (
          <div className="text-sm text-muted-foreground space-y-3">
            <p>
              {isFiltered
                ? "No alerts match your search or filters."
                : "No alerts detected in this run."}
            </p>
            {isFiltered && onResetFilters && (
              <Button variant="outline" size="sm" onClick={onResetFilters}>
                Reset search &amp; filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-auto max-h-[420px]">
            <table className="w-full">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-left">
                  <th className={HEAD}>Timestamp</th>
                  <th className={HEAD}>Source IP</th>
                  <th className={HEAD}>Dest IP</th>
                  <th className={HEAD}>Attack Type</th>
                  <th className={HEAD}>Severity</th>
                  <th className={HEAD}>Protocol</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border/50">
                {safe.map((a) => (
                  <tr key={a.id} className="hover:bg-secondary/50 transition-colors">
                    <td className="py-3 pr-3 text-sm font-mono text-muted-foreground whitespace-nowrap">
                      {a.timestamp ?? "—"}
                    </td>
                    <td className="py-3 pr-3 text-sm font-mono text-foreground">
                      {a.src_ip ?? "—"}
                    </td>
                    <td className="py-3 pr-3 text-sm font-mono text-foreground">
                      {a.dst_ip ?? "—"}
                    </td>
                    <td className="py-3 pr-3 text-sm font-medium text-foreground">
                      {a.reason ?? "Unknown"}
                    </td>
                    <td className="py-3 pr-3">
                      <Badge variant={a.severity}>{a.severity.toUpperCase()}</Badge>
                    </td>
                    <td className="py-3">
                      <Badge variant="outline">{a.protocol ?? "N/A"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

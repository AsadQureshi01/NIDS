import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, ExternalLink } from "lucide-react";

/* ================= BACKEND LOG TYPE ================= */
interface Log {
  timestamp: string;
  src_ip: string;
  dst_ip: string;
  reason: string;
  protocol: string;
}

/* ================= PROPS ================= */
interface AlertsTableProps {
  logs?: Log[]; // 🔴 make optional for safety
}

export function AlertsTable({ logs = [] }: AlertsTableProps) {
  // 🔴 ensure logs is always an array
  const safeLogs = Array.isArray(logs) ? logs : [];

  return (
    <Card variant="glass" className="slide-up">
      <CardHeader className="flex flex-row items-center justify-between">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          <CardTitle>Recent Alerts</CardTitle>
        </div>
        <button className="text-sm text-primary hover:underline flex items-center gap-1">
          View All <ExternalLink className="h-3 w-3" />
        </button>
      </CardHeader>

      <CardContent>
        <div className="overflow-x-auto">
          {safeLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No alerts detected yet.
            </p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Timestamp
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Source IP
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Dest IP
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Attack Type
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Protocol
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border/50">
                {safeLogs.map((log, idx) => (
                  <tr
                    key={idx}
                    className="hover:bg-secondary/50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 text-sm font-mono text-muted-foreground">
                      {log.timestamp ?? "—"}
                    </td>
                    <td className="py-3 text-sm font-mono text-foreground">
                      {log.src_ip ?? "—"}
                    </td>
                    <td className="py-3 text-sm font-mono text-foreground">
                      {log.dst_ip ?? "—"}
                    </td>
                    <td className="py-3 text-sm font-medium text-foreground">
                      {log.reason ?? "Unknown"}
                    </td>
                    <td className="py-3">
                      <Badge variant="outline">
                        {log.protocol ?? "N/A"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

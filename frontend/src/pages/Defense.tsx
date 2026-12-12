import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Shield,
  Search,
  Unlock,
  Ban,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { getBlockedIPs, unblockIP } from "@/lib/api";

export default function Defense() {
  const [blockedIPs, setBlockedIPs] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [manualIP, setManualIP] = useState("");

  // ---------------- LOAD BLOCKED IPS ----------------
  useEffect(() => {
    async function load() {
      try {
        const ips = await getBlockedIPs();
        setBlockedIPs(ips);
      } catch {
        toast.error("Failed to load blocked IPs");
      }
    }
    load();
  }, []);

  // ---------------- UNBLOCK ----------------
  const handleUnblock = async (ip: string) => {
    try {
      await unblockIP(ip);
      setBlockedIPs((prev) => prev.filter((i) => i !== ip));
      toast.success("IP Unblocked", {
        description: `${ip} has been removed from the blocklist`,
      });
    } catch {
      toast.error("Failed to unblock IP");
    }
  };

  // ---------------- MANUAL BLOCK (UI ONLY) ----------------
  const handleManualBlock = () => {
    if (!manualIP) return;

    const ipRegex = /^(\d{1,3}\.){3}\d{1,3}$/;
    if (!ipRegex.test(manualIP)) {
      toast.error("Invalid IP Address");
      return;
    }

    toast.info("Manual block must be done via backend rules");
    setManualIP("");
  };

  const filteredIPs = blockedIPs.filter((ip) =>
    ip.includes(searchQuery)
  );

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Shield className="h-6 w-6 text-primary" />
          Defense System
        </h1>
        <p className="text-muted-foreground">
          Manage blocked IPs and firewall rules
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card variant="threat" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-destructive/20 flex items-center justify-center">
              <Ban className="h-6 w-6 text-destructive" />
            </div>
            <div>
              <p className="text-3xl font-bold font-mono">
                {blockedIPs.length}
              </p>
              <p className="text-sm text-muted-foreground">Blocked IPs</p>
            </div>
          </div>
        </Card>

        <Card variant="warning" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-warning/20 flex items-center justify-center">
              <AlertTriangle className="h-6 w-6 text-warning" />
            </div>
            <div>
              <p className="text-3xl font-bold font-mono">Active</p>
              <p className="text-sm text-muted-foreground">Threat Defense</p>
            </div>
          </div>
        </Card>

        <Card variant="success" className="p-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-lg bg-success/20 flex items-center justify-center">
              <Shield className="h-6 w-6 text-success" />
            </div>
            <div>
              <p className="text-3xl font-bold font-mono">Enabled</p>
              <p className="text-sm text-muted-foreground">Firewall Status</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Manual Block */}
      <Card variant="glass">
        <CardHeader>
          <CardTitle>Manual IP Block</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3">
            <Input
              placeholder="Enter IP address"
              value={manualIP}
              onChange={(e) => setManualIP(e.target.value)}
              className="flex-1"
            />
            <Button onClick={handleManualBlock}>
              <Ban className="h-4 w-4 mr-2" />
              Block IP
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Blocked IPs */}
      <Card variant="glass">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Blocked IP Addresses</CardTitle>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search IPs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardHeader>

        <CardContent>
          {filteredIPs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No blocked IPs found.
            </p>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase">
                    IP Address
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase">
                    Type
                  </th>
                  <th className="pb-3 text-xs font-medium text-muted-foreground uppercase">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredIPs.map((ip) => (
                  <tr
                    key={ip}
                    className="border-b border-border/50 hover:bg-secondary/50"
                  >
                    <td className="py-4 font-mono text-sm">{ip}</td>
                    <td className="py-4">
                      <Badge variant="destructive">Auto</Badge>
                    </td>
                    <td className="py-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUnblock(ip)}
                        className="gap-1"
                      >
                        <Unlock className="h-3 w-3" />
                        Unblock
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

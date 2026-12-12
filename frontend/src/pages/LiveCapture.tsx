import { useState, useEffect } from "react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Radio,
  Play,
  Square,
  Wifi,
} from "lucide-react";

import { toast } from "sonner";

import {
  startCapture,
  stopCapture,
  getCaptureStatus,
  getLatestAlerts,
} from "@/lib/api";

interface LiveAlert {
  id: string;
  timestamp: string;
  sourceIP: string;
  destIP: string;
  type: string;
  severity: "critical" | "high" | "medium" | "low";
}

interface AlertResponse {
  alerts: LiveAlert[];
}

interface CaptureStatus {
  running: boolean;
  learning: boolean;
  learning_remaining: number;
}

export default function LiveCapture() {
  const [isCapturing, setIsCapturing] = useState(false);
  const [learning, setLearning] = useState(false);
  const [remaining, setRemaining] = useState(0);

  const [selectedInterface, setSelectedInterface] = useState("");

  const [alerts, setAlerts] = useState<LiveAlert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(false);

  // ---------------- FETCH LIVE ALERTS ----------------

  const fetchLatestAlerts = async () => {
    try {
      const data: AlertResponse = await getLatestAlerts();

      setAlerts(data.alerts ?? []);
    } catch (error) {
      console.error("Failed to fetch live alerts:", error);
    } finally {
      setLoadingAlerts(false);
    }
  };

  // ---------------- START CAPTURE ----------------

  const handleStartCapture = async () => {
    if (!selectedInterface) {
      toast.error("Please select a network interface");
      return;
    }

    try {
      await startCapture();

      setIsCapturing(true);

      toast.success("Live capture started", {
        description: `Monitoring ${selectedInterface}`,
      });
    } catch (error) {
      console.error("Failed to start capture:", error);

      toast.error("Failed to start capture");
    }
  };

  // ---------------- STOP CAPTURE ----------------

  const handleStopCapture = async () => {
    try {
      await stopCapture();

      setIsCapturing(false);

      toast.info("Live capture stopped");
    } catch (error) {
      console.error("Failed to stop capture:", error);

      toast.error("Failed to stop capture");
    }
  };

  // ---------------- POLL CAPTURE STATUS ----------------

  useEffect(() => {
    let isMounted = true;

    const fetchCaptureStatus = async () => {
      try {
        const status: CaptureStatus = await getCaptureStatus();

        if (!isMounted) return;

        setIsCapturing(status.running);
        setLearning(status.learning);
        setRemaining(status.learning_remaining);
      } catch (error) {
        console.error("Failed to fetch capture status:", error);
      }
    };

    // Fetch status and alerts immediately
    fetchCaptureStatus();
    fetchLatestAlerts();

    // Continue polling every 2 seconds
    const interval = setInterval(() => {
      fetchCaptureStatus();
      fetchLatestAlerts();
    }, 2000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // ---------------- FORMAT TIMESTAMP ----------------

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {
      return timestamp;
    }

    return date.toLocaleTimeString();
  };

  // ---------------- RENDER ----------------

  return (
    <div className="p-6 space-y-6">
      {/* Header */}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Radio className="h-6 w-6 text-primary" />

            Live Capture
          </h1>

          <p className="text-muted-foreground">
            Monitor real-time network traffic and detect intrusions
          </p>
        </div>
      </div>

      {/* Control Panel */}

      <Card variant="glass">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-center gap-4">
            <div className="flex-1">
              <label className="text-sm font-medium text-foreground mb-2 block">
                Network Interface
              </label>

              <Select
                value={selectedInterface}
                onValueChange={setSelectedInterface}
              >
                <SelectTrigger className="w-full lg:w-64">
                  <SelectValue placeholder="Select interface" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="eth0">
                    eth0 - Ethernet
                  </SelectItem>

                  <SelectItem value="wlan0">
                    wlan0 - WiFi
                  </SelectItem>

                  <SelectItem value="lo">
                    lo - Loopback
                  </SelectItem>

                  <SelectItem value="docker0">
                    docker0 - Docker
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-3">
              {!isCapturing ? (
                <Button
                  onClick={handleStartCapture}
                  className="gap-2"
                >
                  <Play className="h-4 w-4" />

                  Start Capture
                </Button>
              ) : (
                <Button
                  variant="destructive"
                  onClick={handleStopCapture}
                  className="gap-2"
                >
                  <Square className="h-4 w-4" />

                  Stop Capture
                </Button>
              )}
            </div>

            {/* Status Indicators */}

            <div className="flex items-center gap-6 ml-auto">
              <div className="flex items-center gap-2">
                <Wifi
                  className={`h-5 w-5 ${
                    isCapturing
                      ? "text-success animate-pulse"
                      : "text-muted-foreground"
                  }`}
                />

                <span className="text-sm font-medium">
                  {isCapturing ? "Capturing" : "Idle"}
                </span>
              </div>

              {learning && (
                <Badge variant="warning">
                  Learning baseline ({remaining}s)
                </Badge>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Live Alerts Feed */}

      <Card variant="glass">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isCapturing
                  ? "bg-success animate-pulse"
                  : "bg-muted"
              }`}
            />

            Live Alert Feed
          </CardTitle>

          <Badge variant={isCapturing ? "success" : "secondary"}>
            {isCapturing ? "Streaming" : "Paused"}
          </Badge>
        </CardHeader>

        <CardContent>
          {alerts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {loadingAlerts
                ? "Loading alerts..."
                : "No alerts yet. Waiting for traffic…"}
            </p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 p-3 rounded-lg bg-secondary/50"
                >
                  {/* Source and Destination */}

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-mono text-muted-foreground">
                      {formatTimestamp(alert.timestamp)}
                    </span>

                    <span className="font-mono text-sm">
                      {alert.sourceIP}
                    </span>

                    <span className="text-muted-foreground">
                      →
                    </span>

                    <span className="font-mono text-sm">
                      {alert.destIP}
                    </span>
                  </div>

                  {/* Alert Details */}

                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-medium">
                      {alert.type}
                    </span>

                    <Badge variant={alert.severity}>
                      {alert.severity.toUpperCase()}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
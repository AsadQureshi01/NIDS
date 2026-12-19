import { useState, useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  FileSearch,
  Upload,
  FileUp,
  CheckCircle,
  XCircle,
  LayoutDashboard,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { uploadPcap, getRun, type RunInfo } from "@/lib/api";

interface AnalysisResult {
  id: string;
  filename: string;
  size: string;
  packets: number;
  alerts: number;
  duration: string;
  status: "completed" | "error";
  error?: string | null;
}

const POLL_MS = 700;

// "2026-12-19 10:49:03" -> seconds between two such stamps
function durationOf(run: RunInfo): string {
  if (!run.ended_at) return "N/A";
  const start = new Date(run.started_at.replace(" ", "T")).getTime();
  const end = new Date(run.ended_at.replace(" ", "T")).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "N/A";
  const secs = Math.max(0, Math.round((end - start) / 1000));
  return secs < 1 ? "<1s" : `${secs}s`;
}

export default function PcapAnalyzer() {
  const navigate = useNavigate();
  const [isDragging, setIsDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState<AnalysisResult[]>([]);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  // Wait until the backend has really finished analysing the file
  const waitForRun = async (runId: number): Promise<RunInfo> => {
    for (;;) {
      const run = await getRun(runId);
      if (mounted.current) {
        setProgress(
          run.expected_packets
            ? Math.min(99, Math.round((run.total_packets / run.expected_packets) * 100))
            : 10
        );
      }
      if (run.status !== "running") return run;
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  };

  const handleFiles = async (files: File[]) => {
    const pcapFiles = files.filter((f) => {
      const name = f.name.toLowerCase();
      return name.endsWith(".pcap") || name.endsWith(".pcapng");
    });

    if (pcapFiles.length === 0) {
      toast.error("Invalid file type", {
        description: "Please upload .pcap or .pcapng files",
      });
      return;
    }

    const file = pcapFiles[0];

    try {
      setIsAnalyzing(true);
      setProgress(5);

      const { run_id } = await uploadPcap(file);
      const run = await waitForRun(run_id);

      if (mounted.current) setProgress(100);

      const result: AnalysisResult = {
        id: String(run.id),
        filename: file.name,
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        packets: run.total_packets,
        alerts: run.alerts,
        duration: durationOf(run),
        status: run.status === "error" ? "error" : "completed",
        error: run.error,
      };

      if (mounted.current) setResults((prev) => [result, ...prev]);

      if (run.status === "error") {
        toast.error("PCAP analysis failed", {
          description: run.error ?? "The file could not be analysed",
        });
      } else {
        toast.success("PCAP analysis completed", {
          description: `${run.total_packets.toLocaleString()} packets, ${run.alerts} alert(s)`,
          action: { label: "View on Dashboard", onClick: () => navigate("/dashboard") },
        });
      }
    } catch (err) {
      toast.error("PCAP analysis failed", {
        description: err instanceof Error ? err.message : "Backend error occurred",
      });
    } finally {
      if (mounted.current) {
        setIsAnalyzing(false);
        setProgress(0);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isAnalyzing) handleFiles(Array.from(e.dataTransfer.files));
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <FileSearch className="h-6 w-6 text-primary" />
          PCAP Analyzer
        </h1>
        <p className="text-muted-foreground">
          Upload and analyze packet capture files for suspicious activity
        </p>
      </div>

      {/* Upload Zone */}
      <Card variant="glass">
        <CardContent className="p-6">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-12 text-center transition-all ${
              isDragging
                ? "border-primary bg-primary/10"
                : "border-border hover:border-primary/50"
            }`}
          >
            <div className="flex flex-col items-center gap-4">
              <div
                className={`h-16 w-16 rounded-full flex items-center justify-center ${
                  isDragging ? "bg-primary/20" : "bg-secondary"
                }`}
              >
                <Upload className="h-8 w-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-medium text-foreground">
                  Drop your PCAP file here
                </p>
                <p className="text-sm text-muted-foreground">
                  or click to browse • Supports .pcap and .pcapng
                </p>
              </div>
              <input
                type="file"
                accept=".pcap,.pcapng"
                className="hidden"
                id="file-upload"
                disabled={isAnalyzing}
                onChange={(e) => {
                  handleFiles(Array.from(e.target.files || []));
                  e.target.value = ""; // allow choosing the same file again
                }}
              />
              <label htmlFor="file-upload">
                <Button variant="cyber" asChild disabled={isAnalyzing}>
                  <span>
                    <FileUp className="h-4 w-4 mr-2" />
                    Select File
                  </span>
                </Button>
              </label>
            </div>
          </div>

          {isAnalyzing && (
            <div className="mt-6 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Analyzing packets…</span>
                <span className="font-mono text-primary">{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Results */}
      {results.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">Analysis Results</h2>

          {results.map((result) => (
            <Card key={result.id} variant="glass">
              <CardContent className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium truncate">{result.filename}</p>
                  <p className="text-sm text-muted-foreground">
                    {result.size} · {result.packets.toLocaleString()} packets ·{" "}
                    {result.alerts} alert{result.alerts === 1 ? "" : "s"} ·{" "}
                    {result.duration}
                  </p>
                  {result.error && (
                    <p className="text-sm text-destructive mt-1">{result.error}</p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {result.status === "completed" ? (
                    <Badge variant="success" className="flex items-center gap-1">
                      <CheckCircle className="h-3 w-3" />
                      completed
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="flex items-center gap-1">
                      <XCircle className="h-3 w-3" />
                      error
                    </Badge>
                  )}

                  {result.status === "completed" && (
                    <Button variant="cyber" size="sm" onClick={() => navigate("/dashboard")}>
                      <LayoutDashboard className="h-4 w-4 mr-2" />
                      View on Dashboard
                    </Button>
                  )}

                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove from list"
                    onClick={() =>
                      setResults((prev) => prev.filter((r) => r.id !== result.id))
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
